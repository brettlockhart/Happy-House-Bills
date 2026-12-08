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
- **Pricing model:** $48/year per subscriber (one sub = all households + all members). No free tier. 14-day trial (no card, no OCR).
- **No OCR in trial:** AI compute gated behind payment to prevent bot farm abuse
- **OCR quota:** 100 scans/month included, $2 per 50 overage. 10/hour rate limit.
- **No-install invite link:** consent screen before showing any data, guest view = balance only
- **Privacy levels:** full, balance-only, your-share-only (admin-controlled)
- **Receipt images:** never shown to non-subscribed users
- **Priority:** Medium — when transitioning from beta to paid
- **Details:** See `docs/PRIVACY_PRICING.md` and `docs/STRIPE_SUBSCRIPTION.md`

### Security Hardening & Breach Response
- **Priority:** High — before public launch
- **Details:** See `docs/SECURITY_HARDENING_PLAN.md`
- **Service configuration:** Cloudflare WAF + rate limiting, Convex audit logs, OpenRouter spend limits, Resend daily limits, GitHub secret scanning + Dependabot
- **Breach detection:** Automated alerts (Cloudflare, UptimeRobot, OpenRouter, Resend), weekly manual monitoring, `authSecurityEvents` table
- **Breach response:** Rotate keys → force password reset → notify within 72h → audit scope → document → report to authorities
- **Security audits:** Weekly (auth logs), monthly (npm audit, Cloudflare WAF), quarterly (API key rotation), annually (full code review)
- **Disaster recovery:** Convex automatic backups, GitHub code backups, RTO < 1h for outages, RTO < 24h for data corruption
- **User communication:** Email (Resend), app banner, in-app notifications, segmentation by role/subscription/breach scope
- **Export verification:** Require email verification code before allowing data export (prevents compromised account data exfiltration)
- **Google Gemini API:** Use Paid Services tier (Cloud Billing) for no-data-retention terms; TOS discloses AI processing; user responsible for redacting PII on receipts
- **App analytics vs user analytics:** App analytics = aggregate, anonymised, no PII (appMetrics table). User analytics = per-user data visible only to that user. Separate concerns.

### Legal Compliance (all allowed jurisdictions)
- **Priority:** High — before public launch
- **Details:** See `docs/LEGAL_COMPLIANCE.md`
- **Privacy Policy:** Required for all jurisdictions (what we collect, why, who we share with, retention, user rights, AI disclosure, "we don't sell data")
- **Terms of Service:** Required for all jurisdictions (voluntary tool, no third-party sharing, AI disclosure, breach notification, data retention, pricing changes, limitation of liability, export, deletion, support data, Quebec/CCPA rights, export verification)
- **Data Processing Agreements:** DPAs with Google (Gemini), Resend, Convex, Stripe — required for EU/UK/Brazil users
- **Quebec Law 25:** Explicit consent, right to deletion, right to export (already built)
- **CCPA (California):** "Do Not Sell My Personal Information" statement + privacy policy (we don't sell, but must say so)
- **CASL (Canada):** Unsubscribe mechanism in all commercial electronic messages
- **EU AI Act:** AI transparency disclosure (OCR uses AI; users informed; AI may make errors; users must review)
- **GDPR (EU/UK):** Lawful basis, DPA with processors, 72-hour breach notification, data subject rights, privacy by design
- **Australian NDB:** 72-hour breach notification to OAIC
- **Important correction:** Privacy law applies based on where the USER is, not where the company is. Must comply with GDPR/CCPA/PIPEDA regardless of being a Canadian company. (Tax law is different — see `docs/STRIPE_SUBSCRIPTION.md`.)
- **Goal:** Let users export their data from any competing app and import it into TallyDuo
- **Primary target:** Splitwise (CSV export, ~5M users)
- **Secondary targets:** Tricount (CSV), Settle Up (CSV), generic spreadsheet (any CSV)
- **Phase 2:** OurFamilyWizard (PDF parsing/OCR)
- **Flow:** Export from competitor → upload CSV to TallyDuo → auto-import expenses, splits, settlements
- **Fields mapped:** Date, description, category, cost, currency, paid by, split %
- **Category mapping:** Match by name, create new for unmatched
- **Paid-by mapping:** Match by email to household member, default to current user
- **Acquisition value:** "Splitwise alternative with free migration" — #1 search term for unhappy Splitwise users
- **Implementation:** CSV parser + batch import Convex action + preview UI + Settings "Import from another app"
- **Priority:** High — biggest acquisition channel before paid marketing
- **Pitch:** "Switch from Splitwise in 2 minutes. Export, upload, done."
- **Details:** See `docs/MIGRATION_IMPORT.md`

### User Communication & Support
- **Priority:** Medium — before launch (TOS), Phase 2 (tools)
- **Details:** See `docs/COMMUNICATION_SUPPORT.md`
- **Transactional emails:** Already built (verification, reset, settle-up reminders) via Resend
- **Product announcements:** App banner (dismissible) + email for important ones (pricing, security)
- **Customer support:** Phase 1 = email (support@tallyduo.com); Phase 2 = shared inbox (Front/Help Scout); Phase 3 = full suite (Intercom/Zendesk)
- **Support data collection:** TOS discloses that we store email + message content for support; we do NOT access financial data for support
- **Segmentation tools:** Admin tool to send to all / affected / admins / subscribers / trial / churned / by household type / by region
- **In-app notifications:** `notifications` table + NotificationBell (partially built); admin can send to segments
- **Export verification:** Require email code before export (protects against compromised accounts)
- **TOS clauses needed:** 7 clauses (support data, transactional emails, announcements, security incidents, AI disclosure, export verification, analytics)

### Google Gemini Paid Services API Setup
- **Priority:** High — before any user scans a receipt
- **Action:** Create Google Cloud project with billing account (even $1) to qualify for Paid Services terms
- **Benefit:** No data retention for model training, no human review, processed per DPA
- **Cost:** Same pricing as free tier — it's a terms change, not a price change
- **Current status:** Using OpenRouter → Gemini free quota (Google may retain data). Switch to Paid tier key.
- **TOS clause:** Discloses AI processing, user responsible for redacting PII on receipts

### Open Questions (further research/decisions needed)
- [ ] Email marketing tool (Resend broadcasts vs ConvertKit/Mailchimp/Beehiiv)
- [ ] Support tool selection (Front vs Help Scout vs Crisp vs Intercom) — revisit at 200+ users
- [ ] SMS for critical alerts (Twilio) — is email sufficient?
- [ ] In-app chat widget — or redirect to email?
- [ ] Data Processing Agreement (DPA) for EU users — template needed
- [ ] Cyber insurance — revisit at 100+ paying users
- [ ] Privacy policy generator (Termly/Iubenda) vs custom — before launch
- [ ] Cookie consent banner — depends on whether we add third-party analytics
- [ ] GDPR data request form — is Settings export sufficient?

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