# Security Hardening Plan — TallyDuo

## Overview

This document defines the full security hardening, breach response, audit, and disaster recovery plan for TallyDuo. Designed for a solo entrepreneur/dev — robust enough for enterprise-grade protection, simple enough to manage alone.

## 1. Service Configuration

### 1.1 Cloudflare (Frontend + Edge Security)

| Setting | Purpose | Status |
|---------|---------|--------|
| WAF (Web Application Firewall) | Block SQL injection, XSS, bot traffic | Enable now |
| Rate limiting | Prevent brute force on auth, API abuse | Enable now |
| Bot Management | Block automated scrapers, credential stuffing | Enable now (free tier) |
| SSL/TLS | Force HTTPS, HSTS, minimum TLS 1.2 | Already enabled |
| Access logs | Record all requests | Enable now |
| DDoS protection | Cloudflare includes this by default | Already enabled |
| Page rules | Block `/internal/admin` for non-admin IPs (optional) | Phase 2 |
| Zero Trust | Require auth for admin routes | Phase 2 |

**Setup steps:**
1. Cloudflare Dashboard → Security → WAF → Enable managed rules
2. Security → WAF → Rate limiting → Create rules:
   - Auth endpoints: 10 requests/minute per IP
   - OCR scan endpoint: 10 requests/minute per IP
   - Password reset: 3 requests/hour per IP
3. Security → Bots → Enable Bot Fight Mode (free)
4. SSL/TLS → Edge Certificates → Enable HSTS, min TLS 1.2

### 1.2 Convex (Backend + Database)

| Setting | Purpose | Status |
|---------|---------|--------|
| Audit logs | Monitor query/mutation access patterns | Enable now |
| Env var encryption | All secrets in Convex env vars (server-side only) | Already set |
| Query rate limits | Per-user query limits | Phase 2 |
| Deploy key rotation | Rotate Convex deploy key quarterly | Quarterly |

**Monitoring:**
- Convex dashboard → Logs → Monitor for:
  - Unusual query patterns (bulk reads, scraping)
  - Failed auth attempts (already logged in `authSecurityEvents`)
  - Admin access attempts (already logged)
- Set up Convex email alerts for errors (Convex dashboard → Settings → Notifications)

### 1.3 OpenRouter (AI API)

| Setting | Purpose | Status |
|---------|---------|--------|
| Monthly spend limit | Alert if AI spend exceeds $10/month | Set now |
| API key rotation | Rotate quarterly | Quarterly |
| Usage dashboard | Monitor for bot-like patterns | Monitor weekly |

**Cost protection:**
- OpenRouter dashboard → Settings → Set monthly limit ($10 default)
- OpenRouter sends email alert when limit is 80% reached
- If limit is exceeded: API stops working (prevents runaway costs)

### 1.4 Resend (Email)

| Setting | Purpose | Status |
|---------|---------|--------|
| Daily send limit | Alert if email volume spikes | Set now |
| API key rotation | Rotate quarterly | Quarterly |
| Domain authentication | SPF, DKIM, DMARC already set | Already done |

**Monitoring:**
- Resend dashboard → Monitor for:
  - Unusual send volume (spike = potential account takeover)
  - High bounce rate (compromised email list)
  - Spam complaints
- Set daily send limit in Resend (100 emails/day default)

### 1.5 GitHub (Source Code)

| Setting | Purpose | Status |
|---------|---------|--------|
| Secret scanning | Detect leaked API keys in commits | Already enabled |
| Dependabot | Vulnerability alerts for dependencies | Enable now |
| 2FA on GitHub account | Protect repo access | Enable now |
| Branch protection | Require PR review for production | Enable now |

## 2. Breach Detection

### 2.1 Detection Layers

