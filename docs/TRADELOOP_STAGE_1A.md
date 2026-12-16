# TradeLoop Stage 1A: Technical Foundation, Identity and Business Accounts

**Status:** Stage 1A foundation with PostgreSQL migration and authorization hardening. Deployment and external business checks are not configured.

Resolved implementation versions are pinned in `package.json` and `package-lock.json`: Next.js 16.5.1 / React 19.3.1, Better Auth 1.7.30, Drizzle ORM 0.45.4 / Drizzle Kit 0.31.11, Zod 4.6.7, Vitest 4.1.12, Playwright 1.66.0, and ESLint 10.17.0. Node.js 24 LTS is the tested runtime.

## Application structure

- `src/app`: App Router page and HTTP route handlers. Route handlers are thin and use Zod validation.
- `src/modules/identity`: Better Auth setup and server-side identity/role checks.
- `src/modules/businesses`: business input schemas and account/verification use cases.
- `src/db`: PostgreSQL connection and Drizzle schema.
- `src/shared`: validated environment, market defaults, phone normalization, and safe error responses.
- `drizzle`: reviewed SQL migrations generated from the Drizzle schema.
- `tests` and `e2e`: unit policy/phone tests and a basic Playwright smoke test.

## Environment variables

Copy `.env.example` to `.env`. Required values are `DATABASE_URL`, `BETTER_AUTH_SECRET` (at least 32 characters), and `BETTER_AUTH_URL`. `APP_COUNTRY`, `APP_CURRENCY`, `APP_LOCALE`, and `APP_TIME_ZONE` default to `NG`, `NGN`, `en-NG`, and `Africa/Lagos`. These are configuration defaults, not currency/locale hardcodes scattered across feature code. `minorUnit: 2` means any future NGN money amounts must use integer kobo; Stage 1A does not store or move money.

Use a newly generated random auth secret in every environment. Never reuse the example value or commit `.env`.

## Local database and migrations

The included Compose service uses PostgreSQL 18 and a named volume. Start it without deleting or resetting that volume:

```sh
docker compose up -d postgres
docker compose ps postgres
```

The volume mounts at `/var/lib/postgresql`, as required by the PostgreSQL 18 image's versioned data-directory layout. A volume created with an older PostgreSQL image may contain an incompatible data directory; do not point PostgreSQL 18 at it or reset it. Keep that volume intact and use a separate named volume for a fresh database, or follow a PostgreSQL major-version upgrade procedure.

Compose maps port 5432 by default. If another local PostgreSQL service owns that port, set a different host port before starting Compose and use the same port in `DATABASE_URL`:

```powershell
$env:TRADELOOP_POSTGRES_PORT = '55432'
docker compose up -d postgres
```

With that port override and the example Compose credentials, local development uses `postgresql://tradeloop:change-me@localhost:55432/tradeloop`; the isolated integration database uses `postgresql://tradeloop:change-me@localhost:55432/tradeloop_test`. Update the ignored `.env` connection strings to match the selected host port and Compose credentials, or set `DATABASE_URL`/`TEST_DATABASE_URL` in the shell before running commands. The application, Drizzle, and test configuration load `.env`, while an explicitly set process environment variable takes precedence.

Alternatively install PostgreSQL locally and create a database/user matching your `DATABASE_URL`. No hosted database is required. Copy `.env.example` to `.env`, set a fresh `BETTER_AUTH_SECRET`, and set `DATABASE_URL` to the local database. Then:

```sh
npm install
# Replace BETTER_AUTH_SECRET with a random value (for example, `openssl rand -base64 32`)
npm run db:generate
npm run db:migrate
npm run dev
```

`npm run db:generate` compares Drizzle schema and migration snapshots; it does not connect to PostgreSQL. Commit reviewed generated migrations. Environments apply them with `npm run db:migrate`; do not use schema push or automatic production synchronization. The reviewed migration adds database checks and triggers for verification history, removes obsolete global buyer/supplier platform-role rows, and migrates any legacy `granted_by` references for existing operators into role history. Legacy grants without an actor reference are labeled as unattributed.

## Authentication and permissions

Better Auth owns password hashing, session persistence, expiry, cookie handling, and email/password endpoints. Passwords require at least 12 characters and have a 128-character maximum. Authentication routes use Better Auth's rate limiter. Signup hooks strip role-like values; public registration assigns no platform role.

Platform roles are stored separately from business access. `operator` is the only platform role. The former `buyer` platform role had no authorization consumers; buyer capability is represented by the business role. Supplier capability is also business-scoped:

- Viewing a supplier business requires membership in that supplier or dual-role business; all three membership roles may view it.
- Managing supplier business details, catalogues, or offers requires that business to be supplier/dual-role and the user's membership there to be `owner` or `admin`.
- A `member` cannot manage those resources. Membership in another supplier business grants no access.
- Changing a business to buyer removes supplier capability immediately because checks read the current business role.
- Operator moderation remains separate and requires the platform operator role. Operator access does not imply supplier membership or catalogue access.

To provision the initial operator, first register the account, then run `npm run operator:grant -- person@example.com --bootstrap-by='administrator identity'` against the intended local database. Later grants require an active operator: `npm run operator:grant -- person@example.com --by=operator@example.com`. Revocation requires an active operator: `npm run operator:revoke -- person@example.com --by=operator@example.com`. The command does not create accounts or expose a public role-change endpoint. Grants/revocations are recorded transactionally with actor and target; an unattributed bootstrap event records its supplied administrator label. The last operator cannot be revoked.

