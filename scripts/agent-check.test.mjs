import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync, symlinkSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import policy from '../hooks/workflow-policy.cjs';

const cli = fileURLToPath(new URL('./agent-check.cjs', import.meta.url));
const fixtures = [];
afterEach(() => {
  for (const dir of fixtures.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function fixture() {
  const cwd = mkdtempSync(join(tmpdir(), 'lint-case-'));
  fixtures.push(cwd);
  const git = (...args) => execFileSync('git', args, { cwd, stdio: 'pipe' });
  git('init', '-q');
  const write = (file, body) => writeFileSync(join(cwd, file), body);
  const check = (...args) => {
    const run = spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    return run.stdout;
  };
  return { cwd, git, write, check };
}

test('staged reads the index, changed reads disk and includes new files without executing them', () => {
  const { cwd, git, write, check } = fixture();
  write('one file.py', 'if :\n');
  git('add', '--', 'one file.py');
  write('one file.py', 'raise RuntimeError()\n');
  write('new.py', 'if :\n');
  symlinkSync('new.py', join(cwd, 'link.py'));
  assert.match(check('staged'), /one file.py:1: syntax/);
  const changed = check();
  assert.match(changed, /new.py:1: syntax/);
  assert.doesNotMatch(changed, /one file.py:|link.py:/);
});

test('old findings stay in full audits, not incremental feedback', () => {
  const { cwd, git, write, check } = fixture();
  write('old.py', 'if :\n');
  git('add', 'old.py');
  git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.org', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'baseline');
  write('old.py', 'if :\npass\n');
  assert.doesNotMatch(check('changed'), /old.py:1:/);
  assert.match(check('full'), /old.py:1: syntax/);
  write('old.py', 'if True:\n  if :\n');
  const feedback = policy.evaluate({ phase: 'after', path: 'old.py', cwd }, {});
  assert.match(feedback.join('\n'), /old.py:2: syntax/);
});

test('local JSX pilot catches conditional hooks without flagging ordinary browser globals', t => {
  if (!existsSync(join(homedir(), '.pi-lens/bin/deno')) && spawnSync('deno', ['--version']).status !== 0) {
    return t.skip('optional local Deno checker not installed');
  }
  const { write, check } = fixture();
  write('example.jsx', 'export function Example() { if (window.open) useState(0); return <button>Go</button>; }');
  const report = check();
  assert.match(report, /react-rules-of-hooks/);
  assert.match(report, /jsx-button-has-type/);
  assert.doesNotMatch(report, /no-window/);
});

test('post-edit hooks check the caller checkout even when the process runs elsewhere', async () => {
  const { cwd, write } = fixture();
  write('example.py', 'if :\n');
  const { default: register } = await import('../adapters/pi/workflow-hooks.ts');
  const events = {};
  register({ on(name, callback) { events[name] = callback; } });
  const pi = events.tool_result({ toolName: 'edit', input: { path: 'example.py' }, content: [] }, { cwd });
  assert.match(pi.content[0].text, /example.py:1: syntax/);
  const { WorkflowHooks } = await import('../adapters/opencode/workflow-hooks.js');
  const hooks = await WorkflowHooks({ directory: cwd });
  const result = { output: '' };
  await hooks['tool.execute.after']({ tool: 'edit', args: { filePath: 'example.py' } }, result);
  assert.match(result.output, /example.py:1: syntax/);
  const claude = spawnSync(process.execPath, [fileURLToPath(new URL('../adapters/claude-code/workflow-hooks.cjs', import.meta.url))], {
    input: JSON.stringify({ session_id: 'fixture', cwd, hook_event_name: 'PostToolUse', tool_name: 'Edit', tool_input: { file_path: 'example.py' } }),
    env: { ...process.env, HOME: cwd }, encoding: 'utf8',
  });
  assert.match(claude.stdout, /example.py:1: syntax/);
});

test('invalid mode and missing checker are incomplete, not a pass', () => {
  const { cwd, write } = fixture();
  write('bad.py', 'if :\n');
  const git = execFileSync('which', ['git'], { encoding: 'utf8' }).trim();
  symlinkSync(git, join(cwd, 'git'));
  for (const mode of ['changed', 'typo']) {
    const result = spawnSync(process.execPath, [cli, mode], { cwd, env: { ...process.env, PATH: cwd }, encoding: 'utf8' });
    assert.equal(result.status, 2);
    assert.match(result.stderr, /python3|usage/i);
  }
});
