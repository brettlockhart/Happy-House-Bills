---
status: Implemented
lifecycle: 04-implemented
phase: Phase 2 — Settings & Preferences
slice: D31
created: 13-December-2026
updated: 13-December-2026
depends_on: [D24, D26, D22, D28, D30]
blocks: []
---

# Slice D31: Receipt Storage Quota & Data Portability

**Date:** 13-December-2026
**Status:** Draft
**Phase:** Phase 2 — Settings & Preferences

## 1. Purpose

Replace the original time-based receipt retention concept (flow 4.47, open question INV-Q1, security finding HS-002) with a storage-quota-and-data-portability model. Instead of auto-purging receipt images on a timer, receipts for **active** expenses are stored indefinitely within a per-household storage quota. The paying subscriber (household admin) manages their storage: view usage, download receipts (individually or in bulk), delete receipt images to free space, or upgrade to a higher tier for more storage. No **active** receipt is ever auto-deleted; the subscriber controls their data lifecycle. The right to erasure (GDPR Art 17) is satisfied via the existing `deleteAccount` flow (D28), which soft-deletes the user's expenses; the existing `retention-purge` cron (`retention.ts:9-42`) then hard-deletes those expenses and their attached R2 receipt objects after `RETENTION_DAYS` (90 days). Data portability (GDPR Art 20) is satisfied via the bulk download flow. This turns what was a punitive auto-purge into a commercial value-add and a "sticky" retention feature.

## 2. Scope

### In scope

- **4.47 (revised) Storage meter** — `settings.vue` shows household storage usage ("X MB of Y GB used, Z%"); admin-gated; at 80% show amber, at 100% show "Upgrade or free up space".
- **4.49 (new) Download receipt (individual)** — "Download" button in `ReceiptViewer.vue`; streams the receipt from R2 via the existing signed-URL path (`getReceiptUrls`); any member who can view a receipt can download it; no egress cost (R2 egress is free).
- **4.51 (new) Bulk download all receipts** — "Download all" in `settings.vue`; generates a ZIP of all R2 receipt objects for the household; GDPR Art 20 data portability; free R2 egress.
- **4.52 (new) Delete receipt image from storage** — Admin can delete a receipt image to free space; clears `receiptImageId`/`receiptImageIds` on the expense, deletes the R2 object (reuses `receiptUploads.deletingAt` soft-delete marker), expense *data* (amount, date, category, notes) persists; only the image is freed.
- **4.53 (new) Upgrade storage** — When a paying subscriber hits their quota, the UI offers "Upgrade to Pro for 10 GB"; flows through existing Stripe checkout (`subscriptions.ts`, D26); or platform admin grants extra storage (like `ocrQuotaOverrides`).
- **4.54 (new) Storage warning email** — At 80% and 95% quota utilisation, email the household admin: "You're using X% of your storage. Download receipts to free space, or upgrade." Respects D22 notification preferences. No auto-purge — just a nudge.

### Out of scope

- **Time-based auto-purge of active receipts** — explicitly rejected; active receipts are stored indefinitely within quota. The existing `retention-purge` cron (`retention.ts:9-42`, `crons.ts:13`) is retained for its existing purpose: hard-deleting **soft-deleted** expenses and their attached R2 receipt objects after `RETENTION_DAYS` (90 days). D31 does not change this cron's behaviour; it only adds a new `storage-warning-check` cron for quota utilisation alerts.
- **Free tier** — there is no free tier; every user is a paying subscriber. The quota is set by subscription tier (`paying` = 1 GB, future `pro` = 10 GB).
- **Per-user quotas** — receipts are shared household data; the quota applies to the household (`orgId`), not the individual. The paying subscriber (admin) owns the storage decision.
- **Receipt retention preference (original 4.47 concept)** — the original "set a retention period" UI is replaced by the storage quota meter. There is no time-based retention dropdown.
- **4.4.4, 4.46** — already implemented in D30 (per-membership preferences); not affected.
- **Backend implementation** — this slice is **documentation only** at this stage; implementation follows after review and further ideation per the user's direction.

## 3. Acceptance Criteria

