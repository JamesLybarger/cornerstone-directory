import type { Express, Request, Response, NextFunction } from "express";
import type Stripe from "stripe";
import { z } from "zod";
import { pool, storage } from "./storage";
import { currentUser, hashPassword, requireAuth, requireAdmin } from "./auth";
import { CHURCH_PRICE_CENTS, CHURCH_CAMPAIGN, CHURCH_TERMS_VERSION, churchInitialStatus, isVerifiedChurchPayment } from "@shared/church-policy";

const text = (max: number) => z.string().trim().max(max);
const required = (max: number) => text(max).min(1);
const httpsUrl = text(500).refine(s => !s || /^https:\/\//i.test(s) && URL.canParse(s), "Enter a valid https:// URL");
const publicEmail = text(254).refine(s => !s || z.string().email().safeParse(s).success, "Enter a valid email");
const editable = z.object({
  pastor_name: required(120), website: httpsUrl, public_email: publicEmail,
  phone: text(40), service_times: text(200), description: required(1500), logo_url: httpsUrl,
});
const application = editable.extend({
  church_name: required(160), address: required(200), city: required(100),
  zip: z.string().trim().regex(/^\d{5}(?:-\d{4})?$/, "Enter a valid ZIP code"),
  listing_choice: z.enum(["paid","organizing"]),
  participation: text(500).default(""), participating: z.literal(true),
  terms: z.literal(true), authorized: z.literal(true),
}).refine(d => d.listing_choice !== "organizing" || d.participation.length > 0, {message:"Please describe your organizing role.",path:["participation"]});
const account = z.object({
  firstName: required(100), lastName: required(100),
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8).max(128),
});
const publicColumns = "id,church_name,pastor_name,address,city,state,zip,website,public_email,phone,service_times,description,logo_url";
const privateColumns = publicColumns + ",status,amount_cents,participation,created_at";
const editKeys = ["pastor_name","website","public_email","phone","service_times","description","logo_url"] as const;
function id(value: unknown) {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}
function fail(res: Response, code: number, error: string) { return res.status(code).json({ error }); }
function originCheck(req: Request, res: Response, next: NextFunction) {
  if (req.get("sec-fetch-site") === "cross-site") return fail(res, 403, "Cross-site request blocked.");
  const origin = req.get("origin");
  const allowed = new Set([req.protocol + "://" + req.get("host"), process.env.APP_URL?.replace(/\/$/, "")]);
  if (origin && !allowed.has(origin)) return fail(res, 403, "Cross-site request blocked.");
  next();
}
function err(res: Response, error: unknown) {
  if (typeof error === "object" && error && "code" in error && error.code === "23505") return fail(res, 409, "This church location or account is already registered. Sign in or contact us.");
  console.error("[Church] Request failed", error instanceof Error ? error.name : "unknown");
  return fail(res, 500, "We could not complete your request. Please try again or contact support.");
}

