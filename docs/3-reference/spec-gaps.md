# Spec Gaps

Tracks gaps between requirements and technical specifications, the Open Questions Register,
and the next actions for spec writing.

## 1. Missing Referenced Documents

| Document | Status | Layer |
|----------|--------|-------|
| `~~tech-specs/architecture/project-scaffolding.md~~` | ~~Draft~~ | architecture |
| `~~tech-specs/architecture/ci-cd.md~~` | ~~Draft~~ | architecture |
| `~~tech-specs/architecture/deployment.md~~` | ~~Draft~~ | architecture |
| `~~tech-specs/backend/file-storage.md~~` | ~~Draft~~ | backend |
| `~~tech-specs/backend/email-notifications.md~~` | ~~Draft~~ | backend |
| `~~tech-specs/backend/duplicate-detection.md~~` | ~~Draft~~ | backend |
| `~~tech-specs/frontend/ui-spec.md~~` | ~~Draft~~ | frontend |
| `~~tech-specs/frontend/ocr-pipeline.md~~` | ~~Draft~~ | frontend |
| `~~tech-specs/frontend/mobile-compat.md~~` | ~~Draft~~ | frontend |
| `~~domains/02-expenses/expense-management.md~~` | ~~Draft~~ | domain |
| `~~domains/03-settlements/settlement-management.md~~` | ~~Draft~~ | domain |
| `~~domains/04-balance/balance-calculation.md~~` | ~~Draft~~ | domain |
| `~~domains/05-receipts/receipt-upload.md~~` | ~~Draft~~ | domain |
| `~~domains/06-ocr/ocr-pipeline.md~~` | ~~Draft~~ | domain |
| `~~domains/07-duplicates/duplicate-detection.md~~` | ~~Draft~~ | domain |
| `~~domains/08-notifications/email-notifications.md~~` | ~~Draft~~ | domain |
| `~~domains/09-ui/ui-spec.md~~` | ~~Draft~~ | domain |
| `~~domains/10-deployment/deployment.md~~` | ~~Draft~~ | domain |
| `~~domains/11-security/security.md~~` | ~~Draft~~ | domain |

## 2. Gaps by Domain

### Domain 01 — Authentication & Onboarding

Already drafted: `domains/01-auth/onboarding-auth.md` (Draft)

| Gap | Priority | Spec needed |
|-----|----------|-------------|
| Clerk signup → org creation → invite flow | P0 | `domains/01-auth/onboarding-auth.md` |
| Org scoping in Convex queries | P0 | `domains/01-auth/onboarding-auth.md` |

### Domain 02 — Expense Management

| Gap | Priority | Spec needed |
|-----|----------|-------------|
| Expense CRUD API contract | P0 | `tech-specs/backend/api-contract.md` |
| Pending/approved/rejected workflow | P0 | `domains/02-expenses/expense-management.md` |
| Input validation for expense fields | P1 | `tech-specs/backend/api-contract.md` |

### Domain 03 — Settlement Management

| Gap | Priority | Spec needed |
|-----|----------|-------------|
| Settlement create/list API | P0 | `tech-specs/backend/api-contract.md` |
| Balance direction validation | P1 | `domains/04-balance/balance-calculation.md` |

### Domain 04 — Balance Calculation

| Gap | Priority | Spec needed |
|-----|----------|-------------|
| Real-time balance via Convex subscription | P0 | `domains/04-balance/balance-calculation.md` |

### Domain 05 — Receipt Upload & Storage

| Gap | Priority | Spec needed |
|-----|----------|-------------|
| R2 upload via `@convex-dev/r2` | P0 | `tech-specs/backend/file-storage.md` |
| Storage ID lifecycle | P1 | `tech-specs/backend/file-storage.md` |

### Domain 06 — OCR Pipeline

| Gap | Priority | Spec needed |
|-----|----------|-------------|
| Tesseract.js worker in browser | P0 | `tech-specs/frontend/ocr-pipeline.md` |
| Regex/heuristic parsing for store/date/total | P0 | `tech-specs/frontend/ocr-pipeline.md` |
| Low-confidence fallback handling | P1 | `tech-specs/frontend/ocr-pipeline.md` |

