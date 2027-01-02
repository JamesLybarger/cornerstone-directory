import { test } from "node:test";
import assert from "node:assert/strict";
import { readReferralLinkParams, referralPath, referralLandingPath, legacyReferralLanding, referralRegistrationPath, canCaptureReferral, resolveReferralCode } from "../client/src/lib/referral-link-params.ts";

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

test("Pearson legacy link lands on the video-first homepage", () => {
  assert.equal(legacyReferralLanding("#/register?ref=DEB10", ""), "/?ref=DEB10");
  assert.equal(referralLandingPath("DEB10"), "/?ref=DEB10");
  assert.equal(legacyReferralLanding("#/?ref=DEB10", ""), null);
});
test("membership join carries the referral through without redirecting back to the homepage", () => {
  const path = referralRegistrationPath("DEB10");
  assert.equal(readReferralLinkParams("#" + path, "").referralCode, "DEB10");
  assert.equal(legacyReferralLanding("#" + path, ""), null);
  assert.equal(referralRegistrationPath(""), "/register");
});
test("standard church category query is preserved; Awake AZ routes aren't captured", () => {
  const standardChurch = referralPath("/membership?church=1", "DEB10");
  assert.equal(standardChurch, "/membership?church=1&ref=DEB10");
  assert.equal(canCaptureReferral("#/arizona-church-initiative?ref=DEB10"), false);
  assert.equal(canCaptureReferral("#/founder-invite?ref=DEB10"), false);
  assert.equal(legacyReferralLanding("#/founder-invite?ref=DEB10", ""), null);
});
test("free signup remains direct and doesn't enter the paid launch flow", () => {
  const free = referralRegistrationPath("DEB10", true);
  assert.equal(readReferralLinkParams("#" + free, "").isFreeSignup, true);
  assert.equal(legacyReferralLanding("#" + free, ""), null);
  assert.equal(legacyReferralLanding("#/register?free=1&ref=DEB10", ""), null);
});
test("browsing retains the session referral; a new explicit referral takes precedence", () => {
  assert.equal(resolveReferralCode("", "DEB10"), "DEB10");
  assert.equal(resolveReferralCode("NEW42", "DEB10"), "NEW42");
  assert.equal(resolveReferralCode("", ""), "");
});
