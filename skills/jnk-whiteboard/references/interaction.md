# Interaction: what the page does

The page is one self-contained HTML file. All state lives in the board JSON plus
browser local storage for unsent edits.

## Top bar

The top bar stays short:

| Control | What it does |
| --- | --- |
| `⋯` menu | Version history, Diff on canvas, Walkthrough, Brief, theme, shortcuts, export, reset |
| Undo / Redo | Step through local actions |
| `Build` / `Flow` / `Risks` | Lens filter that changes emphasis without moving anything |
| Status dot | `Connected` when served, `Offline — copy summary` for a local file |
| `Suggestions` | Shown only when at least one suggestion is open |
| `Build this` | The single primary action. Quiet when nothing is pending, highlighted with the change count when ready |
| `View only` | Shown on a `readOnly` board; switches to editing for the session |

`⌘↵` (`Ctrl+Enter`) opens the same **Build this** review panel as the button.

## Build this panel

The panel is written for a person:

- It lists what changed in plain language.
- If suggestions are still open it asks: "You have N unreviewed suggestions —
  include, dismiss, or leave open?" It offers **Include all**, **Dismiss all**
  and **Leave open**, plus per-suggestion Accept and Dismiss.
- The prompt bar text is shown as the cover note with a **Leave it out** link.
- **Show technical details** reveals the destination, file paths, raw change
  JSON and **Copy JSON**. Those details stay closed by default.

When `serve` is connected, edits also mirror to `<id>.sync.json` as they happen.
Pressing `Build this` writes `<id>.handback.json` next to the board JSON.

## Lenses

- **Build** shows clean cards, locked invariants and live previews.
- **Flow** dims card bodies and strengthens arrows, labels and attachments.
- **Risks** dims everything except open questions, amber concerns and
  unreviewed agent suggestions.

## Four disclosure layers

Zoom sets the layer; a card's `</>` button expands it at any zoom.

| Layer | Zoom | Shows |
| --- | --- | --- |
| Orbit | below 45% | frame headers, thick grouped bands, concern dots |
| Shape | 45% to 75% | titles, role badges, one-line summaries; boxes hug their content |
| Contract | 75% to 110% | responsibilities, Public Interface vs Hidden Inside, leaks, file links, open concerns |
| Code | above 110% | read-only code peek from disk plus a changed-on-disk diff |

Cards measure their rendered height at every layer. Connected edges and
suggestion chips reroute to the visible box, so nothing is drawn as an empty
collapsed rectangle.

## Live previews and pins

A `sandbox` card embeds self-contained HTML/CSS/JS in an iframe. Its header can
show a `Before | Option A | Option B` control when the node has `variants`, a
`Desktop` / `Mobile` width toggle, a `Pin` button and an expand button.

- Click `Pin`, then click anywhere on the preview to drop a numbered question
  pin. The pin is saved on the node and the question is added to messages.
- Pressing `/` while the pointer is over a preview drops a pin at that point.
  Pressing `/` elsewhere opens the ask-about-selection prompt.
- Pins stay visible on the preview; hovering one shows its question.

## Suggestions and focus

Open suggestions appear as fixed-size chips on the canvas, inverse-scaled above
55% zoom so their text stays readable. They hide below 55% and the target rings
remain. A chip on a locked target shows a grey lock instead of Accept.

Targetless suggestions live in a staging zone inside the top of the prompt bar,
not in a corner where they can collide with notices.

Clicking a suggestion title, target chip, edge chip, or an item in the Brief or
Risks list pans and zooms the camera to that item at 100% and pulses its ring.
Brief items are buttons. `Esc` closes whichever panel or picker is open.

## Canvas actions

- Click a card to see a compact dependency summary: `Needs: … upstream` and
  `Affects: … downstream`. Click the selected card again to hide it.
- Hover a node or arrow for a dependency spotlight: incoming arrows glow blue
  (depends on / reads from), outgoing arrows glow gold (feeds into / writes to),
  and unrelated items dim. A small legend appears while tracing.
- Double-click an arrow to edit its plain-English label in place. Enter saves,
  Esc cancels. The connection editor in the drawer also edits the label and
  kind.
- Drag an arrow into empty space to open a `Note / Card / Live UI` picker. The
  chosen object is placed at the drop point and connected from the original
  arrow's target.
- Clicking **Group these** (prompt chip, selection bar, or `⌘G`) draws a dashed
  cluster preview and an `Apply / Discard` bar. Nothing moves until Apply.
- An option frame shows `Choose Option A` (or B). Choosing one turns the sibling
  into a compact archived pill and locks the chosen frame and its members'
  public interface.
- A stale linked source shows a quiet `Stale` badge on the card.

## Empty state

A blank board shows three centered starter chips:

- **Brainstorm an idea** drops loose sticky notes and opens the first for typing.
- **Design a feature or flow** starts a left-to-right route with three stages.
- **Map something I already have** puts a mapping request in the prompt bar.

## Prompt bar

The text box adds a message with Enter. When `Build this` is pressed with text
in the box, the same text travels as the cover note; a hint under the box says
so.

The three quick-action chips follow the selection:

| Selection | Chips |
| --- | --- |
| Nothing | `Critique this board` · `Find gaps` · `Add edge cases` |
| Two or more loose notes | `Group these` · `2 architecture options` · `Turn into flow` |
| One module or card | `Why is this shallow?` · `Find leaks` · `Preview UI` |

Local chips act now. Prompt chips fill the box and attach the selection.

## Agent edits after a reload

When the board source changes between visits, the page compares the new source
with the last handback or the previous source. It opens the diff overlay on its
own: green added, amber changed, dashed amber moved, red ghosts removed. A
five-second toast says `Updated X cards and added Y previews` with **View
changes** and **Undo** actions. Undo restores the previous state locally.

## History, export, live sync

- Undo and Redo buttons sit in the top bar. `⇧H` or the menu opens version
  history with a Diff and Restore button per step.
- `board.mjs serve` exposes `POST /handback`, `POST /sync` and `GET /sources`.
  Every local change mirrors to `<id>.sync.json`. `/sources` returns linked file
  hashes and code peeks; the page polls it every six seconds.
- Live sync failures never block local editing. `Build this` still writes the
  handback file when the server is gone.

## Shortcuts

Tools: `V` select, `H` pan, `N` note, `C` card, `T` text, `S` stage, `A`
connect, `F` frame. `Space` drag pans. `L` locks, `X` toggles done, `P` opens
suggestions, `⇧H` history, `W` walkthrough, `⇧D` theme, `?` shortcut sheet.

Edit: `Enter` opens the editor, double-click edits in place (text or edge
label), `⌘D` duplicates, `⌘C`/`⌘V` copy and paste, `⌘G`/`⇧⌘G` group preview
and ungroup, arrows nudge (Shift for 8px), `⌘Z`/`⇧⌘Z` undo and redo.

Agent: `⌘↵` Build this panel, `/` asks about the selection or pins a preview
question, `⌘K` focuses the prompt bar.

View: `0` 100%, `1` fit, `⇧2` zoom to selection, `+`/`−` zoom, `Esc` closes the
current panel, picker or selection.