### Domain 07 — Duplicate Detection

| Gap | Priority | Spec needed |
|-----|----------|-------------|
| dHash computation on client or server | P0 | `tech-specs/backend/duplicate-detection.md` |
| Fingerprint query in Convex | P0 | `tech-specs/backend/duplicate-detection.md` |
| Near-duplicate fuzzy matching | P1 | `tech-specs/backend/duplicate-detection.md` |

### Domain 08 — Email Notifications

| Gap | Priority | Spec needed |
|-----|----------|-------------|
| Resend template structure | P1 | `tech-specs/backend/email-notifications.md` |
| Deep link format in emails | P1 | `tech-specs/backend/email-notifications.md` |

### Domain 09 — User Interface

| Gap | Priority | Spec needed |
|-----|----------|-------------|
| Mobile-first responsive layout | P0 | `tech-specs/frontend/ui-spec.md` |
| Single-page architecture (no routing) | P0 | `tech-specs/frontend/ui-spec.md` |
| Real-time subscription binding | P1 | `tech-specs/frontend/ui-spec.md` |

### Domain 10 — Deployment & CI/CD

| Gap | Priority | Spec needed |
|-----|----------|-------------|
| GitHub Actions workflow | P0 | `tech-specs/architecture/ci-cd.md` |
| Cloudflare R2 environment variables | P1 | `tech-specs/architecture/deployment.md` |

### Domain 11 — Security & Compliance

| Gap | Priority | Spec needed |
|-----|----------|-------------|
| Clerk auth security review | P0 | `domains/11-security/security.md` |
| PII (expense data) retention policy | P1 | `domains/11-security/security.md` |
| Data export / deletion flow | P2 | `domains/11-security/security.md` |

## 3. Spec Status Table

### Tech Specs

| Spec | Status | Priority |
|------|--------|----------|
| `tech-specs/backend/data-model.md` | Draft | High |
| `tech-specs/backend/api-contract.md` | Draft | High |
| `tech-specs/architecture/project-scaffolding.md` | Draft | High |
| `tech-specs/architecture/ci-cd.md` | Draft | High |
| `tech-specs/architecture/deployment.md` | Draft | High |
| `tech-specs/backend/file-storage.md` | Draft | High |
| `tech-specs/backend/email-notifications.md` | Draft | Medium |
| `tech-specs/backend/duplicate-detection.md` | Draft | High |
| `tech-specs/frontend/ui-spec.md` | Draft | High |
| `tech-specs/frontend/ocr-pipeline.md` | Draft | High |
| `tech-specs/frontend/mobile-compat.md` | Draft | Medium |

### Domain Specs

| Spec | Status | Priority |
|------|--------|----------|
| `domains/01-auth/onboarding-auth.md` | Draft | High |
| `domains/02-expenses/expense-management.md` | Draft | High |
| `domains/03-settlements/settlement-management.md` | Draft | High |
| `domains/04-balance/balance-calculation.md` | Draft | High |
| `domains/05-receipts/receipt-upload.md` | Draft | Medium |
| `domains/06-ocr/ocr-pipeline.md` | Draft | High |
| `domains/07-duplicates/duplicate-detection.md` | Draft | High |
| `domains/08-notifications/email-notifications.md` | Draft | Medium |
| `domains/09-ui/ui-spec.md` | Draft | Medium |
| `domains/10-deployment/deployment.md` | Draft | High |
| `domains/11-security/security.md` | Draft | High |

## 4. Writing Order

1. `tech-specs/backend/data-model.md` — foundation for all expense/settlement work
2. `tech-specs/backend/api-contract.md` — already drafted
3. `domains/01-auth/onboarding-auth.md` — already drafted
4. `tech-specs/backend/file-storage.md` — receipt upload dependency
5. `tech-specs/backend/duplicate-detection.md` — called during expense creation
6. `tech-specs/frontend/ocr-pipeline.md` — frontend OCR before form submission
7. `tech-specs/frontend/ui-spec.md` — UI component spec
8. `tech-specs/architecture/project-scaffolding.md` — scaffolding for implementers
9. `tech-specs/architecture/ci-cd.md` — deployment
10. `tech-specs/architecture/deployment.md` — environment configuration

