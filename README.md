<div align="center">

<img src="web/site/icon.svg" alt="" width="88" height="88">

# elk-blood

**Automatic graph layout for [Blood](https://blood-lang.org): a native port of the [Eclipse Layout Kernel](https://eclipse.dev/elk/).**

Give it nodes and edges. Get back positions, sizes and routed edges.

**[Try it in your browser](https://jpmanson.github.io/elk-blood/)**

[![CI](https://github.com/jpmanson/elk-blood/actions/workflows/ci.yml/badge.svg)](https://github.com/jpmanson/elk-blood/actions/workflows/ci.yml)
[![License: EPL-2.0](https://img.shields.io/badge/license-EPL--2.0-blue)](#license)
[![Blood 0.0.28](https://img.shields.io/badge/Blood-0.0.28-b91c1c)](https://blood-lang.org)

<a href="https://jpmanson.github.io/elk-blood/"><img src="docs/images/showcase.gif" alt="elk-blood laying out graphs in real time across layered, splines, mrtree, stress, rectpacking, live growth and 120-node burst" width="100%"></a>

</div>

- **Same JSON as [elkjs](https://github.com/kieler/elkjs).** Graphs and options that work there work here.
- **Same results as elkjs.** Every push lays out 4,050 random graphs with both and compares every field.
- **Fast.** 6 to 35 times faster than elkjs in [our benchmark](#performance), with no JVM and no JavaScript engine.
- **Complete.** Twelve algorithms, including all of `layered`: ports, labels, self loops, nested graphs and splines.
- **Free for commercial use**, also inside closed-source products. See [License](#license).

## Gallery

Every picture here was laid out by elk-blood from a file in [`examples`](examples).

<table>
<tr>
<td align="center" colspan="2"><img src="docs/images/splines.svg" alt="A compiler pipeline with curved edges"><br><code>layered</code> with splines</td>
</tr>
<tr>
<td align="center" colspan="2"><img src="docs/images/tree.svg" alt="A tree of animals"><br><code>mrtree</code></td>
</tr>
<tr>
<td align="center" width="50%"><img src="docs/images/radial.svg" alt="Modules around a core, in two rings"><br><code>radial</code></td>
<td align="center" width="50%"><img src="docs/images/stress.svg" alt="A mesh of twenty nodes"><br><code>stress</code></td>
</tr>
<tr>
<td align="center" colspan="2"><img src="docs/images/packing.svg" alt="Dashboard tiles packed into rows"><br><code>rectpacking</code></td>
</tr>
</table>

## Quick start

### As a library

```sh
blood pkg add github:jpmanson/elk-blood@v0.3.0 --name elk
```

It needs no capabilities: the library only computes.

```blood
namespace app

priv fn draw() -> str fails { elk.Error } {
    let g = elk.Graph.new()
    g.set_option(.Graph, "elk.direction", "DOWN")?
    g.set_option(.Graph, "elk.hierarchyHandling", "INCLUDE_CHILDREN")?

    let shop = g.add_node("shop", 0.0, 0.0) // grows to fit its children
    let cart = g.add_child(shop, "cart", 80.0, 40.0)
    let pay = g.add_child(shop, "pay", 80.0, 40.0)
    let bank = g.add_node("bank", 80.0, 40.0)

    let _ = g.add_edge("cart-pay", .Node(cart), .Node(pay))
    let charge = g.add_edge("charge", .Node(pay), .Node(bank))

    let layout = g.layout()?
    "pay: ${layout.node_rect(pay)}\ncharge: ${layout.edge_points(charge)}\n"
}

pub fn main() needs { std.sys.Stdio } fails { std.sys.IoError, elk.Error } {
    std.sys.Stdio.write_out(draw()?)?
}
```

```text
pay: Rect { x: 24.0, y: 84.0, width: 80.0, height: 40.0 }
charge: [Point { x: 64.0, y: 124.0 }, Point { x: 64.0, y: 161.0 }]
```

- **Ready to draw.** Every position in a `Layout` is measured from the top left corner of the whole graph, also inside groups.
- **Repeatable.** `layout` does not change the graph, so you can set another option and lay it out again.
- **Strict.** `set_option` fails with `InvalidOption` if the name or the value has a typo.

There are also ports (`add_port`), labels (`add_label`), starting positions (`set_pos`), and SVG export (`layout.to_svg()` or `layout.to_svg_with(elk.SvgStyle { .. })`). To see everything, run
`blood map src/graph.blood --docs` or `blood map src/svg.blood --docs` in this repository.

### Animation

These work on layouts that are already computed, so you can draw the frames with whatever you like:

| Function | What it gives |
|---|---|
| `from.lerp(to, t)` | The layout in between two others, with `t` from 0 to 1. They can come from different algorithms |
| `layout.edge_sample(edge, u)` | The point and direction at a fraction `u` of an edge, for example to move a dot along it |
| `graph.seed_from(layout)` | Starting positions taken from an earlier layout. `force` and `stress` use them with `elk.interactive` |
| `graph.layout_trace(max_frames)` | The steps of `force` or `stress`, or the four phases of `layered`, until the final layout. Other algorithms give only that one |
| `elk.layout_svg_animated(text)` | An SVG whose edges flow, with no script |
| `elk.lerp_json(from, to, t)` | The same as `lerp`, with the texts of two documents that already have a layout |
| `elk.edge_sample_json(text, edge, u)` | The same as `edge_sample`, also with the length of the edge, as JSON |

`blood map src/motion.blood --docs` shows the rest.

### With JSON

If you already have a graph for elkjs, `elk.layout_json` takes its text and returns the same document with the coordinates
filled in:

```blood
let result = elk.layout_json(r#"{
    "id": "root",
    "children": [
        {"id": "a", "width": 60, "height": 30},
        {"id": "b", "width": 60, "height": 30}
    ],
    "edges": [{"id": "a-b", "sources": ["a"], "targets": ["b"]}]
}"#)?
```

As in ELK, these coordinates are relative: those of a node to its parent, and those of an edge to its `container`. To go straight from JSON to a standalone SVG string, call `elk.layout_svg(text)` (or `elk.layout_svg_with(text, style)`).

### Errors

Both ways fail with `elk.Error`:

| Error | Meaning |
|---|---|
| `InvalidJson` | The text is not JSON |
| `InvalidGraph` | The graph breaks a rule, such as a repeated id, or has no layout with its options |
| `InvalidOption` | `set_option` got an unknown name, or a value that the option does not take |
| `Unsupported` | ELK can do it, but elk-blood cannot yet |

### From the command line

With [Blood 0.0.28](https://blood-lang.org) installed:

```sh
git clone https://github.com/jpmanson/elk-blood && cd elk-blood
blood build elk.cli.main -o build/elk

build/elk < examples/tree.json                                      # JSON with coordinates
build/elk --svg < examples/tree.json > tree.svg                     # standalone SVG directly
build/elk --animate < examples/tree.json > tree.svg                 # the same, with edges that flow
build/elk --trace --frames 24 < graph.json                          # steps of force, stress or layered, as a JSON array
build/elk --lines < graphs.jsonl                                    # one graph per line
```

`examples/render.js` is a small script without dependencies, and a good start for drawing your own graphs.

### From Python

```sh
pip install elk-blood
```

```python
import elk_blood

result = elk_blood.layout(graph)   # a dictionary in the format of elkjs
svg = elk_blood.layout_svg(graph)  # animate=True makes the edges flow
```

It needs neither Blood nor Node.js. There are wheels for Linux (x86-64 and ARM) and macOS 15 or later (Apple silicon). See
[its README](python/README.md).

## Algorithms

Choose one with the `algorithm` option. Without it, ELK uses `layered`.

| Algorithm | Good for |
|---|---|
| `layered` | Flowcharts, pipelines, architecture and data-flow diagrams |
| `mrtree` | Trees |
| `radial` | Trees around a center |
| `force`, `stress` | Undirected networks |
| `rectpacking` | Dashboards, and boxes whose order matters |
| `box` | Boxes without edges |
| `disco` | Packing the separate components of a graph |
| `sporeOverlap` | Removing overlaps while keeping the overall arrangement |
| `sporeCompaction` | Closing the gaps in a layout |
| `fixed`, `random` | Keeping positions you already have, or making up new ones |

<details>
<summary><b>What <code>layered</code> supports</b></summary>

- **Graphs:** ports, labels on nodes, ports and edges, self loops (also inside a node), nested graphs with
  `INCLUDE_CHILDREN` or with ports that lead inside, edge merging and `topdownLayout`.
- **Edges:** `ORTHOGONAL`, `POLYLINE` and `SPLINES`.
- **Strategies:** every one for cycle breaking, layering, crossing minimization and node placement.
- **Order:** model order, layer constraints, partitions, greedy switch and node promotion.
- **Shape:** wrapping into rows, layer unzipping, hypernodes, high-degree nodes, and compaction of edges and components.
- **Details:** comment boxes, alignment, individual spacings and port sides.

</details>

The options are those of the [ELK reference](https://eclipse.dev/elk/reference.html), with the same names and short forms
as in elkjs. Also as in elkjs, `layout_json` ignores unknown options, so watch out for typos there. In `layered` and most
of the others, each edge needs exactly one source and one target.

**Not ported:** `vertiflex`, `topdownpacking`, `topdown.sizeApproximator`, and the bridges to Graphviz and libavoid,
which are separate programs.

## Performance

The median time for one layout of a random graph, on an Apple M4:

| Algorithm | Nodes | elkjs 0.12.2 | elk-blood | |
|---|---:|---:|---:|---:|
| `layered` | 100 | 49.9 ms | 7.8 ms | 6× |
| `layered` | 500 | 277 ms | 34.0 ms | 8× |
| `layered` | 1000 | 747 ms | 93.5 ms | 8× |
| `mrtree` | 1000 | 281 ms | 24.6 ms | 11× |
| `stress` | 100 | 1387 ms | 43.2 ms | 32× |
| `force` | 100 | 1295 ms | 37.0 ms | 35× |

elkjs runs on Node 22 and is already warm. The times for elk-blood include starting the program and reading and writing
the JSON. Run it yourself with `node tests/oracle/bench.js`.

## How close is it to ELK?

elkjs is ELK itself, compiled to JavaScript, so it is the reference. The test suite generates random graphs, lays them out
with both and compares all the numbers, with a tolerance of one part in a billion.

Some graphs make ELK crash, loop for ever or return `null`. There, elk-blood returns a sensible layout or an
`elk.Error`. To compare further, the tests patch ten such bugs in their copy of elkjs. All the known differences
are in [docs/differences.md](docs/differences.md).

## Status

elk-blood follows ELK 0.12.2 and needs Blood 0.0.28. It is tested on Linux (x86-64) and macOS (Apple silicon).
The public API is what is directly in the `elk` namespace, such as `elk.Graph`. Until `1.0.0` it can change in a new minor
version, such as `0.2.0`; the [changelog](CHANGELOG.md) will say how. Namespaces inside it, such as `elk.layered`, are internal
and can change at any time. The JSON format is ELK's and will stay as it is.

Bug reports are welcome, above all graphs that elkjs lays out differently. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[EPL-2.0](LICENSE), the license of ELK, from which this code is derived. In short:

- **You can use it commercially**, and sell products that include it, at no cost.
- **Your own code stays yours.** Calling elk-blood from a program does not put that program under the EPL.
- **If you distribute it**, say that it is under the EPL-2.0 and where its source code is. If you changed elk-blood itself,
  that includes your version of its source.

This is a summary, not legal advice; the [license](LICENSE) is what counts. As in ELK, the GPL-3.0 or later is allowed as
a secondary license. Credits are in [NOTICE.md](NOTICE.md).

elk-blood is an independent project. It is not affiliated with or endorsed by the Eclipse Foundation or the ELK project.
