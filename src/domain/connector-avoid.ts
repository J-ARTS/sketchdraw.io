import { anchorDirection, CONNECTOR_DETOUR_KEY, connectorRoutePoints, connectorRouting, ELBOW_STUB, hasConnectorDetour, simplifyElbowedRoute, smoothCurvePolyline } from './connectors';
import type { Endpoint, Point, SketchElement } from './types';

/**
 * Obstacle check for elbowed arrows: an arrow between two shapes must not run across any shape, including the two
 * it joins. A route that does is replaced by the shortest orthogonal route around the shapes.
 */

interface Rect { left: number; top: number; right: number; bottom: number }

/** Kinds that are drawn as a box an arrow must not cross. Containers and frames hold their children, so they are no obstacle. */
const OBSTACLE_KINDS: ReadonlySet<SketchElement['kind']> = new Set(['rectangle', 'ellipse', 'diamond', 'image', 'component', 'sticky-note', 'annotation', 'table', 'web-embed']);
/** Free space kept between an arrow and the shapes it passes. Smaller than ELBOW_STUB, so the first step out of a shape is always clear. */
const CLEARANCE = 12;
/** Inset of a shape's box for the crossing check, so an arrow that only touches a border at its end does not count. */
const TOUCH_TOLERANCE = 1;
/** Shapes further than this from the line between the ends are ignored; it keeps the search small on large pages. */
const SEARCH_MARGIN = 480;
const BEND_PENALTY = 48;
const MAX_OBSTACLES = 80;
/** How much longer a step far from the previous route counts. Keeps an arrow on the side it already took (no flicker when two ways are about equally long). */
const HINT_PENALTY = 0.5;
/** Distance from the previous route at which the full penalty applies. */
const HINT_RANGE = 150;
/** Tiny extra cost of steps down and to the right: an exact tie (symmetric shapes) always resolves the same way. */
const TIE_BREAK = 1e-4;

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x, dy = b.y - a.y, length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
function distanceToRoute(p: Point, route: readonly Point[]): number {
  let best = Infinity;
  for (let i = 0; i + 1 < route.length; i += 1) best = Math.min(best, distanceToSegment(p, route[i]!, route[i + 1]!));
  return best;
}

function boxOf(element: SketchElement): Rect | null {
  const angle = ((element.rotation % 360) + 360) % 360;
  if (angle === 0 || angle === 180) return { left: element.x, top: element.y, right: element.x + element.width, bottom: element.y + element.height };
  if (angle === 90 || angle === 270) {
    const cx = element.x + element.width / 2, cy = element.y + element.height / 2;
    return { left: cx - element.height / 2, top: cy - element.width / 2, right: cx + element.height / 2, bottom: cy + element.width / 2 };
  }
  return null; // A tilted shape has no exact box; the ends of an arrow lie inside it, so it cannot be checked.
}

/** Arrows with a fixed meaning (messages of a sequence diagram) keep exactly the route and ends they have. */
export const isFixedConnector = (connector: SketchElement): boolean => Object.keys(connector.metadata ?? {}).some((key) => key.startsWith('sequence:'));

function obstaclesOf(connector: SketchElement, elements: ReadonlyMap<string, SketchElement>): Rect[] {
  const boxes: Rect[] = [];
  for (const element of elements.values()) {
    if (!OBSTACLE_KINDS.has(element.kind) || element.pageId !== connector.pageId) continue;
    const box = boxOf(element);
    if (box && box.right > box.left && box.bottom > box.top) boxes.push(box);
  }
  return boxes;
}

const shrink = (box: Rect, by: number): Rect => ({ left: box.left + by, top: box.top + by, right: box.right - by, bottom: box.bottom - by });
const grow = (box: Rect, by: number): Rect => ({ left: box.left - by, top: box.top - by, right: box.right + by, bottom: box.bottom + by });

