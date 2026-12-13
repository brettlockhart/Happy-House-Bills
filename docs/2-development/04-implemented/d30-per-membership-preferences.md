---
status: Implemented
lifecycle: 04-implemented
phase: Phase 2 — Settings & Preferences
slice: D30
created: 12-December-2026
updated: 12-December-2026
depends_on: [D3]
blocks: []
---

# Slice D30: Per-Membership User Preferences (No Cross-Account Leakage)

**Date:** 12-December-2026
**Status:** Draft
**Phase:** Phase 2 — Settings & Preferences

## 1. Purpose

Surface user flows 4.44 (set date format) and 4.46 (auto-categorise toggle) with a data model that respects a core product reality: a person may be a member of more than one household/account, may hold a different role in each (admin in one, invited member in another), and may or may not want the same display and behaviour preferences in each. The slice delivers per-membership preferences seeded from the user's own "usual" defaults at join time, with a strict no-cross-account-information-leakage security model as the primary design constraint.

## 2. Scope

### In scope

- **Date format (flow 4.44)** — per-membership display preference, replacing the current `useDateFormat` localStorage singleton.
- **Auto-categorise toggle (flow 4.46)** — per-membership behaviour preference governing the *uploader's own* receipt AI-categorisation flow, replacing the current `settings.vue` localStorage toggle.
- A user-level `preferenceDefaults` store used only as a seeding hint, readable solely by the owning user.
- Seeding UX at new-account onboarding (`onboard.vue`) and invite acceptance (`invite.vue`): "use your usual preferences, or start fresh".
- One-time migration of the existing device localStorage values into each membership's preferences on first read.

### Out of scope

- **Receipt retention (flow 4.47)** — stays household-level (`orgs`), blocked on open question `INV-Q1` and security finding HS-002 (R2 retention policy). Not touched by this slice.
- **Bulk "sync to all my accounts"** — pushing `preferenceDefaults` into a user's *existing* memberships is a cross-account write surface and is explicitly excluded; defaults only seed a *new* membership at join time.
- Per-membership overrides on top of user-level defaults (the "hybrid" model C) — rejected for v1 as premature complexity; the per-membership model already covers the contextual case.

## 3. Acceptance Criteria

