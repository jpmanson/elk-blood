# elk-blood

**Automatic graph layout for Python: the [Eclipse Layout Kernel](https://eclipse.dev/elk/) (ELK) as a native library.**

Give it nodes and edges. Get back positions, sizes and routed edges. It needs neither Java nor Node.js, and has no dependencies.

**[Try it in your browser](https://jpmanson.github.io/elk-blood/)**

```sh
pip install elk-blood
```

There are wheels for Linux (x86-64 and ARM) and macOS 15 or later (Apple silicon).

```python
import elk_blood

graph = {
    "id": "root",
    "layoutOptions": {"elk.algorithm": "layered", "elk.direction": "RIGHT"},
    "children": [
        {"id": "a", "width": 60, "height": 30},
        {"id": "b", "width": 60, "height": 30},
    ],
    "edges": [{"id": "a-b", "sources": ["a"], "targets": ["b"]}],
}

result = elk_blood.layout(graph)
for node in result["children"]:
    print(node["id"], node["x"], node["y"])
```

```text
a 12.0 12.0
b 92.0 12.0
```

- **Same JSON as [elkjs](https://github.com/kieler/elkjs).** Graphs and options that work there work here.
- **Same results as elkjs**, which the tests of the project compare on thousands of random graphs.
- **Twelve algorithms**, among them `layered`, `mrtree`, `radial`, `force`, `stress` and `rectpacking`.

## Functions

| Function | Takes | Returns |
|---|---|---|
| `layout(graph)` | a dictionary | a new dictionary, with the coordinates |
| `layout_json(text)` | JSON text | JSON text, with the coordinates |
| `layout_svg(graph, animate=False)` | a dictionary or JSON text | an SVG document. With `animate=True`, its edges flow |
| `layout_trace(graph, max_frames=24)` | a dictionary or JSON text | a list with the steps of `force` or `stress`, or the phases of `layered`. The last one is the final layout |
| `lerp(from_graph, to_graph, t)` | two results of `layout`, and a number from 0 to 1 | the layout in between, for animations. Its edges are polylines |
| `edge_sample(graph, edge_id, u)` | a result of `layout`, an edge, and a number from 0 to 1 | the `point`, `tangent` and `length` of the edge there, or `None` without a route |

As in ELK, coordinates are relative: those of a node to its parent, and those of an edge to its `container`.
The point of `edge_sample` is the exception: it is measured from the top left corner of the whole graph.

If a graph cannot be laid out, they raise an `ElkError`: `InvalidJsonError`, `InvalidGraphError` or `UnsupportedError`. Unknown
options are ignored, as in elkjs, so watch out for typos there.

Layouts run without the GIL, so several threads can lay out graphs at the same time.

## More

The options are those of the [ELK reference](https://eclipse.dev/elk/reference.html). The algorithms, the known differences
from ELK and the source code are in the [repository](https://github.com/jpmanson/elk-blood), where you can also report
problems.

## License

EPL-2.0, the license of ELK, from which this code is derived. You can use it commercially, also inside closed-source
products. As in ELK, the GPL-3.0 or later is allowed as a secondary license.

elk-blood is an independent project. It is not affiliated with or endorsed by the Eclipse Foundation or the ELK project.
