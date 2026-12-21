# HearthGrid Adaptive Engine (Archived)

> **Archived:** 21-December-2026. The adaptive resize/collision engine was retired from
> TallyDuo after scope review. The implementation remains available in git commit `b52e88f`
> and may be developed separately as a standalone advanced grid engine later. The active
> TallyDuo dashboard uses the simplified uniform HearthGrid documented in `docs/hearthgrid.md`.

**HearthGrid** was TallyDuo's in-house adaptive dashboard grid engine. It is designed as a standalone, framework-agnostic layout library that currently powers the grid view of the Dashboard and is intended to be extractable into its own package later.

The engine is inspired by three proven layout libraries:

- **GridStack.js** — explicit `x/y/w/h` node geometry, collision push and compaction.
- **Grid Layout Plus / React Grid Layout** — pinned active item, collision propagation queue, vertical compaction and deterministic ordering.
- **Muuri** — pointer-following dragged item, separate drop placeholder and layout animation principles.

## 1. Design goals

- Cards occupy explicit cells in a three-column grid and may span multiple columns and rows.
- The dragged or resized card is **dominant**: its target position and size win.
- Displaced cards adapt with the least disruption possible: shrink width first, move only when necessary, preserve relative order and compact upward afterwards.
- Layout state is pure data (`x`, `y`, `w`, `h`) so it can be persisted, validated and tested without a DOM.
- Grid interaction is mouse/touch-first; the list view retains full button and select keyboard controls.
- Mobile layouts fall back to a single column while retaining saved grid geometry for desktop.

## 2. Coordinate system

- Columns: `0..2` (`HEARTHGRID_COLUMNS = 3`).
- Width `w`: `1..3` columns.
- Height `h`: `2..6` rows (`HEARTHGRID_MIN_HEIGHT = 2`, `HEARTHGRID_MAX_HEIGHT = 6`).
- Row `y`: `0..98` (`HEARTHGRID_MAX_ROW = 100`).
- `x + w <= 3`.
- Row height is defined by the CSS token `--hhb-dashboard-row-height` (`5.25rem` / 84px).
- Cell overlap is exclusive on boundaries: `a.x + a.w <= b.x` is not an overlap.

### Widget state

Dashboard widgets are stored in Convex with optional grid fields for backward compatibility:

```ts
interface DashboardWidgetState {
  widgetId: DashboardWidgetId
  visible: boolean
  span: DashboardWidgetSpan // width in columns, 1..3
  x: number               // column start, 0..2
  y: number               // row start
  h: number               // row span, 2..6
}
```

`span` remains the canonical width so the existing list view width control continues to work. `x`, `y` and `h` are required in the effective layout returned by the backend and are optional in the stored schema to allow legacy rows without coordinates to be migrated.

### Default layout

| Widget | x | y | w (`span`) | h |
|---|---:|---:|---:|---:|
| `balance` | 0 | 0 | 1 | 2 |
| `monthly-spend` | 1 | 0 | 1 | 2 |
| `needs-attention` | 2 | 0 | 1 | 2 |
| `recent-activity` | 0 | 2 | 3 | 3 |
| `upcoming-bills` | 0 | 5 | 3 | 3 |

`DASHBOARD_LAYOUT_VERSION` is `2`. Version 1 layouts stored only `widgetId`, `visible` and `span`; they are migrated during `mergeDashboardWidgets()` using first-fit placement.

## 3. Engine module: `app/utils/hearthgrid.ts`

HearthGrid is a pure TypeScript module with no Vue, DOM or Convex dependencies. It exports:

### Constants and types

- `HEARTHGRID_COLUMNS`
- `HEARTHGRID_COLUMN_SPAN_MIN`, `HEARTHGRID_COLUMN_SPAN_MAX`
- `HEARTHGRID_DEFAULT_HEIGHT`, `HEARTHGRID_MIN_HEIGHT`, `HEARTHGRID_MAX_HEIGHT`
- `HEARTHGRID_MAX_ROW`
- `HearthGridItem { id, x, y, w, h }`
- `HearthGridPoint { x, y }`
- `HearthGridOptions { columns?, allowShrink?, compact? }`
- `HearthGridResolution<T> { items, resizedIds, movedIds }`

