---
description: Maintenance log for cross-cutting fixes, dead code removal, and standardisation work
status: Active
created: 13-December-2026
updated: 25-December-2026
tags: [maintenance, test-fixes, dead-code-removal, standardisation]
---

# Maintenance Log

Records cross-cutting maintenance work that does not belong to a single implementation slice.

---

## 26-December-2026 — Admin review follow-ups

- Disabled `/is-username-available` (enumeration), restricted trusted IP headers to `cf-connecting-ip` behind Cloudflare CIDR `trustedProxies`, added durable per-username sign-in throttling, blocked username changes through `/update-user`, and added an atomic `admin.claimAdminUsername` mutation (check + component update + audit).
- `isAppAdminAccount` now resolves legacy auth users and fails closed on component lookup errors; user/session listing paginates up to 10,000 rows; audit archive downloads now use an admin action returning content (no long-lived bearer URLs); admin alert/report skips log zero-recipient warnings; CSV neutralisation covers leading whitespace/formula characters.
- Tests and docs updated; targeted suites pass (admin, notifications, orgs, auth/username/config).

---

## 26-December-2026 — Dedicated app admin accounts and username login

- Enabled Better Auth `username` plugin (`usernameClient` on the client): app admins choose a unique 6-24 alphanumeric username at `/int/aa` before 2FA enrolment; admin sign-in uses username + password + TOTP, while the sign-in field still accepts a bootstrap email only for an admin without a username.
- Added a Better Auth `hooks.before` guard for `/sign-in/email`: once an account has a username, email/password sign-in is rejected with a generic invalid-credentials error Email remains for verification, recovery, `ADMIN_EMAILS` allowlisting and transactional/admin notifications.
- Enforced dedicated-admin separation server-side: `requireAuthenticatedUser`, `requireAuthenticatedOrg`, `requireAuthenticatedOrgFor`, `createOrg` and invite acceptance reject app-admin accounts; `setUserAdmin` refuses to promote a user who still has an active household membership.
- App.vue redirects signed-in app admins away from household pages to `/int/aa`; `getAdminStatus` now reports `username` and `usernameSetupRequired`.
- Tests updated/added for username sign-in, username setup gate, client plugin wiring, admin household-feature denial and promotion guard. Targeted suites: 110 + 151 passed; lint/typechecks clean.

---

## 25-December-2026 — Admin console hardening: audit trail, 2FA and `/int/aa`

### Summary

Moved the app-admin console to `/int/aa` with a dedicated sign-in/2FA gate, enabled Better Auth
two-factor authentication, required app admins to enrol 2FA, added fresh-session checks for
destructive actions, and added an immutable admin audit log with an Audit tab.

### Key changes

- **Route and gate:** admin page is now `app/pages/int/aa.vue` (old `/internal/admin` removed, no
  redirect). `/int/aa` is skipped by onboarding redirects and treated as a public shell so the page
  can render its own sign-in form. Signed-out visitors see an admin-only sign-in form; signed-in
  non-admins see a generic access-denied state; admins without 2FA see an enrolment gate before the
  console loads.
- **2FA:** enabled Better Auth's `twoFactor` plugin (TOTP + backup codes) in `convex/betterAuth.ts`
  and `twoFactorClient()` in the Nuxt client. `requireAdmin` now requires
  `twoFactorEnabled === true`. `/int/aa` handles the sign-in 2FA challenge (TOTP or backup code) and
  first-time enrolment; `AuthForm` handles the 2FA challenge for normal sign-in; Settings has a
  Two-factor authentication section (`useTwoFactorSettings` composable) to enable/disable TOTP and
  view backup codes. `has2FA` reads Better Auth `twoFactorEnabled`.
- **Fresh sessions:** destructive admin actions (delete/purge/archive/disable, session revocation,
  admin demotion) require the Better Auth session to have been created within the last 15 minutes;
  otherwise the admin must sign out and back in. Missing/stale sessions are rejected.
- **Audit trail:** new `adminAuditLog` table; every admin mutation and `admin.createUser` writes an
  actor/target/action/summary/before-after entry (no passwords or tokens). Added
  `admin.listAuditLog` (admin-only, filterable) and the Audit tab in `/int/aa`.
- **Status query:** added `admin.getAdminStatus` so the `/int/aa` gate can show sign-in, access
  denied or 2FA enrolment guidance without exposing admin data.
- **Separate Admins tab:** app-level admins are no longer mixed into the Users list. `/int/aa` has
  a dedicated **Admins** tab (search, 2FA status, promote/demote via action menu, last-admin guard),
  while **Users** lists non-admin app users only; sessions are shown for whichever of those two
  tabs is active. Promoting a user moves them into Admins and demoting moves them back to Users.
