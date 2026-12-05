# Account Recovery Plan — TallyDuo

## Overview

Account recovery for a couples expense app requires a unique approach: there are exactly two principals (the partners) who share a financial surface and mutually trust each other. This document defines the recovery paradigms, tiered flow, and support process.

## Design Principle

**The email address is the user's identity — not the OAuth provider.** OAuth providers (Google, Apple, Facebook, X) are convenient ways to verify email ownership. The account belongs to the email, regardless of which provider verified it. If any provider delists TallyDuo, the user can recover via email, their partner, or support.

---

## Recovery Tiers

| Tier | Trigger | Method | Delay | Who |
|------|---------|--------|-------|-----|
| 1 — Routine | Lost password, normal device loss | Email reset link + passkey on trusted device | None | Self-service |
| 2 — Lost 2FA device | TOTP device or phone lost | Backup recovery codes, or partner confirmation, or secondary email | None | Self-service |
| 3 — Lost everything | No factors available | Partner-verified recovery + KBA tie-breaker | 24h notify-partner window | Self-service + partner |
| 4 — Sensitive change | Bank/payout/partner/billing change | Dual-approval (both partners step-up) + cooling-off | 24–72h | Both partners |
| 5 — Break-glass | Suspected fraud, both locked out | Support + identity verification (gov ID + selfie) | Manual review | Support team |

---

## Self-Service Recovery Methods

### 1. Email-Based Reset Link
- Time-limited (15 min), single-use token emailed to the user's address
- Token is hashed at rest, never stored in plaintext
- Bound to the session/IP that requested it
- Clicking the link proves control of the email address

### 2. Backup Recovery Codes
- Issued at account creation (10 single-use alphanumeric codes)
- User stores offline (password manager, paper, safety deposit box)
- Each code is ≥20 bits of entropy, used once, then invalidated
- Most reliable recovery channel — does not depend on carrier networks or email

### 3. Partner-Verified Recovery (unique to TallyDuo)
- Partner A requests recovery → app pings Partner B (push + in-app notification)
- Partner B confirms with their own authenticated session
- Partner A is issued a fresh session/passkey
- Mirrors Apple's Recovery Contacts but stronger — the contact is a guaranteed authorized principal
- **Time-delay fallback:** if Partner B is unreachable for 24h, fall back to email + recovery code self-service

### 4. Account-History Verification (KBA Tie-Breaker)
- Used as a tie-breaker alongside partner or email confirmation, never as the sole gate
- Questions pulled from the last 7–14 days of shared expenses:
  - "What store did you shop at yesterday?"
  - "What's the most recent shared expense amount?"
  - "Name one of last month's top 3 categories"
- Specific to this household — not publicly researchable by an attacker
- Randomized from recent data; choices are shuffled

### 5. Secondary Email Address
- Optional at signup or in Settings
- Reset links can be sent here if the primary email is inaccessible
- Distinct from the primary so a single email compromise doesn't take both

### 6. Passkeys / WebAuthn
- Enrolled per partner (iCloud Keychain, Google Password Manager, or hardware key)
- Phishing-resistant, replay-resistant, verifier-impersonation-resistant
- A surviving device can authorize a new one
- Strongest recovery factor — independent of either partner's phone

---

## Assisted Recovery (Support Team)

### When Self-Service Fails

If the user cannot recover via any self-service method (Tier 5 — break-glass):

