// Runs elk-blood, compiled to WebAssembly. Works in a page, a worker and Node.
export async function load(bytes) {
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const elk = instance.exports;
  elk.__wasm_call_ctors?.();
  const enc = value => new TextEncoder().encode(typeof value === 'string' ? value : JSON.stringify(value));
  const call = (fn, graph, extra = null) => {
    const input = enc(graph);
    for (let capacity = input.length * (extra === null ? 8 : 16) + (extra === null ? 65536 : 262144); ;) {
      const from = elk.blood_alloc(input.length, 16) >>> 0;
      const to = elk.blood_alloc(capacity, 16) >>> 0;
      if (!from || !to) throw new Error('Out of memory');
      new Uint8Array(elk.memory.buffer, from, input.length).set(input);
      const length = Number(
        extra === null
          ? fn(from, input.length, to, capacity)
          : fn(from, input.length, BigInt(extra), to, capacity)
      );
      const text = length <= capacity && new TextDecoder().decode(new Uint8Array(elk.memory.buffer, to, length));
      elk.blood_free(from, input.length);
      elk.blood_free(to, capacity);
      if (text !== false) return text;
      capacity = length;
    }
  };
  const callPair = (fn, a, b, scalar) => {
    const inA = enc(a);
    const inB = enc(b);
    for (let capacity = (inA.length + inB.length) * 8 + 65536; ;) {
      const ptrA = elk.blood_alloc(inA.length, 16) >>> 0;
      const ptrB = elk.blood_alloc(inB.length, 16) >>> 0;
      const out = elk.blood_alloc(capacity, 16) >>> 0;
      if (!ptrA || !ptrB || !out) throw new Error('Out of memory');
      new Uint8Array(elk.memory.buffer, ptrA, inA.length).set(inA);
      new Uint8Array(elk.memory.buffer, ptrB, inB.length).set(inB);
      const length = Number(fn(ptrA, inA.length, ptrB, inB.length, Number(scalar), out, capacity));
      const text = length <= capacity && new TextDecoder().decode(new Uint8Array(elk.memory.buffer, out, length));
      elk.blood_free(ptrA, inA.length);
      elk.blood_free(ptrB, inB.length);
      elk.blood_free(out, capacity);
      if (text !== false) return text;
      capacity = length;
    }
  };
  const layout = graph => call(elk.elk_layout, graph);
  layout.svg = graph => call(elk.elk_layout_svg, graph);
  layout.svgAnimated = graph => call(elk.elk_layout_svg_animated ?? elk.elk_layout_svg, graph);
  layout.trace = (graph, maxFrames = 24) => (
    elk.elk_layout_trace
      ? call(elk.elk_layout_trace, graph, Math.max(1, Math.floor(maxFrames)))
      : `[${call(elk.elk_layout, graph)}]`
  );
  layout.lerp = (fromGraph, toGraph, t) => {
    if (!elk.elk_lerp) throw new Error('This elk.wasm build does not export elk_lerp.');
    return callPair(elk.elk_lerp, fromGraph, toGraph, t);
  };
  layout.edgeSample = (graph, edgeId, u) => {
    if (!elk.elk_edge_sample) throw new Error('This elk.wasm build does not export elk_edge_sample.');
    return callPair(elk.elk_edge_sample, graph, String(edgeId), u);
  };
  return layout;
}
