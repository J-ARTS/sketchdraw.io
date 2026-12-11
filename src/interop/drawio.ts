import { awsGroupByDrawioIcon, awsGroupById, GROUP_METADATA_KEY, type AwsGroup } from '../catalog/aws-groups';
import { createElement, createTableDocument, DEFAULT_PAGE_ID, DOMAIN_LIMITS, extractPage, MAX_TABLE_CELLS, shapeBaseKind, SHAPE_VARIANTS, supportsVerticalAlign, tablePlainText } from '../domain';
import type { ComponentSet, ConnectorMarker, ElementStyle, Endpoint, Point, ShapeVariant, SketchDocument, SketchElement } from '../domain';
import { builtInComponentSets } from '../catalog';
import { resolveAnchorWorldPoint } from '../domain/geometry';
import { mergeOutlines, parseStencil, stencilMatrix, stencilOutlines, triangleStencil, wholeEllipse, type Stencil } from './drawio-stencil';
import { drawioLabel, hasExplicitSpacing, labelBox, shapeAlignmentFor } from './drawio-text';
import { decompressDrawioPageXml } from './compression';
import { INTEROP_LIMITS as L } from './limits';
import { context, importBoundary, add, baseStyle, color, decodeEnvelopeWithProjection, fail, finish, imageAsset, number, plainHtml, placeholder, pointsElement, warn, type ImportContext } from './common';
import { drawioProjectionsForValidation } from './export';
import { transformPoint } from './geometry';
import { areXmlTreesEquivalent, stripDrawioEnvelopeFromXmlRoot as stripEnvelope, getElementChildren as children, getElementTextContent as text, parseXmlDocument, type XmlElementNode } from './xml';
import { InteropError, type DrawioImportOptions, type DrawioPageInfo, type InteropImportResult } from './types';
function named(node: XmlElementNode, local: string): boolean { return node.uri === '' && node.local === local; }
function outer(xml: string, nodeBudget?: { used: number }): {
  root: XmlElementNode;
  pages: XmlElementNode[];
  infos: DrawioPageInfo[];
} {
  const root = parseXmlDocument(xml, { nodeBudget });
  const pages = named(root, 'mxGraphModel') ? [root] : named(root, 'mxfile') ? children(root).filter(n => named(n, 'diagram')) : fail('UNSUPPORTED_FORMAT', 'Expected mxfile or mxGraphModel.');
  if (!pages.length || pages.length > L.MAX_PAGES)
    fail('LIMIT_EXCEEDED', 'draw.io requires between one and 100 pages.');
  const infos = pages.map((page, index): DrawioPageInfo => ({ index, ...(page.attributes['id'] ? { id: page.attributes['id'] } : {}), name: page.attributes['name'] ?? `Seite ${index + 1}`, encoding: named(page, 'mxGraphModel') || children(page).some(n => named(n, 'mxGraphModel')) ? 'xml' : 'deflate-base64' }));
  return { root, pages, infos };
}
export function inspectDrawio(xml: string): DrawioPageInfo[] { return outer(xml).infos; }
interface Cell {
  id: string;
  node: XmlElementNode;
  wrapper?: XmlElementNode;
  parent?: string;
  edge: boolean;
  vertex: boolean;
  value: string;
  style: Record<string, string>;
  geometry?: XmlElementNode;
  world?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  hidden?: boolean;
}
const MAX_DRAWIO_DEF_EXPANSIONS = 2048;
const defStyleCache = new WeakMap<string[], Map<number, Record<string, string>>>();
function styles(
  value: string,
  ctx: ImportContext,
  node: XmlElementNode,
  defs: string[],
  chain = new Set<number>(),
  budget = { used: 0 },
): Record<string, string> {
  let cache = defStyleCache.get(defs);
  if (!cache) {
    cache = new Map();
    defStyleCache.set(defs, cache);
  }
  const result: Record<string, string> = Object.create(null);
  for (const part of value.split(';')) {
    if (!part)
      continue;
    const ref = /^def\((\d+)\)$/.exec(part);
    if (ref) {
      if (++budget.used > MAX_DRAWIO_DEF_EXPANSIONS)
        fail('LIMIT_EXCEEDED', 'draw.io style definition expansion budget exceeded.');
      const i = Number(ref[1]);
      if (i >= defs.length || chain.has(i) || chain.size > 16)
        fail('INVALID_REFERENCE', 'Invalid or cyclic draw.io style definition.');
      let resolvedDef = cache.get(i);
      if (!resolvedDef) {
        resolvedDef = styles(defs[i]!, ctx, node, defs, new Set([...chain, i]), budget);
        cache.set(i, resolvedDef);
      }
      Object.assign(result, resolvedDef);
      continue;
    }
    const at = part.indexOf('=');
    const key = at < 0 ? part : part.slice(0, at);
    if (['__proto__', 'prototype', 'constructor'].includes(key))
      fail('INVALID_REFERENCE', 'Forbidden style key.');
    let resolved = at < 0 ? '1' : part.slice(at + 1);
    if (key === 'image' || key === 'shape') {
      const visited = new Set<number>();
      while (/^def\(\d+\)$/.test(resolved)) {
        const i = Number(resolved.slice(4, -1));
        if (i >= defs.length || visited.has(i) || visited.size >= 16)
          fail('INVALID_REFERENCE', 'Invalid or cyclic draw.io definition.');
        visited.add(i);
        resolved = defs[i]!;
      }
    }
    result[key] = resolved;
  }
  return result;
}
const knownStyles = new Set(['html', 'strokeColor', 'fillColor', 'strokeWidth', 'opacity', 'fontSize', 'fontColor', 'fontFamily', 'fontStyle', 'align', 'rotation', 'dashed', 'dashPattern', 'flowAnimation', 'startArrow', 'endArrow', 'startFill', 'endFill', 'ellipse', 'rhombus', 'text', 'group', 'shape', 'image', 'imageAspect', 'edgeStyle', 'noEdgeStyle', 'curved', 'exitX', 'exitY', 'entryX', 'entryY', 'exitPerimeter', 'entryPerimeter', 'whiteSpace', 'verticalAlign', 'spacing', 'labelBackgroundColor', 'container', 'rounded', 'arcSize', 'direction', 'shadow', 'swimlane', 'childLayout', 'sketchdrawAuthor', 'sketchdrawListStyle', 'sketchdrawShapeVariant', 'sketchdrawKind', 'noLabel', 'sketchdrawComponent', 'sketchdrawDescription', 'spacingTop', 'spacingLeft', 'spacingRight', 'spacingBottom', 'link',
  // Opacities become part of the colours, corners a corner radius, connection offsets part of the connection point.
  'fillOpacity', 'strokeOpacity', 'textOpacity', 'arcSize', 'absoluteArcSize', 'exitDx', 'exitDy', 'entryDx', 'entryDy', 'triangle',
  // Hints for draw.io's own router and its web fonts; a stored route and the bundled fonts need neither.
  'jettySize', 'orthogonalLoop', 'fontSource']);
const shapeVariants = new Set<ShapeVariant>(SHAPE_VARIANTS);
/** Style keys a cell's element shows although the general rule calls them approximated (rounded corners of a rectangle). */
const NOTHING_SHOWN: ReadonlySet<string> = new Set();
const ROUNDED_SHOWN: ReadonlySet<string> = new Set(['rounded']);
/**
 * A file written by draw.io names the icons of draw.io's libraries instead of carrying them. The import cannot draw
 * them, so the cell stays a labelled box and this key notes the name it found: `<library>/<name>`, for example
 * `azure2/general/Blob_Block` or `kubernetes/api`. The app looks the name up in its own icon library afterwards (#280).
 */
