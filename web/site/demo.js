import { createShowcase } from './showcase.js';

const $ = id => document.getElementById(id);
const SVG = 'http://www.w3.org/2000/svg';
const HEIGHT = 36;
const controls = $('controls').elements;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const systemDark = matchMedia('(prefers-color-scheme: dark)');

function currentTheme() {
  const explicit = document.documentElement.dataset.theme;
  if (explicit === 'dark' || explicit === 'light') return explicit;
  return systemDark.matches ? 'dark' : 'light';
}

function syncThemeButton() {
  const btn = $('theme-toggle');
  if (!btn) return;
  const dark = currentTheme() === 'dark';
  btn.textContent = dark ? '☀ Light' : '☾ Dark';
  btn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
}

$('theme-toggle')?.addEventListener('click', () => {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('elk-theme', next); } catch {}
  syncThemeButton();
});
systemDark.addEventListener('change', syncThemeButton);
syncThemeButton();

// Engine: a worker, so that a slow layout cannot freeze the page.

const LIMIT = 8000;
let worker;
let calls = new Map();
let nextCall = 0;
let engineFailed;

function start() {
  worker = new Worker('worker.js', { type: 'module' });
  worker.onmessage = ({ data }) => {
    if (data.ready) return;
    if (data.failed) return restart(`The layout engine did not load (${data.failed}). Reload the page to try again.`, true);
    const call = calls.get(data.id);
    if (!call) return;
    calls.delete(data.id);
    clearTimeout(call.timer);
    if (data.crashed) {
      call.reject(new Error('The layout engine stopped on this graph.'));
      return restart('The layout engine was restarted.');
    }
    if (data.mode === 'svg' || data.mode === 'svg-animated') {
      if (data.text.startsWith('{"error"')) call.reject(new Error(JSON.parse(data.text).error));
      else call.resolve({ svg: data.text, time: data.time });
      return;
    }
    const result = JSON.parse(data.text);
    if (result && !Array.isArray(result) && result.error !== undefined) call.reject(new Error(result.error));
    else if (data.mode === 'trace') call.resolve({ frames: result, time: data.time });
    else call.resolve({ result, time: data.time });
  };
  worker.onerror = event => {
    event.preventDefault();
    restart('This browser could not start the layout engine.', true);
  };
}

function restart(reason, forGood) {
  worker.terminate();
  const waiting = calls;
  calls = new Map();
  for (const { reject, timer } of waiting.values()) {
    clearTimeout(timer);
    reject(new Error(reason));
  }
  if (forGood) engineFailed = reason;
  else start();
}

function layout(graph, mode = 'json', extra = {}) {
  if (engineFailed) return Promise.reject(new Error(engineFailed));
  return new Promise((resolve, reject) => {
    const id = nextCall++;
    const timer = setTimeout(() => restart('The layout took too long, so it was stopped.'), LIMIT);
    calls.set(id, { resolve, reject, timer });
    worker.postMessage({ id, graph, mode, ...extra });
  });
}

// Drawing

function make(name, attributes = {}, text) {
  const element = document.createElementNS(SVG, name);
  for (const key in attributes) element.setAttribute(key, attributes[key]);
  if (text !== undefined) element.textContent = text;
  return element;
}

