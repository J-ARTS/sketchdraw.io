import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWhiteboardStore } from '@/renderer/state/whiteboard';
import { annotationToEditorHtml } from '@/renderer/lib/annotation';
import { startJiraAutoSync } from '@/renderer/state/jira-auto-sync';
import { setLocale, tm } from '@/renderer/i18n';
import { createBrowserDesktopBridge, type BrowserFileInputLike } from '@/platform/browser-bridge';
import type { DesktopBridge, SaveDocumentRequest } from '@/domain/types';

function makeSaveBridge(saveDocument: DesktopBridge['saveDocument']): DesktopBridge {
  return {
    platform: 'electron',
    openDocument: async () => ({ status: 'cancelled' }),
    saveDocument,
    exportFile: async () => ({ status: 'cancelled' }),
    openExternal: async () => {},
    onCloseRequested: () => () => {},
    respondToClose: async () => {},
    onMenuCommand: () => () => {},
  };
}

describe('frontend review fixes', () => {
  afterEach(() => {
    vi.useRealTimers();
    setLocale('de');
  });

  it('prevents overlapping saveFile calls while a save is already running', async () => {
    let resolveSave!: () => void;
    let markStarted!: () => void;
    const started = new Promise<void>((resolve) => { markStarted = resolve; });
    const calls: SaveDocumentRequest[] = [];
    const bridge = makeSaveBridge(async (request) => {
      calls.push(request);
      markStarted();
      await new Promise<void>((resolve) => {
        resolveSave = resolve;
      });
      return {
        status: 'saved',
        file: {
          handleId: 'hdl_0123456789abcdef0123456789abcdef',
          name: 'demo.sketchdraw.json',
          versionToken: 'sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
        },
      };
    });

    const store = createWhiteboardStore({ bridge });
    const first = store.saveAs();
    const second = store.saveAs();

    await started;
    expect(calls).toHaveLength(1);
    await second;

    resolveSave();
    await first;
    expect(calls).toHaveLength(1);
    store.dispose();
  });

  it('rejects malformed CSS colors in annotationToEditorHtml', () => {
    const html = annotationToEditorHtml({
      version: 1,
      blocks: [
        {
          type: 'paragraph',
          runs: [
            { text: 'safe', color: '#11aabb' },
            { text: 'injected', color: 'red" onclick="alert(1)' },
          ],
        },
      ],
    });
    expect(html).toContain('<span style="color:#11aabb">safe</span>');
    expect(html).not.toContain('onclick');
    expect(html).toContain('injected');
  });

  it('pauses Jira auto-sync while the document is hidden and syncs when visible again', async () => {
    vi.useFakeTimers();
    const sync = vi.fn().mockResolvedValue(undefined);
    let hidden = true;
    const listeners = new Set<() => void>();
    const fakeDocument = {
      get hidden() { return hidden; },
      addEventListener: (event: string, listener: () => void) => {
        if (event === 'visibilitychange') listeners.add(listener);
      },
      removeEventListener: (event: string, listener: () => void) => {
        if (event === 'visibilitychange') listeners.delete(listener);
      },
    };
    const originalDoc = (globalThis as { document?: unknown }).document;
    (globalThis as { document?: unknown }).document = fakeDocument;

    const stop = startJiraAutoSync({ isReady: () => true, sync, intervalMs: 1_000 });
    try {
      await vi.advanceTimersByTimeAsync(3_500);
      expect(sync).not.toHaveBeenCalled();

      hidden = false;
      for (const listener of listeners) listener();
      await Promise.resolve();
      expect(sync).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(1_100);
      expect(sync).toHaveBeenCalledTimes(2);
    } finally {
      stop();
      if (originalDoc === undefined) delete (globalThis as { document?: unknown }).document;
      else (globalThis as { document?: unknown }).document = originalDoc;
    }
  });

  it('translates main-process messages and caches repeated tm() lookups safely', () => {
    setLocale('en');
    const first = tm('Git-Remote-URL nutzt ein nicht unterstütztes Protokoll (nur HTTPS, SSH oder lokales HTTP erlaubt).');
    const second = tm('Git-Remote-URL nutzt ein nicht unterstütztes Protokoll (nur HTTPS, SSH oder lokales HTTP erlaubt).');
    expect(first).toBe('Git remote URL uses an unsupported protocol (only HTTPS, SSH, or local HTTP is allowed).');
    expect(second).toBe(first);
    expect(tm('Ungültige Jira-Anfrage.')).toBe('Invalid Jira request.');
  });

  it('resolves browser openDocument as cancelled via window focus fallback when no cancel event fires', async () => {
    vi.useFakeTimers();
    const windowListeners = new Map<string, Set<() => void>>();
    const input: BrowserFileInputLike = {
      type: 'file',
      accept: '',
      style: { display: '' },
      files: [],
      addEventListener: () => {},
      removeEventListener: () => {},
      click: () => {
        // Simulate a browser returning focus after closing the file dialog without firing cancel.
        for (const listener of windowListeners.get('focus') ?? []) listener();
      },
      remove: () => {},
    };
    const originalWindow = (globalThis as { window?: unknown }).window;
    const fakeWindow = {
      addEventListener: (event: string, listener: () => void) => {
        if (!windowListeners.has(event)) windowListeners.set(event, new Set());
        windowListeners.get(event)!.add(listener);
      },
      removeEventListener: (event: string, listener: () => void) => {
        windowListeners.get(event)?.delete(listener);
      },
    };
    (globalThis as { window?: unknown }).window = fakeWindow;
    try {
      const bridge = createBrowserDesktopBridge({
        dom: {
          createFileInput: () => input,
        },
      });
      const pending = bridge.openDocument();
      await vi.advanceTimersByTimeAsync(1_600);
      await expect(pending).resolves.toEqual({ status: 'cancelled' });
    } finally {
      if (originalWindow === undefined) delete (globalThis as { window?: unknown }).window;
      else (globalThis as { window?: unknown }).window = originalWindow;
    }
  });
});
