---
status: Complete
package: frontend
priority: high
created: 17-December-2026
updated: 17-December-2026
tags: [frontend, design-system, styling, components, tokens, ui, tabs, settings]
---

# Design Guide: UI Conventions and Component Patterns

**Date:** 17-December-2026
**Status:** Complete
**Audience:** Frontend engineers, UI designer

## 1. Purpose

Document the implemented UI conventions for the Happy House Bills Nuxt 4 app so that new
screens stay consistent with the existing design language. It supersedes the token values in
the earlier `tech-specs/frontend/ui-spec.md` where they differ (D15), recording the current
token values, shared component patterns, and the rules for adding new UI without one-off
styles. The guide is periodically compared against the third-party Linear DesignKit
reference; differences in density and radius are deliberate, with the rationale recorded in
the Key Decisions table below.

### Design summary

| Property | Value |
|----------|-------|
| Font | Inter (body, UI and brand), JetBrains Mono fallback stack (technical) |
| Base size | 16 px body; 14 px UI labels; 13 px minimum |
| Control height | 44 px minimum (36 px compact `hhb-btn--sm`) |
| Radius | 8 px buttons, tabs, inputs and sidebar links; 12 px cards; 20 px modals; pill utilities |
| Density | Comfortable |
| Elevation | Flat-first — shadows only for floating overlays |
| Motion | Fast and subtle (100–250 ms), standard easing; reduced motion honoured |
| Breakpoints | 480 px compact, 640 px mobile, 720 px narrow content, 768 px sidebar drawer |
| Accent | Watermelon (`#C82F4B` light / `#D63A54` dark), monochrome surfaces |
| Themes | Light (default) and dark |
| Feel | Calm, readable consumer-finance tool |

## 2. Scope

### In scope

- Design tokens: colour, typography, spacing, radius, elevation, motion, z-index, breakpoints
- Page layouts: shell, archetypes, grids, responsive behaviour and loading states
- Shared components: buttons, tabs (`AppTabs`), icons (`Icon`), form controls, toggles, badges, flyouts, dialogs, toasts, tables and charts
- The settings layout pattern (sections, rows, constrained control column, action bars)
- Microinteractions and motion: states, durations, easing and feedback rules
- Accessibility baselines and contribution rules

### Out of scope

- Foundational colour/typography rationale (covered by `tech-specs/frontend/ui-spec.md`)
- Responsive breakpoints beyond the settings layout (covered by `tech-specs/frontend/mobile-compat.md`)
- Backend/API contracts (covered by `tech-specs/backend/api-contract.md`)

## 3. Key Decisions

| ID | Decision | Rationale | Source |
|----|----------|-----------|--------|
| D1 | Use `--hhb-*` CSS custom properties only; no hardcoded colours, sizes, or spacing in components | Keeps light/dark themes and future retheming consistent; stops style drift | `app/assets/css/tokens.css` |
| D2 | Body text and the TallyDuo brand wordmark use Inter (16 px body, 18 px bold brand) | Consistent typography across UI and brand; Space Grotesk was removed to simplify the font stack | `nuxt.config.ts`, `app/assets/css/base.css` |
| D3 | Minimum supporting text is 13 px (`--hhb-text-xs`); descriptions use 14 px (`--hhb-text-sm`) and `--hhb-color-text-secondary` | Easier reading than 12 px muted copy; keeps hierarchy clear | `app/assets/css/tokens.css`, `app/pages/settings.vue` |
| D4 | Icons are inline SVG from `app/components/Icon.vue` (Lucide-style paths); no emoji or icon font | No external dependency, theme-aware via `currentColor`, consistent stroke weight | `app/components/Icon.vue` |
| D5 | Tabs use the shared `AppTabs` component with button styling and `--hhb-radius`; no bespoke tab markup | Matches the sidebar button radius; one keyboard/ARIA implementation for every tabbed surface | `app/components/AppTabs.vue`, `app/assets/css/base.css` |
| D6 | Settings use sections and two-column rows (label/description + constrained 20 rem control column) instead of cards | Cleaner, more scannable settings; controls stay compact while the content container width stays constant | `app/assets/css/base.css`, `app/pages/settings.vue` |
| D7 | One toggle pattern (`settings-toggle`) with a track, thumb, and optional label; no second toggle implementation | Consistent affordance and motion; avoids broken thumb transitions | `app/pages/settings.vue` |
| D8 | Keep 16 px body copy, 44 px controls and 8 px button radius instead of the Linear reference's 13 px, 32 px and pill controls | Consumer readability, touch accessibility and the sidebar-matched radius take precedence over copying a compact pro-tool density | Design comparison, 17-December-2026 |
| D9 | Flat-first elevation: shadows only for floating overlays (menus, dropdowns, toasts, modals); static surfaces and controls use borders and surface contrast | Reduces visual noise and matches the reference direction while keeping hierarchy clear | `app/assets/css/base.css` |
| D10 | Chart series colours use `--hhb-chart-1` … `--hhb-chart-5` tokens | Theme-aware, consistent data visualisation with no hardcoded hex in chart components | `app/assets/css/tokens.css`, `app/pages/partner.vue` |
| D11 | Adopt Linear-informed layout discipline: explicit page archetypes, a 900 px content column, bottom-hairline page headers, constrained control columns and a documented breakpoint scale | Predictable alignment and navigation without bespoke page grids | Design comparison (Linear reference), `app/assets/css/base.css` |
| D12 | Motion is fast and restrained: 100/150/250 ms durations with standard easing; transitions limited to colour, opacity, box-shadow, transform and layout-size changes such as sidebar width; no bounce; reduced motion disables all | Feels instant and professional; avoids distracting or inaccessible animation | `app/assets/css/tokens.css` |
| D13 | Floating flyouts share one surface, geometry and keyboard contract via `FlyoutMenu`: elevated bordered panel, 8 px gap, sidebar flyouts clear of the sidebar and toolbar, below-flip when narrow, Escape/outside dismissal and focus return | Consistent menus across the switcher, action menus, notifications and user menu | `app/components/FlyoutMenu.vue`, `app/utils/flyoutPosition.ts` |
| D15 | Where the earlier `ui-spec.md` differs from the implementation (palette, typography, radii, theme switching and token names), this guide and `app/assets/css/tokens.css` are authoritative | The implementation standardised on a watermelon accent and Inter, explicit themes and 8 px radii; the older spec values are stale | Design comparison, `tech-specs/frontend/ui-spec.md` |
| D16 | Displayed UI data comes from reactive Convex queries (`useConvexQuery` or domain composables), not one-off mount snapshots; derived text/lists use `computed` and local selection state reconciles with `watch` | Mutations anywhere (for example renaming a household) update the sidebar and other views automatically without a refresh | `app/components/HouseholdSwitcher.vue`, `app/composables/useExpenses.ts` |

