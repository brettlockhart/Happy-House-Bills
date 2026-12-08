# Migration Import — Competitor Data Import

## Overview

TallyDuo should make it easy for users to switch from any competing expense-sharing app. The primary migration target is Splitwise (largest market share), but several other apps have export capabilities we can support.

## Supported Migration Sources

### 1. Splitwise (primary target)
- **Export format:** CSV (from Settings → Export Data on web)
- **Fields:** Date, Description, Category, Cost, Currency, Repaid/Paid by, Owed by, Split %
- **Export location:** https://splitwise.com/settings
- **Market share:** ~5M users, largest in the space
- **Acquisition value:** Highest — "Splitwise alternative with free migration" is the #1 search term

### 2. Tricount
- **Export format:** CSV (from More → Export)
- **Fields:** Date, Description, Amount, Currency, Paid by, Split
- **Export location:** In-app settings
- **Market share:** Popular in Europe
- **Acquisition value:** Moderate — European users looking for an English/global alternative

### 3. OurFamilyWizard
- **Export format:** PDF reports (no CSV export)
- **Fields:** Court-formatted expense reports (date, description, amount, category)
- **Export location:** Messages → Shared Expenses → Print/Export
- **Market share:** ~500K users, primarily US co-parents
- **Acquisition value:** High — $150-430/year per person; amicable co-parents want simpler
- **Note:** PDF parsing is harder (no structured CSV). May require OCR or manual mapping. Phase 2.

### 4. Settle Up
- **Export format:** CSV (from Settings → Export)
- **Fields:** Date, Description, Amount, Currency, Paid by, Split
- **Market share:** Small, but some users
- **Acquisition value:** Low

### 5. Tab (by Spendwithabuddy)
- **Export format:** CSV (from Settings)
- **Fields:** Date, Description, Amount, Paid by, Split
- **Market share:** Very small
- **Acquisition value:** Low

### 6. Manual / Spreadsheet (generic)
- **Export format:** Any CSV
- **Fields:** User maps columns manually
- **Acquisition value:** High — couples using Excel/Google Sheets who want to switch to an app
- **Implementation:** Generic CSV importer with column-mapping UI

## Migration Workflow

```
1. User goes to Settings → "Import from another app"
   ↓
2. Selects source: Splitwise / Tricount / Settle Up / Generic CSV
   ↓
3. For Splitwise/Tricount/Settle Up:
   - Uploads their exported CSV
   - TallyDuo auto-detects the format and maps fields
   ↓
4. Preview:
   - Shows first 10 expenses as a preview table
   - User confirms or adjusts field mapping
   - Shows: "Importing N expenses and N settlements..."
   ↓
5. Import:
   - Batch inserts all expenses with mapped fields
   - Creates categories from Splitwise categories (or maps to TallyDuo defaults)
   - Sets split % from Splitwise data (or uses TallyDuo default split)
   - Imports settlements if present
   - Calculates running balance from imported data
   ↓
6. Done:
   - Shows summary: "Imported N expenses, N settlements. Your balance: $X"
   - User can start using TallyDuo immediately
```

## Field Mapping

### Splitwise CSV → TallyDuo

| Splitwise Field | TallyDuo Field | Notes |
|-----------------|----------------|-------|
| Date | `expense.date` | Parse YYYY-MM-DD |
| Description | `expense.notes` | Max 2000 chars |
| Category | `expense.category` | Map to TallyDuo category or create |
| Cost | `expense.amount` | Parse as float |
| Currency | `expense.currency` | Default to household currency |
| Paid by | `expense.paidBy` | Map by email to TallyDuo userId |
| Split | `expense.share` | Default to household default split |
| (settlement) | `settlement.amount` | If row is a payment |

### Tricount CSV → TallyDuo

| Tricount Field | TallyDuo Field |
|----------------|----------------|
| Date | `expense.date` |
| Description | `expense.notes` |
| Amount | `expense.amount` |
| Currency | `expense.currency` |
| Paid by | `expense.paidBy` |
| Split | `expense.share` |

### Generic CSV → TallyDuo

Generic CSV import uses a **column-mapping UI** that lets the user assign each CSV column to a TallyDuo field. The flow is:

