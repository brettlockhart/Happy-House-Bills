# Stripe Subscription — Country Restrictions & Policy

## Overview

TallyDuo is a Canadian company. The app's free tier is available globally with no restrictions. Paid subscriptions (via Stripe) are restricted by card country to reduce fraud, sanctions compliance, and support burden.

## Policy

| Category | Countries | Reason |
|----------|-----------|--------|
| **Allowed** | All countries not listed below | Default — Stripe processes globally |
| **High fraud** | Nigeria, Ghana, Russia, Ukraine, Belarus | Higher chargeback/dispute rates on Stripe |
| **Sanctions** | Iran, North Korea, Syria, Cuba, Crimea region, Donetsk/Luhansk regions | OFAC/UN sanctions — Stripe blocks these anyway, but we prevent attempts at app level |
| **Low revenue potential** | Afghanistan, Burundi, Central African Republic, Eritrea, Guinea-Bissau, Liberia, Libya, Mali, Somalia, South Sudan, Sudan, Vanuatu, Yemen | Low card penetration, high support burden, low revenue |

## Implementation

### Blocked countries list (backend config)

```typescript
const BLOCKED_COUNTRIES = [
  // High fraud
  "NG", "GH", "RU", "UA", "BY",
  // Sanctions (also blocked by Stripe)
  "IR", "KP", "SY", "CU", // Crimea/Donetsk/Luhansk handled by Stripe geo-blocking
  // Low revenue potential
  "AF", "BI", "CF", "ER", "GW", "LR", "LY", "ML", "SO", "SS", "SD", "VU", "YE",
];
```

### How the check works

```
1. User clicks "Subscribe" in the app
   ↓
2. Frontend creates a Stripe Checkout Session
   ↓
3. Stripe returns the payment intent with card country
   ↓
4. Backend checks: is card_country in BLOCKED_COUNTRIES?
   ↓
5a. If blocked → show "TallyDuo subscriptions are not available in your country yet"
   ↓
5b. If allowed → process subscription normally
```

### Stripe Radar (first layer)

Stripe Radar is enabled on the Stripe dashboard:
- **Automatic fraud detection**: blocks suspicious payments based on Stripe's ML models
- **Manual review rules**: can add custom rules (e.g., "block if IP country != card country")
- **No additional code needed**: Radar runs server-side at Stripe

### App-level check (second layer)

The backend check prevents the user from even reaching Stripe's checkout if their country is blocked:
1. Before creating a Stripe Checkout Session, check the user's IP or selected country
2. If blocked, show the restriction message without creating a checkout session
3. This prevents Stripe API calls from blocked regions (saves API quota, reduces logs)

## Tax / VAT

**No tax collection required.** TallyDuo is a Canadian company. Foreign tax jurisdictions (EU VAT, UK VAT, Australian GST, Brazilian tax) have no authority to compel a Canadian business to collect taxes on their behalf. If a user in the EU chooses to purchase a subscription from a Canadian company, that transaction is subject to Canadian tax law, not the user's local tax law.

This position is consistent with how many SaaS companies operate — the business is governed by its home jurisdiction, not the customer's.

## Currency Display (unrestricted)

Currency display in the app is **not** restricted by subscription policy:
- All ~90 currencies are available for display
- The currency is just a formatting label (symbol, locale)
- No money moves through the app
- A user in Dubai can set AED as their display currency even if their card is from Canada

## Free Tier (unrestricted)

The free tier is available globally with no country restrictions:
- No payment required
- No card on file
- No geo-blocking
- Users from any country can sign up and use the app for free

## Updating the List

The `BLOCKED_COUNTRIES` list is a backend config constant. To add or remove a country:
1. Edit the list in the Convex action (or env var)
2. Deploy
3. No frontend changes needed

## Legal Disclaimer

This document is a business policy, not legal advice. The restrictions are based on practical considerations (fraud, sanctions, revenue potential) and may change as the business grows. Consult with legal counsel regarding:
- OFAC sanctions compliance (US)
- Canadian sanctions (SEMA)
- Consumer protection laws in target markets
- Tax obligations if revenue exceeds thresholds in foreign jurisdictions

## References

- [Stripe Radar](https://stripe.com/radar)
- [Stripe supported countries](https://stripe.com/global)
- [OFAC Sanctions List](https://www.treasury.gov/ofac)
- [Canadian Sanctions (SEMA)](https://www.international.gc.ca/world-monde/international_relations-relations_internationales/sanctions/index.aspx)