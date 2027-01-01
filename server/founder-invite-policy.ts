import { createHash, randomBytes } from "node:crypto";

export const FOUNDING_LIMIT = 500;
export const INVITATION_DAYS = 30;
export const emailForInvite = (value: unknown) => typeof value === "string" ? value.trim().toLowerCase() : "";
export const isInviteEmail = (email: string) => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

export function makeFounderCode() {
  return "CD-F-" + randomBytes(16).toString("hex").toUpperCase();
}

export function founderCodeHash(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 80) return null;
  const code = value.trim().toUpperCase();
  return /^CD-F-[A-F0-9]{32}$/.test(code) ? createHash("sha256").update(code).digest("hex") : null;
}

export function canGrantFounder(user: { role: string; membership_tier: string; is_active: boolean }) {
  return user.role === "member" && user.membership_tier === "free" && user.is_active === true;
}

export function hasFounderCapacity(count: number) {
  return count >= 0 && count < FOUNDING_LIMIT;
}

export function founderReferralCode(firstName: string, id: number) {
  return firstName.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4) + id;
}