### Functions

- `hearthGridRectsOverlap(first, second)` — rectangle intersection test.
- `hearthGridClampItem(item, columns?)` — clamps width, height and position into legal bounds.
- `hearthGridRowCount(items)` — total rows required by a layout.
- `hearthGridCompact(items, options?)` — vertical compaction preserving columns and order.
- `hearthGridResolveDrop(items, active, target, options?)` — resolves a dominant drag placement.
- `hearthGridResolveResize(items, activeId, width, height, options?)` — resolves a dominant resize.
- `hearthGridReflow(items, options?)` — deterministic overlap resolution for migrations and implicit edits.

## 4. Algorithms

### 4.1 Dominant drop

`hearthGridResolveDrop()` follows the Grid Layout Plus `propagateActive` pattern:

1. Clamp and pin the active card at the snapped `target.x` / `target.y`.
2. Process every other card in its original visual order (`y`, then `x`, then array order).
3. If a card does not collide with already-settled items, leave it untouched.
4. If it collides, call `findBestPlacement()`.

### 4.2 Least-disruption placement

`findBestPlacement()` searches free rectangles near the card's original geometry. Candidate widths range from the original width down to 1 (unless `allowShrink: false`). Each candidate is scored:

```text
score =
  (original.w - candidate.w) * 18   // resize cost per column
  + abs(candidate.y - original.y) * 20  // row move cost
  + abs(candidate.x - original.x) * 4   // column shift cost
  + (moved upward ? 4 : 0)              // prefer downward pushes
  + (resized and moved ? 8 : 0)         // avoid compound disruption
```

Ties are broken deterministically by larger remaining width, smaller row, then smaller column. This produces the behaviour requested for the dashboard:

- A 1-column card hovering a 3-column card shrinks the target to 2 columns on the same row.
- A 2-column card hovering a 3-column card shrinks it to 1 column or moves it only when shrinking would be more disruptive.
- A 3-column card takes its own row and pushes occupants nearby.
- Cards that are not affected by the dominant placement stay exactly where they are.

### 4.3 Compaction

After collision resolution, `hearthGridCompact()` moves non-active cards upward as far as possible without colliding with the pinned active card or earlier settled cards. Columns, widths, heights and relative order are preserved. This mirrors GridStack's `compact()` and Grid Layout Plus's `verticalCompactor`.

### 4.4 Resize

`hearthGridResolveResize()` pins the active card at its current `x`/`y` with the requested `w`/`h`, then runs the same neighbour adaptation and compaction pipeline.

### 4.5 Migration and reflow

`hearthGridReflow()` processes cards in order, placing any card that overlaps already-placed cards using `findBestPlacement()`, then compacts. The backend's `mergeDashboardWidgets()` uses first-fit row-major placement for missing or invalid coordinates so legacy layouts migrate deterministically.

## 5. Persistence and validation

### Convex schema

`dashboardLayouts.widgets` stores `widgetId`, `visible`, `span` and optional `x`, `y`, `h`. The effective layout returned by `dashboardLayouts.get` always includes all coordinates. `save`, `setView` and `reset` use `assertOrgWriteAccess` and the authenticated user's `userId`/`orgId`.

### Validation

`validateDashboardWidgets()` rejects:

- empty, excessive or malformed arrays;
- unknown, duplicate or missing widget IDs;
- invalid visibility, width, height, column or row values;
- `x + span > 3`;
- overlapping **visible** widgets.

Hidden widgets keep their stored coordinates but do not occupy grid cells, so they may overlap visible or hidden widgets until they are shown. Showing a hidden widget re-enters through HearthGrid's dominant placement.

### Reset

