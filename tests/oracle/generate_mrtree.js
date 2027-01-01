// Prints random ELK mrtree graphs, one per line. Usage: node generate_mrtree.js [count] [seed]
// Env flags: COMPACTION=1, LABELS=1, NESTED=1, CYCLES=1
const count = +(process.argv[2] ?? 500);
let state = +(process.argv[3] ?? 1);
const forceCompaction = !!process.env.COMPACTION;
const withLabels = !!process.env.LABELS;
const withNested = !!process.env.NESTED;
const withCycles = !!process.env.CYCLES;

const next = () => (state = (state * 48271) % 2147483647) / 2147483647;
const int = (a, b) => a + Math.floor(next() * (b - a + 1));
const chance = p => next() < p;
const pick = xs => xs[int(0, xs.length - 1)];

function makeGraph(idx) {
  let ids = 0;
  const id = p => p + ids++;

  function buildContainer(depth) {
    const o = {
      algorithm: pick(['mrtree', 'elk.mrtree', 'org.eclipse.elk.mrtree']),
    };
    if (chance(0.8)) o['elk.direction'] = pick(['UNDEFINED', 'DOWN', 'UP', 'LEFT', 'RIGHT']);
    const weighting = pick(['MODEL_ORDER', 'DESCENDANTS', 'FAN', 'CONSTRAINT']);
    if (chance(0.85)) o['elk.mrtree.weighting'] = weighting;
    if (chance(0.6)) o['elk.mrtree.searchOrder'] = pick(['DFS', 'BFS']);
    // ELK always fails with NONE if there are edges.
    if (chance(0.8)) o['elk.mrtree.edgeRoutingMode'] = chance(0.05) ? 'NONE' : pick(['AVOID_OVERLAP', 'MIDDLE_TO_MIDDLE']);
    if (forceCompaction || chance(0.4)) o['elk.mrtree.compaction'] = true;
    if (chance(0.35)) o['elk.separateConnectedComponents'] = false;
    if (chance(0.3)) o['elk.spacing.nodeNode'] = int(5, 40);
    if (chance(0.3)) o['elk.spacing.edgeNode'] = int(1, 12);
    if (chance(0.3)) o['elk.mrtree.edgeEndTextureLength'] = pick([0, 3, 7, 12]);
    if (chance(0.3)) o['elk.padding'] = `[top=${int(0, 30)},left=${int(0, 30)},bottom=${int(0, 30)},right=${int(0, 30)}]`;
    if (chance(0.25)) o['elk.aspectRatio'] = String(0.5 + Math.round(next() * 25) / 10);
    if (chance(0.15)) o['elk.nodeSize.fixedGraphSize'] = true;
    if (chance(0.15)) o['elk.omitNodeMicroLayout'] = true;

    const n = depth === 0 ? int(1, 14) : int(1, 5);
    const children = [];
    for (let i = 0; i < n; i++) {
      const no = {};
      if (chance(0.3)) no['elk.priority'] = int(-2, 5);
      if (weighting === 'CONSTRAINT' && chance(0.65)) no['elk.mrtree.positionConstraint'] = int(-1, n + 2);
      const child = {
        id: id('n'),
        width: chance(0.9) ? int(10, 80) : 0,
        height: chance(0.9) ? int(10, 60) : 0,
      };
      if (withLabels && chance(0.6)) {
        child.labels = Array.from({ length: int(1, 2) }, () => ({
          text: 'L' + int(0, 9),
          width: int(10, 45),
          height: int(8, 20),
        }));
        if (chance(0.5)) no['elk.nodeSize.constraints'] = pick(['NODE_LABELS', '[NODE_LABELS, MINIMUM_SIZE]', 'MINIMUM_SIZE']);
        if (chance(0.5)) no['elk.nodeLabels.placement'] = pick(['INSIDE H_CENTER V_CENTER', 'OUTSIDE H_LEFT V_TOP', 'INSIDE H_RIGHT V_BOTTOM']);
      }
      if (withLabels && chance(0.35)) {
        child.ports = Array.from({ length: int(1, 3) }, () => ({
          id: id('p'),
          width: int(2, 8),
          height: int(2, 8),
          // ELK refuses ports without a side.
          layoutOptions: chance(0.995) ? { 'elk.port.side': pick(['NORTH', 'EAST', 'SOUTH', 'WEST']) } : {},
        }));
      }
      if (withNested && depth === 0 && chance(0.25)) {
        const sub = buildContainer(depth + 1);
        child.children = sub.children;
        child.edges = sub.edges;
        Object.assign(no, sub.layoutOptions);
      }
      if (Object.keys(no).length) child.layoutOptions = no;
      children.push(child);
    }

    const edges = [];
    const mode = withCycles ? 'cycles' : pick(['tree', 'forest', 'dag', 'cycles']);
    // ELK 0.12.2's own DFSTreeifyer.$bfs_0 can hang in apportion() on non-trees with diamonds/cycles.
    if (mode !== 'tree' && mode !== 'forest' && o['elk.mrtree.searchOrder'] === 'BFS') {
      o['elk.mrtree.searchOrder'] = 'DFS';
    }
    if (mode === 'tree') {
      for (let i = 1; i < n; i++) {
        edges.push({ id: id('e'), sources: [children[int(0, i - 1)].id], targets: [children[i].id] });
      }
    } else if (mode === 'forest') {
      const roots = Math.min(n, int(2, 4));
      for (let i = roots; i < n; i++) {
        edges.push({ id: id('e'), sources: [children[int(0, i - 1)].id], targets: [children[i].id] });
      }
    } else if (mode === 'dag') {
      for (let i = 1; i < n; i++) {
        if (chance(0.85)) {
          edges.push({ id: id('e'), sources: [children[int(0, i - 1)].id], targets: [children[i].id] });
        }
        if (chance(0.35) && i > 1) {
          edges.push({ id: id('e'), sources: [children[int(0, i - 2)].id], targets: [children[i].id] });
        }
      }
    } else {
      // Arbitrary directed graph with cycles, cross-edges, optional self-loops and parallel edges
      const m = int(n, n * 2);
      for (let k = 0; k < m; k++) {
        const s = children[int(0, n - 1)];
        const t = children[int(0, n - 1)];
        const src = (s.ports && s.ports.length && chance(0.4)) ? pick(s.ports).id : s.id;
        const tgt = (t.ports && t.ports.length && chance(0.4)) ? pick(t.ports).id : t.id;
        edges.push({ id: id('e'), sources: [src], targets: [tgt] });
      }
    }

    return {
      id: depth === 0 ? 'root' : id('c'),
      width: int(50, 200),
      height: int(50, 200),
      layoutOptions: o,
      children,
      edges,
    };
  }

  return buildContainer(0);
}

for (let i = 0; i < count; i++) console.log(JSON.stringify(makeGraph(i)));
