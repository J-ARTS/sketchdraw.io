import type { PluginId } from '../src/domain/plugins';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_OBJECT_DEPTH = 12;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function assertSafeStructure(value: unknown, depth = 0): void {
  if (depth > MAX_OBJECT_DEPTH) throw new Error('Ungültige Plugin-Anfrage.');
  if (value === null || value === undefined || typeof value !== 'object') return;
  if (value instanceof Uint8Array) return;
  if (Array.isArray(value)) {
    for (const item of value) assertSafeStructure(item, depth + 1);
    return;
  }
  if (!isPlainRecord(value)) throw new Error('Ungültige Plugin-Anfrage.');
  for (const key of Object.keys(value)) {
    if (FORBIDDEN_KEYS.has(key)) throw new Error('Ungültige Plugin-Anfrage.');
    assertSafeStructure(value[key], depth + 1);
  }
}

function assertStringPayload(value: unknown): string {
  if (typeof value !== 'string') throw new Error('Ungültige Plugin-Anfrage.');
  return value;
}

function assertRecordPayload(value: unknown): Record<string, unknown> {
  if (!isPlainRecord(value)) throw new Error('Ungültige Plugin-Anfrage.');
  assertSafeStructure(value);
  return value;
}

function assertPluginId(value: unknown): PluginId {
  if (value !== 'git' && value !== 'jira' && value !== 'confluence' && value !== 'azure-devops') {
    throw new Error('Unbekanntes Plugin.');
  }
  return value;
}

const STRING_ACTIONS = new Set([
  'after-document-saved',
  'select-profile',
  'delete-profile',
  'git-status',
  'git-sync',
  'git-workbench',
  'git-push',
  'git-update',
  'watch-document',
  'list-confluence-pages',
  'get-confluence-page',
  'list-azure-wiki-pages',
]);

const RECORD_ACTIONS = new Set([
  'create-profile',
  'rename-profile',
  'configure-git',
  'configure-atlassian',
  'git-diff',
  'git-commit',
  'git-log',
  'git-branches',
  'git-checkout',
  'git-create-branch',
  'git-merge',
  'git-discard',
  'git-restore-document',
  'git-automation',
  'update-confluence-page',
  'set-confluence-live-link',
  'convert-confluence-live-link',
  'publish-confluence-live',
  'set-azure-wiki-live-link',
  'publish-azure-wiki-live',
  'create-jira-issue',
  'update-jira-issue',
  'transition-jira-issue',
  'configure-azure-devops',
  'create-azure-work-item',
  'update-azure-work-item',
  'transition-azure-work-item',
  'get-work-item',
  'search-work-items',
  'search-work-item-values',
  'search-work-item-users',
  'update-work-item-fields',
]);

const EMPTY_ACTIONS = new Set([
  'list-jira-issues',
  'test-azure-devops',
  'list-azure-work-items',
]);

export type ValidatedPluginRequest =
  | { action: 'get-settings'; payload: string | null | undefined }
  | { action: 'install-plugin' | 'uninstall-plugin'; payload: PluginId }
  | { action: 'test-atlassian'; payload: 'jira' | 'confluence' | undefined }
  | { action: string; payload: string | Record<string, unknown> | undefined };

export function validatePluginInvokeRequest(rawPayload: unknown): ValidatedPluginRequest {
  if (!isPlainRecord(rawPayload)) throw new Error('Ungültige Plugin-Anfrage.');
  for (const key of Object.keys(rawPayload)) {
    if (FORBIDDEN_KEYS.has(key) || (key !== 'action' && key !== 'payload')) {
      throw new Error('Ungültige Plugin-Anfrage.');
    }
  }
  const { action, payload } = rawPayload;
  if (typeof action !== 'string') throw new Error('Ungültige Plugin-Anfrage.');

  if (action === 'get-settings') {
    if (payload !== undefined && payload !== null && typeof payload !== 'string') {
      throw new Error('Ungültiger Dokumentkontext.');
    }
    return { action, payload };
  }
  if (action === 'install-plugin' || action === 'uninstall-plugin') {
    return { action, payload: assertPluginId(payload) };
  }
  if (action === 'test-atlassian') {
    if (payload !== undefined && payload !== 'jira' && payload !== 'confluence') {
      throw new Error('Ungültige Plugin-Anfrage.');
    }
    return { action, payload };
  }
  if (STRING_ACTIONS.has(action)) {
    return { action, payload: assertStringPayload(payload) };
  }
  if (RECORD_ACTIONS.has(action)) {
    return { action, payload: assertRecordPayload(payload) };
  }
  if (EMPTY_ACTIONS.has(action)) {
    if (payload !== undefined) throw new Error('Ungültige Plugin-Anfrage.');
    return { action, payload: undefined };
  }
  throw new Error('Unbekannte Plugin-Aktion.');
}
