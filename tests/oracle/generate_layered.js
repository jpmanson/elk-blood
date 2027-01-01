// Prints random flat graphs for ELK Layered, one per line.
// Usage: node generate_layered.js [count] [seed] [largest node count]
// PORTS=1 adds ports, port constraints and edges that share ports.
// LABELS=1 adds labels to nodes and ports, and options that size nodes.
// EDGE_LABELS=1 adds labels to edges, and options that place them.
// LOOPS=1 adds self loops, and options that place them.
// INSIDE_LOOPS=1 routes some self loops inside their node.
// TOPDOWN=1 lays out nested graphs from the root down.
// NESTED=ports puts graphs with ports of their own inside nodes, and leads edges from there to their inner nodes.
// NESTED=tree also lays out most of those together with the graph around them, and adds edges between any levels.
// STRATEGIES=1 adds other strategies for cycles and layers, and nodes that have to go to the first or last layer.
// STRATEGIES=order adds those that depend on the order of the nodes or on their positions instead.
// STRATEGIES=place adds those that place nodes within their layers instead.
// ROUTING=polyline or splines draws most edges that way. It goes along with all of the above.
// EXTRAS=1 adds options that merge edges, keep feedback edges on their side, group nodes or change layers afterwards.
// ORDERING=1 adds options for the order of nodes and ports within layers, many of which follow the order of the input.
// SHAPING=1 adds options that split layers or cut the graph into rows, and nodes that only join edges.
// DETAILS=1 adds comments, gaps of a node's own, and the options that align, rotate or sort.
// COMPACTION=1 closes gaps after the routing.
// DENSE=1 prints equally sized, densely connected rows of nodes instead. Their edges often need split segments.
const count = +(process.argv[2] ?? 1000);
let state = +(process.argv[3] ?? 1);
const largest = +(process.argv[4] ?? 12);
const next = () => (state = (state * 48271) % 2147483647) / 2147483647;
const int = (a, b) => a + Math.floor(next() * (b - a + 1));
const chance = p => next() < p;
const pick = xs => xs[int(0, xs.length - 1)];

const withPorts = !!process.env.PORTS;
// Sides that edges pass through, seen from the layout direction.
const FLOW = { RIGHT: ['EAST', 'WEST'], LEFT: ['EAST', 'WEST'], DOWN: ['SOUTH', 'NORTH'], UP: ['SOUTH', 'NORTH'] };
const some = () => chance(0.7) ? int(0, 12) : next() * 12;

const withLabels = !!process.env.LABELS;
const extent = () => chance(0.8) ? int(1, 40) : next() * 60;
const labels = (newId, most) => Array.from({ length: int(0, most) }, () =>
  ({ id: newId('l'), text: chance(0.95) ? 'text' : '', width: extent(), height: chance(0.5) ? 12 : extent(),
     ...(chance(0.2) ? { x: int(-20, 40), y: int(-20, 40) } : {}) }));
const placement = () => chance(0.05) ? '' : [pick(['INSIDE', 'OUTSIDE']), pick(['V_TOP', 'V_CENTER', 'V_BOTTOM']),
  pick(['H_LEFT', 'H_CENTER', 'H_RIGHT']), ...(chance(0.3) ? ['H_PRIORITY'] : [])].join(' ');
const sizeOptions = ['DEFAULT_MINIMUM_SIZE', 'MINIMUM_SIZE_ACCOUNTS_FOR_PADDING', 'COMPUTE_PADDING', 'OUTSIDE_NODE_LABELS_OVERHANG',
  'PORTS_OVERHANG', 'UNIFORM_PORT_SPACING', 'SPACE_EFFICIENT_PORT_LABELS', 'FORCE_TABULAR_NODE_LABELS', 'ASYMMETRICAL'];

const nested = process.env.NESTED;
const withStrategies = !!process.env.STRATEGIES;
const byPlace = process.env.STRATEGIES === 'place';
const byOrder = process.env.STRATEGIES === 'order';
const routing = process.env.ROUTING;
const withExtras = !!process.env.EXTRAS;
const withOrdering = !!process.env.ORDERING;
const withShaping = !!process.env.SHAPING;
const withCompaction = !!process.env.COMPACTION;
const withDetails = !!process.env.DETAILS;
const withLoops = !!process.env.LOOPS || !!process.env.INSIDE_LOOPS;
const withInsideLoops = !!process.env.INSIDE_LOOPS;
const withTopdown = !!process.env.TOPDOWN;
const withEdgeLabels = !!process.env.EDGE_LABELS;
const strategies = ['MEDIAN_LAYER', 'TAIL_LAYER', 'HEAD_LAYER', 'SPACE_EFFICIENT_LAYER', 'WIDEST_LAYER', 'CENTER_LAYER'];
const inline = withEdgeLabels && pick([0, 0, 0.3, 1]);

