---
name: jnk-whiteboard
description: "Use when the user wants to see, lay out or edit a plan, design, comparison, flow or live UI preview on an interactive whiteboard. Builds a board page they can edit and send back."
---

# Whiteboard

A single collaboration canvas where the human and the agent work through a
plan or design. You lay the source out as a board page. The human moves notes,
edits cards, accepts suggestions, tries live UI previews, pins questions and
spreads out a fork. They press `⌘↵` (**Build this**), or the live link mirrors
their edits to you. You read the change list, answer on the board, rebuild and
hand it over again.

The board JSON is the truth between rounds. The page is the interface.

## Files

| Path | Holds |
| --- | --- |
| `docs/boards/<slug>.board.json` | the board: nodes, edges, suggestions, messages, settings |
| `docs/boards/<slug>.html` | the built page; never edit it by hand |
| `<slug>.handback.json` | what the human built back; `apply` folds it in |
| `<slug>.sync.json` | live mirror of changes while `serve` is connected |

Resolve `<skill>` as the folder this skill was loaded from. Run
`node <skill>/scripts/board.mjs --help` for the command list.

## 1. Route by intent, then pick the shape

Read the source and choose the intent rubric first. The shared canvas contract,
layout engine and locks live in this file; each rubric adds the vocabulary that
makes that kind of board read.

| Intent | Rubric | Shape | What the board must show |
| --- | --- | --- | --- |
| Architecture review | `references/architecture.md` | `map` or `free` | deep modules, public interface vs hidden internals, leaks, option frames |
| Brainstorm | `references/brainstorm.md` | `free` | loose sticky notes, ghost gaps, dashed group previews |
| User flow | `references/user-flow.md` | `route` or `map` | a left-to-right path, labelled edges, edge-case chips on arrows |
| Explanatory briefing | `references/explanatory.md` | any | pinned executive brief, walkthrough order, read-only default |

Then pick the shape from the source's structure:

| Shape | Use for | Layout |
| --- | --- | --- |
| `route` | an ordered plan with stages | stages run left to right on a gold line; their notes stack above or below |
| `columns` | options, pros and cons, comparisons, kanban | columns side by side; their notes stack inside |
| `map` | system design, UML, flows, concept maps | frames hold clusters; nodes sit inside; edges connect them |
| `free` | anything else, or mixed spatial notes | pinned `x`/`y` stay; the rest fall into a grid |

`references/layout.md` has the recipe for each source type, the node counts
that stay readable at fit zoom, and how to map a `jnk-design` thread onto a
board.

Done when you can name the intent rubric, the shape and the 3 to 7 things the
reader must see.

## 2. Author the board JSON

Write `docs/boards/<slug>.board.json` per `references/board-spec.md`. The rules
that decide whether the board reads:

- One idea per node. A note is one sentence. A card title makes a claim and the
  body carries the evidence.
- Attach work: `parent` puts a note beside a stage (route), inside a column
  (columns), or inside a frame (map). `side: "above"` lifts a note above its
  stage; the default stacks below.
- Status carries progress: stage `status` is `todo`, `active` or `done`; an
  action note sets `check` to `false` or `true`; a card takes `stamp` and, for
  `DELIVERED`, at least one `sources` entry.
- Architecture cards carry `role`, `summary`, `interface`, `internals` and
  `leaks` when they apply. Options are side-by-side `frame` nodes with
  `optionGroup`, `optionKey`, `pros`, `cons` and `affects`; the human clicks
  **Choose Option A** and its sibling archives.
- Live UI previews are `sandbox` nodes. Put self-contained HTML/CSS/JS in
  `html`, or give `variants: { before, a, b }` for a `Before | Option A |
  Option B` toggle. Use `sandboxFrame` (`desktop` or `mobile`) for the opening
  width. Users can click inside the preview and pin questions on it.
- Link evidence: `sources` entries take `label`, optional `url`, and optional
  `path` with `symbol` (or `startLine`/`endLine`). `build` and `serve` pull a
  read-only code peek from that path and show a `Stale` badge when it changes.
  A card may carry `code` for an inline snippet.
- Loose brainstorming notes can set `"ghost": true` for a dashed "Things you
  haven't thought of" placeholder.
- Suggestions go in `proposals`, one decision each, with `title`, `detail`,
  `targets` and the `payload` for the kind. Use them for groups, owners,
  action items, questions, renames, links, new nodes and status changes. They
  render as fixed-size chips on the canvas next to their target, or in the
  staging zone above the prompt bar when they have no target; set
  `"edge": "<edge id>"` to anchor a chip to a connection. Keep each title short.
  Leave the board as the source wrote it; the human accepts what they want.
- Respect `locked` nodes. A locked node keeps its position and fields; never
  move or edit one. Suggestions that target a locked node are skipped, and the
  page shows a disabled lock button instead of Accept.
- Set `readOnly: true` for a briefing whose reader should not edit by default,
  and `brief.pinned: true` to open the Brief with the page. List
  `walkthrough` ids when the reading order differs from route order.
- Leave nothing out silently. When the source has material that does not fit
  the board, add a line about the gap to `brief.notes`.

Completion: `node <skill>/scripts/board.mjs check docs/boards/<slug>.board.json`
exits 0 with no errors. Read every warning; fix it or name why it stays.

## 3. Build and open