## 4. Open Questions

| ID | Question | Status | Notes |
|----|----------|--------|-------|
| — | No open questions at this time | — | Update this table when a design-system question arises |

## 5. Cross-References

- `tech-specs/frontend/ui-spec.md` — original design intent; token values superseded by this guide (D15)
- `tech-specs/frontend/mobile-compat.md` — responsive breakpoints and mobile layout rules
- `spec-gaps.md` — open questions register

## 6. Implementation Dependencies

- **Depends on:** `tech-specs/frontend/ui-spec.md` (historical design intent; token values superseded by this guide)
- **Blocks:** none
- **Consumer integration:** `app/assets/css/tokens.css`, `app/assets/css/base.css`,
  `app/components/AppTabs.vue`, `app/components/Icon.vue`, `app/pages/settings.vue`

## 7. Design Tokens

All tokens live in `app/assets/css/tokens.css`. Light mode is defined on `:root`; dark mode
overrides colours and shadows on `:root[data-theme="dark"]`.

### 7.1 Colour

| Token | Purpose |
|-------|---------|
| `--hhb-color-bg`, `--hhb-color-bg-alt` | Page and app backgrounds |
| `--hhb-color-bg-elevated` | Surfaces that sit above the background (cards, menus, dropdowns) |
| `--hhb-color-bg-sunken` | Recessed tracks, hover states, segmented-control background |
| `--hhb-color-border`, `--hhb-color-border-strong` | Hairline dividers and stronger control outlines |
| `--hhb-color-text` | Primary text |
| `--hhb-color-text-secondary` | Supporting text and descriptions |
| `--hhb-color-text-muted` | Tertiary metadata only; tuned for AA contrast |
| `--hhb-color-primary` | Primary actions, active tabs, links, focus rings |
| `--hhb-color-primary-dark` | Link text and hover states |
| `--hhb-color-primary-subtle` | Tinted surfaces (active nav, switcher trigger) |
| `--hhb-color-primary-contrast` | Text on primary backgrounds |
| `--hhb-color-error`, `--hhb-color-warning`, `--hhb-color-success`, `--hhb-color-info` | Semantic states and their `-subtle` backgrounds |
| `--hhb-chart-1` … `--hhb-chart-5` | Ordered chart series colours (theme-aware) |
| `--hhb-btn-*` | Button background gradients for rest and hover states per variant |
| `--hhb-color-sidebar-*` | Sidebar text, strong, icon, accent-icon and active colours (white in dark mode) |
| `--hhb-color-scrim`, `--hhb-color-scrim-strong` | Modal/overlay scrims (standard and strong photo-viewer backdrop) |

Rules:

- Use semantic tokens, never raw hex values, in components.
- Use `--hhb-color-text-secondary` for descriptions and hints. Reserve `--hhb-color-text-muted`
  for non-essential metadata.
- Check contrast in both themes; primary text on primary backgrounds uses
  `--hhb-color-primary-contrast`.
- Stored user-selected values (for example, category colours saved in the database) are data
  rather than design tokens; UI chrome and defaults still use tokens.

### 7.2 Typography

| Token | Value | Typical use |
|-------|-------|-------------|
| `--hhb-font-sans` | Inter, system stack | Body, UI and brand wordmark |
| `--hhb-font-mono` | JetBrains Mono, system monospace fallback | Technical identifiers (audit-log user IDs); JetBrains Mono is not currently loaded from Google Fonts |
| `--hhb-text-xs` | 0.8125 rem (13 px) | Badges, captions, compact buttons |
| `--hhb-text-sm` | 0.875 rem (14 px) | UI labels, descriptions, tabs, buttons |
| `--hhb-text-base` | 1 rem (16 px) | Body copy and form inputs |
| `--hhb-text-lg` | 1.125 rem (18 px) | Section titles |
| `--hhb-text-xl` | 1.25 rem (20 px) | Modal titles |
| `--hhb-text-2xl` | 1.5 rem (24 px) | Page titles |
| `--hhb-text-3xl` | 1.875 rem (30 px) | Large display headings |
| `--hhb-text-4xl` | 2.25 rem (36 px) | Hero headings |
| `--hhb-leading-tight` | 1.25 | Headings |
| `--hhb-leading-normal` | 1.6 | Body and descriptions |
| `--hhb-leading-relaxed` | 1.75 | Long-form copy |
| `--hhb-letter-tight` | -0.01 em | Headings and display text |

