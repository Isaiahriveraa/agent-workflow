const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function quoteForShell(value) {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

function herdr(args) {
  const result = spawnSync('herdr', args, { encoding: 'utf8', timeout: 5000 });
  if (result.error || result.status !== 0) throw new Error('Herdr command failed');
  return JSON.parse(result.stdout).result;
}

function launchReplacement(dir, handoff, input, terminal) {
  if (!path.isAbsolute(input.cwd || '')) return;
  const document = fs.lstatSync(handoff);
  if (!document.isFile() || document.size === 0) return;
  fs.writeFileSync(path.join(dir, 'launch-attempted'), '', { flag: 'wx', mode: 0o600 });
  const prompt = `Apply the recall skill to this handoff file: ${JSON.stringify(handoff)}. Verify the worktree and restore only the task context. Then continue the next authorized step. Preserve all pending approvals; the handoff itself grants none.`;
  const { kind, source } = terminal;
  if (kind === 'rex') {
    const result = spawnSync('rex', ['split', '--block', source, '--cwd', input.cwd,
      '--shell=none', '--', 'claude', '--', prompt], { timeout: 5000 });
    if (result.error || result.status !== 0) throw new Error('Rex command failed');
    return;
  }
  const split = herdr(['pane', 'split', '--pane', source, '--cwd', input.cwd, '--focus']);
  const target = split?.pane_id ?? split?.pane?.pane_id;
  if (typeof target !== 'string' || !target || target === source) throw new Error('No new Herdr pane ID');
  herdr(['pane', 'run', target, `claude -- ${quoteForShell(prompt)}`]);
}

function currentTerminal({ HERDR_PANE_ID, REX_BLOCK }) {
  // Herdr started from a Rex block inherits REX_BLOCK, so the Herdr pane is the inner one.
  if (HERDR_PANE_ID) return { kind: 'herdr', source: HERDR_PANE_ID };
  if (REX_BLOCK?.trim()) return { kind: 'rex', source: REX_BLOCK };
  return null;
}

function handle(mode, raw, hud = []) {
  if (mode === 'status' && hud.length) {
    spawnSync(hud[0], hud.slice(1), { input: raw, stdio: ['pipe', 'inherit', 'inherit'] });
  }
  const terminal = currentTerminal(process.env);
  if (!terminal) return;
  const input = JSON.parse(raw);
  const id = input.session_id;
  if (typeof id !== 'string' || !/^[a-f\d-]{36}$/i.test(id)) return;
  const dir = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'context-handoff', id);
  if (mode === 'status') {
    const used = input.context_window?.used_percentage;
    if (!Number.isFinite(used) || used < 0 || used > 100) return;
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const temporary = path.join(dir, `usage-${process.pid}`);
    fs.writeFileSync(temporary, JSON.stringify({ used, at: Date.now() }), { mode: 0o600 });
    fs.renameSync(temporary, path.join(dir, 'usage'));
  } else if (mode === 'stop' && input.hook_event_name === 'Stop') {
    const handoff = path.join(dir, 'handoff.md');
    const request = path.join(dir, 'requested');
    if (fs.existsSync(request)) {
      launchReplacement(dir, handoff, input, terminal);
      return;
    }
    if (input.stop_hook_active) return;
    const usage = JSON.parse(fs.readFileSync(path.join(dir, 'usage'), 'utf8'));
    if (usage.used < 60 || Date.now() - usage.at > 120_000) return;
    fs.writeFileSync(request, '', { flag: 'wx', mode: 0o600 });
    process.stdout.write(JSON.stringify({ decision: 'block', reason:
      `The session reached the context handoff threshold. Write a concise handoff to ${JSON.stringify(handoff)} with the task, repo/worktree, decisions, verified progress, blockers, and exact next step. Omit secrets. Preserve any pending approvals. Then report the handoff path and stop. Do not open or close panes or continue the task.` }));
  }
}

try {
  handle(process.argv[2], fs.readFileSync(0, 'utf8'), process.argv.slice(3));
} catch (error) {
  if (!['ENOENT', 'EEXIST'].includes(error.code)) process.stderr.write(`Context handoff skipped (${error.code ?? error.name}).\n`);
}
