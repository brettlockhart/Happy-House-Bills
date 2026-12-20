---
description: Maintenance log for cross-cutting fixes, dead code removal, and standardisation work
status: Active
created: 13-December-2026
updated: 20-December-2026
tags: [maintenance, test-fixes, dead-code-removal, standardisation]
---

# Maintenance Log

Records cross-cutting maintenance work that does not belong to a single implementation slice.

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