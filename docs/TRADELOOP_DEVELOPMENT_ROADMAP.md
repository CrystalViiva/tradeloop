# TradeLoop Development Roadmap

**Status checked:** local `main` and `origin/main` both at `fab4ff7a53f85a001d3651ee65d787ec7f3b07f8`; clean at inspection. This is the roadmap and implementation evidence as of that commit, not a claim that planned work exists.

## Stage map

| Stage | Scope | Repository status at `fab4ff7` | Dependencies / exit gate |
|---|---|---|---|
| 1A — Foundation and accounts | Authentication, business accounts/membership, roles/capabilities and verification foundation | Implemented. Source, migrations and tests present. External business checks, invitations, email delivery and production configuration absent. | Foundation for all later work. |
| 1B — Dashboard and brand identity | Responsive dashboard, business management and operator review foundation | Implemented and included in history. | Stage 1A. |
| 1B.1 — Quality and operator review hardening | Operator application details, secure authorization/history, dashboard reliability, regression and graphite/ivory identity | Implemented and pushed in `fab4ff7`. Unit test evidence exists; prior session reports typecheck/lint/Webpack build/compose-config pass. Integration and E2E could not be run in that execution due unavailable DB configuration/engine; current workspace likewise has no `TEST_DATABASE_URL`, and Docker Engine is unreachable. PostgreSQL 18.7 is not independently verified in this execution context. | Before marketplace implementation, meet this stage's test acceptance on the required PostgreSQL 18 test environment or explicitly resolve the environment blocker. Detailed spec: `stages/STAGE_1B_1.md`. |
| 2A - Supplier onboarding and management | Verified-business owner/admin self-service applications with extensible private, proportionate evidence; operator-controlled approval/activation; five-business-day review target (not a guarantee); allow-listed profile and mediated enquiry | Not started. Current supplier capability and reusable business-scoped permission helper exist; supplier profile/onboarding/storefront workflows do not. | 1A/1B.1 accepted; pending-edit behavior, evidence storage/access and external verification remain open; provisional retention needs legal review before production. |
| 2B - Product catalogue management | Operator-managed categories; explicit units without assumed conversion; supplier-declared price model/currency labeled indicative until approved confirmation; timestamped declared availability, not reserved stock | Not started. No catalog tables/routes/UI. | 2A; catalog, unit, price and availability policies documented. |
| 2C - Buyer marketplace discovery | Public discovery of approved supplier listings with allow-listed supplier information, category and state/LGA discovery | Not started. | 2B; public projection, location, search and disclosure policies documented. |
| 3A - Group-buying foundation | Non-binding campaign expressions of interest, unitized demand aggregation and approved progress/threshold tracking; no orders, supplier commitments, payments, inventory reservations or delivery obligations | Not started. | 2C; thresholds, products, dates, withdrawal, quantity edits, privacy and missed-target rules remain decisions. Stage remains non-binding. |
| 3B — Supplier quotations and bulk pricing | Supplier quote submissions, tiers, comparison, revisions, buyer selection, expiry | Document only in this programme. No implementation authorized. | 3A and approved quote/tier/award terms. |
| 4 — Procurement orders and fulfilment | Allocation, orders, acceptance, tracking, fulfilment, delivery, cancellation and disputes | Document only. | 3B plus allocation and operational terms. |
| 5 — Payments and reconciliation | Provider-independent payment orchestration with replaceable conventional and cryptocurrency adapters, normalized references/status, reconciliation, refunds/failures/fees and financial audit | Document only; no payment implementation or real-money processing. | Stage 4 plus approval of provider/method availability, settlement/custody, crypto, fees/FX, refunds/disputes, jurisdictions, compliance, operations and security decisions. |
| 6 — Operations, reporting and intelligence | Operations/admin, actual procurement/supplier reporting, spending/savings and exports | Document only. Metrics must be derived from real records, with declared formulas. | Source workflows implemented; operator scope and metric definitions. |
| 7 — Security and production readiness | Security/authorization/tenant audit, privacy, abuse protection, performance, backups, monitoring, deployment, legal readiness and E2E | Document only. | Product workflows and operational/legal readiness; all high-risk findings resolved. |
| Pilot launch | Controlled real buyer/supplier onboarding and behavior validation | Not authorized or implemented here. | Stage 7 gate and explicit production/pilot approval. |

## Serial delivery gates

Each stage has an implementation contract in `docs/stages/`. Execute only one stage at a time: verify clean branch and commit, read the stage spec, inspect current source, state a scoped plan, implement, run stage-appropriate tests, review complete diff and security/tenant boundaries, update docs, commit and push that milestone, then verify remote SHA and clean tree. Do not combine stages. A stage is complete only when its acceptance and definition-of-done criteria pass, tests actually run, migrations are reviewed, and no unresolved critical decision or failure blocks it.

### Stop / approval gates

- Do not overwrite or discard existing changes; reconcile any unexpected working-tree or remote differences before edits.
- Stop when required tests cannot run because the target environment is unavailable; report the exact blocker and commands needed. Preserve all data and do not reset/delete volumes.
- Mark uncertain business policy `DECISION REQUIRED — DO NOT ASSUME`. Stage 3A participation remains non-binding under every campaign policy; do not introduce commitments, orders, payments, stock reservations or supplier obligations in that stage.
- Do not implement Stage 3B or later during this unattended programme. Do not enable live money, deploy production, or migrate production data.
- Prefer existing identity/business models, design primitives, and services. No speculative schema or dependency changes.

## Verification baseline and current gaps

Repository scripts include unit (`npm run test`), PostgreSQL integration (`npm run test:integration`), typecheck, lint, Webpack production build, Playwright (`npm run test:e2e`), and Compose config. Stage 1B.1 commit documentation reports API/UI coverage and unit tests; the previous execution record says unit/typecheck/lint/build/config passed, while integration/E2E did not start because no local test URL/working Docker engine was available. This host presently reports `TEST_DATABASE_URL configured: False` and Docker Engine unavailable. A Playwright `.last-run.json` artifact says `passed` but is not sufficient evidence of which tests ran or which commit it covered. Existing Stage 1A guide records an older successful PostgreSQL 18.7 run; that historical result is not a current server-version query. Before the Stage 1B.1 gate can be considered independently verified in this execution context, query `SHOW server_version` on the actual PostgreSQL 18.7 target and run the isolated database suites. Never print connection credentials.

## Stage specifications

- [Stage 1B.1](stages/STAGE_1B_1.md)
- [Stage 2A](stages/STAGE_2A.md)
- [Stage 2B](stages/STAGE_2B.md)
- [Stage 2C](stages/STAGE_2C.md)
- [Stage 3A](stages/STAGE_3A.md)
- [Stage 3B](stages/STAGE_3B.md) — documentation only
- [Stage 4](stages/STAGE_4.md) — documentation only
- [Stage 5](stages/STAGE_5.md) — documentation only
- [Stage 6](stages/STAGE_6.md) — documentation only
- [Stage 7](stages/STAGE_7.md) — documentation only
