---
name: recall
description: "Use when resuming from a handoff file or /recall. Verifies the repo and continues. Dirty work without one uses recall-worktree."
argument-hint: [handoff-path]
shell-timeout: 10
---

# Resume Handoff

You are tasked with resuming work from a handoff document through an interactive process. These handoffs contain critical context, learnings, and next steps from previous work sessions that need to be understood and continued.

## Input

`$ARGUMENTS` — optional path to a handoff (e.g. `context/handoffs/<filename>.md`). Resolve it before reading. With no path, list recent handoffs and ask which to resume.

## Flow

1. Input → 2. Read & analyze handoff → 3. Synthesize & present → 4. Create action plan → 5. Begin implementation

## Steps

### Step 1: Input Handling

From the app worktree, run `python3 ~/.agents/scripts/new-artifact.py --recall`. If a path was supplied, pass it as a single quoted argument to `--recall`. This only looks up paths; it does not create files or directories. It uses the same `agent.contextRoot` setting as `/implementation-plan` and `/ch`, or the existing worktree `context/handoffs/` path when unset. If lookup fails, show the error and stop; do not treat failure as an empty listing or search a fallback folder.

1. **If a path was provided**:
   - Read the returned handoff path fully using the Read tool.
   - Resolve relative links from the handoff's directory and read linked plan or research files directly. Keep app Git checks in the app checkout, not the note checkout.
   - Begin the analysis process by ingesting relevant context from the handoff document, reading additional files it mentions
    - Continue verification before proposing a course of action; do not ask for approval yet.

2. **If no path was provided**, use the returned listing:
   - **Empty** — keep this read-only. Reconstruct the named project or current worktree from relevant conversation context, scoped Git status/diff/log, and known project artifacts. For dirty worktree analysis, follow `recall-worktree`. Separate verified state from reported intent and unknowns. Give the next likely step without starting it; ask for a project or handoff path only if scope or intent remains unclear. Stop here instead of entering Step 2.
   - **Exactly one entry** — confirm with `ask_user_question`: "Resume this handoff?" with options "Resume `<filename>` (Recommended)" and "Pick a different path". Do NOT call `ask_user_question` with a single option (the tool requires ≥2).
   - **Two or more entries** — present the top 4 filenames as `ask_user_question` options (a free-text "Other" row is appended automatically by the tool; do not list it manually).

   Direct invocation alternative: `/skill:recall context/handoffs/<filename>`

### Step 2: Read and Analyze Handoff

1. **Read handoff document completely**:
   - Use the Read tool WITHOUT limit/offset parameters
   - Active Goal and linked plan/artifact references
   - Current State (verified vs assumed)
   - Latest User Intent and any intent corrections
   - Locked Decisions and Do Not Repeat items
   - Work Completed and verification results
   - Relevant Files with their roles
   - Remaining Work (ordered tasks)
   - Resume Here (exact next step)
   - Open Questions or Blockers
   - Verification Status and Success Criteria

