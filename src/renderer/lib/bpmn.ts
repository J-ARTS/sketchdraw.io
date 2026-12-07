import { createElement, type DocumentCommand, type ElementPatch, type SketchDocument, type SketchElement } from '@/domain';
import { DEFAULT_STYLE } from './constants';

/**
 * BPMN on top of ordinary elements (#196). Pools and lanes are containers, events are ellipses, activities are
 * rectangles; what makes them BPMN is recorded in their metadata, and the renderer draws the title strip, the
 * double border and the symbols from it. Nothing here changes the domain model.
 */
export const BPMN_ROLE_KEY = 'bpmn:role';
export const BPMN_EVENT_KEY = 'bpmn:event';
export const BPMN_ICON_KEY = 'bpmn:icon';
export const BPMN_ICON_STYLE_KEY = 'bpmn:icon-style';
export const BPMN_MARKER_KEY = 'bpmn:marker';

export type SwimlaneRole = 'pool' | 'lane';
export type BpmnEvent = 'start' | 'intermediate' | 'end';
export type BpmnMarker = 'subprocess' | 'loop' | 'parallel' | 'sequential';

/** Width of the vertical title strip of a pool or lane, and the least height a lane keeps. */
export const SWIMLANE = Object.freeze({ strip: 32, minLane: 60, newLane: 140 });

