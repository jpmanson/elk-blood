'use strict';
// Generates random ELK JSON graphs for `org.eclipse.elk.disco`.
// Flags:
//   COMP_ALG=1   sets `componentLayoutAlgorithm` (layered, force, stress, mrtree, box, rectpacking)
//   LABELS=1     adds node, port, and edge labels + ports
//   NESTED=1     nests subgraphs (with ports/extensions)

const count = Number(process.argv[2] || 300);
const seed = Number(process.argv[3] || 1);
const withCompAlg = process.env.COMP_ALG === '1';
const withLabels = process.env.LABELS === '1';
const withNested = process.env.NESTED === '1';

let state = seed >>> 0 || 1;
const next = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 0x100000000; };
const pick = list => list[Math.floor(next() * list.length)];
const int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));

const COMP_ALGS = ['layered', 'force', 'stress', 'mrtree', 'box', 'rectpacking', 'fixed'];
let globalId = 0;

function makeGraph(depth) {
  const n = depth === 0 ? int(1, 14) : int(1, 5);
  const lo = { algorithm: pick(['disco', 'elk.disco', 'org.eclipse.elk.disco']) };
  if (next() < 0.7) lo['elk.spacing.componentComponent'] = int(5, 35);
  if (next() < 0.6) lo['elk.aspectRatio'] = pick([0.5, 0.8, 1.0, 1.3, 1.6, 2.5]);
  if (next() < 0.5) lo['elk.polyomino.fill'] = next() < 0.5;
  if (next() < 0.4) lo['elk.padding'] = `[top=${int(0, 20)},left=${int(0, 20)},bottom=${int(0, 20)},right=${int(0, 20)}]`;
  if (withCompAlg && next() < 0.8) {
    lo['elk.disco.componentCompaction.componentLayoutAlgorithm'] = pick(COMP_ALGS);
    lo['elk.randomSeed'] = int(1, 1000);
  }

  const children = [];
  for (let i = 0; i < n; i++) {
    const id = `n${globalId++}`;
    const node = { id, x: int(0, 300), y: int(0, 300), width: int(15, 80), height: int(15, 80) };
    if (withLabels && next() < 0.5) {
      node.labels = [];
      for (let k = 0; k < int(1, 2); k++) {
        node.labels.push({ text: `L${k}`, x: int(-10, 40), y: int(-10, 40), width: int(10, 30), height: int(8, 18) });
      }
    }
    if (withLabels && next() < 0.4) {
      node.ports = [];
      for (let k = 0; k < int(1, 2); k++) {
        const p = { id: `${id}_p${k}`, x: int(0, node.width), y: int(0, node.height), width: 6, height: 6 };
        // ELK refuses ports without a side.
        if (next() < 0.98) p.layoutOptions = { 'elk.port.side': pick(['NORTH', 'EAST', 'SOUTH', 'WEST']) };
        if (next() < 0.5) p.labels = [{ text: `P${k}`, x: 2, y: -8, width: 12, height: 8 }];
        node.ports.push(p);
      }
    }
    if (withNested && depth === 0 && next() < 0.25) {
      const sub = makeGraph(1);
      node.children = sub.children;
      node.edges = sub.edges;
      node.layoutOptions = sub.layoutOptions;
    }
    children.push(node);
  }

  const edges = [];
  // Only add edges with explicit sections (or when componentLayoutAlgorithm routes them)
  const useCompAlg = !!lo['elk.disco.componentCompaction.componentLayoutAlgorithm'] && lo['elk.disco.componentCompaction.componentLayoutAlgorithm'] !== 'fixed';
  const numComps = int(1, Math.max(1, Math.min(4, n)));
  const compOf = children.map((_, i) => i % numComps);
  for (let c = 0; c < numComps; c++) {
    const members = [];
    for (let i = 0; i < n; i++) if (compOf[i] === c) members.push(i);
    for (let m = 1; m < members.length; m++) {
      if (next() < 0.85) {
        const u = children[members[m - 1]];
        const v = children[members[m]];
        const eid = `e${globalId++}`;
        const edge = { id: eid, sources: [u.id], targets: [v.id] };
        if (!useCompAlg) {
          const sx = u.x + u.width / 2, sy = u.y + u.height / 2;
          const ex = v.x + v.width / 2, ey = v.y + v.height / 2;
          const sec = { id: `${eid}_s0`, startPoint: { x: sx, y: sy }, endPoint: { x: ex, y: ey } };
          if (next() < 0.4) sec.bendPoints = [{ x: sx, y: ey }];
          edge.sections = [sec];
        }
        if (next() < 0.4) edge.layoutOptions = { 'elk.edge.thickness': pick([1, 2, 4]) };
        if (withLabels && next() < 0.4) {
          edge.labels = [{ text: `E${eid}`, x: (u.x + v.x) / 2, y: (u.y + v.y) / 2, width: 16, height: 10 }];
        }
        edges.push(edge);
      }
    }
  }

  const root = { id: depth === 0 ? 'root' : `sub${depth}`, width: int(100, 300), height: int(100, 300), layoutOptions: lo, children };
  if (edges.length > 0) root.edges = edges;
  return root;
}

for (let i = 0; i < count; i++) {
  process.stdout.write(JSON.stringify(makeGraph(0)) + '\n');
}
