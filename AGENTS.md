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
- **Authentication:** Better Auth inside Convex (`convex/authAuth.ts`, `authSessions` table,
  local session token stored as `tallyduo-session`, auth helpers in `convex/auth.ts`). Do not add
  Clerk client keys or Clerk requirements for frontend authentication; remaining Clerk references
  are legacy/fallback integrations in Convex and should be treated cautiously.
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
- **Deployment guard:** `npm run deploy:preflight` validates the direct-production environment and
  built bundle for the current backend, enabled dev bypasses, placeholder Stripe price and stale
  test config, and checks that the remote current Convex deployment does not have
  `HHB_DEV_BYPASS` set.