export function registerChurchRoutes(app: Express, stripe: Stripe, appUrl: string) {
  app.get("/api/churches", async (_req, res) => {
    try {
      const result = await pool.query("SELECT " + publicColumns + " FROM church_listings WHERE status IN ('active_paid','active_complimentary') ORDER BY church_name");
      res.json(result.rows);
    } catch (e) { err(res,e); }
  });
  app.get("/api/churches/my", requireAuth, async (_req, res) => {
    try {
      res.json((await pool.query("SELECT " + privateColumns + " FROM church_listings WHERE owner_id=$1 ORDER BY id DESC", [res.locals.user.id])).rows);
    } catch (e) { err(res,e); }
  });
  app.post("/api/churches/apply", originCheck, async (req, res) => {
    try {
      const parsed = application.safeParse(req.body?.listing);
      if (!parsed.success) return fail(res, 400, parsed.error.issues[0]?.message || "Invalid application.");
      let user = await currentUser(req);
      if (!user) {
        const a = account.safeParse(req.body?.account);
        if (!a.success) return fail(res,400,a.error.issues[0]?.message || "Enter your account details.");
        if (await storage.getUserByEmail(a.data.email)) return fail(res,409,"This email is registered. Sign in to apply using your existing account.");
        user = await storage.createUser({
          ...a.data, password: await hashPassword(a.data.password),
          businessName: null, state: "AZ", city: parsed.data.city,
          phone: null, bio: null, avatarUrl: null, role: "member", membershipTier: "free",
          membershipPrice: 0, referralCode: null, referredBy: null, referralCredit: 0,
        }, false);
        req.session.userId = user.id;
      }
      if (!user.isActive) return fail(res,403,"This account is not active.");
      const d = parsed.data;
      const result = await pool.query(
        "INSERT INTO church_listings (owner_id,church_name,pastor_name,address,city,state,zip,website,public_email,phone,service_times,description,logo_url,participation,terms_version,status) VALUES ($1,$2,$3,$4,$5,'AZ',$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id,status",
        [user.id,d.church_name,d.pastor_name,d.address,d.city,d.zip,d.website,d.public_email,d.phone,d.service_times,d.description,d.logo_url,d.listing_choice==="organizing" ? "Complimentary organizing church request: "+d.participation : "Self-certified participating Awake AZ church.",CHURCH_TERMS_VERSION,churchInitialStatus(d.listing_choice)]
      );
      res.status(201).json(result.rows[0]);
    } catch (e) { err(res,e); }
  });
  app.put("/api/churches/:id", originCheck, requireAuth, async (req,res) => {
    try {
      if (!res.locals.user.isActive) return fail(res,403,"This account is not active.");
      const listingId = id(req.params.id);
      const d = editable.safeParse(req.body);
      if (!listingId || !d.success) return fail(res,400,d.success ? "Invalid listing." : (d.error.issues[0]?.message || "Invalid details."));
      const sets = editKeys.map((k,i) => k + "=$" + (i+1)).join(",");
      const result = await pool.query("UPDATE church_listings SET " + sets + ",updated_at=NOW()::TEXT WHERE id=$8 AND owner_id=$9 AND status IN ('pending','approved','active_paid','active_complimentary') RETURNING id",
        [...editKeys.map(k => d.data[k]), listingId, res.locals.user.id]);
      if (!result.rowCount) return fail(res,404,"Listing not found or not editable.");
      res.json({ ok:true });
    } catch(e) { err(res,e); }
  });
  app.get("/api/admin/churches", requireAdmin, async (_req,res) => {
    try {
      const result = await pool.query("SELECT c.*,u.email AS account_email FROM church_listings c JOIN users u ON u.id=c.owner_id ORDER BY c.created_at DESC");
      res.json(result.rows.map(({checkout_session_id,payment_intent_id,checkout_attempt,...safe})=>safe));
    } catch(e) { err(res,e); }
  });
  app.post("/api/admin/churches/:id/review", originCheck, requireAdmin, async (req,res) => {
    try {
      const listingId=id(req.params.id);
      const action=z.enum(["approve_paid","grant_complimentary","decline","remove_listing"]).safeParse(req.body?.action);
      if(!listingId || !action.success) return fail(res,400,"Invalid review action.");
      const status=action.data==="approve_paid"?"approved":action.data==="grant_complimentary"?"active_complimentary":"declined";
      // Removal hides a listing while retaining its payment and audit record.
      // Complimentary grants remain restricted to manually reviewed requests.
      const result = action.data==="remove_listing"
        ? await pool.query("UPDATE church_listings SET status='declined', reviewed_by=$1, updated_at=NOW()::TEXT WHERE id=$2 AND status IN ('active_paid','active_complimentary') RETURNING id,status", [res.locals.user.id,listingId])
        : await pool.query("UPDATE church_listings SET status=$1, reviewed_by=$2, updated_at=NOW()::TEXT WHERE id=$3 AND status='pending' AND checkout_session_id IS NULL RETURNING id,status", [status,res.locals.user.id,listingId]);
      if(!result.rowCount) return fail(res,409,"This listing is no longer eligible for that action.");
      res.json(result.rows[0]);
    } catch(e) { err(res,e); }
  });
  app.post("/api/churches/:id/checkout", originCheck, requireAuth, async (req,res) => {
    // Do not collect payment if confirmation cannot be authenticated.
    if (!process.env.STRIPE_WEBHOOK_SECRET) return fail(res,503,"Payment confirmation is not configured yet. Please try again later.");
    const listingId=id(req.params.id);
    if(!listingId) return fail(res,400,"Invalid listing.");
    const client=await pool.connect().catch(()=>null);
    if(!client) return fail(res,503,"Payment temporarily unavailable.");
    try {
      await client.query("BEGIN");
      const listing=(await client.query("SELECT * FROM church_listings WHERE id=$1 AND owner_id=$2 FOR UPDATE",[listingId,res.locals.user.id])).rows[0];
      if(!listing || listing.status!=="approved" || !res.locals.user.isActive) {
        await client.query("ROLLBACK"); return fail(res,409,"Only unpaid participating church listings ready for checkout can be purchased.");
      }
      let attempt=listing.checkout_attempt;
      if(listing.checkout_session_id) {
        const previous=await stripe.checkout.sessions.retrieve(listing.checkout_session_id);
        if(previous.status==="open" && previous.url) {
          await client.query("COMMIT"); return res.json({url:previous.url});
        }
        if(previous.status!=="expired") {
          await client.query("ROLLBACK"); return fail(res,409,"This payment is being confirmed. Refresh your church dashboard shortly.");
        }
        attempt++;
      }
      const session=await stripe.checkout.sessions.create({
        mode:"payment", payment_method_types:["card"], adaptive_pricing:{enabled:false}, customer_email:res.locals.user.email,
        metadata:{purpose:"church_listing",campaign:CHURCH_CAMPAIGN,listingId:String(listingId),ownerId:String(res.locals.user.id)},
        success_url:appUrl+"/#/church-dashboard?payment=success",
        cancel_url:appUrl+"/#/church-dashboard?payment=cancelled",
        line_items:[{quantity:1,price_data:{currency:"usd",unit_amount:CHURCH_PRICE_CENTS,product_data:{name:"Cornerstone Directory — Arizona Church Lifetime Listing",description:"One-time non-refundable church listing (except as required by law or applicable covered exceptions). No annual renewal or referral credits."}}}],
      },{idempotencyKey:"church-listing-"+listingId+"-"+attempt});
      if(!session.url) throw new Error("Checkout URL unavailable");
      await client.query("UPDATE church_listings SET checkout_session_id=$1,checkout_attempt=$2,updated_at=NOW()::TEXT WHERE id=$3",[session.id,attempt,listingId]);
      await client.query("COMMIT");
      res.json({url:session.url});
    } catch(e) {
      await client.query("ROLLBACK").catch(()=>{});
      err(res,e);
    } finally { client.release(); }
  });
}

