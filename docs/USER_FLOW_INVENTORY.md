# User Flow Inventory

All user flows across three roles: **platform admin**, **user admin** (household admin), and **regular user** (member/viewer).

## Role Model

| Layer | Where defined | Gating mechanism | Flag/Value |
|---|---|---|---|
| Platform Admin | `authUsers.isAdmin` | `requireAdmin()` in `convex/admin.ts` | `isAdmin: boolean` |
| User Admin (household admin) | `memberships.role` | `assertOrgAdminAccess()` + `checkPermission(role, ...)` | `ROLES.ADMIN = "admin"` |
| Regular User | `memberships.role` | `assertOrgWriteAccess()` + role permission checks | `ROLES.MEMBER = "member"` / `ROLES.VIEWER = "viewer"` |

Subscription roles (`free` | `paying` | `admin`) on `memberships.subscriptionRole` gate paid features via `useFeatureGate`.

Permission matrix (`shared_constants.ts ROLE_PERMISSIONS`):
- **admin**: expense create/read/approve/reject, budget CRUD, category manage, settlement create/read, team manage, invite create, audit read
- **member**: expense create/read/reject, budget CRUD, category manage, settlement create/read
- **viewer**: expense read only

---

## 1. Auth Flows (all roles)

- [x] **1.1 Sign up** — unauth → new user | `AuthForm.vue` (mode "signup") | Email/password, strength check, session creation, sends verification email
- [x] **1.2 Sign in** — unauth → user | `AuthForm.vue` (mode "signin") | Account lock check, password verify, attempt tracking, session creation
- [x] **1.3 Sign out** — any signed-in | `useAuth.signOut()` | Deletes session
- [x] **1.4 Email verification (code)** — any signed-in | `AuthForm.vue`, `settings.vue` resend | Request/resend verification code
- [x] **1.5 Email verification (link)** — any signed-in | `verify-email.vue` (token from URL) | Validates token, marks email verified
- [x] **1.6 Forgot password** — unauth | `AuthForm.vue` "Forgot password?" | Rate-limited (3/hr), locked-account blocks, sends reset link
- [x] **1.7 Reset password (link)** — unauth | `reset-password.vue` (token from URL) | Strength check, invalidates all sessions, new session
- [x] **1.8 Change password (authed)** — any signed-in | `settings.vue` "Password" section | Verify current password, strength check, invalidates all sessions, new session token stored
- [x] **1.9 Session fetch** — any signed-in | `useAuth` (reads localStorage) | Validates session token
- [x] **1.10 Export data (SEC-009)** — any signed-in | `settings.vue` "Export Data" | 6-digit code, hashed server-side, 15-min unlock, server-gated
- [x] **1.11 Account lockout** — implicit during sign-in | — | 10 failed attempts → 15-min lock
- [x] **1.12 Password strength check** — unauth (client-side) | `AuthForm.vue`, `reset-password.vue` | Real-time scoring UI

---

## 2. Platform Admin Flows

Entry point: `app/pages/internal/admin.vue`. Gated by `requireAdmin(ctx, sessionToken)`.

