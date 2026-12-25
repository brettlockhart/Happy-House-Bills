# Implementation Roadmap

**Project:** TallyDuo
**Status:** Active — Phase 1 complete; Phases 3–5 expansion complete; D28/D29 implemented; HearthGrid expanded widget catalog, hybrid layout, dashboard follow-up and proper List presentation deployed live
**Last updated:** 25-December-2026

Phases are sequential and build on one another. Each phase ends with a concrete milestone
before the next begins. All work follows the doc lifecycle (`01-draft` → `02-in-progress` →
`03-ready-for-review` → `04-implemented`).

---

## Before Full Production — Open Decisions / Checkpoints

- [ ] **Check with the maintainer whether full impersonation ("login as user") should be removed before full production.** Current decision (25-December-2026): no full account takeover; the planned support tooling is a read-only **Support view** (masked diagnostic snapshot by default, plus optional time-limited, scoped, audited consent-based reveal for expenses/receipts). The maintainer may decide later to drop full impersonation entirely — confirm this explicitly before production sign-off.

---

## Phase 1: MVP — Household Expense Tracker

**Goal:** Ship a working household expense tracker for couples. Users can sign up, create a
household (Clerk organisation), invite their partner, add expenses (manual or via receipt OCR),
approve/reject expenses, record settlements, and see a real-time balance.

**Dependencies:** None — this is the foundation.

- [x] **Project scaffolding**
  - Nuxt 4 app at repo root with `nitro.preset: 'cloudflare-module'`
  - Convex project wiring (dev local, prod cloud)
  - `@clerk/nuxt` integration
  - `convex-vue` for Vue composables (Convex client reactivity in Nuxt)
  - `convex` package for Convex backend functions
  - `@convex-dev/r2` for R2 file storage

- [x] **Backend schema & auth**
  - `convex/schema.ts` with expenses, settlements tables (`orgId` scoped)
  - Clerk auth middleware for Convex functions (`requireAuthenticatedOrg` with JWT `org_id` claim)
  - Indexes: `by_org`, `by_org_date`, `by_receiptImageId`
  - Soft-delete: `deletedAt` on both tables with GDPR Article 17 retention

- [x] **Expense API** (`expenses:create`, `expenses:list`, `expenses:approve`, `expenses:reject`, `expenses:balance`, `expenses:pending`)
  - Pending/approved/rejected status workflow
  - Duplicate detection via dHash + fingerprint
  - Cross-tenant org scoping via JWT `org_id` claim (SEC-001)
  - Soft-delete filtering on all queries (SEC-002)

- [x] **Settlement API** (`settlements:create`, `settlements:list`)
  - Records money transferred between partners
  - Triggers email notification to recipient

- [x] **Onboarding & organisation**
  - User A signs up → creates organisation → generates invite link
  - User B accepts via email (Resend)
  - Both become members; exactly two members per organisation

- [x] **Receipt upload & OCR**
  - `expenses:uploadReceipt` action → uploads to R2 via `@convex-dev/r2`
  - Tesseract.js client-side OCR extracts store, date, total
  - Pre-fills the Add Expense form

- [x] **Duplicate detection**
  - dHash of receipt image compared against existing expenses in the same org
  - Fingerprint check: `${store}|${date}|${total}`
  - Near-duplicate check for manual entries (same date, amount within ±$0.01)

- [x] **Frontend UI**
  - Single page, mobile-first
  - Balance header (real-time via Convex subscription)
  - Action buttons: "Add Expense" modal, "Settle Up" modal
  - Entry list: chronological expenses + settlements, pending confirm/reject buttons

- [x] **Email notifications** (Resend)
  - Expense created, approved, rejected
  - Settlement recorded
  - Invite to household

- [x] **CI/CD** (GitHub Actions)
  - Two steps on push to `master`: deploy Convex, then deploy Workers
  - Environment variables configured

- [x] **Mobile browser compatibility**
  - Works on iOS Safari and Android Chrome

- [x] **Deployment < 10 minutes**
  - From clean repo to production

