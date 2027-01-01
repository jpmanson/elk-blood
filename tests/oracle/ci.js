// Runs `compare.js` with many options and fixed seeds, several at a time, and fails if this port differs from elkjs.
// Usage: node ci.js [graphs per batch] [seed] [path to the elk binary]
// Graphs that only elkjs cannot lay out are counted, but they are no failure. README.md lists why that happens.
const { execFile } = require('child_process'), os = require('os'), path = require('path');
const count = process.argv[2] ?? '150', seed = process.argv[3] ?? '1', binary = process.argv[4];

const batches = `
generate
generate BOX=1
mrtree LABELS=1 NESTED=1
mrtree COMPACTION=1 CYCLES=1
radial LABELS=1 NESTED=1
force LABELS=1 NESTED=1
force STRESS=1 SIZE=30 LABELS=1
rectpacking LABELS=1 NESTED=1 WS=1
disco LABELS=1 NESTED=1 COMP_ALG=1
spore LABELS=1 NESTED=1 UNDERLYING=1
spore OVERLAP=1 LABELS=1
layered SIZE=30
layered DENSE=1
layered PORTS=1 LABELS=1 EDGE_LABELS=1 LOOPS=1
layered NESTED=ports PORTS=1 LABELS=1
layered NESTED=tree PORTS=1 LABELS=1
layered STRATEGIES=1 PORTS=1
layered STRATEGIES=order
layered STRATEGIES=place PORTS=1
layered ROUTING=polyline PORTS=1 LABELS=1
layered ROUTING=splines PORTS=1 LABELS=1
layered EXTRAS=1 ORDERING=1
layered SHAPING=1 DETAILS=1
layered COMPACTION=1
layered COMPACTION=1 ROUTING=splines
layered INSIDE_LOOPS=1 LOOPS=1 PORTS=1
layered TOPDOWN=1 PORTS=1 NESTED=ports
`.trim().split('\n');

function run(batch) {
  const [name, ...flags] = batch.split(' ');
  const env = { ...process.env, SHOW: '1000', GENERATOR: name === 'generate' ? 'generate.js' : `generate_${name}.js` };
  for (const flag of flags) env[flag.split('=')[0]] = flag.split('=')[1];
  const args = [path.join(__dirname, 'compare.js'), count, seed, ...(binary ? [binary] : [])];
  return new Promise(done => execFile(process.execPath, args, { env, maxBuffer: 1 << 28, timeout: 120000 }, (error, out, err) => {
    const lines = out.trim().split('\n'), last = lines.pop();
    // Without the tally at the end, something stopped.
    if (!last.startsWith('{')) return done({ batch, ok: false, text: 'did not finish', details: [err.trim().slice(-1500)] });
    const tally = JSON.parse(last);
    const details = lines.filter(line => / fields, first |: Error\./.test(line));
    done({ batch, ok: tally.different + tally.onlyWeFail === 0 && tally.equal > 0, text: last, details });
  }));
}

(async () => {
  const waiting = [...batches];
  let failed = 0;
  await Promise.all(Array.from({ length: os.availableParallelism() }, async () => {
    while (waiting.length) {
      const { batch, ok, text, details } = await run(waiting.shift());
      if (!ok) failed++;
      console.log(`${ok ? 'ok    ' : 'FAILED'} ${batch}: ${text}`);
      if (!ok) for (const line of details.slice(0, 5)) console.log(`         ${line}`);
    }
  }));
  console.log(failed ? `${failed} of ${batches.length} batches failed` : `all ${batches.length} batches passed`);
  process.exit(failed ? 1 : 0);
})();