Rules:

- Body text is 16 px; supporting text must not drop below 13 px.
- Descriptions and hints use 14 px (`--hhb-text-sm`) with the normal line height.
- Headings use weight 600; page titles use weight 700.

### 7.3 Spacing

Use the scale in `tokens.css`: `space-1` 4 px, `space-2` 8 px, `space-3` 12 px,
`space-4` 16 px, `space-5` 24 px, `space-6` 32 px, `space-8` 48 px, `space-10` 64 px,
`space-12` 96 px.

- Page shell padding is `space-6` on desktop and `space-4` on mobile (handled by
  `.hhb-app-main`).
- Sections are separated by `space-6` plus a hairline divider.
- Row spacing uses `space-4`; inline control groups use `space-2` to `space-3`.

### 7.4 Radius and elevation

| Role | Token | Value |
|------|-------|-------|
| Buttons, tabs, inputs, sidebar links, toggles | `--hhb-radius` | 0.5 rem (8 px) |
| Small inner controls | `--hhb-radius-sm` | 0.375 rem (6 px) |
| Cards and stat surfaces | `--hhb-radius-card` / `--hhb-radius-xl` / `--hhb-radius-lg` | 0.75 rem (12 px) |
| Modals | `--hhb-radius-2xl` | 1.25 rem (20 px) |
| Pills (badges, toggle tracks, progress bars) | `--hhb-radius-full` | 9999 px |

Buttons use the same 8 px radius as the sidebar links rather than a pill shape.

Elevation is **flat-first**: static surfaces (cards, stats, auth panels) and controls
(buttons, brand mark, active tabs, toggles) have no shadow and rely on borders and surface
contrast. Shadows are reserved for floating overlays — menus and dropdowns (`shadow-md` /
`shadow-xl`), toasts and notification panels (`shadow-lg`), and modals (`shadow-xl`). Focus
rings use `--hhb-ring`.

### 7.5 Motion

| Token | Value | Use |
|-------|-------|-----|
| `--hhb-duration-fast` | 100 ms | Hover/pressed colour feedback, chevron rotation, flyout fade |
| `--hhb-duration` | 150 ms | Default transitions (background, border, colour, small transforms) |
| `--hhb-duration-slow` | 250 ms | Sidebar width, drawer slides, progress fills |
| `--hhb-ease-standard` | cubic-bezier(0.4, 0, 0.2, 1) | Default easing |
| `--hhb-ease-out` | cubic-bezier(0, 0, 0.2, 1) | Elements entering the viewport |
| `--hhb-transition` | `var(--hhb-duration) var(--hhb-ease-standard)` | Shorthand used across components |
| `--hhb-transition-base` | alias of `--hhb-transition` | Compatibility alias |
| `--hhb-transition-slow` | `var(--hhb-duration-slow) var(--hhb-ease-standard)` | Slow transitions |

Motion rules are in §11.

### 7.6 Z-index and breakpoints

| Token | Value | Layer |
|-------|-------|-------|
| `--hhb-z-sticky` | 40 | Sticky shell element (base header rule) |
| `--hhb-z-menu` | 50 | In-context menus and notification panels |
| `--hhb-z-overlay` | 90 | Scrims and backdrops (mobile sidebar overlay, switcher backdrop) |
| `--hhb-z-drawer` | 95 | Mobile sidebar drawer |
| `--hhb-z-header` | 100 | App header |
| `--hhb-z-dropdown` | 100 | Positioned/teleported dropdowns |
| `--hhb-z-modal` | 100 | Modal overlay |
| `--hhb-z-popover` | 1000 | Popovers, skip link and user menu |
| `--hhb-z-fullscreen` | 1000 | Fullscreen overlays (receipt viewer, report builder, auth overlay) |
| `--hhb-z-toast` | 1200 | Toasts |

Never hardcode a z-index; pick the semantic token. `--hhb-z-popover` and `--hhb-z-fullscreen`
share the 1000 tier, and `--hhb-z-header`, `--hhb-z-dropdown` and `--hhb-z-modal` share the
100 tier; within a tier, DOM order and stacking contexts decide ordering.

Breakpoints are desktop-first `max-width` media queries. CSS custom properties cannot be used
in media queries, so use these literal values:

| Name | Max width | Behaviour |
|------|-----------|-----------|
| Compact | 480 px | Tightest spacing, stacked action groups |
| Mobile | 640 px | Main padding drops to 16 px, compact page headers, wrapping banners, stat grid collapses to one column |
| Narrow | 720 px | Settings rows collapse to one column, controls full width |
| Drawer | 768 px | Sidebar becomes an off-canvas drawer; header shows the menu toggle |

### 7.7 Themes

- Light is the default and is defined on `:root`. Dark mode overrides colour and shadow
  tokens on `:root[data-theme="dark"]`; `color-scheme` follows the active theme.
