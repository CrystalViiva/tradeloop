# TradeLoop System Architecture

**Status:** Current implementation and target boundaries are documented here. Existing foundations and Stage 2A/2B supplier workflows are implemented; demand campaigns, quotations, orders and payment/provider integrations below remain future design.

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
  Domain -. Stage 5 only .-> Payments[Payment orchestration boundary]
  Payments -. future .-> Conventional[Conventional payment adapters]
  Payments -. future .-> Crypto[Crypto payment adapters]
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

Supplier onboarding has separate business-verification and supplier-eligibility workflows. A business must be verified before supplier activation; verification alone never approves a supplier. Only persisted-role operators may approve, reject or request additional information, and reviewers cannot approve their own applications. Business owners/admins submit and respond within their business scope. Pending revisions are immutable. An information request changes the current revision to `action_required`; an applicant response creates a linked immutable revision and returns it to the review queue. Submissions, requests, responses, decisions and profile changes are audited. CAC is optional, and missing optional evidence alone is not a rejection reason. Five business days is the review target, not a guarantee or automatic decision. Binary evidence upload and external verification are deferred. The public profile uses an explicit allow-list of business name, description, approved status/categories, served states/LGAs, fulfilment capabilities and a TradeLoop-mediated contact option; it excludes private addresses, personal contact details, application evidence, storage references, bank/payment details, internal notes and private membership/account information.


For any new resource, derive tenant through its owning business and enforce membership plus capability on every request.

## Current database and target relationships

Implemented Drizzle entities include Better Auth `user`, `session`, `account`, `verification`; `user_roles`, immutable `operator_role_events`; `businesses`, `business_memberships`, immutable `verification_events`; Stage 2A `supplier_applications`, `supplier_application_events` and `supplier_profiles`; and Stage 2B `supplier_catalog_terms`, `supplier_catalog_term_events`, `supplier_products`, `supplier_product_events` and `supplier_product_price_versions`. Supplier submissions are immutable revisions linked by business; event rows preserve requests, responses, decisions and profile changes. Catalogue term/product history and price versions are immutable; product writes require owner/admin membership on an approved verified supplier and every private lookup is business-scoped. Operators manage catalogue terms through server-authorized routes and the operator workspace. Term kind and code remain immutable; a label can change only before any product references the term, enforced by both the service and PostgreSQL trigger. PostgreSQL checks and triggers enforce legal product lifecycle, term-kind and price-version consistency. No binary evidence, product media, campaign, quote, order or payment tables are implemented.

Supplier products, managed catalogue terms, price versions and their audit histories are implemented in Stage 2B. Campaign, quotation, allocation, order, payment and reporting entities remain conceptual candidates only. Reuse the existing `businesses` and memberships rather than adding global buyer/supplier identities. Confirm future cardinalities and ownership at the stage before migrations.

Stage 2C marketplace discovery is a read model over existing supplier products, active catalogue terms, supplier profiles/applications and businesses. Search and product detail queries require `published` product status, active terms, an approved supplier application, verified business status and supplier/both capability. Anonymous visitors may use these read endpoints and storefront views; responses use explicit product/supplier allow-lists and do not expose event history, application records, verification documents, personal account information, internal records or private contact details. Search has bounded pagination and stable alphabetical order; coverage filters compare supplier-declared state/area text without geocoding. No search schema, migration, index or external service was added. All buyer actions require authentication and server-side buyer/both business membership and action authorization. No enquiry, expression-of-interest, campaign or procurement action endpoint is implemented in Stage 2C. Ranking, location policy, availability freshness, moderation, sponsorship and enquiry abuse/routing also remain open. No quotation, order, inventory or payment functionality is implemented.