1. **Support ticket** — user contacts support via email at `support@tallyduo.com`
2. **Identity verification** — user provides:
   - Government photo ID (driver's license, passport)
   - Live selfie/liveness check (photo with today's date written on paper)
   - The email address associated with the account
3. **Account history verification** — support asks the user to describe:
   - Recent expenses (amounts, stores, dates)
   - Partner's name or email
   - When the household was created
4. **Cooling-off period** — 72-hour mandatory delay before access is restored
   - Support **cannot** shorten this delay (prevents social engineering)
   - Both partners are notified of the recovery attempt
5. **Manual review** — support reviews the evidence and either approves or denies
6. **Audit trail** — all recovery attempts are logged with timestamp, IP, device, verification method, and outcome

### Support Cannot:
- Bypass the cooling-off period
- Reset 2FA without identity verification
- Change the linked email without dual-approval (Tier 4)
- Access the user's password or recovery codes

---

## Sensitive Actions (Tier 4 — Dual Approval)

These require both partners to approve:

| Action | Why | Cooling-off |
|--------|-----|-------------|
| Change linked bank account | Fraud prevention | 24h |
| Change payout destination | Fraud prevention | 72h |
| Add/remove a partner | Household integrity | 24h |
| Change billing/payment method | Fraud prevention | 24h |
| Reset other partner's 2FA | Account hijack prevention | 24h |

### Dual-Approval Flow
1. Partner A requests a sensitive change
2. Partner B receives a notification with the change details
3. Partner B approves (with their own step-up authentication)
4. Cooling-off period begins
5. After the delay, the change takes effect
6. Both partners are notified when the change is applied
7. Either partner can cancel during the cooling-off period

---

## Notification Model

Every recovery event triggers notifications:

| Event | Who's notified | How |
|-------|---------------|-----|
| Recovery initiated | Both partners | Push + email |
| Factor changed (password, email, 2FA) | Both partners | Push + email |
| Device added | Both partners | Push + email |
| Sensitive action requested | Both partners | Push + email |
| Sensitive action approved | Both partners | Push + email |
| Sensitive action applied | Both partners | Push + email |

Every notification includes a **"This wasn't me"** button that:
- Immediately cancels the recovery/change
- Freezes the account
- Notifies support for review
- Requires both partners to re-authenticate

---

## Implementation in Better Auth

### Database Tables (additions to schema)

```typescript
// authRecoveryCodes — backup codes for account recovery
authRecoveryCodes: defineTable({
  userId: v.string(),
  codeHash: v.string(),         // argon2 hash, never plaintext
  used: v.boolean(),
  usedAt: v.optional(v.number()),
  createdAt: v.number(),
})
  .index("by_userId", ["userId"]),

// authRecoveryRequests — recovery flow state
authRecoveryRequests: defineTable({
  userId: v.string(),
  type: v.string(),             // "password_reset", "partner_verified", "break_glass"
  status: v.string(),            // "pending", "partner_notified", "approved", "denied", "expired"
  partnerId: v.optional(v.string()),  // the partner who needs to confirm
  expiresAt: v.number(),
  coolingOffUntil: v.optional(v.number()),
  createdAt: v.number(),
  updatedAt: v.number(),
})
  .index("by_userId", ["userId"])
  .index("by_status", ["status"]),

// authSensitiveActions — dual-approval actions
authSensitiveActions: defineTable({
  orgId: v.string(),
  type: v.string(),             // "change_bank", "remove_partner", etc.
  requestedBy: v.string(),       // userId of requester
  approvedBy: v.optional(v.string()),  // userId of approver
  status: v.string(),            // "pending", "approved", "denied", "applied", "cancelled"
  coolingOffUntil: v.number(),
  payload: v.string(),           // JSON string with the change details
  createdAt: v.number(),
  updatedAt: v.number(),
})
  .index("by_orgId_status", ["orgId", "status"]),
```

### Convex Actions

| Action | Purpose |
|--------|---------|
| `requestPasswordReset` | Generate reset link, email to user |
| `verifyResetToken` | Validate reset token from email link |
| `setPassword` | Set new password (after reset or in Settings) |
| `verifyRecoveryCode` | Validate a backup recovery code |
| `requestPartnerRecovery` | Initiate partner-verified recovery |
| `confirmPartnerRecovery` | Partner confirms the recovery request |
| `requestSensitiveAction` | Initiate a dual-approval sensitive change |
| `approveSensitiveAction` | Partner approves the sensitive change |
| `cancelSensitiveAction` | Either partner cancels during cooling-off |
| `requestBreakGlass` | Initiate support-assisted recovery (Tier 5) |
| `verifyBreakGlass` | Support verifies identity for Tier 5 |

### Settings Page Additions

| Section | What it shows |
|---------|---------------|
| Security → Password | Set/change password (for OAuth users) |
| Security → Backup codes | View/regenerate recovery codes |
| Security → Passkeys | Enroll/manage WebAuthn passkeys |
| Security → Secondary email | Add/remove recovery email |
| Security → Active sessions | View and revoke active sessions |
| Security → Recovery history | Audit trail of recovery events |

---

## Security Principles (NIST SP 800-63 Alignment)

| Principle | Implementation |
|-----------|---------------|
| **Recovery is re-proofing** | Recovery requires at least the same assurance level as the current session |
| **Step-up for recovery** | Even authenticated users re-prove identity for recovery actions |
| **Time-delayed recovery** | Fixed, non-shortcutable delays on Tier 3/4/5 |
| **No support bypass** | Support cannot shorten cooling-off periods |
| **Notification** | All recovery events notify both partners |
| **Audit trail** | All recovery attempts logged, retained 12–24 months |
| **KBA as tie-breaker only** | Never sole gate — always combined with another factor |
| **SMS deprecated** | Not used for new enrollment; TOTP/passkeys preferred |

---

## Industry Comparison

| App | Recovery method | Time delay | Notable |
|-----|----------------|------------|---------|
| Google | Weighted scoring of factors | Up to 7 days | No lockout on wrong guesses; no support calls |
| Apple | Time-delayed email + Recovery Contacts | 72h+ | Support cannot shorten delay; Recovery Key option |
| Microsoft | Multi-factor scoring | 30 days (security info changes) | Requires 2FA backup for recovery if 2SV was on |
| GitHub | Recovery codes or SSH key | Manual review | No SMS bypass; gov ID for assisted recovery |
| Stripe | Email + 2FA + recovery code | Cooling-off on sensitive actions | Stripe Identity for assisted (gov ID + selfie) |
| **TallyDuo** | **Partner-verified + email + codes + KBA** | **24h (Tier 3), 24–72h (Tier 4), 72h (Tier 5)** | **Dual-approval for sensitive actions; partner as recovery factor** |

---

## What to Implement (Priority Order)

| Priority | Feature | Phase |
|----------|---------|-------|
| 1 | Email-based password reset | Auth migration Phase 2 |
| 2 | "Set Password" for OAuth users (Settings) | Auth migration Phase 2 |
| 3 | Backup recovery codes (generate at signup) | Auth migration Phase 2 |
| 4 | Account linking by email (connect new SSO to existing account) | Auth migration Phase 2 |
| 5 | Partner-verified recovery | Post-migration |
| 6 | Account-history KBA tie-breaker | Post-migration |
| 7 | Dual-approval sensitive actions | Post-migration |
| 8 | Passkey/WebAuthn enrollment | Post-migration |
| 9 | Support-assisted recovery (Tier 5) | When support team exists |
| 10 | Recovery audit trail + notifications | With each tier above |