- **Wave 1 admin tools (deployed 25-December-2026):**
  - **User details modal** from both lists: account/subscription/status, 2FA/admin source,
    household memberships + roles, sessions, OCR usage, recent admin actions and security events
    (`admin.getUserDetail`).
  - **Support actions:** resend verification email, send password reset email (Better Auth email
    APIs, audited) and revoke all sessions per user (`admin.resendVerificationEmail`,
    `admin.sendPasswordResetEmail`, `admin.revokeAllUserSessions`).
  - **Admin source + per-admin audit:** `listUsers` exposes `adminSource` (`env`/`role`/`both`);
    the Admins tab shows it and blocks env-allowlist admins from being removed in the UI. Admins
    have **View audit** which filters the Audit tab by that admin with a clear-filter chip.
  - **Admin 2FA recovery:** `admin.resetUserTwoFactor` resets another user's 2FA (fresh-session
    required, revokes their sessions, clears legacy TOTP) with self-reset blocked and audited; the
    Admins tab also has **Revoke other admin sessions** (`admin.revokeAllAdminSessions`).
  - **Filters + CSV export:** Users and Admins tabs filter by status, email verification, 2FA and
    subscription; Export CSV builds client-side CSV from filtered rows (`app/utils/adminCsv.ts`).
  - **Support view / impersonation design decision:** no full account takeover. Planned later
    wave is a read-only Support view: masked diagnostic snapshot by default (no consent) and
    time-limited, scoped, audited consent-based reveal for expenses/receipts when needed.
  - **Review follow-ups + notifications:** admin resend/password-reset emails are rate limited
    per admin (5/hour via `consumeAdminEmailRateLimit`) and return friendly errors; Better Auth
    user/session listing paginates up to 1,000 rows so audit/revoke counts are accurate; Audit tab
    exports CSV and loads up to 500 entries; filter empty-state copy handles active filters.
    Added `convex/functions/adminNotifications.ts`: admin alert emails on high-impact admin actions
    (promote/demote, delete, purge, 2FA reset, revoke-all-admin-sessions, invite mismatch), a
    weekly admin report cron (Mondays 08:00 UTC) plus **Send admin report now** in Overview, and
    weekly audit-log retention pruning (365 days). Admin alert/report delivery is best-effort and
    never blocks the admin action. SMS/other channels are intentionally deferred.
  - **Big Three follow-up fixes:** OCR quota now uses the same 500/month model plus
    `ocrQuotaOverrides` in `processReceipt` enforcement; live invites also create
    `inviteManagement` rows, cancellation deletes the live invite and acceptance rejects cancelled
    invites/mismatch alerts fire on real invites; Better Auth password-reset requests are logged to
    `authSecurityEvents` (string user IDs); explicit tighter Better Auth rate-limit rules for
    sign-in and 2FA verification; env-allowlisted admins are protected from disable/archive/delete/
    purge via the console as well as demotion; admin profile lookups fail closed on query errors;
    per-user session view queries by user; security-event user detail uses the `by_email` index;
    CSV escaping also neutralises tab/CR-leading cells; vacuous admin page tests were fixed.
    Further hardening: Better Auth rate limiting now uses the component database `rateLimit` table
    (`storage: "database"`) with trusted IP headers (`cf-connecting-ip`, `x-forwarded-for`) so limits
    survive isolates; admin actions (`createUser`, resend verification/reset, send report) record a
    pending audit row before the side effect and complete it as completed/failed after (pending rows
    survive crashes); `ADMIN_AUDIT_RETENTION_DAYS` configures retention (default 365) and each prune
    writes a system audit entry; audit rows expose an outcome badge in the Audit tab. Expired audit
    rows are now archived as a CSV in Convex file storage (`adminAuditArchives` table plus
    `admin.listAuditArchives` with download URLs) before pruning, with formula-safe CSV escaping
    and a system audit entry linking the archive storage ID; test coverage added for the prune and
    archive path. `npx convex codegen` bindings refreshed for the new archive table/query. Remaining
    test coverage gaps from the Big Three report (several destructive/notification internals and
    pagination loops) are still open and should be filled before production sign-off; changes are
    not yet deployed.
- **Session/app mapping:** `AppSession`/`useAuth` now expose `twoFactorEnabled`; `/int/aa` is in
  `NO_REDIRECT_PATHS` and public pages.

### Deployed 25-December-2026

Committed as `e2c78dc`, pushed to `origin/master`, pushed to Convex `marvelous-sparrow-497`
(`npx convex dev --once`), and deployed to Cloudflare Pages (`https://9fafad4a.tallyduo.pages.dev`,
branch `master`). `npm run deploy:preflight` passed all checks; `https://tallyduo.com/int/aa`
returns 200. Existing admins will be prompted to enrol 2FA at `/int/aa` on next admin sign-in.

### Verification

| Check | Result |
|-------|--------|
| `npm test` | 119 files / 1,695 tests passed (targeted admin/notification/CSV suites re-run after review follow-ups) |
| `npm run test:e2e` | 14 tests passed |
| `npm run lint` | 0 errors / 0 warnings |
| `npx tsc --noEmit` | clean |
| `npx tsc --noEmit -p convex` | clean |
| `npm run docs:lint` | passed |
| `npm run build` | passed with production-shaped validation env |

---

## 25-December-2026 — Better Auth hardening, admin migration and bypass removal preparation

### Summary

Completed the Better Auth migration for admin, invites, preferences, data export and email
verification; removed legacy invite endpoints and the Clerk webhook route; hardened Better Auth
configuration and the production preflight; and made the legacy org migration bounded and
resumable. Admin access and all migrated flows now work from Better Auth identity alone.

### Key changes

