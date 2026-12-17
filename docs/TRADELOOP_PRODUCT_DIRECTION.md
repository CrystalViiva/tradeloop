# TradeLoop Product Direction

**Status:** Stage 0 product baseline
**Product:** TradeLoop
**Market:** Nigerian business-to-business procurement

## Product statement

TradeLoop is an independently developed Nigerian B2B procurement marketplace. It gives business buyers one place to discover wholesale supply, combine purchasing demand, compare supplier offers, place buyer-specific allocations, coordinate fulfilment across suppliers, and reconcile payments and savings.

TradeLoop is designed around business procurement: multiple buyers can express demand for the same goods; suppliers can respond with comparable terms; and the resulting procurement can be fulfilled in supplier-specific orders while retaining each buyer's itemized responsibility.

## Product principles

1. **Buyer allocations remain explicit.** Group demand does not erase the quantities, prices, fees, payment status, or fulfilment status owed by each participating business.
2. **Supplier choices remain explainable.** Buyers and operators can compare price, quantity breaks, availability, delivery terms, and supplier history.
3. **Money is traceable.** A payment confirmation, allocation, refund, commission, settlement, or adjustment must have a durable transaction record and link to its business event.
4. **Fulfilment follows real supply.** A buyer's procurement may yield separate supplier orders, deliveries, and invoice records.
5. **Savings are measured.** Reported savings must compare an agreed baseline with the actual landed cost and disclose assumptions such as delivery and fees.
6. **Integrations are represented honestly.** A provider is described as available only after a real implementation has passed its verification criteria.
7. **TradeLoop is independently built.** External products inform product and technical research, but TradeLoop maintains its own code, data model, visual identity, and Git history.

## Product capabilities and delivery boundary

### MVP scope

The first usable release should support a bounded, auditable procurement journey:

1. **Open wholesale marketplace:** businesses discover listings published by operator-approved suppliers; public profiles expose only the approved business/trading name, description, approved status/categories, served states/LGAs, general fulfilment capabilities and a platform-mediated buyer enquiry/contact option. Listings show explicit units, timestamped supplier-declared availability and indicative price model/currency. Supplier applications may be self-service, while operator approval controls supplier activation and listing eligibility.
2. **Collective procurement campaigns:** eligible buyers may express non-binding interest in products and aggregate requested quantities under approved campaign rules. This does not create an order, supplier commitment, inventory reservation, payment, delivery obligation or contract.
3. **Demand aggregation and matching:** buyer requests are normalized by product, unit, location, and delivery window, then matched to open campaigns and relevant suppliers. Initial matching is rule-based and reviewable.
4. **Competitive supplier quotations:** an authorized buyer or operator requests offers from multiple eligible suppliers; suppliers submit price, quantity tiers, availability, lead time, delivery terms, and expiry.
5. **Individual buyer allocations:** campaign quantities and awarded costs are allocated to named business buyers, with clear revisions and confirmation before commitment.
6. **Multi-supplier fulfilment:** an accepted campaign can create supplier-specific orders and buyer-specific allocation lines, with supplier and delivery statuses tracked separately.
7. **Provider-independent payments (future Stage 5, outside the MVP):** preserve an orchestration boundary that can integrate approved conventional payment services and, if selected, cryptocurrency payment services through replaceable adapters. No provider, method, crypto asset, blockchain network or wallet is mandatory; there is no live integration in Stage 0.
8. **Financial reconciliation and records (future Stage 5, outside the MVP):** when Stage 5 is approved, persist payment attempts and references, allocations, refunds, fees, commissions, supplier payable amounts, settlement and payout evidence, and operator adjustments as linked business records. Make unmatched items visible for review; authorization, payment confirmation, settlement and supplier payout are distinct.
9. **Supplier performance and marketplace commissions:** track supplier response, fulfilment, and dispute measures; calculate disclosed platform commissions from explicit rules and retain the calculation basis. The initial supplier dashboard is limited to offers, quotes, orders, and financial summaries.
10. **Measurable procurement savings:** show the buyer a baseline, awarded goods cost, delivery and platform charges, and resulting savings with the comparison method stated.

CAC registration is optional for supplier applications; alternative evidence appropriate to the supplier type may be used, and evidence remains private. The five-business-day review target is operational, not guaranteed or automatic. Rejections require meaningful reasons and allow correction/resubmission with prior history preserved. Retain evidence during review; provisionally retain rejected or withdrawn applications for 24 months after closure and approved supplier evidence while active plus 24 months after deactivation, subject to applicable law and legal holds. Configure and document retention; obtain Nigerian data-protection/legal review before production, since this provisional schedule alone does not establish compliance.

The initial operating cohort is activated by platform operators after supplier applications are reviewed; owners/admins may submit self-service applications, but cannot activate themselves. Begin with a limited operator-managed product taxonomy, explicitly identified NGN pricing, and one operational delivery area. The workflow may support assisted operations while preserving auditable records and clear non-binding buyer expressions of interest.

### Future enhancements

These are future options, not Stage 0 or MVP promises:

- Predictive demand forecasts, automatic product equivalence, and intelligent supplier matching beyond deterministic rules.
- Recurring procurement plans, standing orders, and configurable buyer approval chains.
- Supplier financing, buyer credit, escrow or split settlement, and provider-specific payment integrations beyond an approved provider-independent foundation.
- Automated multi-stop logistics optimization, shipment tracking integrations, and broader geographic coverage.
- Broader supplier self-service tooling and optional evidence-verification integrations, richer seller analytics, and advanced commission plans. Supplier activation remains operator-controlled unless a future approved policy changes it.
- ERP/accounting integrations, electronic invoicing automation, and broader procurement analytics.
- Cross-border purchasing, foreign currencies, and tax or regulatory features for other markets.

Future work requires discovery and operational validation; inclusion here does not mean it is committed or implemented.

## Roles and principal objects

- **Buyer organization:** a business, its members, locations, preferences, and approval rules.
- **Supplier organization:** a verified business with a separately operator-approved supplier application, profile, members, catalogue offers, state/LGA service areas, and performance history.
- **Product and supplier offer:** a normalized product identity plus supplier-specific unit, availability, quantity tiers, price, and terms.
- **Demand request:** an organization's need for a product quantity, unit, delivery area, and time window.
- **Campaign:** a time-bounded aggregation of buyer demand with participation and fulfilment conditions.
- **Quotation:** a supplier's versioned response to a request, with itemized commercial and delivery terms.
- **Buyer allocation:** a buyer-owned portion of accepted demand, cost, payment, and fulfilment.
- **Supplier order and fulfilment:** the supplier-specific commitment and its delivery/receipt records.
- **Payment and ledger transaction:** an attempted or confirmed movement of funds and its immutable references, status transitions, and reconciliation links.
- **Commission and savings record:** the rule and inputs used to calculate marketplace revenue and a buyer's evidenced procurement outcome.

## Success measures

Measure operational outcomes rather than activity alone:

- Share of campaigns receiving at least two valid, comparable quotations.
- Aggregated quantity and share of buyer demand fulfilled as allocated.
- Buyer landed-cost savings against the recorded baseline, reported with coverage and method.
- Payment confirmation and reconciliation rates, including time to resolve unmatched transactions.
- Supplier on-time and in-full fulfilment, cancellation, and dispute rates.
- Repeat procurement by active buyer organizations.

Baselines and targets should be set after pilot data is available; this document does not invent targets.

## Explicit Stage 0 exclusions

Stage 0 delivers project initialization and documentation only. It does not implement the above workflows, integrate payment providers, process real payments, verify supplier accounts, or make a live integration claim. Credentials and secrets must stay outside Git.
