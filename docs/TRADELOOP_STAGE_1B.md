# TradeLoop Stage 1B: Brand, Design System and Dashboard

**Status:** Implemented on top of the Stage 1A account and verification foundation.

## Brand and visual system

The signed-in workspace uses the supplied TradeLoop transparent PNG wordmark. A separate light-on-dark PNG variant is generated from the source pixels for dark navigation; the original reference asset remains unchanged. The dashboard uses a warm light content surface, white cards, restrained status colors, and procurement-focused hierarchy. Sample figures in the reference are not displayed as application data. Stage 1B.1 refines the navigation to graphite and uses a restrained teal derived from the logo; see [Stage 1B.1](TRADELOOP_STAGE_1B1.md).

Shared CSS custom properties define the graphite, brand teal, ivory, surface, text, status, spacing, radius, border, and shadow tokens. Shared UI primitives in `src/components/ui.tsx` provide buttons, cards, page headers, status badges, and empty states. Global styles include form controls, focus rings, responsive navigation, reduced-motion support, and table primitives for later data views.

## Account workspace

The root page keeps the existing Better Auth registration, login, profile update, sign-out, business creation, business submission, and operator review flows. After session retrieval, it loads the authenticated user's business memberships from `GET /api/businesses`. The overview shows actual membership counts, buyer/supplier business capabilities, verification states, and contact/location fields. A selector switches the overview context when the user belongs to multiple businesses.

Operator navigation and review cards are shown only when the existing operator endpoint authorizes the session. Business status retains its internal meaning: “Internally reviewed” does not claim external CAC, identity, or address verification. The app makes no supplier, order, campaign, payment, savings, or stock claims.

The procurement activity area is an honest empty state because those workflows are not implemented. Navigation currently covers Overview, Businesses, Account, and (for authorized operators) Review queue. Mobile uses a collapsible, keyboard-dismissable navigation rail and a stacked content layout; desktop keeps the sidebar beside the workspace.

## Data and limitations

- Dashboard data comes from existing authenticated APIs; the UI does not add database tables, migrations, or alternate authorization paths.
- Multiple business profiles remain independently selectable and retain their own buyer/supplier type and internal review status.
- Business edits remain limited to the existing API capability; this stage provides account and profile navigation without adding a new business editing workflow.
- Marketplace discovery, supplier catalogues, procurement activity, and external verification are not available in Stage 1B.

## Verification

Run `npm run test`, `npm run test:integration`, `npm run typecheck`, `npm run lint`, `npm run build -- --webpack`, and `npm run test:e2e`. The dashboard browser coverage signs up a synthetic user, creates separate buyer and supplier business profiles, switches the selected business, checks the responsive mobile menu, and verifies sign-out and sign-in. E2E requires a local test database ending in `_test`.
