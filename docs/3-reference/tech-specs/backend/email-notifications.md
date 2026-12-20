---
status: Draft
package: backend
priority: medium
created: 25-October-2026
updated: 20-December-2026
tags: [backend, email, resend, notifications, onboarding]
---

# Tech Spec: Email Notifications

**Date:** 25-October-2026
**Status:** Draft
**Audience:** Backend engineers

## 1. Purpose

Define the transactional email system for Happy House Bills. Emails are sent via Resend and dispatched asynchronously through Convex's scheduler. Two email types are defined in v1: organisation invite emails (sent during onboarding) and pending-expense notifications (sent when a partner records an expense requiring confirmation).

## 2. Scope

### In scope

- Resend SDK integration in Convex (via `@resend/convex` or HTTP action)
- Invite email template — HTML with deep link to Clerk sign-in with org context
- Pending-expense notification email — HTML with expense summary and deep link
- Asynchronous dispatch via Convex scheduler (`runAfter`)
- Template structure: shared header, dynamic body, shared footer with unsubscribe link
- Deep link format: `https://app.tallyduo.com/invite?token=<inviteToken>` for invites, `https://app.tallyduo.com/?expense=<expenseId>` for expense notifications
- Environment variables and sender identity configuration

### Out of scope

- Email template UI design (covered by `tech-specs/frontend/ui-spec.md`)
- Push notifications (out of scope for v1 per `project_brief.md`)
- In-app notification UI (deferred to Phase 2)
- Bulk email campaigns (not needed for v1)

## 3. Key Decisions

