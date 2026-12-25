const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

test('status and Stop request one handoff at 60% in Herdr', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'context-handoff-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const log = path.join(dir, 'herdr.log');
  fs.writeFileSync(path.join(dir, 'herdr'), `#!/bin/sh\nprintf '%s\\n' "$*" >> "$HANDOFF_TEST_LOG"\nprintf '%s\\n' '{"result":{"pane":{"pane_id":"new-pane"}}}'\n`, { mode: 0o700 });
  const run = (mode, input, pane = 'test-pane', args = []) => {
    const result = spawnSync(process.execPath, [path.join(__dirname, 'context-handoff.cjs'), mode, ...args], {
      input: JSON.stringify({ session_id: '12345678-1234-1234-1234-123456789abc', ...input }), encoding: 'utf8',
      env: { ...process.env, REX_BLOCK: '', CLAUDE_CONFIG_DIR: dir, HERDR_PANE_ID: pane, PATH: `${dir}:${process.env.PATH}`, HANDOFF_TEST_LOG: log },
    });
    assert.equal(result.status, 0);
    assert.equal(result.stderr, '');
    return result.stdout;
  };
  const stop = { hook_event_name: 'Stop' };
  const meter = used_percentage => ({ context_window: { used_percentage } });
  assert.equal(run('status', meter(59), 'test-pane', [process.execPath, '-e', 'process.stdout.write("HUD")']), 'HUD');
  assert.equal(run('stop', stop), '');
  run('status', meter(60));
  assert.equal(run('stop', stop, ''), '');
  assert.equal(run('stop', { ...stop, stop_hook_active: true }), '');
  assert.equal(JSON.parse(run('stop', stop)).decision, 'block');
  const followup = { ...stop, stop_hook_active: true, cwd: '/example/worktree' };
  assert.equal(run('stop', followup), '');
  assert.equal(fs.existsSync(log), false);
  fs.writeFileSync(path.join(dir, 'context-handoff', '12345678-1234-1234-1234-123456789abc', 'handoff.md'), 'Next step');
  assert.equal(run('stop', followup), '');
  assert.equal(run('stop', followup), '');
  const commands = fs.readFileSync(log, 'utf8').trim().split('\n');
  assert.equal(commands.length, 2);
  assert.equal(commands[0], 'pane split --pane test-pane --cwd /example/worktree --focus');
  assert.match(commands[1], /^pane run new-pane claude -- .*recall skill.*handoff\.md.*continue/);
});

for (const exitCode of [0, 1]) {
  test(`Rex launches once beside the source and retains the handoff (exit ${exitCode})`, t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'context-handoff-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const session_id = '12345678-1234-1234-1234-123456789abc';
    const handoff = path.join(dir, 'context-handoff', session_id, 'handoff.md');
    const log = path.join(dir, 'rex.log');
    fs.writeFileSync(path.join(dir, 'rex'), `#!/bin/sh\nprintf '%s\\n' "$@" >> "$HANDOFF_TEST_LOG"\nexit ${exitCode}\n`, { mode: 0o700 });
    const cwd = '/example/my worktree';
    const run = (mode, input, block = 'source-block') => {
      const result = spawnSync(process.execPath, [path.join(__dirname, 'context-handoff.cjs'), mode], {
        input: JSON.stringify({ session_id, cwd, ...input }), encoding: 'utf8',
        env: { ...process.env, CLAUDE_CONFIG_DIR: dir, HERDR_PANE_ID: '', REX_BLOCK: block,
          PATH: `${dir}:${process.env.PATH}`, HANDOFF_TEST_LOG: log },
      });
      assert.equal(result.status, 0);
      return result;
    };
    run('status', { context_window: { used_percentage: 60 } });
    const stop = { hook_event_name: 'Stop' };
    assert.equal(JSON.parse(run('stop', stop).stdout).decision, 'block');
    fs.writeFileSync(handoff, 'Next step');
    assert.equal(run('stop', stop, '').stdout, '');
    assert.equal(fs.existsSync(log), false);
    assert.equal(run('stop', stop).stderr, exitCode ? 'Context handoff skipped (Error).\n' : '');
    assert.equal(run('stop', stop).stderr, '');
    assert.equal(fs.readFileSync(handoff, 'utf8'), 'Next step');
    const args = fs.readFileSync(log, 'utf8').trimEnd().split('\n');
    assert.deepEqual(args.slice(0, -1), ['split', '--block', 'source-block', '--cwd', cwd,
      '--shell=none', '--', 'claude', '--']);
    assert.match(args.at(-1), /Then continue the next authorized step\. Preserve all pending approvals/);
    assert.ok(args.at(-1).includes(handoff));
  });
}

test('a Herdr pane wins over an inherited Rex block', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'context-handoff-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const session_id = '12345678-1234-1234-1234-123456789abc';
  const log = path.join(dir, 'used.log');
  fs.writeFileSync(path.join(dir, 'herdr'), '#!/bin/sh\necho herdr >> "$HANDOFF_TEST_LOG"\nprintf \'{"result":{"pane_id":"new-pane"}}\'\n', { mode: 0o700 });
  fs.writeFileSync(path.join(dir, 'rex'), '#!/bin/sh\necho rex >> "$HANDOFF_TEST_LOG"\n', { mode: 0o700 });
  const run = (mode, input) => spawnSync(process.execPath, [path.join(__dirname, 'context-handoff.cjs'), mode], {
    input: JSON.stringify({ session_id, cwd: '/example/worktree', ...input }), encoding: 'utf8',
    env: { ...process.env, CLAUDE_CONFIG_DIR: dir, HERDR_PANE_ID: 'test-pane', REX_BLOCK: 'outer-block',
      PATH: `${dir}:${process.env.PATH}`, HANDOFF_TEST_LOG: log },
  });
  run('status', { context_window: { used_percentage: 60 } });
  run('stop', { hook_event_name: 'Stop' });
  fs.writeFileSync(path.join(dir, 'context-handoff', session_id, 'handoff.md'), 'Next step');
  run('stop', { hook_event_name: 'Stop' });
  assert.deepEqual([...new Set(fs.readFileSync(log, 'utf8').trim().split('\n'))], ['herdr']);
});
