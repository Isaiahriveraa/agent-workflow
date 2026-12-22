import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('direction approval stops before delivery', () => {
  const plan = read('skills/plan/SKILL.md');
  assert.match(plan, /direction only/i);
  assert.doesNotMatch(plan, /plan-lint\.py|approval means build/i);
});

test('direct requests and older routes respect the same issue gates', () => {
  const authority = read('AGENTS.md');
  assert.match(authority, /every maintained project change/i);
  assert.match(authority, /personal projects/i);
  assert.match(authority, /shared projects/i);
  for (const file of ['skills/implement/SKILL.md', 'skills/implementation-plan/SKILL.md', 'skills/tackle/SKILL.md']) {
    assert.match(read(file), /issues\/SKILL\.md/, file);
  }
  assert.match(read('skills/issues/SKILL.md'), /pause before implementation/i);
  assert.match(read('skills/ship/SKILL.md'), /verified merge/i);
  for (const file of ['README.md', 'references/workflow.md', 'skills/design/SKILL.md', 'skills/to-issues/SKILL.md']) {
    assert.doesNotMatch(read(file), /mandatory (?:Mermaid )?flowchart|do not (?:need|require) a GitHub issue/i, file);
  }
});

test('Full work uses the technical skill', () => {
  for (const path of ['AGENTS.md', 'references/workflow.md', 'skills/implement/SKILL.md', 'skills/skill-index/SKILL.md']) {
    assert.match(read(path), /implementation-plan/, path);
  }
  const technical = read('skills/implementation-plan/SKILL.md');
  assert.match(technical, /plan-lint\.py/);
  assert.match(technical, /worktree recommendation/i);
  assert.doesNotMatch(read('skills/implement/SKILL.md'), /\/skill:plan\b/);
});
