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
process.exit(different || !graphs.length || native.length !== graphs.length ? 1 : 0);