export interface BpmnIconPath { d: string; fill?: boolean; contrast?: boolean }
/** Symbols in a 24 × 24 box. `fill` paths are filled with the line colour, `contrast` paths drawn in the shape's fill on top. */
export const BPMN_ICONS: Readonly<Record<string, readonly BpmnIconPath[]>> = Object.freeze({
  message: [{ d: 'M4 7h16v10H4z' }, { d: 'M4 7l8 6 8-6' }],
  'message-solid': [{ d: 'M4 7h16v10H4z', fill: true }, { d: 'M4 7l8 6 8-6', contrast: true }],
  timer: [{ d: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z' }, { d: 'M12 7.5V12l3 2' }],
  conditional: [{ d: 'M7 4.5h10v15H7z' }, { d: 'M9.5 8.5h5' }, { d: 'M9.5 12h5' }, { d: 'M9.5 15.5h5' }],
  signal: [{ d: 'M12 5l7.5 13h-15z' }],
  'signal-solid': [{ d: 'M12 5l7.5 13h-15z', fill: true }],
  error: [{ d: 'M6 18l3.5-10 4.5 5 4-8-3.5 11-4.5-5z' }],
  'error-solid': [{ d: 'M6 18l3.5-10 4.5 5 4-8-3.5 11-4.5-5z', fill: true }],
  escalation: [{ d: 'M12 4.5l5.5 14-5.5-5.5-5.5 5.5z' }],
  'escalation-solid': [{ d: 'M12 4.5l5.5 14-5.5-5.5-5.5 5.5z', fill: true }],
  link: [{ d: 'M5 9.5h8V6l6 6-6 6v-3.5H5z' }],
  'link-solid': [{ d: 'M5 9.5h8V6l6 6-6 6v-3.5H5z', fill: true }],
  cancel: [{ d: 'M7 7l10 10' }, { d: 'M17 7L7 17' }],
  terminate: [{ d: 'M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z', fill: true }],
  user: [{ d: 'M12 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z' }, { d: 'M5 20c0-4 3-6 7-6s7 2 7 6' }],
  service: [{ d: 'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z' }, { d: 'M12 3.5v3' }, { d: 'M12 17.5v3' }, { d: 'M3.5 12h3' }, { d: 'M17.5 12h3' }, { d: 'M6 6l2.1 2.1' }, { d: 'M15.9 15.9L18 18' }, { d: 'M18 6l-2.1 2.1' }, { d: 'M8.1 15.9L6 18' }],
  script: [{ d: 'M8 4.5h10c-2.5 2.5 2.5 5 0 7.5s2.5 5 0 7.5H8c2.5-2.5-2.5-5 0-7.5s-2.5-5 0-7.5z' }, { d: 'M10 8.5h5' }, { d: 'M10 12h5' }, { d: 'M10 15.5h5' }],
  manual: [{ d: 'M5 13V9.5c0-1 1.5-1 1.5 0V8c0-1 1.5-1 1.5 0v-.8c0-1 1.5-1 1.5 0V8c0-1 1.5-1 1.5 0v5l2-2c.8-.8 2 .3 1.3 1.2L13 17c-1 1.5-2.5 2.5-4.5 2.5C6.5 19.5 5 18 5 16z' }],
  rule: [{ d: 'M4.5 6h15v12h-15z' }, { d: 'M4.5 10h15' }, { d: 'M10 10v8' }],
});
/** Markers at the bottom of an activity, in a 16 × 16 box. */
export const BPMN_MARKERS: Readonly<Record<BpmnMarker, readonly string[]>> = Object.freeze({
  subprocess: ['M2 2h12v12H2z', 'M8 5v6', 'M5 8h6'],
  loop: ['M12.5 8a4.5 4.5 0 1 1-1.7-3.5', 'M11.5 1.5v3.5H8'],
  parallel: ['M4 3v10', 'M8 3v10', 'M12 3v10'],
  sequential: ['M3 4h10', 'M3 8h10', 'M3 12h10'],
});

export interface BpmnDecoration {
  role: SwimlaneRole | null;
  event: BpmnEvent | null;
  icon: readonly BpmnIconPath[] | null;
  marker: readonly string[] | null;
}
/** What the renderer adds to an element, or null for elements without BPMN marks. */
export function bpmnDecoration(element: Pick<SketchElement, 'kind' | 'metadata'>): BpmnDecoration | null {
  const metadata = element.metadata;
  if (!metadata) return null;
  const role = element.kind === 'container' && (metadata[BPMN_ROLE_KEY] === 'pool' || metadata[BPMN_ROLE_KEY] === 'lane') ? metadata[BPMN_ROLE_KEY] as SwimlaneRole : null;
  const event = element.kind === 'ellipse' && ['start', 'intermediate', 'end'].includes(metadata[BPMN_EVENT_KEY] ?? '') ? metadata[BPMN_EVENT_KEY] as BpmnEvent : null;
  const name = metadata[BPMN_ICON_KEY];
  const icon = name ? BPMN_ICONS[metadata[BPMN_ICON_STYLE_KEY] === 'solid' && BPMN_ICONS[`${name}-solid`] ? `${name}-solid` : name] ?? null : null;
  const marker = element.kind === 'rectangle' ? BPMN_MARKERS[metadata[BPMN_MARKER_KEY] as BpmnMarker] ?? null : null;
  return role || event || icon || marker ? { role, event, icon, marker } : null;
}
export function swimlaneRole(element: Pick<SketchElement, 'kind' | 'metadata'> | undefined): SwimlaneRole | null {
  return element ? bpmnDecoration(element)?.role ?? null : null;
}

const INK = DEFAULT_STYLE.stroke;
const swimlaneStyle = () => ({ ...DEFAULT_STYLE, stroke: INK, strokeDash: 'solid' as const, strokeWidth: 1.5, fontSize: 14 });
export function createPool(id: string, box: { x: number; y: number; width: number; height: number }, name: string): SketchElement {
  return createElement('container', { id, ...box, text: name, label: name, metadata: { [BPMN_ROLE_KEY]: 'pool' }, style: swimlaneStyle() });
}
export function createLane(id: string, pool: Pick<SketchElement, 'id' | 'x' | 'width'>, y: number, height: number, name: string): SketchElement {
  return createElement('container', { id, parentId: pool.id, x: pool.x + SWIMLANE.strip, y, width: Math.max(SWIMLANE.strip * 2, pool.width - SWIMLANE.strip), height, text: name, label: name, metadata: { [BPMN_ROLE_KEY]: 'lane' }, style: swimlaneStyle() });
}

/** The lanes of a pool, top to bottom. */
export function lanesOf(document: SketchDocument, poolId: string): SketchElement[] {
  return document.elements.filter((element) => element.parentId === poolId && swimlaneRole(element) === 'lane').sort((a, b) => a.y - b.y);
}
/** The pool a pool or lane belongs to. */
export function poolOf(document: SketchDocument, element: SketchElement | undefined): SketchElement | null {
  const role = swimlaneRole(element);
  if (role === 'pool') return element!;
  const parent = role === 'lane' ? document.elements.find((candidate) => candidate.id === element!.parentId) : undefined;
  return swimlaneRole(parent) === 'pool' ? parent! : null;
}

type Box = { x: number; y: number; width: number; height: number };
type Change = { id: string; patch: ElementPatch };
const boxOf = (element: SketchElement, patch: ElementPatch = {}): Box => ({ x: patch.x ?? element.x, y: patch.y ?? element.y, width: patch.width ?? element.width, height: patch.height ?? element.height });

/**
 * What stands in a lane without being its child (#321): a shape that was drawn there instead of being dropped
 * there. It has no parent, or the pool as its parent, and its middle lies in the lane. A connector that is
 * attached at both ends is left out, it follows its shapes.
 */
export function looseLaneContent(document: SketchDocument, lane: SketchElement): SketchElement[] {
  if (swimlaneRole(lane) !== 'lane') return [];
  return document.elements.filter((element) => element.id !== lane.id && element.pageId === lane.pageId
    && (!element.parentId || element.parentId === lane.parentId) && !swimlaneRole(element) && element.kind !== 'frame'
    && !(element.kind === 'connector' && element.from && element.to)
    && element.x + element.width / 2 >= lane.x && element.x + element.width / 2 <= lane.x + lane.width
    && element.y + element.height / 2 >= lane.y && element.y + element.height / 2 < lane.y + lane.height);
}

/** Everything inside the given containers moves down with them, and so does what stands loose in a lane. */
function shiftDescendants(document: SketchDocument, shifts: ReadonlyMap<string, number>, changes: Change[]): void {
  const pending = new Map(shifts);
  const byId = new Map(document.elements.map((element) => [element.id, element]));
  for (const [id, dy] of shifts) {
    const lane = byId.get(id);
    if (!lane || !dy) continue;
    for (const element of looseLaneContent(document, lane)) {
      if (pending.has(element.id)) continue;
      changes.push({ id: element.id, patch: { y: element.y + dy } });
      pending.set(element.id, dy);
    }
  }
  const moved = new Set(pending.keys());
  for (let depth = 0; depth < 16 && pending.size; depth += 1) {
    const next = new Map<string, number>();
    for (const element of document.elements) {
      const dy = element.parentId ? pending.get(element.parentId) : undefined;
      if (!dy || moved.has(element.id)) continue;
      changes.push({ id: element.id, patch: { y: element.y + dy } });
      next.set(element.id, dy);
      moved.add(element.id);
    }
    pending.clear();
    for (const [id, dy] of next) pending.set(id, dy);
  }
}

/**
 * Completes the resize of a pool or of one of its lanes, so that the lanes keep filling the pool: same width,
 * stacked without gaps. Other commands, and pools without lanes, come back unchanged.
 */
export function withSwimlaneLayout(document: SketchDocument, command: DocumentCommand): DocumentCommand {
  if (command.type !== 'update' || command.changes.length !== 1) return command;
  const change = command.changes[0]!;
  const element = document.elements.find((candidate) => candidate.id === change.id);
  const role = swimlaneRole(element);
  const pool = poolOf(document, element);
  if (!element || !role || !pool) return command;
  const lanes = lanesOf(document, pool.id);
  if (!lanes.length) return command;
  const changes: Change[] = [];
  const shifts = new Map<string, number>();
  const place = (lane: SketchElement, box: Box): void => {
    if (box.y !== lane.y) shifts.set(lane.id, box.y - lane.y);
    changes.push({ id: lane.id, patch: box });
  };

  if (role === 'pool') {
    const target = boxOf(pool, change.patch);
    const x = target.x + SWIMLANE.strip;
    const width = Math.max(SWIMLANE.strip * 2, target.width - SWIMLANE.strip);
    // Lanes keep their place; the first one starts with the pool and the last one ends with it.
    const tops = lanes.map((lane) => lane.y);
    tops[0] = target.y;
    for (let index = 1; index < tops.length; index += 1) tops[index] = Math.max(tops[index]!, tops[index - 1]! + SWIMLANE.minLane);
    const bottom = Math.max(target.y + target.height, tops.at(-1)! + SWIMLANE.minLane);
    lanes.forEach((lane, index) => place(lane, { x, y: tops[index]!, width, height: (tops[index + 1] ?? bottom) - tops[index]! }));
    changes.unshift({ id: pool.id, patch: { ...change.patch, x: target.x, y: target.y, width: width + SWIMLANE.strip, height: bottom - target.y } });
  } else {
    const index = lanes.findIndex((lane) => lane.id === element.id);
    const target = boxOf(element, change.patch);
    const width = Math.max(SWIMLANE.strip * 2, target.width);
    const height = Math.max(SWIMLANE.minLane, target.height);
    // The lane above gives or takes the space at the dragged top edge; the lanes below follow the bottom edge.
    const previous = lanes[index - 1];
    const top = previous ? Math.max(previous.y + SWIMLANE.minLane, target.y) : target.y;
    let cursor = top + (previous ? Math.max(SWIMLANE.minLane, target.y + target.height - top) : height);
    lanes.forEach((lane, position) => {
      if (position < index - 1) place(lane, { x: target.x, y: lane.y, width, height: lane.height });
      else if (position === index - 1) place(lane, { x: target.x, y: lane.y, width, height: top - lane.y });
      else if (position === index) changes.push({ id: lane.id, patch: { ...change.patch, x: target.x, y: top, width, height: cursor - top } });
      else { place(lane, { x: target.x, y: cursor, width, height: lane.height }); cursor += lane.height; }
    });
    const poolTop = index === 0 ? top : pool.y;
    changes.unshift({ id: pool.id, patch: { x: target.x - SWIMLANE.strip, y: poolTop, width: width + SWIMLANE.strip, height: cursor - poolTop } });
  }
  shiftDescendants(document, shifts, changes);
  return { type: 'update', changes };
}

export interface SwimlanePlan { command: DocumentCommand; selection: string[] }
/**
 * A new lane at the bottom of the pool of the selection; the pool grows by it. A pool without lanes gets its
 * first lane over its whole area, and what was directly in the pool moves into that lane.
 */
export function planAddLane(document: SketchDocument, selected: SketchElement | undefined, createId: (prefix: string) => string, name: (index: number) => string): SwimlanePlan | null {
  const pool = poolOf(document, selected);
  if (!pool) return null;
  const lanes = lanesOf(document, pool.id);
  const id = createId('container');
  if (!lanes.length) {
    const lane = createLane(id, pool, pool.y, pool.height, name(1));
    const inside = document.elements.filter((element) => element.parentId === pool.id);
    const commands: DocumentCommand[] = [{ type: 'add', elements: [lane] }];
    if (inside.length) commands.push({ type: 'update', changes: inside.map((element) => ({ id: element.id, patch: { parentId: id } })) });
    return { command: commands.length === 1 ? commands[0]! : { type: 'batch', commands }, selection: [id] };
  }
  const last = lanes.at(-1)!;
  const height = Math.max(SWIMLANE.minLane, Math.min(last.height, SWIMLANE.newLane * 2));
  const bottom = last.y + last.height;
  const lane = createLane(id, pool, bottom, height, name(lanes.length + 1));
  return {
    command: { type: 'batch', commands: [{ type: 'update', changes: [{ id: pool.id, patch: { height: bottom + height - pool.y } }] }, { type: 'add', elements: [lane] }] },
    selection: [id],
  };
}

// ── Lanes as parts of a pool that can be taken out, put in and put in another order (#321) ──────────────

/** The pool whose area holds the point; the topmost one when pools overlap. */
export function poolAt(elements: readonly SketchElement[], point: { x: number; y: number }): SketchElement | null {
  return [...elements].reverse().find((element) => swimlaneRole(element) === 'pool'
    && point.x >= element.x && point.x <= element.x + element.width && point.y >= element.y && point.y <= element.y + element.height) ?? null;
}
/** The boundary between lanes that is nearest to a height: 0 is above the first lane, the number of lanes below the last. */
export function laneSlotAt(document: SketchDocument, poolId: string, y: number): number {
  return lanesOf(document, poolId).filter((lane) => lane.y + lane.height / 2 < y).length;
}

/** The lanes among elements that are about to be added, when they are all that is added at the top level; else null. */
export function lanesToAdd(elements: readonly SketchElement[]): SketchElement[] | null {
  const ids = new Set(elements.map((element) => element.id));
  const roots = elements.filter((element) => element.kind !== 'connector' && !(element.parentId && ids.has(element.parentId)));
  return roots.length && roots.every((element) => swimlaneRole(element) === 'lane') ? [...roots].sort((a, b) => a.y - b.y) : null;
}
/** Which of the added lanes an added element is in; a connector goes with the element it starts or ends at. */
function laneOfAdded(elements: readonly SketchElement[], roots: readonly SketchElement[]): Map<string, SketchElement> {
  const byId = new Map(elements.map((element) => [element.id, element]));
  const rootIds = new Set(roots.map((root) => root.id));
  const owner = new Map<string, SketchElement>();
  const find = (element: SketchElement | undefined): SketchElement | undefined => {
    for (let current = element, depth = 0; current && depth < 32; current = current.parentId ? byId.get(current.parentId) : undefined, depth += 1) if (rootIds.has(current.id)) return current;
    return undefined;
  };
  for (const element of elements) {
    const lane = find(element) ?? find(byId.get(element.from?.elementId ?? '')) ?? find(byId.get(element.to?.elementId ?? '')) ?? roots[0];
    if (lane) owner.set(element.id, lane);
  }
  return owner;
}
/** Moves the added lanes, each with what is in it, to the given places. The elements are changed in place. */
function placeAdded(elements: SketchElement[], roots: readonly SketchElement[], boxes: ReadonlyMap<string, Box>, parentId: string): void {
  const owner = laneOfAdded(elements, roots);
  const offsets = new Map(roots.map((root) => [root.id, { dx: boxes.get(root.id)!.x - root.x, dy: boxes.get(root.id)!.y - root.y }]));
  for (const element of elements) {
    const offset = offsets.get(owner.get(element.id)?.id ?? '');
    if (!offset) continue;
    element.x += offset.dx; element.y += offset.dy;
  }
  for (const root of roots) { const box = boxes.get(root.id)!; root.width = box.width; root.height = box.height; root.parentId = parentId; }
}

export interface LaneInsertPlan { update: DocumentCommand | null; elements: SketchElement[]; selection: string[] }
/**
 * Puts lanes that are about to be added into a pool, at one of the boundaries between its lanes. The lanes below
 * move down with what is in them and the pool grows by the height of the new lanes; no lane changes its size.
 * `elements` are the new elements (lanes and what is in them); they are changed in place and come back to be added.
 */
export function planInsertLanes(document: SketchDocument, pool: SketchElement, elements: SketchElement[], slot: number): LaneInsertPlan | null {
  const roots = lanesToAdd(elements);
  if (!roots || swimlaneRole(pool) !== 'pool') return null;
  const lanes = lanesOf(document, pool.id);
  const index = Math.max(0, Math.min(lanes.length, Math.round(slot)));
  const x = pool.x + SWIMLANE.strip;
  const width = Math.max(SWIMLANE.strip * 2, pool.width - SWIMLANE.strip);
  const top = index < lanes.length ? lanes[index]!.y : lanes.length ? lanes.at(-1)!.y + lanes.at(-1)!.height : pool.y;
  let total = roots.reduce((sum, root) => sum + root.height, 0);
  const boxes = new Map<string, Box>();
  let cursor = top;
  roots.forEach((root, position) => {
    // The first lanes of a pool that had none take its whole area.
    const height = !lanes.length && position === roots.length - 1 ? Math.max(root.height, pool.y + pool.height - cursor) : root.height;
    boxes.set(root.id, { x, y: cursor, width, height });
    cursor += height;
  });
  total = cursor - top;
  placeAdded(elements, roots, boxes, pool.id);
  const changes: Change[] = [];
  const shifts = new Map<string, number>();
  for (const lane of lanes.slice(index)) { shifts.set(lane.id, total); changes.push({ id: lane.id, patch: { y: lane.y + total } }); }
  shiftDescendants(document, shifts, changes);
  const height = lanes.length ? pool.height + total : Math.max(pool.height, total);
  if (height !== pool.height) changes.unshift({ id: pool.id, patch: { height } });
  return { update: changes.length ? { type: 'update', changes } : null, elements, selection: roots.map((root) => root.id) };
}
/**
 * Lanes that are added where no pool is get a pool of their own: stacked without gaps, with the title strip at
 * their left. The pool comes first in what is added, so it is drawn below its lanes.
 */
export function wrapLanesInPool(elements: SketchElement[], poolId: string, name: string): { elements: SketchElement[]; selection: string[] } | null {
  const roots = lanesToAdd(elements);
  if (!roots) return null;
  const first = roots[0]!;
  const width = Math.max(...roots.map((root) => root.width));
  const boxes = new Map<string, Box>();
  let cursor = first.y;
  for (const root of roots) { boxes.set(root.id, { x: first.x, y: cursor, width, height: root.height }); cursor += root.height; }
  const pool = { ...createPool(poolId, { x: first.x - SWIMLANE.strip, y: first.y, width: width + SWIMLANE.strip, height: cursor - first.y }, name), pageId: first.pageId, style: { ...first.style } };
  placeAdded(elements, roots, boxes, poolId);
  return { elements: [pool, ...elements], selection: roots.map((root) => root.id) };
}

/**
 * Deleting lanes closes the gap they leave: the lanes below move up with what is in them and the pool gets
 * shorter by the height of the deleted lanes; no lane changes its size. Returns the changes that go with the
 * deletion, or null when no lane of a remaining pool is among the deleted elements. The last lanes of a pool
 * leave the pool as it is. What stands loose in a deleted lane goes with it (`alsoDelete`).
 */
export function laneRemovalChanges(document: SketchDocument, ids: readonly string[]): { update: DocumentCommand; alsoDelete: string[] } | null {
  const removed = new Set(ids);
  const changes: Change[] = [];
  const alsoDelete: string[] = [];
  const shifts = new Map<string, number>();
  for (const pool of document.elements) {
    if (swimlaneRole(pool) !== 'pool' || removed.has(pool.id)) continue;
    const lanes = lanesOf(document, pool.id);
    const gone = lanes.filter((lane) => removed.has(lane.id));
    if (!gone.length || gone.length === lanes.length) continue;
    for (const lane of gone) for (const element of looseLaneContent(document, lane)) if (!removed.has(element.id)) alsoDelete.push(element.id);
    let up = 0;
    for (const lane of lanes) {
      if (removed.has(lane.id)) { up += lane.height; continue; }
      if (!up) continue;
      shifts.set(lane.id, -up);
      changes.push({ id: lane.id, patch: { y: lane.y - up } });
    }
    // A pool that loses its first lane keeps its top edge: the remaining lanes move up to it.
    changes.push({ id: pool.id, patch: { height: pool.height - up } });
  }
  if (!changes.length) return null;
  // Only what stays moves: nothing inside a deleted lane is touched.
  const moved: Change[] = [];
  shiftDescendants(document, shifts, moved);
  const deleted = new Set([...removed, ...alsoDelete]);
  for (let pass = 0; pass < 32; pass += 1) for (const element of document.elements) if (element.parentId && deleted.has(element.parentId)) deleted.add(element.id);
  return { update: { type: 'update', changes: [...changes, ...moved.filter((change) => !deleted.has(change.id))] }, alsoDelete: [...new Set(alsoDelete)] };
}

export interface LaneMovePlan {
  /** What the canvas shows while the lane is dragged: the lane under the pointer, the others in their new places. */
  preview: DocumentCommand;
  /** What is kept when the lane is let go: all lanes stacked in the new order; null while the order is the old one. */
  command: DocumentCommand | null;
}
/** The lanes of the pool stacked in the given order from the pool's top edge, each with what is in it. */
function stackLanes(document: SketchDocument, pool: SketchElement, order: readonly SketchElement[], floating?: { id: string; y: number }): DocumentCommand {
  const changes: Change[] = [];
  const shifts = new Map<string, number>();
  let cursor = pool.y;
  for (const lane of order) {
    const y = floating?.id === lane.id ? floating.y : cursor;
    cursor += lane.height;
    if (y === lane.y) continue;
    shifts.set(lane.id, y - lane.y);
    changes.push({ id: lane.id, patch: { y } });
  }
  shiftDescendants(document, shifts, changes);
  return { type: 'update', changes };
}
/**
 * A lane is dragged up or down by `dy`: the lanes it passes move the other way and it takes the place they leave;
 * everything in a lane goes with its lane. Sizes do not change.
 */
export function planDragLane(document: SketchDocument, laneId: string, dy: number): LaneMovePlan | null {
  const lane = document.elements.find((element) => element.id === laneId);
  const pool = poolOf(document, lane);
  if (!lane || !pool || swimlaneRole(lane) !== 'lane') return null;
  const lanes = lanesOf(document, pool.id);
  if (lanes.length < 2) return null;
  const bottom = lanes.at(-1)!.y + lanes.at(-1)!.height;
  const y = Math.max(pool.y, Math.min(bottom - lane.height, lane.y + dy));
  const from = lanes.findIndex((entry) => entry.id === lane.id);
  // A lane is passed once the leading edge of the dragged lane has crossed its middle.
  const passedBelow = lanes.slice(from + 1).filter((other) => y + lane.height > other.y + other.height / 2).length;
  const passedAbove = lanes.slice(0, from).filter((other) => y < other.y + other.height / 2).length;
  const others = lanes.filter((other) => other.id !== lane.id);
  const index = from + (y >= lane.y ? passedBelow : -passedAbove);
  const order = [...others.slice(0, index), lane, ...others.slice(index)];
  const reordered = order.some((entry, position) => entry.id !== lanes[position]!.id);
  return { preview: stackLanes(document, pool, order, { id: lane.id, y }), command: reordered ? stackLanes(document, pool, order) : null };
}
/** The lane changes places with the lane above (-1) or below (1): the keyboard way of dragging it. */
export function planShiftLane(document: SketchDocument, laneId: string, direction: -1 | 1): DocumentCommand | null {
  const lane = document.elements.find((element) => element.id === laneId);
  const pool = poolOf(document, lane);
  if (!lane || !pool || swimlaneRole(lane) !== 'lane') return null;
  const lanes = lanesOf(document, pool.id);
  const index = lanes.findIndex((entry) => entry.id === lane.id);
  const target = index + direction;
  if (target < 0 || target >= lanes.length) return null;
  const order = [...lanes];
  order.splice(index, 1);
  order.splice(target, 0, lane);
  return stackLanes(document, pool, order);
}
