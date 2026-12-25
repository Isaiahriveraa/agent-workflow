import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./sync-tracking.cjs', import.meta.url));

const fake = `#!/usr/bin/env node
const fs = require('node:fs');
const world = JSON.parse(fs.readFileSync(process.env.WORLD, 'utf8'));
const args = process.argv.slice(2);
const out = value => process.stdout.write(JSON.stringify(value));
const value = name => args[args.indexOf(name) + 1];
const path = args.find(arg => arg === 'user' || arg.startsWith('repos/'));
const number = Number(args.find(arg => arg.startsWith('number='))?.slice(7) ?? path?.match(/issues\\/(\\d+)$/)?.[1]);
if (world.missing?.includes(number)) { process.stderr.write('Could not resolve to an Issue'); process.exit(1); }
if (args[0] === 'pr') {
  world.lastList = args.join(' ');
  out(args[1] === 'view' ? world.pr : [...(world.earlier ?? []), world.pr]);
}
else if (args[0] === 'project') {
  world.writes.push(['move', value('--id'), value('--single-select-option-id')]);
} else if (args[1] === 'graphql') {
  if (world.noScope) { process.stderr.write('missing required scopes [read:project]'); process.exit(1); }
  out({ data: { repository: { issue: { projectItems: { nodes: world.items } } } } });
} else if (path === 'user') out({ login: 'me' });
else if (args.includes('-f')) {
  const body = value('-f').slice('body='.length);
  const id = Number(path.split('/').pop());
  if (args.includes('PATCH')) world.comments.find(comment => comment.id === id).body = body;
  else world.comments.push({ id: world.comments.length + 1, user: { login: 'me' }, body });
  world.writes.push(['comment', body]);
} else if (path.includes('/comments')) out([world.comments]);
else out({ body: '## Done when\\n\\n- [ ] It works.', ...(world.pulls?.includes(number) && { pull_request: {} }) });
fs.writeFileSync(process.env.WORLD, JSON.stringify(world));
`;

const item = (status, options = ['Todo', 'In progress', 'In review', 'Done']) => ({
  id: 'ITEM',
  project: { id: 'P', title: 'Board', field: { id: 'F', options: options.map(name => ({ id: name, name })) } },
  fieldValueByName: status && { name: status },
});

function setup(t, { pr, ...rest } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'sync-tracking-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'gh'), fake);
  chmodSync(join(dir, 'gh'), 0o755);
  const file = join(dir, 'world.json');
  writeFileSync(file, JSON.stringify({
    pr: { number: 7, url: 'https://github.com/o/r/pull/7', state: 'OPEN', isDraft: false, body: 'Refs #3', closingIssuesReferences: [], ...pr },
    items: [item('In progress')], comments: [], writes: [], ...rest,
  }));
  const run = (...args) => spawnSync(process.execPath, [script, ...args], {
    encoding: 'utf8', env: { ...process.env, WORLD: file, PATH: `${dir}${delimiter}${process.env.PATH}` },
  });
  return { run, world: () => JSON.parse(readFileSync(file, 'utf8')) };
}

const moves = world => world.writes.filter(write => write[0] === 'move').map(write => write[2]);

test('previews without writing', t => {
  const { run, world } = setup(t);
  const result = run('7');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /In progress → In review/);
  assert.match(result.stdout, /--apply/);
  assert.deepEqual(world().writes, []);
});

test('a ready PR moves to In review and records one comment across reruns', t => {
  const { run, world } = setup(t);
  run('7', '--apply');
  run('7', '--apply');
  assert.equal(world().comments.length, 1);
  assert.match(world().comments[0].body, /pull\/7/);
  assert.equal(world().writes.filter(write => write[0] === 'comment').length, 1);
  assert.equal(moves(world())[0], 'In review');
});

test('a draft PR stays In progress', t => {
  const { run, world } = setup(t, { pr: { isDraft: true }, items: [item('Todo')] });
  run('7', '--apply');
  assert.deepEqual(moves(world()), ['In progress']);
});

