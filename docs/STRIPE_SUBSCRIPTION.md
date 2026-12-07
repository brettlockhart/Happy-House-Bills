# Stripe Subscription — Country Restrictions & Pricing Policy

## Pricing Model

- **$48/year** per subscriber (one payment, all households, all members)
- Or **$5/month** if they prefer monthly
- **14-day free trial** (no credit card required)
- **No free tier** — paid-only model (like Monarch, YNAB, Copilot)
- **No per-seat pricing** — one subscription covers all members of all households
- **No feature gating within the paid tier** — all features included

## What's in the trial vs paid

| Feature | Trial (14 days) | Paid |
|---------|----------------|------|
| Dashboard, split, settle up | ✅ | ✅ |
| Manual expense entry | ✅ | ✅ |
| SplitPie | ✅ | ✅ |
| Analytics, price trends | ✅ | ✅ |
| Multi-household | ✅ | ✅ |
| Partner invitation | ✅ | ✅ |
| AI OCR receipt scanning | ❌ | ✅ (100/month) |
| Receipt image storage | ❌ | ✅ (500 images) |
| Receipt viewer | ❌ | ✅ |
| CSV/JSON export | ❌ | ✅ |

**No OCR in trial** — prevents bot farms from burning AI compute via fake trial accounts.

## OCR Quota & Overages

| Resource | Included | Overage |
|----------|----------|---------|
| AI OCR scans | 100/month | $2 per 50 additional |
| Receipt image storage | 500 images | $1/month per 500 additional |
| Manual expenses | Unlimited | N/A |

## Privacy Controls

See `docs/PRIVACY_PRICING.md` for the full privacy model including:
- No-install invite link protection
- Privacy levels (full, balance-only, your-share-only)
- Guest vs account-holder access
- Consent screen before showing any financial data