- **Better Auth identity and status:** added `convex/authIdentity.ts` (component user lookup by id
  and email, `userProfiles` metadata, legacy fallback) and enforced verified email plus active
  status in `requireAuthenticatedUser`/`requireAuthenticatedOrg`/`requireAuthenticatedOrgFor` and
  `createOrg`. `betterAuth.ts` now fails fast when `SITE_URL`, `BETTER_AUTH_SECRET` or
  `CONVEX_SITE_URL` are missing, sets `requireEmailVerification: true`, only adds localhost to
  trusted origins for local `SITE_URL` values, and HTML-escapes names in verification/reset emails.
- **Admin migration:** `convex/admin.ts` now authorises from Better Auth identity via the
  `ADMIN_EMAILS` allowlist and/or `userProfiles.role === "admin"` (never the dev bypass), lists
  users/sessions from the Better Auth component, manages disable/archive/delete/purge, session
  revocation, subscription metadata and profile roles, and adds `admin.createUser` (Better Auth
  `signUpEmail`) for test users. `app/pages/internal/admin.vue` dropped legacy session tokens,
  added an Add test user form, and uses query error state for access denial.
- **Invites:** removed legacy `teams.createInvite`/`teams.acceptTeamInvite`; `orgs.invite` rate
  limits per caller `userId`, validates/caps org name and prefers the stored org name;
  `orgs.acceptInviteDb` re-validates expiry/consumption/verified email/email binding atomically;
  `orgs.listPendingInvites` requires `invite:create` and returns no tokens. `NotificationToast`
  now calls the public `orgs.acceptInvite` action. `findMemberByEmail` and preference defaults
  resolve Better Auth users with legacy fallback.
- **Export and 2FA:** `requestExportCode`, `verifyExportCode` and `exportData` use Better Auth
  identity (no `sessionToken`), and `authExportCodes`/`authExportUnlocks` accept string user IDs.
  Settings uses `app/utils/exportFlow.ts` guards. There is no 2FA/backup-code UI flow to migrate;
  admin `has2FA` now reads Better Auth `twoFactorEnabled`.
- **Email verification UX:** `app/app.vue` gates unverified sessions with a resend/sign-out
  screen; invite, verify-email and reset-password pages remain public. Verification links preserve
  pending invite tokens (`app/utils/pendingInvite.ts`) and `verify-email` redirects back to the
  invite. AuthForm shows resend guidance and reset/verify copy.
- **Deployment hardening:** preflight validates `BETTER_AUTH_SECRET`, production `SITE_URL`,
  `CONVEX_SITE_URL`/`NUXT_PUBLIC_CONVEX_SITE_URL`, the built bundle's `.convex.site` URL and
  bypass/dev markers, and remote Better Auth env names; CI deploy env drops stale Clerk/bypass
  secrets; `.env.example` updated. Legacy org migration now runs in bounded batches (25 rows per
  table) with a pending flag and scheduled continuation (`continueOrgMigration`).
- **Dev bypass:** cloud opt-in (`HHB_DEV_BYPASS_ALLOW_CLOUD`) is no longer supported; the bypass
  only works on localhost `CONVEX_CLOUD_URL`. Deployed to the live data backend
  (`marvelous-sparrow-497`) with `npx convex dev --once` and deployed the frontend to Cloudflare
  Pages (`tallyduo`, branch `master`). `ADMIN_EMAILS` was configured with the bootstrap admin
  email, and `HHB_DEV_BYPASS`, `HHB_DEV_BYPASS_ALLOW_CLOUD`, `HHB_DEV_BYPASS_USER_ID`,
  `HHB_DEV_BYPASS_ORG_ID` plus the stale `CLERK_SECRET_KEY` were removed from the Convex
  deployment. `CONVEX_SITE_URL` is a built-in Convex env var, so the remote preflight check now
  requires `BETTER_AUTH_SECRET` and `SITE_URL` in `convex env list --names-only` while validating
  `CONVEX_SITE_URL` locally.

### Verification

| Check | Result |
|-------|--------|
| `npm test` | 117 files / 1,657 tests passed |
| `npm run test:e2e` | passed |
| `npm run lint` | 0 errors / 0 warnings |
| `npx tsc --noEmit` | clean |
| `npx tsc --noEmit -p convex` | clean (after `npx convex codegen` refreshed `_generated/api.d.ts`) |
| `npm run docs:lint` | passed |
| `npm run build` | passed with production-shaped validation env |
| `npm run deploy:preflight` | passed all local, bundle and remote checks after bypass removal |
| Deployment | Convex `marvelous-sparrow-497` updated (`npx convex dev --once`); Cloudflare Pages `tallyduo` deployed (`https://ee7d7564.tallyduo.pages.dev`, branch `master`); `ADMIN_EMAILS` set; bypass and stale Clerk env vars removed |

---

## 23-December-2026 — Direct production configuration and stack note

### Summary

Documented the current stack in root `AGENTS.md`, removed stale Clerk/test defaults from the Nuxt production runtime config, adapted `deploy:preflight` for Better Auth and the current Convex data backend (`https://marvelous-sparrow-497.convex.cloud`), added built-bundle marker scanning, and deployed directly to the currently connected Convex backend and Cloudflare Pages.

### Key changes