- The active theme is stored in `localStorage` under `hhb-theme` (`light` or `dark`) and is
  applied to `document.documentElement[data-theme]` by an inline script in `nuxt.config.ts`
  before hydration, so there is no light flash on reload. The header user menu toggles it in
  `default.vue`.
- Theme choice is explicit: the `prefers-color-scheme` block only sets `color-scheme` and
  does not switch token values. A user without a saved choice starts in light.
- Add new theme-sensitive tokens to both `:root` and `:root[data-theme="dark"]`, and keep
  components free of theme conditionals by using semantic tokens.
- Verify both themes before completing a change, checking contrast, borders and scrims.

## 8. Layout and Page Shell

### 8.1 Content area

- `.hhb-app-main` owns the outer content padding (`--hhb-space-6` desktop, `--hhb-space-4`
  mobile). `.hhb-content` caps the content at 900 px and centres it.
- `.hhb-page` adds no padding of its own; pages align with the shell padding.
- `.hhb-page-header` has bottom padding only, a bottom hairline, and a `--hhb-space-6`
  bottom margin so the title aligns with the content below and the gap under the header is
  consistent on every page. Page titles use `--hhb-text-2xl` at weight 700.
- Tabbed pages place `AppTabs` directly under the page header; the tab bar uses
  `--hhb-space-6` bottom margin, matching the header gap.

### 8.2 App chrome

- **Skip link:** `.hhb-skip-link` is the first focusable element, positioned off-screen above
  the header (`top: -100px`) and revealed at `top: 0` on focus. It targets
  `#hhb-main-content` (`<main tabindex="-1">`) and uses `--hhb-z-popover`.
- **Header (56 px):** `.hhb-app-header` is sticky at the top with height
  `var(--hhb-header-height)`, `--hhb-z-header`, an elevated background, a bottom hairline and
  `--hhb-space-4` inline padding. Left side: the mobile menu toggle (hidden above 768 px) and
  the brand (32 px gradient mark with the `brand` icon plus the Inter wordmark).
  Right side: notification bell and the user menu.
- **User menu:** initials avatar, display name and chevron trigger a dropdown containing the
  light/dark theme toggle and sign out. The trigger exposes `aria-expanded` and
  `aria-haspopup="menu"`.

### 8.3 Sidebar

- Width 275 px expanded, 60 px collapsed (`is-collapsed`); sticky below the header with
  height `calc(100dvh - var(--hhb-header-height))` and its own vertical scroll. The footer is
  pinned to the bottom of the rail with `margin-top: auto` (the rail scrolls when content
  overflows). Background `bg-elevated`, right hairline, `--hhb-space-3`/`--hhb-space-2`
  padding and width transition `--hhb-transition-slow`.
- Structure: the group switcher at the top separated by a bottom hairline
  (`.hhb-sidebar-section--switcher`), the primary nav links (Dashboard, Expenses, Analytics,
  Sharing with…), a **Tools** group (Recurring, Receipts, Activity, Planning), then a footer
  pinned with `margin-top: auto` containing the collapse toggle (right-aligned above a divider)
  and the Settings link. Billing/plan lives in the profile menu rather than the primary
  navigation.
- Nav links are 14 px with `--hhb-radius`; hover uses `bg-alt`, active uses
  `primary-subtle` background with primary text and semibold weight. In dark mode all sidebar
  text, icons and the switcher foreground use the white `--hhb-color-sidebar-*` tokens for
  stronger contrast.
- Collapsed rail: labels are hidden (zero width, no gap) and icons are centred; the switcher
  hides its text and chevron and shows only the household type icon with `aria-label`/`title`;
  the collapse toggle chevron flips. The state is persisted in `localStorage` under
  `hhb-sidebar-collapsed`.
- Mobile (≤768 px): the sidebar becomes a fixed off-canvas drawer (240 px wide, below the
  header, `--hhb-z-drawer`) that slides in via `translateX` over `--hhb-transition`; a scrim
  at `--hhb-z-overlay` closes it. The collapse toggle is hidden and the collapsed class is
  visually neutralised so labels and switcher text remain visible.

Layout archetypes, grids, breakpoints and loading states are covered in §10.

## 9. Component Patterns

### 9.1 Buttons

Use `.hhb-btn` with one style modifier. Never recreate button styling in scoped CSS.

| Class | Use |
|-------|-----|
| `hhb-btn--primary` | Primary action (one per area) |
| `hhb-btn--secondary` | Neutral secondary action |
| `hhb-btn--ghost` | Low-emphasis or icon-only actions |
| `hhb-btn--danger` | Destructive actions |
| `hhb-btn--danger-outline` | Reversible destructive actions (e.g. cancel subscription) |
| `hhb-btn--sm`, `--lg`, `--block`, `--icon` | Size and layout modifiers |

Buttons include an inline `Icon` plus a text label where helpful; icon-only buttons require
an `aria-label`.

Buttons use a subtle vertical gradient background from the `--hhb-btn-*` gradient tokens with
a solid 1 px border and `--hhb-radius`. Hover and active states use the matching hover
gradient tokens and border colours. On hover (rollover) a subtle light sweep plays **once**
around the border via the `::before` masked ring (`hhb-btn-border-sweep`, 1.2 s ease-out, one
iteration — never looping). The sweep colour comes from `--hhb-btn-border-sweep` (light
watermelon in light mode, `currentColor` in dark mode); the base solid border remains visible
when reduced-motion disables the animation.

