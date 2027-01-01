import { useSyncExternalStore } from "react";
import { readReferralLinkParams } from "./referral-link-params";
export { referralPath } from "./referral-link-params";

function subscribe(callback: () => void) {
  window.addEventListener("hashchange", callback);
  window.addEventListener("popstate", callback);
  return () => {
    window.removeEventListener("hashchange", callback);
    window.removeEventListener("popstate", callback);
  };
}
function getSnapshot() {
  return JSON.stringify([window.location.hash, window.location.search]);
}

export function useReferralLinkParams() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, () => '["",""]');
  const [hash, search] = JSON.parse(snapshot) as [string, string];
  return readReferralLinkParams(hash, search);
}
