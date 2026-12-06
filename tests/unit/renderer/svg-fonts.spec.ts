import { describe, expect, test } from 'vitest';
import { loadSvgFonts, unicodeRangeCovers, type FontFaceSource } from '@/renderer/lib/svg-fonts';

// #316: the font files of the canvas for an SVG picture, chosen by the characters the picture writes.
const LATIN = 'U+0000-00FF, U+0131, U+2000-206F';
const CYRILLIC = 'U+0301, U+0400-045F, U+0490-0491';
const source = (value: Partial<FontFaceSource>): FontFaceSource => ({ family: 'Inter Variable', url: 'app://fonts/inter-latin.woff2', weight: '100 900', style: 'normal', unicodeRange: LATIN, ...value });
const SOURCES = [
  source({}),
  source({ url: 'app://fonts/inter-cyrillic.woff2', unicodeRange: CYRILLIC }),
  source({ family: 'JetBrains Mono Variable', url: 'app://fonts/mono-latin.woff2', weight: '100 800' }),
  source({ family: 'Caveat Variable', url: 'app://fonts/caveat-latin.woff2', weight: '400 700' }),
  source({ family: 'Some Other Font', url: 'app://fonts/other.woff2' }),
];
const read = async (url: string) => `data-of:${url}`;

describe('fonts for an SVG picture', () => {
  test('a font file is taken when it holds one of the characters', () => {
    expect(unicodeRangeCovers(LATIN, 'Abc')).toBe(true);
    expect(unicodeRangeCovers(LATIN, 'Привет')).toBe(false);
    expect(unicodeRangeCovers(CYRILLIC, 'Hi Привет')).toBe(true);
    expect(unicodeRangeCovers('U+4??', 'Привет')).toBe(true);
    expect(unicodeRangeCovers('U+1F600-1F64F', '😀')).toBe(true);
    // A file without a range holds every character; an unreadable range holds none.
    expect(unicodeRangeCovers('', '→')).toBe(true);
    expect(unicodeRangeCovers('all of them', 'a')).toBe(false);
  });

  test('only the fonts the picture writes in are read, and of those only the parts with its characters', async () => {
    const fonts = await loadSvgFonts([{ family: 'sans', text: 'Hallo' }, { family: 'mono', text: 'code()' }], SOURCES, read);
    expect(fonts).toEqual([
      { family: 'sans', data: 'data-of:app://fonts/inter-latin.woff2', weight: '100 900', style: 'normal', unicodeRange: LATIN },
      { family: 'mono', data: 'data-of:app://fonts/mono-latin.woff2', weight: '100 800', style: 'normal', unicodeRange: LATIN },
    ]);
    const mixed = await loadSvgFonts([{ family: 'sans', text: 'Hallo Привет' }], SOURCES, read);
    expect(mixed.map((entry) => entry.data)).toEqual(['data-of:app://fonts/inter-latin.woff2', 'data-of:app://fonts/inter-cyrillic.woff2']);
    expect(await loadSvgFonts([], SOURCES, read)).toEqual([]);
  });

  test('a file that cannot be read fails the whole reading, so the caller can say so', async () => {
    await expect(loadSvgFonts([{ family: 'sans', text: 'a' }], SOURCES, async () => { throw new Error('gone'); })).rejects.toThrow('gone');
  });
});
