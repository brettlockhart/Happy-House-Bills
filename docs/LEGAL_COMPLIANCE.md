# Legal Compliance Requirements — TallyDuo

## Overview

TallyDuo is a Canadian company operating a web-based SaaS app. This document covers legal requirements for all countries we're NOT blocking (everything except sanctioned/high-fraud/low-revenue countries per `docs/STRIPE_SUBSCRIPTION.md`).

## Jurisdiction Analysis

### Canada (home jurisdiction)
TallyDuo is incorporated in Canada. Canadian law applies to how we collect, store, and process user data.

| Law | Requirement | Status |
|-----|-------------|--------|
| **PIPEDA** (Personal Information Protection and Electronic Documents Act) | Collect only data needed for the service; identify purpose; obtain consent; protect data; allow access/correction; retain only as long as needed | **To address:** TOS must state what we collect and why |
| **CASL** (Canadian Anti-Spam Legislation) | Express or implied consent for commercial electronic messages; unsubscribe mechanism in every email | **To address:** All marketing emails must have unsubscribe; transactional emails OK |
| **Provincial privacy laws** | Some provinces (Quebec, BC, Alberta) have their own privacy laws | Quebec's Law 25 is stricter than PIPEDA — see below |
| **Consumer protection** | Province-specific consumer protection acts apply | Standard TOS + refund policy needed |

**Quebec Law 25 (formerly Bill 64):**
- Stricter than PIPEDA — requires explicit consent (not just implied) for collecting personal information
- Right to data portability
- Right to be forgotten
- Privacy impact assessment for new projects
- Privacy by design mandatory
- **TOS must:** allow Quebec users to request data deletion and data export
- **Action:** The export feature (already built) and account deletion (already built) cover most of this. TOS must explicitly mention these rights for Quebec users.

### United States
No federal privacy law equivalent to PIPEDA/GDPR. State laws apply:

