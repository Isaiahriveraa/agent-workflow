import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import policy from './workflow-policy.cjs';

test('before-command adapters block raw deletion rather than just displaying reminders', async () => {
  const { default: register } = await import('../adapters/pi/workflow-hooks.ts');
  const { WorkflowHooks } = await import('../adapters/opencode/workflow-hooks.js');
  const events = {};
  register({ on: (name, handler) => { events[name] = handler; }, sendMessage() {} });
  const hooks = await WorkflowHooks({ client: { tui: { showToast: async () => {} } } });
  const pi = command => events.tool_call({ toolName: 'bash', input: { command } }, { hasUI: false });
  const open = command => hooks['tool.execute.before']({ tool: 'bash' }, { args: { command } });
  assert.equal(pi('git worktree list'), undefined);
  await open('git worktree list');
  for (const command of ['git worktree remove ../task', 'git branch -D task']) {
    assert.equal(pi(command)?.block, true);
    await assert.rejects(open(command), /cleanup-worktree/);
    const result = spawnSync(process.execPath, [fileURLToPath(new URL('../adapters/claude-code/workflow-hooks.cjs', import.meta.url))], {
      input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command } }), encoding: 'utf8',
    });
    assert.equal(JSON.parse(result.stdout).hookSpecificOutput.permissionDecision, 'deny');
  }
});

test('Pi and OpenCode deny direct issue publishing with the same feedback as Claude Code', async () => {
  const { default: register } = await import('../adapters/pi/workflow-hooks.ts');
  const { WorkflowHooks } = await import('../adapters/opencode/workflow-hooks.js');
  const events = {};
  register({ on: (name, handler) => { events[name] = handler; }, sendMessage() {} });
  const hooks = await WorkflowHooks({ client: { tui: { showToast: async () => {} } } });
  const pi = command => events.tool_call({ toolName: 'bash', input: { command } }, { hasUI: false });
  const open = command => hooks['tool.execute.before']({ tool: 'bash' }, { args: { command } });
  for (const command of ['gh issue create --title Test --body draft', 'gh issue edit 53 --body-file draft.md']) {
    const result = spawnSync(process.execPath, [fileURLToPath(new URL('../adapters/claude-code/workflow-hooks.cjs', import.meta.url))], {
      input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command } }), encoding: 'utf8',
    });
    const denial = JSON.parse(result.stdout).hookSpecificOutput;
    assert.equal(denial.permissionDecision, 'deny');
    assert.match(denial.permissionDecisionReason, /publish-issue\.cjs/);
    assert.deepEqual(pi(command), { block: true, reason: denial.permissionDecisionReason });
    await assert.rejects(open(command), { message: denial.permissionDecisionReason });
  }
  for (const command of ['gh issue view 53', 'gh issue edit 53 --add-label bug']) {
    assert.equal(pi(command), undefined);
    await open(command);
  }
});

const { evaluate } = policy;

test('warns before consequential commands without treating git status as consequential', () => {
  const before = command => evaluate({ phase: 'before', command }, {});
  for (const command of ['git commit -m hi', 'git push', 'git worktree add ../new', 'gh pr create', 'rm -rf tmp']) {
    const reminder = before(command)[0];
    assert.match(reminder, /direction only/i);
    assert.match(reminder, /technical plan approval authorizes implementation only/i);
    assert.match(reminder, /explicit approval for this action and scope/i);
  }
  for (const command of ['git worktree add ../new', 'git -C "my repo" worktree add ../review']) {
    const message = before(command).join(' ');
    assert.match(message, /approval/);
    assert.match(message, /new-worktree\.sh/);
    assert.match(message, /iuga-worktree\.sh/);
  }
  assert.deepEqual(before('git worktree list'), []);
  assert.deepEqual(before('git status'), []);
});

test('nudges design and verification once and adds a separate behavioral test audit', () => {
  const state = {};
  const edit = (phase, path) => evaluate({ phase, path }, state);
  assert.match(edit('before', 'src/util.js')[0], /codebase-design/);
  assert.deepEqual(edit('before', 'src/app.js'), []);
  assert.match(edit('after', 'src/util.js')[0], /checks actually ran/);
  assert.deepEqual(edit('after', 'src/app.js'), []);
  assert.match(edit('after', 'src/app.test.js')[0], /plausible regression/);
  assert.deepEqual(edit('after', 'tests/other.js'), []);
});

test('reminds once to update Pi after a shared agent changes', () => {
  const state = { changed: true };
  const hub = new URL('../', import.meta.url).pathname;
  const after = path => evaluate({ phase: 'after', cwd: hub, path }, state).filter(message => /install-agents\.mjs/.test(message));
  assert.deepEqual(after('references/workflow.md'), []);
  assert.deepEqual(after('/tmp/agents/fixer.md'), [], 'other repositories are unaffected');
  assert.equal(after('agents/new-agent.md').length, 1);
  assert.deepEqual(after(`${hub}agents/fixer.md`), []);
  assert.equal(evaluate({ phase: 'after', cwd: hub, path: 'adapters/pi/agent-models.json' }, { changed: true }).length, 1);
});

test('reminds to sync tracking after pull request commands only', () => {
  const synced = command => evaluate({ phase: 'before', command }, {}).some(message => /sync-tracking\.cjs/.test(message));
  for (const command of ['gh pr create --draft', 'gh pr ready 7', 'gh pr merge 7', 'gh stack submit --auto']) assert.equal(synced(command), true, command);
  for (const command of ['gh pr view 7', 'gh stack view', 'git push']) assert.equal(synced(command), false, command);
});