## 5. Next Actions

Write the missing referenced documents above in priority order (foundational tech-specs first,
then domain specs).

1. ~~Write `tech-specs/architecture/project-scaffolding.md`~~
2. ~~Write `tech-specs/backend/file-storage.md`~~
3. ~~Write `tech-specs/backend/duplicate-detection.md`~~
4. ~~Write `tech-specs/frontend/ocr-pipeline.md`~~
5. ~~Write `tech-specs/frontend/ui-spec.md`~~
6. ~~Write `tech-specs/backend/email-notifications.md`~~
7. ~~Write `tech-specs/frontend/mobile-compat.md`~~
8. ~~Write `tech-specs/architecture/ci-cd.md`~~
9. ~~Write `tech-specs/architecture/deployment.md`~~
10. ~~Write `domains/02-expenses/expense-management.md`~~
11. ~~Write `domains/03-settlements/settlement-management.md`~~
12. ~~Write `domains/04-balance/balance-calculation.md`~~
13. ~~Write `domains/05-receipts/receipt-upload.md`~~
14. ~~Write `domains/06-ocr/ocr-pipeline.md`~~
15. ~~Write `domains/07-duplicates/duplicate-detection.md`~~
16. ~~Write `domains/08-notifications/email-notifications.md`~~
17. ~~Write `domains/09-ui/ui-spec.md`~~
18. ~~Write `domains/10-deployment/deployment.md`~~
19. ~~Write `domains/11-security/security.md`~~

## 6. Open Questions Register

