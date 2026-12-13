---
status: Spec-level
lifecycle: 01-draft
phase: Phase 2
slice: D31
created: 13-December-2026
updated: 13-December-2026
review_type: spec
reviewer: security-engineer
trigger: "4 (entitlement enforcement, PII retention, file storage, billing state)"
verdict: RATIFIED (conditional on SC-1–SC-15 being added to the spec; confirmed added)
---

# Spec-Level Security Review — Slice D31: Receipt Storage Quota & Data Portability

**Reviewer:** security-engineer
**Spec:** `docs/2-development/04-implemented/d31-receipt-storage-quota.md`
**Review type:** Spec-level (AGENTS.md §12). No code exists. "Pass" = security requirements are *specified*, not implemented.
**Primary constraint reviewed:** No cross-account information leakage; PII retention (HS-002); entitlement enforcement (quota gates); file storage (HS-003/HS-006); billing state (Stripe).
**Trigger:** 4 — the slice introduces entitlement enforcement, PII retention, file-storage handling, and billing state.

## Summary

The storage-quota model is sound: indefinite storage within a per-household quota, with the paying subscriber controlling their data lifecycle (keep, download, delete, upgrade). The review required 15 security properties (SC-1 through SC-15) to be added to the spec before ratification; all have been added to §4.8a. The most significant findings were:

1. **Right-to-erasure path mis-stated (SC-13):** the spec claimed `deleteAccount` (D28) deletes receipts directly; it does not — the `retention-purge` cron does, after `RETENTION_DAYS`. Corrected.
2. **R2-object deletion mechanism unspecified (SC-9):** `deleteReceiptFromStorage` claimed "existing deletion flow" cleans up R2; no existing flow sweeps `receiptUploads.deletingAt`. Spec now requires inline `ctx.storage.delete`.
3. **Quota-bypass channel (SC-3):** no spec said `storageQuotaBytes` is not client-writable. Spec now names the only writers (org creation + Stripe webhook + platform-admin).
4. **Billing-state integrity (SC-4):** quota increase not pinned to webhook. Spec now requires the increase is applied only in `handleCheckoutCompleted` after HMAC verification.
5. **Subscription-lapse quota (SC-14):** unspecified — creates retention-without-lawful-basis risk. Spec now requires the lapsed quota behaviour.
6. **EXIF stripping (SC-10):** client-only; bypassable by calling the action directly. Spec now requires server-side enforcement for all accepted formats.
7. **WebP in `ALLOWED_TYPES` (SC-11):** the existing `uploadReceipt.ts:8` rejects WebP; spec now lists extending `ALLOWED_TYPES` as a required change.

**Verdict: RATIFIED** at spec level. All 15 SC properties are specified in §4.8a. A code-level (slice-level) security review is mandatory before release per AGENTS.md §12.

## PII Retention (HS-002)

| Concern | Specified? | Notes |
|---|---|---|
| Lawful basis (contract necessity) | Yes | §4.8 — subscriber pays for storage; valid under GDPR Art 6(1)(b). |
| Data portability (Art 20) | Yes | §4.5 — `downloadAllReceipts` action. |
| Right to erasure (Art 17) | Yes (corrected) | SC-13: `deleteAccount` (D28) soft-deletes → `retention-purge` cron hard-deletes expenses + R2 objects after `RETENTION_DAYS`. |
| Subscription-lapse retention | Yes (added) | SC-14: quota shrinks on lapse; existing receipts retained read-only; no auto-purge; no retention-without-lawful-basis. |
| Multi-member erasure scope | Yes (added) | SC-13: `deleteAccount` only soft-deletes the user's own expenses; shared receipts remain until other members delete. Intentional — GDPR scopes erasure to the data subject's own data. |

## Quota Bypass

| Channel | Blocked? | Evidence |
|---|---|---|
| Client calls `uploadReceipt` with larger image | Yes (SC-1) | Quota check is server-side in the Convex action. |
| Client modifies `storageQuotaBytes` | Yes (SC-3) | No client-callable mutation accepts it; writers are org creation + Stripe webhook + platform-admin. |
| Client uses another org's quota | Yes (SC-6) | `requireAuthenticatedOrg` derives orgId server-side. |
| Concurrent uploads race the quota check | Yes (SC-2) | Spec requires atomic check-and-increment or post-write rollback. |

## Billing State Integrity

| Concern | Specified? | Evidence |
|---|---|---|
| Quota increase pinned to webhook | Yes (SC-4) | Applied only in `handleCheckoutCompleted` after HMAC-SHA256 verification. |
| `storageQuotaBytes` writer named | Yes (SC-5) | Org creation default + Stripe webhook, or derived on read. |
| Lapse downgrade specified | Yes (SC-14) | Quota shrinks; existing receipts read-only. |

## Download Access Control

| Concern | Specified? | Evidence |
|---|---|---|
| Individual download | Yes (SC-8) | Reuses `getReceiptUrls` (org-scoped, ownership-checked). |
| Bulk download | Yes (SC-7) | `requireAuthenticatedOrgFor` + `receiptUploads.orgId` match. |
| Cross-household access | Blocked | Both paths are org-scoped; no client-supplied orgId bypass. |

## Compression Security (HS-006)

| Concern | Specified? | Evidence |
|---|---|---|
| EXIF stripping | Yes (SC-10) | Server-side for all formats; client-side canvas is defence-in-depth only. |
| No third-party code | Yes (SC-12) | Canvas API only; no npm dependency, no CDN, no external service. |
| WebP in ALLOWED_TYPES | Yes (SC-11) | Required change to `uploadReceipt.ts:8`. |

## Admin-Gated Deletion

| Concern | Specified? | Evidence |
|---|---|---|
| Admin gate | Yes (SC-9) | `assertOrgAdminAccess` (`permissions.ts:39-45`). |
| R2 object deleted | Yes (SC-9) | Inline `ctx.storage.delete`, not a cron (existing cron keys off `expenses.deletedAt`; D31 preserves the expense). |
| Expense data preserved | Yes (SC-9) | Only the image is freed; structured data persists. |
| `receiptUploads` row terminal state | Yes (SC-9) | Retained with `deletingAt` set as audit trail. |

## SC Property Verification

All 15 properties (SC-1 through SC-15) are specified in the proposal §4.8a. Each gains a `SC-` test at slice time.

## Verdict

**RATIFIED** at spec level. The security requirements are specified. A code-level (slice-level) security review is mandatory before release per AGENTS.md §12 — spec-level "Pass" means requirements are written down, not that the feature is secure. Every control is specified but unproven; SC-1 through SC-15 must each gain a `SC-` test at slice time.