### 9.2 Tabs (`AppTabs`)

`app/components/AppTabs.vue` is the single tab pattern for tabbed content. It provides ARIA
tab roles, roving `tabindex`, and Arrow/Home/End keyboard navigation.

- Default (`buttons`) variant: bordered pill-like buttons with `--hhb-radius`, an elevated
  surface, and a filled primary active state. Labels are text-only; do not add icons.
- `segmented` variant: compact in-card filter control (used for the analytics period
  selector).
- Props: `tabs` (`[{ id, label }]`), `v-model`, `aria-label`, `variant`.
- Use it for the settings categories and the admin sections; tab bars sit below the page
  header.

### 9.3 Icons (`Icon`)

- `app/components/Icon.vue` renders an inline SVG from a local Lucide-style path map.
- Props: `name`, `size` (default 20), `stroke` (default 2). The SVG carries a `data-icon`
  attribute for testing and uses `currentColor`.
- Icons are decorative by default (`aria-hidden="true"`); interactive icon-only controls
  need an accessible label on the control.
- Add new glyphs to the path map in `Icon.vue`. Do not use emoji or HTML entities as icons.
- The map holds 57 glyphs on a 24 × 24 viewBox (with `more-horizontal` as the unknown-name
  fallback). Common sizes in use: 12–14 (inline metadata
  and badges), 16 (buttons and inline actions), 18–20 (navigation and controls), 22–24
  (prominent controls), 32 (empty/feature icons), 40–48 (large status/empty icons). Pick the
  smallest size that stays legible and pass `size` explicitly.
- In tests assert the resolved icon with the `data-icon` attribute rather than glyph text.
- Directional state icons (chevrons for expand/collapse) keep one glyph and rotate via
  `transform` over the duration of the animation they accompany rather than swapping glyph
  names instantly (see §11.4).

### 9.4 Forms and controls

- Shared form primitives live in `base.css`: `.hhb-field`, `.hhb-label`, `.hhb-hint` and
  `.hhb-input` (min-height 44 px, 16 px text, `--hhb-radius`).
- Settings-specific helpers live in the scoped styles of `app/pages/settings.vue`:
  `.settings-select` (chevron indicator), the `.settings-toggle` pattern with
  `.settings-toggle__input`, `.settings-toggle__track` and an optional
  `.settings-toggle__label`, plus `.settings-saved` and `.settings-error` (14 px). Attach an
  `aria-label` or visible label to every toggle; checked state uses `--hhb-color-primary`.
  Promote these helpers to `base.css` if another surface needs them.
- Validation: add `.hhb-field--error` to `.hhb-field` (or `.hhb-input--error` /
  `.hhb-select--error` / `.hhb-textarea--error` on the control) for an error border and focus
  ring; render a `.hhb-field__error` message in 14 px error colour beneath the control. Keep
  messages specific and action-oriented.

### 9.5 Settings layout pattern

Settings content is flat (no cards) and grouped by category tabs. The shared classes in
`app/assets/css/base.css` are:

- `.hhb-setting` — content wrapper.
- `.hhb-setting-section` — section block; consecutive sections get a top hairline and
  `--hhb-space-6` top padding. Modifier `__title` for the 18 px section heading
  (`--danger` for destructive sections) and `__desc` for section-level descriptions
  (max-width 62 ch).
- `.hhb-setting-row` — two-column grid (`minmax(0, 1fr) minmax(0, 20rem)`) with `space-4`
  gap, `space-4` vertical padding, and a bottom hairline. `__label` holds the 14 px title and
  `__desc`; `__control` holds the control stack, constrained to the 20 rem column so inputs
  and selects do not span the full page. Buttons and badges align to the right edge of the
  control column; toggles align to the right.
- `.hhb-setting-actions` — horizontal action bar below rows with `space-3` gap and `space-4`
  top margin.
- At 720 px and below, rows collapse to a single column, controls become full width, and
  toggles/buttons/badges align to the start.

Use `<AppTabs>` only for category navigation; inside a category use sections and rows.

```vue
<AppTabs v-model="activeTab" :tabs="tabs" aria-label="Categories" />

<section class="hhb-setting-section">
  <h2 class="hhb-setting-section__title">Household</h2>
  <p class="hhb-setting-section__desc">Name and regional preferences.</p>
  <div class="hhb-setting-row">
    <div class="hhb-setting-row__label">
      <span>Household name</span>
      <span class="hhb-setting-row__desc">Shown at the top of your dashboard.</span>
    </div>
    <div class="hhb-setting-row__control">
      <input v-model="name" class="hhb-input" type="text">
    </div>
  </div>
  <div class="hhb-setting-actions">
    <button type="button" class="hhb-btn hhb-btn--primary">Save</button>
  </div>
</section>
```

### 9.6 Cards, stat surfaces and empty states

- `.hhb-card` — bordered, elevated surface with `--hhb-radius-card`; flat (no shadow).
- `.hhb-stat` — stat tile with `__label` (14 px secondary), `__value` (24 px bold) and
  `__hint` (13 px muted); flat with a border.
- `.hhb-empty` — centred empty state with 14 px secondary hint text.
- Actions within cards use `.hhb-btn`; do not add shadows to static cards.
- Loading placeholders use `.hhb-skeleton` (and `--sm` / `--lg` height modifiers) shaped like
  the final content to avoid layout shift. Full-page auth gates may use the centred spinner
  in `app.vue`. Never mix skeletons and spinners in the same region.

