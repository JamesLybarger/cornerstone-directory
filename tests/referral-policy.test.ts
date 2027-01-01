import { test } from "node:test";
import assert from "node:assert/strict";
import { rewardKindFor, qualifyingMembershipCheckout, canRequestSettlement, sourceChargeIsClean, REFERRAL_REWARD_CENTS, MIN_FOUNDER_PAYOUT_CENTS } from "../shared/referral-policy.ts";
test("Founder tier includes paid and admin-invited complimentary founders; free/church-only excluded",()=>{
 assert.equal(rewardKindFor("founding",true),"cash");
 assert.equal(rewardKindFor("annual",true),"renewal");
 assert.equal(rewardKindFor("free",true),null);
 assert.equal(rewardKindFor("active_complimentary",true),null);
 assert.equal(rewardKindFor("founding",false),null);
});
test("Minimum is exactly five successful referrals and counts integer cents",()=>{
 assert.equal(5*REFERRAL_REWARD_CENTS,MIN_FOUNDER_PAYOUT_CENTS);
 assert.equal(canRequestSettlement("cash",1996),false);
 assert.equal(canRequestSettlement("cash",2495),true);
 assert.equal(canRequestSettlement("cash",2494),false);
 assert.equal(canRequestSettlement("renewal",499),true);
});
test("Only a first, live, fully paid business membership Checkout meets payment validation",()=>{
 const good={mode:"payment",payment_status:"paid",amount_total:5999,currency:"usd",livemode:true,metadata:{purpose:"business_membership",userId:"3",tier:"founding"}};
 assert.ok(qualifyingMembershipCheckout(good));
 assert.ok(qualifyingMembershipCheckout({...good,mode:"subscription",metadata:{...good.metadata,tier:"annual"}}));
 assert.equal(qualifyingMembershipCheckout({...good,payment_status:"unpaid"}),false);
 assert.equal(qualifyingMembershipCheckout({...good,livemode:false}),false);
 assert.equal(qualifyingMembershipCheckout({...good,amount_total:0}),false);
 assert.equal(qualifyingMembershipCheckout({...good,metadata:{...good.metadata,purpose:"church_listing"}}),false);
});
test("Partial/full refunds, disputed and uncaptured charges fail payout verification",()=>{
 const clean={paid:true,captured:true,currency:"usd",amount_captured:5999,amount_refunded:0,refunded:false,disputed:false,status:"succeeded"};
 assert.equal(sourceChargeIsClean(clean),true);
 for(const patch of [{amount_refunded:1},{refunded:true},{disputed:true},{captured:false},{amount_captured:0},{status:"pending"}])assert.equal(sourceChargeIsClean({...clean,...patch}),false);
});
