# Brainstorm: loose notes and honest gaps

Use this rubric when the source is a pile of ideas, a discussion starter, or an
open question. The board should feel like a wall of sticky notes, not a
schedule with cards pretending to be decisions.

## Start loose

- Use the `free` shape. Pin a few notes where they belong; let the rest fall
  into a grid.
- Keep each `note` to one thought: a short `text`, an optional `title`, and a
  colour that carries a role. Butter is a working idea, sky is a question or
  actor, mint is an action, rose is a risk, lilac is a second thread.
- Put a `text` node at the top left for the prompt or the frame of the
  conversation. Keep it to one line.
- Leave gaps. A wall with three clusters reads better than one evenly packed
  grid. Frames are optional until a cluster has a name.

## Ghost notes: things you have not thought of

A ghost note is a dashed placeholder that names a possibility the board has not
committed to:

```json
{
  "id": "n-ghost-offline",
  "kind": "note",
  "ghost": true,
  "color": "lilac",
  "title": "Things you haven't thought of",
  "text": "Offline refunds or partial captures"
}
```

Ghost notes draw dashed and faint. Use two or three at most. Name a real gap,
not a generic worry. A ghost note can carry a `question` proposal so the human
can turn it into a task with one click.

## Preview grouping

Selecting two or more notes and clicking `Group these` (or pressing `⌘G`) does
not move anything at once. The page draws a dashed cluster preview and an
`Apply / Discard` bar. The frame lands only on Apply. Agents can also add a
`group` proposal; the human accepts it one click.

## Suggested artwork from the agent

Keep suggestions small and local:

- `question` notes anchored to the note they challenge.
- `action` proposals with an owner.
- `group` proposals that name a cluster in plain words.
- `rename` suggestions that turn a vague note into a claim.

The page staging zone holds targetless suggestions, such as a new note, above
the prompt bar. It stays out of the board until the human accepts.

## Starter chips

An empty board shows three starter chips:

- **Brainstorm an idea** drops three loose notes and opens the first for typing.
- **Design a feature or flow** starts a left-to-right route with three stages.
- **Map something I already have** puts a mapping request in the prompt bar.

Use the first when the source is open-ended. If the human has already written
ideas, skip the chips and place their notes directly.

## Prompt chips for loose notes

When multiple loose notes are selected, the prompt bar offers `Group these`,
`2 architecture options` and `Turn into flow`. The second asks for dashed Option
Frames with pros, cons and affected modules; the third asks for a left-to-right
flow. Use those requests to reshape the board rather than adding another pile
of notes.

## Checklist before build

1. Notes are short enough to read at fit zoom; long thoughts are split.
2. Ghost notes name specific gaps and stay few in number.
3. At least one grouping or next-step proposal exists when the pile is bigger
   than five notes.
4. The board opens at a readable level; zoom out shows compact concern dots,
   not empty collapsed cards.
