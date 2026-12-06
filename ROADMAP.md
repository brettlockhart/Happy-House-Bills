# Roadmap & Future Actions

## Product Direction

Happy House Bills is a **couples-only** expense sharing app. One household, two people, one currency. Group features have been removed to keep the product focused and avoid the complexity of multi-member splitting, multi-currency reconciliation, and group dynamics.

## Design Principles (apply to all future features)

All data collected by the app should be:

1. **Anonymisable** — user IDs can be stripped, leaving aggregate patterns
2. **Region-aware** — always capture timezone/region, not just user
3. **Time-stamped** — recency-weighted, so trends emerge over time
4. **Couples-focused** — every feature should work for two people sharing a household

## Data Value for Acquisition

The data we're gathering is structured to be analytically valuable, not just user-facing. Each future feature should consider:

- Store-level price data (line items with store + price + category) — tracks inflation per item, per store, per region
- Category spend patterns — household budget benchmarks for couples
- Receipt metadata (ocrRawText, store, date, total) — receipt text corpus for ML training (with anonymisation)
- OCR accuracy metrics (ocrConfidence, corrections) — model performance benchmarks
- Tax/GST patterns — tax-inclusive vs tax-exclusive by region, GST rates by category
- Date disambiguation learning — regional date convention patterns by merchant (already built)
- Price trend tracking — recurring item price history and inflation index

## Future Actions

### Price Trend Tracking (completed)
- [x] Track recurring items across receipts ("You've bought Milk 12 times, avg $3.50, latest $4.20")
- [x] Inflation index per item, per store, per region
- [x] Analytics page section with sparklines, price change %, and range

### Production Deployment
- Set up Cloudflare Workers deploy (`CLOUDFLARE_API_TOKEN`)
- Configure custom domain
- Deploy Convex to production deployment
- **Priority:** High
- **Blocker:** Requires `CLOUDFLARE_API_TOKEN` and domain decision

### Auth Migration: Clerk → Better Auth
- Migrate from Clerk to Better Auth (self-hosted on Convex)
- Full in-app OAuth for Google, Apple, Facebook, X (no external scripts, no Clerk UI)
- Email/password via argon2id hashing
- Session management in Convex database
- **Prerequisite:** Obtain OAuth credentials from Google, Apple, Facebook, X
- **Priority:** High — after OAuth credentials obtained
- **Details:** See `docs/AUTH_MIGRATION_PLAN.md`, `docs/AUTH_CONFIG.md`, and `docs/ACCOUNT_RECOVERY.md`

### Auth Feature Roadmap (post-migration)
1. ~~Rate limiting sign-in/sign-up~~ ✅ Done
2. ~~Account lockout after 10 failed attempts~~ ✅ Done
3. ~~Password strength indicator~~ ✅ Done
4. ~~Show/hide password toggle~~ ✅ Done
5. ~~Admin password strength settings~~ ✅ Done
6. **Session management in Settings** — view active sessions, revoke from other devices
   - `authSessions` table already supports this
   - Settings page UI needed
7. **Password change in Settings** — change password while logged in
   - `setPassword` action exists, needs Settings UI
8. **Email change in Settings** — update email with verification
   - New action + verification flow needed
9. **TOTP 2FA enrollment** — QR code, verification, backup codes
   - Documented in `docs/ACCOUNT_RECOVERY.md`
10. **2FA sign-in flow** — TOTP code after password
11. **2FA disable/reset** — Settings UI for managing 2FA
12. **Passkeys/WebAuthn** — hardware key or platform authenticator
13. **Partner-verified recovery** — other partner confirms your identity
14. **Dual-approval sensitive actions** — both partners approve bank changes, partner removal
15. **Support-assisted recovery** — gov ID + selfie verification (when support team exists)
16. **Account recovery audit trail** — log all recovery events, notify both partners
17. **SSO (Google/Apple/Facebook/X)** — after obtaining OAuth credentials from each provider

### App-Level Admin Security
- **Admin route protection**: `/internal/admin` redirects non-admins to dashboard (404). Admin functions gated by `requireAdmin()` which verifies `ctx.auth.getUserIdentity()` + `authUsers.isAdmin`.
- **First-run admin bootstrap**: when no admins exist, first user to visit `/internal/admin` can claim admin (with confirmation). After first admin, bootstrap disabled.
- **Last-admin protection**: ✅ Done — cannot remove admin or delete the last admin (server + client enforced)
- **Admin 2FA required**: TOTP 2FA mandatory for accounts with `isAdmin: true`
- **Backup admin account**: create a second admin account with a different email as a failsafe. If primary admin email is lost, backup admin can promote/reset.
- **Admin session management**: longer or no-expiry sessions for admins (separate from user sessions). Admin sessions logged in `authSecurityEvents`.
- **Admin action audit trail**: all admin actions (delete user, promote/demote admin, change settings) logged to `authSecurityEvents` with `type: "admin_*"`.
- **Admin subdomain**: production admin at `admin.tallyduo.com` — separate deployment, no app code in the public-facing bundle. Different auth, IP allowlisting, MFA required. The public app (`tallyduo.com`) has zero admin code.
- **Admin password reset**: same "Forgot password?" flow as regular users, PLUS:
  - Failsafe: `npx convex run --inline-query` to set `isAdmin: true` on any user (database-level access, never locked out)
  - Recovery codes at sign-up (in roadmap item 3)
  - Backup admin account (different email)
