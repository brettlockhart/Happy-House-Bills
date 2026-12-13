---
status: Spec-level
lifecycle: 01-draft
phase: Phase 2
slice: D30
created: 12-December-2026
updated: 12-December-2026
review_type: spec
reviewer: security-engineer
trigger: "4 (auth/authz cross-account access control)"
verdict: RATIFIED (conditional on SEC-1–SEC-9 being added to the spec; confirmed added)
---

# Spec-Level Security Review — Slice D30: Per-Membership User Preferences

**Reviewer:** security-engineer
**Spec:** `docs/2-development/04-implemented/d30-per-membership-preferences.md`
**Review type:** Spec-level (AGENTS.md §12). No code exists. "Pass" = security requirements are *specified*, not implemented.
**Primary constraint reviewed:** No cross-account information leakage of any kind.
**Trigger:** 4 — the slice introduces authorisation and cross-account access control.

## Summary

The cross-account leakage *design* is sound. Org-scoped membership preferences, a user-scoped defaults store never surfaced in org context, a one-time user-initiated copy, and non-distinguishing defaults existence together block every leak channel constructed in the threat model below. The review required four spec additions before ratification (SEC-1 through SEC-9 as required properties; active-org resolution in §4.2); all have been added to the spec (§4.2, §4.8).

**Verdict: RATIFIED** at spec level. A code-level (slice-level) security review remains mandatory before release (AGENTS.md §12).

## Threat Model (cross-account leakage channels)

| # | Channel | Spec control | Status |
|---|---------|-------------|--------|
| T1 | Direct read of another membership's `preferences` (same org, other member; or another org). | SEC-1: `getMyMembershipPreferences` returns only the caller's own row for the resolved org; SEC-6: no within-org enumeration surface. | Blocked (specified). |
| T2 | Inference of multi-account membership from `preferenceDefaults` existence. | §4.5.3 / SEC-7: first-ever signup always writes defaults; existence and value-shape are non-distinguishing. | Blocked (specified). |
| T3 | Inference of another account's identity/values from the seeding copy. | SEC-5: the copy is a field-explicit `{ dateFormat?, autoCategorise? }` whitelist; no `orgId`/`orgName`/`invitedBy`/`updatedAt` embedded. | Blocked (specified, conditional on SEC-5 — now added). |
| T4 | Timing/observability: an observer in Account B learns the user just joined Account A. | Seeding writes only to the new membership (Account A); no org-scoped query in Account B observes Account A's writes; the preference subsystem introduces no cross-account observable side-effect. | Blocked (specified). The pre-existing "user sees own multi-account list" surface (`getOrgs`, `convex/functions/orgs.ts:306`) is the user's own data and out of D30 scope. |
| T5 | Enumeration: org admin lists all members' `preferences` for the org (legitimate) vs other orgs. | SEC-6: no admin enumeration surface; admin role grants no access to other members' preference values. Explicit non-goal. | Blocked (specified). |

No gap represents an actual leak in the proposed design; the gaps were specification-completeness gaps that would let an implementer drift. All are now closed by SEC-1–SEC-9 (spec §4.8) and the active-org resolution (spec §4.2).

## Authorisation Model

| Function | Gate | Grounded in code | Assessment |
|---|---|---|---|
| `getMyMembershipPreferences` | Active-org resolved per SEC-2; caller-own-row only (SEC-1) | `by_org_user` index pattern at `convex/functions/permissions.ts:16-19` / `convex/functions/orgs.ts:91-94` | Sufficiently specified. |
| `updateMyMembershipPreferences` | SEC-2 ownership check; patch target = `_id` from ownership check (SEC-3) | same `by_org_user` pattern | Sufficiently specified. |
| `getMyPreferenceDefaults` | `requireAuthenticatedUser` (`convex/auth.ts:11`); read `authUsers` row matching caller's userId (SEC-4) | `requireAuthenticatedUser` returns `{ userId }` only | Sufficiently specified. |
| `updateMyPreferenceDefaults` | `requireAuthenticatedUser`; patch caller's own `authUsers` row (SEC-4) | same | Sufficiently specified. |

### Critical gap — active-org resolution (SEC-2)

`requireAuthenticatedOrg` (`convex/auth.ts:44-105`) hardcodes `const orgId = userId` (line 87, "one household per user") and cannot authorise against an org the user was invited to. D30's premise requires a client-conveyed active org resolved server-side. The spec (§4.2) now specifies this: either extend `requireAuthenticatedOrg` to accept a client-supplied orgId, or introduce `requireAuthenticatedOrgFor(orgId)`; the membership-ownership check uses `by_org_user` against the resolved org. The existing helper is explicitly **not** reused as-is for the multi-account case.

This was the gating fix. It is now specified.

## Seeding-Copy Data Minimisation

**Bounded operationally (SEC-5, now in spec §4.8).** The copy is a field-explicit whitelist `{ dateFormat?, autoCategorise? }` constructed at copy time. The implementation must not copy the `preferenceDefaults` document whole, and must not embed `orgId`, `orgName`, `invitedBy`, `updatedAt`, or any account-identifying field into `memberships.preferences`. Previously this was prose-only; it is now an operational requirement.

## Receipt Retention (4.47) Boundary

**Clean.** §2 out-of-scope and decision D4 keep receipt retention household-level, blocked on HS-002/INV-Q1. The spec introduces no per-user retention field and bounds `preferences` to `{ dateFormat?, autoCategorise? }` (SEC-9). No cross-account retention surface is introduced.

## P30-Q3 Resolution

**Resolved (conditional on SEC-5, now added).**

1. **Timing/observability — sufficient.** Hiding `preferenceDefaults` from all org context, plus seeding being a one-time user-initiated copy that writes only to the new membership row, means no org-scoped observer in Account B can observe that a user joined Account A, nor the values copied. The preference subsystem introduces no cross-account observable side-effect.
2. **Account-identifying metadata — the copy must be field-explicit (SEC-5).** With the whitelist requirement now in the spec, the copy carries no account-identifying metadata.

P30-Q3 is struck through in `spec-gaps.md` §6.

## Required Security Controls (SEC-1 – SEC-9)

All nine properties are now specified in the proposal (§4.8). Each gains a `SEC-` test at slice time:

- SEC-1: caller-own-row-only for `getMyMembershipPreferences`.
- SEC-2: active-org resolved server-side; `by_org_user` ownership check; `requireAuthenticatedOrg` not reused as-is.
- SEC-3: `updateMyMembershipPreferences` patches the `_id` from the ownership check.
- SEC-4: defaults pair is user-scoped, never reachable from org context.
- SEC-5: seeding copy is a field-explicit whitelist; no account-identifying metadata.
- SEC-6: no within-org enumeration surface (explicit non-goal).
- SEC-7: `preferenceDefaults` existence/value-shape non-distinguishing.
- SEC-8: no live link after seeding; no "sync to all" mutation.
- SEC-9: receipt retention out of scope; `preferences` bounded to two fields.

## Verdict

**RATIFIED** at spec level. The security requirements are specified. A code-level (slice-level) security review is mandatory before release per AGENTS.md §12 — spec-level "Pass" means requirements are written down, not that the feature is secure. Every control is specified but unproven; SEC-1 through SEC-9 must each gain a `SEC-` test at slice time.