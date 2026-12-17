# Stage 5 — Payments and Reconciliation

**Status:** Documentation only. Real-money processing is prohibited until architecture and operational requirements are reviewed and explicitly approved.

1. **Objective.** Record and reconcile approved payment obligations through a selected provider with auditable references and controlled refunds.
2. **Scope and exclusions.** Payment architecture, provider adapter, attempts/references, verified confirmation, reconciliation, failed payments, refunds, fee accounting and financial audit. No wallet, escrow, custody or automatic payouts without separate approval.
3. **Dependencies.** Stage 4 accepted order model; legal/commercial/provider review; operational support and security controls.
4. **User stories.** Buyer pays an authorized amount and sees provider-confirmed status; operator reconciles unmatched items; parties see safe receipt/refund status.
5. **Functional requirements.** Initiate idempotent attempt; verify callbacks; query status; match order, amount, currency and provider reference; record refund/reversal; reconcile statements; expose safe status not credentials.
6. **Permissions.** Buyer payer authorized for own order; provider callbacks authenticated independently; operators have narrowly scoped reconciliation/refund permissions; supplier sees only relevant settlement status.
7. **User journeys.** Approved order/payment request → provider attempt → verified callback/status → reconciliation → exception/refund path if authorized → audit receipt.
8. **Business rules.** `DECISION REQUIRED — DO NOT ASSUME`: provider, collection vs marketplace settlement, custody, split settlement, fees/tax, payment due date, retries, refund triggers, partial refund, chargeback, FX, payer identity and payout responsibility.
9. **Database requirements.** Exact minor-unit amounts, currency, attempts, immutable provider reference, callback dedupe key, reconciliation statement/line, refund and financial event. Never mutate a confirmed event to hide discrepancy.
10. **API requirements.** Provider interface for initiate/status/callback/refund; signature verification, idempotency, replay handling and request authentication; operator reconciliation endpoints protected server-side.
11. **UI and responsive design.** Clearly state amount/payee/status/provider reference and pending state; never claim settlement before verified; secure operator reconciliation view and exception reason.
12. **Validation requirements.** Match amount/currency/order, verify signatures/timestamps/replay windows and provider response schema; reconcile exact amounts; validate refund limit against captured amount.
13. **Security considerations.** No card/MoMo secrets in logs; secure key management, least privilege, callback abuse protection, audit, access control, threat model and incident response. No storing raw payment credentials.
14. **Error and edge cases.** Timeout after provider accepted, duplicate/out-of-order callback, mismatch, provider outage, partial capture/refund, unknown reference, reversal and reconciliation drift.
15. **Integration requirements.** Selected provider sandbox and contract docs, secure secrets, verified callback channel, bank/provider statements and support escalation. Do not select a vendor by assumption.
16. **Unit and integration tests.** Adapter contract/mocks, signature/replay validation, idempotency, exact amount, reconciliation, authorization and failure injection; no real funds in tests.
17. **End-to-end test scenarios.** Sandbox payment, timeout/retry, duplicate callback, mismatch reconciliation, authorized refund and unauthorized action denial.
18. **Acceptance criteria.** Provider facts are independently verified, ledger reconciles, all failure paths surfaced, financial actions audited and no real-money production action occurs before approval.
19. **Definition of done.** Written legal/security/operations approval, provider certification and sandbox tests, recovery runbooks, reconciliation ownership, explicit production approval. Not in current programme.
20. **Risks and unresolved decisions.** Custody/regulation, provider terms, settlement, fees, refunds, disputes and operational coverage are high risk; no live integration may proceed while unresolved.
