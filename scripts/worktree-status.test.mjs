import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const script = fileURLToPath(new URL('./worktree-status.sh', import.meta.url));

// The mock returns only the requested head, including the PR's base and repository.
const PR_STATES = {
  'merged-clean': 'MERGED',
  'merged-dirty': 'MERGED',
  'merged-deps': 'MERGED',
  'merged-ahead': 'MERGED',
  'feat/grouped': 'MERGED',
  'open-clean': 'OPEN',
  dev: 'MERGED',
};

function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'worktree-status-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
  Object.assign(env, {
    HOME: root, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'Test User', GIT_AUTHOR_EMAIL: 'test@example.com',
    GIT_COMMITTER_NAME: 'Test User', GIT_COMMITTER_EMAIL: 'test@example.com',
  });
  const git = (cwd, ...args) => execFileSync('git', args, {
    cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });
  const main = join(root, 'main');
  git(root, 'init', '-b', 'main', main);
  writeFileSync(join(main, '.gitignore'), 'node_modules/\n.env\nAGENTS.md\n');
  git(main, 'add', '.');
  git(main, 'commit', '-m', 'Initial');
  git(main, 'remote', 'add', 'origin', 'git@github.com:test/project.git');
  git(main, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main');

  // The PR's head is the commit the branch had when it was "merged"; commits made later are unpushed.
  const prHeads = {};
  const addBranch = (name, { merge = false, dirty = false, ignored = [], commitAfterPr = false, landCopy = false, at } = {}) => {
    const path = join(root, at ?? name);
    git(main, 'worktree', 'add', '-b', name, path);
    git(path, 'commit', '--allow-empty', '-m', `Work on ${name}`);
    prHeads[name] = git(path, 'rev-parse', 'HEAD').trim();
    if (merge) git(main, 'merge', '--no-ff', name, '-m', `Merge ${name}`);
    if (commitAfterPr) {
      writeFileSync(join(path, `${name}.txt`), 'later\n');
      git(path, 'add', '.');
      git(path, 'commit', '-m', `Later work on ${name}`);
      if (landCopy) git(main, 'cherry-pick', git(path, 'rev-parse', 'HEAD').trim());
    }
    if (dirty) writeFileSync(join(path, 'scratch.txt'), 'local\n');
    for (const file of ignored) {
      mkdirSync(dirname(join(path, file)), { recursive: true });
      writeFileSync(join(path, file), 'x\n');
    }
    return path;
  };

  const bin = join(root, 'bin');
  mkdirSync(bin);
  const writeGh = () => {
    const rows = Object.entries(PR_STATES)
      .map(([branch, state]) => `${branch}\t${state}\t${prHeads[branch] ?? '0'}\tmain\tfalse\thttps://github.com/test/project/pull/12`)
      .join('\n');
    writeFileSync(join(bin, 'gh'), `#!/usr/bin/env bash
[[ -z $GH_UNAVAILABLE ]] || exit 127
while [[ $# -gt 0 && $1 != --head ]]; do shift; done
if [[ -n $STALE && -e $HOME/queried ]]; then exit 1; fi
touch "$HOME/queried"
awk -v branch="$2" '$1 == branch' <<'ROWS'
${rows}
ROWS
`);
    chmodSync(join(bin, 'gh'), 0o755);
  };

  const run = (args = [], overrides = {}) => {
    writeGh();
    return spawnSync('bash', [script, ...args], {
      cwd: main,
      env: { ...env, PATH: `${bin}:${process.env.PATH}`, ...overrides },
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  };
  return { addBranch, run, main, git, root };
}

function rowFor(output, branch) {
  return output.split('\n').find((line) => line.split(/\s+/)[1] === branch) ?? '';
}

test('merged and clean worktree is marked for cleanup', (t) => {
  const { addBranch, run } = fixture(t);
  addBranch('merged-clean', { merge: true });
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.match(rowFor(result.stdout, 'merged-clean'), /^merged\s+merged-clean\s+clean\s+cleanup\s/);
});

test('open worktree is kept', (t) => {
  const { addBranch, run } = fixture(t);
  addBranch('open-clean');
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.match(rowFor(result.stdout, 'open-clean'), /^open\s+open-clean\s+clean\s+keep\s/);
});

test('merged worktree with untracked files is kept and counted', (t) => {
  const { addBranch, run } = fixture(t);
  addBranch('merged-dirty', { merge: true, dirty: true });
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.match(rowFor(result.stdout, 'merged-dirty'), /^merged\s+merged-dirty\s+1\s+keep-dirty\s/);
});

test('verbose lists the files that make a worktree dirty', (t) => {
  const { addBranch, run } = fixture(t);
  addBranch('merged-dirty', { merge: true, dirty: true });
  const result = run(['-v']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^\s+\?\? scratch\.txt$/m);
});

test('ignored dependencies do not count, but ignored secrets do', (t) => {
  const { addBranch, run } = fixture(t);
  addBranch('merged-deps', { merge: true, ignored: ['node_modules/a/index.js', 'web/node_modules/b.js'] });
  addBranch('merged-dirty', { merge: true, ignored: ['.env'] });
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.match(rowFor(result.stdout, 'merged-deps'), /\sclean\s+cleanup\s/);
  assert.match(rowFor(result.stdout, 'merged-dirty'), /\s1\s+keep-dirty\s/);
});

test('repository-configured disposable files do not count', (t) => {
  const { addBranch, run, git, main } = fixture(t);
  git(main, 'config', '--add', 'worktree.disposable', 'AGENTS.md');
  addBranch('merged-deps', { merge: true, ignored: ['AGENTS.md'] });
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.match(rowFor(result.stdout, 'merged-deps'), /\sclean\s+cleanup\s/);
});

test('commits made after the PR merged keep the worktree', (t) => {
  const { addBranch, run } = fixture(t);
  addBranch('merged-ahead', { commitAfterPr: true });
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.match(rowFor(result.stdout, 'merged-ahead'), /^merged\s+merged-ahead\s+clean\s+keep-unpushed\s/);
});

test('a cherry-picked equivalent does not establish an exact merged head', (t) => {
  const { addBranch, run } = fixture(t);
  addBranch('merged-ahead', { commitAfterPr: true, landCopy: true });
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.match(rowFor(result.stdout, 'merged-ahead'), /^merged\s+merged-ahead\s+clean\s+keep-unpushed\s/);
});

test('base branches are never cleaned, even with a merged PR', (t) => {
  const { addBranch, run } = fixture(t);
  addBranch('dev', { merge: true });
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.match(rowFor(result.stdout, 'dev'), /^base\s+dev\s+-\s+-\s/);
});

test('a branch without a PR whose commits are in a base branch is in-base', (t) => {
  const { addBranch, run } = fixture(t);
  addBranch('no-pr-landed', { merge: true });
  addBranch('no-pr-work');
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.match(rowFor(result.stdout, 'no-pr-landed'), /^in-base\s+no-pr-landed\s+clean\s+keep\s/);
  assert.match(rowFor(result.stdout, 'no-pr-work'), /^no-pr\s+no-pr-work\s+clean\s+keep\s/);
});

test('main checkout is labelled main and never cleaned', (t) => {
  const { run, main } = fixture(t);
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.match(rowFor(result.stdout, 'main'), /^main\s+main\s+-\s+-\s/);
  assert.ok(result.stdout.includes(main));
});

test('without gh the PR state is unknown and unlanded work is kept', (t) => {
  const { addBranch, run } = fixture(t);
  addBranch('open-clean');
  const result = run([], { GH_UNAVAILABLE: '1' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(rowFor(result.stdout, 'open-clean'), /^unknown\s+open-clean\s+clean\s+keep\s/);
});

test('--clean --yes removes only cleanup worktrees and their empty group folder', (t) => {
  const { addBranch, run, git, main, root } = fixture(t);
  const grouped = addBranch('feat/grouped', { merge: true });
  const dirty = addBranch('merged-dirty', { merge: true, dirty: true });
  const open = addBranch('open-clean');
  const result = run(['--clean', '--yes']);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /^removed\s+feat\/grouped$/m);
  assert.equal(existsSync(grouped), false);
  assert.equal(existsSync(join(root, 'feat')), false);
  assert.equal(git(main, 'branch', '--list', 'feat/grouped').trim(), '');
  assert.ok(existsSync(dirty));
  assert.ok(existsSync(open));
});

test('batch cleanup rechecks a stale report before removal', (t) => {
  const { addBranch, run } = fixture(t);
  const path = addBranch('merged-clean', { merge: true });
  const result = run(['--clean', '--yes'], { STALE: 'yes' });
  assert.notEqual(result.status, 0);
  assert.match(result.stdout, /cleanup/);
  assert.ok(existsSync(path));
});

test('locked checkout is never a cleanup candidate', (t) => {
  const { addBranch, run, main, git } = fixture(t);
  const path = addBranch('merged-clean', { merge: true });
  git(main, 'worktree', 'lock', path);
  assert.doesNotMatch(rowFor(run().stdout, 'merged-clean'), /cleanup/);
});

test('--clean without confirmation removes nothing', (t) => {
  const { addBranch, run } = fixture(t);
  const path = addBranch('merged-clean', { merge: true });
  const result = run(['--clean']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Nothing removed/);
  assert.ok(existsSync(path));
});
