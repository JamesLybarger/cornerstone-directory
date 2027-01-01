export const REFERRAL_REWARD_CENTS = 499;
export const MIN_FOUNDER_PAYOUT_CENTS = 2495;
export const REFERRAL_HOLD_DAYS = 30;
export const MEMBERSHIP_PRICE_CENTS = 5999;
export type RewardKind = "cash" | "renewal";
export function rewardKindFor(tier: unknown, active: unknown): RewardKind | null {
  if (active !== true) return null;
  return tier === "founding" ? "cash" : tier === "annual" ? "renewal" : null;
}
export function qualifyingMembershipCheckout(s: {
  mode?: string|null; payment_status?: string|null; amount_total?: number|null;
  currency?: string|null; livemode?: boolean; metadata?: Record<string,string>|null;
}) {
  const m=s.metadata;
  return !!m && (!m.purpose || m.purpose === "business_membership") &&
    /^[1-9][0-9]*$/.test(m.userId || "") && Number.isSafeInteger(Number(m.userId)) &&
    (m.tier === "founding" ? s.mode === "payment" : m.tier === "annual" && s.mode === "subscription") &&
    s.payment_status === "paid" && s.amount_total === MEMBERSHIP_PRICE_CENTS &&
    s.currency === "usd" && s.livemode === true;
}
export function canRequestSettlement(kind: RewardKind, available: number) {
  return Number.isSafeInteger(available) && available >= (kind === "cash" ? MIN_FOUNDER_PAYOUT_CENTS : REFERRAL_REWARD_CENTS);
}
export function sourceChargeIsClean(charge: {paid?:boolean;captured?:boolean;currency?:string;amount_captured?:number;amount_refunded?:number;refunded?:boolean;disputed?:boolean;status?:string}) {
  return charge.paid === true && charge.captured === true && charge.currency === "usd" &&
    charge.amount_captured === MEMBERSHIP_PRICE_CENTS && charge.amount_refunded === 0 &&
    charge.refunded === false && charge.disputed === false && charge.status === "succeeded";
}