- [x] **2.1 View platform stats** — admin.vue "Stats" | Total users, verified, admins, active sessions
- [x] **2.2 List users** — admin.vue Users table | Email, name, verified, 2FA, status, created
- [x] **2.3 Verify user's email** — admin.vue "Verify" button | Force-marks email verified
- [x] **2.4 Toggle platform admin** — admin.vue "Make/Remove Admin" | Promotes/demotes `isAdmin`; last-admin protection
- [x] **2.5 Disable user** — admin.vue "Disable" (ConfirmDialog) | Sets status `disabled`, revokes sessions
- [x] **2.6 Re-enable user** — admin.vue "Re-enable" | Clears disabled state
- [x] **2.7 Archive user** — admin.vue "Archive" (ConfirmDialog) | Soft archive, revokes sessions
- [x] **2.8 Purge user (permanent)** — admin.vue "Purge" (type "PURGE") | Hard delete: sessions, codes, tokens, user doc
- [x] **2.9 Delete user** — admin.vue "Delete" (ConfirmDialog) | Hard delete via `admin.deleteUser`; last-admin protection
- [x] **2.10 Revoke session** — admin.vue Sessions table | Deletes session by id
- [x] **2.11 View user sessions** — admin.vue "Sessions" button | Filtered session list with token preview + expiry
- [x] **2.12 View security events** — admin.vue "Security Activity" | Event log (reset_request, password_changed, rate_limited, blocked_*)
- [x] **2.13 View security stats** — admin.vue stats row | Total/recent events, reset requests, blocks
- [x] **2.14 View OCR quota usage** — admin.vue "OCR Quota" table | Per-user monthly scans, overrides, near-limit flag
- [x] **2.15 Grant OCR quota increase** — admin.vue "Grant more" | Adds `ocrQuotaOverrides.additionalScans`
- [x] **2.16 View OCR abuse alerts** — admin.vue "OCR Abuse Alerts" table | Users over abuse threshold with scan count
- [x] **2.17 List invitations** — admin.vue "Invitations" table | All invites with status, attempted email, expiry
- [x] **2.18 Cancel invitation** — admin.vue "Cancel" (ConfirmDialog) | Marks invite `cancelled`
- [x] **2.19 Update auth settings** — admin.vue "Auth Settings" form | Password policy: min length, required char classes, score, lock time
- [x] **2.20 Update subscription status** — admin.vue "Subscription" dialog | Set user subscription status/endsAt

---

## 3. User Admin (Household Admin) Flows

Gated by `ROLES.ADMIN` on `memberships.role` and `assertOrgAdminAccess()`.

### 3a. Onboarding & household creation

- [x] **3.1 Onboard new household** — `onboard.vue` (2-step wizard) | Pick household type, name, currency → create org as admin
- [x] **3.2 Invite partner from onboarding** — `onboard.vue` step 2 | Email send via `orgs.invite`
- [x] **3.3 Sign out during onboarding** — `onboard.vue` "Sign Out" |

### 3b. Partner / team management

- [x] **3.4 Invite partner** — `partner.vue` empty state | Sends invite email
- [x] **3.5 Resend invite** — `partner.vue` pending state |
- [x] **3.6 Set default split** — `partner.vue` SplitPie | Drag to set %; save
- [x] **3.7 Per-category split** — `partner.vue` per-category split editor | `orgs.updateCategorySplits`, per-category sliders with save

### 3c. Household settings

- [x] **3.8 Rename household** — `settings.vue` "Household" | `orgs.renameOrg` (requires admin)
- [x] **3.9 Set base currency** — `settings.vue` "Currency" | `orgs.updateBaseCurrency` (requires admin)
- [x] **3.10 Set approval threshold** — `settings.vue` "Approval Rules" | Auto-approve under amount
- [x] **3.11 Set approval timeout** — `settings.vue` "Approval Rules" | Auto-approve pending after N days

### 3d. Team management

- [x] **3.12 List members** — `useTeams`/`useMembers` | Used by index.vue, settings.vue, partner.vue
- [x] **3.13 Update member role** — `partner.vue` Team Members section | `teams.updateMemberRole` (requires `team:manage`); role picker on member row
- [x] **3.14 Remove member** — `partner.vue` Team Members section | `teams.removeMember` (requires `team:manage`); Remove button with ConfirmDialog
- [x] **3.15 Create team invite** — `partner.vue` invite form | `teams.createInvite` with role selector; displays invite link
- [x] **3.16 Accept team invite** — `invite.vue` (token from URL) | Falls back to `teams.acceptTeamInvite` when `orgs.acceptInvite` fails
- [x] **3.17 View audit logs** — `settings.vue` Audit Log section | `teams.listAuditLogs` (requires `audit:read`, admin-only)

### 3e. Ownership & account

- [x] **3.18 Transfer household ownership** — `settings.vue` Transfer Ownership section | `orgs.transferOwnership` (SEC-017 rate-limited); member selector + transfer type + ConfirmDialog
- [x] **3.19 Delete account (household)** — `settings.vue` "Danger Zone" | Type "delete my account"; GDPR export-before-purge; 90-day retention

### 3f. Category management

- [x] **3.20 Manage categories** — `CategoryManager.vue` | Create/edit/delete categories (requires `category:manage`)

---

## 4. Regular User Flows (member / viewer)

`assertOrgWriteAccess()` allows admin+member; viewer is read-only.

