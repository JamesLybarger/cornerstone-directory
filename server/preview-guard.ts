import { createHash, timingSafeEqual } from "node:crypto";
import type { RequestHandler } from "express";

// This module belongs to the temporary preview branch only.
export function previewGuard(password: string): RequestHandler {
  if (password.length < 20) throw new Error("Preview access password must be at least 20 characters.");
  const digest = (value: string) => createHash("sha256").update(value).digest();
  const expected = digest("preview:" + password);
  return (req, res, next) => {
    res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
    res.setHeader("Cache-Control", "no-store");
    // Stripe cannot send Basic credentials. The exact endpoint still validates
    // the signed payload against its separate test webhook secret.
    if (req.method === "POST" && req.path === "/api/stripe/webhook" && req.get("stripe-signature")) return next();
    const authorization = req.get("authorization") || "";
    const presented = authorization.startsWith("Basic ")
      ? Buffer.from(authorization.slice(6), "base64").toString("utf8") : "";
    if (timingSafeEqual(digest(presented), expected)) return next();
    res.setHeader("WWW-Authenticate", 'Basic realm="Cornerstone private test preview", charset="UTF-8"');
    return res.status(401).type("text/plain").send("Private testing preview. Sign in to continue.");
  };
}
