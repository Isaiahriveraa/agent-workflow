#!/usr/bin/env node
'use strict';
const { execFileSync, spawnSync } = require('node:child_process');
const { existsSync, lstatSync, readFileSync, realpathSync } = require('node:fs');
const { homedir } = require('node:os');
const { extname, join, relative, resolve } = require('node:path');

const deno = join(homedir(), '.pi-lens/bin/deno');
const syntax = `import sys
try:
    compile(sys.stdin.buffer.read(), '<input>', 'exec')
except SyntaxError as error:
    print(error.lineno or 1, error.msg)`;
const options = { encoding: 'utf8', timeout: 3000, maxBuffer: 8 * 1024 * 1024 };
const git = (cwd, ...args) => execFileSync('git', ['--literal-pathspecs', ...args], {
  ...options, cwd, stdio: ['ignore', 'pipe', 'pipe'],
});

function checker(file) {
  const ext = extname(file).slice(1);
  if (/^[cm]?[jt]s$|^[jt]sx$/.test(ext)) return 'deno';
  if (ext === 'py') return 'python3';
  if (ext === 'sh' || ext === 'bash') return 'shellcheck';
}

function run(tool, args, input, accepted) {
  const result = spawnSync(tool, args, { ...options, input, cwd: __dirname, env: { ...process.env, DENO_NO_UPDATE_CHECK: '1' } });
  if (result.error || !accepted.includes(result.status)) {
    throw new Error(`${tool}: ${result.error?.code ?? `exit ${result.status}`}`);
  }
  return result.stdout;
}

function diagnostics(file, source) {
  switch (checker(file)) {
    case 'python3': {
      const message = run('python3', ['-I', '-S', '-c', syntax], source, [0]).trim();
      if (!message) return [];
      const [line, ...words] = message.split(' ');
      return [[Number(line), 'syntax', words.join(' ')]];
    }
    case 'shellcheck': {
      const json = run('shellcheck', ['--norc', '-f', 'json', '-'], source, [0, 1]);
      return JSON.parse(json).map(d => [d.line, `SC${d.code}`, d.message]);
    }
    case 'deno': {
      const ext = extname(file).slice(1).replace(/^[cm]/, '');
      // Runtime-specific window rules and promise-signature preferences swamp browser projects.
      const args = ['lint', '--no-config', '--rules-include=react-rules-of-hooks',
        '--rules-exclude=no-window,no-window-prefix,require-await', `--ext=${ext}`, '--json', '-'];
      const report = JSON.parse(run(existsSync(deno) ? deno : 'deno', args, source, [0, 1]));
      const findings = report.diagnostics.map(d => [d.range.start.line, d.code, d.message]);
      for (const error of report.errors) {
        const line = error.message.match(/:(\d+):\d+\s*$/)?.[1];
        if (!line) throw new Error('Deno could not parse the file');
        findings.push([Number(line), 'syntax', error.message.split('\n')[0]]);
      }
      return findings;
    }
  }
}

function selection(root, mode, only) {
  const tracked = (...args) => git(root, 'ls-files', '-z', ...args).split('\0').filter(Boolean);
  const pathspec = only ? ['--', only] : [];
  const fresh = mode === 'staged' ? [] : tracked('--others', '--exclude-standard', ...pathspec);
  if (mode === 'full') return { files: [...tracked(), ...fresh] };
  const diff = ['diff', '--no-ext-diff', '--no-textconv', '--no-color', '--no-renames', '--diff-filter=AMT'];
  if (mode === 'staged') diff.push('--cached');
  const head = spawnSync('git', ['rev-parse', '--verify', 'HEAD'], { ...options, cwd: root });
  if (head.status === 0) diff.push('HEAD');
  else if (mode === 'changed') return { files: [...tracked(...pathspec), ...fresh] };
  const edits = git(root, ...diff, '--name-only', '-z', ...pathspec).split('\0').filter(Boolean);
  return { files: [...fresh, ...edits], diff, fresh: new Set(fresh) };
}

function checkFile(root, file, mode, selected) {
  let source;
  if (mode === 'staged') {
    if (!git(root, 'ls-files', '-s', '--', file).startsWith('100')) return null;
    source = git(root, 'show', `:${file}`);
  } else {
    const path = join(root, file);
    const info = lstatSync(path, { throwIfNoEntry: false });
    if (!info?.isFile() || realpathSync(path) !== path) return null;
    if (info.size > options.maxBuffer) throw new Error('file too large');
    source = readFileSync(path, 'utf8');
  }
  let findings = diagnostics(file, source);
  if (findings.length && selected.diff && !selected.fresh.has(file)) {
    const patch = git(root, ...selected.diff, '-U0', '--', file);
    const ranges = [...patch.matchAll(/^@@ -[\d,]+ \+(\d+)(?:,(\d+))? @@/gm)];
    findings = findings.filter(([line]) => ranges.some(([, start, count = 1]) =>
      line >= Number(start) && line < Number(start) + Number(count)));
  }
  return findings.map(([line, code, message]) => `${file}:${line}: ${code} ${message}`);
}

function audit(cwd, mode, path) {
  const root = realpathSync(git(cwd, 'rev-parse', '--show-toplevel').trimEnd());
  const only = path && relative(root, resolve(realpathSync(cwd), path));
  if (only?.startsWith('../')) return { findings: [], errors: [], checked: 0 };
  const selected = selection(root, mode, only);
  const result = { findings: [], errors: [], checked: 0 };
  for (const file of selected.files) {
    if (!checker(file) || /(^|\/)(node_modules|skills\/synced|vendor|dist)\//.test(file)) continue;
    try {
      const findings = checkFile(root, file, mode, selected);
      if (!findings) continue;
      result.findings.push(...findings);
      result.checked++;
    } catch (error) {
      result.errors.push(`${file}: ${error.message}`);
    }
  }
  return result;
}

function feedback(cwd, file) {
  if (!file || !checker(file)) return [];
  try {
    const { findings, errors } = audit(cwd, 'changed', file);
    return [...errors, ...findings].slice(0, 5).map(line => `Local lint (advisory): ${line}`);
  } catch {
    return ['Local lint unavailable for this edit. Check from the repository root.'];
  }
}
module.exports = { feedback };

function main(mode = 'changed') {
  if (mode === 'explain') {
    console.log('Advisory: Deno lint (JS/TS/JSX/TSX including React hooks, excluding no-window, no-window-prefix and require-await), ShellCheck (sh/bash), Python syntax. No project plugins or fixes.');
    console.log('changed: added lines since HEAD + new files; staged: index only; full: all supported Git files. Exit 2 means incomplete.');
    return;
  }
  if (!['changed', 'staged', 'full'].includes(mode)) throw new Error('Usage: agent-check.cjs [changed|staged|full|explain]');
  const { findings, errors, checked } = audit(process.cwd(), mode);
  for (const line of findings) console.log(line);
  for (const line of errors) console.error(line);
  console.log(`${mode}: ${checked} files checked, ${findings.length} advisories, ${errors.length} incomplete`);
  if (errors.length) process.exitCode = 2;
}
if (require.main === module) {
  try { main(process.argv[2]); } catch (error) {
    console.error(`Local lint incomplete: ${error.message}`);
    process.exitCode = 2;
  }
}
