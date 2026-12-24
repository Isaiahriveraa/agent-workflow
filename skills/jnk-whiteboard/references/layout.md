# Layout: pick the shape, then place the parts

A board fails first at the shape. A system diagram forced into a route reads as
a schedule; three options forced into a route read as steps. Match the shape to
how the reader thinks about the material.

## Choose the shape

| The source is… | Shape | Why |
| --- | --- | --- |
| A plan, launch, rollout, recipe, migration with ordered stages | `route` | The route line answers "what comes next". |
| Options, a decision, pros and cons, a comparison table, a kanban board | `columns` | Each column is a whole alternative; rows line up vertically. |
| A system design, architecture, UML class or sequence sketch, a flow with branches, a concept map | `map` | Frames hold clusters; named edges hold the connections. |
| A linear flow of five steps or fewer with no clusters | `route` or `map` | Route when order is the point; map when the boxes and arrows are the point. |
| Free notes, a mood board, a mix of everything | `free` | Pins and a grid; use frames for groups. |

Ask the shape question before reading details. "Is this an order, a set of
alternatives, or a set of parts with connections?" answers it in one pass.

## How each shape reads

### Route: a plan in stages

- Put **3 to 7 stages** in `nodes` with `kind: "stage"` and an `order`. A
  route with one stage is a note; more than seven stages needs a break into two
  routes or a map.
- Stage titles are verbs or outcomes: "Lock the permit", "Set the prices". Not
  "Permit" or "Week 2".
- Attach notes with `parent`. Use `side: "above"` for context or early
  questions and the default below for actions and delivered cards. Mixing above
  and below keeps each column from becoming a tall list.
- **2 to 4 attached items per stage.** More than four pushes the next stage out
  of view at fit zoom; split the stage or move detail into a card body.
- Put the result of the stage in a `card` below it, stamped `DELIVERED` with
  `sources`. Put open tasks in `note` with `check: false` so the brief can
  count them.
- Stage status carries progress: `done` when the work is finished, `active` for
  the one in motion, `todo` for the rest. The route marker and the brief both
  read it.

### Columns: alternatives side by side

- Use one `column` per alternative, **2 to 4 columns**. Give each a `title`
  and a `subtitle` that states its stance in a few words. Set `tone` to `pro`,
  `con` or `option`; the top rule carries the stance colour.
- Each column holds **2 to 5 children**: one card for the main claim, one for
  the main cost, and optionally a note for a follow-up. Put the strongest point
  first in every column so the eye compares like with like.
- Pros and cons: two columns, `tone: "pro"` and `tone: "con"`. Each side gets
  cards with a bold claim as the title and evidence in the body. End with one
  note per side that names the unresolved question.
- Comparison: one column per option. Use the same card titles across columns
  ("Cost", "Time to first sale", "Main risk") so rows correspond. When a cell
  has a number, put the number in the title.
- A column's height is computed from its children. Keep children similar in
  length across columns; one long card makes a ragged table.

### Map: parts and connections