- [ ] `memberships.preferences` (optional object: `{ dateFormat?: string, autoCategorise?: boolean }`) holds the live, account-scoped preferences for that membership.
- [ ] `authUsers.preferenceDefaults` (same shape) holds the user's personal "usual" defaults, used only as a seeding hint.
- [ ] A `getMyMembershipPreferences` query (org-scoped) returns the caller's membership preferences for the active org; it never returns another membership's or another org's preferences.
- [ ] An `updateMyMembershipPreferences` mutation (org-scoped) verifies the caller is an **active member of that specific org** before writing; it is not merely org-scoped, it is membership-ownership-scoped.
- [ ] A `getMyPreferenceDefaults` / `updateMyPreferenceDefaults` pair (user-scoped, `requireAuthenticatedUser`) reads/writes only the caller's own `authUsers.preferenceDefaults`; these are never returned by any org/account-scoped query.
- [ ] On new-account onboarding or invite acceptance, if `preferenceDefaults` exists, the user is prompted to seed the new membership from defaults or start fresh; the prompt data is fetched via the **user-scoped** query, never an org-scoped one.
- [ ] First-ever signup writes the chosen preferences to both the new `memberships.preferences` and `authUsers.preferenceDefaults` (establishing the hint), so a single-account user also has defaults and the field's existence is not a multi-account signal.
- [ ] Editing preferences in Account A does not affect Account B; there is no live link between a membership and `preferenceDefaults` after seeding.
- [ ] `useDateFormat` becomes org-context-aware: it reads the active membership's `dateFormat`, updates on household switch, and uses localStorage only as a pre-load fallback while the query resolves.
- [ ] Existing localStorage values are migrated once per membership on first read (the user's own device data into their own memberships); memberships diverge thereafter.
- [ ] No account can enumerate, infer, or read another account's members' preferences, nor infer that a user holds other-account memberships from the existence of `preferenceDefaults`.

## 4. Technical Details

### 4.1 Data model

- `convex/schema.ts` — `memberships` (line 135): add `preferences: v.optional(v.object({ dateFormat: v.optional(v.string()), autoCategorise: v.optional(v.boolean()) }))`.
- `convex/schema.ts` — `authUsers` (line 511): add `preferenceDefaults: v.optional(v.object({ dateFormat: v.optional(v.string()), autoCategorise: v.optional(v.boolean()) }))`.

Both are optional and additive; existing rows are unaffected.

### 4.2 Query/mutation surface

**Active-org resolution (SEC-2).** The current `requireAuthenticatedOrg` (`convex/auth.ts:44-105`) hardcodes `orgId = userId` (line 87, "one household per user") and cannot represent an org the user was *invited* to. D30's premise — a user who is admin in one account and an invited member in another — requires a client-conveyed active org. This slice must specify (and implement) one of:
- (a) extend `requireAuthenticatedOrg` to accept an optional client-supplied `orgId` arg, resolving it server-side and verifying the caller's membership in *that* org via the `by_org_user` index (`status === "active"`, `deletedAt === undefined`, `membership.userId === caller.userId`), or
- (b) introduce a new `requireAuthenticatedOrgFor(orgId)` helper for the multi-account case and migrate the four preference functions to it.

Either way, the membership-ownership check uses the `by_org_user` index against the *resolved* orgId — not the hardcoded `userId` — confirming `status === "active"`, `deletedAt === undefined`, and that the resolved membership's `userId` equals the caller's. The existing `requireAuthenticatedOrg` is **not** reused as-is for the preference functions; the spec must not name it as the sole gate without this resolution.

- `getMyMembershipPreferences` — query; active-org resolved per SEC-2; returns **only the caller's own membership row's `preferences`** for the resolved org (or `null`). Never another member's row in the same org; never another org's row (SEC-1, SEC-6).
- `updateMyMembershipPreferences` — mutation; active-org resolved per SEC-2; the patch target is the `_id` from the ownership check in SEC-2, not a client-supplied membership id; patches `memberships.preferences` on the caller's own row only (SEC-3).
- `getMyPreferenceDefaults` — query; `requireAuthenticatedUser`; reads the `authUsers` row matching the caller's userId and returns its `preferenceDefaults` (or `null`); never reachable from any org-scoped query/mutation and never included in any org-scoped response payload (SEC-4).
- `updateMyPreferenceDefaults` — mutation; `requireAuthenticatedUser`; patches the `authUsers` row matching the caller's userId (reject if absent); same non-org-reachability constraint (SEC-4).

### 4.3 Seeding flow

- `onboard.vue` (new account) and `invite.vue` (invite acceptance): after the user is authenticated, fetch `getMyPreferenceDefaults`. If non-null, render a prompt: *"Use your usual preferences, or start fresh?"* The prompt is sourced from the **user-scoped** fetch only; the inviting org context never receives `preferenceDefaults`.
  - **Use usual** → one-time copy of the defaults' values into the new `memberships.preferences`; no live link thereafter.
  - **Start fresh** → leave `memberships.preferences` unset (app defaults apply); the user sets them in that account's settings.
- First-ever signup (no defaults yet): the chosen preferences write to **both** the new `memberships.preferences` and `authUsers.preferenceDefaults`.

### 4.4 Key decisions

| Decision | Rationale |
|---|---|
| D1: Preferences are per-membership (account-scoped), not a single shared user-level set | No cross-account shared state; a user who is admin in one account and an invited member in another can hold different preferences in each. |
| D2: A user-level `preferenceDefaults` is the seeding hint, readable only by the user | Enables "use my usual preferences" without a live cross-account link. |
| D3: Seeding is a one-time, user-initiated copy at join/onboard time | No ongoing cross-account coupling; editing Account A never touches Account B. |
| D4: Receipt retention stays org-level, blocked on HS-002/INV-Q1 | It is a household data-retention policy, not a personal display preference. |
| D5: `getMyPreferenceDefaults` is user-scoped and never surfaced in org context | Its existence is not a multi-account signal (single-account users have it too), and no account can infer other-account membership. |
| D6: No "sync to all my accounts" / bulk push | A cross-account write surface; excluded for security. |
| D7: `autoCategorise` is per-membership and governs the uploader's own receipt flow | It is a personal behaviour, not a household-wide setting; each member's own uploads. |

### 4.5 Security model — no cross-account leakage (primary constraint)

1. `memberships.preferences` is read only via org-scoped queries; no cross-org enumeration is exposed.
2. `authUsers.preferenceDefaults` is read only via a user-scoped query for the caller's own row; it is never included in any org/account-scoped response, so no account can discover that a user has defaults (which could imply other-account membership).
3. `preferenceDefaults` existence is not a multi-account signal: it is set on first signup even for a single-account user.
4. Seeding is a one-time, user-initiated copy of the user's own data to the user's own new membership. It is not a live link, exposes no other account's data, and reveals no account identity. The only values ever copied are the user's own `dateFormat` string and `autoCategorise` boolean — never any account's expenses, categories, members, or settings.
5. The onboarding/invite prompt never references other accounts by name; it offers only "your usual preferences".
6. The membership-preferences mutation verifies the caller owns that specific membership in that org — not merely that they are org-scoped.

This slice introduces authorisation and cross-account access-control concerns; the spec review must hand off to `security-engineer` (trigger 4) before implementation proceeds.

### 4.6 UI changes

- `app/composables/useDateFormat.ts` — becomes org-context-aware: reads `getMyMembershipPreferences` for the active org, updates on household switch, uses localStorage only as a pre-load fallback; `setFormat` writes the membership preference (and optionally the user defaults per P30-Q1).
- `app/pages/settings.vue` — the auto-categorise toggle writes `updateMyMembershipPreferences({ autoCategorise })` with loading/error states, following the 4.45 default-split wiring pattern; the date-format select writes `updateMyMembershipPreferences({ dateFormat })`.
- `app/pages/onboard.vue` and `app/pages/invite.vue` — add the seeding prompt after authentication.

### 4.7 Migration

On first read of `getMyMembershipPreferences` for a membership whose `preferences` is unset, if the device localStorage has a value (`hhb-date-format` / `hhb-auto-categorise`), seed the membership preference once from the device value. This is the user's own device data going into their own membership; it does not cross accounts. After seeding, memberships diverge independently.

### 4.8 Required security properties (SEC-1 – SEC-9)

These properties are specified at spec level. Each gains a `SEC-` test at slice time. A spec-level "Pass" means the property is *specified*, not implemented.

| ID | Required property |
|---|---|
| SEC-1 | `getMyMembershipPreferences` returns **only the caller's own membership row's `preferences`** for the resolved active org — never another member's row in the same org, never another org's row. |
| SEC-2 | The **active org is resolved server-side** from a client-conveyed selection. The membership-ownership check uses the `by_org_user` index against that resolved orgId, confirming `status === "active"`, `deletedAt === undefined`, and `membership.userId === caller.userId`. The existing `requireAuthenticatedOrg` (which hardcodes `orgId = userId` at `convex/auth.ts:87`) is **not** reused as-is for the multi-account case; §4.2 specifies the replacement/extension. |
| SEC-3 | `updateMyMembershipPreferences` patches **only** the caller's own resolved membership row; the patch target is the `_id` from the SEC-2 ownership check, not a client-supplied membership id. |
| SEC-4 | `getMyPreferenceDefaults` / `updateMyPreferenceDefaults` are `requireAuthenticatedUser`-gated, read/patch the `authUsers` row matching the caller's userId (reject if absent), and are **never reachable from any org-scoped query/mutation** and never included in any org-scoped response payload. |
| SEC-5 | The seeding copy is a **field-explicit whitelist** `{ dateFormat?, autoCategorise? }` constructed at copy time. The implementation must **not** copy the `preferenceDefaults` document whole, and must **not** embed `orgId`, `orgName`, `invitedBy`, `updatedAt`, or any account-identifying field into `memberships.preferences`. |
| SEC-6 | **No within-org enumeration surface:** no query in this slice returns another member's `preferences` to an org admin or any other role. Admin role grants no access to other members' preference values. This is an explicit non-goal, not a missing feature. |
| SEC-7 | `preferenceDefaults` existence and value-shape are **non-distinguishing** between single-account and multi-account users (first-ever signup always writes defaults; no field marks provenance). |
| SEC-8 | After seeding, there is **no live link**: editing `memberships.preferences` in any account never reads or writes `authUsers.preferenceDefaults` or any other membership's `preferences`. No "sync to all my accounts" mutation exists. |
| SEC-9 | Receipt retention (4.47) remains **out of scope**; `preferences` is bounded to `{ dateFormat?, autoCategorise? }` and must not acquire a retention field in this slice. |

## 5. Files Created/Modified

| Path | Action |
|------|--------|
| `convex/schema.ts` | Add `memberships.preferences`, `authUsers.preferenceDefaults` |
| `convex/functions/orgs.ts` | Add `getMyMembershipPreferences`, `updateMyMembershipPreferences`, `getMyPreferenceDefaults`, `updateMyPreferenceDefaults` |
| `app/composables/useDateFormat.ts` | Rewrite to be org-context-aware with localStorage fallback |
| `app/pages/settings.vue` | Wire date-format select + auto-categorise toggle to membership preferences |
| `app/pages/onboard.vue` | Add seeding prompt |
| `app/pages/invite.vue` | Add seeding prompt |
| `__tests__/convex/orgs.test.ts` | Add preference query/mutation + cross-account access tests |

## 6. Dependencies

- D3 — Onboarding Flow (seeding prompt touches `onboard.vue` and `invite.vue`).

## 7. Blocks

- (none — implementation of flows 4.44/4.46 UI wiring follows this proposal's review, but those flows are not slices)

## 8. Open Questions

| ID | Question | Status | Resolution Owner | Target Phase |
|----|----------|--------|------------------|--------------|
| P30-Q1 | When updating a preference in an account, offer "also save as my usual preferences" automatically or only on explicit opt-in? | Open | frontend-engineer | Phase 2 — opt-in only is safer (no surprise cross-default mutation) |
| P30-Q2 | On first-ever signup, show the seeding prompt or silently establish defaults from the chosen values? | Open | frontend-engineer | Phase 2 — silently establish defaults from the chosen values; prompt only on *subsequent* joins |
| P30-Q3 | Confirm with `security-engineer` that hiding `preferenceDefaults` from all org context is sufficient to prevent cross-account inference (timing/observability), and that the one-time seeding copy carries no account-identifying metadata. | ~~Open~~ | ~~security-engineer~~ | ~~Phase 2 — required before implementation~~ — Resolved by spec-level security review (`supporting-docs/reviews/d30-per-membership-preferences-security-review.md`): hiding is sufficient; the seeding copy carries no account-identifying metadata conditional on SEC-5 (field-explicit whitelist), now specified in §4.8 |

## 9. Cross-References

- `spec-gaps.md` open questions `INV-Q1`, `INV-Q2`, `INV-Q3` (§6).
- `USER_FLOW_INVENTORY.md` flows 4.44, 4.46 (in scope) and 4.47 (out of scope, org-level, blocked on HS-002).
- `supporting-docs/reviews/file-storage-security-review.md` — security finding HS-002 (R2 receipt retention policy).
- Slice D3 — Onboarding Flow.

## 10. Lifecycle Report

| Date | Action | Details |
|------|--------|---------|
| 12-December-2026 | Created in `01-draft` | Spec Plan Summary approved; proposal written |
| 12-December-2026 | Spec review | Spec-reviewer: RATIFIED-WITH-NON-BLOCKING-NITS (P30-Q1/Q2/Q3 registered in `spec-gaps.md` §6; §6/§7 prose reconciled) |
| 12-December-2026 | Security review (trigger 4) | security-engineer: RATIFIED at spec level; SEC-1–SEC-9 required properties added to §4.8; active-org resolution added to §4.2 (SEC-2); P30-Q3 resolved |
| 12-December-2026 | Promoted to `02-in-progress` | Implementation started |
| 12-December-2026 | Implementation complete | Backend: `requireAuthenticatedOrgFor`, schema fields, 5 preference functions. Frontend: `useDateFormat` rewrite, `settings.vue` auto-categorise wiring, `onboard.vue`/`invite.vue` seeding flow. Tests: 17 SEC tests + 5 `requireAuthenticatedOrgFor` tests, all passing |
| 12-December-2026 | Test coverage review | test-engineer: GAPS-FOUND → addressed. Backend gap-fill tests added (reject-if-absent, no-defaults no-seed, defense-in-depth). Frontend composable/page tests deferred to follow-up slice |
| 12-December-2026 | Promoted to `03-ready-for-review` | `npm run lint` 0 errors; `npm run docs:lint` 0 errors; `npx tsc --noEmit -p convex` 0 errors; 22 new tests passing; 83 pre-existing failures unchanged |
| 12-December-2026 | Big Three review | implementation-reviewer: Pass (blocking `authUsers` lookup fixed → `ctx.db.get()`); security-engineer: Pass (all 9 SEC properties implemented); test-engineer: Pass (stale `requireAuthenticatedOrg` tests fixed). 3 new tests added (invalid format, clearing, empty orgId) |
| 12-December-2026 | All 7 minor/informational findings fixed | #3 server-side `dateFormat` validation; #4 `useSeedPreferences` composable; #6 removed dead `bypass` args; #7 reactive `activeOrgId`; #8 null-sentinel clearing; #9 TOCTOU acknowledged; #10 empty-orgId short-circuit |
| 12-December-2026 | Promoted to `04-implemented` | `npm run lint` 0 errors; `npm run docs:lint` 0 errors; `npx tsc --noEmit -p convex` 0 errors; 41/41 D30 tests passing |