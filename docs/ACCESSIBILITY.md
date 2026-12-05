# Accessibility Standards — TallyDuo

## Overview

TallyDuo aims for **WCAG 2.1 Level AA** compliance, with selected AAA features where practical. This document defines the standards, current implementation status, and remaining work.

## Principles

1. **Perceivable** — all content can be perceived by all users regardless of disability
2. **Operable** — all interactive elements are operable via keyboard, touch, and assistive tech
3. **Understandable** — content and navigation are predictable and clear
4. **Robust** — works across browsers, devices, and assistive technologies

## Current Implementation Status

### ✅ Done

| Feature | Status | Where |
|---------|--------|-------|
| Semantic HTML | ✅ | `<nav>`, `<main>`, `<header>`, `<footer>`, `<form>` throughout |
| Skip to content | ✅ | Layout uses `<main>` as primary content landmark |
| Color contrast (text) | ✅ | Text colors meet 4.5:1 ratio in light and dark mode |
| Focus indicators | ✅ | CSS `:focus` with `--hhb-ring` (3px coral/gold ring) |
| Reduced motion | ✅ | `@media (prefers-reduced-motion: reduce)` in tokens.css |
| Min touch target 44px | ✅ | Buttons, nav links, interactive elements have 44px min |
| Form labels | ✅ | All form inputs have associated `<label>` elements |
| ARIA roles | ✅ | `role="menu"`, `role="menuitem"`, `aria-modal`, `aria-live` |
| Keyboard navigation | ✅ | Enter/Space for buttons, Tab order follows visual order |
| Language attribute | ✅ | `<html lang="en">` |
| High contrast mode | ✅ | Dark mode theme provides high-contrast alternative |
| Theme toggle | ✅ | Light/dark with `data-theme` attribute |
| Notification announcements | ✅ | `aria-live="polite"` for OCR status |

### ⚠️ Needs Work

| Feature | Priority | Notes |
|---------|----------|-------|
| `aria-label` on icon-only buttons | High | Some buttons (edit ✎, delete 🗑) need text alternatives |
| Password field `autocomplete` | Medium | Already set but verify on all forms |
| Error messages `aria-describedby` | High | Form errors should be linked to fields via aria |
| `aria-invalid` on fields with errors | High | Fields with validation errors need `aria-invalid="true"` |
| Focus management on modal open | Medium | Focus should move to modal on open, return on close |
| Focus trap in modal | Medium | Tab should cycle within modal |
| `role="alert"` for critical errors | Medium | Auth errors should use `role="alert"` |
| Screen reader text for icons | Medium | Unicode icons (✎, 🗑) need `aria-hidden="true"` + `aria-label` |
| `prefers-contrast` media query | Low | For users who want even higher contrast |
| `prefers-color-scheme` auto-detect | Low | Currently uses localStorage, could also detect OS preference |
| Reduced motion on all animations | Medium | Some transitions may still animate |
| Heading hierarchy | Medium | Ensure h1→h2→h3 order is consistent |
| Table accessibility | Medium | Admin tables need `<caption>` and `scope` on headers |
| Loading announcements | Low | `aria-busy` on loading containers |
| Skip navigation link | High | Add a "Skip to main content" link as first focusable element |

## Standards to Enforce

### Color & Contrast (WCAG 1.4)

| Element | Light mode | Dark mode | Requirement |
|---------|-----------|-----------|--------------|
| Body text | `#1C1917` on `#FFFBF5` | `#F5F0E8` on `#0F0F0F` | 4.5:1 minimum |
| Secondary text | `#57534E` on `#FFFBF5` | `#A8A29E` on `#0F0F0F` | 4.5:1 minimum |
| Muted text | `#A8A29E` on `#FFFBF5` | `#57534E` on `#0F0F0F` | 3:1 minimum (large text) |
| Focus ring | `#F97316` / `#D4AF37` | — | 3:1 against adjacent colors |
| Button text on accent | `#FFFFFF` on `#F97316` | `#0A0A0A` on `#D4AF37` | 4.5:1 minimum |

### Keyboard Navigation (WCAG 2.1)

- All interactive elements must be focusable via Tab
- Tab order follows visual order (DOM order)
- No keyboard traps (except modals, which use focus trap)
- Enter activates links/buttons, Space activates buttons/checkboxes
- Escape closes modals and dropdowns
- Custom components (toggle switches, sparklines) must have keyboard equivalents

### Forms (WCAG 3.3, 4.1)

- All inputs have associated `<label>` elements
- Error messages are programmatically associated via `aria-describedby`
- Fields with errors have `aria-invalid="true"`
- Required fields are indicated to screen readers
- Instructions appear before the field, not after

### Motion & Animation (WCAG 2.2)

- `prefers-reduced-motion: reduce` disables all non-essential animation
- Loading spinners are kept (informational), but transitions are shortened
- No content that flashes more than 3 times per second (WCAG 2.3.1)

### Responsive & Mobile (WCAG 1.4.10)

- All content reflows at 320px width without horizontal scrolling
- Touch targets ≥ 44×44px (already enforced)
- No pinching or zooming required to use the app
- `viewport` meta tag with `width=device-width, initial-scale=1`

## Implementation Checklist

### High priority
- [ ] Add `aria-label` to all icon-only buttons (edit, delete, close, toggle)
- [ ] Add `aria-hidden="true"` to decorative icons
- [ ] Link form error messages to fields via `aria-describedby`
- [ ] Add `aria-invalid="true"` to fields with errors
- [ ] Add `role="alert"` to auth error messages
- [ ] Add skip navigation link as first focusable element
- [ ] Ensure all heading levels are hierarchical (h1 → h2 → h3)

### Medium priority
- [ ] Focus management on modal open (move focus to first interactive element)
- [ ] Focus trap in modals (Tab cycles within modal)
- [ ] Return focus to trigger element when modal closes
- [ ] `aria-busy` on loading containers
- [ ] Add `<caption>` and `scope="col"` to admin tables
- [ ] `prefers-contrast: more` media query for extra high contrast

### Low priority
- [ ] `prefers-color-scheme` auto-detection alongside localStorage
- [ ] Reduce all transition durations to 0.01ms when reduced motion is active
- [ ] `aria-live="polite"` on expense list updates

## Testing

1. **Automated**: Run `npx @axe-core/cli` or `@axe-core/playwright` against the app
2. **Keyboard test**: Unplug mouse, navigate entire app with keyboard only
3. **Screen reader test**: Test with NVDA (Windows), VoiceOver (macOS), or TalkBack (Android)
4. **Contrast test**: Use WebAIM Contrast Checker on all color combinations
5. **Zoom test**: Zoom to 200% — all content must reflow without horizontal scroll

## References

- [WCAG 2.1 Guidelines](https://www.w3.org/TR/WCAG21/)
- [ARIA Authoring Practices](https://www.w3.org/WAI/ARIA/apg/)
- [WebAIM Contrast Checker](https://webaim.org/resources/contrastchecker/)
- [axe DevTools](https://www.deque.com/axe/)
- [NIST SP 800-63](https://pages.nist.gov/800-63-3/) (auth accessibility)