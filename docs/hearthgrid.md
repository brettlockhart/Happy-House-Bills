# HearthGrid — Uniform Dashboard Grid

**HearthGrid** is TallyDuo's in-house dashboard grid engine. The current version is a deliberately
simple uniform-card grid: every widget card has the same size, cards are reordered by dragging,
and visibility is managed through a tabbed dashboard manager.

The earlier adaptive sizing/collision engine has been archived at
`docs/4-archive/historical/hearthgrid-adaptive-engine.md` and in git commit `b52e88f`. It can be
developed separately as an advanced engine later without complicating TallyDuo today.

## 1. Goals

- One standard card size across desktop and mobile.
- No per-card resize tools or collision/resize solver in the Dashboard.
- Predictable drag reordering in a three-column desktop grid and single-column mobile stack.
- Simple, accessible visibility management through Shown/Hidden tabs.
- Minimal layout state: widget order and visibility only.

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

The helper functions are unit-tested in `__tests__/utils/hearthgrid.test.ts`.

## 4. Grid rendering and interaction

`DashboardWidgetGrid.vue`:

- Renders visible widgets in layout order using CSS Grid.
- Desktop: `repeat(3, minmax(0, 1fr))`; mobile (`max-width: 800px`): single column.
- Every card has the standard height token `--hhb-dashboard-card-height` (`16rem`).
- Edit mode makes the whole card draggable:
  - 5px activation threshold prevents clicks from starting a drag.
  - `pointermove` activates the drag; the source card becomes fixed and follows the pointer
    using the original grab offset.
  - A uniform drop placeholder occupies the source card's current preview slot.
  - Card centre position maps to a target slot index via `hearthGridPointToIndex()`.
  - Nearby cards animate with FLIP-style transforms when the preview order changes.
  - `pointerup` emits the visible widget order; Escape, `pointercancel`, window blur and hidden
    visibility cancel and restore the original order.
  - `lostpointercapture` is ignored; window-level pointer listeners keep the drag alive when DOM
    order changes.
- Mobile single-column drag uses the same slot index logic with `columns = 1`.

`DashboardWidgetList.vue` renders the visible cards as a vertical list in saved order.

## 5. Edit mode and visibility tabs

`DashboardWidgetManager.vue` replaces the old size/list editors:

- Header actions: Save, Cancel, Reset to default.
- Accessible tabs: **Shown (n)** and **Hidden (n)**, with `role="tablist"`, `aria-selected`,
  arrow-key tab switching and connected tab panels.
- Shown tab rows: Hide, Move up, Move down.
- Hidden tab rows: Show, Move up, Move down.
- Move operations reorder within the widget's visibility group, skipping the other group.
- Save persists the draft order and visibility; Cancel discards; Reset restores defaults.
- Focus moves into the manager when entering edit mode and back to Edit dashboard on exit.

The same manager is shown in both Grid and List views. Grid view additionally supports dragging
cards to reorder; List view and the manager move buttons provide keyboard reordering.

## 6. State and persistence

`app/utils/dashboardLayout.ts` provides:

- `createDefaultLayout`, `cloneDashboardLayout`, `mergeDashboardLayout`
- `moveDashboardWidget(layout, widgetId, direction)` — swaps with the next widget in the same
  visibility group.
- `toggleDashboardWidgetVisibility(layout, widgetId)`
- `reorderVisibleWidgets(layout, orderedVisibleIds)` — writes a new visible order back into the
  existing visible slots, preserving hidden widget ordering.

`useDashboardLayout.ts` exposes draft edit state and actions:
`startEditing`, `cancelEditing`, `toggleWidget`, `moveWidget`, `reorderVisibleWidgets`,
`saveLayout`, `resetToDefault`, `setView`.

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

- `.dashboard-grid` — three-column CSS Grid with fixed standard row height and responsive
  single-column collapse.
- `.dashboard-widget` — uniform grid card wrapper.
- `.dashboard-grid-placeholder` — uniform drop placeholder.
- `.dashboard-widget--dragging` — fixed floating card following the pointer.
- `.dashboard-list` — list view stack.
- `.dashboard-manager*` — tabbed widget manager styles (scoped in its component).
- Reduced-motion media query disables transitions/animations.

## 8. Accessibility

- Shown/Hidden tabs use proper tab roles, counts, `aria-selected`, `tabindex` management and
  Left/Right arrow switching.
- Show/Hide and Move up/down are standard buttons with accessible labels and disabled boundaries.
- Whole-card grid dragging is pointer-oriented; keyboard users can use the manager move buttons
  in either view, and the list view remains fully button-driven.
- Placeholder and floating drag state are decorative; focus moves into/out of the manager on edit
  transitions.

## 9. Testing

- `__tests__/utils/hearthgrid.test.ts` — pure reorder and slot-index helpers.
- `__tests__/utils/dashboardLayout.test.ts` — defaults, legacy migration, validation, visibility,
  order/group moves, reorderVisibleWidgets and CSS contract.
- `__tests__/convex/dashboardLayouts.test.ts` — get/save/reset/setView, validation and auth scope.
- `__tests__/composables/useDashboardLayout.test.ts` — draft state, visibility/order, save/cancel/
  reset/view.
- `__tests__/pages/dashboard.test.ts` — rendering, uniform edit/drag, tabs, visibility,
  keyboard moves, view switching, cancel/reset.

## 10. Future work

Priorities for TallyDuo are tracked in `docs/2-development/roadmap.md`:

- Priority 1: uniform grid visual polish, mobile drag/edit hardening, real-browser E2E coverage,
  drag auto-scroll.
- Priority 2: optional widget-level capabilities without reintroducing resize complexity.
- Later/separate: extract the archived adaptive engine as its own advanced library if needed.
