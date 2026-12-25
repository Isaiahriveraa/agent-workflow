import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const installer = fileURLToPath(new URL('./install-agents.mjs', import.meta.url));
const source = new URL('../../agents/', import.meta.url);
const models = JSON.parse(readFileSync(new URL('./agent-models.json', import.meta.url), 'utf8'));

test('installs every shared role with Pi tools and preserves local agents', (t) => {
  const config = mkdtempSync(join(tmpdir(), 'pi-agent-install-'));
  t.after(() => rmSync(config, { recursive: true, force: true }));
  const installed = join(config, 'agents');
  mkdirSync(installed);
  writeFileSync(join(installed, 'local.md'), 'local');
  const run = (...args) => spawnSync(process.execPath, [installer, ...args], {
    env: { ...process.env, PI_CODING_AGENT_DIR: config }, encoding: 'utf8',
  });

  assert.equal(run('--check').status, 1, 'check reports agents that are not installed');
  assert.deepEqual(readdirSync(installed), ['local.md'], 'check changes nothing');
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  const names = readdirSync(source).filter((name) => name.endsWith('.md') && name !== 'AGENTS.md');
  assert.deepEqual(readdirSync(installed).sort(), [...names, 'local.md'].sort());
  for (const name of names) {
    const original = readFileSync(new URL(name, source), 'utf8');
    const output = readFileSync(join(installed, name), 'utf8');
    const tools = output.match(/^tools: (.+)$/m)[1].split(', ');
    const { model, thinking } = models[name.replace('.md', '')];
    const header = output.split('\n---\n')[0];
    assert.deepEqual(header.match(/^model: .+$/gm), [`model: ${model}`], name);
    assert.deepEqual(header.match(/^thinking: .+$/gm), [`thinking: ${thinking}`], name);
    const coreTools = ['read', 'write', 'edit', 'bash', 'grep', 'find', 'ls'];
    const extraTools = tools.filter((tool) => !coreTools.includes(tool));
    assert.deepEqual(extraTools, name === 'codebase-locator.md' ? ['symbol_search', 'module_report'] : [], name);
    if (name === 'codebase-locator.md') {
      assert.match(output, /Use `symbol_search`.*`module_report`/);
      assert.match(output, /fall back to `grep`/);
    }
    for (const tool of ['write', 'edit', 'bash']) {
      assert.equal(tools.includes(tool), new RegExp(`^tools: .*\\b${tool}\\b`, 'im').test(original), `${name}: ${tool}`);
    }
    assert.doesNotMatch(output, /\]\(\.\.\/references\//);
  }
  const reviewer = readFileSync(join(installed, 'commit-pr-reviewer.md'), 'utf8');
  assert.match(reviewer, /`agent: commit-pr-reviewer`/);
  assert.doesNotMatch(reviewer, /subagent_type:/);
  assert.equal(run().status, 0, 'rerunning refreshes managed agents');
  assert.equal(readFileSync(join(installed, 'local.md'), 'utf8'), 'local');
  assert.equal(run('--check').status, 0, 'check passes after installing');
  const fixer = readFileSync(join(installed, 'fixer.md'), 'utf8');
  writeFileSync(join(installed, 'old-agent.md'), fixer);
  writeFileSync(join(installed, 'fixer.md'), `${fixer}drift`);
  const drift = run('--check');
  assert.equal(drift.status, 1);
  assert.match(drift.stderr, /Outdated: .*fixer\.md[\s\S]*Retired: .*old-agent\.md/);
  assert.equal(run().status, 0);
  assert.ok(!existsSync(join(installed, 'old-agent.md')) && existsSync(join(config, 'agents-retired', 'old-agent.md')));
  writeFileSync(join(installed, 'fixer.md'), 'custom fixer');
  assert.notEqual(run().status, 0, 'refuses to replace a custom agent');
  assert.equal(readFileSync(join(installed, 'fixer.md'), 'utf8'), 'custom fixer');
});

test('Pi review agents use the models in the shared routing table', () => {
  const routing = readFileSync(new URL('../../skills/orchestration/references/routing.md', import.meta.url), 'utf8');
  const rows = [...routing.matchAll(/^\| (Sonnet|Opus) (\d)\.(\d), (\w+) effort \| (.+?) \|/gm)];
  assert.equal(rows.length, 2);
  const listed = rows.map(row => row[5]).join();
  for (const name of Object.keys(models).filter(name => name.startsWith('reviewer-'))) {
    assert.ok(listed.includes(`\`${name}\``), `${name} is missing from the routing table`);
  }
  for (const [, family, major, minor, effort, agents] of rows) {
    for (const [, name] of agents.matchAll(/`([\w-]+)`/g)) {
      assert.deepEqual(models[name], {
        model: `claude-bridge/claude-${family.toLowerCase()}-${major}-${minor}`, thinking: effort,
      }, name);
    }
  }
});
