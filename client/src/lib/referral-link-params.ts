// Shared links use a hash router: /#/register?ref=CODE.
// Accept conventional query parameters too, with hash values taking precedence.
export function readReferralLinkParams(hash: string, search: string) {
  const i = hash.indexOf("?");
  const inner = new URLSearchParams(i >= 0 ? hash.slice(i + 1) : "");
  const outer = new URLSearchParams(search);
  const ref = inner.get("ref") ?? outer.get("ref") ?? "";
  return {
    referralCode: ref.trim(),
    isFreeSignup: (inner.get("free") ?? outer.get("free")) === "1",
  };
}

export function referralPath(path: string, code: string) {
  return code ? path + "?" + new URLSearchParams({ ref: code }).toString() : path;
}