/** Labels for the middle and the ends of an edge. */
function addEdgeLabels(edge, newId) {
  edge.labels = labels(newId, pick([1, 1, 2, 4]));
  for (const label of edge.labels) {
    const o = {};
    if (chance(0.6)) o['elk.edgeLabels.placement'] = pick(['CENTER', 'HEAD', 'TAIL']);
    if (chance(inline)) o['elk.edgeLabels.inline'] = chance(0.9);
    if (chance(0.1)) o['elk.layered.edgeLabels.centerLabelPlacementStrategy'] = pick(strategies);
    if (Object.keys(o).length) label.layoutOptions = o;
  }
}

/** Labels for the node and its ports, and how to size the node for them. */
function addLabels(child, newId) {
  const o = child.layoutOptions ?? {};
  child.labels = labels(newId, pick([1, 1, 2, 5]));
  if (chance(0.8)) o['elk.nodeLabels.placement'] = placement();
  for (const label of child.labels) if (chance(0.2)) label.layoutOptions = { 'elk.nodeLabels.placement': placement() };
  if (chance(0.5)) o['elk.nodeSize.constraints'] = ['PORTS', 'PORT_LABELS', 'NODE_LABELS', 'MINIMUM_SIZE'].filter(() => chance(0.6)).join(' ');
  if (chance(0.3)) o['elk.nodeSize.options'] = sizeOptions.filter(() => chance(0.3)).join(' ');
  if (chance(0.3)) o['elk.nodeSize.minimum'] = `(${int(0, 90)}, ${int(0, 90)})`;
  if (chance(0.6)) o['elk.portLabels.placement'] = [...(chance(0.9) ? [pick(['INSIDE', 'OUTSIDE'])] : []),
    ...(chance(0.3) ? ['NEXT_TO_PORT_IF_POSSIBLE'] : []),
    ...(chance(0.4) ? [pick(['ALWAYS_SAME_SIDE', 'ALWAYS_OTHER_SAME_SIDE', 'SPACE_EFFICIENT'])] : [])].join(' ');
  if (chance(0.05)) o['elk.portLabels.nextToPortIfPossible'] = pick([true, false]);
  // Without a placement, elkjs lets these two change the default for every later node and graph.
  if (o['elk.portLabels.nextToPortIfPossible'] !== undefined || /SPACE_EFFICIENT/.test(o['elk.nodeSize.options'])) o['elk.portLabels.placement'] ??= 'OUTSIDE';
  if (chance(0.15)) o['elk.portLabels.treatAsGroup'] = pick([true, false]);
  for (const port of child.ports ?? []) if (chance(0.7)) port.labels = labels(newId, pick([1, 1, 3]));
  child.layoutOptions = o;
}

/** Gives the node ports, constraints and, now and then, options that place the ports. */
function addPorts(child, direction, newId) {
  const o = child.layoutOptions ?? {};
  if (chance(0.6)) o['elk.portConstraints'] = pick(['FREE', 'FIXED_SIDE', 'FIXED_ORDER', 'FIXED_RATIO', 'FIXED_POS', 'UNDEFINED']);
  if (chance(0.15)) o['elk.portAlignment.default'] = pick(['DISTRIBUTED', 'JUSTIFIED', 'BEGIN', 'CENTER', 'END']);
  if (chance(0.1)) o[`elk.portAlignment.${pick(['east', 'west', 'north', 'south'])}`] = pick(['DISTRIBUTED', 'JUSTIFIED', 'BEGIN', 'CENTER', 'END']);
  if (chance(0.1)) o['elk.nodeSize.options'] = 'PORTS_OVERHANG';
  const indexed = chance(0.3), sided = chance(0.8), sized = chance(0.7), lateral = pick([0, 0.4, 1]);
  child.ports = Array.from({ length: int(0, pick([2, 4, 7])) }, (_, i) => {
    const p = { id: newId('p') }, po = {};
    if (sized) { p.width = some(); p.height = some(); }
    const side = pick(chance(lateral) ? ['NORTH', 'EAST', 'SOUTH', 'WEST'] : FLOW[direction]);
    if (sided && chance(0.95)) po['elk.port.side'] = side;
    if (!sided || chance(0.7)) {
      const vertical = side === 'NORTH' || side === 'SOUTH';
      const at = chance(0.2) ? int(0, 3) * 10 : next() * (vertical ? child.width : child.height);
      const far = { EAST: child.width, SOUTH: child.height, WEST: -(p.width ?? 0), NORTH: -(p.height ?? 0) }[side];
      [p.x, p.y] = vertical ? [at, far] : [far, at];
    }
    if (indexed) po['elk.port.index'] = chance(0.2) ? int(0, 3) : i;
    if (chance(0.08)) po['elk.port.anchor'] = `(${int(-3, 12)}, ${int(-3, 12)})`;
    if (chance(0.08)) po['elk.port.borderOffset'] = int(-8, 8);
    if (chance(0.02)) po['elk.noLayout'] = true;
    if (withDetails && chance(0.2)) po['elk.layered.allowNonFlowPortsToSwitchSides'] = true;
    if (Object.keys(po).length) p.layoutOptions = po;
    return p;
  });
  if (!child.ports.length) delete child.ports;
  if (Object.keys(o).length) child.layoutOptions = o;
}

