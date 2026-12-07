import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { createDocument, createElement, serializeDocument, applyCommand, type DesktopBridge, type OpenDocumentResult } from '@/domain';
import { createWhiteboardStore } from '@/renderer/state/whiteboard';
import type { PointerInput, WhiteboardStore } from '@/renderer/state/contract';
import { FILE_EXTENSION, suggestExportName, suggestFileName } from '@/renderer/lib/savestate';

// #322: documents end in `.sketchdraw`, and the app opens the file the operating system hands to it.
const stores: WhiteboardStore[] = [];
afterEach(() => { for (const store of stores.splice(0)) store.dispose(); });
function setup() {
  let hand: (result: OpenDocumentResult) => void = () => {};
  const off = vi.fn();
  const bridge: DesktopBridge = {
    platform: 'electron', openDocument: vi.fn<DesktopBridge['openDocument']>(async () => ({ status: 'cancelled' })),
    saveDocument: vi.fn<DesktopBridge['saveDocument']>(async () => ({ status: 'saved', file: { handleId: 'handle', name: 'test.sketchdraw', versionToken: 'v1' } })),
    exportFile: vi.fn<DesktopBridge['exportFile']>(async () => ({ status: 'exported', name: 'test.sketchdraw' })),
    openExternal: vi.fn(async () => {}), onCloseRequested: () => () => {},
    respondToClose: vi.fn(async () => {}), onMenuCommand: () => () => {},
    onOpenFile: (listener) => { hand = listener; return off; },
  };
  const store = createWhiteboardStore({ bridge }); stores.push(store);
  store.setViewportSize(1000, 700);
  return { store, bridge, off, hand: (result: OpenDocumentResult) => hand(result) };
}
const point = (x: number, y: number): PointerInput => ({ x, y, button: 0, pointerType: 'mouse', shiftKey: false, altKey: false, metaOrCtrl: false, detail: 1 });
function file(title: string, name = `${title}.sketchdraw`): OpenDocumentResult {
  const document = applyCommand(createDocument(title), { type: 'add', elements: [createElement('rectangle', { id: `rect-${title}`, x: 10, y: 10, width: 80, height: 40 })] });
  return { status: 'opened', text: serializeDocument(document), file: { handleId: `handle-${title}`, name, versionToken: 'v1' } };
}
const settled = async (store: WhiteboardStore) => { await store.whenIdle(); await new Promise((resolve) => setTimeout(resolve, 0)); await store.whenIdle(); };

