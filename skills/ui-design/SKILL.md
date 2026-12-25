---
name: ui-design
description: "Use when shaping a screen: hierarchy, type, layout, color, component polish, or an Apple-like feel. This file names the narrower skill."
---

# UI design

## Open a narrower skill first

Read that file and follow it when the request is really about that job. Otherwise stay here.

- Choosing a component library or kit: `../pick-ui-library/SKILL.md`
- Component press, hover, popover, tooltip, or the motion craft bar: `../emil-design-eng/SKILL.md`
- Materials, springs, sheets, or optical type in an Apple-like interface: `../apple-design/SKILL.md`
- Building, reviewing, or removing the motion itself: `../animate/SKILL.md`

> Decide what matters most on the screen, then make everything else quieter.

This skill is not a style. It is a way of choosing, and it has to work for a
dense dark dashboard, a calm settings page, an editorial case study and a launch
hero. What stays constant is precision: a named stance, one clear hierarchy,
readable type, structure carried by type and space, color spent where it changes
a decision, every state designed, and the result looked at in a browser.

## Precedence: when rules conflict

A skill with this many rules will contradict itself on a real screen. Resolve
conflicts in this order, highest first:

1. **The job and the brief.** What the screen must let someone decide or do.
2. **Non-negotiables.** Accessibility semantics, consent, security, no data loss.
3. **The product's existing system.** Existing tokens, components and conventions win over this skill's taste.
4. **Mode and stance.** Utilitarian, editorial, warm, technical, bold — chosen from the brief.
5. **Craft rules** in the references below.
6. **Numeric defaults** (16px padding, 120–160ms, 45–75ch). Starting points, not laws.
7. **Audit thresholds.** Local policy heuristics. They never outrank a measured screen.

**A conflict is a decision, not a licence.** Name the rule you are breaking and
why, in one line, in your hand-off. "Table headers at 13px under
`data-ui-role="dense"` because the column set is 11 wide" is reviewable.
Silently following the weaker rule is not.

## Steps

0. **Frame the brief.** Answer six things before designing: who uses this and
   how often; what they must decide or do; what content actually appears (0, 1,
   1000 items; longest real string); what brand and system already exist; what
   "good" means for this surface; who already does this job well. Make a material assumption explicit or ask;
   never default silently. Reference: `references/brief.md`.
1. **Study proven products.** For a new screen or flow, look at 3-5 products
   that do the same job and map how they organize it: first screen, main
   action, navigation, grouping, labels, states, and the path to done. Follow
   what they all agree on; where they differ, choose and say why. Borrow
   structure, never the brand. Reference: `references/proven-products.md`.
2. **Name the mode, then the stance.** Mode is what the surface is for:
   **Operate** (a tool read daily), **Read** (text is the product), **Persuade**
   (the action is the point), **Experience** (the feel is the product). Mode sets
   ambition; stance sets texture: utilitarian, editorial, warm product,
   technical, bold brand. Say it in one sentence. Reference: `references/craft.md`.
3. **Two directions.** For a page or screen, sketch two structurally different
   layouts in ten minutes each (ASCII or a rough HTML file), then choose one and
   say why the other loses. For a component, sketch the version with one element
   deleted. A single direction committed blind is how a default ships.
   Reference: `references/exemplars.md`.
4. **Name the one thing.** The element the eye must reach first, and the single
   job of the screen. If you cannot name it, there is no hierarchy yet.
   Reference: `references/hierarchy.md`.
5. **Budget the default view.** List what the user must read to make the common
   decision; keep that. Move original values, explanations, advanced fields and
   rare actions behind a clear Edit/Details action. Never remove
   decision-critical information, consent, or a required question.
6. **Set the structure.** Grid, spans, content width, row density, edges and
   bleeding, what leads. Group by proximity before adding a surface or divider.
   References: `references/composition.md`, `references/layout.md`.
7. **Set type, then tokens.** One scale, one measure, one leading per role; one
   radius derived from a base; one spacing scale; one shadow language. Most
   hierarchy is weight, size and space, not borders or color.
   References: `references/typography.md`, `references/type-color-space.md`.
   Start from `scripts/tokens.css`.
8. **Inventory existing components.** Before building any control or card,
   search the codebase for the component that already does the job. For each
   element on the surface, mark it reuse, extend, or new. Reuse is the default.
   Extend means adding a variant, size, or prop to the shared component. New
   needs a reason written next to it, such as a job no existing component does.
   Never build a parallel copy of an existing button, card, or modal.
   Reference: `references/components.md`, "Reuse first."
   If a capability is missing, consult `../pick-ui-library/SKILL.md` before
   proposing a kit. Keep the project's visual language.