| ID | Decision | Rationale | Source |
|----|----------|-----------|--------|
| D1 | Use Resend for transactional email | Cheap, reliable, good DX with React-like templates; integrates with Cloudflare Workers | `project_brief.md` (## 2. Tech Stack) |
| D2 | Dispatch emails via Convex scheduler, not inline | Avoids blocking the user-facing mutation; retries automatically on transient failures | `tech-specs/backend/api-contract.md` D4 |
| D3 | Deep links use Clerk's invite token flow for onboarding emails | Clerk handles invite acceptance, org joining, and session creation natively | `domains/01-auth/onboarding-auth.md` D3 |
| D4 | Expense notification deep links use `expenseId` query param | Frontend reads the param and scrolls to the pending expense in the list | `user-flows.md` (## 2. Receipt Upload & OCR) |
| D5 | HTML templates use inline CSS (no external stylesheets) | Email clients strip `<head>` and `<link>` tags; inline ensures consistent rendering | Adapted from Resend best practices |
| D6 | From address: `noreply@tallyduo.com` (verified domain) | Consistent sender; domain verified in Resend dashboard | `project_brief.md` (## 2. Tech Stack) |

## 4. Open Questions

| ID | Question | Status | Notes |
|----|----------|--------|-------|
| (none) | — | — | — |

## 5. Cross-References

- `tech-specs/architecture/deployment.md` — `RESEND_API_KEY` and `RESEND_FROM_EMAIL` env vars
- `tech-specs/backend/api-contract.md` — `orgs:create` mutation triggers invite email
- `domains/01-auth/onboarding-auth.md` — invite flow integration
- `domains/08-notifications/email-notifications.md` — domain-level notification workflow
- `tech-specs/frontend/ui-spec.md` — notification toast patterns (in-product)
- `spec-gaps.md` — gap tracking

## 6. Implementation Dependencies

- **Depends on:** `api-contract.md` (mutation triggers), `onboarding-auth.md` (invite token generation)
- **Blocks:** `domains/08-notifications/email-notifications.md`
- **Consumer integration:** Convex `orgs:create` and `expenses:approve` mutations schedule email actions

## 7. Email Templates

### Invite Email

```html
<html>
  <body style="font-family: system-ui, sans-serif; color: #0f172a; max-width: 600px; margin: 0 auto;">
    <h2>You're invited to join Happy House Bills</h2>
    <p>User A has invited you to share household expense tracking.</p>
    <p>Click below to accept the invitation and create your account:</p>
    <a href="{{deep_link}}" style="display: inline-block; padding: 12px 24px; background: #10b981; color: white; text-decoration: none; border-radius: 8px;">
      Accept Invite
    </a>
    <p style="color: #64748b; font-size: 12px;">This link expires in 7 days.</p>
  </body>
</html>
```

### Pending Expense Notification

```html
<html>
  <body style="font-family: system-ui, sans-serif; color: #0f172a; max-width: 600px; margin: 0 auto;">
    <h2>New expense pending your confirmation</h2>
    <p><strong>{{payer_name}}</strong> added an expense of <strong>${{amount}}</strong> for <em>{{category}}</em>. Please review and confirm.</p>
    <a href="{{deep_link}}" style="display: inline-block; padding: 12px 24px; background: #10b981; color: white; text-decoration: none; border-radius: 8px;">
      Review Expense
    </a>
  </body>
</html>
```

## 8. Deep Link Format

| Email type | Deep link | Frontend handler |
|-----------|-----------|-----------------|
| Invite | `https://app.tallyduo.com/invite?token=<token>` | `pages/invite.vue` — accepts invite, joins org |
| Expense notification | `https://app.tallyduo.com/?expense=<expenseId>` | `pages/index.vue` — scrolls to pending expense |

## 9. Environment Variables

| Variable | Description |
|----------|-------------|
| `RESEND_API_KEY` | Resend API key (server-side Convex env) |
| `RESEND_FROM_EMAIL` | Verified sender address (e.g. `noreply@tallyduo.com`) |
| `NEXT_PUBLIC_APP_URL` | Base URL for deep links (e.g. `https://app.tallyduo.com`) |

## 10. Resend Failure Handling

All Resend API requests must go through `convex/lib/resend.ts` (`sendResendEmail`). Do not add ad-hoc `fetch("https://api.resend.com/emails")` calls in new code.

- Only `2xx` responses are treated as success. Non-2xx responses are parsed for `name` and `message` and returned as structured failures with `status`, `name`, `message`, and `retryable`.
- Retry only `429` and `5xx` responses once (two attempts total). Do not retry `400`, `401`, `403`, or `422` responses; these indicate configuration or request problems that require a fix.
- Network failures are retried once and reported as `status: 0` and `name: "network_error"`.
- Requests time out after 10 seconds; timeouts are retried once and reported as `status: 0` and `name: "timeout_error"`.
- Missing `RESEND_API_KEY` returns `name: "config_error"` and no request is sent.

### Caller policy

| Flow | Function | Behaviour on send failure |
|------|----------|---------------------------|
| Sign-up verification | `authAuth:signUp` | Account is created and returned; log the failure. The user can request a new email. |
| Resend verification | `authAuth:sendVerificationCode` | Throw a generic error: `Could not send verification email. Please try again.` |
| Password reset request | `authAuth:requestPasswordReset` | Always return `{ success: true }` to prevent account enumeration; log the failure. |
| Password changed notice | `authAuth:resetPassword` | The password reset completes; log the notification failure only. |
| Export verification code | `authAuth:requestExportCode` | Throw a generic error: `Could not send export verification code. Please try again.` |
| Notification emails | `functions/email:sendEmail` | Throw a provider error so the caller or scheduler can handle it. |

### Logging

Use `logResendFailure(flow, result, context)` from `convex/lib/resend.ts`. It logs `[email] Resend send failed` with `flow`, `status`, `name`, `message`, `retryable`, an optional `userId`, and a masked recipient `email`. Provider messages are redacted for email addresses and truncated to 200 characters before logging.

Never log the API key, verification token, reset link, or full email HTML. Never return the raw provider error message to the client; user-facing errors must be generic.

### Verification

- Resend dashboard logs are the first place to check delivery failures.
- A valid test send can use `to: "delivered@resend.dev"` against the verified `tallyduo.com` domain; a `422` response identifies request validation errors.
- Unit tests cover the helper in `__tests__/convex/resend.test.ts` and the auth flows in `__tests__/convex/auth-email.test.ts`.
