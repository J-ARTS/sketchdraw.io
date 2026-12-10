import { describe, expect, it } from 'vitest';
import { applyCommand, connectorPolyline, createDocument, createElement, type Point, type SketchDocument, type SketchElement } from '@/domain';
import { routeAroundBoxes } from '@/domain/connector-avoid';

// An arrow between two shapes never runs across a shape, neither one of the two it joins nor another one.
// It docks at another side of its shapes when that gives a free route, and is led around the shapes otherwise.
const rect = (id: string, x: number, y: number, width: number, height: number) => createElement('rectangle', { id, x, y, width, height });
type Routing = 'elbowed' | 'straight' | 'curved';
function arrow(routing: Routing, anchors: [Point, Point], points: Point[], extra: Partial<SketchElement> = {}): SketchElement {
  return createElement('connector', { id: 'c', x: 0, y: 0, width: 1, height: 1, points, connectorRouting: routing, from: { elementId: 'a', anchor: anchors[0] }, to: { elementId: 'b', anchor: anchors[1] }, ...extra });
}
function withArrow(shapes: SketchElement[], connector: SketchElement): { document: SketchDocument; arrow: SketchElement } {
  const document = applyCommand({ ...createDocument('t'), elements: shapes }, { type: 'add', elements: [connector] });
  return { document, arrow: document.elements.find((e) => e.id === 'c')! };
}
/** The line as it is drawn, in world coordinates. */
const drawn = (connector: SketchElement): Point[] => connectorPolyline(connector).map((p) => ({ x: p.x + connector.x, y: p.y + connector.y }));
function crossesInterior(points: readonly Point[], box: SketchElement): boolean {
  for (let i = 0; i + 1 < points.length; i += 1) {
    const a = points[i]!, b = points[i + 1]!;
    // Sample the segment: a diagonal piece must be checked by its points, not by its bounding box.
    for (let step = 0; step <= 40; step += 1) {
      const x = a.x + (b.x - a.x) * step / 40, y = a.y + (b.y - a.y) * step / 40;
      if (x > box.x + 1 && x < box.x + box.width - 1 && y > box.y + 1 && y < box.y + box.height - 1) return true;
    }
  }
  return false;
}
const orthogonal = (points: readonly Point[]) => points.every((p, i) => i === 0 || Math.abs(p.x - points[i - 1]!.x) < 0.01 || Math.abs(p.y - points[i - 1]!.y) < 0.01);
const onBorder = (p: Point, box: SketchElement) => {
  const inX = p.x >= box.x - 0.01 && p.x <= box.x + box.width + 0.01, inY = p.y >= box.y - 0.01 && p.y <= box.y + box.height + 0.01;
  const edgeX = Math.abs(p.x - box.x) < 0.01 || Math.abs(p.x - box.x - box.width) < 0.01, edgeY = Math.abs(p.y - box.y) < 0.01 || Math.abs(p.y - box.y - box.height) < 0.01;
  return inX && inY && (edgeX || edgeY);
};
const LEFT = { x: 0, y: 0.5 }, RIGHT = { x: 1, y: 0.5 }, TOP = { x: 0.5, y: 0 }, BOTTOM = { x: 0.5, y: 1 };

