import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('direction approval stops before delivery', () => {
  const plan = read('skills/plan/SKILL.md');
  assert.match(plan, /direction only/i);
  assert.doesNotMatch(plan, /plan-lint\.py|approval means build/i);
});

test('Full work and taken delivery issues use the technical skill', () => {
  for (const path of ['AGENTS.md', 'references/workflow.md', 'skills/implement/SKILL.md', 'skills/skill-index/SKILL.md']) {
    assert.match(read(path), /implementation-plan/, path);
  }
  const technical = read('skills/implementation-plan/SKILL.md');
  assert.match(technical, /plan-lint\.py/);
  assert.match(technical, /worktree recommendation/i);
  assert.doesNotMatch(read('skills/implement/SKILL.md'), /\/skill:plan\b/);
});
