// Prints random ELK force/stress graphs, one per line. Usage: node generate_force.js [count] [seed] [max nodes]
// Env flags: STRESS=1, LABELS=1, BENDPOINTS=1, NESTED=1
const count = +(process.argv[2] ?? 300);
let state = +(process.argv[3] ?? 1);
const maxNodes = +(process.argv[4] ?? 12);
const isStress = !!process.env.STRESS;
const withLabels = !!process.env.LABELS;
const withBends = !!process.env.BENDPOINTS;
const withNested = !!process.env.NESTED;

const next = () => (state = (state * 48271) % 2147483647) / 2147483647;
const int = (a, b) => a + Math.floor(next() * (b - a + 1));
const chance = p => next() < p;
const pick = xs => xs[int(0, xs.length - 1)];

function makeGraph() {
  let ids = 0;
  const id = p => p + ids++;

  function buildContainer(depth) {
    const o = {
      algorithm: isStress
        ? pick(['stress', 'elk.stress', 'org.eclipse.elk.stress'])
        : pick(['force', 'elk.force', 'org.eclipse.elk.force']),
    };
    o['elk.randomSeed'] = int(1, 1e6);
    if (!isStress) {
      const model = pick(['EADES', 'FRUCHTERMAN_REINGOLD']);
      if (chance(0.8)) o['elk.force.model'] = model;
      if (chance(0.6)) o['elk.force.iterations'] = int(5, 40);
      else o['elk.force.iterations'] = int(10, 60);
      if (model === 'EADES' && chance(0.5)) o['elk.force.repulsion'] = pick([1, 2.5, 5, 10]);
      if (model === 'FRUCHTERMAN_REINGOLD' && chance(0.5)) o['elk.force.temperature'] = pick([0.0005, 0.001, 0.005, 0.01]);
      if (chance(0.35)) o['elk.interactive'] = true;
    } else {
      if (chance(0.35)) o['elk.interactive'] = true;
      if (chance(0.7)) o['elk.stress.dimension'] = pick(['XY', 'X', 'Y']);
      if (chance(0.5)) o['elk.stress.desiredEdgeLength'] = int(40, 160);
      if (chance(0.5)) o['elk.stress.epsilon'] = pick([0.01, 0.001, 0.0001]);
      if (chance(0.5)) o['elk.stress.iterationLimit'] = int(5, 50);
      o['elk.force.iterations'] = int(10, 40);
    }
    if (chance(0.3)) o['elk.separateConnectedComponents'] = false;
    if (chance(0.3)) o['elk.spacing.nodeNode'] = int(20, 100);
    if (chance(0.3)) o['elk.padding'] = `[top=${int(0, 40)},left=${int(0, 40)},bottom=${int(0, 40)},right=${int(0, 40)}]`;
    if (chance(0.25)) o['elk.aspectRatio'] = String(0.5 + Math.round(next() * 25) / 10);
    if (chance(0.15)) o['elk.nodeSize.fixedGraphSize'] = true;
    if (chance(0.15)) o['elk.omitNodeMicroLayout'] = true;

    const n = depth === 0 ? int(2, maxNodes) : int(2, 4);
    const children = [];
    for (let i = 0; i < n; i++) {
      const no = {};
      if (chance(0.3)) no['elk.priority'] = int(1, 5);
      if (isStress && chance(0.2)) no['elk.stress.fixed'] = true;
      const child = {
        id: id('n'),
        x: int(-100, 100),
        y: int(-100, 100),
        width: int(10, 60),
        height: int(10, 50),
      };
      if (withLabels && chance(0.4)) {
        child.labels = [{ text: 'N' + i, width: int(10, 30), height: int(8, 16) }];
        if (chance(0.5)) no['elk.nodeSize.constraints'] = pick(['NODE_LABELS', 'MINIMUM_SIZE']);
        if (chance(0.5)) no['elk.nodeLabels.placement'] = pick(['INSIDE H_CENTER V_CENTER', 'OUTSIDE H_LEFT V_TOP']);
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
    const m = int(1, n * 2);
    for (let k = 0; k < m; k++) {
      const s = children[int(0, n - 1)];
      const t = children[int(0, n - 1)];
      const eo = {};
      if (chance(0.3)) eo['elk.priority'] = int(1, 4);
      if (withBends && !isStress && chance(0.4)) eo['elk.force.repulsivePower'] = int(1, 3);
      if (isStress && chance(0.3)) eo['elk.stress.desiredEdgeLength'] = int(30, 150);
      if (withLabels && chance(0.3)) eo['elk.spacing.edgeLabel'] = int(2, 12);
      const e = { id: id('e'), sources: [s.id], targets: [t.id] };
      if (withLabels && chance(0.4)) {
        e.labels = [{
          text: 'E' + k,
          width: int(8, 25),
          height: int(8, 14),
          layoutOptions: chance(0.4) ? { 'elk.edgeLabels.inline': true } : {},
        }];
      }
      if (Object.keys(eo).length) e.layoutOptions = eo;
      edges.push(e);
    }

    return {
      id: depth === 0 ? 'root' : id('c'),
      width: int(60, 180),
      height: int(60, 180),
      layoutOptions: o,
      children,
      edges,
    };
  }

  return buildContainer(0);
}

for (let i = 0; i < count; i++) console.log(JSON.stringify(makeGraph()));