### 9.7 Badges

Use `.hhb-badge` with one semantic modifier: `--success`, `--warning`, `--error`, `--info`.
Badges are pill-shaped (`--hhb-radius-full`) with 13 px medium text and subtle semantic
backgrounds. Do not invent new badge colours; add a token modifier instead.

### 9.8 Dropdown flyout spec

All four flyouts (`HouseholdSwitcher.vue`, `ActionMenu.vue`, `NotificationBell.vue` and the
user menu in `default.vue`) use the shared `app/components/FlyoutMenu.vue` component and its
`computeFlyoutPosition` utility (`app/utils/flyoutPosition.ts`).

**Surface:** `.hhb-flyout` provides `bg-elevated`, a 1 px border, `--hhb-radius`,
`--hhb-shadow-md` and `z-menu` for in-flow flyouts; the teleported variant uses
`--hhb-shadow-xl` and `z-dropdown`. The notification panel overrides the radius to
`--hhb-radius-xl` with `shadow-lg`; the household switcher keeps a `--hhb-color-primary`
border for contrast. Menu panels use `.hhb-flyout--menu` (`min-width: 12rem`,
`--hhb-space-1` padding); fixed-size panels use `.hhb-flyout--panel`.

**Geometry:** default 8 px (`--hhb-space-2`) gap from the trigger.
- **Sidebar flyouts** (`right-start`) open to the **right**, top-aligned with the trigger, and
  are pushed clear of the sidebar (`left ≥ sidebar right + gap`) and below the main upper
  toolbar (`top ≥ header bottom + gap`) so they overlay the content area without covering
  adjacent chrome. They are teleported to the body with a transparent scrim at
  `--hhb-z-overlay`.
- **Header and toolbar menus** (`bottom-end`) open **below** the trigger, right-aligned, with
  the same gap; `bottom-start` is available for left-aligned menus.
- If there is not enough room to the right (`spaceRight < panel width`), a sidebar flyout
  falls back below the trigger and clamps within the 8 px viewport margin. Panels flip above
  the trigger when they would overflow the viewport bottom, and clamp horizontally.
- Height is capped at `min(70 vh, remaining viewport height)` with vertical scrolling.
  Narrow/mobile viewports use the same fallback and clamp rules; fine-tune mobile placement
  as new designs require.

**Trigger contract:** `FlyoutMenu` renders the trigger wrapper and supplies `aria-expanded`,
`aria-controls` (panel id) and the accessible name through its trigger slot; use
`aria-haspopup` on the trigger button and rotate a single chevron on open (§11.4).

**Items:** 14 px labels, `--hhb-space-2` × `--hhb-space-3` padding, `--hhb-radius-sm`, hover
`bg-sunken`; optional 16 px leading icon and a trailing keyboard-shortcut hint in 13 px
secondary text. Destructive items use `--hhb-color-error`; selected items use
`--hhb-color-primary-subtle`.

**Keyboard and dismissal:** for `role="menu"`, opening focuses the first item; ArrowUp/
ArrowDown move, Home/End jump, Enter/Space activate the native item button, Tab closes, and
Escape closes and returns focus to the trigger. Menu item selection emits close and returns
focus to the trigger. Clicking outside closes; dialog panels (`role="dialog"`, used by the
household switcher and notification panel) support Escape, outside/scrim dismissal and focus
return. Use `role="menu"` / `role="menuitem"` and avoid nested submenus.

**Motion:** fade with a 4 px vertical offset over `--hhb-duration-fast`; reduced motion is
honoured (motion rules in §11).

### 9.9 Dialogs and modals

`Modal.vue`, `ConfirmDialog.vue` and `NotificationPreferencesModal.vue` share the overlay
pattern: `.hhb-modal-overlay` scrim plus `.hhb-modal` with `bg-elevated`, a border,
`--hhb-radius-2xl` and `--hhb-shadow-xl`. Titles use `.hhb-modal-title` (20 px semibold).
The shared `Modal.vue` pattern traps focus, closes on Escape and restores focus to the
trigger; components that render `.hhb-modal` directly (such as `AddExpenseModal.vue`,
`SettleUpModal.vue`, `CategoryPicker.vue` and `ImportModal.vue`) must apply the same
behaviour using `useModalFocus` (`app/composables/useModalFocus.ts`) for focus trapping and
restoration plus `@keydown.esc` to close. Destructive actions
(delete account, transfer ownership, cancel subscription) must open a confirmation dialog
that names the consequence; irreversible deletions require typed confirmation. The confirm
button uses `hhb-btn--danger`; the safe action uses `hhb-btn--secondary`.

### 9.10 Toasts

`ToastContainer.vue` (bottom-right) and `NotificationToast.vue` are floating surfaces with
`bg-elevated`, a border and `--hhb-shadow-lg`. Variant icons use `Icon` (`alert-triangle`,
`info`, `check`); copy stays short and uses British English.

### 9.11 Data tables

Tables use 14 px text, hairline row borders (`--hhb-color-border`), 13 px uppercase column
headers with `--hhb-letter-wide` in secondary colour, and `--hhb-space-3` cell padding. Wrap
tables in a horizontally scrollable container on small screens. Align numbers right and use
tabular figures where available.

### 9.12 Charts

