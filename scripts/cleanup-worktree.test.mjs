import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const script = fileURLToPath(new URL('./cleanup-worktree.sh', import.meta.url));

function fixture(t, { path = 'feature', submodule = false } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'cleanup-worktree-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
  Object.assign(env, {
    HOME: root, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'Test User', GIT_AUTHOR_EMAIL: 'test@example.com',
    GIT_COMMITTER_NAME: 'Test User', GIT_COMMITTER_EMAIL: 'test@example.com',
    GIT_TERMINAL_PROMPT: '0',
  });
  const git = (cwd, ...args) => execFileSync('git', args, {
    cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });
  const main = join(root, 'main');
  git(root, 'init', '-b', 'main', main);
  writeFileSync(join(main, '.gitignore'), '.env\n');
  git(main, 'add', '.');
  git(main, 'commit', '-m', 'Initial checkout');
  if (submodule) {
    const source = join(root, 'source');
    git(root, 'init', '-b', 'main', source);
    writeFileSync(join(source, '.gitignore'), '.env\n');
    git(source, 'add', '.');
    git(source, 'commit', '-m', 'Initial submodule');
    git(main, '-c', 'protocol.file.allow=always', 'submodule', 'add', source, 'module');
    git(main, 'commit', '-am', 'Add submodule');
  }
  const worktree = join(root, path);
  git(main, 'worktree', 'add', '-b', 'feature', worktree);
  if (submodule) git(worktree, '-c', 'protocol.file.allow=always', 'submodule', 'update', '--init');
  git(main, 'remote', 'add', 'origin', 'https://github.com/test/project.git');
  git(main, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main');
  const row = `feature\tMERGED\t${git(worktree, 'rev-parse', 'HEAD').trim()}\tmain\tfalse\thttps://github.com/test/project/pull/12`;
  const mock = (data) => writeFileSync(join(root, 'gh'), `#!/bin/sh\ncat <<'ROWS'\n${data}\nROWS\n`, { mode: 0o755 });
  mock(row);
  env.PATH = `${root}:${env.PATH}`;
  const cleanup = (...args) => spawnSync('bash', [script, ...args, 'feature'], {
    cwd: main, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });
  return { main, worktree, git, cleanup, mock, row };
}

for (const submodule of [false, true]) {
  test(`safe cleanup preserves ignored files ${submodule ? 'inside submodules' : 'in the worktree'}`, (t) => {
    const { main, worktree, git, cleanup } = fixture(t, { submodule });
    const localFile = join(worktree, ...(submodule ? ['module'] : []), '.env');
    writeFileSync(localFile, 'LOCAL_TEST_VALUE=preserve\n');
    const result = cleanup();
    assert.notEqual(result.status, 0, result.stdout + result.stderr);
    assert.match(result.stderr, /\.env/);
    assert.equal(readFileSync(localFile, 'utf8'), 'LOCAL_TEST_VALUE=preserve\n');
    assert.equal(git(main, 'show-ref', '--verify', 'refs/heads/feature').includes('refs/heads/feature'), true);
    assert.ok(git(main, 'worktree', 'list', '--porcelain').includes(worktree));
  });

  test(`explicit force discards ignored files ${submodule ? 'inside submodules' : 'in the worktree'}`, (t) => {
    const { main, worktree, git, cleanup } = fixture(t, { submodule });
    writeFileSync(join(worktree, ...(submodule ? ['module'] : []), '.env'), 'DISPOSABLE_TEST_VALUE\n');
    const result = cleanup('--force');
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.equal(existsSync(worktree), false);
    assert.equal(git(main, 'branch', '--list', 'feature').trim(), '');
  });
}

test('unattended cleanup keeps the remote branch and still finishes', (t) => {
  const { main, worktree, git, cleanup } = fixture(t);
  const origin = join(git(main, 'rev-parse', '--show-toplevel').trim(), '..', 'origin.git');
  git(main, 'init', '--bare', origin);
  git(main, 'remote', 'set-url', '--push', 'origin', origin);
  git(main, 'push', '-u', 'origin', 'main', 'feature');
  const result = cleanup();
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(existsSync(worktree), false);
  assert.equal(git(main, 'branch', '--list', 'feature').trim(), '');
  assert.match(git(main, 'ls-remote', '--heads', origin, 'feature'), /refs\/heads\/feature/);
});

test('initialized submodules are preserved instead of automatically forcing removal', (t) => {
  const { cleanup, worktree } = fixture(t, { submodule: true });
  assert.notEqual(cleanup().status, 0);
  assert.ok(existsSync(worktree));
});

test('direct cleanup rejects missing, ambiguous, stale, foreign and unmerged evidence', (t) => {
  const { main, worktree, git, cleanup, mock, row } = fixture(t);
  for (const data of ['', `${row}\n${row}`, row.replace('MERGED', 'OPEN'), row.replace('main', 'dev'),
    row.replace('false', 'true'), row.replace('test/project', 'other/project'), row.replace('feature', 'other')]) {
    mock(data);
    assert.notEqual(cleanup().status, 0, data);
    assert.ok(existsSync(worktree));
  }
  mock(row);
  git(worktree, 'commit', '--allow-empty', '-m', 'Later change');
  assert.notEqual(cleanup().status, 0);
  assert.ok(git(main, 'branch', '--list', 'feature').includes('feature'));
});

for (const options of [{}, { path: 'feature with spaces' }]) {
  test(`clean cleanup removes worktree and branch: ${JSON.stringify(options)}`, (t) => {
    const { main, worktree, git, cleanup } = fixture(t, options);
    const result = cleanup();
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.equal(existsSync(worktree), false);
    assert.equal(git(main, 'branch', '--list', 'feature').trim(), '');
    assert.equal(git(main, 'worktree', 'list', '--porcelain').includes(worktree), false);
  });
}

test('squash merge compares the original PR tip rather than the squash commit', (t) => {
  const { main, worktree, git, cleanup, mock, row } = fixture(t);
  writeFileSync(join(worktree, 'feature.txt'), 'feature');
  git(worktree, 'add', 'feature.txt');
  git(worktree, 'commit', '-m', 'Feature');
  const tip = git(worktree, 'rev-parse', 'HEAD').trim();
  mock(row.replace(git(main, 'rev-parse', 'HEAD').trim(), tip));
  git(main, 'merge', '--squash', 'feature');
  git(main, 'commit', '-m', 'Squashed');
  assert.notEqual(git(main, 'rev-parse', 'HEAD').trim(), tip);
  const result = cleanup('--no-remote');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(existsSync(worktree), false);
});

test('a hidden tracked edit is not proof of a clean checkout', (t) => {
  const { worktree, git, cleanup } = fixture(t);
  git(worktree, 'update-index', '--assume-unchanged', '.gitignore');
  writeFileSync(join(worktree, '.gitignore'), 'unpublished change');
  assert.notEqual(cleanup().status, 0);
  assert.ok(existsSync(worktree));
});

test('never clean the default checkout or a locked checkout, even with force', (t) => {
  const { main, worktree, git, cleanup } = fixture(t);
  git(main, 'worktree', 'lock', worktree);
  assert.notEqual(cleanup('--force').status, 0);
  git(main, 'worktree', 'unlock', worktree);
  git(main, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/feature');
  assert.notEqual(cleanup('--force').status, 0);
  assert.ok(existsSync(worktree));
});

test('ignored dependencies do not block a safe cleanup', (t) => {
  const { main, worktree, git, cleanup } = fixture(t);
  mkdirSync(join(worktree, 'node_modules', 'pkg'), { recursive: true });
  writeFileSync(join(worktree, 'node_modules', 'pkg', 'index.js'), 'x\n');
  writeFileSync(join(main, '.git', 'info', 'exclude'), 'node_modules/\n');
  const result = cleanup();
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(existsSync(worktree), false);
  assert.equal(git(main, 'branch', '--list', 'feature').trim(), '');
});
