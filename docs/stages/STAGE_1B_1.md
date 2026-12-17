# Stage 1B.1 — Quality and Operator Review Hardening

**Status:** Implementation committed as `fab4ff7`; this specification records its acceptance contract and the remaining verification caveat. It is not permission to repeat completed implementation.

1. **Objective.** Give operators sufficient private application detail and history, and make the dashboard's asynchronous states reliable and accessible before marketplace work.
2. **Scope and exclusions.** Operator detail/history and pending-only decision UI, auth checks, request states/retries, graphite/ivory logo-compatible refinement and regression coverage. No marketplace feature, schema migration, external verification or new dependency.
3. **Dependencies.** Stage 1A/1B identity, business membership, operator role, verification events, shared dashboard and design tokens.
4. **User stories.** Operator inspects a business without membership and decides with context; ordinary member sees only own businesses; user can recover from failed dashboard requests.
5. **Functional requirements.** Detail includes business identity/category/contact/location/registration/capability, status/submission dates and ordered review events. Pending records allow verify/reject; rejected decision has reason; confirmation precedes mutation; successful mutation refreshes queue/detail.
6. **Permissions.** Authenticated persisted operator role required at server route/service for detail, history and decision. Ordinary business APIs remain member-scoped; never authorize using client role state. 401/403/404 are safe and non-leaking.
7. **User journeys.** Queue → open detail → inspect status/history → confirm verify or enter reason and confirm reject → receive success/failure → refreshed record. Ordinary users cannot navigate into operator detail.
8. **Business rules.** Only pending applications can be decided; database transition triggers and append-only event history remain authoritative; reject reason minimum follows current schema policy. Concurrent review yields conflict, not duplicate event.
9. **Database requirements.** No migration. Reuse businesses, user_roles, verification_events and existing audit constraints.
10. **API requirements.** `GET /api/operator/businesses/[businessId]` returns application plus history after session and server operator check. Existing queue/history/decision APIs retain checks and safe errors. Failed paths expose no application payload.
11. **UI and responsive design.** Detail panel/page works desktop/mobile; clear date/status/history, explicit action confirmation, busy/disabled controls, live success/error messaging, keyboard/focus support. Preserve TradeLoop logo assets, graphite/ivory and reduced-motion support.
12. **Validation requirements.** Validate IDs, decisions and trimmed rejection reason at server boundary; reject malformed response shapes in client; prevent double-click and stale decisions.
13. **Security considerations.** No cross-business member bypass except operator-only endpoints; no trusted client role; no private fields on public/member list. Preserve DB audit immutability.
14. **Error and edge cases.** Anonymous, ordinary user, missing business, malformed ID, empty history, malformed JSON, network/server error, expired session, duplicate decision and concurrent reviewer are distinct outcomes.
15. **Integration requirements.** Existing Better Auth session and business service, no additional integration.
16. **Unit and integration tests.** Unit covers response-state classification. DB integration covers unauthorized access, operator non-member access, private field/history access, pending-only, rejection reason, transition and audit behavior.
17. **End-to-end scenarios.** Operator inspects and decides; ordinary user denied; failed business list shows retry; duplicate submissions prevented; mobile navigation/layout remains usable.
18. **Acceptance criteria.** Code and test coverage are present in `fab4ff7`. Prior execution reported unit 18/18, typecheck, lint and Webpack build pass. Database integration/E2E and PostgreSQL 18.7 query were not completed in that execution; current host has no configured `TEST_DATABASE_URL` and Docker Engine unavailable. A stale `.last-run.json` is not proof. Stage gate requires actual DB version query and DB/e2e suites on the isolated local database.
19. **Definition of done.** No implementation replay; inspect final diff/commit, execute outstanding regression checks when environment permits, record exact results, clean tree and remote commit match.
20. **Risks and unresolved decisions.** No product policy unresolved. Current operational blocker is local DB/engine availability. Do not solve by touching PG17 data/volume or substituting a non-18.7 DB.
