# HearthGrid — Uniform Dashboard Grid

**HearthGrid** is TallyDuo's in-house dashboard grid engine. The current version is a deliberately
simple uniform-card grid: every widget card has the same size, cards are reordered by dragging
or keyboard arrows, and visibility is toggled directly on cards while editing.

The earlier adaptive sizing/collision engine has been archived at
`docs/4-archive/historical/hearthgrid-adaptive-engine.md` and in git commit `b52e88f`. It can be
developed separately as an advanced engine later without complicating TallyDuo today.

## 1. Goals

- One standard card size across desktop and mobile.
- No per-card resize tools or collision/resize solver in the Dashboard.
- Edit mode shows all cards (shown and hidden) in place; normal mode shows only visible cards.
- Reordering works with whole-card drag or keyboard arrows.
- Hiding/showing is an on-card eye toggle with a clear Hidden badge.
- Minimal layout state: widget order and visibility only.
- Consistent card purpose, content limits and typography.

## 2. Data model

Dashboard widget state is:

```ts
interface DashboardWidgetState {
  widgetId: DashboardWidgetId
  visible: boolean
}
```

Order is represented by the stored widget array. Legacy fields (`span`, `x`, `y`, `h`) from the
previous adaptive engine remain optional in the Convex schema so existing documents stay valid;
they are ignored and stripped by `mergeDashboardWidgets()` on read.

`DASHBOARD_LAYOUT_VERSION` is `3`.

Defaults are the same five widgets in the same initial order, all visible:

1. `balance`
2. `monthly-spend`
3. `needs-attention`
4. `recent-activity`
5. `upcoming-bills`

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

`DashboardWidgetGrid.vue` renders both Grid and List layouts:

- Desktop Grid view: `repeat(3, minmax(0, 1fr))`; mobile (`max-width: 800px`) and List view:
  single column.
- Every card uses the standard height token `--hhb-dashboard-card-height` (`16rem`).
- Normal mode displays the filtered visible widgets in order.
- Edit mode displays **all widgets**, including hidden ones, in their layout order.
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
  - Card content is made `inert` while editing so embedded links cannot be focused or clicked
    during layout editing.
  - `pointerup` emits the new widget order; Escape, `pointercancel`, window blur and hidden
    visibility cancel and restore the order. `lostpointercapture` is ignored because window-level
    pointer listeners keep the drag alive when DOM order changes.
- Edit toolbar (`DashboardEditToolbar.vue`) shows only Save, Cancel and Reset to default plus
  brief instructions. There are no manager lists or tabs.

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

## 6. State and persistence

`app/utils/dashboardLayout.ts` provides:

- `createDefaultLayout`, `cloneDashboardLayout`, `mergeDashboardLayout`
- `reorderWidgets(layout, orderedIds)` — reorders all widgets (including hidden) by explicit IDs.
- `toggleDashboardWidgetVisibility(layout, widgetId)`

`useDashboardLayout.ts` exposes draft edit state and actions:
`startEditing`, `cancelEditing`, `toggleWidget`, `reorderWidgets`, `saveLayout`,
`resetToDefault`, `setView`.

Convex:
- `dashboardLayouts.widgets` stores `{ widgetId, visible }` entries; legacy optional geometry
  fields remain in `convex/schema.ts`.
- Validation rejects empty/excessive lists, malformed entries, unknown IDs, duplicate IDs and
  invalid visibility.
- All reads/writes remain scoped by authenticated `userId` and `orgId`, with `assertOrgWriteAccess`
  on writes.
- Reset restores the default widget order and visibility while preserving Grid/List view.

## 7. Styling

Key classes in `app/assets/css/base.css`:

- `.dashboard-grid` / `.dashboard-grid--list` — three-column or single-column uniform grid with
  fixed standard row height.
- `.dashboard-widget` — uniform card wrapper.
- `.dashboard-grid-placeholder` — uniform drop placeholder.
- `.dashboard-widget--dragging` — fixed floating card following the pointer.
- `.dashboard-widget--hidden` — dashed hidden card state while editing.
- `.dashboard-widget__visibility-toggle` — on-card eye button.
- `.dashboard-widget__hidden-badge` — visible `Hidden` status label.
- `.dashboard-card*` — standard card structure, typography and list rows.
- Reduced-motion media query disables transitions/animations.

## 8. Accessibility

- Edit cards are focusable (`tabindex="0"` in edit mode) and support keyboard reordering; embedded
  card content is `inert` in edit mode.
- Visibility toggles are buttons with accessible labels (`Hide <Title>` / `Show <Title>`), and
  hidden cards have a visible text badge so state is not conveyed by colour alone.
- Edit toolbar uses a labelled section; focus moves into it on entering edit mode and back to Edit
  dashboard on exit.
- Normal-mode cards retain all links and heading semantics.
- Drag interactions are pointer/touch supported; keyboard arrows provide equivalent reordering.

## 9. Testing

- `__tests__/utils/hearthgrid.test.ts` — pure reorder and slot-index helpers.
- `__tests__/utils/dashboardLayout.test.ts` — defaults, legacy migration, validation, visibility,
  full reorder and CSS contract.
- `__tests__/convex/dashboardLayouts.test.ts` — get/save/reset/setView, validation and auth scope.
- `__tests__/composables/useDashboardLayout.test.ts` — draft state, visibility/order, save/cancel/
  reset/view.
- `__tests__/pages/dashboard.test.ts` — rendering, all-cards edit mode, visibility toggle, grid
  drag, keyboard reorder, cancel/reset, all-hidden recovery, Grid/List switching.
- `__tests__/components/dashboardWidgets.test.ts` and `__tests__/components/RecentActivity.test.ts`
  — widget states, content and links.

## 10. Future work

Priorities for TallyDuo are tracked in `docs/2-development/roadmap.md`:

- Priority 1: uniform grid visual polish, mobile drag/edit hardening, real-browser E2E coverage,
  drag auto-scroll, content-fit checks for all cards.
- Priority 2: optional widget-level capabilities without reintroducing resize complexity.
- Later/separate: extract the archived adaptive engine as its own advanced library if needed.
