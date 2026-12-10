import { connectionPoint, edgeGeometry, edgeGroups, stateRadius } from './geometry.js';

const svgNS = 'http://www.w3.org/2000/svg';
const radius = stateRadius;
const point = (x, y) => ({ x, y });
const toward = (a, b, distance) => {
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return point(a.x + (b.x - a.x) * distance / length, a.y + (b.y - a.y) * distance / length);
};
const coords = p => p.x + ',' + p.y;

function node(tag, attributes = {}, value = '') {
  const element = document.createElementNS(svgNS, tag);
  for (const [name, content] of Object.entries(attributes)) element.setAttribute(name, content);
  if (value) element.textContent = value;
  return element;
}

export function diagramBounds(model) {
  if (!model.states.length) return [0, 0, 740, 410];
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  function include({ x, y }, horizontal, vertical) {
    left = Math.min(left, x - horizontal); right = Math.max(right, x + horizontal);
    top = Math.min(top, y - vertical); bottom = Math.max(bottom, y + vertical);
  }
  for (const state of model.states) include(state, 110, 108);
  if (model.curves?.length) {
    for (const group of edgeGroups(model)) {
      if (!group.manual) continue;
      for (const point of group.extent) include(point, 11, 11);
      include(group.label, 14 + group.edges.length * 12, 21);
    }
  }
  return [left, top, right - left, bottom - top];
}

export function diagramView(model, minWidth = 740, minHeight = 410) {
  const [x, y, width, height] = diagramBounds(model);
  return [x - Math.max(0, minWidth - width) / 2, y - Math.max(0, minHeight - height) / 2,
    Math.max(width, minWidth), Math.max(height, minHeight)];
}

const styles = `
  .edge-line{fill:none;stroke:#506079;stroke-width:1.9;marker-end:var(--diagram-arrow,url(#arrow))}
  .edge-hit{fill:none;stroke:transparent;stroke-width:22;pointer-events:stroke}
  .edge.is-selected .edge-line{stroke:#3d50cb;stroke-width:3;marker-end:var(--diagram-arrow-selected,url(#arrow-selected))}
  .edge.is-active .edge-line{stroke:#007362;stroke-width:3.5;stroke-dasharray:6 3;marker-end:var(--diagram-arrow-active,url(#arrow-active))}
  .edge-label{fill:#fff;stroke:#cdd6e6;stroke-width:1}
  .edge.is-selected .edge-label{fill:#e2e8ff;stroke:#4d5cca}
  .edge.is-active .edge-label{fill:#defaf0;stroke:#007362}
  .edge:focus-visible .edge-label,.state:focus-visible .state-circle{stroke:#3e50c7;stroke-width:3}
  text{fill:#1a2740;font-family:system-ui,sans-serif;pointer-events:none}
  .state-circle{fill:#fff;stroke:#627491;stroke-width:2}
  .state.is-selected .state-circle{stroke:#4b61dc;stroke-width:3}
  .state.is-current .state-circle{fill:#beece0;stroke:#007362}
  .state-name{font-weight:680}
  .state.is-target .state-circle{fill:#e2e8ff;stroke:#3e50c7;stroke-width:4}
  .connection-port{fill:#3e50c7;stroke:#fff;stroke-width:2.5}
  .state-port:focus-visible .connection-port{stroke:#f3c45d;stroke-width:4}
  .connection-sign{fill:none;stroke:#fff;stroke-width:1.75;stroke-linecap:round;pointer-events:none}
  .edge-preview{fill:none;stroke:#3d50cb;stroke-width:2.7;stroke-dasharray:5 3;marker-end:var(--diagram-arrow-selected,url(#arrow-selected));pointer-events:none}
  .state-start{fill:none;stroke:#506079;stroke-width:2;marker-end:var(--diagram-arrow,url(#arrow))}
`;

