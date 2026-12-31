// elkjs without three bugs that would hide everything else. Each patch has to find its place in the source.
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
