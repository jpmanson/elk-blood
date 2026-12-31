// Prints random flat graphs for ELK Layered, one per line.
// Usage: node generate_layered.js [count] [seed] [largest node count]
// DENSE=1 prints equally sized, densely connected rows of nodes instead. Their edges often need split segments.
const count = +(process.argv[2] ?? 1000);
let state = +(process.argv[3] ?? 1);
const largest = +(process.argv[4] ?? 12);
const next = () => (state = (state * 48271) % 2147483647) / 2147483647;
const int = (a, b) => a + Math.floor(next() * (b - a + 1));
const chance = p => next() < p;
const pick = xs => xs[int(0, xs.length - 1)];

function options() {
  const o = {};
  if (chance(0.3)) return o;
  if (chance(0.2)) o['elk.algorithm'] = 'layered';
  if (chance(0.4)) o['elk.direction'] = pick(['RIGHT', 'DOWN', 'LEFT', 'UP']);
  if (chance(0.3)) o['elk.randomSeed'] = int(1, 1e6);
  if (chance(0.3)) o['elk.padding'] = `[top=${int(0, 50)},left=${int(0, 50)},bottom=${int(0, 50)},right=${int(0, 50)}]`;
  const spacing = (p, id) => { if (chance(p)) o[id] = chance(0.7) ? int(0, 60) : next() * 60; };
  spacing(0.3, 'elk.spacing.nodeNode');
  spacing(0.2, 'elk.spacing.edgeNode');
  spacing(0.2, 'elk.spacing.edgeEdge');
  spacing(0.2, 'elk.spacing.componentComponent');
  spacing(0.2, 'elk.layered.spacing.nodeNodeBetweenLayers');
  spacing(0.2, 'elk.layered.spacing.edgeNodeBetweenLayers');
  spacing(0.2, 'elk.layered.spacing.edgeEdgeBetweenLayers');
  if (chance(0.2)) o['elk.aspectRatio'] = 0.3 + next() * 3;
  if (chance(0.2)) o['elk.layered.thoroughness'] = int(1, 20);
  if (chance(0.2)) o['elk.separateConnectedComponents'] = pick([true, false]);
  if (chance(0.1)) o['elk.layered.crossingMinimization.greedySwitch.type'] = pick(['TWO_SIDED', 'OFF']);
  if (chance(0.1)) o['elk.layered.crossingMinimization.greedySwitch.activationThreshold'] = int(0, 20);
  if (chance(0.1)) { o['elk.nodeSize.constraints'] = 'MINIMUM_SIZE'; o['elk.nodeSize.minimum'] = `(${int(0, 900)}, ${int(0, 900)})`; }
  if (chance(0.05)) o['elk.nodeSize.fixedGraphSize'] = true;
  return o;
}
function graph(n) {
  let ids = 0;
  const same = chance(0.3), priorities = chance(0.2), skips = chance(0.05);
  const size = () => same ? 30 : chance(0.05) ? 0 : chance(0.8) ? int(1, 120) : next() * 120;
  function level(id, depth) {
    const amount = depth ? int(1, 5) : int(1, largest);
    const children = Array.from({ length: amount }, () => {
      const child = { id: `n${n}_${ids++}`, width: size(), height: size() };
      if (depth < 2 && chance(0.04)) return level(child.id, depth + 1);
      const o = {};
      if (priorities && chance(0.3)) o['elk.priority'] = int(-2, 5);
      if (skips && chance(0.1)) o['elk.noLayout'] = true;
      if (Object.keys(o).length) child.layoutOptions = o;
      return child;
    });
    const edges = [];
    if (amount > 1) for (let i = int(0, Math.ceil(amount * pick([1, 1.3, 2, 3]))); i > 0; i--) {
      const from = int(0, amount - 1);
      let to = int(0, amount - 2);
      if (to >= from) to++;
      const [a, b] = chance(0.8) && from > to ? [to, from] : [from, to];
      const edge = { id: `e${n}_${ids++}`, sources: [children[a].id], targets: [children[b].id] };
      const o = {};
      if (priorities && chance(0.3)) o[`elk.layered.priority.${pick(['direction', 'shortness', 'straightness'])}`] = int(0, 5);
      if (chance(0.02)) o['elk.edge.thickness'] = int(0, 9);
      if (Object.keys(o).length) edge.layoutOptions = o;
      edges.push(edge);
    }
    return { id, layoutOptions: options(), children, edges };
  }
  return level('root', 0);
}
function dense(n) {
  const rows = int(2, 4), width = int(2, pick([5, 12])), size = pick([20, 30, 40]);
  const children = Array.from({ length: rows * width }, (_, i) =>
    ({ id: `n${n}_${i}`, width: 30, height: chance(0.9) ? size : size * pick([0.5, 2]) }));
  const edges = [], density = pick([0.1, 0.2, 0.3, 0.5, 0.8]);
  for (let r = 1; r < rows; r++) for (let a = 0; a < width; a++) for (let b = 0; b < width; b++)
    if (chance(density)) edges.push({ id: `e${n}_${edges.length}`,
      sources: [children[(r - 1) * width + a].id], targets: [children[r * width + b].id] });
  return { id: 'root', layoutOptions: { 'elk.randomSeed': int(1, 1e6), 'elk.spacing.nodeNode': pick([10, 20, 30]) }, children, edges };
}
for (let i = 0; i < count; i++) console.log(JSON.stringify((process.env.DENSE ? dense : graph)(i)));
