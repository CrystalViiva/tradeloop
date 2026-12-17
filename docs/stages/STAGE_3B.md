# Stage 3B — Supplier Quotations and Bulk Pricing

**Status:** Documentation only; implementation is explicitly out of scope for the unattended programme.

1. **Objective.** Collect supplier offers for eligible aggregated demand and let buyers compare/select an offer under explicit terms.
2. **Scope and exclusions.** Supplier quote submission, price tiers, revisions, comparison and selection, expiry and audit. Excludes orders/payments/escrow.
3. **Dependencies.** Stage 3A campaign closure and approved demand visibility, supplier eligibility and pricing/award decisions.
4. **User stories.** Eligible supplier offers exact terms; buyer compares comparable offers and selects authorized option; operator can audit selection if policy permits.
5. **Functional requirements.** Quote scoped to campaign and supplier; items, quantities, tiers, validity, delivery assumptions, revision history and selected status; immutable snapshot at selection.
6. **Permissions.** Supplier owner/admin submits for own eligible supplier; buyer owner/admin selects for own campaign; visibility of competing bids is decision-gated.
7. **User journeys.** Closed eligible campaign opens quote window → suppliers submit/revise → buyer compares → authorized buyer selects before expiry → record frozen selection.
8. **Business rules.** `DECISION REQUIRED — DO NOT ASSUME`: fixed/negotiable/campaign-specific prices, tier breakpoints, quote fees/tax/freight, currency, selection authority, bid visibility, revisions, expiry, extension, supplier withdrawal, minimum award, partial award and tie handling.
9. **Database requirements.** Candidate quote, quote item, tier, revision/snapshot and award audit records; preserve exact amounts and validity. Prevent mutation of accepted snapshot.
10. **API requirements.** Supplier-scoped create/revise/withdraw; buyer-scoped compare/select; state guard and transaction protect race/expiry; idempotent award command.
11. **UI and responsive design.** Supplier quote form and revision; side-by-side comparison with tax/shipping assumptions visible; selection confirmation and clear expiry/status.
12. **Validation requirements.** Tier monotonicity/overlap policy, quantities, dates, currency and mandatory terms validated under approved schema.
13. **Security considerations.** Protect private competitor bids and buyer demand, tenant isolation, audit all quote access/selection as needed, prevent expired quote acceptance.
14. **Error and edge cases.** No bids, revised bid during comparison, expiry race, campaign change, partial offer, conflicting totals, duplicate selection.
15. **Integration requirements.** Stage 3A demand and Stage 2A supplier approval; notifications only via approved channel.
16. **Unit and integration tests.** Pricing calculation, visibility, supplier/buyer tenant checks, expiry and concurrent one-award invariant.
17. **End-to-end test scenarios.** Supplier submits tiered quote; buyer compares and selects; rival bid remains private where required; expired/unauthorized selection rejected.
18. **Acceptance criteria.** Terms are comparable and exact, buyer authority is enforced, snapshot immutable and selection auditable.
19. **Definition of done.** Owner-approved commercial rules, migration/API/UI/test review, security and concurrency signoff. No implementation in current programme.
20. **Risks and unresolved decisions.** Pricing semantics, fees, bid confidentiality, award and binding nature require explicit decision. No “best price” policy may be inferred.