describe.each(['elbowed', 'straight', 'curved'] as const)('%s arrows keep clear of shapes', (routing) => {
  it('dock at another side when the route between the chosen sides would run across the shapes', () => {
    // Two shapes next to each other; the arrow runs from the far side of the right one to the far side of the left one.
    const left = rect('a', 0, 100, 200, 100), right = rect('b', 400, 100, 200, 100);
    const { arrow: result } = withArrow([left, right], arrow(routing, [LEFT, RIGHT], [{ x: 0, y: 150 }, { x: 600, y: 150 }]));
    const line = drawn(result);
    expect(crossesInterior(line, left)).toBe(false);
    expect(crossesInterior(line, right)).toBe(false);
    expect(onBorder(line[0]!, left)).toBe(true);
    expect(onBorder(line.at(-1)!, right)).toBe(true);
    // Docking at the facing sides needs no detour.
    expect(result.metadata?.['connector:detour']).toBeUndefined();
    expect(result.from!.anchor).toMatchObject({ x: 1, y: 0.5 });
    expect(result.to!.anchor).toMatchObject({ x: 0, y: 0.5 });
  });

  it('leave an arrow alone while its route is free', () => {
    const a = rect('a', 0, 0, 100, 60), b = rect('b', 300, 0, 100, 60);
    const { arrow: result } = withArrow([a, b], arrow(routing, [RIGHT, LEFT], [{ x: 100, y: 30 }, { x: 300, y: 30 }]));
    expect(result.from!.anchor).toEqual(RIGHT);
    expect(result.to!.anchor).toEqual(LEFT);
    expect(result.metadata?.['connector:detour']).toBeUndefined();
  });

  it('dock at the facing sides of two overlapping shapes only where the route is free, and never run across one', () => {
    const upper = rect('b', 150, 110, 290, 180), lower = rect('a', 305, 293, 290, 180);
    const { arrow: result } = withArrow([upper, lower], arrow(routing, [BOTTOM, TOP], [{ x: 450, y: 473 }, { x: 295, y: 110 }]));
    const line = drawn(result);
    expect(crossesInterior(line, upper)).toBe(false);
    expect(crossesInterior(line, lower)).toBe(false);
    expect(onBorder(line[0]!, lower)).toBe(true);
    expect(onBorder(line.at(-1)!, upper)).toBe(true);
    if (routing === 'elbowed') expect(orthogonal(line)).toBe(true);
  });

  describe('when no side gives a free route (a wall between the shapes)', () => {
    const a = rect('a', 0, 100, 100, 100), b = rect('b', 400, 100, 100, 100), wall = rect('w', 200, -3000, 40, 6000);
    const start = { x: 100, y: 150 }, end = { x: 400, y: 150 };

    it('are led around the wall, ends stay on their borders', () => {
      const { arrow: result } = withArrow([a, b, wall], arrow(routing, [RIGHT, LEFT], [start, end]));
      const line = drawn(result);
      expect(crossesInterior(line, wall)).toBe(false);
      expect(onBorder(line[0]!, a)).toBe(true);
      expect(onBorder(line.at(-1)!, b)).toBe(true);
      expect(result.points!.length).toBeGreaterThan(2);
      if (routing === 'elbowed') expect(orthogonal(line)).toBe(true); else expect(result.metadata?.['connector:detour']).toBe('1');
    });

    it('stay a plain line again once the wall is gone', () => {
      const { document } = withArrow([a, b, wall], arrow(routing, [RIGHT, LEFT], [start, end]));
      const moved = applyCommand(document, { type: 'update', changes: [{ id: 'w', patch: { y: 600 } }] });
      const result = moved.elements.find((e) => e.id === 'c')!;
      expect(result.metadata?.['connector:detour']).toBeUndefined();
      if (routing !== 'elbowed') expect(result.points!.length).toBeLessThanOrEqual(4);
      expect(crossesInterior(drawn(result), moved.elements.find((e) => e.id === 'w')!)).toBe(false);
    });
  });

  it('follow a third shape that moves onto them', () => {
    const a = rect('a', 0, 100, 100, 100), b = rect('b', 400, 100, 100, 100), third = rect('w', 200, 600, 40, 300);
    const { document } = withArrow([a, b, third], arrow(routing, [RIGHT, LEFT], [{ x: 100, y: 150 }, { x: 400, y: 150 }]));
    const moved = applyCommand(document, { type: 'update', changes: [{ id: 'w', patch: { y: 120 } }] });
    const result = moved.elements.find((e) => e.id === 'c')!;
    expect(crossesInterior(drawn(result), moved.elements.find((e) => e.id === 'w')!)).toBe(false);
  });

  it('never go back and forth between two sides: the decision does not depend on tiny moves', () => {
    // The same arrow with the shapes moved by a pixel stays on the same sides.
    const sides = (dy: number) => {
      const left = rect('a', 0, 100, 200, 100), right = rect('b', 400, 100 + dy, 200, 100);
      return withArrow([left, right], arrow(routing, [LEFT, RIGHT], [{ x: 0, y: 150 }, { x: 600, y: 150 + dy }])).arrow;
    };
    for (const dy of [0, 1, 2, 3]) expect(sides(dy).from!.anchor).toEqual(sides(0).from!.anchor);
  });
});

