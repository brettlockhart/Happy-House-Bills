# App Admin Console — Access Workflow

Last updated: 26-December-2026

This documents how app-level administrators (`/int/aa`) are bootstrapped, sign in, are promoted
or demoted, and how the dedicated-admin separation is enforced. It complements the admin summary
in root `AGENTS.md` and the maintenance log.

## Principles

- **App admin is an app-level role, not a household role.** App admins manage users, sessions,
  security settings, OCR quotas, subscriptions, invites and audit logs across TallyDuo. Household
  admins (`memberships.role`) manage one household and are a separate concept.
- **Dedicated admin accounts only.** An app-admin account must never be used as someone's personal
  household account. App-admin accounts are blocked from household authentication/data helpers,
  onboarding/org creation, invite acceptance and household membership access. Promoting a user who
  still has an active household membership is rejected until the membership is removed.
- **Admin identity is Better Auth-native.** Admin access comes from a verified Better Auth user
  whose email is in the `ADMIN_EMAILS` Convex environment allowlist and/or whose
  `userProfiles.role` is `"admin"`. The dev bypass is never honoured.
- **Username + password + 2FA for admins.** Email is used for verification, password recovery,
  `ADMIN_EMAILS` allowlisting and transactional/security notifications — not for routine admin
  sign-in once a username exists.

## Enabling the bootstrap admin (terminal-first)

App admins are never created through the main app or `/int/aa` forms. Public sign-up is blocked
for admin emails and usernames can only be set by an administrator. `ADMIN_EMAILS` is optional
break-glass allowlisting; terminal bootstrap grants the admin role directly via `userProfiles.role`.

1. Ensure `BETTER_AUTH_SECRET`, `SITE_URL` and `CONVEX_SITE_URL` (built-in) are configured on the
   Convex deployment; `npm run deploy:preflight` checks these. Remove any existing normal account
   for the admin email first.
2. From an authenticated operator terminal run:
   ```bash
   npx convex run admin:bootstrapAdmin '{"email":"be-services@tallyduo.com","username":"ops7f3k9"}'
   ```
   It validates email/username, creates the Better Auth identity with an unusable random password,
   sets the username and `userProfiles` `{ role: "admin", status: "active", mustChangePassword: true }`,
   sends a verification email via Resend (the random password is never shared), and audits it.
3. Click the verification link first. Better Auth `afterEmailVerification` then sends the one-time
   setup (password reset) email. Set your own password; the password-change hook marks the email
   verified and clears `mustChangePassword`.
4. Sign in at `https://tallyduo.com/int/aa` with **username + your new password**.
5. The gate enforces **2FA enrolment** (TOTP URI/secret + backup codes).
6. The console loads. Email sign-in is rejected for admin accounts with a username (generic
   “Invalid email or password”); admins sign in with **username + password + TOTP**.

## Admin sign-in and gate states (`/int/aa`)

- **Signed out:** dedicated admin sign-in form. Enter the admin username (or a bootstrap email for
  an account that has not set a username yet), password, then the 2FA challenge if enabled.
- **Signed in, no username:** “Choose your admin username” gate. Saving calls Better Auth
  `updateUser({ username })`.
- **Signed in, no 2FA:** “Enable two-factor authentication” gate before the console loads.
- **Signed in non-admin:** generic “You don't have access to this page.” with sign-out.
- **Signed in app admin on a household page:** `app.vue` redirects to `/int/aa`.

Admin sessions also require a valid Better Auth session for every admin endpoint; destructive
actions (delete, purge, archive, disable, session revoke, admin role change, 2FA reset, auth
settings) require a session created within the **last 15 minutes**, otherwise the admin must sign
out and back in. Sign-in and 2FA verification are rate-limited to 5 attempts per 60 seconds using the component
database `rateLimit` table (durable across Convex isolates) with `cf-connecting-ip` trusted behind
Cloudflare `trustedProxies`; admin username sign-in also has a durable per-username throttle.
`/is-username-available` is disabled to prevent username enumeration.

