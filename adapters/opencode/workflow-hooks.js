import { createRequire } from 'node:module';
const { cleanupDenial, evaluate } = createRequire(import.meta.url)('../../hooks/workflow-policy.cjs');

export const WorkflowHooks = async ({ client, directory }) => {
  const sessions = new Map();
  function state(id) {
    if (!sessions.has(id)) sessions.set(id, {});
    return sessions.get(id);
  }
  const pathOf = (tool, args) => ['write', 'edit'].includes(tool) ? args?.filePath : undefined;
  return {
    event: async ({ event }) => {
      if (['session.idle', 'session.deleted'].includes(event.type)) sessions.delete(event.properties.sessionID ?? event.properties.info?.id);
    },
    'tool.execute.before': async ({ tool, sessionID }, { args }) => {
      const denial = tool === 'bash' && cleanupDenial(args.command);
      if (denial) throw new Error(denial);
      const reminders = evaluate({ phase: 'before', command: tool === 'bash' ? args.command : undefined, path: pathOf(tool, args) }, state(sessionID));
      for (const message of reminders) {
        await client.tui.showToast({ body: { message, variant: 'warning' } }).catch(() => {});
      }
    },
    'tool.execute.after': async ({ tool, sessionID, args }, output) => {
      const reminders = evaluate({ phase: 'after', cwd: directory, path: pathOf(tool, args) }, state(sessionID));
      if (reminders.length) output.output += `\n\n${reminders.join('\n')}`;
    },
  };
};
