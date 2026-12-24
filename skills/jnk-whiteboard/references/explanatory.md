# Explanatory: read it like a briefing

Use this rubric when the board explains a decision to a reader who may not
edit it. The board opens calm: a pinned executive brief, a readable walkthrough
order, and view-only controls until someone chooses to edit.

## Board settings

```json
{
  "readOnly": true,
  "brief": {
    "pinned": true,
    "notes": ["One fact the board cannot show on its own."]
  },
  "walkthrough": ["s-problem", "s-choice", "s-result"]
}
```

| Setting | Effect |
| --- | --- |
| `readOnly: true` | The page opens view only. A `View only` control in the top bar switches to editing for the session. |
| `brief.pinned: true` | The Brief drawer opens with the page and stays pinned until closed. |
| `brief.notes` | Short facts the board cannot show, listed in the Brief. |
| `walkthrough` | Optional node ids in the order the Walkthrough should follow. Unlisted nodes follow in reading order. |

## The executive brief

The Brief is computed from the board, so keep the source clean enough that the
brief reads well:

- Put delivered results in `card` nodes with `stamp: "DELIVERED"` and sources.
- Put accepted decisions in accepted proposals.
- Put open actions in `note` nodes with `check: false` and an `owner`.
- Put the next step in the route's first unfinished stage or action.

Every item in the Brief and the Risks list zooms the board to its target at
100% and pulses its ring.

## Walkthrough order

The Walkthrough follows route stages then columns when those exist; otherwise
use `walkthrough` to list the order you want. Put one idea on screen at a time:
a title card, a short body, and one source. Avoid cards that need multiple
clicks to understand.

## Read-only default

`readOnly: true` blocks edits, drags, locks, suggestions and creation until the
reader chooses editing. Pan, zoom, select, Suggestions reading, Walkthrough,
Lens switching, Brief and the `View only / Edit` toggle still work. Agents
should still respect explicit locks; read-only is a presentation default, not a
substitute for `locked` on individual nodes.

## Lenses for explanation

- `Build` shows cards, locked invariants and live previews.
- `Flow` dims bodies and emphasises arrows and dependencies, good for a system
  explanation.
- `Risks` keeps open questions, amber concerns and unreviewed suggestions.

## Checklist before build

1. `readOnly` is set when the board is a briefing; omit it when the reader is
   expected to edit.
2. `brief.pinned` is set when the brief is the opening view.
3. `walkthrough` names a clean opening order if route or column order is not
   the narrative order.
4. Every brief item points at a real node, proposal or edge.
