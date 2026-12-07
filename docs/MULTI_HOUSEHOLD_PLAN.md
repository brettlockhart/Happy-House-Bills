# Multi-Household & Co-Parenting Feature Plan

## Vision

TallyDuo is not just for couples. It's for **any two or more people on good terms who share expenses** — couples, co-parents, flatmates, family members, business partners. One subscriber pays, invited members are free. Each person can belong to multiple households with different people.

## Use Cases

| Type | Example | Households |
|------|---------|------------|
| **Couple** | Married, sharing all expenses | 1 household, 2 members |
| **Co-parenting** | Divorced, amicable, shared child expenses | 1 household with ex + 1 household with new partner |
| **Flatmates** | Sharing rent, utilities, groceries | 1 household, 2-4 members |
| **Family** | Parents + adult children sharing costs | 1 household, 3-5 members |
| **Business partners** | Shared project expenses | 1 household, 2+ members |
| **Multiple** | A person with a spouse + co-parenting with ex | 2+ households, different people in each |

## Architecture (Already Supported)

The Convex schema already supports multi-household:
- `orgs` table = households (each is independent)
- `memberships` table = user-to-household link (userId + orgId + role)
- A user can have multiple memberships (multiple households)
- Admin/member role is **per-membership**, not per-user
- Expenses are scoped to `orgId` (household)

## Feature Plan

### Phase 1: Multi-Household Support (Bring Back)

**What was removed:**
- GroupSwitcher component (deleted)
- useGroups composable (deleted)
- Multi-household UI

**What to build:**
- Household switcher in the sidebar (dropdown or list)
- Create new household flow (user can create N households)
- Each household has a type, name, and members
- Switch active household → all queries/mutations scope to the active household
- Household type selector: Couple, Co-parenting, Flatmates, Family, Business, Custom

**Schema changes:**
- `orgs.householdType`: string (couples, coparenting, flatmates, family, business, custom)
- `orgs.householdDescription`: optional string (e.g. "Expenses for our son Liam")

### Phase 2: Approval Thresholds & Auto-Approve

**What to build:**
- Per-household approval threshold: expenses under $X auto-approve
- Per-household auto-approve timeout: N days of no response = approved
- Configurable in Settings (admin only)
- Default: no threshold (all expenses require approval), no auto-approve

**Schema changes:**
- `orgs.approvalThreshold`: optional number (auto-approve if amount < threshold)
- `orgs.approvalTimeoutDays`: optional number (auto-approve after N days)

**Logic:**
- On expense create: if amount < threshold → auto-approve
- On expense create: if amount >= threshold → pending (as now)
- Cron job: check pending expenses older than N days → auto-approve

### Phase 3: Child/Project Tagging

**What to build:**
- Tag expenses to a child or shared project
- "Tags" are per-household (e.g. "Liam", "Emma", "Household Repairs")
- Filter expenses by tag in the dashboard and analytics
- See per-tag totals and split

**Schema changes:**
- `householdTags` table: orgId, name, type (child, project, other)
- `expenses.tagId`: optional reference to householdTags

**UI:**
- Tag dropdown in Add Expense modal (optional)
- Tag filter in EntryList toolbar
- Per-tag breakdown in Analytics

### Phase 4: Privacy Controls

**What to build:**
- Per-household privacy setting: what members can see
  - "Full transparency": all expenses visible to all members
  - "Split only": members see only their share, not the full amount
  - "Admin only": only admin sees all expenses, members see only their own
- Per-member access level (admin can restrict what a specific member sees)

**Schema changes:**
- `orgs.privacyLevel`: string (transparent, split-only, admin-only)
- `memberships.accessLevel`: optional string (overrides org default for specific members)

### Phase 5: Subscription Model

**What to build:**
- Subscriber pays per household (not per user)
- Invited members are free (can view, add expenses, but can't create new households without their own subscription)
- If a member wants their own household, they subscribe separately
- Admin rights are per-household (the subscriber who created the household is admin)
- A member can be admin in Household A (they created it) and just a member in Household B (they were invited)

**Logic:**
- Can create household → has active subscription OR is in dev mode
- Can be invited to household → always free (no subscription needed)
- Can upgrade → creates their own subscription (they can then create households)

## Implementation Order

1. **Multi-household** (Phase 1) — highest priority, enables all other features
2. **Household types** (Phase 1b) — quick win, helps with analytics and positioning
3. **Approval thresholds** (Phase 2) — high value for co-parenting
4. **Auto-approve timeout** (Phase 2b) — reduces friction for amicable relationships
5. **Child/project tagging** (Phase 3) — essential for co-parenting
6. **Privacy controls** (Phase 4) — needed for some use cases
7. **Subscription model** (Phase 5) — when Stripe is integrated

## Pricing Model

| Tier | Price | Features |
|------|-------|----------|
| **Free** | $0 | Up to 2 households, 10 expenses/month, basic features |
| **Pro** | $X/mo | Unlimited households, unlimited expenses, approval thresholds, auto-approve, tags, privacy controls, CSV/PDF export |
| **Pro+** | $Y/mo | Everything in Pro + priority support, advanced analytics, unlimited household members |

**Key principle:** The subscriber pays. Invited members are always free. If a member wants their own household with their own subscription, that's their choice.

## Competitor Comparison

| Feature | TallyDuo | Splitwise | OurFamilyWizard |
|---------|----------|-----------|-----------------|
| Single subscription | ✅ | ❌ (each pays) | ❌ ($150-430/yr each) |
| Free tier | ✅ | ✅ | ❌ |
| Co-parenting focus | ✅ | ❌ | ✅ (but adversarial) |
| Amicable tone | ✅ | ✅ | ❌ (court-focused) |
| Receipt OCR | ✅ | ❌ | ❌ |
| Approval thresholds | ✅ | ❌ | ❌ |
| Auto-approve | ✅ | ❌ | ❌ |
| Child tagging | ✅ | ❌ | ✅ |
| Multi-household | ✅ | ❌ | ❌ |
| Tax/GST extraction | ✅ | ❌ | ❌ |
| Price trend tracking | ✅ | ❌ | ❌ |
| CSV/PDF export | ✅ | ✅ | ✅ ($extra) |

## Positioning

**"Shared expenses for any relationship."**

Not just couples. Not just co-parents. Any two or more people who share expenses and want to keep it simple, amicable, and organized.

**Tagline options:**
- "Shared expenses, settled simple."
- "Your shared expenses, minus the spreadsheet."
- "Track shared expenses for any relationship."