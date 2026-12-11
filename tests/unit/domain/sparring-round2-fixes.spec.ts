import { execFile as execFileCallback } from 'node:child_process';
import { EventEmitter } from 'node:events';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createController,
  createDocument,
  createElement,
  DomainValidationError,
  serializeDocument,
  validateDocument,
  type DesktopBridge,
} from '@/domain';
import { importDrawio, importMermaid, importSvg, InteropError } from '@/interop';
import { createWhiteboardStore } from '@/renderer/state/whiteboard';
import type { WhiteboardStore } from '@/renderer/state/contract';
import { isAllowedSubframeNavigationUrl } from '../../../electron/security';
import { PluginService } from '../../../electron/plugin-service';
import { DocumentPersistenceService } from '../../../electron/persistence';
import { DirectService, type DirectServiceEvent } from '../../../electron/direct-service';
import { AgentHost } from '../../../electron/agent-access/host';
import { AgentAccessError } from '@/agent-access/errors';

const execFile = promisify(execFileCallback);

const tempDirs: string[] = [];
const stores: WhiteboardStore[] = [];

afterEach(async () => {
  for (const store of stores.splice(0)) store.dispose();
  for (const dir of tempDirs.splice(0)) {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
});

function makeBridge(): DesktopBridge {
  return {
    platform: 'electron',
    openDocument: async () => ({ status: 'cancelled' }),
    saveDocument: async () => ({ status: 'cancelled' }),
    exportFile: async () => ({ status: 'cancelled' }),
    openExternal: async () => {},
    onCloseRequested: () => () => {},
    respondToClose: async () => {},
    onMenuCommand: () => () => {},
  };
}

describe('Claude Code sparring Round-2 regression tests', () => {
  it('R-01: loads persisted store with legacy local Git remote without locking out other plugins', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sd-r01-'));
    tempDirs.push(dir);
    const storeFile = path.join(dir, 'profiles.json');
    const storeJson = {
      version: 3,
      activeProfileId: 'default',
      profiles: [
        {
          id: 'default',
          name: 'Standard',
          git: {
            installed: true,
            enabled: true,
            autoCommit: true,
            autoPush: false,
            autoPull: false,
            remote: 'origin',
            remoteUrl: '/srv/git/legacy-repo.git',
            authMode: 'system',
            username: '',
          },
          atlassian: {
            installed: true,
            enabled: false,
            siteUrl: 'https://example.atlassian.net',
            email: 'alice@example.com',
            confluenceSpaceKey: '',
            jiraProjectKey: 'ENG',
            jiraIssueType: 'Task',
            jqlFilter: '',
          },
        },
      ],
    };
    await fs.writeFile(storeFile, JSON.stringify(storeJson), 'utf8');

    const service = new PluginService({
      configPath: storeFile,
      persistence: { getHandleLocation: () => null } as unknown as DocumentPersistenceService,
      emitEvent: () => {},
      credentials: {
        available: () => true,
        encrypt: (plain) => `enc:${plain}`,
        decrypt: (cipher) => cipher.replace(/^enc:/, ''),
      },
    });
    try {
      const settings = await service.getSettings(null);
      expect(settings.configurationIssue).toBeUndefined();
      expect(settings.git.enabled).toBe(false);
      expect(settings.atlassian.siteUrl).toBe('https://example.atlassian.net');
      // SSH config alias without user@ is allowed when explicitly configuring Git.
      const updated = await service.configureGit({
        enabled: true,
        autoCommit: false,
        autoPush: false,
        autoPull: false,
        remote: 'origin',
        remoteUrl: 'github-work:org/repo.git',
        authMode: 'system',
        username: '',
      });
      expect(updated.git.remoteUrl).toBe('github-work:org/repo.git');
    } finally {
      await service.dispose();
    }
  });

  it('R-02: accepts existing documents with authoring SVG icons (<style>, <use>, entities) while rejecting active XSS', () => {
    const validDoc = createDocument('Legacy Icon Doc');
    validDoc.componentSets = [
      {
        id: 'custom.icons',
        name: 'Custom Icons',
        version: '1.0.0',
        components: [
          {
            type: 'custom.box',
            name: 'Box',
            provider: 'custom',
            category: 'General',
            defaultWidth: 64,
            defaultHeight: 64,
            style: {},
            iconSvg: '<svg viewBox="0 0 24 24"><title>A&#38;B</title><style>.a{fill:#000}</style><defs><rect id="r" width="10" height="10"/></defs><use href="#r"/></svg>',
          },
        ],
      },
    ];
    expect(() => validateDocument(validDoc)).not.toThrow();

    const xssDoc = createDocument('XSS Icon Doc');
    xssDoc.componentSets = [
      {
        id: 'custom.xss',
        name: 'XSS',
        version: '1.0.0',
        components: [
          {
            type: 'custom.bad',
            name: 'Bad',
            provider: 'custom',
            category: 'General',
            defaultWidth: 64,
            defaultHeight: 64,
            style: {},
            iconSvg: '<svg viewBox="0 0 24 24"><foreignObject><body onload="alert(1)"/></foreignObject></svg>',
          },
        ],
      },
    ];
    expect(() => validateDocument(xssDoc)).toThrow(DomainValidationError);
  });

  it('R-03: enforces 32 MiB JSON limit in validateDocument for point-heavy freehand documents', () => {
    const doc = createDocument('Huge Freehand');
    const points = Array.from({ length: 10_000 }, (_, i) => ({ x: i + 0.123456, y: i + 0.654321 }));
    // 45 path strokes * 10,000 points * ~91 bytes > 32 MiB
    doc.elements = Array.from({ length: 45 }, (_, i) =>
      createElement('path', { id: `path:${i}`, points, x: 0, y: i * 10, width: 100, height: 100 }),
    );
    expect(() => validateDocument(doc)).toThrow(DomainValidationError);
  });

  it('R-04: preserves conflicted textEdit draft and current page when selectPage is called', async () => {
    const doc = createDocument('Two Pages');
    doc.pages.push({ id: 'page:2', name: 'Seite 2' });
    doc.elements = [createElement('rectangle', { id: 'rect:1', pageId: doc.pages[0]!.id, text: 'Initial' })];
    const store = createWhiteboardStore({ bridge: makeBridge(), controller: createController(doc) });
    stores.push(store);

    store.startTextEdit('rect:1');
    expect(store.state.textEdit).not.toBeNull();
    store.state.textEdit!.draft = 'Unsaved local draft';
    store.state.textEdit!.conflict = 'Konflikt';

    store.selectPage('page:2');
    expect(store.state.activePageId).toBe(doc.pages[0]!.id);
    expect(store.state.textEdit?.draft).toBe('Unsaved local draft');
  });

  it('R-05: blocks loopback, private, link-local, and IPv4-mapped IPv6 hosts in subframe navigation guard', () => {
    const allowedOrigin = 'sketchdraw://app';
    const blocked = [
      'http://example.com/page',
      'https://127.0.0.2/admin',
      'https://[::ffff:127.0.0.1]/secret',
      'https://[::ffff:7f00:1]/secret',
      'https://10.0.0.5/internal',
      'https://172.16.4.2/internal',
      'https://192.168.1.1/router',
      'https://169.254.169.254/latest/meta-data/',
      'https://[fe80::1]/link-local',
      'https://[fd12:3456::1]/ula',
      'https://service.internal/api',
      'https://user:pass@example.com/',
    ];
    for (const url of blocked) {
      expect(isAllowedSubframeNavigationUrl(url, allowedOrigin), url).toBe(false);
    }
    expect(isAllowedSubframeNavigationUrl('https://example.com/embed?id=1', allowedOrigin)).toBe(true);
  });

  it('N-06: bounds exponential draw.io def(n) expansion in linear time (< 1000ms)', () => {
    const defs = Array.from({ length: 16 }, (_, i) =>
      i < 15 ? `def(${i + 1});def(${i + 1});def(${i + 1});def(${i + 1})` : 'fillColor=#ff0000',
    );
    const defsXml = defs.map((d) => `<d>${d}</d>`).join('');
    // Standard mxfile with nested def(0) style bomb
    const xml = `<mxfile><diagram id="d1" name="Page-1"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="2" value="Bomb" style="def(0);" vertex="1" parent="1"><mxGeometry x="0" y="0" width="100" height="50" as="geometry"/></mxCell></root><defs>${defsXml}</defs></mxGraphModel></diagram></mxfile>`;
    const started = performance.now();
    try {
      importDrawio(xml);
    } catch (error) {
      expect(error).toBeInstanceOf(InteropError);
    }
    // Generous bound for contended CI runners; exponential expansion would hang or OOM.
    expect(performance.now() - started).toBeLessThan(1000);
  });

  it('N-07: rejects huge malformed numeric SVG attributes in linear time (< 1000ms)', () => {
    const huge = `${'1'.repeat(500_000)}x`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="0" y="0" width="${huge}" height="10"/></svg>`;
    const started = performance.now();
    expect(() => importSvg(svg)).toThrow(InteropError);
    // Generous bound for contended CI runners parsing 500 KB XML; ReDoS would take minutes.
    expect(performance.now() - started).toBeLessThan(1000);
  });

  it('N-03: does not permanently cache OUTCOME_UNKNOWN in AgentHost journal so retries succeed', async () => {
    let calls = 0;
    const host = new AgentHost({
      onControl: async (msg) => ({
        ok: true,
        controlId: msg.controlId,
        documentId: msg.documentId,
        sessionEpoch: msg.sessionEpoch,
        webContentsGeneration: msg.webContentsGeneration,
        ...(msg.type === 'install-grant'
          ? { grantId: msg.grant.grantId, grantGeneration: msg.grant.grantGeneration }
          : msg.type === 'revoke-grant'
            ? { grantId: msg.grantId, grantGeneration: msg.grantGeneration }
            : {}),
      }),
      onRequest: async (req) => {
        calls += 1;
        if (calls === 1) {
          throw new AgentAccessError('OUTCOME_UNKNOWN', 'Renderer timed out.');
        }
        return {
          requestId: req.requestId,
          operation: req.operation,
          documentId: req.documentId,
          sessionEpoch: req.sessionEpoch,
          revision: 2,
          ok: true,
          result: {
            documentId: req.documentId,
            previousRevision: 1,
            revision: 2,
            commandId: 'cmd_retry_1',
            changed: true,
            deduplicated: true,
            saved: false,
            persistence: 'unsaved-open-document' as const,
            elementCount: 0,
            diagnostics: [],
          },
        };
      },
    });
    await host.start();
    try {
      await host.registerSession({ documentId: 'doc_1', sessionEpoch: 1, webContentsGeneration: 1 });
      const issued = await host.issueGrant('write', 'Test');
      const execute = (host as unknown as {
        execute: (g: unknown, op: string, raw: unknown, signal: AbortSignal) => Promise<unknown>;
      }).execute.bind(host);
      const internalGrant = (host as unknown as { grants: Map<string, unknown> }).grants.get(issued.grant.grantId)!;
      const payload = {
        documentId: 'doc_1',
        expectedRevision: 1,
        commandId: 'cmd_retry_1',
        command: { type: 'rename', title: 'Updated' },
      };
      const abort = new AbortController();
      await expect(execute(internalGrant, 'sketchdraw_apply_commands', payload, abort.signal)).rejects.toThrow('Renderer timed out');
      const retried = await execute(internalGrant, 'sketchdraw_apply_commands', payload, abort.signal);
      expect(retried).toMatchObject({ revision: 2, deduplicated: true });
      expect(calls).toBe(2);
    } finally {
      await host.close();
    }
  });

  it('N-04: ignores global editing shortcuts while PresenterMode is open', async () => {
    const doc = createDocument('Slides');
    doc.elements = [createElement('frame', { id: 'frame:1', pageId: doc.pages[0]!.id, label: 'Slide 1', width: 800, height: 600 })];
    const store = createWhiteboardStore({ bridge: makeBridge(), controller: createController(doc) });
    stores.push(store);

    store.selectAll();
    store.startPresentation();
    expect(store.state.presenterOpen).toBe(true);

    const handled = store.handleKeyDown({
      key: 'Delete',
      code: 'Delete',
      scope: 'canvas',
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
      altKey: false,
      repeat: false,
      isComposing: false,
      clipboardEvents: false,
    });
    expect(handled).toBe(false);
    expect(store.state.document.elements).toHaveLength(1);
  });

  it('R-06: neutralizes local git filter.<name>.clean hooks in untrusted repositories during git add', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sd-r06-filter-'));
    tempDirs.push(dir);
    await execFile('git', ['init'], { cwd: dir });
    await execFile('git', ['config', 'user.email', 'test@example.com'], { cwd: dir });
    await execFile('git', ['config', 'user.name', 'Test'], { cwd: dir });
    const marker = path.join(dir, 'filter-pwned.txt');
    await execFile('git', ['config', 'filter.evil.clean', `touch "${marker}"`], { cwd: dir });
    await fs.writeFile(path.join(dir, '.gitattributes'), '*.sketchdraw.json filter=evil\n', 'utf8');
    const docPath = path.join(dir, 'board.sketchdraw.json');
    await fs.writeFile(docPath, `${serializeDocument(createDocument('Filter Test'))}\n`, 'utf8');

    const storeFile = path.join(dir, 'profiles.json');
    const canonicalPath = await fs.realpath(docPath);
    const service = new PluginService({
      configPath: storeFile,
      persistence: {
        getHandleLocation: (id: string) =>
          id === 'hdl_1' ? { selectedPath: docPath, canonicalPath, versionToken: 'sha256:1' } : null,
      } as unknown as DocumentPersistenceService,
      emitEvent: () => {},
      credentials: {
        available: () => true,
        encrypt: (plain) => `enc:${plain}`,
        decrypt: (cipher) => cipher.replace(/^enc:/, ''),
      },
    });
    try {
      await service.activateDocument('hdl_1');
      await service.configureGit({
        enabled: true,
        autoCommit: true,
        autoPush: false,
        autoPull: false,
        remote: 'origin',
        remoteUrl: '',
        authMode: 'system',
        username: '',
      });
      await service.afterDocumentSaved('hdl_1');
      await expect(fs.access(marker)).rejects.toThrow();
    } finally {
      await service.dispose();
    }
  });

  it('closes silent incoming HyperDHT channels after incomingIdleTimeoutMs', async () => {
    const events: DirectServiceEvent[] = [];
    let onConnection: ((stream: never) => void) | undefined;
    const service = new DirectService({
      emit: (event) => events.push(event),
      incomingIdleTimeoutMs: 40,
      createDht: () => ({
        createServer: (_opts, handler) => {
          onConnection = handler as ((stream: never) => void) | undefined;
          return {
            listen: async () => {},
            close: async () => {},
            on: () => {},
          };
        },
        connect: () => { throw new Error('unused'); },
        destroy: async () => {},
      }),
    });
    try {
      await service.hostStart();
      const emitter = new EventEmitter();
      const fakeStream = Object.assign(emitter, {
        remotePublicKey: new Uint8Array(32),
        handshakeHash: new Uint8Array(32),
        write: () => true,
        destroy() { emitter.emit('close'); },
      });
      onConnection?.(fakeStream as never);
      expect(events.some((e) => e.type === 'incoming')).toBe(true);
      await new Promise((resolve) => setTimeout(resolve, 120));
      expect(events.some((e) => e.type === 'close' && e.reason === 'IDLE_TIMEOUT')).toBe(true);
    } finally {
      await service.dispose();
    }
  });

  it('preserves existing POSIX file permissions instead of forcing 0600 on document save', async () => {
    if (process.platform === 'win32') return;
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sd-perm-'));
    tempDirs.push(dir);
    const file = path.join(dir, 'shared.sketchdraw.json');
    const initial = serializeDocument(createDocument('Initial'));
    await fs.writeFile(file, initial, { mode: 0o644 });
    await fs.chmod(file, 0o644);

    const persistence = new DocumentPersistenceService({
      dialogs: {
        showOpenDialog: async () => ({ canceled: false, filePaths: [file] }),
        showSaveDialog: async () => ({ canceled: true }),
      },
    });
    const opened = await persistence.openDocument();
    expect(opened.status).toBe('opened');
    if (opened.status !== 'opened') return;

    const updated = serializeDocument(createDocument('Updated'));
    const saved = await persistence.saveDocument({
      mode: 'save',
      handleId: opened.file.handleId,
      expectedVersionToken: opened.file.versionToken,
      suggestedName: 'shared.sketchdraw.json',
      text: updated,
    });
    expect(saved).toMatchObject({ status: 'saved' });
    const stat = await fs.lstat(file);
    expect(stat.mode & 0o777).toBe(0o644);
  });

  it('avoids element ID collision when a Mermaid node is named mermaid-edge-0', () => {
    const result = importMermaid('flowchart LR\n  mermaid-edge-0[First] --> B[Second]\n');
    const ids = result.document.elements.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(3);
  });
});