/** Whether the segment passes through the inside of the box (Liang-Barsky clip against the open box). */
function segmentEntersBox(a: Point, b: Point, box: Rect): boolean {
  if (box.right <= box.left || box.bottom <= box.top) return false;
  let t0 = 0, t1 = 1;
  const dx = b.x - a.x, dy = b.y - a.y;
  for (const [p, q] of [[-dx, a.x - box.left], [dx, box.right - a.x], [-dy, a.y - box.top], [dy, box.bottom - a.y]] as const) {
    if (p === 0) { if (q <= 0) return false; continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
  }
  return t1 - t0 > 1e-9;
}

/** Whether a route (world points) runs through the inside of any of the boxes. */
export function routeCrossesBoxes(route: readonly Point[], boxes: readonly Rect[]): boolean {
  const inner = boxes.map((box) => shrink(box, TOUCH_TOLERANCE));
  for (let index = 0; index + 1 < route.length; index += 1) {
    for (const box of inner) if (segmentEntersBox(route[index]!, route[index + 1]!, box)) return true;
  }
  return false;
}

const DIRECTIONS: readonly Point[] = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];

/** Binary min-heap on a numeric key. */
class Heap<T> {
  private items: Array<{ key: number; value: T }> = [];
  get size(): number { return this.items.length; }
  push(key: number, value: T): void {
    const items = this.items; items.push({ key, value });
    let i = items.length - 1;
    while (i > 0) { const parent = (i - 1) >> 1; if (items[parent]!.key <= items[i]!.key) break; [items[parent], items[i]] = [items[i]!, items[parent]!]; i = parent; }
  }
  pop(): { key: number; value: T } | undefined {
    const items = this.items; if (!items.length) return undefined;
    const top = items[0]!; const last = items.pop()!;
    if (items.length) {
      items[0] = last; let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < items.length && items[l]!.key < items[m]!.key) m = l;
        if (r < items.length && items[r]!.key < items[m]!.key) m = r;
        if (m === i) break; [items[m], items[i]] = [items[i]!, items[m]!]; i = m;
      }
    }
    return top;
  }
}

/**
 * Shortest orthogonal route from `start` to `end` that keeps clear of `boxes`, leaving `start` along `fromDirection`
 * and arriving at `end` against `toDirection`. Fewer bends win over a slightly shorter way, and a way near `previous`
 * (the route the arrow had) wins over an about equally long one on the other side. `null` when there is none.
 */
