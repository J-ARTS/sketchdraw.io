import { effectiveShapeVariant, POLYGON_OUTLINES, ROUNDED_POLYGON_VARIANTS, roundedPolygonOutline, type Point, type ShapeVariant, type SketchElement } from '@/domain';
import { connectorPolyline, overConnectorLabel } from './connector-label';
import { awsGroupOf, groupChrome } from '@/catalog/aws-groups';
import type { Rect } from '@/renderer/state/contract';
import { NO_FILL } from './constants';
import { parseColor } from './theme';

export function rotatePoint(point: Point, center: Point, degrees: number): Point {
  const angle = degrees * Math.PI / 180;
  const x = point.x - center.x;
  const y = point.y - center.y;
  return { x: center.x + x * Math.cos(angle) - y * Math.sin(angle), y: center.y + x * Math.sin(angle) + y * Math.cos(angle) };
}

export function center(element: Rect): Point {
  return { x: element.x + element.width / 2, y: element.y + element.height / 2 };
}

export function corners(element: SketchElement): Point[] {
  const c = center(element);
  return [
    { x: element.x, y: element.y }, { x: element.x + element.width, y: element.y },
    { x: element.x + element.width, y: element.y + element.height }, { x: element.x, y: element.y + element.height },
  ].map((p) => rotatePoint(p, c, element.rotation));
}

export function bounds(elements: readonly SketchElement[]): Rect | null {
  if (!elements.length) return null;
  const points = elements.flatMap(corners);
  const left = Math.min(...points.map((p) => p.x));
  const top = Math.min(...points.map((p) => p.y));
  return { x: left, y: top, width: Math.max(...points.map((p) => p.x)) - left, height: Math.max(...points.map((p) => p.y)) - top };
}

export function normalizedRect(a: Point, b: Point): Rect {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
}

