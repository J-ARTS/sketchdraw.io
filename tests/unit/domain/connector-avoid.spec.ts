import { describe, expect, it } from 'vitest';
import { applyCommand, createDocument, createElement, type Point, type SketchDocument, type SketchElement } from '@/domain';
import { routeAroundBoxes } from '@/domain/connector-avoid';

// An arrow between two shapes never runs across a shape, neither one of the two it joins nor another one.
const rect = (id: string, x: number, y: number, width: number, height: number) => createElement('rectangle', { id, x, y, width, height });
function withArrow(shapes: SketchElement[], from: Point, to: Point, route?: Point[]): { document: SketchDocument; arrow: SketchElement } {
  const base = { ...createDocument('t'), elements: shapes };
  const points = route ?? [from, to];
  const arrow = createElement('connector', {
    id: 'c', x: 0, y: 0, width: 1, height: 1, points: points.map((p) => ({ ...p })),
    connectorRouting: 'elbowed', from: { elementId: 'a', anchor: { x: 0.5, y: 1 } }, to: { elementId: 'b', anchor: { x: 0.5, y: 0 } },
  });
  const document = applyCommand(base, { type: 'add', elements: [arrow] });
  return { document, arrow: document.elements.find((e) => e.id === 'c')! };
}
function crossesInterior(points: readonly Point[], box: SketchElement): boolean {
  for (let i = 0; i + 1 < points.length; i += 1) {
    const a = points[i]!, b = points[i + 1]!;
    const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
    if (x1 > box.x + 1 && x0 < box.x + box.width - 1 && y1 > box.y + 1 && y0 < box.y + box.height - 1) return true;
  }
  return false;
}
const orthogonal = (points: readonly Point[]) => points.every((p, i) => i === 0 || Math.abs(p.x - points[i - 1]!.x) < 0.01 || Math.abs(p.y - points[i - 1]!.y) < 0.01);

describe('arrows keep clear of shapes', () => {
  it('leads an arrow that would run through both shapes around them (two shapes, arrow from the lower bottom to the upper top)', () => {
    const upper = rect('b', 150, 110, 290, 180), lower = rect('a', 305, 293, 290, 180);
    const { arrow } = withArrow([upper, lower], { x: 450, y: 473 }, { x: 295, y: 110 });
    const world = arrow.points!.map((p) => ({ x: p.x + arrow.x, y: p.y + arrow.y }));
    expect(world.length).toBeGreaterThanOrEqual(4);
    expect(crossesInterior(world, upper)).toBe(false);
    expect(crossesInterior(world, lower)).toBe(false);
    expect(orthogonal(world)).toBe(true);
    expect(world[0]).toMatchObject({ x: 450, y: 473 });
    expect(world.at(-1)).toMatchObject({ x: 295, y: 110 });
  });

  it('puts a route that the user dragged through a shape back around it', () => {
    const a = rect('a', 0, 0, 100, 60), b = rect('b', 0, 300, 100, 60), wall = rect('w', -200, 120, 500, 60);
    const { arrow } = withArrow([a, b, wall], { x: 50, y: 60 }, { x: 50, y: 300 });
    const world = arrow.points!.map((p) => ({ x: p.x + arrow.x, y: p.y + arrow.y }));
    expect(world.length).toBeGreaterThanOrEqual(4);
    expect(crossesInterior(world, wall)).toBe(false);
    expect(world[0]).toMatchObject({ x: 50, y: 60 });
    expect(world.at(-1)).toMatchObject({ x: 50, y: 300 });
  });

  it('leaves a route alone when it crosses nothing', () => {
    const a = rect('a', 0, 0, 100, 60), b = rect('b', 0, 300, 100, 60);
    const { arrow } = withArrow([a, b], { x: 50, y: 60 }, { x: 50, y: 300 });
    expect(arrow.points).toEqual([{ x: 50, y: 60 }, { x: 50, y: 300 }]);
  });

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
    // Nothing to remember: the same way every time, whatever the history.
    const first = routeAroundBoxes(start, end, right, left, [wall]);
    expect(routeAroundBoxes(start, end, right, left, [wall])).toEqual(first);
  });
});
