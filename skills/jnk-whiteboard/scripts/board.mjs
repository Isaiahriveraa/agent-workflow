#!/usr/bin/env node
/**
 * board.mjs — build, check, apply and serve jnk-whiteboard pages.
 *
 *   node board.mjs check  <board.json>
 *   node board.mjs build  <board.json> [--out <page.html>]
 *   node board.mjs apply  <board.json> <handback.json>
 *   node board.mjs serve  <board.json> [--port 4173]
 *
 * check   validates the board and prints layout warnings; exit 1 on error.
 * build   writes one self-contained HTML file next to the board JSON
 *         (<id>.html) with the engine and the board data inlined.
 * apply   folds a handback file from the page back into the board JSON,
 *         bumps rev, and prints what the human changed.
 * serve   serves the page over HTTP so the page POSTs its handback to the
 *         agent instead of downloading a file, and rebuilds on every load.
 *
 * No dependencies: node:fs, node:http, node:crypto.
 */
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve, join, basename, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import { execFileSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const SKILL_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CORE = require(join(SKILL_DIR, 'assets', 'board-core.js'));

const ASSETS = join(SKILL_DIR, 'assets');
const shell = () => readFileSync(join(ASSETS, 'shell.html'), 'utf8');
const style = () => readFileSync(join(ASSETS, 'whiteboard.css'), 'utf8');
const core = () => readFileSync(join(ASSETS, 'board-core.js'), 'utf8');
const ui = () => readFileSync(join(ASSETS, 'whiteboard.js'), 'utf8');

const usage = `jnk-whiteboard board.mjs

  node board.mjs check <board.json>
  node board.mjs build <board.json> [--out <page.html>]
  node board.mjs apply <board.json> <handback.json>
  node board.mjs serve <board.json> [--port 4173]

check  validate the board JSON and print layout warnings (exit 1 on error)
build  write the self-contained whiteboard page (default: <board-dir>/<id>.html)
apply  fold a handback file into the board JSON and print what changed
serve  serve the page so it POSTs handbacks next to the board JSON`;

function fail(message, code = 1) {
  console.error(message);
  process.exit(code);
}

function readJson(file, what) {
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch (error) {
    fail(`cannot read ${what} ${file}: ${error.message}`);
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    fail(`${what} ${file} is not valid JSON: ${error.message}`);
  }
}

function sourceHash(board) {
  // The page stores local edits under this hash. A rebuilt board with new
  // content gets a new hash, so the browser loads the new source instead
  // of stale local state. An unchanged board keeps the human's edits.
  const canonical = JSON.stringify({
    id: board.id, title: board.title, shape: board.shape, rev: board.rev,
    nodes: board.nodes, edges: board.edges, proposals: board.proposals,
    messages: board.messages, brief: board.brief
  });
  return createHash('sha256').update(canonical).digest('hex').slice(0, 16);
}

function escapeForScript(json) {
  return JSON.stringify(json)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function splice(template, token, value) {
  if (!template.includes(token)) throw new Error(`shell.html is missing the ${token} slot`);
  return template.replace(token, () => value);
}

function resolveSourceFile(boardDir, file) {
  if (!file || typeof file !== 'string') return null;
  const candidates = isAbsolute(file) ? [file] : [resolve(boardDir, file), resolve(process.cwd(), file)];
  return candidates.find(c => existsSync(c)) || null;
}

function extractSnippet(text, source) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  const start = Number(source && source.startLine);
  const end = Number(source && source.endLine);
  if (Number.isFinite(start) && start > 0) {
    const stop = Number.isFinite(end) && end >= start ? end : start + 48;
    return lines.slice(start - 1, Math.min(lines.length, stop)).join('\n').trimEnd();
  }
  const symbol = source && source.symbol;
  if (symbol) {
    const escaped = String(symbol).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = new RegExp(`(?:function|class|const|let|var|def|export|interface|type|fn|func)\\s+${escaped}\\b|\\b${escaped}\\s*[:=]\\s*(?:async\\s*)?\\(|\\b${escaped}\\s*\\(`);
    const idx = lines.findIndex(line => rx.test(line));
    if (idx !== -1) {
      const out = [lines[idx]];
      let depth = (lines[idx].match(/\{/g) || []).length - (lines[idx].match(/\}/g) || []).length;
      for (let i = idx + 1; i < lines.length && out.length < 60; i++) {
        const line = lines[i];
        out.push(line);
        depth += (line.match(/\{/g) || []).length - (line.match(/\}/g) || []).length;
        if (depth <= 0 && /\}|^\s*$/.test(line) && out.length > 1) break;
      }
      return out.join('\n').trimEnd();
    }
  }
  return lines.slice(0, 40).join('\n').trimEnd();
}

