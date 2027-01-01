// Prints random ELK graphs, one per line. Usage: node generate.js [count] [seed]
// Set BOX=1 to test only org.eclipse.elk.box with all its options.
const count = +(process.argv[2] ?? 1000);
let state = +(process.argv[3] ?? 1);
const onlyBox = !!process.env.BOX;
const next = () => (state = (state * 48271) % 2147483647) / 2147483647;
const int = (a, b) => a + Math.floor(next() * (b - a + 1));
const chance = p => next() < p;
const pick = xs => xs[int(0, xs.length - 1)];
const num = () => chance(0.5) ? int(0, 200) : Math.round(next() * 20000) / 97;

function graph(n) {
  let ids = 0;
  const id = p => chance(0.1) ? 100000 * (n + 1) + ids++ : p + ids++;
  const ends = [], owners = [];
  const options = o => Object.keys(o).length ? { layoutOptions: o } : {};
  const placed = (x, p) => chance(p) ? { ...x, x: num() - 20, y: num() - 20 } : x;
  const position = o => { if (chance(0.4)) o[pick(['position', 'elk.position'])] = `(${num()}, ${num()})`; return o; };
  const label = () => placed({ text: 'l', width: int(1, 40), height: int(1, 15), foo: { kept: [1, null] }, ...options(position({})) }, 0.5);
  const labels = p => chance(p) ? { labels: Array.from({ length: int(1, 2) }, label) } : {};
  function container(depth) {
    const algo = onlyBox ? pick(['box', 'elk.box', 'org.eclipse.elk.box']) : pick(['random', 'fixed', 'box', 'org.eclipse.elk.random', 'elk.fixed', 'org.eclipse.elk.box']);
    const o = { [pick(['algorithm', 'elk.algorithm', 'org.eclipse.elk.algorithm'])]: algo };
    if (algo.endsWith('box')) {
      if (chance(0.7)) o['elk.box.packingMode'] = pick(['SIMPLE', 'GROUP_DEC', 'GROUP_MIXED', 'GROUP_INC']);
      if (chance(0.4)) o['elk.expandNodes'] = true;
      if (chance(0.3)) o['elk.interactive'] = true;
      if (chance(0.4)) o['elk.contentAlignment'] = pick(['V_TOP H_LEFT', 'V_CENTER H_CENTER', 'V_BOTTOM H_RIGHT', 'V_CENTER H_RIGHT']);
    }
    o['elk.randomSeed'] = chance(0.5) ? int(1, 1e6) : String(-int(1, 1e9));
    if (chance(0.3)) o['elk.padding'] = `[top=${int(0, 50)},left=${int(0, 50)},bottom=${int(0, 50)},right=${num()}]`;
    if (chance(0.3)) o[pick(['spacing.nodeNode', 'elk.spacing.nodeNode'])] = num() + 1;
    if (chance(0.3)) o.aspectRatio = String(0.3 + next() * 3);
    if (chance(0.3)) o.edgeRouting = pick(['ORTHOGONAL', 'POLYLINE', '2', 'nonsense']);
    if (chance(0.2)) o['nodeSize.fixedGraphSize'] = pick([true, 'TRUE', 'false']);
    if (chance(0.2)) o['elk.direction'] = pick(['RIGHT', 'DOWN', 'LEFT', 'UP']);
    if (chance(0.1)) o['json.shapeCoords'] = pick(['ROOT', 'PARENT', 'INHERIT']);
    if (chance(0.1)) o['json.edgeCoords'] = pick(['ROOT', 'PARENT', 'CONTAINER']);
    if (depth > 0 && chance(0.05)) o.noLayout = true;
    if (chance(0.1)) o['unknown.option'] = 1;
    return o;
  }
  function node(depth) {
    const wide = chance(0.95);
    const x = placed({ id: id('n'), width: wide ? num() : 0, height: wide ? num() : 0 }, 0.6);
    const o = depth === 0 ? container(0) : position({});
    const inner = depth === 0 || (depth < 3 && chance(0.2));
    if (inner && depth) Object.assign(o, container(depth));
    if (chance(0.3)) o['nodeSize.constraints'] = pick(['MINIMUM_SIZE', '[MINIMUM_SIZE, PORTS]', '', '3']);
    if (chance(0.3)) o['nodeSize.minimum'] = `(${num()}, ${num()})`;
    if (chance(0.1)) o['nodeSize.options'] = pick(['', 'DEFAULT_MINIMUM_SIZE', 'COMPUTE_PADDING']);
    if (chance(0.1) && depth) o['org.eclipse.elk.scaleFactor'] = pick([0.5, 2]);
    if (onlyBox && depth && chance(0.4)) o['elk.priority'] = int(-3, 5);
    if (chance(0.2)) o.portConstraints = pick(['FIXED_POS', 'FREE']);
    Object.assign(x, options(o), labels(0.3));
    if (depth) ends.push(x.id);
    if (depth && chance(0.4)) {
      x.ports = Array.from({ length: int(1, 3) }, () => {
        const po = position({});
        if (chance(0.3)) po['port.side'] = pick(['NORTH', 'EAST', 'SOUTH', 'WEST']);
        const p = placed({ id: id('p'), width: int(0, 10), height: int(0, 10), ...options(po), ...labels(0.3) }, 0.7);
        ends.push(p.id);
        return p;
      });
    }
    if (inner) { owners.push(x); x.children = Array.from({ length: int(depth ? 0 : 1, 6) }, () => node(depth + 1)); }
    return x;
  }
  const root = node(0);
  // Orthogonal graphs need a section on every edge, so give most edges a route.
  const hyper = chance(0.1);
  for (let i = int(0, ends.length * 2); i > 0; i--) {
    const some = () => hyper && chance(0.3) ? [pick(ends), pick(ends)] : [pick(ends)];
    const e = { id: id('e'), sources: some(), targets: some(), ...labels(0.2) };
    const grid = () => ({ x: 10 * int(0, 6), y: 10 * int(0, 6) });
    if (chance(0.5)) {
      e.sections = [{ id: id('s'), startPoint: grid(), endPoint: grid(), extra: 1 }];
      if (chance(0.7)) e.sections[0].bendPoints = Array.from({ length: int(0, 4) }, grid);
    }
    if (chance(0.7)) {
      const route = Array.from({ length: int(1, 5) }, grid).map(p => `${p.x},${p.y}`).join('; ');
      e.layoutOptions = { bendPoints: `(${route})` };
    }
    const owner = pick(owners);
    (owner.edges ??= []).push(e);
  }
  return root;
}
for (let i = 0; i < count; i++) console.log(JSON.stringify(graph(i)));
