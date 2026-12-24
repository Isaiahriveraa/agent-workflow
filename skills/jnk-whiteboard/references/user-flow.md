# User flow: one path left to right, branches named

Use this rubric when the source is a process, a feature flow, or a journey
with edge cases. The route is the happy path. The notes and edges carry what
can go wrong.

## Shape and order

- Use `route` for an ordered flow with stages. Put three to seven `stage`
  nodes in `nodes` with `order`, verbs or outcomes as titles, and status
  `todo`, `active` or `done`.
- If the flow is mostly boxes and arrows with branches, use `map` with
  `node`s and labelled edges. Keep decisions as `node` titles ending in `?`
  with two outgoing edges, `yes` and `no`.
- Keep the main path left to right. A branch that falls back goes below its
  step, not back across the board.

## Edge labels are plain English

Every connection carries a short label that says what happens:

```json
{ "id": "e-save", "from": "n-form", "to": "n-api", "kind": "arrow", "label": "sends order" }
```

Keep labels to two or three words. On the page double-clicking any arrow
edits its label in place. Dragging an arrow into empty space opens a
`Note / Card / Live UI` picker so a new object can continue the flow from the
arrow's target.

## Edge-case chips on arrows

Anchor a suggestion to a connection with `edge`:

```json
{
  "id": "p-timeout",
  "kind": "question",
  "title": "What happens on timeout?",
  "detail": "Add a retry or a fallback note.",
  "edge": "e-save",
  "payload": { "text": "Timeout falls back to the saved draft" }
}
```

The page draws the chip at the arrow midpoint, turns the arrow gold, and
accepts or dismisses it in one click. Use `kind: "question"` for a gap in the
flow and `kind: "action"` for the fix. One edge gets at most two chips.

## Fallback branches

- A fallback is a real path, not a note in the margin. Add a `node` for the
  fallback state and connect it with a labelled edge (`on error`, `retry`,
  `empty`).
- If the fallback is undecided, leave the question proposal on the edge and
  add a note below the stage with `text` naming the missing state.
- When the source names an error message or state, put it in the edge label or
  note text verbatim. Do not invent codes.

## Flow lens and hover trace

The `Flow` lens dims card bodies and makes arrows, labels and attachments
stronger. Hovering a card highlights incoming arrows in blue (`depends on /
reads from`) and outgoing arrows in gold (`feeds into / writes to`). Click a
card to see its compact dependency summary: what it needs upstream and what it
affects downstream.

## Flow walkthrough

Press `W` or choose Walkthrough from the menu to step through the board in
route order. Arrow keys move between steps and `Esc` exits. Keep stages in a
sensible reading order so the walkthrough tells the story without edits.

## Checklist before build

1. Every stage has one clear outcome and the route runs left to right.
2. Every edge has a plain-English label.
3. Every undecided branch has a `question` proposal anchored to its edge.
4. No more than four attached notes per stage, and no fallback hidden off
   screen.