```mermaid
erDiagram
  USER ||--o{ BUSINESS_MEMBERSHIP : joins
  BUSINESS ||--o{ BUSINESS_MEMBERSHIP : has
  BUSINESS ||--o{ VERIFICATION_EVENT : history
  USER ||--o{ VERIFICATION_EVENT : acts
  USER ||--o{ OPERATOR_ROLE_EVENT : grants_or_revokes
  BUSINESS ||--o| SUPPLIER_APPLICATION : applies_for
  SUPPLIER_APPLICATION ||--o{ SUPPLIER_APPLICATION_EVENT : history
  USER ||--o{ SUPPLIER_APPLICATION_EVENT : acts
  SUPPLIER_APPLICATION ||--o| SUPPLIER_PROFILE : activates
  BUSINESS ||--o| SUPPLIER_PROFILE : may_have
  BUSINESS ||--o{ SUPPLIER_PRODUCT : publishes
  SUPPLIER_PRODUCT ||--o{ SUPPLIER_PRODUCT_PRICE_VERSION : repriced_by
  SUPPLIER_PRODUCT ||--o{ SUPPLIER_PRODUCT_EVENT : history
  SUPPLIER_CATALOG_TERM ||--o{ SUPPLIER_PRODUCT : classifies_or_describes
  SUPPLIER_CATALOG_TERM ||--o{ SUPPLIER_PRODUCT_PRICE_VERSION : currency_or_basis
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
- Stage 2B catalogue prices are supplier-declared indicative amounts stored as exact `numeric(20,4)` strings with operator-managed currency and pricing-basis terms. This does not decide settlement currency or tax/fee inclusion.
- Use idempotency keys for externally retried commands that can create contributions, orders, payment attempts or refunds. Define expiry and replay response before implementation.
- No migration may destructively rewrite existing business, membership, role or audit data without a reviewed migration plan and backup/restore test.

## Files, search, audit and notifications

There is no file storage, search service, notification module or background-job framework implemented. Stage 2A stores only applicant-entered evidence descriptions/metadata; it accepts no binary files or external file URLs. Future evidence storage must be provider-independent and use private objects, server-side authorization, temporary access where appropriate, auditability and configurable retention. Evidence and references remain private and must never enter public projections. Never trust an uploaded filename or expose a private evidence object through a public URL.

### Supplier eligibility, retention and public projection

When binary supplier evidence storage is introduced, retain it while an application is under review, provisionally for 24 months after rejected/withdrawn closure, and while approved suppliers are active plus 24 months after deactivation. Applicable law and legal holds override ordinary schedules. Make retention configurable. Stage 2A does not store evidence bytes or automate deletion. Nigerian data-protection/legal review is required before production; this provisional schedule alone does not establish compliance.

Start search with indexed PostgreSQL fields and bounded queries until measured catalog size or relevance requirements justify a search service. Search results must use the public projection and never reveal private email, phone, application evidence, buyer demand or draft prices. Keep domain audit events separate from operational logs; include actor, resource, event type, timestamp and minimal before/after or immutable snapshot needed for accountability. Redact secrets and unnecessary personal data from logs. Notifications should be emitted after transaction commit through an outbox or equivalent reliable boundary when delivery is introduced; do not make external calls inside a transaction.

## Payment boundary and lifecycle

No payment tables, provider integration or money movement are implemented. Stage 5 remains future work and cannot begin until the commercial, operational, security and compliance decisions below have been approved. Keep a provider-independent orchestration layer between procurement and payment services. It should define stable internal contracts for initiating an attempt, obtaining current status, parsing and verifying provider events, requesting supported reversals/refunds, and exposing normalized results. Implement conventional payment services (such as bank transfer, debit/credit card, gateways/PSPs and other approved local or international methods) and cryptocurrency payment services (third-party processors, supported cryptocurrencies/stablecoins, and potentially multiple networks) only as replaceable adapters. Direct wallet-based payments are only a possible future option. No specific provider, asset, network, or wallet is mandatory. Adding or removing an adapter must not require rewriting campaign, quotation, allocation, or order workflows.

The normalized model should link a payment obligation to an order and buyer allocation while preserving method, provider/processor, attempt, exact amount and currency or asset/network, quote/exchange-rate evidence when applicable, expiry, provider or blockchain transaction references, status events, fees, reconciliation entries, refunds/reversals, settlement evidence and supplier payout records as separate concepts. Do not force fiat and crypto into an assumed common settlement asset. For crypto flows, define how a quoted rate is fixed, how long an amount remains payable, how underpayment/overpayment is handled, and what confirmation threshold establishes payment confirmation; all are policy/provider-specific. Record blockchain transaction identifiers and network and distinguish submitted/broadcast transactions from confirmed transactions.

Payment authorization, payment confirmation, settlement and supplier payout are separate facts and transitions. Authorization means the relevant payer/provider has approved or reserved an attempt under its contract; confirmation means the payment evidence meets the approved method-specific rule; settlement means funds have been transferred/credited according to provider evidence; payout means supplier funds have been disbursed. One must never be inferred from another. The procurement lifecycle must distinguish non-binding aggregated demand, an approved binding order, and payment for that order.

Treat every callback/webhook and status response as untrusted until authenticity, schema, resource, amount, currency/asset, reference, timestamp and allowed transition are verified. Persist provider event identifiers and apply unique constraints/idempotency so duplicate and out-of-order events are safe. Reconcile normalized internal obligations and provider statements or blockchain evidence; unmatched amounts and discrepancies remain visible for authorized review. Append audit records for sensitive actions, provider events and manual reconciliation. Monitor fraud signals and protect payment metadata; minimize personal data, never log credentials or secrets, and define controls for key storage, webhook abuse, replay, rate limits and incident response. Respect applicable privacy, financial-services, anti-money-laundering, sanctions and crypto rules only after qualified review; the applicable obligations depend on the selected model and markets.

Provider outages, timeouts after provider acceptance, delayed callbacks, chain congestion/reorganizations, expired crypto quotes and transient network failures require explicit pending/unknown states and safe reconciliation before retrying. Retry only idempotent operations with bounded backoff and provider-specific guidance; never create duplicate financial attempts or claim failure while a result is unknown. Refunds, reversals, chargebacks, fee accounting and reconciliation must be represented as linked events, not edits that erase prior facts.

`DECISION REQUIRED — DO NOT ASSUME`: whether TradeLoop holds funds or providers settle directly to suppliers; whether to use a marketplace payment provider with split settlements; whether crypto uses third-party processors or direct wallets; supported cryptocurrencies/stablecoins and blockchain networks; whether suppliers receive crypto or fiat conversion; responsibility for payment processing fees and exchange-rate differences; refund, dispute and chargeback responsibilities; custody arrangements and related licensing/regulatory obligations; supported countries and currencies; provider selection and payment method availability. Do not introduce escrow, custody, wallet balances, automatic conversion, automatic supplier payout or real-money processing as implemented functionality.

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

`DECISION REQUIRED — DO NOT ASSUME`: hosting and supported regions; provider selection for future object storage and image processing (Stage 2A binary evidence uploads are deferred); email/SMS provider and delivery/outbox; search needs; catalog taxonomy and unit normalization; campaign/quote/order cardinality and concurrency policies; all payment decisions listed in the payment boundary above; monitoring/SLOs; general privacy retention, MFA and incident response. The provisional supplier-evidence retention schedule requires Nigerian data-protection/legal review before production. Adopt the smallest architecture that satisfies a decision and measured requirement; no service or database table is pre-approved by its appearance here.