describe('a document handed to the app (#322)', () => {
  test('is opened without the dialog and is the saved file of the window', async () => {
    const { store, bridge, hand } = setup();
    hand(file('Plan'));
    await settled(store);
    expect(bridge.openDocument).not.toHaveBeenCalled();
    expect(store.state.title).toBe('Plan');
    expect(store.state.document.elements.map((element) => element.id)).toEqual(['rect-Plan']);
    expect(store.state.file.handle).toMatchObject({ handleId: 'handle-Plan', name: 'Plan.sketchdraw' });
    expect(store.state.file.savedRevision).toBe(store.state.revision);
    // The old ending opens the same way.
    hand(file('Alt', 'Alt.sketchdraw.json'));
    await settled(store);
    expect(store.state.file.handle?.name).toBe('Alt.sketchdraw.json');
    expect(store.state.title).toBe('Alt');
  });

  test('asks about unsaved changes first; cancelling keeps the document and forgets the file', async () => {
    const { store, bridge, hand } = setup();
    store.setTool('rectangle'); store.pointerDown(point(300, 200)); store.pointerMove(point(400, 280)); store.pointerUp(point(400, 280)); await store.whenIdle();
    hand(file('Plan'));
    await settled(store);
    expect(store.state.dialog).toMatchObject({ kind: 'unsaved', reason: 'open' });
    expect(store.state.title).not.toBe('Plan');
    await store.resolveDialog('cancel');
    expect(store.state.document.elements).toHaveLength(1);
    expect(store.state.title).not.toBe('Plan');
    // "Open" afterwards shows the dialog of the system again instead of taking the forgotten file.
    await store.openDocument(); await store.resolveDialog('discard'); await settled(store);
    expect(bridge.openDocument).toHaveBeenCalledTimes(1);
    expect(store.state.title).not.toBe('Plan');

    store.setTool('rectangle'); store.pointerDown(point(300, 200)); store.pointerMove(point(400, 280)); store.pointerUp(point(400, 280)); await store.whenIdle();
    hand(file('Plan'));
    await settled(store);
    await store.resolveDialog('discard'); await settled(store);
    expect(store.state.title).toBe('Plan');
    expect(bridge.openDocument).toHaveBeenCalledTimes(1);
  });

  test('a file that is no document leaves the window as it is and says why', async () => {
    const { store, hand } = setup();
    hand(file('Plan'));
    await settled(store);
    hand({ status: 'error', code: 'VALIDATION_ERROR', message: 'Document validation failed at <root>: Invalid JSON' });
    await settled(store);
    expect(store.state.title).toBe('Plan');
    expect(store.state.notices.some((notice) => notice.kind === 'error' && notice.text.includes('Invalid JSON'))).toBe(true);
    // Text that is JSON but no document is refused by the window as well.
    hand({ status: 'opened', text: '{"name":"x"}', file: { handleId: 'h', name: 'x.sketchdraw', versionToken: 'v' } });
    await settled(store);
    expect(store.state.title).toBe('Plan');
    expect(store.state.file.handle?.handleId).toBe('handle-Plan');
  });

  test('the listener is removed with the window', () => {
    const { store, off } = setup();
    store.dispose(); stores.splice(0);
    expect(off).toHaveBeenCalledTimes(1);
  });
});

describe('file names (#322)', () => {
  test('a new document is suggested with the own ending, whatever ending the title carries', () => {
    expect(FILE_EXTENSION).toBe('.sketchdraw');
    expect(suggestFileName('Service App')).toBe('Service App.sketchdraw');
    expect(suggestFileName('service_app.sketchdraw.json')).toBe('service_app.sketchdraw');
    expect(suggestFileName('service_app.sketchdraw')).toBe('service_app.sketchdraw');
    expect(suggestFileName('  ')).toBe('Unbenanntes Diagramm.sketchdraw');
    expect(suggestFileName('a/b:c')).toBe('a-b-c.sketchdraw');
  });

  test('exports take the name of the document with their own ending', () => {
    expect(suggestExportName('Service App', '.svg')).toBe('Service App.svg');
    expect(suggestExportName('service_app.sketchdraw.json', '.drawio')).toBe('service_app.drawio');
    expect(suggestExportName('', '.pptx')).toBe('Unbenanntes Diagramm.pptx');
  });

  test('the installers link the ending to the app', () => {
    const builder = JSON.parse(readFileSync('electron-builder.json', 'utf8')) as { fileAssociations?: Array<Record<string, string>>; mac: { extendInfo?: { UTExportedTypeDeclarations?: Array<Record<string, unknown>> } } };
    // The app is the owner of the ending, so the system suggests it by itself, and the files carry the document icon.
    expect(builder.fileAssociations).toEqual([{ ext: 'sketchdraw', name: 'Sketchdraw Document', description: 'Sketchdraw Document', mimeType: 'application/vnd.sketchdraw+json', role: 'Editor', rank: 'Owner', icon: 'document.icns' }]);
    // macOS learns the ending as a type of its own that is JSON, so previews and searches read it as text.
    expect(builder.mac.extendInfo?.UTExportedTypeDeclarations).toEqual([{
      UTTypeIdentifier: 'io.sketchdraw.document', UTTypeDescription: 'Sketchdraw Document', UTTypeConformsTo: ['public.json'], UTTypeIconFile: 'document.icns',
      UTTypeTagSpecification: { 'public.filename-extension': ['sketchdraw'], 'public.mime-type': ['application/vnd.sketchdraw+json'] },
    }]);
  });
});