Run `node <skill>/scripts/board.mjs build docs/boards/<slug>.board.json`. It
writes `docs/boards/<slug>.html`, one self-contained file with no network
requests. Open it in the browser.

When the human works while you are still in the loop, prefer
`node <skill>/scripts/board.mjs serve docs/boards/<slug>.board.json`. The page
connects to the local server: accepted suggestions, locks, option picks and
other edits mirror to `docs/boards/<slug>.sync.json` without manual exports,
Build this writes `docs/boards/<slug>.handback.json`, and `/sources` reports
linked file hashes and code peeks. Rebuilds happen on every reload.

Completion: the page opens with every node present, no console error, and the
title readable at fit zoom. The top bar shows `Connected` when served and
`Offline — copy summary` when opened as a file.

## 4. Hand over

Give the human five lines or fewer: what the board shows, the one or two
decisions you need, how to build back (`⌘↵` or **Build this** opens a review
panel with the changes and any unreviewed suggestions), and the keys they need
now (`N` note, `A` connect, `L` lock, `?` every shortcut). When served, say
that edits sync automatically; when offline, Build this saves and copies the
summary.

Then stop and wait. Do not edit the board JSON while the human works on it.

## 5. Read the handback

When the human says it is handed back, run:

```sh
node <skill>/scripts/board.mjs apply docs/boards/<slug>.board.json <handback.json>
```

Exit 0 prints the change list: accepted and dismissed suggestions, each message
with the nodes it was about, and added, edited, moved, checked and deleted
nodes. The board JSON is now the new truth and `rev` is incremented.

Read every line. Accepted suggestions are already applied to the nodes;
dismissed ones are closed; a reopened one needs new wording. A `shape` on a
message asks for the whole board to be laid out in that shape. A moved node is
pinned where the human put it: keep it there unless a re-layout was requested.
A `locked` node keeps its position and every field through your edit. When
`apply` prints a cover note from the human, treat it as the summary of this
round and answer it first. A pinned question message carries `pin` coordinates
and `about` the preview node: answer it on that preview or as a note beside it.

Completion: every message has an answer or a plan, every accepted suggestion's
effect is visible in the board content, and every moved node is kept or
re-laid out with a note saying why.

## 6. Answer on the board

Edit the board JSON, build, and hand back again.

- A question about nodes gets a `card` next to them, with `stamp: "DECIDED"` or
  `"DELIVERED"`, the answer in the body, and the evidence in `sources`. Set its
  `parent` so it stacks beside the item asked about.
- "Do this action item" or "run the route": do the work, then set the result
  card to `stamp: "DELIVERED"`, put the result in its body and list what you
  used in `sources`. Running a route means every stage: deliver each stage's
  result, then mark the stage `done`.
- A design fork becomes side-by-side option frames in one `optionGroup`. Give
  each `pros`, `cons` and `affects`; the human chooses one and the other
  archives.
- A UI answer becomes a `sandbox` card with a self-contained `html` preview, or
  `variants` with `before`, `a` and `b` when the human should compare options
  in place.
- New proposals are allowed after every handback. Keep each one accept-ready in
  one click; anchor questions about a flow step with `edge` and use the
  `question` kind for open architectural holes.
- When the human reloads after your rebuild, the page compares your new source
  with what they handed back and opens a diff overlay on its own: green added,
  amber changed, dashed moved, red ghosts for removed. It also shows a
  five-second toast with **View changes** and **Undo**. Keep each round's edit
  small and legible so that overlay reads as one clear move.
- Add an `agent` message only for a line the board itself must show. Most
  answers belong on the board.

Completion: the board JSON validates, the rebuilt page shows every answer and
delivery, and no message is left without a response.

## 7. End with the brief

When no message is open and no suggestion is waiting, say so in one line and
point at **Brief** in the `⋯` menu. The brief is computed from the board: stage
and action progress, delivered results with sources, accepted decisions,
questions, risks and the next step. Add `brief.notes` only for a fact the board
cannot show.

The page has four disclosure layers: Orbit shows frame headers, thick dataflow
bands and concern dots; Shape shows card titles, role badges and one-line
summaries; Contract shows responsibilities, public interface vs hidden inside,
file links and open concerns; Code shows a read-only code peek and its
change-on-disk diff. A card's `</>` button expands it at any zoom. The
`Build | Flow | Risks` lens filters visual noise without moving anything.

## Output

The board JSON and built page paths / what the human changed / what you
answered or delivered, with sources / the next open question or the brief.
Name the next skill when the board belongs to a workflow (`jnk-design` leads to
`jnk-implement`).

## Pointers

- Board JSON fields, node kinds, proposal payloads, messages: `references/board-spec.md`
- Shape choice, recipes for plans, comparisons, system maps, UML, flows, `jnk-design`: `references/layout.md`
- Page controls, full keybindings, handback payload, live serve mode: `references/interaction.md`
- Architecture boards, deep modules, leaks, option frames, code peeks: `references/architecture.md`
- Brainstorming, ghost notes, loose notes, group previews: `references/brainstorm.md`
- User flows, edge-case chips, fallback branches: `references/user-flow.md`
- Explanatory boards, pinned brief, read-only default, walkthrough order: `references/explanatory.md`
- Working example: `assets/demo.board.json` (route); fixtures for columns, map and fork in `scripts/fixtures/`
- Engine and CLI tests: `node <skill>/scripts/test-engine.mjs`
