# Project guidance

## UI design work

Whenever you design, build, restyle, polish or review any UI in this project, load and follow
these project skills (in `.claude/skills/`) before writing UI code:

1. **`design-taste-frontend`** (taste skill): overall visual direction, copy and anti-slop rules.
2. **`impeccable`**: design quality, layout, typography, color, critique and audit.
3. **Emil Kowalski's motion skills**: start with `emil-design-eng`; use `animate` for new motion,
   `choreograph` for multi-element motion, `review-animations` / `improve-animations` to check motion,
   and `animation-performance` for jank.
4. **`interface-design`** ([Dammyjay93/interface-design](https://github.com/Dammyjay93/interface-design),
   interface-design.dev): craft for product UI: one focal point per view, a type scale built from size,
   weight and colour, quiet surface layering, complete states. Its commands: `/design-review` (strict
   review with an approval bar) and `/design-deslop` (diff-scoped pass that strips generated-looking UI).
5. **`ui-ux-pro-max`** ([nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill),
   ui-ux-pro-max-skill.com): searchable UX rules and checklists. Run
   `python3 .claude/skills/ui-ux-pro-max/scripts/search.py "<query>" --domain ux` for a focused rule
   (accessibility, touch targets, forms, charts), and read its `references/quick-reference.md` before shipping.

Where the skills disagree, explain the tradeoff and pick one rather than mixing them. Standing choices:

- This is an **Operate** surface (a leadership dashboard, see `PRODUCT.md`). `impeccable` and
  `interface-design` govern layout and hierarchy; `design-taste-frontend` is for marketing websites, so use
  it only for its copy and anti-slop rules here.
- `ui-ux-pro-max --design-system` suggests a whole palette and font pairing. Konu Pulse already has its
  own look (Schibsted Grotesk, neutral greys, ink for picked controls, one blue for links and data, crimson
  only in the logo, status-only red/amber/green, and each social platform's own colour to tell platforms apart in Marketing), so take its UX rules
  and checklists, not its palette or fonts, unless a redesign is asked for.
- Motion follows Emil's rules (they agree with `interface-design`'s): under 300ms for UI, custom ease-out,
  transform and opacity only, nothing on keyboard-repeated actions.