// Hash each linked source file and pull a small read-only code peek into the
// page. The page compares the hashes across reloads/polls to show Stale.
function collectSourceMeta(board, boardDir) {
  const meta = { sources: {}, snippets: {}, missing: [] };
  for (const n of board.nodes || []) {
    const parts = [];
    for (const src of n.sources || []) {
      const file = src && (src.path || (typeof src.url === 'string' && src.url.startsWith('file:') ? src.url.slice(5) : ''));
      if (!file) continue;
      const resolved = resolveSourceFile(boardDir, file);
      if (!resolved) {
        meta.missing.push(`${n.id}: source file not found: ${file}`);
        continue;
      }
      try {
        const bytes = readFileSync(resolved);
        const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
        parts.push(`${file}:${hash}`);
      } catch (error) {
        meta.missing.push(`${n.id}: cannot read source ${file}: ${error.message}`);
      }
    }
    if (parts.length) meta.sources[n.id] = createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 16);

    const source = n.source || (n.sources || []).find(src => src && (src.path || src.symbol || src.startLine || src.endLine));
    if (source && (source.path || source.symbol || source.startLine)) {
      const file = source.path ? resolveSourceFile(boardDir, source.path) : null;
      if (source.path && !file) meta.missing.push(`${n.id}: source file not found: ${source.path}`);
      if (file) {
        try {
          const text = readFileSync(file, 'utf8');
          meta.snippets[n.id] = { path: source.path, text: extractSnippet(text, source) };
        } catch (error) {
          meta.missing.push(`${n.id}: cannot read source ${source.path}: ${error.message}`);
        }
      }
    } else if (typeof n.code === 'string' && n.code.trim()) {
      meta.snippets[n.id] = { path: (source && source.path) || 'inline', text: n.code.trimEnd() };
    }
  }
  return meta;
}

function printMissingSources(meta) {
  for (const line of meta.missing || []) console.log(`warn   ${line}`);
}

function buildHtml(board, live = false, meta = null) {
  const normalized = CORE.normalizeBoard(board);
  const boardMeta = meta || { sources: {}, snippets: {}, missing: [] };
  let html = shell();
  html = splice(html, '/*__STYLE__*/', style());
  html = splice(html, '/*__CORE__*/', core());
  html = splice(html, '/*__UI__*/', ui());
  html = splice(html, '__BOARD_JSON__', escapeForScript(normalized));
  html = splice(html, '__BOARD_META__', escapeForScript(boardMeta));
  html = splice(html, '__TITLE__', escapeHtml(normalized.title));
  html = splice(html, '__ID__', escapeHtml(normalized.id));
  html = splice(html, '__SHAPE__', escapeHtml(normalized.shape));
  html = splice(html, '__SOURCE_REV__', sourceHash(normalized));
  html = splice(html, '__LIVE__', live ? '1' : '0');
  return html;
}

function reportValidation(result) {
  for (const e of result.errors) console.error(`error  ${e}`);
  for (const w of result.warnings) console.log(`warn   ${w}`);
  if (result.errors.length) {
    console.error(`${result.errors.length} error(s). Fix the board JSON, then run check again.`);
    return false;
  }
  const count = result.board.nodes.length;
  const proposals = result.board.proposals.length;
  console.log(`ok     ${result.board.id}: ${count} nodes, ${result.board.edges.length} edges, ${proposals} suggestions, shape ${result.board.shape}`);
  return true;
}

function defaultOut(boardPath, board) {
  return join(dirname(resolve(boardPath)), `${board.id}.html`);
}