function options() {
  const o = {};
  if (chance(0.3)) return o;
  if (chance(0.2)) o['elk.algorithm'] = 'layered';
  if (chance(0.4)) o['elk.direction'] = pick(['RIGHT', 'DOWN', 'LEFT', 'UP']);
  if (chance(0.3)) o['elk.randomSeed'] = int(1, 1e6);
  if (chance(0.3)) o['elk.padding'] = `[top=${int(0, 50)},left=${int(0, 50)},bottom=${int(0, 50)},right=${int(0, 50)}]`;
  const spacing = (p, id) => { if (chance(p)) o[id] = chance(0.7) ? int(0, 60) : next() * 60; };
  spacing(0.3, 'elk.spacing.nodeNode');
  spacing(0.2, 'elk.spacing.edgeNode');
  spacing(0.2, 'elk.spacing.edgeEdge');
  spacing(0.2, 'elk.spacing.componentComponent');
  spacing(0.2, 'elk.layered.spacing.nodeNodeBetweenLayers');
  spacing(0.2, 'elk.layered.spacing.edgeNodeBetweenLayers');
  spacing(0.2, 'elk.layered.spacing.edgeEdgeBetweenLayers');
  if (chance(0.2)) o['elk.aspectRatio'] = 0.3 + next() * 3;
  if (chance(0.2)) o['elk.layered.thoroughness'] = int(1, 20);
  if (chance(0.2)) o['elk.separateConnectedComponents'] = pick([true, false]);
  if (chance(0.1)) o['elk.layered.crossingMinimization.greedySwitch.type'] = pick(['TWO_SIDED', 'OFF']);
  if (chance(0.1)) o['elk.layered.crossingMinimization.greedySwitch.activationThreshold'] = int(0, 20);
  if (chance(0.1)) { o['elk.nodeSize.constraints'] = 'MINIMUM_SIZE'; o['elk.nodeSize.minimum'] = `(${int(0, 900)}, ${int(0, 900)})`; }
  if (chance(0.05)) o['elk.nodeSize.fixedGraphSize'] = true;
  if (withLabels) {
    for (const id of ['labelLabel', 'labelNode', 'labelPortHorizontal', 'labelPortVertical', 'portPort'])
      if (chance(0.25)) o[`elk.spacing.${id}`] = chance(0.8) ? int(0, 12) : chance(0.9) ? next() * 12 : -int(1, 5);
    if (chance(0.2)) o['elk.nodeLabels.padding'] = `[top=${int(0, 20)},left=${int(0, 20)},bottom=${int(0, 20)},right=${int(0, 20)}]`;
  }
  if (withEdgeLabels) {
    for (const id of ['edgeLabel', 'labelLabel', 'labelNode'])
      if (chance(0.25)) o[`elk.spacing.${id}`] = chance(0.8) ? int(0, 12) : next() * 12;
    if (chance(0.5)) o['elk.layered.edgeLabels.sideSelection'] = pick(['ALWAYS_UP', 'ALWAYS_DOWN', 'DIRECTION_UP', 'DIRECTION_DOWN', 'SMART_UP', 'SMART_DOWN']);
    if (chance(0.5)) o['elk.layered.edgeLabels.centerLabelPlacementStrategy'] = pick(strategies);
  }
  if (withLoops) spacing(0.3, 'elk.spacing.nodeSelfLoop');
  if (routing) {
    if (chance(0.9)) o['elk.edgeRouting'] = chance(0.8) ? routing.toUpperCase() : pick(['UNDEFINED', 'ORTHOGONAL', 'POLYLINE']);
    if (chance(0.3)) o['elk.layered.edgeRouting.polyline.slopedEdgeZoneWidth'] = pick([0, int(1, 30), next() * 10]);
    if (chance(0.5)) o['elk.layered.edgeRouting.splines.mode'] = pick(['CONSERVATIVE', 'CONSERVATIVE_SOFT', 'SLOPPY']);
    if (chance(0.2)) o['elk.layered.edgeRouting.splines.sloppy.layerSpacingFactor'] = next();
    if (chance(0.2)) o['elk.layered.unnecessaryBendpoints'] = chance(0.8);
  }
  if (withExtras) extraOptions(o);
  if (withShaping) shapingOptions(o);
  if (withDetails) detailOptions(o);
  if (withCompaction) {
    if (chance(0.8)) {
      o['elk.layered.compaction.postCompaction.strategy'] = pick(['LEFT', 'RIGHT', 'LEFT_RIGHT_CONSTRAINT_LOCKING', 'LEFT_RIGHT_CONNECTION_LOCKING', 'EDGE_LENGTH', 'EDGE_LENGTH']);
      if (chance(0.4)) o['elk.layered.compaction.postCompaction.constraints'] = pick(['QUADRATIC', 'SCANLINE']);
    }
    if (chance(0.5)) o['elk.layered.compaction.connectedComponents'] = true;
  }
  if (withStrategies) {
    delete o['elk.nodeSize.fixedGraphSize'];
    if (byOrder) return orderOptions(o);
    if (byPlace) return placeOptions(o);
    if (chance(0.4)) o['elk.layered.cycleBreaking.strategy'] = 'DEPTH_FIRST';
    if (chance(0.8)) o['elk.layered.layering.strategy'] = pick(['LONGEST_PATH', 'LONGEST_PATH_SOURCE', 'COFFMAN_GRAHAM', 'STRETCH_WIDTH', 'MIN_WIDTH']);
    if (chance(0.7)) o['elk.layered.layering.coffmanGraham.layerBound'] = int(1, 5);
    if (chance(0.5)) o['elk.layered.layering.minWidth.upperBoundOnWidth'] = int(-1, 6);
    if (chance(0.5)) o['elk.layered.layering.minWidth.upperLayerEstimationScalingFactor'] = int(-1, 4);
  }
  return o;
}
/** Options that merge edges, keep feedback edges on their side, group nodes or change layers afterwards. */
function extraOptions(o) {
  if (chance(0.3)) o['elk.layered.mergeEdges'] = chance(0.9);
  if (chance(0.25)) o['elk.layered.feedbackEdges'] = chance(0.9);
  if (chance(0.3)) o['elk.partitioning.activate'] = chance(0.9);
  if (chance(0.4)) o['elk.layered.layering.nodePromotion.strategy'] = pick(['NONE', 'NIKOLOV', 'NIKOLOV_PIXEL', 'NIKOLOV_IMPROVED', 'NIKOLOV_IMPROVED_PIXEL',
    'DUMMYNODE_PERCENTAGE', 'NODECOUNT_PERCENTAGE', 'NO_BOUNDARY', 'MODEL_ORDER_LEFT_TO_RIGHT', 'MODEL_ORDER_RIGHT_TO_LEFT']);
  if (chance(0.3)) o['elk.layered.layering.nodePromotion.maxIterations'] = int(0, 100);
  if (chance(0.3)) {
    o['elk.layered.highDegreeNodes.treatment'] = chance(0.9);
    if (chance(0.9)) o['elk.layered.highDegreeNodes.threshold'] = int(1, 6);
    if (chance(0.5)) o['elk.layered.highDegreeNodes.treeHeight'] = int(0, 4);
  }
}
/** Options that split layers or cut the graph into rows. */
function shapingOptions(o) {
  const wrap = 'elk.layered.wrapping.', kind = pick(['', 'unzip', 'one', 'several', 'several']);
  if (kind === 'unzip' || chance(0.1)) o['elk.layered.layerUnzipping.strategy'] = 'ALTERNATING';
  if (kind === 'one') o[wrap + 'strategy'] = 'SINGLE_EDGE';
  if (kind === 'several') o[wrap + 'strategy'] = 'MULTI_EDGE';
  if (chance(0.6)) o['elk.aspectRatio'] = pick([0.2, 0.5, 1, 1.6]);
  if (chance(0.3)) o[wrap + 'additionalEdgeSpacing'] = pick([0, int(1, 40), next() * 20]);
  if (chance(0.3)) o[wrap + 'correctionFactor'] = pick([0.3, 0.7, 1.5, 3]);
  if (chance(0.5)) o[wrap + 'cutting.strategy'] = pick(['ARD', 'MSD']);
  if (chance(0.3)) o[wrap + 'cutting.msd.freedom'] = int(0, 4);
  if (chance(0.5)) o[wrap + 'validify.strategy'] = pick(['NO', 'GREEDY', 'LOOK_BACK', 'LOOK_BACK']);
  if (chance(0.3)) o[wrap + 'multiEdge.improveCuts'] = chance(0.3);
  if (chance(0.3)) o[wrap + 'multiEdge.distancePenalty'] = pick([0, 0.5, 1, 3]);
  if (chance(0.3)) o[wrap + 'multiEdge.improveWrappedEdges'] = chance(0.3);
}
const margin = () => `[top=${int(0, 20)},left=${int(0, 20)},bottom=${int(0, 20)},right=${int(0, 20)}]`;
/** Options for comments, gaps and the alignment of the whole graph. */
function detailOptions(o) {
  if (chance(0.4)) o['elk.layered.directionCongruency'] = pick(['READING_DIRECTION', 'ROTATION', 'ROTATION']);
  if (chance(0.4)) o['elk.contentAlignment'] = `${pick(['V_TOP', 'V_CENTER', 'V_BOTTOM'])} ${pick(['H_LEFT', 'H_CENTER', 'H_RIGHT'])}`;
  if (chance(0.3)) { o['elk.nodeSize.constraints'] = 'MINIMUM_SIZE'; o['elk.nodeSize.minimum'] = `(${int(0, 900)}, ${int(0, 900)})`; }
  if (chance(0.3)) o['elk.layered.portSortingStrategy'] = 'PORT_DEGREE';
  if (chance(0.3)) o['elk.layered.spacing.baseValue'] = pick([20, int(0, 60), next() * 40]);
  if (chance(0.3)) o['elk.spacing.portsSurrounding'] = margin();
  if (chance(0.3)) o['elk.spacing.commentComment'] = int(0, 30);
  if (chance(0.3)) o['elk.spacing.commentNode'] = int(0, 30);
}
/** Options of single nodes: comments, alignment, and gaps of their own. */
function addDetails(child, o) {
  if (chance(0.2)) o['elk.alignment'] = pick(['AUTOMATIC', 'LEFT', 'RIGHT', 'TOP', 'BOTTOM', 'CENTER']);
  if (chance(0.25)) o['elk.commentBox'] = chance(0.95);
  if (chance(0.7)) return;
  const own = { 'elk.nodeLabels.padding': margin(), 'elk.spacing.portsSurrounding': margin() };
  for (const id of ['nodeNode', 'edgeNode', 'edgeEdge', 'edgeLabel', 'labelLabel', 'labelNode', 'labelPortHorizontal', 'labelPortVertical',
    'portPort', 'nodeSelfLoop', 'commentComment', 'commentNode']) own[`elk.spacing.${id}`] = int(0, 40);
  for (const id of Object.keys(own)) if (chance(0.6)) delete own[id];
  if (chance(0.3)) child.individualSpacings = own;
  else o['elk.spacing.individual'] = Object.entries(own).map(e => e.join(':')).join(';,;') + (chance(0.03) ? ';,;nonsense' : '');
}
/** Options for the order within layers. Graphs that are laid out together need the same `strategy`. */
function orderingOptions(o, strategy, depth) {
  const minimize = 'elk.layered.crossingMinimization.', consider = 'elk.layered.considerModelOrder.';
  if (strategy) o[minimize + 'strategy'] = strategy;
  if (chance(0.3)) o[minimize + 'greedySwitch.type'] = pick(['ONE_SIDED', 'ONE_SIDED', 'TWO_SIDED', 'OFF']);
  if (chance(0.5)) o[minimize + 'greedySwitchHierarchical.type'] = pick(['ONE_SIDED', 'TWO_SIDED', 'TWO_SIDED', 'OFF']);
  if (chance(0.2)) o[minimize + 'semiInteractive'] = chance(0.9);
  // Only the outermost graph can follow the order of the input.
  if (nested && depth && !chance(0.02)) return;
  if (chance(0.25)) o[minimize + 'forceNodeModelOrder'] = chance(0.9);
  if (chance(0.5)) o[consider + 'strategy'] = pick(['NONE', 'NODES_AND_EDGES', 'NODES_AND_EDGES', 'PREFER_EDGES', 'PREFER_NODES']);
  if (chance(0.3)) o[consider + 'longEdgeStrategy'] = pick(['DUMMY_NODE_OVER', 'DUMMY_NODE_UNDER', 'EQUAL']);
  if (chance(0.3)) o[consider + 'portModelOrder'] = chance(0.9);
  if (chance(0.25)) o[consider + 'crossingCounterNodeInfluence'] = pick([0, 0.001, 0.5, 1, next()]);
  if (chance(0.25)) o[consider + 'crossingCounterPortInfluence'] = pick([0, 0.001, 0.5, 1, next()]);
  if (chance(0.4)) o[consider + 'components'] = pick(['NONE', 'INSIDE_PORT_SIDE_GROUPS', 'GROUP_MODEL_ORDER', 'MODEL_ORDER']);
  if (chance(0.3)) o[consider + 'groupModelOrder.cmGroupOrderStrategy'] = pick(['ONLY_WITHIN_GROUP', 'MODEL_ORDER', 'ENFORCED']);
}
/** Strategies that follow the order of the nodes, or start from their positions. */
function orderOptions(o) {
  const cycles = pick(['INTERACTIVE', 'MODEL_ORDER', 'MODEL_ORDER', 'GREEDY_MODEL_ORDER', 'SCC_CONNECTIVITY', 'SCC_NODE_TYPE', 'DFS_NODE_ORDER', 'BFS_NODE_ORDER', 'GREEDY', 'DEPTH_FIRST']);
  if (chance(0.9)) o['elk.layered.cycleBreaking.strategy'] = cycles;
  // These two refuse most graphs unless edges follow the order.
  const layers = cycles === 'MODEL_ORDER' || chance(0.1) ? ['BF_MODEL_ORDER', 'DF_MODEL_ORDER', 'DF_MODEL_ORDER'] : ['INTERACTIVE', 'LONGEST_PATH'];
  if (chance(0.7)) o['elk.layered.layering.strategy'] = pick(layers);
  if (chance(0.3)) o['elk.layered.interactiveReferencePoint'] = pick(['CENTER', 'TOP_LEFT']);
  const group = 'elk.layered.considerModelOrder.groupModelOrder.';
  if (chance(0.4)) o[group + 'cbGroupOrderStrategy'] = pick(['ONLY_WITHIN_GROUP', 'MODEL_ORDER', 'ENFORCED', 'ENFORCED']);
  if (chance(0.4)) o[group + 'cbPreferredSourceId'] = int(0, 3);
  if (chance(0.4)) o[group + 'cbPreferredTargetId'] = int(0, 3);
  return o;
}
/** Strategies that place nodes within their layers. */
function placeOptions(o) {
  const place = 'elk.layered.nodePlacement.', flexible = ['NONE', 'PORT_POSITION', 'NODE_SIZE_WHERE_SPACE_PERMITS', 'NODE_SIZE'];
  const strategies = ['SIMPLE', 'INTERACTIVE', 'LINEAR_SEGMENTS', 'BRANDES_KOEPF', 'NETWORK_SIMPLEX'];
  o[place + 'strategy'] = pick([...strategies, 'BRANDES_KOEPF', 'NETWORK_SIMPLEX', 'NETWORK_SIMPLEX']);
  if (chance(0.5)) o[place + 'favorStraightEdges'] = chance(0.3);
  if (chance(0.3)) o[place + 'bk.edgeStraightening'] = pick(['NONE', 'IMPROVE_STRAIGHTNESS']);
  if (chance(0.5)) o[place + 'bk.fixedAlignment'] = pick(['NONE', 'LEFTUP', 'RIGHTUP', 'LEFTDOWN', 'RIGHTDOWN', 'BALANCED']);
  if (chance(0.3)) o[place + 'linearSegments.deflectionDampening'] = chance(0.9) ? next() : 1 + next() / 4;
  if (chance(0.5)) o[place + 'networkSimplex.nodeFlexibility.default'] = pick(flexible);
  if (chance(0.15)) o[place + 'networkSimplex.nodeFlexibility.recomputeNodePlacement'] = pick(strategies);
  return o;
}

