import { lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const hub = fileURLToPath(new URL('../../', import.meta.url));
const destination = resolve(process.env.PI_CODING_AGENT_DIR || join(homedir(), '.pi', 'agent'), 'agents');
const retired = join(destination, '..', 'agents-retired');
const models = JSON.parse(readFileSync(new URL('./agent-models.json', import.meta.url), 'utf8'));
const marker = '<!-- Managed by ~/.agents/adapters/pi/install-agents.mjs; edit the shared agent instead. -->';
const piTools = new Map([
  ['read', 'read'], ['write', 'write'], ['edit', 'edit'], ['bash', 'bash'],
  ['grep', 'grep'], ['glob', 'find'], ['find', 'find'], ['ls', 'ls'],
]);

function adapt(source, filename) {
  const parts = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!parts || !/^tools: .+$/m.test(parts[1])) {
    throw new Error(`${filename}: expected frontmatter with an explicit tool allowlist`);
  }
  const route = models[filename.replace(/\.md$/, '')];
  if (!route?.model || !route?.thinking) {
    throw new Error(`${filename}: add its model and thinking level to adapters/pi/agent-models.json`);
  }
  const isLocator = filename === 'codebase-locator.md';
  const header = parts[1].replace(/^(?:model|thinking): .*\r?\n?/gm, '').trimEnd().replace(/^tools: (.+)$/m, (_, list) => {
    const tools = list.split(',').map((name) => {
      const tool = piTools.get(name.trim().toLowerCase());
      if (!tool) throw new Error(`${filename}: no Pi mapping for tool ${name.trim()}`);
      return tool;
    });
    if (isLocator) tools.push('symbol_search', 'module_report');
    return `tools: ${[...new Set(tools)].join(', ')}`;
  });
  const prompt = parts[2]
    .replaceAll('](../references/', `](${join(hub, 'references')}/`)
    .replace(/Spawn it with the Agent tool as `subagent_type: ([\w-]+)`/g, 'Launch it with Pi subagents as `agent: $1`');
  const navigation = isLocator
    ? '\nUse `symbol_search` to find named definitions and `module_report` to inspect candidate modules and cross-file references. For exact text, or if the index is cold or incomplete, fall back to `grep` and `find` to verify the locations.\n'
    : '';
  return `---\n${header}\nmodel: ${route.model}\nthinking: ${route.thinking}\n---\n${marker}\n${navigation}${prompt}`;
}

const sourceDir = join(hub, 'agents');
const agents = readdirSync(sourceDir, { withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name.endsWith('.md') && entry.name !== 'AGENTS.md');
const names = new Set(agents.map(({ name }) => name));
for (const name of Object.keys(models)) {
  if (!names.has(`${name}.md`)) throw new Error(`agent-models.json names a missing agent: ${name}`);
}
const managed = (path) => readFileSync(path, 'utf8').includes(`\n---\n${marker}\n`);
const updates = agents.map(({ name }) => {
  const path = join(destination, name);
  const existing = lstatSync(path, { throwIfNoEntry: false });
  if (existing && (!existing.isFile() || !managed(path))) {
    throw new Error(`Refusing to replace unmanaged Pi agent: ${path}`);
  }
  return { path, existing, content: adapt(readFileSync(join(sourceDir, name), 'utf8'), name) };
});
const installed = lstatSync(destination, { throwIfNoEntry: false }) ? readdirSync(destination, { withFileTypes: true }) : [];
const stale = installed
  .filter((entry) => entry.isFile() && entry.name.endsWith('.md') && !names.has(entry.name))
  .map(({ name }) => name)
  .filter((name) => managed(join(destination, name)));

if (process.argv.includes('--check')) {
  const problems = [
    ...updates.filter(({ path, existing, content }) => !existing || readFileSync(path, 'utf8') !== content)
      .map(({ path, existing }) => `${existing ? 'Outdated' : 'Missing'}: ${path}`),
    ...stale.map((name) => `Retired: ${join(destination, name)}`),
  ];
  if (problems.length) {
    console.error(`${problems.join('\n')}\nRun node ~/.agents/adapters/pi/install-agents.mjs to update Pi.`);
    process.exit(1);
  }
  console.log(`${updates.length} Pi agents match the shared agents`);
  process.exit(0);
}

mkdirSync(destination, { recursive: true });
for (const { path, existing, content } of updates) {
  writeFileSync(path, content, { flag: existing ? 'w' : 'wx' });
}
// Pi does not scan this folder, so a retired agent stops loading but can be restored.
if (stale.length) mkdirSync(retired, { recursive: true });
for (const name of stale) {
  renameSync(join(destination, name), join(retired, name));
  console.log(`Retired ${name} to ${retired}`);
}
console.log(`Installed ${updates.length} Pi agents in ${destination}`);
