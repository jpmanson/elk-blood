// Prints random flat graphs for ELK Layered, one per line.
// Usage: node generate_layered.js [count] [seed] [largest node count]
// PORTS=1 adds ports, port constraints and edges that share ports.
// LABELS=1 adds labels to nodes and ports, and options that size nodes.
// EDGE_LABELS=1 adds labels to edges, and options that place them.
// LOOPS=1 adds self loops, and options that place them.
// DENSE=1 prints equally sized, densely connected rows of nodes instead. Their edges often need split segments.
const count = +(process.argv[2] ?? 1000);
let state = +(process.argv[3] ?? 1);
const largest = +(process.argv[4] ?? 12);
const next = () => (state = (state * 48271) % 2147483647) / 2147483647;
const int = (a, b) => a + Math.floor(next() * (b - a + 1));
const chance = p => next() < p;
const pick = xs => xs[int(0, xs.length - 1)];

const withPorts = !!process.env.PORTS;
// Sides that edges pass through, seen from the layout direction.
const FLOW = { RIGHT: ['EAST', 'WEST'], LEFT: ['EAST', 'WEST'], DOWN: ['SOUTH', 'NORTH'], UP: ['SOUTH', 'NORTH'] };
const some = () => chance(0.7) ? int(0, 12) : next() * 12;

const withLabels = !!process.env.LABELS;
const extent = () => chance(0.8) ? int(1, 40) : next() * 60;
const labels = (newId, most) => Array.from({ length: int(0, most) }, () =>
  ({ id: newId('l'), text: chance(0.95) ? 'text' : '', width: extent(), height: chance(0.5) ? 12 : extent(),
     ...(chance(0.2) ? { x: int(-20, 40), y: int(-20, 40) } : {}) }));
const placement = () => chance(0.05) ? '' : [pick(['INSIDE', 'OUTSIDE']), pick(['V_TOP', 'V_CENTER', 'V_BOTTOM']),
  pick(['H_LEFT', 'H_CENTER', 'H_RIGHT']), ...(chance(0.3) ? ['H_PRIORITY'] : [])].join(' ');
const sizeOptions = ['DEFAULT_MINIMUM_SIZE', 'MINIMUM_SIZE_ACCOUNTS_FOR_PADDING', 'COMPUTE_PADDING', 'OUTSIDE_NODE_LABELS_OVERHANG',
  'PORTS_OVERHANG', 'UNIFORM_PORT_SPACING', 'SPACE_EFFICIENT_PORT_LABELS', 'FORCE_TABULAR_NODE_LABELS', 'ASYMMETRICAL'];

const withLoops = !!process.env.LOOPS;
const withEdgeLabels = !!process.env.EDGE_LABELS;
const strategies = ['MEDIAN_LAYER', 'TAIL_LAYER', 'HEAD_LAYER', 'SPACE_EFFICIENT_LAYER', 'WIDEST_LAYER', 'CENTER_LAYER'];
const inline = withEdgeLabels && pick([0, 0, 0.3, 1]);

/** Labels for the middle and the ends of an edge. */
function addEdgeLabels(edge, newId) {
  edge.labels = labels(newId, pick([1, 1, 2, 4]));
  for (const label of edge.labels) {
    const o = {};
    if (chance(0.6)) o['elk.edgeLabels.placement'] = pick(['CENTER', 'HEAD', 'TAIL']);
    if (chance(inline)) o['elk.edgeLabels.inline'] = chance(0.9);
    if (chance(0.1)) o['elk.layered.edgeLabels.centerLabelPlacementStrategy'] = pick(strategies);
    if (Object.keys(o).length) label.layoutOptions = o;
  }
}

