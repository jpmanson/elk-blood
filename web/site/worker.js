import { load } from './engine.js';

const ready = fetch('elk.wasm').then(response => {
  if (!response.ok) throw new Error(`elk.wasm: ${response.status}`);
  return response.arrayBuffer();
}).then(load);

ready.then(() => postMessage({ ready: true }), error => postMessage({ failed: error.message }));

onmessage = async ({ data: { id, graph } }) => {
  try {
    const layout = await ready;
    const start = performance.now();
    const text = layout(graph);
    postMessage({ id, text, time: performance.now() - start });
  } catch (error) {
    postMessage({ id, crashed: error.message });
  }
};
