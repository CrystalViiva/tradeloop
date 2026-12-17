# Stage 2C — Buyer Marketplace Discovery

**Status:** Not implemented. This stage presents supplier catalogue data; it does not create product records.

1. **Objective.** Help eligible buyer businesses find relevant, currently published supplier products and understand declared terms.
2. **Scope and exclusions.** Marketplace browse, search, category filters, supplier discovery/storefront and product detail. Excludes catalogue management, campaigns, quote negotiation, orders, payments and guaranteed inventory.
3. **Dependencies.** Stage 2A supplier profiles and Stage 2B published catalogue plus public-field and availability decisions.
4. **User stories.** Buyer browses/searches and filters; opens product/storefront; compares visible price/MOQ/unit/declared availability and coverage before requesting future demand.
5. **Functional requirements.** Search published records with bounded pagination; filters by approved category/location/availability; product and supplier detail pages; clear “supplier-declared” price/availability timestamps and contact path consistent with privacy policy.
6. **Permissions.** Public catalog visibility may be anonymous or session-gated only after a decision; buyer-only actions require authenticated buyer/both business membership. Public projection must omit private supplier/onboarding/contact fields.
7. **User journeys.** Marketplace → query/category filter → result list → product details → supplier storefront → optional save/contact/request only if explicitly approved. No fabricated sample results in production.
8. **Business rules.** `DECISION REQUIRED — DO NOT ASSUME`: anonymous access; geographic service coverage matching; ranking/tie order; supplier contact disclosure and lead routing; freshness/expiry of availability and prices; moderation; sponsored placement. Default deterministic relevance without paid ranking, and don't imply availability certainty.
9. **Database requirements.** Reuse product/category/supplier data. Add indexes only from measured queries; use PostgreSQL text search initially unless measurements justify a search service. Do not duplicate catalog data into a separate search store in this stage.
10. **API requirements.** Public/search endpoint accepts validated term/category/region/page; bounded page size and stable sort; detail returns published version only; unauthorized draft/private object returns non-disclosing 404. Cache only fields whose publication/revocation behavior supports it.
11. **UI and responsive design.** Search input, filters, result count, cards/table with category, supplier, unit, MOQ, clearly labeled price/availability, empty/error/retry states and responsive details. Keyboard-operable filters and accessible results updates.
12. **Validation requirements.** Normalize and length-bound query, allow-list sort/filter keys, cap page size, reject invalid category/region IDs; safely encode search terms.
13. **Security considerations.** Prevent ID enumeration from exposing drafts, private application data or restricted quote/pricing fields. Avoid search query injection, uncontrolled expensive searches and sensitive analytics.
14. **Error and edge cases.** No match, stale/archived product, supplier loses eligibility, malformed filters, network failure, large query, pagination after catalog mutation and inaccessible image.
15. **Integration requirements.** Stage 2A/2B read models and approved location/category taxonomy. No external search provider until measured need/decision.
16. **Unit and integration tests.** Search validation, public projection, hidden draft and tenant fields, supplier revocation, paging stability and query constraints.
17. **End-to-end test scenarios.** Buyer finds and opens an approved published listing; drafts remain invisible; no-results/error/retry work; keyboard and narrow-screen usage succeeds.
18. **Acceptance criteria.** Search results are actual published data; filters are predictable; every commercial term states its meaning/freshness; unauthorized or unpublished records never appear.
19. **Definition of done.** Product-facing acceptance and privacy decisions resolved, source data indexes justified, tests on PostgreSQL 18, responsive/e2e, build checks, accurate docs and separate pushed commit.
20. **Risks and unresolved decisions.** Discovery visibility, location semantics, ranking, contact/lead disclosure, caching, analytics and availability freshness require decisions. Don't infer buyer eligibility, geographic coverage or supplier responsiveness.