**Milestone:** A couple can sign up, add expenses (with or without receipts), approve each
other's expenses, settle up, and see their real-time balance on mobile browsers. Duplicate
receipt detection warns on duplicates. Deploy from clean repo to production in under 10 minutes.

**Completed slices:** D1 — Expense Management Foundation (`docs/2-development/04-implemented/d1-expense-management.md`), D2 — Settlement API (`docs/2-development/04-implemented/d2-settlement-api.md`), D3 — Onboarding Flow (`docs/2-development/04-implemented/d3-onboarding-flow.md`), D4 — Receipt Upload & OCR (`docs/2-development/04-implemented/d4-receipt-upload-ocr.md`), D5 — Duplicate Detection (`docs/2-development/04-implemented/d5-duplicate-detection.md`), D6 — Frontend UI Shell (`docs/2-development/04-implemented/d6-frontend-ui-shell.md`), D7 — Email Notifications (`docs/2-development/04-implemented/d7-email-notifications.md`), D8 — CI/CD Pipeline (`docs/2-development/04-implemented/d8-ci-cd-pipeline.md`), D9 — Mobile Browser Compatibility (`docs/2-development/04-implemented/d9-mobile-browser-compat.md`), D10 — 10-Minute Deployment (`docs/2-development/04-implemented/d10-10-minute-deployment.md`)

| Slice | Draft → In-Progress | In-Progress → Review | Review → Implemented | Total Days | Status |
|-------|---------------------|----------------------|---------------------|------------|--------|
| D1 — Expense Management Foundation | 26-Oct | 26-Oct | 27-Oct | 2 days | Implemented |
| D2 — Settlement API | 27-Oct | 27-Oct | 27-Oct | 1 day | Implemented |
| D3 — Onboarding Flow | 26-Oct | 27-Oct | 28-Oct | 3 days | Implemented |
| D4 — Receipt Upload & OCR | 28-Oct | 28-Oct | 28-Oct | 1 day | Implemented |
| D5 — Duplicate Detection | 28-Oct | 28-Oct | 28-Oct | 1 day | Implemented |
| D6 — Frontend UI Shell | 28-Oct | 28-Oct | 29-Oct | 2 days | Implemented |
| D7 — Email Notifications | 28-Oct | 29-Oct | 30-Oct | 2 days | Implemented |
| D8 — CI/CD Pipeline | 28-Oct | 30-Oct | 30-Oct | 2 days | Implemented |
| D9 — Mobile Browser Compatibility | 29-Oct | 30-Oct | 30-Oct | 1 day | Implemented |
| D10 — 10-Minute Deployment | 29-Oct | 31-Oct | 31-Oct | 2 days | Implemented |

---

## Phase 2: Enhancement (Post-MVP)

**Goal:** Quality-of-life improvements and OCR accuracy.

**Dependencies:** Phase 1 complete.

- [x] **OpenRouter LLM OCR** (replace Tesseract.js for higher accuracy)
  - Same interface: image in → `{store, date, total}` out
  - Vision LLM via OpenRouter (`google/gemini-2.5-flash` default) with multi-frame and line-item support
- [x] **Push notifications**
  - Real-time WebSocket notifications via Convex (upgrade from email-only)
- [x] **Per-membership user preferences** (D30)
  - Date format and auto-categorise per-membership (account-scoped), with user-level defaults used only as a seeding hint
  - No cross-account leakage (`requireAuthenticatedOrgFor` for org-scoped auth)
- [x] **Receipt storage quota & data portability** (D31)
  - Per-household storage quota (1 GB paying, 10 GB Pro); no auto-purge; subscriber controls lifecycle
  - Client-side WebP compression (1200px, grayscale, 0.8 quality) — ~130 KB/receipt, 1 GB holds ~7,700
  - Individual + bulk receipt download; admin-gated receipt image deletion with inline R2 cleanup
  - Storage warning email at 80%/95% quota; respects D22 notification preferences
  - Server-side EXIF stripping/rejection for all accepted formats (HS-006); HEIC removed from server upload (client canvas converts)
  - Pro quota applied unconditionally in Stripe webhook after HMAC verification (SC-4); lapse downgrade on subscription deletion (SC-14)

