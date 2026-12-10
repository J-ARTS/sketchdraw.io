import { afterEach, describe, expect, it, vi } from 'vitest';
import { createController, createDocument } from '../../../src/domain';
import { createDocumentAuthority } from '../../../src/session';
import { createRendererAgentHandler, type RendererAgentOptions } from '../../../src/agent-access/renderer-handler';
import type { AgentRendererRequest, AgentSaveResult } from '../../../src/agent-access/types';
import { mcpOperationSchemas, operations } from '../../../src/agent-access/schema';
import { AGENT_WRITE_OPERATIONS } from '../../../src/agent-access/types';
import { TOOL_DESCRIPTIONS } from '../../../src/mcp/guide';
import { toolSuccess } from '../../../src/mcp/tooling';

// #324: an agent may save through MCP, but only when the app says the user allowed it.
const cleanup: (() => void)[] = [];
afterEach(() => { for (const dispose of cleanup.splice(0)) dispose(); });

function fixture(save?: RendererAgentOptions['save'], permission: 'read' | 'write' = 'write') {
  const document = { ...createDocument('Saved'), id: 'doc:save' };
  const controller = createController(document);
  const authority = createDocumentAuthority({ controller });
  const session = { documentId: document.id, sessionEpoch: 1, webContentsGeneration: 2 };
  const handler = createRendererAgentHandler(authority, session, save ? { save } : {});
  cleanup.push(handler.dispose);
  const grant = { grantId: 'grant:save', actorId: 'agent:grant:save', grantGeneration: 1, documentId: document.id, sessionEpoch: 1, permission, active: false, revoked: false, createdAt: 1 };
  expect(handler.handleControl({ type: 'install-grant', controlId: 'install', ...session, grant }).ok).toBe(true);
  const request = (commandId: string, expectedRevision = 0): AgentRendererRequest => ({
    ...session, requestId: commandId, operation: 'sketchdraw_save', grantId: grant.grantId, actorId: grant.actorId,
    grantGeneration: grant.grantGeneration, permission, commandId, expectedRevision,
    payload: { documentId: document.id, commandId, expectedRevision },
  });
  return { handler, controller, request };
}
const allowed = (fileName = 'plan.sketchdraw') => vi.fn(async (): Promise<AgentSaveResult> => ({ ok: true, fileName }));

describe('sketchdraw_save', () => {
  it('is a registered write tool with a schema and a description', () => {
    expect(operations).toContain('sketchdraw_save');
    expect(AGENT_WRITE_OPERATIONS.has('sketchdraw_save')).toBe(true);
    expect(TOOL_DESCRIPTIONS.sketchdraw_save).toContain('SAVE_NOT_ALLOWED');
    // The MCP schema demands the same binding to a document and revision as every other write.
    expect(mcpOperationSchemas.sketchdraw_save.safeParse({ expectedRevision: 0, commandId: 'save-1' }).success).toBe(false);
    expect(mcpOperationSchemas.sketchdraw_save.safeParse({ documentId: 'doc:save', expectedRevision: 0, commandId: 'save-1' }).success).toBe(true);
    expect(mcpOperationSchemas.sketchdraw_save.safeParse({ documentId: 'doc:save', expectedRevision: 0, commandId: 'save-1', path: '/etc/passwd' }).success).toBe(false);
  });

  it('saves through the app and reports the file name, never a path', async () => {
    const save = allowed('plan.sketchdraw');
    const f = fixture(save);
    const response = await f.handler.handleRequest(f.request('save-1'));
    expect(response).toMatchObject({ ok: true, revision: 0, result: { saved: true, persistence: 'saved-to-file', fileName: 'plan.sketchdraw', changed: false, deduplicated: false, commandId: 'save-1' } });
    expect(save).toHaveBeenCalledTimes(1);
    expect(f.controller.getSnapshot().revision).toBe(0);
  });

  it('fails with SAVE_NOT_ALLOWED when the user has not allowed saving and with SAVE_UNAVAILABLE when it cannot', async () => {
    const off = fixture(vi.fn(async (): Promise<AgentSaveResult> => ({ ok: false, reason: 'not-allowed', message: 'Switch on "Save automatically".' })));
    expect(await off.handler.handleRequest(off.request('save-off'))).toMatchObject({ ok: false, error: { code: 'SAVE_NOT_ALLOWED', message: 'Switch on "Save automatically".' } });
    const noFile = fixture(vi.fn(async (): Promise<AgentSaveResult> => ({ ok: false, reason: 'unavailable', message: 'No file yet.' })));
    expect(await noFile.handler.handleRequest(noFile.request('save-nofile'))).toMatchObject({ ok: false, error: { code: 'SAVE_UNAVAILABLE', message: 'No file yet.' } });
    const unsupported = fixture();
    expect(await unsupported.handler.handleRequest(unsupported.request('save-none'))).toMatchObject({ ok: false, error: { code: 'SAVE_UNAVAILABLE' } });
  });

  it('needs a write grant and the revision the agent saw, and does not ask the app otherwise', async () => {
    const save = allowed();
    const reader = fixture(save, 'read');
    expect(await reader.handler.handleRequest(reader.request('save-read'))).toMatchObject({ ok: false, error: { code: 'ACCESS_DENIED' } });
    const writer = fixture(save);
    expect(await writer.handler.handleRequest(writer.request('save-stale', 5))).toMatchObject({ ok: false, error: { code: 'REVISION_CONFLICT' } });
    expect(save).not.toHaveBeenCalled();
  });

  it('answers a repeated commandId from the journal without saving twice', async () => {
    const save = allowed();
    const f = fixture(save);
    expect(await f.handler.handleRequest(f.request('save-twice'))).toMatchObject({ ok: true, result: { deduplicated: false } });
    expect(await f.handler.handleRequest(f.request('save-twice'))).toMatchObject({ ok: true, result: { deduplicated: true, saved: true } });
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('says in its answer that the file was written', () => {
    const text = toolSuccess('sketchdraw_save', { saved: true, revision: 3, deduplicated: false }).content[0]!.text;
    expect(text).toContain('saved to its file');
    expect(text).not.toContain('not saved');
    expect(toolSuccess('sketchdraw_save', { saved: true, deduplicated: true }).content[0]!.text).toContain('wrote nothing');
  });
});
