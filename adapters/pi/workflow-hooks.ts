import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { evaluate } from '../../hooks/workflow-policy.cjs';

export default function (pi: ExtensionAPI) {
  let state = {};
  pi.on('before_agent_start', () => { state = {}; });
  pi.on('tool_call', (event, ctx) => {
    const { toolName, input } = event;
    const reminders = evaluate({ phase: 'before', command: toolName === 'bash' ? input.command : undefined, path: ['write', 'edit'].includes(toolName) ? input.path : undefined }, state);
    for (const reminder of reminders) if (ctx.hasUI) ctx.ui.notify(reminder, 'warning');
    if (reminders.length) pi.sendMessage({ customType: 'workflow-reminder', content: reminders.join('\n'), display: false }, { deliverAs: 'steer' });
  });
  pi.on('tool_result', event => {
    if (event.isError || !['write', 'edit'].includes(event.toolName)) return;
    const reminders = evaluate({ phase: 'after', path: event.input.path }, state);
    if (reminders.length) return { content: [...event.content, { type: 'text', text: reminders.join('\n') }] };
  });
}
