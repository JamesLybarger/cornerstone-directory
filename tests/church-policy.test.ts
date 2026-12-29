import { test } from "node:test";
import assert from "node:assert/strict";
import { CHURCH_PRICE_CENTS, CHURCH_CAMPAIGN, isBusinessMember, isVerifiedChurchPayment, churchInitialStatus } from "../shared/church-policy.ts";

const payment = {
  mode: "payment", payment_status: "paid", amount_total: 2999,
  currency: "usd", metadata: {purpose:"church_listing",campaign:CHURCH_CAMPAIGN},
};
test("only business memberships qualify; free and church listings are excluded",()=>{
  for(const tier of ["founding","annual"]) assert.equal(isBusinessMember(tier),true);
  for(const tier of ["free","church","active_paid","active_complimentary","church_lifetime","",null,undefined]) assert.equal(isBusinessMember(tier),false);
});
test("one-time USD church checkout is fixed at $29.99",()=>{
  assert.equal(CHURCH_PRICE_CENTS,2999);
  assert.equal(isVerifiedChurchPayment(payment),true);
});
test("reject unpaid, wrong amount, currency, recurring, or unrelated events",()=>{
  for(const variant of [
    {payment_status:"unpaid"},{amount_total:0},{amount_total:5999},{currency:"eur"},
    {mode:"subscription"},{metadata:null},{metadata:{purpose:"membership",campaign:CHURCH_CAMPAIGN}},
    {metadata:{purpose:"church_listing",campaign:"other"}}
  ]) assert.equal(isVerifiedChurchPayment({...payment,...variant}),false);
});

test("paid registrations go straight to checkout and complimentary requests await review",()=>{
  assert.equal(churchInitialStatus("paid"),"approved");
  assert.equal(churchInitialStatus("organizing"),"pending");
});