- Start with `frame` nodes for **3 to 5 clusters** (for example "Customer
  side", "Order service", "Billing"). Frames lay out left to right and wrap
  inside them, and the frame tab labels the cluster.
- Use `node` for components or actors: a short `title`, a `subtitle` for the
  technology or the job, one icon, one fill colour. **2 to 4 nodes per frame**.
  More than four turns the cluster into a wall of boxes.
- Put the evidence beside the component it concerns: a small `card` inside the
  same frame, stamped `RISK` or `DELIVERED`, with a source. A note can hold a
  question or an open decision.
- Edges carry the label that matters: a payload name, an HTTP path, a
  dependency, or a class relation ("owns", "1..*"). **Keep 3 to 8 edges.** If
  two boxes need three labels, the model wants a middle box.
- UML: classes become `node` with attributes in the subtitle; inheritance or
  composition becomes an edge label. A sequence diagram reads better as a
  `route` of stages when the order is the point, or a `map` with one frame per
  participant when the messages are. Name the lifeline in the frame tab and
  put messages on edges.
- Flowchart: steps are `node`, decisions are `node` with a `?` in the title and
  two labelled outgoing edges ("yes" / "no"). If the flow has one happy path
  with small branches, `route` plus notes is simpler.

### Free: pins and frames

Use `free` for spatial notes. Nodes without `x`/`y` fall into a 4-wide grid;
pinned nodes stay where you put them. Frames wrap their members when unpinned.
For a discussion wall, keep it loose: an intro `text` at the top left, three to
five notes, and one `card` holding the question being decided.

## Sizes and text budgets

The engine sizes every box from the text. These limits keep a box readable at
fit zoom:

| Kind | Width | Content budget |
| --- | --- | --- |
| `note` | 224 (resizable) | text up to about 20 words; longer goes stale in a sticky |
| `card` | 312 | title under 60 chars (a stamp takes about 70px of the first line); body up to about 70 words; 1 to 3 sources |
| `stage` | 204 | title up to about 40 chars, two lines |
| `node` | 224 | title up to 40 chars; subtitle up to 60 chars |
| `column` | 312 | title up to 40 chars; subtitle up to 50 chars |
| `text` | 320 | `title` size for the headline, `md` for a note, `sm` for axis or source lines |

Colours carry meaning when used sparingly: peach for open questions, butter for
working notes, mint for actions and healthy states, sky for actors or identity,
lilac for shared services, rose for risk. Keep the default palette unless a
colour says something.

## From jnk-design output

`jnk-design` produces three things that board well:

- Its **option list** or arena review goes to `columns`: one column per option,
  a card for the approach and the cost, a note for the failure you would lose
  sleep over.
- Its **first-slice contract and failure paths** go to a `card` stamped `DRAFT`
  (or `RISK` for each failure path), attached to the stage that builds it.
- Its **numbered route** goes to a `route`: one stage per slice, the checkpoint
  command as a note under each stage, and a `DELIVERED` card where a slice
  finishes. When the source names what a slice does not touch, add a note
  starting "Does not touch: …".

A thread file's "Model" and "IOU" lines fit a `map` frame called "Model" with
nodes for components and a `QUESTION` card per open IOU.

## Check before building

1. `board.mjs check <board.json>` exits 0 with no errors.
2. Read every warning. `overlaps` usually means a note grew past its estimate
   or you pinned something on top of another node; fix the text or remove the
   pin. `DELIVERED card has no sources` means the evidence is missing.
3. Build the page and look at it at fit zoom. Can you read every stage or
   column title? Is the title clear of the top bar and the first stack?
4. Count the boxes in one view. A primer that needs a zoom to read is two
   boards: split it, or promote the detail into `card` bodies the human can
   open and edit.

## Live previews, option frames and read-only boards

- Put a `sandbox` node beside the cards it demonstrates. It keeps its width
  (380 by default) and can sit loose or inside a column/frame. In a `map`, leave
  it outside frames unless it belongs to one cluster.
- Architectural forks use two or three option `frame` nodes in a `free` or `map`
  board with pinned `x`/`y`. Their members are cards with `parent: <frame id>`
  or listed in `members`. Give each frame the same `optionGroup` and the
  `pros`, `cons` and `affects` arrays. `Choose Option A` archives the others to
  compact pills.
- For a briefing, set `readOnly: true` and `brief.pinned: true`. Put the
  narrative order in `walkthrough` when route or column order is not the story.
  Keep the opening board within one fit view.
- A `free` board with three to five loose notes can use ghost notes for gaps.
  Do not mix ghost notes with delivered results; ghosts are for optional ideas.
- Source paths are relative to the board folder or the repo root. Prefer
  `../../src/path.ts` from `docs/boards/` or a repo-root path when the board is
  built from the repo root.
