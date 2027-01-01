import type { Express, Request, Response, NextFunction } from "express";
import type Stripe from "stripe";
import type { PoolClient } from "pg";
import { pool } from "./storage";
import { requireAuth, requireAdmin } from "./auth";
import { REFERRAL_REWARD_CENTS, MIN_FOUNDER_PAYOUT_CENTS, REFERRAL_HOLD_DAYS, MEMBERSHIP_PRICE_CENTS, rewardKindFor, qualifyingMembershipCheckout, canRequestSettlement, sourceChargeIsClean, type RewardKind } from "@shared/referral-policy";

class RewardError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
function fail(status: number, message: string): never { throw new RewardError(status,message); }
const objectId = (value: any): string|null => typeof value === "string" ? value : typeof value?.id === "string" ? value.id : null;
const validId = (value: unknown) => Number.isSafeInteger(Number(value)) && Number(value)>0;
const normalizeCode = (value:unknown) => typeof value === "string" ? value.trim().toUpperCase().slice(0,80) : "";
const cents = (value:unknown) => Number(value) || 0;
const referralCodeFor = (name:string,id:number) => name.toUpperCase().replace(/[^A-Z]/g,"").slice(0,4)+id;

async function tx<T>(fn:(db:PoolClient)=>Promise<T>):Promise<T> {
  const db=await pool.connect();
  try {await db.query("BEGIN"); const result=await fn(db); await db.query("COMMIT"); return result;}
  catch(error){await db.query("ROLLBACK").catch(()=>{});throw error;}
  finally{db.release();}
}

