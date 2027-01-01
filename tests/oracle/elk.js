// elkjs without ten bugs that would hide everything else. Each patch has to find its place in the source.
const fs = require('fs'), Module = require('module'), ELK = require('elkjs/lib/elk-api.js').default;
const file = require.resolve('elkjs/lib/elk-worker.js');
const patches = [
  // ELK keeps its processors, and InteractiveExternalPortPositioner never resets the bounds of the last graph it saw.
  [/function \$process_23\(this\$static, layeredGraph\)\{(?=[^]{0,700}this\$static\.minX)/, 1, found => `${found}
  this$static.minX = this$static.minY = Infinity;
  this$static.maxX = this$static.maxY = -Infinity;`],
  // Nodes remember which of their ports are on which side, but not that self loops add ports afterwards. That makes
  // NetworkSimplexPlacer fail for most graphs with self loops and flexible nodes.
  [/this\$static\.portSidesCached \|\| (?=\$findPortIndices)/, 1, () => ''],
  // NetworkSimplexPlacer takes the numbers of nodes inside a northern or southern port for those of its own nodes.
  [/!!other && (?=\$create_1.*nodeReps\[other\.id_0\])/, 2, found => `${found}(this$static.nodeReps[other.id_0] || {}).origin_0 === other && `],
  // NodePromotion can move nodes on forever if edges contradict the order of the input. It only stops after 127 layers,
  // where equal numbers are no longer the same object, and leaves all nodes in one layer.
  [/oldLayerId = castTo\(\$getKey_0\(this\$static\.biLayerMap, node\), 14\)\.value_0;/, 1, found => `${found}
  if (Math.abs(oldLayerId) > 120) throw new Error('node promotion does not end');`],
  // Two bend points of `force` in the same place are moved apart along both of their edges. If those are opposite, the
  // steps cancel each other out, and ELK tries forever.
  [/while \(pu\.x_0 - pv\.x_0 == 0 && pu\.y_0 - pv\.y_0 == 0\) \{/, 1, found => `let tries = 0;
  ${found}
    if (++tries > 1000) throw new Error('two bend points stay in the same place');`],
  // The priority queue of GWT, unlike Java's, can be out of order after something is removed from its middle. Then `stress`
  // gets wrong distances between nodes, mostly in graphs with more than ten of them. A sorted array is a valid heap.
  [/\$remove_25\(nodes, v\);(?=\n\s*checkCriticalState_0\(\$offer\(nodes, v\))/, 1, () => `nodes.heap.array.splice(nodes.heap.array.indexOf(v), 1);
        nodes.heap.array.sort((a, b) => dist[a.id_0] - dist[b.id_0]);`],
  // RadialCompaction and AnnulusWedgeCompaction may move nodes inwards forever, as they never overlap anything.
  [/while \(!isOverlapping\) \{/, 2, found => `let moves = 0;
  ${found}
    if (++moves > 100000) throw new Error('compaction does not end');`],
  // AngleRotation gets NaN if rounding takes the cosine of an angle just past 1 or -1.
  [/wedgeAngle = \$wnd\.Math\.acos\((.*)\);/, 1, found => found.replace(/acos\((.*)\);/, 'acos(Math.max(-1, Math.min(1, $1)));')],
  // PartitionMidprocessor connects partitions even if that closes a cycle, and then layering may never end.
  [/\$connectNodes\(castTo\(\$get\(partitionToNodesMap, firstId\)[^\n]*\n[^\n]*\n  \}/, 1, found => `${found}
  const state = new Map(), visit = node => {
    if (state.get(node) === 1) throw new Error('partitions close a cycle');
    if (state.has(node)) return;
    state.set(node, 1);
    for (const port of node.ports.array) for (const edge of port.outgoingEdges.array) visit(edge.target.owner);
    state.set(node, 2);
  };
  lGraph.layerlessNodes.array.forEach(visit);`],
  // NodePromotion may never end either if a node is connected to one that has no layer, as BF_MODEL_ORDER can leave them.
  [/progressMonitor\.begin\('Node promotion heuristic', 1\);/, 1, found => `${found}
  for (const layer of layeredGraph.layers.array) for (const node of layer.nodes.array) for (const port of node.ports.array)
    for (const edge of [...port.incomingEdges.array, ...port.outgoingEdges.array])
      if (!edge.source.owner.layer || !edge.target.owner.layer) throw new Error('a node has no layer to be promoted from');`],
];
let source = fs.readFileSync(file, 'utf8');
for (const [place, times, change] of patches) {
  let found = 0;
  source = source.replace(new RegExp(place, 'g'), text => (found++, change(text)));
  if (found !== times) throw new Error('unexpected version of elkjs');
}
const worker = new Module(file, module);
worker.filename = file;
worker.paths = module.paths;
worker._compile(source, file);

module.exports = class extends ELK {
  constructor() { super({ workerFactory: url => new worker.exports.Worker(url) }); }
};
