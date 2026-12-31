// elkjs, except that no layout depends on those before it.
// ELK keeps its processors, and InteractiveExternalPortPositioner never resets the bounds of the last graph it saw.
const fs = require('fs'), Module = require('module'), ELK = require('elkjs/lib/elk-api.js').default;
const file = require.resolve('elkjs/lib/elk-worker.js');
const start = 'function $process_23(this$static, layeredGraph){';
const source = fs.readFileSync(file, 'utf8');
if (source.split(start).length !== 2 || !source.split(start)[1].slice(0, 700).includes('this$static.minX')) throw new Error('unexpected version of elkjs');
const worker = new Module(file, module);
worker.filename = file;
worker.paths = module.paths;
worker._compile(source.replace(start, `${start}
  this$static.minX = this$static.minY = Infinity;
  this$static.maxX = this$static.maxY = -Infinity;`), file);

module.exports = class extends ELK {
  constructor() { super({ workerFactory: url => new worker.exports.Worker(url) }); }
};
