export const stateRadius = 30;
export const connectionPoint = state => ({ x: state.x + 32, y: state.y + 23 });
export const minimumStateDistance = 72;
const minimumLoopSize = 52;
const maximumLoopSize = stateRadius * 2.5;
const defaultLoop = { angle: -Math.PI / 2, size: 70 };

const point = (x, y) => ({ x, y });
const coords = point => point.x + ',' + point.y;
const add = (a, b, scale = 1) => point(a.x + b.x * scale, a.y + b.y * scale);
const delta = (a, b) => point(a.x - b.x, a.y - b.y);
const length = vector => Math.hypot(vector.x, vector.y);
const dot = (a, b) => a.x * b.x + a.y * b.y;
const perpendicular = vector => point(-vector.y, vector.x);
const round = value => Math.round(value * 10000) / 10000;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function validCurve(curve, loop) {
  if (!curve || typeof curve !== 'object') return false;
  return loop
    ? Number.isFinite(curve.angle) && Math.abs(curve.angle) <= Math.PI && Number.isFinite(curve.size) && curve.size > 0 && curve.size <= 380
    : Number.isFinite(curve.offset) && Math.abs(curve.offset) <= 2.5;
}

export function limitCurve(a, b, curve) {
  if (a.id === b.id) return { angle: curve.angle, size: clamp(curve.size, minimumLoopSize, maximumLoopSize) };
  const distance = length(delta(b, a));
  const limit = distance ? Math.min(.5, 100 / distance) : 0;
  return { offset: clamp(curve.offset, -limit, limit) };
}

export function limitStoredCurves(model) {
  if (!model.curves?.length) return;
  const states = new Map(model.states.map(state => [state.id, state]));
  const targets = new Map(model.transitions.map(({ from, to, symbol }) => [JSON.stringify([from, symbol]), to]));
  for (const entry of model.curves) {
    const { from, symbol } = entry;
    entry.curve = limitCurve(states.get(from), states.get(targets.get(JSON.stringify([from, symbol]))), entry.curve);
  }
}

export function stateHasSpace(position, others, distance = minimumStateDistance) {
  return others.every(state => length(delta(position, state)) >= distance);
}

export function openStatePosition(position, others) {
  position = point(clamp(position.x, -100000, 100000), clamp(position.y, -100000, 100000));
  if (stateHasSpace(position, others)) return position;
  for (let ring = 1; ; ring++) {
    const candidates = 8 * ring;
    for (let index = 0; index < candidates; index++) {
      const angle = 2 * Math.PI * index / candidates;
      const x = clamp(Math.round(position.x + ring * 12 * Math.cos(angle)), -100000, 100000);
      const y = clamp(Math.round(position.y + ring * 12 * Math.sin(angle)), -100000, 100000);
      if (stateHasSpace({ x, y }, others)) return { x, y };
    }
  }
}

export function moveStateWithin(position, desired, others, [x, y, width, height]) {
  const target = point(
    clamp(desired.x, Math.max(-100000, x + 84), Math.min(100000, x + width - 58)),
    clamp(desired.y, Math.max(-100000, y + 97), Math.min(100000, y + height - 58)),
  );
  const { axis, distance } = frame(position, target);
  let travel = distance;
  // Stop at the first state on the pointer's path, including when a pointer event skips over it.
  for (const other of others) {
    const relative = delta(other, position);
    const along = dot(relative, axis);
    if (along <= 0) continue;
    const across = dot(relative, perpendicular(axis));
    if (Math.abs(across) >= minimumStateDistance) continue;
    const contact = along - Math.sqrt(minimumStateDistance ** 2 - across ** 2);
    travel = Math.min(travel, Math.max(0, contact - .01));
  }
  return travel < distance ? add(position, axis, travel) : target;
}

