# Auth Migration Plan: Clerk → Better Auth

## Status

**Current:** Clerk (Backend API for email/password, hosted page for SSO)
**Target:** Better Auth (self-hosted on Convex, fully in-app OAuth)
**Priority:** High — after OAuth credentials obtained from providers

## Prerequisites

Before starting, the following must be obtained:

| Provider | Where to register | What you get | Status |
|----------|------------------|--------------|--------|
| Google | console.cloud.google.com | Client ID + Client Secret | Pending |
| Apple | developer.apple.com | Service ID + Team ID + Key ID + Private Key | Pending |
| Facebook | developers.facebook.com | App ID + App Secret | Pending |
| X (Twitter) | developer.twitter.com | API Key + API Secret | Pending |

Each provider needs a redirect URI configured: `https://tallyduo.com/api/auth/callback/{provider}`

## Phase 1: Install and configure Better Auth

### 1.1 Install dependencies
```
npm install better-auth
```

### 1.2 Create Better Auth server instance
- File: `convex/authServer.ts`
- Runs in a Convex action (Node runtime for bcrypt/argon2)
- Configures email/password, Google, Apple, Facebook, X providers
- Reads OAuth credentials from Convex environment variables
- Stores sessions in Convex database (new `authSessions` table)

### 1.3 Add schema tables
- `authUsers` — user accounts (email, password hash, name, OAuth provider IDs)
- `authSessions` — active sessions (token, userId, expiresAt)
- `authAccounts` — OAuth provider links (userId, provider, providerAccountId)

### 1.4 Set environment variables
```
npx convex env set BETTER_AUTH_SECRET <random-32-char-string>
npx convex env set GOOGLE_CLIENT_ID <from-google-console>
npx convex env set GOOGLE_CLIENT_SECRET <from-google-console>
npx convex env set APPLE_CLIENT_ID <service-id>
npx convex env set APPLE_TEAM_ID <team-id>
npx convex env set APPLE_KEY_ID <key-id>
npx convex env set APPLE_PRIVATE_KEY <private-key-pem>
npx convex env set FACEBOOK_CLIENT_ID <app-id>
npx convex env set FACEBOOK_CLIENT_SECRET <app-secret>
npx convex env set X_CLIENT_ID <api-key>
npx convex env set X_CLIENT_SECRET <api-secret>
```

### 1.5 Create Convex auth actions
- `signUp` — email/password registration (hashes password, creates session)
- `signIn` — email/password login (verifies hash, creates session)
- `signOut` — invalidates session
- `getSession` — validates session token, returns user
- `oAuthCallback` — handles OAuth provider callback, creates/links account

### 1.6 Create API routes (Cloudflare Pages)
- `GET /api/auth/callback/google` — OAuth callback handler
- `GET /api/auth/callback/apple` — OAuth callback handler
- `GET /api/auth/callback/facebook` — OAuth callback handler
- `GET /api/auth/callback/x` — OAuth callback handler

## Phase 2: Replace frontend auth + Account Recovery

### 2.1 Replace AuthForm.vue
- Email/password → calls Better Auth Convex action directly
- Social buttons → redirect to `tallyduo.com/api/auth/callback/{provider}` (no Clerk)
- No external scripts loaded

### 2.2 Replace useAuth.ts composable
- Read session from Convex (or localStorage JWT)
- No Clerk SDK dependency
- Expose user, signOut, isAuthenticated

### 2.3 Update app.vue
- Remove Clerk Frontend API URL references
- Remove auth-callback page (replaced by Better Auth callback routes)
- Session check via Better Auth getSession action

### 2.4 Update layout (Sign Out)
- Calls Better Auth signOut action
- Clears local session

### 2.5 Account Recovery (see docs/ACCOUNT_RECOVERY.md)
- Email-based password reset (Tier 1)
- "Set Password" for OAuth-only users (Settings page)
- Backup recovery codes (generated at signup)
- Account linking by email (connect new SSO to existing account)
- Partner-verified recovery (Tier 3) — post-migration
- Dual-approval sensitive actions (Tier 4) — post-migration
- Support-assisted recovery (Tier 5) — when support team exists

## Phase 3: Migrate existing users

### 3.1 Export users from Clerk
```bash
npx clerk users list --json --limit 250 > /tmp/clerk-users.json
```

### 3.2 Import script
- Convex action that reads the exported JSON
- Creates `authUsers` records with password hashes (re-hashed or migration flag set)
- Links OAuth accounts by email

### 3.3 Handle password migration
- Clerk stores passwords with their own hashing — can't be directly imported
- Option A: Force password reset for all existing users (send email)
- Option B: Keep Clerk running temporarily for password verification, migrate users as they log in
- Since we have very few test users, Option A is simplest

## Phase 4: Remove Clerk

### 4.1 Delete Clerk dependencies
```
npm uninstall @clerk/vue (already removed)
```

### 4.2 Delete Clerk-related files
- `convex/authActions.ts` (Clerk Backend API actions)
- `convex/functions/clerk.ts` (Clerk API helper)
- Any Clerk middleware or config

### 4.3 Update Convex auth verification
- `convex/auth.ts` — replace Clerk JWT verification with Better Auth session validation
- Session token verified against `authSessions` table in Convex

### 4.4 Delete Clerk account
- Once all users are migrated and Better Auth is stable
- Cancel Clerk subscription
- Delete Clerk application

## Timeline

| Step | Effort | Depends on |
|------|--------|------------|
| Obtain Google OAuth credentials | User action | — |
| Obtain Apple/Facebook/X credentials | User action | — |
| Phase 1: Install + configure | 2-3 hours | Credentials |
| Phase 2: Replace frontend | 2-3 hours | Phase 1 |
| Phase 3: Migrate users | 1 hour | Phase 2 |
| Phase 4: Remove Clerk | 30 min | Phase 3 verified |

## Rollback plan

If Better Auth has issues:
1. Keep Clerk env vars and `clerk.ts` file until Better Auth is verified in production
2. The AuthForm.vue can be reverted to use Clerk Backend API actions
3. No data loss — users can be re-imported to Clerk from the `authUsers` table

## Notes

- Better Auth requires Node runtime for password hashing (bcrypt/argon2). Convex actions with `"use node"` support this.
- Session tokens should be short-lived (24h) with refresh capability
- Rate limiting should be added to sign-in/sign-up actions (reuse existing `sensitiveRateLimits` table)
- Email verification should be implemented (Better Auth supports it natively)
- **TOTP 2FA** is optional (off by default) — see `docs/ACCOUNT_RECOVERY.md` for full details. Implemented post-migration.
- **Backup recovery codes** generated at signup — see `docs/ACCOUNT_RECOVERY.md`