const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { test } = require('node:test');

const title = 'Continue Claude Code work in a fresh Herdr pane at 60% context';
const original = 'Opt-in 60% context trigger at a safe turn boundary, persisted handoff, fresh Herdr pane in the same worktree, and recall/continue. Preserve the old pane until takeover is verified; test with auto-close disabled first.';
const corrected = '## Why\n\nLong Claude Code sessions in Herdr currently need a manual handoff.\n\n## What changes\n\nMake handoffs opt-in and automatic.\n\n## Done when\n\n- [ ] At 60%, a fresh session recalls the handoff in the same worktree.';

function preview(body) {
  return spawnSync(process.execPath, [path.join(__dirname, 'publish-issue.cjs'), 'example/project', '53', title, '-'], { input: body, encoding: 'utf8' });
}

test('issue preview rejects the original #53 draft and accepts its structured rewrite', () => {
  const rejected = preview(original);
  assert.equal(rejected.status, 1);
  assert.match(rejected.stderr, /Nothing published.*Missing ## Why/);
  const accepted = preview(corrected);
  assert.equal(accepted.status, 0, accepted.stderr);
  assert.ok(accepted.stdout.includes(corrected));
});

test('PR draft check rejects incomplete or misordered hierarchy without publishing', () => {
  const check = body => spawnSync(process.execPath, [path.join(__dirname, 'github-draft.cjs'), 'check', 'pr', title, '-'], { input: body, encoding: 'utf8' });
  const summary = '## Summary\n\nAdd checked session handoffs.';
  const changes = '## Changes\n\n- Preserve the original pane.';
  const verification = '## Verification\n\n- **Not run:** Live pane takeover needs Herdr.';
  const draft = (...blocks) => blocks.join('\n\n');
  assert.equal(check(draft(summary, changes, verification)).status, 0);
  assert.match(check(draft(summary, changes)).stderr, /Missing ## Verification/);
  assert.match(check(draft(summary, '## Changes', verification)).stderr, /Fill in ## Changes/);
  assert.match(check(draft(changes, summary, verification)).stderr, /Put sections in this order/);
  assert.match(check(draft(summary, changes, '## Verification\n\n<!-- Required: add evidence -->')).stderr, /leftover template prompts/);
});

test('Claude Bash hook blocks issue writes and leaves reads, label edits and the helper alone', () => {
  const check = command => {
    const result = spawnSync(process.execPath, [path.join(__dirname, '../adapters/claude-code/workflow-hooks.cjs')], {
      input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', session_id: 'issue-publishing-test', tool_input: { command } }),
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, '');
    return result.stdout;
  };
  for (const command of ['gh issue create --title Test --body draft', 'command /usr/bin/gh issue edit 53 --body-file=draft.md', 'gh issue edit 53 -t New']) {
    const decision = JSON.parse(check(command)).hookSpecificOutput;
    assert.equal(decision.permissionDecision, 'deny');
    assert.match(decision.permissionDecisionReason, /publish-issue\.cjs/);
  }
  for (const command of ['gh issue view 53', 'gh issue edit 53 --add-label bug', 'node ~/.agents/scripts/publish-issue.cjs example/project 53 Title draft.md', "echo 'gh issue create'"]) {
    assert.equal(check(command), '');
  }
});