export const DRAWIO_LIBRARY_ICON_KEY = 'sketchdraw.drawio.library-icon';
function libraryIcon(style: Readonly<Record<string, string>>): string | undefined {
  const image = /^img\/lib\/([A-Za-z0-9_]+)\/([A-Za-z0-9_][A-Za-z0-9_ ./-]{0,200})\.(?:svg|png)$/.exec(style['image'] ?? '');
  if (image && !image[2]!.includes('..')) return `${image[1]}/${image[2]}`;
  if (/^mxgraph\.kubernetes\.icon2?$/.test(style['shape'] ?? '') && /^[A-Za-z0-9_]{1,60}$/.test(style['prIcon'] ?? '')) return `kubernetes/${style['prIcon']}`;
  return undefined;
}
function safeDecode(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try { return decodeURIComponent(value); } catch { return undefined; }
}
/** The component of the built-in library that an own export names in `sketchdrawComponent`. */
function builtInComponent(encoded: string): { set: ComponentSet; definition: ComponentSet['components'][number] } | undefined {
  const type = safeDecode(encoded);
  if (!type) return undefined;
  for (const set of builtInComponentSets) {
    const definition = set.components.find(candidate => candidate.type === type);
    if (definition) return { set, definition };
  }
  return undefined;
}
/** Styles of draw.io's AWS group shapes that the group look already covers (#143). */
const GROUP_STYLE_KEYS = new Set(['sketchdrawGroup', 'grIcon', 'grStroke', 'grIconSize', 'spacingLeft', 'spacingTop', 'pointerEvents', 'collapsible', 'recursiveResize', 'outlineConnect', 'gradientColor', 'points']);
/** The AWS group a vertex stands for: our own marker, or draw.io's `mxgraph.aws4.group` with a known icon. */
function awsGroupOfStyle(style: Record<string, string>): AwsGroup | undefined {
  const own = awsGroupById(style['sketchdrawGroup']);
  if (own) return own;
  if (style['shape'] !== 'mxgraph.aws4.group' && style['shape'] !== 'mxgraph.aws4.groupCenter') return undefined;
  return style['grIcon'] ? awsGroupByDrawioIcon(style['grIcon'], style['strokeColor']) : undefined;
}
const DRAWIO_MARKERS: Readonly<Record<string, ConnectorMarker>> = {
  none: 'none', open: 'line-arrow', classic: 'solid-arrow', classicThin: 'solid-arrow',
  block: 'triangle', blockThin: 'triangle', oval: 'circle', diamond: 'diamond', diamondThin: 'diamond',
  ERmandOne: 'exactly-one', ERone: 'exactly-one', ERmany: 'many', ERzeroToOne: 'zero-or-one',
  ERzeroToMany: 'zero-or-many', ERoneToMany: 'one-or-many',
};
/** Keys the canvas reads from a connector's metadata for the place of its text (`renderer/lib/connector-label.ts`). */
const CONNECTOR_LABEL_POSITION_KEY = 'connector:label-position', CONNECTOR_LABEL_PLACEMENT_KEY = 'connector:label-placement';
/**
 * Where a line that names no connection point meets its shape: on the outline, on the way from the middle of the
 * shape towards `toward`. A right-angled line without a stored route leaves through the middle of the side it faces.
 */
