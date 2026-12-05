import { deflateSync, strToU8 } from 'fflate';
import { describe, expect, test } from 'vitest';
import { createElement, type SketchElement } from '@/domain';
import { importDrawio } from '@/interop';
import { withAlpha } from '@/interop/drawio';
import { hitElement } from '@/renderer/lib/geometry';

/**
 * Cells in the spelling of files that are drawn by scripts rather than in draw.io's editor (#314): colours with
 * their own opacity, rounded corners given as a diameter, texts placed with spacings, shapes carried as outlines.
 * Written by hand for these tests; no content of a foreign file.
 */
const TEXT = 'html=0;whiteSpace=nowrap;fontFamily=Geist Mono;fontSize=8;fontColor=#4f5d75;fontStyle=0;spacing=0;';
function file(cells: string): string {
  return `<mxfile><diagram name="design" id="design"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>${cells}</root></mxGraphModel></diagram></mxfile>`;
}
function vertex(id: string, style: string, box: [number, number, number, number], value = '', parent = '1'): string {
  return `<mxCell id="${id}" value="${value}" style="${style}" vertex="1" parent="${parent}"><mxGeometry x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}" as="geometry"/></mxCell>`;
}
/** draw.io keeps a stencil as base64 of the deflated, URI-encoded XML. */
function stencil(xml: string): string {
  return `stencil(${Buffer.from(deflateSync(strToU8(encodeURIComponent(xml)))).toString('base64')})`;
}
function elements(cells: string): SketchElement[] { return importDrawio(file(cells)).document.elements; }

