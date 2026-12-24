#!/usr/bin/env node
/**
 * test-engine.mjs — pin the whiteboard's model and command line.
 *
 *   node scripts/test-engine.mjs
 *
 * The page cannot be unit-tested without a browser, so everything that
 * decides what the page draws and what a handback means lives in
 * assets/board-core.js. This runs that file directly, then builds the
 * three fixture boards and drives `board.mjs check/build/apply`.
 *
 * Exit code 0 means every check passed.
 */
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdtempSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const HERE = dirname(fileURLToPath(import.meta.url));
const SKILL = resolve(HERE, '..');
const C = require(join(SKILL, 'assets', 'board-core.js'));
const CLI = join(HERE, 'board.mjs');

const readBoard = file => JSON.parse(readFileSync(join(HERE, '..', file), 'utf8'));
const DEMO = readBoard('assets/demo.board.json');
const COLUMNS = readBoard('scripts/fixtures/columns.board.json');
const MAP = readBoard('scripts/fixtures/map.board.json');
const FORK = readBoard('scripts/fixtures/fork.board.json');
const clone = v => JSON.parse(JSON.stringify(v));

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (error) {
    failed++;
    console.log(`FAIL ${name}`);
    console.log(`     ${String(error.message).split('\n').join('\n     ')}`);
  }
}

function runCli(args, options = {}) {
  try {
    const out = execFileSync(process.execPath, [CLI, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      ...options
    });
    return { code: 0, out, err: '' };
  } catch (error) {
    return {
      code: error.status === undefined ? 1 : error.status,
      out: String(error.stdout || ''),
      err: String(error.stderr || '')
    };
  }
}

/* ----------------------------- fixtures ----------------------------- */

test('the demo and fixture boards are valid with no layout collisions', () => {
  for (const board of [DEMO, COLUMNS, MAP, FORK]) {
    const result = C.validateBoard(board);
    assert.deepEqual(result.errors, [], `${board.id} errors`);
    assert.deepEqual(result.warnings, [], `${board.id} warnings`);
  }
});

/* ----------------------------- normalise ----------------------------- */

test('normalizeBoard fills defaults without changing ids or order', () => {
  const board = C.normalizeBoard({
    id: 'x', title: 'X',
    nodes: [{ id: 'a', kind: 'note', text: 'one' }, { id: 'b', kind: 'stage', title: 'Two' }]
  });
  assert.equal(board.shape, 'free');
  assert.equal(board.nodes[0].color, 'butter');
  assert.equal(board.nodes[1].icon, 'dot');
  assert.equal(board.nodes[1].status, 'todo');
  assert.deepEqual(board.edges, []);
});

/* ----------------------------- layout ----------------------------- */

test('route: stages are ordered, markers match stages, every box is finite', () => {
  const layout = C.layoutBoard(DEMO);
  assert.equal(layout.route.length, 6);
  assert.deepEqual(layout.stages, ['s-permit', 's-budget', 's-menu', 's-prices', 's-practice', 's-open']);
  assert.deepEqual(layout.route.map(p => p.id), layout.stages);
  assert.equal(layout.stageNumbers['s-open'], 6);
  for (const id in layout.boxes) {
    const b = layout.boxes[id];
    for (const key of ['x', 'y', 'w', 'h']) assert.ok(Number.isFinite(b[key]), `${id}.${key} is not finite`);
  }
});

test('route: route line is left to right and nothing climbs into the title band', () => {
  const layout = C.layoutBoard(DEMO);
  for (let i = 1; i < layout.route.length; i++) {
    assert.ok(layout.route[i].x > layout.route[i - 1].x, 'markers run left to right');
  }
  for (const id in layout.boxes) {
    const b = layout.boxes[id];
    assert.ok(b.y >= C.SPACE.originY - 1, `${id} starts at y=${b.y}, above the content band`);
  }
  assert.ok(layout.title.y + layout.title.h <= C.SPACE.originY + 12, 'title box clears the content band');
});

test('route: below-stacked children start under the route marker, above-stacked end above the stage', () => {
  const layout = C.layoutBoard(DEMO);
  const permitStage = layout.boxes['s-permit'];
  const markerY = layout.route.find(p => p.id === 's-permit').y;
  const below = layout.boxes['card-council'];
  assert.ok(below.y > markerY, 'card under the stage starts below the route marker');
  const above = layout.boxes['n-market'];
  assert.ok(above.y + above.h < permitStage.y, 'note above the stage ends above the stage card');
});

test('route: a pinned node keeps its coordinates and siblings stay put', () => {
  const pinned = clone(DEMO);
  pinned.nodes.find(n => n.id === 'n-market').x = 900;
  pinned.nodes.find(n => n.id === 'n-market').y = 900;
  const base = C.layoutBoard(DEMO);
  const layout = C.layoutBoard(pinned);
  assert.equal(layout.boxes['n-market'].x, 900);
  assert.equal(layout.boxes['n-market'].y, 900);
  assert.equal(layout.boxes['n-licence'].x, base.boxes['n-licence'].x);
  assert.equal(layout.boxes['n-licence'].y, base.boxes['n-licence'].y);
  assert.equal(layout.boxes['s-permit'].x, base.boxes['s-permit'].x);
});

