# Board spec

`docs/boards/<slug>.board.json` is the source of truth between rounds. The
built page carries a copy of it; the page never reads this file directly.
After a handback, `board.mjs apply` writes the human's state back here.

```json
{
  "id": "coffee-cart-launch",
  "title": "Saturday coffee cart, five-week launch",
  "shape": "route",
  "rev": 1,
  "nodes": [],
  "edges": [],
  "proposals": [],
  "messages": [],
  "brief": { "notes": [] }
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `id` | yes | Slug. The page storage key, handback filename and default HTML name use it. |
| `title` | yes | The big serif heading on the canvas and the page title. |
| `shape` | yes | `route`, `columns`, `map` or `free`. Decides auto-layout. |
| `rev` | no | Starts at 1. `apply` increments it; do not edit it by hand. |
| `nodes` | yes | The things on the board. |
| `edges` | no | Named connections with an arrow, a line or dots. |
| `proposals` | no | Suggestions the human accepts or dismisses one at a time. |
| `messages` | no | Notes between the human and the agent. |
| `brief` | no | `{ "notes": ["one fact the board cannot show"] }`. |

## Nodes

Every node has `id` (unique), `kind`, and optional `order` (a number; lower
comes first, ties by array order). Omit `x` and `y` to let the shape place the
node. Set both `x` and `y` to pin it: the page keeps a pinned node where the
human dragged it, and the layout never moves it again. That is how a handback
preserves a human's arrangement. Delete both keys on a node to return it to the
auto-layout.

`locked: true` means the human froze that item. The page draws a lock badge,
blocks drags, edits, deletes and nudges on it, and records its `x`/`y` so
layout changes leave it where it sits. `board-core` skips a locked target when
it applies an `owner`, `rename` or `status` suggestion. Treat the node's
position and fields as untouchable until the human unlocks it; if a change is
needed, add a suggestion asking them to unlock it first.

### `stage`: one milestone on a route

| Field | Values | Notes |
| --- | --- | --- |
| `title` | short phrase | The stage name. |
| `icon` | icon name | Drawn in the sticker badge on the card corner. |
| `color` | palette name | Badge background. |
| `status` | `todo`, `active`, `done` | Done adds a green tick to the route marker. Active gets a ring. |
| `owner` | short string | Optional. |

Stages run left to right on the route line. Notes and cards with
`parent: "<stage id>"` stack near their stage: `side: "above"` stacks above the
stage card, the default stacks below the route marker. The board draws a dotted
line from the stage to each child.

### `note`: a sticky note

| Field | Values | Notes |
| --- | --- | --- |
| `text` | one sentence, up to about 200 chars | The main line. Newlines are kept. |
| `title` | short phrase | Optional bold first line. |
| `color` | `peach`, `butter`, `mint`, `sky`, `lilac`, `rose`, `paper` | Default `butter`. |
| `check` | omit, `false`, `true` | Omit for a plain note. `false`/`true` draws a checkbox and makes it an action item. |
| `owner`, `meta` | short strings | Optional footer. |
| `parent`, `side` | container id, `above` or `below` | Attachment. |

### `card`: a titled result with evidence

| Field | Values | Notes |
| --- | --- | --- |
| `title` | a claim, under 90 chars | Bold heading. Wrap the label so it fits beside the stamp. |
| `body` | light markdown | Blank line for a new paragraph; a line starting with `- ` becomes a bullet; `**bold**` and `` `code` `` work. |
| `stamp` | `DELIVERED`, `DRAFT`, `OPEN`, `DECIDED`, `RISK`, `QUESTION` | Stamped in the top-right corner. `DELIVERED` without `sources` draws a warning. |
| `icon` | icon name | Optional sticker beside the title. |
| `sources` | `[{ "label": "…", "url": "https://…" }]` | The evidence. `url` is optional for a file or a person. |
| `owner`, `meta` | short strings | Optional footer. |
| `color` | palette name | Default `paper`. |

### `node`: a box on a system or flow map

| Field | Values | Notes |
| --- | --- | --- |
| `title` | a component or actor | |
| `subtitle` | one line | What it does, or its technology. |
| `icon`, `color` | icon and palette names | Default icon `dot`, default color `sky`. |
| `parent` | frame id | Puts the node inside a frame in a `map` board. |

### `text`: a loose heading or paragraph

`text` (required), `size`: `sm`, `md`, `lg` or `title`. No box, no fill. Use
these for axis labels, questions or a short intro line.

### `column`: a container for `columns` boards

`title`, optional `subtitle`, `tone`: `neutral`, `pro`, `con` or `option`.
Children use `parent: "<column id>"` and stack inside the column in `order`.
The tone draws a thin top rule: green for `pro`, red for `con`, blue for
`option`.

### `frame`: a labelled region for `map` and `free` boards

`title`, and members either by `parent: "<frame id>"` or `members: ["id", …]`.
A frame's box wraps its members when it has no `x`/`y`. In a `route` or
`columns` board a frame is drawn where you pin it; set `x`, `y`, `w`, `h`
yourself, as `Group my notes` does on the page.

### Icons

`check`, `flag`, `clock`, `chart`, `coin`, `cup`, `book`, `shield`, `pin`,
`spark`, `alert`, `box`, `link`, `user`, `target`, `wrench`, `doc`, `route`,
`list`, `lightbulb`, `bug`, `rocket`, `scale`, `dot`.

An unknown icon draws a dot and `check` prints a warning. Use one icon per
stage and keep a card icon only when it helps the scan.

## Edges

```json
{ "id": "e-supplier", "from": "n-supplier", "to": "card-price", "kind": "arrow", "label": "Bean cost per cup" }
```

`kind` is `arrow` (default), `line` or `dotted`. `label` is optional and sits
on the curve. `fromSide`/`toSide` (`top`, `right`, `bottom`, `left`) pin the
anchor when the automatic side is wrong; `curve` (around 0.3 to 0.6) changes
the bend. Keep labels to two or three words. An edge whose label is longer
than its gap collides with its own boxes; check prints an overlap warning.

## Proposals

A proposal is one suggestion the human can accept or dismiss. Accepted ones
apply immediately and can be taken back. Dismissed ones can be reopened. The
`targets` list selects the nodes the suggestion acts on; the panel shows those
nodes as jump chips.

```json
{ "id": "p2", "kind": "owner", "title": "Give the load-in plan to Priya",
  "detail": "Sets the owner on this note.", "targets": ["n-loadin"],
  "payload": { "owner": "Priya" } }
