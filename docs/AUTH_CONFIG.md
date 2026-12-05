# Authentication Configuration — TallyDuo

## Overview

TallyDuo uses **Better Auth** for authentication, self-hosted on Convex. This document covers the full configuration, security model, disaster recovery plan, and a comparison with the previous Clerk setup.

## Current State

**Status:** Migration from Clerk to Better Auth is planned but not yet implemented. Email/password auth currently works via Clerk's Backend API. This document describes the target architecture.

---

## Architecture

```
┌──────────────────┐     ┌──────────────────┐     ┌──────────────────┐
│   Browser        │────▶│  Convex Actions   │────▶│  Auth DB (Convex) │
│  (tallyduo.com)  │     │  (Node runtime)   │     │  authUsers        │
│                  │     │                   │     │  authSessions     │
│  AuthForm.vue    │     │  signUp()         │     │  authAccounts     │
│  (no scripts)    │     │  signIn()         │     │                   │
│                  │     │  signOut()        │     │                   │
│  OAuth redirect  │     │  oAuthCallback()  │     │                   │
│  to Google etc.  │     │  getSession()     │     │                   │
└──────────────────┘     └──────────────────┘     └──────────────────┘
                                │
                                │ reads env vars
                                ▼
                         ┌──────────────────┐
                         │  Convex Secrets   │
                         │  (encrypted)      │
                         │                   │
                         │  GOOGLE_CLIENT_ID │
                         │  GOOGLE_CLIENT_   │
                         │  SECRET           │
                         │  APPLE_*          │
                         │  FACEBOOK_*       │
                         │  X_*              │
                         │  BETTER_AUTH_     │
                         │  SECRET           │
                         └──────────────────┘
```

### Components

| Component | Location | Purpose |
|-----------|----------|---------|
| AuthForm.vue | Frontend (Nuxt) | Email/password form + social buttons (redirect-based) |
| Convex auth actions | `convex/authServer.ts` | Server-side auth logic (hashing, sessions, OAuth) |
| Convex database | `authUsers`, `authSessions`, `authAccounts` tables | User accounts, sessions, OAuth provider links |
| OAuth callback routes | `/api/auth/callback/{provider}` | Handle OAuth provider redirects back to TallyDuo |
| Convex environment variables | Convex dashboard | OAuth credentials and auth secrets |

### Auth flow — Email/Password

```
1. User enters email + password in AuthForm.vue
2. Frontend calls Convex action: authActions.signIn({ email, password })
3. Convex action:
   a. Look up user by email in authUsers table
   b. Verify password against stored hash (argon2)
   c. Create session in authSessions table
   d. Return session token
4. Frontend stores session token in localStorage
5. Frontend sets token on Convex client for authenticated queries
```

### Auth flow — OAuth (Google example)

```
1. User clicks "Google" in AuthForm.vue
2. Frontend calls Convex action: authActions.getOAuthUrl({ provider: "google" })
3. Convex action returns Google OAuth redirect URL (using Google client ID)
4. Browser redirects to accounts.google.com (user sees Google's consent screen)
5. User authorizes TallyDuo
6. Google redirects to tallyduo.com/api/auth/callback/google?code=xxx
7. Callback route calls Convex action: authActions.oAuthCallback({ provider, code })
8. Convex action:
   a. Exchanges code for Google access token (using client secret)
   b. Gets user profile from Google
   c. Creates/updates authAccounts record (links Google to user)
   d. Creates session in authSessions table
   e. Returns session token
9. Frontend stores session token, redirects to dashboard
```

**Key:** The user sees Google's consent screen directly. No Clerk UI. No third-party scripts. No popups.

---

## Configuration

### Environment Variables (Convex)

| Variable | Purpose | Set via |
|----------|---------|---------|
| `BETTER_AUTH_SECRET` | Signs session tokens (32+ char random string) | `npx convex env set` |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID | `npx convex env set` |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret | `npx convex env set` |
| `APPLE_CLIENT_ID` | Apple Sign In service ID | `npx convex env set` |
| `APPLE_TEAM_ID` | Apple developer team ID | `npx convex env set` |
| `APPLE_KEY_ID` | Apple key ID | `npx convex env set` |
| `APPLE_PRIVATE_KEY` | Apple private key (PEM format) | `npx convex env set` |
| `FACEBOOK_CLIENT_ID` | Facebook app ID | `npx convex env set` |
| `FACEBOOK_CLIENT_SECRET` | Facebook app secret | `npx convex env set` |
| `X_CLIENT_ID` | X/Twitter API key | `npx convex env set` |
| `X_CLIENT_SECRET` | X/Twitter API secret | `npx convex env set` |