test('columns: columns run left to right, children sit inside their column', () => {
  const layout = C.layoutBoard(COLUMNS);
  const a = layout.boxes['col-a'], b = layout.boxes['col-b'], c = layout.boxes['col-c'];
  assert.ok(a.x < b.x && b.x < c.x);
  for (const id of ['a1', 'a2', 'a3']) {
    const kid = layout.boxes[id];
    assert.ok(kid.x >= a.x && kid.x + kid.w <= a.x + a.w + 0.01, `${id} inside column A horizontally`);
    assert.ok(kid.y >= a.y + C.SPACE.columnHead, `${id} below the column header`);
    assert.ok(kid.y + kid.h <= a.y + a.h + 0.01, `${id} inside column A vertically`);
  }
  assert.ok(layout.boxes['a1'].y < layout.boxes['a2'].y && layout.boxes['a2'].y < layout.boxes['a3'].y);
});

test('map: frames wrap their members and frames do not overlap', () => {
  const layout = C.layoutBoard(MAP);
  const frames = ['f-client', 'f-core', 'f-billing'];
  for (const fid of frames) {
    const f = layout.boxes[fid];
    for (const n of MAP.nodes.filter(x => x.parent === fid)) {
      const b = layout.boxes[n.id];
      assert.ok(b.x >= f.x && b.x + b.w <= f.x + f.w + 0.01, `${n.id} inside ${fid} horizontally`);
      assert.ok(b.y >= f.y + C.SPACE.frameHead - 30, `${n.id} below the frame tab`);
      assert.ok(b.y + b.h <= f.y + f.h + 0.01, `${n.id} inside ${fid} vertically`);
    }
  }
  assert.ok(layout.boxes['f-client'].x < layout.boxes['f-core'].x);
  assert.ok(layout.boxes['f-core'].x < layout.boxes['f-billing'].x);
});

test('layout is deterministic', () => {
  assert.deepEqual(C.layoutBoard(clone(DEMO)).boxes, C.layoutBoard(clone(DEMO)).boxes);
});

test('edge geometry returns a cubic path and a midpoint between the boxes', () => {
  const layout = C.layoutBoard(MAP);
  const geo = C.curveBetween(layout.boxes.web, layout.boxes.api);
  assert.match(geo.d, /^M .* C .*, .*, .*$/);
  assert.ok(geo.mid.x > layout.boxes.web.x && geo.mid.x < layout.boxes.api.x + layout.boxes.api.w);
  const route = C.routePath(C.layoutBoard(DEMO).route);
  assert.match(route, /^M /);
  assert.ok(C.routePath([]) === '');
});

/* ----------------------------- validation ----------------------------- */

test('validateBoard reports real errors and useful warnings', () => {
  const bad = clone(DEMO);
  bad.nodes.push({ id: 's-permit', kind: 'stage', title: 'Duplicate' });
  bad.nodes.push({ id: 'orphan', kind: 'note', parent: 'missing', text: 'x' });
  bad.edges.push({ id: 'e1', from: 'nope', to: 's-permit' });
  bad.proposals.push({ id: 'p9', kind: 'group', title: 'Bad target', targets: ['missing'] });
  const result = C.validateBoard(bad);
  const errors = result.errors.join('\n');
  assert.match(errors, /duplicate node id "s-permit"/);
  assert.match(errors, /orphan: parent "missing" does not exist/);
  assert.match(errors, /e1: from "nope" does not exist/);
  assert.match(errors, /p9: target "missing" does not exist/);

  const warn = clone(DEMO);
  warn.nodes.find(n => n.id === 'card-council').sources = [];
  warn.nodes.push({ id: 'half', kind: 'note', text: 'Half pinned', x: 80 });
  warn.nodes.find(n => n.id === 'n-market').text = 'x'.repeat(300);
  const warnings = C.validateBoard(warn).warnings.join('\n');
  assert.match(warnings, /DELIVERED card has no sources/);
  assert.match(warnings, /set both x and y/);
  assert.match(warnings, /note text is long/);
});

test('validateBoard flags overlapping boxes', () => {
  const board = clone(DEMO);
  board.nodes.find(n => n.id === 'n-market').x = 80;
  board.nodes.find(n => n.id === 'n-market').y = 150;
  board.nodes.find(n => n.id === 'n-licence').x = 80;
  board.nodes.find(n => n.id === 'n-licence').y = 150;
  const warnings = C.validateBoard(board).warnings.join('\n');
  assert.match(warnings, /overlaps/);
});

/* ----------------------------- proposals ----------------------------- */

function proposalState() {
  return C.normalizeBoard(clone(DEMO));
}