```

| `kind` | `payload` | Effect when accepted | Revert removes or restores |
| --- | --- | --- | --- |
| `group` | `{ "title"?, "x"?, "y"?, "w"?, "h"? }` | Adds a frame with `members: targets`. | Deletes the frame. |
| `owner` | `{ "owner": "Name" }` | Sets `owner` on each target. | Restores the old owner. |
| `action` | `{ "text", "color"?, "parent"?, "title"?, "owner"?, "x"?, "y"? }` | Adds a checklist note; defaults `parent` to the single target. Text falls back to `detail` then `title`. | Deletes the note. |
| `question` | `{ "text", "color"?, "parent"?, "title"?, "owner"?, "x"?, "y"? }` | Adds an open-question note (default colour `peach`); defaults `parent` to the single target. | Deletes the note. |
| `rename` | `{ "title": "New title" }` | Sets `title` on each target. Falls back to the proposal title. | Restores old titles. |
| `link` | `{ "from"?, "to"?, "label"?, "kind"? }` | Adds an edge; defaults `from`/`to` to the first two targets. Label falls back to the proposal title. | Deletes the edge. |
| `add` | `{ "node": { …node fields… } }` | Adds that node; gives it an id if missing. | Deletes the node. |
| `status` | any of `{ "status", "stamp", "check", "owner" }` | Sets those fields on each target. | Restores the old values. |

A proposal may also set `"edge": "<edge id>"`. The page then anchors its chip at
that connection's midpoint and turns the connection gold; use it for questions
about a flow step or a missing failure branch. `edge` must name an existing
edge. A proposal may carry both `targets` and `edge`; the chip anchors to the
first target and the edge is highlighted.

Suggestion chips keep a fixed screen size at every zoom above 55% and hide in
outline zoom, where the target rings remain. A chip whose target is locked
shows a disabled lock button instead of Accept.

Give each proposal a `status` of `open` to start. `board-core` fills it when
the JSON is normalised. Accepted proposals keep `result` and `before` so the
page can take the change back after a reload.

## Messages

```json
{ "id": "m-2", "role": "human", "text": "Move the load-in to Priya",
  "about": ["n-loadin"], "shape": "route", "at": 1797700314284 }