### Provider Configuration

#### Google
1. Go to https://console.cloud.google.com
2. Create a new project: "TallyDuo"
3. Enable Google+ API
4. Create OAuth 2.0 credentials → Web application
5. Add authorized redirect URI: `https://tallyduo.com/api/auth/callback/google`
6. Copy Client ID and Client Secret
7. Set in Convex: `npx convex env set GOOGLE_CLIENT_ID xxx` and `GOOGLE_CLIENT_SECRET yyy`

#### Apple
1. Go to https://developer.apple.com
2. Create a Service ID for Sign in with Apple
3. Configure the return URL: `https://tallyduo.com/api/auth/callback/apple`
4. Create a key for Sign in with Apple
5. Set all four env vars (CLIENT_ID, TEAM_ID, KEY_ID, PRIVATE_KEY)

#### Facebook
1. Go to https://developers.facebook.com
2. Create a new app
3. Add Facebook Login product
4. Set valid OAuth redirect URI: `https://tallyduo.com/api/auth/callback/facebook`
5. Copy App ID and App Secret

#### X (Twitter)
1. Go to https://developer.twitter.com
2. Create a new app
3. Enable OAuth 2.0
4. Set callback URL: `https://tallyduo.com/api/auth/callback/x`
5. Copy API Key and API Secret

### Database Schema

```typescript
// authUsers — user accounts
authUsers: defineTable({
  email: v.string(),
  passwordHash: v.optional(v.string()),  // null for OAuth-only users
  firstName: v.optional(v.string()),
  lastName: v.optional(v.string()),
  fullName: v.optional(v.string()),
  emailVerified: v.boolean(),
  image: v.optional(v.string()),
  createdAt: v.number(),
  updatedAt: v.number(),
})
  .index("by_email", ["email"]),

// authSessions — active sessions
authSessions: defineTable({
  userId: v.string(),         // references authUsers._id
  token: v.string(),         // session token (JWT or opaque)
  expiresAt: v.number(),
  createdAt: v.number(),
})
  .index("by_token", ["token"])
  .index("by_userId", ["userId"])
  .index("by_expiresAt", ["expiresAt"]),

// authAccounts — OAuth provider links
authAccounts: defineTable({
  userId: v.string(),          // references authUsers._id
  provider: v.string(),        // "google", "apple", "facebook", "x"
  providerAccountId: v.string(),
  email: v.optional(v.string()),
  createdAt: v.number(),
})
  .index("by_userId", ["userId"])
  .index("by_provider_account", ["provider", "providerAccountId"]),
```

---

## Security

### Credential Storage

| Credential type | Where stored | Access | Backup |
|----------------|-------------|--------|--------|
| OAuth client secrets | Convex env vars (encrypted at rest) | Server-side only via `process.env` | Password manager (1Password/Bitwarden) |
| BETTER_AUTH_SECRET | Convex env vars | Server-side only | Password manager |
| User passwords | `authUsers.passwordHash` (argon2 hash) | Never accessed in plaintext | Hashes are in the DB; if DB lost, users reset passwords |
| Session tokens | `authSessions.token` | Server-side only | Stateless — if lost, users sign in again |

### Password Hashing

- Algorithm: **argon2id** (recommended by OWASP)
- Parameters: memory cost 64MB, time cost 3, parallelism 1
- Salt: random 16-byte per user, stored with the hash
- Never log, transmit, or display password hashes

### Session Security

- Token: 32-byte random string, base64-encoded
- Expiry: 24 hours (refresh on activity)
- Storage: `authSessions` table in Convex
- Validation: every authenticated Convex query/mutation checks the session token against the table
- Revocation: `signOut()` deletes the session row immediately
- Rate limiting: sign-in and sign-up actions use `sensitiveRateLimits` table (5/hour per user/org)

### OAuth Security

- Client secrets never sent to the browser — only used in Convex actions (server-side)
- OAuth state parameter prevents CSRF attacks
- Redirect URIs are exact-match (no wildcards)
- PKCE (Proof Key for Code Exchange) used for all OAuth flows where supported

### Two-Factor Authentication (Optional TOTP)

- **Method:** TOTP (Time-Based One-Time Password) via authenticator apps
- **Default:** Off — user opts in from Settings
- **Secret:** 32-byte base32, encrypted at rest in `authUsers.totpSecret`
- **Period:** 30 seconds, ±1 window for clock drift
- **Backup:** 10 single-use recovery codes (argon2 hashed) generated at enrollment
- **Rate limiting:** Failed TOTP verification limited to 5/hour per user
- **Session invalidation:** Disabling 2FA invalidates all existing sessions
- **No SMS:** SMS is deprecated (NIST 800-63B) — not used for 2FA
- **Recovery:** If authenticator is lost, use backup codes (Tier 2), partner recovery (Tier 3), or support (Tier 5)

