// Prints random ELK rectpacking graphs, one per line. Usage: node generate_rectpacking.js [count] [seed]
// Env flags: WS=1, INTERACTIVE=1, LABELS=1, NESTED=1
const count = +(process.argv[2] ?? 400);
let state = +(process.argv[3] ?? 1);
const withWs = !!process.env.WS;
const withInteractive = !!process.env.INTERACTIVE;
const withLabels = !!process.env.LABELS;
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
      algorithm: pick(['rectpacking', 'elk.rectpacking', 'org.eclipse.elk.rectpacking']),
    };
    const widthStrat = pick(['GREEDY', 'GREEDY', 'TARGET_WIDTH']);
    if (chance(0.7)) o['elk.rectpacking.widthApproximation.strategy'] = widthStrat;
    if (widthStrat === 'TARGET_WIDTH' && chance(0.98)) {
      o['elk.rectpacking.widthApproximation.targetWidth'] = int(40, 300);
    }
    if (chance(0.7)) o['elk.rectpacking.widthApproximation.optimizationGoal'] = pick(['ASPECT_RATIO_DRIVEN', 'MAX_SCALE_DRIVEN', 'AREA_DRIVEN']);
    if (chance(0.4)) o['elk.rectpacking.widthApproximation.lastPlaceShift'] = false;

    // ELK mostly fails with NONE, as later steps need rows.
    const packStrat = chance(0.05) ? 'NONE' : pick(['COMPACTION', 'COMPACTION', 'SIMPLE']);
    if (chance(0.75)) o['elk.rectpacking.packing.strategy'] = packStrat;
    if (packStrat === 'COMPACTION') {
      if (chance(0.35)) o['elk.rectpacking.packing.compaction.rowHeightReevaluation'] = true;
      if (chance(0.4)) o['elk.rectpacking.packing.compaction.iterations'] = int(1, 4);
    }
    if (withWs || chance(0.45)) {
      o['elk.rectpacking.whiteSpaceElimination.strategy'] = pick(['EQUAL_BETWEEN_STRUCTURES', 'TO_ASPECT_RATIO', 'NONE']);
    }
    if (chance(0.25)) o['elk.rectpacking.trybox'] = true;
    if (chance(0.3)) o['elk.rectpacking.orderBySize'] = true;
    if (withInteractive || chance(0.3)) o['elk.interactive'] = true;
    if (chance(0.3)) o['elk.aspectRatio'] = String(0.5 + Math.round(next() * 25) / 10);
    if (chance(0.3)) o['elk.spacing.nodeNode'] = int(5, 35);
    if (chance(0.3)) o['elk.padding'] = `[top=${int(0, 30)},left=${int(0, 30)},bottom=${int(0, 30)},right=${int(0, 30)}]`;
    if (chance(0.35)) o['elk.contentAlignment'] = pick(['V_TOP H_LEFT', 'V_CENTER H_CENTER', 'V_BOTTOM H_RIGHT', 'V_CENTER H_RIGHT']);
    if (chance(0.25)) {
      o['elk.nodeSize.constraints'] = 'MINIMUM_SIZE';
      o['elk.nodeSize.minimum'] = `(${int(50, 250)}, ${int(50, 250)})`;
    }
    if (chance(0.15)) o['elk.nodeSize.fixedGraphSize'] = true;
    if (chance(0.15)) o['elk.omitNodeMicroLayout'] = true;

    const n = depth === 0 ? int(1, 14) : int(1, 5);
    const children = [];
    for (let i = 0; i < n; i++) {
      const no = {};
      if ((withInteractive || o['elk.interactive']) && chance(0.4)) {
        no['elk.rectpacking.desiredPosition'] = int(0, n + 2);
      }
      if (chance(0.15)) no['elk.rectpacking.inNewRow'] = true;
      const child = {
        id: id('n'),
        width: int(10, 90),
        height: int(10, 90),
      };
      if (withLabels && chance(0.5)) {
        child.labels = Array.from({ length: int(1, 2) }, () => ({
          text: 'L' + int(0, 9),
          width: int(8, 35),
          height: int(8, 18),
        }));
        if (chance(0.5)) no['elk.nodeSize.constraints'] = pick(['NODE_LABELS', '[NODE_LABELS, MINIMUM_SIZE]', 'MINIMUM_SIZE']);
        if (chance(0.5)) no['elk.nodeLabels.placement'] = pick(['INSIDE H_CENTER V_CENTER', 'OUTSIDE H_LEFT V_TOP', 'INSIDE H_RIGHT V_BOTTOM']);
      }
      if (withNested && depth === 0 && chance(0.25)) {
        const sub = buildContainer(depth + 1);
        child.children = sub.children;
        Object.assign(no, sub.layoutOptions);
      }
      if (Object.keys(no).length) child.layoutOptions = no;
      children.push(child);
    }

    return {
      id: depth === 0 ? 'root' : id('c'),
      width: int(60, 180),
      height: int(60, 180),
      layoutOptions: o,
      children,
    };
  }

  return buildContainer(0);
}

for (let i = 0; i < count; i++) console.log(JSON.stringify(makeGraph()));
