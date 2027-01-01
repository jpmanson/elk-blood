import { load } from './engine.js';

const ready = fetch('elk.wasm').then(response => {
  if (!response.ok) throw new Error(`elk.wasm: ${response.status}`);
  return response.arrayBuffer();
}).then(load);

ready.then(() => postMessage({ ready: true }), error => postMessage({ failed: error.message }));

onmessage = async ({ data: { id, graph, mode } }) => {
  try {
    const layout = await ready;
    const start = performance.now();
    const text = mode === 'svg' ? layout.svg(graph) : layout(graph);
    postMessage({ id, text, mode, time: performance.now() - start });
  } catch (error) {
    postMessage({ id, crashed: error.message });
  }
};