/** Labels for the node and its ports, and how to size the node for them. */
function addLabels(child, newId) {
  const o = child.layoutOptions ?? {};
  child.labels = labels(newId, pick([1, 1, 2, 5]));
  if (chance(0.8)) o['elk.nodeLabels.placement'] = placement();
  for (const label of child.labels) if (chance(0.2)) label.layoutOptions = { 'elk.nodeLabels.placement': placement() };
  if (chance(0.5)) o['elk.nodeSize.constraints'] = ['PORTS', 'PORT_LABELS', 'NODE_LABELS', 'MINIMUM_SIZE'].filter(() => chance(0.6)).join(' ');
  if (chance(0.3)) o['elk.nodeSize.options'] = sizeOptions.filter(() => chance(0.3)).join(' ');
  if (chance(0.3)) o['elk.nodeSize.minimum'] = `(${int(0, 90)}, ${int(0, 90)})`;
  if (chance(0.6)) o['elk.portLabels.placement'] = [...(chance(0.9) ? [pick(['INSIDE', 'OUTSIDE'])] : []),
    ...(chance(0.3) ? ['NEXT_TO_PORT_IF_POSSIBLE'] : []),
    ...(chance(0.4) ? [pick(['ALWAYS_SAME_SIDE', 'ALWAYS_OTHER_SAME_SIDE', 'SPACE_EFFICIENT'])] : [])].join(' ');
  if (chance(0.05)) o['elk.portLabels.nextToPortIfPossible'] = pick([true, false]);
  // Without a placement, elkjs lets these two change the default for every later node and graph.
  if (o['elk.portLabels.nextToPortIfPossible'] !== undefined || /SPACE_EFFICIENT/.test(o['elk.nodeSize.options'])) o['elk.portLabels.placement'] ??= 'OUTSIDE';
  if (chance(0.15)) o['elk.portLabels.treatAsGroup'] = pick([true, false]);
  for (const port of child.ports ?? []) if (chance(0.7)) port.labels = labels(newId, pick([1, 1, 3]));
  child.layoutOptions = o;
}

