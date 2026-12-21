# HearthGrid — Uniform Dashboard Grid

**HearthGrid** is TallyDuo's in-house dashboard grid engine. The current version is a deliberately
simple uniform-card grid: every widget card has the same size, cards are reordered by dragging
or keyboard arrows, and visibility is managed on cards and in a categorised Widget library while
editing. The Dashboard supports three views — Grid, List and Hybrid — using the same card model.

The earlier adaptive sizing/collision engine has been archived at
`docs/4-archive/historical/hearthgrid-adaptive-engine.md` and in git commit `b52e88f`. It can be
developed separately as an advanced engine later without complicating TallyDuo today.

## 1. Goals

- One standard card size across desktop and mobile.
- No per-card resize tools or collision/resize solver in the Dashboard.
- Edit mode shows all cards (shown and hidden) in place; normal mode shows only visible cards.
- Reordering works with whole-card drag or keyboard arrows.
- Visibility can be changed with a card eye toggle or the searchable Widget library.
- Hybrid layout groups cards into reorderable Grid cards and List cards sections.
- Minimal layout state: widget order, visibility and hybrid section assignment only.
- Consistent card purpose, content limits and typography across the 15-widget catalog.

## 2. Data model

Dashboard widget state is:

```ts
interface DashboardWidgetState {
  widgetId: DashboardWidgetId
  visible: boolean
  section: "grid" | "list"
}

type DashboardView = "grid" | "list" | "hybrid"
```

Order is represented by the stored widget array. `DASHBOARD_LAYOUT_VERSION` is `4`. Stored layouts
also hold `view` (`grid` by default) and `hybridSections`, which defaults to `["grid", "list"]`.
Legacy fields (`span`, `x`, `y`, `h`) from the previous adaptive engine remain optional in the
Convex schema so existing documents stay valid; they are ignored and stripped on read.

The catalog has 15 widget IDs. The original five are visible by default; the ten newer widgets are
hidden by default and can be enabled from the Widget library:

| Widget ID | Category | Default visibility | Default section |
|---|---|---|---|
| `balance` | `overview` | Shown | Grid |
| `monthly-spend` | `overview` | Shown | Grid |
| `needs-attention` | `overview` | Shown | Grid |
| `recent-activity` | `overview` | Shown | List |
| `upcoming-bills` | `overview` | Shown | List |
| `budget-goal` | `planning` | Hidden | List |
| `top-categories` | `spending` | Hidden | List |
| `member-balances` | `household` | Hidden | List |
| `spending-pace` | `spending` | Hidden | Grid |
| `quick-actions` | `actions` | Hidden | List |
| `receipt-inbox` | `receipts` | Hidden | List |
| `recurring-total` | `planning` | Hidden | Grid |
| `member-contributions` | `household` | Hidden | List |
| `uncategorised-expenses` | `spending` | Hidden | Grid |
| `storage-usage` | `receipts` | Hidden | Grid |

Registry categories are `overview`, `spending`, `household`, `planning`, `receipts` and `actions`.
Each registry entry supplies a title, description, category and component.

## 3. Engine module: `app/utils/hearthgrid.ts`

HearthGrid is pure TypeScript with no Vue, DOM or Convex dependencies:

- `HEARTHGRID_COLUMNS = 3`
- `HearthGridItem { id: string }`
- `hearthGridMoveToIndex(items, activeId, targetIndex)` — moves an item to a target index.
- `hearthGridMoveBy(items, activeId, direction)` — moves an item by one position.
- `hearthGridPointToIndex(point, gridRect, metrics, itemCount)` — maps a card centre to a grid slot
  index using columns, gap, card width and card height.

Unit tests live in `__tests__/utils/hearthgrid.test.ts`.

## 4. Grid rendering and interaction

`DashboardWidgetGrid.vue` renders Grid, List and per-section Hybrid grids:

- Desktop Grid view: `repeat(3, minmax(0, 1fr))`; mobile (`max-width: 800px`), List view and the
  Hybrid List section: single column.
- Every card uses the standard height token `--hhb-dashboard-card-height` (`16rem`).
- Normal mode displays the filtered visible widgets in order.
- Edit mode displays **all widgets**, including hidden ones, in their layout order or section.
- Edit-mode cards:
  - Whole card is draggable: 5px activation threshold, floating card following the pointer,
    uniform “Drop here” placeholder, target slot index from the card centre, FLIP movement for
    neighbouring cards.
  - Keyboard reorder on a focused card:
    - Grid: `ArrowLeft` / `ArrowRight` move one position; `ArrowUp` / `ArrowDown` move by a row;
      `Home` / `End` jump to the ends.
    - List: `ArrowUp` / `ArrowDown` move one position.
  - On-card visibility toggle (eye / eye-off) hides or shows the card. The card remains visible
    in edit mode with a `Hidden` badge and dashed outline while hidden.
  - In Hybrid edit mode, each card also has a section button to move it to the other section.
  - Card content is made `inert` while editing so embedded links cannot be focused or clicked
    during layout editing.
  - `pointerup` emits the new widget order; Escape, `pointercancel`, window blur and hidden
    visibility cancel and restore the order. `lostpointercapture` is ignored because window-level
    pointer listeners keep the drag alive when DOM order changes.
