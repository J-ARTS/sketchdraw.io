import { SHAPE_TEXT_SIDE_INSET, TEXT_CHAR_WIDTH, TEXT_LINE_HEIGHT, verticalTextInset, wrapTextLines } from '../domain';
import type { ElementStyle, VerticalAlign } from '../domain';
import { number } from './common';

/**
 * Where draw.io draws the text of a cell, in the terms the canvas uses: the top of the first line and the x the
 * lines are aligned to, both from the top left corner of the cell.
 *
 * draw.io measures from the baseline: text at the top starts `spacing + spacingTop + 5` below the edge (the 5 is
 * draw.io's own base spacing) and its first baseline lies `fontSize - 1` further down; text in the middle is
 * centred on `fontSize` plus a line of 1.2 × `fontSize` for every further line. The canvas places the top of a
 * line, which lies one ascent above the baseline, and steps 1.25 × `fontSize` from line to line. Measured against
 * pictures drawn by draw.io 26 (#314).
 */
export interface DrawioLabel {
  lines: string[];
  fontSize: number;
  align: ElementStyle['textAlign'];
  top: number;
  anchorX: number;
  /** Every character is as wide as the canvas counts it. */
  monospace: boolean;
  bold: boolean;
}

/** Ascent of the bundled font families as a share of the font size. */
const ASCENT: Readonly<Record<NonNullable<ElementStyle['fontFamily']>, number>> = { sans: .97, mono: 1.02, roboto: .93, scribbled: .96 };
/** Space draw.io adds above text at the top and below text at the bottom. */
const BASE_SPACING_TOP = 5, BASE_SPACING_BOTTOM = 1;
/** Shapes break their text 16 units before their width; a container starts its text 8 units below its top. */
const SHAPE_WRAP_INSET = 16, CONTAINER_TEXT_TOP = 8;

/**
 * An upper bound for the width a line takes in the proportional fonts of the app, by kinds of characters: no
 * letter of Inter, Roboto or Caveat is wider than its kind allows here. A box of this width never cuts the line.
 */
function widestDrawn(line: string, fontSize: number, bold: boolean): number {
  let units = 0;
  for (const character of line) {
    units += /[ iljI.,;:!|'`]/.test(character) ? .34 : /[tfr\-()[\]/\\*"·]/.test(character) ? .46 : /[mwMW@%]/.test(character) ? .98 : /[A-Z0-9]/.test(character) ? .76 : .62;
  }
  return units * fontSize * (bold ? 1.07 : 1);
}

/** Whether the author of a cell placed its text with spacings; only then is the text placed to the unit. */
export function hasExplicitSpacing(style: Readonly<Record<string, string>>): boolean {
  return ['spacing', 'spacingTop', 'spacingBottom', 'spacingLeft', 'spacingRight'].some(key => style[key] !== undefined);
}

export function drawioLabel(style: Readonly<Record<string, string>>, size: { width: number; height: number }, text: string, look: Pick<ElementStyle, 'fontSize' | 'fontFamily' | 'fontWeight' | 'textAlign'>, freeText: boolean): DrawioLabel {
  const fontSize = look.fontSize;
  const spacing = number(style['spacing'], 2), top = number(style['spacingTop']), bottom = number(style['spacingBottom']), left = number(style['spacingLeft']), right = number(style['spacingRight']);
  const align = look.textAlign;
  const vertical = ['top', 'middle', 'bottom'].includes(style['verticalAlign'] ?? '') ? style['verticalAlign'] as VerticalAlign : freeText ? 'top' : 'middle';
  const lines = style['whiteSpace'] === 'wrap'
    ? wrapTextLines(text, Math.max(fontSize, size.width - 2 * spacing - left - right), fontSize, 0).map(line => line.text)
    : text.split('\n');
  const step = Math.round(fontSize * 1.2), drawn = fontSize + (lines.length - 1) * step;
  const baseline = vertical === 'top' ? spacing + top + BASE_SPACING_TOP + fontSize - 1
    : vertical === 'bottom' ? size.height - spacing - bottom - BASE_SPACING_BOTTOM + fontSize - 2 - drawn
    : size.height / 2 + (top - bottom) / 2 + fontSize - 1 - drawn / 2;
  // The lines of the canvas stand a little further apart; the block keeps the centre it has in draw.io.
  const spread = (lines.length - 1) * (fontSize * TEXT_LINE_HEIGHT - step) / 2;
  return {
    lines, fontSize, align, monospace: look.fontFamily === 'mono', bold: look.fontWeight === 'bold',
    top: baseline - ASCENT[look.fontFamily ?? 'sans'] * fontSize - spread,
    anchorX: align === 'left' ? spacing + left : align === 'right' ? size.width - spacing - right : size.width / 2 + (left - right) / 2,
  };
}

/**
 * The vertical alignment with which a shape of the app shows the label about where draw.io does, or `undefined`
 * when it cannot: the lines do not fit the way the canvas breaks them, or the text would stand visibly elsewhere.
 */
export function shapeAlignmentFor(label: DrawioLabel, size: { width: number; height: number }, container: boolean): VerticalAlign | undefined {
  const { fontSize, lines } = label;
  const room = Math.max(1, Math.floor((size.width - SHAPE_WRAP_INSET) / (fontSize * TEXT_CHAR_WIDTH)));
  if (lines.some(line => line.length > room) || lines.length > Math.max(1, Math.floor(size.height / (fontSize * TEXT_LINE_HEIGHT)))) return undefined;
  const anchor = label.align === 'left' ? SHAPE_TEXT_SIDE_INSET : label.align === 'right' ? size.width - SHAPE_TEXT_SIDE_INSET : size.width / 2;
  if (Math.abs(anchor - label.anchorX) > 6) return undefined;
  const inset = verticalTextInset('rectangle'), free = size.height - lines.length * fontSize * TEXT_LINE_HEIGHT;
  const tops: Array<[VerticalAlign, number]> = container ? [['top', CONTAINER_TEXT_TOP]] : [['top', inset], ['middle', Math.max(inset, free / 2)], ['bottom', Math.max(inset, free - inset)]];
  const [best, at] = tops.reduce((a, b) => Math.abs(b[1] - label.top) < Math.abs(a[1] - label.top) ? b : a);
  return Math.abs(at - label.top) <= 3 ? best : undefined;
}

/** A free text that shows the label exactly where draw.io draws it, relative to the cell. */
export function labelBox(label: DrawioLabel): { x: number; y: number; width: number; height: number } {
  const { fontSize, lines } = label;
  const longest = lines.reduce((most, line) => Math.max(most, line.length), 1);
  // Wide enough that the canvas keeps every line whole (it counts .6 of the font size per character) and cuts
  // none (capitals and bold text of a proportional font run wider than that). Text at the right ends 8 units
  // before the right edge of its element, so the element is that much wider. The box itself is not drawn.
  const drawn = label.monospace ? 0 : lines.reduce((most, line) => Math.max(most, widestDrawn(line, fontSize, label.bold)), 0);
  const width = Math.ceil(Math.max(longest * fontSize * TEXT_CHAR_WIDTH + 2, drawn + 4)) + (label.align === 'right' ? SHAPE_TEXT_SIDE_INSET : 0);
  return {
    x: label.align === 'left' ? label.anchorX : label.align === 'right' ? label.anchorX - width + SHAPE_TEXT_SIDE_INSET : label.anchorX - width / 2,
    y: label.top,
    width,
    height: Math.ceil(lines.length * fontSize * TEXT_LINE_HEIGHT + 8),
  };
}
