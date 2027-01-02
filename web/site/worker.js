import { load } from './engine.js';

const ready = fetch('elk.wasm').then(response => {
  if (!response.ok) throw new Error(`elk.wasm: ${response.status}`);
  return response.arrayBuffer();
}).then(load);

ready.then(() => postMessage({ ready: true }), error => postMessage({ failed: error.message }));

onmessage = async ({ data: { id, graph, mode, maxFrames } }) => {
  try {
    const layout = await ready;
    const start = performance.now();
    let text;
    if (mode === 'svg') text = layout.svg(graph);
    else if (mode === 'svg-animated') text = layout.svgAnimated(graph);
    else if (mode === 'trace') text = layout.trace(graph, maxFrames ?? 24);
    else text = layout(graph);
    postMessage({ id, text, mode, time: performance.now() - start });
  } catch (error) {
    postMessage({ id, crashed: error.message });
  }
};