| ID | Question | Status | Source spec | Resolution owner | Target phase |
|----|----------|--------|-------------|------------------|--------------|
| ~~BB-Q1~~ | Should `expenses:list` return a cap or pagination? | Resolved | `tech-specs/backend/api-contract.md` | backend-engineer | Phase 1 — No pagination in v1; ≤2 users per household; list is trivially small |
| ~~BB-Q2~~ | Should `expenses:balance` return a numeric value or a structured object? | Resolved | `tech-specs/backend/api-contract.md` | backend-engineer | Phase 1 — Structured object `{ balance: number, owesWhom: string }` per domain spec D5 |
| ~~BB-Q3~~ | What happens if User B's email is already associated with a different Clerk org? | Resolved | `domains/01-auth/onboarding-auth.md` | backend-engineer | Phase 1 — Block and show error message |
| ~~UI-Q1~~ | Should we add a reduced-motion toggle in settings, or rely solely on `prefers-reduced-motion`? | Resolved | `tech-specs/frontend/ui-spec.md` | frontend-engineer | Phase 2 — Toggle implemented in useAccessibility composable |
| ~~UI-Q2~~ | Should dark mode follow system preference or default to light regardless of OS setting? | Resolved | `tech-specs/frontend/ui-spec.md` | frontend-engineer | Phase 1 — Light mode default per D2 |
| ~~EXP-Q1~~ | Should users be able to re-open a rejected expense, or must they create a new one? | Resolved | `domains/02-expenses/expense-management.md` | backend-engineer | Phase 1 — Create new expense; rejected history stays intact |
| ~~SET-Q1~~ | Should we add a "settlement requested" status for async confirmation (like expense approval)? | Resolved | `domains/03-settlements/settlement-management.md` | backend-engineer | Phase 2 — Keep instant; settlements are a factual record of money already transferred in high-trust relationships; no approval step needed |
| ~~REC-Q1~~ | Should we use direct R2 presigned POST instead of Convex action base64 upload? | Resolved | `domains/05-receipts/receipt-upload.md` | backend-engineer | Phase 1 — Stay with Convex action base64 upload (simpler, 5MB limit is sufficient) |
| ~~OCR-Q1~~ | Should OCR pre-fill overwrite user-entered fields, or only populate empty fields? | Resolved | `domains/06-ocr/ocr-pipeline.md` | frontend-engineer | Phase 1 — Only populate empty fields (safer UX) |
| ~~DUP-Q1~~ | Should duplicate detection span across all stores or only the current org? | Resolved | `domains/07-duplicates/duplicate-detection.md` | backend-engineer | Phase 1 — Current org only (privacy-preserving) |
| ~~NOT-Q1~~ | Should we send a notification when an expense is approved/rejected? | Resolved | `domains/08-notifications/email-notifications.md` | backend-engineer | Phase 2 — Approval/rejection is optional (admin toggle, off by default for high-trust households). When enabled, send push + email notifications on approve/reject |
| ~~UI-D-Q1~~ | Should settled expenses be collapsed or shown in full? | Resolved | `domains/09-ui/ui-spec.md` | frontend-engineer | Phase 2 — Collapse settled expenses by default into a summary row, expandable on tap |
| ~~UI-D-Q2~~ | Should the entry list show expenses and settlements interleaved chronologically? | Resolved | `domains/09-ui/ui-spec.md` | frontend-engineer | Phase 2 — Interleave expenses and settlements chronologically by date for a unified timeline |
| ~~SEC-001~~ | Should R2 receipt objects be encrypted at rest with a per-organisation key, or rely on R2 default encryption? | Resolved | `domains/11-security/security.md` | security-engineer | Phase 1 — R2 default encryption (per-org key adds management overhead for v1; revisit for EU compliance) |
| SEC-002 | Should we implement a GDPR Data Processing Agreement (DPA) with Clerk and Resend, or rely on their standard terms? | Resolved | `domains/11-security/security.md` | security-engineer | Phase 1 — Rely on standard terms (established providers; implement DPA only if EU user base grows) |
| ~~DEPLOY-Q1~~ | What's the optimal deployment strategy for this application architecture? | Resolved | `docs/2-development/02-in-progress/d10-10-minute-deployment.md` | devops-engineer | Phase 2 — Single pipeline via GitHub Actions; Convex first, then Nuxt; no blue-green in v1; rollback via git revert + redeploy |
| ~~DEPLOY-Q2~~ | What are the specific performance requirements for deployment? | Resolved | `docs/2-development/02-in-progress/d10-10-minute-deployment.md` | devops-engineer | Phase 2 — Sub-10-minute target; CI skips docs-only pushes via paths-ignore; health endpoint validates post-deploy |
| ~~UI-Q3~~ | What's the best responsive framework for this project? | Resolved | `docs/2-development/01-draft/d12-mobile-responsive-ui-shell.md` | frontend-engineer | Phase 3 — Bootstrap-style responsive utilities with CSS custom properties |
| ~~UI-Q4~~ | How should we handle mobile-first CSS architecture? | Resolved | `docs/2-development/01-draft/d12-mobile-responsive-ui-shell.md` | frontend-engineer | Phase 3 — CSS variables for breakpoints, media queries built into component stylesheets |
| ~~UI-Q5~~ | What's the optimal approach for offline data sync? | Resolved | `docs/2-development/01-draft/d12-mobile-responsive-ui-shell.md` | backend-engineer | Phase 3 — IndexedDB store with action queue; sync on reconnect |
| ~~TEAM-Q1~~ | What's the optimal RBAC model for this application? | Resolved | `docs/2-development/04-implemented/d13-team-workspaces-collaboration.md` | backend-engineer | Phase 3 — Three-role RBAC (admin, member, viewer) implemented with permission checks per role |
| ~~TEAM-Q2~~ | How should we handle team invitations and security? | Resolved | `docs/2-development/04-implemented/d13-team-workspaces-collaboration.md` | security-engineer | Phase 3 — Token-based invites with rate limiting (10/day/org), org-scoped validation, org ID mismatch rejection, self-action prevention |
| ~~INT-Q1~~ | How should we handle API authentication securely for external integrations? | ~~Resolved~~ | `docs/4-archive/d14-advanced-integrations.md` | ~~security-engineer~~ | ~~Phase 3~~ | ~~OAuth 2.0 with token-based auth; credentials stored encrypted in Convex DB with org-scoped access control~~ |
| ~~INT-Q2~~ | What's the best approach for data transformation between external APIs and internal models? | ~~Resolved~~ | `docs/4-archive/d14-advanced-integrations.md` | ~~backend-engineer~~ | ~~Phase 3~~ | ~~Adapter pattern — each provider gets its own adapter module with a common interface (`INTEGRATION_TYPES` type constants)~~, Integrations |
| ~~INT-Q3~~ | How should we manage API rate limiting across multiple external providers? | ~~Resolved~~ | `docs/4-archive/d14-advanced-integrations.md` | ~~backend-engineer~~ | ~~Phase 3~~ | ~~Global rate limits per org with retry logic and exponential backoff via API gateway; fair usage to prevent abuse and control costs~~ |
| ANL-Q1 | What's the best approach for predictive analytics? | Resolved | `docs/2-development/04-implemented/d15-advanced-analytics-insights.md` | backend-engineer | Phase 3 — Simple linear projection (historical average / period months); ML enhancement deferred to Phase 4+ |
| ANL-Q2 | How should we handle data privacy in analytics? | Resolved | `docs/2-development/04-implemented/d15-advanced-analytics-insights.md` | security-engineer | Phase 3 — Org-scoped queries; analytics return only aggregated numbers; no user-identifiable data in responses |
| ANL-Q3 | What's the optimal visualization approach? | Resolved | `docs/2-development/04-implemented/d15-advanced-analytics-insights.md` | frontend-engineer | Phase 3 — Chart.js with computed series from Convex queries; evaluate lighter alternatives (uPlot, ApexCharts) in Phase 4 |
| ~~LI-Q1~~ | `OPENROUTER_OCR_MODEL` vs custom trained model for accuracy? | Resolved | `docs/2-development/04-implemented/d19-line-item-extraction.md` | backend-engineer | Phase 2 — Keep google/gemini-2.5-flash as default; sufficient accuracy for receipts at low cost/latency |
| ~~LI-Q2~~ | How to handle split expense UX — multiple expenses or single with items? | Resolved | `docs/2-development/04-implemented/d19-line-item-extraction.md` | frontend-engineer | Phase 2 — Single expense with line items; per-item personal toggle matches the progressive-disclosure AddExpenseModal |
| ~~LI-Q3~~ | Should line items persist for audit/receipt view? | Resolved | `docs/2-development/04-implemented/d19-line-item-extraction.md` | backend-engineer | Phase 2 — Persist in DB; storage is cheap (~500 bytes per expense) and valuable for audit, dispute resolution, and analytics |
| ~~CAT-Q1~~ | How many default categories? (8 proposed) | Resolved | `docs/2-development/01-draft/d20-expense-categories-enhancement.md` | backend-engineer | Phase 2 — 8 default categories: Groceries, Utilities, Housing, Transport, Dining, Health, Entertainment, Other; users can add custom |
| ~~CAT-Q2~~ | Allow users to create unlimited categories? | Resolved | `docs/2-development/01-draft/d20-expense-categories-enhancement.md` | backend-engineer | Phase 2 — No cap implemented; unlimited categories per org, documented in D20 proposal open questions |
| ~~CAT-Q3~~ | Category icons: emoji or icon font? | Resolved | `docs/2-development/01-draft/d20-expense-categories-enhancement.md` | frontend-engineer | Phase 2 — Shared inline-SVG Icon component (Lucide-style paths), no external icon font dependency; category icons store Lucide icon names |
| ~~CAT-Q4~~ | Budget period: calendar month or rolling 30 days? | Resolved | `docs/2-development/01-draft/d20-expense-categories-enhancement.md` | backend-engineer | Phase 2 — Calendar month default; admin can change to rolling 30 days or infinite (no period cap) |
| P4-Q1 | PDF generation: client-side (jsPDF) or server-side (Convex + puppeteer)? | Deferred | `docs/2-development/02-in-progress/d21-analytics-export-reports.md` | backend-engineer | Phase 4 — Deferred to a follow-up slice; CSV/JSON shipped first |
| ~~P4-Q2~~ | Support custom date ranges beyond presets? | Resolved | `docs/2-development/02-in-progress/d21-analytics-export-reports.md` | frontend-engineer | Phase 4 — Custom dateFrom/dateTo fields in report config |
| ~~P4-Q3~~ | Report sharing: link-only or email attachment? | Resolved | `docs/2-development/02-in-progress/d21-analytics-export-reports.md` | security-engineer | Phase 4 — Link-only via signed R2 URLs (7-day expiry) |
| ~~P4-Q4~~ | Maximum report size / row limit for CSV? | Resolved | `docs/2-development/02-in-progress/d21-analytics-export-reports.md` | backend-engineer | Phase 4 — 10k row safety cap in backend |
| P3-Q1 | Goal period: calendar month, rolling 30-day window, or custom? | Resolved | `docs/2-development/04-implemented/d23-goal-tracking-budget-variance.md` | backend-engineer | Phase 3 — Calendar month aligns with budgets; rolling for multi-household |
| P3-Q2 | Savings goals: track via settlement "savings" category or a separate goal table entry? | Resolved | `docs/2-development/04-implemented/d23-goal-tracking-budget-variance.md` | backend-engineer | Phase 3 — Separate table cleaner; category simpler for v1 |
| P3-Q3 | Variance projection: linear only or include seasonality? | Resolved | `docs/2-development/04-implemented/d23-goal-tracking-budget-variance.md` | backend-engineer | Phase 3 — Linear only in v1; seasonality deferred to Phase 4 |
| P3-Q4 | Goal completion: auto-archive at 100% or manual archive? | Resolved | `docs/2-development/04-implemented/d23-goal-tracking-budget-variance.md` | backend-engineer | Phase 3 — Auto-archive at 100% with option to restore |
| P4-Q5 | Should group-level subscription sharing extend to all members, or only the admin? | Open | `docs/2-development/04-implemented/d24-commercial-model.md` | backend-engineer | Phase 4 — Admin pays, all members free; or per-member subscriptions; default: admin pays, all members free |
| INV-Q1 | Should receipt image retention be a household-wide `orgs` field (synced across partners) or a per-device preference, and what are the allowed values/default? Blocks wiring the `settings.vue` receipt-retention dropdown to a backend mutation. | Resolved | `docs/2-development/04-implemented/d31-receipt-storage-quota.md` (also `docs/USER_FLOW_INVENTORY.md` flow 4.47) | ~~backend-engineer~~ | ~~Phase 2~~ — Resolved: **no time-based retention**. Replaced by a storage-quota model (slice D31). Receipts are stored indefinitely within a per-household storage quota (`orgs.storageQuotaBytes`, tier-gated: `paying` = 1 GB). No auto-purge; the subscriber controls their data lifecycle (download, delete, or upgrade). HS-002 resolved: lawful basis = contract necessity (subscriber pays for storage); data portability = bulk download (GDPR Art 20); right to erasure = `deleteAccount` (D28). See proposal D31 |
| INV-Q2 | Should date format be a per-device display preference (current localStorage) or a per-user setting synced across devices via a backend field? | Resolved | `docs/2-development/04-implemented/d30-per-membership-preferences.md` (also `docs/USER_FLOW_INVENTORY.md` flow 4.44) | frontend-engineer | Phase 2 — Per-membership (account-scoped) as the live store, with a user-level `authUsers.preferenceDefaults` used only as a seeding hint at join time; not per-device, not a single shared user-level set. TallyDuo is a SaaS accessed across devices, and a user may hold different roles in different accounts and want different preferences in each. No cross-account leakage: `preferenceDefaults` is user-scoped and never surfaced in org context. See proposal D30; current `useDateFormat.ts` localStorage remains until D30 is implemented |
| INV-Q3 | Should the auto-categorise toggle be per-device (current localStorage) or household-wide via a backend field? | Resolved | `docs/2-development/04-implemented/d30-per-membership-preferences.md` (also `docs/USER_FLOW_INVENTORY.md` flow 4.46) | backend-engineer | Phase 2 — Per-membership (account-scoped), governing the uploader's own receipt flow; not per-device, not a single shared user-level set, not household-wide. Same no-cross-account-leakage model as `INV-Q2`. See proposal D30; current localStorage remains until D30 is implemented |
| ~~P30-Q1~~ | ~~When updating a preference in an account, offer "also save as my usual preferences" automatically or only on explicit opt-in?~~ | ~~Open~~ | `docs/2-development/04-implemented/d30-per-membership-preferences.md` (§8) | ~~frontend-engineer~~ | ~~Phase 2~~ — Resolved: opt-in only. `setFormat` updates `memberships.preferences` only; `preferenceDefaults` is updated only via the seeding flow (onboarding/invite), never automatically on edit. `updateMyPreferenceDefaults` mutation exists for a future explicit UI if needed |
| ~~P30-Q2~~ | ~~On first-ever signup, show the seeding prompt or silently establish defaults from the chosen values?~~ | ~~Open~~ | `docs/2-development/04-implemented/d30-per-membership-preferences.md` (§8) | ~~frontend-engineer~~ | ~~Phase 2~~ — Resolved: silently establish defaults from localStorage values on first-ever signup; seed from `preferenceDefaults` on subsequent joins (onboarding/invite). Implemented in D30 |
| P31-Q1 | Should the storage warning email be a digest (all receipts approaching threshold) or a single "you're at X%" alert? | Open | `docs/2-development/04-implemented/d31-receipt-storage-quota.md` (§8) | frontend-engineer | Phase 2 — Default: single percentage alert; digest if the user asks for receipt-level detail |
| P31-Q2 | Should the bulk download ZIP include expense metadata (CSV/JSON) alongside receipt images, or images only? | Open | `docs/2-development/04-implemented/d31-receipt-storage-quota.md` (§8) | frontend-engineer | Phase 2 — Default: images only; metadata export is a separate flow (GDPR data export via D28 `deleteAccount` already includes structured data) |
| P31-Q3 | Should the "Delete receipt image" action require a confirmation dialog, and should it warn that the image cannot be recovered after deletion? | Open | `docs/2-development/04-implemented/d31-receipt-storage-quota.md` (§8) | frontend-engineer | Phase 2 — Default: yes confirmation + irrecoverable warning; aligns with destructive-action UX |
| P31-Q4 | Should the storage quota be per-household (`orgId`) or per-subscriber (the paying user across all their households)? | Open | `docs/2-development/04-implemented/d31-receipt-storage-quota.md` (§8) | product | Phase 2 — Default: per-household; receipts are household data. If a paying user has multiple households, each gets its own quota. Revisit if multi-household users report friction |
| P31-Q5 | Should the `storageQuotaOverrides` table (platform-admin grants) be implemented in this slice or deferred? | Open | `docs/2-development/04-implemented/d31-receipt-storage-quota.md` (§8) | backend-engineer | Phase 2 — Default: defer; implement only if a user needs a manual override before the Pro tier exists |
| P30-Q3 | Confirm with `security-engineer` that hiding `preferenceDefaults` from all org context is sufficient to prevent cross-account inference (timing/observability), and that the one-time seeding copy carries no account-identifying metadata. | ~~Open~~ | `docs/2-development/04-implemented/d30-per-membership-preferences.md` (§4.5, §4.8 SEC-5) | ~~security-engineer~~ | ~~Phase 2~~ — Resolved by spec-level security review: hiding `preferenceDefaults` from all org context is sufficient (no cross-account observable side-effect; the only pre-existing "user sees own multi-account list" surface is `getOrgs`, the user's own data, out of D30 scope). The one-time seeding copy carries no account-identifying metadata **conditional on SEC-5**: the copy must be a field-explicit `{ dateFormat?, autoCategorise? }` whitelist constructed at copy time, never a whole-document copy. SEC-5 is now a required property in the spec (§4.8); a slice-level code review remains mandatory before release |

## 7. Appendix: Gap Count Summary

| Metric | Count |
|--------|-------|
| Missing referenced documents | 0 |
| Open questions | 4 |
| Domains | 11 |
| Total next actions | 0 |

