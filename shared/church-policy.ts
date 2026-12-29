export const CHURCH_PRICE_CENTS = 2999;
export const CHURCH_TERMS_VERSION = "2026-12-29-v1";
export const CHURCH_CAMPAIGN = "arizona-awake-az";
export const CHURCH_ACTIVE = ["active_paid", "active_complimentary"] as const;

// The church entitlement is stored separately; these are the only business tiers.
export function isBusinessMember(tier: string | null | undefined): boolean {
  return tier === "founding" || tier === "annual";
}
export function isVerifiedChurchPayment(session: {
  mode: string | null; payment_status: string; amount_total: number | null;
  currency: string | null; metadata: Record<string, string> | null;
}): boolean {
  return session.metadata?.purpose === "church_listing" &&
    session.metadata?.campaign === CHURCH_CAMPAIGN &&
    session.mode === "payment" && session.payment_status === "paid" &&
    session.amount_total === CHURCH_PRICE_CENTS && session.currency === "usd";
}