**Non-goals for v1** (explicitly excluded):
- No line-item extraction from receipts
- No categories beyond groceries / utilities / other
- No reports, charts, or analytics
- No CSV/bank statement import
- No multi-currency
- No dispute workflow (reject + note is sufficient)
- No audit trail UI
- No "switch household" or multiple orgs per user
- No native mobile app
- No settings screen
- No browser-native flatbed scanning

---

## Phase 3–5: Expansion (Post-MVP)

**Goal:** Extend the product with advanced features, teams, integrations, analytics, and performance hardening.

**Dependencies:** Phase 1 complete.

**Completed slices:** D11 — Advanced Features (`docs/2-development/04-implemented/d11-advanced-features.md`), D12 — Mobile-First UI/UX Shell (`docs/2-development/04-implemented/d12-mobile-responsive-ui-shell.md`), D13 — Team Workspaces & Collaboration (`docs/2-development/04-implemented/d13-team-workspaces-collaboration.md`), D14 — Advanced Integrations (`docs/4-archive/d14-advanced-integrations.md` — superseded, removed as dead code), D15 — Advanced Analytics & Insights (`docs/2-development/04-implemented/d15-advanced-analytics-insights.md`), D16 — Performance & Reliability (`docs/2-development/04-implemented/d16-performance-reliability.md`), D17 — OpenRouter LLM OCR (`docs/2-development/04-implemented/d17-openrouter-ocr.md`), D18 — Push Notifications (`docs/2-development/04-implemented/d18-push-notifications.md`), D19 — Line-Item Extraction (`docs/2-development/04-implemented/d19-line-item-extraction.md`), D20 — Expense Categories Enhancement (`docs/2-development/04-implemented/d20-expense-categories-enhancement.md`), D21 — Analytics Export & Custom Reports (`docs/2-development/04-implemented/d21-analytics-export-reports.md`), D22 — Notification Preferences & Rich Actions (`docs/2-development/04-implemented/d22-notification-preferences-rich-actions.md`), D23 — Goal Tracking & Budget Variance (`docs/2-development/04-implemented/d23-goal-tracking-budget-variance.md`), D24 — Commercial Model & Responsibility Ratios (`docs/2-development/04-implemented/d24-commercial-model.md`), D30 — Per-Membership User Preferences (`docs/2-development/04-implemented/d30-per-membership-preferences.md`), D31 — Receipt Storage Quota & Data Portability (`docs/2-development/04-implemented/d31-receipt-storage-quota.md`)

| Slice | Review → Implemented | Status |
|-------|----------------------|--------|
| D11 — Advanced Features | 03-November-2026 | Implemented |
| D12 — Mobile-First UI/UX Shell | 04-November-2026 | Implemented |
| D13 — Team Workspaces & Collaboration | 05-November-2026 | Implemented |
| D14 — Advanced Integrations | 07-November-2026 | ~~Implemented~~ Superseded (removed as dead code, 13-December-2026) |
| D15 — Advanced Analytics & Insights | 07-November-2026 | Implemented |
| D16 — Performance & Reliability | 07-November-2026 | Implemented |
| D17 — OpenRouter LLM OCR | 07-November-2026 | Implemented |
| D18 — Push Notifications | 08-November-2026 | Implemented |
| D19 — Line-Item Extraction | 08-November-2026 | Implemented |
| D20 — Expense Categories Enhancement | 07-November-2026 | Implemented |
| D21 — Analytics Export & Custom Reports | 15-November-2026 | Implemented |
| D22 — Notification Preferences & Rich Actions | 20-November-2026 | Implemented |
| D23 — Goal Tracking & Budget Variance | 20-November-2026 | Implemented |

> Note: Detailed draft→in-progress→review dates for D11–D16 were not consistently tracked in this table; promotion dates are recorded in `docs/2-development/README.md` and slice lifecycle reports.

---

## Phase 4: Commercial Model (Post-Launch)

**Goal:** Enable a commercial subscription model where paying subscribers can create multiple groups, invite free and paying users, track responsibility ratios per expense, and manage Stripe subscriptions (with local dev workaround).

