# TradeLoop System Architecture

**Status:** Current implementation and target boundaries documented at `fab4ff7`. Existing foundations are verified from source; all marketplace entities and provider integrations below are proposed future design, not implemented schema.

## Current application and target shape

TradeLoop currently is a TypeScript Next.js App Router modular monolith, PostgreSQL/Drizzle data layer, Better Auth session layer, Zod validation, and a browser dashboard. Route handlers are thin: authenticate, validate, invoke a domain service, map safe errors. Domain policies reside under `src/modules`; shared environment, market defaults, phone normalization and errors reside under `src/shared`. Tests use Vitest; Playwright runs the app against an isolated local `_test` database. Exact package versions are lockfile-pinned.

```mermaid
flowchart LR
  Browser[Buyer / supplier / operator browser] -->|HTTPS, session cookie| Web[Next.js pages and route handlers]
  Web --> Identity[Better Auth + identity authorization]
  Web --> Domain[Business and future procurement modules]
  Domain --> DB[(PostgreSQL via Drizzle)]
  Domain --> Audit[Verification and domain audit records]
  Domain -. future .-> Media[Private/public object storage boundary]
  Domain -. future .-> Jobs[Background jobs and notifications]
  Domain -. Stage 5 only .-> Provider[Payment provider adapter]
  Jobs -. future .-> Email[Email / messaging provider]
```

The initial operating model is one application and one relational database. Keep module boundaries explicit and avoid introducing microservices before measured scaling, isolation, or team ownership needs justify them. The eventual deployment provider, object storage, job runner, email vendor and monitoring stack are undecided.

## Frontend, backend and API conventions

- `src/app` owns pages, route handlers, shared dashboard API parsing and design primitives. The dashboard has explicit state handling; future pages should reuse primitives and tokens in `src/components/ui.tsx` and `src/app/globals.css`.
- `src/modules/identity` owns Better Auth setup, persisted role checks and supplier business permission checks. `src/modules/businesses` owns business profile schemas, policies and transaction services.
- Route handlers authenticate with server-side session helpers, validate input with Zod, invoke services, and convert domain errors to HTTP responses. Never authorize based on client role state.
- Preserve predictable status classes: 401 unauthenticated, 403 authenticated but forbidden, 404 for absent/private resources where disclosure should be prevented, 400/422 validation according to existing route convention, 409 state/concurrency conflict, and 5xx safe server error. Do not include secrets or private details in error bodies.
- Public catalogue reads must project only explicitly public fields; authenticated private resources must include business/resource scope in every query. Validate pagination, sorting, filters, media references, and all state commands.
- Client fetch helpers must distinguish network, HTTP/auth/authorization/validation/server, malformed response, successful empty, and successful populated states. Mutations need pending locks and a duplicate-safe server command.

## Authentication, tenancy and authorization

Better Auth manages email/password credentials and PostgreSQL sessions. Current code uses persisted `user_roles` for platform operator; public signup strips role-like fields. `business_memberships` links user to business with owner/admin/member. `businesses.business_role` carries buyer/supplier/both capabilities. `requireSupplierBusinessAccess` requires both supplier capability and membership, with owner/admin for mutations. Operator review checks persisted role in server routes and services. A session is identity, not permission. These rules are the baseline for new stages.

For any new resource, derive tenant through its owning business and enforce membership plus capability on every request. Do not accept a business ID from the client without checking it against the session user's membership. Supplier operators must not see private buyer contributions unless the workflow explicitly grants that view. Operators may access only named moderation/admin use cases; operator role does not bypass every tenant boundary. Use non-disclosing 404 for private cross-tenant objects where appropriate. Add API and database integration tests for cross-tenant read/write attempts.

## Current database and target relationships

Implemented Drizzle entities: Better Auth `user`, `session`, `account`, `verification`; `user_roles`, immutable `operator_role_events`; `businesses`, `business_memberships`, immutable `verification_events`. Business profile contains contact, location, capability and internal verification state. PostgreSQL migrations enforce verification state/event consistency, allowed transitions, audit integrity and operator role protections. No catalogue, campaign, quote, order or payment table exists at this baseline.

Future entities in this diagram are conceptual candidates only. Reuse the existing `businesses` and memberships rather than adding global buyer/supplier identities. Confirm cardinalities and ownership at the stage before migrations.

