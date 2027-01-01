# Contributing

The most useful report is a graph that elk-blood and elkjs lay out differently: open an issue with its JSON, as small as you
can make it. First check that it is not one of the [known differences](docs/differences.md).

Contributions are accepted under the [EPL-2.0](LICENSE), like the rest of the project.

## Before a pull request

You need Blood 0.0.28 and, for the comparison with elkjs, Node 22.

```sh
blood check
blood lint
blood test
blood build elk.cli.main -o build/elk
blood build elk.apitest.main -o build/apitest
cd tests/oracle && npm ci --ignore-scripts && node ci.js
```

CI runs the same. If you fix a bug, add a test to `src/layout_tests.blood`.

## Comparing with elkjs

`compare.js` generates random graphs, lays them out with elkjs 0.12.2 and with `build/elk`, and compares every field. It takes
the number of graphs and a seed:

```sh
node compare.js 5000 1
GENERATOR=generate_layered.js PORTS=1 LABELS=1 node compare.js 1000 1
```

`api.js` takes the same arguments and generators. It lays out each graph with `layout_json` and with the Blood API, through
the program in `tests/api`, and compares the coordinates.

`ci.js` runs both with 27 sets of options, several at once, also with a number of graphs and a seed: `node ci.js 150 1`. CI always uses seed 1. With
others you can meet a known difference.

`TOLERANCE=0` asks for exact equality, and `REASONS=1` prints the errors in which both agree.

Without `GENERATOR`, the graphs are for `fixed`, `random` and `box` (only `box` with `BOX=1`). The others are:

| `GENERATOR` | Variables |
|---|---|
| `generate_mrtree.js` | `COMPACTION` `LABELS` `NESTED` `CYCLES` |
| `generate_radial.js` | `COMPACT` `WEDGE` `OPT` `LABELS` `NESTED` |
| `generate_force.js` | `STRESS` `LABELS` `BENDPOINTS` `NESTED` `SIZE` |
| `generate_rectpacking.js` | `WS` `INTERACTIVE` `LABELS` `NESTED` |
| `generate_disco.js` | `COMP_ALG` `LABELS` `NESTED` |
| `generate_spore.js` | `OVERLAP` `UNDERLYING` `LABELS` `NESTED` |
| `generate_layered.js` | see below |

Set them to `1`; `SIZE` is the largest number of nodes. Those of `generate_layered.js` can be combined:

| Variable | Adds |
|---|---|
| `SIZE=30`, `DENSE=1` | more nodes; dense graphs with split segments |
| `PORTS=1`, `LABELS=1`, `EDGE_LABELS=1`, `LOOPS=1` | ports; labels of nodes and ports; labels of edges; self loops |
| `INSIDE_LOOPS=1` | self loops inside their node |
| `NESTED=ports`, `NESTED=tree` | nested graphs with ports that lead inside; several levels at once with `INCLUDE_CHILDREN` |
| `TOPDOWN=1` | nested graphs from the root inwards |
| `STRATEGIES=1`, `=order`, `=place` | other strategies for cycles and layers; those that follow order or positions; node placement |
| `ORDERING=1` | other ways to reduce crossings and follow the input order |
| `ROUTING=polyline`, `=splines` | that routing for most edges |
| `EXTRAS=1` | `mergeEdges`, `feedbackEdges`, partitions, `nodePromotion` and `highDegreeNodes` |
| `SHAPING=1` | wrapping, layer unzipping and hypernodes |
| `DETAILS=1` | comments, alignment, rotation and individual spacings |
| `COMPACTION=1` | compaction after routing, and of connected components |

`elk.js` loads elkjs with ten of its bugs patched. Each patch says what it fixes.

## Pictures

After a change to `examples`, draw it again:

```sh
build/elk < examples/tree.json | node examples/render.js > docs/images/tree.svg
```

## How the code is organized

There are five packages: the library (`src`), the command-line program (`cli`), a program for the tests (`tests/api`), the
WebAssembly module of the [demo page](https://jpmanson.github.io/elk-blood/) (`web`) and the native library of the Python
package (`python/native`). They are apart so that whoever installs the library does not have to grant it capabilities.

`src/graph.blood` is the public API, with its own types, and `src/layout.blood` has `layout_json`. Everything else is internal.

The internal `elk.graph.Graph` keeps nodes, ports, edges and labels in `Vec`s and relates them with typed indices (`NodeId`, `PortId`, `EdgeId`,
`LabelId`), because Blood has no implicit shared references. `src/json` reads and writes it, `src/options` has the options,
and `src/core` runs the algorithm of each level, from the inside out. Each algorithm has its own folder.

`src/layered` works on a model of its own (`Arena`), like the `LGraph` of ELK. `layout.blood` chains the phases:

| Phase | Files |
|---|---|
| Cycles | `cycles` |
| Layers | `layering`; `layerers`, `model_order` and `interactive` for other strategies; `partitions`, `promotion`, `high_degree` |
| Crossings | `crossings`, `crossing_counter`, `greedy_switch`; `input_order` for the input order |
| Positions | `placers`, which chooses among `placement`, `linear_segments` and `simplex_placement` |
| Edges | `routing`, `segments` and `splitting` for orthogonal ones; `polyline` and `splines` |
| Shape | `cuts` and `wrapping`, `unzipping`, `hypernodes`, `comments` |
| Compaction | `compactor`, `post_compaction`, `component_compaction` |

`network_simplex` is used for both layers and positions. Ports are in `ports`, `constraints` and `lateral` (north and south),
edge labels in `labels`, and self loops in `loops`. The ports of the graph itself become auxiliary nodes (`external`,
`layer_rules`). `nested` splits the edges that cross levels and joins them again. `src/core/sizing.blood` computes node sizes
from ports and labels.

`HANDLED`, in `settings.blood`, lists the options that `layered` supports. Any other that would change the result is rejected.

## The demo page

`web/site` is the page, without dependencies or a build step of its own. It runs elk-blood compiled to WebAssembly:

```sh
sh web/build.sh        # needs clang for wasm32: see the comment in the script
node web/check.mjs     # the module and build/elk give the same results
python3 -m http.server --directory web/site
```

Every push to `main` publishes it.

## The Python package

`python/src` is the package, and `python/native` the library that it loads with `ctypes`. Installing it compiles that
library with Blood, which takes several minutes the first time:

```sh
cd python
python3 -m venv .venv && .venv/bin/pip install -e '.[dev]'
ELK_CLI=../build/elk .venv/bin/pytest     # without ELK_CLI, it does not compare with build/elk
.venv/bin/ruff check . && .venv/bin/ruff format --check .
```

After a change in Blood, install it again. The version is that of `package.blood`. Publishing a release on GitHub builds the
wheels, tests them and uploads them to PyPI.