test('accept and revert a group proposal', () => {
  const state = proposalState();
  assert.equal(C.acceptProposal(state, 'p1'), true);
  const frame = state.nodes.find(n => n.kind === 'frame' && n.id !== 'f-none');
  assert.ok(frame);
  assert.deepEqual(frame.members.sort(), ['n-licence', 'n-market']);
  assert.equal(state.proposals.find(p => p.id === 'p1').status, 'accepted');
  const layout = C.layoutBoard(state);
  const fb = layout.boxes[frame.id];
  for (const id of frame.members) {
    const b = layout.boxes[id];
    assert.ok(b.x >= fb.x && b.x + b.w <= fb.x + fb.w && b.y >= fb.y && b.y + b.h <= fb.y + fb.h, `${id} sits inside the accepted frame`);
  }
  assert.deepEqual(C.validateBoard(state).errors, [], 'accepted frame stays valid');
  assert.equal(C.acceptProposal(state, 'p1'), false, 'accepting twice is a no-op');
  assert.equal(C.revertProposal(state, 'p1'), true);
  assert.equal(state.nodes.some(n => n.id === frame.id), false, 'revert removes the created frame');
  assert.equal(state.proposals.find(p => p.id === 'p1').status, 'open');
});

test('accept and revert owner, rename and status proposals restore the old field', () => {
  const state = proposalState();
  C.acceptProposal(state, 'p2');
  assert.equal(state.nodes.find(n => n.id === 'n-loadin').owner, 'Priya');
  C.revertProposal(state, 'p2');
  assert.equal('owner' in state.nodes.find(n => n.id === 'n-loadin'), false);

  C.acceptProposal(state, 'p4');
  assert.equal(state.nodes.find(n => n.id === 's-prices').title, 'Price the menu');
  C.revertProposal(state, 'p4');
  assert.equal(state.nodes.find(n => n.id === 's-prices').title, 'Set the prices');

  state.proposals.push({ id: 'pst', kind: 'status', title: 'Mark done', targets: ['s-open'], payload: { status: 'done' }, status: 'open' });
  C.acceptProposal(state, 'pst');
  assert.equal(state.nodes.find(n => n.id === 's-open').status, 'done');
  C.revertProposal(state, 'pst');
  assert.equal(state.nodes.find(n => n.id === 's-open').status, 'todo');
});

test('accept and revert action, add and link proposals', () => {
  const state = proposalState();
  const before = state.nodes.length;
  C.acceptProposal(state, 'p3');
  const action = state.nodes[state.nodes.length - 1];
  assert.equal(action.kind, 'note');
  assert.equal(action.parent, 's-permit');
  assert.equal(action.check, false);
  C.revertProposal(state, 'p3');
  assert.equal(state.nodes.length, before);

  C.acceptProposal(state, 'p6');
  assert.ok(state.nodes.find(n => n.id === 'n-reader'));
  C.revertProposal(state, 'p6');
  assert.equal(state.nodes.some(n => n.id === 'n-reader'), false);

  C.acceptProposal(state, 'p5');
  const edge = state.edges[state.edges.length - 1];
  assert.equal(edge.from, 'card-price');
  assert.equal(edge.to, 'card-signs');
  assert.equal(edge.label, 'Prices feed the board');
  C.revertProposal(state, 'p5');
  assert.equal(state.edges.some(e => e.id === edge.id), false);
});

test('locked nodes are left alone by suggestions that would change them', () => {
  const state = proposalState();
  state.nodes.find(n => n.id === 'n-loadin').locked = true;
  assert.equal(C.acceptProposal(state, 'p2'), false);
  assert.equal(state.proposals.find(p => p.id === 'p2').status, 'open');
  assert.equal('owner' in state.nodes.find(n => n.id === 'n-loadin'), false);
  const decided = C.normalizeBoard(clone(MAP));
  decided.nodes.find(n => n.id === 'queue').locked = true;
  const statusState = clone(decided);
  statusState.proposals.push({ id: 'pl', kind: 'rename', title: 'Rename queue', targets: ['queue'], payload: { title: 'Orders queue' }, status: 'open' });
  assert.equal(C.acceptProposal(statusState, 'pl'), false);
  assert.equal(statusState.nodes.find(n => n.id === 'queue').title, 'Order queue');
  assert.equal(C.acceptProposal(statusState, 'p1'), false, 'renaming a locked target is skipped, not applied');
  state.nodes.find(n => n.id === 'n-loadin').locked = false;
  assert.equal(C.acceptProposal(state, 'p2'), true);
  assert.equal(state.nodes.find(n => n.id === 'n-loadin').owner, 'Priya');
});

