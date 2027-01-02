import { useEffect, useSyncExternalStore } from "react";
import { canCaptureReferral, legacyReferralLanding, readReferralLinkParams, resolveReferralCode } from "./referral-link-params";
export { referralPath, referralLandingPath, referralRegistrationPath } from "./referral-link-params";

const REFERRAL_KEY = "cornerstone.referral-journey.v1";
let sessionFallback = "";

function readSavedReferral() {
  try { return window.sessionStorage.getItem(REFERRAL_KEY) || sessionFallback; }
  catch { return sessionFallback; }
}

export function captureReferral() {
  if (!canCaptureReferral(window.location.hash)) return;
  const { referralCode } = readReferralLinkParams(window.location.hash, window.location.search);
  if (!referralCode) return;
  sessionFallback = referralCode;
  try { window.sessionStorage.setItem(REFERRAL_KEY, referralCode); } catch { /* same-tab memory fallback */ }
}

export function clearReferralLink() {
  sessionFallback = "";
  try { window.sessionStorage.removeItem(REFERRAL_KEY); } catch { /* same-tab memory fallback */ }
}

// Mounted once, before the page routes. Existing affiliate URLs are preserved
// as entry points, but become the video-first landing URL without a history loop.
export function ReferralJourney() {
  useEffect(() => {
    const sync = () => {
      captureReferral();
      const landing = legacyReferralLanding(window.location.hash, window.location.search);
      if (landing) window.location.replace("#" + landing);
    };
    sync();
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
    };
  }, []);
  return null;
}

function subscribe(callback: () => void) {
  window.addEventListener("hashchange", callback);
  window.addEventListener("popstate", callback);
  return () => {
    window.removeEventListener("hashchange", callback);
    window.removeEventListener("popstate", callback);
  };
}
function getSnapshot() {
  return JSON.stringify([window.location.hash, window.location.search, readSavedReferral()]);
}

export function useReferralLinkParams() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, () => '["","",""]');
  const [hash, search, saved] = JSON.parse(snapshot) as [string, string, string];
  const explicit = readReferralLinkParams(hash, search);
  return {
    ...explicit,
    referralCode: resolveReferralCode(explicit.referralCode, saved),
  };
}
