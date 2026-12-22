import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { cleanupDenial, evaluate } from '../../hooks/workflow-policy.cjs';

export default function (pi: ExtensionAPI) {
  let state = {};
  pi.on('before_agent_start', () => { state = {}; });
  pi.on('tool_call', (event, ctx) => {
    const { toolName, input } = event;
    if (toolName === 'bash') {
      const reason = cleanupDenial(input.command);
      if (reason) return { block: true, reason };
    }
    const reminders = evaluate({
      phase: 'before',
      command: toolName === 'bash' ? input.command : undefined,
      path: toolName === 'write' || toolName === 'edit' ? input.path : undefined,
    }, state);
    for (const reminder of reminders) if (ctx.hasUI) ctx.ui.notify(reminder, 'warning');
    if (reminders.length) pi.sendMessage({ customType: 'workflow-reminder', content: reminders.join('\n'), display: false }, { deliverAs: 'steer' });
  });
  pi.on('tool_result', (event, ctx) => {
    if (event.isError || !['write', 'edit'].includes(event.toolName)) return;
    const reminders = evaluate({ phase: 'after', cwd: ctx?.cwd, path: event.input.path }, state);
    if (reminders.length) return { content: [...event.content, { type: 'text', text: reminders.join('\n') }] };
  });
}