export function draw(svg, model, options = {}) {
  const { selected = null, active = null, edge = null, selectedEdge = null, interactive = false, preview = null,
    markerPrefix = '' } = options;
  svg.replaceChildren();
  const defs = node('defs');
  defs.append(node('style', {}, styles));
  for (const [id, fill] of [['arrow', '#506079'], ['arrow-selected', '#3d50cb'], ['arrow-active', '#007362']]) {
    if (markerPrefix) svg.style.setProperty('--diagram-' + id, 'url(#' + markerPrefix + id + ')');
    const marker = node('marker', { id: markerPrefix + id, viewBox: '0 0 12 12', refX: 11, refY: 6, markerWidth: 12, markerHeight: 12,
      markerUnits: 'userSpaceOnUse', orient: 'auto' });
    marker.append(node('path', { d: 'M1 1 11 6 1 11Z', fill }));
    defs.append(marker);
  }
  svg.append(defs);
  const states = new Map(model.states.map(state => [state.id, state]));
  const start = states.get(model.start);
  if (start) {
    svg.append(node('path', { class: 'state-start', d: `M${start.x - 81},${start.y}H${start.x - radius - 3}` }));
  }
  for (const { from, to, edges, path, label } of edgeGroups(model)) {
    const symbols = model.alphabet.filter(symbol => edges.some(entry => entry.symbol === symbol));
    const belongs = candidate => candidate?.from === from && candidate?.to === to && symbols.includes(candidate.symbol);
    const lit = belongs(edge), chosen = belongs(selectedEdge);
    const group = node('g', { class: 'edge' + (lit ? ' is-active' : '') + (chosen ? ' is-selected' : ''),
      'data-from': from, 'data-to': to, 'data-symbol': edges[0].symbol });
    const text = symbols.join(', ');
    const width = Math.max(27, text.length * 7.5 + 13);
    group.append(node('path', { class: 'edge-line', d: path }));
    if (interactive) {
      group.setAttribute('tabindex', '0');
      group.setAttribute('role', 'button');
      group.setAttribute('aria-label', 'Übergang von ' + states.get(from).name + ' nach ' + states.get(to).name + ' bei ' + text);
      group.append(node('path', { class: 'edge-hit', d: path }));
    }
    group.append(node('rect', { class: 'edge-label', x: label.x - width / 2, y: label.y - 13, width, height: 26, rx: 7 }),
      node('text', { x: label.x, y: label.y + 1, 'text-anchor': 'middle', 'dominant-baseline': 'middle', 'font-size': 14 }, text));
    svg.append(group);
  }
  if (preview) {
    const from = states.get(preview.from), target = states.get(preview.target);
    if (from) {
      const port = connectionPoint(from);
      const path = target?.id === from.id ? edgeGeometry(from, from, { angle: -Math.PI / 2, size: 70 }).path
        : 'M' + coords(port) + ' L' + coords(target ? toward(target, port, radius + 1) : preview.point);
      svg.append(node('path', { class: 'edge-preview', d: path }));
    }
  }
  for (const state of model.states) {
    const { id, x, y, name, accepting } = state;
    const group = node('g', { class: 'state' + (selected === id ? ' is-selected' : '') +
      (active === id ? ' is-current' : '') + (preview?.target === id ? ' is-target' : ''), 'data-state': id });
    if (interactive) {
      group.setAttribute('tabindex', '0');
      group.setAttribute('role', 'button');
      group.setAttribute('aria-label', ['Zustand ' + name, id === model.start ? 'Startzustand' : '',
        accepting ? 'akzeptierend' : '', id === active ? 'aktuell' : ''].filter(Boolean).join(', '));
    }
    group.append(node('title', {}, [name, id === model.start ? 'Startzustand' : '', accepting ? 'akzeptierend' : '',
      id === active ? 'aktuell' : '', state.note].filter(Boolean).join(' · ')));
    group.append(node('circle', { class: 'state-circle', cx: x, cy: y, r: radius }));
    if (accepting) group.append(node('circle', { cx: x, cy: y, r: radius - 6, fill: 'none', stroke: '#627491', 'stroke-width': 1.5 }));
    const shown = name.length > 10 ? name.slice(0, 9) + '…' : name;
    group.append(node('text', { class: 'state-name', x, y: y + 1, 'text-anchor': 'middle',
      'dominant-baseline': 'middle', 'font-size': Math.min(17, 74 / shown.length) }, shown));
    if (active === id) {
      group.append(node('path', { d: `M${x - 6} ${y + 40}h12l-6-7z`, fill: '#007362', 'pointer-events': 'none' }));
    }
    svg.append(group);
  }
  if (interactive) for (const state of model.states) {
    const { x, y } = connectionPoint(state);
    const port = node('g', { class: 'state-port', 'data-port': state.id, tabindex: '0', role: 'button',
      'aria-label': 'Übergang von ' + state.name + ' beginnen', transform: `translate(${x} ${y})` });
    port.append(node('title', {}, 'Verbindung ziehen'));
    port.append(node('circle', { r: 15, fill: 'transparent', class: 'connection-hit' }), node('circle', { r: 9, class: 'connection-port' }),
      node('path', { d: 'M-3.5 0h7M0-3.5v7', class: 'connection-sign' }));
    svg.append(port);
  }
}

export function exportDiagram(model) {
  const svg = node('svg', { viewBox: diagramView(model, 320, 220).join(' '), role: 'img', 'aria-label': 'Zustandsdiagramm' });
  draw(svg, model);
  return new XMLSerializer().serializeToString(svg);
}