- Edit toolbar (`DashboardEditToolbar.vue`) provides Widget library (with a hidden-count badge),
  Save, Cancel and Reset to default, plus brief instructions.
- `DashboardWidgetLibrary.vue` is a modal library with search by name, description or category,
  category filters with per-category counts, Shown/Hidden status and Show/Hide buttons. Search and
  category filters reset when the modal closes.
- Hybrid view (`app/pages/index.vue`) renders ordered “Grid cards” and “List cards” sections, each
  with its own reorder, visibility and empty editing state. Empty sections are hidden in normal
  mode so only populated sections appear; editing shows empty-section guidance. Section controls
  reorder the two sections up or down while editing.

## 5. Card content standard

Every Dashboard card is a compact overview tile with the same structure and content budget:

- **Root:** `hhb-card hhb-card--pad dashboard-card`, standard height `16rem`, one column wide.
- **Title:** `h2.dashboard-card__label` — uppercase, `--hhb-text-xs`, semibold, secondary colour.
- **Body:** `.dashboard-card__body` takes the remaining height and must fit without clipping.
- **Footer:** exactly one `.dashboard-card__link` with a right arrow, linking to the detailed page.
- **Typography:**
  - Title: `--hhb-text-xs` semibold uppercase.
  - Primary metric/value: `--hhb-text-xl` bold.
  - Body/list primary text: `--hhb-text-sm` medium.
  - Meta/hints/dates: `--hhb-text-xs` secondary.
  - Row amount: `--hhb-text-sm` semibold, tabular numerals.
  - Footer link: `--hhb-text-sm` medium, primary colour.
- **List budget:** at most three list rows per card. Rows are single-line titles with compact meta
  and right-aligned amounts; overflow is clipped rather than expanding the standard card.

| Widget ID | Purpose | Content shown | Maximum content | Footer link |
|---|---|---|---|---|
| `balance` | Household net position | One headline: who owes/owed or settled | One value | `/expenses` — View expenses |
| `monthly-spend` | Current-month approved spending | Currency total, month and “approved expenses” hint | One value + one hint | `/analytics` — View analytics |
| `needs-attention` | Items requiring action | Pending expense count and receipt-review count, or "You're all caught up" | Two action rows | `/expenses` — View expenses |
| `recent-activity` | Latest household money movement | Up to 3 most recent expenses/settlements with date and category | Three rows | `/expenses` — View all activity |
| `upcoming-bills` | Next recurring outgoings | Up to 3 active recurring items with amount and due date | Three rows | `/recurring` — Manage recurring |
| `budget-goal` | Active goal progress | Up to 3 active goals with progress bars | Three rows | `/analytics` — View goals |
| `top-categories` | Largest spending categories this month | Up to 3 categories with amount and share of monthly spending | Three rows | `/analytics` — View analytics |
| `member-balances` | Individual member balances | Up to 3 members with signed balance and spent/share meta; paid-plan error state | Three rows | `/analytics` or `/billing` on plan error |
| `spending-pace` | Current vs previous month spending | Percentage change, or current total when there is no prior month; totals hint | One value + one hint | `/analytics` — View trends |
| `quick-actions` | Common task shortcuts | Add expense (opens dialog), scan receipt and settle up (opens settle-up flow) | Three action rows | `/expenses` — Open expenses |
| `receipt-inbox` | Recent receipts and items needing review | Up to 3 receipts, review-needed items first | Three rows | `/receipts` — View receipts |
| `recurring-total` | Estimated monthly recurring total | Monthly-normalised active bill total and active count | One value + one hint | `/recurring` — Manage recurring |
| `member-contributions` | Member paid totals | Up to 3 members ranked by total spent with expense count; paid-plan error state | Three rows | `/analytics` or `/billing` on plan error |
| `uncategorised-expenses` | Expenses needing a category | Total and count of non-rejected uncategorised expenses, or categorised state | One value + one hint | `/expenses` — Review expenses |
| `storage-usage` | Receipt storage quota | Percentage used, progress bar and MB label | One value + progress + hint | `/settings` — Manage storage |

Shared metric helpers live in `app/utils/dashboardMetrics.ts`: approved-expense filtering,
month-approved totals, monthly spending pace, top categories, uncategorised expenses (excluding
deleted and rejected rows), monthly recurring totals and signed amount formatting. A lazy
`DashboardMemberBalancesGate` provides one shared member-balances subscription only while a member
balance or member contributions card is displayed, so the two widgets reuse one query without
subscribing on dashboards where both stay hidden.