| Layer | What we monitor | Tool | Alert mechanism |
|-------|----------------|------|-----------------|
| **Edge** | Malicious traffic, DDoS, bot scanning | Cloudflare WAF + access logs | Cloudflare email alerts |
| **Auth** | Failed logins, brute force, admin access attempts | `authSecurityEvents` table | Convex dashboard check |
| **AI** | Unusual OCR scan volume (bot farm) | OpenRouter dashboard + `receiptUploads` table | OpenRouter email alert |
| **Email** | Unusual send volume (account takeover) | Resend dashboard | Resend email alert |
| **Uptime** | Site down, service unavailable | UptimeRobot | Email + SMS alert |
| **Secrets** | API keys leaked in code/commits | GitHub secret scanning | GitHub security alert |
| **Dependencies** | Known vulnerabilities in npm packages | Dependabot | GitHub PR + email |

### 2.2 Automated Alerts

| Alert | Trigger | Action |
|-------|---------|--------|
| Cloudflare WAF | Malicious request blocked | Email (free) |
| Cloudflare rate limit | Rate limit triggered | Email (free) |
| UptimeRobot | Site unreachable | Email + SMS (free) |
| OpenRouter | 80% of monthly spend | Email (free) |
| Resend | Daily send limit exceeded | Email (free) |
| GitHub | Secret detected in commit | Email (free) |
| Dependabot | Vulnerable dependency | GitHub PR (free) |

### 2.3 Manual Monitoring (Weekly)

- Check Convex dashboard for unusual query patterns
- Check `authSecurityEvents` for repeated failed auth attempts
- Check OpenRouter usage for bot-like scan patterns
- Check Resend for bounce/complaint rates
- Review GitHub security tab

## 3. Breach Response Protocol

### 3.1 Immediate Response (0-1 hour)

| Step | Action | Who |
|------|--------|-----|
| 1 | Detect the breach (alert from Cloudflare/Convex/OpenRouter/Resend) | Automated |
| 2 | Assess scope: what was accessed, how many users affected | App owner |
| 3 | Rotate ALL API keys (OpenRouter, Resend, Convex deploy key) | App owner |
| 4 | If auth breach: force password reset for all affected users | App owner (via Convex mutation) |
| 5 | If DB breach: check what data was exposed (financial? identity?) | App owner |
| 6 | Block the attacker's IP in Cloudflare WAF | App owner |
| 7 | Put the app in maintenance mode (if needed) | App owner |

### 3.2 Notification (1-72 hours)

| Step | Action | Deadline |
|------|--------|----------|
| 1 | Notify affected users via email | Within 72 hours |
| 2 | Document what was exposed | Within 72 hours |
| 3 | Provide steps for users to protect themselves | Within 72 hours |
| 4 | If PIPEDA/GDPR applies: notify the Privacy Commissioner | Within 72 hours |
| 5 | Post a public security notice (if large-scale) | Within 72 hours |

**User notification template:**
```
Subject: Security Incident — Your TallyDuo Account

We detected a security incident on [date]. Here's what happened:

- What was accessed: [type of data]
- How many users were affected: [count]
- What we've done: [actions taken]
- What you should do: [recommendations]

We take your data security seriously and apologise for this incident.

If you have questions, reply to this email or contact security@tallyduo.com
```

### 3.3 Post-Incident (1-30 days)

| Step | Action |
|------|--------|
| 1 | Full audit of the breach (how, when, what, who) |
| 2 | Implement fixes to prevent recurrence |
| 3 | Update security documentation |
| 4 | Review detection tools — what missed it? |
| 5 | If applicable: report to cyber insurance |
| 6 | Publish a post-mortem (internal) |

## 4. Security Audit Protocol

### 4.1 Regular Audits

| Frequency | What | Tool |
|------------|------|------|
| Weekly | Check auth logs, security events | Manual (Convex dashboard) |
| Weekly | Check OpenRouter usage for abuse | Manual (OpenRouter dashboard) |
| Weekly | Check Resend for spam/complaints | Manual (Resend dashboard) |
| Monthly | Run `npm audit` for dependency vulnerabilities | `npm audit` |
| Monthly | Review Cloudflare WAF logs for patterns | Cloudflare dashboard |
| Monthly | Check GitHub Dependabot alerts | GitHub Security tab |
| Quarterly | Rotate all API keys | Manual |
| Quarterly | Review TOS/Privacy Policy for accuracy | Manual |
| Annually | Full security review (code review) | External or self-review |