- **Stack note:** added root `AGENTS.md` documenting Nuxt/Convex, current `marvelous-sparrow-497` data backend, Better Auth, direct Cloudflare Pages + Convex deployment and deployment guard commands for future agent tasks.
- **Nuxt config:** removed hardcoded test Clerk key and unused server runtime config fields; removed development Convex fallback and placeholder Stripe price; production builds force `authBypass` false and empty dev bypass IDs.
- **Preflight:** now validates the current Convex production URL strictly (no credentials/port/path/query/hash), URL consistency, local bypass flags, non-placeholder Stripe price, built-bundle current backend/auth-bypass/forbidden markers across JS/HTML/JSON outputs, and checks the remote Convex deployment env names to ensure `HHB_DEV_BYPASS` is absent.
- **Convex auth guard:** `HHB_DEV_BYPASS` is now honoured only when `CONVEX_CLOUD_URL` is localhost/127.0.0.1/[::1] across auth/admin/permissions/activity/receipt/date-learning paths; cloud deployments ignore the flag. The legacy bypass variables were removed from the current Convex deployment env and preflight verifies their absence via `convex env list --names-only`.
- **Billing guard:** the billing page disables upgrades gracefully when the Stripe price ID is unset instead of calling checkout with an empty price ID.
- **Nuxt config:** `devtools` is disabled in production builds.
- **Temporary test bypass:** Because Better Auth session tokens are not yet passed into Convex query auth, the current cloud backend temporarily uses `HHB_DEV_BYPASS=1` plus `HHB_DEV_BYPASS_ALLOW_CLOUD=1` (dev-user/dev-org) for app testing; onboarding is disabled in `app/app.vue`. Remove this once proper Better Auth query-token propagation is implemented.
- **Deployment:** pushed Convex functions to the current backend with `npx convex dev --once`; built with explicit current backend and bypass-disabled env; ran preflight successfully (including remote env and bundle checks); deployed Cloudflare Pages production.

### Deployment

| Component | Deployment |
|-----------|------------|
| Convex | Current data backend `https://marvelous-sparrow-497.convex.cloud` updated; functions ready |
| Cloudflare Pages | Production deployment `edefe844-e39f-407c-a81c-5cda441a4753`, branch `master`, source `cc6ef17`; verified live HTML uses the current Convex URL and contains no `pk_test_` marker |

Direct deployment was used; CI/CD was intentionally out of scope. Stripe Pro price ID is currently unset in the local build environment and will be needed before paid upgrades are launched; legacy Clerk fallback code remains in Convex but is not used for TallyDuo frontend auth.

### Verification

| Check | Result |
|-------|--------|
| `npm test` | 107 files / 1,607 tests passed |
| `npm run test:e2e` | 14 Playwright tests passed |
| `npm run lint` | 0 errors |
| `npx tsc --noEmit` | clean |
| `npx tsc --noEmit -p convex` | clean |
| `npm run docs:lint` | clean |
| `npm run build` | passed |
| `npm run deploy:preflight` | passed (environment and bundle scan) |
| Live deployment | `https://edefe844.tallyduo.pages.dev` / `https://tallyduo.com` uses `marvelous-sparrow-497.convex.cloud` |

---

## 22-December-2026 — Proper List presentation and list items

### Summary

Implemented, reviewed, committed, pushed and deployed the proper compact List presentation: dedicated list row components for all 15 widgets, registry default list sizes, shared expandable `DashboardListItem` shell, list-aware drag indexing, shared card/list view models, coarse-pointer sizing, a 320px touch fit check, updated tests/docs and production deployment hardening.

### Commit

| Commit | Message | Files | Lines |
|--------|---------|-------|-------|
| `f188ac5` | `feat(dashboard): add proper list rows and harden production deploy` | 51 | +2940/-430 |

### Key changes

- **List rows:** `DashboardListItem.vue` and `app/components/dashboard/list/*` replace full-width card copies with compact/medium/large rows (`4.5rem`, `6.25rem`, `9rem`), transient accessible expandable details, edit-mode/view-switch collapse and 44px coarse-pointer controls.
- **Drag/list geometry:** `hearthGridListIndexAtPoint` maps mixed-height row layout offsets (`offsetTop`/`offsetHeight`) to insertion indexes, and list placeholders carry the source widget's size class.
- **Shared view models:** `app/composables/dashboardWidgetViewModels.ts` supplies derivation for both card and list variants, including the shared top-three automatic goal limit, loading/error states and storage error handling.
- **Tests and deployment guard:** added list widget, expansion, error-state, drag-offset, placeholder-size, view-switch collapse, 15-row fixed-height fit and production preflight coverage. CI deploy-nuxt now passes public production build variables to `npm run build`, runs `npm run deploy:preflight`, and uses `wrangler pages deploy dist`; server secrets remain isolated to the deploy step.

### Review notes

The `/big-review` implementation and test coverage passes identified fixes that were applied (compact row fit, loading meta, narrow balance wording, list error guards and test strengthening). Security review required production deployment configuration verification; docs were redacted and production preflight/CI build environment wiring were added. Historical note: the Clerk/CI credential-provisioning follow-up from this entry was superseded by the 23-December-2026 direct Better Auth/current-Convex-backend deployment and preflight updates below.