/* ------------------------------- commands ------------------------------- */

function cmdCheck(args) {
  if (!args[0]) fail(usage);
  const board = readJson(args[0], 'board');
  const result = CORE.validateBoard(board);
  const ok = reportValidation(result);
  if (ok) {
    const meta = collectSourceMeta(result.board, dirname(resolve(args[0])));
    printMissingSources(meta);
  }
  process.exit(ok ? 0 : 1);
}

function cmdBuild(args) {
  if (!args[0]) fail(usage);
  const boardPath = args[0];
  const board = readJson(boardPath, 'board');
  const result = CORE.validateBoard(board);
  if (!reportValidation(result)) process.exit(1);
  let out = null;
  const outIdx = args.indexOf('--out');
  if (outIdx !== -1) out = args[outIdx + 1];
  const meta = collectSourceMeta(result.board, dirname(resolve(boardPath)));
  printMissingSources(meta);
  const html = buildHtml(board, false, meta);
  const target = out ? resolve(out) : defaultOut(boardPath, result.board);
  writeFileSync(target, html, 'utf8');
  const rel = target.startsWith(process.cwd()) ? target.slice(process.cwd().length + 1) : target;
  console.log(`built  ${rel} (${Math.round(html.length / 1024)} KB, self-contained)`);
  console.log(`open   open "${rel}"`);
  console.log(`next   the human works on the page, presses Cmd/Ctrl+Enter, then: node board.mjs apply ${boardPath} <handback.json>`);
}

function cmdApply(args) {
  if (args.length < 2) fail(usage);
  const boardPath = args[0];
  const handbackPath = args[1];
  const board = readJson(boardPath, 'board');
  const handback = readJson(handbackPath, 'handback');
  if (handback.applied) {
    fail(`handback ${handbackPath} was already applied at rev ${handback.rev || '?'}; nothing to do. Ask the human to hand back again from the page.`);
  }
  const incoming = handback.state || handback;
  if (!incoming || !Array.isArray(incoming.nodes)) {
    fail(`handback ${handbackPath} has no state.nodes; is it a file exported from the board page?`);
  }
  if (handback.board && board.id && handback.board !== board.id) {
    fail(`handback is for board "${handback.board}", not "${board.id}"`);
  }
  if (incoming.id && board.id && incoming.id !== board.id) {
    fail(`handback state is for board "${incoming.id}", not "${board.id}"`);
  }
  const before = CORE.normalizeBoard(board);
  const after = CORE.normalizeBoard(incoming);
  // Keep fields the page does not own (nothing today, kept as a guard).
  const diff = handback.changes || CORE.diffState(before, after);
  const lines = CORE.summarizeDiff(diff);

  const nextRev = (CORE.isNum(board.rev) ? board.rev : 1) + 1;
  const next = {
    ...after,
    id: board.id,
    rev: nextRev
  };
  writeFileSync(boardPath, JSON.stringify(next, null, 2) + '\n', 'utf8');
  const stale = handbackPath;
  if (existsSync(stale)) {
    // The handback has been folded in; keeping it invites a double apply.
    writeFileSync(handbackPath, JSON.stringify({ applied: true, board: board.id, rev: nextRev, changes: diff }, null, 2) + '\n', 'utf8');
  }

  if (!lines.length) {
    console.log(`applied ${boardPath} rev ${nextRev}: the human made no changes since the last build.`);
  } else {
    console.log(`applied ${boardPath} rev ${nextRev}: ${lines.length} change(s)`);
    for (const line of lines) console.log(`  ${line}`);
  }
  if (typeof handback.note === 'string' && handback.note.trim()) {
    console.log(`  cover note from the human: ${JSON.stringify(handback.note.trim())}`);
  }
  console.log(`next   read the messages and decisions, update the board JSON, rebuild with board.mjs build`);
}