describe('draw.io files of drawing scripts', () => {
  test('fill, line and text opacity become part of the colours', () => {
    const [box] = elements(vertex('a', 'fillColor=#2d3142;fillOpacity=4;strokeColor=#2d3142;strokeOpacity=30;fontColor=#ffffff;textOpacity=50;', [0, 0, 160, 48], 'A'));
    expect(box!.style.fill).toBe('#2d31420a');
    expect(box!.style.stroke).toBe('#2d31424d');
    expect(box!.style.textColor).toBe('#ffffff80');
    expect(box!.style.opacity).toBe(1);
    expect(withAlpha('transparent', .5)).toBe('transparent');
    expect(withAlpha('#abc', 1)).toBe('#abc');
    expect(withAlpha('rgba(255, 0, 0, 0.5)', .5)).toBe('#ff000040');
    expect(withAlpha('#112233', 0)).toBe('transparent');
  });

  test('a rounded cell is a rounded rectangle with the radius draw.io draws', () => {
    const list = elements(
      vertex('pill', 'rounded=1;arcSize=40;absoluteArcSize=1;fillColor=#ffffff;strokeColor=#000000;', [0, 0, 160, 48])
      + vertex('share', 'rounded=1;arcSize=10;fillColor=#ffffff;strokeColor=#000000;', [0, 100, 200, 100])
      + vertex('sharp', 'rounded=0;fillColor=#ffffff;strokeColor=#000000;', [0, 300, 200, 100])
      + vertex('silent', 'fillColor=#ffffff;strokeColor=#000000;', [0, 500, 200, 100]));
    expect(list[0]).toMatchObject({ kind: 'rectangle', shapeVariant: 'rounded' });
    expect(list[0]!.style.cornerRadius).toBe(20);
    expect(list[1]!.style.cornerRadius).toBe(10);
    // draw.io's rectangle has sharp corners, the rectangle of the app slightly soft ones: a cell that says
    // "not rounded" keeps its sharp corners as a rounded rectangle without a radius.
    expect(list[2]).toMatchObject({ kind: 'rectangle', shapeVariant: 'rounded' });
    expect(list[2]!.style.cornerRadius).toBe(0);
    expect(list[3]!.shapeVariant).toBeUndefined();
    expect(list[3]!.style.cornerRadius).toBeUndefined();
    const result = importDrawio(file(vertex('pill', 'rounded=1;arcSize=40;absoluteArcSize=1;', [0, 0, 160, 48])));
    expect(result.diagnostics.filter(entry => ['rounded', 'arcSize', 'absoluteArcSize'].includes(entry.property ?? ''))).toEqual([]);
  });

  test('a filled outline becomes a filled line, a whole circle an ellipse', () => {
    const triangle = stencil('<shape w="16" h="12" aspect="variable" strokewidth="inherit"><foreground><path><move x="3" y="2"/><line x="13" y="2"/><line x="8" y="12"/><close/></path><fill/></foreground></shape>');
    const dot = stencil('<shape w="16" h="12" aspect="variable" strokewidth="inherit"><foreground><path><move x="4" y="6"/><arc rx="4" ry="4" x-axis-rotation="0" large-arc-flag="1" sweep-flag="1" x="12" y="6"/><arc rx="4" ry="4" x-axis-rotation="0" large-arc-flag="1" sweep-flag="1" x="4" y="6"/><close/></path><fillstroke/></foreground></shape>');
    const result = importDrawio(file(
      vertex('tri', `shape=${triangle};fillColor=#bf4520;strokeColor=none;`, [100, 100, 32, 24])
      + vertex('dot', `shape=${dot};fillColor=#4f5d75;strokeColor=#f5f5f5;strokeWidth=1.5;`, [200, 100, 16, 12])));
    const [tri, circle] = result.document.elements;
    expect(tri).toMatchObject({ kind: 'path', x: 106, y: 104, width: 20, height: 20 });
    expect(tri!.style).toMatchObject({ fill: '#bf4520', stroke: 'transparent' });
    expect(tri!.points).toEqual([{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 10, y: 20 }, { x: 0, y: 0 }]);
    expect(circle).toMatchObject({ kind: 'ellipse', x: 204, y: 102, width: 8, height: 8 });
    expect(circle!.style).toMatchObject({ fill: '#4f5d75', stroke: '#f5f5f5', strokeWidth: 1.5 });
    expect(result.diagnostics.filter(entry => entry.code === 'UNSUPPORTED_SHAPE')).toEqual([]);
  });

  test('several outlines share one fill and keep their own lines', () => {
    const two = stencil('<shape w="40" h="10" aspect="variable" strokewidth="inherit"><foreground><path><move x="0" y="0"/><line x="10" y="0"/><line x="10" y="10"/><close/><move x="30" y="0"/><line x="40" y="0"/><line x="40" y="10"/><close/></path><fillstroke/></foreground></shape>');
    const list = elements(vertex('two', `shape=${two};fillColor=#112233;strokeColor=#445566;strokeWidth=1;`, [0, 0, 40, 10]));
    expect(list.map(element => element.kind)).toEqual(['path', 'path', 'path']);
    // The fill walks from the first outline to the second and back; the way encloses nothing.
    expect(list[0]!.style).toMatchObject({ fill: '#112233', stroke: 'transparent' });
    expect(list[0]!.points).toEqual([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 0 }, { x: 30, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 10 }, { x: 30, y: 0 }, { x: 0, y: 0 }]);
    expect(list.slice(1).map(element => element.style.fill)).toEqual(['transparent', 'transparent']);
    expect(list.slice(1).map(element => element.style.stroke)).toEqual(['#445566', '#445566']);
  });

  test('an unreadable stencil stays a box with a note', () => {
    const result = importDrawio(file(vertex('bad', 'shape=stencil(AAAA);fillColor=#ffffff;', [0, 0, 40, 40])));
    expect(result.document.elements[0]!.kind).toBe('rectangle');
    expect(result.diagnostics.some(entry => entry.code === 'UNSUPPORTED_SHAPE')).toBe(true);
  });

  test('a triangle points where draw.io points it', () => {
    const list = elements(
      vertex('up', 'triangle;direction=north;fillColor=#ffffff;strokeColor=#000000;', [0, 0, 40, 40])
      + vertex('east', 'triangle;fillColor=#ffffff;strokeColor=#000000;', [100, 0, 40, 40]));
    expect(list[0]).toMatchObject({ kind: 'rectangle', shapeVariant: 'triangle' });
    expect(list[1]!.kind).toBe('path');
    expect(list[1]!.points).toEqual([{ x: 0, y: 0 }, { x: 40, y: 20 }, { x: 0, y: 40 }, { x: 0, y: 0 }]);
    expect(list[1]!.style.fill).toBe('#ffffff');
  });

  test('free text stands where draw.io starts it', () => {
    const list = elements(
      vertex('top', `text;${TEXT}align=left;verticalAlign=top;strokeColor=none;fillColor=none;`, [40, 24, 200, 12], 'EYEBROW')
      + vertex('right', `text;${TEXT}align=right;verticalAlign=middle;strokeColor=none;fillColor=none;`, [100, 100, 80, 24], 'uuid'));
    // Top text: 5 units of base spacing, the baseline 7 further down, the top of the line one ascent above it.
    expect(list[0]).toMatchObject({ kind: 'text', x: 40, text: 'EYEBROW' });
    expect(list[0]!.y).toBeCloseTo(24 + 5 + 7 - 1.02 * 8, 5);
    // Right text ends at the right edge of the cell: the canvas ends it 8 units before the edge of its element.
    expect(list[1]!.x + list[1]!.width - 8).toBe(180);
    expect(list[1]!.width).toBeGreaterThanOrEqual(4 * 8 * .6 + 8);
    expect(list[1]!.y).toBeCloseTo(100 + 12 + 7 - 4 - 1.02 * 8, 5);
    expect(list[1]!.style.verticalAlign).toBeUndefined();
  });

  test('a label that the shape shows at the same place stays in the shape', () => {
    const [box] = elements(vertex('step', 'rounded=1;arcSize=12;absoluteArcSize=1;html=0;whiteSpace=nowrap;fontFamily=Geist;fontSize=12;fontColor=#2d3142;fontStyle=1;align=center;verticalAlign=top;spacing=0;spacingTop=13;fillColor=#ffffff;strokeColor=#2d3142;', [420, 200, 160, 48], 'Do it manually once'));
    // Top with 13 units of spacing is the middle of a box of 48 units.
    expect(box).toMatchObject({ kind: 'rectangle', shapeVariant: 'rounded', text: 'Do it manually once' });
    expect(box!.style.verticalAlign).toBeUndefined();
    expect(box!.style.textAlign).toBe('center');
  });

  test('a label the shape would break or move stands on it as a free text that moves with it', () => {
    const list = elements(vertex('chip', `rounded=1;arcSize=4;absoluteArcSize=1;${TEXT}align=center;verticalAlign=middle;strokeColor=#2d3142;fillColor=none;strokeWidth=0.8;`, [120, 36, 20, 12], 'PK'));
    expect(list.map(element => element.kind)).toEqual(['container', 'text']);
    const [chip, text] = list as [SketchElement, SketchElement];
    expect(chip).toMatchObject({ x: 120, y: 36, width: 20, height: 12, text: '', label: 'PK' });
    expect(chip.style.cornerRadius).toBe(2);
    expect(text).toMatchObject({ text: 'PK', parentId: chip.id });
    expect(text.x + text.width / 2).toBe(130);
    expect(text.style).toMatchObject({ textAlign: 'center', fontFamily: 'mono', textColor: '#4f5d75', fill: 'transparent' });
    // An ellipse cannot hold elements; its text is free and follows the ellipse in the stacking order.
    const round = elements(vertex('dot', `ellipse;${TEXT}align=center;verticalAlign=middle;fillColor=#ffffff;`, [0, 0, 14, 14], '12'));
    expect(round.map(element => element.kind)).toEqual(['ellipse', 'text']);
    expect(round[1]!.parentId).toBeUndefined();
  });

  test('text with a fill or a line of its own is a box that holds the text', () => {
    const list = elements(
      vertex('badge', `text;${TEXT}fontColor=#ffffff;align=center;verticalAlign=middle;strokeColor=none;fillColor=#7c8f6f;rounded=1;arcSize=8;absoluteArcSize=1;`, [5, 72, 24, 11], 'LS')
      + vertex('free', `text;${TEXT}align=left;verticalAlign=top;strokeColor=none;fillColor=none;`, [5, 100, 100, 12], 'free'));
    expect(list.map(element => element.kind)).toEqual(['container', 'text', 'text']);
    expect(list[0]!.style).toMatchObject({ fill: '#7c8f6f', stroke: 'transparent', cornerRadius: 4 });
    expect(list[1]).toMatchObject({ text: 'LS', parentId: list[0]!.id });
    expect(list[1]!.style.textColor).toBe('#ffffff');
  });

  test('cells without spacings keep the reading they always had', () => {
    const [text] = elements(vertex('t', 'text;html=0;fontSize=16;fontColor=#000000;align=left;verticalAlign=top;', [10, 20, 120, 40], 'Text'));
    expect(text).toMatchObject({ kind: 'text', x: 10, y: 20, width: 120, height: 40 });
  });

  test('a line ends at the stated point, or on the outline when it states none', () => {
    const box = 'fillColor=#ffffff;strokeColor=#000000;';
    const list = elements(
      vertex('a', box, [0, 0, 100, 60]) + vertex('b', box, [300, 0, 100, 60]) + vertex('c', `ellipse;${box}`, [300, 200, 100, 100])
      + '<mxCell id="stated" style="exitX=1;exitY=0.5;entryX=0;entryY=0.5;entryDx=0;entryDy=15;" edge="1" parent="1" source="a" target="b"><mxGeometry relative="1" as="geometry"/></mxCell>'
      + '<mxCell id="open" style="endArrow=block;endFill=1;" edge="1" parent="1" source="a" target="b"><mxGeometry relative="1" as="geometry"/></mxCell>'
      + '<mxCell id="round" style="endArrow=block;" edge="1" parent="1" source="a" target="c"><mxGeometry relative="1" as="geometry"/></mxCell>');
    const connectors = list.filter(element => element.kind === 'connector');
    expect(connectors[0]!.from!.anchor).toEqual({ x: 1, y: .5 });
    expect(connectors[0]!.to!.anchor).toEqual({ x: 0, y: .75 });
    // Without a stated point the line leaves and enters through the outline, on the way between the middles.
    expect(connectors[1]!.from!.anchor).toEqual({ x: 1, y: .5 });
    expect(connectors[1]!.to!.anchor).toEqual({ x: 0, y: .5 });
    const end = connectors[2]!.to!.anchor, dx = (end.x - .5) * 100, dy = (end.y - .5) * 100;
    expect(Math.hypot(dx, dy)).toBeCloseTo(50, 5);
    expect(end.x).toBeLessThan(.5);
    expect(end.y).toBeLessThan(.5);
  });

  test('the text of a line keeps its place along and beside the line', () => {
    const list = elements(
      '<mxCell id="above" value="NO" style="endArrow=block;" edge="1" parent="1"><mxGeometry relative="1" x="0" as="geometry"><mxPoint x="0" y="0" as="sourcePoint"/><mxPoint x="200" y="0" as="targetPoint"/><mxPoint x="-4" y="-14" as="offset"/></mxGeometry></mxCell>'
      + '<mxCell id="right" value="YES" style="endArrow=block;" edge="1" parent="1"><mxGeometry relative="1" x="-0.5" as="geometry"><mxPoint x="0" y="100" as="sourcePoint"/><mxPoint x="0" y="300" as="targetPoint"/><mxPoint x="24" y="-4" as="offset"/></mxGeometry></mxCell>'
      + '<mxCell id="on" value="ON" style="endArrow=block;" edge="1" parent="1"><mxGeometry relative="1" as="geometry"><mxPoint x="0" y="400" as="sourcePoint"/><mxPoint x="200" y="400" as="targetPoint"/></mxGeometry></mxCell>');
    expect(list[0]!.metadata).toMatchObject({ 'connector:label-placement': 'above' });
    expect(list[0]!.metadata?.['connector:label-position']).toBeUndefined();
    expect(list[1]!.metadata).toMatchObject({ 'connector:label-placement': 'right', 'connector:label-position': '0.25' });
    expect(list[2]!.metadata?.['connector:label-placement']).toBeUndefined();
    // Text that draw.io draws above a line stays above it, however far it is moved along the line.
    const moved = elements('<mxCell id="moved" value="200" style="endArrow=block;" edge="1" parent="1"><mxGeometry relative="1" as="geometry"><mxPoint x="300" y="0" as="sourcePoint"/><mxPoint x="0" y="0" as="targetPoint"/><mxPoint x="-22" y="-10" as="offset"/></mxGeometry></mxCell>');
    expect(moved[0]!.metadata).toMatchObject({ 'connector:label-placement': 'above' });
  });

  test('a cell that hangs on a line stands at its place along the line', () => {
    const list = elements(
      '<mxCell id="line" style="edgeStyle=orthogonalEdgeStyle;endArrow=none;" edge="1" parent="1"><mxGeometry relative="1" as="geometry"><mxPoint x="0" y="0" as="sourcePoint"/><mxPoint x="100" y="100" as="targetPoint"/><Array as="points"><mxPoint x="100" y="0"/></Array></mxGeometry></mxCell>'
      + `<mxCell id="one" value="1" style="text;${TEXT}align=center;verticalAlign=middle;strokeColor=none;fillColor=#f5f5f5;" vertex="1" connectable="0" parent="line"><mxGeometry x="-0.8" width="16" height="12" relative="1" as="geometry"><mxPoint x="-8" y="-8" as="offset"/></mxGeometry></mxCell>`
      + '<mxCell id="bare" value="N" style="edgeLabel;html=1;align=center;verticalAlign=middle;fontSize=10;fontColor=#000000;" vertex="1" connectable="0" parent="line"><mxGeometry x="0.5" relative="1" as="geometry"><mxPoint as="offset"/></mxGeometry></mxCell>');
    // A tenth of the 200 units of the line lies 20 units after its start; the offset leads to the top left corner.
    const box = list.find(element => element.kind === 'container' || element.kind === 'rectangle')!;
    expect(box).toMatchObject({ y: -8, width: 16, height: 12 });
    expect(box.x).toBeCloseTo(12, 6);
    // Three quarters of the line lie on its second leg; a cell without a size is centred there.
    const bare = list.find(element => element.text === 'N')!;
    expect(bare.x + bare.width / 2).toBe(100);
    expect(bare.y + 6.25).toBe(50);
  });

  test('a curved line bends towards its stored points as draw.io bends it', () => {
    const list = elements(
      '<mxCell id="one" style="curved=1;endArrow=none;" edge="1" parent="1"><mxGeometry relative="1" as="geometry"><mxPoint x="0" y="0" as="sourcePoint"/><mxPoint x="300" y="0" as="targetPoint"/><Array as="points"><mxPoint x="150" y="150"/></Array></mxGeometry></mxCell>'
      + '<mxCell id="two" style="curved=1;endArrow=none;" edge="1" parent="1"><mxGeometry relative="1" as="geometry"><mxPoint x="0" y="300" as="sourcePoint"/><mxPoint x="300" y="300" as="targetPoint"/><Array as="points"><mxPoint x="0" y="210"/><mxPoint x="300" y="210"/></Array></mxGeometry></mxCell>');
    expect(list[0]).toMatchObject({ connectorRouting: 'curved', x: 0, y: 0 });
    // One point is the control point of a quadratic curve; as a cubic curve its control points lie two thirds of the way to it.
    expect(list[0]!.points).toEqual([{ x: 0, y: 0 }, { x: 100, y: 100 }, { x: 200, y: 100 }, { x: 300, y: 0 }]);
    // Two points: draw.io passes between them, at y = 210; the curve of the app does so with control points at y = 180.
    const [a, b, c, d] = list[1]!.points!.map(point => point.y + list[1]!.y) as [number, number, number, number];
    expect([a, b, c, d]).toEqual([300, 180, 180, 300]);
    expect((a + 3 * b + 3 * c + d) / 8).toBe(210);
  });

  test('the import names the keys the canvas reads for the text of a line', async () => {
    const keys = await import('@/renderer/lib/connector-label');
    expect(keys.CONNECTOR_LABEL_POSITION_KEY).toBe('connector:label-position');
    expect(keys.CONNECTOR_LABEL_PLACEMENT_KEY).toBe('connector:label-placement');
  });
});

describe('filled lines on the canvas', () => {
  const square = createElement('path', { id: 'p', x: 100, y: 100, width: 40, height: 40, points: [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 40 }, { x: 0, y: 40 }, { x: 0, y: 0 }] });
  test('a filled line is hit inside, a line without fill only on the line', () => {
    expect(hitElement(square, { x: 120, y: 120 }, 2)).toBe(false);
    expect(hitElement(square, { x: 100, y: 120 }, 2)).toBe(true);
    const filled = { ...square, style: { ...square.style, fill: '#bf4520' } };
    expect(hitElement(filled, { x: 120, y: 120 }, 2)).toBe(true);
    expect(hitElement(filled, { x: 160, y: 120 }, 2)).toBe(false);
  });
});
