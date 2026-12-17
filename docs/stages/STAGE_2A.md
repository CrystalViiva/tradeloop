# Stage 2A — Supplier Onboarding and Management

**Status:** Implemented in the Stage 2A implementation commit.

## Objective and boundaries

Let a verified supplier-capable business submit supplier-specific information, receive an operator decision, respond to requested corrections, and manage an approved supplier profile. Supplier eligibility approval remains separate from business verification. Use the existing business capability (`supplier` or `both`), memberships and persisted operator role; do not create global supplier roles.

This stage includes application submission, additional-information requests and responses, immutable history, approval-gated supplier profile activation, business-scoped permissions, an operator review queue, and an explicit public supplier-profile projection. It excludes product catalogue management (2B), buyer marketplace discovery and enquiry routing (2C), campaigns (3A), quotations, orders and all payment functionality.

## Applicant and review rules

- Only an authenticated business owner or admin may manage or submit an application. The business must have `supplier` or `both` capability and be verified through the existing business review process.
- Applications begin in `pending`. Submitted application fields are immutable while pending. There is no applicant edit endpoint for a pending application.
- An operator with a persisted server-side operator role may approve, reject, or request additional information. Review requests and rejections require meaningful notes. A reviewer cannot approve their own application.
- A request for information changes the current revision to `action_required`. The request is displayed to the applicant. An owner/admin responds with corrected application fields and a response note; this creates a new immutable revision linked to the prior revision and returns the application to `pending` review.
- Rejected applicants may correct and resubmit as a new revision. Every submission, request, response, decision and approved-profile update remains in append-only history.
- Only operator approval activates a supplier profile. Approval does not change the business capability or substitute for external verification.
- Five business days is an operational review target, not a guarantee, automatic approval or escalation rule.

### Lifecycle

```text
No application ──submit──> Pending
Pending ──request information──> Action required ──applicant response/new revision──> Pending
Pending ──approve──> Approved and profile active
Pending ──reject──> Rejected ──correct/new revision──> Pending
```

Each change to a decision state and its audit event is written in one database transaction. Concurrent operator decisions are serialized and stale decisions fail.

## Evidence and verification

Evidence descriptions and metadata may be included in the private application. Actual binary evidence uploads are deferred: this stage adds no storage provider, file bytes, public file path, or arbitrary external file URL. The workspace clearly states that uploads are unavailable. CAC documents are optional; absence of an optional document alone is not a rejection reason. External CAC, identity or business-verification integrations are deferred.

Any future evidence storage must remain provider-independent and support private objects, server-side authorization, temporary access where appropriate, auditability and configurable retention. Applicants may access evidence only for their own business; authorized operators may access evidence only for applications they may review. Evidence must never appear in public projections. Applicable law and legal holds override ordinary retention schedules; Nigerian data-protection/legal review is required before production.

## Public supplier projection

The public profile endpoint returns an explicit allow-list for an approved, verified, supplier-capable business: business name, description, approved supplier status, approved application categories, served states/LGAs, general fulfilment capabilities and a TradeLoop-mediated contact option. It never serializes internal business, application, membership or audit records. It excludes private addresses, personal contact details, application evidence, internal notes, bank/payment data, applicant/account data and storage references. Enquiry routing, discovery and abuse controls remain Stage 2C work.

## Authorization and validation

- Business application reads and writes require authenticated membership in the target business, supplier capability, verified business state, and owner/admin membership. Other members have no application mutation permission.
- Operator queue/detail/decision and information-request actions check persisted operator authorization on every server request.
- Business IDs, actor IDs, roles, statuses and permission claims supplied by clients are not trusted. Tenant scope is derived and checked server-side.
- Validate bounded text, coverage, categories, fulfilment capabilities and evidence metadata. Reject malformed payloads and duplicate/pending submissions. Require at least five trimmed characters for rejection reasons and information requests.
- Public responses use the allow-list above. Internal notes and private application fields stay behind applicant or operator authorization.

## Database, audit and tests

The additive PostgreSQL migration introduces supplier application revisions, profiles and immutable application events, with constraints and triggers for valid submissions, transitions, review actors, rejection reasons, history and approval-gated activation. It does not modify or delete existing business, membership, authentication or Stage 1B.1 audit data. Evidence bytes are not stored in the database.

PostgreSQL integration coverage verifies eligibility, owner/admin/member permissions, tenant isolation, immutable snapshots and events, action-required responses and resubmissions, decision concurrency, self-approval prevention, activation, public projection privacy and rejection of unauthorized operators. E2E checks cover applicant and operator workflows at mobile and desktop sizes.

## Completion boundary

Stage 2A does not implement catalogue records, product publication, marketplace discovery, enquiry routing, group demand, quotations, purchase orders, payments, escrow, payouts or refunds. It makes no external verification claim. Binary evidence upload remains unavailable.