**Dependencies:** Phase 1 complete; Phase 2/3 features optional but recommended (D17, D19, D22).

- [x] **D24: Commercial Model & Responsibility Ratios**
  - `expenses.share` field (0–100%) for ratio-based balance computation — **implemented (D24-A)**
  - `subscriptions` table: Stripe status per group; local dev workaround (`local_test`) — **implemented (D24-B)**
  - Multi-org membership relaxed: paying users can own multiple groups — **implemented (D24-C)**
  - Group switcher UI; differentiated invite flow (free vs paying) — **implemented (D24-D/E)**
  - Account deletion / ownership transfer, per-role feature gating — **implemented (D28)**

- [x] **D25: Stripe Production Integration** — `docs/2-development/04-implemented/d25-stripe-production-integration.md`
  - Live Stripe keys; production webhook endpoints
  - Trial management; renewal reminders; dunning flow
  - Stripe Customer Portal integration

- [x] **D26: Advanced Feature Gating** — `docs/2-development/04-implemented/d26-advanced-feature-gating.md`
  - Per-role feature matrix (free vs paying vs admin)
  - Usage limits for free members (expenses/month, OCR calls, etc.)
  - Upgrade prompts & in-app purchase flow

- [x] **D27: Team Analytics & Reporting (Commercial)** — `docs/2-development/04-implemented/d27-team-analytics-reporting.md`
  - Group-level analytics (spending by role, share efficiency)
  - Export reports for accountants / shared with members
  - Scheduled report delivery

- [x] **D28: Account Deletion & Ownership Transfer** — `docs/2-development/04-implemented/d28-account-deletion-ownership-transfer.md`
  - Paying subscriber-initiated ownership transfer
  - GDPR-compliant account deletion with 90-day retention
  - Post-transfer per-role feature gating re-evaluation

- [x] **D29: Multi-user Responsibility Ratios** — `docs/2-development/04-implemented/d29-multi-user-responsibility-ratios.md`
  - Generalize 2-party `expenses.share` to N-user groups
  - Per-user share tracking (summing to 100%)
  - Ratio-weighted balance computation

**Milestone:** A paying subscriber can create multiple groups, invite free/paying users, track who pays what %, and manage subscriptions — with full backward compatibility for existing free households.

| Slice | Review → Implemented | Status |
|-------|----------------------|--------|
| D24 — Commercial Model & Responsibility Ratios | 22-November-2026 | Implemented |
| D25 — Stripe Production Integration | 23-November-2026 | Implemented |
| D26 — Advanced Feature Gating | 23-November-2026 | Implemented |
| D27 — Team Analytics & Reporting | 24-November-2026 | Implemented |
| D28 — Account Deletion & Ownership Transfer | 24-November-2026 | Implemented |
| D29 — Multi-user Responsibility Ratios | 24-November-2026 | Implemented |

---

## Future Improvements

### HearthGrid Dashboard Engine

**Reference:** `docs/hearthgrid.md`

HearthGrid is now TallyDuo's simplified **uniform-card** dashboard grid: every card has the same
size, cards reorder by dragging or keyboard arrows, and visibility is toggled directly on cards or
through the categorised Widget library in edit mode (all cards, including hidden ones, are shown
while editing). The Dashboard offers Grid, List and Hybrid views over a 15-widget catalog; Hybrid
groups cards into reorderable Grid cards and List cards sections. The earlier adaptive
resize/collision engine is archived at `docs/4-archive/historical/hearthgrid-adaptive-engine.md`
(git commit `b52e88f`) and will only be developed separately if an advanced grid is needed later.

#### Deployed in dashboard follow-up (live 21-December-2026)

Deployed live on 21-December-2026 in commits `d4225a2` and `63393d7` to Convex production and dev
deployments and to Cloudflare Pages. Implementation, security and test coverage reviews all
passed after remediation.

- **Cross-section Hybrid drag:** drag cards within and between Grid/List sections, including empty
  sections used as drop targets; Escape/pointer cancel/window blur restores order and section.
- **Library controls:** All/Shown/Hidden status filters with scoped counts, bulk Show all / Hide
  all with disabled states and counts, section/pattern totals and explicit Hybrid Grid/List
  segmented controls with `aria-pressed`.
