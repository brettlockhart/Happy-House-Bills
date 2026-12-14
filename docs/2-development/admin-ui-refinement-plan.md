---
description: Admin page UI/UX refinements + design system modernisation — kebab menus, table hover, search, skeletons, toasts, shared components, Linear-inspired colour refresh
status: Draft
created: 14-December-2026
updated: 14-December-2026
tags: [ui, ux, design-system, admin, colour-scheme, linear]
---

# Admin Page UI/UX Refinement + Design System Modernisation

## Goal

Refine the admin page with Linear-inspired microinteractions and component patterns, modernise the colour scheme for both light and dark modes, and extract reusable shared components (Modal, Badge, DataTable, Toast) so the design system is consistent site-wide.

---

## Part A — Colour scheme modernisation

Update `app/assets/css/tokens.css` with a more refined, modern palette inspired by Linear's design principles: neutral surfaces with subtle warmth, precise semantic colours, refined shadows, and tighter spacing. Keep the brand identity (warm coral-orange light / metallic gold dark) but make it feel more premium.

### Light mode changes

| Token | Current | New | Rationale |
|---|---|---|---|
| `--hhb-color-bg` | `#FFFBF5` (warm cream) | `#FAFAF9` (warm white, stone-50) | Less yellow, more neutral — matches Linear's near-white |
| `--hhb-color-bg-alt` | `#F5F0E8` | `#F4F4F3` (stone-100) | Subtle surface for cards |
| `--hhb-color-bg-elevated` | `#FFFBF5` | `#FFFFFF` | Pure white for elevated surfaces (modals, dropdowns) |
| `--hhb-color-bg-sunken` | `#EDE7DC` | `#E7E5E4` (stone-200) | Deeper sunken state |
| `--hhb-color-border` | `#E7E0D5` | `#E7E5E4` (stone-200) | Subtle, neutral border |
| `--hhb-color-border-strong` | `#D6CDBF` | `#D6D3D1` (stone-300) | Stronger divider |
| `--hhb-color-text` | `#1C1917` | `#1C1917` (stone-900) | Keep — already good |
| `--hhb-color-text-secondary` | `#57534E` | `#57534E` (stone-600) | Keep — already good |
| `--hhb-color-text-muted` | `#A8A29E` | `#A8A29E` (stone-400) | Keep — already good |
| `--hhb-color-primary` | `#F97316` (orange-500) | `#F97316` (orange-500) | Keep — brand accent |
| `--hhb-color-primary-subtle` | `#FFF7ED` | `#FFF7ED` (orange-50) | Keep |
| `--hhb-color-primary-hover` | `#EA580C` | `#EA580C` (orange-600) | Keep |
| `--hhb-color-error` | `#DC2626` | `#DC2626` (red-600) | Keep |
| `--hhb-color-success` | `#16A34A` | `#16A34A` (green-600) | Keep |
| `--hhb-color-warning` | `#D97706` | `#D97706` (amber-600) | Keep |
| `--hhb-color-info` | `#0284C7` | `#0284C7` (sky-600) | Keep |

### Dark mode changes

| Token | Current | New | Rationale |
|---|---|---|---|
| `--hhb-color-bg` | `#0F0F0F` | `#0A0A0B` | True near-black — matches Linear dark |
| `--hhb-color-bg-alt` | `#1A1A1A` | `#131314` | Subtle raised surface |
| `--hhb-color-bg-elevated` | `#1A1A1A` | `#18181B` (zinc-900) | Elevated (modals, dropdowns) |
| `--hhb-color-bg-sunken` | `#0F0F0F` | `#08080A` | Deeper sunken |
| `--hhb-color-border` | `#2E2E2E` | `#27272A` (zinc-800) | Subtle border |
| `--hhb-color-border-strong` | `#3D3D3D` | `#3F3F46` (zinc-700) | Stronger divider |
| `--hhb-color-text` | `#F5F0E8` | `#FAFAFA` | Brighter text for contrast |
| `--hhb-color-text-secondary` | `#A8A29E` | `#A1A1AA` (zinc-400) | Neutral secondary |
| `--hhb-color-text-muted` | `#57534E` | `#71717A` (zinc-500) | Slightly brighter muted |
| `--hhb-color-primary` | `#D4AF37` (gold) | `#F97316` (orange-500) | Use same brand colour in dark mode — Linear uses one accent |

### Shadows — more refined