## Adding more app admins

- **Preferred (DB role):** in `/int/aa → Users`, choose **Make Admin** for a verified user who has
  **no active household memberships**. They appear in the **Admins** tab and must choose a username
  and enrol 2FA at `/int/aa` (signing in with email as a bootstrap, or username once set). They
  cannot use the main household app while they are an app admin.
- **Environment allowlist:** add the email to `ADMIN_EMAILS` on the Convex deployment. The account
  must still be a verified Better Auth user. Env-managed admins cannot be demoted, disabled,
  archived, deleted or purged from the console; remove the email from `ADMIN_EMAILS` first.
- **Removing an admin:** demote from the **Admins** tab (fresh session required; the last usable
  admin cannot be removed — a usable admin is active, email-verified and 2FA-enabled). Env-managed
  admins must be removed from `ADMIN_EMAILS`. Removing an admin role does not automatically delete
  the account; the account can then join/create a household as a normal user.

## 2FA, recovery and settings

- 2FA is authenticator-app TOTP plus single-use backup codes (not emailed OTP). Users can
  enable/disable 2FA and view backup codes in **Settings**, and `/int/aa` handles first-time
  enrolment.
- An admin can reset another user's 2FA from the user action menu (**Reset 2FA**): fresh session
  required, target's sessions are revoked, legacy TOTP cleared, audited, and admins are alerted.
  Self-reset via the admin console is blocked; use Settings.
- Lost password: use the normal **Forgot password?** flow by email; once the account has a
  username, the reset link still works, then sign in at `/int/aa` with the username + new password
  + 2FA.
- Lost email access: an admin cannot recover the account without the email inbox; use another app
  admin or update `ADMIN_EMAILS` / the account through Better Auth recovery. Plan inbox access with
  strong controls.

## Audit, alerts and reports

- Every admin mutation and `admin.createUser` writes an `adminAuditLog` row (actor, action, target,
  summary, before/after state, outcome). Action-based operations record a `pending` row before the
  external call and complete it as `completed` or `failed`. The Audit tab shows outcome badges,
  filters by admin via **View audit**, and exports CSV.
- Admin alerts are emailed to verified active admins with 2FA enabled on high-impact actions
  (promote/demote, delete, purge, 2FA reset, revoke other admin sessions, invite mismatch).
- A weekly admin report is emailed Mondays 08:00 UTC; **Send admin report now** in Overview sends
  it on demand (audited, rate-limited).
- Audit rows older than `ADMIN_AUDIT_RETENTION_DAYS` (default 365) are archived as a CSV to Convex
  file storage (`adminAuditArchives`; `admin.listAuditArchives` returns download URLs) and then
  pruned by a daily cron.

## Troubleshooting

- **No password / cannot sign in first time:** the account must be created via main-app sign-up
  with the allowlisted email and verified; `ADMIN_EMAILS` alone does not create credentials.
- **Verification email missing:** check spam and the Convex deployment's `RESEND_API_KEY` /
  `RESEND_FROM_EMAIL`; an admin can resend verification from the Users tab once inside.
- **Email login rejected:** the account has a username; sign in at `/int/aa` with the username
  instead (password reset by email is still allowed).
- **“Recent re-authentication is required”:** sign out and sign in again; destructive actions
  require a session under 15 minutes old.
- **Blank `/int/aa` page:** hard refresh/clear cached service worker; check the browser console for
  chunk/runtime errors and confirm the latest Cloudflare Pages deployment is live.

## Future hardening

- Separate admin subdomain behind Cloudflare Access/SSO or passkeys (strongest phishing/brute-force
  protection).
- Consent-scoped, read-only Support view instead of full impersonation.
- Granular admin roles (`owner`, `operator`, `support`) and emergency admin lockdown.
