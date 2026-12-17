# Stage 6 — Operations, Reporting and Intelligence

**Status:** Documentation only; reporting must be derived from real source records.

1. **Objective.** Give operators operational visibility and give businesses accurate procurement activity, supplier performance and spending reports.
2. **Scope and exclusions.** Permissioned admin workflows, monitoring views, reports, exports, spend/supplier metrics and savings calculations. No fabricated estimates or unsupported automated decisions.
3. **Dependencies.** Stages 2–5 produce reliable source records; metric owners approve definitions; privacy and operator scopes reviewed.
4. **User stories.** Operator resolves permitted case; buyer reviews actual spend and fulfillment; supplier reviews actual service record; finance reconciles a reproducible export.
5. **Functional requirements.** Search/manage within authorized scope; report provenance/time period/currency; export filters and totals; show definitions, data freshness and exclusions; auditable operator actions.
6. **Permissions.** Operator access is per action; businesses see only their records; supplier sees own relevant orders; exports inherit same row-level scope and retention policy.
7. **User journeys.** Select period/business → inspect dashboard with definitions → drill to source record → export permitted dataset; operator action includes reason and audit event.
8. **Business rules.** `DECISION REQUIRED — DO NOT ASSUME`: buyer/supplier performance measures, savings baseline, returned/canceled orders, tax/fees inclusion, currency conversions, data retention, export cap and operator escalation policy.
9. **Database requirements.** Prefer derived queries/materialized views only when measured; every metric traceable to transactional source records and formula version; no duplicate hand-maintained total.
10. **API requirements.** Scoped report queries with bounded range/page, stable export generation and authorization at generation/download; prevent formula injection in CSV; auditable admin commands.
11. **UI and responsive design.** Clear actual-value dashboards, definitions, timestamp, filters, drill-down, export progress and failure states; accessible tables on mobile.
12. **Validation requirements.** Date range and filter validation, timezone boundaries, currency, export row limits, safe spreadsheet cell escaping.
13. **Security considerations.** Tenant-aware reports, least-privilege operator views, sensitive-data minimization, export expiration and audit; analytics must not leak aggregate-identifying data.
14. **Error and edge cases.** Empty period, partial records, currency mismatch, delayed processing, stale materialized view, export timeout, data changes during generation.
15. **Integration requirements.** Stage 4/5 source records; monitoring/alerting chosen in Stage 7; no external business-intelligence provider assumed.
16. **Unit and integration tests.** Formula fixtures, permissions, tenant isolation, aggregation correctness, currency/rounding, CSV formula safety and exports.
17. **End-to-end test scenarios.** Buyer sees own real completed orders; supplier sees own performance; operator filter honors role; export equals on-screen source totals.
18. **Acceptance criteria.** Every metric has a documented deterministic formula and source; exports match authorized records; no estimate is labeled actual and no fake savings appears.
19. **Definition of done.** Metric owner approval, data lineage, privacy review, query/performance tests, end-to-end export verification, documented limitations. Not in current programme.
20. **Risks and unresolved decisions.** Savings baselines, incomplete data, bias, privacy, retention and metric interpretation need review before public claims.
