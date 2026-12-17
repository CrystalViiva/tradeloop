# Stage 7 — Security and Production Readiness

**Status:** Documentation only. This gate precedes any production launch; it does not authorize deployment.

1. **Objective.** Demonstrate secure tenant isolation, operational recovery and support readiness for a production service.
2. **Scope and exclusions.** Security audit, authorization review, privacy, abuse protections, performance, backups/recovery, monitoring, deployment configuration, legal/operational checklist and final E2E. No deployment or production-data migration under this document.
3. **Dependencies.** Product stages complete, hosting/provider selected, legal and operational owners assigned, all unresolved critical risks closed.
4. **User stories.** Business users rely on private records; operator detects/responds to incidents; engineering restores service and verifies data integrity; owner makes documented launch decision.
5. **Functional requirements.** Threat model, least privilege, session/cookie policy, abuse controls, alerting/runbooks, backup/restore exercises, incident contacts, release/rollback, service health and accessibility/browser regression evidence.
6. **Permissions.** Production access role-based, time-bounded where possible, audited and separated between application operators, DB administrators and payment secrets custodians.
7. **User journeys.** Release candidate → security and restore checks → monitored staged rollout → incident triage/escalation → tested rollback/recovery; pilot activation requires separate approval.
8. **Business rules.** `DECISION REQUIRED — DO NOT ASSUME`: supported jurisdictions, retention/deletion, response SLA, incident notification, operator staffing, business continuity, launch cohort and acceptance thresholds.
9. **Database requirements.** Backup schedule, encryption, retention, point-in-time recovery target, restore verification and migration rollback/forward plan; no destructive migration without backup evidence and approval.
10. **API requirements.** Rate limits, input-size bounds, origin/CSRF controls, secure headers, observability with redaction, health/readiness endpoints, version compatibility and abuse response.
11. **UI and responsive design.** Full supported-browser and assistive-technology review; clear service/auth errors; no debug/admin controls exposed to ordinary users.
12. **Validation requirements.** Release artifact, migration checksum, dependency/audit review, config schema and smoke tests; secrets validated without logging their values.
13. **Security considerations.** Independent authorization/IDOR review, tenant tests, dependency scan, session and secret rotation, threat response, privacy/data minimization, secure uploads and payment boundary review.
14. **Error and edge cases.** Regional outage, DB failover, corrupt backup, credential compromise, traffic spike, provider outage, migration failure, lost notification and partial release.
15. **Integration requirements.** Selected hosting/DB/monitoring/email/storage/payment vendors and support contacts documented; contracts and data processing obligations reviewed.
16. **Unit and integration tests.** Full unit/API/DB/e2e suites, concurrency/tenant isolation, load/performance, migration, backup restore and security regression; all results linked to release candidate.
17. **End-to-end test scenarios.** Critical buyer/supplier/operator journeys, session expiry, abuse limiting, graceful provider failure, mobile/desktop and recovery/rollback exercise.
18. **Acceptance criteria.** No unresolved critical security findings; privacy/legal/operations approved; tested recovery meets owner targets; all required checks pass; release scope and known limitations accepted.
19. **Definition of done.** Signed readiness checklist and explicit production decision. This specification does not itself authorize deploy, production migration, live payments or pilot launch.
20. **Risks and unresolved decisions.** Hosting, laws, retention, threat ownership, SLOs, recovery targets, incident service, external audit and launch gates remain open until named owners decide.