```
1. User uploads any CSV file
   ↓
2. TallyDuo reads the first row (header row) and first 5 data rows
   ↓
3. Auto-detect:
   - Try to match header names to TallyDuo fields by fuzzy matching
     ("date" → date, "amount"/"cost"/"price" → amount, "description"/"desc"/"notes" → notes,
      "category"/"cat" → category, "paid by"/"payer"/"who paid" → paidBy,
      "store"/"merchant" → store, "currency" → currency, "split"/"share" → share)
   - If no header row detected, use Column A, Column B, etc.
   ↓
4. Column Mapping UI:
   - Shows a preview table with the first 5 rows
   - For each CSV column, shows a dropdown with TallyDuo fields:
     [Date] [Amount] [Description] [Category] [Store] [Currency]
     [Paid By] [Split %] [Notes] [Skip this column]
   - Pre-fills with auto-detected matches
   - User adjusts any incorrect mappings
   - Required fields (Date, Amount) are highlighted — can't proceed without them
   - Optional fields default to "Skip this column"
   ↓
5. Format hints:
   - Date column: show detected date format (MM/DD/YYYY, DD/MM/YYYY, YYYY-MM-DD)
     User can override if wrong
   - Amount column: show detected format ($45.99, 45,99, etc.)
     User can override
   - Currency column: if missing, default to household currency
   - Paid By column: if missing, default to current user
   - Split column: if missing, default to household default split %
   ↓
6. User clicks "Import" → batch insert
```

**TallyDuo fields available for mapping:**

| Field | Required | Description |
|-------|----------|-------------|
| Date | ✅ | Purchase date (any format, auto-detected) |
| Amount | ✅ | Expense amount (number, any currency format) |
| Description | Optional | Notes or description of the expense |
| Category | Optional | Category name (mapped to TallyDuo categories or created) |
| Store | Optional | Merchant/store name |
| Currency | Optional | ISO code (defaults to household currency) |
| Paid By | Optional | Who paid (defaults to current user) |
| Split % | Optional | Your share (defaults to household default) |
| Notes | Optional | Additional notes |
| (Skip) | N/A | Don't import this column |

**Auto-detection heuristics:**

| Header Pattern | Maps To | Confidence |
|----------------|---------|------------|
| date, dt, transaction date | Date | High |
| amount, cost, price, total, value | Amount | High |
| description, desc, notes, memo, detail | Description | High |
| category, cat, type, tag | Category | High |
| store, merchant, vendor, shop, where | Store | Medium |
| currency, curr, ccy | Currency | High |
| paid by, payer, who paid, paid | Paid By | High |
| split, share, %, percent, your share | Split % | Medium |
| notes, comment, remark | Notes | Medium |

**Date format auto-detection:**

| Detected Pattern | Format | Example |
|-----------------|--------|---------|
| `2025-01-15` | YYYY-MM-DD | ISO |
| `01/15/2025` | MM/DD/YYYY | US |
| `15/01/2025` | DD/MM/YYYY | EU |
| `Jan 15, 2025` | MMM DD, YYYY | Human |
| `15-Jan-2025` | DD-MMM-YYYY | Mixed |
| `1/15/25` | MM/DD/YY | US short |

If ambiguous (e.g. `01/02/2025` — could be Jan 2 or Feb 1), use the user's date format preference (from Settings) as a tiebreaker, then default to DD/MM/YYYY.

## Category Mapping

Splitwise and Tricount have their own category lists. We should:
1. Try to match by name (Splitwise "Groceries" → TallyDuo "Groceries")
2. For unmatched categories, create a new category in TallyDuo with the imported name
3. Show the user a category mapping table before import so they can adjust

## Paid-by Mapping

Splitwise exports the payer by name/email. We need to:
1. If the email matches an existing TallyDuo household member → assign to that member
2. If the email matches the current user → assign to current user
3. If the email doesn't match anyone → assign to current user (the person importing) and show a note

## Implementation Plan

1. **Splitwise CSV parser** — parse the Splitwise format specifically
2. **Generic CSV parser** — parse any CSV with column mapping
3. **Batch import Convex action** — insert all expenses in one action (rate-limited, max 1000 expenses per import)
4. **Preview UI** — show imported data before committing
5. **Settings → Import page** — "Import from another app" section
6. **Tricount parser** — similar to Splitwise but different field names
7. **OurFamilyWizard PDF parser** — Phase 2 (requires PDF parsing/OCR)

## Pitch

> "Switch from Splitwise in 2 minutes. Export your data, upload it here, and we'll import everything — your expense history, splits, and balance carry over."

And for the broader pitch:

> "Already using another expense app? We'll import your data for free. Splitwise, Tricount, Settle Up, or any spreadsheet — just upload your CSV and we'll handle the rest."

## Priority

| Source | Priority | Effort |
|--------|----------|-------|
| Splitwise | High | Medium (CSV parser + import) |
| Generic CSV | High | Low (column mapping UI) |
| Tricount | Medium | Low (similar to Splitwise) |
| Settle Up | Low | Low |
| OurFamilyWizard | Phase 2 | High (PDF parsing) |