function segmentDistance(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

/** The unit polygons of the shapes; the domain owns them, so the SVG export draws the same outlines. */
const POLYGON_SHAPES: Partial<Record<ShapeVariant, readonly Point[]>> = { ...POLYGON_OUTLINES };

/** Shapes that are drawn as a polygon with an adjustable corner radius (diamond and triangles). */
export const ROUNDABLE_POLYGONS: readonly ShapeVariant[] = ROUNDED_POLYGON_VARIANTS;

/** SVG path of a unit polygon scaled to width x height with every corner rounded by `radius` (capped per corner). */
export function roundedPolygonPath(variant: ShapeVariant, width: number, height: number, radius: number): string {
  return roundedPolygonOutline(variant, width, height, radius);
}

function insidePolygon(point: Point, polygon: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!; const b = polygon[j]!;
    if ((a.y > point.y) !== (b.y > point.y) && point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** True when the fill paints nothing; such a group lets clicks pass through its interior. */
function fillless(fill: string): boolean {
  return fill === NO_FILL || (parseColor(fill)?.a ?? 1) === 0;
}

/**
 * AWS group frames without a fill (#143) are hit at their frame, header tile and label only, like draw.io's
 * `pointerEvents=0` containers: a click inside selects what lies underneath or starts a marquee.
 */
function hitGroupOutline(element: SketchElement, x: number, y: number, tolerance: number): boolean {
  const group = awsGroupOf(element)!;
  const edge = Math.min(Math.abs(x), Math.abs(y), Math.abs(element.width - x), Math.abs(element.height - y));
  if (edge <= tolerance + element.style.strokeWidth / 2) return true;
  const chrome = groupChrome(group, element.width, element.style.fontSize);
  if (chrome.icon && x >= chrome.icon.x && x <= chrome.icon.x + chrome.icon.size && y >= chrome.icon.y && y <= chrome.icon.y + chrome.icon.size) return true;
  const lines = (element.text ?? '').split('\n');
  if (!lines.some(Boolean)) return false;
  const available = Math.max(0, chrome.label.right - chrome.label.left);
  const widest = Math.min(available, Math.max(...lines.map((line) => Array.from(line).length)) * element.style.fontSize * 0.6);
  const align = element.style.textAlign;
  const left = align === 'center' ? (chrome.label.left + chrome.label.right - widest) / 2 : align === 'right' ? chrome.label.right - widest : chrome.label.left;
  const bottom = chrome.label.top + lines.length * element.style.fontSize * 1.25;
  return x >= left - tolerance && x <= left + widest + tolerance && y >= chrome.label.top - tolerance && y <= bottom + tolerance;
}

/** Whether a point lies inside the rectangle of a (non-rotated) container, used to find drop targets. */
export function insideContainer(element: SketchElement, point: Point): boolean {
  return point.x >= element.x && point.x <= element.x + element.width && point.y >= element.y && point.y <= element.y + element.height;
}

/**
 * The frame around an element as it is drawn: centre, size and rotation. For a connector this is the box around
 * its line. The stored box of a connector is the one it was created with; when a shape it is attached to moves,
 * the line follows and leaves that box, so the stored box must not be shown (#264).
 */
export function drawnFrame(element: SketchElement): { cx: number; cy: number; width: number; height: number; rotation: number } {
  const pivot = center(element);
  if (element.kind !== 'connector') return { cx: pivot.x, cy: pivot.y, width: element.width, height: element.height, rotation: element.rotation };
  const line = connectorPolyline(element);
  if (line.length < 2) return { cx: pivot.x, cy: pivot.y, width: element.width, height: element.height, rotation: element.rotation };
  const xs = line.map((point) => point.x); const ys = line.map((point) => point.y);
  const left = Math.min(...xs); const right = Math.max(...xs); const top = Math.min(...ys); const bottom = Math.max(...ys);
  // The line is turned around the centre of the stored box; the middle of its own box is turned with it.
  const middle = rotatePoint({ x: element.x + (left + right) / 2, y: element.y + (top + bottom) / 2 }, pivot, element.rotation);
  return { cx: middle.x, cy: middle.y, width: right - left, height: bottom - top, rotation: element.rotation };
}

/** Whether `point` lies in the area a filled line covers: the winding of the closed line around it is not zero, as the canvas fills it. */
export function insideOutline(point: Point, points: readonly Point[]): boolean {
  let winding = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!, b = points[(i + 1) % points.length]!;
    const side = (b.x - a.x) * (point.y - a.y) - (point.x - a.x) * (b.y - a.y);
    if (a.y <= point.y) { if (b.y > point.y && side > 0) winding++; }
    else if (b.y <= point.y && side < 0) winding--;
  }
  return winding !== 0;
}

export function hitElement(element: SketchElement, point: Point, tolerance: number): boolean {
  const p = rotatePoint(point, center(element), -element.rotation);
  const x = p.x - element.x;
  const y = p.y - element.y;
  if (element.kind === 'path' || element.kind === 'connector') {
    // A connector is hit where it is drawn. The route of a curved one holds the two control points of its curve,
    // which lie beside the line; testing against them missed the visible curve and hit empty space (#255).
    const points = element.kind === 'connector' ? connectorPolyline(element) : (element.points ?? []);
    // A line that is filled (an imported outline) is also hit inside, where its fill is drawn.
    if (element.kind === 'path' && !fillless(element.style.fill) && insideOutline({ x, y }, points)) return true;
    // The text of a connector belongs to it: it is hit on the whole area of the text, not only where the line runs (#320).
    if (element.kind === 'connector' && element.metadata?.['sequence:role'] !== 'divider' && overConnectorLabel(element, { x, y })) return true;
    return points.some((b, i) => i > 0 && segmentDistance({ x, y }, points[i - 1]!, b) <= tolerance + element.style.strokeWidth / 2);
  }
  // Frames are viewports around ordinary canvas elements. Only their outline is selectable so
  // a frame added later in z-order never blocks interaction with content inside it.
  if (element.kind === 'frame') {
    if (x < -tolerance || y < -tolerance || x > element.width + tolerance || y > element.height + tolerance) return false;
    const edge = Math.min(Math.abs(x), Math.abs(y), Math.abs(element.width - x), Math.abs(element.height - y));
    return edge <= tolerance + element.style.strokeWidth / 2;
  }
  if (x < -tolerance || y < -tolerance || x > element.width + tolerance || y > element.height + tolerance) return false;
  if (element.kind === 'container' && fillless(element.style.fill) && awsGroupOf(element)) return hitGroupOutline(element, x, y, tolerance);
  // A fragment of a sequence diagram frames messages: only its outline and its heading select it, so what it frames stays reachable.
  if (element.kind === 'container' && fillless(element.style.fill) && element.metadata?.['sequence:role'] === 'fragment') {
    const edge = Math.min(Math.abs(x), Math.abs(y), Math.abs(element.width - x), Math.abs(element.height - y));
    return edge <= tolerance + element.style.strokeWidth / 2 || (y <= 24 && x <= Math.min(element.width, 160));
  }
  const variant = effectiveShapeVariant(element);
  if (variant === 'circle' || variant === 'summing' || variant === 'or') {
    return ((x - element.width / 2) / (element.width / 2 + tolerance)) ** 2 + ((y - element.height / 2) / (element.height / 2 + tolerance)) ** 2 <= 1;
  }
  const polygon = variant ? POLYGON_SHAPES[variant] : undefined;
  if (polygon) return insidePolygon({ x: x / element.width, y: y / element.height }, polygon);
  return true;
}

export function topSelected(elements: readonly SketchElement[], ids: readonly string[]): SketchElement[] {
  const selected = new Set(ids);
  const index = new Map(elements.map((e) => [e.id, e]));
  return elements.filter((e) => {
    if (!selected.has(e.id)) return false;
    let parent = e.parentId;
    while (parent) {
      if (selected.has(parent)) return false;
      parent = index.get(parent)?.parentId;
    }
    return true;
  });
}

/** Relative positions of the dock points along each side: three per side, twelve per element. */
export const DOCK_SLOTS = [0.25, 0.5, 0.75] as const;
export type DockSide = 'top' | 'right' | 'bottom' | 'left';
export const DOCK_POINTS: ReadonlyArray<{ side: DockSide; slot: number; x: number; y: number }> = DOCK_SLOTS.flatMap((slot) => [
  { side: 'top' as const, slot, x: slot, y: 0 },
  { side: 'right' as const, slot, x: 1, y: slot },
  { side: 'bottom' as const, slot, x: slot, y: 1 },
  { side: 'left' as const, slot, x: 0, y: slot },
]);
const nearestSlot = (value: number): number => DOCK_SLOTS.reduce((best, slot) => (Math.abs(slot - value) < Math.abs(best - value) ? slot : best), DOCK_SLOTS[1]);

/** Snaps a pointer position to the nearest of the element's twelve dock points (three per side). */
export function endpointAt(element: SketchElement, point: Point): Point {
  const p = rotatePoint(point, center(element), -element.rotation);
  const anchor = { x: Math.max(0, Math.min(1, (p.x - element.x) / Math.max(1, element.width))), y: Math.max(0, Math.min(1, (p.y - element.y) / Math.max(1, element.height))) };
  const distances = [anchor.x, 1 - anchor.x, anchor.y, 1 - anchor.y];
  const edge = distances.indexOf(Math.min(...distances));
  if (edge === 0) { anchor.x = 0; anchor.y = nearestSlot(anchor.y); }
  if (edge === 1) { anchor.x = 1; anchor.y = nearestSlot(anchor.y); }
  if (edge === 2) { anchor.y = 0; anchor.x = nearestSlot(anchor.x); }
  if (edge === 3) { anchor.y = 1; anchor.x = nearestSlot(anchor.x); }
  return anchor;
}