function graph(n) {
  let ids = 0;
  const same = chance(0.3), priorities = chance(0.2), skips = chance(0.05);
  const extent = () => same ? 30 : chance(0.05) ? 0 : chance(0.8) ? int(1, 120) : next() * 120;
  // elkjs does not finish with STRETCH_WIDTH if nodes have no size.
  const size = () => withStrategies ? Math.max(1, extent()) : extent();
  const ruled = withStrategies && chance(0.3);
  const ordering = withOrdering && pick([null, null, 'LAYER_SWEEP', 'MEDIAN_LAYER_SWEEP', 'INTERACTIVE', 'NONE']);
  const grouped = withOrdering && chance(0.3);
  function level(id, depth) {
    const own = options();
    if (withOrdering) orderingOptions(own, ordering, depth);
    const direction = own['elk.direction'] ?? ((own['elk.aspectRatio'] ?? 1.6) >= 1 ? 'RIGHT' : 'DOWN');
    const portShare = withPorts ? pick([0.2, 0.6, 1]) : 0, sharing = pick([0, 0.3, 0.7]);
    const amount = depth ? int(1, 5) : int(1, largest);
    const children = Array.from({ length: amount }, () => {
      const child = { id: `n${n}_${ids++}`, width: size(), height: size() };
      if (nested ? depth < 3 && chance(0.3) : depth < 2 && chance(0.04)) return level(child.id, depth + 1);
      const o = {};
      if (priorities && chance(0.3)) o['elk.priority'] = int(-2, 5);
      if (skips && chance(0.1)) o['elk.noLayout'] = true;
      if (ruled && chance(0.2)) o['elk.layered.layering.layerConstraint'] = pick(['NONE', 'FIRST', 'FIRST_SEPARATE', 'LAST', 'LAST_SEPARATE']);
      if (withExtras && chance(0.5)) o['elk.partitioning.partition'] = int(0, 3);
      if (byPlace) {
        if (chance(0.2)) o['elk.layered.nodePlacement.networkSimplex.nodeFlexibility'] = pick(['NONE', 'PORT_POSITION', 'NODE_SIZE_WHERE_SPACE_PERMITS', 'NODE_SIZE']);
        child.x = int(0, 60) * 10; child.y = int(0, 300);
      }
      if (byOrder) {
        if (chance(0.3)) o['elk.layered.considerModelOrder.groupModelOrder.cycleBreakingId'] = int(0, 3);
        if (chance(0.03)) o['elk.layered.considerModelOrder.noModelOrder'] = true;
        child.x = int(0, 60) * 10; child.y = int(0, 300);
      }
      if (withShaping) {
        if (chance(0.15)) o['elk.hypernode'] = chance(0.95);
        if (chance(0.15)) o['elk.layered.layerUnzipping.layerSplit'] = int(1, 4);
        if (chance(0.1)) o['elk.layered.layerUnzipping.resetOnLongEdges'] = chance(0.2);
        if (chance(0.05)) o['elk.layered.layerUnzipping.minimizeEdgeLength'] = chance(0.9);
      }
      if (withDetails) addDetails(child, o);
      if (withOrdering) {
        if (chance(0.4)) o['elk.position'] = `(${int(0, 300)}, ${int(0, 300)})`;
        if (grouped) o['elk.layered.considerModelOrder.groupModelOrder.crossingMinimizationId'] = int(0, 3);
        if (chance(0.03)) o['elk.layered.considerModelOrder.noModelOrder'] = true;
        if (ordering === 'INTERACTIVE') { child.x = int(0, 60) * 10; child.y = int(0, 300); }
      }
      if (Object.keys(o).length) child.layoutOptions = o;
      if (withPorts && chance(0.2)) { child.x = int(-50, 200); child.y = next() * 200; }
      if (withPorts && chance(portShare)) addPorts(child, direction, p => `${p}${n}_${ids++}`);
      if (withLoops && chance(0.4)) child.layoutOptions = { ...child.layoutOptions,
        'elk.layered.edgeRouting.selfLoopDistribution': pick(['EQUALLY', 'EQUALLY', 'NORTH', 'NORTH_SOUTH']),
        'elk.layered.edgeRouting.selfLoopOrdering': pick(['STACKED', 'REVERSE_STACKED', 'SEQUENCED']) };
      if (withInsideLoops && chance(0.5)) child.layoutOptions = { ...child.layoutOptions, 'elk.insideSelfLoops.activate': true };
      if (withLabels && chance(0.6)) addLabels(child, p => `${p}${n}_${ids++}`);
      return child;
    });
    const edges = [], used = new Set();
    // Mostly an unused port, but some graphs share ports between edges.
    const end = child => {
      if (!child.ports || chance(0.1)) return child.id;
      const port = pick(child.ports).id;
      if (used.has(port) && !chance(sharing)) return child.id;
      used.add(port);
      return port;
    };
    const loops = withLoops ? int(0, amount * pick([1, 2, 4])) : 0;
    for (let i = loops + (amount > 1 ? int(0, Math.ceil(amount * pick([1, 1.3, 2, 3]))) : 0); i > 0; i--) {
      const isLoop = i <= loops;
      const from = int(0, amount - 1);
      let to = isLoop ? from : int(0, amount - 2);
      if (!isLoop && to >= from) to++;
      const [a, b] = chance(0.8) && from > to ? [to, from] : [from, to];
      const edge = { id: `e${n}_${ids++}`, sources: [end(children[a])], targets: [end(children[b])] };
      if (withPorts && chance(0.1)) {
        // An earlier layout tells on which side the edge meets a node without free ports.
        const point = () => ({ x: int(0, 200), y: int(0, 200) });
        edge.sections = [{ id: `s${n}_${ids++}`, startPoint: point(), endPoint: point() }];
      }
      const o = {};
      if (priorities && chance(0.3)) o[`elk.layered.priority.${pick(['direction', 'shortness', 'straightness'])}`] = int(0, 5);
      if (chance(0.02)) o['elk.edge.thickness'] = int(0, 9);
      if (withOrdering) {
        if (grouped && chance(0.5)) o['elk.layered.considerModelOrder.groupModelOrder.crossingMinimizationId'] = int(0, 3);
        if (ordering === 'INTERACTIVE' && chance(0.6)) {
          const point = () => ({ x: int(0, 700), y: int(0, 300) });
          edge.sections = [{ id: `s${n}_${ids++}`, startPoint: point(), endPoint: point(), bendPoints: Array.from({ length: int(0, 4) }, point) }];
        }
      }
      if (withInsideLoops && isLoop && edge.sources[0].startsWith('p') && edge.targets[0].startsWith('p') && chance(0.8)) o['elk.insideSelfLoops.yo'] = true;
      if (Object.keys(o).length) edge.layoutOptions = o;
      if (withEdgeLabels && chance(0.6)) addEdgeLabels(edge, p => `${p}${n}_${ids++}`);
      if (withEdgeLabels && chance(0.1)) edge.layoutOptions = { ...edge.layoutOptions, 'elk.edge.thickness': pick([-1, 0, 3, next() * 5]) };
      edges.push(edge);
    }
    const graph = { id, layoutOptions: own, children, edges };
    if (withTopdown) {
      own['elk.topdownLayout'] = true;
      own['elk.topdown.nodeType'] = depth === 0 ? 'ROOT_NODE' : 'HIERARCHICAL_NODE';
      if (depth > 0) {
        own['elk.nodeSize.fixedGraphSize'] = true;
        if (chance(0.5)) own['elk.topdown.hierarchicalNodeWidth'] = pick([80, 120, 150, 220]);
        if (chance(0.5)) own['elk.topdown.hierarchicalNodeAspectRatio'] = pick([0.8, 1.0, 1.414, 2.0]);
        if (chance(0.5)) own['elk.topdown.scaleCap'] = pick([0.5, 1.0, 2.0]);
        if (chance(0.6)) own['elk.contentAlignment'] = pick(['V_TOP H_LEFT', 'V_CENTER H_CENTER', 'V_BOTTOM H_RIGHT', 'V_CENTER H_RIGHT']);
      }
    }
    if (nested && depth) nest(graph, direction, p => `${p}${n}_${ids++}`);
    if (withLabels && chance(0.4)) addLabels(graph, p => `${p}${n}_${ids++}`);
    return graph;
  }
  const root = level('root', 0);
  if (nested === 'tree') connectLevels(root, p => `${p}${n}_${ids++}`);
  if (nested) repair(root);
  return root;
}