export function routeAroundBoxes(start: Point, end: Point, fromDirection: Point, toDirection: Point, boxes: readonly Rect[], previous: readonly Point[] = []): Point[] | null {
  const exit = { x: start.x + fromDirection.x * ELBOW_STUB, y: start.y + fromDirection.y * ELBOW_STUB };
  const entry = { x: end.x + toDirection.x * ELBOW_STUB, y: end.y + toDirection.y * ELBOW_STUB };
  const blocked = boxes.map((box) => grow(box, CLEARANCE));
  const inside = (p: Point) => blocked.some((box) => p.x > box.left && p.x < box.right && p.y > box.top && p.y < box.bottom);
  if (inside(exit) || inside(entry)) return null;

  const xs = new Set<number>([exit.x, entry.x]), ys = new Set<number>([exit.y, entry.y]);
  for (const box of blocked) { xs.add(box.left); xs.add(box.right); ys.add(box.top); ys.add(box.bottom); }
  const gx = [...xs].sort((a, b) => a - b), gy = [...ys].sort((a, b) => a - b);
  const w = gx.length, h = gy.length;
  const index = (ix: number, iy: number, dir: number) => (iy * w + ix) * 4 + dir;
  const ixOf = new Map(gx.map((x, i) => [x, i])), iyOf = new Map(gy.map((y, i) => [y, i]));
  const startIx = ixOf.get(exit.x)!, startIy = iyOf.get(exit.y)!, goalIx = ixOf.get(entry.x)!, goalIy = iyOf.get(entry.y)!;
  const startDir = DIRECTIONS.findIndex((d) => d.x === fromDirection.x && d.y === fromDirection.y);
  const goalDir = DIRECTIONS.findIndex((d) => d.x === -toDirection.x && d.y === -toDirection.y);
  if (startDir < 0 || goalDir < 0) return null;

  const clear = (ax: number, ay: number, bx: number, by: number) => !blocked.some((box) => segmentEntersBox({ x: ax, y: ay }, { x: bx, y: by }, box));
  const cost = new Float64Array(w * h * 4).fill(Infinity), from = new Int32Array(w * h * 4).fill(-1);
  const heap = new Heap<number>();
  const first = index(startIx, startIy, startDir);
  cost[first] = 0; heap.push(0, first);
  let found = -1, best = Infinity;
  while (heap.size) {
    const entry = heap.pop()!;
    const state = entry.value;
    const spent = cost[state]!;
    if (entry.key > spent) continue;
    const dir = state & 3, cell = state >> 2, ix = cell % w, iy = (cell - ix) / w;
    if (ix === goalIx && iy === goalIy) {
      const total = spent + (dir === goalDir ? 0 : BEND_PENALTY);
      if (total < best) { best = total; found = state; }
      continue;
    }
    if (spent >= best) continue;
    for (let next = 0; next < 4; next += 1) {
      if (next === (dir ^ 1)) continue; // no U-turn
      const d = DIRECTIONS[next]!, nx = ix + d.x, ny = iy + d.y;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      if (!clear(gx[ix]!, gy[iy]!, gx[nx]!, gy[ny]!)) continue;
      const length = Math.abs(gx[nx]! - gx[ix]!) + Math.abs(gy[ny]! - gy[iy]!);
      const away = previous.length > 1 ? Math.min(1, distanceToRoute({ x: (gx[ix]! + gx[nx]!) / 2, y: (gy[iy]! + gy[ny]!) / 2 }, previous) / HINT_RANGE) : 0;
      const step = length * (1 + HINT_PENALTY * away + (d.x > 0 || d.y > 0 ? TIE_BREAK : 0));
      const total = spent + step + (next === dir ? 0 : BEND_PENALTY);
      const target = index(nx, ny, next);
      if (total < cost[target]!) { cost[target] = total; from[target] = state; heap.push(total, target); }
    }
  }
  if (found < 0) return null;
  const path: Point[] = [];
  for (let state = found; state >= 0; state = from[state]!) { const cell = state >> 2, ix = cell % w; path.push({ x: gx[ix]!, y: gy[(cell - ix) / w]! }); }
  path.reverse();
  return simplifyElbowedRoute([start, ...path, end]);
}

/**
 * The route of an elbowed arrow after the check: the given route when it crosses no shape, otherwise a route around
 * the shapes. `route` is in the local space of `connector`; so is the result. `null` leaves the route as it is.
 */
export function avoidShapes(connector: SketchElement, route: readonly Point[], elements: ReadonlyMap<string, SketchElement>): Point[] | null {
  if (!connector.from || !connector.to || route.length < 2 || connector.rotation % 360 !== 0 || isFixedConnector(connector)) return null;
  const world = route.map((p) => ({ x: p.x + connector.x, y: p.y + connector.y }));
  const start = world[0]!, end = world.at(-1)!;
  const near = grow({ left: Math.min(start.x, end.x), top: Math.min(start.y, end.y), right: Math.max(start.x, end.x), bottom: Math.max(start.y, end.y) }, SEARCH_MARGIN);
  const boxes = obstaclesOf(connector, elements).filter((box) => box.right > near.left && box.left < near.right && box.bottom > near.top && box.top < near.bottom);
  if (boxes.length === 0 || boxes.length > MAX_OBSTACLES || !routeCrossesBoxes(world, boxes)) return null;
  const fromDirection = anchorDirection(connector.from.anchor, { x: 1, y: 0 });
  const toDirection = anchorDirection(connector.to.anchor, { x: -1, y: 0 });
  const around = routeAroundBoxes(start, end, fromDirection, toDirection, boxes, world);
  return around ? around.map((p) => ({ x: p.x - connector.x, y: p.y - connector.y })) : null;
}