Charts use the ordered series tokens `--hhb-chart-1` … `--hhb-chart-5` (theme-aware). Apply
them via CSS properties (for example, binding `fill` on SVG elements or `background` on
legend dots) so `var(--hhb-chart-*)` resolves; do not pass CSS variables to SVG presentation
attributes. Do not hardcode hex values in chart components. Pair colour with a label or
legend so series remain distinguishable without colour alone.

## 10. Page Layouts

Layout rules follow the Linear reference's disciplined shell (aligned chrome, a single
content column, clear hierarchy) while keeping our larger controls (D8).

### 10.1 Archetypes

| Archetype | Structure | Examples |
|-----------|-----------|----------|
| App shell page | Header + sticky sidebar + centred content column | Dashboard, Analytics, Partner, Admin |
| Tabbed settings page | App shell + page header + `AppTabs` + flat `hhb-setting` sections | Settings |
| Narrow single column | App shell with a deliberate narrower centred column | Billing (600 px) |
| Auth / onboarding screen | Centred panel, max 24 rem, no sidebar or header | Sign in, onboarding, reset password, verify email |
| Fullscreen overlay | Fixed overlay at `--hhb-z-fullscreen` | Receipt viewer, report builder, auth gate |

### 10.2 Page structure

- One `<h1>` page title in `.hhb-page-header`; optional primary action right-aligned in the
  same header (for example, Add Expense on the dashboard).
- Keep the gap below the page header at `--hhb-space-6`; tabbed pages add the tab bar's
  `--hhb-space-6` bottom margin. Do not add extra top margins to the first section.
- Sections stack vertically and are separated by a top hairline plus `--hhb-space-6`
  (`hhb-setting-section` on settings).
- Cap descriptive copy at 62–65 ch and use `--hhb-color-text-secondary`.
- Place destructive actions at the bottom of the relevant page or tab in a danger-styled
  section.

### 10.3 Grids and widths

- `.hhb-content` caps the column at 900 px and centres it inside `.hhb-app-main`.
- `.hhb-stat-grid` uses 4 columns at 768 px and above, 2 columns between 641–767 px, and 1
  column at 640 px and below, with `--hhb-space-4` gaps.
- Lists and tables span the content column; numeric columns align right.
- Controls inside settings rows are capped at 20 rem; other inputs are constrained by their
  container and never span the full page unless it is a single-field form.
- Inline action groups use `--hhb-space-2` to `--hhb-space-3` gaps and align right inside
  constrained control columns, or start-aligned on small screens.

### 10.4 Responsive behaviour

Use the breakpoint table in §7.6. In short: the sidebar becomes an off-canvas drawer at
768 px and below; settings rows collapse to one column at 720 px and below; main padding
drops to 16 px and banners wrap at 640 px and below; action groups stack at 480 px and
below.

### 10.5 Loading and empty states

Use `.hhb-skeleton` placeholders that mirror the final layout, sized with the `--sm` and
`--lg` modifiers; keep the number of rows consistent with the loaded state to prevent layout
shift. Empty states use `.hhb-empty` with an icon, a short title and a 14 px secondary hint.
Reserve spinners for full-page gates and short inline waits.

## 11. Microinteractions and Motion

Informed by the Linear reference's restrained feedback: transitions are short, subtle and
purposeful, with no decorative bouncing.

### 11.1 Duration and easing

Use the motion tokens in §7.5: 100 ms for hover/press colour and flyout fades, 150 ms as
the default, and 250 ms for sidebar width, drawer slides and progress fills. Ease with
`--hhb-ease-standard`; use `--hhb-ease-out` for entering elements.

### 11.2 State matrix

| State | Treatment | Notes |
|-------|-----------|-------|
| Default | Token border and background | No shadow |
| Hover | Darker surface or stronger border (`bg-sunken`, `border-strong`, `primary-dark`) | Colour or opacity only; no layout shift |
| Active/pressed | Stronger background or border | Optional 1 px translate; never scale text |
| Focus-visible | 2 px `--hhb-color-primary` outline, 2 px offset, or `--hhb-ring` on inputs | Never remove; keyboard only |
| Selected | Primary fill with contrast text, or `primary-subtle` with primary text | Pair with `aria-selected` / `aria-current` |
| Disabled | Opacity 0.55 for buttons (0.5 for toggles), `cursor: not-allowed`, no hover feedback | Keep the control readable |
| Loading | Disable the control and swap its label ("Saving...") | No spinners inside buttons for short waits |

### 11.3 Feedback rules

- Inline confirmation: `.settings-saved` or status text appears after a successful mutation
  and clears after a short delay (2–5 s); mark status messages with `role="status"` (the
  password-change message currently sets it; add it to others as they are touched).
- Errors: `.hhb-field__error` beneath the control with `.hhb-field--error`; use
  `role="alert"` for asynchronous errors.
- Toasts are for background or non-local outcomes; never make a toast the only feedback for
  a form submission.
- Destructive actions require confirmation (rules in §9.9).
- Hover must never be the only way to reveal information.

### 11.4 Component-specific patterns

- Toggles animate the track colour and an 18 px thumb translate over `--hhb-transition`; no
  bounce.
- Tabs and nav links change state instantly on click; hover changes colour only, with no
  sliding indicator animation.
