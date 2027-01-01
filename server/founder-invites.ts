import type { Express, Request, Response, NextFunction } from "express";
import type { PoolClient } from "pg";
import { pool } from "./storage";
import { hashPassword, requireAdmin } from "./auth";
import { emailForInvite, isInviteEmail, makeFounderCode, founderCodeHash, canGrantFounder, hasFounderCapacity, founderReferralCode, INVITATION_DAYS } from "./founder-invite-policy";

class InviteError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

function fail(status: number, message: string): never { throw new InviteError(status, message); }

async function transaction<T>(fn: (db: PoolClient) => Promise<T>): Promise<T> {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    // All invitation operations take locks in the same order. The users lock also
    // serializes capacity checks against concurrent paid upgrades and account creation.
    await db.query("LOCK TABLE founder_invitations IN SHARE ROW EXCLUSIVE MODE");
    await db.query("LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE");
    const result = await fn(db);
    await db.query("COMMIT");
    return result;
  } catch (error) {
    await db.query("ROLLBACK").catch(() => {});
    throw error;
  } finally { db.release(); }
}

async function checkCapacity(db: PoolClient) {
  const count = await db.query("SELECT COUNT(*)::int AS count FROM users WHERE membership_tier IN ('founding','annual')");
  if (!hasFounderCapacity(count.rows[0].count)) fail(409, "All Founding Member spots are filled. Contact Cornerstone Directory.");
}

async function activateExisting(db: PoolClient, user: any) {
  if (!canGrantFounder(user)) fail(409, "This invitation is for an active free member account only.");
  await db.query("UPDATE users SET membership_tier='founding', membership_price=0, referral_code=COALESCE(NULLIF(referral_code,''),$2) WHERE id=$1", [user.id, founderReferralCode(user.first_name, user.id)]);
  return user.id as number;
}

function api(fn: (req: Request, res: Response) => Promise<unknown>) {
  return async (req: Request, res: Response) => {
    res.set("Cache-Control", "no-store");
    try { await fn(req, res); }
    catch (error) {
      if (error instanceof InviteError) return res.status(error.status).json({ error: error.message });
      // Never log codes, passwords, email addresses, or database query arguments.
      console.error("[Founder invitations] Request failed");
      return res.status(500).json({ error: "Unable to complete this request. Please try again." });
    }
  };
}

// JSON-only writes prevent cross-site form submissions to admin endpoints.
function jsonOnly(req: Request, res: Response, next: NextFunction) {
  if (!req.is("application/json")) return res.status(415).json({ error: "JSON required" });
  if (req.get("sec-fetch-site") === "cross-site") return res.status(403).json({ error: "Cross-site request blocked" });
  next();
}

const attempts = new Map<string, {count: number; until: number}>();
function limitRedemption(req: Request, res: Response, next: NextFunction) {
  const now = Date.now();
  if (attempts.size > 5000) for (const [key, value] of attempts) if (value.until <= now) attempts.delete(key);
  if (attempts.size > 10000) return res.status(429).json({error: "Please try again later."});
  const ip = req.ip || "unknown";
  let attempt = attempts.get(ip);
  if (!attempt || attempt.until <= now) {
    attempt = {count: 0, until: now + 15 * 60 * 1000};
    attempts.set(ip, attempt);
  }
  if (++attempt.count > 12) return res.status(429).json({error: "Too many attempts. Please wait 15 minutes."});
  next();
}

