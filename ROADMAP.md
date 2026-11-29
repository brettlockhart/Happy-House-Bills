# Roadmap & Future Actions

## Design Principles (apply to all future features)

All data collected by the app should be:

1. **Anonymisable** — user IDs can be stripped, leaving aggregate patterns
2. **Region-aware** — always capture timezone/region, not just user
3. **Time-stamped** — recency-weighted, so trends emerge over time
4. **Categorised by household type** — couple vs family vs flatmates spend differently

## Data Value for Acquisition

The data we're gathering is structured to be analytically valuable, not just user-facing. Each future feature should consider:

- Store-level price data (line items with store + price + category) — tracks inflation per item, per store, per region
- Category spend patterns by household type — household budget benchmarks
- Receipt metadata (ocrRawText, store, date, total) — receipt text corpus for ML training (with anonymisation)
- OCR accuracy metrics (ocrConfidence, corrections) — model performance benchmarks
- Tax/GST patterns — tax-inclusive vs tax-exclusive by region, GST rates by category
- Currency usage — multi-currency household splitting patterns
- Date disambiguation learning — regional date convention patterns by merchant (already built)

## Future Actions

### Price Trend Tracking (deferred — scope creep concern)
- Track recurring items across receipts ("You've bought Milk 12 times, avg $3.50, latest $4.20 — up 20%")
- Inflation index per item, per store, per region
- **Priority:** Medium (after core features)
- **Implementation:** Analytics page section, historical line item query, trend detection

### Acquisition Data Audit
- Audit all data tables for acquisition value
- Ensure all data is structured per the 4 design principles above
- Add household-type classification to orgs (couple / family / flatmates / business partners)
- **Priority:** Medium (before seeking acquisition)

## Completed
- [x] Date learning algorithm with corrections + confirmations, recency decay, tiered confidence, timezone, store-specific profiles
- [x] Auto-categorisation with AI-suggested category from user's custom categories
- [x] Personal/exempt marking (expense-level + line-item-level)
- [x] Date format preference with ambiguous-date confirmation