- Directional state icons keep a single glyph and rotate it via `transform` on an inline-flex
  wrapper. Match the rotation duration to the animation it accompanies (for example
  `--hhb-transition-slow` for the sidebar collapse toggle); never swap the glyph name
  instantly. Reduced motion disables the rotation.
- Flyouts and dropdowns fade with a 2–4 px offset over `--hhb-duration-fast` (§9.8).
- Sidebar width and drawer transforms use `--hhb-transition-slow` / `--hhb-transition`.
- Progress and storage bars animate width over `--hhb-transition-slow`; the skeleton pulse and
  full-page loading spinners are the only continuous animations.

### 11.5 Reduced motion

The global `prefers-reduced-motion` rule reduces animation and transition durations to
0.01 ms; component-specific motion (toggle, storage fill) also disables via its own media
query. Never gate a state change behind an animation; content updates must be visible
immediately.

## 12. Accessibility

- `:focus-visible` uses a 2 px primary outline with 2 px offset (global in `base.css`).
- Interactive targets are at least 44 px on coarse pointers
  (`.hhb-btn`, `.hhb-nav-link`, `.hhb-tabs__tab`).
- `prefers-reduced-motion` disables animations and transitions globally; new animated
  components must not bypass it.
- Toggles, inputs, and icon-only controls require accessible names.
- Tabs follow the WAI-ARIA tabs pattern with keyboard support.
- Keep text contrast at AA: use `--hhb-color-text` for primary copy,
  `--hhb-color-text-secondary` for supporting copy, and `--hhb-color-text-muted` only for
  non-essential metadata.

## 13. CSS Naming and Architecture

- **Prefixes and structure:** shared/global classes use the `hhb-` prefix with a BEM-like
  pattern: block (`hhb-btn`, `hhb-setting-row`), element `__`
  (`hhb-setting-row__control`), modifier `--` (`hhb-btn--primary`,
  `hhb-setting-section__title--danger`) and state `is-` (`is-active`, `is-open`,
  `is-collapsed`, `is-selected`, `is-locked`).
- **Tokens:** custom properties are named `--hhb-<category>-<name>` using the categories
  `color-*`, `text-*`, `space-*`, `radius-*`, `shadow-*`, `duration-*`, `ease-*`,
  `transition-*`, `z-*`, `chart-*`, `font-*`, `leading-*`, `letter-*`, `btn-*`, plus the
  standalone `--hhb-ring`, `--hhb-container` and `--hhb-header-height` layout tokens.
- **Shared vs scoped:** reusable visual rules live in `tokens.css`, `base.css` or shared
  components (`AppTabs.vue`, `Icon.vue`). Component `<style scoped>` is for component-specific
  layout and states only. Never redefine shared classes (such as `.hhb-btn`, `.hhb-input` or
  `.hhb-tabs__tab`) in scoped CSS; pass props (for example, `collapsed`) instead of using
  `:deep()`.
- **Inline styles:** keep them for dynamic values only (percentages/widths, chart colour
  variables, computed positions). Static styling belongs in CSS.
- **Media queries:** use the literal breakpoints from §7.6; CSS custom properties are not
  evaluated inside media queries.
- **Linting:** follow the repository ESLint rules (`npm run lint`) and the existing attribute
  ordering enforced for Vue templates.

## 14. Reactive Data and Live UI

UI text and lists must refresh automatically when the underlying data changes elsewhere in the
app.

- Read displayed data with reactive Convex queries (`useConvexQuery`, or domain composables
  such as `useExpenses` / `useBalance`) rather than one-off `convexClient.query` calls in
  `onMounted`. Queries are live subscriptions: a mutation in Settings that patches an org (for
  example `renameOrg`) re-runs `getOrgs`, so the sidebar household switcher name updates
  without a page refresh.
- Derive display values with `computed` from the query's `data` ref and use `isPending` for
  loading states. Do not copy query results into a long-lived `ref` snapshot.
- Keep local UI state separate from server data (for example the active household id lives in
  a ref backed by localStorage) and reconcile it with a `watch` when query data changes
  (validate a stored id and fall back to the first item).
- After a mutation, rely on query invalidation instead of manually refetching lists that are
  already query-backed. Imperative `convexClient.mutation` / `convexClient.action` calls are
  appropriate for writes and one-off actions (exports, notifications, password changes).
- If a component must fetch imperatively, it should still subscribe to the underlying query
  for display so the view stays live.

## 15. Contribution Rules

1. Use existing tokens and shared classes first; add a new token only when no semantic
   token fits, and update this guide when you do.
2. Do not hardcode colours, font sizes, radii, spacing, z-index values or motion durations
   in scoped component CSS.
3. Reuse `AppTabs`, `Icon`, and the `.hhb-setting-*` classes instead of new bespoke
   implementations.
4. Prefer shared base styles over per-page redefinitions; scoped CSS is for
   component-specific layout only.
5. Use British English in all UI copy and documentation.
6. Check light and dark themes before finishing.
7. Use inclusive product terminology: **Group** for the shared expense container (not
   "Household") and **Sharing with…** for the people/invite page (not "Partner"). Internal
   identifiers and routes may keep their original names.
8. Run `npm run lint`, `npm test`, `npm run docs:lint`, and `npx tsx docs/scripts/docs-audit.ts`
   before completing a change.
9. When you change shared component markup, buttons or selectors, update the affected
   component tests: assert icons with `data-icon` and use the shared `.hhb-*` classes for
   buttons and tabs.