export function edgeGroups(model) {
  const slots = new Map((model.curves ?? []).map(({ from, symbol, curve }) => [JSON.stringify([from, symbol]), curve]));
  const states = new Map(model.states.map(state => [state.id, state]));
  const pairs = new Set(model.transitions.map(({ from, to }) => JSON.stringify([from, to])));
  const groups = new Map();
  for (const edge of model.transitions) {
    const { from, to, symbol } = edge;
    const a = states.get(from), b = states.get(to);
    if (!a || !b) continue;
    const saved = slots.get(JSON.stringify([from, symbol]));
    const manual = saved && limitCurve(a, b, saved);
    const key = JSON.stringify([from, to, manual ?? null]);
    if (!groups.has(key)) groups.set(key, { from, to, manual, edges: [] });
    groups.get(key).edges.push(edge);
  }
  return [...groups.values()].map(group => {
    const a = states.get(group.from), b = states.get(group.to);
    const distance = length(delta(b, a));
    const curve = group.manual ?? limitCurve(a, b, a === b ? defaultLoop
      : { offset: pairs.has(JSON.stringify([b.id, a.id])) ? 24 / Math.max(distance, 64) : 0 });
    return { ...group, curve, a, b, ...edgeGeometry(a, b, curve) };
  });
}

function frame(a, b) {
  const vector = delta(b, a);
  const distance = length(vector);
  const axis = distance ? point(vector.x / distance, vector.y / distance) : point(1, 0);
  return { distance, axis, normal: perpendicular(axis) };
}

export function edgeGeometry(a, b, curve) {
  curve = limitCurve(a, b, curve);
  const radius = stateRadius;
  if (a.id === b.id) {
    const axis = point(Math.cos(curve.angle), Math.sin(curve.angle));
    const side = perpendicular(axis);
    // The loop is a circle that intersects the state. Its outermost point is exactly curve.size away.
    const centreDistance = (curve.size + radius * .55) / 2;
    const arcRadius = curve.size - centreDistance;
    const rim = (r, sign) => {
      const along = (r ** 2 + centreDistance ** 2 - arcRadius ** 2) / (2 * centreDistance);
      return add(add(a, axis, along), side, sign * Math.sqrt(r ** 2 - along ** 2));
    };
    const start = rim(radius, 1), end = rim(radius + 1, -1);
    const centre = add(a, axis, centreDistance);
    const extent = [point(centre.x - arcRadius, centre.y - arcRadius), point(centre.x + arcRadius, centre.y + arcRadius)];
    const path = 'M' + coords(start) + ' A' + arcRadius + ',' + arcRadius + ' 0 1,0 ' + coords(end);
    return { path, label: add(a, axis, curve.size), start, end, extent };
  }

  const { distance, axis, normal } = frame(a, b);
  if (!curve.offset) {
    const start = add(a, axis, Math.min(radius, distance / 2)), end = add(b, axis, -Math.min(radius + 1, distance / 2));
    return { path: 'M' + coords(start) + ' L' + coords(end), label: add(a, axis, distance / 2), start, end, extent: [start, end] };
  }

  const height = 2 * curve.offset * distance;
  const at = t => add(add(a, axis, distance * t), normal, 2 * height * t * (1 - t));
  // Trim the centre-to-centre quadratic at the two circle boundaries.
  function trim(r) {
    let low = 0, high = .5;
    for (let index = 0; index < 19; index++) {
      const t = (low + high) / 2;
      if (Math.hypot(distance * t, 2 * height * t * (1 - t)) < r) low = t;
      else high = t;
    }
    return high;
  }
  const t0 = trim(radius), t1 = 1 - trim(radius + 1);
  const start = at(t0), end = at(t1);
  const tangent = add(point(axis.x * distance, axis.y * distance), normal, 2 * height * (1 - 2 * t0));
  const control = add(start, tangent, (t1 - t0) / 2);
  const extent = [start, end];
  for (const component of ['x', 'y']) {
    const curvature = 2 * height * normal[component];
    const t = (axis[component] * distance + curvature) / (2 * curvature);
    if (t > t0 && t < t1) extent.push(at(t));
  }
  return { path: 'M' + coords(start) + ' Q' + coords(control) + ' ' + coords(end), label: at(.5), start, end, extent };
}

export function dragCurve(group, movement) {
  if (group.a.id === group.b.id) {
    const vector = delta(add(group.label, movement), group.a);
    return limitCurve(group.a, group.b, { angle: Math.atan2(vector.y, vector.x), size: round(length(vector)) });
  }
  const { normal, distance } = frame(group.a, group.b);
  const scale = Math.max(distance, 32);
  const offset = group.curve.offset + dot(movement, normal) / scale;
  return limitCurve(group.a, group.b, { offset: Math.abs(offset * scale) < 6 ? 0 : round(offset) });
}
