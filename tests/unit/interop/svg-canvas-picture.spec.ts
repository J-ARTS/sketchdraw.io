import { describe, expect, it } from 'vitest';
import { createDocument, createElement, type ElementStyle, type SketchDocument, type SketchElement } from '@/domain';
import { importSvg, InteropError, prepareSvgExport, svgFontNeeds, type InteropEmbeddedFont } from '@/interop';
import { CANVAS_FONT_FAMILY, isEmbeddedFontSheet, svgProjectionForValidation } from '@/interop/export';
import { FONT_FAMILY_CSS } from '@/renderer/lib/constants';

// #316: SVG picture 5 draws what the canvas draws. The pictures themselves are compared pixel by pixel in
// tests/ui/interop.spec.ts; these tests name what the picture is made of.
const base = createElement('rectangle').style;
const style = (value: Partial<ElementStyle>): ElementStyle => ({ ...base, ...value });
function page(elements: Array<Partial<SketchElement> & { kind: SketchElement['kind'] }>): SketchDocument {
  const document = createDocument('Bild');
  document.componentSets = [{ id: 'generic', name: 'Generic', version: '1', components: [{ type: 'generic.component', name: 'Component', provider: 'generic', category: 'Basic', defaultWidth: 100, defaultHeight: 80, style: {}, widgets: [] }] }];
  return { ...document, elements: elements.map(({ kind, ...rest }, index) => createElement(kind, { id: `e${index}`, pageId: document.pages[0]!.id, x: index * 200, y: 0, width: 160, height: 90, ...rest })) };
}
const picture = (document: SketchDocument): string => prepareSvgExport(document, { embedDocument: false }).contents;
/** The markup of element `index`. */
const group = (svg: string, index: number): string => new RegExp(`<g id="sd-${index}"[^>]*>.*?</g>(?=<g id="sd-|</svg>)`, 's').exec(svg)![0]!;
const codes = (result: { diagnostics: ReadonlyArray<{ code: string }> }) => result.diagnostics.map((entry) => entry.code);
/** What a picture is read as without its embedded document; the group of every element comes back as a container around it. */
const read = (svg: string) => importSvg(svg).document.elements.filter((element) => element.kind !== 'container');
const font = (value: Partial<InteropEmbeddedFont> = {}): InteropEmbeddedFont => ({ family: 'sans', data: 'd09GMgABAAAA', weight: '100 900', style: 'normal', unicodeRange: 'U+0000-00FF, U+2000-206F', ...value });