/** Gives the node ports, constraints and, now and then, options that place the ports. */
function addPorts(child, direction, newId) {
  const o = child.layoutOptions ?? {};
  if (chance(0.6)) o['elk.portConstraints'] = pick(['FREE', 'FIXED_SIDE', 'FIXED_ORDER', 'FIXED_RATIO', 'FIXED_POS', 'UNDEFINED']);
  if (chance(0.15)) o['elk.portAlignment.default'] = pick(['DISTRIBUTED', 'JUSTIFIED', 'BEGIN', 'CENTER', 'END']);
  if (chance(0.1)) o[`elk.portAlignment.${pick(['east', 'west', 'north', 'south'])}`] = pick(['DISTRIBUTED', 'JUSTIFIED', 'BEGIN', 'CENTER', 'END']);
  if (chance(0.1)) o['elk.nodeSize.options'] = 'PORTS_OVERHANG';
  const indexed = chance(0.3), sided = chance(0.8), sized = chance(0.7), lateral = pick([0, 0.4, 1]);
  child.ports = Array.from({ length: int(0, pick([2, 4, 7])) }, (_, i) => {
    const p = { id: newId('p') }, po = {};
    if (sized) { p.width = some(); p.height = some(); }
    const side = pick(chance(lateral) ? ['NORTH', 'EAST', 'SOUTH', 'WEST'] : FLOW[direction]);
    if (sided && chance(0.95)) po['elk.port.side'] = side;
    if (!sided || chance(0.7)) {
      const vertical = side === 'NORTH' || side === 'SOUTH';
      const at = chance(0.2) ? int(0, 3) * 10 : next() * (vertical ? child.width : child.height);
      const far = { EAST: child.width, SOUTH: child.height, WEST: -(p.width ?? 0), NORTH: -(p.height ?? 0) }[side];
      [p.x, p.y] = vertical ? [at, far] : [far, at];
    }
    if (indexed) po['elk.port.index'] = chance(0.2) ? int(0, 3) : i;
    if (chance(0.08)) po['elk.port.anchor'] = `(${int(-3, 12)}, ${int(-3, 12)})`;
    if (chance(0.08)) po['elk.port.borderOffset'] = int(-8, 8);
    if (chance(0.02)) po['elk.noLayout'] = true;
    if (Object.keys(po).length) p.layoutOptions = po;
    return p;
  });
  if (!child.ports.length) delete child.ports;
  if (Object.keys(o).length) child.layoutOptions = o;
}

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
  if (withLabels) {
    for (const id of ['labelLabel', 'labelNode', 'labelPortHorizontal', 'labelPortVertical', 'portPort'])
      if (chance(0.25)) o[`elk.spacing.${id}`] = chance(0.8) ? int(0, 12) : chance(0.9) ? next() * 12 : -int(1, 5);
    if (chance(0.2)) o['elk.nodeLabels.padding'] = `[top=${int(0, 20)},left=${int(0, 20)},bottom=${int(0, 20)},right=${int(0, 20)}]`;
  }
  if (withEdgeLabels) {
    for (const id of ['edgeLabel', 'labelLabel', 'labelNode'])
      if (chance(0.25)) o[`elk.spacing.${id}`] = chance(0.8) ? int(0, 12) : next() * 12;
    if (chance(0.5)) o['elk.layered.edgeLabels.sideSelection'] = pick(['ALWAYS_UP', 'ALWAYS_DOWN', 'DIRECTION_UP', 'DIRECTION_DOWN', 'SMART_UP', 'SMART_DOWN']);
    if (chance(0.5)) o['elk.layered.edgeLabels.centerLabelPlacementStrategy'] = pick(strategies);
  }
  if (withLoops) spacing(0.3, 'elk.spacing.nodeSelfLoop');
  return o;
}
function graph(n) {
  let ids = 0;
  const same = chance(0.3), priorities = chance(0.2), skips = chance(0.05);
  const size = () => same ? 30 : chance(0.05) ? 0 : chance(0.8) ? int(1, 120) : next() * 120;
  function level(id, depth) {
    const own = options();
    const direction = own['elk.direction'] ?? ((own['elk.aspectRatio'] ?? 1.6) >= 1 ? 'RIGHT' : 'DOWN');
    const portShare = withPorts ? pick([0.2, 0.6, 1]) : 0, sharing = pick([0, 0.3, 0.7]);
    const amount = depth ? int(1, 5) : int(1, largest);
    const children = Array.from({ length: amount }, () => {
      const child = { id: `n${n}_${ids++}`, width: size(), height: size() };
      if (depth < 2 && chance(0.04)) return level(child.id, depth + 1);
      const o = {};
      if (priorities && chance(0.3)) o['elk.priority'] = int(-2, 5);
      if (skips && chance(0.1)) o['elk.noLayout'] = true;
      if (Object.keys(o).length) child.layoutOptions = o;
      if (withPorts && chance(0.2)) { child.x = int(-50, 200); child.y = next() * 200; }
      if (withPorts && chance(portShare)) addPorts(child, direction, p => `${p}${n}_${ids++}`);
      if (withLoops && chance(0.4)) child.layoutOptions = { ...child.layoutOptions,
        'elk.layered.edgeRouting.selfLoopDistribution': pick(['EQUALLY', 'EQUALLY', 'NORTH', 'NORTH_SOUTH']),
        'elk.layered.edgeRouting.selfLoopOrdering': pick(['STACKED', 'REVERSE_STACKED', 'SEQUENCED']) };
      if (withLabels && chance(0.6)) addLabels(child, p => `${p}${n}_${ids++}`);
      return child;
    });
    const edges = [], used = new Set();
    // Mostly an unused port, but some graphs share ports between edges.
    const end = child => {
      if (!child.ports || chance(0.1)) return child.id;
      const port = pick(child.ports).id;
      if (used.has(port) && !chance(sharing)) return child.id;
      used.add(port);
      return port;
    };
    const loops = withLoops ? int(0, amount * pick([1, 2, 4])) : 0;
    for (let i = loops + (amount > 1 ? int(0, Math.ceil(amount * pick([1, 1.3, 2, 3]))) : 0); i > 0; i--) {
      const isLoop = i <= loops;
      const from = int(0, amount - 1);
      let to = isLoop ? from : int(0, amount - 2);
      if (!isLoop && to >= from) to++;
      const [a, b] = chance(0.8) && from > to ? [to, from] : [from, to];
      const edge = { id: `e${n}_${ids++}`, sources: [end(children[a])], targets: [end(children[b])] };
      if (withPorts && chance(0.1)) {
        // An earlier layout tells on which side the edge meets a node without free ports.
        const point = () => ({ x: int(0, 200), y: int(0, 200) });
        edge.sections = [{ id: `s${n}_${ids++}`, startPoint: point(), endPoint: point() }];
      }
      const o = {};
      if (priorities && chance(0.3)) o[`elk.layered.priority.${pick(['direction', 'shortness', 'straightness'])}`] = int(0, 5);
      if (chance(0.02)) o['elk.edge.thickness'] = int(0, 9);
      if (Object.keys(o).length) edge.layoutOptions = o;
      if (withEdgeLabels && chance(0.6)) addEdgeLabels(edge, p => `${p}${n}_${ids++}`);
      if (withEdgeLabels && chance(0.1)) edge.layoutOptions = { ...edge.layoutOptions, 'elk.edge.thickness': pick([-1, 0, 3, next() * 5]) };
      edges.push(edge);
    }
    const graph = { id, layoutOptions: own, children, edges };
    if (withLabels && chance(0.4)) addLabels(graph, p => `${p}${n}_${ids++}`);
    return graph;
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
