# Changelog

Versions follow [Semantic Versioning](https://semver.org). Before `1.0.0`, a new minor version, such as `0.2.0`, can change the
public API, and a patch version, such as `0.1.1`, cannot. Each version says which ELK it follows, because a newer ELK can lay out
the same graph differently.

## 0.4.0 - 2027-01-02

It still follows ELK 0.12.2 and needs Blood 0.0.28. The layouts are the same, and nothing in the public API was removed.

**One change to watch for:** `layout_trace` now returns up to four layouts for `layered`, where it returned one. The last one
is still the final layout. Ask for one frame to get only that.

- **JSON:** `elk.lerp_json(from, to, t)` and `elk.edge_sample_json(text, edge, u)` do what `lerp` and `edge_sample` do, on
  documents that already have a layout.
- **Python:** `lerp(from_graph, to_graph, t)` and `edge_sample(graph, edge_id, u)`.
- **WebAssembly:** the module of the demo exports `elk_lerp` and `elk_edge_sample`.
- **Phases of `layered`:** `layout_trace` also shows how `layered` works, in four steps: layers, order, places and routes.
- **Demo:** Physics Trace is now Algorithm Trace. It includes `layered` and plays without pauses between its steps.

## 0.3.0 - 2027-01-02

It still follows ELK 0.12.2 and needs Blood 0.0.28. The layouts are the same, and nothing in the public API was removed.

- **Animation:** `from.lerp(to, t)` blends two layouts of a graph, `edge_sample`, `edge_polyline` and `edge_length` follow an
  edge, and `graph.seed_from(layout)` starts from the positions of an earlier layout.
- **Convergence:** `graph.layout_trace(max_frames)` and `elk.layout_trace_json` return the steps of `force` and `stress`. The
  last one is the normal layout.
- **Animated SVG:** `elk.layout_svg_animated`, or `animate_flow` in `elk.SvgStyle`, makes the edges flow. It stays still for
  readers who ask for reduced motion.
- **Command line:** `--animate`, and `--trace` with `--frames N`.
- **Python:** `layout_svg(graph, animate=True)` and `layout_trace(graph, max_frames=24)`.
- **Demo:** a showcase that plays the algorithms one after another, and a button to export the animated SVG.

## 0.2.0 - 2027-01-01

It still follows ELK 0.12.2 and needs Blood 0.0.28. The layouts are the same, and nothing in the public API was removed.

- **Python:** the `elk-blood` package for PyPI, with wheels for Linux (x86-64 and ARM) and macOS 15 or later (Apple silicon).
- **SVG:** `layout.to_svg()` and `elk.layout_svg` draw a layout as a standalone document. `elk.SvgStyle` sets the colors, sizes
  and edges, with `to_svg_with` and `layout_svg_with`.
- **Command line:** `--svg` prints that document instead of JSON.
- **Demo:** a [page](https://jpmanson.github.io/elk-blood/) that runs elk-blood in the browser.

## 0.1.1 - 2027-01-01

No changes in the code.

- The library declares that it needs no capabilities.
- The license file is the standard text of the EPL-2.0, so that GitHub and package indexes recognize it. The license is the same.

## 0.1.0 - 2027-01-01

The first version. It follows ELK 0.12.2 and needs Blood 0.0.28.

- **Algorithms:** `layered`, `mrtree`, `radial`, `force`, `stress`, `rectpacking`, `box`, `disco`, `sporeOverlap`,
  `sporeCompaction`, `fixed` and `random`.
- **Blood API:** build an `elk.Graph`, and read positions, sizes and routes from its `elk.Layout`.
- **JSON:** `elk.layout_json` reads and writes the format of elkjs.
- **Command line:** the `elk.cli` package lays out JSON from standard input.

The known differences from ELK are in [docs/differences.md](docs/differences.md).