### 4.2 Code Security Audits

Run these tools regularly:

| Tool | Purpose | Command | Cost |
|------|---------|---------|------|
| `npm audit` | Dependency vulnerabilities | `npm audit` | Free |
| `npm run lint` | Code quality + security patterns | `npm run lint` | Free |
| GitHub secret scanning | Detect leaked secrets | GitHub (automatic) | Free |
| Dependabot | Automated vulnerability alerts | GitHub (automatic) | Free |
| Snyk (optional) | Deeper vulnerability scanning | `npx snyk test` | Free tier |

## 5. Disaster Recovery Plan

### 5.1 What Could Go Wrong

| Disaster | Impact | Recovery |
|----------|--------|---------|
| Convex outage | App down | Convex SLA (99.9%+), Convex handles recovery |
| Cloudflare outage | Frontend down | Cloudflare SLA (99.99%), use Cloudflare Workers for redundancy |
| OpenRouter outage | OCR stops | App still works (manual entry), switch to backup AI provider |
| Resend outage | Email stops | Verification/reset links don't send, app still works |
| GitHub outage | Can't deploy | Current production keeps running, deploy when GitHub is back |
| DB corruption | Data loss | Convex automatic backups, restore from backup |
| API key leak | AI abuse, cost | Rotate key immediately, OpenRouter spend limit prevents runaway |
| Account takeover | User data exposed | Force password reset, rotate keys, audit scope |

### 5.2 Backup Strategy

| Data | Backup | Frequency | Retention |
|------|--------|-----------|----------|
| Convex database | Convex automatic backups | Continuous | 30 days |
| Code | GitHub repo | Every commit | Indefinite |
| Environment variables | Convex dashboard (stored in env) | On change | Indefinite |
| User data exports | User-initiated (CSV/JSON) | On demand | User keeps |
| App metrics | `appMetrics` table | Nightly | Indefinite |

### 5.3 Recovery Time Objectives

| Scenario | RTO (recovery time) | RPO (data loss) |
|----------|---------------------|-----------------|
| Convex outage | < 1 hour | < 5 minutes (Convex backups) |
| Frontend outage | < 1 hour | N/A (stateless) |
| AI provider outage | Immediate (manual entry) | N/A |
| Data corruption | < 24 hours (Convex restore) | < 30 minutes |
| Full breach | < 72 hours (notify + fix) | N/A |

## 6. User Communication Tools

### 6.1 Communication Channels

| Channel | Use case | Tool |
|---------|-----------|------|
| Email (Resend) | Individual user notifications | Resend API |
| App banner | App-wide announcements | Nuxt + Convex query |
| In-app notification | Individual user alerts | `notifications` table |
| SMS (optional) | Critical alerts (phone) | Twilio (Phase 2) |

### 6.2 Segmentation