- [ ] `orgs.storageQuotaBytes` (optional number) holds the household's storage limit, set by subscription tier (default for `paying` = 1 GB = 1,073,741,824 bytes).
- [ ] `receiptUploads.sizeBytes` (optional number) records the byte size of each uploaded receipt, enabling accurate quota computation.
- [ ] `getStorageUsage` query (org-scoped) returns `{ usedBytes, quotaBytes, percent }` by summing `receiptUploads.sizeBytes` for the active org and comparing to `orgs.storageQuotaBytes`.
- [ ] `uploadReceipt` action checks `usedBytes + newFileBytes > storageQuotaBytes` before storing; if exceeded, throws a friendly error: "Storage limit reached. Download or delete receipts to free space, or upgrade your plan."
- [ ] "Download" button in `ReceiptViewer.vue` fetches the signed URL, converts to blob, triggers `a.download` with the expense date + store as filename; accessible to any member who can view the receipt.
- [ ] "Download all" in `settings.vue` generates a ZIP of all R2 receipt objects for the household; returns a download URL (reuses the `reports.ts` signed-URL pattern or a new `downloadAllReceipts` action).
- [ ] "Delete receipt image" (admin-gated) clears `receiptImageId`/`receiptImageIds` on the expense, marks `receiptUploads.deletingAt` (existing soft-delete pattern), and the R2 object is cleaned up by the existing deletion flow; expense data persists.
- [ ] `settings.vue` storage meter shows used/quota/percent; at 80% shows amber warning; at 100% shows "Upgrade or free up space" with links to bulk download + upgrade.
- [ ] Storage warning email at 80% and 95% utilisation; sent to the household admin; respects D22 email notification preferences; reuses `sendEmail` (`email.ts:124`) with `List-Unsubscribe` header; deduplicated via a `lastStorageWarningAt` field or `receiptUploads`-derived threshold check.
- [ ] "Upgrade storage" flows through existing `subscriptions.ts` Stripe checkout (D26); or platform admin grants extra via a `storageQuotaOverrides` table (like `ocrQuotaOverrides`).
- [ ] No auto-purge of **active** receipts: the `retention-purge` cron (`retention.ts:9-42`) continues to hard-delete **soft-deleted** expenses and their attached R2 objects after `RETENTION_DAYS` (90 days) — its existing behaviour, unchanged by D31. Active expenses' receipt images persist until the subscriber explicitly deletes them (4.52) or the account is deleted (D28 → soft-delete → retention-purge cron).

## 4. Technical Details

### 4.1 Pricing basis (researched 13-December-2026)

**R2 (receipt object storage):**
- Storage: $0.0185/GB/month (Standard); $0.01/GB/month (Infrequent Access)
- **Egress: FREE** — "no charges for egress for any storage class"
- Class A ops (writes): $4.50/million (1M free/month)
- Class B ops (reads/downloads): $0.36/million (10M free/month)
- Free tier: 10 GB storage, 1M writes, 10M reads/month

**Convex (app runtime):**
- File storage: $0.03/GB/month (Professional, 100 GB included)
- Data egress: $0.12/GB (Professional, 50 GB included)

**Key insight:** R2 egress is free. Receipt downloads (individual + bulk ZIP) stream from R2 via signed URLs — no Convex egress, no R2 egress. The only recurring cost is **storage** ($0.0185/GB/month) and **Class B reads** ($0.36/million, 10M free). Downloads are effectively free.

**Storage math (1 MB average uncompressed receipt → ~130 KB after compression, see §4.9):**

| Scenario | Receipts/yr | Storage/yr | Monthly R2 cost |
|---|---|---|---|
| Light (1/wk) | 52 | 6.8 MB | ~$0.00001 |
| Average (3/wk) | 156 | 20 MB | ~$0.00003 |
| Heavy (1/day) | 365 | 47 MB | ~$0.00007 |
| Tax hoarder (5/day, 7yr) | 1,825/yr × 7yr | ~1.7 GB | ~$0.003/month at peak |

At ~130 KB average after compression (WebP, 1200px, grayscale — see §4.9), a heavy 7-year tax hoarder peaks at ~1.7 GB. The 1 GB paying quota holds ~7,700 receipts — 14+ years at 1/day, 21+ years at 3/wk. The R2 cost per user is effectively zero.

### 4.2 "Don't pay for unused storage" principle

R2 bills purely on `stored_bytes × $0.0185/GB/month`. There is no reserved capacity to allocate. We only pay for what's stored. The per-household `storageQuotaBytes` is an **app-level feature gate**, not an R2 bucket limit — R2 stores whatever bytes are written; our app enforces the quota in `uploadReceipt` before the write. No upfront provisioning; no paying for empty allocated space.

### 4.3 Storage quota tiers

Since there is no free tier, every user is a paying subscriber:

| Tier | `subscriptionRole` | Storage limit | Receipts at ~130 KB | Rationale |
|---|---|---|---|---|
| Paying | `paying` | 1 GB | ~7,700 | Covers 21+ years at 3 receipts/wk; most users never hit it |
| Pro (future) | (new tier) | 10 GB | ~77,000 | Tax hoarders, small business; 42+ years at 5/day |
| Platform admin | `admin` | Unlimited (platform-managed) | — | Internal/test accounts |

1 GB at full utilisation costs ~$0.019/month/user. Most users use 5–20 MB ($0.0001–$0.0004/month with compression). The margin between subscription revenue and R2 cost is enormous.

### 4.4 Data model

- `convex/schema.ts` — `orgs`: add `storageQuotaBytes: v.optional(v.number())` (set by tier; default 1 GB for `paying`). **Writer:** no client-callable mutation accepts `storageQuotaBytes`. The field is set by: (a) org creation (`createOrg` in `orgs.ts`) defaulting to `STORAGE_QUOTA_PAYING_BYTES`, and (b) the Stripe webhook handler (`handleCheckoutCompleted` in `subscriptions.ts:239-283`) setting it to `STORAGE_QUOTA_PRO_BYTES` on `checkout.session.completed` after HMAC-SHA256 signature verification. Alternatively, the quota may be derived on read from `memberships.subscriptionRole` (no stored field) — the implementation should choose one and document it.
- `convex/schema.ts` — `receiptUploads` (existing, schema:299): add `sizeBytes: v.optional(v.number())` to track byte size per upload for accurate quota computation.
- Optional: `storageQuotaOverrides` table (like `ocrQuotaOverrides`, schema:632) for platform-admin grants of extra storage beyond the tier default. Writer: platform-admin only (server-side).