/** Takes out most of what ELK refuses, which would leave little to compare in graphs with many nodes. */
function repair(node) {
  const o = node.layoutOptions ?? {};
  // The ratio of a port on a node without a size is NaN, and so is most of what follows from it.
  if (o['elk.portConstraints'] === 'FIXED_RATIO') { node.width ||= 50; node.height ||= 50; }
  const place = o['elk.portLabels.placement'];
  if (typeof place === 'string' && /ALWAYS/.test(place)) o['elk.portLabels.placement'] = place.replace(/ ?SPACE_EFFICIENT/, '');
  for (const child of node.children ?? []) repair(child);
}

/** Gives a nested graph a size, and mostly ports with edges to its children. */
function nest(graph, direction, newId) {
  if (chance(0.7) || withStrategies) { graph.width = int(1, 200); graph.height = int(1, 200); }
  if (chance(0.25)) return;
  if (withPorts || chance(0.3)) addPorts(graph, direction, newId);
  else graph.ports = Array.from({ length: int(1, 4) }, () => ({ id: newId('p'), width: pick([0, 5, 10]), height: pick([0, 5, 10]) }));
  for (const port of graph.ports ?? []) for (let i = pick([0, 1, 1, 1, 2, 3]); i > 0; i--) {
    const child = pick(graph.children), ends = [port.id, chance(0.7) ? child.id : pick(child.ports ?? [child]).id];
    if (chance(0.5)) ends.reverse();
    const edge = { id: newId('e'), sources: [ends[0]], targets: [ends[1]] };
    // These two strategies have no place for such labels.
    const unplaced = /^[BD]F_MODEL/.test(graph.layoutOptions['elk.layered.layering.strategy']);
    if (withEdgeLabels && chance(0.4) && !unplaced) addEdgeLabels(edge, newId);
    graph.edges.push(edge);
  }
}

