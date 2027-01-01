// Draws a laid-out graph as SVG: build/elk < examples/tree.json | node examples/render.js > tree.svg
const graph = JSON.parse(require('fs').readFileSync(0, 'utf8'));

const FILLS = ['#dbeafe', '#dcfce7', '#fef3c7', '#fce7f3', '#ede9fe', '#cffafe'];
const STROKES = ['#3b82f6', '#22c55e', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4'];
const MARGIN = 12;

const number = value => Number(value.toFixed(2));
const escape = text => text.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const splines = Object.entries(graph.layoutOptions ?? {}).some(([key, value]) => key.endsWith('edgeRouting') && value === 'SPLINES');

/** Where each node starts, measured from the corner of the whole graph: edges are relative to their container. */
const origins = new Map([[graph.id, [0, 0]]]);
const nodes = [];
const edges = [];
(function collect(parent, x, y, depth) {
  for (const node of parent.children ?? []) {
    const left = x + node.x;
    const top = y + node.y;
    origins.set(node.id, [left, top]);
    nodes.push({ node, left, top, depth });
    collect(node, left, top, depth + 1);
  }
  edges.push(...(parent.edges ?? []));
})(graph, 0, 0, 0);

/** The path through `points`, with the bends of straight routes rounded. */
function route(points) {
  const at = ([x, y]) => `${number(x)} ${number(y)}`;
  if (splines && points.length >= 4) return `M${at(points[0])}C${points.slice(1).map(at).join(' ')}`;
  let path = `M${at(points[0])}`;
  for (let i = 1; i < points.length - 1; i++) {
    const toward = other => {
      const [dx, dy] = [other[0] - points[i][0], other[1] - points[i][1]];
      const length = Math.hypot(dx, dy) || 1;
      const radius = Math.min(6, length / 2);
      return [points[i][0] + dx / length * radius, points[i][1] + dy / length * radius];
    };
    path += `L${at(toward(points[i - 1]))}Q${at(points[i])} ${at(toward(points[i + 1]))}`;
  }
  return `${path}L${at(points[points.length - 1])}`;
}

function text(label, left, top, color, weight) {
  const x = number(left + label.x + label.width / 2);
  const y = number(top + label.y + label.height / 2);
  return `<text x="${x}" y="${y}" fill="${color}" font-weight="${weight}">${escape(label.text)}</text>`;
}

const shapes = [];
const labels = [];
let leaves = 0;
for (const { node, left, top, depth } of nodes) {
  const group = (node.children ?? []).length > 0;
  const color = leaves % FILLS.length;
  if (!group) leaves++;
  const [fill, stroke] = group ? [depth % 2 ? '#ffffff' : '#f1f5f9', '#cbd5e1'] : [FILLS[color], STROKES[color]];
  shapes.push(`<rect x="${number(left)}" y="${number(top)}" width="${number(node.width)}" height="${number(node.height)}" rx="${group ? 10 : 6}" fill="${fill}" stroke="${stroke}"/>`);
  for (const label of node.labels ?? []) labels.push(text(label, left, top, group ? '#64748b' : '#0f172a', group ? 600 : 500));
}
const lines = [];
for (const edge of edges) {
  const [x, y] = origins.get(edge.container) ?? [0, 0];
  for (const section of edge.sections ?? []) {
    const points = [section.startPoint, ...(section.bendPoints ?? []), section.endPoint].map(p => [p.x + x, p.y + y]);
    lines.push(`<path d="${route(points)}" marker-end="url(#arrow)"/>`);
  }
  for (const label of edge.labels ?? []) labels.push(text(label, x, y, '#64748b', 400));
}

const width = Math.ceil(graph.width + 2 * MARGIN);
const height = Math.ceil(graph.height + 2 * MARGIN);
console.log(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${-MARGIN} ${-MARGIN} ${width} ${height}">
<defs><marker id="arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8Z" fill="#64748b"/></marker></defs>
<rect x="${-MARGIN}" y="${-MARGIN}" width="${width}" height="${height}" rx="14" fill="#ffffff"/>
<g>${shapes.join('\n')}</g>
<g fill="none" stroke="#64748b" stroke-width="1.4">${lines.join('\n')}</g>
<g font-family="ui-sans-serif, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif" font-size="13" text-anchor="middle" dominant-baseline="central">${labels.join('\n')}</g>
</svg>`);