/** What to draw, with every position measured from the corner of the whole graph. */
function scene(graph) {
  const nodes = new Map();
  const edges = new Map();
  const origins = new Map([[graph.id, [0, 0]]]);
  const splineContainers = new Set();
  const pending = [];
  const hasSplines = options => Object.entries(options ?? {}).some(([key, value]) => key.endsWith('edgeRouting') && value === 'SPLINES');
  if (hasSplines(graph.layoutOptions)) splineContainers.add(graph.id);
  const centered = (label, x, y, fallback) => {
    const w = label.width ?? 0, h = label.height ?? 0;
    if (fallback && !w && !h && !label.x && !label.y) return { text: label.text, x: fallback[0], y: fallback[1] };
    return { text: label.text, x: x + (label.x ?? 0) + w / 2, y: y + (label.y ?? 0) + h / 2 };
  };
  (function collect(parent, x, y) {
    for (const node of parent.children ?? []) {
      const left = x + (node.x ?? 0), top = y + (node.y ?? 0);
      const nw = node.width ?? 0, nh = node.height ?? 0;
      const group = !!node.children?.length;
      origins.set(node.id, [left, top]);
      if (hasSplines(node.layoutOptions)) splineContainers.add(node.id);
      const fallback = !group && (nw || nh) ? [left + nw / 2, top + nh / 2] : null;
      const ports = (node.ports ?? []).map(port => ({
        box: [port.x ?? 0, port.y ?? 0, port.width ?? 0, port.height ?? 0],
        labels: (port.labels ?? []).map(label => centered(label, left + (port.x ?? 0), top + (port.y ?? 0))),
      }));
      nodes.set(node.id, {
        box: [left, top, nw, nh],
        group,
        name: node.labels?.[0]?.text ?? node.id,
        labels: (node.labels ?? []).map(label => centered(label, left, top, fallback)),
        ports,
      });
      collect(node, left, top);
    }
    pending.push(...(parent.edges ?? []).map(edge => [edge, parent.id]));
  })(graph, 0, 0);
  const rootSplines = splineContainers.has(graph.id);
  pending.forEach(([edge, parent], index) => {
    if (!edge.sections?.length) return;
    const container = edge.container ?? parent;
    const [x, y] = origins.get(container) ?? [0, 0];
    edges.set(edge.id ?? `edge ${index}`, {
      ends: [...(edge.sources ?? []), ...(edge.targets ?? [])],
      splines: splineContainers.has(container) || rootSplines,
      routes: edge.sections.map(s => [s.startPoint, ...(s.bendPoints ?? []), s.endPoint].map(p => [p.x + x, p.y + y])),
      labels: (edge.labels ?? []).map(label => centered(label, x, y)),
    });
  });
  return { nodes, edges, splines: rootSplines, width: graph.width ?? 0, height: graph.height ?? 0 };
}

