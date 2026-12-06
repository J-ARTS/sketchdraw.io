import type { InteropEmbeddedFont, InteropFontFamily, InteropFontNeed } from '@/interop';
import { FONT_FAMILY_CSS } from './constants';

/**
 * The fonts of the canvas for an SVG picture (#316). A picture names its fonts, but a program that opens the file
 * has them only by chance, and then shows the text in another font and other widths. With the font files in the
 * picture it shows the text as the canvas does. The files are the ones the app loads for the canvas: they are read
 * from its style sheets, and only the parts that hold a character the picture writes are taken.
 */

/** One font file the app can load, as its style sheet describes it. */
export interface FontFaceSource {
  /** The family name of the style sheet, such as `Inter Variable`. */
  family: string;
  /** Address of the file. */
  url: string;
  /** The weights the file holds, as CSS. */
  weight: string;
  style: string;
  /** The characters the file holds, as a CSS `unicode-range`; empty for every character. */
  unicodeRange: string;
}

const unquoted = (value: string): string => value.trim().replace(/^(["'])(.*)\1$/, '$2');

/** The family name the canvas asks for first, per font of an element style. */
const CANVAS_FAMILY = new Map<string, InteropFontFamily>(
  (Object.entries(FONT_FAMILY_CSS) as Array<[InteropFontFamily, string]>).map(([family, css]) => [unquoted(css.split(',')[0]!), family]),
);

/** The WOFF2 files the style sheets of the page name. A sheet of another origin cannot be read and is left out. */
export function fontFaceSources(sheets: Iterable<CSSStyleSheet>, base: string): FontFaceSource[] {
  const sources: FontFaceSource[] = [];
  for (const sheet of sheets) {
    let rules: CSSRuleList;
    try { rules = sheet.cssRules; }
    catch { continue; }
    for (const rule of Array.from(rules)) {
      if (!(rule instanceof CSSFontFaceRule)) continue;
      const file = /url\(\s*(["']?)([^"')]+)\1\s*\)\s*format\(\s*["']?woff2/i.exec(rule.style.getPropertyValue('src'));
      if (!file) continue;
      sources.push({
        family: unquoted(rule.style.getPropertyValue('font-family')),
        url: new URL(file[2]!, sheet.href ?? base).href,
        weight: rule.style.getPropertyValue('font-weight').trim() || '400',
        style: rule.style.getPropertyValue('font-style').trim() || 'normal',
        unicodeRange: rule.style.getPropertyValue('unicode-range').trim(),
      });
    }
  }
  return sources;
}

/** Whether a font file with the given `unicode-range` holds one of the characters of `text`. */
export function unicodeRangeCovers(unicodeRange: string, text: string): boolean {
  if (!unicodeRange.trim()) return true;
  const spans = unicodeRange.split(',').flatMap((part) => {
    const match = /^U\+([0-9A-F?]{1,6})(?:-([0-9A-F]{1,6}))?$/i.exec(part.trim());
    if (!match) return [];
    return [[parseInt(match[1]!.replace(/\?/g, '0'), 16), parseInt(match[2] ?? match[1]!.replace(/\?/g, 'F'), 16)] as const];
  });
  for (const character of text) {
    const code = character.codePointAt(0)!;
    if (spans.some(([from, to]) => code >= from && code <= to)) return true;
  }
  return false;
}

async function readBase64(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Font file could not be read (${response.status}).`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = '';
  for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(binary);
}

/** A font file is read once; the files do not change while the app runs. */
const loaded = new Map<string, Promise<string>>();

/**
 * The font files a picture needs: for every font it writes in, the files that hold one of its characters. `sources`
 * and `read` are given by tests; the app reads its own style sheets and files.
 */
export async function loadSvgFonts(
  needs: readonly InteropFontNeed[],
  sources: readonly FontFaceSource[] = fontFaceSources(document.styleSheets, document.baseURI),
  read: (url: string) => Promise<string> = (url) => {
    let pending = loaded.get(url);
    if (!pending) { pending = readBase64(url); loaded.set(url, pending); pending.catch(() => loaded.delete(url)); }
    return pending;
  },
): Promise<InteropEmbeddedFont[]> {
  const wanted = sources.flatMap((source) => {
    const family = CANVAS_FAMILY.get(source.family);
    const need = family && needs.find((entry) => entry.family === family);
    if (!family || !need || !/^(normal|italic)$/.test(source.style) || !unicodeRangeCovers(source.unicodeRange, need.text)) return [];
    return [{ family, source }];
  });
  return Promise.all(wanted.map(async ({ family, source }): Promise<InteropEmbeddedFont> => ({
    family,
    data: await read(source.url),
    weight: source.weight,
    style: source.style as 'normal' | 'italic',
    ...(source.unicodeRange ? { unicodeRange: source.unicodeRange } : {}),
  })));
}