```

`role` is `human` or `agent`. `about` lists the node ids selected when the
human asked. `shape` appears when the human picked a shape chip in the
composer; treat it as a request to re-lay out the whole board in that shape.
An agent message shows as a small strip on the page; use it for one line that
affects what the human should do next. Put answers on the board itself.

## Layout keys at a glance

| Shape | Parents that place a node | First key for spacing |
| --- | --- | --- |
| `route` | `stage` (`side` above or below) | `order` on stages; children stack |
| `columns` | `column` | `order` on columns and children |
| `map` | `frame` | `order` on frames, members |
| `free` | none (pins do the work) | `x`, `y` on nodes |

Spacing constants live in `assets/board-core.js` (`SPACE`). Change them there
and in `assets/whiteboard.css` together; `scripts/test-engine.mjs` pins the
behaviour they produce.

## Additional node and board fields

These fields extend the base contract above.

### `sandbox`: an embedded live UI preview

| Field | Values | Notes |
| --- | --- | --- |
| `title`, `subtitle` | short strings | Header of the preview card. |
| `html` | self-contained HTML string | Default preview. Inline CSS and JS work; so do bundled React or compiled JSX. |
| `variants` | `{ "before": html, "a": html, "b": html }` | Optional in-place `Before | Option A | Option B` toggle. The object keys become the segmented control. |
| `sandboxFrame` | `desktop` or `mobile` | Opening width. The human can switch width on the card. |
| `pins` | array of `{ id, x, y, text }` | Saved point-and-comment pins; `x`/`y` are percentages of the preview frame. The page adds these when the human pins a question. |

### Contract fields on `card`

| Field | Values | Notes |
| --- | --- | --- |
| `role` | short string, e.g. `UI`, `Route`, `Port`, `Leak` | Role badge shown at Shape zoom. |
| `summary` | one line | Shown at Shape zoom instead of the body. Defaults to the first body line. |
| `interface` | light markdown/string | Public interface, shown under Contract zoom. |
| `internals` | light markdown/string | What stays hidden inside. |
| `leaks` | array of short strings | Internals that escaped the public interface. |
| `code` | string | Optional inline snippet override for the Code layer. |

### `sources` file links and `source` slice

A `sources` entry may carry `path` and `symbol` in addition to `label` and
`url`. `build` and `serve` resolve `path` against the board folder and the
working directory, hash it, and pull a snippet around `symbol`, `startLine` and
`endLine`. A single `source` object on a card does the same without the list.
Hash changes mark the card `Stale`. Missing files print a `warn` from `check`
and `build`.

### Option frames

A `frame` with `optionKey` becomes a dashed option frame:

| Field | Values | Notes |
| --- | --- | --- |
| `optionGroup` | string | Frames in one group compete. Required on option frames. |
| `optionKey` | string, e.g. `A` or `B` | Label in the header and on `Choose Option A`. |
| `pros`, `cons` | arrays of strings | Shown in two columns inside the frame. |
| `affects` | array of short strings | Modules or areas this option touches. |
| `chosen` | boolean | Set by Choose Option for the winner. |
| `archived` | boolean | Set by Choose Option for losing siblings; they collapse to a pill. |
| `interfaceLocked` | boolean | Set on the chosen frame and its members. |

### Ghost notes and board settings

- A `note` with `"ghost": true` draws dashed and faint, for a "Things you
  haven't thought of" placeholder.
- `readOnly: true` opens the page view only. The top bar offers a session edit
  toggle.
- `brief.pinned: true` opens the Brief drawer with the page.
- `walkthrough: ["node-id", …]` sets a custom Walkthrough order.
- `messages[].pin` stores `{ x, y }` percentages for a question pinned on a
  preview; `about` names the preview node.