export async function registerFounderInviteRoutes(app: Express) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS founder_invitations (
      id SERIAL PRIMARY KEY,
      email TEXT NOT NULL,
      code_hash TEXT NOT NULL UNIQUE,
      source TEXT NOT NULL DEFAULT 'invite' CHECK (source IN ('invite','direct')),
      created_by INTEGER NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      expires_at TIMESTAMPTZ NOT NULL,
      redeemed_at TIMESTAMPTZ,
      redeemed_user_id INTEGER,
      revoked_at TIMESTAMPTZ
    )
  `);

  app.get("/api/admin/founder-invites", requireAdmin, api(async (_req, res) => {
    const list = await pool.query(`
      SELECT id,email,source,created_at,expires_at,redeemed_at,
        CASE WHEN redeemed_at IS NOT NULL THEN 'redeemed'
          WHEN revoked_at IS NOT NULL THEN 'revoked'
          WHEN expires_at <= NOW() THEN 'expired' ELSE 'pending' END AS status
      FROM founder_invitations ORDER BY id DESC
    `);
    res.json(list.rows);
  }));

  app.post("/api/admin/founder-invites", requireAdmin, jsonOnly, api(async (req, res) => {
    const email = emailForInvite(req.body.email);
    if (!isInviteEmail(email)) fail(400, "Enter a valid recipient email.");
    const code = makeFounderCode();
    const result = await transaction(async db => {
      await checkCapacity(db);
      const existing = await db.query("SELECT id,role,membership_tier,is_active FROM users WHERE lower(email)=$1", [email]);
      if (existing.rows.length > 0 && !canGrantFounder(existing.rows[0])) fail(409, "That account already has membership or is ineligible.");
      const pending = await db.query("SELECT id FROM founder_invitations WHERE email=$1 AND redeemed_at IS NULL AND revoked_at IS NULL AND expires_at>NOW()", [email]);
      if (pending.rows.length) fail(409, "An active invitation already exists. Revoke it before creating another.");
      const result = await db.query("INSERT INTO founder_invitations (email,code_hash,created_by,expires_at) VALUES ($1,$2,$3,NOW()+$4*INTERVAL '1 day') RETURNING id,email,expires_at",
        [email, founderCodeHash(code), res.locals.user.id, INVITATION_DAYS]);
      return result.rows[0];
    });
    res.status(201).json({ ...result, code });
  }));

  app.post("/api/admin/founder-invites/:id/revoke", requireAdmin, jsonOnly, api(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) fail(400, "Invalid invitation.");
    await transaction(async db => {
      const result = await db.query("UPDATE founder_invitations SET revoked_at=NOW() WHERE id=$1 AND redeemed_at IS NULL AND revoked_at IS NULL AND expires_at>NOW()", [id]);
      if (!result.rowCount) fail(409, "Only a pending invitation can be revoked.");
    });
    res.json({ ok: true });
  }));

  app.post("/api/admin/founder-invites/grant", requireAdmin, jsonOnly, api(async (req, res) => {
    const id = Number(req.body.userId);
    if (!Number.isSafeInteger(id) || id < 1) fail(400, "Invalid member.");
    await transaction(async db => {
      const result = await db.query("SELECT * FROM users WHERE id=$1", [id]);
      const user = result.rows[0];
      if (!user) fail(404, "Member not found.");
      await checkCapacity(db);
      await activateExisting(db, user);
      const email = emailForInvite(user.email);
      await db.query("UPDATE founder_invitations SET revoked_at=NOW() WHERE email=$1 AND redeemed_at IS NULL AND revoked_at IS NULL", [email]);
      await db.query("INSERT INTO founder_invitations (email,code_hash,source,created_by,expires_at,redeemed_at,redeemed_user_id) VALUES ($1,$2,'direct',$3,NOW(),NOW(),$4)", [email, founderCodeHash(makeFounderCode()), res.locals.user.id, id]);
    });
    res.json({ok:true});
  }));

  app.post("/api/founder-invite/redeem", jsonOnly, limitRedemption, api(async (req, res) => {
    const hash = founderCodeHash(req.body.code);
    if (!hash) fail(400, "Enter a valid complimentary Founder invitation code.");
    const sessionId = req.session.userId;
    const email = emailForInvite(req.body.email);
    const firstName = typeof req.body.firstName === "string" ? req.body.firstName.trim() : "";
    const lastName = typeof req.body.lastName === "string" ? req.body.lastName.trim() : "";
    const businessName = typeof req.body.businessName === "string" ? req.body.businessName.trim() : "";
    const password = req.body.password;
    if (!sessionId && (!isInviteEmail(email) || !firstName || firstName.length > 100 || !lastName || lastName.length > 100 || businessName.length > 200 || typeof password !== "string" || password.length < 8 || password.length > 256)) {
      fail(400, "Enter your invited email, name, and a password of 8–256 characters.");
    }
    const passwordHash = sessionId ? null : await hashPassword(password);
    const id = await transaction(async db => {
      const sessionUser = sessionId ? (await db.query("SELECT * FROM users WHERE id=$1", [sessionId])).rows[0] : null;
      if (sessionId && !sessionUser) fail(401, "Sign in again before redeeming your invitation.");
      const recipientEmail = sessionUser ? emailForInvite(sessionUser.email) : email;
      const invite = (await db.query("SELECT id FROM founder_invitations WHERE code_hash=$1 AND email=$2 AND redeemed_at IS NULL AND revoked_at IS NULL AND expires_at>NOW()", [hash, recipientEmail])).rows[0];
      if (!invite) fail(400, "This invitation is invalid, expired, already used, or linked to a different email.");
      await checkCapacity(db);
      let id: number;
      if (sessionUser) {
        id = await activateExisting(db, sessionUser);
      } else {
        if ((await db.query("SELECT id FROM users WHERE lower(email)=$1", [recipientEmail])).rowCount) {
          fail(409, "An account with this email already exists. Sign in first, then reopen your invitation.");
        }
        const created = await db.query("INSERT INTO users (email,password,first_name,last_name,business_name,role,membership_tier,membership_price) VALUES ($1,$2,$3,$4,$5,'member','founding',0) RETURNING id",
          [recipientEmail, passwordHash, firstName, lastName, businessName || null]);
        id = created.rows[0].id;
        await db.query("UPDATE users SET referral_code=$1 WHERE id=$2", [founderReferralCode(firstName,id), id]);
      }
      await db.query("UPDATE founder_invitations SET redeemed_at=NOW(),redeemed_user_id=$2 WHERE id=$1", [invite.id,id]);
      return id;
    });
    req.session.userId = id;
    res.json({ok:true});
  }));
}