9. **Build from anatomy and states.** Default, hover, focus-visible, active,
   disabled, loading, empty, error. Define motion for state changes, not
   decoration. The scan view is not the edit form. Design for short attention:
   the 5-second test, visible progress, highlighted changes, copy that leads
   with the point, and no manipulative urgency.
   References: `references/components.md`, `references/interaction.md`,
   `references/motion.md`, `references/attention-and-momentum.md`.
10. **Spend color, both themes.** Pick a color strategy (restrained, committed,
   full, drenched) from the stance. One accent, glyph-scale semantics, dark mode
   re-picked rather than inverted. Reference: `references/color-system.md`.
11. **Look, then audit.** Render with real content at 390 and 1440, in every
   theme, plus an opened editor and an error state. Fix what one look shows
   before looking again. Run `scripts/check-tokens.mjs` on the changed files
   for raw colors. Then run `scripts/audit-ui.js`, read
   `references/readability-density.md`, and walk `references/critique.md`. Judge
   the screenshot; a passing number never overrules it.
   Imagery and asset rules: `references/imagery.md`. Semantics, zoom, RTL:
   `references/accessibility.md`.

## Check the details that affect the task

Use the relevant checks while building and again during the rendered audit.

- **Product cards.** For concentric corners subtract the actual inset (including
  the border) from the outer radius, clamped at zero. Compare the icon's visual
  weight with its label at actual size. Pick a matching stroke variant within
  the icon family. Check the smallest card with the longest label.
- **Surfaces.** Try a translucent token for decorative dividers over tinted
  panels. Check the composite over every background before using it for a
  control boundary. In dark mode, lift a popover with a lighter surface token
  and check that its edge survives without the shadow.
- **Color and images.** When extending a palette, tune steps in OKLCH and
  measure contrast on the rendered pairs. For a muddy gradient, compare
  `linear-gradient(90deg in oklch, var(--start), var(--end))` with the original
  at the midpoint. On a pale tint, try `mix-blend-mode: multiply` on a white-backed
  product photo only if product colors stay accurate. Prefer a cutout for
  white merchandise or dark surfaces. Compare against the source in both themes.
- **Mobile height.** For a panel that should follow the visible viewport, try
  `min-height: 100dvh`. Use `100svh` for a stable first screen when resizing
  would disrupt reading. Test toolbar changes, keyboard open and enlarged text.
  Keep the final action reachable by scrolling.
- **Product carousel.** Let part of the next card show when more items exist.
  If a fade helps, mask only decorative imagery on the overflowing side.
  Remove it at the boundary. Tab through both ends and check that names,
  prices, focus rings and controls remain clear. See `../gestures/SKILL.md`.

### Follow one action through completion

For an Add to cart flow, keep a generous target near the quantity control
(Fitts’s law). Give the primary action one distinctive cue (von Restorff
effect). Check whether it still stands out without color. Show feedback beside
the action because people can miss a distant badge change (change blindness).
For pending, failure and confirmation behavior, see `../animate/SKILL.md`.

Apply the peak-end rule by making the outcome and next step easy to recall.
After a successful add, can someone tell what changed and how to undo it
without seeing the animation? After failure, can they retry with the same
quantity? Check both paths with keyboard input and reduced motion.

## Rules

- **One control per job.** If the product already has a control for an action
  (save, delete, filter, close), the new surface uses that control with its
  label, style, and position. Do not design a second one.
- **Extend, don't fork.** Change a shared component through its props or
  variants. Overrides and copies inside a page are drift, not customization.
- **Tokens only.** Colors, radii, spacing, and type come from named tokens
  (CSS custom properties). Component files reference token names, never raw hex,
  rgb, or pixel values. A new value means a new token, added once in the token
  file.
- **Type carries the hierarchy first.** Weight, size and space before surfaces,
  borders or color. One scale, used only at its steps.
- **Delete before shrinking.** Cut or defer copy; never buy space with font size.
  The 14px floor holds, with one declared exception: `data-ui-role="dense"` at
  13px for tabular cells and headers.
- **One signal per meaning.** One accent for action and focus; one dot plus a
  word for status; one figure plus one context fact per cluster. A tinted row
  says nothing a glyph could not.
- **The One Voice Rule.** On a restrained screen the accent covers ≤10% of the
  visible surface. Its rarity is the signal.
- **One deliberate move per screen.** A type jump, an asymmetric split, a ruled
  table — one. Everything else conventional. Novel interaction is a bug.
- **Metadata is laid out, never punctuated.** No `·`, `•` or `|` between facts.
  Slots, components, or lines.
