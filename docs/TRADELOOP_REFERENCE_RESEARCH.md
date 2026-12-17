# TradeLoop Reference Research

**Research date:** 2026-12-14
**Purpose:** Extract product and architecture patterns to evaluate for an independently implemented Nigerian B2B procurement marketplace.

## Independence and method

The repositories below were inspected as public product and technical references. This is a design-pattern summary, not a code port. TradeLoop will not fork, clone, import, mirror, or inherit the WeGrocery repository. No source code, proprietary assets, branding, Git history, or upstream relationship from these projects is part of TradeLoop. TradeLoop's implementation and product identity are its own.

Findings below reflect repository descriptions, documentation, and selected public workflow documentation. They are not claims that those systems have been audited or that a pattern will fit TradeLoop without Nigerian buyer, supplier, payment, and operational validation.

## Reference findings

### WeGrocery — recurring collective orders and shared ledger

The repository describes a platform for food cooperatives and buying groups, centered on weekly order cycles, shared ledger, and supplier management. The product pattern to evaluate is a bounded ordering period in which member demand accumulates before a group purchase is finalized. A shared ledger makes member-level balances and group-level supplier obligations visible together.

**TradeLoop application:** represent campaigns with clear open/close times, member demand lines, explicit minimum or target quantities, and buyer allocations. Record campaign-level supplier commitments separately from buyer amounts owed. Test whether scheduled campaigns suit Nigerian B2B buying cadence; do not assume a grocery cooperative's operating model transfers directly.

Source: [flylabs-ai/wegrocery repository](https://github.com/flylabs-ai/wegrocery)

### Copanier — minimal collective buying workflow

Copanier describes itself as minimalist collective buying software. Its stated product focus and community-buying context suggest a useful design question: what is the smallest complete workflow for collecting member orders and coordinating a consolidated purchase and delivery?

**TradeLoop application:** start with a constrained pilot workflow and visible campaign status, participant quantities, and close rules. Avoid front-loading the MVP with a broad cooperative-management feature set. Validate in the pilot which operational steps require software and which may remain assisted.

Source: [almet/copanier repository](https://github.com/almet/copanier)

### ERPNext — procurement lifecycle and accounting linkage

ERPNext's buying workflow includes supplier records, requests for quotation, supplier quotations, purchase orders, receipts, purchase invoices, and accounting. Its supplier quotation lifecycle is tied to the originating request and tracks draft, submitted, partial-order, ordered, cancelled, and expired states. That gives a useful lifecycle model for preventing a quote from being treated as a fulfilled or invoiced purchase too early.

**TradeLoop application:** preserve links between demand/RFQ, quotation versions, award, supplier order, received quantities, supplier invoice, and payment/reconciliation. Track partial fulfilment and partial invoice/payment states rather than collapsing them into one order status. Use an auditable transition trail.

Sources: [ERPNext repository](https://github.com/frappe/erpnext), [ERPNext Supplier Quotation implementation](https://github.com/frappe/erpnext/blob/develop/erpnext/buying/doctype/supplier_quotation/supplier_quotation.py), [ERPNext buying documentation](https://docs.frappe.io/erpnext/user/manual/en/buying)

### Odoo — competitive RFQs and quotation comparison

Odoo's purchase application supports requests for quotation and purchase agreements, including calls for tenders and alternative quotations. This pattern separates a buyer's sourcing request from supplier responses and gives a structured comparison point before awarding a purchase.

**TradeLoop application:** define comparable quotation fields for unit price, price breaks, minimum order, stock/lead time, delivery fee and destination, validity, substitutions, and payment terms. Record who made the award and why. The lowest unit price alone may not be the best landed offer.

Sources: [Odoo repository](https://github.com/odoo/odoo), [Odoo purchase agreements documentation](https://www.odoo.com/documentation/19.0/applications/inventory_and_mrp/purchase/agreements.html)

### Mercur — multi-vendor offers, commissions, and seller surfaces

Mercur describes a marketplace layer for sellers, offers, commissions, payouts, order splitting, and role-specific operator/vendor/store interfaces. Its product documentation describes shared master products with seller-specific offers and order groups that split an order by seller. It also documents explicit commission calculations and seller payout records.

**TradeLoop application:** separate a normalized product from each supplier's price/stock/terms offer. Represent one buyer procurement as buyer allocations plus supplier-specific orders. Keep platform commissions explicit and visible to operators and suppliers, with immutable inputs and adjustment history. A seller dashboard should focus on actionable quotations, orders, fulfilment, commission, and payable status.

**Important distinction:** TradeLoop's collective procurement model adds a campaign and buyer-allocation layer. A conventional marketplace order split does not, by itself, express group demand, supplier quotation competition, or how campaign savings are allocated.

Sources: [Mercur repository](https://github.com/mercurjs/mercur), [Mercur product description](https://github.com/mercurjs/mercur/blob/main/docs/PRODUCT.md)

## Cross-reference synthesis

| TradeLoop concern | Pattern to evaluate | TradeLoop design response |
| --- | --- | --- |
| Collective buying and demand aggregation | Recurring buying windows and member-level demand | Campaign + buyer demand lines + explainable aggregation; normalize units and preserve each buyer's share. |
| Group payment allocation | Shared ledger/member balances | Allocate amounts to buyers explicitly; retain a group-level procurement view and linked transaction records. Payment collection and settlement policy still require provider and legal/operational validation. |
| Competitive supplier quotations | RFQ, supplier response, comparison, award | Versioned quotations with comparable commercial fields, deadlines, validity, and recorded award rationale. |
| Quantity-based pricing | Supplier-specific price tiers and minimum quantities | Store quantity breaks with unit and effective terms; compute price from normalized quantity with explicit rounding. |
| Procurement lifecycle | Request → quote → order → receipt/invoice → reconciliation | Linked records and state transitions, including partial supply and auditable corrections. |
| Multi-supplier fulfilment | Seller-specific offers and split orders | One campaign/order group may create supplier orders per winning supplier, all connected to buyer allocations. |
| Multi-vendor architecture | Shared products with independent vendor offers | Product identity is independent from supplier offer, inventory, and terms; tenant-scoped supplier management. |
| Commissions and seller dashboards | Explicit commission rules and seller-specific surfaces | Disclosed, versioned commission rules; supplier views limited by membership and show actionable and financial records. |
| Measurable savings | Baseline and actual outcome accounting | Record baseline method and landed-cost components; show savings only when calculation inputs are available. |

## TradeLoop-specific questions to validate

1. Which Nigerian business segments and product categories have concentrated, repeat demand that can support reliable campaigns?
2. Should campaign commitments be cancellable until close, after award, or only under specific supplier failure conditions?
3. Which provider-independent payment model should TradeLoop adopt for conventional and optional crypto methods: who collects buyer payments, holds or transfers funds, pays suppliers, and handles refunds? Evaluate provider direct settlement, marketplace split settlement, custody/licensing implications, fees, FX, jurisdictions and operational responsibilities without assuming a provider or asset.
4. What supplier quote fields are necessary for comparable landed costs, including delivery area, packaging, taxes, substitutions, and price validity?
5. What proof of receipt and dispute window do buyers and suppliers need?
6. Which baseline is fair for a savings calculation: recent buyer spend, public list price, or a contemporaneous non-aggregated quote?

These are product and operating decisions for discovery; the reference projects do not settle them.