- **Accessibility announcements:** polite visually hidden live region for card/library visibility,
  section moves, bulk actions, save/reset and undo, including inside the Widget library modal.
- **Per-widget settings:** persisted optional `widgetSettings` record for Goal progress (featured
  active goal) and Top categories (featured category), with validation, legacy migration, reset
  clearing and draft Apply/Cancel.
- **Save feedback and undo:** transient saved/reset toast with Undo through the persistence path;
  new action replaces the toast and timers/listeners clean up on unmount.
- **Mobile polish and real-browser tests:** drag auto-scroll with pure delta helper, coarse-pointer
  44px targets, deterministic Playwright harness and `npm run test:e2e` covering Grid drag, Hybrid
  cross-section drag, empty-section drop, library segment move, cancellation and auto-scroll in
  both views.
- **Layout version 5:** `widgetSettings` record schema, runtime strict validation and tests.

#### Priority 1 — Remaining highest value for TallyDuo

- **Grid polish and drop visuals:** refine the uniform placeholder/card styling and remove any
  leftover visual noise; keep the standard card height and spacing consistent across views.
- **Cross-browser and device hardening:** verify whole-card drag reorder, pointer capture loss, page
  scrolling and cancellation in Chrome, Safari and Firefox on desktop plus iOS Safari and Android
  Chrome; extend the deterministic Playwright suite where practical.
- **Mobile editing UX:** verify single-column drag reorder, keyboard reorder and on-card
  visibility toggles work well on touch devices; ensure card height and content remain consistent
  on small screens.
- **Content-fit review:** ensure each of the 15 widgets fits the standard card height, limiting
  list previews and adding clear internal overflow behaviour, especially in Hybrid List sections.
- **Interaction edge-case tests:** cover nested scroll containers, rapid reordering, lost pointer
  capture/window blur, keyboard card reordering, on-card visibility toggles, Widget library filters
  and visibility changes through save/load.

#### Deployed in proper List update (live 22-December-2026)

Deployed in commit `f188ac5` to Convex production and Cloudflare Pages production (deployment
`d60c1a64-eb33-47ea-8a58-0259f2b6d0b5`), with 105 Vitest files / 1,589 tests and 14 Playwright
tests passing.

- **Proper List presentation and list item sizes:** List and Hybrid List rows use dedicated
  compact row components with registry default sizes (`compact`: 4.5rem, `medium`: 6.25rem,
  `large`: 9rem), shared expandable row shell and transient details that collapse in edit mode and
  view changes. Mixed-height list drag uses layout offsets with `hearthGridListIndexAtPoint`;
  shared `dashboardWidgetViewModels.ts` drives card and list variants. Widget purpose, page
  overlap and customisation boundaries are documented in `docs/hearthgrid.md` §5.1–5.3.
- **Deployment guard:** `npm run deploy:preflight` rejects dev/test production configuration, CI
  deploy-nuxt passes production public build variables and uses `wrangler pages deploy dist`, and
  server secrets stay isolated to the deploy step. Persisted list size or density overrides remain
  future customisation work.

#### Priority 2 — Useful TallyDuo capabilities

- **Layout persistence refinements:** explicit migration hooks for future `layoutVersion` changes
  and cleanup of legacy geometry fields from stored layouts.
- **Widget catalog growth:** keep registry metadata, category counts and default sections in sync
  when adding widgets; consider saved custom views if the catalog grows further.
- **Widget-level constraints:** allow a future widget to be pinned/non-movable if needed.
- **Performance instrumentation:** lightweight measurements for drag reorder and render timings.

#### Priority 3 — Later / separate advanced engine

- Build the archived adaptive resize/collision engine separately as an advanced grid library if
  required; do not reintroduce its complexity into TallyDuo's standard dashboard.
- Configurable public API, responsive breakpoint layouts, RTL, nested grids and standalone package
  extraction for the uniform engine once TallyDuo needs it externally.

### Other Future Improvements

