'use strict';
// Generates random ELK JSON graphs for `org.eclipse.elk.sporeCompaction` and `org.eclipse.elk.sporeOverlap`.
// Flags:
//   OVERLAP=1     uses `sporeOverlap` instead of `sporeCompaction`
//   UNDERLYING=1  sets `underlyingLayoutAlgorithm`
//   LABELS=1      adds node labels and ports
//   NESTED=1      nests subgraphs

const count = Number(process.argv[2] || 300);
const seed = Number(process.argv[3] || 1);
const isOverlap = process.env.OVERLAP === '1';
const withUnderlying = process.env.UNDERLYING === '1';
const withLabels = process.env.LABELS === '1';
const withNested = process.env.NESTED === '1';

let state = seed >>> 0 || 1;
const next = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 0x100000000; };
const pick = list => list[Math.floor(next() * list.length)];
const int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));

const COST_FNS = ['CENTER_DISTANCE', 'CIRCLE_UNDERLAP', 'RECTANGLE_UNDERLAP', 'INVERTED_OVERLAP', 'MINIMUM_ROOT_DISTANCE'];
const TREE_CONSTR = ['MINIMUM_SPANNING_TREE', 'MAXIMUM_SPANNING_TREE'];
const ROOT_SELS = ['FIXED', 'CENTER_NODE'];
const UNDERLYING_ALGS = ['layered', 'force', 'stress', 'mrtree', 'box', 'rectpacking'];

let globalId = 0;

function makeGraph(depth) {
  const n = depth === 0 ? int(1, 14) : int(1, 5);
  const alg = isOverlap
    ? pick(['sporeOverlap', 'elk.sporeOverlap', 'org.eclipse.elk.sporeOverlap'])
    : pick(['sporeCompaction', 'elk.sporeCompaction', 'org.eclipse.elk.sporeCompaction']);
  const lo = { algorithm: alg, 'elk.randomSeed': int(1, 1000) };
  if (next() < 0.7) lo['elk.spacing.nodeNode'] = int(2, 25);
  if (next() < 0.5) lo['elk.padding'] = `[top=${int(0, 20)},left=${int(0, 20)},bottom=${int(0, 20)},right=${int(0, 20)}]`;
  if (withUnderlying && next() < 0.8) {
    lo['elk.underlyingLayoutAlgorithm'] = pick(UNDERLYING_ALGS);
  }

  const children = [];
  for (let i = 0; i < n; i++) {
    const id = `n${globalId++}`;
    // For overlap removal, cluster nodes tightly so overlaps happen; for compaction, spread them out
    const spread = isOverlap ? 80 : 350;
    const node = { id, x: int(0, spread), y: int(0, spread), width: int(20, 70), height: int(20, 70) };
    if (withLabels && next() < 0.5) {
      node.labels = [{ text: `L${i}`, x: int(-8, 25), y: int(-8, 25), width: int(10, 25), height: int(8, 16) }];
    }
    if (withLabels && next() < 0.35) {
      node.ports = [{ id: `${id}_p0`, x: int(0, node.width), y: int(0, node.height), width: 6, height: 6 }];
      // ELK refuses ports without a side.
      if (next() < 0.98) node.ports[0].layoutOptions = { 'elk.port.side': pick(['NORTH', 'EAST', 'SOUTH', 'WEST']) };
    }
    if (withNested && depth === 0 && next() < 0.25) {
      const sub = makeGraph(1);
      node.children = sub.children;
      node.edges = sub.edges;
      node.layoutOptions = sub.layoutOptions;
    }
    children.push(node);
  }

  if (!isOverlap) {
    if (next() < 0.7) lo['elk.processingOrder.spanningTreeCostFunction'] = pick(COST_FNS);
    if (next() < 0.5) lo['elk.processingOrder.treeConstruction'] = pick(TREE_CONSTR);
    if (next() < 0.5) {
      const rs = pick(ROOT_SELS);
      lo['elk.processingOrder.rootSelection'] = rs;
      if (rs === 'FIXED' && next() < 0.6) lo['elk.processingOrder.preferredRoot'] = pick(children).id;
    }
    if (next() < 0.5) lo['elk.compaction.orthogonal'] = next() < 0.5;
  } else {
    if (next() < 0.5) lo['elk.overlapRemoval.maxIterations'] = int(1, 30);
    if (next() < 0.5) lo['elk.overlapRemoval.runScanline'] = next() < 0.5;
  }

  const edges = [];
  for (let i = 1; i < n; i++) {
    if (next() < 0.6) {
      const u = children[int(0, i - 1)];
      const v = children[i];
      edges.push({ id: `e${globalId++}`, sources: [u.id], targets: [v.id] });
    }
  }

  const root = { id: depth === 0 ? 'root' : `sub${globalId++}`, width: int(100, 300), height: int(100, 300), layoutOptions: lo, children };
  if (edges.length > 0) root.edges = edges;
  return root;
}

for (let i = 0; i < count; i++) {
  process.stdout.write(JSON.stringify(makeGraph(0)) + '\n');
}