function cmdServe(args) {
  if (!args[0]) fail(usage);
  const boardPath = resolve(args[0]);
  const portIdx = args.indexOf('--port');
  const port = portIdx !== -1 ? Number(args[portIdx + 1]) : 4173;
  const handbackPath = () => join(dirname(boardPath), `${readBoardId()}.handback.json`);
  const readBoardId = () => CORE.normalizeBoard(readJson(boardPath, 'board')).id;

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (req.method === 'GET' && (url.pathname === '/' || url.pathname === `/board.html`)) {
        const board = readJson(boardPath, 'board');
        const result = CORE.validateBoard(board);
        if (result.errors.length) {
          res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
          res.end(`board JSON has errors:\n${result.errors.join('\n')}`);
          return;
        }
        const meta = collectSourceMeta(result.board, dirname(boardPath));
        const html = buildHtml(board, true, meta);
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
        res.end(html);
        return;
      }
      if (req.method === 'GET' && url.pathname === '/sources') {
        const board = readJson(boardPath, 'board');
        const normalized = CORE.normalizeBoard(board);
        const meta = collectSourceMeta(normalized, dirname(boardPath));
        res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
        res.end(JSON.stringify({ ok: true, ...meta }));
        return;
      }
      if (req.method === 'POST' && url.pathname === '/sync') {
        let body = '';
        req.on('data', chunk => { body += chunk; });
        req.on('end', () => {
          try {
            const payload = JSON.parse(body);
            const id = payload.board || readBoardId();
            const target = join(dirname(boardPath), `${id}.sync.json`);
            writeFileSync(target, JSON.stringify({ ...payload, syncedAt: new Date().toISOString() }, null, 2) + '\n', 'utf8');
            res.writeHead(200, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ ok: true, file: target }));
          } catch (error) {
            res.writeHead(400, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: error.message }));
          }
        });
        return;
      }
      if (req.method === 'GET' && url.pathname === '/sync') {
        const id = readBoardId();
        const target = join(dirname(boardPath), `${id}.sync.json`);
        res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
        res.end(JSON.stringify({ ok: true, file: existsSync(target) ? target : null }));
        return;
      }
      if (req.method === 'POST' && url.pathname === '/handback') {
        let body = '';
        req.on('data', chunk => { body += chunk; });
        req.on('end', () => {
          try {
            const payload = JSON.parse(body);
            const target = handbackPath();
            writeFileSync(target, JSON.stringify(payload, null, 2) + '\n', 'utf8');
            res.writeHead(200, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ ok: true, file: target }));
            console.log(`handback received: ${basename(target)} -> apply it with: node board.mjs apply ${boardPath} ${target}`);
          } catch (error) {
            res.writeHead(400, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: error.message }));
          }
        });
        return;
      }
      if (req.method === 'GET' && url.pathname === '/health') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ ok: true, board: readBoardId() }));
        return;
      }
      res.writeHead(404, { 'content-type': 'text/plain' });
      res.end('not found');
    } catch (error) {
      res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
      res.end(error.stack || error.message);
    }
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`serving http://127.0.0.1:${port}/ for ${boardPath}`);
    console.log('handback goes to POST /handback and lands next to the board JSON; rebuilding happens on every load');
    console.log('live edits mirror to POST /sync (<id>.sync.json); /sources reports linked file hashes and code peeks');
    console.log('open the URL in a browser, or press Ctrl+C to stop');
  });
}

const [command, ...rest] = process.argv.slice(2);
if (!command || command === '-h' || command === '--help') {
  console.log(usage);
  process.exit(0);
}
switch (command) {
  case 'check':
    cmdCheck(rest);
    break;
  case 'build':
    cmdBuild(rest);
    break;
  case 'apply':
    cmdApply(rest);
    break;
  case 'serve':
    cmdServe(rest);
    break;
  case 'open': {
    // Opens a built page in the default browser, where a browser command exists.
    const target = rest[0];
    if (!target) fail(usage);
    try {
      if (process.platform === 'darwin') execFileSync('open', [target], { stdio: 'ignore' });
      else if (process.platform === 'win32') execFileSync('cmd', ['/c', 'start', '', target], { stdio: 'ignore' });
      else execFileSync('xdg-open', [target], { stdio: 'ignore' });
    } catch {
      console.log(`open this file in a browser: ${target}`);
    }
    break;
  }
  default:
    fail(`unknown command "${command}"\n\n${usage}`);
}