| Audience | How to reach them | Example |
|----------|-------------------|---------|
| All users | Email all + app banner | "Security update", "New feature" |
| Affected users only | Filter by breach scope (which users' data was accessed) | "Your data was affected by a security incident" |
| Household admin only | Filter by `role === "admin"` | "Admin notice: new approval features" |
| Subscribers only | Filter by `subscriptionStatus === "active"` | "New feature available" |
| Trial users | Filter by `subscriptionStatus === "trial"` | "Your trial expires in N days" |
| Churned users | Filter by `subscriptionStatus === "expired"` | "Come back, here's a discount" |

### 6.3 Notification System (to build)

- `notifications` table: `userId`, `type`, `message`, `readAt`, `createdAt`
- App reads unread notifications, shows bell badge (already exists — `NotificationBell.vue`)
- Admin can send notifications to filtered segments
- Email notifications sent via Resend for critical alerts

## 7. Tools Summary

### Free (set up now)

| Tool | Purpose | Cost |
|------|---------|------|
| Cloudflare WAF + rate limiting | Edge security | Free (included) |
| Cloudflare bot fight mode | Bot blocking | Free |
| Cloudflare access logs | Request monitoring | Free |
| UptimeRobot | Uptime monitoring + alerts | Free (50 monitors) |
| GitHub secret scanning | Detect leaked keys | Free |
| GitHub Dependabot | Dependency vulnerability alerts | Free |
| `npm audit` | Dependency scan | Free |
| `npm run lint` | Code quality | Free |
| Convex audit logs | DB access monitoring | Free (included) |
| OpenRouter spend limit | AI cost control | Free |
| Resend daily limit | Email volume control | Free |

### Paid (Phase 2+)

| Tool | Purpose | Cost |
|------|---------|------|
| Sentry | Error tracking + breach alerts | $26/mo (Team) |
| Snyk | Vulnerability scanning | Free tier, then $25/mo |
| Datadog | Infrastructure monitoring | $15/host/mo |
| Twilio | SMS for critical alerts | Pay per SMS |
| Cloudflare Zero Trust | Identity-based access for admin | $7/user/mo |

## 8. Google Gemini API — Data Retention

### Current setup (via OpenRouter)

We access Google Gemini through OpenRouter, which acts as an intermediary. OpenRouter forwards the receipt image to Google's Gemini API for processing.

### Unpaid vs Paid Gemini API

| Tier | Data retention | Human review | Training use |
|------|---------------|--------------|--------------|
| **Unpaid** (free quota) | Google may retain data indefinitely; human reviewers may read it; used to improve Google products | Yes | Yes |
| **Paid** (Cloud Billing account) | Google does NOT use data to improve products; processes per Data Processing Addendum; logs retained only for abuse detection (limited period) | No | No |

### Our current status

- OpenRouter routes to Gemini API
- If we use **unpaid/free Gemini API quota** → Google may retain receipt images and use them for model training
- If we use **paid Gemini API quota** (Cloud Billing account) → Google does NOT use our data for training and processes per DPA

### What we should do

1. **Set up a Google Cloud project with billing** (even $1/month) to qualify for Paid Services
2. This activates the stronger data protection terms:
   - No training on our data
   - No human review
   - Processed per Data Processing Addendum
   - Logs only for abuse detection (limited period)
3. Pass the Gemini API key (from the paid project) to OpenRouter instead of the free key

### Cost

- Gemini API pricing: ~$0.075 per 1M characters (text) + ~$0.025 per image (vision)
- Our cost per receipt: ~$0.0001 (already negligible)
- Paid tier cost: Same pricing, just billed through Cloud Billing instead of free quota
- No additional cost for data protection — it's a terms change, not a price change

### TOS clause (for our users)

"Receipt scanning uses AI provided by Google Gemini. When you scan a receipt:
- The receipt image is transmitted to Google's servers for text extraction
- TallyDuo does NOT send your name, email, account ID, or any personal identifiers with the receipt
- The AI provider (Google) may see the contents of the receipt (store name, items, prices)
- Under the Paid Services terms, Google does not use your receipt data to train AI models
- Under the Unpaid Services terms, Google may use receipt data for model improvement
- TallyDuo uses the Paid Services tier to ensure your receipt data is not used for model training
- **You are responsible for redacting any personal information on the receipt before scanning** (e.g., loyalty card numbers, personal phone numbers, customer names)
- By using the receipt scanning feature, you acknowledge and consent to this processing"

## 9. Export Verification

### Add verification before export

Require email verification (or 2FA code, when 2FA is built) before allowing a data export. This prevents a compromised account from exporting the user's financial data.

Flow:
1. User clicks "Export Data" in Settings
2. App sends a verification code to the user's email
3. User enters the code
4. Export is unlocked for 15 minutes
5. If the code is not entered within 15 minutes, export is locked again

This is the same security pattern used by Google Takeout, Stripe, and Monarch Money for data exports.