| State | Law | Requirement | Status |
|-------|-----|-------------|--------|
| California | **CCPA/CPRA** | Right to know, delete, opt-out of sale; privacy policy; "Do Not Sell My Personal Information" link | **To address:** Privacy policy + "Do Not Sell" link (we don't sell data, but must say so) |
| New York | **SHIELD Act** | Reasonable security safeguards; breach notification | **To address:** Security measures documented |
| Colorado | **CPA** | Similar to CCPA | **To address:** Same as CCPA |
| Connecticut, Virginia, Utah | State privacy laws (2023-2025) | Various rights | **To address:** Privacy policy covers all US states |
| All states | **UCC** (Uniform Commercial Code) | Sales governed by UCC for digital goods | Standard TOS covers this |

**What CCPA requires (even though we don't sell data):**
1. Privacy policy disclosing what we collect
2. "Do Not Sell or Share My Personal Information" link (even if we say "we don't sell")
3. Right to request deletion
4. Right to know what personal information is collected
5. Right to non-discrimination (don't degrade service for exercising rights)
6. 12-month service request response time

**Note:** We don't sell data, which makes CCPA compliance simple — we just need to say so clearly in our privacy policy.

### European Union / UK
| Law | Requirement | Status |
|-----|-------------|--------|
| **GDPR** (EU) | Lawful basis; data subject rights; DPA with processors; 72-hour breach notification; data protection officer (if large-scale) | **To address:** TOS + privacy policy + DPA with Google/Resend/Convex |
| **UK GDPR** | Same as EU GDPR, enforced by ICO | **To address:** Same as EU GDPR |
| **EU AI Act** (2024+) | AI systems must be transparent about AI use; high-risk AI requires risk assessment | **To address:** Our OCR uses AI — we must disclose this and document risk assessment |

**GDPR specific requirements:**
1. **Lawful basis:** We need a lawful basis for processing user data — likely "contractual necessity" (providing the service) + "legitimate interest" (analytics, security)
2. **Data Processing Agreements (DPA):** We need DPAs with our processors (Google, Resend, Convex, Stripe)
3. **Data subject rights:** Access, rectification, erasure, portability, objection
4. **72-hour breach notification:** Notify the supervisory authority within 72 hours of a breach
5. **Privacy by design:** Design systems with privacy in mind (we're doing this)
6. **Right to object to profiling:** Users can object to automated processing (OCR is automated — users can enter manually)

**EU AI Act specific:**
- Our OCR is "limited risk" (transparency obligation)
- We must disclose that the user is interacting with an AI system
- Users must be informed that content is AI-generated
- **TOS clause:** "TallyDuo uses AI to scan and extract data from receipts. The AI may make errors. Users must review AI-extracted data before saving."

### Australia
| Law | Requirement | Status |
|-----|-------------|--------|
| **Privacy Act 1988** | Australian Privacy Principles (APPs); data breach notification (NDB scheme); privacy policy | **To address:** Privacy policy + breach notification |
| **Spam Act 2003** | Consent for commercial electronic messages; unsubscribe mechanism | **To address:** Same as CASL |
| **Consumer Law** | ACL applies to digital services | Standard TOS covers this |

**Australian NDB (Notifiable Data Breach) scheme:**
- If a breach is likely to result in serious harm, must notify OAIC + affected individuals "as soon as practicable"
- We should notify within 72 hours to be safe

### New Zealand
| Law | Requirement | Status |
|-----|-------------|--------|
| **Privacy Act 2020** | Similar to PIPEDA; breach notification required; privacy policy | **To address:** Privacy policy |

### Brazil
| Law | Requirement | Status |
|-----|-------------|--------|
| **LGPD** (Lei Geral de Proteção de Dados) | Similar to GDPR; data subject rights; DPA needed; DPO may be needed | **To address:** Privacy policy + DPA with processors |

## Summary of Requirements by Jurisdiction

### What We Need Before Launch (all jurisdictions)

1. **Privacy Policy** — disclosing:
   - What data we collect (email, name, expenses, receipts, usage data)
   - Why we collect it (provide the service)
   - Who we share it with (Google Gemini, Resend, Convex, Stripe)
   - How long we retain it
   - User rights (access, export, deletion)
   - "We do not sell your data" statement (CCPA)
   - AI disclosure (EU AI Act)
   - Breach notification commitment (72 hours)

2. **Terms of Service** — covering:
   - Voluntary tool disclaimer (not court-mandated)
   - No third-party data sharing
   - AI disclosure (user must review AI-extracted data)
   - Breach notification (72 hours)
   - Data retention (while subscription is active)
   - Pricing changes (30-day notice)
   - Limitation of liability (tracking tool, not financial advice)
   - Data export (CSV/JSON from Settings)
   - Data deletion (permanent, irreversible)
   - Support data collection (we store email + message)
   - Quebec/CCPA specific rights
   - Export verification (email code required)

3. **Data Processing Agreements (DPA)** with:
   - Google (Gemini API) — already have terms, need to sign DPA
   - Resend — need DPA
   - Convex — need DPA
   - Stripe — need DPA (when we add Stripe)

4. **Cookie Consent** — if we add analytics/tracking:
   - If no third-party analytics: not needed (check PIPEDA/CASL)
   - CASL requires consent for cookies that collect personal info
   - EU ePrivacy Directive requires opt-in for non-essential cookies
   - **Action:** Don't add third-party analytics until we decide on a cookie consent tool

### What We Already Have (built)

- ✅ Data export (CSV/JSON from Settings)
- ✅ Account deletion (permanent, irreversible)
- ✅ Security event logging (audit trail)
- ✅ Email verification (consent + verification link)
- ✅ Privacy controls (household-level, per-user)
- ✅ Receipt image protection (not shown to non-subscribed)
- ✅ AI disclosure in docs (needs TOS)

### What We Still Need

| Item | Jurisdictions | Priority | Status |
|------|--------------|----------|--------|
| Privacy Policy document | All | **High — before launch** | Not yet written |
| Terms of Service document | All | **High — before launch** | Not yet written |
| DPA with Google | EU, UK, Brazil | **High — before EU users** | Need to sign |
| DPA with Resend | EU, UK, Brazil | **High — before EU users** | Need to sign |
| DPA with Convex | EU, UK, Brazil | **High — before EU users** | Need to sign |
| DPA with Stripe | EU, UK, Brazil | **Medium — with Stripe** | Need to sign |
| Cookie consent tool | EU, Canada | **Medium** | Decide if needed (no third-party analytics = not needed) |
| Privacy by design documentation | EU, Quebec | **Medium** | Documented in design docs |
| Quebec Law 25 specific rights | Quebec | **High — before launch** | Covered by export + delete |
| CCPA "Do Not Sell" statement | US (California) | **High — before launch** | "We don't sell your data" in privacy policy |
| CASL unsubscribe mechanism | Canada | **High — before launch** | In all marketing emails |
| EU AI Act transparency | EU | **High — before EU users** | AI disclosure in TOS |

### Laws We're Exempt From (by not operating in those jurisdictions)

We don't need to comply with laws from countries we block:
- Sanctions (Iran, North Korea, Syria, Cuba) — blocked
- High-fraud (Nigeria, Ghana, Russia, Ukraine, Belarus) — blocked
- Low-revenue (Afghanistan, etc.) — blocked

**Note:** Even though we don't block EU/UK/Australia (we allow them to subscribe), we must comply with their privacy laws if their citizens use our service. The user's question about whether foreign tax jurisdictions have authority is about **tax collection**, not privacy law. Privacy law applies based on the **user's location**, not the company's location. We must comply with GDPR if EU users use our service, even though we're a Canadian company.

**Important correction:** Our earlier position that "foreign tax jurisdictions have no authority" applies to **tax/VAT only**. Privacy law (GDPR, CCPA, PIPEDA) applies based on where the **user** is, not where the company is. We must comply with all privacy laws of the jurisdictions our users are in.

## Action Items Before Launch

1. **Write Privacy Policy** — covers all jurisdictions
2. **Write Terms of Service** — covers all jurisdictions
3. **Sign DPA with Google** (for Paid Gemini Services tier)
4. **Sign DPA with Resend**
5. **Sign DPA with Convex**
6. **CASL compliance** — unsubscribe in all marketing emails
7. **CCPA compliance** — "Do Not Sell" statement + privacy policy
8. **EU AI Act compliance** — AI transparency disclosure in TOS
9. **Quebec Law 25 compliance** — explicit consent + right to deletion (already built)
10. **Australian NDB compliance** — 72-hour breach notification (same as GDPR)