```mermaid
erDiagram
  USER ||--o{ BUSINESS_MEMBERSHIP : joins
  BUSINESS ||--o{ BUSINESS_MEMBERSHIP : has
  BUSINESS ||--o{ VERIFICATION_EVENT : history
  USER ||--o{ VERIFICATION_EVENT : acts
  USER ||--o{ OPERATOR_ROLE_EVENT : grants_or_revokes
  BUSINESS ||--o| SUPPLIER_PROFILE : may_have
  BUSINESS ||--o{ PRODUCT : publishes
  PRODUCT ||--o{ PRODUCT_PRICE_RECORD : priced_by
  PRODUCT ||--o{ PRODUCT_IMAGE : illustrated_by
  PRODUCT_CATEGORY ||--o{ PRODUCT : classifies
  BUSINESS ||--o{ CAMPAIGN : buyer_owns
  CAMPAIGN ||--|{ CAMPAIGN_ITEM : requests
  CAMPAIGN ||--o{ CAMPAIGN_PARTICIPATION : receives
  CAMPAIGN_PARTICIPATION ||--o{ DEMAND_CONTRIBUTION : records
  CAMPAIGN ||--o{ SUPPLIER_QUOTATION : receives
  SUPPLIER_QUOTATION ||--|{ QUOTATION_ITEM : contains
  QUOTATION_ITEM ||--o{ QUOTATION_PRICE_TIER : offers
  CAMPAIGN ||--o{ BUYER_ALLOCATION : allocates
  BUSINESS ||--o{ BUYER_ALLOCATION : receives
  PURCHASE_ORDER ||--|{ ORDER_ITEM : contains
  BUSINESS ||--o{ PURCHASE_ORDER : buyer_or_supplier
  PURCHASE_ORDER ||--o{ FULFILMENT_RECORD : fulfilled_by
  PURCHASE_ORDER ||--o{ PAYMENT_ATTEMPT : paid_by
  PAYMENT_ATTEMPT ||--o{ REFUND_RECORD : may_refund
  PURCHASE_ORDER ||--o{ DISPUTE : may_have
  USER ||--o{ NOTIFICATION : receives
  USER ||--o{ AUDIT_EVENT : acts
```

Before schema work, specify foreign keys, uniqueness, deletion/retention behavior, visibility and event immutability. The diagram deliberately does not decide whether campaigns are multi-product, quotations are snapshots or revisions, or orders are per buyer/supplier/campaign; these are explicit design decisions.

## Data integrity, transactions and concurrency

- Use foreign keys, check constraints, unique constraints and indexes for core invariants. Validate again in the domain layer for usable feedback.
- Use PostgreSQL transactions for coupled state and audit writes (already used for business create, submit and review). Commit state changes and append-only event records together.
- Use conditional updates/row locks/serializable transactions as appropriate for campaign closure, join limits, award, quantity allocation, order creation and idempotent payment callbacks. Retry only known-safe serialization conflicts.
- Store NGN as integer kobo (or a deliberate exact decimal plus currency if a later multi-currency decision warrants it); never use JS floating point as persisted money. Preserve quote and order term snapshots after acceptance.
- Use idempotency keys for externally retried commands that can create contributions, orders, payment attempts or refunds. Define expiry and replay response before implementation.
- No migration may destructively rewrite existing business, membership, role or audit data without a reviewed migration plan and backup/restore test.

## Files, search, audit and notifications

There is no file storage, search service, notification module or background-job framework implemented. Product media and verification evidence should use an approved object-storage boundary, generated keys, MIME/size validation, malware review policy, signed upload/download URLs, access control and retention rules. Never trust an uploaded filename or expose a private evidence object through a public URL.

Start search with indexed PostgreSQL fields and bounded queries until measured catalog size or relevance requirements justify a search service. Search results must use the public projection and never reveal private email, phone, application evidence, buyer demand or draft prices. Keep domain audit events separate from operational logs; include actor, resource, event type, timestamp and minimal before/after or immutable snapshot needed for accountability. Redact secrets and unnecessary personal data from logs. Notifications should be emitted after transaction commit through an outbox or equivalent reliable boundary when delivery is introduced; do not make external calls inside a transaction.

## Payment boundary and lifecycle

No payment tables, provider integration or money movement are implemented. Stage 5 must remain behind approved requirements and operations. The architecture boundary should isolate initiation, status lookup, verified callback parsing and supported reversal/refund calls behind a provider adapter. A provider callback is untrusted until signature/authenticity and amount/reference are verified. Persist idempotent provider references, append financial audit records, and reconcile internal obligations against provider statements. Do not implement escrow, custody, wallet balances, payouts or real-money processing in the current unattended programme.