> Status markers: `[x]` surfaced · `[!]` backend exists but UI not wired · `[~]` blocked on missing backend field/mutation · `[?]` per-device placeholder pending product decision (see `spec-gaps.md` §6) · `[ ]` not started.

### 4a. Dashboard

- [x] **4.1 View household name/balance** — `index.vue` header | `orgs.getOrgDetails`, `expenses.balance`
- [x] **4.2 Add expense** — `index.vue` "Add Expense" → `AddExpenseModal` | Amount/date/category/store/notes/split/receipt/line items
- [x] **4.3 Edit expense** — `EntryList` "Edit" → `AddExpenseModal` | Update fields
- [x] **4.4 Delete expense** — `AddExpenseModal` delete | Soft delete
- [x] **4.5 Settle up** — `index.vue` "Settle Up" → `SettleUpModal` | Record settlement from→to
- [x] **4.6 AI receipt review** — `index.vue` `AIReviewModal` | Apply upgrade or dismiss
- [x] **4.7 Email verification nag** — `index.vue` verify banner | Resend
- [x] **4.8 Notification preferences** — `index.vue` `NotificationPreferencesModal` | Toggles for expense/settlement/invite/quiet hours

### 4b. Expense approval (permission-gated)

- [x] **4.9 View pending expenses** — `index.vue` "Pending Approvals" banner (count from `usePendingExpenses`) + `EntryList` "Pending" filter
- [x] **4.10 Approve expense** — `EntryList` approve button (✓) | `usePendingExpenses().approveExpense` → `expenses.approve`; renders only for pending expenses not entered by the caller (matches backend `enteredBy === userId` guard)
- [x] **4.11 Reject expense** — `EntryList` reject button (✗) | `usePendingExpenses().rejectExpense` → `expenses.reject`; same render guard as approve. Backend accepts an optional `rejectReason` not yet surfaced in the UI
- [x] **4.12 Auto-approve pending (cron)** — backend | Based on threshold/timeout

### 4c. Settlements

- [x] **4.13 List settlements** — `useSettlements` |
- [x] **4.14 Confirm settlement** — `EntryList` confirm button (✓) | `useSettlements().confirmSettlement` → `settlements.confirm`; renders only for the settlement recipient (`!isMine` while `isMine` checks `fromUser`) when pending (matches backend `toUser !== userId` guard)
- [x] **4.15 Cancel settlement** — `EntryList` cancel button (✗) | `useSettlements().cancelSettlement` → `settlements.cancel`; renders for both sender (`isMine`) and recipient (`!isMine`) while pending; settled settlements cannot be cancelled (backend throws)
- [x] **4.16 Settle-up reminders** — `useSettlements.reminder` | Create/delete reminder

### 4d. Analytics

- [x] **4.17 View spending summary** — `analytics.vue` | Period toggle (week/month/quarter/year)
- [x] **4.18 View forecast** — `analytics.vue` | `predictions.forecast`
- [x] **4.19 View insights** — `analytics.vue` (`InsightsPanel`) |
- [x] **4.20 View price trends** — `analytics.vue` | Sparklines, % change, range
- [x] **4.21 Group spending by role** — `AnalyticsDashboard.vue` "Group Spending by Role" section | `analytics.groupSpendingByRole`, `shareEfficiency`, `memberBalances`; paid-subscription gate surfaced with an upsell message

### 4e. Receipts & OCR

- [x] **4.22 Upload receipt** — `ReceiptUploader.vue` (in AddExpenseModal) | Upload image, trigger OCR
- [x] **4.23 View receipt** — `ReceiptViewer.vue` | Fetch signed URLs
- [x] **4.24 Duplicate detection** — backend during create | PHash/fingerprint compare
- [x] **4.25 Batch import (Splitwise)** — `settings.vue` → `ImportModal` | CSV parse, preview, batch import with provenance

### 4f. Reports

- [x] **4.26 List reports** — `ReportHistoryList.vue` |
- [x] **4.27 Create report** — `ReportBuilderModal.vue` | Monthly summary / category breakdown / settlement history / budget variance / custom
- [x] **4.28 Schedule report** — `ReportBuilderModal.vue` | Daily 6 AM default
- [x] **4.29 Delete report** — `ReportHistoryList.vue` |
- [x] **4.30 Download report** — `ReportHistoryList.vue` | Get download URL

