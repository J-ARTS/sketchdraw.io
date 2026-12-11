import { alignedTextTop, annotationPlainText, connectorLabelCentre, connectorLabelSize, containerCornerRadius, polygonCornerRadius, ROUNDED_POLYGON_VARIANTS, roundedCornerRadius, roundedPolygonOutline, TEXT_CHAR_WIDTH, isTicketCard, readTicketCard, TICKET_CARD_COLORS, TICKET_CARD_TYPE, ticketCardFetchedText, ticketCardLayout, ticketCardPlainText, connectorEndMarker, tablePlainText, extractPage, connectorPathData, connectorRouting, connectorStartMarker, effectiveShapeVariant, SHAPE_PATHS, SHAPE_TEXT_SIDE_INSET, supportsVerticalAlign, TEXT_LINE_HEIGHT, validateDocument, verticalAlignOf, verticalTextInset, visibleLineCount, wrapTextLines } from '../domain';
import type { ComponentDefinition, ComponentSet, ConnectorMarker, Point, SketchDocument, SketchElement } from '../domain';
import { validateAndSerializeDocument } from '../domain/validation';
import { resolveAnchorWorldPoint, syncConnectorEndpoints } from '../domain/geometry';
import { mergeLayout } from '../domain/table-merge';
import { resolveCatalogIcon, type SafeSvgElementNode } from '../catalog/icon';
import { awsGroupOf, builtInComponentSets, CLOUD_CARD_EXPORT_COLORS, CLOUD_CARD_PROVIDER_SIZE, CLOUD_CARD_TITLE_SIZE, cloudCardLayout, cloudCardUsesThemeSurface, cloudProviderLabel, cloudProviderOf, figureLayout, groupChrome, groupTileSvg, isCloudCard, isIconFigure, isResourceCard, resourceCardIconType, resourceCardLayout, resourceCardLines, resourceCardLinks, RESOURCE_CARD_TEXT_COLOR, type CloudCardLayout } from '../catalog';
import { DiagnosticCollector, XmlOutputBuilder, escapeXmlAttr, escapeXmlText, hasWarningDiagnostics, sanitizeXml10Text } from './diagnostics';
import { SVG_NS, OWN_NS, color, CURRENT_PROJECTION, encodeEnvelope, type ProjectionVersion } from './common';
import { parseXmlDocument } from './xml';
import { encodeBytesToBase64 } from './compression';
import { InteropError, type InteropEmbeddedFont, type InteropExportOptions, type InteropExportResult, type InteropFontFamily, type InteropFontNeed, type InteropFormat } from './types';
const n = (v: number): string => String(Object.is(v, -0) ? 0 : v);
export function worldPoint(el: SketchElement, point: Point): Point {
  return resolveAnchorWorldPoint({ ...el, width: 2, height: 2, x: el.x + el.width / 2 - 1, y: el.y + el.height / 2 - 1 }, { x: (point.x - el.width / 2) / 2 + 0.5, y: (point.y - el.height / 2) / 2 + 0.5 });
}
function diagnostic(d: DiagnosticCollector, el: SketchElement | undefined, code: string, message: string, warning = true) {
  d.add({ code, elementId: el?.id, property: 'projection', severity: warning ? 'warning' : 'info', effect: warning ? 'approximated' : 'preserved-as-data', message });
}
function safeColor(v: string, d: DiagnosticCollector, el: SketchElement): string {
  return color(v, '#000000', () => diagnostic(d, el, 'STYLE_APPROXIMATED', 'Unsafe or unsupported color replaced with black.'));
}
function safeTextColor(el: SketchElement, d: DiagnosticCollector): string {
  return safeColor(el.style.textColor ?? el.style.stroke, d, el);
}
function xmlText(value: string, d: DiagnosticCollector, el?: SketchElement): string {
  return sanitizeXml10Text(value, d, { elementId: el?.id });
}
function attrs(values: Record<string, string | number | undefined>): string {
  return Object.entries(values).filter(([, v]) => v !== undefined).map(([k, v]) => ` ${k}="${escapeXmlAttr(String(v))}"`).join('');
}
function svgPaint(el: SketchElement, d: DiagnosticCollector): string {
  return attrs({ stroke: safeColor(el.style.stroke, d, el), fill: safeColor(el.style.fill, d, el), 'stroke-width': el.style.strokeWidth, opacity: el.style.opacity,
    ...(el.style.strokeDash === 'solid' ? {} : { 'stroke-dasharray': el.style.strokeDash === 'dotted' ? '2 4' : '8 6' }) });
}
type FontFamilies = Readonly<Record<InteropFontFamily, string>>;
const SVG_FONT_FAMILY: FontFamilies = { sans: 'Inter, sans-serif', mono: 'JetBrains Mono, monospace', roboto: 'Roboto, sans-serif', scribbled: 'Caveat, cursive' };
/**
 * The fonts of picture 5 (#316): the names and the order the canvas asks for, so a character a font lacks (an
 * arrow, a bullet) comes from the same replacement font as on the canvas. The first name is the one the font files
 * of a picture are embedded under; the second is the name the font has when it is installed.
 */
export const CANVAS_FONT_FAMILY: FontFamilies = { sans: 'Inter Variable, Inter, system-ui, sans-serif', mono: 'JetBrains Mono Variable, JetBrains Mono, ui-monospace, monospace', roboto: 'Roboto Variable, Roboto, system-ui, sans-serif', scribbled: 'Caveat Variable, Caveat, cursive' };
/** The name the font files of a picture are embedded under, per font of an element style. */
const EMBEDDED_FONT_NAME: FontFamilies = { sans: 'Inter Variable', mono: 'JetBrains Mono Variable', roboto: 'Roboto Variable', scribbled: 'Caveat Variable' };
/** The fonts of the picture that is being drawn; `nativeSvg` sets them for its picture number and puts them back. */
let fontFamilies: FontFamilies = SVG_FONT_FAMILY;
const DRAWIO_FONT_FAMILY = { sans: 'sans-serif', mono: 'monospace', roboto: 'Roboto, sans-serif', scribbled: 'Caveat, cursive' } as const;
/** The text an element shows. Up to SVG picture 1 and draw.io picture 2 an emptied text fell back to the label. */
const shownText = (el: SketchElement, legacyLabel: boolean): string => legacyLabel ? el.text || el.label || '' : el.text ?? el.label ?? '';
/**
 * Whether the text of an element is plain text inside its box: a shape or free text. Parts of a sequence diagram
 * that draw their own text (fragment titles, dividers, actors) are not.
 */
function hasPlacedText(el: SketchElement): boolean {
  if (!supportsVerticalAlign(el.kind)) return false;
  const part = el.metadata?.['sequence:role'];
  return !(part === 'fragment' || part === 'divider' || (part === 'head' && el.metadata?.['sequence:head'] === 'actor'));
}
/**
 * Text of a shape or of free text as the canvas draws it (#277, #296): broken into the same lines, 8 px from the
 * side it is aligned to, at the top, in the middle or at the bottom, 1.25 line height. Pictures 1 and 2 wrote it
 * unbroken into the upper left corner.
 */
function placedText(el: SketchElement, plainText: string, d: DiagnosticCollector): string {
  const font = el.style.fontSize, align = el.style.textAlign, free = el.kind === 'text';
  const lines = wrapTextLines(xmlText(plainText, d, el), el.width, font, free ? 0 : 2 * SHAPE_TEXT_SIDE_INSET)
    .slice(0, visibleLineCount(el.height, font))
    .map(line => el.style.listStyle === 'bullet' && line.text !== '' ? `• ${line.text}` : line.text);
  const x = align === 'center' ? el.width / 2 : align === 'right' ? el.width - SHAPE_TEXT_SIDE_INSET : free ? 0 : SHAPE_TEXT_SIDE_INSET;
  const step = font * TEXT_LINE_HEIGHT;
  const y = alignedTextTop(verticalAlignOf(el), el.height, lines.length * step, verticalTextInset(el.kind)) + font * .93;
  return `<text${attrs({ x, y, 'font-size': font, 'font-family': fontFamilies[el.style.fontFamily ?? 'sans'], 'font-weight': el.style.fontWeight ?? 'normal', 'text-decoration': el.style.textDecoration ?? 'none', 'font-style': el.style.fontStyle === 'italic' ? 'italic' : undefined, 'text-anchor': align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start', stroke: 'none', fill: safeTextColor(el, d), opacity: el.style.opacity, 'xml:space': 'preserve' })}>${lines.map((line, i) => `<tspan${attrs({ x, y: y + i * step })}>${escapeXmlText(line)}</tspan>`).join('')}</text>`;
}
/**
 * How far the baseline of a font lies below the top of its line, as a share of the font size (the ascent of the
 * fonts the app ships). The canvas hangs a line of text from its top; the picture names the baseline instead, which
 * every program that reads SVG understands. A browser rounds this distance to whole pixels, so the picture does too.
 */
const FONT_ASCENT = { sans: 0.96875, mono: 1.02, roboto: 0.927734375, scribbled: 0.96 } as const;
/** The colour the canvas shows behind a text on a line and inside an open line end; the picture has no paper. */
const PICTURE_PAPER = '#ffffff';
/** Line and fill of an element as the canvas sets them (picture 5): round line ends and corners, its dash patterns. */
function canvasPaint(el: SketchElement, d: DiagnosticCollector, fill = true): string {
  const group = awsGroupOf(el), line = el.style.strokeDash, unit = Math.max(1, el.style.strokeWidth);
  // AWS group frames (#143) carry draw.io's fine dash pattern, scaled by the line width.
  const dash = line === 'solid' ? undefined : group ? (line === 'dotted' ? `${unit} ${3 * unit}` : `${3 * unit} ${3 * unit}`) : line === 'dotted' ? '2 5' : '8 6';
  return attrs({ stroke: safeColor(el.style.stroke, d, el), fill: fill ? safeColor(el.style.fill, d, el) : 'none', 'stroke-width': el.style.strokeWidth, 'stroke-dasharray': dash, 'stroke-linecap': group ? 'butt' : 'round', 'stroke-linejoin': group ? 'miter' : 'round' });
}
/** Whether the canvas writes the text of an element as plain lines inside its box (picture 5). */
function hasCanvasText(el: SketchElement): boolean {
  if (['connector', 'frame', 'image', 'annotation', 'table', 'web-embed'].includes(el.kind)) return false;
  const part = el.metadata?.['sequence:role'];
  return !(part === 'fragment' || part === 'divider' || (part === 'head' && el.metadata?.['sequence:head'] === 'actor'));
}
/**
 * The text of an element as the canvas draws it (picture 5, #316): the same lines, the same place for every kind of
 * element, the line height of the canvas, and cut off at the box of the element. `clip` names that box.
 */