describe('SVG picture 5: shapes and lines as the canvas draws them', () => {
  it('states its size and asks for the smoothing of text the canvas has', () => {
    const svg = picture(page([{ kind: 'rectangle' }]));
    // 160 × 90 with a line of 2 and the margin of 16 on every side.
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="-17 -17 194 124" width="194" height="124" style="-webkit-font-smoothing:antialiased">/);
  });

  it('draws round line ends and corners, and the corner radii of the canvas', () => {
    const svg = picture(page([
      { kind: 'rectangle' },
      { kind: 'container' },
      { kind: 'container', style: style({ cornerRadius: 12 }) },
      { kind: 'component', componentType: 'generic.component' },
    ]));
    expect(group(svg, 0)).toContain('<rect x="0" y="0" width="160" height="90" rx="3" data-sketchdraw-shape="square"');
    expect(group(svg, 0)).toContain('stroke-linecap="round" stroke-linejoin="round"');
    expect(group(svg, 1)).toContain('<rect x="0" y="0" width="160" height="90" rx="3"');
    expect(group(svg, 2)).toContain('<rect x="0" y="0" width="160" height="90" rx="12"');
    expect(group(svg, 3)).toContain('<rect x="0" y="0" width="160" height="90" rx="10"');
  });

  it('draws triangles and rounded diamonds from the outline of the canvas, in the group a shape is read from', () => {
    const svg = picture(page([
      { kind: 'rectangle', shapeVariant: 'triangle' },
      { kind: 'diamond', style: style({ cornerRadius: 10 }) },
      { kind: 'diamond' },
    ]));
    expect(group(svg, 0)).toContain('<g width="160" height="90" data-sketchdraw-shape="triangle"');
    expect(group(svg, 0)).toContain('<path d="M80 0 Q80 0 80 0 L160 90 Q160 90 160 90 L0 90 Q0 90 0 90 Z"/>');
    expect(group(svg, 1)).toMatch(/<g width="160" height="90" data-sketchdraw-shape="diamond"[^>]*><path d="M[^"]+ Q80 0 [^"]+Z"\/>/);
    expect(group(svg, 2)).toContain('<polygon points="80,0 160,45 80,90 0,45" data-sketchdraw-shape="diamond"');
    // Without the embedded document the triangle and the rounded diamond come back as the shapes they are; a plain
    // diamond is read as its outline, as before.
    expect(read(svg).map((element) => [element.kind, element.shapeVariant, element.width, element.height])).toEqual([['rectangle', 'triangle', 160, 90], ['diamond', 'diamond', 160, 90], ['path', undefined, 160, 90]]);
  });

  it('writes the dash patterns of the canvas', () => {
    const svg = picture(page([{ kind: 'rectangle', style: style({ strokeDash: 'dashed' }) }, { kind: 'rectangle', style: style({ strokeDash: 'dotted' }) }, { kind: 'rectangle', style: style({ strokeDash: 'animated' }) }]));
    expect(group(svg, 0)).toContain('stroke-dasharray="8 6"');
    expect(group(svg, 1)).toContain('stroke-dasharray="2 5"');
    expect(group(svg, 2)).toContain('stroke-dasharray="8 6"');
    // Read back without the embedded document, the dots are dots and nothing was approximated.
    expect(read(svg).map((element) => element.style.strokeDash)).toEqual(['dashed', 'dotted', 'dashed']);
    expect(codes(importSvg(svg))).not.toContain('STYLE_APPROXIMATED');
  });

  it('sets the opacity on the element as a whole, not on each of its parts', () => {
    const svg = picture(page([{ kind: 'rectangle', text: 'A', style: style({ opacity: .4 }) }, { kind: 'rectangle', text: 'B' }]));
    expect(svg).toContain('<g id="sd-0" transform="translate(0 0) rotate(0 80 45)" opacity="0.4">');
    expect(group(svg, 0).slice(group(svg, 0).indexOf('>') + 1)).not.toContain('opacity');
    expect(svg).toContain('<g id="sd-1" transform="translate(200 0) rotate(0 80 45)">');
  });

  it('draws a connector unfilled, with the line ends of the canvas', () => {
    const connector = (startMarker: SketchElement['startMarker'], endMarker: SketchElement['endMarker'], fill = 'transparent') => group(picture(page([{ kind: 'connector', points: [{ x: 0, y: 0 }, { x: 160, y: 90 }], startMarker, endMarker, style: style({ stroke: '#112233', fill, strokeWidth: 2 }) }])), 0);
    const arrows = connector('line-arrow', 'solid-arrow');
    expect(arrows).toContain('<marker id="sd-0-start" markerWidth="12" markerHeight="12" refX="10" refY="6" orient="auto-start-reverse" markerUnits="userSpaceOnUse"><path d="M2 1.5 L10 6 L2 10.5" fill="none" stroke="#112233" stroke-width="2"/></marker>');
    expect(arrows).toContain('<marker id="sd-0-end" markerWidth="12" markerHeight="12" refX="10" refY="6" orient="auto-start-reverse" markerUnits="userSpaceOnUse"><path d="M1 1 L11 6 L1 11 Z" fill="#112233" stroke="#112233"/></marker>');
    expect(arrows).toMatch(/<path d="[^"]+" stroke="#112233" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" marker-start="url\(#sd-0-start\)" marker-end="url\(#sd-0-end\)"\/>/);
    // An open line end is filled with the fill of the line, or with paper where the line has none.
    expect(connector('triangle', 'diamond')).toContain('<path d="M1 1 L11 6 L1 11 Z" fill="#ffffff" stroke="#112233" stroke-width="1.5"/>');
    expect(connector('circle', 'none', '#abcdef')).toContain('<circle cx="6" cy="6" r="4.5" fill="#abcdef" stroke="#112233" stroke-width="1.5"/>');
    expect(connector('zero-or-many', 'exactly-one')).toContain('<marker id="sd-0-start" markerWidth="20" markerHeight="14" refX="17" refY="7"');
  });

  it('writes the text of a connector on a field at its place along the line', () => {
    const line = (metadata?: Record<string, string>) => group(picture(page([{ kind: 'connector', width: 200, height: 0, points: [{ x: 0, y: 0 }, { x: 200, y: 0 }], text: 'HTTPS', style: style({ fontSize: 10 }), ...(metadata ? { metadata } : {}) }])), 0);
    // 5 characters of 10 px: 5 × 6.2 + 16 wide, 12.5 + 3.5 high, in the middle of the line.
    expect(line()).toContain('<rect x="76.5" y="-8" width="47" height="16" rx="4" fill="#ffffff"/>');
    expect(line()).toMatch(/<text x="100" fill="[^"]+" font-size="10" font-family="[^"]+" text-anchor="middle" dominant-baseline="central"><tspan x="100" y="0">HTTPS<\/tspan><\/text>/);
    // A quarter along the line, above it: 4 px between the field and the line.
    expect(line({ 'connector:label-position': '0.25', 'connector:label-placement': 'above' })).toContain('<rect x="26.5" y="-20" width="47" height="16" rx="4" fill="#ffffff"/>');
  });

  it('hangs text from the top of its line and cuts it off at the box of the element', () => {
    const svg = picture(page([
      { kind: 'text', text: 'Frei', style: style({ fontSize: 13 }) },
      { kind: 'text', text: 'Frei', style: style({ fontSize: 13, fontFamily: 'mono' }) },
      { kind: 'text', text: 'a  b' },
    ]));
    expect(group(svg, 0)).toContain('<defs><clipPath id="sd-0-clip"><rect width="160" height="90"/></clipPath></defs><text clip-path="url(#sd-0-clip)"');
    // Inter: 0.96875 × 13 = 12.59 → 13; JetBrains Mono: 1.02 × 13 = 13.26 → 13; at 16 px Inter 15.5 → 16.
    expect(group(svg, 0)).toContain('<tspan x="0" y="13">Frei</tspan>');
    expect(group(svg, 1)).toContain('<tspan x="0" y="13">Frei</tspan>');
    expect(group(svg, 2)).toContain('<tspan x="0" y="16">a  b</tspan>');
    // Spaces are drawn as the canvas draws them; the pictures before kept every one of them.
    expect(group(svg, 2)).not.toContain('xml:space');
  });

  it('writes the text of a note and the name of a component in the lines of the canvas', () => {
    const svg = picture(page([
      { kind: 'sticky-note', width: 240, height: 240, text: 'Eine Notiz mit einem langen Text, der im Bild umbrochen wird', author: 'Ada' },
      { kind: 'component', componentType: 'generic.component', text: 'Readable component', style: style({ textAlign: 'center' }) },
    ]));
    // 240 wide with 20 on each side, 20 px: 16 characters per line, from 20 px below the top, 25 px apart.
    expect([...group(svg, 0).matchAll(/<tspan x="20" y="(\d+)">([^<]*)<\/tspan>/g)].map((match) => [Number(match[1]), match[2]])).toEqual([[39, 'Eine Notiz mit'], [64, 'einem langen'], [89, 'Text, der im'], [114, 'Bild umbrochen'], [139, 'wird']]);
    expect(group(svg, 0)).toContain('>Ada</text>');
    // 160 wide with 8 on each side: 15 characters per line, below the symbol at 0.58 of the height.
    expect([...group(svg, 1).matchAll(/<tspan x="80" y="([\d.]+)">([^<]*)<\/tspan>/g)].map((match) => [Math.round(Number(match[1]) * 10) / 10, match[2]])).toEqual([[68.2, 'Readable'], [88.2, 'component']]);
  });

  it('writes no text onto an image', () => {
    const document = page([{ kind: 'image', assetId: 'a', label: 'bild.png' }]);
    document.assets = { a: { id: 'a', mimeType: 'image/png', name: 'bild', dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=' } };
    expect(picture(document)).not.toContain('<text');
  });

  it('names the fonts of the canvas in its order', () => {
    const names = (stack: string) => stack.split(',').map((name) => name.trim().replace(/^'(.*)'$/, '$1'));
    for (const family of ['sans', 'mono', 'roboto', 'scribbled'] as const) {
      const canvas = names(FONT_FAMILY_CSS[family]), written = names(CANVAS_FONT_FAMILY[family]);
      // The names of the canvas, in its order; a picture may add the name the font has when it is installed.
      expect(written.filter((name) => canvas.includes(name)), family).toEqual(canvas);
      expect(written[0], family).toBe(canvas[0]);
    }
  });
});

describe('SVG picture 5: the pictures before it', () => {
  const document = page([
    { kind: 'rectangle', text: 'API', style: style({ strokeDash: 'dotted', opacity: .5 }) },
    { kind: 'connector', points: [{ x: 0, y: 0 }, { x: 160, y: 90 }], endMarker: 'solid-arrow', text: 'ruft' },
  ]);

  it('picture 4 is still drawn as it was', () => {
    const before = svgProjectionForValidation(document, 4).replace(/<metadata>.*<\/metadata>/s, '');
    expect(before).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="[^"]+"><title>/);
    expect(before).toContain('<rect x="0" y="0" width="160" height="90" data-sketchdraw-shape="square" stroke="#1e293b" fill="#ffffff" stroke-width="2" opacity="0.5" stroke-dasharray="2 4"/>');
    expect(before).toContain('font-family="Inter, sans-serif"');
    expect(before).toContain('<path d="M1 1L12 7L1 13Z"');
    expect(before).toContain('xml:space="preserve"');
    expect(before).not.toContain('clip-path');
  });

  it('a file of picture 4 is still read as an own file, and so is a file of today', () => {
    for (const version of [4, 5] as const) {
      const result = importSvg(svgProjectionForValidation(document, version));
      expect(result.fidelity, `picture ${version}`).toBe('own-roundtrip');
      expect(result.document.elements.map((element) => element.text), `picture ${version}`).toEqual(['API', 'ruft']);
    }
    // The picture of today under the number of the one before is not what that exporter drew.
    const today = svgProjectionForValidation(document, 5);
    const relabelled = today.replace(/(<sd:document[^>]*>)([^<]+)</, (_all, open: string, envelope: string) => `${open}${Buffer.from(Buffer.from(envelope, 'base64').toString('utf8').replace('"projection":"svg-v5"', '"projection":"svg-v4"'), 'utf8').toString('base64')}<`);
    expect(codes(importSvg(relabelled))).toContain('EMBEDDED_MODEL_STALE');
  });
});

