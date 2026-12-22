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
      env: { ...process.env, CLAUDE_CONFIG_DIR: dir, HERDR_PANE_ID: pane, PATH: `${dir}:${process.env.PATH}`, HANDOFF_TEST_LOG: log },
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
