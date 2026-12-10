import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { DesktopBridge } from '@/domain';
import { AUTOSAVE_IDLE_MS, AUTOSAVE_MAX_WAIT_MS } from '@/renderer/lib/autosave';
import { DEFAULT_PREFERENCES, type Preferences } from '@/renderer/lib/preferences';
import type { PointerInput, WhiteboardStore } from '@/renderer/state/contract';
import { createWhiteboardStore } from '@/renderer/state/whiteboard';

// Autosave (#324): the app writes the open local file after a quiet moment, only when the user switched it on.
const stores: WhiteboardStore[] = [];
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { for (const store of stores.splice(0)) store.dispose(); vi.useRealTimers(); });

const file = (version: string) => ({ handleId: 'handle', name: 'test.sketchdraw', versionToken: version });
const point = (x: number, y: number): PointerInput => ({ x, y, button: 0, pointerType: 'mouse', shiftKey: false, altKey: false, metaOrCtrl: false, detail: 1 });

function setup(options: { autoSave?: boolean } = {}) {
  const saved: Preferences[] = [];
  const saveDocument = vi.fn<DesktopBridge['saveDocument']>(async () => ({ status: 'saved', file: file('v1') }));
  const bridge: DesktopBridge = {
    platform: 'electron', openDocument: vi.fn<DesktopBridge['openDocument']>(async () => ({ status: 'cancelled' })), saveDocument,
    exportFile: vi.fn<DesktopBridge['exportFile']>(async () => ({ status: 'exported', name: 'test.sketchdraw' })),
    openExternal: vi.fn(async () => {}), onCloseRequested: () => () => {}, respondToClose: vi.fn(async () => {}), onMenuCommand: () => () => {},
  };
  const preferences = { load: () => ({ ...DEFAULT_PREFERENCES, autoSave: options.autoSave ?? false }), save: (value: Preferences) => { saved.push(value); return true; } };
  const store = createWhiteboardStore({ bridge, preferences }); stores.push(store);
  store.setViewportSize(1000, 700);
  return { store, saveDocument, saved };
}

async function draw(store: WhiteboardStore, at = 0) {
  store.setTool('rectangle');
  store.pointerDown(point(100 + at, 100)); store.pointerMove(point(200 + at, 160)); store.pointerUp(point(200 + at, 160));
  await store.whenIdle();
}
/** A document that has a file already: saved by hand once. */
async function savedOnce(options: { autoSave?: boolean } = {}) {
  const context = setup(options);
  await draw(context.store);
  await context.store.save();
  expect(context.saveDocument).toHaveBeenCalledTimes(1);
  context.saveDocument.mockClear();
  return context;
}

describe('autosave', () => {
  test('is off by default and a change then stays unsaved', async () => {
    const { store, saveDocument } = await savedOnce();
    expect(store.state.autoSave).toBe(false);
    await draw(store, 300);
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MAX_WAIT_MS * 2);
    expect(saveDocument).not.toHaveBeenCalled();
    expect(store.state.saveStatus).toBe('dirty');
  });

  test('is remembered when switched on and restored from the stored preference', async () => {
    const { store, saved } = setup();
    store.setAutoSave(true);
    expect(store.state.autoSave).toBe(true);
    expect(saved.at(-1)).toMatchObject({ autoSave: true });
    expect(setup({ autoSave: true }).store.state.autoSave).toBe(true);
  });

  test('rewrites the file after a quiet moment, silently, with the version it knows', async () => {
    const { store, saveDocument } = await savedOnce({ autoSave: true });
    const notices = store.state.notices.length;
    await draw(store, 300);
    await vi.advanceTimersByTimeAsync(AUTOSAVE_IDLE_MS - 1);
    expect(saveDocument).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(saveDocument).toHaveBeenCalledTimes(1);
    expect(saveDocument.mock.calls[0]![0]).toMatchObject({ mode: 'save', handleId: 'handle', expectedVersionToken: 'v1' });
    expect(store.state.saveStatus).toBe('saved');
    expect(store.state.notices.length).toBe(notices);
  });

  test('saves a burst of changes once', async () => {
    const { store, saveDocument } = await savedOnce({ autoSave: true });
    for (let i = 0; i < 3; i++) { await draw(store, 300 + i * 120); await vi.advanceTimersByTimeAsync(AUTOSAVE_IDLE_MS - 500); }
    expect(saveDocument).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(AUTOSAVE_IDLE_MS);
    expect(saveDocument).toHaveBeenCalledTimes(1);
    expect(store.state.saveStatus).toBe('saved');
  });

  test('never opens a dialog for a document that has no file yet', async () => {
    const { store, saveDocument } = setup({ autoSave: true });
    await draw(store);
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MAX_WAIT_MS * 2);
    expect(saveDocument).not.toHaveBeenCalled();
    expect(store.state.saveStatus).toBe('unsaved-new');
  });

  test('switching it off before the moment has come cancels the write; switching it on saves what is waiting', async () => {
    const { store, saveDocument } = await savedOnce({ autoSave: true });
    await draw(store, 300);
    store.setAutoSave(false);
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MAX_WAIT_MS * 2);
    expect(saveDocument).not.toHaveBeenCalled();
    store.setAutoSave(true);
    await vi.advanceTimersByTimeAsync(AUTOSAVE_IDLE_MS);
    expect(saveDocument).toHaveBeenCalledTimes(1);
  });

  test('stops at a conflict without a dialog and leaves the changes alone until saved by hand', async () => {
    const { store, saveDocument } = await savedOnce({ autoSave: true });
    saveDocument.mockResolvedValue({ status: 'conflict' } as Awaited<ReturnType<DesktopBridge['saveDocument']>>);
    await draw(store, 300);
    await vi.advanceTimersByTimeAsync(AUTOSAVE_IDLE_MS);
    expect(saveDocument).toHaveBeenCalledTimes(1);
    expect(store.state.saveStatus).toBe('conflict');
    expect(store.state.dialog).toBeNull();
    expect(store.state.notices.some((entry) => entry.kind === 'error')).toBe(true);
    await draw(store, 600);
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MAX_WAIT_MS * 2);
    expect(saveDocument).toHaveBeenCalledTimes(1);
    expect(store.state.document.elements.length).toBe(3);
  });

  test('does not retry a failed save by itself', async () => {
    const { store, saveDocument } = await savedOnce({ autoSave: true });
    saveDocument.mockResolvedValue({ status: 'error', code: 'EIO', message: 'disk full' });
    await draw(store, 300);
    await vi.advanceTimersByTimeAsync(AUTOSAVE_IDLE_MS);
    expect(saveDocument).toHaveBeenCalledTimes(1);
    expect(store.state.saveStatus).toBe('error');
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MAX_WAIT_MS * 2);
    expect(saveDocument).toHaveBeenCalledTimes(1);
  });

  test('a save by hand resumes autosave after a failure', async () => {
    const { store, saveDocument } = await savedOnce({ autoSave: true });
    saveDocument.mockResolvedValueOnce({ status: 'error', code: 'EIO', message: 'disk full' });
    await draw(store, 300);
    await vi.advanceTimersByTimeAsync(AUTOSAVE_IDLE_MS);
    expect(store.state.saveStatus).toBe('error');
    await store.save();
    expect(store.state.saveStatus).toBe('saved');
    saveDocument.mockClear();
    await draw(store, 600);
    await vi.advanceTimersByTimeAsync(AUTOSAVE_IDLE_MS);
    expect(saveDocument).toHaveBeenCalledTimes(1);
  });
});