const at = ([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`;

/** Extracts on-curve anchors from ELK's piecewise spline and fits a C1-smooth monotone cubic Bézier curve. */
function smoothSpline(points) {
  if (points.length <= 4) return points;
  const raw = [points[0]];
  for (let i = 3; i < points.length; i += 3) raw.push(points[i]);
  const last = points[points.length - 1];
  if (Math.hypot(raw[raw.length - 1][0] - last[0], raw[raw.length - 1][1] - last[1]) > 0.5) raw.push(last);
  const dedup = [raw[0]];
  for (let i = 1; i < raw.length; i++) {
    const prev = dedup[dedup.length - 1];
    if (Math.hypot(raw[i][0] - prev[0], raw[i][1] - prev[1]) > 0.5) dedup.push(raw[i]);
  }
  if (dedup.length < 2) return points;
  const anchors = [dedup[0]];
  for (let i = 1; i < dedup.length - 1; i++) {
    const a = anchors[anchors.length - 1], b = dedup[i], c = dedup[i + 1];
    const span = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const cross = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
    if (!span || cross / span > 0.5) anchors.push(b);
  }
  anchors.push(dedup[dedup.length - 1]);
  const endVec = [points[points.length - 1][0] - points[points.length - 2][0], points[points.length - 1][1] - points[points.length - 2][1]];
  const preferX = Math.abs(endVec[0]) >= Math.abs(endVec[1]);
  if (anchors.length === 2) {
    const [a, b] = anchors;
    const dx = b[0] - a[0], dy = b[1] - a[1];
    if (preferX) return [a, [a[0] + dx / 3, a[1]], [b[0] - dx / 3, b[1]], b];
    return [a, [a[0], a[1] + dy / 3], [b[0], b[1] - dy / 3], b];
  }
  const monotonic = axis => {
    let inc = true, dec = true;
    for (let i = 0; i < anchors.length - 1; i++) {
      const d = anchors[i + 1][axis] - anchors[i][axis];
      if (d <= 0.5) inc = false;
      if (d >= -0.5) dec = false;
    }
    return inc || dec;
  };
  const hermite = axis => {
    const other = 1 - axis, k = anchors.length;
    const h = [], d = [];
    for (let i = 0; i < k - 1; i++) {
      const dt = anchors[i + 1][axis] - anchors[i][axis];
      h.push(dt);
      d.push((anchors[i + 1][other] - anchors[i][other]) / dt);
    }
    const m = Array(k).fill(0);
    for (let i = 1; i < k - 1; i++) {
      if (d[i - 1] * d[i] > 0) {
        const h0 = Math.abs(h[i - 1]), h1 = Math.abs(h[i]);
        const w1 = 2 * h1 + h0, w2 = h1 + 2 * h0;
        m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
      }
    }
    const out = [anchors[0]];
    for (let i = 0; i < k - 1; i++) {
      const dt = h[i] / 3;
      const c1 = [0, 0], c2 = [0, 0];
      c1[axis] = anchors[i][axis] + dt;
      c1[other] = anchors[i][other] + m[i] * dt;
      c2[axis] = anchors[i + 1][axis] - dt;
      c2[other] = anchors[i + 1][other] - m[i + 1] * dt;
      out.push(c1, c2, anchors[i + 1]);
    }
    return out;
  };
  if (monotonic(0)) return hermite(0);
  if (monotonic(1)) return hermite(1);
  const out = [anchors[0]];
  for (let i = 0; i < anchors.length - 1; i++) {
    const p0 = anchors[Math.max(0, i - 1)], p1 = anchors[i], p2 = anchors[i + 1], p3 = anchors[Math.min(anchors.length - 1, i + 2)];
    out.push([p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6], p2);
  }
  return out;
}

function path(points, splines) {
  if (splines && points.length >= 4) {
    const curve = smoothSpline(points);
    let d = `M${at(curve[0])}`;
    let i = 1;
    while (i + 2 < curve.length) {
      d += `C${at(curve[i])} ${at(curve[i + 1])} ${at(curve[i + 2])}`;
      i += 3;
    }
    if (i + 1 < curve.length) d += `Q${at(curve[i])} ${at(curve[i + 1])}`;
    else if (i < curve.length) d += `L${at(curve[i])}`;
    return d;
  }
  let d = `M${at(points[0])}`;
  for (let i = 1; i < points.length - 1; i++) {
    const corner = points[i];
    const toward = other => {
      const dx = other[0] - corner[0], dy = other[1] - corner[1];
      const length = Math.hypot(dx, dy) || 1;
      const radius = Math.min(6, length / 2);
      return [corner[0] + dx / length * radius, corner[1] + dy / length * radius];
    };
    d += `L${at(toward(points[i - 1]))}Q${at(corner)} ${at(toward(points[i + 1]))}`;
  }
  return `${d}L${at(points[points.length - 1])}`;
}

/** Points at equal distances along a path, to move one route into another. */
const STEPS = 24;
function sample(d) {
  const line = make('path', { d });
  const length = line.getTotalLength();
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const p = line.getPointAtLength(length * i / STEPS);
    return [p.x, p.y];
  });
}

/** An arrow head at the end of a route. */
function head(points) {
  const end = points[points.length - 1];
  let before = points[points.length - 2] ?? end;
  for (let i = points.length - 2; i >= 0 && Math.hypot(end[0] - before[0], end[1] - before[1]) < 0.5; i--) before = points[i];
  const angle = Math.atan2(end[1] - before[1], end[0] - before[0]);
  const point = (back, side) => [end[0] - back * Math.cos(angle) - side * Math.sin(angle), end[1] - back * Math.sin(angle) + side * Math.cos(angle)];
  return `M${at(end)}L${at(point(8, 4))}L${at(point(8, -4))}Z`;
}

const PAD = 20;
const svg = $('graph');
const layers = ['groups', 'edges', 'nodes', 'labels'].map(() => svg.appendChild(make('g')));
const [groupLayer, edgeLayer, nodeLayer, labelLayer] = layers;
let shown = { nodes: new Map(), edges: new Map(), view: null };
let frame;
let manualView = false;
let dragged = false;

/** The part of the graph to show, never enlarged more than a little. */
function view(drawing) {
  const { clientWidth, clientHeight } = $('stage');
  if (!clientWidth || !clientHeight) return shown.view ?? [-PAD, -PAD, Math.max(1, drawing.width + 2 * PAD), Math.max(1, drawing.height + 2 * PAD)];
  const scale = Math.min(1.35, clientWidth / (drawing.width + 2 * PAD), clientHeight / (drawing.height + 2 * PAD));
  const width = clientWidth / scale, height = clientHeight / scale;
  return [(drawing.width - width) / 2, (drawing.height - height) / 2, width, height];
}

function setViewBox(box) {
  shown.view = box;
  svg.setAttribute('viewBox', box.map(v => v.toFixed(2)).join(' '));
}

function zoomAt(factor, clientX, clientY) {
  if (!shown.view || !shown.drawing) return;
  cancelAnimationFrame(frame);
  const stage = $('stage');
  const rect = stage.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const [vx, vy, vw, vh] = shown.view;
  const fit = view(shown.drawing);
  const minW = fit[2] / 6;
  const maxW = fit[2] * 5;
  const nextW = Math.min(maxW, Math.max(minW, vw * factor));
  const ratio = nextW / vw;
  const nextH = vh * ratio;
  const rx = (clientX - rect.left) / rect.width;
  const ry = (clientY - rect.top) / rect.height;
  manualView = true;
  setViewBox([vx + (vw - nextW) * rx, vy + (vh - nextH) * ry, nextW, nextH]);
}

function fitView(animate = true) {
  manualView = false;
  if (shown.drawing) draw(shown.drawing, animate);
}

const mix = (a, b, t) => a.map((value, i) => value + (b[i] - value) * t);

function draw(drawing, animate = true) {
  cancelAnimationFrame(frame);
  const old = shown;
  const moving = animate && !calm.matches && !document.hidden && old.view;
  const next = { nodes: new Map(), edges: new Map(), view: manualView && old.view ? old.view : view(drawing), drawing };
  const steps = [];

  for (const [id, item] of old.nodes) if (!drawing.nodes.has(id)) item.element.remove();
  for (const [id, item] of old.edges) if (!drawing.edges.has(id)) item.element.remove();
  labelLayer.replaceChildren();

  for (const [id, node] of drawing.nodes) {
    const before = old.nodes.get(id);
    const element = before?.element ?? nodeElement(id);
    element.classList.toggle('group', node.group);
    element.setAttribute('tabindex', node.group ? -1 : 0);
    element.setAttribute('aria-label', node.name);
    if (node.group) { element.removeAttribute('role'); element.removeAttribute('aria-pressed'); }
    else element.setAttribute('role', 'button');
    const [rect] = element.children;
    rect.setAttribute('rx', node.group ? 10 : 6);
    while (element.children.length > 1) element.lastChild.remove();
    for (const port of node.ports ?? []) {
      const [px, py, pw, ph] = port.box;
      element.append(make('rect', { class: 'port', x: px, y: py, width: Math.max(0, pw), height: Math.max(0, ph), rx: 1.5 }));
      for (const label of port.labels) labelLayer.append(make('text', { class: 'edge-label', x: label.x, y: label.y }, label.text));
    }
    for (const label of node.labels) element.append(make('text', { x: label.x - node.box[0], y: label.y - node.box[1] }, label.text));
    (node.group ? groupLayer : nodeLayer).append(element);
    const item = { element, box: node.box };
    const place = box => {
      item.box = box;
      element.setAttribute('transform', `translate(${box[0].toFixed(2)} ${box[1].toFixed(2)})`);
      rect.setAttribute('width', Math.max(0, box[2]));
      rect.setAttribute('height', Math.max(0, box[3]));
    };
    const [x, y, width, height] = node.box;
    const from = before?.box ?? [x + width / 2, y + height / 2, width, height];
    if (moving && before) steps.push(t => place(mix(from, node.box, t)));
    else {
      place(node.box);
      if (moving) steps.push(t => { element.style.opacity = t < 1 ? t : ''; });
    }
    next.nodes.set(id, item);
  }

  for (const [id, edge] of drawing.edges) {
    const before = old.edges.get(id);
    const element = before?.element ?? make('g');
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
    const ends = routed.map(points => points.length > 1 && head(isSpline || points.length === 2 ? points : points.slice(-2)));
    const item = { element, routes: exact.map(sample), ends: edge.ends };
    const put = (lines, heads) => element.replaceChildren(...lines.flatMap((d, i) => [make('path', { class: 'edge', d }), make('path', { class: 'head', d: heads[i] || '' })]));
    const settle = () => { put(exact, ends); mark(); };
    if (moving && before?.routes.length === item.routes.length) {
      const from = before.routes;
      const to = item.routes;
      item.routes = from;
      steps.push(t => {
        if (t === 1) { item.routes = to; return settle(); }
        const now = from.map((points, i) => points.map((p, j) => mix(p, to[i][j], t)));
        item.routes = now;
        put(now.map(points => `M${points.map(at).join('L')}`), now.map(head));
      });
    } else {
      settle();
      if (moving) steps.push(t => { element.style.opacity = t < 1 ? t * t : ''; });
    }
    next.edges.set(id, item);
    for (const label of edge.labels) labelLayer.append(make('text', { class: 'edge-label', x: label.x, y: label.y }, label.text));
  }

  shown = next;
  mark();
  const target = next.view;
  const look = box => { next.view = box; svg.setAttribute('viewBox', box.map(v => v.toFixed(2)).join(' ')); };
  if (!moving) return look(target);
  const from = old.view;
  steps.push(t => { look(mix(from, target, t)); labelLayer.style.opacity = t < 1 ? Math.max(0, 2 * t - 1) : ''; });
  const began = performance.now();
  (function tick(now) {
    const t = Math.min(1, Math.max(0, (now - began) / 420));
    const eased = t === 1 ? 1 : 1 - (1 - t) ** 3;
    for (const step of steps) step(eased);
    if (t < 1) frame = requestAnimationFrame(tick);
  })(began);
}

function nodeElement(id) {
  const element = make('g', { class: 'node' });
  element.append(make('rect'));
  element.addEventListener('click', event => { event.stopPropagation(); press(id); });
  element.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    press(id);
  });
  return element;
}

// The graph being edited

let samples = {};
let graph;
let selected = null;
let connecting = false;
let lastRun = 0;

const ruler = document.createElement('canvas').getContext('2d');
ruler.font = '13px system-ui, -apple-system, "Segoe UI", sans-serif';
const textWidth = text => Math.ceil(ruler.measureText(text).width) + 1;

/** Fits the labels, and the nodes around them, to the font of this browser. */
function fit(target) {
  walk(target, node => {
    for (const label of node.labels ?? []) label.width = textWidth(label.text);
    if (!node.children && node.height === HEIGHT && node.labels?.[0]) node.width = Math.max(64, node.labels[0].width + 28);
  });
  for (const edge of target.edges ?? []) for (const label of edge.labels ?? []) label.width = textWidth(label.text);
  return target;
}

function walk(parent, visit) {
  for (const node of [...parent.children ?? []]) {
    visit(node, parent);
    walk(node, visit);
  }
}

function find(id) {
  let found;
  walk(graph, (node, parent) => { if (node.id === id) found = { node, parent }; });
  return found;
}

/** Only `layered` takes edges between groups, so the others get the nodes without them. */
function flat(source) {
  const children = [];
  const edges = [...source.edges ?? []];
  walk(source, node => {
    if (node.children?.length) edges.push(...node.edges ?? []);
    else children.push(node);
  });
  return { ...source, children, edges };
}

const nested = source => (source.children ?? []).some(node => node.children?.length);

function optionsOf(source) {
  const get = name => Object.entries(source.layoutOptions ?? {}).find(([key]) => key === name || key.endsWith(`.${name}`))?.[1];
  const algorithm = (get('algorithm') ?? 'layered').split('.').pop();
  return {
    algorithm,
    direction: get('direction'),
    routing: get('edgeRouting'),
    spacing: algorithm === 'disco' ? get('spacing.componentComponent') : get('spacing.nodeNode'),
  };
}

function showControls() {
  for (const label of document.querySelectorAll('[data-only]')) label.hidden = !label.dataset.only.split(' ').includes(controls.algorithm.value);
}

/** Copies the controls into the options of the graph. */
function applyControls(changed = null) {
  const options = { ...graph.layoutOptions };
  const set = (name, value) => {
    for (const key of Object.keys(options)) if (key === name || key === `elk.${name}` || key === `org.eclipse.elk.${name}`) delete options[key];
    if (value !== undefined) options[name === 'algorithm' ? name : `elk.${name}`] = value;
  };
  const algorithm = controls.algorithm.value;
  const layered = algorithm === 'layered';
  const disco = algorithm === 'disco';
  const spacing = Number(controls.spacing.value);
  const spaced = !document.querySelector('[name="spacing"]').closest('label').hidden;
  $('spacing-value').textContent = String(spacing);
  set('algorithm', algorithm);
  set('direction', layered || algorithm === 'mrtree' ? controls.direction.value : undefined);
  set('edgeRouting', layered ? controls.routing.value : undefined);
  if (disco && !Object.keys(options).some(k => k.endsWith('componentLayoutAlgorithm'))) {
    options['elk.disco.componentCompaction.componentLayoutAlgorithm'] = 'layered';
  }
  if (changed === null || changed === controls.spacing || changed === controls.algorithm) {
    set('spacing.nodeNode', spaced && !disco ? String(spacing) : undefined);
    set('spacing.componentComponent', disco ? String(spacing) : undefined);
    set('layered.spacing.nodeNodeBetweenLayers', layered ? String(Math.round(spacing * 1.7)) : undefined);
  }
  graph.layoutOptions = options;
}

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

async function run({ fromText = false, animate = true } = {}) {
  const turn = ++lastRun;
  const grouped = nested(graph);
  const algorithm = optionsOf(graph).algorithm;
  const sent = grouped && !fromText && algorithm !== 'layered' ? flat(graph) : graph;
  if (!fromText) $('source').value = JSON.stringify(sent, null, 2);
  const slow = setTimeout(() => { if (turn === lastRun) $('status').textContent = 'Laying out…'; }, 150);
  try {
    const { result, time } = await layout(sent);
    clearTimeout(slow);
    if (turn !== lastRun) return;
    const drawing = scene(result);
    draw(drawing, animate);
    fail();
    const leaves = [...drawing.nodes.values()].filter(node => !node.group).length;
    const count = (sent.edges ?? []).length;
    let text = `${plural(leaves, 'node')}${count ? ` and ${plural(count, 'edge')}` : ''} in ${time.toFixed(1)} ms`;
    if (count && !drawing.edges.size) text += `. ${algorithm} ignores edges`;
    else if (sent !== graph) text += `. Groups need layered`;
    $('status').textContent = text;
  } catch (error) {
    clearTimeout(slow);
    if (turn !== lastRun) return;
    fail(explain(error.message, algorithm));
  }
}

function explain(message, algorithm) {
  if (/^Cycle detected/.test(message) || (algorithm === 'radial' && /tree|root/i.test(message))) return 'radial needs a tree, and this graph has a cycle. Try another algorithm, or the graph “Modules”.';
  return message;
}

function fail(text) {
  $('message').hidden = !text;
  $('message').textContent = text ?? '';
  $('json-error').hidden = !text;
  $('json-error').textContent = text ?? '';
  $('json').classList.toggle('invalid', !!text);
  $('stage').classList.toggle('stale', !!text);
  $('export-svg').disabled = !!text;
  $('export-svg-anim').disabled = !!text;
  if (text) $('status').textContent = 'No layout';
}

function select(id) {
  selected = id;
  if (id === null) connecting = false;
  mark();
}

/** Shows what is selected. */
function mark() {
  for (const [id, { element }] of shown.nodes) {
    element.classList.toggle('selected', id === selected);
    if (element.getAttribute('role')) element.setAttribute('aria-pressed', id === selected);
  }
  for (const { element, ends } of shown.edges.values()) for (const line of element.querySelectorAll('.edge')) line.classList.toggle('near', ends.includes(selected));
  $('add').textContent = selected === null ? 'Add node' : 'Add linked node';
  $('remove').disabled = selected === null;
  $('connect').disabled = selected === null;
  $('connect').textContent = connecting ? 'Choose a node' : 'Connect';
  $('connect').setAttribute('aria-pressed', connecting);
}

function press(id) {
  if (!find(id) || shown.nodes.get(id)?.element.classList.contains('group')) return;
  if (connecting && id !== selected) {
    link(selected, id);
    connecting = false;
    mark();
    return run();
  }
  select(id === selected ? null : id);
}

function link(source, target) {
  const taken = new Set((graph.edges ?? []).map(edge => edge.id));
  walk(graph, node => { for (const edge of node.edges ?? []) taken.add(edge.id); });
  let id = `${source}-${target}`;
  for (let i = 2; taken.has(id); i++) id = `${source}-${target}-${i}`;
  (graph.edges ??= []).push({ id, sources: [source], targets: [target] });
}

$('add').onclick = () => {
  const taken = new Set();
  walk(graph, node => taken.add(node.id));
  let number = 1;
  while (taken.has(`new${number}`)) number++;
  const like = selected !== null && find(selected);
  const text = `new ${number}`;
  const node = { id: `new${number}`, width: Math.max(64, textWidth(text) + 28), height: HEIGHT, labels: [{ text, width: textWidth(text), height: 16 }], layoutOptions: { 'elk.nodeLabels.placement': 'INSIDE H_CENTER V_CENTER' } };
  const parent = like ? like.parent : graph;
  (parent.children ??= []).push(node);
  if (like) link(selected, node.id);
  run();
};
$('connect').onclick = () => { connecting = !connecting; mark(); };
$('remove').onclick = () => {
  const gone = find(selected);
  if (!gone) return;
  const dropEdges = node => {
    const mentions = edge => [...edge.sources ?? [], ...edge.targets ?? []].some(id => id === node.id || node.ports?.some(port => port.id === id));
    (function clean(parent) {
      if (parent.edges) parent.edges = parent.edges.filter(edge => !mentions(edge));
      parent.children?.forEach(clean);
    })(graph);
  };
  dropEdges(gone.node);
  gone.parent.children = gone.parent.children.filter(node => node !== gone.node);
  // A group without nodes would become a node without a size.
  let parent = gone.parent;
  while (parent !== graph && !parent.children.length) {
    const empty = find(parent.id);
    if (!empty) break;
    dropEdges(empty.node);
    empty.parent.children = empty.parent.children.filter(node => node !== empty.node);
    parent = empty.parent;
  }
  select(null);
  $('add').focus();
  run();
};
$('reset').onclick = () => open(controls.sample.value);
async function downloadSvg(animated = false) {
  if (!graph) return;
  const algorithm = optionsOf(graph).algorithm;
  const sent = nested(graph) && algorithm !== 'layered' ? flat(graph) : graph;
  try {
    const { svg: text } = await layout(sent, animated ? 'svg-animated' : 'svg');
    const url = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml;charset=utf-8' }));
    const linkEl = document.createElement('a');
    linkEl.href = url;
    linkEl.download = `${controls.sample.value || 'graph'}${animated ? '-animated' : ''}.svg`;
    linkEl.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error) {
    fail(explain(error.message, algorithm));
  }
}
$('export-svg').onclick = () => downloadSvg(false);
$('export-svg-anim').onclick = () => downloadSvg(true);
const showcase = createShowcase({
  layout,
  scene,
  smoothSpline,
  path,
  head,
  sample,
  flat,
  nested,
  getGraph: () => graph,
  getSamples: () => samples,
});
$('showcase').onclick = event => showcase.launch(event.currentTarget);
$('showcase-top').onclick = event => showcase.launch(event.currentTarget);
$('stage').onclick = () => {
  if (dragged) { dragged = false; return; }
  select(null);
};
$('zoom-in').onclick = event => {
  event.stopPropagation();
  const rect = $('stage').getBoundingClientRect();
  zoomAt(0.75, rect.left + rect.width / 2, rect.top + rect.height / 2);
};
$('zoom-out').onclick = event => {
  event.stopPropagation();
  const rect = $('stage').getBoundingClientRect();
  zoomAt(1 / 0.75, rect.left + rect.width / 2, rect.top + rect.height / 2);
};
$('zoom-fit').onclick = event => { event.stopPropagation(); fitView(true); };

// Wheel zoom + pointer drag pan + 2-finger pinch zoom
const stageEl = $('stage');
const pointers = new Map();
let panStart = null;
let pinchStart = null;

stageEl.addEventListener('wheel', event => {
  if (!shown.view) return;
  event.preventDefault();
  const factor = Math.exp(event.deltaY * 0.0015);
  zoomAt(factor, event.clientX, event.clientY);
}, { passive: false });

stageEl.addEventListener('pointerdown', event => {
  if (event.button !== 0 || event.target.closest('.zoom, .message')) return;
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (pointers.size === 1) {
    panStart = { id: event.pointerId, x: event.clientX, y: event.clientY, view: shown.view ? [...shown.view] : null, moved: false };
    pinchStart = null;
  } else if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinchStart = { dist: Math.hypot(b.x - a.x, b.y - a.y) || 1, midX: (a.x + b.x) / 2, midY: (a.y + b.y) / 2, view: shown.view ? [...shown.view] : null };
    panStart = null;
    dragged = true;
  }
});

stageEl.addEventListener('pointermove', event => {
  if (!pointers.has(event.pointerId)) return;
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (pinchStart && pointers.size === 2 && pinchStart.view) {
    const [a, b] = [...pointers.values()];
    const dist = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const midX = (a.x + b.x) / 2, midY = (a.y + b.y) / 2;
    const rect = stageEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const [vx, vy, vw, vh] = pinchStart.view;
    const fit = view(shown.drawing);
    const nextW = Math.min(fit[2] * 5, Math.max(fit[2] / 6, vw * (pinchStart.dist / dist)));
    const ratio = nextW / vw;
    const nextH = vh * ratio;
    const rx = (pinchStart.midX - rect.left) / rect.width;
    const ry = (pinchStart.midY - rect.top) / rect.height;
    const dx = ((midX - pinchStart.midX) / rect.width) * nextW;
    const dy = ((midY - pinchStart.midY) / rect.height) * nextH;
    manualView = true;
    setViewBox([vx + (vw - nextW) * rx - dx, vy + (vh - nextH) * ry - dy, nextW, nextH]);
    return;
  }
  if (!panStart || panStart.id !== event.pointerId || !panStart.view) return;
  const dxPx = event.clientX - panStart.x;
  const dyPx = event.clientY - panStart.y;
  if (!panStart.moved && Math.hypot(dxPx, dyPx) < 4) return;
  if (!panStart.moved) {
    panStart.moved = true;
    dragged = true;
    stageEl.classList.add('panning');
    try { stageEl.setPointerCapture(event.pointerId); } catch {}
  }
  cancelAnimationFrame(frame);
  const rect = stageEl.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const [vx, vy, vw, vh] = panStart.view;
  manualView = true;
  setViewBox([vx - (dxPx / rect.width) * vw, vy - (dyPx / rect.height) * vh, vw, vh]);
});

function endPointer(event) {
  pointers.delete(event.pointerId);
  if (panStart?.id === event.pointerId) {
    if (panStart.moved) stageEl.classList.remove('panning');
    panStart = null;
  }
  if (pointers.size < 2) pinchStart = null;
}
stageEl.addEventListener('pointerup', endPointer);
stageEl.addEventListener('pointercancel', endPointer);
document.addEventListener('keydown', event => { if (event.key === 'Escape') select(null); });

function open(name, animate = true) {
  manualView = false;
  graph = structuredClone(samples[name]);
  select(null);
  const options = optionsOf(graph);
  controls.sample.value = name;
  controls.algorithm.value = options.algorithm;
  controls.direction.value = innerWidth < 640 && options.algorithm === 'layered' ? 'DOWN' : options.direction ?? (options.algorithm === 'mrtree' ? 'DOWN' : 'RIGHT');
  controls.routing.value = options.routing ?? 'ORTHOGONAL';
  controls.spacing.value = options.spacing ?? 26;
  showControls();
  applyControls();
  return run({ animate });
}

$('controls').oninput = event => {
  if (event.target === controls.sample) return open(controls.sample.value);
  showControls();
  applyControls(event.target);
  run();
};
$('controls').onsubmit = event => event.preventDefault();

let typing;
$('source').oninput = () => {
  clearTimeout(typing);
  typing = setTimeout(() => {
    lastRun++;
    let value;
    try { value = JSON.parse($('source').value); } catch (error) { return fail(`This is not valid JSON yet: ${error.message}`); }
    if (!value || typeof value !== 'object' || Array.isArray(value)) return fail('The graph has to be a JSON object.');
    graph = value;
    select(null);
    const options = optionsOf(graph);
    for (const [name, option] of Object.entries(options)) {
      const control = controls[name];
      if (option !== undefined && (!control.options || [...control.options].some(o => o.value === option))) control.value = option;
    }
    $('spacing-value').textContent = String(controls.spacing.value);
    showControls();
    run({ fromText: true });
  }, 250);
};

for (const button of document.querySelectorAll('.copy')) {
  button.onclick = async () => {
    const command = button.previousElementSibling;
    try {
      await navigator.clipboard.writeText(command.textContent);
      button.textContent = 'Copied';
    } catch {
      getSelection().selectAllChildren(command);
      button.textContent = 'Press copy';
    }
    setTimeout(() => { button.textContent = 'Copy'; }, 1600);
  };
}

new ResizeObserver(() => {
  const { clientWidth, clientHeight } = $('stage');
  if (shown.drawing && clientWidth > 0 && clientHeight > 0 && !manualView) draw(shown.drawing, false);
}).observe($('stage'));

// Gallery

const GALLERY = [
  ['architecture', 'Flowcharts, pipelines and architectures'],
  ['splines', 'The same algorithm, with curved edges'],
  ['tree', 'Trees'],
  ['radial', 'Trees around a center'],
  ['stress', 'Networks without a direction'],
  ['packing', 'Dashboards and boxes'],
];

function picture(drawing) {
  const image = make('svg', { viewBox: `-2 -2 ${drawing.width + 4} ${drawing.height + 4}`, 'aria-hidden': true });
  const box = node => make('rect', { x: node.box[0], y: node.box[1], width: node.box[2], height: node.box[3], rx: node.group ? 10 : 6 });
  const wrap = (node, name) => { const g = make('g', { class: name }); g.append(box(node)); return g; };
  const nodes = [...drawing.nodes.values()];
  for (const node of nodes) if (node.group) image.append(wrap(node, 'node group'));
  for (const edge of drawing.edges.values()) for (const points of edge.routes) image.append(make('path', { class: 'edge', d: path(points, drawing.splines), 'vector-effect': 'non-scaling-stroke' }));
  for (const node of nodes) if (!node.group) image.append(wrap(node, 'node'));
  return image;
}

async function fillGallery() {
  for (const [name, purpose] of GALLERY) {
    const { result } = await layout(samples[name]);
    const card = document.createElement('button');
    card.type = 'button';
    const caption = document.createElement('span');
    const title = document.createElement('strong');
    title.textContent = optionsOf(samples[name]).algorithm;
    caption.append(title, purpose);
    card.append(picture(scene(result)), caption);
    card.onclick = () => {
      open(name);
      document.querySelector('.demo').scrollIntoView({ block: 'start' });
      controls.sample.focus({ preventScroll: true });
    };
    $('gallery').append(card);
  }
}

start();
try {
  const names = [...controls.sample.options].map(option => option.value);
  const loaded = await Promise.all(names.map(async name => {
    const response = await fetch(`examples/${name}.json`);
    if (!response.ok) throw new Error('The example graphs did not load. Reload the page to try again.');
    return [name, fit(await response.json())];
  }));
  samples = Object.fromEntries(loaded);
  await open('architecture', false);
  await fillGallery();
} catch (error) {
  fail(error.message);
}
