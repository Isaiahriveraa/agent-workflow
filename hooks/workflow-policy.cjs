const { realpathSync } = require('node:fs');
const { basename, dirname, join, resolve } = require('node:path');
const { feedback } = require('../scripts/agent-check.cjs');

const FIRST_WRITE = 'Workflow: Match Quick, Small, or Full to the task. For a shared contract, schema, or ownership change, name callers and guarantees, look for reuse, and consult references/software-design.md. Use codebase-design for a real boundary decision; for shared UI, reuse components and semantic tokens.';
const TEST_REFACTOR = 'Workflow: Before finishing, audit changed tests using references/test-cleanup.md. Name the behavior and plausible regression each test catches, compare nearby coverage, and prefer extending an existing test. Keep uncertain coverage; do not remove tests without scoped authorization.';
const VERIFY = 'Workflow: Run node ~/.agents/scripts/agent-check.cjs changed alongside project checks. At wrap-up, report what checks actually ran and what remains uncertain. For shared changes, say whether verification exercised the interface callers use.';

const PI_AGENTS = 'Workflow: Pi uses its own copies of the shared agents. Set the model and thinking level in ~/.agents/adapters/pi/agent-models.json, then run node ~/.agents/adapters/pi/install-agents.mjs. Confirm with --check.';

const SYNC = 'Workflow: After this succeeds, run node ~/.agents/scripts/sync-tracking.cjs <pr> for each affected pull request. Add --apply on personal projects; on shared projects show the preview and ask first.';

function changesPullRequest(command) {
  return /(?:^|[\s;&|])gh\s+(?:pr\s+(?:create|ready|merge)|stack\s+submit)(?=$|[\s;&|])/.test(command);
}

function sharedAgent(cwd, path) {
  const file = resolve(cwd, path);
  const hub = join(__dirname, '..');
  if (file.endsWith('agent-models.json')) return file === join(hub, 'adapters', 'pi', 'agent-models.json');
  if (!file.endsWith('.md')) return false;
  try {
    return realpathSync(dirname(file)) === realpathSync(join(hub, 'agents'));
  } catch {
    return false;
  }
}

function consequential(command) {
  return /(?:^|[\s;&|])(?:git\s+(?:commit|push|switch|checkout|reset\s+--hard|clean\s+-[^\s]*f|worktree\s+(?:add|move|remove))|gh\s+(?:pr\s+(?:create|merge)|release\s+create)|rm\s+[^\n;&|]*-[^\s]*r[^\s;&|]*)(?=$|[\s;&|])/.test(command ?? '');
}

function evaluate(event, state) {
  if (event.phase === 'before' && event.command) {
    const sync = changesPullRequest(event.command) ? [SYNC] : [];
    const adding = /(?:^|[\s;&|])git\s+(?:-C\s+(?:"[^"]*"|'[^']*'|\S+)\s+)?worktree\s+add(?:\s|$)/.test(event.command);
    if (adding || consequential(event.command)) {
      const approval = 'Workflow: Confirm explicit approval for this action and scope. Overview approval settles direction only. Technical plan approval authorizes implementation only, not commit, push, or publication.';
      return [adding ? `${approval} Check registered worktrees first. Use ~/.agents/scripts/new-worktree.sh or iuga-worktree.sh for the IUGA web app instead of raw git worktree add.` : approval, ...sync];
    }
    if (sync.length) return sync;
  }
  if (!event.path) return [];
  if (event.phase === 'before' && !state.started) {
    state.started = true;
    return [FIRST_WRITE];
  }
  if (event.phase !== 'after') return [];
  const reminders = [];
  if (!state.changed) {
    state.changed = true;
    reminders.push(VERIFY);
  }
  if (!state.tests && (/(?:^|[\\/])(?:__tests__|tests?)(?:[\\/]|$)/i.test(event.path) || /(?:\.(?:test|spec)\.|^test_|_test\.|_spec\.)/i.test(basename(event.path)))) {
    state.tests = true;
    reminders.push(TEST_REFACTOR);
  }
  if (!state.piAgents && sharedAgent(event.cwd ?? process.cwd(), event.path)) {
    state.piAgents = true;
    reminders.push(PI_AGENTS);
  }
  reminders.push(...feedback(event.cwd ?? process.cwd(), event.path));
  return reminders;
}

const { cleanupDenial, decide } = require('./guard-destructive-bash.cjs');

// Reuse the Bash guard's command parsing. This is a workflow rail, not a shell sandbox.
const issuePublishingRules = [{
  name: 'direct issue publication',
  test(words) {
    let start = 0;
    while (/^(?:env$|command$|[\w]+=[\s\S]*)/.test(words[start] ?? '')) start++;
    const [bin, noun, action, ...args] = words.slice(start);
    return bin?.split('/').pop() === 'gh' && noun === 'issue' && (action === 'create' ||
      (action === 'edit' && args.some(arg => /^(?:--(?:title|body(?:-file)?)(?:=|$)|-[tFb])/.test(arg))));
  },
}];

function bashDenial(command) {
  const cleanup = cleanupDenial(command);
  if (cleanup) return cleanup;
  if (decide({ tool_name: 'Bash', tool_input: { command } }, issuePublishingRules)) {
    return 'Direct GitHub issue publication is blocked. Read ~/.agents/skills/issues/SKILL.md and ~/.agents/skills/writing/SKILL.md, then preview with node ~/.agents/scripts/publish-issue.cjs <owner/repo> <new|issue-number> <title> <body-file|->. Add --publish before the repo only when authorized.';
  }
}

module.exports = { evaluate, bashDenial };
