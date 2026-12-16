const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { evaluate } = require('../../hooks/workflow-policy.cjs');

try {
  const input = JSON.parse(fs.readFileSync(0, 'utf8'));
  const event = input.hook_event_name;
  const session = createHash('sha256').update(input.session_id).digest('hex');
  const directory = path.join(os.homedir(), '.claude', 'workflow-state');
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const file = path.join(directory, session);
  if (event === 'UserPromptSubmit') {
    fs.writeFileSync(file, '{}', { mode: 0o600 });
  } else if (event === 'PreToolUse' || event === 'PostToolUse') {
    let state = {};
    if (fs.existsSync(file)) state = JSON.parse(fs.readFileSync(file, 'utf8'));
    const args = input.tool_input ?? {};
    const reminders = evaluate({
      phase: event === 'PreToolUse' ? 'before' : 'after',
      command: input.tool_name === 'Bash' ? args.command : undefined,
      path: ['Write', 'Edit', 'MultiEdit'].includes(input.tool_name) ? args.file_path : undefined,
    }, state);
    if (reminders.length) {
      fs.writeFileSync(file, JSON.stringify(state), { mode: 0o600 });
      process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: event, additionalContext: reminders.join('\n') }, ...(event === 'PreToolUse' ? { systemMessage: reminders.join('\n') } : {}) }));
    }
  }
} catch (error) {
  process.stderr.write(`Workflow reminder skipped (${error.code ?? error.name}).\n`);
}