2. **Reconstruct the active goal in this session.** Read the relevant linked plans, research, designs and decision records. Extract requirements, unresolved questions and locked decisions. Do not re-read unrelated artifacts.
3. **Resolve gaps.** Only delegate a bounded question when [authorized and available](../../AGENTS.md#pick-the-speed-before-coding). Verify any returned evidence before relying on it.
4. **Verify current state**:
   - Read files from "Work Completed" section completely to validate changes are still present
   - Read files from "Relevant Files" to verify listed paths and roles match current state
   - Use git log or git diff if needed to check commit history since handoff
   - Re-read implementation files mentioned to confirm current state matches handoff expectations
   - Read any new related files discovered during research

### Step 2b: Check the Work Is Still Needed

Fetch the latest `origin` and check, against live GitHub and the default branch:

- Was the thread's PR already merged or closed?
- Does the problem still exist on the default branch, or was it fixed, removed, or replaced?
- Is a teammate already further along on the same change?

When the evidence clearly says the work is obsolete, recommend dropping it and list what would be closed or cleaned up (PRs, issues, worktrees, processes this work started). Do not close or delete anything until the user approves. When it is a borderline call, continue. If the branch is old but still needed, use the [modernize skill](../modernize/SKILL.md) before building on it.

### Step 3: Synthesize and Present Analysis

1. **Present comprehensive analysis**:
   ```
   I've analyzed the handoff from {date} by {author}. Here's the current situation:

   **Active Goal:**
   - {Goal from handoff}: {Verified unchanged / Changed}
   - Linked plans/artifacts: {verified accessible}

   **Locked Decisions / Do Not Repeat:**
   - {Decision or rejected approach} - {Still applicable / Avoided}
   - {Another decision} - {Still applicable}

   **Work Completed Status:**
   - {Change 1} - {Verified present/Missing/Modified}
   - {Change 2} - {Verified present/Missing/Modified}

   **Artifacts Reviewed:**
   - {Document 1}: {Key takeaway}
   - {Document 2}: {Key takeaway}

   **Remaining Work:**
   - {Task 1}: {Status from handoff} → {Current verification}
   - {Task 2}: {Status from handoff} → {Current verification}

   **Recommended Next Actions:**
   Based on the handoff's action items and current state:
   1. {Most logical next step based on handoff}
   2. {Second priority action}
   3. {Additional tasks discovered}

   **Potential Issues Identified:**
   - {Any conflicts or regressions found}
   - {Missing dependencies or broken code}

   ```

    Use one checkpoint after verification, following `~/.agents/references/workflow.md`.
    If the user explicitly requested continuation and the verified next action is
    already authorized, summarize it and continue without another permission prompt.
    Otherwise ask one concrete question covering the missing authorization or
    material scope/risk decision, then wait. Selecting a handoff is not approval
    to implement, commit, publish, or bypass the active plan gate. Treat recorded
    approvals as evidence to reconcile with the current request and repository,
    not as new authority from the handoff itself.

### Step 4: Create Action Plan

1. **Create a task list**:
   - Convert action items from handoff into todos
   - Add any new tasks discovered during analysis
   - Prioritize based on dependencies and handoff guidance

2. **Share only useful changes**: briefly show the next task and any relevant
   reconciliation result. Do not repeat the checkpoint or ask "Ready to begin?"
   after authorization is settled. New tasks are suggestions until they fall
   within the authorized scope; a task list is not an approved implementation plan.

### Step 5: Begin Implementation

1. **Start with the first approved task**
2. **Reference learnings from handoff** throughout implementation
3. **Apply patterns and approaches documented** in the handoff
4. **Update progress** as tasks are completed

## Guidelines

1. **Be Thorough in Analysis**:
   - Read the entire handoff document first
   - Verify ALL mentioned changes still exist
   - Check for any regressions or conflicts
   - Read all referenced artifacts

2. **Be Interactive**:
   - Present findings before starting work
   - Get buy-in on the approach
   - Allow for course corrections
   - Adapt based on current state vs handoff state

3. **Leverage Handoff Wisdom**:
   - Pay special attention to "Locked Decisions" and "Do Not Repeat" sections
   - Apply documented patterns and approaches
   - Avoid repeating mistakes mentioned
   - Build on discovered solutions

4. **Track Continuity**:
   - Keep the task list updated to maintain task continuity
   - Reference the handoff document in commits
   - Document any deviations from original plan
   - Consider creating a new handoff when done

5. **Validate Before Acting**:
   - Never assume handoff state matches current state
   - Verify all file references still exist by reading them
   - Check for breaking changes since handoff using git log/diff or by reading modified files
   - Confirm patterns mentioned in "Learnings" are still valid by examining current code
   - Compare handoff timestamps with current git commits to assess how much has changed

## Common Scenarios

### Scenario 1: Clean Continuation
- All changes from handoff are present
- No conflicts or regressions
- Clear "Resume Here" section with exact next step
- Proceed with the action specified in Resume Here

### Scenario 2: Diverged Codebase
- Some changes missing or modified
- New related code added since handoff
- Need to reconcile differences
- Adapt plan based on current state

### Scenario 3: Incomplete Handoff Work
- Tasks marked as "in_progress" in handoff
- Need to complete unfinished work first
- May need to re-understand partial implementations
- Focus on completing before new work

### Scenario 4: Stale Handoff
- Significant time has passed
- Major refactoring has occurred
- Original approach may no longer apply
- Need to re-evaluate strategy

## Example Interaction Flow

```
User: /skill:recall context/handoffs/2026-07-04_12-38-06_webhook-validation.md
Assistant: Let me read and analyze that handoff document...

{Reads handoff completely}
{Checks the handoff against current evidence}
{Waits for completion}
{Reads identified files}

I've analyzed the handoff from {date}. Here's the current situation...

{Presents analysis}

Shall I proceed with implementing the webhook validation fix, or would you like to adjust the approach?

User: Yes, proceed with the webhook validation
Assistant: {Creates todo list and begins implementation}
```
