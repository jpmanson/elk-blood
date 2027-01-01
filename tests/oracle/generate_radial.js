// Prints random ELK radial tree graphs, one per line. Usage: node generate_radial.js [count] [seed]
// Env flags: COMPACT=1, WEDGE=1, OPT=1, LABELS=1, NESTED=1
const count = +(process.argv[2] ?? 400);
let state = +(process.argv[3] ?? 1);
const forceCompact = !!process.env.COMPACT;
const forceWedge = !!process.env.WEDGE;
const withOpt = !!process.env.OPT;
const withLabels = !!process.env.LABELS;
const withNested = !!process.env.NESTED;

const next = () => (state = (state * 48271) % 2147483647) / 2147483647;
const int = (a, b) => a + Math.floor(next() * (b - a + 1));
const chance = p => next() < p;
const pick = xs => xs[int(0, xs.length - 1)];

function makeGraph() {
  let ids = 0;
  const id = p => p + ids++;

  function buildTree(depth) {
    const o = {
      algorithm: pick(['radial', 'elk.radial', 'org.eclipse.elk.radial']),
    };
    if (chance(0.7)) o['elk.radial.wedgeCriteria'] = pick(['LEAF_NUMBER', 'NODE_SIZE']);
    const compactor = forceWedge ? 'WEDGE_COMPACTION' : forceCompact ? 'RADIAL_COMPACTION' : pick(['NONE', 'NONE', 'RADIAL_COMPACTION']);
    if (compactor !== 'NONE') {
      o['elk.radial.compactor'] = compactor;
      if (compactor === 'RADIAL_COMPACTION' && chance(0.5)) o['elk.radial.compactionStepSize'] = int(1, 8);
    }
    const sorter = pick(['NONE', 'ID', 'POLAR_COORDINATE']);
    if (chance(0.75)) o['elk.radial.sorter'] = sorter;
    if (withOpt) {
      o['elk.radial.optimizationCriteria'] = pick(['EDGE_LENGTH', 'EDGE_LENGTH_BY_POSITION', 'CROSSING_MINIMIZATION_BY_POSITION']);
    }
    if (chance(0.45)) {
      o['elk.radial.rotate'] = true;
      o['elk.radial.rotation.targetAngle'] = Math.round((next() * 6.28 - 3.14) * 100) / 100;
      if (chance(0.3)) o['elk.radial.rotation.computeAdditionalWedgeSpace'] = true;
    }
    if (chance(0.3)) o['elk.radial.rotation.outgoingEdgeAngles'] = true;
    if (chance(0.35)) o['elk.radial.centerOnRoot'] = true;
    if (chance(0.35)) o['elk.radial.radius'] = int(30, 120);
    if (chance(0.3)) o['elk.spacing.nodeNode'] = int(5, 35);
    if (chance(0.3)) o['elk.padding'] = `[top=${int(0, 25)},left=${int(0, 25)},bottom=${int(0, 25)},right=${int(0, 25)}]`;
    if (chance(0.15)) o['elk.nodeSize.fixedGraphSize'] = true;
    if (chance(0.15)) o['elk.omitNodeMicroLayout'] = true;

    const n = depth === 0 ? int(2, 12) : int(2, 5);
    const children = [];
    for (let i = 0; i < n; i++) {
      const no = {};
      if (sorter === 'ID' || chance(0.3)) no['elk.radial.orderId'] = int(-5, 10);
      if (sorter === 'POLAR_COORDINATE' || withOpt) {
        no['elk.position'] = `(${int(-100, 100)}, ${int(-100, 100)})`;
      }
      const child = {
        id: id('n'),
        width: forceWedge ? 15 + i * 4 : int(10, 60),
        height: forceWedge ? 13 + i * 4 : int(10, 50),
      };
      if (withLabels && chance(0.5)) {
        child.labels = Array.from({ length: int(1, 2) }, () => ({
          text: 'L' + int(0, 9),
          width: int(8, 35),
          height: int(8, 18),
        }));
        if (chance(0.5)) no['elk.nodeSize.constraints'] = pick(['NODE_LABELS', '[NODE_LABELS, MINIMUM_SIZE]', 'MINIMUM_SIZE']);
        if (chance(0.5)) no['elk.nodeLabels.placement'] = pick(['INSIDE H_CENTER V_CENTER', 'OUTSIDE H_LEFT V_TOP', 'OUTSIDE H_RIGHT V_BOTTOM']);
      }
      if (withLabels && chance(0.3)) {
        child.ports = Array.from({ length: int(1, 2) }, () => ({
          id: id('p'),
          width: int(2, 8),
          height: int(2, 8),
          layoutOptions: { 'elk.port.side': pick(['NORTH', 'EAST', 'SOUTH', 'WEST']) },
        }));
      }
      if (withNested && depth === 0 && chance(0.25)) {
        const sub = buildTree(depth + 1);
        child.children = sub.children;
        child.edges = sub.edges;
        Object.assign(no, sub.layoutOptions);
      }
      if (Object.keys(no).length) child.layoutOptions = no;
      children.push(child);
    }

    // Build a valid rooted tree (n0 is root).
    // For WEDGE_COMPACTION, give root >= 3 children with distinct sizes so ELK 0.12.2's strict-<
    // overlap check does not hang forever pulling an axis-aligned same-size child through root.
    const edges = [];
    if (compactor === 'WEDGE_COMPACTION' && n >= 4) {
      children[0].width = 41; children[0].height = 43;
      for (let i = 1; i <= 3; i++) {
        edges.push({ id: id('e'), sources: [children[0].id], targets: [children[i].id] });
      }
      for (let i = 4; i < n; i++) {
        edges.push({ id: id('e'), sources: [children[int(0, i - 1)].id], targets: [children[i].id] });
      }
    } else {
      if (compactor === 'WEDGE_COMPACTION') {
        o['elk.radial.compactor'] = 'RADIAL_COMPACTION';
      }
      for (let i = 1; i < n; i++) {
        edges.push({ id: id('e'), sources: [children[int(0, i - 1)].id], targets: [children[i].id] });
      }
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

  return buildTree(0);
}

for (let i = 0; i < count; i++) console.log(JSON.stringify(makeGraph()));
