import type { Point } from '../domain';
import { number } from './common';
import { decodeBase64Bounded, decodeUriPageBounded, inflateRawDeflateBounded } from './compression';
import { flattenPath, multiply, type Matrix } from './geometry';
import { InteropError } from './types';
import { getElementChildren as children, parseXmlDocument, type XmlElementNode } from './xml';

/**
 * A shape that a draw.io file carries itself: `shape=stencil(<base64 of deflated, URI-encoded XML>)`. The XML is
 * draw.io's stencil language: a box of `w` × `h` with paths that are filled, stroked or both. The cell stretches
 * the box to its own size.
 */
export interface Stencil {
  width: number;
  height: number;
  /** `aspect="fixed"`: the box keeps its proportions and is centred in the cell. */
  fixedAspect: boolean;
  /** A number scales with the shape; `inherit` takes the line width of the cell as it is. */
  strokeWidth: number | 'inherit';
  parts: StencilPart[];
  /** Something the importer does not draw: text, images, other stencils, colours of their own. */
  approximated: boolean;
}
export interface StencilPart {
  /** SVG path data in the coordinates of the stencil box. */
  d: string;
  paint: 'fill' | 'stroke' | 'fillstroke';
}

/** Stencils of a file are small; a megabyte of XML is far beyond any real one. */
const MAX_STENCIL_BYTES = 1024 * 1024;
const PAINTS = new Set(['fill', 'stroke', 'fillstroke']);
/** State that changes how a part looks and that the importer leaves at the style of the cell. */
const IGNORED_STATE = new Set(['save', 'restore', 'linecap', 'linejoin', 'miterlimit', 'dashed', 'dashpattern']);

function pathData(path: XmlElementNode): string {
  const out: string[] = [];
  const at = (node: XmlElementNode, key: string) => number(node.attributes[key]);
  for (const step of children(path)) {
    if (step.local === 'move') out.push(`M ${at(step, 'x')} ${at(step, 'y')}`);
    else if (step.local === 'line') out.push(`L ${at(step, 'x')} ${at(step, 'y')}`);
    else if (step.local === 'quad') out.push(`Q ${at(step, 'x1')} ${at(step, 'y1')} ${at(step, 'x2')} ${at(step, 'y2')}`);
    else if (step.local === 'curve') out.push(`C ${at(step, 'x1')} ${at(step, 'y1')} ${at(step, 'x2')} ${at(step, 'y2')} ${at(step, 'x3')} ${at(step, 'y3')}`);
    else if (step.local === 'arc') out.push(`A ${at(step, 'rx')} ${at(step, 'ry')} ${at(step, 'x-axis-rotation')} ${at(step, 'large-arc-flag') ? 1 : 0} ${at(step, 'sweep-flag') ? 1 : 0} ${at(step, 'x')} ${at(step, 'y')}`);
    else if (step.local === 'close') out.push('Z');
  }
  return out.join(' ');
}

function boxData(node: XmlElementNode): string {
  const x = number(node.attributes['x']), y = number(node.attributes['y']), w = number(node.attributes['w']), h = number(node.attributes['h']);
  if (node.local === 'ellipse') return `M ${x} ${y + h / 2} A ${w / 2} ${h / 2} 0 1 1 ${x + w} ${y + h / 2} A ${w / 2} ${h / 2} 0 1 1 ${x} ${y + h / 2} Z`;
  // draw.io gives the corner of a rounded rectangle as a share of the shorter side.
  const r = node.local === 'roundrect' ? Math.min(w, h) * Math.min(50, number(node.attributes['arcsize'], 15)) / 100 : 0;
  if (!r) return `M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h} L ${x} ${y + h} Z`;
  return `M ${x + r} ${y} L ${x + w - r} ${y} A ${r} ${r} 0 0 1 ${x + w} ${y + r} L ${x + w} ${y + h - r} A ${r} ${r} 0 0 1 ${x + w - r} ${y + h} L ${x + r} ${y + h} A ${r} ${r} 0 0 1 ${x} ${y + h - r} L ${x} ${y + r} A ${r} ${r} 0 0 1 ${x + r} ${y} Z`;
}

/** Reads `stencil(...)`. Anything that is not a readable stencil gives `undefined`; the cell then stays a box. */
export function parseStencil(shape: string, nodeBudget?: { used: number }): Stencil | undefined {
  const match = /^stencil\(([A-Za-z0-9+/=\s]+)\)$/.exec(shape);
  if (!match) return undefined;
  try {
    const bytes = inflateRawDeflateBounded(decodeBase64Bounded(match[1]!, MAX_STENCIL_BYTES, { label: 'draw.io stencil' }), MAX_STENCIL_BYTES);
    const root = parseXmlDocument(decodeUriPageBounded(bytes, MAX_STENCIL_BYTES), { maxInputBytes: MAX_STENCIL_BYTES, nodeBudget });
    if (root.local !== 'shape') return undefined;
    const width = number(root.attributes['w'], 100), height = number(root.attributes['h'], 100);
    if (!(width > 0) || !(height > 0)) return undefined;
    const lineWidth = root.attributes['strokewidth'];
    const stencil: Stencil = { width, height, fixedAspect: root.attributes['aspect'] === 'fixed', strokeWidth: lineWidth === undefined || lineWidth === 'inherit' ? 'inherit' : number(lineWidth, 1), parts: [], approximated: false };
    for (const layer of children(root).filter(node => node.local === 'background' || node.local === 'foreground')) {
      let pending: string | undefined;
      for (const node of children(layer)) {
        if (node.local === 'path') pending = pathData(node);
        else if (node.local === 'rect' || node.local === 'roundrect' || node.local === 'ellipse') pending = boxData(node);
        else if (PAINTS.has(node.local)) { if (pending) stencil.parts.push({ d: pending, paint: node.local as StencilPart['paint'] }); }
        else if (!IGNORED_STATE.has(node.local)) stencil.approximated = true;
      }
      // draw.io paints the background on its own when the stencil does not say how.
      if (layer.local === 'background' && pending && !children(layer).some(node => PAINTS.has(node.local))) stencil.parts.push({ d: pending, paint: 'fillstroke' });
    }
    return stencil.parts.length ? stencil : undefined;
  } catch (error) {
    if (error instanceof InteropError) return undefined;
    throw error;
  }
}

