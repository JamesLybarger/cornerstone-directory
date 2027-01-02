// Shared referral URLs use the hash router. Explicit hash parameters win
// over traditional query parameters, including the previous share-link format.
export function readReferralLinkParams(hash: string, search: string) {
  const i = hash.indexOf("?");
  const inner = new URLSearchParams(i >= 0 ? hash.slice(i + 1) : "");
  const outer = new URLSearchParams(search);
  const ref = inner.get("ref") ?? outer.get("ref") ?? "";
  return {
    referralCode: ref.trim().slice(0, 80),
    isFreeSignup: (inner.get("free") ?? outer.get("free")) === "1",
  };
}

export function referralPath(path: string, code: string) {
  if (!code) return path;
  const i = path.indexOf("?");
  const base = i < 0 ? path : path.slice(0, i);
  const query = new URLSearchParams(i < 0 ? "" : path.slice(i + 1));
  query.set("ref", code);
  return base + "?" + query.toString();
}

export function referralLandingPath(code: string) {
  return referralPath("/", code);
}

// The explicit join flag differentiates a deliberate registration action
// from a previously shared /register?ref=... affiliate link.
export function referralRegistrationPath(code: string, free = false) {
  const params = new URLSearchParams();
  if (free) params.set("free", "1");
  if (code) {
    params.set("ref", code);
    params.set("join", "1");
  }
  return "/register" + (params.size ? "?" + params.toString() : "");
}

export function legacyReferralLanding(hash: string, search: string) {
  const path = hash.replace(/^#/, "").split("?")[0] || "/";
  if (path !== "/register") return null;
  const { referralCode, isFreeSignup } = readReferralLinkParams(hash, search);
  const i = hash.indexOf("?");
  const params = new URLSearchParams(i >= 0 ? hash.slice(i + 1) : "");
  if (!referralCode || isFreeSignup || params.get("join") === "1") return null;
  return referralLandingPath(referralCode);
}

export function canCaptureReferral(hash: string) {
  const path = hash.replace(/^#/, "").split("?")[0] || "/";
  return ["/", "/register", "/membership"].includes(path);
}

export function resolveReferralCode(explicit: string, saved: string) {
  return explicit || saved;
}
