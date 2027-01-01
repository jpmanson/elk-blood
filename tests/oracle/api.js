// Lays out random graphs twice, with `layout_json` and with the Blood API, and compares the coordinates.
// Usage: node api.js [count] [seed]. GENERATOR, SIZE and the options of each generator work as in compare.js.
// Needs build/elk and build/apitest: blood build elk.apitest.main -o build/apitest
const { execFileSync } = require('child_process'), path = require('path');
const count = process.argv[2] ?? '1000', seed = process.argv[3] ?? '1', build = path.join(__dirname, '../../build');
const run = (cmd, args, input) => execFileSync(cmd, args, { input, encoding: 'utf8', maxBuffer: 1 << 30, timeout: 60000 });

/** Leaves out what only JSON has, such as coordinate modes and earlier routes, and writes old edges in the new way. */
function clean(item) {
  if (item.source !== undefined) {
    item.sources = [item.sourcePort ?? item.source];
    item.targets = [item.targetPort ?? item.target];
    for (const key of ['source', 'sourcePort', 'target', 'targetPort']) delete item[key];
  }
  for (const key of Object.keys(item.layoutOptions ?? {})) if (/(shape|edge)Coords$/.test(key)) delete item.layoutOptions[key];
  for (const key of ['individualSpacings', 'sections', 'sourcePoint', 'targetPoint', 'bendPoints']) delete item[key];
  for (const list of [item.children, item.ports, item.labels, item.edges]) for (const part of list ?? []) clean(part);
}

/** Whether the API can build it: each edge has one source and one target. */
function fits(graph) {
  return (graph.edges ?? []).every(e => e.sources.length === 1 && e.targets.length === 1)
    && !graph.properties && (graph.children ?? []).every(fits);
}

/** The coordinates of a document of `layout_json`, in the order and form of apitest. */
function flatten(graph) {
  const all = { size: [graph.width, graph.height], nodes: [], ports: [], labels: [], edges: [], junctions: [] };
  const corners = new Map([[String(graph.id), [0, 0]]]);
  const add = (a, b) => a === null || b === null ? null : a + b;
  const point = (p, [x, y]) => [add(p.x, x), add(p.y, y)];
  const rect = (item, at) => [...point(item, at), item.width, item.height];
  (function shapes(node, at) {
    for (const port of node.ports ?? []) {
      all.ports.push(rect(port, at));
      for (const label of port.labels ?? []) all.labels.push(rect(label, all.ports.at(-1)));
    }
    for (const label of node.labels ?? []) all.labels.push(rect(label, at));
    for (const child of node.children ?? []) {
      all.nodes.push(rect(child, at));
      const corner = all.nodes.at(-1).slice(0, 2);
      corners.set(String(child.id), corner);
      shapes(child, corner);
    }
  })(graph, [0, 0]);
  (function edges(node) {
    for (const edge of node.edges ?? []) {
      const at = corners.get(String(edge.container));
      all.edges.push((edge.sections ?? []).map(s => [s.startPoint, ...(s.bendPoints ?? []), s.endPoint].map(p => point(p, at))));
      all.junctions.push((edge.junctionPoints ?? []).map(p => point(p, at)));
      for (const label of edge.labels ?? []) all.labels.push(rect(label, at));
    }
    for (const child of node.children ?? []) edges(child);
  })(graph);
  return all;
}

function difference(want, got, at = '') {
  if (typeof want === 'number' && typeof got === 'number') return Math.abs(want - got) <= 1e-9 * Math.max(1, Math.abs(want)) ? null : `${at}: ${want} and ${got}`;
  if (Array.isArray(want) && Array.isArray(got) && want.length === got.length) {
    for (let i = 0; i < want.length; i++) { const found = difference(want[i], got[i], `${at}/${i}`); if (found) return found; }
    return null;
  }
  return want === got ? null : `${at}: ${JSON.stringify(want)} and ${JSON.stringify(got)}`;
}

const input = run('node', [path.join(__dirname, process.env.GENERATOR ?? 'generate.js'), count, seed, process.env.SIZE ?? '12']);
const graphs = input.trim().split('\n').map(line => JSON.parse(line));
graphs.forEach(clean);
const usable = graphs.filter(fits);
const layout = (binary, args) => run(path.join(build, binary), args, usable.map(g => JSON.stringify(g)).join('\n') + '\n')
  .trim().split('\n').map(line => JSON.parse(line));
const json = layout('elk', ['--lines']), api = layout('apitest', []);
const tally = { equal: 0, bothFail: 0, different: 0, skipped: graphs.length - usable.length };
for (let i = 0; i < usable.length; i++) {
  let problem;
  if (json[i].error && api[i].error) { tally.bothFail++; continue; }
  if (json[i].error || api[i].error) problem = `only ${json[i].error ? 'JSON' : 'the API'} fails: ${json[i].error ?? api[i].error}`;
  else {
    const want = flatten(json[i]);
    for (const key of Object.keys(want)) problem ??= difference(want[key], api[i][key], key);
  }
  if (!problem) { tally.equal++; continue; }
  if (tally.different++ < Number(process.env.SHOW ?? 5)) console.log(`graph ${graphs.indexOf(usable[i])}: ${problem}`);
}
console.log(JSON.stringify(tally));
process.exit(tally.different === 0 && tally.equal > 0 ? 0 : 1);
