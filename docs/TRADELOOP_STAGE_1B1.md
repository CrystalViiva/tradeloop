# TradeLoop Stage 1B.1: Review Detail and Reliability

Stage 1B.1 hardens the account dashboard and operator review flow before Stage 2. It does not add marketplace or payment functionality, schema changes, or migrations.

## Visual direction

The primary logo uses deep navy ink, approximately `#101C34`, with bright blue and teal accents. The dashboard keeps the original logo assets and uses graphite navigation (`#171A21`) with warm ivory and white content surfaces. A deeper teal (`#087C74`) derived from the logo supplies readable accents for links, focus indicators, and controls. Status colors remain separate so review states are easy to distinguish.

## Operator review

`GET /api/operator/businesses/[businessId]` returns the business application and its verification events. The route requires a signed-in user and checks the persisted operator role on the server. It does not require business membership. Missing or malformed business IDs return 404. The existing history and decision route remains operator-only; decision validation, pending-only transitions, transaction handling, and database audit protections remain in place.

The dashboard shows the application fields, submission and review dates, and event history before presenting verify/reject actions. Rejection requires a five-character reason. Both actions require confirmation and lock while a decision is being saved; after success, the detail and queue refresh.

## Dashboard request handling

Session, business, queue, detail, and mutation requests distinguish loading, available, empty, authorization, validation, server, network, and invalid-response outcomes. Failed reads remain visible and can be retried; they are not shown as empty data. Better Auth interactions report returned errors and caught network failures. User-facing messages use live status or alert regions.

## Verification

The dashboard API helper has focused tests for empty success, HTTP failures, malformed responses, and network errors. PostgreSQL integration tests cover operator detail access independent of membership, ordinary-user denial, and event history. Playwright covers API access denial, review detail and decision interaction, and retrying a failed business-list request. See the Stage 1A guide for local PostgreSQL test-database requirements and the full command list.

No dependencies were added or updated. The previously documented four moderate findings in the Drizzle Kit/esbuild development dependency chain were not re-audited in this stage; see the Stage 1A guide for the existing advisory details.