- **Remove `HHB_DEV_BYPASS`**: once admin auth is fully tested, remove the dev bypass env var from the Convex deployment. All queries/mutations require real auth.
- **Priority:** High — before public launch

### Test Coverage Gaps
- Implement WCAG 2.1 Level AA compliance
- See `docs/ACCESSIBILITY.md` for full standards, current status, and implementation checklist
- **Priority:** High — all high-priority items should be done before public launch
- **Done:** Skip navigation link, role=alert on auth errors, aria-hidden on decorative icons, Escape key for dropdown, focus indicators, reduced motion, 44px touch targets, semantic HTML, form labels
- **Medium priority:** Focus management on modal open/close, focus trap in modals, aria-describedby linking errors to fields, aria-invalid on fields with errors, aria-busy on loading containers, table caption and scope on admin tables, heading hierarchy audit
- **Low priority:** prefers-contrast media query, prefers-color-scheme auto-detection alongside localStorage, aria-live on expense list updates
- Add tests for: `expenses.update`, `expenses.remove`, `expenses.getReceiptUrls`
- Add tests for: `orgs.updateBaseCurrency`, `orgs.getOrgCurrency`
- Add tests for: `dateLearning` module (recordCorrection, recordConfirmation, getProfile)
- Add tests for: `analytics.priceTrends` query
- Add tests for: `ReceiptViewer.vue` component
- Add tests for: edge cases (voided items, total mismatch, tax extraction, store suffix stripping)
- **Priority:** Medium

### Stripe Subscription Integration
- **Priority:** Medium — when freemium model transitions to paid
- **Currency display:** All ~90 currencies available globally (no restriction)
- **App access (free tier):** Global, no country restrictions
- **Paid subscription checkout:** Restrict by card country at the Stripe payment step
  - **Allowed countries:** US, Canada, UK, Australia, New Zealand, EU, Brazil, and all other countries except restricted (see below)
  - **Restricted (high fraud):** Nigeria, Ghana, Russia, Ukraine, Belarus
  - **Restricted (sanctions — blocked by Stripe anyway but prevent attempts at app level):** Iran, North Korea, Syria, Cuba, Crimea region, Donetsk/Luhansk regions
  - **Restricted (low revenue potential):** Afghanistan, Burundi, Central African Republic, Eritrea, Guinea-Bissau, Liberia, Libya, Mali, Somalia, South Sudan, Sudan, Vanuatu, Yemen
  - **Implementation:** Backend checks card country via Stripe payment_intent.country against BLOCKED_COUNTRIES list. Show "TallyDuo subscriptions are not available in your country yet" if blocked.
  - **Tax/VAT:** No collection required. TallyDuo is a Canadian company; foreign tax jurisdictions have no authority to compel tax collection for a business outside their jurisdiction. If their citizens choose to purchase from a Canadian business, that's their jurisdiction's concern, not ours.
  - **Stripe Radar:** Use built-in fraud detection as first layer
  - **Config:** `const BLOCKED_COUNTRIES = [...]` on backend, easy to add/remove as policies change
  - **Note:** This is a business policy decision, not a technical limitation. Stripe processes globally; the restriction is by choice to reduce fraud and support burden.

## Completed
- [x] Date learning algorithm with corrections + confirmations, recency decay, tiered confidence, timezone, store-specific profiles
- [x] Auto-categorisation with AI-suggested category from user's custom categories
- [x] Personal/exempt marking (expense-level + line-item-level)
- [x] Date format preference with ambiguous-date confirmation
- [x] Tax/GST/VAT extraction with global tax patterns
- [x] Receipt image viewing (lightbox)
- [x] Single currency per group with locale-aware Intl.NumberFormat
- [x] Price trend tracking in analytics (sparklines, % change, range)
- [x] Store name normalisation (variant suffix stripping)
- [x] Couples-only focus — removed group features and terminology
- [x] Security hardening (triple-agent code review)
- [x] OCR refinements (voided items as negatives, discounts, trailing minus signs)