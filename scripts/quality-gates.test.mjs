import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const skill = (name, file = 'SKILL.md') =>
  readFileSync(new URL(`../skills/${name}/${file}`, import.meta.url), 'utf8');

test('implementation verifies the cleaned diff before handing it to review', () => {
  const finish = skill('implement').split('## Finish')[1];
  assert.match(finish, /code-judgment[\s\S]*typecheck[\s\S]*code-review/);
  assert.doesNotMatch(skill('implement'), /TDD.*every production-code change/i);
  assert.match(skill('orchestration'), /implement\/SKILL.md#finish/);
});

test('the advisory gate does not stage, reset, force delegation or trust stale markers', () => {
  const gate = skill('commit-review', 'references/review-gate.md');
  assert.doesNotMatch(gate, /git (?:add|reset|restore)|--runner subagents|code-review\.marker/);
  assert.doesNotMatch(skill('commit-review', 'references/proposal.md'), /marker matched/);
  // Plain git diff can write refreshed stat data to the index.
  assert.match(gate, /git -c diff\.autoRefreshIndex=false diff --cached/);
  assert.match(gate, /git -c diff\.autoRefreshIndex=false diff --no-ext-diff/);
  for (const input of ['baseline', 'staged', 'unstaged', 'untracked', 'review type']) {
    assert.ok(gate.includes(input), `review reuse must account for ${input}`);
  }
  assert.match(gate, /unknown/i);
  assert.match(gate, /skip/i);
  assert.match(gate, /findings.only/i);
});

test('review authority is separate from grouping, push and publication', () => {
  assert.match(skill('code-review'), /self-review, not independent/);
  assert.match(skill('commit-review'), /stop before staging/i);
  assert.match(skill('pr'), /push and PR creation require separate authorization/i);
  assert.doesNotMatch(skill('pr'), /approval to publish comes from invoking|Review can be skipped only/);
});