export async function initReferralRewards() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS referral_paid_memberships (
      id SERIAL PRIMARY KEY, user_id INTEGER NOT NULL UNIQUE, checkout_session_id TEXT NOT NULL UNIQUE,
      tier TEXT NOT NULL CHECK (tier IN ('founding','annual')), paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      stripe_payment_intent_id TEXT, stripe_invoice_id TEXT, stripe_customer_id TEXT, stripe_subscription_id TEXT,
      annual_active BOOLEAN NOT NULL DEFAULT TRUE
    );
    CREATE TABLE IF NOT EXISTS referral_settlements (
      id SERIAL PRIMARY KEY, member_id INTEGER NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('cash','renewal')),
      amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
      status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','approved','completed','rejected')),
      requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), reviewed_at TIMESTAMPTZ, verified_at TIMESTAMPTZ,
      completed_at TIMESTAMPTZ, reviewed_by INTEGER, completed_by INTEGER, method TEXT, reference TEXT, note TEXT
    );
    CREATE UNIQUE INDEX IF NOT EXISTS referral_settlement_open_member_kind ON referral_settlements(member_id,kind)
      WHERE status IN ('requested','approved');
    CREATE UNIQUE INDEX IF NOT EXISTS referral_settlement_completed_reference ON referral_settlements(lower(method),lower(reference)) WHERE status='completed';
    CREATE TABLE IF NOT EXISTS referral_earnings (
      id SERIAL PRIMARY KEY, payment_id INTEGER NOT NULL UNIQUE REFERENCES referral_paid_memberships(id),
      referrer_id INTEGER NOT NULL, referred_id INTEGER NOT NULL UNIQUE, kind TEXT NOT NULL CHECK (kind IN ('cash','renewal')),
      amount_cents INTEGER NOT NULL CHECK (amount_cents = 499),
      earned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), available_at TIMESTAMPTZ NOT NULL,
      settlement_id INTEGER REFERENCES referral_settlements(id),
      voided_at TIMESTAMPTZ, void_reason TEXT, verified_at TIMESTAMPTZ
    );
    CREATE INDEX IF NOT EXISTS referral_earnings_referrer_idx ON referral_earnings(referrer_id,kind);
    CREATE INDEX IF NOT EXISTS referral_earnings_settlement_idx ON referral_earnings(settlement_id);
    CREATE INDEX IF NOT EXISTS referral_paid_intent_idx ON referral_paid_memberships(stripe_payment_intent_id);
  `);
}

// Use the registered referral first; capture the chosen referrer on the signed
// Checkout metadata. A free browsing account can pay later and still qualify.
export async function resolveCheckoutReferrer(user: {id:number;referredBy?:number|null}, input:unknown) {
  const registered=validId(user.referredBy) ? Number(user.referredBy) : null;
  const code=normalizeCode(input);
  if (!registered && !code) return null;
  const found=await pool.query("SELECT id,role,membership_tier,is_active,referral_code FROM users WHERE id=$1 OR ($1::int IS NULL AND upper(referral_code)=$2)",[registered,code]);
  const ref=found.rows[0];
  if (!ref || ref.id===user.id || !rewardKindFor(ref.membership_tier,ref.is_active)) return null;
  if(ref.membership_tier==="annual"){
    const sub=(await pool.query("SELECT annual_active FROM referral_paid_memberships WHERE user_id=$1 AND tier='annual'",[ref.id])).rows[0];
    if(sub && !sub.annual_active) return null;
  }
  return {id:ref.id as number,code:ref.referral_code as string};
}

// Atomic fulfillment. One initial live paid enrollment can earn one reward,
// even when Stripe retries a delivery, and complimentary Founder grants never pass this path.
export async function fulfillBusinessMembership(session: Stripe.Checkout.Session) {
  if(!qualifyingMembershipCheckout(session)) return false;
  const meta=session.metadata!;
  const uid=Number(meta.userId);
  return tx(async db=>{
    // Same users lock as complimentary invitation redemption; don't overwrite a
    // member who was already activated by a complimentary grant or another payment.
    await db.query("LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE");
    const previous=(await db.query("SELECT checkout_session_id FROM referral_paid_memberships WHERE user_id=$1",[uid])).rows[0];
    if(previous) return true;
    const user=(await db.query("SELECT id,first_name,membership_tier,is_active,referred_by FROM users WHERE id=$1",[uid])).rows[0];
    if(!user || user.membership_tier!=="free" || user.is_active!==true) return true;
    const paid=await db.query(`INSERT INTO referral_paid_memberships
      (user_id,checkout_session_id,tier,stripe_payment_intent_id,stripe_invoice_id,stripe_customer_id,stripe_subscription_id)
      VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING RETURNING id`,
      [uid,session.id,meta.tier,objectId(session.payment_intent),objectId(session.invoice),objectId(session.customer),objectId(session.subscription)]);
    if(!paid.rowCount) return true;
    await db.query("UPDATE users SET membership_tier=$2,membership_price=$3,referral_code=COALESCE(NULLIF(referral_code,''),$4) WHERE id=$1",
      [uid,meta.tier,MEMBERSHIP_PRICE_CENTS/100,referralCodeFor(user.first_name,uid)]);
    const refId=validId(meta.referrerId)?Number(meta.referrerId):validId(user.referred_by)?Number(user.referred_by):null;
    const code=normalizeCode(meta.referralCode);
    if(refId || code){
      const ref=(await db.query("SELECT id,membership_tier,is_active FROM users WHERE id=$1 OR ($1::int IS NULL AND upper(referral_code)=$2)",[refId,code])).rows[0];
      const kind=ref ? rewardKindFor(ref.membership_tier,ref.is_active):null;
      let eligible=!!kind && ref.id!==uid;
      if(eligible && kind==="renewal"){
        const sub=(await db.query("SELECT annual_active FROM referral_paid_memberships WHERE user_id=$1 AND tier='annual'",[ref.id])).rows[0];
        if(sub && !sub.annual_active) eligible=false;
      }
      if(eligible){
        await db.query("INSERT INTO referral_earnings (payment_id,referrer_id,referred_id,kind,amount_cents,available_at) VALUES ($1,$2,$3,$4,$5,NOW()+$6*INTERVAL '1 day') ON CONFLICT DO NOTHING",
          [paid.rows[0].id,ref.id,uid,kind,REFERRAL_REWARD_CENTS,REFERRAL_HOLD_DAYS]);
        await db.query("UPDATE users SET referred_by=COALESCE(referred_by,$2) WHERE id=$1",[uid,ref.id]);
      }
    }
    return true;
  });
}

export async function handleReferralRiskEvent(event: Stripe.Event) {
  if(!event.livemode) return;
  const obj=event.data.object as any;
  if(["customer.subscription.updated","customer.subscription.deleted"].includes(event.type)){
    const active=event.type!=="customer.subscription.deleted" && ["active","trialing"].includes(obj.status);
    await pool.query("UPDATE referral_paid_memberships SET annual_active=$2 WHERE stripe_subscription_id=$1",[obj.id,active]);
    return;
  }
  let intent:string|null=null;
  let reason:string|null=null;
  if(event.type==="charge.refunded"){intent=objectId(obj.payment_intent);reason="Payment refunded";}
  else if(["refund.created","refund.updated"].includes(event.type) && ["pending","succeeded","requires_action"].includes(obj.status)){intent=objectId(obj.payment_intent);reason="Payment refund";}
  else if(event.type==="charge.dispute.created"){intent=objectId(obj.payment_intent);reason="Payment dispute";}
  else if(event.type==="radar.early_fraud_warning.created"){intent=objectId(obj.payment_intent);reason="Payment fraud warning";}
  if(intent && reason) await pool.query(`UPDATE referral_earnings e SET voided_at=COALESCE(voided_at,NOW()),void_reason=COALESCE(void_reason,$2)
    FROM referral_paid_memberships p WHERE e.payment_id=p.id AND p.stripe_payment_intent_id=$1`,[intent,reason]);
}

function jsonOnly(req:Request,res:Response,next:NextFunction){
  if(!req.is("application/json")) return res.status(415).json({error:"JSON required"});
  if(req.get("sec-fetch-site")==="cross-site") return res.status(403).json({error:"Cross-site request blocked"});
  next();
}
function api(fn:(req:Request,res:Response)=>Promise<unknown>){
  return async(req:Request,res:Response)=>{
    res.set("Cache-Control","no-store");
    try{await fn(req,res);}catch(e){
      if(e instanceof RewardError) return res.status(e.status).json({error:e.message});
      console.error("[Referral rewards] Request failed");
      return res.status(500).json({error:"Unable to complete referral request. Please retry."});
    }
  };
}

async function memberKind(db:PoolClient, id:number) {
  const user=(await db.query("SELECT id,membership_tier,is_active FROM users WHERE id=$1 FOR UPDATE",[id])).rows[0];
  const kind=user?rewardKindFor(user.membership_tier,user.is_active):null;
  if(!kind) fail(403,"Referral rewards are for eligible business members.");
  if(kind==="renewal"){
    const sub=(await db.query("SELECT annual_active FROM referral_paid_memberships WHERE user_id=$1 AND tier='annual'",[id])).rows[0];
    if(sub&&!sub.annual_active)fail(409,"Annual membership is not active.");
  }
  return kind;
}

async function openSettlement(memberId:number,kind:RewardKind){
  return tx(async db=>{
    if(await memberKind(db,memberId)!==kind)fail(403,"This reward type does not match the member’s tier.");
    const already=await db.query("SELECT id FROM referral_settlements WHERE member_id=$1 AND status IN ('requested','approved')",[memberId]);
    if(already.rowCount)fail(409,"An existing request is already awaiting processing.");
    // Limit each batch to 100 referrals so Stripe verification stays manageable.
    // Remaining earnings stay available for a subsequent request.
    const rows=(await db.query("SELECT id,amount_cents FROM referral_earnings WHERE referrer_id=$1 AND kind=$2 AND voided_at IS NULL AND settlement_id IS NULL AND available_at<=NOW() ORDER BY id LIMIT 100 FOR UPDATE",[memberId,kind])).rows;
    const amount=rows.reduce((sum,r)=>sum+cents(r.amount_cents),0);
    if(!canRequestSettlement(kind,amount))fail(409,kind==="cash"?"At least $24.95 in matured earnings is required.":"No matured renewal credits are available.");
    const created=(await db.query("INSERT INTO referral_settlements(member_id,kind,amount_cents) VALUES ($1,$2,$3) RETURNING id,amount_cents,status",[memberId,kind,amount])).rows[0];
    await db.query("UPDATE referral_earnings SET settlement_id=$1 WHERE id=ANY($2::int[])",[created.id,rows.map(r=>r.id)]);
    return created;
  });
}

const ledgerSelect=`SELECT e.id,e.amount_cents,e.kind,e.earned_at,e.available_at,e.voided_at,e.void_reason,e.settlement_id,
      p.checkout_session_id,p.stripe_payment_intent_id,p.stripe_invoice_id,p.user_id AS payer_id,p.tier AS payer_tier,p.id AS payment_id,
      s.status AS settlement_status
      FROM referral_earnings e JOIN referral_paid_memberships p ON p.id=e.payment_id LEFT JOIN referral_settlements s ON s.id=e.settlement_id`;

async function getMemberSummary(id:number,kind:RewardKind){
  const entries=(await pool.query(`${ledgerSelect} WHERE e.referrer_id=$1 AND e.kind=$2 ORDER BY e.id DESC`,[id,kind])).rows;
  const settlements=(await pool.query("SELECT id,kind,amount_cents,status,requested_at,reviewed_at,completed_at,method,reference,note FROM referral_settlements WHERE member_id=$1 AND kind=$2 ORDER BY id DESC",[id,kind])).rows;
  const legacy=(await pool.query("SELECT COUNT(*)::int AS count, COALESCE(SUM(ROUND(credit_amount::numeric*100)),0)::int AS amount_cents FROM referrals WHERE referrer_id=$1",[id])).rows[0];
  const amounts={pending:0,available:0,requested:0,completed:0,voided:0};
  const items=entries.map(e=>{
    const done=e.settlement_status==="completed";
    const status=done?"completed":e.voided_at?"voided":e.settlement_status==="requested"||e.settlement_status==="approved"?"requested":new Date(e.available_at).getTime()>Date.now()?"pending":"available";
    amounts[status]+=cents(e.amount_cents);
    return {id:e.id,kind:e.kind,amountCents:e.amount_cents,earnedAt:e.earned_at,availableAt:e.available_at,status,voidReason:e.void_reason||null,settlementStatus:e.settlement_status,review:done&&!!e.voided_at};
  });
  return {amounts,items,settlements,legacy:{count:legacy.count,amountCents:legacy.amount_cents},count:entries.length,minCents:MIN_FOUNDER_PAYOUT_CENTS,holdDays:REFERRAL_HOLD_DAYS};
}

// Verify each specific referred payment from Stripe before any manual
// disbursement/credit. A failure to read Stripe fails closed; no money is sent.
async function verifySource(stripe:Stripe, row:any):Promise<{ok:boolean;reason?:string;intent?:string}> {
  const session=await stripe.checkout.sessions.retrieve(row.checkout_session_id);
  if(!qualifyingMembershipCheckout(session)||Number(session.metadata?.userId)!==row.payer_id||session.metadata?.tier!==row.payer_tier) return {ok:false,reason:"Paid membership could not be confirmed"};
  let intent=objectId(session.payment_intent);
  if(!intent && session.mode==="subscription"){
    const invoiceId=objectId(session.invoice);
    if(!invoiceId)return {ok:false,reason:"No paid membership invoice"};
    const payments=await stripe.invoicePayments.list({invoice:invoiceId,limit:10});
    const paid=payments.data.find(p=>p.status==="paid" && p.currency==="usd" && p.amount_paid===MEMBERSHIP_PRICE_CENTS && p.payment.type==="payment_intent");
    intent=objectId(paid?.payment.payment_intent);
  }
  if(!intent)return {ok:false,reason:"Payment could not be reconciled"};
  const pi=await stripe.paymentIntents.retrieve(intent,{expand:["latest_charge"]});
  const charge=pi.latest_charge;
  if(pi.status!=="succeeded"||pi.amount_received!==MEMBERSHIP_PRICE_CENTS||pi.currency!=="usd"||!charge||typeof charge==="string"||!sourceChargeIsClean(charge))return {ok:false,intent,reason:"Payment refunded, disputed, incomplete, or not fully captured"};
  const refunds=await stripe.refunds.list({payment_intent:intent,limit:20});
  if(refunds.data.some(r=>r.status!=="failed"&&r.status!=="canceled"))return {ok:false,intent,reason:"Payment refund recorded"};
  const warnings=await stripe.radar.earlyFraudWarnings.list({payment_intent:intent,limit:1});
  if(warnings.data.length)return {ok:false,intent,reason:"Payment fraud warning"};
  return {ok:true,intent};
}

async function verifySettlement(stripe:Stripe, id:number, adminId:number){
  const before=(await pool.query("SELECT * FROM referral_settlements WHERE id=$1",[id])).rows[0];
  if(!before||!["requested","approved"].includes(before.status))fail(409,"This request is no longer open.");
  const rows=(await pool.query(`${ledgerSelect} WHERE e.settlement_id=$1 ORDER BY e.id`,[id])).rows;
  if(!rows.length||rows.reduce((sum,r)=>sum+cents(r.amount_cents),0)!==before.amount_cents)fail(409,"The settlement amount does not match its referrals.");
  if(rows.some(r=>r.voided_at)) fail(409,"A referred payment has been reversed or flagged. Reject this request and review the remaining earnings.");
  const checked:Array<{id:number;paymentId:number;result:Awaited<ReturnType<typeof verifySource>>}>=[];
  try{
    for(let i=0;i<rows.length;i+=5){
      const batch=await Promise.all(rows.slice(i,i+5).map(async row=>({id:row.id,paymentId:row.payment_id,result:await verifySource(stripe,row)})));
      checked.push(...batch);
    }
  }catch{fail(503,"Stripe verification is temporarily unavailable. No approval or transfer has been made.");}
  let invalid=false;
  await tx(async db=>{
    const s=(await db.query("SELECT * FROM referral_settlements WHERE id=$1 FOR UPDATE",[id])).rows[0];
    if(!s||!["requested","approved"].includes(s.status))fail(409,"The request changed. Reload before processing.");
    const kind=await memberKind(db,s.member_id);
    if(kind!==s.kind)fail(409,"The member's eligibility changed. Do not send payment.");
    const current=(await db.query("SELECT id,voided_at,amount_cents FROM referral_earnings WHERE settlement_id=$1 ORDER BY id FOR UPDATE",[id])).rows;
    if(current.length!==checked.length||current.some((r,i)=>r.id!==checked[i].id))fail(409,"The request changed. Reload before processing.");
    for(const {id:earnId,paymentId,result} of checked){
      if(result.intent)await db.query("UPDATE referral_paid_memberships SET stripe_payment_intent_id=COALESCE(stripe_payment_intent_id,$2) WHERE id=$1",[paymentId,result.intent]);
      if(!result.ok){
        invalid=true;
        await db.query("UPDATE referral_earnings SET voided_at=COALESCE(voided_at,NOW()),void_reason=COALESCE(void_reason,$2) WHERE id=$1",[earnId,result.reason]);
      }else await db.query("UPDATE referral_earnings SET verified_at=NOW() WHERE id=$1 AND voided_at IS NULL",[earnId]);
    }
    if(current.some(r=>r.voided_at))invalid=true;
    if(invalid){
      await db.query("UPDATE referral_settlements SET status='requested',verified_at=NULL,reviewed_at=NOW(),reviewed_by=$2 WHERE id=$1",[id,adminId]);
    }else{
      await db.query("UPDATE referral_settlements SET status='approved',verified_at=NOW(),reviewed_at=NOW(),reviewed_by=$2 WHERE id=$1",[id,adminId]);
    }
  });
  if(invalid)fail(409,"A referred payment failed verification. Do not send payment. Reject the request to return eligible earnings.");
}

export function registerReferralRewardRoutes(app:Express,stripe:Stripe) {
  app.get("/api/referral-rewards/me",requireAuth,api(async(_req,res)=>{
    const user=res.locals.user;
    const kind=rewardKindFor(user.membershipTier,user.isActive);
    if(!kind)fail(403,"Referral rewards are for eligible business members.");
    res.json(await getMemberSummary(user.id,kind));
  }));
  app.post("/api/referral-rewards/request-payout",requireAuth,jsonOnly,api(async(_req,res)=>{
    const user=res.locals.user;
    if(rewardKindFor(user.membershipTier,user.isActive)!=="cash")fail(403,"Cash rewards are for Founding Members only.");
    res.status(201).json(await openSettlement(user.id,"cash"));
  }));
  app.get("/api/admin/referral-rewards",requireAdmin,api(async(_req,res)=>{
    const settlements=await pool.query(`SELECT s.*,u.email,u.first_name,u.last_name,
      p.stripe_customer_id,p.stripe_subscription_id,
      COUNT(e.id)::int AS referral_count,
      COUNT(e.id) FILTER(WHERE e.voided_at IS NOT NULL)::int AS flagged_count
      FROM referral_settlements s JOIN users u ON u.id=s.member_id LEFT JOIN referral_paid_memberships p ON p.user_id=u.id
      LEFT JOIN referral_earnings e ON e.settlement_id=s.id
      GROUP BY s.id,u.id,p.id ORDER BY CASE s.status WHEN 'requested' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END,s.id DESC`);
    const annual=await pool.query(`SELECT u.id,u.email,u.first_name,u.last_name,COALESCE(SUM(e.amount_cents),0)::int AS amount_cents
      FROM referral_earnings e JOIN users u ON u.id=e.referrer_id WHERE e.kind='renewal' AND e.voided_at IS NULL AND e.settlement_id IS NULL
      AND e.available_at<=NOW() AND u.membership_tier='annual' AND u.is_active
      AND NOT EXISTS (SELECT 1 FROM referral_settlements s WHERE s.member_id=u.id AND s.status IN ('requested','approved'))
      GROUP BY u.id ORDER BY u.id`);
    const legacy=await pool.query(`SELECT u.id,u.email,u.first_name,u.last_name,COUNT(r.id)::int AS count,COALESCE(SUM(ROUND(r.credit_amount::numeric*100)),0)::int AS amount_cents
      FROM referrals r JOIN users u ON u.id=r.referrer_id GROUP BY u.id ORDER BY u.id`);
    res.json({settlements:settlements.rows,annual:annual.rows,legacy:legacy.rows});
  }));
  app.post("/api/admin/referral-rewards/prepare-renewal",requireAdmin,jsonOnly,api(async(req,res)=>{
    if(!validId(req.body.memberId))fail(400,"Invalid member.");
    res.status(201).json(await openSettlement(Number(req.body.memberId),"renewal"));
  }));
  app.post("/api/admin/referral-rewards/:id/verify",requireAdmin,jsonOnly,api(async(req,res)=>{
    if(!validId(req.params.id))fail(400,"Invalid request.");
    await verifySettlement(stripe,Number(req.params.id),res.locals.user.id);
    res.json({ok:true});
  }));
  app.post("/api/admin/referral-rewards/:id/reject",requireAdmin,jsonOnly,api(async(req,res)=>{
    const id=Number(req.params.id);
    const note=typeof req.body.note==="string"?req.body.note.trim().slice(0,240):"";
    if(!validId(id)||!note)fail(400,"Enter a reason.");
    await tx(async db=>{
      const s=(await db.query("SELECT status FROM referral_settlements WHERE id=$1 FOR UPDATE",[id])).rows[0];
      if(!s||!["requested","approved"].includes(s.status))fail(409,"Only an open and unpaid request can be rejected.");
      await db.query("UPDATE referral_earnings SET settlement_id=NULL WHERE settlement_id=$1",[id]);
      await db.query("UPDATE referral_settlements SET status='rejected',note=$2,reviewed_at=NOW(),reviewed_by=$3 WHERE id=$1",[id,note,res.locals.user.id]);
    });
    res.json({ok:true});
  }));
  app.post("/api/admin/referral-rewards/:id/complete",requireAdmin,jsonOnly,api(async(req,res)=>{
    const id=Number(req.params.id);
    const method=typeof req.body.method==="string"?req.body.method.trim().slice(0,50):"";
    const reference=typeof req.body.reference==="string"?req.body.reference.trim().slice(0,120):"";
    if(!validId(id)||!method||!reference)fail(400,"Enter method and external payout/credit reference. Do not enter bank details.");
    await tx(async db=>{
      const s=(await db.query("SELECT * FROM referral_settlements WHERE id=$1 FOR UPDATE",[id])).rows[0];
      if(!s||s.status!=="approved"||!s.verified_at)fail(409,"Verify and approve this request before recording a completed payment.");
      // This endpoint records an already completed external transfer/credit; it does not send money.
      // A payment reversed after manual disbursement remains in the audit history.
      const duplicate=await db.query("SELECT id FROM referral_settlements WHERE status='completed' AND lower(method)=lower($1) AND lower(reference)=lower($2)",[method,reference]);
      if(duplicate.rowCount)fail(409,"That payment reference is already recorded.");
      await db.query("UPDATE referral_settlements SET status='completed',completed_at=NOW(),completed_by=$2,method=$3,reference=$4 WHERE id=$1",[id,res.locals.user.id,method,reference]);
    });
    res.json({ok:true});
  }));
}