### 4g. Goals

- [x] **4.31 List goals** — `GoalsDashboard.vue` |
- [x] **4.32 Create goal** — `GoalsDashboard.vue` (templates) | Emergency Fund, Vacation, Debt Freedom, Monthly Budget…
- [x] **4.33 Update goal** — `GoalCard.vue` |
- [x] **4.34 Delete goal** — `GoalCard.vue` |
- [x] **4.35 Goal progress / variance alerts** — backend | Auto progress update, variance check, alert send

### 4h. Notifications

- [x] **4.36 List notifications** — `NotificationBell.vue` |
- [x] **4.37 Unread count** — `NotificationBell.vue` badge |
- [x] **4.38 Mark notification read** — `NotificationBell.vue` |
- [x] **4.39 Mark all read** — `NotificationBell.vue` |
- [x] **4.40 Notification cleanup (cron)** — backend |

### 4i. Household switching

- [x] **4.41 Switch household** — `HouseholdSwitcher.vue` dropdown | Sets localStorage, reloads
- [x] **4.42 Create new household** — `HouseholdSwitcher.vue` "Create new" | Name/type/description form

### 4j. Invite acceptance

- [x] **4.43 Accept household invite** — `invite.vue` (token from URL) | Validates token, adds membership

### 4k. Settings (misc)

- [x] **4.44 Set date format** — `settings.vue` (`useDateFormat`) | Per-membership preference synced via `orgs.getMyMembershipPreferences` / `orgs.updateMyMembershipPreferences`; `useDateFormat` initialises from the active membership's value with localStorage as pre-load fallback; `setFormat` persists to the backend. Resolves `INV-Q2`. Implemented in slice D30.
- [x] **4.45 Set default split** — `settings.vue` "Preferences" | Slider initialised from `orgs.getSplitSettings`; save button calls `orgs.updateSplit` (requires admin), with error/success states. `partner.vue` SplitPie also uses the same backend mutation.
- [x] **4.46 Auto-categorise toggle** — `settings.vue` | Per-membership preference wired to `orgs.updateMyMembershipPreferences`; initialised from the active membership's value with localStorage fallback; loading/error states. Resolves `INV-Q3`. Implemented in slice D30.
- [x] **4.47 Storage meter (revised)** — `settings.vue` | Replaced the original time-based retention concept with a storage-quota model in slice D31. See §4m below.

### 4l. Feature gate / usage limits

- [x] **4.48 View role/limits** — `RoleProtectedButton.vue` | Shows free/paying/admin + expense/OCR caps

### 4m. Receipt storage management (slice D31 — `04-implemented`)

- [x] **4.47 (revised) Storage meter** — `settings.vue` | Shows household storage usage (used/quota/percent); at 80% amber, at 100% "Upgrade or free up space". `getStorageUsage` query (org-scoped via `requireAuthenticatedOrgFor`).
- [x] **4.49 Download receipt (individual)** — `ReceiptViewer.vue` | "Download" button; fetches signed URL → blob → `a.download`; any member who can view can download.
- [x] **4.51 Bulk download all receipts** — `settings.vue` | "Download all" fetches all signed URLs via `downloadAllReceiptUrls` (org-scoped); GDPR Art 20 data portability.
- [x] **4.52 Delete receipt image from storage** — `orgs.ts` `deleteReceiptFromStorage` | Admin-gated (`assertOrgAdminAccess`); deletes R2 object inline (`ctx.storage.delete`); clears `receiptImageId`; expense *data* persists; `receiptUploads.deletingAt` set as audit trail.
- [!] **4.53 Upgrade storage** — `settings.vue` | At 100% shows "Upgrade your plan" as static text — **no button, no composable, no Stripe API call**. The `subscriptions.ts` `createCheckout` mutation exists but is not wired from the frontend. See §5a.
- [x] **4.54 Storage warning email** — `email.ts` `renderStorageWarningEmail` + `retention.ts` `scheduleStorageWarning` daily cron | At 80%/95% quota, email admin; respects D22 prefs; no auto-purge.

---

## 5. Built (backend) / Not Surfaced in UI

Flows with complete backend implementations but no wired UI, or per-device placeholders pending a product decision:

### 5a. Stripe subscription management

