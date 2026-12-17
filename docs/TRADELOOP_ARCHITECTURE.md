# TradeLoop Architecture

**Status:** Stage 1A implementation baseline
**Decision level:** Modular monolith and selected stack implemented; deployment provider remains open.

## Goals and constraints

TradeLoop needs a maintainable web product for business buyers, suppliers, and marketplace operators. Its hardest early correctness requirements are tenant-scoped access, group demand that can be split into individual allocations, supplier-specific fulfilment, and financial records that can be reconciled. The first release should be operable by a small team without starting with a distributed system.

TradeLoop is independently developed. The references in `TRADELOOP_REFERENCE_RESEARCH.md` informed domain questions only; none is a code or asset source.

## Recommended stack

Use stable, mutually compatible releases and commit exact lockfile resolutions. Stage 1A implements the recommended stack with Next.js 16, React 19, TypeScript, PostgreSQL, Drizzle, Better Auth, Zod, Vitest, and Playwright. Node.js 24 is the local LTS baseline; no hosted provider is selected.

| Area | Recommendation | Reason |
| --- | --- | --- |
| Runtime | Supported Node.js LTS, at least the version required by the selected Next.js release | Predictable server runtime and ecosystem support. Next.js 16 documentation sets Node.js 20.9 as its minimum. |
| Web framework | Next.js 16 stable line with App Router | React-based full-stack routing, server rendering, route handlers, and a single initial deployment unit. |
| UI | React 19 stable line, as required/supported by the selected Next.js release | Component model with broad ecosystem support. Let the framework's supported React peer range determine the exact package pair. |
| Language | TypeScript stable release supported by the selected Next.js toolchain | Static contracts across domain, API, and UI code. |
| Database | PostgreSQL 18 stable line, subject to the selected hosting provider's support window | Transactions, relational constraints, numeric/integer money storage, indexes, and durable ledger records. |
| ORM and migrations | Drizzle ORM and Drizzle Kit latest compatible stable releases | Typed SQL-oriented access with explicit schema and migration artifacts; no hidden migration side effects. |
| Authentication | Better Auth stable release using its PostgreSQL/Drizzle adapter | A maintained TypeScript authentication layer with database-backed sessions and room for organization membership. Keep authorization policy in TradeLoop's domain layer. |
| Validation | Zod 4 stable line | Shared runtime validation for request payloads, forms, and environment configuration. |
| Unit/integration checks | Vitest stable line | Fast tests for domain rules, pricing, allocation arithmetic, and service boundaries. |
| Browser acceptance checks | Playwright Test stable line | Exercise buyer, supplier, and operator workflows against the running application. |

Before dependency installation, verify exact stable versions, Next.js/React peer compatibility, Better Auth's Drizzle adapter support, Node and PostgreSQL support windows, and current advisories from primary package documentation. Do not use prereleases for production dependencies without an explicit decision. Exact patch pins belong in `package.json` and the package-manager lockfile once implementation starts.

## Shape: modular monolith

Start with one Next.js application and one PostgreSQL database, divided into explicit domain modules. Keep business rules independent of route handlers and UI. This is easier to operate for the initial team than microservices and still leaves provider, notification, and fulfillment boundaries that can be extracted if measured needs justify it.

```text
Buyer / Supplier / Operator browser
                 |
       Next.js App Router UI
                 |
  Server actions / Route handlers
                 |
     Application use cases
       |       |        |
   Identity  Procurement  Money & integrations
       |       |        |       \
       +-------+--------+     Provider adapters
                 |             - conventional payment adapters (future, provider-independent)
                 |             - cryptocurrency payment adapters (future, subject to decisions)
        PostgreSQL + Drizzle   - notifications (future)
```

Suggested code boundaries when implementation begins:

```text
src/
  app/                 # Next.js routes and thin request adapters
  modules/
    identity/          # users, sessions, buyer/supplier membership, access rules
    catalog/           # normalized products and supplier offers
    demand/             # demand requests, campaigns, aggregation, matching
    sourcing/           # RFQs, quotation versions, award decisions
    orders/              # buyer allocations, supplier orders, fulfillment
    finance/             # payment records, ledger, reconciliation, commissions
    savings/             # baseline and outcome calculations
  db/                    # Drizzle schema, connection, migration configuration
  integrations/          # provider interfaces and concrete adapters
  shared/                # errors, identifiers, money/unit helpers, schemas
```

Modules may use other module interfaces/use cases, but should not reach into another module's tables casually. Route handlers authenticate, validate input with Zod, call a use case, and map a typed result to an HTTP response. They must not contain allocation or commission calculations.

## Domain and data integrity

