const SVG_NS = 'http://www.w3.org/2000/svg';

function el(tag, attrs = {}, text) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
}

function svgEl(tag, attrs = {}, text) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
}

const at = ([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const easeOutQuint = t => (t >= 1 ? 1 : 1 - (1 - t) ** 5);

const MORPH_STEPS = [
  {
    title: 'layered · orthogonal',
    kicker: 'Structured hierarchy',
    options: {
      algorithm: 'layered',
      'elk.direction': 'RIGHT',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.spacing.nodeNode': '26',
      'elk.layered.spacing.nodeNodeBetweenLayers': '48',
    },
  },
  {
    title: 'layered · splines',
    kicker: 'C1-smooth cubic curves',
    options: {
      algorithm: 'layered',
      'elk.direction': 'DOWN',
      'elk.edgeRouting': 'SPLINES',
      'elk.spacing.nodeNode': '28',
      'elk.layered.spacing.nodeNodeBetweenLayers': '52',
    },
  },
  {
    title: 'mrtree',
    kicker: 'Tree decomposition',
    options: {
      algorithm: 'mrtree',
      'elk.direction': 'DOWN',
      'elk.spacing.nodeNode': '26',
    },
  },
  {
    title: 'radial',
    kicker: 'Concentric rings',
    options: {
      algorithm: 'radial',
      'elk.spacing.nodeNode': '26',
    },
  },
  {
    title: 'stress',
    kicker: 'Stress majorization',
    options: {
      algorithm: 'stress',
      'elk.stress.desiredEdgeLength': '110',
    },
  },
  {
    title: 'force',
    kicker: 'Spring-repulsion physics',
    options: {
      algorithm: 'force',
      'elk.spacing.nodeNode': '32',
    },
  },
  {
    title: 'rectpacking',
    kicker: 'Order-preserving packing',
    options: {
      algorithm: 'rectpacking',
      'elk.spacing.nodeNode': '16',
    },
  },
  {
    title: 'disco',
    kicker: 'Polyomino compaction',
    options: {
      algorithm: 'disco',
      'elk.spacing.componentComponent': '24',
      'elk.disco.componentCompaction.componentLayoutAlgorithm': 'layered',
    },
  },
  {
    title: 'box',
    kicker: 'Compact box layout',
    options: {
      algorithm: 'box',
      'elk.spacing.nodeNode': '18',
    },
  },
];

const GROWTH_PLAN = [
  { id: 'edge_gw', label: 'edge gw', from: [] },
  { id: 'auth', label: 'auth', from: ['edge_gw'] },
  { id: 'router', label: 'router', from: ['edge_gw', 'auth'] },
  { id: 'cache', label: 'cache', from: ['router'] },
  { id: 'catalog', label: 'catalog', from: ['router', 'cache'] },
  { id: 'search', label: 'search', from: ['router'] },
  { id: 'cart', label: 'cart', from: ['router'] },
  { id: 'pricing', label: 'pricing', from: ['catalog', 'cart'] },
  { id: 'promo', label: 'promo', from: ['pricing'] },
  { id: 'inventory', label: 'inventory', from: ['catalog', 'cart'] },
  { id: 'checkout', label: 'checkout', from: ['pricing', 'promo', 'inventory'] },
  { id: 'fraud', label: 'fraud', from: ['checkout'] },
  { id: 'payments', label: 'payments', from: ['checkout', 'fraud'] },
  { id: 'ledger', label: 'ledger', from: ['payments'] },
  { id: 'orders', label: 'orders', from: ['payments', 'inventory'] },
  { id: 'events', label: 'events', from: ['orders', 'ledger'] },
  { id: 'fulfill', label: 'fulfill', from: ['orders'] },
  { id: 'shipping', label: 'shipping', from: ['fulfill'] },
  { id: 'notify', label: 'notify', from: ['events', 'shipping'] },
  { id: 'analytics', label: 'analytics', from: ['events', 'search'] },
  { id: 'warehouse', label: 'warehouse', from: ['analytics', 'ledger'] },
  { id: 'ml_rank', label: 'ml rank', from: ['warehouse', 'search'] },
  { id: 'alerts', label: 'alerts', from: ['events', 'fraud'] },
  { id: 'audit', label: 'audit', from: ['ledger', 'alerts'] },
];

const BURST_STEPS = [
  {
    title: 'layered · 120 nodes',
    kicker: 'WASM real-time solve',
    options: {
      algorithm: 'layered',
      'elk.direction': 'RIGHT',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.spacing.nodeNode': '14',
      'elk.layered.spacing.nodeNodeBetweenLayers': '28',
    },
  },
  {
    title: 'layered · splines · 120 nodes',
    kicker: 'Smooth cubic routing',
    options: {
      algorithm: 'layered',
      'elk.direction': 'DOWN',
      'elk.edgeRouting': 'SPLINES',
      'elk.spacing.nodeNode': '14',
      'elk.layered.spacing.nodeNodeBetweenLayers': '30',
    },
  },
  {
    title: 'mrtree · 120 nodes',
    kicker: 'Fast tree layout',
    options: {
      algorithm: 'mrtree',
      'elk.direction': 'DOWN',
      'elk.spacing.nodeNode': '14',
    },
  },
  {
    title: 'rectpacking · 120 nodes',
    kicker: 'Dense packing',
    options: {
      algorithm: 'rectpacking',
      'elk.spacing.nodeNode': '10',
    },
  },
  {
    title: 'stress · 120 nodes',
    kicker: 'Force equilibrium',
    options: {
      algorithm: 'stress',
      'elk.stress.desiredEdgeLength': '56',
    },
  },
  {
    title: 'box · 120 nodes',
    kicker: 'Compact grid',
    options: {
      algorithm: 'box',
      'elk.spacing.nodeNode': '10',
    },
  },
];

function buildBurstGraph(count = 120) {
  const children = [];
  const edges = [];
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    const w = 26 + Math.round(rand() * 22);
    children.push({ id: `n${i}`, width: w, height: 18 });
  }
  for (let i = 1; i < count; i++) {
    const parent = Math.floor((i - 1) / 2.6);
    edges.push({ id: `e${i}`, sources: [`n${parent}`], targets: [`n${i}`] });
    if (i > 4 && rand() < 0.28) {
      const span = Math.max(1, Math.min(i - 1, Math.floor(rand() * 14) + 1));
      const src = i - span;
      if (src !== parent) {
        edges.push({ id: `x${i}`, sources: [`n${src}`], targets: [`n${i}`] });
      }
    }
  }
  return { id: 'burst', layoutOptions: {}, children, edges };
}

function buildGrowthGraph(stepCount, routing = 'SPLINES') {
  const slice = GROWTH_PLAN.slice(0, stepCount);
  const present = new Set(slice.map(n => n.id));
  const children = slice.map(item => ({
    id: item.id,
    width: Math.max(76, item.label.length * 8 + 26),
    height: 34,
    labels: [{ text: item.label, width: item.label.length * 7.5, height: 16 }],
    layoutOptions: { 'elk.nodeLabels.placement': 'INSIDE H_CENTER V_CENTER' },
  }));
  const edges = [];
  for (const item of slice) {
    for (const src of item.from) {
      if (present.has(src)) {
        edges.push({ id: `${src}-${item.id}`, sources: [src], targets: [item.id] });
      }
    }
  }
  return {
    id: 'growth',
    layoutOptions: {
      algorithm: 'layered',
      'elk.direction': 'RIGHT',
      'elk.edgeRouting': routing,
      'elk.spacing.nodeNode': '24',
      'elk.layered.spacing.nodeNodeBetweenLayers': '46',
    },
    children,
    edges,
  };
}

function pointOnPolyline(points, u) {
  if (!points || points.length === 0) return [0, 0];
  if (points.length === 1) return points[0];
  const clamped = Math.max(0, Math.min(1, u));
  const scaled = clamped * (points.length - 1);
  const idx = Math.min(points.length - 2, Math.floor(scaled));
  const frac = scaled - idx;
  const a = points[idx];
  const b = points[idx + 1];
  return [a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac];
}

/** The route in between two others. Each bend of either is a point of both, so neither loses its shape. */
function mixRoutes(a, b, t) {
  const steps = new Set([...a.map((_, i) => i / (a.length - 1)), ...b.map((_, i) => i / (b.length - 1))]);
  return [...steps].sort((m, n) => m - n).map(u => mix(pointOnPolyline(a, u), pointOnPolyline(b, u), t));
}

export function createShowcase({ layout, scene, smoothSpline, path, head, sample, flat, nested, getGraph, getSamples }) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let overlay = null;
  let open = false;
  let mode = 'morph';
  let playing = true;
  let pulsesOn = !calm.matches;
  let hudHidden = false;
  let stepIndex = 0;
  let runToken = 0;
  let morphFrame = 0;
  let pulseFrame = 0;
  let holdTimer = 0;
  let holdStart = 0;
  let holdDuration = 2200;
  let burstGraph = null;
  let traceSpec = 0;
  let tracePlaying = false;

  let shown = { nodes: new Map(), edges: new Map(), view: null, drawing: null };
  let pulseSpecs = [];
  let svg, stageEl, groupLayer, edgeLayer, pulseLayer, nodeLayer, labelLayer;
  let kickerEl, titleEl, statsEl, progressBarEl, playBtn, pulseBtn, hudBtn;
  let modeButtons = [];
  let onKeyDown = null;
  let onResize = null;
  let openerEl = null;
  let behind = [];

  function buildOverlay() {
    overlay = el('div', { class: 'showcase-overlay', role: 'dialog', tabindex: '-1', 'aria-modal': 'true', 'aria-label': 'elk-blood Cinema Showcase' });

    const top = el('div', { class: 'showcase-top' });
    const brand = el('div', { class: 'showcase-brand' });
    brand.append(
      el('img', { src: 'icon.svg', alt: '', width: '20', height: '20' }),
      document.createTextNode('elk-blood'),
      el('span', { class: 'showcase-pill' }, 'WASM')
    );

    const modesWrap = el('div', { class: 'showcase-modes', role: 'group', 'aria-label': 'Showcase mode' });
    const modeDefs = [
      ['morph', 'Morph Reel'],
      ['trace', 'Algorithm Trace'],
      ['growth', 'Live Growth'],
      ['burst', '120-Node Burst'],
    ];
    modeButtons = modeDefs.map(([id, label]) => {
      const btn = el('button', { type: 'button', 'aria-pressed': String(id === mode) }, label);
      btn.onclick = () => switchMode(id);
      modesWrap.append(btn);
      return [id, btn];
    });

    const closeBtn = el('button', { type: 'button', class: 'showcase-close', title: 'Exit Showcase (Esc)' }, 'Exit · Esc');
    closeBtn.onclick = close;
    top.append(brand, modesWrap, closeBtn);

    stageEl = el('div', { class: 'showcase-stage' });
    svg = svgEl('svg', { role: 'img', 'aria-label': 'Animated graph layout showcase' });
    const defs = svgEl('defs');
    const glow = svgEl('filter', { id: 'sc-glow', x: '-80%', y: '-80%', width: '260%', height: '260%' });
    glow.append(
      svgEl('feGaussianBlur', { stdDeviation: '3.2', result: 'blur' }),
      (() => {
        const merge = svgEl('feMerge');
        merge.append(svgEl('feMergeNode', { in: 'blur' }), svgEl('feMergeNode', { in: 'SourceGraphic' }));
        return merge;
      })()
    );
    defs.append(glow);
    svg.append(defs);

    groupLayer = svg.appendChild(svgEl('g'));
    edgeLayer = svg.appendChild(svgEl('g'));
    pulseLayer = svg.appendChild(svgEl('g'));
    nodeLayer = svg.appendChild(svgEl('g'));
    labelLayer = svg.appendChild(svgEl('g'));
    stageEl.append(svg);

    const bottom = el('div', { class: 'showcase-bottom' });
    const meta = el('div', { class: 'showcase-meta' });
    kickerEl = el('span', { class: 'showcase-kicker' }, 'Preparing showcase');
    titleEl = el('p', { class: 'showcase-title' }, 'elk-blood');
    statsEl = el('div', { class: 'showcase-stats' });
    meta.append(kickerEl, titleEl, statsEl);

    const ctrls = el('div', { class: 'showcase-controls' });
    const prevBtn = el('button', { type: 'button', title: 'Previous step (←)' }, '←');
    prevBtn.onclick = () => jump(-1);
    playBtn = el('button', { type: 'button', title: 'Play / Pause (Space)' }, 'Pause');
    playBtn.onclick = togglePlay;
    const nextBtn = el('button', { type: 'button', title: 'Next step (→)' }, '→');
    nextBtn.onclick = () => jump(1);
    pulseBtn = el('button', { type: 'button', 'aria-pressed': String(pulsesOn), title: 'Toggle edge pulses (P)' }, 'Pulses');
    pulseBtn.onclick = togglePulses;
    hudBtn = el('button', { type: 'button', 'aria-pressed': 'false', title: 'Hide controls for clean recording (H)' }, 'Clean HUD');
    hudBtn.onclick = toggleHud;

    ctrls.append(prevBtn, playBtn, nextBtn, pulseBtn, hudBtn);
    bottom.append(meta, ctrls);

    const progress = el('div', { class: 'showcase-progress' });
    progressBarEl = el('div', { class: 'showcase-progress-bar' });
    progress.append(progressBarEl);

    const hint = el('div', { class: 'showcase-hud-hint' }, 'Press H to restore HUD · Esc to exit');

    overlay.append(stageEl, top, bottom, progress, hint);
    document.body.append(overlay);
    requestAnimationFrame(() => overlay?.classList.add('open'));
  }

  function computeView(drawing) {
    const w = stageEl?.clientWidth || window.innerWidth;
    const h = stageEl?.clientHeight || window.innerHeight;
    const padX = Math.max(48, Math.min(96, w * 0.08));
    const padTop = 92;
    const padBottom = 112;
    const availW = Math.max(120, w - padX * 2);
    const availH = Math.max(120, h - padTop - padBottom);
    const gw = Math.max(1, drawing.width);
    const gh = Math.max(1, drawing.height);
    const scale = Math.min(1.45, availW / gw, availH / gh);
    const vw = w / scale;
    const vh = h / scale;
    const offsetY = (padBottom - padTop) / (2 * scale);
    return [(gw - vw) / 2, (gh - vh) / 2 + offsetY, vw, vh];
  }

  // A new step can start while an element is still fading in: go on from where it was.
  function finishFade(element, steps) {
    if (element.style.opacity === '') return;
    const from = Number(element.style.opacity);
    steps.push(t => { element.style.opacity = t < 1 ? String(from + (1 - from) * t) : ''; });
  }

  function renderScene(drawing, { duration = 820, freshIds = null, showEdgeLabels = true } = {}) {
    cancelAnimationFrame(morphFrame);
    const old = shown;
    const moving = !calm.matches && !document.hidden && old.view;
    const targetView = computeView(drawing);
    const next = { nodes: new Map(), edges: new Map(), view: targetView, drawing };
    const steps = [];

    for (const [id, item] of old.nodes) if (!drawing.nodes.has(id)) item.element.remove();
    for (const [id, item] of old.edges) if (!drawing.edges.has(id)) item.element.remove();
    labelLayer.replaceChildren();

    const compact = drawing.nodes.size > 50;

    for (const [id, node] of drawing.nodes) {
      const before = old.nodes.get(id);
      const element = before?.element ?? (() => {
        const g = svgEl('g');
        g.append(svgEl('rect'));
        return g;
      })();
      element.setAttribute('class', node.group ? 'sc-group' : (freshIds?.has(id) ? 'sc-node fresh' : 'sc-node'));
      const [rect] = element.children;
      rect.setAttribute('rx', node.group ? 12 : (compact ? 4 : 7));
      while (element.children.length > 1) element.lastChild.remove();

      for (const port of node.ports ?? []) {
        const [px, py, pw, ph] = port.box;
        element.append(svgEl('rect', { class: 'sc-port', x: px, y: py, width: Math.max(0, pw), height: Math.max(0, ph), rx: 1.5 }));
      }
      if (!compact) {
        for (const label of node.labels) {
          element.append(svgEl('text', { x: label.x - node.box[0], y: label.y - node.box[1] }, label.text));
        }
      }
      (node.group ? groupLayer : nodeLayer).append(element);

      const item = { element, box: node.box };
      const place = box => {
        item.box = box;
        element.setAttribute('transform', `translate(${box[0].toFixed(2)} ${box[1].toFixed(2)})`);
        rect.setAttribute('width', Math.max(0, box[2]));
        rect.setAttribute('height', Math.max(0, box[3]));
      };

      if (moving && before) {
        const from = before.box;
        steps.push(t => place(mix(from, node.box, t)));
        finishFade(element, steps);
      } else {
        element.style.opacity = '';
        place(node.box);
        if (moving) {
          element.style.opacity = '0';
          steps.push(t => { element.style.opacity = t < 1 ? String(t) : ''; });
        }
      }
      next.nodes.set(id, item);
    }

    for (const [id, edge] of drawing.edges) {
      const before = old.edges.get(id);
      const element = before?.element ?? svgEl('g');
      edgeLayer.append(element);
      const isSpline = edge.splines ?? drawing.splines;
      const routed = edge.routes.map(points => (isSpline && points.length >= 4 ? smoothSpline(points) : points));
      const exact = routed.map(points => {
        if (isSpline && points.length >= 4) {
          let d = `M${at(points[0])}`;
          for (let i = 1; i + 2 < points.length; i += 3) d += `C${at(points[i])} ${at(points[i + 1])} ${at(points[i + 2])}`;
          return d;
        }
        return path(points, false);
      });
      const ends = compact
        ? routed.map(() => '')
        : routed.map(points => (points.length > 1 ? head(isSpline || points.length === 2 ? points : points.slice(-2)) : ''));
      const sampled = exact.map(sample);
      const item = { element, routes: sampled, ends: edge.ends };

      const put = (lines, heads) => {
        element.replaceChildren(...lines.flatMap((d, i) => {
          const out = [svgEl('path', { class: 'sc-edge', d })];
          if (heads[i]) out.push(svgEl('path', { class: 'sc-head', d: heads[i] }));
          return out;
        }));
      };
      const settle = () => put(exact, ends);

      if (moving && before?.routes.length === sampled.length) {
        const from = before.routes;
        const to = sampled;
        item.routes = from;
        finishFade(element, steps);
        steps.push(t => {
          if (t >= 1) {
            item.routes = to;
            settle();
            return;
          }
          const now = from.map((pts, i) => pts.map((p, j) => mix(p, to[i][j], t)));
          item.routes = now;
          put(now.map(pts => `M${pts.map(at).join('L')}`), compact ? now.map(() => '') : now.map(head));
        });
      } else {
        element.style.opacity = '';
        settle();
        if (moving) {
          element.style.opacity = '0';
          steps.push(t => { element.style.opacity = t < 1 ? String(t * t) : ''; });
        }
      }
      next.edges.set(id, item);

      if (!compact && showEdgeLabels) {
        for (const label of edge.labels) {
          labelLayer.append(svgEl('text', { class: 'sc-edge-label', x: label.x, y: label.y }, label.text));
        }
      }
    }

    shown = next;
    rebuildPulses();

    const applyView = box => {
      next.view = box;
      svg.setAttribute('viewBox', box.map(v => v.toFixed(2)).join(' '));
    };

    if (!moving) {
      applyView(targetView);
      labelLayer.style.opacity = '';
      return;
    }

    const fromView = old.view;
    steps.push(t => {
      applyView(mix(fromView, targetView, t));
      labelLayer.style.opacity = t < 1 ? String(Math.max(0, 2 * t - 1)) : '';
    });

    const began = performance.now();
    (function tick(now) {
      const raw = Math.min(1, Math.max(0, (now - began) / duration));
      const eased = easeOutQuint(raw);
      for (const fn of steps) fn(eased);
      if (raw < 1) morphFrame = requestAnimationFrame(tick);
      else if (freshIds?.size) {
        setTimeout(() => {
          for (const id of freshIds) shown.nodes.get(id)?.element.classList.remove('fresh');
        }, 320);
      }
    })(began);
  }

  function rebuildPulses() {
    pulseLayer.replaceChildren();
    pulseSpecs = [];
    if (!pulsesOn || calm.matches) return;
    const allRoutes = [];
    for (const edge of shown.edges.values()) {
      for (const route of edge.routes) {
        if (route.length >= 2) allRoutes.push(edge);
      }
    }
    const maxPulses = Math.min(allRoutes.length, 64);
    const stride = maxPulses > 0 ? allRoutes.length / maxPulses : 1;
    for (let i = 0; i < maxPulses; i++) {
      const edge = allRoutes[Math.floor(i * stride)];
      const outer = svgEl('circle', { class: 'sc-pulse', r: shown.nodes.size > 50 ? '2.2' : '3.2' });
      const core = svgEl('circle', { class: 'sc-pulse-core', r: shown.nodes.size > 50 ? '0.9' : '1.3' });
      pulseLayer.append(outer, core);
      pulseSpecs.push({
        edge,
        outer,
        core,
        phase: (i * 0.6180339887) % 1,
        speed: 0.24 + (i % 5) * 0.045,
      });
    }
  }

  function startPulseLoop() {
    cancelAnimationFrame(pulseFrame);
    let last = performance.now();
    (function loop(now) {
      if (!open) return;
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
      last = now;
      if (pulsesOn && !calm.matches) {
        for (const p of pulseSpecs) {
          p.phase = (p.phase + dt * p.speed) % 1;
          const route = p.edge.routes[0];
          if (!route || route.length < 2) continue;
          const [x, y] = pointOnPolyline(route, p.phase);
          p.outer.setAttribute('cx', x.toFixed(2));
          p.outer.setAttribute('cy', y.toFixed(2));
          p.core.setAttribute('cx', x.toFixed(2));
          p.core.setAttribute('cy', y.toFixed(2));
        }
      }
      if (playing && holdDuration > 0 && holdStart > 0) {
        const pct = Math.min(100, Math.max(0, ((now - holdStart) / holdDuration) * 100));
        progressBarEl.style.width = `${pct.toFixed(1)}%`;
      }
      pulseFrame = requestAnimationFrame(loop);
    })(last);
  }

  function updateMeta({ kicker, title, time, leaves, edges }) {
    kickerEl.textContent = kicker;
    titleEl.textContent = title;
    const nWord = leaves === 1 ? 'node' : 'nodes';
    const eWord = edges === 1 ? 'edge' : 'edges';
    statsEl.replaceChildren(
      el('strong', {}, `${time.toFixed(1)} ms`),
      document.createTextNode(`· ${leaves} ${nWord} · ${edges} ${eWord}`)
    );
  }

  function scheduleNext(delayMs) {
    clearTimeout(holdTimer);
    holdDuration = delayMs;
    holdStart = performance.now();
    if (!playing) {
      progressBarEl.style.width = '0%';
      return;
    }
    holdTimer = setTimeout(() => {
      if (!open || !playing) return;
      stepIndex++;
      runStep();
    }, delayMs);
  }

  async function runStep(direction = 1) {
    const token = ++runToken;
    clearTimeout(holdTimer);

    if (mode === 'morph') {
      const base = getGraph();
      if (!base) return;
      const total = MORPH_STEPS.length;
      stepIndex = ((stepIndex % total) + total) % total;

      for (let attempt = 0; attempt < total; attempt++) {
        const idx = ((stepIndex + attempt * direction) % total + total) % total;
        const spec = MORPH_STEPS[idx];
        const copy = structuredClone(base);
        const isLayered = spec.options.algorithm === 'layered';
        const preserved = {};
        if (isLayered && nested(copy)) {
          preserved['elk.hierarchyHandling'] = 'INCLUDE_CHILDREN';
        }
        copy.layoutOptions = { ...preserved, ...spec.options };
        const sent = nested(copy) && !isLayered ? flat(copy) : copy;
        try {
          const { result, time } = await layout(sent);
          if (token !== runToken || !open) return;
          stepIndex = idx;
          const drawing = scene(result);
          renderScene(drawing, { duration: 860, showEdgeLabels: isLayered });
          const leaves = [...drawing.nodes.values()].filter(n => !n.group).length;
          updateMeta({
            kicker: `${idx + 1}/${total} · ${spec.kicker}`,
            title: spec.title,
            time,
            leaves,
            edges: (sent.edges ?? []).length,
          });
          scheduleNext(2600);
          return;
        } catch {
          // e.g. radial on cyclic graph — skip cleanly to next algorithm
        }
      }
      return;
    }

    if (mode === 'trace') {
      const TRACE_SPECS = [
        {
          title: 'layered · Sugiyama phases',
          options: { algorithm: 'layered', 'elk.direction': 'RIGHT', 'elk.edgeRouting': 'ORTHOGONAL', 'elk.spacing.nodeNode': '26', 'elk.layered.spacing.nodeNodeBetweenLayers': '48' },
          maxFrames: 4,
          phaseNames: ['Layer assignment', 'Crossing minimization', 'Node placement', 'Edge routing'],
          frameMs: 950,
        },
        {
          title: 'force · convergence',
          options: { algorithm: 'force', 'elk.spacing.nodeNode': '36' },
          maxFrames: 24,
          frameMs: 140,
        },
        {
          title: 'stress · majorization',
          options: { algorithm: 'stress', 'elk.stress.desiredEdgeLength': '105' },
          maxFrames: 20,
          frameMs: 140,
        },
      ];
      const base = getGraph();
      const candidate = base && (nested(base) ? flat(base) : base);
      const source = candidate && (candidate.children?.length ?? 0) >= 4
        ? candidate
        : (getSamples?.()?.stress ?? candidate);
      if (!source) return;
      const specIndex = Math.floor(Math.max(0, stepIndex) / 1000) % TRACE_SPECS.length;
      const spec = TRACE_SPECS[specIndex];
      traceSpec = specIndex;
      const copy = structuredClone(source);
      copy.layoutOptions = { ...spec.options };
      try {
        const { frames, time } = await layout(copy, 'trace', { maxFrames: spec.maxFrames });
        if (token !== runToken || !open) return;
        const drawings = frames.map(scene);
        const nextSpec = (specIndex + 1) % TRACE_SPECS.length;
        playTrace(drawings, { spec, time, edges: (copy.edges ?? []).length, token, nextSpec });
      } catch {
        scheduleNext(1000);
      }
      return;
    }

    if (mode === 'growth') {
      const minNodes = 2;
      const maxNodes = GROWTH_PLAN.length;
      const total = maxNodes - minNodes + 1;
      stepIndex = ((stepIndex % total) + total) % total;
      const count = minNodes + stepIndex;
      const freshId = GROWTH_PLAN[count - 1].id;
      const graph = buildGrowthGraph(count, 'SPLINES');
      try {
        const { result, time } = await layout(graph);
        if (token !== runToken || !open) return;
        const drawing = scene(result);
        renderScene(drawing, { duration: 420, freshIds: new Set([freshId]) });
        updateMeta({
          kicker: `Live incremental · +${GROWTH_PLAN[count - 1].label}`,
          title: `layered · splines`,
          time,
          leaves: count,
          edges: graph.edges.length,
        });
        scheduleNext(count === maxNodes ? 2400 : 620);
      } catch {
        scheduleNext(800);
      }
      return;
    }

    if (mode === 'burst') {
      if (!burstGraph) burstGraph = buildBurstGraph(120);
      const total = BURST_STEPS.length;
      stepIndex = ((stepIndex % total) + total) % total;
      const spec = BURST_STEPS[stepIndex];
      const copy = structuredClone(burstGraph);
      copy.layoutOptions = { ...spec.options };
      try {
        const { result, time } = await layout(copy);
        if (token !== runToken || !open) return;
        const drawing = scene(result);
        renderScene(drawing, { duration: 920 });
        updateMeta({
          kicker: `${stepIndex + 1}/${total} · ${spec.kicker}`,
          title: spec.title,
          time,
          leaves: copy.children.length,
          edges: copy.edges.length,
        });
        scheduleNext(2800);
      } catch {
        scheduleNext(500);
      }
    }
  }

  function playTrace(drawings, { spec, time, edges, token, nextSpec }) {
    cancelAnimationFrame(morphFrame);
    clearTimeout(holdTimer);
    holdStart = 0;

    const first = drawings[0];
    const compact = first.nodes.size > 50;
    const views = drawings.map(computeView);

    groupLayer.replaceChildren();
    edgeLayer.replaceChildren();
    nodeLayer.replaceChildren();
    labelLayer.replaceChildren();

    const nodeItems = new Map();
    for (const [id, node] of first.nodes) {
      const element = svgEl('g', { class: node.group ? 'sc-group' : 'sc-node' });
      const rect = svgEl('rect', { rx: node.group ? 12 : (compact ? 4 : 7) });
      element.append(rect);
      if (!compact) {
        for (const label of node.labels) {
          element.append(svgEl('text', { x: label.x - node.box[0], y: label.y - node.box[1] }, label.text));
        }
      }
      (node.group ? groupLayer : nodeLayer).append(element);
      nodeItems.set(id, { element, rect, box: node.box });
    }

    const edgeItems = new Map();
    for (const [id, edge] of first.edges) {
      const element = svgEl('g');
      const line = svgEl('path', { class: 'sc-edge' });
      const arrow = compact ? null : svgEl('path', { class: 'sc-head' });
      element.append(line);
      if (arrow) element.append(arrow);
      edgeLayer.append(element);
      edgeItems.set(id, { element, line, arrow, routes: edge.routes, ends: edge.ends });
    }

    shown = { nodes: nodeItems, edges: edgeItems, view: views[0], drawing: first };
    rebuildPulses();

    const leaves = [...first.nodes.values()].filter(n => !n.group).length;
    const totalFrames = drawings.length;
    const totalMs = calm.matches || totalFrames <= 1 ? 0 : Math.max(1800, (totalFrames - 1) * (spec.frameMs ?? 140));

    function applyFrame(pos) {
      const i = Math.min(totalFrames - 1, Math.floor(pos));
      const j = Math.min(totalFrames - 1, i + 1);
      const f = i === j ? 0 : pos - i;
      const A = drawings[i];
      const B = drawings[j];

      const vb = f === 0 ? views[i] : mix(views[i], views[j], f);
      shown.view = vb;
      shown.drawing = B;
      svg.setAttribute('viewBox', vb.map(v => v.toFixed(2)).join(' '));

      for (const [id, item] of nodeItems) {
        const na = A.nodes.get(id);
        const nb = B.nodes.get(id);
        if (!na || !nb) continue;
        const box = f === 0 ? na.box : mix(na.box, nb.box, f);
        item.box = box;
        item.element.setAttribute('transform', `translate(${box[0].toFixed(2)} ${box[1].toFixed(2)})`);
        item.rect.setAttribute('width', Math.max(0, box[2]));
        item.rect.setAttribute('height', Math.max(0, box[3]));
      }

      for (const [id, item] of edgeItems) {
        const ea = A.edges.get(id);
        const eb = B.edges.get(id);
        if (!ea || !eb) continue;
        const ra = ea.routes[0];
        const rb = eb.routes[0];
        if (!ra || !rb) continue;
        const pts = f === 0 || ra.length < 2 || rb.length < 2 ? ra : mixRoutes(ra, rb, f);
        item.routes = [pts];
        item.line.setAttribute('d', path(pts, false));
        if (item.arrow) item.arrow.setAttribute('d', pts.length > 1 ? head(pts.slice(-2)) : '');
      }

      const phaseName = spec.phaseNames?.[Math.min(spec.phaseNames.length - 1, i)];
      updateMeta({
        kicker: phaseName
          ? `Phase ${Math.min(totalFrames, i + 1)}/${totalFrames} · ${phaseName}`
          : `Blood native trace · frame ${Math.min(totalFrames, i + 1)}/${totalFrames}`,
        title: spec.title,
        time,
        leaves,
        edges,
      });
    }

    if (totalMs === 0) {
      applyFrame(totalFrames - 1);
      stepIndex = nextSpec * 1000 - 1;
      scheduleNext(2000);
      return;
    }

    applyFrame(0);
    tracePlaying = true;
    let elapsed = 0;
    let last = performance.now();
    (function tick(now) {
      if (!open || token !== runToken) { tracePlaying = false; return; }
      // The first frame can have a time from before the start.
      const dt = Math.max(0, Math.min(50, now - last));
      last = now;
      if (playing && !document.hidden) {
        elapsed = Math.min(totalMs, elapsed + dt);
        const raw = elapsed / totalMs;
        applyFrame(raw * (totalFrames - 1));
        progressBarEl.style.width = `${(raw * 100).toFixed(1)}%`;
        if (raw >= 1) {
          tracePlaying = false;
          stepIndex = nextSpec * 1000 - 1;
          scheduleNext(1800);
          return;
        }
      }
      morphFrame = requestAnimationFrame(tick);
    })(last);
  }

  function switchMode(nextMode) {
    if (mode === nextMode) return;
    mode = nextMode;
    playing = true;
    tracePlaying = false;
    playBtn.textContent = 'Pause';
    stepIndex = 0;
    shown = { nodes: new Map(), edges: new Map(), view: null, drawing: null };
    groupLayer.replaceChildren();
    edgeLayer.replaceChildren();
    pulseLayer.replaceChildren();
    nodeLayer.replaceChildren();
    labelLayer.replaceChildren();
    for (const [id, btn] of modeButtons) btn.setAttribute('aria-pressed', String(id === mode));
    runStep();
  }

  function togglePlay() {
    playing = !playing;
    playBtn.textContent = playing ? 'Pause' : 'Play';
    if (playing) {
      if (!tracePlaying) scheduleNext(mode === 'growth' ? 620 : 2000);
    } else {
      clearTimeout(holdTimer);
      holdStart = 0;
      if (!tracePlaying) progressBarEl.style.width = '0%';
    }
  }

  function togglePulses() {
    pulsesOn = !pulsesOn;
    pulseBtn.setAttribute('aria-pressed', String(pulsesOn));
    rebuildPulses();
  }

  function toggleHud() {
    hudHidden = !hudHidden;
    overlay?.classList.toggle('hud-hidden', hudHidden);
    hudBtn.setAttribute('aria-pressed', String(hudHidden));
  }

  function jump(delta) {
    if (mode === 'trace') {
      stepIndex = ((traceSpec + (delta >= 0 ? 1 : 2)) % 3) * 1000;
      runStep(delta >= 0 ? 1 : -1);
      return;
    }
    stepIndex += delta;
    runStep(delta >= 0 ? 1 : -1);
  }

  function launch(triggerEl) {
    if (open) return;
    open = true;
    openerEl = triggerEl ?? document.activeElement;
    mode = 'morph';
    playing = true;
    tracePlaying = false;
    hudHidden = false;
    stepIndex = 0;
    shown = { nodes: new Map(), edges: new Map(), view: null, drawing: null };

    buildOverlay();
    document.body.style.overflow = 'hidden';
    behind = [...document.body.children].filter(node => node !== overlay && !node.inert);
    for (const node of behind) node.inert = true;
    overlay.focus();

    onKeyDown = event => {
      if (!open || event.ctrlKey || event.metaKey || event.altKey) return;
      // The space bar presses the button that has the focus.
      if (event.key === ' ' && event.target.closest?.('button')) return;
      if (event.key === 'Escape') { event.preventDefault(); close(); }
      else if (event.key === ' ') { event.preventDefault(); togglePlay(); }
      else if (event.key === 'ArrowRight') { event.preventDefault(); jump(1); }
      else if (event.key === 'ArrowLeft') { event.preventDefault(); jump(-1); }
      else if (event.key === 'h' || event.key === 'H') { event.preventDefault(); toggleHud(); }
      else if (event.key === 'p' || event.key === 'P') { event.preventDefault(); togglePulses(); }
    };
    onResize = () => {
      if (open && shown.drawing) {
        const box = computeView(shown.drawing);
        shown.view = box;
        svg.setAttribute('viewBox', box.map(v => v.toFixed(2)).join(' '));
      }
    };
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);

    startPulseLoop();
    runStep();
  }

  function close() {
    if (!open) return;
    open = false;
    runToken++;
    clearTimeout(holdTimer);
    cancelAnimationFrame(morphFrame);
    cancelAnimationFrame(pulseFrame);
    if (onKeyDown) document.removeEventListener('keydown', onKeyDown);
    if (onResize) window.removeEventListener('resize', onResize);
    document.body.style.overflow = '';
    for (const node of behind) node.inert = false;
    behind = [];
    const ref = overlay;
    overlay = null;
    if (ref) {
      ref.classList.remove('open');
      setTimeout(() => ref.remove(), 220);
    }
    if (openerEl && typeof openerEl.focus === 'function') openerEl.focus();
  }

  return { launch, close };
}
