import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { atomicWriteFile } from '../../../electron/atomic-write';
import type { DocumentPersistenceService } from '../../../electron/persistence';
import { readBoundedResponseText } from '../../../electron/plugin-http';
import { validatePluginInvokeRequest } from '../../../electron/plugin-ipc-validation';
import { PluginService } from '../../../electron/plugin-service';
import { QuitLifecycle } from '../../../electron/quit-lifecycle';
import { isAllowedSubframeNavigationUrl } from '../../../electron/security';

const cleanup: string[] = [];

afterEach(async () => {
  await Promise.all(cleanup.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

describe('Electron security & plugin hardening', () => {
  it('validates PLUGIN_INVOKE requests strictly and rejects reveal-credential or prototype keys', () => {
    expect(validatePluginInvokeRequest({ action: 'get-settings', payload: null })).toEqual({ action: 'get-settings', payload: null });
    expect(validatePluginInvokeRequest({ action: 'install-plugin', payload: 'git' })).toEqual({ action: 'install-plugin', payload: 'git' });
    expect(() => validatePluginInvokeRequest({ action: 'reveal-credential', payload: 'git' })).toThrow('Unbekannte Plugin-Aktion.');
    expect(() => validatePluginInvokeRequest({ action: 'create-jira-issue', payload: 'not-an-object' })).toThrow('Ungültige Plugin-Anfrage.');
    expect(() => validatePluginInvokeRequest({ action: 'git-status', payload: { nested: true } })).toThrow('Ungültige Plugin-Anfrage.');
    const poisoned = JSON.parse('{"action":"create-jira-issue","payload":{"__proto__":{"polluted":true}}}');
    expect(() => validatePluginInvokeRequest(poisoned)).toThrow('Ungültige Plugin-Anfrage.');
    expect(() => validatePluginInvokeRequest({ action: 'list-jira-issues', payload: 'unexpected' })).toThrow('Ungültige Plugin-Anfrage.');
  });

  it('blocks subframe navigations to app origin, HTTP, and loopback addresses', () => {
    expect(isAllowedSubframeNavigationUrl('https://example.com/embed', 'app://sketchdraw')).toBe(true);
    expect(isAllowedSubframeNavigationUrl('http://example.com/embed', 'app://sketchdraw')).toBe(false);
    expect(isAllowedSubframeNavigationUrl('app://sketchdraw/index.html', 'app://sketchdraw')).toBe(false);
    expect(isAllowedSubframeNavigationUrl('https://127.0.0.1:8443/secret', 'app://sketchdraw')).toBe(false);
    expect(isAllowedSubframeNavigationUrl('https://localhost/secret', 'app://sketchdraw')).toBe(false);
    expect(isAllowedSubframeNavigationUrl('https://sub.localhost/secret', 'app://sketchdraw')).toBe(false);
    expect(isAllowedSubframeNavigationUrl('https://[::1]/secret', 'app://sketchdraw')).toBe(false);
    expect(isAllowedSubframeNavigationUrl('https://user:pass@example.com/embed', 'app://sketchdraw')).toBe(false);
    expect(isAllowedSubframeNavigationUrl('https://app.example.com/page', 'https://app.example.com')).toBe(false);
  });

  it('aborts streaming responses that exceed maxBytes before buffering the full payload', async () => {
    let chunksRead = 0;
    let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        chunksRead += 1;
        controller.enqueue(new Uint8Array(64).fill(65));
      },
      cancel() {
        cancelled = true;
      },
    });
    const response = new Response(stream, { status: 200 });
    await expect(readBoundedResponseText(response, 100, 'Body too large')).rejects.toThrow('Body too large');
    expect(chunksRead).toBe(2);
    expect(cancelled).toBe(true);

    const declaredTooLarge = new Response('short', { status: 200, headers: { 'content-length': '500' } });
    await expect(readBoundedResponseText(declaredTooLarge, 100, 'Body too large')).rejects.toThrow('Body too large');
  });

  it('writes files atomically via atomicWriteFile with beforeRename hook', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sketchdraw-atomic-'));
    cleanup.push(dir);
    const target = path.join(dir, 'nested', 'state.json');
    const hook = vi.fn(async () => undefined);
    await atomicWriteFile(target, '{"ok":true}\n', { mode: 0o600, beforeRename: hook });
    expect(hook).toHaveBeenCalledTimes(1);
    expect(await fs.readFile(target, 'utf8')).toBe('{"ok":true}\n');
    const entries = await fs.readdir(path.dirname(target));
    expect(entries).toEqual(['state.json']);
  });

  it('rejects dangerous Git remote schemes, enforces assertConfluence on updateConfluencePage, and rejects prototype keys in transitionJiraIssue', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sketchdraw-plugin-sec-'));
    cleanup.push(dir);
    const docPath = path.join(dir, 'diagram.sketchdraw.json');
    await fs.writeFile(docPath, '{}');
    const persistence = {
      getHandleLocation: (id: string) => (id === 'doc' ? { selectedPath: docPath, canonicalPath: docPath, versionToken: 'sha256:1' } : null),
    } as unknown as DocumentPersistenceService;
    const service = new PluginService({
      configPath: path.join(dir, 'profiles.json'),
      persistence,
      credentials: { available: () => true, encrypt: (v) => Buffer.from(v).toString('base64'), decrypt: (v) => Buffer.from(v, 'base64').toString('utf8') },
      emitEvent: vi.fn(),
      fetchFn: vi.fn(async () => new Response('{}')) as typeof fetch,
      runGit: vi.fn(async () => ({ stdout: dir, stderr: '' })),
    });
    await service.activateDocument('doc');

    // Dangerous Git remote URL schemes must be rejected.
    for (const badRemote of ['ext::sh -c id', 'fd::1/repo', 'file:///etc/passwd', 'git://example.com/repo.git', 'https://user:pass@example.com/repo.git']) {
      await expect(service.configureGit({
        enabled: false, autoCommit: true, autoPush: false, autoPull: true,
        remote: 'origin', remoteUrl: badRemote, authMode: 'system', username: '',
      })).rejects.toThrow();
    }
    // Safe HTTPS and SSH remotes remain allowed.
    await expect(service.configureGit({
      enabled: false, autoCommit: true, autoPush: false, autoPull: true,
      remote: 'origin', remoteUrl: 'git@github.com:org/repo.git', authMode: 'system', username: '',
    })).resolves.toMatchObject({ git: { remoteUrl: 'git@github.com:org/repo.git' } });

    // Enable ONLY Jira (uninstall Confluence) and verify updateConfluencePage cannot bypass assertConfluence.
    await service.uninstallPlugin('confluence');
    await service.configureAtlassian({
      plugin: 'jira', enabled: true, siteUrl: 'https://example.atlassian.net', email: 'a@example.com',
      apiToken: 'tok', confluenceSpaceKey: '', jiraProjectKey: 'SK', jiraIssueType: 'Task', jqlFilter: 'project = SK',
    });
    await expect(service.updateConfluencePage({
      pageId: '123', title: 'Test', storageBody: '<p>x</p>', version: 1, expectedBodyHash: '0'.repeat(64),
    })).rejects.toThrow('Confluence-Plugin ist deaktiviert.');

    // Prototype key in transitionJiraIssue must be rejected cleanly.
    await expect(service.transitionJiraIssue({ key: 'SK-1', status: 'toString' as never })).rejects.toThrow('Ungültiger Status.');

    service.dispose();
  });

  it('discards pending update quit plans when the user cancels the close handshake', () => {
    const onQuit = vi.fn();
    const relaunch = vi.fn();
    const quit = vi.fn();
    const disposeServices = vi.fn();
    const lifecycle = new QuitLifecycle({ quit, relaunch, windowCount: () => 0, disposeServices });

    lifecycle.requestQuit({ onQuit, relaunch: true });
    expect(quit).toHaveBeenCalledTimes(1);
    lifecycle.onCloseDecision('cancel');
    // Later normal quit must NOT execute the cancelled update installer or relaunch.
    lifecycle.onBeforeQuit();
    lifecycle.onWillQuit();
    expect(onQuit).not.toHaveBeenCalled();
    expect(relaunch).not.toHaveBeenCalled();
    expect(disposeServices).toHaveBeenCalledTimes(1);
  });
});
