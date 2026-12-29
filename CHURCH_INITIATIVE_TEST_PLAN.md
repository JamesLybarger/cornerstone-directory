# Arizona Church Initiative — development review

This branch adds a separate church listing rather than a new paid business tier. Existing business membership pricing and access remain unchanged. A church may be managed by an existing account or a newly created free account (no referral code until a separate business membership is purchased). No church-only payment ever changes the existing account tier or creates a referral ledger entry.

## Proposed operation
1. Share /#/arizona-church-initiative when the campaign is authorized.
2. Pastor registers, confirms Awake AZ participation and authority, accepts separate terms, then proceeds directly to $29.99 checkout.
3. Only organizing churches requesting complimentary listings wait for administrator verification at /#/admin/churches. Administrator may grant free access, decline, or offer paid checkout instead (no automatic charge).
4. Confirmed payments activate listings automatically. Administrators can remove invalid active listings while preserving the payment record.
5. Pastor can resume cancelled or unavailable checkout or manage the listing at /#/church-dashboard.
6. Only verified paid and complimentary listings are publicly visible in /#/churches.
7. Full refunds deactivate the listing once the verified Stripe charge.refunded event arrives. Church listing fees are non-refundable except where required by law or the covered exceptions in Section 6 of the existing refund policy; no voluntary refund window.

## Required before deployment
- Verify the non-refundable fee is disclosed on registration, the church dashboard and Stripe checkout; review the separate church terms.
- Use a distinct non-production Railway service/database and Stripe test credentials. Never point this test at the live database or use real cards.
- Confirm Stripe webhook subscriptions include checkout.session.completed, checkout.session.async_payment_succeeded (if applicable), and charge.refunded. Test delivery and retry.
- Test paid registration, abandoned checkout/resume, duplicate submissions, replay of payment, declined complimentary requests, complimentary grant, and removal of invalid active listings, refund, owner-only editing and non-admin review denial.
- Confirm no paid/complimentary church action changes the existing founding counter, creates a referral entry, grants marketplace/seller permissions, or overwrites an existing business membership.
- Test normal business registration and qualifying referral behavior separately (no changes to existing business price or tier allocation policy).
- Test Safari on iPhone, desktop layout and sign-in after registration; verify that private account email and eligibility notes are not in public JSON.
- Verify production backup and rollback plan; obtain explicit approval before any merge to main or deployment.

## Local validation
- TypeScript: npm run check.
- Production compilation: npm run build (or node --experimental-strip-types script/build.ts on Node 24 if tsx IPC is blocked).
- Policy tests: node --experimental-strip-types --test tests/church-policy.test.ts (Node 24) or npx tsx --test tests/church-policy.test.ts (Node 20).
