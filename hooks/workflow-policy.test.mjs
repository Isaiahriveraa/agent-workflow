import assert from 'node:assert/strict';
import test from 'node:test';
import policy from './workflow-policy.cjs';

const { evaluate } = policy;

test('warns before consequential commands without treating git status as consequential', () => {
  const before = command => evaluate({ phase: 'before', command }, {});
  for (const command of ['git commit -m hi', 'git push', 'git worktree add ../new', 'gh pr create', 'rm -rf tmp']) {
    assert.match(before(command)[0], /approval/);
  }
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