describe('SVG picture 5: the fonts of the canvas in the file', () => {
  const document = page([
    { kind: 'rectangle', text: 'Über → Ziel' },
    { kind: 'text', text: 'code()', style: style({ fontFamily: 'mono' }) },
    { kind: 'rectangle' },
  ]);

  it('names the fonts a picture writes in and the characters it writes', () => {
    const needs = svgFontNeeds(document);
    expect(needs.map((need) => need.family)).toEqual(['sans', 'mono']);
    for (const character of 'Über→Ziel') expect(needs[0]!.text).toContain(character);
    expect(needs[1]!.text).toContain('(');
    expect(needs[1]!.text).not.toContain('Ü');
    // A picture without text needs no font.
    expect(svgFontNeeds(page([{ kind: 'rectangle' }]))).toEqual([]);
  });

  it('writes the font files it is handed as one style sheet, and only those of fonts the picture writes in', () => {
    const fonts = [font(), font({ family: 'mono', weight: '100 800' }), font({ family: 'scribbled' }), font()];
    const result = prepareSvgExport(document, { fonts });
    expect(result.embedsFonts).toBe(true);
    const sheet = /<style>([^<]*)<\/style>/.exec(result.contents)![1]!;
    expect(sheet).toBe('@font-face{font-family:"Inter Variable";font-style:normal;font-weight:100 900;src:url(data:font/woff2;base64,d09GMgABAAAA) format("woff2");unicode-range:U+0000-00FF,U+2000-206F;}@font-face{font-family:"JetBrains Mono Variable";font-style:normal;font-weight:100 800;src:url(data:font/woff2;base64,d09GMgABAAAA) format("woff2");unicode-range:U+0000-00FF,U+2000-206F;}');
    expect(isEmbeddedFontSheet(sheet)).toBe(true);
    // The names of the sheet are the first names the texts ask for.
    expect(result.contents).toContain('font-family="Inter Variable, Inter, system-ui, sans-serif"');
    expect(result.contents).toContain('font-family="JetBrains Mono Variable, JetBrains Mono, ui-monospace, monospace"');
    // Without fonts the picture names them only.
    const plain = prepareSvgExport(document);
    expect(plain.embedsFonts).toBe(false);
    expect(plain.contents).not.toContain('<style>');
  });

  it('refuses a font that is not a font file of the canvas', () => {
    for (const bad of [font({ data: 'AAAA);}*{fill:red' }), font({ weight: '400;src:url(x)' }), font({ style: 'oblique' as 'normal' }), font({ unicodeRange: 'U+0-7F;}svg{display:none' }), font({ family: 'comic' as 'sans' })]) {
      let thrown: unknown;
      try { prepareSvgExport(document, { fonts: [bad] }); } catch (error) { thrown = error; }
      expect(thrown, JSON.stringify(bad)).toBeInstanceOf(InteropError);
      expect((thrown as InteropError).code).toBe('INVALID_FONT');
    }
  });

  it('a file with fonts is the same picture: it comes back from its embedded document', () => {
    const svg = prepareSvgExport(document, { fonts: [font(), font({ family: 'mono' })] }).contents;
    const result = importSvg(svg);
    expect(result.fidelity).toBe('own-roundtrip');
    expect(result.document.elements.map((element) => element.text)).toEqual(['Über → Ziel', 'code()', undefined]);
    // A style sheet that says more than fonts is a changed picture.
    for (const changed of [svg.replace('</style>', 'text{fill:red}</style>'), svg.replace('<style>', '<style media="print">'), svg.replace('</style>', '</style><style>rect{display:none}</style>')])
      expect(codes(importSvg(changed))).toContain('EMBEDDED_MODEL_STALE');
  });

  it('without the embedded document the fonts are left out and nothing else is said about them', () => {
    const svg = prepareSvgExport(page([{ kind: 'rectangle' }, { kind: 'text', text: 'Hi' }]), { embedDocument: false, fonts: [font()] }).contents;
    expect(svg).toContain('<style>@font-face{');
    expect(read(svg).map((element) => element.kind)).toEqual(['rectangle', 'text']);
    expect(importSvg(svg).diagnostics.filter((entry) => entry.property === 'style')).toEqual([]);
    // Any other style sheet is still left out with a note.
    expect(importSvg(svg.replace('</style>', '</style><style>rect{fill:red}</style>')).diagnostics.filter((entry) => entry.property === 'style').map((entry) => entry.code)).toEqual(['STYLE_APPROXIMATED']);
  });
});
