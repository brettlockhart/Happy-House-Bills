# Happy House Bills — Agent Notes

Workflow, review gates, documentation lifecycle and code conventions are defined in
[`docs/AGENTS.md`](docs/AGENTS.md). Read that alongside this file.

## Current Stack and Deployment (23-December-2026)

- **Frontend:** Nuxt 4 / Vue 3 SPA (`ssr: false`) with the Nitro `cloudflare-pages` preset.
  Dashboard UI is HearthGrid (`docs/hearthgrid.md`), including uniform Grid cards and proper
  compact/medium/large List rows. Tests use Vitest/happy-dom and Playwright (`npm run test:e2e`).
- **Backend and data:** Convex. The current production/data backend is
  `https://marvelous-sparrow-497.convex.cloud` (configured in the untracked `.env.local` and used by
  the live Cloudflare Pages frontend). Do not switch the frontend to a different Convex deployment
  (for example `charming-malamute-876`) without an explicit data migration decision.
- **Authentication:** Better Auth via the official Convex component (`@convex-dev/better-auth`,
  registered in `convex/convex.config.ts`, server config in `convex/betterAuth.ts`, JWT provider
  in `convex/auth.config.ts`, HTTP routes in `convex/http.ts`, Vue client in
  `app/plugins/auth-client.client.ts` + `app/utils/auth-client.ts`). Convex deployment env requires
  `BETTER_AUTH_SECRET`, `SITE_URL` and `CONVEX_SITE_URL`; the Nuxt client requires
  `NUXT_PUBLIC_CONVEX_SITE_URL`. `createAuth` fails fast when those are missing, enables
  `requireEmailVerification: true`, and only adds `http://localhost:3000` to trusted origins for
  local `SITE_URL` values. `convex/auth.ts` resolves Better Auth identities first, enforces verified
  email and active `userProfiles` status for protected queries/mutations, and keeps a legacy
  `authSessions` fallback for old rows. Legacy `authUsers` profile metadata is supplemented by the
  Better Auth-keyed `userProfiles` table (role/status/subscription/preferences).
- **Admin access:** `/int/aa` (`convex/admin.ts` + `app/pages/int/aa.vue`) is a dedicated,
  Better Auth-native admin console and never honours the dev bypass. Admin identity must be a
  verified Better Auth user whose email is in the `ADMIN_EMAILS` Convex env allowlist and/or whose
  `userProfiles.role` is `"admin"`. App admins must have Better Auth two-factor authentication
  (`twoFactorEnabled`) enabled; the `/int/aa` gate handles sign-in, the 2FA challenge and 2FA
  enrolment. Destructive actions (delete/purge/archive/disable/session revoke/demote) also require
  a session created within the last 15 minutes. Every admin mutation and `admin.createUser` writes
  an immutable `adminAuditLog` entry. Configure `ADMIN_EMAILS` on the Convex deployment for
  bootstrap admins; admins can add test users via `admin.createUser` (Better Auth `signUpEmail`),
  list/revoke sessions, disable, delete or purge users, manage subscription metadata and view the
  Audit tab. The Admins tab lists app-level admins separately from the Users tab (non-admin
  accounts). App admins choose a unique alphanumeric username at `/int/aa` and sign in with
  username + password + TOTP; email sign-in is rejected once a username exists. App-admin accounts
  are dedicated and blocked from household features/memberships. See
  [`docs/app-admin-workflow.md`](docs/app-admin-workflow.md) for the full bootstrap, sign-in,
  promotion, recovery and audit workflow. Never leave admin endpoints open under a bypass.
- **Invites and legacy flows:** all invites use the Better Auth-aware `orgs.invite` /
  `orgs.acceptInvite` path with verified, email-bound atomic acceptance; legacy
  `teams.createInvite` / `teams.acceptTeamInvite` paths were removed. `orgs.listPendingInvites`
  requires `invite:create` and never returns bearer tokens. Settings data export
  (`requestExportCode`, `verifyExportCode`, `exportData`) uses Better Auth identity plus email
  verification, not `authSessions`. There is no 2FA/backup-code UI flow; `has2FA` is read from
  Better Auth `twoFactorEnabled`. Do not add Clerk requirements for frontend authentication.
- **Billing:** Stripe integration is driven through Convex actions. The frontend reads
  `NUXT_PUBLIC_STRIPE_PRO_PRICE_ID` for the Pro checkout price. Stripe/Resend/R2/OCR secrets live
  in the Convex deployment environment rather than the Nuxt client.
- **Deployment:** direct to Cloudflare Pages and Convex; do not rely on GitHub Actions CI/CD as
  the production deploy path. Frontend: `npm run build` then
  `npx wrangler pages deploy dist --project-name tallyduo --branch master`. Convex: push functions
  to the deployment selected in `.env.local` (currently `marvelous-sparrow-497`, which is the
  production/data backend; verify the target with `npx convex dev --once` output before pushing,
  or use `npx convex deploy` when targeting a production deployment explicitly). Never commit
  secrets or modify `.env.local` without explicit approval.
- **Development bypass:** `HHB_DEV_BYPASS=1` is honoured only when `CONVEX_CLOUD_URL` is
  localhost/127.0.0.1/[::1]. There is no longer any cloud opt-in flag; `HHB_DEV_BYPASS_ALLOW_CLOUD`
  is not supported. Keep the bypass out of deployed Convex environments: `npm run deploy:preflight`
  fails if `HHB_DEV_BYPASS`, `HHB_DEV_BYPASS_USER_ID` or `HHB_DEV_BYPASS_ORG_ID` are present on the
  current Convex deployment, and requires `BETTER_AUTH_SECRET`, `SITE_URL` and `CONVEX_SITE_URL` to
  be configured there. Onboarding creates the canonical org/user IDs under a local bypass.
- **Deployment guard:** `npm run deploy:preflight` validates the direct-production environment
  (`BETTER_AUTH_SECRET`, `SITE_URL`, `CONVEX_SITE_URL`, `NUXT_PUBLIC_CONVEX_SITE_URL`), current
  backend URL consistency, disabled dev bypasses, non-placeholder Stripe price, built-bundle
  `.convex.site` URL and absence of bypass/dev markers, plus the remote Convex env names.