```mermaid
stateDiagram-v2
  [*] --> NotInitiated
  NotInitiated --> Initiated: authorized attempt
  Initiated --> Pending: provider acknowledges
  Initiated --> Failed: definitive rejection
  Pending --> Confirmed: verified provider status
  Pending --> Failed: definitive failure
  Confirmed --> RefundPending: approved refund request
  RefundPending --> Refunded: verified refund
  Confirmed --> ReconciliationNeeded: mismatch or missing statement
  Failed --> ReconciliationNeeded: conflicting provider evidence
```

States above are proposed; provider contracts, capture model, split settlement, fees, refund triggers and responsible party are `DECISION REQUIRED — DO NOT ASSUME`.

## Target workflow diagrams

```mermaid
flowchart LR
  B[Buyer business] --> D[Discover published supplier catalogue]
  D --> C[Create non-binding demand campaign]
  C --> P[Eligible businesses express quantities]
  P --> A[Aggregate demand at deadline]
  A --> Q[Stage 3B supplier quotations]
  Q --> S[Compare / select under approved rules]
  S --> L[Allocate quantities under approved rules]
  L --> O[Stage 4 orders]
```

```mermaid
flowchart LR
  SO[Supplier owner/admin] --> ON[Supplier profile and onboarding]
  ON --> AP[Approved publication eligibility]
  AP --> SF[Storefront]
  SF --> PR[Create and publish product]
  PR --> QU[Respond to campaign with quote]
  QU --> OR[Accept order under agreed terms]
  OR --> FU[Record fulfillment and delivery]
```

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Published: buyer owner/admin publishes
  Published --> Open: participation window begins
  Open --> ThresholdMet: approved threshold reached
  Open --> ClosedBelowThreshold: deadline misses threshold
  ThresholdMet --> Closed: deadline / authorized close
  Closed --> QuoteStage: Stage 3B only
  ClosedBelowThreshold --> Archived: rule to be approved
```

```mermaid
stateDiagram-v2
  [*] --> Proposed
  Proposed --> PendingSupplier: buyer confirms order request
  PendingSupplier --> Accepted: supplier accepts
  PendingSupplier --> Rejected: supplier rejects
  Accepted --> PartiallyFulfilled: partial delivery recorded
  Accepted --> Fulfilled: all accepted quantities delivered
  PartiallyFulfilled --> Fulfilled: remaining quantity delivered
  Accepted --> Cancelled: approved cancellation rule
```

Campaign and order diagrams are illustrative. Their transition rules, binding effect, allocation and cancellation require decisions in the relevant specifications.

## Deployment, security and verification

Current repository includes local PostgreSQL 18 Compose configuration with named volume and migrations; it does not select a hosting provider or deploy an environment. Production architecture must choose supported runtime/database/object storage, TLS and secure cookie configuration, secret storage, backups/restore, monitoring, rate limits, incident response and region/data-transfer policy before launch. Never log auth cookies, credentials, database URLs, payment payload secrets or full private evidence. Apply least privilege to app DB user; trigger protections do not constrain PostgreSQL superusers.

Verification should progress per stage: unit policy/schema tests; PostgreSQL integration tests for constraints, transactions, role and tenant isolation, concurrency and audit; Playwright for user journeys and responsive/accessibility states; typecheck/lint/build; migration review and rollback/restore plan. Keep integration/E2E on a local isolated `_test` database, separate from the development database and any production data. Record tests actually run and environmental blockers honestly. At the present baseline, Stage 1B.1 code and unit/type/lint/build results have prior session evidence; this workspace currently lacks Docker Engine and `TEST_DATABASE_URL`, so PostgreSQL integration is not repeatable here without environment setup.

## Unresolved architecture decisions

`DECISION REQUIRED — DO NOT ASSUME`: hosting and supported regions; object storage and image processing; email/SMS provider and delivery/outbox; search needs; supplier evidence and retention; catalog taxonomy and unit normalization; campaign/quote/order cardinality and concurrency policies; payment provider and settlement responsibility; monitoring/SLOs; privacy retention, MFA and incident response. Adopt the smallest architecture that satisfies a decision and measured requirement; no service or database table is pre-approved by its appearance here.
