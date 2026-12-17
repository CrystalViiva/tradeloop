# TradeLoop

TradeLoop is an independently developed Nigerian B2B procurement marketplace. Stages 1A and 1B establish the application foundation, business accounts, internal review, and a responsive account dashboard. Marketplace workflows, external checks, and payment integrations are not implemented.

## Product and technical direction

- [Product direction](docs/TRADELOOP_PRODUCT_DIRECTION.md)
- [Product requirements](docs/TRADELOOP_PRODUCT_REQUIREMENTS.md)
- [Architecture](docs/TRADELOOP_ARCHITECTURE.md)
- [System architecture](docs/TRADELOOP_SYSTEM_ARCHITECTURE.md)
- [Development roadmap and stage specifications](docs/TRADELOOP_DEVELOPMENT_ROADMAP.md)
- [Reference research](docs/TRADELOOP_REFERENCE_RESEARCH.md)
- [Stage 1A technical guide](docs/TRADELOOP_STAGE_1A.md)
- [Stage 1B dashboard and design system](docs/TRADELOOP_STAGE_1B.md)
- [Stage 1B.1 review detail and reliability](docs/TRADELOOP_STAGE_1B1.md)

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