function outlineAnchor(frame: { x: number; y: number; width: number; height: number }, kind: SketchElement['kind'], toward: Point, sideMiddle: boolean): Point | undefined {
  const dx = toward.x - (frame.x + frame.width / 2), dy = toward.y - (frame.y + frame.height / 2), rx = frame.width / 2, ry = frame.height / 2;
  if (!(rx > 0) || !(ry > 0) || (dx === 0 && dy === 0)) return undefined;
  if (sideMiddle) return Math.abs(dx) / rx >= Math.abs(dy) / ry ? { x: dx > 0 ? 1 : 0, y: .5 } : { x: .5, y: dy > 0 ? 1 : 0 };
  const reach = kind === 'ellipse' ? 1 / Math.hypot(dx / rx, dy / ry) : kind === 'diamond' ? 1 / (Math.abs(dx) / rx + Math.abs(dy) / ry) : Math.min(dx ? rx / Math.abs(dx) : Infinity, dy ? ry / Math.abs(dy) : Infinity);
  // The other end lies inside the shape: there is no outline on the way to it.
  if (!(reach < 1)) return undefined;
  return { x: .5 + dx * reach / frame.width, y: .5 + dy * reach / frame.height };
}
/** The point at a share of the length of a line of points; 0 is its start, 1 its end. */
function pointAlong(points: readonly Point[], share: number): Point {
  const lengths = points.slice(1).map((point, index) => Math.hypot(point.x - points[index]!.x, point.y - points[index]!.y));
  let left = lengths.reduce((sum, length) => sum + length, 0) * share;
  for (const [index, length] of lengths.entries()) {
    if (left <= length && length > 0) { const a = points[index]!, b = points[index + 1]!; return { x: a.x + (b.x - a.x) * left / length, y: a.y + (b.y - a.y) * left / length }; }
    left -= length;
  }
  return { ...points.at(-1)! };
}
function markerOf(style: Readonly<Record<string, string>>, side: 'start' | 'end'): ConnectorMarker {
  const marker = DRAWIO_MARKERS[style[`${side}Arrow`] ?? 'none'] ?? 'none';
  if (style[`${side}Fill`] !== '1') return marker;
  if (marker === 'triangle') return 'solid-triangle';
  if (marker === 'circle') return 'solid-circle';
  return marker;
}
const painted = (value: string | undefined) => value !== undefined && !['none', 'transparent', ''].includes(value.trim().toLowerCase());
/** draw.io's text style: text without a box. With a fill or a line of its own it is a box that holds the text. */
function isFreeText(style: Readonly<Record<string, string>>): boolean {
  return (style['text'] === '1' || style['shape'] === 'text') && !painted(style['fillColor']) && !painted(style['strokeColor']);
}
/** `fillOpacity`, `strokeOpacity` and `textOpacity` of draw.io: 0 to 100, missing means opaque. */
function share(value: string | undefined): number { return Math.min(1, Math.max(0, number(value, 100) / 100)); }
/** A colour with an opacity multiplied in, as `#rrggbbaa`; the model has one opacity per element, draw.io one per paint. */
export function withAlpha(value: string, alpha: number): string {
  if (!(alpha < 1) || value === 'transparent') return value;
  let channels: number[];
  if (value.startsWith('#')) {
    const hex = value.length <= 5 ? [...value.slice(1)].map(digit => digit + digit).join('') : value.slice(1);
    channels = [0, 2, 4].map(at => parseInt(hex.slice(at, at + 2), 16)).concat(hex.length === 8 ? parseInt(hex.slice(6), 16) / 255 : 1);
  }
  else {
    channels = value.slice(value.indexOf('(') + 1, -1).split(',').map(Number);
    if (channels.length < 4) channels.push(1);
  }
  const visible = channels[3]! * alpha;
  if (!(visible > 0)) return 'transparent';
  return `#${[...channels.slice(0, 3), visible * 255].map(channel => Math.round(Math.min(255, Math.max(0, channel))).toString(16).padStart(2, '0')).join('')}`;
}
/** The corner radius draw.io draws a rounded rectangle with: `arcSize` is a diameter with `absoluteArcSize`, else a share of the shorter side. */
function cornerRadiusOf(style: Readonly<Record<string, string>>, width: number, height: number): number {
  const half = Math.min(width, height) / 2;
  const radius = style['absoluteArcSize'] === '1' ? number(style['arcSize'], 20) / 2 : Math.min(width, height) * number(style['arcSize'], 15) / 100;
  return Math.round(Math.max(0, Math.min(half, radius)) * 100) / 100;
}
function styleOf(cell: Cell, ctx: ImportContext, shown: ReadonlySet<string> = NOTHING_SHOWN) {
  const s = baseStyle(), v = cell.style, node = cell.node;
  s.fill = color(v['fillColor'], cell.edge ? 'transparent' : '#ffffff', () => warn(ctx, node, 'STYLE_APPROXIMATED', 'fillColor', 'Unsupported fill replaced.'));
  s.stroke = color(v['strokeColor'], '#1e293b', () => warn(ctx, node, 'STYLE_APPROXIMATED', 'strokeColor', 'Unsupported stroke replaced.'));
  // draw.io's theme foreground defaults independently of the outline color.
  // Import uses its light-mode value; the foreign theme is not reconstructed.
  s.textColor = '#000000';
  if(v['fontColor']) {
    const ink=color(v['fontColor'],s.textColor,()=>warn(ctx,node,'STYLE_APPROXIMATED','fontColor','Unsupported or theme-dependent text ink replaced with the light-mode default.'));
    s.textColor=withAlpha(ink,share(v['textOpacity']));
    if(isFreeText(v))s.stroke=s.textColor;
  } else if (cell.value.trim()) {
    warn(ctx, node, 'STYLE_APPROXIMATED', 'fontColor', 'Missing text ink uses the black light-mode default; the source theme is not reconstructed.');
  }
  s.fill = withAlpha(s.fill, share(v['fillOpacity']));
  if (!isFreeText(v)) s.stroke = withAlpha(s.stroke, share(v['strokeOpacity']));
  const group = awsGroupOfStyle(v);
  // draw.io frames default to 1 px and `grStroke=0` leaves the frame out while the stroke color still colors the header tile.
  s.strokeWidth = group && v['grStroke'] === '0' ? 0 : number(v['strokeWidth'], group ? 1 : 2);
  s.opacity = number(v['opacity'], 100) / 100;
  s.fontSize = number(v['fontSize'], group ? 12 : 16);
  if (['left', 'center', 'right'].includes(v['align'] ?? ''))
    s.textAlign = v['align'] as typeof s.textAlign;
  // draw.io centres the text of a shape that does not say otherwise; its free text starts at the left.
  else if (cell.vertex && v['text'] !== '1' && v['shape'] !== 'text') s.textAlign = 'center';
  if (v['fontFamily']) {
    const family = v['fontFamily'].trim();
    s.fontFamily = /^Roboto, sans-serif$/i.test(family) ? 'roboto' : /^Caveat, cursive$/i.test(family) ? 'scribbled' : /mono/i.test(family) ? 'mono' : 'sans';
    if (!/^(?:sans-serif|monospace|Inter|JetBrains Mono|Roboto, sans-serif|Caveat, cursive)$/i.test(family))
      warn(ctx, node, 'FONT_RENDERING_DEPENDENT', 'fontFamily', 'Foreign font mapped to bundled sans/mono family.');
  }
  if (v['fontStyle'] !== undefined) {
    const fontStyle = Math.max(0, Math.trunc(number(v['fontStyle'], 0)));
    s.fontWeight = (fontStyle & 1) === 1 ? 'bold' : 'normal';
    s.textDecoration = (fontStyle & 8) === 8 ? 'line-through' : (fontStyle & 4) === 4 ? 'underline' : 'none';
    s.fontStyle = (fontStyle & 2) === 2 ? 'italic' : 'normal';
  }
  if (v['sketchdrawListStyle'] !== undefined)
    s.listStyle = v['sketchdrawListStyle'] === 'bullet' ? 'bullet' : 'none';
  s.strokeDash = v['dashed'] === '1' ? (v['flowAnimation'] === '1' ? 'animated' : v['dashPattern'] === '2 4' ? 'dotted' : 'dashed') : 'solid';
  for (const [key, value] of Object.entries(v))
    if ((!knownStyles.has(key) && !(group && GROUP_STYLE_KEYS.has(key))) || (['rounded', 'shadow'].includes(key) && value !== '0' && !shown.has(key) && !(key === 'rounded' && cell.edge && value === '1') && v['sketchdrawKind'] !== 'annotation') || (['startArrow', 'endArrow'].includes(key) && !DRAWIO_MARKERS[value]))
      warn(ctx, node, 'STYLE_APPROXIMATED', key, `Style ${key} is not represented exactly.`);
  if (cell.hidden) {
    s.opacity = 0;
    warn(ctx, node, 'VISIBILITY_FLATTENED', 'visible', 'Hidden state is retained as opacity zero.');
  }
  return s;
}
function label(cell: Cell, ctx: ImportContext): string {
  if (cell.style['html'] === '1') {
    // Plain text with line breaks loses nothing; only real markup is worth a note.
    if (/<(?!br\s*\/?>)/i.test(cell.value))
      warn(ctx, cell.node, 'TEXT_FORMATTING_LOST', 'value', 'HTML label converted to inert plain text.');
    return plainHtml(cell.value);
  }
  return cell.value;
}
/** Cell colors have a narrower, opaque six-digit sRGB contract than outer styles. */
function tableColor(value: string, fallback: string, cell: Cell, ctx: ImportContext, property: string): string {
  const approximated = () => warn(ctx, cell.node, 'STYLE_APPROXIMATED', property, 'Table cell colors are opaque; transparency or fractional channels were approximated.');
  if (value === 'transparent') { approximated(); return fallback; }
  if (value.startsWith('#')) {
    const hex = value.slice(1);
    const expanded = hex.length <= 4 ? [...hex].map(channel => channel + channel).join('') : hex;
    if (expanded.length === 8 && expanded.slice(6) !== 'ff') approximated();
    return `#${expanded.slice(0, 6)}`;
  }
  const channels = value.slice(value.indexOf('(') + 1, -1).split(',').map(Number);
  if (channels.length > 3 && channels[3] !== 1 || channels.slice(0, 3).some(channel => !Number.isInteger(channel))) approximated();
  return `#${channels.slice(0, 3).map(channel => Math.round(channel).toString(16).padStart(2, '0')).join('')}`;
}
function pointNode(geometry: XmlElementNode | undefined, name: string): Point | undefined {
  const p = geometry && children(geometry).find(n => named(n, 'mxPoint') && n.attributes['as'] === name);
  return p ? { x: number(p.attributes['x']), y: number(p.attributes['y']) } : undefined;
}
function pageNameOf(info: DrawioPageInfo, index: number): string {
  const name = info.name.trim().slice(0, DOMAIN_LIMITS.MAX_PAGE_NAME_LENGTH);
  return name || `Seite ${index + 1}`;
}
/** An embedded model (own export) describes every page; a single explicit page narrows it to that page. */
function narrowToPage(doc: SketchDocument, index: number): SketchDocument {
  const page = doc.pages[index];
  return doc.pages.length > 1 && page ? extractPage(doc, page.id) : doc;
}
type EmbeddedModel = { node: XmlElementNode; value: string };
function restoreEmbeddedModel(ctx: ImportContext, root: XmlElementNode, envelopes: EmbeddedModel[]): SketchDocument | undefined {
  if (!envelopes.length) return;
  try {
    if (envelopes.length !== 1 || envelopes[0]!.node.attributes['id'] !== '0')
      throw new Error('Duplicate or misplaced metadata');
    const { document: doc, projectionVersion } = decodeEnvelopeWithProjection(envelopes[0]!.value, 'drawio');
    // Always compare every visible page, even when the caller imports only one. A number can stand for more than
    // one picture of builds between releases (#290); the file is its exporter's when it equals one of them.
    const visible = stripEnvelope(root);
    if (drawioProjectionsForValidation(doc, projectionVersion).some(draw => areXmlTreesEquivalent(visible, stripEnvelope(parseXmlDocument(draw())))))
      return doc;
    warn(ctx, envelopes[0]!.node, 'EMBEDDED_MODEL_STALE', 'sketchdrawInterop', 'Visible native projection changed; embedded document ignored.');
  }
  catch (error) {
    const code = error instanceof InteropError && error.code === 'EMBEDDED_MODEL_STALE' ? error.code : 'EMBEDDED_MODEL_INVALID';
    warn(ctx, envelopes[0]!.node, code, 'sketchdrawInterop', 'Embedded model cannot be verified; native projection used.');
  }
}
/** Own exports put the whole document envelope in the first, uncompressed page. */
function firstPageEnvelopes(page: XmlElementNode): EmbeddedModel[] {
  const models = children(page).filter(n => named(n, 'mxGraphModel'));
  if (models.length !== 1) return [];
  const roots = children(models[0]!).filter(n => named(n, 'root'));
  if (roots.length !== 1) return [];
  return children(roots[0]!).flatMap(node => {
    const value = node.attributes['sketchdrawInterop'];
    return value && children(node).filter(n => named(n, 'mxCell')).length === 1 ? [{ node, value }] : [];
  });
}
function convertDrawio(xml: string, options: DrawioImportOptions = {}): InteropImportResult {
  const nodeBudget = { used: 0 };
  const { root, pages, infos } = outer(xml, nodeBudget);
  if (options.pageIndex === 'all') {
    const ctx = context('drawio', pageNameOf(infos[0]!, 0));
    if (new Set(infos.filter(p => p.id !== undefined).map(p => p.id)).size !== infos.filter(p => p.id !== undefined).length)
      warn(ctx, root, 'DUPLICATE_PAGE_ID', 'id', 'Repeated page IDs are disambiguated by page index.');
    ctx.document.pages = pages.map((_, index) => ({ id: index === 0 ? DEFAULT_PAGE_ID : `page:${index + 1}`, name: pageNameOf(infos[index]!, index) }));
    for (const [index, pageNode] of pages.entries()) {
      ctx.pageId = ctx.document.pages[index]!.id;
      ctx.ids.beginPage();
      const embedded = importPage(ctx, root, pageNode, infos[index]!, index, nodeBudget);
      if (embedded)
        return finish(ctx, options, embedded);
    }
    ctx.diagnostics.add({ code: 'PAGES_IMPORTED', severity: 'info', effect: 'normalized', message: `drawio: Imported ${pages.length} page${pages.length === 1 ? '' : 's'} as document pages.` });
    return finish(ctx, options);
  }
  if (pages.length > 1 && options.pageIndex === undefined)
    fail('PAGE_SELECTION_REQUIRED', 'Select a draw.io page explicitly.');
  const index = options.pageIndex ?? 0;
  if (!Number.isInteger(index) || index < 0 || index >= pages.length)
    fail('PAGE_NOT_FOUND', 'draw.io page index does not exist.');
  const page = pages[index]!, info = infos[index]!, ctx = context('drawio', info.name);
  if (new Set(infos.filter(p => p.id !== undefined).map(p => p.id)).size !== infos.filter(p => p.id !== undefined).length)
    warn(ctx, root, 'DUPLICATE_PAGE_ID', 'id', 'Repeated page IDs are disambiguated by page index.');
  ctx.diagnostics.add({ code: 'PAGE_SELECTED', severity: 'info', effect: 'normalized', pageIndex: index, message: `drawio: Selected page ${index + 1} of ${pages.length}; other pages are not imported.` });
  const embedded = (index > 0 ? restoreEmbeddedModel(ctx, root, firstPageEnvelopes(pages[0]!)) : undefined)
    ?? importPage(ctx, root, page, info, index, nodeBudget);
  return finish(ctx, options, embedded ? narrowToPage(embedded, index) : undefined, info);
}
/** Converts one diagram into `ctx` (as page `ctx.pageId`). Returns the embedded model of an own export when it verifies. */
function importPage(ctx: ImportContext, root: XmlElementNode, page: XmlElementNode, info: DrawioPageInfo, index: number, nodeBudget: { used: number }): SketchDocument | undefined {
  const firstOfPage = ctx.document.elements.length;
  const models = named(page, 'mxGraphModel') ? [page] : children(page).filter(n => named(n, 'mxGraphModel'));
  const model = info.encoding === 'xml' ? (models.length === 1 ? models[0]! : fail('UNSUPPORTED_FORMAT', 'Expected exactly one graph model.')) : parseXmlDocument(decompressDrawioPageXml(text(page), index, page.path), { maxInputBytes: L.MAX_DECODED_PAGE_BYTES, nodeBudget });
  if (!named(model, 'mxGraphModel'))
    fail('UNSUPPORTED_FORMAT', 'Decoded page is not an mxGraphModel.');
  const graphRoots = children(model).filter(n => named(n, 'root'));
  if (graphRoots.length !== 1)
    fail('UNSUPPORTED_FORMAT', 'Graph model requires one root.');
  const graph = graphRoots[0]!, nodes = children(graph), cells: Cell[] = [], byId = new Map<string, Cell>();
  const definitions = children(model).filter(n => named(n, 'defs')).flatMap(n => children(n).filter(c => named(c, 'def')).map(n => n.attributes['data'] ?? ''));
  const envelopes: EmbeddedModel[] = [];
  for (const item of nodes) {
    let node: XmlElementNode, wrapper: XmlElementNode | undefined;
    if (named(item, 'mxCell'))
      node = item;
    else {
      const nested = children(item).filter(n => named(n, 'mxCell'));
      if (nested.length !== 1) {
        warn(ctx, item, 'UNSUPPORTED_SHAPE', 'node', 'Unknown graph entry is represented as a placeholder.');
        placeholder(ctx, item, 'Unsupported graph entry');
        continue;
      }
      node = nested[0]!;
      wrapper = item;
    }
    const id = wrapper?.attributes['id'] ?? node.attributes['id'];
    if (!id)
      fail('INVALID_REFERENCE', 'Cell ID is missing.');
    if (wrapper?.attributes['id'] && node.attributes['id'] && wrapper.attributes['id'] !== node.attributes['id'])
      fail('INVALID_REFERENCE', 'Wrapper and cell IDs disagree.');
    if (byId.has(id))
      fail('DUPLICATE_SOURCE_ID', 'Duplicate draw.io cell ID.');
    if (wrapper?.attributes['sketchdrawInterop'])
      envelopes.push({ node: wrapper, value: wrapper.attributes['sketchdrawInterop'] });
    const cell: Cell = { id, node, wrapper, parent: node.attributes['parent'], edge: node.attributes['edge'] === '1', vertex: node.attributes['vertex'] === '1', value: wrapper?.attributes['label'] ?? node.attributes['value'] ?? '', style: styles(node.attributes['style'] ?? '', ctx, node, definitions), geometry: children(node).find(n => named(n, 'mxGeometry')) };
    cells.push(cell);
    byId.set(id, cell);
  }
  const embedded = restoreEmbeddedModel(ctx, root, envelopes);
  if (embedded) return embedded;
  function world(cell: Cell, chain = new Set<string>()): {
    x: number;
    y: number;
    width: number;
    height: number;
  } {
    if (cell.world)
      return cell.world;
    if (chain.has(cell.id) || chain.size > 32)
      fail('INVALID_REFERENCE', 'Cyclic or overdeep cell parent chain.');
    chain.add(cell.id);
    const parent = cell.parent ? byId.get(cell.parent) : undefined;
    if (cell.parent && !parent)
      fail('INVALID_REFERENCE', 'Missing cell parent.');
    const origin = parent ? world(parent, chain) : { x: 0, y: 0, width: 0, height: 0 };
    const g = cell.geometry?.attributes ?? {}, off = pointNode(cell.geometry, 'offset') ?? { x: 0, y: 0 };
    const relative = g['relative'] === '1' && cell.vertex && !parent?.edge;
    if (relative)
      warn(ctx, cell.node, 'RELATIVE_LAYOUT_FLATTENED', 'geometry', 'Relative layout is flattened into absolute coordinates.');
    cell.hidden = cell.node.attributes['visible'] === '0' || parent?.hidden === true;
    cell.world = { x: origin.x + number(g['x']) * (relative ? origin.width : 1) + off.x, y: origin.y + number(g['y']) * (relative ? origin.height : 1) + off.y, width: number(g['width'], cell.vertex ? 120 : 0), height: number(g['height'], cell.vertex ? 80 : 0) };
    return cell.world;
  }
  for (const cell of cells)
    world(cell);
  const layers = cells.filter(c => !c.vertex && !c.edge && c.parent !== undefined).map(c => ({ id: c.id, name: c.value, hidden: c.hidden, parent: c.parent }));
  if (layers.length)
    ctx.sourceBudget.attach(ctx.document.metadata, { format: 'drawio', sourceType: 'layers', pageIndex: index, extraAttributes: { layers: JSON.stringify(layers) } }, ctx.diagnostics, { elementId: ctx.document.id, pageIndex: index, sourcePath: graph.path });
  for (const cell of cells)
    for (const [key] of Object.entries(cell.wrapper?.attributes ?? {}))
      if (!['id', 'label', 'sketchdrawInterop'].includes(key))
        warn(ctx, cell.wrapper, 'SEMANTICS_IN_METADATA', key, 'User-object semantics retained only as inert source data.', 'preserved-as-data');
  const elements = new Map<string, SketchElement>();
  /** Further elements a cell became: the parts of a vector shape, a label that stands on its own. */
  const extras = new Map<string, Array<{ element: SketchElement; inside: boolean }>>();
  const extra = (cell: Cell, element: SketchElement, inside = false) => { extras.set(cell.id, [...(extras.get(cell.id) ?? []), { element, inside }]); };
  const stencils = new Map<string, Stencil | undefined>();
  const stencilOf = (shape: string) => { if (!stencils.has(shape)) stencils.set(shape, parseStencil(shape, nodeBudget)); return stencils.get(shape); };
  /** One element may hold 10 000 points; outlines of one fill are joined up to this many. */
  const JOINED_POINTS = 8000;
  /** A shape that is given as outlines: every outline becomes a line of the app, filled where draw.io fills it. */
  function vector(cell: Cell, stencil: Stencil, style: ElementStyle, frame: { x: number; y: number; width: number; height: number }, rotation: number): SketchElement[] {
    const { matrix, scale } = stencilMatrix(stencil, { ...frame, rotation, flipH: cell.style['flipH'] === '1', flipV: cell.style['flipV'] === '1' });
    const lineWidth = stencil.strokeWidth === 'inherit' ? style.strokeWidth : stencil.strokeWidth * scale;
    const made: SketchElement[] = [];
    const put = (kind: 'path' | 'ellipse', box: Partial<SketchElement>, look: ElementStyle) => {
      const id = made.length ? ctx.ids.resolveId(`${cell.id}:part${made.length}`, 'path', ctx.diagnostics) : ctx.ids.resolveId(cell.id, 'cell', ctx.diagnostics, { sourcePath: cell.node.path });
      made.push(add(ctx, createElement(kind, { id, ...box, style: look }), made.length ? undefined : cell.wrapper ?? cell.node));
    };
    const line = (points: Point[], look: ElementStyle) => {
      const xs = points.map(p => p.x), ys = points.map(p => p.y), x = Math.min(...xs), y = Math.min(...ys);
      put('path', { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y, points: points.map(p => ({ x: p.x - x, y: p.y - y })) }, look);
    };
    for (const part of stencil.parts) {
      const filled = part.paint !== 'stroke' && style.fill !== 'transparent', stroked = part.paint !== 'fill' && style.stroke !== 'transparent' && lineWidth > 0;
      if (!filled && !stroked) continue;
      const look = (fill: boolean, stroke: boolean): ElementStyle => ({ ...style, fill: fill ? style.fill : 'transparent', stroke: stroke ? style.stroke : 'transparent', strokeWidth: lineWidth });
      const round = rotation ? undefined : wholeEllipse(part.d);
      if (round) {
        const a = transformPoint(matrix, { x: round.cx - round.rx, y: round.cy - round.ry }), b = transformPoint(matrix, { x: round.cx + round.rx, y: round.cy + round.ry });
        put('ellipse', { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) }, look(filled, stroked));
        continue;
      }
      const outlines = stencilOutlines(part.d, matrix, Math.min(L.MAX_GENERATED_POINTS, L.MAX_TOTAL_GENERATED_POINTS - ctx.totalPoints));
      // One outline carries fill and line together. Several share one fill; their lines are drawn apart, so the
      // way from one outline to the next stays invisible.
      if (filled) for (const points of outlines.length > 1 ? mergeOutlines(outlines, JOINED_POINTS) : outlines) line(points, look(true, stroked && outlines.length === 1));
      if (stroked && (!filled || outlines.length > 1)) for (const points of outlines) line(points, look(false, true));
    }
    return made;
  }
  type Box = { x: number; y: number; width: number; height: number };
  /** Where a box given relative to a cell stands in the document; a turned cell turns it about the cell's centre. */
  function placed(frame: Box, box: Box, rotation: number): Box {
    let cx = frame.x + box.x + box.width / 2, cy = frame.y + box.y + box.height / 2;
    if (rotation) {
      const angle = rotation * Math.PI / 180, ox = frame.x + frame.width / 2, oy = frame.y + frame.height / 2, dx = cx - ox, dy = cy - oy;
      cx = ox + dx * Math.cos(angle) - dy * Math.sin(angle); cy = oy + dx * Math.sin(angle) + dy * Math.cos(angle);
    }
    return { x: cx - box.width / 2, y: cy - box.height / 2, width: box.width, height: box.height };
  }
  /** A label as a free text of its own, at the place `box` gives relative to the cell. */
  function freeLabel(text: string, style: ElementStyle, frame: Box, box: Box, rotation: number, id: string): SketchElement {
    const look: ElementStyle = { ...style, fill: 'transparent', stroke: style.textColor ?? style.stroke };
    delete look.cornerRadius; delete look.verticalAlign;
    return createElement('text', { id, ...placed(frame, box, rotation), rotation, text, style: look });
  }
  const childCounts = new Map<string, number>();
  for (const c of cells)
    if (c.parent)
      childCounts.set(c.parent, (childCounts.get(c.parent) ?? 0) + 1);
  const vertexOf = (cell: Cell): void => {
    const s = cell.style, hasChildren = (childCounts.get(cell.id) ?? 0) > 0;
    const shapeVariant = typeof s['sketchdrawShapeVariant'] === 'string' && shapeVariants.has(s['sketchdrawShapeVariant'] as ShapeVariant) ? s['sketchdrawShapeVariant'] as ShapeVariant : undefined;
    const group = awsGroupOfStyle(s);
    // A component of an own export is a picture of its card that names its type (#260). A type of the built-in
    // library becomes that component again; any other one cannot be rebuilt without the embedded document.
    const namesComponent = !group && typeof s['sketchdrawComponent'] === 'string';
    const ownComponent = namesComponent ? builtInComponent(s['sketchdrawComponent']!) : undefined;
    if (namesComponent && !ownComponent)
      warn(ctx, cell.node, 'COMPONENT_DEFINITION_MISSING', 'sketchdrawComponent', 'The component is not part of the built-in library; it is represented by an editable rectangle with its text.');
    // Own exports draw notes, tables, rich text and web pages as a picture and name the kind (#260).
    const ownPicture = namesComponent || ['sticky-note', 'table', 'annotation', 'web-embed'].includes(s['sketchdrawKind'] ?? '');
    let kind: SketchElement['kind'] = ownComponent ? 'component' : namesComponent || s['sketchdrawKind'] === 'web-embed' ? 'rectangle' : s['sketchdrawKind'] === 'sticky-note' ? 'sticky-note' : group ? 'container' : shapeVariant ? shapeBaseKind(shapeVariant) : s['sketchdrawKind'] === 'table' ? 'table' : s['sketchdrawKind'] === 'annotation' ? 'annotation' : s['shape'] === 'note' ? 'sticky-note' : s['ellipse'] === '1' || s['shape'] === 'ellipse' ? 'ellipse' : s['rhombus'] === '1' || s['shape'] === 'rhombus' ? 'diamond' : isFreeText(s) ? 'text' : s['shape'] === 'image' || s['image'] === '1' ? 'image' : hasChildren || s['group'] === '1' || s['container'] === '1' || s['swimlane'] === '1' ? 'container' : 'rectangle';
    const iconReference = !group && !ownPicture ? libraryIcon(s) : undefined;
    if (iconReference)
      warn(ctx, cell.node, 'DRAWIO_LIBRARY_ICON', s['image'] ? 'image' : 'shape', 'The icon belongs to a draw.io library and is not part of the file; the cell is a labelled box unless the app has the icon in its own library.');
    else if (!group && !shapeVariant && s['shape'] && !['rectangle', 'ellipse', 'rhombus', 'text', 'image', 'note', 'table'].includes(s['shape']) && s['shape'] !== 'triangle' && !(s['shape'].startsWith('stencil(') && stencilOf(s['shape'])))
      warn(ctx, cell.node, 'UNSUPPORTED_SHAPE', 'shape', 'Foreign stencil represented by an editable rectangle.');
    const rotation = number(s['rotation']);
    // What follows reads a cell the way draw.io draws it. Cells of an own export keep the reading they always had.
    const foreign = !group && !ownPicture && !shapeVariant && !iconReference && !s['sketchdrawKind'];
    const plainBox = foreign && (kind === 'rectangle' || kind === 'container') && (!s['shape'] || s['shape'] === 'rectangle' || s['shape'] === 'text');
    const triangle = foreign && (kind === 'rectangle' || kind === 'container') && (s['triangle'] === '1' || s['shape'] === 'triangle');
    const upright: ShapeVariant | undefined = triangle && kind === 'rectangle' ? (s['direction'] === 'north' ? 'triangle' : s['direction'] === 'south' ? 'triangle-down' : undefined) : undefined;
    const outline = !foreign || !(kind === 'rectangle' || kind === 'container') ? undefined : s['shape']?.startsWith('stencil(') ? stencilOf(s['shape']) : triangle && !upright ? triangleStencil(s['direction']) : undefined;
    if (kind === 'container' && !outline && (rotation !== 0 || cell.node.attributes['collapsed'] === '1'))
      warn(ctx, cell.node, 'CONTAINER_LAYOUT_APPROXIMATED', 'geometry', 'Container is expanded/unrotated; child positions retained.');
    const bounds = world(cell);
    if (bounds.width <= 0 || bounds.height <= 0)
      fail('INVALID_GEOMETRY', 'Vertex bounds must be positive.');
    if (outline) {
      const style = styleOf(cell, ctx);
      let made: SketchElement[] = [];
      try { made = vector(cell, outline, style, bounds, rotation); }
      catch (error) {
        if (!(error instanceof InteropError) || error.code !== 'LIMIT_EXCEEDED') throw error;
        warn(ctx, cell.node, 'UNSUPPORTED_SHAPE', 'shape', 'The outline of the shape exceeds the point budget of the import and is left out.', 'omitted');
      }
      if (outline.approximated)
        warn(ctx, cell.node, 'STYLE_APPROXIMATED', 'shape', 'The shape carries text, pictures or colours of its own that are not drawn.');
      const [first, ...rest] = made;
      if (first) elements.set(cell.id, first);
      for (const part of rest) extra(cell, part);
      const caption = label(cell, ctx);
      if (caption) {
        const text = add(ctx, freeLabel(caption, style, bounds, labelBox(drawioLabel(s, bounds, caption, style, false)), rotation, ctx.ids.resolveId(`${cell.id}:label`, 'label', ctx.diagnostics)));
        if (first) extra(cell, text); else elements.set(cell.id, text);
      }
      return;
    }
    const assetId = kind === 'image' && !iconReference ? imageAsset(ctx, s['image']?.replace(/^data:(image\/(?:png|jpeg|webp)),/, 'data:$1;base64,'), cell.node) : undefined;
    if (kind === 'image' && !assetId)
      kind = 'rectangle';
    let author: string | undefined;
    if (kind === 'sticky-note') {
      try { author = decodeURIComponent(s['sketchdrawAuthor'] ?? '') || 'Importiert'; }
      catch { author = 'Importiert'; warn(ctx, cell.node, 'STYLE_APPROXIMATED', 'sketchdrawAuthor', 'Invalid sticky-note author encoding was replaced.'); }
    }
    const importedLabel = label(cell, ctx);
    const importedText = kind === 'sticky-note' && s['sketchdrawListStyle'] === 'bullet'
      ? importedLabel.split('\n').map(line => line.replace(/^•\s?/, '')).join('\n')
      : importedLabel;
    // draw.io draws a rectangle with sharp corners unless it is rounded. A rectangle of the app has slightly soft
    // corners, so a cell that states its corners becomes a rounded rectangle with that radius, zero included.
    const rounded = plainBox && (s['rounded'] === '1' || s['rounded'] === '0');
    const outerStyle = styleOf(cell, ctx, rounded ? ROUNDED_SHOWN : NOTHING_SHOWN);
    if (rounded) outerStyle.cornerRadius = s['rounded'] === '1' ? cornerRadiusOf(s, bounds.width, bounds.height) : 0;
    // draw.io places text in the middle unless the style says otherwise. A shape of ours does the same without
    // the field and free text without it starts at the top, so only the difference is stored (#296).
    if (supportsVerticalAlign(kind) && !ownPicture) {
      const vertical = ['top', 'middle', 'bottom'].includes(s['verticalAlign'] ?? '') ? s['verticalAlign'] as 'top' | 'middle' | 'bottom' : 'middle';
      if (vertical !== (kind === 'text' ? 'top' : 'middle')) outerStyle.verticalAlign = vertical;
    }
    // A cell whose author placed the text with spacings shows it at that place (#314): inside the shape where the
    // canvas draws it there anyway, else as a free text on the shape. Free text is moved to where draw.io starts it.
    let frame = bounds, standalone: { x: number; y: number; width: number; height: number } | undefined;
    if (foreign && importedText && hasExplicitSpacing(s) && ['text', 'rectangle', 'ellipse', 'diamond', 'container'].includes(kind) && s['noLabel'] !== '1') {
      const drawn = drawioLabel(s, bounds, importedText, outerStyle, s['text'] === '1' || s['shape'] === 'text');
      if (kind === 'text') {
        frame = placed(bounds, labelBox(drawn), rotation);
        delete outerStyle.verticalAlign;
      }
      else {
        const inside = shapeAlignmentFor(drawn, bounds, kind === 'container');
        if (!inside) standalone = labelBox(drawn);
        else if (kind !== 'container') { if (inside === 'middle') delete outerStyle.verticalAlign; else outerStyle.verticalAlign = inside; }
      }
    }
    // A box that carries its text as a free text holds it as a container does, so both move together.
    if (standalone && kind === 'rectangle' && plainBox && rotation === 0) kind = 'container';
    const variant: ShapeVariant | undefined = shapeVariant ?? (kind !== 'rectangle' ? undefined : rounded ? 'rounded' : upright);
    if (kind === 'table' && importedText.length > DOMAIN_LIMITS.MAX_TEXT_LENGTH)
      fail('LIMIT_EXCEEDED', 'Table text exceeds the document text limit.');
    const tableRows = kind === 'table' ? importedText.split('\n').map(row => row.split('\t')) : undefined;
    const columnCount = tableRows?.reduce((maximum, row) => Math.max(maximum, row.length), 1) ?? 0;
    if (tableRows && tableRows.length * columnCount > MAX_TABLE_CELLS)
      fail('LIMIT_EXCEEDED', `Table exceeds the ${MAX_TABLE_CELLS}-cell limit.`);
    if (tableRows && importedText.length + tableRows.reduce((padding, row) => padding + columnCount - row.length, 0) > DOMAIN_LIMITS.MAX_TEXT_LENGTH)
      fail('LIMIT_EXCEEDED', 'Padded table text exceeds the document text limit.');
    const table = tableRows ? createTableDocument(tableRows.length, columnCount) : undefined;
    const cellFill = table ? tableColor(outerStyle.fill, '#ffffff', cell, ctx, 'fillColor') : undefined;
    const cellInk = table ? tableColor(outerStyle.textColor ?? '#000000', '#000000', cell, ctx, 'fontColor') : undefined;
    if (table) table.cells.forEach((entry, cellIndex) => {
      const rowIndex = Math.floor(cellIndex / table.columns.length); const columnIndex = cellIndex % table.columns.length;
      entry.text = tableRows![rowIndex]?.[columnIndex] ?? '';
      entry.style = { fill: cellFill!, color: cellInk!, fontSize: outerStyle.fontSize, fontFamily: outerStyle.fontFamily ?? 'sans', fontWeight: outerStyle.fontWeight ?? 'normal', textDecoration: outerStyle.textDecoration === 'line-through' ? 'line-through' : 'none', listStyle: outerStyle.listStyle ?? 'none', textAlign: outerStyle.textAlign };
    });
    if (ownComponent && !ctx.document.componentSets.some(set => set.id === ownComponent.set.id))
      ctx.document.componentSets.push(JSON.parse(JSON.stringify(ownComponent.set)) as ComponentSet);
    const description = ownComponent ? safeDecode(s['sketchdrawDescription']) : undefined;
    const element = createElement(kind, { ...frame, id: ctx.ids.resolveId(cell.id, 'cell', ctx.diagnostics, { sourcePath: cell.node.path }), rotation: kind === 'container' ? 0 : rotation, style: outerStyle, ...(ownComponent ? { componentType: ownComponent.definition.type, label: ownComponent.definition.name, ...(description ? { description } : {}) } : {}), text: table ? tablePlainText(table) : standalone ? '' : importedText || (s['shape'] === 'image' && !assetId && !ownPicture && !iconReference ? 'Blocked image' : ''), ...(standalone ? { label: importedText } : {}), ...(table ? { table } : {}), ...(variant ? { shapeVariant: variant } : {}), ...(assetId ? { assetId } : {}), ...(author ? { author } : {}), ...(group ? { metadata: { [GROUP_METADATA_KEY]: group.id } } : iconReference ? { metadata: { [DRAWIO_LIBRARY_ICON_KEY]: iconReference } } : {}) });
    add(ctx, element, cell.wrapper ?? cell.node);
    elements.set(cell.id, element);
    if (standalone) {
      const text = add(ctx, freeLabel(importedText, outerStyle, bounds, standalone, rotation, ctx.ids.resolveId(`${cell.id}:label`, 'label', ctx.diagnostics)));
      if (kind === 'container') text.parentId = element.id;
      extra(cell, text, kind === 'container');
    }
  };
  for (const cell of cells.filter(c => c.vertex && !byId.get(c.parent ?? '')?.edge)) vertexOf(cell);
  for (const cell of cells.filter(c => c.edge)) {
    const origin = cell.parent ? world(byId.get(cell.parent)!) : { x: 0, y: 0 };
    const edgeStyle = styleOf(cell, ctx);
    const endpoints: Array<{
      point?: Point;
      binding?: Endpoint;
    }> = [];
    const waypointArray = cell.geometry && children(cell.geometry).find(n => named(n, 'Array') && n.attributes['as'] === 'points');
    const waypoints = waypointArray ? children(waypointArray).filter(n => named(n, 'mxPoint')).map(n => ({ x: number(n.attributes['x']) + origin.x, y: number(n.attributes['y']) + origin.y })) : [];
    const ends = ([['source', 'exit', 'sourcePoint'], ['target', 'entry', 'targetPoint']] as const).map(([attr, side, pointName]) => {
      const targetId = cell.node.attributes[attr], target = targetId ? elements.get(targetId) : undefined;
      // The connection point counts from the cell as draw.io sees it; its element can be smaller (a vector shape) or stand elsewhere (a placed text).
      const frame = target ? world(byId.get(targetId!)!) : undefined;
      const free = pointNode(cell.geometry, pointName);
      const anchorX = cell.style[`${side}X`], anchorY = cell.style[`${side}Y`];
      const stated = frame && anchorX !== undefined && anchorY !== undefined
        ? { x: number(anchorX) + number(cell.style[`${side}Dx`]) / frame.width, y: number(anchorY) + number(cell.style[`${side}Dy`]) / frame.height } : undefined;
      return { attr, targetId, target, frame, free: free ? { x: free.x + origin.x, y: free.y + origin.y } : undefined, stated };
    });
    const centre = (frame: { x: number; y: number; width: number; height: number }) => ({ x: frame.x + frame.width / 2, y: frame.y + frame.height / 2 });
    for (const [index, end] of ends.entries()) {
      const { attr, targetId, target, frame, free } = end;
      if (target && frame) {
        let stated = end.stated;
        if (!stated) {
          // draw.io lets such a line end on the outline, on the way to the next point of the line. The middle of
          // the shape would hide the line and its arrow under the shape.
          const other = ends[1 - index]!;
          const toward = (index === 0 ? waypoints[0] : waypoints.at(-1)) ?? (other.frame ? (other.stated ? { x: other.frame.x + other.stated.x * other.frame.width, y: other.frame.y + other.stated.y * other.frame.height } : centre(other.frame)) : other.free);
          stated = (toward && outlineAnchor(frame, target.kind, toward, cell.style['edgeStyle'] === 'orthogonalEdgeStyle' && !waypoints.length)) ?? { x: .5, y: .5 };
          warn(ctx, cell.node, 'ROUTING_APPROXIMATED', attr, 'Automatic terminal/perimeter routing uses the nearest point of the terminal outline.');
        }
        // draw.io writes anchors a little outside the shape (1.005, -0.007) when an arrow was dropped next to an
        // edge, and allows any offset. Such an end is put on the nearest point of the shape; it is no reason to
        // refuse the whole file.
        let anchor = { x: Math.min(1, Math.max(0, stated.x)), y: Math.min(1, Math.max(0, stated.y)) };
        if (anchor.x !== stated.x || anchor.y !== stated.y)
          warn(ctx, cell.node, 'ROUTING_APPROXIMATED', attr, 'Connection point outside its shape was moved onto the edge of the shape.');
        if (target.x !== frame.x || target.y !== frame.y || target.width !== frame.width || target.height !== frame.height) {
          const at = { x: frame.x + anchor.x * frame.width, y: frame.y + anchor.y * frame.height };
          anchor = { x: target.width > 0 ? Math.min(1, Math.max(0, (at.x - target.x) / target.width)) : .5, y: target.height > 0 ? Math.min(1, Math.max(0, (at.y - target.y) / target.height)) : .5 };
        }
        endpoints.push({ point: resolveAnchorWorldPoint(target, anchor), binding: { elementId: target.id, anchor } });
      }
      else if (free) {
        if (targetId)
          warn(ctx, cell.node, 'INVALID_REFERENCE', attr, 'Missing terminal detached using explicit free endpoint.');
        endpoints.push({ point: free });
      }
      else
        endpoints.push({});
    }
    if (!endpoints[0]!.point || !endpoints[1]!.point) {
      warn(ctx, cell.node, 'EDGE_ENDPOINT_UNRESOLVED', 'geometry', 'Unresolved edge becomes a labelled placeholder.');
      placeholder(ctx, cell.node, label(cell, ctx) || 'Unresolved edge');
      continue;
    }
    if (cell.style['edgeStyle'] && !['none', 'orthogonalEdgeStyle'].includes(cell.style['edgeStyle']))
      warn(ctx, cell.node, 'ROUTING_APPROXIMATED', 'edgeStyle', 'Stored waypoints are retained without executing a foreign router.');
    // draw.io bends a curved line towards its stored points: one point is the control point of a quadratic
    // curve, two are passed between them. The curve of the app has two control points; these give the same line
    // for one point and a line through the same middle for two.
    const from = endpoints[0]!.point!, to = endpoints[1]!.point!;
    const lean = (end: Point, toward: Point, share: number) => ({ x: end.x + (toward.x - end.x) * share, y: end.y + (toward.y - end.y) * share });
    const route = cell.style['curved'] !== '1' || waypoints.length < 1 || waypoints.length > 2 ? waypoints
      : waypoints.length === 1 ? [lean(from, waypoints[0]!, 2 / 3), lean(to, waypoints[0]!, 2 / 3)] : [lean(from, waypoints[0]!, 4 / 3), lean(to, waypoints[1]!, 4 / 3)];
    const element = pointsElement(ctx, [from, ...route, to], cell.node, edgeStyle, 'connector', ctx.ids.resolveId(cell.id, 'edge', ctx.diagnostics));
    element.connectorRouting = cell.style['curved'] === '1' ? 'curved' : cell.style['edgeStyle'] === 'orthogonalEdgeStyle' ? 'elbowed' : 'straight';
    element.startMarker = markerOf(cell.style, 'start');
    element.endMarker = markerOf(cell.style, 'end');
    if (endpoints[0]!.binding)
      element.from = endpoints[0]!.binding;
    if (endpoints[1]!.binding)
      element.to = endpoints[1]!.binding;
    if (cell.value) {
      element.text = label(cell, ctx);
      // draw.io gives the place of the text as -1 (start) to 1 (end) along the line, with an offset beside it.
      const along = Math.min(1, Math.max(-1, number(cell.geometry?.attributes['x']))), beside = pointNode(cell.geometry, 'offset');
      const placement = !beside ? undefined : beside.y <= -6 ? 'above' : beside.x >= 10 ? 'right' : undefined;
      element.metadata = { ...element.metadata, ...(along ? { [CONNECTOR_LABEL_POSITION_KEY]: String(Math.round((along + 1) / 2 * 1000) / 1000) } : {}), ...(placement ? { [CONNECTOR_LABEL_PLACEMENT_KEY]: placement } : {}) };
    }
    elements.set(cell.id, element);
  }
  for (const cell of cells.filter(c => c.vertex && byId.get(c.parent ?? '')?.edge)) {
    const edge = elements.get(cell.parent!);
    if (!edge?.points) {
      warn(ctx, cell.node, 'EDGE_ENDPOINT_UNRESOLVED', 'parent', 'Edge label has no resolved edge.');
      placeholder(ctx, cell.node, label(cell, ctx));
      continue;
    }
    // draw.io places such a cell on the line: -1 is its start, 1 its end, and the offset leads from that point to
    // the top left corner of the cell.
    const along = (Math.min(1, Math.max(-1, number(cell.geometry?.attributes['x']))) + 1) / 2, at = pointAlong(edge.points, along), offset = pointNode(cell.geometry, 'offset') ?? { x: 0, y: 0 };
    const width = number(cell.geometry?.attributes['width']), height = number(cell.geometry?.attributes['height']);
    if (width > 0 && height > 0) {
      cell.world = { x: edge.x + at.x + offset.x, y: edge.y + at.y + offset.y, width, height };
      vertexOf(cell);
      continue;
    }
    warn(ctx, cell.node, 'TEXT_BOUNDS_APPROXIMATED', 'geometry', 'Edge label without a size is centred on its point of the line.');
    const style = styleOf(cell, ctx), text = label(cell, ctx), lines = text.split('\n');
    const box = { width: Math.ceil(Math.max(1, ...lines.map(line => line.length)) * style.fontSize * .6) + 2, height: Math.ceil(lines.length * style.fontSize * 1.25 + 8) };
    const e = createElement('text', { id: ctx.ids.resolveId(cell.id, 'label', ctx.diagnostics), x: edge.x + at.x + offset.x - box.width / 2, y: edge.y + at.y + offset.y - lines.length * style.fontSize * .625, ...box, text, style: { ...style, textAlign: 'center' } });
    add(ctx, e, cell.node);
    elements.set(cell.id, e);
  }
  for (const cell of cells) {
    const el = elements.get(cell.id), parent = elements.get(cell.parent ?? '');
    if (parent?.kind !== 'container') continue;
    if (el) el.parentId = parent.id;
    for (const part of extras.get(cell.id) ?? []) if (!part.inside) part.element.parentId = parent.id;
  }
  // Match the source cell stacking order; placeholders retain their insertion order at the end. What a cell became
  // besides its first element follows that element directly.
  const order = new Map<string | undefined, number>(cells.map((c, i) => [elements.get(c.id)?.id, i]));
  cells.forEach((c, i) => (extras.get(c.id) ?? []).forEach((part, at, all) => order.set(part.element.id, i + (at + 1) / (all.length + 1))));
  const imported = ctx.document.elements.splice(firstOfPage).sort((a, b) => (order.get(a.id) ?? cells.length) - (order.get(b.id) ?? cells.length));
  ctx.document.elements.push(...imported);
  return undefined;
}
export function importDrawio(xml: string, options: DrawioImportOptions = {}): InteropImportResult { return importBoundary(() => convertDrawio(xml, options)); }
