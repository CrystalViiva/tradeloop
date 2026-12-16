# TradeLoop

TradeLoop is an independently developed Nigerian B2B procurement marketplace. Stage 1A establishes the application foundation and implements personal accounts, business profiles, memberships, and internal verification review. Marketplace workflows, external checks, and payment integrations are not implemented.

## Product and technical direction

- [Product direction](docs/TRADELOOP_PRODUCT_DIRECTION.md)
- [Architecture](docs/TRADELOOP_ARCHITECTURE.md)
- [Reference research](docs/TRADELOOP_REFERENCE_RESEARCH.md)
- [Stage 1A technical guide](docs/TRADELOOP_STAGE_1A.md)

Research projects are references only. This repository does not copy their source, assets, branding, or Git history.

## Local development

Requirements: Node.js 22.13+ and PostgreSQL 18, either installed locally or through Docker Compose.

```sh
docker compose up -d postgres
npm install
```

Copy `.env.example` to `.env` (`Copy-Item .env.example .env` in PowerShell). Replace `BETTER_AUTH_SECRET` with a fresh random secret, then run:

```sh
npm run db:generate
npm run db:migrate
npm run dev
```

See the [Stage 1A guide](docs/TRADELOOP_STAGE_1A.md) for environment variables, operator provisioning, tests, and limitations.