function canvasText(el: SketchElement, plainText: string, d: DiagnosticCollector, clip: string): string {
  const font = el.style.fontSize, align = el.style.textAlign, sticky = el.kind === 'sticky-note';
  const group = awsGroupOf(el), chrome = group ? groupChrome(group, el.width, font) : null, iconFigure = isIconFigure(el);
  const inset = chrome ? chrome.label.left + (el.width - chrome.label.right) : sticky ? 40 : el.kind === 'text' || iconFigure ? 0 : 2 * SHAPE_TEXT_SIDE_INSET;
  // Group labels and the labels of free-standing symbols count on narrower characters, like draw.io.
  const lines = wrapTextLines(xmlText(plainText, d, el), el.width, font, inset, group || iconFigure ? .55 : TEXT_CHAR_WIDTH)
    .slice(0, visibleLineCount(el.height - (sticky ? 68 : 0), font))
    .map(line => el.style.listStyle === 'bullet' && line.text !== '' ? `• ${line.text}` : line.text);
  const step = font * TEXT_LINE_HEIGHT;
  const figure = iconFigure ? figureLayout(el, lines.length) : null;
  const x = chrome ? (align === 'center' ? (chrome.label.left + chrome.label.right) / 2 : align === 'right' ? chrome.label.right : chrome.label.left)
    : align === 'center' ? el.width / 2 : align === 'right' ? el.width - (sticky ? 20 : SHAPE_TEXT_SIDE_INSET) : el.kind === 'text' ? 0 : sticky ? 20 : SHAPE_TEXT_SIDE_INSET;
  const top = chrome ? chrome.label.top : sticky ? 20 : el.kind === 'container' ? 8 : figure ? figure.labelTop : el.kind === 'component' ? el.height * .58
    : alignedTextTop(verticalAlignOf(el), el.height, lines.length * step, verticalTextInset(el.kind));
  const y = top + Math.round(FONT_ASCENT[el.style.fontFamily ?? 'sans'] * font);
  return `<text${attrs({ 'clip-path': `url(#${clip})`, fill: safeTextColor(el, d), 'font-size': font, 'font-family': fontFamilies[el.style.fontFamily ?? 'sans'], 'font-weight': el.style.fontWeight ?? 'normal', 'text-decoration': el.style.textDecoration ?? 'none', 'font-style': el.style.fontStyle === 'italic' ? 'italic' : undefined, 'text-anchor': align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start' })}>${lines.map((line, i) => `<tspan${attrs({ x, y: y + i * step })}>${escapeXmlText(line)}</tspan>`).join('')}</text>`;
}
/** The text of a connector as the canvas draws it (picture 5): on its place along the line, on a field that covers the line. */
function canvasConnectorText(el: SketchElement, d: DiagnosticCollector): string {
  const text = shownText(el, false);
  if (text === '') return '';
  const size = connectorLabelSize(text, el.style.fontSize), centre = connectorLabelCentre(el);
  const field = `<rect${attrs({ x: centre.x - size.width / 2, y: centre.y - size.height / 2, width: size.width, height: size.height, rx: 4, fill: PICTURE_PAPER })}/>`;
  return `${field}<text${attrs({ x: centre.x, fill: safeTextColor(el, d), 'font-size': el.style.fontSize, 'font-family': fontFamilies[el.style.fontFamily ?? 'sans'], 'text-anchor': 'middle', 'dominant-baseline': 'central' })}>${size.lines.map((line, i) => `<tspan${attrs({ x: centre.x, y: centre.y + (i - (size.lines.length - 1) / 2) * size.lineHeight })}>${escapeXmlText(xmlText(line, d, el))}</tspan>`).join('')}</text>`;
}
/** A line end as the canvas draws it (picture 5). An open end is filled with the fill of the line, or with paper. */
function canvasMarker(id: string, marker: ConnectorMarker, stroke: string, fill: string, width: number): string {
  if (marker === 'none') return '';
  const box = (w: number, h: number, refX: number) => `id="${id}" markerWidth="${w}" markerHeight="${h}" refX="${refX}" refY="${h / 2}" orient="auto-start-reverse" markerUnits="userSpaceOnUse"`;
  const line = `fill="none" stroke="${escapeXmlAttr(stroke)}" stroke-width="${n(Math.max(1.5, width))}"`;
  const solid = `fill="${escapeXmlAttr(stroke)}" stroke="${escapeXmlAttr(stroke)}"`;
  const open = (colour: string) => `fill="${escapeXmlAttr(colour)}" stroke="${escapeXmlAttr(stroke)}" stroke-width="${n(Math.max(1, width * .75))}"`;
  const ring = (cx: number) => `<circle cx="${cx}" cy="7" r="3.5" fill="${PICTURE_PAPER}" stroke="${escapeXmlAttr(stroke)}" stroke-width="${n(Math.max(1.5, width))}"/>`;
  switch (marker) {
    case 'line-arrow': return `<marker ${box(12, 12, 10)}><path d="M2 1.5 L10 6 L2 10.5" ${line}/></marker>`;
    case 'solid-arrow': case 'solid-triangle': return `<marker ${box(12, 12, 10)}><path d="M1 1 L11 6 L1 11 Z" ${solid}/></marker>`;
    case 'triangle': return `<marker ${box(12, 12, 10)}><path d="M1 1 L11 6 L1 11 Z" ${open(fill)}/></marker>`;
    case 'reverse-triangle': return `<marker ${box(14, 14, 11)}><path d="M11 1 L1 7 L11 13 Z" ${open(PICTURE_PAPER)}/></marker>`;
    case 'circle': return `<marker ${box(12, 12, 10)}><circle cx="6" cy="6" r="4.5" ${open(fill)}/></marker>`;
    case 'solid-circle': return `<marker ${box(12, 12, 10)}><circle cx="6" cy="6" r="4.5" ${solid}/></marker>`;
    case 'diamond': return `<marker ${box(14, 14, 12)}><path d="M1 7 L7 1 L13 7 L7 13 Z" ${open(fill)}/></marker>`;
    case 'exactly-one': return `<marker ${box(18, 14, 14)}><path d="M7 2V12M14 2V12" ${line}/></marker>`;
    case 'many': return `<marker ${box(18, 14, 15)}><path d="M5 7H9M9 7L15 1M9 7L15 7M9 7L15 13" ${line}/></marker>`;
    case 'zero-or-one': return `<marker ${box(18, 14, 13)}>${ring(5)}<path d="M13 2V12" ${line}/></marker>`;
    case 'zero-or-many': return `<marker ${box(20, 14, 17)}>${ring(4.5)}<path d="M8 7H11M11 7L17 1M11 7L17 7M11 7L17 13" ${line}/></marker>`;
    case 'one-or-many': return `<marker ${box(20, 14, 17)}><path d="M5 2V12M8 7H11M11 7L17 1M11 7L17 7M11 7L17 13" ${line}/></marker>`;
  }
}
function nativeText(el: SketchElement, d: DiagnosticCollector, legacyLabel = false, placed = false, earlyComponents = false): string {
  // An emptied text stays empty; the label stands in only where no text was set (#258).
  const plainText = shownText(el, legacyLabel);
  if (placed && hasPlacedText(el)) {
    if (plainText === '') return '';
    diagnostic(d, el, 'FONT_RENDERING_DEPENDENT', 'Editable text depends on fonts available in the receiving application.');
    return placedText(el, plainText, d);
  }
  const visibleText = el.style.listStyle === 'bullet'
    ? plainText.split('\n').map(line => line ? `• ${line}` : line).join('\n')
    : plainText;
  if (visibleText === '')
    return '';
  diagnostic(d, el, 'FONT_RENDERING_DEPENDENT', 'Editable text depends on fonts available in the receiving application.');
  const font = el.style.fontSize, align = el.kind === 'connector' ? 'center' : el.style.textAlign;
  const group = awsGroupOf(el);
  // A component with a small symbol (service, database, queue …) has its symbol centred at the top and its text in
  // the lower half, 8 px from the side, as the canvas draws it. Picture 1 wrote the text over the symbol.
  const plainComponent = !legacyLabel && !earlyComponents && el.kind === 'component' && !isIconFigure(el) && !group;
  const inset = el.kind === 'sticky-note' ? 20 : plainComponent ? 8 : 0;
  const label = group ? groupChrome(group, el.width, font).label : null;
  const x = label ? (align === 'center' ? (label.left + label.right) / 2 : align === 'right' ? label.right : label.left) : align === 'center' ? el.width / 2 : align === 'right' ? el.width - inset : inset;
  // A free-standing symbol (isometric icons) carries its label below the symbol.
  const figure = isIconFigure(el) ? figureLayout(el, visibleText.split('\n').length) : null;
  const y = label ? label.top + font * .93 : figure ? figure.labelTop + font * .93 : el.kind === 'connector' ? el.height / 2 : plainComponent ? el.height * .58 + font * .93 : font + inset;
  const text = xmlText(visibleText, d, el);
  return `<text${attrs({ x, y, 'font-size': font, 'font-family': fontFamilies[el.style.fontFamily ?? 'sans'], 'font-weight': el.style.fontWeight ?? 'normal', 'text-decoration': el.style.textDecoration ?? 'none', 'font-style': el.style.fontStyle === 'italic' ? 'italic' : undefined, 'text-anchor': align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start', ...(el.kind === 'connector' ? { 'dominant-baseline': 'middle', 'paint-order': 'stroke', stroke: '#ffffff', 'stroke-width': 8, 'stroke-linejoin': 'round' } : { stroke: 'none' }), fill: safeTextColor(el, d), opacity: el.style.opacity, 'xml:space': 'preserve' })}>${text.split('\n').map((line, i) => `<tspan${attrs({ x, y: y + i * font * 1.2 })}>${escapeXmlText(line)}</tspan>`).join('')}</text>`;
}
function stickyAuthor(el: SketchElement, d: DiagnosticCollector, canvas = false): string {
  if (el.kind !== 'sticky-note' || !el.author) return '';
  // Picture 5 thins the fill of the name as the canvas does; thinning the whole text blends its edges differently.
  if (canvas)
    return `<text${attrs({ x: 20, y: el.height - 20, fill: safeTextColor(el, d), 'fill-opacity': .82, 'font-size': Math.max(12, el.style.fontSize * .72), 'font-family': fontFamilies[el.style.fontFamily ?? 'sans'] })}>${escapeXmlText(xmlText(el.author, d, el))}</text>`;
  return `<text${attrs({ x: 20, y: el.height - 20, 'font-size': Math.max(12, el.style.fontSize * .72), 'font-family': fontFamilies[el.style.fontFamily ?? 'sans'], fill: safeTextColor(el, d), opacity: el.style.opacity * .82 })}>${escapeXmlText(xmlText(el.author, d, el))}</text>`;
}
function annotationSvgContent(el: SketchElement, d: DiagnosticCollector): string {
  if (el.kind !== 'annotation' || !el.annotation) return '';
  diagnostic(d, el, 'FONT_RENDERING_DEPENDENT', 'Formatted annotation text depends on fonts available in the receiving application.');
  const base = el.style.fontSize;
  let y = 28;
  let numbered = 0;
  return el.annotation.blocks.map((block) => {
    const size = block.type === 'heading-1' ? base * 1.8 : block.type === 'heading-2' ? base * 1.5 : block.type === 'heading-3' ? base * 1.28 : block.type === 'heading-4' ? base * 1.12 : base;
    const weight = block.type.startsWith('heading-') ? 700 : 400;
    if (block.type === 'numbered') numbered += 1; else numbered = 0;
    const prefix = block.type === 'bullet' ? '• ' : block.type === 'numbered' ? `${numbered}. ` : block.type === 'quote' ? '❝ ' : '';
    y += size;
    const runs = block.runs.map((run, index) => `<tspan${attrs({ ...(index === 0 ? { x: 28 } : {}), 'font-weight': run.bold ? 700 : undefined, 'font-style': run.italic ? 'italic' : undefined, 'text-decoration': run.underline ? 'underline' : undefined, fill: run.color ? safeColor(run.color, d, el) : undefined })}>${index === 0 ? escapeXmlText(prefix) : ''}${escapeXmlText(xmlText(run.text, d, el))}</tspan>`).join('');
    const output = `<text${attrs({ x: 28, y, 'font-size': size, 'font-family': fontFamilies[el.style.fontFamily ?? 'sans'], 'font-weight': weight, fill: safeTextColor(el, d), opacity: el.style.opacity })}>${runs}</text>`;
    y += size * .65;
    return output;
  }).join('');
}
/**
 * The grid of a table. Merged cells (#197) are drawn as the canvas draws them, once and over their whole region,
 * with the text and format of their top left cell; the cells below a merge are not drawn (#287). Up to SVG
 * picture 2 every cell was drawn, which showed the text a merge hides.
 */
function tableSvgContent(el: SketchElement, d: DiagnosticCollector, merged: boolean): string {
  if (el.kind !== 'table' || !el.table) return '';
  diagnostic(d, el, 'FONT_RENDERING_DEPENDENT', 'Table text depends on fonts available in the receiving application.');
  const table = el.table;
  const totalWidth = table.columns.reduce((sum, column) => sum + column.width, 0) || 1;
  const totalHeight = table.rows.reduce((sum, row) => sum + row.height, 0) || 1;
  const widths = table.columns.map(column => el.width * column.width / totalWidth);
  const heights = table.rows.map(row => el.height * row.height / totalHeight);
  const merges = merged ? mergeLayout(el, table) : null;
  let y = 0;
  return table.rows.map((row, rowIndex) => {
    let x = 0;
    const output = table.columns.map((column, columnIndex) => {
      const cell = table.cells.find((entry) => entry.rowId === row.id && entry.columnId === column.id)!;
      const region = merges?.anchors.get(cell.id);
      const width = region ? widths.slice(columnIndex, columnIndex + region.columnSpan).reduce((sum, value) => sum + value, 0) : widths[columnIndex]!;
      const height = region ? heights.slice(rowIndex, rowIndex + region.rowSpan).reduce((sum, value) => sum + value, 0) : heights[rowIndex]!;
      if (merges?.covered.has(cell.id)) { x += widths[columnIndex]!; return ''; }
      const align = cell.style.textAlign; const tx = align === 'center' ? x + width / 2 : align === 'right' ? x + width - 10 : x + 10;
      const value = cell.style.listStyle === 'bullet' && cell.text ? `• ${cell.text}` : cell.text;
      const markup = `<rect${attrs({ x, y, width, height, fill: safeColor(cell.style.fill, d, el), stroke: '#cbd5e1', 'stroke-width': 1 })}/>${value ? `<text${attrs({ x: tx, y: y + 10 + cell.style.fontSize, fill: safeColor(cell.style.color, d, el), 'font-size': cell.style.fontSize, 'font-family': fontFamilies[cell.style.fontFamily], 'font-weight': cell.style.fontWeight, 'text-decoration': cell.style.textDecoration, 'text-anchor': align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start' })}>${escapeXmlText(xmlText(value, d, el))}</text>` : ''}`;
      x += widths[columnIndex]!; return markup;
    }).join('');
    y += heights[rowIndex]!; return output;
  }).join('');
}
/** The text of a table as its cells show it: a cell below a merge shows nothing (#287). */
function visibleTableText(el: SketchElement): string {
  if (!el.table) return el.text ?? '';
  const covered = mergeLayout(el, el.table).covered;
  if (!covered.size) return tablePlainText(el.table);
  return tablePlainText({ ...el.table, cells: el.table.cells.map(cell => covered.has(cell.id) ? { ...cell, text: '' } : cell) });
}
/** What the SVG export needs to draw the card of a cloud component like the canvas does, or null for any other element. */
function cloudCardExport(el: SketchElement, componentSets: readonly ComponentSet[], d: DiagnosticCollector, definitionByType?: ReadonlyMap<string, ComponentDefinition>): { layout: CloudCardLayout; fill: string; stroke: string; text: string; providerText: string; titleColor: string } | null {
  if (!isCloudCard(el, componentSets)) return null;
  const provider = cloudProviderOf(el, componentSets)!;
  const definition = el.componentType ? (definitionByType ? definitionByType.get(el.componentType) : componentSets.flatMap(set => set.components).find(c => c.type === el.componentType)) : undefined;
  const layout = cloudCardLayout(el, (el.text ?? el.label) || definition?.name || 'Component');
  const themed = cloudCardUsesThemeSurface(el, definition);
  const fontFamily = fontFamilies[el.style.fontFamily ?? 'sans'];
  const titleFill = el.style.textColor ? safeColor(el.style.textColor, d, el) : CLOUD_CARD_EXPORT_COLORS.text;
  const title = layout.title.lines.map((line, index) => `<tspan${attrs({ x: layout.title.x, y: layout.title.y + index * layout.title.lineHeight })}>${escapeXmlText(xmlText(line, d, el))}</tspan>`).join('');
  const titleText = `<text${attrs({ 'font-size': CLOUD_CARD_TITLE_SIZE, 'font-family': fontFamily, 'font-weight': 650, 'text-anchor': 'middle', fill: titleFill, opacity: el.style.opacity })}>${title}</text>`;
  const providerText = `<text${attrs({ x: layout.title.x, y: layout.providerY, 'font-size': CLOUD_CARD_PROVIDER_SIZE, 'font-family': fontFamily, 'font-weight': 500, 'text-anchor': 'middle', fill: CLOUD_CARD_EXPORT_COLORS.provider, opacity: el.style.opacity })}>${escapeXmlText(cloudProviderLabel(provider))}</text>`;
  return {
    layout,
    fill: themed.fill ? CLOUD_CARD_EXPORT_COLORS.surface : safeColor(el.style.fill, d, el),
    stroke: themed.stroke ? CLOUD_CARD_EXPORT_COLORS.border : safeColor(el.style.stroke, d, el),
    text: `${titleText}${providerText}`,
    providerText,
    titleColor: titleFill,
  };
}
/** The resource card of SVG picture 1 (releases up to 0.1.8): one line per text. Only drawn to verify such a file. */
function resourceCardSvgContentV1(el: SketchElement, d: DiagnosticCollector): string {
  if (!isResourceCard(el)) return '';
  const fontFamily = fontFamilies[el.style.fontFamily ?? 'sans'];
  const titleSize = Math.max(14, el.style.fontSize);
  const descriptionSize = Math.max(10, el.style.fontSize * .65);
  const footerHeight = Math.max(28, Math.min(36, el.height * .24));
  const bodyHeight = Math.max(0, el.height - footerHeight);
  const iconSize = Math.max(28, Math.min(52, bodyHeight * .48, el.width * .16));
  const textX = 20 + iconSize + 18;
  const title = escapeXmlText(xmlText(el.text || el.label || 'Ressourcenkarte', d, el));
  const description = escapeXmlText(xmlText((el.description || 'BESCHREIBUNG').toUpperCase(), d, el));
  const links = resourceCardLinks(el);
  const linkMarkup = links.map((link, index) => {
    const width = el.width / links.length;
    const x = width * (index + .5);
    return `<a href="${escapeXmlAttr(link.url)}"><text${attrs({ x, y: el.height - footerHeight / 2, 'font-size': Math.max(10, Math.min(14, descriptionSize)), 'font-family': fontFamily, 'font-weight': 650, 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: '#2563eb' })}>${escapeXmlText(xmlText(link.label.toUpperCase(), d, el))}</text></a>`;
  }).join('');
  return `<text${attrs({ x: textX, y: bodyHeight / 2 - Math.max(5, titleSize * .25), 'font-size': titleSize, 'font-family': fontFamily, 'font-weight': 600, 'dominant-baseline': 'central', fill: safeTextColor(el, d) })}>${title}</text><text${attrs({ x: textX, y: bodyHeight / 2 + Math.max(16, titleSize * .85), 'font-size': descriptionSize, 'font-family': fontFamily, 'font-weight': 500, 'dominant-baseline': 'central', fill: safeTextColor(el, d), 'fill-opacity': .55 })}>${description}</text>${linkMarkup}`;
}
/** Where SVG picture 1 put the icon of a resource card. */
function legacyResourceCardIcon(el: SketchElement): { iconSize: number; icon: Point } {
  const footerHeight = Math.max(28, Math.min(36, el.height * .24));
  const iconSize = Math.max(28, Math.min(52, (el.height - footerHeight) * .48, el.width * .16));
  return { iconSize, icon: { x: 20, y: Math.max(10, (el.height - footerHeight - iconSize) / 2) } };
}
function resourceCardSvgContent(el: SketchElement, d: DiagnosticCollector, withoutTitle = false): string {
  if (!isResourceCard(el)) return '';
  // The same layout as on the canvas: several lines per text (#254) and both looks of the card (#257).
  const layout = resourceCardLayout(el);
  const dashed = layout.look === 'dashed';
  const fontFamily = fontFamilies[el.style.fontFamily ?? 'sans'];
  // Without a chosen text colour the card is written in black, as on the canvas (#189), not in its frame colour.
  const fill = el.style.textColor ? safeColor(el.style.textColor, d, el) : RESOURCE_CARD_TEXT_COLOR;
  const lines = (block: typeof layout.title, values: string[]) => values.map((line, index) => `<tspan${attrs({ x: layout.textX, y: block.y + index * block.lineHeight })}>${escapeXmlText(xmlText(line, d, el))}</tspan>`).join('');
  const title = lines(layout.title, resourceCardLines(el.text || el.label || 'Ressourcenkarte'));
  const description = lines(layout.description, resourceCardLines(el.description || (dashed ? 'Beschreibung' : 'BESCHREIBUNG')).map((line) => dashed ? line : line.toUpperCase()));
  const links = resourceCardLinks(el);
  const linkSize = Math.max(10, Math.min(14, layout.description.fontSize));
  const linkMarkup = links.map((link, index) => {
    const width = layout.footer.width / links.length;
    const left = layout.footer.x + width * index;
    const y = layout.footer.y + layout.footer.height / 2;
    const text = dashed
      ? `<text${attrs({ x: left + 14, y, 'font-size': linkSize, 'font-family': fontFamily, 'font-weight': 500, 'dominant-baseline': 'central', fill })}>${escapeXmlText(xmlText(link.label, d, el))}</text>`
      : `<text${attrs({ x: left + width / 2, y, 'font-size': linkSize, 'font-family': fontFamily, 'font-weight': 650, 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: '#2563eb' })}>${escapeXmlText(xmlText(link.label.toUpperCase(), d, el))}</text>`;
    return `<a href="${escapeXmlAttr(link.url)}">${text}</a>`;
  }).join('');
  return `${withoutTitle ? '' : `<text${attrs({ 'font-size': layout.title.fontSize, 'font-family': fontFamily, 'font-weight': 600, 'dominant-baseline': 'central', fill })}>${title}</text>`}<text${attrs({ 'font-size': layout.description.fontSize, 'font-family': fontFamily, 'font-weight': 500, 'dominant-baseline': 'central', fill })}>${description}</text>${linkMarkup}`;
}
const DRAWIO_MARKER: Readonly<Record<ConnectorMarker, string>> = {
  none: 'none', 'line-arrow': 'open', 'solid-arrow': 'classic', triangle: 'block',
  'solid-triangle': 'block',
  // diagrams.net has no distinct reversed-triangle end marker. The embedded
  // Sketchdraw model retains it; an unembedded projection uses the closest cap.
  'reverse-triangle': 'block', circle: 'oval', 'solid-circle': 'oval', diamond: 'diamond',
  'exactly-one': 'ERmandOne', many: 'ERmany', 'zero-or-one': 'ERzeroToOne',
  'zero-or-many': 'ERzeroToMany', 'one-or-many': 'ERoneToMany',
};
const DRAWIO_FILLED_MARKERS: ReadonlySet<ConnectorMarker> = new Set(['solid-arrow', 'solid-triangle', 'solid-circle']);
/**
 * A ticket card as the canvas draws it (#283): key, state, title, assignee, estimate, labels and components, from the
 * layout the canvas uses. The words that are not content of the ticket are fixed, and the time of the last read is
 * written in UTC, so the picture is the same in every language and time zone.
 */
function ticketCardSvgContent(el: SketchElement, d: DiagnosticCollector): string {
  const ticket = readTicketCard(el);
  if (!ticket) return '';
  const layout = ticketCardLayout(el, ticket), colors = TICKET_CARD_COLORS, type = TICKET_CARD_TYPE;
  const fontFamily = fontFamilies[el.style.fontFamily ?? 'sans'];
  const write = (value: string): string => escapeXmlText(xmlText(value, d, el));
  const line = (x: number, y: number, size: number, weight: number, fill: string, value: string, anchor?: 'middle'): string =>
    `<text${attrs({ x, y, 'font-size': size, 'font-family': fontFamily, 'font-weight': weight, 'text-anchor': anchor, 'dominant-baseline': 'central', fill })}>${write(value)}</text>`;
  const state = colors.state[layout.state.status];
  const middle = layout.key.y, chipMiddle = layout.chips.y + layout.chips.height / 2;
  const fetched = ticketCardFetchedText(ticket.fetchedAt);
  // The fix versions of the canvas, and the time of the read: a picture is a state of the ticket, not the ticket.
  const footer = [layout.footer.text, fetched].filter(Boolean).join('  ·  ');
  return [
    ...(layout.accent ? [`<rect${attrs({ x: layout.accent.x, y: layout.accent.y, width: layout.accent.width, height: layout.accent.height, rx: 2, fill: layout.accent.color })}/>`] : []),
    `<rect${attrs({ x: layout.mark.x, y: layout.mark.y, width: layout.mark.size, height: layout.mark.size, rx: 6, fill: layout.mark.color })}/>`,
    ...(layout.mark.shapes.length
      ? [`<g${attrs({ transform: `translate(${layout.mark.x} ${layout.mark.y})` })}>${layout.mark.shapes.map((shape) => `<path${attrs(shape.filled ? { d: shape.d, fill: '#ffffff' } : { d: shape.d, fill: 'none', stroke: '#ffffff', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })}/>`).join('')}</g>`]
      : [line(layout.mark.x + layout.mark.size / 2, middle, type.mark, 700, '#ffffff', layout.mark.text, 'middle')]),
    line(layout.key.x, middle, type.key, 650, colors.muted, layout.key.text),
    `<rect${attrs({ x: layout.state.x, y: layout.state.y, width: layout.state.width, height: layout.state.height, rx: 11, fill: state.fill })}/>`,
    line(layout.state.x + layout.state.width / 2, middle, type.state, 650, state.ink, layout.state.label, 'middle'),
    `<text${attrs({ 'font-size': type.title, 'font-family': fontFamily, 'font-weight': 600, fill: el.style.textColor ? safeColor(el.style.textColor, d, el) : colors.ink })}>${layout.title.map((entry) => `<tspan${attrs({ x: entry.x, y: entry.y })}>${write(entry.text)}</tspan>`).join('')}</text>`,
    `<text${attrs({ x: layout.meta.x, y: layout.meta.y, 'font-size': type.meta, 'font-family': fontFamily, 'font-weight': 500, fill: colors.muted })}>${write(layout.meta.text)}</text>`,
    ...layout.chips.shown.flatMap((chip) => {
      const tone = chip.component ? colors.component : colors.label;
      return [`<rect${attrs({ x: chip.x, y: layout.chips.y, width: chip.width, height: layout.chips.height, rx: 6, fill: tone.fill })}/>`, line(chip.x + chip.width / 2, chipMiddle, type.chip, 550, tone.ink, chip.text, 'middle')];
    }),
    ...(layout.chips.more > 0 ? [line(layout.chips.moreX + 2, chipMiddle, type.chip, 600, colors.muted, `+${layout.chips.more}`)] : []),
    ...(footer ? [line(layout.footer.x, layout.footer.y, type.footer, 400, colors.muted, footer)] : []),
  ].join('');
}
function svgMarker(id: string, marker: ConnectorMarker, stroke: string, width: number): string {
  if (marker === 'none') return '';
  const er = ['exactly-one', 'many', 'zero-or-one', 'zero-or-many', 'one-or-many'].includes(marker);
  const refX = marker === 'exactly-one' || marker === 'zero-or-one' ? 14 : er ? 17 : 11;
  const common = `id="${id}" markerWidth="${er ? 20 : 14}" markerHeight="14" refX="${refX}" refY="7" orient="auto-start-reverse" markerUnits="userSpaceOnUse"`;
  const paint = `stroke="${escapeXmlAttr(stroke)}" stroke-width="${n(Math.max(1, width))}" stroke-linejoin="round"`;
  if (marker === 'line-arrow') return `<marker ${common}><path d="M2 2L11 7L2 12" fill="none" ${paint}/></marker>`;
  if (marker === 'solid-arrow') return `<marker ${common}><path d="M1 1L12 7L1 13Z" fill="${escapeXmlAttr(stroke)}" ${paint}/></marker>`;
  if (marker === 'triangle') return `<marker ${common}><path d="M1 1L12 7L1 13Z" fill="white" ${paint}/></marker>`;
  if (marker === 'solid-triangle') return `<marker ${common}><path d="M1 1L12 7L1 13Z" fill="${escapeXmlAttr(stroke)}" ${paint}/></marker>`;
  if (marker === 'reverse-triangle') return `<marker ${common}><path d="M11 1L1 7L11 13Z" fill="white" ${paint}/></marker>`;
  if (marker === 'circle') return `<marker ${common}><circle cx="7" cy="7" r="5" fill="white" ${paint}/></marker>`;
  if (marker === 'solid-circle') return `<marker ${common}><circle cx="7" cy="7" r="5" fill="${escapeXmlAttr(stroke)}" ${paint}/></marker>`;
  if (marker === 'diamond') return `<marker ${common}><path d="M1 7L7 1L13 7L7 13Z" fill="white" ${paint}/></marker>`;
  if (marker === 'exactly-one') return `<marker ${common}><path d="M7 2V12M14 2V12" fill="none" ${paint}/></marker>`;
  if (marker === 'many') return `<marker ${common}><path d="M5 7H9M9 7L17 1M9 7L17 7M9 7L17 13" fill="none" ${paint}/></marker>`;
  if (marker === 'zero-or-one') return `<marker ${common}><circle cx="5" cy="7" r="3.5" fill="white" ${paint}/><path d="M14 2V12" fill="none" ${paint}/></marker>`;
  if (marker === 'zero-or-many') return `<marker ${common}><circle cx="4.5" cy="7" r="3.5" fill="white" ${paint}/><path d="M8 7H11M11 7L17 1M11 7L17 7M11 7L17 13" fill="none" ${paint}/></marker>`;
  return `<marker ${common}><path d="M5 2V12M8 7H11M11 7L17 1M11 7L17 7M11 7L17 13" fill="none" ${paint}/></marker>`;
}
function scopeIconAttributes(attributes: Readonly<Record<string, string>>, idPrefix?: string): Record<string, string> {
  if (!idPrefix) return attributes as Record<string, string>;
  const scoped: Record<string, string> = {};
  for (const [key, value] of Object.entries(attributes)) {
    if (key === 'id') {
      scoped[key] = `${idPrefix}${value}`;
    } else if ((key === 'href' || key === 'xlink:href') && value.startsWith('#')) {
      scoped[key] = `#${idPrefix}${value.slice(1)}`;
    } else if (value.includes('url(#')) {
      scoped[key] = value.replace(/url\(#([^)]+)\)/g, (_m, refId: string) => `url(#${idPrefix}${refId})`);
    } else {
      scoped[key] = value;
    }
  }
  return scoped;
}

function safeIcon(node: SafeSvgElementNode, idPrefix?: string): string {
  return `<${node.tag}${attrs(scopeIconAttributes(node.attributes, idPrefix))}>${node.children.map((child) => safeIcon(child, idPrefix)).join('')}</${node.tag}>`;
}
/** One embedded font file as a style rule. Only this form is written, and only this form is read back as fonts. */
const FONT_RULE = /@font-face\{font-family:"[A-Za-z ]{1,40}";font-style:(?:normal|italic);font-weight:\d{1,4}(?: \d{1,4})?;src:url\(data:font\/woff2;base64,[A-Za-z0-9+/]+={0,2}\) format\("woff2"\);(?:unicode-range:U\+[0-9A-Fa-f?]{1,6}(?:-[0-9A-Fa-f]{1,6})?(?:,U\+[0-9A-Fa-f?]{1,6}(?:-[0-9A-Fa-f]{1,6})?)*;)?\}/y;
/** Whether a style sheet holds nothing but embedded font files of a Sketchdraw picture. Such a sheet changes no shape and no text. */
export function isEmbeddedFontSheet(css: string): boolean {
  if (!css) return false;
  let at = 0;
  while (at < css.length) {
    FONT_RULE.lastIndex = at;
    if (!FONT_RULE.test(css)) return false;
    at = FONT_RULE.lastIndex;
  }
  return true;
}
/** The font files of a picture as a style sheet. A file that is not what it says is refused, not written. */
function embeddedFontSheet(fonts: readonly InteropEmbeddedFont[], used: ReadonlySet<InteropFontFamily>): string {
  const refuse = (): never => { throw new InteropError('INVALID_FONT', 'A font to embed is not a font file of the canvas.'); };
  // Every file is checked, also one the picture has no use for: what a caller hands over is either fonts or refused.
  const rules = fonts.map((font) => {
    const name = Object.hasOwn(EMBEDDED_FONT_NAME, font.family) ? EMBEDDED_FONT_NAME[font.family] : undefined;
    const range = font.unicodeRange?.replace(/\s+/g, '');
    if (!name || !/^(?:normal|italic)$/.test(font.style) || !/^\d{1,4}(?: \d{1,4})?$/.test(font.weight) || !/^[A-Za-z0-9+/]+={0,2}$/.test(font.data))
      return refuse();
    const rule = `@font-face{font-family:"${name}";font-style:${font.style};font-weight:${font.weight};src:url(data:font/woff2;base64,${font.data}) format("woff2");${range ? `unicode-range:${range};` : ''}}`;
    return isEmbeddedFontSheet(rule) ? { family: font.family, rule } : refuse();
  });
  return [...new Set(rules.filter(entry => used.has(entry.family)).map(entry => entry.rule))].join('');
}
/** The fonts the picture of a page writes in, and the characters it writes in each (picture 5). */
function fontNeeds(document: SketchDocument): InteropFontNeed[] {
  const written = new Map<InteropFontFamily, string[]>();
  const add = (family: InteropFontFamily | undefined, ...texts: Array<string | undefined>) => {
    const filled = texts.filter((text): text is string => !!text);
    if (filled.length) written.set(family ?? 'sans', [...(written.get(family ?? 'sans') ?? []), ...filled]);
  };
  for (const el of document.elements) {
    // More than the picture shows of an element does no harm: the characters only choose the parts of a font.
    add(el.style.fontFamily, el.text, el.label, el.description, el.author, el.annotation ? annotationPlainText(el.annotation) : undefined, isTicketCard(el) ? ticketCardPlainText(el) : undefined, ...(isResourceCard(el) ? resourceCardLinks(el).map(link => link.label) : []));
    for (const cell of el.table?.cells ?? []) add(cell.style.fontFamily, cell.text);
  }
  // The signs a picture adds itself (bullets, counts, times) are Latin; so is every font's first part.
  return [...written].map(([family, texts]) => ({ family, text: `${[...new Set(Array.from(texts.join('')))].join('')}•0123456789` }));
}
/**
 * The fonts an SVG picture of the document writes in and the characters it writes, so the caller can hand the font
 * files that hold them to the export (`fonts`).
 */
export function svgFontNeeds(document: SketchDocument, options: Pick<InteropExportOptions, 'pageId'> = {}): InteropFontNeed[] {
  const full = validateDocument(document);
  const pageId = options.pageId ?? full.pages[0]!.id;
  return fontNeeds(full.pages.length > 1 && full.pages.some(page => page.id === pageId) ? extractPage(full, pageId) : full);
}
function nativeSvg(document: SketchDocument, d: DiagnosticCollector, embed: boolean, projectionVersion: ProjectionVersion = CURRENT_PROJECTION.svg, picture: { withoutTitle?: boolean; earlyComponents?: boolean; fonts?: readonly InteropEmbeddedFont[] } = {}): string {
  const before = fontFamilies;
  fontFamilies = projectionVersion >= 5 ? CANVAS_FONT_FAMILY : SVG_FONT_FAMILY;
  try { return drawSvg(document, d, embed, projectionVersion, picture); }
  finally { fontFamilies = before; }
}
function drawSvg(document: SketchDocument, d: DiagnosticCollector, embed: boolean, projectionVersion: ProjectionVersion, picture: { withoutTitle?: boolean; earlyComponents?: boolean; fonts?: readonly InteropEmbeddedFont[] }): string {
  // Picture 1 is what releases up to 0.1.8 wrote; it is drawn again only to verify a file of that version (#272).
  const legacy = projectionVersion < 2;
  // Picture 3 places the text of shapes and of free text as the canvas does (#277) and draws merged table cells
  // as one cell (#287).
  const placed = projectionVersion >= 3;
  // Picture 4 draws a ticket card as the card of the canvas instead of a rectangle with its title (#283).
  const cards = projectionVersion >= 4;
  // Picture 4 also draws a rounded rectangle over its whole box with its corner radius, as the canvas does. Before,
  // it was the outline of its toolbar symbol, a ninth of the size smaller on every side.
  const roundedBox = projectionVersion >= 4;
  // Picture 5 draws shapes, containers, lines, line ends and text as the canvas draws them, pixel for pixel (#316):
  // round line ends and corners, the corner radii, dash patterns and line ends of the canvas, text hung from the top
  // of its line and cut off at its box, the text of a connector on its field along the line, and the opacity of an
  // element on the element as a whole. Up to picture 4 these were drawn alike, not the same.
  const canvas = projectionVersion >= 5;
  const out = new XmlOutputBuilder();
  const map = new Map(document.elements.map(el => [el.id, el]));
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const componentSets = [...document.componentSets, ...builtInComponentSets];
  for (const raw of document.elements) {
    const el = syncConnectorEndpoints(raw, map);
    const points = el.points ?? [{ x: 0, y: 0 }, { x: el.width, y: 0 }, { x: el.width, y: el.height }, { x: 0, y: el.height }];
    for (const local of points) {
      const p = worldPoint(el, local);
      const pad = el.style.strokeWidth / 2 + 16;
      minX = Math.min(minX, p.x - pad);
      minY = Math.min(minY, p.y - pad);
      maxX = Math.max(maxX, p.x + pad);
      maxY = Math.max(maxY, p.y + pad);
    }
  }
  const bounds = document.elements.length ? [minX, minY, maxX - minX, maxY - minY] : [0, 0, 1, 1];
  // Picture 5 states the size of the picture, so a program that shows the file shows it in its own size, and asks
  // for the smoothing of text the app asks for on its canvas (it matters on macOS only).
  out.append(`<svg xmlns="${SVG_NS}" viewBox="${bounds.map(n).join(' ')}"${canvas ? attrs({ width: bounds[2], height: bounds[3], style: '-webkit-font-smoothing:antialiased' }) : ''}><title>${escapeXmlText(xmlText(document.title, d))}</title>`);
  if (embed)
    out.append(`<metadata><sd:document xmlns:sd="${OWN_NS}">${encodeEnvelope(document, 'svg', projectionVersion)}</sd:document></metadata>`);
  // The font files of the canvas, when the caller hands them over: the file then shows its text in them wherever
  // it is opened. They are no part of the picture that is compared with the embedded document.
  const fontSheet = canvas && picture.fonts?.length ? embeddedFontSheet(picture.fonts, new Set(fontNeeds(document).map(need => need.family))) : '';
  if (fontSheet)
    out.append(`<style>${fontSheet}</style>`);
  /** The text of an element of picture 5: on a connector, in the box of an element, or as its kind always wrote it. */
  const canvasTextOf = (el: SketchElement, index: number): string => {
    if (el.kind === 'connector') {
      if (shownText(el, false) !== '') diagnostic(d, el, 'FONT_RENDERING_DEPENDENT', 'Editable text depends on fonts available in the receiving application.');
      return canvasConnectorText(el, d);
    }
    // The canvas writes no text onto a picture.
    if (el.kind === 'image') return '';
    if (!hasCanvasText(el)) return nativeText(el, d, false, true);
    const plainText = shownText(el, false);
    if (plainText === '') return '';
    diagnostic(d, el, 'FONT_RENDERING_DEPENDENT', 'Editable text depends on fonts available in the receiving application.');
    return `<defs><clipPath id="sd-${index}-clip"><rect${attrs({ width: el.width, height: el.height })}/></clipPath></defs>${canvasText(el, plainText, d, `sd-${index}-clip`)}`;
  };
  const scopeIconIds = projectionVersion >= 6;
  const definitionByType = new Map<string, ComponentDefinition>();
  for (const set of componentSets) {
    for (const component of set.components) {
      if (!definitionByType.has(component.type)) definitionByType.set(component.type, component);
    }
  }
  for (let index = 0; index < document.elements.length; index++) {
    const synced = syncConnectorEndpoints(document.elements[index]!, map);
    // The canvas sets the opacity on the element as a whole: text over a shape does not shine through it twice.
    const el: SketchElement = canvas ? { ...synced, style: { ...synced.style, opacity: 1 } } : synced;
    out.append(`<g${attrs({ id: `sd-${index}`, transform: `translate(${n(el.x)} ${n(el.y)}) rotate(${n(el.rotation)} ${n(el.width / 2)} ${n(el.height / 2)})`, opacity: canvas && synced.style.opacity !== 1 ? synced.style.opacity : undefined })}>`);
    if (el.label !== undefined)
      out.append(`<title>${escapeXmlText(xmlText(el.label, d, el))}</title>`);
    if (el.description !== undefined)
      out.append(`<desc>${escapeXmlText(xmlText(el.description, d, el))}</desc>`);
    const paint = canvas ? canvasPaint(el, d) : svgPaint(el, d);
    const cloud = legacy ? null : cloudCardExport(el, componentSets, d, definitionByType);
    const shapeVariant = effectiveShapeVariant(el);
    const markerStart = el.kind === 'connector' ? connectorStartMarker(el) : 'none';
    const markerEnd = el.kind === 'connector' ? connectorEndMarker(el) : 'none';
    if (el.kind === 'connector' && (markerStart !== 'none' || markerEnd !== 'none')) {
      const markerColor = safeColor(el.style.stroke, d, el);
      const open = el.style.fill === 'transparent' ? PICTURE_PAPER : safeColor(el.style.fill, d, el);
      out.append(canvas
        ? `<defs>${canvasMarker(`sd-${index}-start`, markerStart, markerColor, open, el.style.strokeWidth)}${canvasMarker(`sd-${index}-end`, markerEnd, markerColor, open, el.style.strokeWidth)}</defs>`
        : `<defs>${svgMarker(`sd-${index}-start`, markerStart, markerColor, el.style.strokeWidth)}${svgMarker(`sd-${index}-end`, markerEnd, markerColor, el.style.strokeWidth)}</defs>`);
    }
    if (el.kind === 'sticky-note') {
      out.append(`<defs><filter id="sd-${index}-shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="4" stdDeviation="6" flood-color="#18251d" flood-opacity=".18"/></filter></defs>`);
      out.append(`<rect${attrs({ x: 0, y: 0, width: el.width, height: el.height, fill: safeColor(el.style.fill, d, el), opacity: el.style.opacity, stroke: 'none', filter: `url(#sd-${index}-shadow)` })}/>`);
    }
    else if (el.kind === 'annotation') {
      out.append(`<defs><filter id="sd-${index}-annotation-shadow" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="4" stdDeviation="7" flood-color="#263244" flood-opacity=".14"/></filter></defs>`);
      out.append(`<rect${attrs({ x: 0, y: 0, width: el.width, height: el.height, rx: 8, fill: safeColor(el.style.fill, d, el), stroke: safeColor(el.style.stroke, d, el), 'stroke-width': el.style.strokeWidth, opacity: el.style.opacity, filter: `url(#sd-${index}-annotation-shadow)` })}/>`);
    }
    else if (el.kind === 'table') out.append(tableSvgContent(el, d, placed));
    else if (el.kind === 'web-embed') {
      out.append(`<a href="${escapeXmlAttr(el.embedUrl!)}"><rect${attrs({ x: 0, y: 0, width: el.width, height: el.height, rx: 8, fill: safeColor(el.style.fill, d, el), stroke: safeColor(el.style.stroke, d, el), 'stroke-width': el.style.strokeWidth, opacity: el.style.opacity })}/>`);
      out.append(`<path d="M0 34H${n(el.width)}" stroke="${safeColor(el.style.stroke, d, el)}" stroke-width="1" opacity=".55"/><circle cx="16" cy="17" r="4" fill="#22c55e"/><text x="28" y="22" font-size="12" font-family="sans-serif" fill="${safeTextColor(el, d)}">${escapeXmlText(xmlText(el.label ?? el.embedUrl ?? 'Web-Embed', d, el))}</text></a>`);
      diagnostic(d, el, 'WEB_EMBED_PROJECTED_AS_LINK', 'Web embed is exported as a static linked card; remote page content is not embedded.');
    }
    else if (el.kind === 'frame') {
      out.append(`<rect x="0" y="0" width="${n(el.width)}" height="${n(el.height)}" fill="none"${attrs({ stroke: safeColor(el.style.stroke, d, el), 'stroke-width': el.style.strokeWidth, 'stroke-dasharray': '10 7', opacity: el.style.opacity, 'data-sketchdraw-kind': 'frame' })}/>`);
      diagnostic(d, el, 'FRAME_PROJECTED_AS_VIEWPORT', 'Frame is exported as an editable outline; slide order remains in embedded document metadata.', false);
    }
    else if (shapeVariant) {
      if (shapeVariant === 'square') out.append(`<rect x="0" y="0" width="${n(el.width)}" height="${n(el.height)}"${canvas ? ' rx="3"' : ''} data-sketchdraw-shape="square"${paint}/>`);
      else if (shapeVariant === 'circle') out.append(`<ellipse cx="${n(el.width / 2)}" cy="${n(el.height / 2)}" rx="${n(el.width / 2)}" ry="${n(el.height / 2)}" data-sketchdraw-shape="circle"${paint}/>`);
      else if (shapeVariant === 'rounded' && roundedBox) { const radius = n(roundedCornerRadius(el)); out.append(`<rect x="0" y="0" width="${n(el.width)}" height="${n(el.height)}" rx="${radius}" ry="${radius}" data-sketchdraw-shape="rounded"${paint}/>`); }
      else if (canvas && ROUNDED_POLYGON_VARIANTS.includes(shapeVariant) && (shapeVariant !== 'diamond' || polygonCornerRadius(el) > 0)) out.append(`<g${attrs({ width: el.width, height: el.height, 'data-sketchdraw-shape': shapeVariant })}${paint}><path d="${escapeXmlAttr(roundedPolygonOutline(shapeVariant, el.width, el.height, polygonCornerRadius(el)))}"/></g>`);
      else if (shapeVariant === 'diamond') out.append(`<polygon points="${n(el.width / 2)},0 ${n(el.width)},${n(el.height / 2)} ${n(el.width / 2)},${n(el.height)} 0,${n(el.height / 2)}" data-sketchdraw-shape="diamond"${paint}/>`);
      else {
        const paths = SHAPE_PATHS[shapeVariant];
        out.append(`<g${attrs({ width: el.width, height: el.height, 'data-sketchdraw-shape': shapeVariant })}${paint}>${paths.map((path, pathIndex) => `<path d="${escapeXmlAttr(path)}" transform="translate(${-el.width / 6} ${-el.height / 6}) scale(${n(el.width / 18)} ${n(el.height / 18)})" fill="${pathIndex === 0 ? 'inherit' : 'none'}" vector-effect="non-scaling-stroke"/>`).join('')}</g>`);
      }
    }
    else if (legacy && isResourceCard(el)) {
      const footerHeight = Math.max(28, Math.min(36, el.height * .24));
      out.append(`<rect x="0" y="0" width="${n(el.width)}" height="${n(el.height)}" rx="8"${paint}/><path d="M0 ${n(el.height - footerHeight)}H${n(el.width)}V${n(el.height - 8)}Q${n(el.width)} ${n(el.height)} ${n(el.width - 8)} ${n(el.height)}H8Q0 ${n(el.height)} 0 ${n(el.height - 8)}Z" fill="#eef4fb" stroke="none"/>`);
    }
    else if (isResourceCard(el)) {
      const { look, footer, footerHeight } = resourceCardLayout(el);
      const bar = look === 'dashed'
        ? `<rect${attrs({ x: footer.x, y: footer.y, width: footer.width, height: footer.height, rx: 3, fill: safeColor(el.style.stroke, d, el), 'fill-opacity': 0.22, stroke: 'none' })}/>`
        : `<path d="M0 ${n(el.height - footerHeight)}H${n(el.width)}V${n(el.height - 8)}Q${n(el.width)} ${n(el.height)} ${n(el.width - 8)} ${n(el.height)}H8Q0 ${n(el.height)} 0 ${n(el.height - 8)}Z" fill="#eef4fb" stroke="none"/>`;
      out.append(`<rect x="0" y="0" width="${n(el.width)}" height="${n(el.height)}" rx="8"${paint}/>${bar}`);
    }
    else if (cloud) {
      // The card of a cloud component as the canvas draws it (#259): rounded, with the surface of the light theme
      // while its colours are untouched.
      out.append(`<rect${attrs({ x: 0, y: 0, width: el.width, height: el.height, rx: cloud.layout.radius, fill: cloud.fill, stroke: cloud.stroke, 'stroke-width': Math.max(1, el.style.strokeWidth), opacity: el.style.opacity, ...(el.style.strokeDash === 'solid' ? {} : { 'stroke-dasharray': el.style.strokeDash === 'dotted' ? '2 4' : '8 6' }) })}/>`);
    }
    else if (canvas && awsGroupOf(el))
      out.append(`<rect x="0" y="0" width="${n(el.width)}" height="${n(el.height)}"${paint}/>`);
    else if (canvas && isIconFigure(el)) { /* A free-standing symbol has no box. */ }
    else if (['container', 'component'].includes(el.kind))
      out.append(`<rect x="0" y="0" width="${n(el.width)}" height="${n(el.height)}"${canvas ? ` rx="${n(el.kind === 'component' ? 10 : containerCornerRadius(el))}"` : ''}${paint}/>`);
    else if (el.kind === 'connector')
      out.append(`<path d="${escapeXmlAttr(connectorPathData(el))}"${canvas ? canvasPaint(el, d, false) : paint}${attrs({ 'marker-start': markerStart === 'none' ? undefined : `url(#sd-${index}-start)`, 'marker-end': markerEnd === 'none' ? undefined : `url(#sd-${index}-end)` })}/>`);
    else if (el.kind === 'path')
      out.append(`<polyline points="${el.points!.map(p => `${n(p.x)},${n(p.y)}`).join(' ')}"${paint}/>`);
    else if (el.kind === 'image')
      out.append(`<image${attrs({ x: 0, y: 0, width: el.width, height: el.height, href: document.assets[el.assetId!]!.dataUrl, opacity: el.style.opacity, preserveAspectRatio: 'none' })}/>`);
    if (el.kind === 'component') {
      const iconType = isResourceCard(el) ? resourceCardIconType(el) : el.componentType;
      const definition = iconType ? definitionByType.get(iconType) : undefined;
      const icon = resolveCatalogIcon(definition?.iconSvg);
      if (icon.isFallback)
        diagnostic(d, el, 'COMPONENT_ICON_FALLBACK', 'Component uses the safe generic icon; provider semantics remain metadata.');
      const tree = icon.tree;
      const card = isResourceCard(el) ? legacy ? legacyResourceCardIcon(el) : resourceCardLayout(el) : null;
      const figure = isIconFigure(el) ? figureLayout(el, shownText(el, legacy).split('\n').length).icon : null;
      const iconSize = figure ? figure.size : card ? card.iconSize : cloud ? cloud.layout.icon.size : Math.min(32, el.width, el.height);
      const iconPrefix = scopeIconIds ? `sd-${index}-i-` : undefined;
      out.append(`<svg${attrs({ ...tree.attributes, x: figure ? figure.x : card ? card.icon.x : cloud ? cloud.layout.icon.x : legacy || picture.earlyComponents ? 4 : el.width / 2 - iconSize / 2, y: figure ? figure.y : card ? card.icon.y : cloud ? cloud.layout.icon.y : legacy || picture.earlyComponents ? 4 : Math.max(8, el.height * .15), width: iconSize, height: iconSize, viewBox: tree.viewBox, color: safeColor(el.style.stroke,d,el), opacity: el.style.opacity })}>${tree.children.map((child) => safeIcon(child, iconPrefix)).join('')}</svg>`);
    }
    const group = awsGroupOf(el);
    const groupIcon = group ? groupChrome(group, el.width, el.style.fontSize).icon : null;
    if (group && groupIcon) {
      const tree = resolveCatalogIcon(groupTileSvg(group, safeColor(el.style.stroke, d, el))).tree;
      const groupPrefix = scopeIconIds ? `sd-${index}-g-` : undefined;
      out.append(`<svg${attrs({ ...tree.attributes, x: groupIcon.x, y: groupIcon.y, width: groupIcon.size, height: groupIcon.size, viewBox: tree.viewBox, opacity: el.style.opacity })}>${tree.children.map((child) => safeIcon(child, groupPrefix)).join('')}</svg>`);
    }
    const visibleText = cards && isTicketCard(el) ? ticketCardSvgContent(el, d) : isResourceCard(el) ? legacy ? resourceCardSvgContentV1(el, d) : resourceCardSvgContent(el, d, picture.withoutTitle) : cloud ? picture.withoutTitle ? cloud.providerText : cloud.text : el.kind === 'annotation' ? annotationSvgContent(el, d) : ['table', 'web-embed'].includes(el.kind) ? '' : `${picture.withoutTitle ? '' : canvas ? canvasTextOf(el, index) : nativeText(el, d, legacy, placed, picture.earlyComponents)}${stickyAuthor(el, d, canvas)}`;
    const exportLink = el.kind === 'sticky-note' ? el.documentationUrl : undefined;
    out.append(exportLink
      ? `<a href="${escapeXmlAttr(exportLink)}">${visibleText}</a>`
      : visibleText);
    out.append('</g>');
  }
  out.append('</svg>');
  return out.toString();
}
/**
 * Builds between releases 0.1.8 and 0.1.9 wrote more than one picture under the same number (#290): SVG picture 2
 * first kept the symbol of a plain component in its corner (build 41dc689) and then centred it, and draw.io picture
 * 3 first drew only components as pictures, with that early (stage 1, 41dc689) or the centred symbol (stage 2,
 * 1fd1e8d), before notes and tables became pictures too. A file of such a build is still the picture its exporter
 * drew, so each of these stages can be drawn again to verify it. Stage 0 is the picture the number stands for.
 */
type EarlyStage = 0 | 1 | 2;
/** Element kinds draw.io has no shape for: they are written as the picture the canvas shows (#260). */
const DRAWIO_PICTURE_KINDS: ReadonlySet<SketchElement['kind']> = new Set(['component', 'sticky-note', 'table', 'annotation', 'web-embed']);
/** Of those, the kinds whose text draw.io writes itself on top of the picture, so it can be edited there. */
const DRAWIO_LABELLED_PICTURES: ReadonlySet<SketchElement['kind']> = new Set(['component', 'sticky-note']);
/**
 * An element as the picture the canvas shows, as an SVG image for draw.io (#260): draw.io has no shapes for the
 * cards, tables and notes of Sketchdraw, and a rectangle with a name is not what the diagram looks like. The picture
 * is the one the SVG export draws for the element. `withoutTitle` leaves the text out that draw.io writes itself.
 */
/**
 * The SVG picture the pictures of a draw.io picture are drawn with. It is named per draw.io picture and does not
 * follow the current SVG picture: a change to the SVG export must not change what a draw.io file of an existing
 * picture number contains (#290). draw.io picture 5 took over SVG picture 3 (merged table cells, #287), picture 6
 * SVG picture 4 (ticket cards, #283).
 */
const drawioPictureSvg = (projectionVersion: ProjectionVersion): ProjectionVersion => projectionVersion >= 6 ? 4 : projectionVersion >= 5 ? 3 : 2;
function elementPicture(el: SketchElement, document: SketchDocument, withoutTitle: boolean, svgPicture: ProjectionVersion, earlyComponents = false): string {
  const single: SketchElement = { ...el, x: 0, y: 0, rotation: 0 };
  delete single.parentId;
  const picture = nativeSvg({ ...document, elements: [single] }, new DiagnosticCollector(), false, svgPicture, { withoutTitle, earlyComponents });
  // The frame of the card is drawn on its edge; half of it would be cut off at the border of the picture.
  const pad = Math.ceil(Math.max(1, el.style.strokeWidth) / 2);
  const framed = picture.replace(/^<svg [^>]*>/, `<svg${attrs({ xmlns: SVG_NS, viewBox: `${-pad} ${-pad} ${n(el.width + 2 * pad)} ${n(el.height + 2 * pad)}`, width: el.width, height: el.height })}>`);
  // draw.io writes the data of an image without the `;base64` marker, because `;` separates the entries of a style.
  return `data:image/svg+xml,${encodeBytesToBase64(new TextEncoder().encode(framed))}`;
}
/**
 * Where and how draw.io writes the text of a pictured element, so it stands where the canvas shows it: the name of
 * a cloud card under its icon, the title of a resource card beside its icon, the text of a note inside its margin.
 */
function drawioLabelStyle(el: SketchElement, componentSets: readonly ComponentSet[], d: DiagnosticCollector): Record<string, string | number> {
  const round = (value: number) => Math.round(value * 100) / 100;
  const base = { html: 1, verticalAlign: 'top', spacing: 0 };
  if (el.kind === 'sticky-note') return { ...base, spacing: 20, whiteSpace: 'wrap' };
  const cloud = cloudCardExport(el, componentSets, d);
  if (isResourceCard(el)) {
    const layout = resourceCardLayout(el);
    return { ...base, align: 'left', spacingLeft: round(layout.textX), spacingTop: round(layout.title.y - layout.title.fontSize * .6), fontSize: layout.title.fontSize, fontStyle: 1, fontColor: el.style.textColor ? safeColor(el.style.textColor, d, el) : RESOURCE_CARD_TEXT_COLOR };
  }
  if (cloud) return { ...base, align: 'center', whiteSpace: 'wrap', spacingLeft: 6, spacingRight: 6, spacingTop: round(cloud.layout.title.y - CLOUD_CARD_TITLE_SIZE * .93 - 1), fontSize: CLOUD_CARD_TITLE_SIZE, fontStyle: 1, fontColor: cloud.titleColor };
  const sides = { spacingLeft: el.style.textAlign === 'left' ? 8 : 0, spacingRight: el.style.textAlign === 'right' ? 8 : 0 };
  if (isIconFigure(el)) return { ...base, whiteSpace: 'wrap', spacingTop: round(figureLayout(el, (el.text ?? el.label ?? '').split('\n').length).labelTop) };
  return { ...base, whiteSpace: 'wrap', ...sides, spacingTop: round(el.height * .58) };
}
/** Text as the HTML of a draw.io label: nothing but the characters and line breaks. */
const drawioHtml = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');
function nativeDrawio(document: SketchDocument, d: DiagnosticCollector, embed: boolean, projectionVersion: ProjectionVersion = CURRENT_PROJECTION.drawio, stage: EarlyStage = 0): string {
  // Pictures 1 and 2 are drawn again only to verify a file of that version: they fell back to the label for an
  // emptied text and showed a component as a rectangle with its name.
  const legacyLabel = projectionVersion < 3;
  const componentSets = [...document.componentSets, ...builtInComponentSets];
  const out = new XmlOutputBuilder();
  const ids = new Map(document.elements.map((e, i) => [e.id, `sd-${i}`]));
  const map = new Map(document.elements.map(e => [e.id, e]));
  out.append('<mxfile compressed="false">');
  // One <diagram> per page, in page order. A single-page document keeps its title as the diagram name; the embedded
  // model (all pages) sits on the first diagram.
  for (const [pageIndex, page] of document.pages.entries()) {
  const diagramName = document.pages.length === 1 ? document.title : page.name;
  out.append(`<diagram id="page-${pageIndex + 1}" name="${escapeXmlAttr(xmlText(diagramName, d))}"><mxGraphModel><root><object id="0"${embed && pageIndex === 0 ? ` sketchdrawInterop="${encodeEnvelope(document, 'drawio', projectionVersion)}"` : ''}><mxCell/></object><mxCell id="1" parent="0"/>`);
  for (const raw of document.elements.filter((candidate) => candidate.pageId === page.id)) {
    const el = syncConnectorEndpoints(raw, map), parent = el.parentId ? map.get(el.parentId) : undefined;
    const p = { x: parent?.x ?? 0, y: parent?.y ?? 0 };
    // The hidden text of a pictured table is what its cells show: from picture 5 on, nothing for a cell below a merge (#287).
    // From picture 6 on a ticket card is the picture of its card (#283); its hidden text names key and title.
    const ticketCard = projectionVersion >= 6 && isTicketCard(el);
    const sourceText = ticketCard ? ticketCardPlainText(el) : el.kind === 'table' && el.table && projectionVersion >= 5 ? visibleTableText(el) : el.kind === 'annotation' && el.annotation ? annotationPlainText(el.annotation) : el.style.listStyle === 'bullet' ? shownText(el, legacyLabel).split('\n').map(line => line ? `• ${line}` : line).join('\n') : shownText(el, legacyLabel);
    // Pictures 1 and 2 knew no pictures: every element was a draw.io shape with its text.
    // The first builds of picture 3 drew only components as pictures, with their text inside the picture.
    const pictured = !legacyLabel && (stage ? el.kind === 'component' : ticketCard || DRAWIO_PICTURE_KINDS.has(el.kind));
    const labelled = pictured && !stage && DRAWIO_LABELLED_PICTURES.has(el.kind);
    const text = labelled ? drawioHtml(xmlText(sourceText, d, el)) : xmlText(sourceText, d, el);
    const fontStyle = (el.style.fontWeight === 'bold' ? 1 : 0) + (el.style.fontStyle === 'italic' ? 2 : 0) + (el.style.textDecoration === 'underline' ? 4 : 0) + (el.style.textDecoration === 'line-through' ? 8 : 0);
    const shapeVariant = effectiveShapeVariant(el);
    const startMarker = el.kind === 'connector' ? connectorStartMarker(el) : 'none';
    const endMarker = el.kind === 'connector' ? connectorEndMarker(el) : 'none';
    // v1 used the outer border/text style even for tables. Keep that exact
    // projection exclusively for validating legacy envelopes before restoring them.
    const table = projectionVersion >= 2 && el.kind === 'table' ? el.table : undefined;
    const firstCell = table?.cells.find(cell => cell.rowId === table.rows[0]!.id && cell.columnId === table.columns[0]!.id);
    if (firstCell && table!.cells.some(cell => cell.style.color.toLowerCase() !== firstCell.style.color.toLowerCase() || cell.style.fill.toLowerCase() !== firstCell.style.fill.toLowerCase()))
      d.add({ code: 'STYLE_APPROXIMATED', elementId: el.id, property: 'table.colors', severity: 'warning', effect: embed ? 'approximated' : 'omitted', message: embed ? 'The native table projection uses the first visible cell colors; mixed cell colors remain in embedded metadata only.' : 'The portable table projection uses the first visible cell colors; other cell colors are omitted.' });
    const style = [`html=0`, `strokeColor=${safeColor(el.style.stroke, d, el)}`, `fillColor=${safeColor(firstCell?.style.fill ?? el.style.fill, d, el)}`, `strokeWidth=${el.style.strokeWidth}`, `opacity=${el.style.opacity * 100}`, `fontSize=${el.style.fontSize}`, `fontColor=${firstCell ? safeColor(firstCell.style.color, d, el) : safeTextColor(el,d)}`, `fontFamily=${DRAWIO_FONT_FAMILY[el.style.fontFamily ?? 'sans']}`, `fontStyle=${fontStyle}`, `align=${el.style.textAlign}`, `rotation=${el.rotation}`, `dashed=${el.style.strokeDash === 'solid' ? 0 : 1}`, `dashPattern=${el.style.strokeDash === 'dotted' ? '2 4' : '8 6'}`, ...(el.style.strokeDash === 'animated' ? ['flowAnimation=1'] : []), `startArrow=${DRAWIO_MARKER[startMarker]}`, `startFill=${DRAWIO_FILLED_MARKERS.has(startMarker) ? 1 : 0}`, `endArrow=${DRAWIO_MARKER[endMarker]}`, `endFill=${DRAWIO_FILLED_MARKERS.has(endMarker) ? 1 : 0}`];
    if (shapeVariant) {
      style.push(`sketchdrawShapeVariant=${shapeVariant}`);
      const native: Partial<Record<typeof shapeVariant, readonly string[]>> = {
        circle: ['ellipse'], diamond: ['rhombus'], triangle: ['shape=triangle'], 'triangle-down': ['shape=triangle', 'direction=south'],
        rounded: ['rounded=1', `arcSize=${el.style.cornerRadius === undefined ? 30 : Math.round(Math.min(50, (el.style.cornerRadius / Math.max(1, Math.min(el.width, el.height))) * 100))}`], chevron: ['shape=mxgraph.basic.chevron'], process: ['shape=process'],
        document: ['shape=document'], documents: ['shape=multipleDocuments'], 'manual-input': ['shape=manualInput'],
        hexagon: ['shape=hexagon'], parallelogram: ['shape=parallelogram'], 'parallelogram-reverse': ['shape=parallelogram', 'direction=west'],
        cylinder: ['shape=cylinder3'], tube: ['shape=cylinder', 'direction=east'], 'internal-storage': ['shape=internalStorage'],
        trapezoid: ['shape=trapezoid'], summing: ['ellipse'], or: ['ellipse'], 'off-page': ['shape=offPageConnector'],
        folder: ['shape=folder'], note: ['shape=note'], pentagon: ['shape=pentagon'], 'loop-limit': ['shape=loopLimit'],
      };
      style.push(...(native[shapeVariant] ?? []));
      if (['diamond', 'triangle', 'triangle-down'].includes(shapeVariant) && (el.style.cornerRadius ?? 0) > 0) {
        style.push('rounded=1', `arcSize=${Math.round(Math.min(50, ((el.style.cornerRadius ?? 0) / Math.max(1, Math.min(el.width, el.height))) * 100))}`);
      }
    }
    else if (el.kind === 'text')
      style.push('text', 'strokeColor=none', 'fillColor=none');
    else if (el.kind === 'container') {
      style.push('container=1', 'verticalAlign=top');
      const group = awsGroupOf(el);
      if (group) {
        // AWS group frames (#143): draw.io's own group shape, so the file opens with the same look and container behavior.
        const k = el.style.fontSize / 12;
        const chrome = groupChrome(group, el.width, el.style.fontSize);
        style.push('pointerEvents=0', 'collapsible=0', 'recursiveResize=0', 'whiteSpace=wrap', `sketchdrawGroup=${group.id}`);
        if (group.drawioIcon) {
          style.push(`shape=mxgraph.aws4.${group.layout === 'center' ? 'groupCenter' : 'group'}`, `grIcon=${group.drawioIcon}`, `grIconSize=${n(Math.round(25 * k * 100) / 100)}`);
          if (el.style.strokeWidth === 0) style.push('grStroke=0');
          style.push(group.layout === 'center' ? `spacingTop=${n(Math.round(25 * k * 100) / 100)}` : `spacingLeft=${n(Math.round((chrome.label.left - 2 * k) * 100) / 100)}`);
        }
        else if (el.style.strokeWidth === 0) style.push('strokeColor=none');
        const dashed = style.indexOf('dashPattern=8 6');
        if (dashed >= 0 && el.style.strokeDash === 'dashed') style[dashed] = 'dashPattern=3 3';
      }
    }
    else if (el.kind === 'frame') {
      style.push('fillColor=none', 'dashed=1', 'dashPattern=10 7', 'verticalAlign=top', 'sketchdrawKind=frame');
      diagnostic(d, el, 'FRAME_PROJECTED_AS_VIEWPORT', 'Frame is exported as an editable viewport outline; slide order remains in embedded document metadata.', false);
    }
    else if (el.kind === 'image')
      style.push('shape=image', `image=${document.assets[el.assetId!]!.dataUrl.replace(';base64,', ',')}`, 'imageAspect=0');
    else if (pictured && stage)
      style.push('shape=image', `image=${elementPicture(el, document, false, 2, stage === 1)}`, 'imageAspect=0', 'noLabel=1', `sketchdrawComponent=${encodeURIComponent(el.componentType ?? '')}`, ...(el.description ? [`sketchdrawDescription=${encodeURIComponent(el.description)}`] : []));
    else if (pictured && el.kind === 'component')
      style.push(`sketchdrawComponent=${encodeURIComponent(el.componentType ?? '')}`, ...(el.description ? [`sketchdrawDescription=${encodeURIComponent(el.description)}`] : []));
    else if (pictured && el.kind === 'sticky-note')
      style.push('sketchdrawKind=sticky-note', `sketchdrawAuthor=${encodeURIComponent(el.author ?? '')}`, `sketchdrawListStyle=${el.style.listStyle ?? 'none'}`);
    else if (pictured && el.kind === 'web-embed') {
      style.push('sketchdrawKind=web-embed', `link=${encodeURIComponent(el.embedUrl ?? '')}`);
      diagnostic(d, el, 'WEB_EMBED_PROJECTED_AS_LINK', 'Web embed is exported as a static linked card; remote page content is not embedded.');
    }
    else if (pictured)
      style.push(`sketchdrawKind=${el.kind}`);
    else if (el.kind === 'sticky-note')
      style.push('shape=note', 'shadow=1', 'verticalAlign=top', 'spacing=20', `sketchdrawAuthor=${encodeURIComponent(el.author ?? '')}`, `sketchdrawListStyle=${el.style.listStyle ?? 'none'}`);
    else if (el.kind === 'annotation')
      style.push('rounded=1', 'arcSize=8', 'shadow=1', 'verticalAlign=top', 'spacing=24', 'whiteSpace=wrap', 'sketchdrawKind=annotation');
    else if (el.kind === 'table')
      style.push('shape=table', 'childLayout=tableLayout', 'whiteSpace=wrap', 'verticalAlign=top', 'sketchdrawKind=table');
    else if (el.kind === 'web-embed') {
      style.push('rounded=1', 'arcSize=8', 'whiteSpace=wrap', 'verticalAlign=top', 'sketchdrawKind=web-embed', `link=${encodeURIComponent(el.embedUrl ?? '')}`);
      diagnostic(d, el, 'WEB_EMBED_PROJECTED_AS_LINK', 'Web embed is exported as a static linked card; remote page content is not embedded.');
    }
    // draw.io puts text in the middle unless told otherwise. Free text of older documents starts at the top, and
    // text and shapes can be aligned to the top or the bottom (#296); picture 4 says so, earlier pictures did not.
    if (projectionVersion >= 4 && !pictured && supportsVerticalAlign(el.kind) && verticalAlignOf(el) !== 'middle')
      style.push(`verticalAlign=${verticalAlignOf(el)}`);
    if (pictured && !stage) {
      // The picture shows the element; a text draw.io writes itself stands on top of it and can be edited there.
      // Any other text stays the value of the cell, hidden, so it is not lost and comes back on import.
      const entries: Record<string, string | number> = { shape: 'image', image: elementPicture(el, document, labelled, drawioPictureSvg(projectionVersion)), imageAspect: 0, ...(labelled ? drawioLabelStyle(el, componentSets, d) : { noLabel: 1 }) };
      for (const [key, value] of Object.entries(entries)) {
        const at = style.findIndex(entry => entry.startsWith(`${key}=`));
        if (at >= 0) style[at] = `${key}=${value}`; else style.push(`${key}=${value}`);
      }
    }
    const edge = el.kind === 'connector' || el.kind === 'path';
    if (edge) {
      if (el.kind === 'connector' && connectorRouting(el) === 'elbowed') style.push('edgeStyle=orthogonalEdgeStyle', 'rounded=1', 'noEdgeStyle=0');
      else if (el.kind === 'connector' && connectorRouting(el) === 'curved') style.push('edgeStyle=none', 'curved=1', 'noEdgeStyle=1');
      else style.push('edgeStyle=none', 'noEdgeStyle=1');
      if (el.rotation !== 0)
        style.push('rotation=0');
      for (const [side, endpoint] of [['exit', el.from], ['entry', el.to]] as const)
        if (endpoint)
          style.push(`${side}X=${endpoint.anchor.x}`, `${side}Y=${endpoint.anchor.y}`, `${side}Perimeter=0`);
      if (el.kind === 'path')
        diagnostic(d, el, 'PATH_PROJECTION_APPROXIMATED', 'Freehand path is projected as an editable native edge; path identity/fill may differ.');
    }
    if (el.kind === 'component' && legacyLabel)
      diagnostic(d, el, 'COMPONENT_ICON_FALLBACK', 'draw.io component is an editable named rectangle; catalog/icon semantics remain metadata.');
    else if (pictured)
      diagnostic(d, el, 'ELEMENT_PROJECTED_AS_IMAGE', labelled ? 'Element is exported as a picture of what the canvas shows; its text is written by draw.io and stays editable.' : 'Element is exported as a picture of what the canvas shows; its content is not editable in draw.io.', false);
    if (text)
      diagnostic(d, el, 'FONT_RENDERING_DEPENDENT', 'Text rendering depends on receiver fonts and text layout.');
    out.append(`<mxCell${attrs({ id: ids.get(el.id), parent: el.parentId ? ids.get(el.parentId) : '1', value: text, style: style.join(';') + ';', ...(edge ? { edge: '1', source: el.from ? ids.get(el.from.elementId) : undefined, target: el.to ? ids.get(el.to.elementId) : undefined } : { vertex: '1' }) })}>`);
    if (edge) {
      const points = el.points!.map(point => worldPoint(el, point));
      out.append('<mxGeometry relative="1" as="geometry">');
      for (const [point, as] of [[points[0]!, 'sourcePoint'], [points.at(-1)!, 'targetPoint']] as const)
        out.append(`<mxPoint${attrs({ x: point.x - p.x, y: point.y - p.y, as })}/>`);
      out.append('<Array as="points">');
      for (const point of points.slice(1, -1))
        out.append(`<mxPoint${attrs({ x: point.x - p.x, y: point.y - p.y })}/>`);
      out.append('</Array></mxGeometry>');
    }
    else
      out.append(`<mxGeometry${attrs({ x: el.x - p.x, y: el.y - p.y, width: el.width, height: el.height, as: 'geometry' })}/>`);
    out.append('</mxCell>');
  }
  out.append('</root></mxGraphModel></diagram>');
  }
  // mxGraph paints children together. Detect non-contiguous descendants in the flat domain order.
  const indexById = new Map<string, number>();
  const childrenByParent = new Map<string, string[]>();
  for (let i = 0; i < document.elements.length; i += 1) {
    const el = document.elements[i]!;
    indexById.set(el.id, i);
    if (el.parentId) {
      const list = childrenByParent.get(el.parentId);
      if (list) list.push(el.id);
      else childrenByParent.set(el.parentId, [el.id]);
    }
  }
  for (const parent of document.elements) {
    if (parent.kind !== 'container') continue;
    const queue = [parent.id];
    const seen = new Set<string>([parent.id]);
    let minIndex = indexById.get(parent.id)!;
    let maxIndex = minIndex;
    for (let head = 0; head < queue.length; head += 1) {
      const children = childrenByParent.get(queue[head]!);
      if (!children) continue;
      for (const childId of children) {
        if (seen.has(childId)) continue;
        seen.add(childId);
        queue.push(childId);
        const childIndex = indexById.get(childId)!;
        if (childIndex < minIndex) minIndex = childIndex;
        if (childIndex > maxIndex) maxIndex = childIndex;
      }
    }
    if (seen.size > 1 && maxIndex - minIndex + 1 !== seen.size)
      diagnostic(d, parent, 'STACKING_ORDER_APPROXIMATED', 'Native hierarchy groups descendants and can change flat stacking order.');
  }
  out.append('</mxfile>');
  return out.toString();
}
/** Internal comparison surface; old versions are never selected by export callers. */
export function drawioProjectionForValidation(document: SketchDocument, projectionVersion: ProjectionVersion): string {
  return nativeDrawio(document, new DiagnosticCollector(), false, projectionVersion);
}
/**
 * Every picture a build has written under the given number, the one the number stands for first (#290). A file is
 * the file of its exporter when it equals one of them; they are drawn one after another only until one fits.
 */
export function drawioProjectionsForValidation(document: SketchDocument, projectionVersion: ProjectionVersion): Array<() => string> {
  const stages: EarlyStage[] = projectionVersion === 3 ? [0, 2, 1] : [0];
  return stages.map((stage) => () => nativeDrawio(document, new DiagnosticCollector(), false, projectionVersion, stage));
}
export function svgProjectionsForValidation(document: SketchDocument, projectionVersion: ProjectionVersion): Array<() => string> {
  const full = validateDocument(document);
  const page = full.pages.length > 1 ? extractPage(full, full.pages[0]!.id) : full;
  return (projectionVersion === 2 ? [false, true] : [false]).map((earlyComponents) => () => nativeSvg(page, new DiagnosticCollector(), true, projectionVersion, { earlyComponents }));
}
/** The SVG picture of an embedded document as the exporter of the given version drew it; see `drawioProjectionForValidation`. */
export function svgProjectionForValidation(document: SketchDocument, projectionVersion: ProjectionVersion): string {
  const full = validateDocument(document);
  return nativeSvg(full.pages.length > 1 ? extractPage(full, full.pages[0]!.id) : full, new DiagnosticCollector(), true, projectionVersion);
}
export function prepareExport(document: SketchDocument, format: Exclude<InteropFormat, 'mermaid'>, options: InteropExportOptions = {}): InteropExportResult {
  const full = validateAndSerializeDocument(document).document;
  const d = new DiagnosticCollector(), embed = options.embedDocument !== false;
  // SVG shows a single page; the embedded model is then that page as a standalone document.
  const svgPageId = options.pageId ?? full.pages[0]!.id;
  if (format === 'svg' && !full.pages.some((page) => page.id === svgPageId))
    throw new InteropError('PAGE_NOT_FOUND', 'The page to export does not exist.');
  const doc = format === 'svg' && full.pages.length > 1 ? extractPage(full, svgPageId) : full;
  if (format === 'svg' && full.pages.length > 1)
    diagnostic(d, undefined, 'PAGE_EXPORTED_SINGLE', `SVG contains one page ("${full.pages.find((page) => page.id === svgPageId)!.name}"); the other ${full.pages.length - 1} page(s) are not part of this file.`, false);
  if (doc.componentSets.length || (doc.commentThreads?.length ?? 0) || (doc.tasks?.length ?? 0) || Object.keys(doc.metadata).length || Object.keys(doc.assets).length || doc.elements.some(e => e.parentId || e.from || e.to || e.metadata || e.label || e.description || e.componentType || e.author || e.annotation || e.table))
    diagnostic(d, undefined, embed ? 'SEMANTICS_IN_METADATA' : 'SEMANTICS_OMITTED', embed ? 'Additional document semantics and resources are embedded as data, including information not visible on the canvas.' : 'Portable projection omits native document identity, catalog, binding and metadata semantics.', !embed);
  const contents = format === 'svg' ? nativeSvg(doc, d, embed, CURRENT_PROJECTION.svg, options.fonts?.length ? { fonts: options.fonts } : {}) : nativeDrawio(doc, d, embed);
  // Do not produce an output whose native projection exceeds our import limits.
  parseXmlDocument(contents);
  const diagnostics = d.finalize();
  return { format, contents, mimeType: format === 'svg' ? 'image/svg+xml' : 'application/xml', suggestedExtension: format === 'svg' ? '.svg' : '.drawio', diagnostics, requiresConfirmation: hasWarningDiagnostics(diagnostics), embedsDocument: embed, ...(format === 'svg' ? { embedsFonts: contents.includes('<style>@font-face{') } : {}) };
}
export const prepareSvgExport = (doc: SketchDocument, options?: InteropExportOptions): InteropExportResult => prepareExport(doc, 'svg', options);
export const prepareDrawioExport = (doc: SketchDocument, options?: InteropExportOptions): InteropExportResult => prepareExport(doc, 'drawio', options);
function stringExport(result: InteropExportResult): string { if (result.requiresConfirmation)
  throw new InteropError('LOSS_CONFIRMATION_REQUIRED', 'Export requires loss confirmation.', result.diagnostics); return result.contents; }
export const exportSvg = (doc: SketchDocument): string => stringExport(prepareSvgExport(doc));
export const exportDrawio = (doc: SketchDocument): string => stringExport(prepareDrawioExport(doc));
