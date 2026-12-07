# AgentBrowser design notes

`extension/ui/ac-tokens.css` is the only source of token values. Do not copy token tables into this file or hardcode them in components; the repository lint rejects new color literals outside explicit semantic palettes.

## Principles

- Light, dense, professional SaaS restraint. Whitespace and hierarchy separate content before borders, cards, or accent color.
- One accent. Green means primary action, focus, success, or live state; it is never decoration.
- Text before chrome. Assistant output is text on the background; chrome appears only where interaction or separation requires it.
- Motion reports state. Static UI does not animate; looping motion must have a reduced-motion path.
- Nothing overflows sideways. Wide code, tables, URLs, and media scroll or wrap inside their own container.

## Type and spacing judgment

- Use the five tokenized type roles in `ac-tokens.css`; hierarchy comes from weight and color, not new sizes.
- System fonts only. Numerals that update in place use tabular figures to avoid jitter.
- Use the token spacing scale for layout. Control-internal padding may be optically adjusted, but new layout rhythms should not invent steps.
- Single-line labels truncate with ellipsis; long prose/URLs use `overflow-wrap:anywhere`; flex children carrying wide content need `min-width:0`.

## Component judgment

- Assistant messages stay quiet and readable. User actions may use compact containers, but avoid decorative side bars, card grids, gradients, and filler explanatory text.
- Expandable controls must be real buttons with keyboard focus and `aria-expanded`; hover-revealed controls should remain present to layout and use opacity rather than display/visibility flips.
- Tool chips, work blocks, banners, and popup rows prioritize scanability: one line of intent first, details behind expansion.
- Categorical palettes (notes, annotations, margin-card thread colors) are user-visible semantic color and may remain literal through their plugin palette mechanism. The deliberate dark `ink` floater theme is the one dark exception.

## Review checklist

- Every color, radius, shadow, type role, spacing value, and duration uses `--ac-*` unless an explicit semantic-palette exception applies.
- No new green element unless it represents action, focus, success, or live state.
- No horizontal body scrolling at narrow panel widths.
- No new webfont, gradient, decorative accent bar, or motion without a state change.
