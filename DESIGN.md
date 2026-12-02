# Design System — TallyDuo

## Philosophy

Warm, human, premium. Neutrals carry warm undertones. Coral-orange (light) / gold (dark) is the single accent — used sparingly, never as a background fill.

## Tokens

See `app/assets/css/tokens.css` for the full implementation.

### Light Mode
- Background: `#FFFBF5` (warm off-white)
- Cards: `#F5F0E8` (warm cream)
- Text: `#1C1917` (warm near-black)
- Accent: `#F97316` (coral-orange)

### Dark Mode
- Background: `#0F0F0F` (near-black)
- Cards: `#1A1A1A`
- Text: `#F5F0E8` (warm off-white)
- Accent: `#D4AF37` (metallic gold)

## Usage Rules

### 60-30-10 Rule
- 60% Background (dominant surfaces)
- 30% Cards/panels (secondary surfaces)
- 10% Accent (CTAs, active states, key icons only)

### Accent — DO
- Primary CTA buttons (max 1 per view)
- Active tab/selected item indicator
- Focus rings on inputs
- 1-2 key icons

### Accent — DON'T
- Background fills for cards or panels
- Body text or secondary text
- Multiple CTAs in the same viewport
- Combined with purple, indigo, or violet

### Neutrals — DO
- Use warm hex values, never pure `#000` or `#FFF`

### Neutrals — DON'T
- Cool zinc/slate families (the "AI look")
- Pure black or pure white anywhere

## Typography
- Headings: Inter 600-700
- Body: Inter 400
- Monospace: JetBrains Mono 400
- Line-height: 1.5 body, 1.2 headings
- Max line length: 65ch

## Radius
- Cards: 12px
- Buttons: 8px
- Inputs: 6px