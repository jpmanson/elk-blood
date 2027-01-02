// Runs elk-blood, compiled to WebAssembly. Works in a page, a worker and Node.
export async function load(bytes) {
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const elk = instance.exports;
  elk.__wasm_call_ctors?.();
  const call = (fn, graph, extra = null) => {
    const input = new TextEncoder().encode(typeof graph === 'string' ? graph : JSON.stringify(graph));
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
  const layout = graph => call(elk.elk_layout, graph);
  layout.svg = graph => call(elk.elk_layout_svg, graph);
  layout.svgAnimated = graph => call(elk.elk_layout_svg_animated ?? elk.elk_layout_svg, graph);
  layout.trace = (graph, maxFrames = 24) => (
    elk.elk_layout_trace
      ? call(elk.elk_layout_trace, graph, Math.max(1, Math.floor(maxFrames)))
      : `[${call(elk.elk_layout, graph)}]`
  );
  return layout;
}