### Deployment

| Component | Deployment |
|-----------|------------|
| Convex | Production schema and functions deployed |
| Cloudflare Pages | Production deployment `d60c1a64-eb33-47ea-8a58-0259f2b6d0b5`, branch `master`, source `f188ac5`; list bundle verified live |

Manual deployment used the existing local environment configuration; production credential verification remains a roadmap hardening follow-up. GitHub Actions CI still fails on the known missing deployment secret/pre-existing typecheck issues.

### Verification

| Check | Result |
|-------|--------|
| `npm test` | 105 files / 1,589 tests passed |
| `npm run test:e2e` | 14 Playwright tests passed |
| `npm run lint` | 0 errors |
| `npx tsc --noEmit` | clean |
| `npx tsc --noEmit -p convex` | clean |
| `npm run docs:lint` | clean |
| `npm run build` | passed |

---

## 21-December-2026 — Dashboard follow-up implementation and deployment

### Summary

Implemented, reviewed, committed, pushed and deployed the HearthGrid dashboard follow-up: cross-section Hybrid dragging, Widget library status filters/bulk actions/totals and segmented section controls, live announcements, persisted per-widget settings, save/reset toast with Undo, drag auto-scroll, coarse-pointer touch targets and deterministic Playwright E2E coverage.

### Commits

| Commit | Message | Files | Lines |
|--------|---------|-------|-------|
| `d4225a2` | `feat(dashboard): add hybrid drag, library controls and widget settings` | 44 | +5823/-247 |
| `63393d7` | `fix(convex): use record validator for dashboard widget settings` | 7 | +74/-62 |

### Key changes

- **Hybrid and library controls:** `DashboardHybridBoard.vue` coordinates cross-section drag across Grid/List sections with empty-section drop targets and cancellation via Escape, `pointercancel`, blur and hidden visibility. `DashboardWidgetLibrary.vue` adds All/Shown/Hidden scoped status filters, bulk Show all / Hide all with change counts and disabled states, section/pattern totals and accessible Grid/List segmented controls with `aria-pressed`.
- **Widget settings:** `DASHBOARD_LAYOUT_VERSION` bumped to `5` with optional persisted `widgetSettings` for `budget-goal` and `top-categories`, strict runtime validation, tolerant legacy read normalisation, reset clearing and `DashboardWidgetSettingsModal.vue`. Convex schema and save arguments use a string-keyed record validator (object validators reject hyphenated keys) plus `serializeDashboardWidgetSettings`; strict allow-list validation remains in the handler.
- **Feedback and accessibility:** polite live-region announcements (inside the Widget library modal while open) for visibility, section moves, bulk actions, settings updates, save/reset and undo. Save/reset toasts include Undo through persistence with auto-dismiss, duplicate-action guards and sanitised errors. `Modal.vue` supports mounted-open focus/Escape/scroll-lock initialisation and restores focus on unmount without clearing another modal's scroll lock.
- **Polish and tests:** drag auto-scroll uses a pure delta helper plus rAF scroller with preview refresh on scroll; coarse-pointer targets meet 44px including the modal close button; deterministic Playwright Vite harness and `e2e/dashboard.spec.ts` cover Grid/Hybrid drag, empty-section drop, cancellation, library controls, settings modal and auto-scroll.

### Review

The `/big-review` implementation, security and test coverage reviews all passed after remediation. Re-reviews found and certified fixes for a Modal mounted-open regression, announcement token race, error allow-list coverage, inner-grid gap fallback, empty-frame gap fallback and final Modal scroll-lock scoping. Records are in `docs/2-development/supporting-docs/reviews/README.md`.

### Deployment

| Component | Deployment |
|-----------|------------|
| Convex | Schema and functions deployed to the project deployments |
| Cloudflare Pages | Production frontend deployment updated for the dashboard follow-up |

Production deployment configuration verification was required before treating the follow-up release as production-hardened. Historical note: this was superseded by the 23-December-2026 direct deployment (Better Auth, current Convex backend, preflight and bundle guard); CI/CD hardening remains out of scope. CI typecheck failures remain pre-existing and unrelated to this change.

### Verification

| Check | Result |
|-------|--------|
| `npm test` | 104 files / 1,570 tests passed |
| `npm run test:e2e` | 10 Playwright tests passed |
| `npm run lint` | 0 errors |
| `npx tsc --noEmit` | clean |
| `npx tsc --noEmit -p convex` | clean |
| `npm run docs:lint` | clean |
| `npm run build` | passed |
| `npx vue-tsc --noEmit` | only pre-existing unrelated errors, unchanged |
| Convex deploy | succeeded after record-validator fix |
| Cloudflare Pages | production deployment live at `tallyduo.com` |

Reference: `docs/hearthgrid.md`.

---

## 20-December-2026 — Resend failure handling

### Summary

Centralised Resend API calls in a shared helper that treats non-2xx responses as failures, retries only transient errors, and logs structured failure details without leaking secrets. Auth emails no longer fail silently.

### Changes