- **Structure is felt, not seen.** Hairlines before borders, borders before
  surfaces, surfaces before shadows. Shadows belong to overlays.
- **Every gap comes from the scale.** A gap below the smallest step means the
  group has too many parts — cut a part.
- **Every state is designed**, including the one nobody photographs: empty,
  loading, error, disabled, offline, no permission, 200% zoom.
- **Changing content never moves the controls.** Switching cards, tabs, or text
  keeps the page and its controls where they are. Reserve space for the largest
  variant; see `references/layout.md`, "Stable layout when content changes."
- **Motion explains a change.** If you cannot name the state change, delete it.
  Respect `prefers-reduced-motion` with fewer, gentler animations — not none.
- **Own the browser surfaces.** Selection color, caret, scrollbar, focus ring,
  underline offset, placeholder, tabular figures. They are the cheapest proof a
  page was built rather than assembled.
- **Measure the rendered page.** Real font sizes, composited contrast, visible
  controls, text coverage, per-region budgets. Report what a metric means and
  where it cannot judge crampedness.
- **Every theme meets its own floors.** Dark mode is re-picked, its floors are
  higher, and elevation goes up.
- **Use real content.** Real names, real quantities, real empty values. Lorem
  ipsum and "Your awesome product" hide the layout problems you need to see.

## Ruts: do not land in any of these

AI-designed interfaces cluster. Landing in one means the direction was a reflex,
not a decision:

1. Cream ground (`#F4F1EA`-ish) + terracotta accent (`#D97757`-ish) + serif display.
2. Near-black ground + one neon accent + glow.
3. Broadsheet editorial: hairlines, zero radius, tiny tracked caps, no color.
4. The SaaS kit: one radius, one soft shadow, three equal cards, gradient wash.
5. Template chrome: ALL-CAPS eyebrow, `A · B · C` metadata, `Word — fragment`
   headlines, mono micro-labels, appended `→`.

**The unique test:** imagine the same brief given to another designer. If you can
guess the page they would produce, and yours is close, change yours and say what
you changed. The rut and its predictable opposite are both the rut.

Editorial work is not banned, and neither are hairlines. What is a rut is
arriving at the category's default look *by reflex* — or at its mirror image to
avoid it. A direction you chose, can defend, and can articulate in one sentence
is not a rut.

## Not for

- Illustration, photography direction, logo design, brand identity: use a
  design tool and a human art director. This skill can specify the treatment, not draw the asset.
- Data modeling, backend contracts, or product strategy: different skills.
- Pure accessibility audit without design changes: `references/accessibility.md`
  is a checklist, not a conformance tool.

## Pointers

- Brief, mode, stance, precision craft, color economy, originality, ruts: `references/brief.md`, `references/craft.md`
- Annotated before/after pairs (open in a browser): `references/exemplars.md`, `scripts/exemplars.html`
- Faces, scale, measure, leading, rag, numerals, punctuation: `references/typography.md`
- Grid, spacing, rhythm, clusters, metadata rows, containers: `references/layout.md`
- Larger composition: weight, tension, structures by stance, edges, cropping: `references/composition.md`
- Hierarchy, emphasis, focal point: `references/hierarchy.md`
- Buttons, cards, forms, nav, tables, states, targets: `references/components.md`
- Flows, feedback, errors, forms, overlays, keyboard, empty states: `references/interaction.md`
- Durations, easing, choreography, reduced motion: `references/motion.md`
- Interaction craft (press, hover, easing rules, transform-origin, springs, performance, reduced motion): `../emil-design-eng/SKILL.md`. Emil's rules set the motion bar; this skill decides what to design.
- Ramps, 12-step roles, strategies, dark mode, gradients: `references/color-system.md`
- Type scale, spacing, color roles, contrast floors, tokens: `references/type-color-space.md`
- Imagery, icons, logos, avatars, data viz, media: `references/imagery.md`
- Semantics, names, zoom, cognitive load, i18n/RTL: `references/accessibility.md`
- Critique checklist and fix moves: `references/critique.md`
- Rubric, blind skill comparison, screenshot baselines: `references/evaluation.md`
- Deterministic audit, profiles, exemptions, limits: `references/readability-density.md`
- Working token starter: `scripts/tokens.css` (verified by `scripts/tokens-specimen.html`)
- How proven products organize the same job (study before designing): `references/proven-products.md`
- Visual mechanics worth borrowing: `references/inspiration.md`
- The 5-second test, momentum, highlighting change, short-attention copy, celebration, ethical guardrails: `references/attention-and-momentum.md`
- Templated-output tells to ban, and the redesign protocol for existing sites: `references/anti-slop.md`
- Who the principles come from, and what was read: `references/sources.md`
