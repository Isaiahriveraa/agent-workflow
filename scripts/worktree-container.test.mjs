import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, renameSync, symlinkSync, writeFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const scripts = fileURLToPath(new URL('.', import.meta.url));

function fixture(t, checkoutPath, { externalContext = false } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'worktree-container-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const checkout = join(root, checkoutPath);
  mkdirSync(checkout, { recursive: true });
  const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  git(checkout, 'init', '-b', 'main');
  git(checkout, 'config', 'user.name', 'Test User');
  git(checkout, 'config', 'user.email', 'test@example.com');
  // Minimal IUGA checkout; provisioning is disabled, but context linking stays real.
  for (const dir of ['frontend', 'backend']) mkdirSync(join(checkout, dir));
  for (const file of ['.gitmodules', 'frontend/package-lock.json', 'backend/package-lock.json']) {
    writeFileSync(join(checkout, file), '');
  }
  git(checkout, 'add', '.');
  git(checkout, 'commit', '-m', 'Initial checkout');
  const context = join(root, 'iuga-context');
  mkdirSync(join(context, 'system-map'), { recursive: true });
  writeFileSync(join(context, 'AGENTS.md'), '# Test instructions\n');
  const create = (script, cwd, branch, ...extra) => execFileSync('bash', [join(scripts, script), branch, 'HEAD', ...extra], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, IUGA_CONTEXT_REPO: externalContext ? context : '', IUGA_SKIP_INSTALL: '1', IUGA_SKIP_ENV: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return { root, checkout, git, create };
}

test('worktree-path: only opted-in repos use the normalized home, even from a linked checkout', (t) => {
  const { root, checkout, git } = fixture(t, 'my app/main');
  const resolve = (cwd, branch) => execFileSync('bash', [join(scripts, 'worktree-path.sh'), branch], {
    cwd, encoding: 'utf8', stdio: 'pipe',
  }).trimEnd();
  const legacy = fixture(t, 'app-worktrees/main');
  assert.equal(resolve(legacy.checkout, 'review/pr-651'), join(legacy.root, 'app-worktrees/review/pr-651'));
  assert.equal(resolve(checkout, 'feat/cart'), join(root, 'my app/main-worktrees/feat/cart'));
  const linked = join(root, 'legacy');
  git(checkout, 'worktree', 'add', '-b', 'dev', linked);
  git(checkout, 'config', '--local', 'worktree.layout', 'normalized');
  const home = join(root, 'my app/worktrees');
  assert.equal(resolve(checkout, 'refs/heads/feat/cart'), join(home, 'feat/cart'));
  assert.equal(resolve(join(linked, 'frontend'), 'fix/cart'), join(home, 'fix/cart'));
  assert.equal(resolve(linked, 'review/pr-651'), join(home, 'review/pr-651'));
  assert.throws(() => resolve(linked, '../outside'), /Invalid/);
  assert.equal(existsSync(home), false);
  git(checkout, 'config', '--local', 'worktree.layout', 'typo');
  assert.throws(() => resolve(checkout, 'feat/cart'), /Unknown/);
});

test('iuga-worktree.sh: new worktrees share the private system map', (t) => {
  const { root, checkout, git, create } = fixture(t, 'iuga-app');
  const map = join(root, 'iuga-context', 'system-map');
  const stakeholders = join(map, 'stakeholders.md');
  writeFileSync(stakeholders, '# Stakeholders\n');

  const first = join(root, 'first');
  const second = join(root, 'second');
  create('iuga-worktree.sh', checkout, 'feat/first', first);
  create('iuga-worktree.sh', first, 'feat/second', second);

  for (const worktree of [first, second]) {
    assert.equal(realpathSync(join(worktree, 'docs/system-map/stakeholders.md')), stakeholders);
    assert.equal(realpathSync(join(worktree, 'AGENTS.md')), join(root, 'iuga-context', 'AGENTS.md'));
    assert.equal(git(worktree, 'check-ignore', 'context', 'AGENTS.md', 'docs/system-map').trim(), 'context\nAGENTS.md\ndocs/system-map');
    assert.equal(git(worktree, 'status', '--porcelain'), '');
  }
});

test('manual IUGA review checks accept only the provisioned links', (t) => {
  const { root, checkout, create } = fixture(t, 'iuga-app');
  const review = join(root, 'review/pr-42');
  create('iuga-worktree.sh', checkout, 'feat/review', review);
  const changes = (fn) => execFileSync('bash', ['-eo', 'pipefail', '-c',
    'source "$1"; "$2" "$3"', '_', join(scripts, 'worktree-lib.sh'), fn, review], { encoding: 'utf8' });
  const manual = () => changes('iuga_review_changes');
  assert.match(changes('worktree_local_changes'), /!! context/);
  assert.equal(manual(), '');
  const link = join(review, 'context');
  renameSync(link, join(root, 'original'));
  symlinkSync(root, link);
  assert.throws(manual);
  renameSync(link, join(root, 'unexpected'));
  writeFileSync(link, 'personal notes');
  assert.throws(manual);
});

test('iuga-worktree.sh: refuses to replace tracked context', (t) => {
  const { root, checkout, git, create } = fixture(t, 'iuga-app');
  writeFileSync(join(checkout, 'context'), 'tracked content\n');
  git(checkout, 'add', 'context');
  git(checkout, 'commit', '-m', 'Track context');
  const dest = join(root, 'conflict');
  assert.throws(() => create('iuga-worktree.sh', checkout, 'feat/conflict', dest), /refusing to replace/);
  assert.equal(git(dest, 'status', '--porcelain'), '');
  assert.ok(existsSync(join(dest, 'context')));
});

for (const script of ['new-worktree.sh', 'iuga-worktree.sh']) {
  test(`${script}: normalized checkouts share one home and respect explicit review destinations`, (t) => {
    const { root, checkout, git, create } = fixture(t, 'my app/main', { externalContext: true });
    git(checkout, 'config', '--local', 'worktree.layout', 'normalized');
    const home = join(root, 'my app/worktrees');
    create(script, checkout, 'fix/login');
    const fix = join(home, 'fix/login');
    assert.ok(existsSync(fix));
    git(checkout, 'branch', 'feat/login');
    create(script, join(fix, 'frontend'), 'feat/login');
    const feature = join(home, 'feat/login');
    assert.equal(git(feature, 'branch', '--show-current').trim(), 'feat/login');
    if (script === 'iuga-worktree.sh') {
      assert.equal(realpathSync(join(feature, 'docs/system-map')), join(root, 'iuga-context/system-map'));
    }
    const review = join(home, 'review/pr-42');
    create(script, feature, 'fix/cart', review);
    assert.equal(git(review, 'branch', '--show-current').trim(), 'fix/cart');
    assert.equal(existsSync(join(root, 'my app/main-worktrees')), false);
  });

  test(`${script}: main and linked checkouts share the existing project container`, (t) => {
    const { root, checkout, git, create } = fixture(t, 'iuga-app-worktrees/main');
    const home = join(root, 'iuga-app-worktrees');
    create(script, checkout, 'fix/login');
    const fix = join(home, 'fix/login');
    assert.ok(existsSync(fix), `Expected worktree at ${fix}`);
    assert.equal(git(fix, 'branch', '--show-current').trim(), 'fix/login');
    create(script, fix, 'feat/checkout');
    assert.equal(git(join(home, 'feat/checkout'), 'branch', '--show-current').trim(), 'feat/checkout');
  });

  test(`${script}: dev and nested working directories use the project container`, (t) => {
    const { root, checkout, git, create } = fixture(t, 'iuga-app-worktrees/dev');
    create(script, join(checkout, 'frontend'), 'fix/cart');
    assert.equal(git(join(root, 'iuga-app-worktrees/fix/cart'), 'branch', '--show-current').trim(), 'fix/cart');
  });

  test(`${script}: standalone clones keep their sibling container and explicit destinations win`, (t) => {
    const { root, checkout, git, create } = fixture(t, 'iuga-app');
    create(script, checkout, 'fix/login');
    assert.equal(git(join(root, 'iuga-app-worktrees/fix/login'), 'branch', '--show-current').trim(), 'fix/login');
    const custom = join(root, 'custom checkout');
    create(script, checkout, 'feat/checkout', custom);
    assert.equal(git(custom, 'branch', '--show-current').trim(), 'feat/checkout');
  });
}
