# Architecture: deep modules on a board

Use this rubric when the source is a system design, a refactor plan, or a
question about interfaces. The board should make depth visible: a small public
surface over a large hidden inside.

## What each card carries

A module or component is a `card` with its contract on the card:

```json
{
  "id": "c-store",
  "kind": "card",
  "title": "Order store",
  "role": "Port",
  "summary": "Saves an order and returns its id",
  "body": "Owns the write path and the retry budget.",
  "interface": "save(order) -> id\nbyId(id) -> order",
  "internals": "Write queue, retry table, id sequence",
  "leaks": ["raw retry table"],
  "sources": [
    { "label": "store.ts", "path": "src/store.ts", "symbol": "save" }
  ],
  "owner": "Priya",
  "stamp": "DRAFT"
}
```

| Field | Purpose |
| --- | --- |
| `role` | Short badge shown at shape zoom: `UI`, `Route`, `Port`, `Leak`. |
| `summary` | One line shown at shape zoom instead of the body. |
| `interface` | The public contract. Callers may depend on this. |
| `internals` | What stays private. Moving it must not break callers. |
| `leaks` | Internals that escaped the public interface. A list of short strings. |
| `sources[].path` and `sources[].symbol` | Link a card to a file slice. `build` and `serve` hash the file and pull a read-only code peek. |
| `source` | Optional single object with `path`, `symbol`, `startLine`, `endLine` when one slice is the source. |
| `code` | Inline snippet override when there is no file to read. |

`role: "Leak"` plus a `RISK` stamp marks a module whose interface lets a
detail escape. Keep one leak per card so the human can accept or dismiss a
suggestion about it.

## Depth, not size

- A deep module has a short `interface` and a long `internals` list. Say that
  in the body: "Two calls cover every caller; five concerns sit behind them."
- A shallow module has a long interface over a thin pass-through. Put the
  question in the card body and add a `question` proposal with the deeper
  interface as its detail.
- Name callers on edges. Label an edge with the data or call that crosses, for
  example `saves order` or `reads price`. A line with no label hides the
  interface.
- Connect only what crosses an interface. A dotted edge inside one module is
  noise; move that detail into `internals`.

## Architectural forks

When the source offers competing designs, lay them out side by side as option
frames:

```json
{
  "id": "f-queue-a",
  "kind": "frame",
  "title": "One shared queue",
  "optionGroup": "queue-design",
  "optionKey": "A",
  "pros": ["One worker pool", "Simple retries"],
  "cons": ["A hot tenant stalls the rest"],
  "affects": ["Worker", "Billing"],
  "members": ["c-worker-a"],
  "x": 80,
  "y": 140,
  "w": 320,
  "h": 220
}
```

Add a second frame with the same `optionGroup` and `optionKey: "B"`. On the
page each frame shows `Choose Option A` (or B). Choosing one archives its
sibling to a compact pill and locks the chosen frame and its members'
interfaces. Use `free` or `map` boards so the two frames sit side by side.

## Code peeks and stale files

At Level 3 (zoom above 110%) or after the human clicks `</>` on a card, the
page shows the snippet pulled from disk plus an inline diff when the file
changed. Give every source a `path` and either `symbol` or `startLine`/`endLine`.
The page shows a quiet `Stale` badge when a linked file changed since the last
visit or live poll.

## Proposals that fit this rubric

- `rename` a node to a verb+object name.
- `link` two modules with a payload label.
- `question` with `edge` on a connection that hides an interface.
- `add` a `card` that describes the missing port.
- `status` to stamp a `RISK` or `DELIVERED` card.

## Checklist before build

1. Every module card has `role`, `summary`, `interface` and `internals`, or a
   deliberate note saying why one is absent.
2. Every edge has a label that names what crosses it.
3. Option frames share one `optionGroup` and have `pros`, `cons` and `affects`.
4. Linked sources carry a real `path` and `symbol` or line range.
5. `board.mjs check` prints no missing-source warning.