// An agent asks the app to save through MCP (#324): the same switch decides, and the same careful write is used.
describe('saveForAgent', () => {
  test('refuses while the setting is off and writes nothing', async () => {
    const { store, saveDocument } = await savedOnce();
    await draw(store, 300);
    expect(await store.saveForAgent()).toMatchObject({ ok: false, reason: 'not-allowed' });
    expect(saveDocument).not.toHaveBeenCalled();
    expect(store.state.saveStatus).toBe('dirty');
  });

  test('writes a changed document to its file at once and reports the name', async () => {
    const { store, saveDocument } = await savedOnce({ autoSave: true });
    await draw(store, 300);
    expect(await store.saveForAgent()).toEqual({ ok: true, fileName: 'test.sketchdraw' });
    expect(saveDocument).toHaveBeenCalledTimes(1);
    expect(saveDocument.mock.calls[0]![0]).toMatchObject({ mode: 'save', handleId: 'handle' });
    expect(store.state.saveStatus).toBe('saved');
  });

  test('writes nothing again when the file is already current', async () => {
    const { store, saveDocument } = await savedOnce({ autoSave: true });
    expect(await store.saveForAgent()).toMatchObject({ ok: true });
    expect(saveDocument).not.toHaveBeenCalled();
  });

  test('cannot choose a file: a document that was never saved is unavailable and opens no dialog', async () => {
    const { store, saveDocument } = setup({ autoSave: true });
    await draw(store);
    expect(await store.saveForAgent()).toMatchObject({ ok: false, reason: 'unavailable', message: expect.stringContaining('no file yet') });
    expect(saveDocument).not.toHaveBeenCalled();
    expect(store.state.dialog).toBeNull();
  });

  test('reports a conflict without overwriting and without a dialog', async () => {
    const { store, saveDocument } = await savedOnce({ autoSave: true });
    saveDocument.mockResolvedValue({ status: 'conflict' } as Awaited<ReturnType<DesktopBridge['saveDocument']>>);
    await draw(store, 300);
    expect(await store.saveForAgent()).toMatchObject({ ok: false, reason: 'unavailable', message: expect.stringContaining('changed outside Sketchdraw') });
    expect(store.state.dialog).toBeNull();
    expect(store.state.saveStatus).toBe('conflict');
  });

  test('reports a failing write', async () => {
    const { store, saveDocument } = await savedOnce({ autoSave: true });
    saveDocument.mockResolvedValue({ status: 'error', code: 'EIO', message: 'disk full' });
    await draw(store, 300);
    expect(await store.saveForAgent()).toMatchObject({ ok: false, reason: 'unavailable', message: expect.stringContaining('disk full') });
  });
});
