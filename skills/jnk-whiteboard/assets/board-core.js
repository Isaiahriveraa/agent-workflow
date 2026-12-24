/*
 * jnk-whiteboard core.
 *
 * Pure board model: defaults, deterministic auto-layout, validation,
 * proposal accept/revert, state diff and brief. No DOM, no browser APIs.
 * The page (whiteboard.js) and the CLI (scripts/board.mjs) both load this
 * one file, so what the checker measures is what the canvas draws.
 *
 * Classic script: the browser reads globalThis.BoardCore, Node reads
 * module.exports through createRequire.
 */
(function (root) {
  'use strict';

  const SHAPES = ['route', 'columns', 'map', 'free'];
  const KINDS = ['stage', 'note', 'card', 'text', 'column', 'node', 'frame', 'sandbox'];
  const PROPOSAL_KINDS = ['group', 'owner', 'action', 'question', 'rename', 'link', 'add', 'status'];
  const COLORS = ['peach', 'butter', 'mint', 'sky', 'lilac', 'rose', 'paper'];
  const STAMPS = ['DELIVERED', 'DRAFT', 'OPEN', 'DECIDED', 'RISK', 'QUESTION'];
  const TONES = ['neutral', 'pro', 'con', 'option'];
  const STAGE_STATUS = ['todo', 'active', 'done'];
  const ICONS = [
    'check', 'flag', 'clock', 'chart', 'coin', 'cup', 'book', 'shield',
    'pin', 'spark', 'alert', 'box', 'link', 'user', 'target', 'wrench',
    'doc', 'route', 'list', 'lightbulb', 'bug', 'rocket', 'scale', 'dot'
  ];
  const EDGE_KINDS = ['arrow', 'line', 'dotted'];
  const TEXT_SIZES = ['sm', 'md', 'lg', 'title'];

  const DEFAULTS = {
    stage: { w: 204, h: 92 },
    note: { w: 224, h: 96 },
    card: { w: 312, h: 132 },
    text: { w: 320, h: 44 },
    column: { w: 312, h: 220 },
    node: { w: 224, h: 84 },
    frame: { w: 320, h: 200 },
    sandbox: { w: 380, h: 320 }
  };

  // Spacing that the layout and the stylesheet both rely on.
  const SPACE = {
    originX: 80,
    originY: 150,
    routeY: 380,
    routeGap: 136,
    routeDrop: 64,
    routeWave: 26,
    attachGap: 34,
    columnGap: 56,
    columnHead: 76,
    columnPad: 14,
    stackGap: 12,
    frameGap: 72,
    frameHead: 52,
    framePad: 20,
    frameMemberGap: 30,
    gridW: 264,
    gridGapX: 48,
    gridGapY: 32
  };

  /* ------------------------------ helpers ------------------------------ */

  const isNum = v => typeof v === 'number' && Number.isFinite(v);
  const clone = v => JSON.parse(JSON.stringify(v));
  const round = n => Math.round(n);

  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function tilt(id) {
    return ((hash(String(id)) % 13) - 6) * 0.09;
  }

  function wrapCount(text, chars) {
    if (text === undefined || text === null || text === '') return 0;
    return String(text)
      .split('\n')
      .reduce((n, line) => n + Math.max(1, Math.ceil(line.trim().length / chars)), 0);
  }

  const charWidth = 7.3;

  function defaultSize(node) {
    const d = DEFAULTS[node.kind] || DEFAULTS.note;
    return { w: node.w || d.w, h: node.h || d.h };
  }

  function estimateHeight(node) {
    const w = node.w || (DEFAULTS[node.kind] || DEFAULTS.note).w;
    switch (node.kind) {
      case 'note': {
        const chars = Math.max(10, Math.floor((w - 36) / charWidth));
        let h = 44;
        if (node.check !== undefined) h += 22;
        h += wrapCount(node.title, chars) * 23;
        h += wrapCount(node.text || node.body, chars) * 21;
        if (node.owner || node.meta) h += 18;
        return Math.max(84, round(h));
      }
      case 'card': {
        const chars = Math.max(12, Math.floor((w - 40) / charWidth));
        let h = 44;
        if (node.icon || node.title) {
          const titleChars = Math.max(10, Math.floor((w - (node.icon ? 88 : 40)) / (charWidth + 1.4)));
          h += wrapCount(node.title, titleChars) * 24;
        }
        const lines = String(node.body || '').split('\n');
        let body = 0;
        for (const line of lines) {
          const bullet = /^\s*[-*]\s+/.test(line);
          const clean = line.replace(/\*\*/g, '').replace(/^\s*[-*]\s+/, '');
          body += Math.max(1, Math.ceil(clean.trim().length / chars)) * 21 + (bullet ? 2 : 0);
        }
        h += body;
        const sources = node.sources || [];
        if (sources.length) h += 14 + sources.length * 18;
        if (node.owner || node.stamp) h += 24;
        return Math.max(96, round(h + 10));
      }
      case 'stage': {
        const chars = Math.max(12, Math.floor((w - 32) / (charWidth + 1.4)));
        const h = 56 + wrapCount(node.title, chars) * 21;
        return Math.max(84, round(h));
      }
      case 'node': {
        const chars = Math.max(12, Math.floor((w - 74) / charWidth));
        const h = 40 + wrapCount(node.title, chars) * 20 + wrapCount(node.subtitle, chars) * 18;
        return Math.max(72, round(h));
      }
      case 'text': {
        const SIZE = { title: 30, lg: 22, sm: 14, md: 16 };
        const size = SIZE[node.size] || SIZE.md;
        const chars = Math.max(12, Math.floor(w / (size * 0.54)));
        return Math.max(34, round(14 + wrapCount(node.text || node.title, chars) * (size * 1.35)));
      }
      case 'sandbox':
        return node.h || 320;
      case 'column':
      case 'frame':
        return node.h || (DEFAULTS[node.kind] || DEFAULTS.note).h;
      default:
        return node.h || 96;
    }
  }

  function normalizeNode(raw, index) {
    const n = clone(raw);
    if (!n.kind) n.kind = 'note';
    n._i = index;
    if (n.kind === 'note' && !n.color) n.color = 'butter';
    if (n.kind === 'card' && !n.color) n.color = 'paper';
    if (n.kind === 'sandbox' && !n.color) n.color = 'paper';
    if (n.kind === 'node' && !n.color) n.color = 'sky';
    if (n.kind === 'stage' && !n.color) n.color = 'butter';
    if (n.kind === 'column' && !n.tone) n.tone = 'neutral';
    if (n.kind === 'card' && n.sources && !Array.isArray(n.sources)) n.sources = [];
    if (n.kind === 'stage' && !n.status) n.status = 'todo';
    if (n.kind === 'stage' && !n.icon) n.icon = 'dot';
    return n;
  }

  function normalizeBoard(raw) {
    const b = clone(raw || {});
    b.id = b.id || 'board';
    b.title = b.title || 'Untitled board';
    b.shape = SHAPES.includes(b.shape) ? b.shape : 'free';
    b.rev = isNum(b.rev) ? b.rev : 1;
    b.nodes = (b.nodes || []).map(normalizeNode);
    b.edges = (b.edges || []).map((e, i) => Object.assign({ id: 'e' + i, kind: 'arrow' }, e));
    b.proposals = (b.proposals || []).map((p, i) => Object.assign({ id: 'p' + i, status: 'open' }, p));
    b.messages = b.messages || [];
    b.brief = b.brief || {};
    return b;
  }

  function ordered(list) {
    return list
      .map((item, i) => ({ item, i }))
      .sort((a, b) => {
        const ao = isNum(a.item.order) ? a.item.order : a.i;
        const bo = isNum(b.item.order) ? b.item.order : b.i;
        return ao - bo || a.i - b.i;
      })
      .map(x => x.item);
  }

  /* ------------------------------ layout ------------------------------ */

  function initialBoxes(nodes) {
    const boxes = {};
    for (const n of nodes) {
      const d = defaultSize(n);
      boxes[n.id] = {
        id: n.id,
        kind: n.kind,
        x: isNum(n.x) ? n.x : undefined,
        y: isNum(n.y) ? n.y : undefined,
        w: d.w,
        h: n.h || estimateHeight(n),
        pinned: isNum(n.x) && isNum(n.y)
      };
    }
    return boxes;
  }

  function place(box, x, y, w, h) {
    if (!box.pinned) {
      if (isNum(x)) box.x = x;
      if (isNum(y)) box.y = y;
    }
    if (isNum(w) && !box.wLocked) box.w = w;
    if (isNum(h) && !box.hLocked) box.h = h;
  }

  function stageIndexMap(stages) {
    const map = {};
    stages.forEach((s, i) => { map[s.id] = i + 1; });
    return map;
  }

  function layoutRoute(nodes, boxes) {
    const stages = ordered(nodes.filter(n => n.kind === 'stage'));
    const childrenOf = {};
    for (const n of ordered(nodes)) {
      if (!n.parent) continue;
      if (!childrenOf[n.parent]) childrenOf[n.parent] = [];
      childrenOf[n.parent].push(n);
    }
    const points = [];
    let cursor = SPACE.originX;
    const stageNumbers = stageIndexMap(stages);

    // The route line sits below the tallest "above" stack so no attached
    // note ever climbs into the title band.
    let routeY = SPACE.routeY;
    stages.forEach((stage, index) => {
      const sb = boxes[stage.id];
      const kids = childrenOf[stage.id] || [];
      const above = kids.filter(k => k.side === 'above');
      const aboveH = above.length
        ? above.reduce((sum, k) => sum + boxes[k.id].h + SPACE.stackGap, 0) - SPACE.stackGap
        : 0;
      const wave = Math.sin(index * 1.15 + 0.5) * SPACE.routeWave;
      const need = SPACE.originY + 12 + SPACE.routeDrop + sb.h + (above.length ? SPACE.attachGap + aboveH : 0) - wave;
      routeY = Math.max(routeY, need);
    });

    stages.forEach((stage, index) => {
      const sb = boxes[stage.id];
      const kids = (childrenOf[stage.id] || []).filter(k => k.kind !== 'stage' && k.kind !== 'column' && k.kind !== 'frame');
      const colW = Math.max(sb.w, ...kids.map(k => boxes[k.id].w), 220);
      const cx = cursor + colW / 2;
      const autoX = cx - sb.w / 2;
      const wave = Math.sin(index * 1.15 + 0.5) * SPACE.routeWave;
      const autoStageY = routeY + wave - SPACE.routeDrop - sb.h;
      place(sb, autoX, autoStageY);

      const stageBottom = sb.y + sb.h;
      const above = kids.filter(k => k.side === 'above');
      const below = kids.filter(k => k.side !== 'above');

      // Reserve a slot for every child, including pinned ones, so
      // dragging one child does not move its siblings. Below-items start
      // past the route marker so the ribbon never cuts through them.
      let belowY = stageBottom + SPACE.routeDrop + 26;
      below.forEach(kid => {
        const kb = boxes[kid.id];
        const offset = kid.kind === 'note' ? ((hash(kid.id) % 15) - 7) : 0;
        place(kb, cx - kb.w / 2 + offset, belowY);
        belowY += kb.h + SPACE.stackGap;
      });

      if (above.length) {
        // Slots from the stage upward, keep authored order top to bottom.
        let y = sb.y - SPACE.attachGap;
        const ys = new Array(above.length);
        for (let i = above.length - 1; i >= 0; i--) {
          y -= boxes[above[i].id].h;
          ys[i] = y;
          y -= SPACE.stackGap;
        }
        above.forEach((kid, i) => {
          const kb = boxes[kid.id];
          const offset = kid.kind === 'note' ? ((hash(kid.id) % 15) - 7) : 0;
          place(kb, cx - kb.w / 2 + offset, ys[i]);
        });
      }
      const markerX = sb.x + sb.w / 2;
      const markerY = sb.y + sb.h + SPACE.routeDrop;
      points.push({ x: markerX, y: markerY, id: stage.id, index, status: stage.status || 'todo' });

      cursor += colW + SPACE.routeGap;
    });

    // Loose nodes (no structural parent): a wrapping row under the route.
    const stageIds = new Set(stages.map(s => s.id));
    const loose = ordered(nodes).filter(n =>
      n.kind !== 'stage' && n.kind !== 'column' && n.kind !== 'frame' &&
      !(n.parent && stageIds.has(n.parent)) && (n.parent ? !boxes[n.parent] : true)
    );
    let maxBottom = routeY + 80;
    for (const n of nodes) {
      const b = boxes[n.id];
      if (isNum(b.y) && n.kind !== 'stage') maxBottom = Math.max(maxBottom, b.y + b.h);
    }
    let gx = SPACE.originX;
    let gy = maxBottom + 90;
    let rowH = 0;
    for (const n of loose) {
      const b = boxes[n.id];
      if (b.x === undefined) {
        if (gx > SPACE.originX + 1500) { gx = SPACE.originX; gy += rowH + SPACE.gridGapY; rowH = 0; }
        place(b, gx, gy);
        gx += b.w + SPACE.gridGapX;
        rowH = Math.max(rowH, b.h);
      }
    }

    for (const id in boxes) {
      const b = boxes[id];
      if (b.x === undefined) b.x = SPACE.originX;
      if (b.y === undefined) b.y = SPACE.originY;
    }
    return { points, stageNumbers };
  }

  function layoutColumns(nodes, boxes) {
    const columns = ordered(nodes.filter(n => n.kind === 'column'));
    const childrenOf = {};
    for (const n of ordered(nodes)) {
      if (!n.parent) continue;
      if (!childrenOf[n.parent]) childrenOf[n.parent] = [];
      childrenOf[n.parent].push(n);
    }
    const colIds = new Set(columns.map(c => c.id));
    let cursor = SPACE.originX;
    const autoCols = [];
    for (const col of columns) {
      const cb = boxes[col.id];
      const kids = childrenOf[col.id] || [];
      const head = SPACE.columnHead + (col.subtitle ? 18 : 0);
      if (!isNum(col.x)) {
        place(cb, cursor, SPACE.originY);
        cursor += cb.w + SPACE.columnGap;
        autoCols.push(col);
      }
      let y = cb.y + head + SPACE.columnPad;
      let bottom = cb.y + head + SPACE.columnPad;
      for (const kid of kids) {
        const kb = boxes[kid.id];
        const slotH = kb.h;
        place(kb, cb.x + SPACE.columnPad, y, cb.w - SPACE.columnPad * 2);
        y += slotH + SPACE.stackGap;
        bottom = Math.max(bottom, y);
      }
      if (isNum(col.h) && col.h > 0) {
        cb.h = col.h;
      } else {
        cb.h = Math.max(120, bottom - cb.y + SPACE.columnPad - SPACE.stackGap);
      }
    }

    // Anything that is not a column or a column child sits under the columns.
    const loose = ordered(nodes).filter(n =>
      n.kind !== 'column' && !(n.parent && (colIds.has(n.parent) || (boxes[n.parent] && boxes[n.parent].kind === 'column')))
    );
    let maxBottom = 0;
    for (const col of columns) maxBottom = Math.max(maxBottom, boxes[col.id].y + boxes[col.id].h);
    let gx = SPACE.originX;
    let gy = maxBottom ? maxBottom + 84 : SPACE.originY;
    let rowH = 0;
    for (const n of loose) {
      const b = boxes[n.id];
      if (b.x === undefined) {
        if (gx > SPACE.originX + 1200) { gx = SPACE.originX; gy += rowH + SPACE.gridGapY; rowH = 0; }
        place(b, gx, gy);
        gx += b.w + SPACE.gridGapX;
        rowH = Math.max(rowH, b.h);
      }
    }
    for (const id in boxes) {
      const b = boxes[id];
      if (b.x === undefined) b.x = SPACE.originX;
      if (b.y === undefined) b.y = SPACE.originY;
    }
    return {};
  }

  function layoutMap(nodes, boxes) {
    const frames = ordered(nodes.filter(n => n.kind === 'frame'));
    const frameByMember = {};
    for (const frame of frames) {
      for (const n of nodes) {
        if (n.parent === frame.id || (frame.members || []).includes(n.id)) {
          if (n.id !== frame.id && n.kind !== 'frame') frameByMember[n.id] = frame.id;
        }
      }
    }
    const membersOf = frame => ordered(nodes.filter(n =>
      n.id !== frame.id && n.kind !== 'frame' && n.kind !== 'column' &&
      (n.parent === frame.id || (frame.members || []).includes(n.id))
    ));

    let fx = SPACE.originX;
    let fy = SPACE.originY;
    let rowH = 0;
    const maxX = 1500;

    for (const frame of frames) {
      const fb = boxes[frame.id];
      const members = membersOf(frame);
      const fw = frame.w || Math.max(...members.map(m => boxes[m.id].w + SPACE.framePad * 2), 300);
      let y = isNum(frame.y) ? frame.y : fy;
      let x = isNum(frame.x) ? frame.x : fx;
      if (!isNum(frame.x) && x + fw > SPACE.originX + maxX && x > SPACE.originX) {
        fx = SPACE.originX;
        fy += rowH + SPACE.frameGap;
        x = fx;
        y = fy;
        rowH = 0;
      }
      place(fb, x, y, fw);
      let my = y + SPACE.frameHead + SPACE.framePad;
      const innerW = fw - SPACE.framePad * 2;
      for (const m of members) {
        const mb = boxes[m.id];
        place(mb, x + SPACE.framePad, my, innerW);
        my += mb.h + SPACE.frameMemberGap;
      }
      const fh = frame.h || Math.max(140, my - y - SPACE.frameMemberGap + SPACE.framePad);
      place(fb, null, null, null, fh);
      if (!isNum(frame.x)) {
        fx += fw + SPACE.frameGap;
        rowH = Math.max(rowH, fh);
      }
    }

    const loose = ordered(nodes).filter(n =>
      n.kind !== 'frame' && n.kind !== 'column' && !frameByMember[n.id] && !(n.parent && boxes[n.parent] && boxes[n.parent].kind === 'frame')
    );
    let maxBottom = SPACE.originY - 40;
    for (const frame of frames) maxBottom = Math.max(maxBottom, boxes[frame.id].y + boxes[frame.id].h);
    let gx = SPACE.originX;
    let gy = maxBottom + 84;
    let looseRowH = 0;
    let cols = 0;
    const perRow = 4;
    for (const n of loose) {
      const b = boxes[n.id];
      if (b.x === undefined) {
        if (cols >= perRow) { cols = 0; gx = SPACE.originX; gy += looseRowH + SPACE.gridGapY; looseRowH = 0; }
        place(b, gx, gy);
        gx += Math.max(b.w, SPACE.gridW) + SPACE.gridGapX;
        looseRowH = Math.max(looseRowH, b.h);
        cols++;
      }
    }
    for (const id in boxes) {
      const b = boxes[id];
      if (b.x === undefined) b.x = SPACE.originX;
      if (b.y === undefined) b.y = SPACE.originY;
    }
    return {};
  }

  function contentBounds(boxes, title) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const id in boxes) {
      const b = boxes[id];
      minX = Math.min(minX, b.x);
      minY = Math.min(minY, b.y);
      maxX = Math.max(maxX, b.x + b.w);
      maxY = Math.max(maxY, b.y + b.h);
    }
    if (!Number.isFinite(minX)) { minX = 0; minY = 0; maxX = 640; maxY = 400; }
    const titleBox = { x: SPACE.originX, y: 44, w: Math.min(1200, Math.max(240, (title || '').length * 21)), h: 58 };
    minX = Math.min(minX, titleBox.x);
    minY = Math.min(minY, titleBox.y);
    maxX = Math.max(maxX, titleBox.x + titleBox.w);
    return { minX, minY, maxX, maxY: maxY + 40, title: titleBox };
  }

  /**
   * Position every node. Pinned nodes (x and y both numbers) keep their
   * spot; the rest are placed by the board shape. Deterministic: same
   * board, same boxes.
   */
  function layoutBoard(rawBoard) {
    const board = normalizeBoard(rawBoard);
    const nodes = board.nodes;
    const boxes = initialBoxes(nodes);
    const byId = {};
    for (const n of nodes) byId[n.id] = n;

    // Parent containers that are not laid out by the shape (route/map frames).
    let info = {};
    if (board.shape === 'route') info = layoutRoute(nodes, boxes);
    else if (board.shape === 'columns') info = layoutColumns(nodes, boxes);
    else info = layoutMap(nodes, boxes);

    // A route shape needs its stages to exist even if a frame held them.
    const stages = ordered(nodes.filter(n => n.kind === 'stage'));
    const stageNumbers = stageIndexMap(stages);
    const bounds = contentBounds(boxes, board.title);

    return {
      shape: board.shape,
      boxes,
      stages: stages.map(s => s.id),
      stageNumbers,
      route: info.points || [],
      title: bounds.title,
      bounds: { minX: bounds.minX, minY: bounds.minY, maxX: bounds.maxX, maxY: bounds.maxY }
    };
  }

  /* ---------------------------- edge geometry ---------------------------- */

  function sidePoints(box) {
    return {
      left: { x: box.x, y: box.y + box.h / 2, nx: -1, ny: 0 },
      right: { x: box.x + box.w, y: box.y + box.h / 2, nx: 1, ny: 0 },
      top: { x: box.x + box.w / 2, y: box.y, nx: 0, ny: -1 },
      bottom: { x: box.x + box.w / 2, y: box.y + box.h, nx: 0, ny: 1 }
    };
  }

  function anchors(fromBox, toBox, fromSide, toSide) {
    const a = sidePoints(fromBox);
    const b = sidePoints(toBox);
    const fcx = fromBox.x + fromBox.w / 2, fcy = fromBox.y + fromBox.h / 2;
    const tcx = toBox.x + toBox.w / 2, tcy = toBox.y + toBox.h / 2;
    const dx = tcx - fcx, dy = tcy - fcy;
    let fs = fromSide, ts = toSide;
    if (!fs) {
      if (Math.abs(dx) > Math.abs(dy) * 0.95) fs = dx > 0 ? 'right' : 'left';
      else fs = dy > 0 ? 'bottom' : 'top';
    }
    if (!ts) {
      // Prefer the side facing the source anchor.
      const p = a[fs];
      const ddx = p.x - tcx, ddy = p.y - tcy;
      if (Math.abs(ddx) > Math.abs(ddy) * 0.95) ts = ddx > 0 ? 'right' : 'left';
      else ts = ddy > 0 ? 'bottom' : 'top';
    }
    return { p1: a[fs], p2: b[ts] };
  }

  function curveBetween(fromBox, toBox, opts) {
    const o = opts || {};
    const { p1, p2 } = anchors(fromBox, toBox, o.fromSide, o.toSide);
    const dx = p2.x - p1.x, dy = p2.y - p1.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const k = Math.max(24, Math.min(170, dist * (o.curve !== undefined ? o.curve : 0.42)));
    const c1 = { x: p1.x + p1.nx * k, y: p1.y + p1.ny * k };
    const c2 = { x: p2.x + p2.nx * k, y: p2.y + p2.ny * k };
    const d = `M ${p1.x} ${p1.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${p2.x} ${p2.y}`;
    const mid = {
      x: (p1.x + 3 * c1.x + 3 * c2.x + p2.x) / 8,
      y: (p1.y + 3 * c1.y + 3 * c2.y + p2.y) / 8
    };
    return { d, mid, p1, p2 };
  }

  function routePath(points) {
    if (!points.length) return '';
    if (points.length === 1) {
      return `M ${points[0].x - 70} ${points[0].y} L ${points[0].x + 70} ${points[0].y}`;
    }
    const pts = points.slice();
    const first = pts[0], last = pts[pts.length - 1];
    let d = `M ${first.x - 80} ${first.y}`;
    d += ` C ${first.x - 40} ${first.y}, ${first.x - 20} ${first.y}, ${first.x} ${first.y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = i === 0 ? pts[0] : pts[i - 1];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = i + 2 < pts.length ? pts[i + 2] : pts[pts.length - 1];
      const c1x = p1.x + (p2.x - p0.x) / 6;
      const c1y = p1.y + (p2.y - p0.y) / 6;
      const c2x = p2.x - (p3.x - p1.x) / 6;
      const c2y = p2.y - (p3.y - p1.y) / 6;
      d += ` C ${round(c1x)} ${round(c1y)}, ${round(c2x)} ${round(c2y)}, ${round(p2.x)} ${round(p2.y)}`;
    }
    const prev = pts[pts.length - 2];
    d += ` C ${round(last.x + (last.x - prev.x) / 3)} ${round(last.y)}, ${round(last.x + (last.x - prev.x) / 3)} ${round(last.y)}, ${last.x + 70} ${round(last.y)}`;
    return d;
  }

  /* ---------------------------- validation ---------------------------- */

  function nodeLabel(n) {
    const t = n.title || n.text || n.body || n.subtitle || '';
    return String(t).replace(/\s+/g, ' ').trim().slice(0, 60) || n.id;
  }

  function validateBoard(rawBoard) {
    const errors = [];
    const warnings = [];
    const board = normalizeBoard(rawBoard);
    const ids = new Set();
    const nodesById = {};

    if (!rawBoard || typeof rawBoard !== 'object') {
      errors.push('board JSON must be an object');
      return { errors, warnings, board };
    }
    if (!rawBoard.id) errors.push('board.id is required');
    if (!rawBoard.title) errors.push('board.title is required');
    if (rawBoard.shape && !SHAPES.includes(rawBoard.shape)) {
      errors.push(`shape "${rawBoard.shape}" is not one of ${SHAPES.join(', ')}`);
    }

    for (const n of board.nodes) {
      if (!n.id) { errors.push('a node has no id'); continue; }
      if (ids.has(n.id)) errors.push(`duplicate node id "${n.id}"`);
      ids.add(n.id);
      nodesById[n.id] = n;
      if (!KINDS.includes(n.kind)) errors.push(`${n.id}: unknown kind "${n.kind}"`);
      if (n.color && !COLORS.includes(n.color)) errors.push(`${n.id}: unknown color "${n.color}" (use ${COLORS.join(', ')})`);
      if (n.icon && !ICONS.includes(n.icon)) warnings.push(`${n.id}: unknown icon "${n.icon}" draws a dot`);
      if (n.kind === 'card' && n.stamp && !STAMPS.includes(n.stamp)) errors.push(`${n.id}: unknown stamp "${n.stamp}"`);
      if (n.kind === 'column' && n.tone && !TONES.includes(n.tone)) errors.push(`${n.id}: unknown tone "${n.tone}"`);
      if (n.kind === 'stage' && n.status && !STAGE_STATUS.includes(n.status)) errors.push(`${n.id}: unknown stage status "${n.status}"`);
      if (n.kind === 'text' && n.size && !TEXT_SIZES.includes(n.size)) errors.push(`${n.id}: unknown text size "${n.size}"`);
      if (isNum(n.x) !== isNum(n.y)) warnings.push(`${n.id}: set both x and y, or neither (only half a pin moves it automatically)`);
      if (n.kind === 'card' && n.stamp === 'DELIVERED' && !(n.sources && n.sources.length)) {
        warnings.push(`${n.id}: DELIVERED card has no sources`);
      }
      if (n.title && String(n.title).length > 90) warnings.push(`${n.id}: title is ${String(n.title).length} chars; keep titles short`);
      if (n.kind === 'note' && n.text && String(n.text).length > 260) warnings.push(`${n.id}: note text is long for a sticky; split it`);
      if (n.kind === 'sandbox' && !n.html && !(n.variants && Object.values(n.variants).some(Boolean))) {
        warnings.push(`${n.id}: sandbox has no html preview yet`);
      }
      if (n.kind === 'frame' && n.optionKey && !n.optionGroup) warnings.push(`${n.id}: option frame needs optionGroup so Choose Option can archive its sibling`);
    }

    for (const n of board.nodes) {
      if (n.parent && !nodesById[n.parent]) errors.push(`${n.id}: parent "${n.parent}" does not exist`);
      else if (n.parent && n.parent === n.id) errors.push(`${n.id}: parent is itself`);
      if (n.kind === 'frame' && n.members) {
        for (const m of n.members) if (!nodesById[m]) errors.push(`${n.id}: member "${m}" does not exist`);
      }
    }

    const edges = board.edges || [];
    for (const e of edges) {
      if (!e.id) errors.push('an edge has no id');
      if (!nodesById[e.from]) errors.push(`${e.id}: from "${e.from}" does not exist`);
      if (!nodesById[e.to]) errors.push(`${e.id}: to "${e.to}" does not exist`);
      if (e.from && e.from === e.to) warnings.push(`${e.id}: edge connects a node to itself`);
      if (e.kind && !EDGE_KINDS.includes(e.kind)) errors.push(`${e.id}: unknown edge kind "${e.kind}"`);
    }

    for (const p of board.proposals) {
      if (!p.id) errors.push('a proposal has no id');
      if (!PROPOSAL_KINDS.includes(p.kind)) errors.push(`${p.id}: unknown proposal kind "${p.kind}"`);
      if (!p.title) errors.push(`${p.id}: proposal needs a title`);
      for (const t of p.targets || []) if (!nodesById[t]) errors.push(`${p.id}: target "${t}" does not exist`);
      if (p.edge && !(board.edges || []).some(e => e.id === p.edge)) errors.push(`${p.id}: edge "${p.edge}" does not exist`);
      if (p.kind === 'link') {
        const from = (p.payload && p.payload.from) || (p.targets || [])[0];
        const to = (p.payload && p.payload.to) || (p.targets || [])[1];
        if (!from || !to) errors.push(`${p.id}: link needs two targets or payload.from and payload.to`);
      }
      if (p.status && !['open', 'accepted', 'dismissed'].includes(p.status)) {
        errors.push(`${p.id}: unknown proposal status "${p.status}"`);
      }
    }

    const stages = board.nodes.filter(n => n.kind === 'stage');
    const columns = board.nodes.filter(n => n.kind === 'column');
    if (board.shape === 'route' && !stages.length) warnings.push('route board has no stage nodes');
    if (board.shape === 'columns' && !columns.length) warnings.push('columns board has no column nodes');
    if (board.shape === 'columns' && stages.length) warnings.push('stage nodes do not lay out in a columns board');
    if (board.shape !== 'route' && stages.length) warnings.push('stage nodes sit as loose cards outside a route board');

    if (!errors.length) {
      const layout = layoutBoard(board);
      const overlaps = findOverlaps(board, layout);
      for (const o of overlaps) warnings.push(`layout: ${o}`);
    }

    return { errors, warnings, board };
  }

  function findOverlaps(board, layout) {
    const out = [];
    const nodes = board.nodes.filter(n => !['frame', 'column'].includes(n.kind));
    const boxes = layout.boxes;
    const byId = {};
    for (const n of board.nodes) byId[n.id] = n;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = boxes[nodes[i].id], b = boxes[nodes[j].id];
        if (!a || !b) continue;
        const ix = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const iy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        if (ix > 6 && iy > 6) out.push(`${nodes[i].id} overlaps ${nodes[j].id}`);
      }
    }
    return out;
  }

  /* ---------------------------- proposals ---------------------------- */

  function uid(state, prefix) {
    const used = new Set([
      ...(state.nodes || []).map(n => n.id),
      ...(state.edges || []).map(e => e.id),
      ...(state.proposals || []).map(p => p.id)
    ]);
    let i = 1;
    while (used.has(`${prefix}-${i}`)) i++;
    return `${prefix}-${i}`;
  }

  function nodeById(state, id) {
    return (state.nodes || []).find(n => n.id === id) || null;
  }

  function acceptProposal(state, id) {
    const p = (state.proposals || []).find(x => x.id === id);
    if (!p || (p.status && p.status !== 'open')) return false;
    p.status = 'open';
    const payload = p.payload || {};
    const targets = p.targets || [];
    p.before = {};
    p.result = {};

    switch (p.kind) {
      case 'group': {
        const frame = {
          id: uid(state, 'frame'),
          kind: 'frame',
          title: payload.title || p.title,
          members: targets.slice()
        };
        if (isNum(payload.x)) frame.x = payload.x;
        if (isNum(payload.y)) frame.y = payload.y;
        if (isNum(payload.w)) frame.w = payload.w;
        if (isNum(payload.h)) frame.h = payload.h;
        // Route and columns do not place frames themselves, so derive the
        // box around the targets from the current layout and pin it there.
        if ((!isNum(frame.x) || !isNum(frame.y)) && (state.shape === 'route' || state.shape === 'columns')) {
          const layout = layoutBoard(state);
          const boxes = targets.map(t => layout.boxes[t]).filter(Boolean);
          if (boxes.length) {
            const minX = Math.min(...boxes.map(b => b.x));
            const minY = Math.min(...boxes.map(b => b.y));
            const maxX = Math.max(...boxes.map(b => b.x + b.w));
            const maxY = Math.max(...boxes.map(b => b.y + b.h));
            frame.x = round(minX - 24);
            frame.y = round(minY - 40);
            frame.w = round(maxX - minX + 48);
            frame.h = round(maxY - minY + 64);
          }
        }
        state.nodes.push(frame);
        p.result.frameId = frame.id;
        break;
      }
      case 'owner': {
        const owner = payload.owner || p.title;
        let changed = 0;
        for (const t of targets) {
          const n = nodeById(state, t);
          if (!n || n.locked) continue;
          p.before[t] = { owner: n.owner === undefined ? null : n.owner };
          n.owner = owner;
          changed++;
        }
        if (!changed) { delete p.before; delete p.result; return false; }
        break;
      }
      case 'action': {
        const note = {
          id: uid(state, 'note'),
          kind: 'note',
          color: payload.color || 'mint',
          check: false,
          text: payload.text || p.detail || p.title
        };
        if (payload.title) note.title = payload.title;
        if (payload.owner) note.owner = payload.owner;
        let parent = payload.parent;
        if (parent === undefined) parent = targets.length === 1 ? targets[0] : null;
        if (parent) note.parent = parent;
        if (isNum(payload.x)) note.x = payload.x;
        if (isNum(payload.y)) note.y = payload.y;
        state.nodes.push(note);
        p.result.nodeId = note.id;
        break;
      }
      case 'question': {
        const note = {
          id: uid(state, 'note'),
          kind: 'note',
          color: payload.color || 'peach',
          text: payload.text || p.detail || p.title
        };
        if (payload.title) note.title = payload.title;
        if (payload.owner) note.owner = payload.owner;
        let parent = payload.parent;
        if (parent === undefined) parent = targets.length === 1 ? targets[0] : null;
        if (parent) note.parent = parent;
        if (isNum(payload.x)) note.x = payload.x;
        if (isNum(payload.y)) note.y = payload.y;
        state.nodes.push(note);
        p.result.nodeId = note.id;
        break;
      }
      case 'rename': {
        const title = payload.title || p.title;
        let changed = 0;
        for (const t of targets) {
          const n = nodeById(state, t);
          if (!n || n.locked) continue;
          p.before[t] = { title: n.title === undefined ? null : n.title };
          n.title = title;
          changed++;
        }
        if (!changed) { delete p.before; delete p.result; return false; }
        break;
      }
      case 'link': {
        const from = payload.from || targets[0];
        const to = payload.to || targets[1];
        const edge = {
          id: uid(state, 'e'),
          from,
          to,
          kind: payload.kind || 'arrow',
          label: typeof payload.label === 'string' ? payload.label : p.title
        };
        state.edges.push(edge);
        p.result.edgeId = edge.id;
        break;
      }
      case 'add': {
        const node = clone(payload.node || { kind: 'note', text: p.detail || p.title });
        if (!node.id) node.id = uid(state, node.kind || 'node');
        state.nodes.push(node);
        p.result.nodeId = node.id;
        break;
      }
      case 'status': {
        let changed = 0;
        for (const t of targets) {
          const n = nodeById(state, t);
          if (!n || n.locked) continue;
          changed++;
          const before = {};
          if (payload.status !== undefined) { before.status = n.status === undefined ? null : n.status; n.status = payload.status; }
          if (payload.stamp !== undefined) { before.stamp = n.stamp === undefined ? null : n.stamp; n.stamp = payload.stamp; }
          if (payload.check !== undefined) { before.check = n.check === undefined ? null : n.check; n.check = payload.check; }
          if (payload.owner !== undefined) { before.owner = n.owner === undefined ? null : n.owner; n.owner = payload.owner; }
          p.before[t] = before;
        }
        if (!changed) { delete p.before; delete p.result; return false; }
        break;
      }
      default:
        delete p.before;
        delete p.result;
        return false;
    }
    p.status = 'accepted';
    return true;
  }

  function dismissProposal(state, id) {
    const p = (state.proposals || []).find(x => x.id === id);
    if (!p || (p.status && p.status !== 'open')) return false;
    p.status = 'dismissed';
    return true;
  }

  function revertProposal(state, id) {
    const p = (state.proposals || []).find(x => x.id === id);
    if (!p || !p.status || p.status === 'open') return false;
    if (p.status === 'accepted') {
      const result = p.result || {};
      const before = p.before || {};
      if (p.kind === 'group' && result.frameId) {
        state.nodes = state.nodes.filter(n => n.id !== result.frameId);
      }
      if ((p.kind === 'action' || p.kind === 'question' || p.kind === 'add') && result.nodeId) {
        state.nodes = state.nodes.filter(n => n.id !== result.nodeId);
      }
      if (p.kind === 'link' && result.edgeId) {
        state.edges = state.edges.filter(e => e.id !== result.edgeId);
      }
      if (p.kind === 'owner' || p.kind === 'rename' || p.kind === 'status') {
        for (const tid in before) {
          const n = nodeById(state, tid);
          if (!n) continue;
          for (const field in before[tid]) {
            if (before[tid][field] === null) delete n[field];
            else n[field] = before[tid][field];
          }
        }
      }
      delete p.result;
      delete p.before;
    }
    p.status = 'open';
    return true;
  }

  /**
   * Pick one architectural option frame: archive its siblings in the same
   * optionGroup and lock the chosen frame plus its public interface members.
   * Pure model helper so both the page and tests agree on the semantics.
   */
  function chooseOption(state, id) {
    const frame = (state.nodes || []).find(n => n.id === id && n.optionKey);
    if (!frame) return false;
    const group = frame.optionGroup || frame.optionKey;
    for (const n of state.nodes) {
      if (n.id === id || n.kind !== 'frame' || !n.optionKey) continue;
      if ((n.optionGroup || n.optionKey) !== group) continue;
      n.archived = true;
      delete n.chosen;
      delete n.locked;
    }
    frame.archived = false;
    frame.chosen = true;
    frame.locked = true;
    frame.interfaceLocked = true;
    const memberIds = new Set(frame.members || []);
    for (const n of state.nodes) if (n.parent === frame.id) memberIds.add(n.id);
    for (const n of state.nodes) {
      if (memberIds.has(n.id) || n.id === frame.id) n.interfaceLocked = true;
    }
    return true;
  }

  /* ------------------------------- diff ------------------------------- */

  const NODE_FIELDS = [
    'title', 'text', 'body', 'color', 'stamp', 'status', 'owner', 'check',
    'icon', 'sources', 'parent', 'meta', 'subtitle', 'tone', 'size', 'members', 'locked',
    'summary', 'role', 'interface', 'internals', 'leaks', 'html', 'variants',
    'code', 'source', 'sandboxFrame', 'pins', 'ghost', 'risk',
    'optionGroup', 'optionKey', 'pros', 'cons', 'affects', 'archived', 'chosen', 'interfaceLocked'
  ];

  function diffState(beforeRaw, afterRaw) {
    const before = normalizeBoard(beforeRaw);
    const after = normalizeBoard(afterRaw);
    const out = {
      title: before.title !== after.title ? { from: before.title, to: after.title } : null,
      shape: before.shape !== after.shape ? { from: before.shape, to: after.shape } : null,
      added: [],
      edited: [],
      moved: [],
      deleted: [],
      accepted: [],
      dismissed: [],
      reopened: [],
      checked: [],
      messages: [],
      edgesAdded: [],
      edgesRemoved: []
    };
    const bNodes = {};
    for (const n of before.nodes) bNodes[n.id] = n;
    const aNodes = {};
    for (const n of after.nodes) aNodes[n.id] = n;

    for (const n of after.nodes) {
      const old = bNodes[n.id];
      if (!old) {
        out.added.push({ id: n.id, kind: n.kind, label: nodeLabel(n), node: n });
        continue;
      }
      const fields = NODE_FIELDS.filter(f => JSON.stringify(old[f]) !== JSON.stringify(n[f]));
      if (fields.length) out.edited.push({ id: n.id, kind: n.kind, label: nodeLabel(n), fields });
      if (isNum(n.x) && isNum(n.y) && (old.x !== n.x || old.y !== n.y) && !old.pinned) {
        out.moved.push({ id: n.id, label: nodeLabel(n), x: n.x, y: n.y });
      } else if (isNum(n.x) && isNum(n.y) && (old.x !== n.x || old.y !== n.y)) {
        out.moved.push({ id: n.id, label: nodeLabel(n), x: n.x, y: n.y });
      }
      if (old.check !== undefined && n.check !== undefined && old.check !== n.check) {
        out.checked.push({ id: n.id, label: nodeLabel(n), done: !!n.check });
      }
    }
    for (const n of before.nodes) {
      if (!aNodes[n.id]) out.deleted.push({ id: n.id, kind: n.kind, label: nodeLabel(n) });
    }

    const bEdges = new Set(before.edges.map(e => e.id));
    const aEdges = new Set(after.edges.map(e => e.id));
    for (const e of after.edges) if (!bEdges.has(e.id)) out.edgesAdded.push({ id: e.id, from: e.from, to: e.to, label: e.label || '' });
    for (const e of before.edges) if (!aEdges.has(e.id)) out.edgesRemoved.push({ id: e.id, from: e.from, to: e.to });

    const bProp = {};
    for (const p of before.proposals) bProp[p.id] = p.status;
    for (const p of after.proposals) {
      const was = bProp[p.id] || 'open';
      if (was === 'open' && p.status === 'accepted') out.accepted.push({ id: p.id, kind: p.kind, title: p.title });
      if (was === 'open' && p.status === 'dismissed') out.dismissed.push({ id: p.id, kind: p.kind, title: p.title });
      if (was !== 'open' && p.status === 'open') out.reopened.push({ id: p.id, kind: p.kind, title: p.title });
    }

    const bMsg = new Set(before.messages.map(m => m.id));
    for (const m of after.messages) {
      if (!bMsg.has(m.id)) out.messages.push({ id: m.id, role: m.role, text: m.text, about: m.about || [], shape: m.shape || null });
    }
    return out;
  }

  function isEmptyDiff(diff) {
    return !diff.title && !diff.shape && !diff.added.length && !diff.edited.length &&
      !diff.moved.length && !diff.deleted.length && !diff.accepted.length &&
      !diff.dismissed.length && !diff.reopened.length && !diff.checked.length &&
      !diff.messages.length && !diff.edgesAdded.length && !diff.edgesRemoved.length;
  }

  function summarizeDiff(diff) {
    const lines = [];
    if (diff.title) lines.push(`title: "${diff.title.from}" -> "${diff.title.to}"`);
    if (diff.shape) lines.push(`shape: ${diff.shape.from} -> ${diff.shape.to}`);
    if (diff.accepted.length) lines.push(`accepted suggestions: ${diff.accepted.map(p => `${p.id} ${p.title}`).join('; ')}`);
    if (diff.dismissed.length) lines.push(`dismissed suggestions: ${diff.dismissed.map(p => `${p.id} ${p.title}`).join('; ')}`);
    if (diff.reopened.length) lines.push(`reopened suggestions: ${diff.reopened.map(p => p.id).join(', ')}`);
    if (diff.messages.length) {
      for (const m of diff.messages) {
        lines.push(`${m.role === 'human' ? 'message from human' : 'message from agent'}: ${JSON.stringify(m.text)}${m.about.length ? ` (about ${m.about.join(', ')})` : ''}${m.shape ? ` [shape: ${m.shape}]` : ''}`);
      }
    }
    for (const a of diff.added) lines.push(`added ${a.kind}: ${a.id} "${a.label}"`);
    for (const e of diff.edited) lines.push(`edited ${e.id} "${e.label}": ${e.fields.join(', ')}`);
    for (const m of diff.moved) lines.push(`moved ${m.id} "${m.label}" to (${m.x}, ${m.y})`);
    for (const c of diff.checked) lines.push(`${c.done ? 'checked' : 'unchecked'}: ${c.id} "${c.label}"`);
    for (const d of diff.deleted) lines.push(`deleted ${d.kind}: ${d.id} "${d.label}"`);
    for (const e of diff.edgesAdded) lines.push(`added edge ${e.id}: ${e.from} -> ${e.to}${e.label ? ` "${e.label}"` : ''}`);
    for (const e of diff.edgesRemoved) lines.push(`removed edge: ${e.from} -> ${e.to}`);
    return lines;
  }

  /* ------------------------------- brief ------------------------------- */

  function buildBrief(rawState) {
    const state = normalizeBoard(rawState);
    const stages = ordered(state.nodes.filter(n => n.kind === 'stage'));
    const notes = state.nodes.filter(n => n.kind === 'note');
    const actions = notes.filter(n => n.check !== undefined);
    const doneActions = actions.filter(n => n.check);
    const openActions = actions.filter(n => !n.check);
    const delivered = state.nodes.filter(n => n.kind === 'card' && n.stamp === 'DELIVERED');
    const accepted = state.proposals.filter(p => p.status === 'accepted');
    const openProposals = state.proposals.filter(p => p.status === 'open');
    const questions = state.messages.filter(m => m.role === 'human');
    const answers = state.messages.filter(m => m.role === 'agent');

    const stageRows = stages.map(s => {
      const kids = state.nodes.filter(n => n.parent === s.id);
      const done = kids.filter(k => k.check === true || k.status === 'done').length;
      return { id: s.id, title: s.title || s.id, status: s.status || 'todo', done, total: kids.filter(k => k.check !== undefined || k.status).length };
    });
    const nextStage = stages.find(s => s.status !== 'done');
    const nextAction = openActions[0];
    const summary = {
      title: state.title,
      stages: stageRows,
      stagesDone: stageRows.filter(s => s.status === 'done').length,
      stagesTotal: stageRows.length,
      actionsDone: doneActions.length,
      actionsTotal: actions.length,
      delivered: delivered.map(d => ({ id: d.id, title: d.title || nodeLabel(d), sources: d.sources || [] })),
      openActions: openActions.map(n => ({ id: n.id, label: nodeLabel(n), owner: n.owner || null })),
      questions: questions.map(m => ({ id: m.id, text: m.text, about: m.about || [] })),
      answers: answers.map(m => ({ id: m.id, text: m.text, about: m.about || [] })),
      accepted: accepted.map(p => ({ id: p.id, title: p.title, kind: p.kind })),
      openProposals: openProposals.length,
      notes: (state.brief && state.brief.notes) || [],
      next: nextStage ? `stage: ${nextStage.title || nextStage.id}` : (nextAction ? `action: ${nodeLabel(nextAction)}` : null)
    };

    const lines = [`# ${state.title}`];
    const facts = [];
    if (stageRows.length) facts.push(`${summary.stagesDone} of ${summary.stagesTotal} stages done`);
    if (actions.length) facts.push(`${summary.actionsDone} of ${summary.actionsTotal} actions done`);
    if (facts.length) lines.push(`Status: ${facts.join(', ')}.`);
    if (summary.next) lines.push(`Next: ${summary.next}`);
    for (const n of summary.notes) lines.push(n);
    if (stageRows.length) {
      lines.push('', '## Route');
      for (const s of stageRows) {
        const MARKS = { done: '[x]', active: '[>]', todo: '[ ]' };
        const mark = MARKS[s.status] || MARKS.todo;
        lines.push(`- ${mark} ${s.title}${s.total ? ` (${s.done}/${s.total})` : ''}`);
      }
    }
    if (delivered.length) {
      lines.push('', '## Delivered');
      for (const d of summary.delivered) {
        const src = d.sources.map(s => s.label || s.url).join(', ');
        lines.push(src ? `- ${d.title} — ${src}` : `- ${d.title}`);
      }
    }
    if (summary.openActions.length) {
      lines.push('', '## Open actions');
      for (const a of summary.openActions) lines.push(`- [ ] ${a.label}${a.owner ? ` — ${a.owner}` : ''}`);
    }
    if (summary.accepted.length) {
      lines.push('', '## Accepted decisions');
      for (const p of summary.accepted) lines.push(`- ${p.title}`);
    }
    if (questions.length) {
      lines.push('', '## Questions asked');
      for (const q of questions) lines.push(`- ${q.text}`);
    }
    if (answers.length) {
      lines.push('', '## Answers from the agent');
      for (const a of answers) lines.push(`- ${a.text}`);
    }
    summary.text = lines.join('\n');
    return summary;
  }

  const api = {
    SHAPES, KINDS, PROPOSAL_KINDS, COLORS, STAMPS, TONES, STAGE_STATUS,
    ICONS, EDGE_KINDS, TEXT_SIZES, DEFAULTS, SPACE,
    isNum, clone, hash, tilt, defaultSize, estimateHeight, normalizeBoard,
    ordered, layoutBoard, curveBetween, routePath, validateBoard,
    acceptProposal, dismissProposal, revertProposal, chooseOption, diffState, isEmptyDiff,
    summarizeDiff, buildBrief, nodeLabel, uid
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BoardCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
