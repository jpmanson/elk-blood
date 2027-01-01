// How long one layout takes with elkjs, already warm, and with this port, process start included.
// usage: node bench.js [milliseconds per case] (build/elk must be up to date)
const ELK = require('elkjs');
const { spawnSync } = require('child_process');
const path = require('path');

const budget = Number(process.argv[2] ?? 3000);
const binary = path.join(__dirname, '../../build/elk');

/** A connected graph with half as many edges again as a tree. */
function graph(algorithm, size) {
  let state = 7;
  const random = () => (state = state * 48271 % 2147483647) / 2147483647;
  const int = (low, high) => low + Math.floor(random() * (high - low + 1));
  const children = Array.from({ length: size }, (_, i) => ({ id: `n${i}`, width: int(20, 80), height: int(20, 60) }));
  const edges = [];
  const connect = (from, to) => edges.push({ id: `e${edges.length}`, sources: [`n${from}`], targets: [`n${to}`] });
  for (let i = 1; i < size; i++) connect(int(Math.max(0, i - 20), i - 1), i);
  if (algorithm !== 'mrtree') {
    for (let i = 0; i < size / 2; i++) {
      const to = int(1, size - 1);
      connect(int(Math.max(0, to - 20), to - 1), to);
    }
  }
  return JSON.stringify({ id: 'root', layoutOptions: { algorithm, 'elk.randomSeed': 1 }, children, edges });
}

/** The median time of `run`, after a few rounds that do not count. */
async function median(run) {
  const times = [];
  const end = performance.now() + budget;
  while (times.length < 5 || performance.now() < end) {
    const start = performance.now();
    await run();
    times.push(performance.now() - start);
  }
  const counted = times.slice(Math.floor(times.length / 4)).sort((a, b) => a - b);
  return counted[Math.floor(counted.length / 2)];
}

(async () => {
  const elk = new ELK();
  console.log('| Algorithm | Nodes | elkjs | elk-blood |\n|---|---:|---:|---:|');
  for (const [algorithm, size] of [['layered', 100], ['layered', 500], ['layered', 1000], ['mrtree', 1000], ['stress', 100], ['force', 100]]) {
    const text = graph(algorithm, size);
    const theirs = await median(() => elk.layout(JSON.parse(text)));
    const ours = await median(() => {
      const result = spawnSync(binary, { input: text, maxBuffer: 1 << 30 });
      if (result.status !== 0) throw new Error(`${algorithm} ${size}: ${result.stderr}`);
    });
    console.log(`| \`${algorithm}\` | ${size} | ${theirs.toFixed(1)} ms | ${ours.toFixed(1)} ms |`);
  }
})();