### 4.5 Query/mutation surface

- `getStorageUsage` — query; org-scoped via `requireAuthenticatedOrg`; sums `receiptUploads.sizeBytes` for the active org (excluding soft-deleted uploads where `deletingAt` is set), returns `{ usedBytes, quotaBytes, percent }`. The quota value is read from `orgs.storageQuotaBytes` (or derived from `memberships.subscriptionRole` per §4.4).
- `uploadReceipt` (existing action, `convex/functions/uploadReceipt.ts:166`) — extended with a pre-store quota check: the action computes `usedBytes + newFileBytes` and if `> orgs.storageQuotaBytes`, throws a friendly error before the R2 write. The check is **server-side** in the Convex action (SC-1). For **atomicity** against concurrent uploads (SC-2), the implementation should either: (a) perform the quota check and `receiptUploads` insert in a single Convex mutation (transactional), or (b) accept that concurrent uploads may momentarily exceed the quota and reconcile post-write (delete the just-written blob if the post-write sum exceeds the quota). The implementation must document which approach it uses.
- `deleteReceiptFromStorage` — mutation; admin-gated (`assertOrgAdminAccess`, `permissions.ts:39-45`); clears `receiptImageId`/`receiptImageIds` on the expense, marks `receiptUploads.deletingAt`, and **deletes the R2 object inline** via `ctx.storage.delete(storageId)` (not via a cron — the existing `retention-purge` cron keys off `expenses.deletedAt`, and D31 preserves the expense, so the cron would not catch it). After the R2 object is deleted, the `receiptUploads` row is retained with `deletingAt` set as an audit trail. Expense *data* persists.
- `downloadAllReceipts` — action; org-scoped via `requireAuthenticatedOrgFor` (`auth.ts:107-139`, D30); generates a ZIP of all R2 receipt objects for the household where `receiptUploads.orgId` matches the authenticated org; returns a signed download URL (reuses the `reports.ts` signed-URL pattern or a Convex file-storage ZIP action).

### 4.6 UI changes

- `app/components/ReceiptViewer.vue` — "Download" button (fetch signed URL → blob → `a.download`); filename derived from expense date + store; any member who can view can download.
- `app/pages/settings.vue` — storage meter (used/quota/percent bar); at 80% amber, at 100% red with "Upgrade or free up space"; "Download all" button; "Delete receipt image" action (admin-gated, per-receipt); "Upgrade to Pro" link → Stripe checkout.
- The existing `receiptRetention` dropdown (settings.vue:698, currently a dead in-memory `ref("forever")` with no backend wiring) is replaced by the storage meter.

### 4.7 Email workflow

- `convex/functions/email.ts` — new `renderStorageWarningEmail(usedPercent, usedBytes, quotaBytes, orgName, appUrl)` template; digest format; deep link to `/settings` for download/upgrade.
- Daily cron check (reuse the `retention-purge` slot at 04:00 UTC, `crons.ts:13`, or a new `storage-warning-check` cron): for each org, compute `getStorageUsage`; if `percent >= 80` or `percent >= 95` and `lastStorageWarningAt` is stale (not sent within the last 7 days at the same threshold), email the household admin; respects D22 email notification preferences; rate-limited via `checkAndIncrementRateLimit`.

### 4.8 Security model

- HS-002 resolution: **no retention period** — indefinite storage within quota. Lawful basis: contract necessity (the subscriber pays for storage and controls their data lifecycle). Data portability: bulk download (GDPR Art 20). Right to erasure: existing `deleteAccount` (D28). No auto-purge; the subscriber explicitly deletes or upgrades.
- HS-003 (pre-existing IDOR on `getReceiptUrl`): `getReceiptUrls` (`expenses.ts:660`) already scopes by `expenseId` + `requireAuthenticatedOrg`; the download flow reuses this path and inherits the ownership check. The bulk download action must be org-scoped with membership verification (reuses `requireAuthenticatedOrgFor` from D30).
- The storage meter and delete/upgrade actions are admin-gated (`assertOrgAdminAccess`); the download (individual + bulk) is available to any active member (read access).
- **Security-engineer handoff required.** Per AGENTS.md §12, this proposal requires a spec-level `security-engineer` review (trigger 4) before ratification, covering entitlement enforcement (quota gates), PII retention (HS-002), file-storage handling (HS-003/HS-006), and billing state (Stripe upgrade).

### 4.8a Required security properties (SC-1 – SC-15)

These properties are specified at spec level. Each gains a `SC-` test at slice time. A spec-level "Pass" means the property is *specified*, not implemented.