describe('route memory of the right-angled detour', () => {
  it('keeps the side an arrow already took when over and under the shapes are equally long', () => {
    // A wall exactly between the two ends, symmetric to the line of the ends: over and under are equally long.
    const wall = { left: 200, top: 0, right: 240, bottom: 300 };
    const start = { x: 100, y: 150 }, end = { x: 400, y: 150 }, right = { x: 1, y: 0 }, left = { x: -1, y: 0 };
    const top = (route: readonly Point[]) => Math.min(...route.map((p) => p.y));
    const bottom = (route: readonly Point[]) => Math.max(...route.map((p) => p.y));
    const over = [start, { x: 124, y: 150 }, { x: 124, y: -40 }, { x: 376, y: -40 }, { x: 376, y: 150 }, end];
    const under = [start, { x: 124, y: 150 }, { x: 124, y: 340 }, { x: 376, y: 340 }, { x: 376, y: 150 }, end];
    expect(top(routeAroundBoxes(start, end, right, left, [wall], over)!)).toBeLessThan(0);
    expect(bottom(routeAroundBoxes(start, end, right, left, [wall], under)!)).toBeGreaterThan(300);
    const first = routeAroundBoxes(start, end, right, left, [wall]);
    expect(routeAroundBoxes(start, end, right, left, [wall])).toEqual(first);
  });
});

describe('right-angled arrows when a shape moves', () => {
  const a = rect('a', 0, 0, 100, 60), b = rect('b', 300, 200, 100, 60);
  const anchors: [Point, Point] = [BOTTOM, LEFT];
  const world = (c: SketchElement) => c.points!.map((p) => ({ x: p.x + c.x, y: p.y + c.y }));

  it('are routed again from their ends, as if drawn at the new place, instead of keeping the bends of the old place', () => {
    // A stale route with a long loop, as left behind by earlier moves.
    const loop = [{ x: 50, y: 60 }, { x: 50, y: 400 }, { x: 600, y: 400 }, { x: 600, y: 230 }, { x: 300, y: 230 }];
    const { document } = withArrow([a, b], arrow('elbowed', anchors, loop));
    const moved = applyCommand(document, { type: 'update', changes: [{ id: 'b', patch: { x: 250, y: 150 } }] });
    const result = moved.elements.find((e) => e.id === 'c')!;
    const expected = withArrow([a, { ...b, x: 250, y: 150 }], arrow('elbowed', anchors, [{ x: 50, y: 60 }, { x: 250, y: 180 }])).arrow;
    expect(world(result)).toEqual(world(expected));
    expect(Math.max(...world(result).map((p) => p.y))).toBeLessThan(300);
  });

  it('keep a route the user shaped by hand', () => {
    const hand = [{ x: 50, y: 60 }, { x: 50, y: 400 }, { x: 250, y: 400 }, { x: 250, y: 230 }, { x: 300, y: 230 }];
    const { document } = withArrow([a, b], arrow('elbowed', anchors, hand, { metadata: { 'connector:manual-route': '1' } }));
    const moved = applyCommand(document, { type: 'update', changes: [{ id: 'b', patch: { x: 320, y: 200 } }] });
    expect(Math.max(...world(moved.elements.find((e) => e.id === 'c')!).map((p) => p.y))).toBeGreaterThanOrEqual(400);
  });
});