/** The triangle of draw.io's own shapes as a stencil, pointing where `direction` says (east without it). */
export function triangleStencil(direction: string | undefined): Stencil {
  const d = direction === 'north' ? 'M 0 1 L 0.5 0 L 1 1 Z' : direction === 'south' ? 'M 0 0 L 1 0 L 0.5 1 Z' : direction === 'west' ? 'M 1 0 L 0 0.5 L 1 1 Z' : 'M 0 0 L 1 0.5 L 0 1 Z';
  return { width: 1, height: 1, fixedAspect: false, strokeWidth: 'inherit', parts: [{ d, paint: 'fillstroke' }], approximated: false };
}

export interface CellFrame { x: number; y: number; width: number; height: number; rotation: number; flipH: boolean; flipV: boolean }

/** From the stencil box to the document: stretched to the cell, mirrored and turned about its centre. */
export function stencilMatrix(stencil: Stencil, cell: CellFrame): { matrix: Matrix; scale: number } {
  let sx = cell.width / stencil.width, sy = cell.height / stencil.height, dx = cell.x, dy = cell.y;
  if (stencil.fixedAspect) {
    const s = Math.min(sx, sy);
    dx += (cell.width - stencil.width * s) / 2; dy += (cell.height - stencil.height * s) / 2; sx = sy = s;
  }
  let matrix: Matrix = [sx, 0, 0, sy, dx, dy];
  const cx = cell.x + cell.width / 2, cy = cell.y + cell.height / 2;
  if (cell.flipH || cell.flipV) matrix = multiply([cell.flipH ? -1 : 1, 0, 0, cell.flipV ? -1 : 1, cell.flipH ? 2 * cx : 0, cell.flipV ? 2 * cy : 0], matrix);
  if (cell.rotation) {
    const angle = cell.rotation * Math.PI / 180, cos = Math.cos(angle), sin = Math.sin(angle);
    matrix = multiply([cos, sin, -sin, cos, cx - cos * cx + sin * cy, cy - sin * cx - cos * cy], matrix);
  }
  return { matrix, scale: Math.min(sx, sy) };
}

/**
 * A part that is one whole ellipse with level axes: two half arcs between the ends of a diameter. It becomes an
 * ellipse of the app instead of a polygon, so it stays a shape that connectors can dock to.
 */
export function wholeEllipse(d: string): { cx: number; cy: number; rx: number; ry: number } | undefined {
  const n = '(-?\\d*\\.?\\d+(?:e-?\\d+)?)';
  const match = new RegExp(`^M ${n} ${n} A ${n} ${n} 0 [01] ([01]) ${n} ${n} A ${n} ${n} 0 [01] ([01]) ${n} ${n} Z$`, 'i').exec(d);
  if (!match) return undefined;
  const [x0, y0, rx, ry, sweep, x1, y1, rx2, ry2, sweep2, x2, y2] = match.slice(1).map(Number) as [number, number, number, number, number, number, number, number, number, number, number, number];
  const near = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
  if (!near(rx, rx2) || !near(ry, ry2) || sweep !== sweep2 || !near(x0, x2) || !near(y0, y2) || !(rx > 0) || !(ry > 0)) return undefined;
  if (near(y0, y1) && near(Math.abs(x1 - x0), 2 * rx)) return { cx: (x0 + x1) / 2, cy: y0, rx, ry };
  if (near(x0, x1) && near(Math.abs(y1 - y0), 2 * ry)) return { cx: x0, cy: (y0 + y1) / 2, rx, ry };
  return undefined;
}

/** The outlines of a part in the document, each closed one ending where it began. */
export function stencilOutlines(d: string, matrix: Matrix, maxPoints: number): Point[][] {
  const flat = flattenPath(d, matrix, maxPoints);
  return flat.subpaths.map((points, index) => {
    const first = points[0], last = points.at(-1);
    return flat.closed[index] && first && last && (first.x !== last.x || first.y !== last.y) ? [...points, { ...first }] : points;
  }).filter(points => points.length >= 2);
}

/**
 * Several filled outlines as one line that the canvas can fill: after the first outline the line walks to each
 * further one, goes around it and returns the same way. The way there and back encloses nothing, so the fill is
 * what draw.io paints, holes included. `limit` keeps one element within the points an element may have.
 */
export function mergeOutlines(outlines: Point[][], limit: number): Point[][] {
  const merged: Point[][] = [];
  let current: Point[] = [];
  for (const outline of outlines) {
    const closed = [...outline, ...(outline[0]!.x !== outline.at(-1)!.x || outline[0]!.y !== outline.at(-1)!.y ? [{ ...outline[0]! }] : [])];
    if (current.length && current.length + closed.length + 1 > limit) { merged.push(current); current = []; }
    if (!current.length) current = closed;
    else current.push(...closed, { ...current[0]! });
  }
  if (current.length) merged.push(current);
  return merged;
}