- Model buyer organizations and supplier organizations explicitly. Scope every buyer/supplier query by the authenticated membership or authorized operator context.
- Store normalized products separately from supplier offers. Quantity tiers and supplier terms belong to offers or quotations, not global product records.
- Keep campaigns, participating demand lines, buyer allocations, awarded quotations, supplier orders, and fulfilment events as linked but distinct records. This allows one campaign to produce orders from multiple suppliers while preserving each buyer's share.
- Use stable IDs, foreign keys, unique constraints, and database transactions around award/allocation/order creation. Add idempotency keys to retryable commands that can create financial or order records.
- Represent NGN amounts in integer kobo (or a suitably bounded integer type) and quantities with explicit units/precision. Never use binary floating point for money. Define rounding and allocation remainder rules before settlement work.
- Treat confirmed money movements as append-only transaction/ledger records. Corrections are compensating records with actor, reason, timestamp, and links; do not silently rewrite a settled amount.
- Store provider event IDs and idempotency status so duplicate callbacks do not duplicate payment records. Verify callback authenticity against the provider's documented mechanism before applying a state change.
- Preserve source, timestamp, actor, and calculation inputs for quotation awards, commissions, savings baselines, and manual reconciliation actions.

## Authentication and authorization

Use Better Auth for credential/session lifecycle, configured with secure cookies and PostgreSQL persistence. Use its organization capabilities only where they fit the reviewed release; otherwise implement a narrow TradeLoop membership model in the application schema. A session proves identity, not access to a buyer, supplier, or order. Every use case must check role and resource membership on the server. Operator permissions should be explicit and auditable. Keep authentication provider internals behind a small application boundary so a later change does not spread through procurement logic.

MFA, phone verification, business KYC, and account recovery policy need product/security decisions before production. Never log passwords, session tokens, payment credentials, signing secrets, or unredacted payment payloads.

## Payments and reconciliation boundary

Define a provider-independent orchestration interface for payment initiation, status lookup, callback/event verification, and supported reversal/refund actions. Approved conventional methods (including bank transfer, debit/credit cards, gateways/PSPs and other local or international services) and optional cryptocurrency services should be isolated in replaceable adapters. Do not require a particular provider, coin, stablecoin, network or wallet; any direct wallet route remains a future decision. Use explicit method-specific state transitions, preserve provider and blockchain references, and make verified event handling idempotent.

The internal payment record and reconciliation model must not claim that a provider settled funds. Distinguish authorization, payment confirmation, settlement and supplier payout; they require separate evidence. Track initiation, pending/unknown, confirmed, failed, reversed/refunded and reconciliation-needed states according to verified method contracts. For crypto, track rate evidence, amount expiry, asset/network, transaction references and required blockchain confirmations. Reconcile references, amounts, fees and settlement with buyer allocations and supplier payable/commission calculations. Adding or removing a provider must not rewrite procurement workflows. No payment adapter or live behavior is part of Stage 0.

## Testing strategy

When application code exists, use:

- **Unit tests (Vitest):** quantity aggregation, unit normalization boundaries, tier-price selection, allocation arithmetic, commission rules, savings calculations, and payment state transitions.
- **Database integration tests (Vitest with an isolated PostgreSQL database):** constraints, transactions, authorization scoping, idempotency, concurrent campaign close/award behavior, and reconciliation records.
- **Browser acceptance tests (Playwright):** buyer campaign participation and allocation confirmation; supplier quotation response and fulfilment updates; operator award and reconciliation review.
- **Provider contract tests:** recorded synthetic fixtures and provider sandbox tests for signature/callback verification. Never use live money in routine CI.
- **CI checks:** typecheck, lint, unit/integration suites, migration validation, and a production build. Keep secrets in the CI secret store and use synthetic data.

Stage 1A adds unit and browser smoke tests for identity/business foundations. Broader PostgreSQL integration and marketplace workflow tests remain future work.

## Stage 0 decisions and open design work

**Decided:** independent codebase and history; Next.js/React/TypeScript direction; PostgreSQL/Drizzle; Zod; automated tests; modular monolith; no copied reference code; no fictional payment support.

**Implemented in Stage 1A:** npm package manager; version-locked dependencies; identity tables, business membership and verification model; internal operator provisioning command; local PostgreSQL Compose configuration; Nigeria market defaults.

**Still open:** hosting and production database provider; detailed campaign commitment/cancellation rules; product and unit normalization policy; all payment provider/method and settlement decisions; custody and marketplace split settlement; crypto processor vs direct wallet, supported assets/networks, supplier crypto vs fiat, fees and FX; refund/dispute/chargeback responsibilities; licensing and regulatory obligations; supported countries and currencies; fee/tax treatment; buyer approval limits; delivery and proof-of-receipt process; data retention, MFA, email delivery and incident operations.

## Technical references

- [Next.js installation and system requirements](https://nextjs.org/docs/app/getting-started/installation)
- [Next.js version 16 upgrade guide](https://nextjs.org/docs/app/guides/upgrading/version-16)
- [Better Auth documentation](https://www.better-auth.com/docs)
- [Better Auth Drizzle adapter](https://www.better-auth.com/docs/adapters/drizzle)
- [Drizzle ORM documentation](https://orm.drizzle.team/docs/overview)
- [PostgreSQL versioning policy](https://www.postgresql.org/support/versioning/)