| ID | Required property |
|---|---|
| SC-1 | `uploadReceipt` (`uploadReceipt.ts:166`) performs the quota check **server-side**, in the Convex action, before `ctx.storage.store`; the check reads the authenticated org's `storageQuotaBytes` (never a client-supplied value). |
| SC-2 | The quota check is atomic against concurrent uploads (transactional check-and-increment in a Convex mutation, or post-write over-quota rollback that deletes the just-written blob). The implementation must document which approach it uses. |
| SC-3 | No client-callable mutation accepts `storageQuotaBytes` as an argument. The only writers are: (a) org creation (`createOrg`) defaulting to `STORAGE_QUOTA_PAYING_BYTES`, (b) the Stripe webhook (`handleCheckoutCompleted` in `subscriptions.ts:239-283`) on `checkout.session.completed`, and (c) the platform-admin `storageQuotaOverrides` flow — all server-side. |
| SC-4 | The quota increase to 10 GB (Pro) is applied **only** inside `handleCheckoutCompleted`, after HMAC-SHA256 webhook signature verification (`subscriptions.ts:204-208`); `createCheckout` and all client-callable mutations are quota-read-only. |
| SC-5 | `orgs.storageQuotaBytes` writer is named: org creation defaults to `STORAGE_QUOTA_PAYING_BYTES`; the Stripe webhook sets it to `STORAGE_QUOTA_PRO_BYTES`; or the quota is derived on read from `memberships.subscriptionRole` (no stored field). The implementation must document which approach it uses. |
| SC-6 | `getStorageUsage` uses `requireAuthenticatedOrg` (single-household) or `requireAuthenticatedOrgFor` (explicit `orgId`); the org scope is enforced server-side, never from a client-supplied `orgId` alone. |
| SC-7 | `downloadAllReceipts` verifies active membership via `requireAuthenticatedOrgFor` (`auth.ts:107-139`) and only streams R2 objects whose `receiptUploads.orgId` matches the authenticated org. |
| SC-8 | Individual download reuses `getReceiptUrls` (`expenses.ts:660-681`) unchanged; no new unauthenticated/IDOR path is introduced. |
| SC-9 | `deleteReceiptFromStorage` is gated by `assertOrgAdminAccess` (`permissions.ts:39-45`); it deletes the R2 object **inline** via `ctx.storage.delete(storageId)` (not via a cron — the existing `retention-purge` cron keys off `expenses.deletedAt`, and D31 preserves the expense); expense data is preserved; the `receiptUploads` row is retained with `deletingAt` set as an audit trail. |
| SC-10 | EXIF stripping (HS-006) is enforced **server-side** for every accepted content type. The existing `stripExifJpeg` (`uploadReceipt.ts:121-164`) covers JPEG only. For PNG/HEIC/WebP, either: (a) the server strips EXIF after upload (requires a server-side image parser), or (b) the server rejects any image whose stored bytes still carry EXIF after server-side processing. The spec must specify which approach the implementation uses; client-side canvas stripping alone is not sufficient (a client can bypass it by calling the action directly). |
| SC-11 | `uploadReceipt` `ALLOWED_TYPES` (`uploadReceipt.ts:8`) is extended to include `image/webp`; without this, the WebP path from §4.9 Layer 2 is rejected by the existing action. |
| SC-12 | Compression runs client-side via the Canvas API only (same origin, no npm dependency, no external service, no network call); no third-party code or CDN is introduced. |
| SC-13 | Right-to-erasure path for receipts: `deleteAccount` (D28, `orgs.ts:1066-1151`) soft-deletes the user's expenses (`expenses.deletedAt`) → the existing `retention-purge` cron (`retention.ts:9-42`) hard-deletes those expenses and their attached R2 objects via `ctx.storage.delete(storageId)` after `RETENTION_DAYS` (90 days). `deleteAccount` does **not** delete receipts directly; the cron does. `receiptUploads` rows for purged receipts should also be cleaned up (currently they are not — the implementation should add this). Multi-member scope: `deleteAccount` only soft-deletes expenses where `enteredBy === userId` (`orgs.ts:1090-1094`); receipts attached to other members' expenses remain until those members also delete. This is intentional — GDPR scopes erasure to the data subject's own data. |
| SC-14 | Subscription-lapse quota behaviour: on `customer.subscription.deleted` (`subscriptions.ts:361-381`), the quota shrinks (or new uploads are blocked at the lapsed tier's quota); existing receipts are retained read-only (no auto-purge); the `subscriptionRole` and `storageQuotaBytes` downgrade is applied server-side in the webhook. The spec must define the lapsed quota (e.g. block new uploads, retain existing) so there is no retention-without-lawful-basis risk. |
| SC-15 | The file table (§5) and §4.5 must reference `convex/functions/uploadReceipt.ts` (where `uploadReceipt` lives), not `convex/functions/expenses.ts`. |

### 4.9 Image compression (client-side, pre-upload)

**Purpose.** Receipt images are high-contrast photographs of paper — not colour photos. They compress aggressively with no loss of receipt readability. Compression directly extends the storage quota: at ~130 KB/receipt (WebP, 1200px, grayscale), 1 GB holds ~7,700 receipts (21+ years at 3/week), versus ~2,000 at the current ~500 KB. This makes the 1 GB paying quota effectively unlimited for the vast majority of users and ensures the "upgrade to Pro" upsell is genuinely optional, not a necessity.

**Current state (as of 13-December-2026).** `app/utils/imageUtils.ts` has a `preprocessImage(file: File): Promise<string>` function (line 74) that:
- Resizes to `MAX_WIDTH = 1200`px (line 1)
- Applies `ctx.filter = "grayscale(100%) contrast(110%)"` (line 89) — receipts are paper, not colour photos
- Re-encodes as JPEG at `QUALITY = 0.9` (line 2)
- Canvas re-encode naturally strips EXIF metadata (GPS, device IDs) — resolves security finding HS-006
- Returns base64 string for upload

However, the **upload path** (`app/composables/useGoogleOCR.ts:177-190`) sends the OCR *tiling frames* (`buildFramesForFile`, line 108), which use a less aggressive setting:
- `MAX_IMAGE_WIDTH = 2000px` (line 77) — larger than `preprocessImage`'s 1200px
- JPEG at `0.85` quality (line 141) — lower quality for OCR, but no grayscale
- No grayscale/contrast filter — OCR frames preserve colour for Google Vision

The compressed image stored in R2 is the OCR frame, not the `preprocessImage` output. D31 routes the *stored* image through `preprocessImage` (or its WebP successor) while leaving the OCR frame path unchanged — OCR gets its own frames, storage gets the smaller one.

**Implementation — 3 layers, all client-side, stable, secure:**

#### Layer 1: Route stored image through `preprocessImage` (no new dependency)

Before the `uploadReceipt` action call (`useGoogleOCR.ts:182`), compress the selected file through `preprocessImage`:
- Input: `File` from the camera/photo picker
- Output: base64 string (1200px, grayscale, JPEG 0.9, EXIF stripped)
- Upload the compressed base64 to `uploadReceipt` as the *stored* image
- OCR frames are still generated from the original file for Google Vision (unchanged)
- `receiptUploads.sizeBytes` = `new Blob([compressed]).size` (actual compressed bytes)

Expected size: ~200 KB per receipt (down from ~500 KB). 1 GB holds ~5,000 receipts.

#### Layer 2: Encode as WebP instead of JPEG (~25-35% further reduction)

Replace `canvas.toDataURL("image/jpeg", QUALITY)` in `preprocessImage` with `canvas.toBlob(cb, "image/webp", 0.8)`:
- WebP is supported in 97%+ of browsers (caniuse, December 2026): all Chromium, Firefox 65+, Safari 14+ (iOS 14+, macOS 11+). The app already targets modern browsers (Nuxt 4, ES modules, Convex SDK).
- For the ~3% of browsers without WebP: feature-detect via `canvas.toBlob(cb, "image/webp")` — if the blob type is not `image/webp`, fall back to JPEG. The `HTMLCanvasElement.toBlob` API returns `null` or a wrong-type blob on unsupported formats; a one-line guard handles it.
- Receipts at WebP 0.8 are visually indistinguishable from JPEG 0.9 at 25-35% smaller size.

Expected size: ~130 KB per receipt. 1 GB holds ~7,700 receipts.

#### Layer 3: Track `sizeBytes` on upload for accurate quota

The `uploadReceipt` action (`useGoogleOCR.ts:182`) returns `{ storageId }`. After storing, the action computes `new Blob([compressedBase64]).size` and writes it to `receiptUploads.sizeBytes` alongside the existing `storageId`, `orgId`, `uploadedBy`, `expenseId`, `createdAt`. The `getStorageUsage` query then sums `receiptUploads.sizeBytes` for the org (excluding soft-deleted uploads where `deletingAt` is set).

**Stability assessment.** All three layers use the Canvas API (`HTMLCanvasElement`, `CanvasRenderingContext2D`, `toBlob`, `toDataURL`) — the most stable image API in the browser, 10+ years of support across all major browsers. No npm dependency. No external service. No network call. The compression runs entirely in the browser, same origin.

**Security assessment.** Client-side canvas compression introduces no new network surface, no third-party code, no external dependency. The canvas re-encode strips EXIF metadata (HS-006) as a side effect — the canvas only preserves pixel data, not metadata. No additional attack surface. The compressed image is the same content, smaller — no content transformation that could introduce vulnerabilities.

**Effectiveness assessment.** For receipts (high-contrast paper photos), grayscale + 1200px + WebP 0.8 is visually lossless and 5-10x smaller than the raw phone photo. 1200px is sufficient — receipts are perfectly readable at that resolution (a typical receipt is 80mm wide; at 1200px that's ~380 DPI, well above the 300 DPI print standard). OCR accuracy is unaffected because OCR receives its own frames (unchanged path), not the compressed storage image.

**Compression pipeline summary (for future developers):**

```
Phone camera (raw JPEG/HEIC, ~3 MB, with EXIF)
  │
  ├─→ OCR path (unchanged): buildFramesForFile() → 2000px JPEG 0.85 frames → Google Vision
  │
  └─→ Storage path (D31): preprocessImage() → 1200px WebP 0.8 grayscale → ~130 KB, EXIF stripped
        │
        ├─→ uploadReceipt action → R2 object (the compressed image)
        └─→ receiptUploads.sizeBytes = actual compressed bytes → quota meter
```

**Files to modify:**

| File | Change |
|---|---|
| `app/utils/imageUtils.ts` | Add `preprocessImageWebP(file: File): Promise<{ base64: string; contentType: string; sizeBytes: number }>` — WebP version of `preprocessImage` with feature detection and JPEG fallback. Update `compressImage` and `preprocessImage` to use WebP where available. |
| `app/composables/useGoogleOCR.ts` | After OCR frames are built, compress the selected file via `preprocessImageWebP` and upload the compressed result to `uploadReceipt` as the *stored* image. Pass `sizeBytes` through to the action. |
| `convex/functions/uploadReceipt.ts` | `uploadReceipt` action (line 166): accept and store `sizeBytes`; write to `receiptUploads.sizeBytes` alongside `storageId`. Extend `ALLOWED_TYPES` (line 8) to include `image/webp` (SC-11). Add server-side EXIF stripping or rejection for PNG/HEIC/WebP (SC-10) — the existing `stripExifJpeg` (line 121-164, called at line 209) covers JPEG only; for other formats, either strip server-side or reject images with surviving EXIF. |
| `convex/schema.ts` | `receiptUploads`: add `sizeBytes: v.optional(v.number())`. |

**EXIF stripping — defence in depth (HS-006).** The existing `stripExifJpeg` (`uploadReceipt.ts:121-164`) strips EXIF from JPEG inputs server-side. The client-side canvas re-encode (§4.9 Layer 1) also strips EXIF as a side effect. For WebP, PNG, and HEIC inputs, the server-side `stripExifJpeg` is a no-op (it only handles JPEG). SC-10 requires the implementation to either: (a) add a server-side EXIF stripper for all accepted formats, or (b) reject non-JPEG images whose stored bytes still carry EXIF after server-side processing. The client-side canvas strip is not sufficient alone — a malicious client can call the `uploadReceipt` action directly, bypassing the browser canvas. The server-side strip (or rejection) is the security control; the client-side strip is a performance optimisation (smaller upload) and a defence-in-depth layer.

**Why not server-side compression?** Convex actions run in a V8 isolate without `canvas` or image-processing libraries. Adding a server-side compression dependency (e.g. `sharp` via a separate Node service) would add infrastructure, latency, and cost. Client-side compression is free, instant, and uses the user's device — the right architecture for a SaaS that wants to minimise server compute. (EXIF *stripping* is a separate concern from *compression* — see the paragraph above; stripping must be server-side, compression is client-side.)

**Why not lossless?** Lossless compression (PNG, WebP lossless) would produce 2-5 MB files for receipts — larger than the raw JPEG. Lossy compression at high quality (0.8-0.9) is the correct trade-off for paper photographs: the human eye cannot distinguish 0.9 quality from lossless on a receipt, and the file is 10-20x smaller.

## 5. Files Created/Modified

| Path | Action |
|------|--------|
| `convex/schema.ts` | Add `orgs.storageQuotaBytes`, `receiptUploads.sizeBytes`; optional `storageQuotaOverrides` table |
| `convex/functions/orgs.ts` | Add `getStorageUsage` query |
| `convex/functions/uploadReceipt.ts` | Extend `uploadReceipt` (line 166) with quota gate (SC-1, SC-2); accept and store `sizeBytes`; extend `ALLOWED_TYPES` (line 8) to include `image/webp` (SC-11); add server-side EXIF stripping or rejection for non-JPEG formats (SC-10) |
| `convex/functions/expenses.ts` | Add `deleteReceiptFromStorage` mutation (admin-gated, inline R2 deletion per SC-9); add `downloadAllReceipts` action (org-scoped per SC-7) |
| `convex/functions/email.ts` | Add `renderStorageWarningEmail` template |
| `convex/crons.ts` | Add `storage-warning-check` daily cron (or extend `retention-purge`) |
| `convex/functions/shared_constants.ts` | Add `STORAGE_QUOTA_PAYING_BYTES`, `STORAGE_QUOTA_PRO_BYTES`, `STORAGE_WARNING_THRESHOLDS` |
| `app/utils/imageUtils.ts` | Add `preprocessImageWebP` (WebP encoding with JPEG fallback); update `preprocessImage` and `compressImage` to use WebP where available |
| `app/composables/useGoogleOCR.ts` | Route stored image through `preprocessImageWebP` before `uploadReceipt`; pass `sizeBytes` |
| `app/components/ReceiptViewer.vue` | Add "Download" button |
| `app/pages/settings.vue` | Replace `receiptRetention` dropdown with storage meter; add "Download all", "Delete image", "Upgrade" actions |
| `app/composables/useStorage.ts` | New composable wrapping `getStorageUsage` + `downloadAllReceipts` |

## 6. Dependencies

- D24 — Commercial Model (subscription tiers, `subscriptionRole`)
- D26 — Stripe checkout (`subscriptions.ts` for upgrade flow)
- D22 — Notification preferences (email toggle for storage warnings)
- D28 — Account deletion (right to erasure via `deleteAccount`)
- D30 — `requireAuthenticatedOrgFor` (org-scoped auth for storage queries)

## 7. Blocks

- (none — implementation of flows 4.47/4.49/4.51/4.52/4.53/4.54 follows this proposal's review and the user's further ideation)

## 8. Open Questions

| ID | Question | Status | Resolution Owner | Target Phase |
|----|----------|--------|------------------|--------------|
| P31-Q1 | Should the storage warning email be a digest (all receipts approaching threshold) or a single "you're at X%" alert? | Open | frontend-engineer | Phase 2 — Default: single percentage alert; digest if the user asks for receipt-level detail |
| P31-Q2 | Should the bulk download ZIP include expense metadata (CSV/JSON) alongside receipt images, or images only? | Open | frontend-engineer | Phase 2 — Default: images only; metadata export is a separate flow (GDPR data export via D28 `deleteAccount` already includes structured data) |
| P31-Q3 | Should the "Delete receipt image" action require a confirmation dialog, and should it warn that the image cannot be recovered after deletion? | Open | frontend-engineer | Phase 2 — Default: yes confirmation + irrecoverable warning; aligns with destructive-action UX |
| P31-Q4 | Should the storage quota be per-household (`orgId`) or per-subscriber (the paying user across all their households)? | Open | product | Phase 2 — Default: per-household; receipts are household data. If a paying user has multiple households, each gets its own quota. Revisit if multi-household users report friction. |
| P31-Q5 | Should the `storageQuotaOverrides` table (platform-admin grants) be implemented in this slice or deferred? | Open | backend-engineer | Phase 2 — Default: defer; implement only if a user needs a manual override before the Pro tier exists |

## 9. Cross-References

- `spec-gaps.md` open question `INV-Q1` (§6) — receipt retention; resolved by this proposal (storage quota replaces time-based retention).
- `spec-gaps.md` open question `INV-Q2`, `INV-Q3` — already resolved by D30.
- `USER_FLOW_INVENTORY.md` flows 4.47 (revised), 4.49, 4.51, 4.52, 4.53, 4.54 (new).
- `supporting-docs/reviews/file-storage-security-review.md` — security finding HS-002 (R2 receipt retention); HS-003 (IDOR on `getReceiptUrl`); HS-006 (EXIF/metadata stripping); HS-001 (auth on `uploadReceipt`).
- `docs/2-development/04-implemented/d24-commercial-model.md` — subscription tiers.
- `docs/2-development/04-implemented/d26-*.md` — Stripe checkout.
- `docs/2-development/04-implemented/d22-*.md` — notification preferences.
- `docs/2-development/04-implemented/d28-*.md` — account deletion (right to erasure).
- `docs/2-development/04-implemented/d30-per-membership-preferences.md` — `requireAuthenticatedOrgFor` (org-scoped auth for storage queries).
- R2 pricing: https://developers.cloudflare.com/r2/platform/pricing/ (egress free, $0.0185/GB-month Standard storage — the post-1-January-2027 published rate).
- Convex pricing: https://www.convex.dev/pricing (file storage $0.03/GB-month, egress $0.12/GB).

## 10. Key Decisions

| ID | Decision | Rationale |
|---|---|---|
| D1 | Storage quota model replaces time-based retention | Auto-purge is punitive; indefinite storage within quota is a "sticky" value-add. The subscriber controls their data lifecycle (keep, download, delete, upgrade). |
| D2 | No free tier; every user pays | The product is a paid SaaS; no free tier exists. Quota is set by subscription tier. |
| D3 | Quota is per-household (`orgId`), not per-user | Receipts are shared household data; per-user quotas create impossible conflicts on shared receipts. |
| D4 | No upfront R2 allocation; pay only for bytes stored | R2 bills on `stored_bytes × rate`; no reserved capacity. The `storageQuotaBytes` is an app-level feature gate, not an R2 bucket limit. We don't pay for unused space. |
| D5 | R2 egress is free; downloads cost nothing | Both individual and bulk downloads stream from R2 via signed URLs — no Convex or R2 egress charge. The only cost is storage ($0.0185/GB/month) and Class B reads ($0.36/million, 10M free). |
| D6 | Bulk download satisfies GDPR Art 20 (data portability) | The subscriber can export all their receipt images at any time. The existing `deleteAccount` (D28) satisfies Art 17 (right to erasure) with structured-data export before purge. |
| D7 | HS-002 resolved: no retention period, indefinite within quota | Lawful basis: contract necessity (subscriber pays for storage). No auto-purge. The subscriber deletes or upgrades; the system never silently removes data. |
| D8 | The paying subscriber (household admin) owns the storage decision | They set the tier, see the meter, delete to free space, or upgrade. Non-admin members can download (read access) but cannot delete or change the quota. |
| D9 | Deleting a receipt image preserves the expense data | The image is high-PII supplementary evidence; the structured expense (amount, date, category, notes, split) is the household's tracking history. Deleting the image frees storage without losing the financial record. |
| D10 | The `receiptRetention` dropdown (settings.vue:698) is replaced by the storage meter | The original flow 4.47 concept (set a retention period) is superseded. The dropdown was a dead in-memory `ref("forever")` with no backend wiring; it becomes the live storage meter + download/delete/upgrade actions. |
| D11 | Client-side WebP compression (1200px, grayscale, WebP 0.8) before R2 upload | Receipts compress 5-10x with no loss of readability: ~130 KB vs ~500 KB. Makes 1 GB hold ~7,700 receipts (21+ years at 3/wk). Stable (Canvas API, 10+ years), secure (same-origin, EXIF stripped, no network surface), effective (visually lossless for paper). No npm dependency, no external service, no server compute. |
| D12 | OCR frames are separate from the stored image | OCR gets its own 2000px JPEG 0.85 frames (for Google Vision accuracy); the stored R2 image is the compressed 1200px WebP. The two paths are independent — compression never affects OCR quality. |
| D13 | Lossy compression (not lossless) for receipts | Lossless would produce 2-5 MB files (larger than raw). Lossy at 0.8-0.9 quality is visually indistinguishable on paper photographs and 10-20x smaller. Correct trade-off for high-contrast paper images. |

## 11. Lifecycle Report

| Date | Action | Details |
|------|--------|---------|
| 13-December-2026 | Created in `01-draft` | Spec Plan Summary presented; proposal written |
| 13-December-2026 | Spec review | spec-reviewer: CHANGES-REQUIRED → fixed (security-engineer handoff added, `buildFramesForFile` citation corrected, D30 added to `depends_on`) |
| 13-December-2026 | Security review (trigger 4, spec-level) | security-engineer: CHANGES-REQUIRED → fixed (SC-1–SC-15 added to §4.8a; erasure path corrected; R2 deletion mechanism specified; quota-bypass channels blocked; billing-state integrity pinned to webhook; subscription-lapse specified; EXIF server-side enforcement; WebP in `ALLOWED_TYPES`) |
| 13-December-2026 | Roadmap + review queue warnings fixed | 23 "not referenced in roadmap" warnings resolved (full paths); review queue updated with D30/D31 active entries |
| 13-December-2026 | Promoted to `02-in-progress` | Implementation started |
| 13-December-2026 | Implementation complete | Backend: schema, constants, `getStorageUsage`, `deleteReceiptFromStorage`, `downloadAllReceiptUrls`, `uploadReceipt` quota gate + WebP, `renderStorageWarningEmail`, `scheduleStorageWarning` cron. Frontend: `preprocessImageWebP`, `useStorage` composable, `ReceiptViewer.vue` download button, `settings.vue` storage meter. Tests: 10 SC tests passing |
| 13-December-2026 | Promoted to `03-ready-for-review` | `npm run lint` 0 errors; `npm run docs:lint` 0 errors 0 warnings; `npx tsc --noEmit -p convex` 0 errors; 51 D30+D31 tests passing |
| 13-December-2026 | Big Three review (round 1) | implementation-reviewer: Needs revision (empty `to: []`); security-engineer: Needs revision (SC-10 EXIF, SC-4 Pro quota); test-engineer: Needs revision (9/15 SCs untested) |
| 13-December-2026 | Round 1 fixes | SC-10: added `hasExifInPng` + `hasExifInWebp` EXIF detection; SC-4: added `STORAGE_QUOTA_PRO_BYTES` in `handleCheckoutCompleted`; SC-14: lapse downgrade in `handleSubscriptionDeleted`; SC-13: `purgeExpiredExpenses` cleans up `receiptUploads` rows; sendEmail: resolved admin emails via `clerkRequest`; `isAllowedFileType`: added `image/webp`; expanded tests 10→21 |
| 13-December-2026 | Big Three re-review (round 2) | implementation-reviewer: Needs revision (HEIC EXIF gap, scheduler growth, trial quota); security-engineer: Needs revision (NF-1 HEIC, NF-2 trial); test-engineer: Needs revision (false positives F1/F2, untested F3 SC-13) |
| 13-December-2026 | Round 2 fixes | HEIC removed from server `ALLOWED_TYPES` (client canvas converts); `scheduleStorageWarning` self-reschedule removed; Pro quota set unconditionally on checkout (not just `active`); `useStorage.ts` uses `useConvexClient()`; download filenames derive extension from blob type; mock false positives fixed (filter callback invoked); SC-13 test added (purge cleanup); tests expanded 21→22 |
| 13-December-2026 | Promoted to `04-implemented` | `npm run lint` 0 errors; `npm run docs:lint` 0 errors 0 warnings; `npx tsc --noEmit -p convex` 0 errors; 63 D30+D31 tests passing (22 D31 + 41 D30) |