| Token | Current | New (light) | New (dark) |
|---|---|---|---|
| `--hhb-shadow-sm` | `0 1px 2px 0 rgba(28,25,23,0.04)` | `0 1px 2px 0 rgba(0,0,0,0.04)` | `0 1px 2px 0 rgba(0,0,0,0.3)` |
| `--hhb-shadow` | `0 1px 3px 0 rgba(28,25,23,0.07)` | `0 1px 3px 0 rgba(0,0,0,0.06), 0 1px 2px 0 rgba(0,0,0,0.04)` | `0 1px 3px 0 rgba(0,0,0,0.4)` |
| `--hhb-shadow-md` | `0 4px 6px -1px rgba(28,25,23,0.07)` | `0 4px 8px -2px rgba(0,0,0,0.08), 0 2px 4px -2px rgba(0,0,0,0.04)` | `0 4px 8px -2px rgba(0,0,0,0.5)` |
| `--hhb-shadow-lg` | `0 10px 25px -5px rgba(28,25,23,0.1)` | `0 12px 24px -6px rgba(0,0,0,0.1), 0 4px 8px -4px rgba(0,0,0,0.06)` | `0 12px 24px -6px rgba(0,0,0,0.6)` |

### Typography — add missing tokens

Add `--hhb-letter-wide: 0.08em;` (used in admin CSS but not defined in tokens).

### Spacing — no changes

The existing spacing scale (1-12) matches Linear's 4px base unit. Keep as-is.

---

## Part B — Admin page refinements

### 1. Kebab menu for row actions (Users table)

Replace the current 8-button inline action cell with:
- 1 contextual inline button (e.g., "Subscription" or "Disable")
- A kebab (⋯) button that opens a dropdown menu with all actions

**Component:** `app/components/ActionMenu.vue` — a lightweight dropdown with:
- `items: Array<{ label: string, action: () => void, variant?: 'default' | 'danger', disabled?: boolean }>`
- Click-outside to close
- Keyboard: Escape to close, arrow keys to navigate
- Touch target: 44px min on the kebab button

### 2. Row hover highlight

Add to all admin tables:
```css
.admin-table tbody tr {
  transition: background var(--hhb-transition);
}
.admin-table tbody tr:hover {
  background: var(--hhb-color-bg-alt);
}
```

### 3. Replace `prompt()` with inline modal

Create `app/components/OcrGrantModal.vue` — a small modal with:
- Number input for additional scans
- Text input for reason
- Save/Cancel buttons
- Uses the shared `Modal` component (see Part C)

### 4. Search/filter on tables

Add a search input at the top of each tab panel:
- Users tab: filter by email or name
- Sessions tab: filter by user ID or token
- Security tab: filter by type or email

**Implementation:** A `ref<string>` search query + a computed that filters the existing data array. No backend changes — client-side filter.

### 5. Skeleton loading states

Replace `"Loading..."` text with skeleton rows:
- 3-4 grey rows with `background: var(--hhb-color-bg-sunken)` and `animation: pulse 1.5s ease-in-out infinite`
- Match the table column layout
- Add `@keyframes pulse` to base.css

### 6. Tab style refinement

Update tab buttons to pill style:
```css
.admin-tabs__btn {
  border-radius: var(--hhb-radius);
}
.admin-tabs__btn--active {
  background: var(--hhb-color-primary-subtle);
  color: var(--hhb-color-primary);
  border-bottom-color: transparent;
}
```

### 7. Empty state improvements

Add a one-line explanation + action to each empty state:
- "No users yet. Users will appear here when they sign up."
- "No security events yet. Password resets and changes will appear here."
- "No OCR usage this month. Usage will appear as users scan receipts."

---

## Part C — Shared components (site-wide)

### 8. Toast notification system

**Composable:** `app/composables/useToast.ts`
```ts
export function useToast() {
  const toasts = ref<Array<{ id, message, variant, timeout }>>([]);
  function notify(message: string, variant: 'success' | 'error' | 'info' = 'success') { ... }
  function dismiss(id: string) { ... }
  return { toasts, notify, dismiss };
}
```

**Component:** `app/components/ToastContainer.vue` — fixed top-right, stacked, auto-dismiss after 3s, slide-in animation.

Wire into admin page: after `handleVerifyEmail`, `handleToggleAdmin`, `handleReenableUser`, etc., call `notify("Email verified for alice@example.com")`.

### 9. Shared Modal component