The backend (`convex/functions/subscriptions.ts`) implements the full Stripe integration — checkout session creation, subscription status retrieval, customer portal URL, webhook handling (HMAC-verified), cancellation, and renewal reminders. None of these are called from the app frontend. The "upgrade your plan" text in `settings.vue:747` is static prose with no button, no composable, and no API call.

- [!] **5.1 Create checkout session** — `subscriptions.ts` `createCheckout` | Creates a Stripe Checkout Session for subscription upgrade. Zero app/ references.
- [!] **5.2 Get subscription status** — `subscriptions.ts` `getStatus` | Returns Stripe subscription state (status, plan, current period). Zero app/ references.
- [!] **5.3 Get customer portal URL** — `subscriptions.ts` `getPortalUrl` | Returns a Stripe Customer Portal URL for self-service management. Zero app/ references.
- [!] **5.4 Cancel subscription** — `subscriptions.ts` `cancel` | Cancels the Stripe subscription. Zero app/ references.

> **Note:** The webhook handler (`subscriptions.ts` `webhook`, `internalMutation`) is wired via the Convex HTTP router and works — Stripe events are processed. The gap is the **user-facing management UI**: there is no upgrade button, no billing page, no portal link. Flow 4.53 ("Upgrade storage") in section 4m says it "flows through existing Stripe checkout (D26 `subscriptions.ts`)" but this is inaccurate — the text is static and no checkout session is ever created from the frontend. The flow should be marked `[!]` until a billing/upgrade UI is built.

### 5b. Operational monitoring

- [!] **5.5 Circuit breaker status** — `convex/functions/monitoring.ts` `circuitBreakerStatus` | Returns circuit states (closed/open/half-open). Stub — returns `circuits: []`. Zero app/ references (the `usePerformance` composable returns hardcoded values with a "would call Convex monitoring queries" comment).
- [!] **5.6 Slow query log** — `monitoring.ts` `slowQueryLog` | Returns queries exceeding a threshold. Stub — returns `queries: []`. Zero app/ references.
- [!] **5.7 Performance metrics** — `monitoring.ts` `performanceMetrics` | Returns avg query time, cache hit rate, error rate. Stub — returns zeros. Zero app/ references.
- [!] **5.8 Benchmark** — `convex/functions/performance.ts` `benchmark` | Measures query execution time and index usage against the `expenses` table. Working query, but zero app/ references.
- [!] **5.9 Health check** — `performance.ts` `healthCheck` | Verifies analytics system is operational (index accessibility + expense count). Working query, wired to `convex/http.ts` `/health` endpoint. Not surfaced in the app UI.

> **Note:** The monitoring queries in `monitoring.ts` are stubs that return empty arrays or zeros — they don't actually measure anything. The `performance.ts` queries are real but are developer/ops tooling, not user-facing features. The `usePerformance` composable in `app/composables/` is also a stub (hardcoded values, no Convex API calls). These would need real implementations and an admin/ops dashboard to be surfaced.

### 5c. Removed dead code

The D14 Advanced Integrations module (`convex/functions/integrations.ts`, `bank_api.ts`, `accounting_api.ts`, `travel_api.ts`, `api_gateway.ts`, and orphaned frontend components) was removed as dead code: bank/accounting/travel/payment integrations were dropped per product decision, and OCR/storage/email/analytics/Stripe are implemented as standalone modules without the integrations layer. The D14 spec has been archived to `docs/4-archive/`.

> **Note:** Flow 4.47 was redesigned as a storage quota model and implemented in slice D31. The original time-based retention concept was superseded.

---

## 6. Route Protection

- **No `app/middleware/*.ts` files exist.**
- `app.vue` is the only client gate: shows "Please sign in." when `!isSignedIn`, otherwise renders `<NuxtPage />`.
- All real protection is server-side:
  - `requireAuthenticatedUser` / `requireAuthenticatedOrg` — every Convex function calls these
  - `requireAdmin` — all `admin.*` functions gated
  - `assertOrgAdminAccess` / `assertOrgWriteAccess` — admin-only mutations
- `checkPermission(role, perm)` — fine-grained permission strings
- Dev bypass via `HHB_DEV_BYPASS=1` env + `bypass` args — **still present (3 occurrences across `convex/auth.ts` and `convex/functions/`); must be removed before launch**