Business records are private to their members. A membership grants access to that business; owners and admins can edit details and submit for review. Ordinary members can view their business but cannot edit or submit it. Users may join multiple businesses. The business role can be buyer, supplier, or both.

## Business account lifecycle and review

Creating a business saves it as `unsubmitted`. An owner/admin submits the profile to move it to `pending`. An operator can review pending applications as `verified` or `rejected`; rejection requires a reason. Each submission and decision creates an event with actor, prior/new state, note, and timestamp. PostgreSQL checks valid transitions, requires the event to match the business's current state and an authorized actor, and rejects updates/deletes to verification and operator-role events. A restrictive foreign key prevents deleting a business with verification history. PostgreSQL owners/superusers can still disable triggers or alter schema, so this is application-database integrity, not protection from privileged database administrators. Reviewer ID and review time are retained on the current business profile. A rejected business may be corrected and resubmitted. Pending profiles cannot be edited; verified profiles are immutable in this stage.

“Verified” means only that an authorized TradeLoop operator marked the internal application reviewed. No CAC, identity, address, tax, or other external verification is performed or implied.

## Implemented and planned

Implemented: email/password registration and login, server sessions, separate profiles and memberships, Nigeria phone normalization to `+234`, business create/read/update, owner/admin submission, internal operator review, audit history, and a responsive account workspace/dashboard (Stage 1B).

Planned: email delivery/verification, password reset delivery, MFA, external KYC, business invitation and membership management, richer profile editing UI, catalog, campaigns, quotations, orders, procurement allocation, payments, escrow, payouts, and financial records. No payments or payment-provider credentials are part of Stage 1A.

## Commands and checks

```sh
npm run dev
npm run db:generate
npm run db:migrate
npm run typecheck
npm run lint
npm test
npm run build
```

For browser checks, install Playwright Chromium once with `npx playwright install chromium`, then set `TEST_DATABASE_URL` to the local `_test` database and run `npm run test:e2e`. Playwright starts its own app server against that database and covers signup, session retrieval, business creation/update, cross-business denial, and forged operator-signup denial. It refuses non-local databases and never reuses an unrelated running app server.

The PostgreSQL integration suite uses a separate database ending in `_test`; it refuses non-local hosts and never drops or resets a database. To create a separate database beside the one in `DATABASE_URL`, run:

```powershell
npm run db:test:create
$env:TEST_DATABASE_URL = 'postgresql://tradeloop:change-me@localhost:55432/tradeloop_test'
$env:DATABASE_URL = $env:TEST_DATABASE_URL
npm run test:integration
```

The create command only creates the derived test database when absent and leaves an existing one unchanged. The suite applies pending migrations, creates uniquely named synthetic users/businesses, and retains their records and audit events in that isolated test database. Point it only at a local disposable test database. The suite exercises Better Auth registration/login/session/profile flows, business membership/update rules, operator grant/revoke history, verification approval/rejection/history, supplier business scoping, cross-business denial, and concurrent review decisions.

This managed Windows host has an invalid native Next.js SWC binary. The verified local workaround is:

```powershell
$env:NEXT_TEST_WASM_DIR = (Resolve-Path 'node_modules/@next/swc-wasm-nodejs').Path
npm run dev -- --webpack
# In a second terminal, set NEXT_TEST_WASM_DIR the same way before running Playwright.
npm run build -- --webpack
```

This workaround is specific to the host used for Stage 1A verification. It is not needed when Next's native compiler loads normally.

## Known limitations

- No email transport is configured. Accounts can currently be used without email verification; production email verification and password recovery need delivery configuration.
- Phone parsing supports Nigerian national and `+234` input only; it is not a general global phone-number library.
- There are no supplier catalogue or offer endpoints yet. The reusable business-scoped supplier permission check is in place for those future operations; it requires owner/admin membership for management.
- Bootstrap operator attribution is a supplied label because no operator actor exists yet. Later role changes reference the acting operator account. Historic grants without a stored `granted_by` actor remain unattributed; the migration does not invent an actor. Database superusers can bypass trigger-based event protections.
- No invitation flow exists yet, so additional business members require future operator/admin tooling.
- Business details are intentionally visible to every member of that same business. Cross-business reads are denied.
- The application is not deployed and has no hosting or hosted database assumptions.
- PostgreSQL 18.7 verification passed against a separate Compose volume. The previous local volume contains PostgreSQL 17 data and remains preserved; it must not be mounted into PostgreSQL 18 without a major-version upgrade. Migration reruns, schema generation, all seven database integration tests, ten unit tests, TypeScript, ESLint, the Webpack production build, and both Playwright tests passed on PostgreSQL 18.7.
- npm reports four moderate package findings for one esbuild advisory: `drizzle-kit@0.31.11` -> `@esbuild-kit/esm-loader@2.6.5` -> `@esbuild-kit/core-utils@3.3.2` -> nested `esbuild@0.18.20`. `drizzle-kit` is also an optional peer of Better Auth. The separate Drizzle Kit `esbuild@0.25.12` copy is outside the advisory's affected range. The advisory concerns esbuild's development server CORS behavior; TradeLoop does not start that server ([GHSA-67mh-4wv8-2f99](https://github.com/advisories/GHSA-67mh-4wv8-2f99)). npm's proposed automatic fix downgrades Drizzle Kit to 0.18.1, so that breaking downgrade is not applied. Current stable Drizzle Kit remains 0.31.11; revisit when a compatible release removes the affected dependency path.
- On this managed Windows host, Next's native SWC binary fails to load. The production build was verified with Next's WebAssembly fallback and Webpack; standard supported environments can use the normal Next build command.