## 6. State and persistence

`app/utils/dashboardLayout.ts` provides:

- `createDefaultLayout`, `cloneDashboardLayout`, `mergeDashboardLayout`
- `reorderWidgets(layout, orderedIds)` — reorders all widgets (including hidden) by explicit IDs.
- `reorderSectionWidgets(layout, section, orderedIds)` — reorders widgets within one section.
- `setDashboardWidgetSection(layout, widgetId, section)`
- `toggleDashboardWidgetVisibility(layout, widgetId)`
- `moveHybridSectionOrder(order, section, direction)`

`useDashboardLayout.ts` exposes draft edit state and actions:
`startEditing`, `cancelEditing`, `toggleWidget`, `reorderWidgets`, `reorderSection`,
`moveWidgetToSection`, `moveSection`, `saveLayout`, `resetToDefault`, `setView`.

Convex:
- `dashboardLayouts.widgets` stores `{ widgetId, visible, section }` entries plus `view` and
  `hybridSections`; legacy optional geometry fields remain in `convex/schema.ts`.
- Validation rejects empty/excessive lists, malformed entries, unknown IDs, duplicate IDs, invalid
  visibility, invalid sections, invalid views and invalid hybrid section orders.
- All reads/writes remain scoped by authenticated `userId` and `orgId`, with `assertOrgWriteAccess`
  on writes.
- Reset restores the default widget order, visibility, sections and hybrid section order while
  preserving the selected view.

## 7. Styling

Key classes in `app/assets/css/base.css`:

- `.dashboard-grid` / `.dashboard-grid--list` — three-column or single-column uniform grid with
  fixed standard row height.
- `.dashboard-widget` — uniform card wrapper.
- `.dashboard-grid-placeholder` — uniform drop placeholder.
- `.dashboard-widget--dragging` — fixed floating card following the pointer.
- `.dashboard-widget--hidden` — dashed hidden card state while editing.
- `.dashboard-widget__action-button` — edit-mode action button styling for visibility and section
  controls.
- `.dashboard-widget__visibility-toggle` — on-card eye button.
- `.dashboard-widget__hidden-badge` — visible `Hidden` status label.
- `.dashboard-card*` — standard card structure, typography and list rows.
- Dashboard Hybrid viewers and Widget library styles live in their page/component scoped CSS.
- Reduced-motion media query disables transitions/animations.

## 8. Accessibility

- Edit cards are focusable (`tabindex="0"` in edit mode) and support keyboard reordering; embedded
  card content is `inert` in edit mode.
- Visibility toggles are buttons with accessible labels (`Hide <Title>` / `Show <Title>`), section
  controls describe their target, and hidden cards have a visible text badge so state is not
  conveyed by colour alone.
- Edit toolbar uses a labelled section; focus moves into it on entering edit mode and back to Edit
  dashboard on exit.
- Widget library uses the shared modal focus handling, labelled search and category controls, and
  Shown/Hidden text in addition to button labels.
- Hybrid sections are labelled regions with move up/down buttons that disable at their boundaries.
- Normal-mode cards retain all links and heading semantics.
- Drag interactions are pointer/touch supported; keyboard arrows provide equivalent reordering.

## 9. Testing

- `__tests__/utils/hearthgrid.test.ts` — pure reorder and slot-index helpers.
- `__tests__/utils/dashboardLayout.test.ts` — defaults, legacy migration, validation, visibility,
  reorder, section moves, hybrid order and CSS contract.
- `__tests__/utils/dashboardMetrics.test.ts` — approved-expense filtering, spending pace, top
  categories, uncategorised expenses, recurring totals and signed formatting.
- `__tests__/convex/dashboardLayouts.test.ts` — get/save/reset/setView, hybrid sections, validation
  and auth scope.
- `__tests__/composables/useDashboardLayout.test.ts` — draft state, visibility/order, hybrid
  actions, save/cancel/reset/view.
- `__tests__/pages/dashboard.test.ts` — rendering, all-cards edit mode, visibility toggle, grid
  drag, keyboard reorder, cancel/reset, all-hidden recovery, Grid/List/Hybrid switching, hybrid
  section movement and ordering, and Widget library visibility changes.
- `__tests__/components/dashboardWidgets.test.ts` — registry categories, all 15 widget states and
  links, Widget library search, category filters/counts, toggle/close and filter reset behaviour.

## 10. Future work

Priorities for TallyDuo are tracked in `docs/2-development/roadmap.md`:

- Priority 1: uniform grid visual polish, mobile drag/edit hardening, real-browser E2E coverage,
  drag auto-scroll, content-fit checks for all 15 cards and hybrid section editing polish.
- Priority 2: optional widget-level capabilities without reintroducing resize complexity.
- Later/separate: extract the archived adaptive engine as its own advanced library if needed.