test('accept and revert a question proposal, and a proposal anchored to an edge', () => {
  const state = proposalState();
  const before = state.nodes.length;
  state.proposals.push({
    id: 'pq', kind: 'question', title: 'What if the API times out?',
    detail: 'Adds an open question near the price card.', targets: ['card-price'],
    payload: { text: 'What if the API times out between review and confirm?', parent: 'card-price' },
    edge: 'e-price-feed', status: 'open'
  });
  assert.deepEqual(C.validateBoard(state).errors, []);
  assert.equal(C.acceptProposal(state, 'pq'), true);
  const question = state.nodes[state.nodes.length - 1];
  assert.equal(question.kind, 'note');
  assert.equal(question.color, 'peach');
  assert.equal(question.parent, 'card-price');
  C.revertProposal(state, 'pq');
  assert.equal(state.nodes.length, before);

  const bad = proposalState();
  bad.proposals.push({ id: 'pe', kind: 'question', title: 'Orphan', targets: [], edge: 'missing-edge', payload: {} });
  assert.match(C.validateBoard(bad).errors.join('\n'), /edge "missing-edge" does not exist/);
});

test('dismiss and reopen a proposal', () => {
  const state = proposalState();
  assert.equal(C.dismissProposal(state, 'p1'), true);
  assert.equal(state.proposals.find(p => p.id === 'p1').status, 'dismissed');
  assert.equal(C.dismissProposal(state, 'p1'), false);
  assert.equal(C.revertProposal(state, 'p1'), true);
  assert.equal(state.proposals.find(p => p.id === 'p1').status, 'open');
});

test('accepted, reverted and dismissed states match the source exactly', () => {
  const state = proposalState();
  const original = C.normalizeBoard(clone(DEMO));
  for (const id of ['p1', 'p2', 'p3', 'p4', 'p5', 'p6']) {
    C.acceptProposal(state, id);
    C.revertProposal(state, id);
  }
  assert.deepEqual(state, original);
});

/* ----------------------------- diff/brief ----------------------------- */

test('diffState names each kind of human change', () => {
  const before = C.normalizeBoard(clone(DEMO));
  const after = C.normalizeBoard(clone(DEMO));
  after.title = 'Coffee cart, week five';
  after.nodes.find(n => n.id === 'n-loadin').check = true;
  after.nodes.find(n => n.id === 's-open').x = 200;
  after.nodes.find(n => n.id === 's-open').y = 200;
  after.nodes.find(n => n.id === 'n-weather').text = 'Check rain and pack the awning.';
  after.nodes = after.nodes.filter(n => n.id !== 'n-weather');
  after.nodes.push({ id: 'new-note', kind: 'note', text: 'Book the van' });
  after.proposals.find(p => p.id === 'p2').status = 'accepted';
  after.nodes.find(n => n.id === 'n-market').locked = true;
  after.messages.push({ id: 'm-9', role: 'human', text: 'Move the load-in to Priya', about: ['n-loadin'], shape: 'route' });

  const diff = C.diffState(before, after);
  assert.equal(C.isEmptyDiff(diff), false);
  assert.deepEqual(diff.title, { from: 'Saturday coffee cart, five-week launch', to: 'Coffee cart, week five' });
  assert.deepEqual(diff.moved.map(m => m.id), ['s-open']);
  assert.deepEqual(diff.deleted.map(d => d.id), ['n-weather']);
  assert.deepEqual(diff.checked.map(c => c.id), ['n-loadin']);
  assert.deepEqual(diff.added.map(a => a.id), ['new-note']);
  assert.deepEqual(diff.accepted.map(a => a.id), ['p2']);
  assert.equal(diff.messages.length, 1);
  assert.equal(diff.messages[0].shape, 'route');
  assert.ok(diff.edited.some(e => e.id === 'n-market' && e.fields.includes('locked')));
  const lines = C.summarizeDiff(diff).join('\n');
  assert.match(lines, /message from human/);
  assert.match(lines, /accepted suggestions: p2/);
  assert.match(lines, /added note: new-note/);
  assert.equal(C.isEmptyDiff(C.diffState(before, clone(DEMO))), true);
});

