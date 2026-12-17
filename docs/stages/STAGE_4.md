# Stage 4 — Procurement Orders and Fulfilment

**Status:** Documentation only; not authorized for implementation in the current unattended programme.

1. **Objective.** Turn an approved quote/allocation into traceable supplier and buyer obligations and record acceptance and fulfillment.
2. **Scope and exclusions.** Quantity allocation, purchase orders/items, acceptance, lifecycle tracking, fulfillment/delivery records, cancellation and dispute intake. Payment execution belongs to Stage 5.
3. **Dependencies.** Stage 3B award, approved allocation and order/cancellation/fulfillment decisions, eligible businesses.
4. **User stories.** Buyer reviews allocated terms and confirms; supplier accepts or declines; both parties record progress and receipt; operator resolves exceptions only under policy.
5. **Functional requirements.** Freeze selected quote/product/unit/price/quantity snapshots; buyer/supplier order views; state event history; partial fulfillment and receipt discrepancy if policy supports; cancellation/dispute references.
6. **Permissions.** Buyer-side members see only their business order; supplier-side members see only assigned supplier order; owner/admin authorize commercial actions per approved matrix; operator exceptions are explicit and audited.
7. **User journeys.** Allocation approved → buyer order confirmed → supplier accepts/rejects under window → dispatch/delivery quantities recorded → buyer confirms receipt or dispute → order closes under stated rule.
8. **Business rules.** `DECISION REQUIRED — DO NOT ASSUME`: one order per supplier/buyer/campaign; binding confirmation; buyer spending approval; acceptance deadlines; partial accept/fulfillment; substitutions; delivery evidence; cancellation windows/fees; discrepancy resolution; delivery responsibility and dispute appeal.
9. **Database requirements.** Candidate order, item, allocation, state event, fulfillment, delivery proof reference, cancellation and dispute records. Snapshot commercial terms; exact quantity/unit and money; immutable audit where appropriate.
10. **API requirements.** Idempotent order creation from approved allocation; scoped read and state commands; conditional writes for transitions; transactional allocation/order creation; signed secure media links if proof files approved.
11. **UI and responsive design.** Order summary, parties, quantities/terms, state timeline, action deadlines, fulfillment/receipt entry, cancellation/dispute paths and clear error states across mobile/desktop.
12. **Validation requirements.** Only awarded quantity/price snapshots accepted; no negative/excess quantities; state-specific required evidence and actor; dates and references validated.
13. **Security considerations.** Tenant isolation, immutable accepted terms, proof access control, audit consequential state changes and no unauthorized operator override.
14. **Error and edge cases.** Duplicate creation, partial acceptance, concurrent cancel/accept, over-delivery, short shipment, evidence failure, supplier suspension, stale order and disputed receipt.
15. **Integration requirements.** Stage 3B selected quotation and later notification; delivery carrier integration is optional and requires decision.
16. **Unit and integration tests.** Transition policies, snapshot invariants, tenant checks, transaction/idempotency, allocation sum and race conditions.
17. **End-to-end test scenarios.** Buyer confirms order, supplier accepts and records partial/full delivery, buyer records receipt/dispute; unrelated business denied.
18. **Acceptance criteria.** Order obligations match selected terms and approved allocations; all parties see clear lifecycle and exceptions; state/audit rules withstand concurrent requests.
19. **Definition of done.** Approved commercial/operational rules, PostgreSQL and E2E verification, migration/recovery review, separate stage release. Not part of this programme.
20. **Risks and unresolved decisions.** Legal commitment, authority, cancellation, fulfillment evidence, dispute SLA and supplier delivery responsibility remain owner decisions.
