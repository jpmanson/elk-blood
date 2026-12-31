// Lays out random graphs with elkjs 0.12.2 and with the Blood port, and compares every field.
// Usage: node compare.js [count] [seed] [path to the elk binary]
// SHOW=20 prints up to 20 graphs with a problem, REASONS=1 the errors, TOLERANCE=0 asks for exact equality.
// GENERATOR=generate_layered.js picks the graphs, and SIZE how many nodes they have at most.
const { execFileSync } = require('child_process'), path = require('path'), ELK = require('./elk.js');
const count = process.argv[2] ?? '1000', seed = process.argv[3] ?? '1';
const binary = process.argv[4] ?? path.join(__dirname, '../../build/elk');
const TOLERANCE = +(process.env.TOLERANCE ?? 1e-9);
const run = (cmd, args, input) => execFileSync(cmd, args, { input, encoding: 'utf8', maxBuffer: 1 << 30, timeout: 60000 });

function differences(want, got, at, found) {
  if (typeof want === 'number' && typeof got === 'number') {
    if (!(Math.abs(want - got) <= TOLERANCE * Math.max(1, Math.abs(want)))) found.push([at, want, got]);
  } else if (want && got && typeof want === 'object' && typeof got === 'object') {
    for (const key of new Set([...Object.keys(want), ...Object.keys(got)]))
      if (key !== '$H') differences(want[key], got[key], `${at}/${key}`, found);
  } else if (want !== got) found.push([at, want, got]);
  return found;
}

(async () => {
  const input = run('node', [path.join(__dirname, process.env.GENERATOR ?? 'generate.js'), count, seed, process.env.SIZE ?? '12']);
  const graphs = input.trim().split('\n');
  const ours = run(binary, ['--lines'], input).trim().split('\n').map(l => JSON.parse(l));
  if (ours.length !== graphs.length) throw new Error(`expected ${graphs.length} results, got ${ours.length}`);
  const elk = new ELK();
  const reasons = {};
  const tally = { equal: 0, bothFail: 0, onlyElkFails: 0, onlyWeFail: 0, different: 0 };
  let shown = 0;
  for (let i = 0; i < graphs.length; i++) {
    let want, error;
    // The round trip turns NaN and infinity into null, as our output does.
    try { want = JSON.parse(JSON.stringify(await elk.layout(JSON.parse(graphs[i])))); }
    catch (e) { error = String(e.message ?? e); }
    const got = ours[i];
    let problem;
    if (error && got.error) {
      tally.bothFail++;
      const pair = `${error} <> ${got.error}`.replace(/'[^']*'|\d+/g, '_').slice(0, 230);
      reasons[pair] = (reasons[pair] ?? 0) + 1;
      continue;
    }
    if (error) { tally.onlyElkFails++; problem = error; }
    else if (got.error) { tally.onlyWeFail++; problem = got.error; }
    else {
      const found = differences(want, got, '', []);
      if (!found.length) { tally.equal++; continue; }
      tally.different++; problem = `${found.length} fields, first ${JSON.stringify(found.slice(0, 3))}`;
    }
    if (shown++ < Number(process.env.SHOW ?? 8)) console.log(`graph ${i}: ${problem.slice(0, 400)}`);
  }
  if (process.env.REASONS) console.log(reasons);
  console.log(JSON.stringify(tally));
  process.exit(tally.equal + tally.bothFail === graphs.length ? 0 : 1);
})();