Reset restores the default geometry from `DASHBOARD_WIDGET_DEFAULTS` while preserving the stored grid/list view preference.

## 6. Frontend architecture

### `DashboardWidgetGrid.vue`

Responsibilities:

- Converts widget state to `HearthGridItem` values and back.
- Renders a CSS grid with explicit `grid-column` and `grid-row` placement.
- Measures grid geometry (`columnWidth`, `rowHeight`, `gap`) from the rendered container.
- Converts pointer position and grab offset into a snapped target cell:
  - `cardLeft = pointerX - grabOffsetX`
  - `targetX = round((cardLeft - gridLeft) / (columnWidth + gap))`
  - `targetY = round((cardTop - gridTop) / (rowHeight + gap))`
  - `x` is clamped to `0..3-w` and `y` to `0..100-h`.
- Runs `hearthGridResolveDrop()` on every target change and stores the resolved layout as preview state.
- Renders a drop placeholder at the active preview cell (`grid-column`, `grid-row`) spanning the active card's width and height.
- Renders the dragged card itself as a fixed-position floating card that follows the pointer, preserving the user's grab offset. No separate ghost pill is used.
- Animates neighbouring cards with FLIP-style Web Animations (`transform: translate(...)`) when the preview layout changes.
- Updates cell drop-target overlay and active cell highlight (spanning all cells covered by the active card).
- Tracks resized neighbours and shows an auto-resize badge.
- Commits the preview layout via `apply-layout` on drop/resize release; Escape, pointer cancel and lost capture clear the preview without emitting.

### Drag lifecycle

1. Pointer down records pending drag with grab offset, card width/height and source visibility.
2. Drag does not activate until pointer movement exceeds `DRAG_ACTIVATION_DISTANCE = 5px`; simple clicks do nothing.
3. Activation begins the floating card; first pointer move computes target cell and preview layout.
4. Pointer move updates pointer coordinates, target cell, preview and placeholder.
5. Pointer up emits `apply-layout` with updated visible widgets (and newly shown hidden widget when applicable).
6. Cancel paths restore the previous draft.
7. When dragging a visible card over the hidden tray, the preview shows remaining cards compacted and the tray highlights; dropping hides the active widget.

### Resize handles

- Right edge handle adjusts `w` with snapping to `columnWidth + gap`.
- Bottom edge handle adjusts `h` with snapping to `rowHeight + gap`.
- Both preview live through `hearthGridResolveResize()`, commit on pointer up and restore on cancel.
- Keyboard `ArrowLeft`/`ArrowRight` adjust width; `ArrowUp`/`ArrowDown` adjust height.

### Hidden tray

- Visible cards dragged into the hidden tray are hidden and remaining visible cards compact upward.
- Hidden cards appear as draggable chips in the tray.
- Dragging a hidden chip into the grid shows it at the snapped target cell with dominant placement.
- Dragging into an empty grid places the hidden card at `(0, 0)`.

### List view

`DashboardLayoutEditor.vue` keeps explicit controls for visibility, order, width and height. Width changes update `span` and run HearthGrid reflow; height changes update `h` and run HearthGrid reflow. `DashboardWidgetList.vue` renders the card stack in saved order.

### State helpers: `app/utils/dashboardLayout.ts`

- `createDefaultLayout`, `cloneDashboardLayout`, `mergeDashboardLayout`
- `applyDashboardLayoutUpdates(layout, updates)` — merge grid/drag/resize updates by widget ID without changing array order.
- `reflowDashboardLayout(layout, { activeId? })` — pin active card (resize) or reflow missing overlaps.
- `toggleDashboardWidgetVisibility(layout, widgetId)` — hide with compaction or show with dominant placement.
- `setDashboardWidgetSpan`, `setDashboardWidgetRowSpan` — update size and reflow.

### Composable: `useDashboardLayout.ts`

