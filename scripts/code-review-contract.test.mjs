import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import test from 'node:test';

const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('review accepts evidenced comprehension findings without inventing behavioral failures', () => {
  const skill = read('skills/code-review/SKILL.md');
  const reviewer = read('agents/reviewer-design.md');
  const adjudicator = read('agents/adjudicator.md');
  const process = read('skills/code-review/references/review-process.md');
  const reporting = read('skills/code-review/references/reporting.md');
  assert.match(skill, /Behavioral findings.*execution trace/);
  assert.match(skill, /Design findings.*before\/after/);
  assert.doesNotMatch(skill, /Omit naming, formatting/);
  assert.match(reviewer, /Kind: DESIGN \| BEHAVIORAL/);
  assert.match(adjudicator, /For DESIGN findings/);
  assert.match(process, /Design-only findings.*Suggestion/);
  assert.match(reporting, /before\/after.*instead of.*trigger/i);
});

test('one editor applies only accepted cleanup and keeps approval boundaries', () => {
  const revision = read('skills/code-review/references/complexity-revision.md');
  const editor = read('agents/cleanup-editor.md');
  assert.match(revision, /generic subagent with that file's content/);
  assert.match(revision, /one editor at a time/);
  assert.match(revision, /without per-test proposals or approval/);
  assert.match(revision, /fresh blind adversarial reviewer/);
  assert.match(revision, /Skip it only with `--no-revise`/);
  assert.match(revision, /Not run with `--review-only`/);
  assert.match(editor, /already accepted/);
  assert.match(editor, /Do not look for more problems/);
  assert.match(editor, /Do not fix bugs/);
  assert.match(editor, /implementation ownership/);
});

test('cleanup reviewers each ask one question and cannot edit', () => {
  const ids = new Set();
  for (const name of ['simplicity', 'clarity', 'tests', 'design']) {
    const reviewer = read(`agents/reviewer-${name}.md`);
    assert.match(reviewer, /^You answer one question: /m, name);
    assert.match(reviewer, /^tools: Read, Grep, Glob, Bash$/m, name);
    assert.match(reviewer, /Never edit files/, name);
    assert.match(reviewer, /NO_FINDINGS/, name);
    assert.match(reviewer, /Before\/after:/, name);
    ids.add(reviewer.match(/^ID: ([A-Z])<n>$/m)[1]);
  }
  assert.equal(ids.size, 4, 'finding IDs must not collide');
  assert.ok(!['A', 'B', 'S'].some(id => ids.has(id)), 'IDs must not collide with bug reviewers');
});

test('the full pipeline names real agents and runs editors alone', () => {
  const pipeline = read('skills/commit-review/references/full-pipeline.md');
  for (const text of [pipeline, read('skills/orchestration/references/routing.md')]) {
    for (const [name] of text.matchAll(/\breviewer-[a-z-]+\b|\b[a-z]+(?:-[a-z]+)*-reviewer\b/g)) {
      assert.ok(existsSync(new URL(`../agents/${name}.md`, import.meta.url)), name);
    }
  }
  for (const editor of ['cleanup-editor', 'hardener', 'fixer']) {
    assert.ok(existsSync(new URL(`../agents/${editor}.md`, import.meta.url)), editor);
    assert.match(pipeline, new RegExp(`alone:\\s+${editor}`), editor);
  }
  assert.match(pipeline, /Test deletions, behavior changes, push and PR creation each keep their own approval/);
  assert.match(read('skills/commit-review/SKILL.md'), /Otherwise → the optional \[read-only gate\]/);
});

test('no instruction names a retired agent', () => {
  const files = ['agents', 'skills', 'references', 'commands', 'adapters'].flatMap(dir =>
    readdirSync(new URL(`../${dir}`, import.meta.url), { recursive: true })
      .filter(file => file.endsWith('.md') && !/(^|\/)(\.trash|synced|node_modules)\//.test(file))
      .map(file => `${dir}/${file}`));
  for (const file of [...files, 'README.md', 'AGENTS.md']) {
    assert.doesNotMatch(read(file), /complexity-reviser|reviewer-maintainability/, file);
  }
});

test('review references and agent dispatch targets resolve from the hub', () => {
  for (const file of ['SKILL.md', 'references/review-process.md', 'references/complexity-revision.md']) {
    const content = read(`skills/code-review/${file}`);
    for (const [, agent] of content.matchAll(/~\/\.agents\/(agents\/[a-z-]+\.md)/g)) {
      assert.ok(existsSync(new URL(`../${agent}`, import.meta.url)), agent);
    }
    for (const [, reference] of content.matchAll(/\]\(([^)]+\.md)\)/g)) {
      assert.ok(existsSync(new URL(`../skills/code-review/${file === 'SKILL.md' ? '' : 'references/'}${reference}`, import.meta.url)), reference);
    }
  }
  for (const file of ['README.md', 'skills/skill-index/SKILL.md']) {
    assert.match(read(file), /`cleanup-editor`[^\n]*applies/);
  }
});

test('shared cleanup protects behavior contracts rather than incidental implementation details', () => {
  const cleanup = read('references/test-cleanup.md');
  assert.match(cleanup, /user interactions, observable outcomes, and meaningful public contracts/);
  assert.match(cleanup, /private helpers, helper call order, or exact production copy unless an explicit/);
  assert.match(cleanup, /Exact fixture strings/);
  assert.match(cleanup, /structural accessibility assertions/);
});

test('automatic cleanup keeps uncertain guarantees and never conceals failures', () => {
  const cleanup = read('references/test-cleanup.md');
  const cleaner = read('skills/code-judgment/SKILL.md');
  const hardener = read('agents/hardener.md');
  assert.match(cleanup, /report \*\*Keep \/ Rewrite \/ Delete\*\* retrospectively/);
  assert.match(cleanup, /Activate automatic mode when the user explicitly requests automatic test cleanup/);
  assert.match(cleanup, /neither selecting a finding nor `--fix` alone grants it/);
  assert.match(cleanup, /Keep and report blocked when unique/);
  assert.match(cleanup, /Never delete,[\s\S]*conceal a failure/);
  assert.match(cleaner, /without per-test proposals or approval/);
  assert.match(hardener, /does not grant the hardener deletion authority/);
});

test('unauthorized cleanup keeps deletions pending the user rather than accepting parent approval', () => {
  for (const file of [
    'references/test-cleanup.md',
    'skills/code-judgment/SKILL.md',
    'agents/cleanup-editor.md',
    'skills/code-review/references/complexity-revision.md',
  ]) {
    const policy = read(file);
    assert.match(policy, /without (?:automatic-cleanup|that) authorization/i, file);
    assert.match(policy, /leave\s+(?:proposed\s+)?(?:test\s+)?deletions\s+intact/i, file);
    assert.match(policy, /parent acceptance cannot replace/i, file);
  }
});