test('buildBrief counts stages, actions, deliveries and questions', () => {
  const brief = C.buildBrief(DEMO);
  assert.equal(brief.stagesTotal, 6);
  assert.equal(brief.stagesDone, 3);
  assert.equal(brief.actionsTotal, 4);
  assert.equal(brief.actionsDone, 0);
  assert.equal(brief.delivered.length, 3);
  assert.equal(brief.openProposals, 7);
  assert.equal(brief.next, 'stage: Set the prices');
  assert.match(brief.text, /# Saturday coffee cart, five-week launch/);
  assert.match(brief.text, /3 of 6 stages done/);
  assert.match(brief.text, /## Delivered/);
  assert.match(brief.text, /richmond\.gov\.uk/);
});

test('Edit and Enter open the editor panel for notes and cards alike', () => {
  const ui = readFileSync(join(SKILL, 'assets', 'whiteboard.js'), 'utf8');
  assert.ok(ui.includes("function editSelected() {\n    if (selection.size || selectedEdge) openDrawer('inspector');\n  }"), 'Edit opens the editor panel for any single selection or edge');
  assert.ok(ui.includes("if (n.kind === 'text' || n.kind === 'note') return 'text';"), 'a note edits its text field, not a missing title');
  assert.ok(ui.includes("if (act === 'edit') { openDrawer('inspector'); return; }"), 'the context menu opens the editor panel');
  assert.ok(ui.includes('data-open-inspector'), 'owner and footer lines open the editor panel on double-click');
  const html = readFileSync(join(SKILL, 'assets', 'shell.html'), 'utf8');
  assert.match(html, /data-sel="edit"[^>]*title="Open the editor \(Enter\)"/, 'the selection bar Edit button says what it opens');
});

test('hand back does not reuse the browser save shortcut', () => {
  const files = [
    'SKILL.md', 'references/interaction.md', 'references/board-spec.md', 'references/layout.md',
    'assets/whiteboard.js', 'assets/shell.html', 'assets/demo.board.json', 'scripts/board.mjs'
  ];
  for (const rel of files) {
    const text = readFileSync(join(SKILL, rel), 'utf8');
    assert.ok(!/⌘S|Cmd\/Ctrl\+S/.test(text), `${rel} still names the browser save shortcut`);
  }
  const ui = readFileSync(join(SKILL, 'assets', 'whiteboard.js'), 'utf8');
  assert.ok(ui.includes("mod && key === 'Enter'"), 'window keydown binds mod+Enter to hand back');
  assert.ok(ui.includes("e.key === 'Enter' && (e.metaKey || e.ctrlKey)"), 'composer keys mod+Enter to hand back');
  assert.ok(ui.includes("[['⌘', '↵'], 'Open the Build this panel']"), 'shortcut sheet lists mod+Enter');
});

test('the collaboration layer is wired: quick actions, walkthrough, diff overlay, staging, cover note', () => {
  const ui = readFileSync(join(SKILL, 'assets', 'whiteboard.js'), 'utf8');
  const html = readFileSync(join(SKILL, 'assets', 'shell.html'), 'utf8');
  const css = readFileSync(join(SKILL, 'assets', 'whiteboard.css'), 'utf8');
  for (const needle of [
    'function renderQuickActions()',
    'function promoteSelection()',
    'function startWalkthrough()',
    'function applyWalkthrough()',
    'function computeDiffOverlay()',
    'function applyDiffOverlay()',
    'function showHistoryDiff(index)',
    'function isProposalLocked(p)',
    'function renderStaging()',
    'payload.note = cover',
    'data-act="diff-history"',
    'data-act="diff-source"'
  ]) assert.ok(ui.includes(needle), `whiteboard.js is missing ${needle}`);
  assert.ok(ui.includes('handbackBtn.className = `pill ${dirty ? (open === 0 ? \'pill-primary\' : \'pill-attention\') : \'pill-quiet\'}`'), 'Hand back button state follows changes and open suggestions');
  assert.ok(ui.includes('sc-lock'), 'locked suggestions render a lock instead of accept');
  assert.ok(html.includes('id="composer-quick"') && html.includes('id="staging-zone"') && html.includes('id="diff-bar"') && html.includes('id="walkthrough-bar"'), 'shell carries the new overlays');
  assert.ok(css.includes('transform: scale(var(--inv-scale, 1))'), 'suggestion chips keep a fixed screen size');
  assert.ok(css.includes('.canvas[data-zoom="far"] .kind-card'), 'semantic zoom rules exist');
  assert.ok(css.includes('.diff-ghost') && css.includes('body.walkthrough .node:not(.walkthrough-current)'), 'diff and walkthrough styles exist');
});

test('Build this opens a human review panel before anything is sent', () => {
  const ui = readFileSync(join(SKILL, 'assets', 'whiteboard.js'), 'utf8');
  const html = readFileSync(join(SKILL, 'assets', 'shell.html'), 'utf8');
  assert.ok(ui.includes('function openHandbackPanel()'), 'a panel opener exists');
  assert.ok(ui.includes("handbackBtn.addEventListener('click', openHandbackPanel)"), 'the button opens the panel');
  assert.ok(!ui.includes("handbackBtn.addEventListener('click', handback)"), 'the button does not download on one click');
  assert.ok(ui.includes("drawerTitle.textContent = 'Build this'"), 'the panel is named Build this');
  assert.ok(ui.includes('Show technical details'), 'paths, JSON and clipboard live under a technical details toggle');
  assert.ok(ui.includes('You have ${openProps.length} unreviewed suggestion'), 'the panel warns about unreviewed suggestions');
  assert.ok(ui.includes('data-act="accept-all"') && ui.includes('data-act="dismiss-all"') && ui.includes('data-act="leave-open"'), 'the warning offers include, dismiss and leave open');
  assert.ok(ui.includes('data-act="confirm-handback"'), 'the panel has an explicit confirm');
  assert.ok(ui.includes('data-act="copy-handback"'), 'the technical details can copy the JSON');
  assert.match(html, /id="handback-btn"[^>]*>Build this</, 'the primary button says Build this');
  assert.ok(!/id="handback-btn"[^>]*>Hand back/.test(html), 'the primary UI drops hand back jargon');
});

test('locks, outline zoom, history and on-canvas suggestions are wired', () => {
  const ui = readFileSync(join(SKILL, 'assets', 'whiteboard.js'), 'utf8');
  assert.ok(ui.includes('function toggleLock()'), 'lock toggle exists');
  assert.ok(ui.includes("btn('lock').textContent = allLocked ? 'Unlock' : 'Lock'"), 'selection bar names the lock state');
  assert.ok(ui.includes('canvasEl.dataset.zoom = far ? \'far\' : \'near\''), 'semantic zoom level is set from scale');
  assert.ok(ui.includes('function restoreHistory(index)'), 'history can restore a snapshot');
  assert.ok(ui.includes('function suggestionChipsHTML(boxes)'), 'suggestions render on the canvas');
  assert.ok(ui.includes('data-act="accept-proposal"') && ui.includes('data-act="dismiss-proposal"'), 'canvas chips accept and dismiss');
  assert.ok(ui.includes("if (clickedNode && clickedNode.locked)"), 'locked nodes cannot be dragged');
});

/* ----------------------------- round 3 features ----------------------------- */

test('chooseOption archives siblings and locks the chosen public interface', () => {
  const state = C.normalizeBoard(clone(FORK));
  assert.equal(C.chooseOption(state, 'f-a'), true);
  const a = state.nodes.find(n => n.id === 'f-a');
  const b = state.nodes.find(n => n.id === 'f-b');
  assert.equal(a.chosen, true);
  assert.equal(a.locked, true);
  assert.equal(a.interfaceLocked, true);
  assert.equal(b.archived, true);
  assert.equal(b.chosen, undefined);
  assert.equal(state.nodes.find(n => n.id === 'c-card').interfaceLocked, true);
  assert.equal(C.chooseOption(state, 'missing'), false);
});

test('sandbox, option frames, ghost notes and new card fields normalize and diff', () => {
  const board = C.normalizeBoard(clone(FORK));
  const sandbox = board.nodes.find(n => n.id === 's-live');
  assert.equal(sandbox.kind, 'sandbox');
  assert.equal(sandbox.sandboxFrame, 'desktop');
  assert.ok(sandbox.variants.b.includes('Option B'));
  assert.equal(board.nodes.find(n => n.id === 'n-ghost').ghost, true);
  assert.equal(board.readOnly, true);
  assert.deepEqual(board.walkthrough, ['c-card', 'c-risk']);
  const changed = clone(FORK);
  changed.nodes.find(n => n.id === 'c-card').interface = 'start(job, options)\nstop()';
  const diff = C.diffState(FORK, changed);
  assert.equal(diff.edited.length, 1);
  assert.ok(diff.edited[0].fields.includes('interface'));
  const missing = C.validateBoard({ id: 'x', title: 'X', shape: 'free', nodes: [{ id: 's', kind: 'sandbox', title: 'Empty' }] });
  assert.ok(missing.warnings.some(w => w.includes('sandbox has no html preview')));
  const noGroup = C.validateBoard({ id: 'x', title: 'X', shape: 'free', nodes: [{ id: 'f', kind: 'frame', title: 'A', optionKey: 'A' }] });
  assert.ok(noGroup.warnings.some(w => w.includes('option frame needs optionGroup')));
});

test('the UI exposes the calm top bar, lenses, empty state, previews, pins and focus', () => {
  const ui = readFileSync(join(SKILL, 'assets', 'whiteboard.js'), 'utf8');
  const html = readFileSync(join(SKILL, 'assets', 'shell.html'), 'utf8');
  const css = readFileSync(join(SKILL, 'assets', 'whiteboard.css'), 'utf8');
  for (const needle of [
    'function setLens(', "suggestBtn.hidden = open === 0", "handbackBtn.textContent = dirty ? `Build this · ${changes}` : 'Build this'",
    'function renderEmptyState()', 'function startFromStarter(', 'function sandboxHTML(', 'function sandboxVariants(',
    'function chooseOptionById(', 'function openPinPopover(', 'function submitPinPopover(', 'function sandboxAtPoint(',
    'function focusNode(', 'function focusEdge(', 'function focusProposal(', 'function applyTrace(', 'function setTrace(',
    'function previewGroup(', 'function applyGroupPreview(', 'function discardGroupPreview(', 'function renderGroupPreview(',
    'function startEdgeEdit(', 'function finishEdgeEdit(', 'function openQuickCreate(', 'function closeQuickCreate(',
    'function recordSourceMeta()', 'function startSourcePolling()', 'function syncNow()', 'function showAgentTurnToast(',
    'data-pin-overlay', 'data-pin-preview', 'data-variant', 'data-frame', 'data-pin-dot', 'data-code-toggle',
    '/sync', '/sources', 'Show technical details', 'View only', 'Connected', 'Offline — copy summary',
    "prompt('Why is this shallow?'", "prompt('Find leaks'", "prompt('Preview UI'", "prompt('2 architecture options'", "prompt('Turn into flow'",
    "local('Group these', 'group')", 'titleInput.readOnly = !canEdit()'
  ]) assert.ok(ui.includes(needle), `whiteboard.js is missing ${needle}`);
  for (const needle of [
    'id="lens-switch"', 'data-lens="build"', 'data-lens="flow"', 'data-lens="risks"', 'id="empty-state"', 'data-starter="brainstorm"',
    'data-starter="flow"', 'data-starter="map"', 'id="group-bar"', 'data-group-act="apply"', 'data-group-act="discard"',
    'id="quick-create"', 'id="pin-popover"', 'id="pin-text"', 'id="trace-hint"', 'id="edge-label-editor"',
    'id="view-toggle"', 'id="board-meta"', 'id="group-preview-layer"', 'Enter adds a message · ⌘↵ Build this · text here becomes a cover note'
  ]) assert.ok(html.includes(needle), `shell.html is missing ${needle}`);
  for (const needle of [
    '.lens-switch', '.empty-state', '.starter-chip', '.sandbox-card', '.sandbox-variants', '.variant-btn', '.option-frame',
    '.node.option-archived', '.pin-overlay', '.pin-dot', '.trace-in', '.trace-out', '.dep-summary',
    '.card-contract', '.code-detail', '.code-toggle', '.role-badge', '.group-preview-box', '.tech-details',
    '.canvas[data-level="0"]', '.canvas[data-level="1"]', '.canvas[data-level="2"]', '.canvas[data-level="3"]',
    'body[data-lens="flow"]', 'body[data-lens="risks"]', 'body[data-readonly="1"]', '.composer .staging-zone'
  ]) assert.ok(css.includes(needle), `whiteboard.css is missing ${needle}`);
  assert.ok(!/id="history-btn"|id="diff-btn"|id="walkthrough-btn"|id="brief-btn"|id="theme-btn"/.test(html), 'secondary actions moved under the menu');
  assert.ok(html.includes('data-act="history"') && html.includes('data-act="diff"') && html.includes('data-act="walkthrough"') && html.includes('data-act="brief"'), 'menu carries history, diff, walkthrough and brief');
  assert.ok(ui.includes("if (!canEdit())") || ui.includes('guardEdit()'), 'read-only writes are guarded');
  assert.ok(ui.includes('function zoomLevel()') && ui.includes('if (scale < 0.45) return 0;') && ui.includes('if (scale < 0.75) return 1;') && ui.includes('if (scale < 1.10) return 2;'), 'four disclosure layers come from scale');
  assert.ok(ui.includes("el.offsetHeight"), 'visible card heights are measured for edge and chip rerouting');
  assert.ok(ui.includes("canvasEl.dataset.level = String(zoomLevel())"), 'disclosure layer is set on the canvas');
  assert.ok(ui.includes("if (state.brief && state.brief.pinned) openDrawer('brief')"), 'a pinned brief opens with the page');
  assert.ok(ui.includes('composerEl.insertBefore(stagingZone, composerEl.firstChild)'), 'staging sits near the prompt bar');
});

/* ----------------------------- CLI ----------------------------- */

const tmp = mkdtempSync(join(tmpdir(), 'jnk-whiteboard-test-'));

test('board.mjs check exits 0 on a valid board and 1 on a broken one', () => {
  const good = runCli(['check', join(SKILL, 'assets', 'demo.board.json')]);
  assert.equal(good.code, 0, good.err);
  assert.match(good.out, /ok\s+coffee-cart-launch/);
  const badFile = join(tmp, 'bad.board.json');
  writeFileSync(badFile, JSON.stringify({ id: 'bad', title: 'Bad', nodes: [{ id: 'a', kind: 'note', parent: 'ghost' }] }));
  const bad = runCli(['check', badFile]);
  assert.equal(bad.code, 1);
  assert.match(bad.err, /parent "ghost" does not exist/);
});

test('board.mjs build writes one self-contained page with the board inlined', () => {
  const out = join(tmp, 'demo.html');
  const result = runCli(['build', join(SKILL, 'assets', 'demo.board.json'), '--out', out]);
  assert.equal(result.code, 0, result.err);
  const html = readFileSync(out, 'utf8');
  assert.ok(html.length > 60000, 'page carries the engine');
  assert.ok(html.includes('"id":"coffee-cart-launch"'), 'board JSON is inlined');
  assert.ok(!html.includes('/*__STYLE__*/') && !html.includes('/*__CORE__*/') && !html.includes('/*__UI__*/'), 'all slots filled');
  assert.ok(!html.includes('__BOARD_JSON__') && !html.includes('__SOURCE_REV__') && !html.includes('__BOARD_META__'), 'no template tokens left');
  assert.ok(!/<script[^>]+src=/i.test(html), 'no external scripts');
  assert.ok(!/<link[^>]+stylesheet/i.test(html), 'no external stylesheets');
  assert.ok(html.includes('data-source-rev='), 'page carries a source hash');
});

test('board.mjs apply folds a handback in, bumps rev, and prints the changes', () => {
  const boardPath = join(tmp, 'coffee.board.json');
  writeFileSync(boardPath, JSON.stringify(DEMO, null, 2));
  const state = clone(DEMO);
  state.proposals.find(p => p.id === 'p2').status = 'accepted';
  state.nodes.find(n => n.id === 'n-loadin').owner = 'Priya';
  state.messages.push({ id: 'm-2', role: 'human', text: 'Priya owns the load-in', about: ['n-loadin'], at: 1 });
  const handback = {
    board: 'coffee-cart-launch',
    rev: 1,
    exportedAt: '2026-12-19T09:00:00.000Z',
    state,
    note: 'Ready for implementation',
    changes: C.diffState(C.normalizeBoard(DEMO), C.normalizeBoard(state))
  };
  const handbackPath = join(tmp, 'coffee.handback.json');
  writeFileSync(handbackPath, JSON.stringify(handback));
  const result = runCli(['apply', boardPath, handbackPath]);
  assert.equal(result.code, 0, result.err);
  assert.match(result.out, /rev 2/);
  assert.match(result.out, /accepted suggestions: p2/);
  assert.match(result.out, /message from human: "Priya owns the load-in"/);
  assert.match(result.out, /cover note from the human: "Ready for implementation"/);
  const next = JSON.parse(readFileSync(boardPath, 'utf8'));
  assert.equal(next.rev, 2);
  assert.equal(next.nodes.find(n => n.id === 'n-loadin').owner, 'Priya');
  assert.equal(next.messages.length, 2);
  assert.equal(C.validateBoard(next).errors.length, 0);

  const again = runCli(['apply', boardPath, handbackPath]);
  assert.equal(again.code, 1);
  assert.match(again.err, /already applied/);
});

test('board.mjs apply rejects a handback for another board', () => {
  const boardPath = join(tmp, 'other.board.json');
  writeFileSync(boardPath, JSON.stringify({ ...COLUMNS, id: 'other-board' }));
  const handbackPath = join(tmp, 'other.handback.json');
  writeFileSync(handbackPath, JSON.stringify({ board: 'different', state: COLUMNS, changes: {} }));
  const result = runCli(['apply', boardPath, handbackPath]);
  assert.equal(result.code, 1);
  assert.match(result.err, /handback is for board/);
});

test('board.mjs build embeds source hashes and code peeks from disk', () => {
  const out = join(tmp, 'fork.html');
  const result = runCli(['build', join(SKILL, 'scripts', 'fixtures', 'fork.board.json'), '--out', out]);
  assert.equal(result.code, 0, result.err);
  const html = readFileSync(out, 'utf8');
  const metaMatch = html.match(/<script id="board-meta" type="application\/json">([\s\S]*?)<\/script>/);
  assert.ok(metaMatch, 'board meta script is present');
  const meta = JSON.parse(metaMatch[1].replace(/\\u003c/g, '<'));
  assert.match(meta.sources['c-card'], /^[a-f0-9]{16}$/);
  assert.match(meta.sources['c-risk'], /^[a-f0-9]{16}$/);
  assert.match(meta.snippets['c-card'].text, /function chooseOption/);
  assert.match(meta.snippets['c-risk'].text, /name: jnk-whiteboard/);
  const missingBoard = clone(FORK);
  missingBoard.id = 'missing-src';
  missingBoard.nodes.find(n => n.id === 'c-card').sources[0].path = 'no/such/file.js';
  const missingPath = join(tmp, 'missing.board.json');
  writeFileSync(missingPath, JSON.stringify(missingBoard));
  const built = runCli(['build', missingPath, '--out', join(tmp, 'missing.html')]);
  assert.match(built.out, /warn\s+c-card: source file not found: no\/such\/file\.js/);
});

test('board.mjs serve wires live sync and source polling routes', () => {
  const cli = readFileSync(join(SKILL, 'scripts', 'board.mjs'), 'utf8');
  for (const needle of ["url.pathname === '/sources'", "url.pathname === '/sync'", 'collectSourceMeta', "'/handback'"]) {
    assert.ok(cli.includes(needle), `board.mjs is missing ${needle}`);
  }
  const html = readFileSync(join(SKILL, 'assets', 'shell.html'), 'utf8');
  assert.ok(html.includes('__BOARD_META__'), 'shell carries the board meta slot');
});

/* ----------------------------- done ----------------------------- */

if (existsSync(join(tmp, 'demo.html'))) {
  // keep the temp dir until the process ends; nothing to clean by hand
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