**Component:** `app/components/Modal.vue`
- Props: `isOpen`, `title`, `maxWidth?`
- Slots: `default` (body), `footer` (actions)
- Features: Escape to close, click-outside to close, focus trap, scroll lock
- Uses `Teleport to="body"`

Refactor `ConfirmDialog.vue` to use `Modal.vue` internally. Refactor the subscription edit dialog to use `Modal.vue`.

### 10. Shared Badge component

**Component:** `app/components/Badge.vue`
- Props: `variant: 'ok' | 'warn' | 'muted' | 'info' | 'primary'`, `label: string`
- Replaces `.admin-badge--ok/warn/muted` in admin.vue, `.billing-plan-badge` in billing.vue, badges in EntryList.vue

### 11. Consolidate button styles

Remove `.admin-btn` from admin.vue. Use `.hhb-btn` with `--sm`/`--md` variants from base.css. The `hhb-btn` system already supports `--primary`, `--secondary`, `--ghost`, `--danger`, `--sm`, `--lg`, `--block`, `--icon`.

### 12. Shared DataTable component (stretch)

**Component:** `app/components/DataTable.vue`
- Props: `columns: Array<{ key, label, width? }>`, `rows: Array`, `searchable?: boolean`, `searchKeys?: string[]`
- Slots: `cell-{key}` for custom cell rendering
- Features: search input, skeleton loading, row hover, responsive stack
- Replaces tables in admin.vue, EntryList.vue, ExpenseSummary.vue

This is the largest refactor — defer to a separate slice if scope is too large.

---

## Part D — Implementation order

| Phase | Items | Effort | Commit |
|---|---|---|---|
| 1 | Colour scheme modernisation (tokens.css) | Small | 1 |
| 2 | Admin table refinements (hover, tab style, empty states, skeletons) | Medium | 2 |
| 3 | Kebab menu component + Users table refactor | Medium | 3 |
| 4 | Search/filter on tables | Medium | 3 |
| 5 | OcrGrantModal (replace prompt) | Small | 3 |
| 6 | Toast system (composable + container) | Medium | 4 |
| 7 | Shared Modal component + refactor ConfirmDialog + subscription dialog | Medium | 4 |
| 8 | Shared Badge component | Small | 4 |
| 9 | Consolidate button styles (remove admin-btn) | Small | 4 |
| 10 | Shared DataTable (stretch) | Large | 5 (deferred) |

---

## Part E — Verification

After each phase:
- `npm run lint` — 0 errors
- `npx vitest run` — 0 failures
- `npm run docs:lint` — 0 errors
- Manual: check light + dark mode in browser
- Manual: check mobile responsive (375px viewport)
- Deploy: `npm run build && npx wrangler pages deploy dist --project-name=tallyduo`

---

## Part F — Files to create/modify

### Create
| File | Purpose |
|---|---|
| `app/components/ActionMenu.vue` | Kebab dropdown for row actions |
| `app/components/OcrGrantModal.vue` | Modal for granting OCR scans |
| `app/components/Modal.vue` | Shared modal with slots |
| `app/components/Badge.vue` | Shared badge component |
| `app/components/ToastContainer.vue` | Toast notification container |
| `app/composables/useToast.ts` | Toast composable |
| `__tests__/components/ActionMenu.test.ts` | ActionMenu tests |
| `__tests__/components/Modal.test.ts` | Modal tests |
| `__tests__/components/Badge.test.ts` | Badge tests |
| `__tests__/components/ToastContainer.test.ts` | Toast tests |
| `__tests__/composables/useToast.test.ts` | Toast composable tests |

### Modify
| File | Changes |
|---|---|
| `app/assets/css/tokens.css` | Colour scheme refresh (light + dark) |
| `app/assets/css/base.css` | Add `@keyframes pulse`, `--hhb-letter-wide` token |
| `app/pages/internal/admin.vue` | Kebab menus, search, skeletons, toasts, consolidated buttons, shared Modal/Badge |
| `app/pages/billing.vue` | Use shared Badge, Modal, button styles |
| `app/components/ConfirmDialog.vue` | Refactor to use Modal internally |
| `app/components/EntryList.vue` | Use shared Badge (stretch) |
| `__tests__/pages/admin.test.ts` | Update for kebab menu, search, toast interactions |
| `__tests__/pages/billing.test.ts` | Update for shared components |

### Do NOT modify
- `convex/*.ts` — no backend changes
- `app/pages/settings.vue` — no changes (already uses `hhb-page` layout)
- `app/pages/partner.vue` — no changes
- `app/pages/index.vue` — no changes