- Added `convex/lib/resend.ts` — shared `sendResendEmail()` helper with structured `ResendSendResult`, one retry for `429`/`5xx`/network/timeout errors, no retry for `400`/`401`/`403`/`422`, and a 10-second request timeout.
- Provider error messages are sanitised: email addresses are redacted and messages are truncated to 200 characters before logging.
- Updated `convex/authAuth.ts` — all four auth email paths use the shared helper:
  - `signUp`: logs verification-email failures but still returns the created account.
  - `sendVerificationCode`: throws `Could not send verification email. Please try again.` on failure.
  - `requestPasswordReset`: logs failures and still returns `{ success: true }` to prevent account enumeration.
  - `resetPassword`: completes the password change and logs password-changed notification failures only.
  - `requestExportCode`: logs failures and throws `Could not send export verification code. Please try again.`
- Updated `convex/functions/email.ts` — `sendEmail()` delegates to the shared helper and preserves existing error messages for callers.
- Added `logResendFailure()` — logs `[email] Resend send failed` with flow, status, provider error name/message, `retryable`, optional `userId`, and masked recipient email. Never logs API keys, tokens, reset links, or full HTML.

### Verification

| Check | Result |
|-------|--------|
| `npx vitest run __tests__/convex/resend.test.ts __tests__/convex/auth-email.test.ts __tests__/convex/email.test.ts __tests__/convex/export-verification.test.ts` | 4 files / 73 tests passed |
| `npx vitest run --reporter=dot` | 90 files / 1,379 tests passed |
| `npm run lint` | 0 problems |
| `npx tsc --noEmit -p convex` | clean |
| `npm run docs:lint` | clean |
| Resend manual check | Test send to `delivered@resend.dev` returned `200 OK`; invalid recipient `not-an-email` returned the expected `422` validation error |

Reference: `docs/3-reference/tech-specs/backend/email-notifications.md` §10.

---

## 17-December-2026 — UI standardisation and Icon component migration

### Summary

Standardised the UI across the app (layout, headers, buttons, design tokens, icons) and replaced emoji/HTML-entity glyphs with a shared local inline-SVG `Icon` component (Lucide-style paths, no external icon font dependency). Sidebar: the households dropdown is now separated from the nav by a divider, and the collapse toggle moved to the bottom-right above the settings divider.

### Commits

| Commit | Message | Files | Lines |
|--------|---------|-------|-------|
| `ac31a75` | `feat(ui): standardise layout, buttons, tokens, and icons` | 11 | +332/-412 |
| `2b6b350` | `fix(ci): allow Icon.vue in eslint overrides and update billing title test selector` | 2 | +8/-2 |
| `de2aa25` | `refactor(ui): migrate components and auth pages to shared Icon component` | 18 | +122/-92 |
| `2314613` | `fix(ui): centre collapsed sidebar, refine switcher and brand` | 6 | +61/-17 |

### Changes

- Added `app/components/Icon.vue` — local inline-SVG Lucide-style path set (~55 icons), `currentColor`-driven, `data-icon` attribute for tests; ESLint overrides allow `vue/multi-word-component-names` and `vue/no-v-html` for this static component only.
- Sidebar: households dropdown separated with a divider; collapse toggle moved to the bottom-right above the settings divider.
- Layout: global `.hhb-page`, `.hhb-page-header` and `.hhb-page-header__nav` patterns in `app/assets/css/base.css`; removed per-page redefinitions.
- Buttons: `--hhb-btn--secondary` standardised to neutral; added `--hhb-btn--danger-outline`; removed scoped `.hhb-btn` redefinitions in billing/settings; token-driven danger hover.
- Tokens: added `--hhb-radius-md`, `--hhb-radius-xl`, `--hhb-color-bg-hover`, `--hhb-color-error-dark`; fixed `--hhb-space-12`; replaced hardcoded colours with tokens.
- Icons: migrated emoji/HTML entities across shell, pages, 13 components and 3 auth pages; restructured reset-password checks to structured objects; fixed CategoryPicker button modifier classes.
- Follow-up (`2314613`): centred collapsed sidebar icons (zeroed flex gap), hid household switcher text when collapsed, raised switcher/dropdown contrast with primary borders and shadow, loaded Space Grotesk for the brand wordmark and added a custom brand mark icon.

### Verification

| Check | Result |
|-------|--------|
| `npm run lint` | 0 problems |
| `npm test` | 1,328 passed (82 files) |
| `npx vue-tsc --noEmit` | 30 pre-existing errors, unchanged from baseline |
| Deployment | Convex functions pushed to live deployment; Cloudflare Pages production (commit `de2aa25`) |

---

## 13-December-2026 — Test suite repair, D14 removal, domain standardisation

### Summary

Repaired 196 pre-existing test failures across 7 test files, removed 1,917 lines of dead integration code (D14), and standardised the project domain from the `happyhousebills.com` codename to `tallyduo.com`. Full test suite now passes clean: 1,156 tests, 0 failures.

### Commits

| Commit | Message | Files | Lines |
|--------|---------|-------|-------|
| `6974db1` | `fix: align Convex test mocks with orgId=userId auth model` | 4 | +95/-86 |
| `b14a50f` | `fix: align d11-advanced-features, analytics-functions, dateLearning test mocks with orgId=userId auth model` | 3 | +89/-89 |
| `092dd38` | `refactor: remove D14 Advanced Integrations dead code` | 16 | +55/-1917 |
| `b16b048` | `fix: resolve remaining 8 test failures (mock fixes + dark mode + deploy config)` | 5 | +28/-22 |
| `70ae9fa` | `fix: standardise domain to tallyduo.com (replaces happyhousebills.com)` | 7 | +25/-25 |

