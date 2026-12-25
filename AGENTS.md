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
  `BETTER_AUTH_SECRET`, `SITE_URL` and `NUXT_PUBLIC_CONVEX_SITE_URL`. Convex helpers in
  `convex/auth.ts` prefer the Better Auth JWT identity. Legacy custom auth actions/tables
  (`convex/authAuth.ts`, `authUsers`/`authSessions`) remain for old admin/auxiliary tooling and
  should be migrated before removing the temporary dev bypass. Do not add Clerk requirements for
  frontend authentication.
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
- **Temporary testing bypass:** The current Convex backend uses `HHB_DEV_BYPASS=1`,
  `HHB_DEV_BYPASS_ALLOW_CLOUD=1`, `HHB_DEV_BYPASS_USER_ID=dev-user` and
  `HHB_DEV_BYPASS_ORG_ID=dev-org` because Better Auth session tokens are not yet passed into the
  Convex query auth context. Cloud bypass requires both `HHB_DEV_BYPASS` and
  `HHB_DEV_BYPASS_ALLOW_CLOUD`; remove this test mode and wire proper session-token auth before
  treating backend auth as production-hardened. Onboarding is enabled and creates the canonical
  `dev-org` group/org ID under this bypass; admin access remains available to signed-in admins.
- **Deployment guard:** `npm run deploy:preflight` validates the direct-production environment and
  built bundle for the current backend, enabled dev bypasses, placeholder Stripe price and stale
  test config, and checks that the remote current Convex deployment does not have
  `HHB_DEV_BYPASS` set.
