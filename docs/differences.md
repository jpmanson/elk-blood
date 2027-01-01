# Differences from ELK

elk-blood gives the same results as elkjs 0.12.2 except in the cases below. Where ELK crashes, never ends or returns `null`,
this port returns a sensible layout or an `elk.Error`. For some of these, `tests/oracle/elk.js` patches elkjs
so that the tests can compare the rest of the graph.

## General

- **`float`:** Java rounds some options to 32 bits and elkjs does not. This port follows elkjs, so it can differ from Java by
  about 1e-8.
- **`randomSeed: 0`:** ELK uses the clock. Here it is a seed like any other, so that the result can be repeated.
- **Last digits:** sines, cosines and logarithms can differ in the last digit between systems. In rare graphs with an
  exact tie, that decides between two equally good results.
- **Not ported:** `topdown.sizeApproximator` (which elkjs cannot read from JSON either), old option ids (`de.cau.cs.kieler.*`),
  and the references between sections of an edge, which are copied without checking them.
- **`nodeSize.fixedGraphSize` with ports that lead inside:** ELK adjusts the size anyway. The space for ports and labels only
  counts if the node has its own `nodeSize.minimum`. This port does the same.
- **`topdownLayout` with `direction: UP` in the parent:** to flip the parent, ELK changes the `nodeLabels.placement` of its
  children, and does not restore it before laying out their insides. This port leaves the options of the children alone, so
  positions inside them can differ.

## `layered`

### Ports, labels and self loops

- **Crashes in elkjs:** in some graphs with labels, self loops or nested levels with ports to the north or south, elkjs stops
  with an internal error and this port returns a layout. `compare.js` counts them in `onlyElkFails`.
- **Self loops around a whole node:** if they start and end on the same side, elkjs can return `null` in almost every
  coordinate. This port reserves room on all four sides.
- **`FIXED_RATIO` in a node without a size:** the ratio is `NaN`. The result is useless in both, and may not match.

### Cycles and layers

- **`STRETCH_WIDTH` with nodes without a size:** ELK never ends if some nodes have a size and others do not. This port
  returns an error, also when the sizes are too far apart.
- **`BF_MODEL_ORDER` and `DF_MODEL_ORDER` with labels in the middle of an edge:** ELK does not always find a layer for them, and
  then fails or loses the edge. This port returns an error. Neither gives a layer to outer ports to the north and south,
  whose edges can come out wrong in both, and not match.
- **`SCC_CONNECTIVITY` and `SCC_NODE_TYPE` with more than 128 nodes:** ELK compares the numbers it gives to nodes by identity.
  Past 128 it groups cycles wrongly and may not end. This port groups them correctly.
- **`INTERACTIVE` strategies with outer ports:** ELK remembers the bounds of the previous graph, so its result depends on
  what it laid out before. This port does not. elkjs is patched in the tests.
- **`INTERACTIVE` layers with `layerConstraint` and labels in the middle of an edge:** if the constraint reverses the edge, ELK
  fails or moves the label to another layer. This port leaves it where it is, so the result may not match.
- **`nodePromotion` by model order:** if an edge contradicts that order, ELK pushes the nodes without end. It only stops past
  layer 127, and leaves them all in one. This port returns an error, also if `BF_MODEL_ORDER` or `DF_MODEL_ORDER`
  left a node without a layer.
- **Partitions with cycle strategies that ignore them:** they can close a cycle, and then ELK may not end. This port returns an
  error. In the tests, elkjs is patched to fail too.

### Crossings and positions

- **Greedy switch or medians with nested graphs:** `greedySwitchHierarchical` fails in ELK with an internal error if the ports of
  a nested graph still have no fixed order, for example with `considerModelOrder` when the first attempt has no crossings.
  So does `MEDIAN_LAYER_SWEEP` in some graphs with ports that lead inside. This port returns `Error.InvalidGraph`.
- **`cmEnforcedGroupOrders`:** elkjs cannot read any value of this option. This port reads a list of numbers, but it could not be
  compared. The same goes for `wrapping.cutting.cuts` and `wrapping.validify.forbiddenIndices`.
- **Flexible nodes with self loops in `NETWORK_SIMPLEX`:** ELK remembers which ports are on each side of a node, but not that self
  loops add others later. It usually ends in an internal error, and sometimes in another result. This port uses the
  real ports. elkjs is patched in the tests.
- **`NETWORK_SIMPLEX` with ports to the north or south that lead inside:** ELK confuses the nodes inside with those of the level
  it is placing. This port leaves them out. elkjs is patched in the tests.

### Edge routing

- **`SPLINES` with edges that ELK cannot follow:** if an edge reaches an outer port from the wrong side, or goes around between
  outer ports, ELK fails with an internal error or does not end. This port returns `Error.InvalidGraph`.

### Shape and compaction

- **`wrapping` and `layerUnzipping`:** in some graphs ELK fails with an internal exception. This port returns
  `Error.InvalidGraph` if an edge would be cut or a node left without a place, and a layout otherwise.
- **`validify.strategy: LOOK_BACK`:** in Java a subtraction overflows and the cut is lost. This port does the same as elkjs.
- **`postCompaction` and `connectedComponents`:** if the constraints form a cycle, elkjs returns `null` (`Infinity` or `NaN`) in the
  coordinates, and this port returns `Error.InvalidGraph`.
  - With `SCANLINE` in nested graphs that only have outer ports, elkjs computes an infinite space and returns `NaN`. This
    port uses `0`.
  - With `connectedComponents` and edges of several segments to outer ports, elkjs fails with `returnVal is not defined`, a
    variable missing from its generated code. This port returns a layout.
- **`directionCongruency`:** elkjs applies each mode under the name of the other. This port does the same.

### Comments

- **Comments of an inner node with `INCLUDE_CHILDREN`:** ELK takes the auxiliary port of the comment out of the layers, but not its
  edge, and then confuses it with another when placing nodes. It fails or misplaces nodes. This port does not, so the
  result may not match.
- **Comments of a port with `INCLUDE_CHILDREN`:** ELK can store the same port twice and draw extra bends in the edge of the
  comment. This port does not.
- **Comments of a port of the graph itself:** ELK takes the port away from its auxiliary node, and then fails for those to
  the north and south. This port keeps it.

## `radial`

- **`WEDGE_COMPACTION`, `RADIAL_COMPACTION` and `EDGE_LENGTH`:** when a child in line with an axis has the same size as its parent,
  or a radius of 0, the strict overlap test of ELK (`<`) never stops the compaction, and elkjs loops for ever. This port
  returns `Error.InvalidGraph`. In the tests, elkjs is patched to fail too.
- **`optimizationCriteria: EDGE_LENGTH` in symmetric trees:** exact ties can choose the mirrored angle, because of the last digit
  of a sine or cosine.
- **`rotation.computeAdditionalWedgeSpace`:** if the first and last children are opposite each other, rounding can make ELK return
  `null` in every coordinate. This port does not. elkjs is patched in the tests.

## `force` and `stress`

- **`EADES`:** for nodes at distance 0, where the force jumps between `1/d²` and `100`, the last digit of a logarithm can lead to
  another result. The same happens if a label falls exactly on a bend of its edge.
- **`repulsivePower` with opposite edges between the same nodes:** ELK does not end if two bends fall on the same place. This port
  separates them. In the tests, elkjs is patched to fail.
- **`stress`:** the priority queue of elkjs loses its order when an element is removed. It then gets the distances between nodes
  wrong, mostly in graphs of more than ten. The Java one does not. This port has the right distances, so the result may
  not match elkjs, which is patched in the tests.