### 1. Test mock alignment — `orgId = userId` auth model (183 failures fixed)

The `requireAuthenticatedOrg` function in `convex/auth.ts` was refactored to derive `orgId` from the authenticated user's id (one household per user), replacing the older model that read `org_id` from the Clerk JWT claim. Test mocks across 7 files still asserted the stale model.

**Files fixed:**

| File | Tests | Failures fixed | Root cause |
|------|-------|---------------|------------|
| `__tests__/convex/orgs.test.ts` | 32 | 32 | Missing `v.null` in the `convex/values` mock (all failed at import); missing `.filter()` chain on two "org not found" mocks |
| `__tests__/convex/notifications.test.ts` | 39 | 25 | Org-scope mock values used `"org_1"` instead of `"user_1"` (the user's id) |
| `__tests__/convex/settlements.test.ts` | 25 | 17 | Org-scope staleness + 2 stale `requireAuthenticatedOrg` tests asserting the old throw behaviour |
| `__tests__/convex/expenses.test.ts` | 110 | 36 | Org-scope staleness + 2 stale `requireAuthenticatedOrg` tests |
| `__tests__/convex/d11-advanced-features.test.ts` | 64 | 37 | Org-scope staleness (same pattern) |
| `__tests__/convex/analytics-functions.test.ts` | 47 | 36 | Org-scope staleness (same pattern) |
| `__tests__/convex/dateLearning.test.ts` | 8 | 5 | Org-scope staleness (same pattern) |

**Fix pattern:** Replaced org-scoped mock values (`"org_1"` → `"user_1"`) so the `memberships` `by_org_user` lookup resolves. Rewrote stale `requireAuthenticatedOrg` tests: empty subject now throws `"Unauthenticated"` (not `"Unauthenticated or no organisation"`); missing `org_id` now resolves `{ userId, orgId }` instead of throwing. Added `v.null` to the `convex/values` mock. Added `.filter()` chain to the two "org not found" mocks where the source falls back to `.filter()` when `by_slug` misses. Fixed a date-stale `checkBudget` test that used a hardcoded `2026-11-15` expense date outside the current month; now uses a dynamic current-month date.

### 2. D14 Advanced Integrations — dead code removal (1,917 lines removed)

**Product decision:** Happy House Bills does not integrate with banking systems, accounting apps, travel apps, or third-party payment systems (other than Stripe for subscriptions).

The D14 module was scaffolded but never functional:

- **Mock-only adapters** — `bank_api.ts`, `accounting_api.ts`, `travel_api.ts` returned hardcoded test data via `setTimeout`; no real Plaid/Yodlee/QuickBooks/Xero/Skyscanner API calls
- **Unregistered permissions** — `integration:read/create/update/delete` missing from `ROLE_PERMISSIONS` in `shared_constants.ts`; every `checkPermission` call returned `false`, making the module non-functional even for org admins
- **Orphaned frontend** — `IntegrationDashboard.vue` (236 lines) was never imported or mounted on any page
- **Stub composable** — `useIntegrations.ts` returned empty arrays (`return [] as Integration[]`); used a frontend HTTP client pattern calling non-existent routes instead of Convex composables
- **Test coverage masked the bug** — `integrations.test.ts` (8 tests) mocked `checkPermission` entirely, so it never exercised the real permission gate

**Files removed (9):**

| File | Lines | Role |
|------|-------|------|
| `convex/functions/integrations.ts` | 339 | Integration CRUD + sync logs + webhooks |
| `convex/functions/bank_api.ts` | 222 | Mock Plaid/Yodlee adapter |
| `convex/functions/accounting_api.ts` | 186 | Mock QuickBooks/Xero/Wave adapter |
| `convex/functions/travel_api.ts` | 196 | Mock Skyscanner/Expedia/Travelport adapter |
| `convex/functions/api_gateway.ts` | 140 | Generic HTTP client (only used by integrations) |
| `app/utils/api-gateway.ts` | 110 | Frontend HTTP client (only used by useIntegrations) |
| `app/composables/useIntegrations.ts` | 149 | Stub composable returning empty arrays |
| `app/components/IntegrationDashboard.vue` | 236 | Orphaned UI, never mounted |
| `__tests__/convex/integrations.test.ts` | — | 8 tests that mocked away the broken permission gate |

**Schema tables removed (3):** `integrations`, `integrationSyncLogs`, `webhooks` from `convex/schema.ts`

**Documentation updated:**
- D14 spec moved from `docs/2-development/04-implemented/` to `docs/4-archive/d14-advanced-integrations.md` with supersession notice
- Integration spec moved from `docs/specs/integrations/` to `docs/4-archive/integration-spec.md` with supersession notice
- `docs/2-development/README.md` priority table: D14 marked as `04-archive` (superseded)
- `docs/2-development/roadmap.md`: D14 table entry marked superseded
- `docs/3-reference/spec-gaps.md`: INT-Q1/Q2/Q3 path references updated to archive
- `docs/2-development/supporting-docs/reviews/README.md`: D14 review entries marked superseded
- `docs/USER_FLOW_INVENTORY.md` §5: removed 12 dead flows added in error; restored "none" with D14 removal note

**Features retained as standalone modules (not affected by removal):**

| Feature | Module | External dependency |
|---------|--------|-------------------|
| OCR | `ocr.ts` + `ocrOpenRouter.ts` | OpenRouter (Gemini Vision) |
| Storage | Convex `ctx.storage` (R2) | Convex built-in |
| Email | `email.ts` | Resend |
| Analytics | `analytics.ts` | None (internal Convex queries only) |
| Subscriptions | `subscriptions.ts` | Stripe (HMAC-verified webhook) |

### 3. Remaining 8 test failures — mock fixes, dark mode, deploy config (8 failures fixed)

| File | Failures | Root cause | Fix |
|------|----------|------------|-----|
| `useSettlements.test.ts` | 7 | Composable calls `api.settleUpReminders.getReminder/createReminder/deleteReminder` but the `api` mock only provided `api.functions.settlements.*` | Added `settleUpReminders` namespace to the mock |
| `d9-mobile-compat.test.ts` | 3 | `.hhb-btn` 44px rules are in `base.css` (media query), not `tokens.css`; `.HhbButton` CSS class doesn't exist | Test now reads `base.css` for `.hhb-btn` rules; removed `.HhbButton` test |
| `d9-mobile-compat.test.ts` | 1 | Implementation uses `:root[data-theme="dark"]` (manual toggle) but test expects `@media (prefers-color-scheme: dark)` | Added `@media (prefers-color-scheme: dark)` media query to `tokens.css` with `:root:not([data-theme="light"])` guard |
| `wrangler-config.test.ts` | 2 | Test expected `"public"` and `"cloudflare-module"` but config uses `"dist"` and `"cloudflare-pages"` (correct current values) | Updated test expectations |
| `uploadReceipt.test.ts` | 1 | ST-012 expected HEIC to be stored; server rejects it (frontend Canvas API is the sole conversion layer) | Updated test to assert server-side HEIC rejection |

### 4. Domain standardisation — `happyhousebills.com` → `tallyduo.com`

The app brand and domain is TallyDuo / `tallyduo.com`. `happyhousebills.com` was a project codename and should no longer be used.

**Code updated:**

| File | Occurrences | Change |
|------|-------------|--------|
| `convex/functions/email.ts` | 7 | `app.happyhousebills.com` → `app.tallyduo.com` |
| `convex/functions/retention.ts` | 1 | `app.happyhousebills.com` → `app.tallyduo.com` |
| `convex/budgets.ts` | 1 | `admin@happyhousebills.com` → `admin@tallyduo.com` |
| `__tests__/convex/email.test.ts` | 7 | All `happyhousebills.com` → `tallyduo.com` |

**Docs updated (active reference only):**

| File | Change |
|------|--------|
| `docs/3-reference/domains/08-notifications/email-notifications.md` | Domain references updated |
| `docs/3-reference/domains/10-deployment/deployment.md` | Health-check URLs updated |
| `docs/3-reference/tech-specs/backend/email-notifications.md` | From address, deep links, env var examples updated |

Historical review reports in `docs/2-development/supporting-docs/reviews/` were left unchanged (immutable records).

### 5. HEIC upload architecture — decision record

**Decision:** The server (`uploadReceipt.ts`) rejects HEIC at the `ALLOWED_TYPES` check. The frontend Canvas API (`imageUtils.ts` / `useGoogleOCR.ts`) is the sole conversion layer.

**Rationale:** HEIC decoding relies on the browser's native image decoder via `createImageBitmap()`. Not all browsers decode HEIC (only WebKit-based browsers do). Relying on browser-native decoding is fragile — browser technology changes, and users may use non-WebKit browsers. The server-side rejection ensures that if the browser cannot decode HEIC, the upload fails gracefully rather than storing raw HEIC with unstripped EXIF metadata.

**Flow:**

```
iPhone camera → HEIC file
  → buildFramesForFile: createImageBitmap + canvas → JPEG (EXIF stripped)
    → uploadFrames: stores JPEG in R2
    → ocrOpenRouter.processReceipt: validateAndCleanImage (EXIF stripped again) → fetch to OpenRouter API
      → Gemini Vision receives: clean JPEG data URL only
```

The LLM (OpenRouter/Gemini) never receives HEIC or EXIF metadata. Two layers of EXIF stripping: canvas roundtrip (frontend) + `stripExifJpeg` (backend, defence in depth).

### Verification

| Check | Result |
|-------|--------|
| `npx vitest run` | 1,156 passed (1,156), 74/74 files, exit 0 |
| `npm run lint` | 0 errors |
| `npm run docs:lint` | 0 errors |
| `npx tsx docs/scripts/docs-audit.ts` | 0 errors (83 pre-existing warnings on unrelated docs) |
| Implementation code modified | `convex/schema.ts` (table removal), `convex/functions/email.ts` + `retention.ts` (domain), `convex/budgets.ts` (domain), `app/assets/css/tokens.css` (dark mode media query) |
| Working tree | Clean (all committed and pushed) |