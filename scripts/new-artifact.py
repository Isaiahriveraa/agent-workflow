#!/usr/bin/env python3
"""Create context artifacts and resolve handoffs for recall."""

import argparse
import datetime
import pathlib
import re
import subprocess
import sys

TYPES = (
    "handoffs", "reflections", "grill", "adr", "prd", "issue", "review", "reviews", "maps",
    "glossary", "research", "designs", "solutions", "decisions", "plans", "test-cases",
    "discover", "frd", "tickets", "issues",
)


def display_time(t: datetime.datetime) -> str:
    hour12 = t.hour % 12 or 12
    return f"{hour12}:{t.minute:02d} {'AM' if t.hour < 12 else 'PM'}"


def slug(raw: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", raw.lower()).strip("-")
    return s or "untitled"


def readable(raw: str) -> str:
    s = re.sub(r"\s+", " ", raw.strip())
    return s or "Untitled"


def iso_filename(t: datetime.datetime) -> str:
    return f"{t:%Y-%m-%d_%H-%M-%S}"


def frontmatter(title: str, date_str: str, kind: str, extra: str = "") -> str:
    return f"---\ndate: {date_str}\ntitle: {title}\ntype: {kind}\n{extra}---\n\n"


def profile_template(kind: str, title: str, date_str: str, time_str: str) -> str:
    profiles = {
        "handoffs": ("handoff", "Agent Handoff", ["Active Goal", "Current State", "Latest User Intent", "Locked Decisions", "Do Not Repeat", "Work Completed", "Relevant Files", "Remaining Work", "Open Questions or Blockers", "Resume Here", "Verification", "Success Criteria", "Completion"]),
        "designs": ("design", "Design", ["Situation and who", "Opportunity", "Success and worth it", "Proposed experience", "Scope and slices", "Key nouns", "Decisions", "Open questions", "Appendix: evidence", "Appendix: original brain spill (private)"]),
        "research": ("research", "Research", ["Workflow links", "Question", "Conclusion", "Key Evidence", "Options & Tradeoffs", "Recommendation & System Impact", "Decision needed from you", "Remaining Uncertainty", "Sources"]),
        "review": ("review", "Review", ["Summary", "Rationale Table", "Remaining Issues", "Per-module Details", "Related Notes"]),
        "reviews": ("review", "Review", ["Summary", "Rationale Table", "Remaining Issues", "Per-module Details", "Related Notes"]),
        "plans": ("plan", "Plan", ["Ticket", "Approach", "Decisions", "Failure", "Security", "Answers the ticket", "Code baseline", "Current behavior", "Data", "Tests", "Interface impact", "Status"]),
        "discover": ("discover", "Discovery", ["Question", "Context", "Findings", "Decisions", "Next Steps"]),
        "frd": ("frd", "Functional Requirements", ["Functional Requirements", "Problem Statement", "Requirements", "Acceptance Criteria"]),
        "tickets": ("tickets", "Tickets", ["Summary", "Scope", "Acceptance Criteria"]),
    }
    kind_name, heading, sections = profiles.get(kind, (kind.rstrip("s"), kind.title(), ["Summary", "Details", "Notes"]))
    if kind_name == "handoff":
        extra = "author: unknown\ncommit: unknown\nbranch: unknown\nrepository: unknown\ntopic: " + title + " - Handoff\ntags: [handoff]\nstatus: scaffold\nlast_updated: " + date_str + "\nlast_updated_by: unknown\n"
        result = frontmatter(title, date_str, kind_name, extra)
    else:
        result = frontmatter(title, date_str, kind_name)
    result += f"# {heading}: {title}\n*{date_str} - {time_str}*\n\n"
    for section in sections:
        if kind == "plans" and section == "Status":
            placeholder = "**Plan status:** draft"
        elif kind == "plans" and section == "Ticket":
            placeholder = "**Ticket:** <!-- #<issue number> -->"
        elif kind == "plans" and section == "Code baseline":
            placeholder = "**Planned at:** <!-- Full commit SHA inspected for this ticket. -->\n\n**In-scope files:** <!-- Comma-separated repository-relative literal paths; no globs. -->"
        elif kind == "plans" and section == "Answers the ticket":
            placeholder = "<!-- Reference each Done when item (acceptance criterion), including edge cases, by number and map it to the change that meets it. Do not copy the issue's narrative. Anything the ticket does not ask for is out. -->"
        elif kind == "plans" and section == "Interface impact":
            placeholder = "- **Interface impact:** <!-- none | new | changed --> — <!-- why -->"
        elif kind == "research" and section == "Workflow links":
            placeholder = "<!-- The ticket (#n) and existing evidence; write 'standalone' when no ticket applies. -->"
        elif kind == "research" and section == "Decision needed from you":
            placeholder = "<!-- One block per architecture decision: the question, its options, a suggestion labeled as a suggestion, then `**Status:** UNDECIDED` until the user records `**Chosen:** <option>`. Leave none when no architecture decision is open. -->"
        elif kind == "designs":
            placeholder = {
                "Situation and who": "<!-- Who has the problem, how it shows up, and today's workaround. -->",
                "Opportunity": "<!-- In 1-2 sentences, what could improve and why; do not prescribe implementation. -->",
                "Success and worth it": "**Success:** <!-- 1-3 observable results with a baseline; label unknown baselines. -->\n\n**Worth it:** <!-- Why the improvement justifies the effort; material feasibility, privacy, or safety concerns only. -->",
                "Proposed experience": "<!-- Explain the starting state, action, visible result and a consequential failure. An optional diagram can clarify branches; the text must stand alone. Link any sketch or prototype and the question it explores. -->",
                "Scope and slices": "**In:** <!-- Included behavior. -->\n\n**Out:** <!-- Deliberate exclusions. -->\n\n<!-- Ordered end-to-end slices for this outcome, each with Must/Should/Could priority and blockers. Mark the first-release line. Independent outcomes belong in separate designs, each with its own index. -->",
                "Key nouns": "<!-- Only terms needed to understand this design; bold each term and define it briefly, including meaningful relationships. Omit if unnecessary. -->",
                "Decisions": "**Investment:** <!-- Invest, explore more, defer, or stop. Only the user decides. -->\n\n**Decided:** <!-- Settled answer, not an unanswered question. Move resolved questions here. -->",
                "Open questions": "**Open:** <!-- Only unresolved questions, ranked by importance x uncertainty. Technical unknowns become Research ticket candidates. Write None if settled; keep this last in the main document. -->",
                "Appendix: evidence": "<!-- Sources, code references, and investigation details. Mark claims certain, supposed, or unknown; distinguish user reports from verified facts. Record task feedback when available; otherwise say not tested. -->",
                "Appendix: original brain spill (private)": "<!-- The user's original words, including deferred ideas; never published. -->",
            }[section]
        else:
            placeholder = "<!-- Record only verified information, decisions, or clearly labeled placeholders. -->"
        result += f"## {section}\n\n{placeholder}\n\n"
    return result


def grill_template(title: str, date_str: str, time_str: str) -> str:
    return frontmatter(title, date_str, "grill") + f"# Grill Session: {title}\n*{date_str} - {time_str}*\n\n## Opening Orientation\n\n<!-- State the terminal-first goal, current context, and one question to answer. -->\n\n## Q&A Transcript\n\n<!-- Record one question and answer exchange at a time; do not invent answers. -->\n\n## Summary\n\n<!-- Terminal-first transcript summary; no invented answers. -->\n\n### Open Questions\n\n- <!-- Ask one question at a time. -->\n\n### Terms Challenged\n\n| Term | Issue | Resolution |\n|---|---|---|\n\n### Decisions Made\n\n- <!-- Add only decisions reached in this session. -->\n\n### Follow-ups\n\n- <!-- Add a next step only when it is grounded in the transcript. -->\n"




def adr_template(title: str, date_str: str, time_str: str) -> str:
    return frontmatter(title, date_str, "adr", "status: proposed\n") + f"# {title}\n*{date_str} - {time_str}*\n\n## Context\n\n<!-- Problem and forces. -->\n\n## Decision\n\n<!-- State the decision, or leave this as proposed. -->\n\n## Consequences\n\n<!-- Record positive, negative, and neutral consequences. -->\n"


def glossary_template(title: str, date_str: str, time_str: str) -> str:
    return frontmatter(title, date_str, "glossary") + f"# Glossary: {title}\n*{date_str} - {time_str}*\n\n**{title}**: <!-- Definition. -->\n\n_Avoid_: <!-- Terms or interpretations to avoid. -->\n\nRelationships: <!-- Related terms and distinctions. -->\n\nFlagged ambiguities: <!-- Unresolved meaning or usage questions. -->\n\nExample dialogue: <!-- Short truthful usage example. -->\n"


def generic_template(kind: str, title: str, date_str: str, time_str: str) -> str:
    return profile_template(kind, title, date_str, time_str)


def template(art_type: str, title: str, date_str: str, time_str: str, iso_date=None) -> str:
    if art_type == "grill":
        return grill_template(title, date_str, time_str)
    if art_type == "adr":
        return adr_template(title, date_str, time_str)
    if art_type == "glossary":
        return glossary_template(title, date_str, time_str)
    return generic_template(art_type, title, date_str, time_str)


def git_output(*args: str, cwd: pathlib.Path | None = None) -> str:
    try:
        return subprocess.check_output(["git", *args], cwd=cwd, stderr=subprocess.DEVNULL, text=True).strip()
    except (subprocess.CalledProcessError, FileNotFoundError):
        return ""


def context_route(root: pathlib.Path) -> tuple[pathlib.Path, bool]:
    """Return the artifact root and whether explicit containment is required."""
    result = subprocess.run(
        ["git", "config", "--local", "--null", "--get-all", "agent.contextRoot"],
        cwd=root, capture_output=True, text=True,
    )
    local = root / "context"
    if result.returncode == 1 and not result.stderr:
        return local, False
    if result.returncode != 0:
        raise SystemExit(f"Error: could not read agent.contextRoot: {result.stderr.strip()}")
    values = result.stdout.removesuffix("\0").split("\0")
    if len(values) == 1:
        try:
            target = configured_context(root.resolve(), values[0])
            if target is not None:
                return target, True
        except (OSError, RuntimeError):
            pass
    raise SystemExit(
        f"Error: invalid agent.contextRoot ({', '.join(repr(value) for value in values)}). "
        'Use git config --local --replace-all agent.contextRoot local for a context/ folder inside the worktree, '
        'or git config --local --replace-all agent.contextRoot "/absolute/path/to/context-checkout" '
        'for a separate Git checkout.'
    )


def configured_context(root: pathlib.Path, value: str) -> pathlib.Path | None:
    if value == "local":
        target = (root / "context").resolve()
        if root in target.parents and (not target.exists() or target.is_dir()):
            return target
    elif pathlib.Path(value).is_absolute():
        checkout = pathlib.Path(value).resolve(strict=True)
        if checkout != root and checkout.is_dir():
            top = git_output("rev-parse", "--show-toplevel", cwd=checkout)
            if top and checkout == pathlib.Path(top).resolve():
                return checkout
    return None


def contained_path(path: pathlib.Path, root: pathlib.Path) -> pathlib.Path:
    resolved = path.resolve()
    if not resolved.is_relative_to(root):
        raise SystemExit(f"Error: {path} points outside {root}. Use a path inside the validated checkout.")
    return resolved


def recall(context: pathlib.Path, requested: str, configured: bool) -> None:
    folder = context / "handoffs"
    if configured:
        folder = contained_path(folder, context)
    if not requested:
        paths = sorted(folder.glob("*.md"), reverse=True)
        for path in [p for p in paths if not p.is_symlink() and p.is_file()][:5]:
            print(path)
        return
    path = pathlib.Path(requested).expanduser()
    if configured:
        if path.parts[:2] == ("context", "handoffs"):
            path = context.joinpath(*path.parts[1:])
        elif path.parts[:1] == ("handoffs",):
            path = context / path
        elif not path.is_absolute():
            path = folder / path
        path = contained_path(path, folder)
    if not path.is_file():
        raise SystemExit(f"Error: handoff not found: {path}")
    print(path.absolute())


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    operation = parser.add_mutually_exclusive_group(required=True)
    operation.add_argument("--type", choices=TYPES, dest="art_type")
    operation.add_argument("--recall", nargs="?", const="", metavar="HANDOFF", help="List recent handoffs or resolve one path without writing.")
    parser.add_argument("--topic", nargs="*", dest="topic_flag", help="Topic for the generated file")
    parser.add_argument("topic", nargs="*", help="Topic for the generated file")
    parser.add_argument("--split", action="store_true", help="Start a multi-file technical plan with an index")
    args = parser.parse_args()
    if args.split and args.art_type != "plans":
        parser.error("--split requires --type plans")
    return args


def write_plan(base: pathlib.Path, split: bool, body: str) -> None:
    flat = base.with_suffix(".md")
    index = base / "00-index.md"
    if any(p.is_symlink() for p in (base.parent, base, flat, index)):
        sys.exit(f"Error: unsafe plan path: {base}")
    if flat.exists() and base.exists():
        sys.exit(f"Error: both plan layouts exist for {base}")
    if flat.exists() and (split or not flat.is_file()):
        sys.exit(f"Error: inspect the existing plan before splitting: {flat}")
    if base.exists() and not index.is_file():
        sys.exit(f"Error: expected a plan index at {index}")
    target = index if split or base.exists() else flat
    if target.exists():
        print(f"Already exists: {target}")
        return
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open("x", encoding="utf-8") as handle:
        handle.write(body)
    print(f"Created: {target}")


def bundle_files(kind: str, title: str, date_str: str, time_str: str) -> dict[str, str]:
    if kind == "designs":
        index = profile_template("designs", title, date_str, time_str)
        return {
            "00-index.md": index,
        }
    ticket_name = f"001-{slug(title)}.md"
    return {
        ticket_name: (
            f"# {title}\n\n"
            "<!-- Who is affected, what happens today and why does it matter? Describe the change in plain language. -->\n\n"
            "<!-- For one outcome, use a sentence instead of the checklist. -->\n"
            "## Done when\n\n"
            "- [ ] <!-- One observable result. Include failure, access and accessibility where relevant. -->\n"
        ),
    }


def main() -> None:
    args = parse_args()
    git_root = git_output("rev-parse", "--show-toplevel")
    if not git_root and args.recall is None:
        sys.exit("Error: artifact creation requires a Git worktree.")
    root = pathlib.Path(git_root) if git_root else pathlib.Path.cwd()
    uses_context_route = args.recall is not None or args.art_type in ("plans", "handoffs")
    context, configured = context_route(root) if git_root and uses_context_route else (root / "context", False)
    if args.recall is not None:
        recall(context, args.recall, configured)
        return
    raw_topic = " ".join(args.topic_flag or args.topic).strip() or "untitled"
    title = readable(raw_topic)
    now = datetime.datetime.now()
    date_str, time_str = f"{now:%Y-%m-%d}", display_time(now)
    if args.art_type == "glossary":
        folder = context / "glossary"
        filepath = folder / "glossary.md"
        folder.mkdir(parents=True, exist_ok=True)
        term = f"**{title}**: <!-- Definition. -->\n"
        if filepath.exists():
            existing = filepath.read_text(encoding="utf-8")
            if term not in existing:
                with filepath.open("a", encoding="utf-8") as handle:
                    handle.write("\n" + term)
                print(f"Appended to: {filepath}")
            else:
                print(f"Already present: {filepath}")
        else:
            filepath.write_text(glossary_template(title, date_str, time_str), encoding="utf-8")
            print(f"Created: {filepath}")
        return
    if args.art_type == "plans":
        base = context / "plans" / slug(raw_topic)
        if configured:
            contained_path(base, context)
        write_plan(base, args.split, profile_template("plans", title, date_str, time_str))
        return
    if args.art_type in ("issues", "designs"):
        folder = context / args.art_type / slug(raw_topic)
        files = bundle_files(args.art_type, title, date_str, time_str)
        if folder.exists():
            print(f"Already exists: {folder}")
            for name in files:
                print(f"Existing: {folder / name}")
            return
        folder.mkdir(parents=True, exist_ok=False)
        for name, content in files.items():
            (folder / name).write_text(content, encoding="utf-8")
            print(f"Created: {folder / name}")
        return
    folder = context / args.art_type
    filepath = folder / f"{iso_filename(now)}_{slug(raw_topic)}{'.md'}"
    if configured:
        filepath = contained_path(filepath, context)
    filepath.parent.mkdir(parents=True, exist_ok=True)
    if filepath.exists():
        print(f"Already exists: {filepath}")
        return
    filepath.write_text(template(args.art_type, title, date_str, time_str), encoding="utf-8")
    print(f"Created: {filepath}")


if __name__ == "__main__":
    main()
