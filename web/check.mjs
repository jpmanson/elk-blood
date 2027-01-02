// Checks that the WebAssembly module gives the same results as the command-line program.
// Usage: node web/check.mjs [graphs.jsonl], with build/elk and web/site/elk.wasm already built.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { load } from './site/engine.js';

const at = path => new URL(path, import.meta.url);
const graphs = process.argv[2]
  ? readFileSync(process.argv[2], 'utf8').split('\n').filter(Boolean)
  : readdirSync(at('../examples')).filter(name => name.endsWith('.json')).map(name => JSON.stringify(JSON.parse(readFileSync(at(`../examples/${name}`), 'utf8'))));
const native = execFileSync(at('../build/elk').pathname, ['--lines'], { input: graphs.join('\n') + '\n', maxBuffer: 2 ** 30 }).toString().trimEnd().split('\n');
const layout = await load(readFileSync(at('./site/elk.wasm')));
let different = 0;
graphs.forEach((graph, i) => {
  const text = layout(graph);
  const same = text === native[i] || (text.startsWith('{"error"') && native[i].startsWith('{"error"'));
  if (!same && different++ < 3) console.error(`Graph ${i + 1} is different`);
});
console.log(`${graphs.length - different} of ${graphs.length} graphs are the same`);

// The program has no command for these two, so look at what they must fulfill.
const pair = direction => JSON.parse(layout({
  id: 'root',
  layoutOptions: { 'elk.direction': direction },
  children: ['a', 'b'].map(id => ({ id, width: 60, height: 30 })),
  edges: [{ id: 'ab', sources: ['a'], targets: ['b'] }],
}));
const [from, to] = [pair('RIGHT'), pair('DOWN')];
const middle = JSON.parse(layout.lerp(from, to, 0.5));
const start = JSON.parse(layout.edgeSample(to, 'ab', 0));
const motion = {
  'lerp is halfway': ['x', 'y'].every(k => Math.abs(middle.children[1][k] - (from.children[1][k] + to.children[1][k]) / 2) < 1e-6),
  'lerp ends at the second layout': JSON.stringify(JSON.parse(layout.lerp(from, to, 1))) === JSON.stringify(to),
  'edgeSample starts at the edge': ['x', 'y'].every(k => start.point[k] === to.edges[0].sections[0].startPoint[k]),
  'edgeSample reports an unknown edge': 'error' in JSON.parse(layout.edgeSample(to, 'missing', 0)),
};
const broken = Object.keys(motion).filter(name => !motion[name]);
for (const name of broken) console.error(`Wrong: ${name}`);
console.log(`${Object.keys(motion).length - broken.length} of ${Object.keys(motion).length} motion checks passed`);
process.exit(broken.length || different || !graphs.length || native.length !== graphs.length ? 1 : 0);
