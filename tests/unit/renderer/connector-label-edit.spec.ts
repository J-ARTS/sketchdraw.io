import { afterEach, describe, expect, test, vi } from 'vitest';
import { createElement, type DesktopBridge } from '@/domain';
import { createWhiteboardStore } from '@/renderer/state/whiteboard';
import type { PointerInput, WhiteboardStore } from '@/renderer/state/contract';
import { connectorLabelBox } from '@/renderer/lib/connector-label';

// #320: the text of an arrow is clicked to write it, and has a size and a colour of its own.
const stores: WhiteboardStore[] = [];
afterEach(() => { for (const store of stores.splice(0)) store.dispose(); });
function setup() {
  const bridge: DesktopBridge = {
    platform: 'electron', openDocument: vi.fn<DesktopBridge['openDocument']>(async () => ({ status: 'cancelled' })),
    saveDocument: vi.fn<DesktopBridge['saveDocument']>(async () => ({ status: 'saved', file: { handleId: 'handle', name: 'test.sketchdraw.json', versionToken: 'v1' } })),
    exportFile: vi.fn<DesktopBridge['exportFile']>(async () => ({ status: 'exported', name: 'test.sketchdraw.json' })),
    openExternal: vi.fn(async () => {}), onCloseRequested: () => () => {},
    respondToClose: vi.fn(async () => {}), onMenuCommand: () => () => {},
  };
  const store = createWhiteboardStore({ bridge }); stores.push(store);
  store.setViewportSize(1000, 700);
  return store;
}
const point = (x: number, y: number, shiftKey = false): PointerInput => ({ x, y, button: 0, pointerType: 'mouse', shiftKey, altKey: false, metaOrCtrl: false, detail: 1 });
/** A vertical arrow from (500, 250) to (500, 450) with its text in the middle; the text is far wider than the line. */
async function scene(text = 'Wartungsdaten') {
  const store = setup();
  await store.insertElements({ format: 'sketchdraw.elements', version: 1, assets: {}, componentSets: [], elements: [createElement('connector', { id: 'edge', x: 0, y: 0, width: 0, height: 200, points: [{ x: 0, y: 0 }, { x: 0, y: 200 }], text })] }, { x: 500, y: 350 });
  await store.whenIdle();
  store.clearSelection();
  const arrow = store.state.document.elements[0]!;
  const box = connectorLabelBox(arrow) ?? { x: 0, y: 0, width: 0, height: 0 };
  // Near the left end of the text, well away from the line.
  return { store, arrow, onText: [arrow.x + box.x + 6, 350] as [number, number] };
}
const click = (store: WhiteboardStore, at: [number, number], shift = false) => { store.pointerDown(point(...at, shift)); store.pointerUp(point(...at, shift)); };

describe('the text of an arrow (#320)', () => {
  test('a click on the text selects the arrow and opens the text', async () => {
    const { store, arrow, onText } = await scene();
    expect(Math.abs(onText[0] - 500)).toBeGreaterThan(40);
    click(store, onText);
    expect(store.state.selection).toEqual([arrow.id]);
    expect(store.state.textEdit).toMatchObject({ elementId: arrow.id, kind: 'connector', draft: 'Wartungsdaten' });
    // The size and the colour chosen while writing belong to the text; the line keeps its colour.
    store.setPropertyDraft({ style: { fontSize: 32, textColor: '#e03131' } });
    store.setTextDraft('Wartung');
    store.commitTextEdit(); await store.whenIdle();
    const edited = store.state.document.elements[0]!;
    expect(edited).toMatchObject({ text: 'Wartung', style: { fontSize: 32, textColor: '#e03131', stroke: arrow.style.stroke } });
    expect(connectorLabelBox(edited)!.height).toBeGreaterThan(connectorLabelBox(arrow)!.height);
  });

  test('a click on the line selects the arrow without opening the text', async () => {
    const { store, arrow } = await scene();
    click(store, [500, 280]);
    expect(store.state.selection).toEqual([arrow.id]);
    expect(store.state.textEdit).toBeNull();
  });

  test('a drag that starts on the text moves the arrow, and Shift+click only selects', async () => {
    const { store, arrow, onText } = await scene();
    store.pointerDown(point(...onText)); store.pointerMove(point(onText[0] + 60, onText[1] + 30)); store.pointerUp(point(onText[0] + 60, onText[1] + 30));
    await store.whenIdle();
    expect(store.state.textEdit).toBeNull();
    expect(store.state.document.elements[0]).toMatchObject({ x: arrow.x + 60, y: arrow.y + 30 });
    store.clearSelection();
    click(store, [onText[0] + 60, onText[1] + 30], true);
    expect(store.state.selection).toEqual([arrow.id]);
    expect(store.state.textEdit).toBeNull();
  });

  test('beside the text the canvas is free, and an arrow without text has no text to click', async () => {
    const { store, onText } = await scene();
    click(store, [onText[0] - 30, onText[1]]);
    expect(store.state.selection).toEqual([]);
    const plain = await scene('');
    click(plain.store, [460, 350]);
    expect(plain.store.state.selection).toEqual([]);
    expect(plain.store.state.textEdit).toBeNull();
  });
});