- **User/subscriber help tool (plan and build):** We need to plan and build an in-app help tool
  for subscribers. Discovery should cover a searchable help centre/FAQ, contextual help links on
  pages, widgets, empty states and error states, onboarding guidance, command palette integration
  and accessibility. Content ownership, article structure, versioning and how help keeps pace with
  releases must be agreed before implementation.
- **Support tool, path and integration (discuss):** Discuss the support path for subscribers:
  where users ask for help, how they report bugs or feedback from inside the app, and how support
  receives household/account context safely. Consider a contact form or ticketing integration,
  optional email/chat integration, error-triggered reporting, privacy/consent, plan-based support
  expectations and how support links from the help tool and error states.
- **Production deployment configuration hardening:** Direct-deployment path hardened: `npm run deploy:preflight` validates the current Convex data backend (`marvelous-sparrow-497`), strict canonical URL, Better Auth env (`BETTER_AUTH_SECRET`, production `SITE_URL`, `CONVEX_SITE_URL`/`NUXT_PUBLIC_CONVEX_SITE_URL`), built-bundle `.convex.site` URL and bypass/dev markers, plus non-placeholder Stripe price. Better Auth hardening (25-December-2026) completed the admin migration (Better Auth identity + `ADMIN_EMAILS`/`userProfiles.role`), removed legacy invite endpoints and the Clerk webhook, migrated export/preferences/invites to Better Auth, enforced email verification, and made legacy org migration bounded/resumable. Cloud dev bypass opt-in is no longer supported; localhost-only bypass remains. Remaining: set a real `NUXT_PUBLIC_STRIPE_PRO_PRICE_ID` before enabling paid upgrades; continue cleaning up legacy `authUsers`/`authSessions` rows once no old sessions remain. Also consider bounding or summarising `listReceipts` server-side for dashboard use so large households do not collect and resolve all receipt data just to show 3–6 rows.
- **Expense exemptions and responsibility scoping (out of scope for the dashboard task):**
  Explore a feature that allows the creator of a spending/planning feature and general expenses to
  exempt one or more individuals from specific expenses so they do not owe money for those
  exemptions. Also explore allowing specific individuals or groups of individuals (if a grouping
  model exists or is introduced) to be responsible only for specific expenses. Both features are
  valuable if they do not conflict. Before building, define how exemptions and responsibility
  rules interact, how they affect splits, balances, settlements, analytics, goals/planning
  targets, duplicated expenses, audit/history and permissions, and whether rules apply per
  expense, category, recurring item or plan. This is a separate product spec, not part of the
  Dashboard list work.
- **Notification flows, pages and tools:** Address the notification experience end to end. The
  `NotificationBell.vue` footer links to `/notifications`, but no `/notifications` page exists,
  and its `openPreferences` event is not handled by `app/layouts/default.vue` even though
  `NotificationPreferencesModal.vue` exists and is currently unused. The Settings page also has a
  separate notification preferences form. Plan and agree:
  - a full **View all notifications** page (all/unread filters, read/unread state, mark all read,
    history/pagination, empty/loading/error states, deep links to expenses/settlements/invites);
  - one authoritative **Notification preferences** path/UI, wiring the bell action and unifying the
    modal, Settings section and D22 preference controls rather than maintaining duplicates;
  - synchronised push/email/in-app preference behaviour, quiet hours and immediate preference
    updates, plus badge/panel live behaviour, accessibility, keyboard/touch targets and mobile
    layout.
- **CSS token prefix rename (TallyDuo):** The `--hhb-*` custom-property prefix (and the matching
  `hhb-` class prefix) predates the TallyDuo name and comes from an earlier project name.
  Consider renaming it to something relevant such as `--td-*` / `td-*` in a dedicated mechanical
  refactor across `tokens.css`, `base.css`, component styles and tests, updating the design guide
  at the same time.

---

## Slice Cycle Time Tracking

Track time from `01-draft` → `04-implemented` per slice to optimise process.

**Target:** < 5 days per slice (draft → implemented) for Phase 1.

**Measurement:** Update this table on each `/slice-promote` with actual dates. (Phase 1 details above; Phase 3–5 promotions recorded in slice docs.)