/** Adds edges between nodes and ports anywhere in the graph, and says which nested graphs take part. */
function connectLevels(root, newId) {
  // Edges can only connect nodes that are laid out together, so shapes are kept by the outermost graph of their layout.
  const groups = new Map();
  const visit = (node, group) => {
    for (const child of node.children ?? []) {
      // ELK cannot place edges to ports with a fixed ratio from inside.
      if (child.children && child.layoutOptions['elk.portConstraints'] === 'FIXED_RATIO' && chance(0.95)) child.layoutOptions['elk.portConstraints'] = 'FIXED_ORDER';
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push(child, ...(chance(0.5) ? child.ports ?? [] : []));
      if (!child.children) continue;
      if (chance(0.2)) child.layoutOptions['elk.hierarchyHandling'] = pick(['INHERIT', 'INCLUDE_CHILDREN', 'SEPARATE_CHILDREN']);
      if (chance(0.1)) child.layoutOptions['elk.layered.mergeHierarchyEdges'] = false;
      if (chance(0.2)) child.layoutOptions['elk.layered.crossingMinimization.hierarchicalSweepiness'] = pick([-2, -1, -0.5, 0, 0.5, 1]);
      if (chance(0.2)) child.layoutOptions['elk.randomSeed'] = int(1, 99);
      visit(child, child.layoutOptions['elk.hierarchyHandling'] === 'SEPARATE_CHILDREN' ? child : group);
    }
  };
  visit(root, root);
  const shapes = groups.get(root);
  root.layoutOptions['elk.hierarchyHandling'] = 'INCLUDE_CHILDREN';
  if (chance(0.1)) root.layoutOptions['elk.layered.mergeHierarchyEdges'] = false;
  for (let i = int(0, Math.ceil(shapes.length * pick([0.2, 0.5, 1]))); i > 0; i--) {
    const edge = { id: newId('e'), sources: [pick(shapes).id], targets: [pick(shapes).id] };
    if (withEdgeLabels && chance(0.4)) addEdgeLabels(edge, newId);
    root.edges.push(edge);
  }
}

function dense(n) {
  const rows = int(2, 4), width = int(2, pick([5, 12])), size = pick([20, 30, 40]);
  const children = Array.from({ length: rows * width }, (_, i) =>
    ({ id: `n${n}_${i}`, width: 30, height: chance(0.9) ? size : size * pick([0.5, 2]) }));
  const edges = [], density = pick([0.1, 0.2, 0.3, 0.5, 0.8]);
  for (let r = 1; r < rows; r++) for (let a = 0; a < width; a++) for (let b = 0; b < width; b++)
    if (chance(density)) edges.push({ id: `e${n}_${edges.length}`,
      sources: [children[(r - 1) * width + a].id], targets: [children[r * width + b].id] });
  return { id: 'root', layoutOptions: { 'elk.randomSeed': int(1, 1e6), 'elk.spacing.nodeNode': pick([10, 20, 30]) }, children, edges };
}
for (let i = 0; i < count; i++) console.log(JSON.stringify((process.env.DENSE ? dense : graph)(i)));