// Called only after the existing Stripe signature verification.
export async function applyChurchStripeEvent(event: Stripe.Event): Promise<boolean> {
  if(event.type==="checkout.session.completed" || event.type==="checkout.session.async_payment_succeeded") {
    const session=event.data.object;
    if(session.metadata?.purpose!=="church_listing") return false;
    const listingId=id(session.metadata.listingId), ownerId=id(session.metadata.ownerId);
    if(!listingId || !ownerId || !isVerifiedChurchPayment(session)) return true;
    const intent=typeof session.payment_intent==="string" ? session.payment_intent : session.payment_intent?.id;
    if(!intent) throw new Error("Church payment intent missing");
    const result=await pool.query(
      "UPDATE church_listings SET status='active_paid',amount_cents=$1,payment_intent_id=$2,updated_at=NOW()::TEXT WHERE id=$3 AND owner_id=$4 AND checkout_session_id=$5 AND status='approved' RETURNING id",
      [CHURCH_PRICE_CENTS,intent,listingId,ownerId,session.id]
    );
    if(!result.rowCount) {
      const existing=(await pool.query("SELECT status,payment_intent_id FROM church_listings WHERE id=$1 AND owner_id=$2 AND checkout_session_id=$3",[listingId,ownerId,session.id])).rows[0];
      if(!existing || existing.payment_intent_id!==intent || !["active_paid","refunded","declined"].includes(existing.status)) throw new Error("Church checkout does not match an approved listing");
    }
    return true;
  }
  if(event.type==="charge.refunded") {
    const charge=event.data.object;
    const intent=typeof charge.payment_intent==="string"?charge.payment_intent:charge.payment_intent?.id;
    if(intent && charge.refunded) {
      const result=await pool.query("UPDATE church_listings SET status='refunded',updated_at=NOW()::TEXT WHERE payment_intent_id=$1 AND status IN ('active_paid','declined') RETURNING id",[intent]);
      return !!result.rowCount;
    }
  }
  return false;
}