See `docs/ACCOUNT_RECOVERY.md` for full TOTP implementation details.

### What's NOT exposed to the browser

- OAuth client secrets
- BETTER_AUTH_SECRET
- Password hashes
- Session tokens (except the current user's own token in localStorage)
- Other users' data

### Access Control

- All Convex queries/mutations call `requireAuthenticatedOrg()` which validates the session
- The `HHB_DEV_BYPASS` env var enables a dev-only bypass (gated behind `process.env`, not client-controllable)
- Org membership checks prevent cross-tenant access

---

## Disaster Recovery

### Credential Loss (OAuth secrets)

**Scenario:** Convex env vars are deleted or corrupted.

**Recovery:**
1. Restore from password manager backup (1Password/Bitwarden)
2. Re-set via `npx convex env set GOOGLE_CLIENT_SECRET xxx` etc.
3. No user data is lost — only the connection to OAuth providers is interrupted temporarily
4. Users with email/password can still sign in during the outage

### Database Loss (Convex)

**Scenario:** Convex database is lost or corrupted.

**Recovery:**
1. Convex maintains automatic backups — contact Convex support to restore
2. If backups unavailable:
   - User accounts: **lost** — users must re-register
   - Passwords: **lost** — users set new passwords (hashes can't be recovered)
   - Expenses/data: **lost** — no offline backup currently
   - Sessions: **expired** — users sign in again after restore
3. OAuth accounts: re-linking happens automatically on next sign-in (Google/Apple/etc still have the user's identity)

**Mitigation:** Set up periodic data export:
```bash
npx convex run --inline-query 'return await ctx.db.query("expenses").take(10000)' > backup-expenses.json
npx convex run --inline-query 'return await ctx.db.query("authUsers").take(10000)' > backup-users.json
```
Schedule weekly via cron job.

### Auth Secret Loss (BETTER_AUTH_SECRET)

**Scenario:** The signing secret is lost.

**Recovery:**
1. Generate a new secret: `openssl rand -base64 32`
2. Set via `npx convex env set BETTER_AUTH_SECRET <new-secret>`
3. All existing sessions are invalidated (tokens signed with old secret won't verify)
4. Users must sign in again — no data is lost, just sessions

### OAuth Provider Suspends App

**Scenario:** Google (or other provider) suspends TallyDuo's OAuth app.

**Recovery:**
1. Users who signed in with that provider can't use SSO temporarily
2. Email/password users are unaffected
3. Appeal the suspension with the provider
4. If necessary, create a new OAuth app and update the env vars

### Backup Schedule

| Data | Frequency | Method | Location |
|------|-----------|--------|----------|
| OAuth credentials | One-time + on rotation | Manual save | Password manager |
| BETTER_AUTH_SECRET | One-time + on rotation | Manual save | Password manager |
| User accounts | Weekly | Convex export | Encrypted cloud storage |
| Expense data | Weekly | Convex export | Encrypted cloud storage |
| Convex deployment config | On change | `convex.json` + `nuxt.config.ts` in git | GitHub |

### Recovery Time Objectives

| Scenario | RTO | RPO |
|----------|-----|-----|
| Credential loss | 5 minutes (re-set env vars) | 0 (no data loss) |
| Secret loss | 5 minutes (re-set + users re-login) | 0 (no data loss) |
| Database loss | 1-24 hours (Convex support restore) | Up to 1 week (last backup) |
| Provider suspension | Variable (depends on provider) | 0 (no data loss) |

---

## Comparison: Clerk vs Better Auth

| Feature | Clerk (current) | Better Auth (target) |
|---------|-----------------|---------------------|
| **Hosting** | Clerk's servers (SaaS) | Self-hosted on Convex |
| **Email/password** | Via Clerk Backend API | Built-in (argon2 hashing) |
| **OAuth (Google/Apple/Facebook/X)** | Via Clerk hosted page (redirect to Clerk's UI) | Direct to provider (user sees Google, not Clerk) |
| **Session management** | Clerk-managed (cookies on Clerk's domain) | Self-managed (tokens in our database) |
| **External scripts** | Required for SSO (Clerk JS SDK) or redirect to Clerk UI | None — pure API calls + direct OAuth redirects |
| **Brave/script-blocker compatibility** | Broken (Clerk scripts blocked) | Fully compatible (no scripts to block) |
| **CORS issues** | Yes (Clerk Frontend API blocks our domain) | None (all on our domain) |
| **Cookie domain** | Clerk's domain (cross-domain issues) | Our domain (tallyduo.com) |
| **Data ownership** | Users stored in Clerk's database | Users stored in our Convex database |
| **Cost** | Free tier → paid as users grow | Free (runs on existing Convex) |
| **Data export** | Via Clerk API (rate-limited) | Direct database access (full control) |
| **Customization** | Limited (Clerk's UI/components) | Full (our UI, our flow) |
| **Security auditability** | Can't audit Clerk's code | Open source, fully auditable |
| **Disaster recovery** | Depends on Clerk's uptime | Depends on Convex's uptime + our backups |
| **Password hashing** | Clerk's internal (unknown algo) | argon2id (OWASP recommended, auditable) |
| **Rate limiting** | Clerk's built-in | Our `sensitiveRateLimits` table |
| **Migration** | N/A | Export from Clerk, import to Better Auth |

### Why migrate

1. **No external scripts** — Brave, ad blockers, and privacy-focused browsers can't break auth
2. **User stays in our app** — no redirects to Clerk's UI, no confusing domain changes
3. **Full data ownership** — user accounts live in our database, not Clerk's
4. **Cost** — no per-user pricing as the app scales
5. **Customization** — full control over the auth UI, flow, and session management

### Why stay with Clerk (reasons not to migrate)

1. **Battle-tested** — Clerk handles edge cases (MFA, device management, session refresh)
2. **Compliance** — Clerk has SOC 2, GDPR compliance built-in
3. **Less code to maintain** — Better Auth requires maintaining the auth server ourselves
4. **Rapid setup** — Clerk is already configured and working (for email/password)

### Decision

Migrate to Better Auth. The SSO experience with Clerk is unacceptable (redirects to Clerk's UI, script blocking issues, CORS errors). Better Auth gives full control and a professional, in-app experience. The maintenance burden is offset by the simplicity of the auth flows.

---

## Getting OAuth Credentials

### Google
1. https://console.cloud.google.com
2. Create project "TallyDuo"
3. APIs & Services → Credentials → Create Credentials → OAuth client ID
4. Application type: Web application
5. Authorized redirect URIs: `https://tallyduo.com/api/auth/callback/google`
6. Also add: `http://localhost:3000/api/auth/callback/google` (for dev)
7. Copy Client ID and Client Secret
8. Set: `npx convex env set GOOGLE_CLIENT_ID xxx` and `npx convex env set GOOGLE_CLIENT_SECRET yyy`

### Apple
1. https://developer.apple.com (requires Apple Developer Program membership, $99/year)
2. Certificates, Identifiers & Profiles → Identifiers → Create Service ID
3. Enable "Sign in with Apple"
4. Return URL: `https://tallyduo.com/api/auth/callback/apple`
5. Create a Key for Sign in with Apple
6. Set: `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`

### Facebook
1. https://developers.facebook.com
2. My Apps → Create App → Consumer
3. Add Facebook Login product
4. Valid OAuth Redirect URIs: `https://tallyduo.com/api/auth/callback/facebook`
5. Copy App ID and App Secret
6. Set: `FACEBOOK_CLIENT_ID`, `FACEBOOK_CLIENT_SECRET`

### X (Twitter)
1. https://developer.twitter.com
2. Create a Project and App
3. App settings → OAuth 2.0 → Edit
4. Callback URL: `https://tallyduo.com/api/auth/callback/x`
5. Copy API Key and API Secret
6. Set: `X_CLIENT_ID`, `X_CLIENT_SECRET`

---

## Maintenance

### Secret Rotation

| Secret | Rotation frequency | How |
|--------|-------------------|-----|
| BETTER_AUTH_SECRET | Every 2 years or after suspected breach | Generate new secret, update env var, all sessions invalidated |
| OAuth client secrets | On provider's recommendation or after suspected breach | Create new credentials at provider, update env vars |
| Convex deployment key | On suspected compromise | Rotate in Convex dashboard |

### Monitoring

- Monitor failed sign-in attempts (log to `auditLogs` table)
- Alert on > 10 failed attempts per user per hour (rate limiter already prevents this)
- Monitor session creation rate (unexpected spikes = potential attack)
- Monitor OAuth callback errors (provider outages, misconfigured redirect URIs)

### Compliance Notes

- Passwords: hashed with argon2id (OWASP recommended)
- Sessions: short-lived (24h), revocable
- Data export: supported via Convex queries
- Data deletion: supported via user account deletion (already implemented)
- Audit trail: all auth actions logged to `auditLogs` table
- No third-party data processors for auth (self-hosted)