/**
 * Shortest route from `start` to `end` made of straight pieces that keeps clear of `boxes` (a visibility graph over
 * the corners of the boxes). Like the right-angled route it leaves `start` and arrives at `end` along the border's
 * normal. `previous` makes it stay on the side it had. `null` when there is no way.
 */
export function straightDetour(start: Point, end: Point, fromDirection: Point, toDirection: Point, boxes: readonly Rect[], clearance: number, previous: readonly Point[] = []): Point[] | null {
  const stub = clearance + 2;
  const exit = { x: start.x + fromDirection.x * stub, y: start.y + fromDirection.y * stub };
  const entry = { x: end.x + toDirection.x * stub, y: end.y + toDirection.y * stub };
  const blocked = boxes.map((box) => grow(box, clearance));
  const inside = (p: Point) => blocked.some((box) => p.x > box.left && p.x < box.right && p.y > box.top && p.y < box.bottom);
  if (inside(exit) || inside(entry)) return null;
  const nodes: Point[] = [exit, entry];
  for (const box of blocked) for (const corner of [{ x: box.left, y: box.top }, { x: box.right, y: box.top }, { x: box.right, y: box.bottom }, { x: box.left, y: box.bottom }]) if (!inside(corner)) nodes.push(corner);
  const clear = (a: Point, b: Point) => !blocked.some((box) => segmentEntersBox(a, b, box));
  const cost = new Float64Array(nodes.length).fill(Infinity), from = new Int32Array(nodes.length).fill(-1), done = new Uint8Array(nodes.length);
  cost[0] = 0;
  for (;;) {
    let current = -1;
    for (let i = 0; i < nodes.length; i += 1) if (!done[i] && cost[i]! < Infinity && (current < 0 || cost[i]! < cost[current]!)) current = i;
    if (current < 0 || current === 1) break;
    done[current] = 1;
    const a = nodes[current]!;
    for (let next = 0; next < nodes.length; next += 1) {
      if (done[next]) continue;
      const b = nodes[next]!;
      if (!clear(a, b)) continue;
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      const away = previous.length > 1 ? Math.min(1, distanceToRoute({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, previous) / HINT_RANGE) : 0;
      const total = cost[current]! + length * (1 + HINT_PENALTY * away + (b.y > a.y || b.x > a.x ? TIE_BREAK : 0));
      if (total < cost[next]!) { cost[next] = total; from[next] = current; }
    }
  }
  if (!Number.isFinite(cost[1]!)) return null;
  const path: Point[] = [];
  for (let node = 1; node >= 0; node = from[node]!) { path.push(nodes[node]!); if (node === 0) break; }
  path.reverse();
  return dropStraightThrough([start, ...path, end]);
}

/** Removes points that lie on the line between their neighbours. */
function dropStraightThrough(points: readonly Point[]): Point[] {
  const kept: Point[] = [];
  for (const point of points) {
    kept.push(point);
    while (kept.length >= 3) {
      const a = kept.at(-3)!, b = kept.at(-2)!, c = kept.at(-1)!;
      const dx1 = b.x - a.x, dy1 = b.y - a.y, dx2 = c.x - b.x, dy2 = c.y - b.y;
      const cross = dx1 * dy2 - dy1 * dx2;
      const scale = Math.max(1, Math.hypot(dx1, dy1) * Math.hypot(dx2, dy2));
      if (Math.abs(cross) > 1e-6 * scale) break;
      kept.splice(kept.length - 2, 1);
    }
  }
  return kept;
}

/** The pieces of a line as a polyline for the crossing check: a curve is sampled. */
function drawnLine(route: readonly Point[], curved: boolean, detour: boolean): Point[] {
  if (!curved) return [...route];
  if (detour) return smoothCurvePolyline(route);
  if (route.length < 4) return [...route];
  const [a, b, c, d] = [route[0]!, route[1]!, route.at(-2)!, route.at(-1)!];
  return Array.from({ length: 49 }, (_, index) => {
    const t = index / 48, u = 1 - t;
    return { x: u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * d.x, y: u * u * u * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t * t * t * d.y };
  });
}

export interface LineRoute { points: Point[]; detour: boolean }

/**
 * The route of a straight or curved arrow between two shapes: the plain line while it crosses no shape, otherwise a
 * detour around them (marked by the connector's metadata; a curve then runs smoothly through the waypoints). The points
 * are in the local space of `connector`, whose ends are already on the shapes. `null` leaves the arrow as it is.
 */
export function lineRoute(connector: SketchElement, elements: ReadonlyMap<string, SketchElement>): LineRoute | null {
  const routing = connectorRouting(connector);
  if (routing === 'elbowed' || !connector.from || !connector.to || connector.rotation % 360 !== 0 || !connector.points || connector.points.length < 2 || isFixedConnector(connector)) return null;
  const curved = routing === 'curved';
  const flagged = hasConnectorDetour(connector);
  const withoutDetour = flagged ? { ...connector, metadata: Object.fromEntries(Object.entries(connector.metadata ?? {}).filter(([key]) => key !== CONNECTOR_DETOUR_KEY)) } : connector;
  const ends = [connector.points[0]!, connector.points.at(-1)!];
  // The plain line: a user's own curve stays, a former detour goes back to the automatic line.
  const plain = connectorRoutePoints(flagged ? { ...withoutDetour, points: ends } : connector);
  const world = (route: readonly Point[]) => route.map((p) => ({ x: p.x + connector.x, y: p.y + connector.y }));
  const local = (route: readonly Point[]) => route.map((p) => ({ x: p.x - connector.x, y: p.y - connector.y }));
  const start = world(ends)[0]!, end = world(ends)[1]!;
  const near = grow({ left: Math.min(start.x, end.x), top: Math.min(start.y, end.y), right: Math.max(start.x, end.x), bottom: Math.max(start.y, end.y) }, SEARCH_MARGIN);
  const boxes = obstaclesOf(connector, elements).filter((box) => box.right > near.left && box.left < near.right && box.bottom > near.top && box.top < near.bottom);
  const keep = (): LineRoute | null => (flagged ? { points: plain, detour: false } : null);
  if (boxes.length === 0 || boxes.length > MAX_OBSTACLES || !routeCrossesBoxes(drawnLine(world(plain), curved, false), boxes)) return keep();
  const fromDirection = anchorDirection(connector.from.anchor, { x: 1, y: 0 });
  const toDirection = anchorDirection(connector.to.anchor, { x: -1, y: 0 });
  const previous = flagged ? world(connector.points) : [];
  for (const clearance of curved ? [CLEARANCE, 28, 48] : [CLEARANCE]) {
    const way = straightDetour(start, end, fromDirection, toDirection, boxes, clearance, previous);
    if (!way || way.length < 3) continue;
    if (curved && routeCrossesBoxes(smoothCurvePolyline(way), boxes)) continue;
    return { points: local(way), detour: true };
  }
  return null;
}

/** The metadata of `connector` with the detour mark set or removed. */
export function withDetourMark(metadata: Readonly<Record<string, string>> | undefined, detour: boolean): Record<string, string> | undefined {
  const rest = Object.fromEntries(Object.entries(metadata ?? {}).filter(([key]) => key !== CONNECTOR_DETOUR_KEY));
  if (detour) rest[CONNECTOR_DETOUR_KEY] = '1';
  return Object.keys(rest).length ? rest : undefined;
}

const SIDE_ANCHORS: readonly Point[] = [{ x: 0.5, y: 0 }, { x: 1, y: 0.5 }, { x: 0.5, y: 1 }, { x: 0, y: 0.5 }];
/** What it costs to dock at another side than the arrow has now; a tie keeps the side (the arrow does not jump back and forth). */
const SIDE_CHANGE_COST = 60;
const BEND_COST = 40;

const anchorPoint = (element: SketchElement, anchor: Point): Point => ({ x: element.x + anchor.x * element.width, y: element.y + anchor.y * element.height });
const sameAnchor = (a: Point, b: Point): boolean => Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6;
const lineLength = (line: readonly Point[]): number => line.reduce((sum, p, i) => (i === 0 ? 0 : sum + Math.hypot(p.x - line[i - 1]!.x, p.y - line[i - 1]!.y)), 0);

/**
 * Like Excalidraw: an arrow that would have to run across a shape (or around it) docks at another side instead, when
 * a plain route between two other sides is free. The cheapest free route wins: short, few bends, few changed sides.
 * `null` keeps the ends as they are (the route is free already, or no pair of sides gives a free route).
 */
export function reanchoredEnds(connector: SketchElement, elements: ReadonlyMap<string, SketchElement>): { from: Endpoint; to: Endpoint } | null {
  if (!connector.from || !connector.to || connector.rotation % 360 !== 0 || isFixedConnector(connector) || connector.from.elementId === connector.to.elementId) return null;
  const fromElement = elements.get(connector.from.elementId), toElement = elements.get(connector.to.elementId);
  if (!fromElement || !toElement || fromElement.rotation % 360 !== 0 || toElement.rotation % 360 !== 0) return null;
  const routing = connectorRouting(connector);
  const curved = routing === 'curved';
  const plainMetadata = withDetourMark(connector.metadata, false);
  const evaluate = (fromAnchor: Point, toAnchor: Point, stored: boolean): Point[] => {
    const start = anchorPoint(fromElement, fromAnchor), end = anchorPoint(toElement, toAnchor);
    // The route the arrow has: the stored bends of a right-angled arrow stay; the other kinds draw their plain line.
    const inner = stored && routing === 'elbowed' && connector.points && connector.points.length > 2
      ? connector.points.slice(1, -1).map((p) => ({ x: p.x + connector.x, y: p.y + connector.y })) : [];
    const route = connectorRoutePoints({
      connectorRouting: routing, points: [start, ...inner, end], metadata: plainMetadata,
      from: { elementId: connector.from!.elementId, anchor: fromAnchor }, to: { elementId: connector.to!.elementId, anchor: toAnchor },
    });
    return drawnLine(route, curved, false);
  };
  const start = anchorPoint(fromElement, connector.from.anchor), end = anchorPoint(toElement, connector.to.anchor);
  const near = grow({ left: Math.min(start.x, end.x), top: Math.min(start.y, end.y), right: Math.max(start.x, end.x), bottom: Math.max(start.y, end.y) }, SEARCH_MARGIN);
  const boxes = obstaclesOf(connector, elements).filter((box) => box.right > near.left && box.left < near.right && box.bottom > near.top && box.top < near.bottom);
  if (boxes.length === 0 || boxes.length > MAX_OBSTACLES) return null;
  if (!routeCrossesBoxes(evaluate(connector.from.anchor, connector.to.anchor, true), boxes)) return null;
  let best: { from: Point; to: Point; cost: number } | null = null;
  for (const fromAnchor of SIDE_ANCHORS) for (const toAnchor of SIDE_ANCHORS) {
    const line = evaluate(fromAnchor, toAnchor, false);
    if (routeCrossesBoxes(line, boxes)) continue;
    const bends = routing === 'elbowed' ? Math.max(0, connectorRoutePoints({ connectorRouting: routing, points: [anchorPoint(fromElement, fromAnchor), anchorPoint(toElement, toAnchor)], from: { elementId: connector.from.elementId, anchor: fromAnchor }, to: { elementId: connector.to.elementId, anchor: toAnchor } }).length - 2) : 0;
    const cost = lineLength(line) + bends * BEND_COST + (sameAnchor(fromAnchor, connector.from.anchor) ? 0 : SIDE_CHANGE_COST) + (sameAnchor(toAnchor, connector.to.anchor) ? 0 : SIDE_CHANGE_COST);
    if (!best || cost < best.cost - 1e-6) best = { from: fromAnchor, to: toAnchor, cost };
  }
  if (!best) return null;
  return { from: { elementId: connector.from.elementId, anchor: { ...best.from } }, to: { elementId: connector.to.elementId, anchor: { ...best.to } } };
}
