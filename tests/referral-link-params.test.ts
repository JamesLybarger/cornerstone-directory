import { test } from "node:test";
import assert from "node:assert/strict";
import { readReferralLinkParams, referralPath } from "../client/src/lib/referral-link-params.ts";

test("existing dashboard referral links populate registration", () => {
  assert.equal(readReferralLinkParams("#/register?ref=LINKTEST2027", "").referralCode, "LINKTEST2027");
});
test("traditional query and hash query are supported, hash wins", () => {
  assert.equal(readReferralLinkParams("#/register", "?ref=OUTER").referralCode, "OUTER");
  assert.equal(readReferralLinkParams("#/register?ref=INNER", "?ref=OUTER").referralCode, "INNER");
});
test("encoded codes and no-code routes", () => {
  assert.equal(readReferralLinkParams("#/register?ref=AB%2B%2F%3D", "").referralCode, "AB+/=");
  assert.deepEqual(readReferralLinkParams("#/register", ""), {referralCode:"",isFreeSignup:false});
});
test("existing free signup stays free; unrelated church parameter is not a referral", () => {
  assert.equal(readReferralLinkParams("#/register?free=1", "").isFreeSignup, true);
  assert.equal(readReferralLinkParams("#/membership?church=1", "").referralCode, "");
  assert.equal(readReferralLinkParams("#/register?ref=ABC", "").isFreeSignup, false);
});
test("signed-in free account continues with the same referral code", () => {
  const code = "ABC+123";
  assert.equal(readReferralLinkParams("#"+referralPath("/membership", code), "").referralCode, code);
  assert.equal(referralPath("/membership", ""), "/membership");
});
