# TradeLoop Stage 1A: Technical Foundation, Identity and Business Accounts

**Status:** Implemented foundation; deployment and external business checks are not configured.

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

Docker is optional. For a local PostgreSQL 18 database using the included Compose file:

```sh
docker compose up -d postgres
```

Alternatively install PostgreSQL locally and create a database/user matching your `DATABASE_URL`. No hosted database is required. Then:

```sh
npm install
cp .env.example .env
# Replace BETTER_AUTH_SECRET with a random value (for example, `openssl rand -base64 32`)
npm run db:generate
npm run db:migrate
npm run dev
```

Commit generated migrations. Environments apply migrations with `npm run db:migrate`; do not use schema push or automatic production synchronization.

## Authentication and permissions

Better Auth owns password hashing, session persistence, expiry, cookie handling, and email/password endpoints. Passwords require at least 12 characters and have a 128-character maximum. Authentication routes use Better Auth's rate limiter. The frontend's signup fields never grant a platform role; signup hooks strip role-like values, then assign the buyer baseline in a database hook.

Platform roles are stored separately from business access:

- `buyer`: baseline platform role for a new account.
- `supplier`: assigned when a member creates a supplier or dual-role business profile.
- `operator`: granted only by an explicit database-backed CLI command; never accepted from public signup or business profile input.

To provision an operator, the person must first register. A trusted administrator then runs `npm run operator:grant -- person@example.com` against the intended database. The command does not create accounts and grants no public endpoint for role changes. Operator routes check the server-side role record on each request.

Business records are private to their members. A membership grants access to that business; owners and admins can edit details and submit for review. Ordinary members can view their business but cannot edit or submit it. Users may join multiple businesses. The business role can be buyer, supplier, or both.

## Business account lifecycle and review

Creating a business saves it as `unsubmitted`. An owner/admin submits the profile to move it to `pending`. An operator can review pending applications as `verified` or `rejected`; rejection requires a reason. Each submission and decision creates an append-only event with actor, prior/new state, note, and timestamp. Reviewer ID and review time are retained on the current business profile. A rejected business may be corrected and resubmitted. Pending profiles cannot be edited; verified profiles are immutable in this stage.

“Verified” means only that an authorized TradeLoop operator marked the internal application reviewed. No CAC, identity, address, tax, or other external verification is performed or implied.

## Implemented and planned

Implemented: email/password registration and login, server sessions, separate profiles and memberships, Nigeria phone normalization to `+234`, business create/read/update, owner/admin submission, internal operator review, audit history, and minimum account UI.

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

For browser checks, start `npm run dev` in a separate terminal, install Playwright Chromium once with `npx playwright install chromium`, then run `npm run test:e2e`. The current smoke test checks the registration screen; authenticated journey coverage needs a running database. Database integration coverage should be expanded with an isolated PostgreSQL CI service.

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
- Operator grants are audited only by database actor reference for verification decisions; operator role grant/revocation currently relies on the trusted provisioning command and operational database logs.
- No invitation flow exists yet, so additional business members require future operator/admin tooling.
- Business details are intentionally visible to every member of that same business. Cross-business reads are denied.
- The application is not deployed and has no hosting or hosted database assumptions.
- `npm audit --omit=dev` reports four moderate advisories for esbuild 0.18.x pulled through Drizzle Kit 0.31.11's config loader. The advisory concerns esbuild's development server; TradeLoop does not start that server. `npm audit fix --force` proposes downgrading Drizzle Kit to 0.18.1, so that breaking change was not applied. Revisit when a stable Drizzle Kit release removes the affected loader dependency.
- On this managed Windows host, Next's native SWC binary fails to load. The production build was verified with Next's WebAssembly fallback and Webpack; standard supported environments can use the normal Next build command.