- Loads effective layout and view from Convex.
- Maintains saved draft and edit mode.
- Actions: `startEditing`, `cancelEditing`, `toggleWidget`, `moveWidget`, `applyGridLayout`, `setWidgetSpan`, `setWidgetRowSpan`, `saveLayout`, `resetToDefault`, `setView`.

## 7. Styling

Key CSS classes in `app/assets/css/base.css`:

- `.dashboard-grid` — three-column CSS grid with `--hhb-dashboard-row-height` and `gap`.
- `.dashboard-grid-drop-cells`, `.dashboard-grid-cell`, `.dashboard-grid-cell--active` — cell drop-target overlay.
- `.dashboard-grid-placeholder` — dominant drop slot spanning cells.
- `.dashboard-widget` — grid item wrapper positioned via inline `grid-column`/`grid-row`.
- `.dashboard-widget--dragging` — floating dragged card.
- `.dashboard-widget__resize-handle`, `.dashboard-widget__resize-height-handle` — resize handles.
- `.dashboard-widget__resize-badge`, `.dashboard-widget__auto-resize-badge` — live resize feedback.
- `.dashboard-hidden-tray` — hidden widget tray and drop target.
- `@media (max-width: 800px)` — single-column mobile fallback and resize handle hiding.
- `@media (prefers-reduced-motion: reduce)` — disables transitions.

## 8. Accessibility

- Whole-card drag is pointer/touch oriented; keyboard users retain complete control in the list view editor.
- Grid resize handles are focusable buttons with descriptive `aria-label` values and arrow-key support.
- Hidden tray chips are draggable pointer controls; all visibility/order/width/height controls remain available in list view.
- Cell overlays, placeholders and floating cards are `aria-hidden`.
- `prefers-reduced-motion` disables preview animations and CSS transitions.

## 9. Testing

- `__tests__/utils/hearthgrid.test.ts` — pure engine: clamping, overlap, compaction, dominant drop, cascade pushes, resize, deterministic reflow.
- `__tests__/utils/dashboardLayout.test.ts` — defaults, legacy merge, validation including overlap rules, visibility reflow, span/height reflow, CSS contract.
- `__tests__/convex/dashboardLayouts.test.ts` — get/save/reset/setView, coordinate persistence, validation, auth scoping.
- `__tests__/composables/useDashboardLayout.test.ts` — draft state, apply grid updates, save/cancel/reset/view.
- `__tests__/pages/dashboard.test.ts` — whole-card drag, snap targeting, dominant target adaptation, placeholder/floating card, resize handles, keyboard resize, hidden tray, view switching, list edit mode.

## 10. Future library extraction

HearthGrid is deliberately decoupled from Vue and Convex. To extract it as a standalone package later:

- Move `app/utils/hearthgrid.ts` to a package entry with no app aliases (currently dependency-free).
- Keep `id`, geometry and options generic; widget payloads are already preserved through generic `T extends HearthGridItem`.
- Add framework bindings separately (Vue composable/component adapter) around the pure engine API.
- Keep adapters responsible for pointer-to-cell conversion, pixel geometry and persistence.

## 11. Known limitations

- Fixed row height means taller content uses a larger `h`; content beyond the cell height is clipped by the card overflow rule.
- Dragging/editing is pointer-first in grid view; list view is the keyboard-editable fallback.
- Collision resolution pushes cards down or shrinks them; it does not perform arbitrary free-form 2D packing across disconnected gaps beyond vertical compaction.
- Grid geometry is recomputed on layout changes, window resize and ResizeObserver events; mid-CSS-transition measurements may settle one frame later.

## 12. References studied

- GridStack.js engine (`gridstack-engine.ts`): `collide`, `_fixCollisions`, `moveNode`, `compact`, swap/touching rules.
- Grid Layout Plus: `hasAnyCollision` upper-edge sweep, `propagateActive`, `verticalCompactor`, `normalizeWithPinnedItem`.
- Muuri: drag placeholder separation, drag sort thresholds, bounce-back heuristics, layout animations.
