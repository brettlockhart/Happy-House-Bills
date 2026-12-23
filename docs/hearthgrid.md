# HearthGrid — Uniform Dashboard Grid

**HearthGrid** is TallyDuo's in-house dashboard grid engine. The current version is a deliberately
simple uniform-card grid: every widget card has the same size, cards are reordered by dragging
or keyboard arrows, and visibility is managed on cards and in a categorised Widget library while
editing. The Dashboard supports three views — Grid, List and Hybrid — using the same card model.
Hybrid edit mode supports dragging cards within and between sections, including empty sections.

The dashboard follow-up adds library status filters, bulk visibility actions and section totals;
explicit Hybrid Grid/List segmented controls; polite live announcements; small persisted settings
for the Goal progress and Top categories widgets; a transient save/reset toast with Undo; mobile
drag auto-scroll; and a deterministic real-browser Playwright harness. It was deployed live on
21-December-2026 (commits `d4225a2` and `63393d7`). The proper compact List presentation followed
live on 22-December-2026 (commit `f188ac5`).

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
- Minimal layout state: widget order, visibility, hybrid section assignment and optional small
  settings for two settings-capable widgets only.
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

interface DashboardWidgetSettings {
  "budget-goal"?: { goalId: string | null }
  "top-categories"?: { category: string | null }
}
```

Order is represented by the stored widget array. `DASHBOARD_LAYOUT_VERSION` is `5`. Stored layouts
also hold `view` (`grid` by default), `hybridSections` (defaulting to `["grid", "list"]`) and an
optional root `widgetSettings` map keyed by settings-capable widget IDs. Null or absent settings
values mean Automatic. In the Convex schema and save arguments, `widgetSettings` is validated as
a string-keyed `record` whose values are a union of `{ goalId: string | null }` and
`{ category: string | null }`; Convex object validators reject hyphenated field names such as
`budget-goal`, so the handler still performs strict allow-list and value-shape validation on
every save. Legacy fields (`span`, `x`, `y`, `h`) from the previous adaptive engine remain optional
in the Convex schema so existing documents stay valid; they are ignored and stripped on read.
Legacy documents without `widgetSettings` read as an empty map.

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
- `hearthGridListIndexAtPoint(pointY, rows)` — maps a pointer Y position against mixed-height list
  row bounds to an insertion index, used by List and Hybrid List drag.
- `HEARTHGRID_AUTOSCROLL_EDGE = 72` and `HEARTHGRID_AUTOSCROLL_MAX_SPEED = 18`.
- `hearthGridAutoScrollDelta(pointerY, viewportHeight, edgeSize?, maxSpeed?)` — returns a signed
  per-frame scroll delta that is zero in the centre and grows proportionally near the top or bottom
  edge, clamped to the maximum speed.

`app/utils/dragAutoScroll.ts` wraps the pure helper in a small `requestAnimationFrame` scroller
used by grid, page and Hybrid drag interactions.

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
  - In Hybrid edit mode, each card also has a section button to move it to the other section, and
    drag handling is coordinated by `DashboardHybridBoard.vue` across both section grids.
  - Settings-capable cards (`budget-goal` and `top-categories`) also show a settings action that
    opens `DashboardWidgetSettingsModal.vue`.
  - Card content is made `inert` while editing so embedded links cannot be focused or clicked
    during layout editing.
  - `pointerup` emits the new widget order or cross-section move; Escape, `pointercancel`, window
    blur and hidden visibility cancel and restore both the original order and original section.
    `lostpointercapture` is ignored because window-level pointer listeners keep the drag alive when
    DOM order changes.
  - While dragging, the viewport auto-scrolls when the pointer is near the top or bottom edge,
    using `requestAnimationFrame` with speed proportional to edge distance; scrolling stops and
    listeners/timers are cleaned up on drag end, cancellation and unmount.
  - Grid views use the rich card components; List view and the Hybrid List section use dedicated
    proper list row components (`app/components/dashboard/list/*`) selected through registry
    `listComponent`/`listSize` metadata. Rows use fixed default heights (`compact`, `medium` or
    `large`) and expandable details that are transient and collapse in edit mode. List drag and
    Hybrid List drops map the pointer against row midpoints with `hearthGridListIndexAtPoint`, and
    list placeholders match the source widget's list size.
- Edit toolbar (`DashboardEditToolbar.vue`) provides Widget library (with a hidden-count badge),
  Save, Cancel and Reset to default, plus brief instructions. Save and Reset show a transient
  toast (`Dashboard saved` / `Dashboard reset to default`) with an Undo action that auto-dismisses
  after about five seconds. Undo restores the previous saved layout through the save mutation,
  including visibility, order, sections and widget settings; a new save/reset replaces the toast,
  duplicate actions are disabled while persisting, and undo failures show an error message.
- `DashboardWidgetLibrary.vue` is a modal library with search by name, description or category,
  category filters with total catalog counts per category, All/Shown/Hidden status filters whose
  counts are scoped to the current search and category results, and bulk `Show all` / `Hide all`
  actions applying to the currently listed widgets (with disabled states and change counts). It
  shows section or pattern totals such as `Grid section · 3 shown / 7 total` in Hybrid view or
  `Grid pattern · 5 shown / 15 total` in Grid/List view. Each line shows its Shown/Hidden status,
  Show/Hide toggle and pattern indicator: in Grid or List view this is an informational pattern
  pill, while in Hybrid view it is an explicit two-option Grid/List segmented control with icons,
  active styling, `aria-pressed` and a labelled group (`Section for <Title>`). Clicking the active
  option is a no-op; clicking the other option moves the widget to that section. Search, category
  and status filters reset when the modal closes.
- Hybrid view (`DashboardHybridBoard.vue` used by `app/pages/index.vue`) renders ordered
  “Grid cards” and “List cards” sections, each with its own reorder, visibility and empty editing
  state. Empty sections are hidden in normal mode so only populated sections appear. In edit mode
  an empty section is a functional drop target rather than a static hint: dragging over either
  section shows the uniform `Drop here` placeholder, including in an empty target section, and
  dropping moves the widget to that section at the target index. Section controls reorder the two
  sections up or down while editing.
- `DashboardWidgetSettingsModal.vue` provides accessible labelled selects with Automatic, Apply and
  Cancel semantics. `budget-goal` can feature one active goal (a missing/deleted goal falls
  back to Automatic top-three goals); `top-categories` can feature one category from monthly
  approved spending (a selected category without spending shows a clear empty state). Changes are
  made to the draft layout and persisted only on Save; Cancel discards them and Reset clears them.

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
| `budget-goal` | Active goal progress | Up to 3 active goals with progress bars, or one selected active goal (missing selection falls back to Automatic) | Three rows | `/analytics` — View goals |
| `top-categories` | Largest spending categories this month | Up to 3 categories with amount and share of monthly spending, or one selected category with an empty state when it has no spending this month | Three rows | `/analytics` — View analytics |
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

### 5.1 Widget purpose, page relationship and overlap

The Dashboard is a glanceable household summary and action surface, not a replacement for the
detailed pages. Each widget should answer one question or prompt one action; pages own full
histories, filters, editing and exports. Controlled overlap is useful when the Dashboard shows a
recent slice, a total or a next action that links to the owning page.

| Widget | Dashboard job / user need | Related page or tool | Overlap assessment | Proposed list default |
|---|---|---|---|---|
| `balance` | Snapshot of the household's net position: who owes what or settled | `/expenses`, `/analytics` member balances | Snapshot only; the ledger and breakdowns belong on their pages. Keep. | Compact |
| `monthly-spend` | Current-month approved spending at a glance | `/analytics` | Single headline summary, not a category breakdown (that is `top-categories`). Keep. | Medium |
| `needs-attention` | Action queue across pending expenses and receipts to verify | `/expenses`, `/receipts` | Cross-page action summary with counts; not a duplicate list. Keep and link to the queues. | Medium |
| `recent-activity` | Latest household money movements | `/activity` audit log, `/expenses` | Preview only; full audit history belongs on `/activity`. Two-column layout would split chronology, so use width for metadata instead. | Large |
| `upcoming-bills` | Next recurring outgoings preview | `/recurring` | Preview of the next few bills; management stays on `/recurring`. Keep. | Large |
| `budget-goal` | Progress on active goals, or one featured goal | `/analytics` goals, `/planning` targets | Preview with a featured-item setting; goal creation and editing stay on their pages. Keep. | Large |
| `top-categories` | Largest spending categories this month | `/analytics` | Snapshot of category concentration; detailed analysis stays on `/analytics`. Keep. | Large |
| `member-balances` | Who owes or is owed across shared expenses | `/analytics` member balances | Overlaps `member-contributions` in the household domain but answers a different question (settlement position vs paid totals). Keep; consider a future combined household widget option rather than adding more member summaries. | Medium |
| `spending-pace` | Current-month spending compared with last month | `/analytics` trends | One-number indicator; charts and comparisons belong on `/analytics`. Keep. | Medium |
| `quick-actions` | Shortcuts to add an expense, scan a receipt and settle up | Expense dialog, `/receipts`, `/expenses?settle=1` | Does not duplicate a page; it is a launcher for common tasks. Keep. | Large |
| `receipt-inbox` | Recent receipts and items needing review | `/receipts` | Preview and review prompt; overlaps `needs-attention`'s receipt-review count. Keep but coordinate messaging/linking so review alerts are not duplicated noisily. | Large |
| `recurring-total` | Monthly-normalised total of active recurring bills | `/recurring` | Different question from `upcoming-bills` (monthly commitment total vs next due dates) though same domain. Keep concise. | Compact |
| `member-contributions` | How much each member has paid and how many expenses | `/analytics` | Overlaps `/analytics` and `member-balances`; useful alongside balances but a consolidation candidate if both cards feel repetitive to users. | Medium |
| `uncategorised-expenses` | Cleanup nudge for expenses needing a category | `/expenses` | Unique actionable metric; not duplicated elsewhere. Keep. | Compact |
| `storage-usage` | Receipt storage used against quota | `/settings` | Operational/admin metric, low daily value for most households; hidden by default is appropriate. Consider surfacing only when approaching quota or for plan/storage management. | Medium |

### 5.2 List items, sizes and progressive disclosure

List mode is now a proper compact list rather than full-width copies of Grid cards. Each registry
entry defines a `listComponent` under `app/components/dashboard/list/` and a default `listSize`;
rows share the `DashboardListItem.vue` shell and fixed default heights so mixed row heights remain
predictable in normal and edit modes:

| Size | Height | Content |
|---|---|---|
| `compact` | `4.5rem` (72px) | Title/value line plus optional short single-line meta (truncated) or trailing action |
| `medium` | `6.25rem` (100px) | Compact plus secondary line, progress bar, small metadata or paired rows |
| `large` | `9rem` (144px) | Small multi-row preview (up to three rows or paired action/member metrics) |

Current default sizes:

- **Compact:** `balance`, `recurring-total`, `uncategorised-expenses`.
- **Medium:** `monthly-spend`, `needs-attention`, `member-balances`, `spending-pace`,
  `member-contributions`, `storage-usage`.
- **Large:** `recent-activity`, `upcoming-bills`, `budget-goal`, `top-categories`, `quick-actions`,
  `receipt-inbox`.

- **Expanded details** are a transient user-triggered state, not a default size: the row's explicit
  expand button (click, Enter or Space) reveals additional detail inside the row and toggles
  `aria-expanded`. Expansion collapses when entering edit mode, switching views or unmounting; it
  is not persisted. Rows without additional detail have no expand button.
- **Edit mode** keeps every row at its fixed size and hides expand controls so HearthGrid drag
  placeholders and keyboard reordering remain deterministic. `:has(.is-expanded)` allows expanded
  rows in normal mode to grow to their content height (requires modern `:has()` CSS support); the
  expanded state also resets if a row stops being expandable.
- **List-aware drag geometry:** List and Hybrid List drag measure row layout bounds
  (`offsetTop`/`offsetHeight`, unaffected by preview transform animations) and use
  `hearthGridListIndexAtPoint` rather than a uniform `cardHeight + gap` formula. List placeholders
  use the source widget's list size class.
- **Shared widget view models:** `app/composables/dashboardWidgetViewModels.ts` centralises the
  data derivation used by both card and list variants (balance, monthly spend, attention counts,
  recent activity, upcoming bills, goal selection with a shared top-three automatic limit, top
  categories, member balances/contributions, spending pace, receipt inbox, recurring totals,
  uncategorised expenses and storage usage) so the two presentations do not drift.
- **Content use of width:** large rows render richer compact rows (recent activity, bills, goals,
  categories, receipts), while `quick-actions`, `needs-attention`, member metrics and storage use
  wide rows for horizontal actions, metadata, progress or paired values. Chronological lists such
  as `recent-activity` stay single-column and use width for metadata.
- **Accessibility:** the shell renders an explicit expand/collapse button with `aria-expanded` and
  `aria-controls`; links and edit actions sit outside the toggle. Row toggle/link/action targets
  meet 44px on coarse pointers, and edit-mode content remains `inert`.

### 5.3 Customisation model

Customisation should be progressive and constrained; avoid reintroducing resize/collision logic
or per-item style builders.

| Level | Configurable | Persistence | Not configurable |
|---|---|---|---|
| Dashboard | View (Grid/List/Hybrid), widget order, Hybrid section order, default list density (planned), save/reset/undo | Existing layout document; density would be a validated layout field | Free-form canvas, card coordinates, custom themes |
| List section | Section order, density override (planned), section membership | Layout document | Arbitrary per-section layout builders |
| Card / widget | Visibility, section, order, per-widget list size override (planned), featured goal/category settings; future widget-specific filters | `visible`, `section`, optional `widgetSettings`, future validated preferences | Resize handles, arbitrary colours or per-card HTML |
| List item | Expand/collapse transient detail | Not persisted (session UI state) | Per-item styling, saved expansion, per-item ordering |
| Global | Currency, date format, notification preferences, theme in Settings | Existing user/organisation settings | Dashboard-specific overrides of global account settings |

Defaults should be sensible for the majority of households: the original five widgets remain
shown in the mixed default layout; richer widgets use larger list defaults; and every extra option
must earn its place without turning the Widget library into a layout designer.

## 6. State and persistence

`app/utils/dashboardLayout.ts` provides:

- `createDefaultLayout`, `cloneDashboardLayout`, `mergeDashboardLayout`
- `reorderWidgets(layout, orderedIds)` — reorders all widgets (including hidden) by explicit IDs.
- `reorderSectionWidgets(layout, section, orderedIds)` — reorders widgets within one section.
- `setDashboardWidgetSection(layout, widgetId, section)`
- `moveDashboardWidgetToSection(layout, widgetId, section, targetIndex)` — moves a widget across
  sections at an index while preserving the relative order of other widgets and the other section.
- `setDashboardWidgetsVisibility(layout, widgetIds, visible)` — bulk visibility changes.
- `toggleDashboardWidgetVisibility(layout, widgetId)`
- `moveHybridSectionOrder(order, section, direction)`
- Widget settings helpers: `createDefaultDashboardWidgetSettings`,
  `cloneDashboardWidgetSettings`, `serializeDashboardWidgetSettings` (converts the typed map to
  the stored record shape), `normalizeDashboardWidgetSettings` (tolerant read/legacy merge),
  `validateDashboardWidgetSettings` (strict save validation) and `setDashboardWidgetSetting`.

`useDashboardLayout.ts` exposes draft edit state and actions:
`startEditing`, `cancelEditing`, `toggleWidget`, `setWidgetsVisibility`, `reorderWidgets`,
`reorderSection`, `moveWidgetToSection`, `moveWidgetToSectionAt`, `setWidgetSetting`,
`moveSection`, `saveLayout`, `resetToDefault`, `undoLastAction`, `clearUndo`, `setView` and
`widgetSettings` (draft while editing, saved otherwise).

Convex:
- `dashboardLayouts.widgets` stores `{ widgetId, visible, section }` entries plus `view`,
  `hybridSections` and an optional root `widgetSettings` record; legacy optional geometry fields
  remain in `convex/schema.ts`. The save mutation accepts the same record-shaped
  `widgetSettings` validator, and persistence uses `serializeDashboardWidgetSettings`.
- Validation rejects empty/excessive lists, malformed entries, unknown IDs, duplicate IDs, invalid
  visibility, invalid sections, invalid views, invalid hybrid section orders and malformed or
  unknown `widgetSettings` maps; settings values must be null or non-empty strings within the
  length limit.
- All reads/writes remain scoped by authenticated `userId` and `orgId`, with `assertOrgWriteAccess`
  on writes.
- Reset restores the default widget order, visibility, sections, hybrid section order and clears
  widget settings while preserving the selected view.
- Legacy documents keep their stored `layoutVersion` on read and are upgraded to `5` on the next
  save. Settings validation requires plain records; malformed maps, unknown keys and non-plain
  objects are rejected. Allow-listed validation and permission messages are shown; unexpected
  backend errors use a generic user-facing fallback. `Modal` also initialises focus, scroll lock
  and Escape handling when mounted already open and restores focus when unmounted while open.

## 7. Styling

Key classes in `app/assets/css/base.css`:

- `.dashboard-grid` / `.dashboard-grid--list` — three-column grid of uniform cards or single-column
  list of fixed-height rows; root tokens define compact/medium/large list row heights.
- `.dashboard-widget` — uniform card/list row wrapper.
- `.dashboard-widget--list-size-compact|medium|large` — sets each list row height variable.
- `.dashboard-grid-placeholder` / `.dashboard-grid-placeholder--list-*` — card or sized list drop
  placeholder.
- `.dashboard-list-item*` — proper list row shell, summary rows, progress, expand toggle, details,
  actions and links; titles and meta clamp to one line and coarse pointers keep compact padding
  comfortable for 44px controls.
- `.dashboard-widget--dragging` — fixed floating card following the pointer.
- `.dashboard-widget--hidden` — dashed hidden card state while editing.
- `.dashboard-widget__action-button` — edit-mode action button styling for visibility, section and
  settings controls; coarse pointers use 44px touch targets.
- `.dashboard-widget__visibility-toggle` — on-card eye button.
- `.dashboard-widget__settings-toggle` — hook class on the settings action for settings-capable
  cards.
- `.dashboard-widget__hidden-badge` — visible `Hidden` status label.
- `.sr-only` — visually hidden live-region utility.
- `.dashboard-card*` — standard card structure, typography and list rows.
- Dashboard Hybrid viewer styles (including `.dashboard-hybrid__drop-frame`, `.is-drag-over` and
  empty drop targets), Widget library styles and page styles (including `.dashboard-toast`) live
  in their component/page scoped CSS rather than `base.css`.
  Library category/status filters, segmented section buttons, bulk buttons, modal buttons and the
  modal close button use at least 44px minimum target sizes under `@media (pointer: coarse)` while
  remaining compact on desktop.
- Reduced-motion media query disables transitions/animations.

## 8. Accessibility

- Edit cards are focusable (`tabindex="0"` in edit mode) and support keyboard reordering; embedded
  card content is `inert` in edit mode.
- Visibility toggles are buttons with accessible labels (`Hide <Title>` / `Show <Title>`), section
  controls describe their target, settings buttons are labelled (`Widget settings for <Title>`),
  and hidden cards have a visible text badge so state is not conveyed by colour alone.
- List rows expose one expand/collapse button per expandable row with `aria-expanded`, a matching
  `aria-controls` while expanded, and a labelled name (`Expand <Title> details` /
  `Collapse <Title> details`), plus a labelled footer arrow link. List details are hidden in edit
  mode. Row titles truncate safely on narrow widths, and expanded content remains keyboard
  reachable in normal mode while row details do not move focus on collapse.
- Edit toolbar uses a labelled section; focus moves into it on entering edit mode and back to Edit
  dashboard on exit.
- A visually hidden `role="status" aria-live="polite" aria-atomic="true"` region announces
  dashboard edit actions without moving focus: card and library Show/Hide (`<Title> shown.` /
  `<Title> hidden.`), section moves (`<Title> moved to <Grid|List> section.`), reorders, settings
  updates, bulk visibility changes (`3 widgets hidden.`), save success/failure, reset and undo
  (`Change undone.`). Repeated identical messages are cleared and re-announced. The live region
  moves inside the Widget library modal while it is open so announcements remain available inside
  the `aria-modal` dialog. Toast feedback uses the same wording without being a second live
  channel.
- Widget library uses the shared modal focus handling, labelled search, category and status
  controls, bulk action labels with change counts, and Shown/Hidden text in addition to button
  labels. Pattern indicators are read-only text in Grid and List views; in Hybrid view the section
  control is a labelled two-button group (`Section for <Title>`) with `aria-pressed` state and
  meaningful target labels such as `Move Household balance to list section`.
- Widget settings use a shared modal with labelled selects and Apply/Cancel buttons; the modal is
  only mounted while a setting is being edited so closed dashboards do not subscribe to goals.
- Undo is dismissed and cleared when edit mode starts, and the composable rejects undo while
  editing so an undo cannot overwrite an in-progress draft.
- Error feedback uses the `--hhb-color-error` token.
- Hybrid sections are labelled regions with move up/down buttons that disable at their boundaries;
  empty edit-mode sections are functional drop targets.
- Normal-mode cards retain all links and heading semantics.
- Drag interactions are pointer/touch supported; keyboard arrows and the card section button plus
  library segmented control provide equivalent reordering and section movement.
- Coarse-pointer card action buttons, library filters/segments/bulk buttons, view toggles, toast
  actions and modal buttons meet a minimum 44px touch target while preserving focus-visible styles.

## 9. Testing

- `__tests__/utils/hearthgrid.test.ts` — pure reorder, slot-index, mixed-height list row indexing
  and auto-scroll delta helpers.
- `__tests__/utils/dragAutoScroll.test.ts` — rAF scheduling, edge scrolling, centre stop,
  `onScroll` preview callback, `stop()` cancellation, fallback viewport height and missing browser
  API guards.
- `__tests__/utils/dashboardLayout.test.ts` — defaults, legacy migration, validation boundaries,
  visibility, reorder, cross-section moves (including clamped/fractional indexes), bulk
  visibility, widget settings helpers, hybrid order and CSS contract.
- `__tests__/utils/dashboardMetrics.test.ts` — approved-expense filtering, spending pace, top
  categories, uncategorised expenses, recurring totals and signed formatting.
- `__tests__/convex/dashboardLayouts.test.ts` — get/save/reset/setView, hybrid sections, widget
  settings migration/validation/reset, legacy `layoutVersion` preservation/upgrade and auth scope.
- `__tests__/convex/dashboardSchema.test.ts` — schema and save-argument validator contract for
  the optional `widgetSettings` map.
- `__tests__/composables/useDashboardLayout.test.ts` — draft state, visibility/order, hybrid
  actions, bulk visibility, section moves with index, widget settings draft/save/cancel/reset,
  save/reset undo, undo failure sanitisation, duplicate-action guards, `clearUndo`, no-snapshot
  undo and undo-while-editing guard.
- `__tests__/pages/dashboard.test.ts` — rendering, all-cards edit mode, visibility toggle, grid
  drag, hybrid cross-section drag and empty-section drop, drag cancellation via Escape,
  pointercancel, blur and hidden visibility, unmount listener cleanup, narrow-viewport columns,
  inner-grid gap reading, keyboard reorder, cancel/reset, all-hidden recovery, Grid/List/Hybrid
  switching, hybrid section movement and ordering, Widget library controls, live announcements
  (including repeated messages), widget settings modal interaction, save/reset failures, toast
  auto-dismiss/timer cleanup, duplicate-save guard and undo.
- `__tests__/components/dashboardWidgets.test.ts` — registry categories/list metadata, all 15
  card widget states and links, Goal progress and Top categories settings and fallbacks, Widget
  library search, category/status filters and scoped counts, bulk actions and disabled states,
  section/pattern totals, segmented Hybrid controls with `aria-pressed`, pattern indicators,
  toggle/close and filter reset behaviour, settings modal and settings prop passing on cards.
  List widget coverage exercises the shared row shell (expansion, `aria-expanded`, edit-mode
  collapse), size classes in `DashboardWidgetGrid`, all 15 list row components, representative
  expandable details, error/empty states, loading meta, pluralised links and actions.
- Real-browser coverage uses Playwright with a deterministic Vite harness in `e2e/harness/` that
  stubs composables and Convex/Clerk dependencies and renders the real dashboard components. It
  does not depend on production credentials and binds only to loopback. The harness uses local
  reactive state and does not exercise Convex persistence or the toast/Undo persistence path. Run
  it with:

  ```pwsh
  npx playwright install chromium
  npm run test:e2e
  ```

  The suite in `e2e/dashboard.spec.ts` covers pointer drag reorder in Grid view, cross-section
  Hybrid dragging including an empty target section, cancelling a cross-section drag via Escape
  and pointercancel, moving a card with the library segmented control, library status/bulk
  actions, the settings modal (mounted with the same `v-if` + `:is-open="true"` pattern as the
  page), proper list row rendering and expansion in List and Hybrid List sections, mixed-height
  list drag reordering, 15-row fixed-height fit on desktop and narrow touch layouts, and
  real-browser drag auto-scroll in Grid and Hybrid views. Normal `npm test` stays Vitest-only so
  it does not require a browser binary.

## 10. Future work

Priorities for TallyDuo are tracked in `docs/2-development/roadmap.md`:

- Deployed live in the dashboard follow-up on 21-December-2026 (commits `d4225a2` and `63393d7`;
  implementation, security and test coverage reviews all passed): cross-section Hybrid drag,
  library status filters/bulk actions/totals and segmented controls, live announcements,
  per-widget settings for Goal progress and Top categories, save/reset toast with Undo, drag
  auto-scroll, coarse-pointer touch targets and the deterministic Playwright harness.
- Deployed live in the proper List update on 22-December-2026 (commit `f188ac5`): proper compact
  List rows with registry default sizes, shared `DashboardListItem` shell, shared card/list view
  models, expandable details, list-aware drag geometry, list widget/E2E coverage, production
  deployment preflight (`npm run deploy:preflight`) and CI production build environment wiring.
  Persisted per-widget list size overrides and list density controls remain a future
  customisation step. Direct production deployment uses Better Auth and the current Convex data
  backend; production preflight and bundle checks are in place, while a real Stripe price ID,
  legacy Clerk cleanup and optional CI/CD hardening remain tracked in `docs/2-development/roadmap.md`.
- Remaining Priority 1: cross-browser/device verification (Chrome, Safari, Firefox, iOS Safari and
  Android Chrome), content-fit review for all 15 cards, broader touch-device editing checks and
  visual polish for drop states.
- Priority 2: optional widget-level capabilities without reintroducing resize complexity.
- Later/separate: extract the archived adaptive engine as its own advanced library if needed.