test('a board without In review keeps the card in progress', t => {
  const { run, world } = setup(t, { items: [item('In progress', ['Todo', 'In progress', 'Done'])] });
  run('7', '--apply');
  assert.deepEqual(moves(world()), []);
});

test('a merged PR reaches Done only once Done when is verified', t => {
  const { run, world } = setup(t, { pr: { state: 'MERGED' }, items: [item('In review')] });
  assert.match(run('7', '--apply').stdout, /It works\./);
  assert.deepEqual(moves(world()), []);
  run('7', '--verified', '--apply');
  assert.deepEqual(moves(world()), ['Done']);
  run('7', '--apply');
  assert.match(world().comments[0].body, /Done when verified/);
});

test('never moves a card backwards', t => {
  const { run, world } = setup(t, { items: [item('Done')] });
  assert.match(run('7', '--apply').stdout, /stays Done/);
  assert.deepEqual(moves(world()), []);
});

test('without a board only the issue is updated', t => {
  const { run, world } = setup(t, { items: [] });
  assert.equal(run('7', '--apply').status, 0);
  assert.equal(world().comments.length, 1);
  assert.deepEqual(moves(world()), []);
});

test('unreadable boards and unknown statuses are reported', t => {
  const blocked = setup(t, { noScope: true });
  const result = blocked.run('7', '--apply');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /board was not checked/);
  assert.equal(blocked.world().comments.length, 1);

  const custom = setup(t, { items: [item('Blocked')] });
  assert.match(custom.run('7', '--apply').stdout, /unrecognized status Blocked/);
  assert.deepEqual(moves(custom.world()), []);
});

test('writes only to same-repository issues and only edits its own comment', t => {
  const other = setup(t, { pr: { body: 'Closes other/repo#9' } });
  assert.match(other.run('7', '--apply').stdout, /other\/repo#9.*not updated/);
  assert.deepEqual(other.world().writes, []);

  const theirs = { id: 1, user: { login: 'them' }, body: '<!-- sync-tracking:pr-7 --> mine now' };
  const spoofed = setup(t, { comments: [theirs] });
  spoofed.run('7', '--apply');
  assert.equal(spoofed.world().comments[0].body, theirs.body);
  assert.equal(spoofed.world().comments.length, 2);
});

test('an abandoned PR or one without an issue writes nothing', t => {
  for (const pr of [{ state: 'CLOSED' }, { body: 'No issue here' }]) {
    const { run, world } = setup(t, { pr });
    assert.equal(run('7', '--apply').status, 0);
    assert.deepEqual(world().writes, []);
  }
});

test('sweep lists merged PRs whose card is not Done and writes nothing', t => {
  const stale = setup(t, { pr: { state: 'MERGED' }, items: [item('In review')] });
  assert.match(stale.run('--sweep').stdout, /pull\/7.*#3.*In review/);
  assert.deepEqual(stale.world().writes, []);
  const done = setup(t, { pr: { state: 'MERGED' }, items: [item('Done')] });
  assert.doesNotMatch(done.run('--sweep').stdout, /pull\/7/);
});

test('every issue in a reference list is synced', t => {
  for (const body of ['Refs #3, #4', 'Refs #3 and #4']) {
    const { run } = setup(t, { pr: { body } });
    assert.match(run('7').stdout, /#3:[\s\S]*#4:/, body);
  }
});

test('a reference that is not an issue is skipped without stopping the rest', t => {
  const pull = setup(t, { pr: { body: 'Refs #12, #3' }, pulls: [12] });
  assert.match(pull.run('7', '--apply').stdout, /#12 is a pull request/);
  assert.equal(pull.world().comments.length, 1);

  const earlier = { number: 9, url: 'https://github.com/o/r/pull/9', body: 'Refs #8', closingIssuesReferences: [] };
  const stale = setup(t, { pr: { state: 'MERGED' }, earlier: [earlier], missing: [8], items: [item('In review')] });
  const result = stale.run('--sweep');
  assert.match(result.stdout, /pull\/7.*#3.*In review/);
  assert.match(result.stderr, /#8/);
  assert.equal(result.status, 1);
  assert.match(stale.world().lastList, /sort:updated-desc/);
});
