import { test } from "node:test";
import assert from "node:assert/strict";
import { emailForInvite, isInviteEmail, makeFounderCode, founderCodeHash, hasFounderCapacity, canGrantFounder, founderReferralCode } from "../server/founder-invite-policy.ts";
test("invitation codes use unique random values and case-insensitive hashed matching", () => {
  const code = makeFounderCode();
  assert.match(code, /^CD-F-[A-F0-9]{32}$/);
  assert.notEqual(code,makeFounderCode());
  assert.equal(founderCodeHash(code)?.length,64);
  assert.equal(founderCodeHash(code),founderCodeHash(" "+code.toLowerCase()+" "));
  assert.equal(founderCodeHash("JOHN42"),null);
  assert.equal(founderCodeHash(undefined),null);
});
test("email matching is normalized; malformed email is rejected", () => {
  assert.equal(emailForInvite(" Name@Example.COM "), "name@example.com");
  assert.equal(isInviteEmail("name@example.com"),true);
  assert.equal(isInviteEmail("name@example"),false);
  assert.equal(isInviteEmail(""),false);
});
test("only active free members qualify; 499 founder/annual members permits one spot, 500 does not", () => {
  assert.equal(hasFounderCapacity(499),true);
  assert.equal(hasFounderCapacity(500),false);
  for (const [role,tier,active,eligible] of [
    ["member","free",true,true],["member","founding",true,false],["member","annual",true,false],
    ["admin","free",true,false],["member","free",false,false]
  ] as const) assert.equal(canGrantFounder({role,membership_tier:tier,is_active:active}),eligible);
  assert.equal(founderReferralCode("James",42),"JAME42");
});
