import { formatDiagram, parseDiagram } from '../codec';
import type { ComponentSet, DocumentCommand, ElementKind, SketchDocument } from '../domain';
import { SessionAccessError, type ActorBinding, type DocumentAuthority } from '../session';
import { AgentAccessError, mapDomainErrorToPayload } from './errors';
import { explainCommandRejection, prepareAgentCommand, summarizeIssues, unknownComponentTypes } from './agent-commands';
import { searchLibrary } from './library-search';
import { canonicalizeMutationRequest } from './fingerprint';
import { parseOperationInput } from './schema';
import {
  AGENT_ACCESS_LIMITS as L, AGENT_WRITE_OPERATIONS, type AgentControlAck, type AgentControlMessage,
  type AgentGrantSummary, type AgentRendererRequest, type AgentRendererResponse,
  type AgentSaveResult, type AgentSessionDescriptor, type AgentOperationOutput, type AnalyzeDocumentOutput,
  type ReadDocumentOutput,
} from './types';

interface LocalGrant { summary: AgentGrantSummary; binding: ActorBinding; journal: Map<string, Entry> }
interface Entry { canonical?: string; fingerprint?: string; result: Promise<AgentOperationOutput> }
async function digest(text: string): Promise<string> {
  const value = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(value), byte => byte.toString(16).padStart(2, '0')).join('');
}
export interface RendererAgentHandler {
  handleControl(message: AgentControlMessage): AgentControlAck;
  handleRequest(request: AgentRendererRequest): Promise<AgentRendererResponse>;
  revokeLocal(grantId: string): void;
  dispose(): void;
}
export interface RendererAgentOptions {
  historyActorId?: string;
  /** The component sets the app ships. An agent may add a component of them by its type alone (#325). */
  componentSets?: readonly ComponentSet[];
  /**
   * Writes the open document to the file it already has (#324). The app refuses unless the user switched on "Save
   * automatically"; the handler never decides that itself. Without it `sketchdraw_save` fails with `SAVE_UNAVAILABLE`.
   */
  save?: () => Promise<AgentSaveResult>;
  /**
   * The component libraries the app loads on demand: the complete icon libraries of the library panel (#330). They
   * are searched by `sketchdraw_search_library`, and loaded for a change only when it names a type nothing else knows.
   */
  loadLibraries?: () => Promise<readonly ComponentSet[]>;
  /**
   * Draws one page for `sketchdraw_render_page` (#330): `svg` with the export of the app, `png` where a window can
   * rasterise that SVG (`data` is base64). Without `png` the tool answers with the SVG.
   */
  preview?: {
    svg(document: SketchDocument, pageId: string): string;
    png?(svg: string, maxSize: number): Promise<{ data: string; width: number; height: number }>;
  };
}
/** Width and height of an exported SVG, from its view box. */
function svgSize(svg: string): { width: number; height: number } {
  const box = /<svg\b[^>]*\bviewBox="\s*[-\d.eE]+[\s,]+[-\d.eE]+[\s,]+([\d.eE]+)[\s,]+([\d.eE]+)\s*"/.exec(svg);
  return { width: box ? Math.ceil(Number(box[1])) : 0, height: box ? Math.ceil(Number(box[2])) : 0 };
}
/** How many component types the analysis names over all sets; `componentCount` of a set tells what was left out. */
export const MAX_ANALYZED_COMPONENT_TYPES = 400;
/** Uses the actual shared authority; it never creates a private document/controller. */
export function createRendererAgentHandler(authority: DocumentAuthority, session: AgentSessionDescriptor, options: RendererAgentOptions = {}): RendererAgentHandler {
  if (authority.session.documentId !== session.documentId) throw new AgentAccessError('DOCUMENT_MISMATCH', 'Invalid document authority.');
  const grants = new Map<string, LocalGrant>();
  let closed = false;
  const revoked = new Set<string>();
  const checkSession = (value: AgentSessionDescriptor) => {
    if (closed || value.documentId !== session.documentId || value.sessionEpoch !== session.sessionEpoch || value.webContentsGeneration !== session.webContentsGeneration) throw new AgentAccessError('SESSION_CHANGED', 'Document session changed.');
  };
  function revokeLocal(id: string): void {
    revoked.add(id);
    const grant = grants.get(id);
    if (grant) {
      grant.summary.active = false; grant.summary.revoked = true;
      try { authority.revokeBinding(grant.binding.bindingId); }
      catch (error) { if (!(error instanceof SessionAccessError) || !['SESSION_CHANGED', 'AUTHORITY_DIVERGED', 'ACCESS_REVOKED'].includes(error.code)) throw error; }
      finally { grant.journal.clear(); grants.delete(id); }
    }
  }
  function check(request: AgentRendererRequest, write: boolean): LocalGrant {
    checkSession(request);
    const grant = grants.get(request.grantId);
    if (!grant || !grant.summary.active || grant.summary.revoked || request.grantGeneration !== grant.summary.grantGeneration || request.actorId !== grant.summary.actorId || request.permission !== grant.summary.permission) throw new AgentAccessError('ACCESS_REVOKED', 'Grant is unavailable.');
    if (write && grant.summary.permission !== 'write') throw new AgentAccessError('ACCESS_DENIED', 'Grant is read-only.');
    return grant;
  }
  function handleControl(message: AgentControlMessage): AgentControlAck {
    const ack: AgentControlAck = { controlId: message.controlId, ok: false, documentId: session.documentId, sessionEpoch: session.sessionEpoch, webContentsGeneration: session.webContentsGeneration };
    try {
      checkSession(message);
      if (message.type === 'sync-session') for (const id of grants.keys()) revokeLocal(id);
      else if (message.type === 'revoke-grant') {
        const existing = grants.get(message.grantId);
        if (existing && existing.summary.grantGeneration !== message.grantGeneration) throw new AgentAccessError('ACCESS_DENIED', 'Grant generation mismatch.');
        revokeLocal(message.grantId);
        ack.grantId = message.grantId; ack.grantGeneration = message.grantGeneration;
      } else if (message.type === 'install-grant') {
        const summary = { ...message.grant, active: true, revoked: false };
        if (summary.documentId !== session.documentId || summary.sessionEpoch !== session.sessionEpoch || grants.has(summary.grantId) || revoked.has(summary.grantId) || grants.size >= L.MAX_ACTIVE_GRANTS || !['read', 'write'].includes(summary.permission) || summary.actorId !== `agent:${summary.grantId}`) throw new AgentAccessError('ACCESS_DENIED', 'Invalid grant.');
        const binding = authority.bindActor({ actorId: summary.actorId, source: 'agent', grantId: summary.grantId, grantGeneration: summary.grantGeneration, ...(options.historyActorId ? { historyActorId: options.historyActorId } : {}), guard: request => {
          const local = grants.get(summary.grantId);
          if (closed || local?.summary !== summary || !summary.active || summary.revoked || request.grantGeneration !== summary.grantGeneration || request.grantId !== summary.grantId || request.actorId !== summary.actorId || request.session.controllerEpoch !== authority.session.controllerEpoch || request.bindingId !== local.binding.bindingId || request.bindingGeneration !== local.binding.bindingGeneration || request.source !== 'agent') return { allowed: false, code: 'ACCESS_REVOKED' };
          return request.permission === 'read' || summary.permission === 'write' ? { allowed: true } : { allowed: false, code: 'ACCESS_DENIED' };
        } });
        grants.set(summary.grantId, { summary, binding, journal: new Map() });
        ack.grantId = summary.grantId; ack.grantGeneration = summary.grantGeneration;
      } else throw new AgentAccessError('VALIDATION_FAILED', 'Unknown control message.');
      ack.ok = true;
    } catch (error) { ack.error = mapDomainErrorToPayload(error); }
    return ack;
  }
  async function execute(request: AgentRendererRequest, grant: LocalGrant): Promise<AgentOperationOutput> {
    check(request, AGENT_WRITE_OPERATIONS.has(request.operation));
    const input = parseOperationInput(request.operation, request.payload);
    if (input.documentId !== session.documentId) throw new AgentAccessError('DOCUMENT_MISMATCH', 'Grant belongs to another document.');
    const snapshot = grant.binding.source.getSnapshot();
    const document = snapshot.document;
    const base = { documentId: document.id, revision: snapshot.revision };
    if (request.operation === 'sketchdraw_read_document') {
      const includeAssetData = 'includeAssetData' in input && input.includeAssetData === true;
      const assetSummaries: ReadDocumentOutput['assetSummaries'] = {};
      for (const [id, asset] of Object.entries(document.assets)) assetSummaries[id] = { id, name: asset.name, mimeType: asset.mimeType, dataByteLength: Math.floor(asset.dataUrl.slice(asset.dataUrl.indexOf(',') + 1).length * 3 / 4) - (asset.dataUrl.endsWith('==') ? 2 : asset.dataUrl.endsWith('=') ? 1 : 0), dataUrlOmitted: !includeAssetData };
      const { assets: _assets, ...summary } = document;
      return { ...base, includeAssetData, document: includeAssetData ? document : summary, assetSummaries };
    }
    if (request.operation === 'sketchdraw_read_code') return { ...base, formatVersion: 2, code: formatDiagram(document) };
    if (request.operation === 'sketchdraw_find_elements' && 'query' in input) {
      const query = input.query.toLocaleLowerCase();
      const matches = document.elements.flatMap(element => {
        const fields: Record<string, string> = { id: element.id, kind: element.kind, shapeVariant: element.shapeVariant ?? '', label: element.label ?? '', description: element.description ?? '', text: element.text ?? '', author: element.author ?? '', componentType: element.componentType ?? '', embedUrl: element.embedUrl ?? '', metadata: JSON.stringify(element.metadata ?? {}) };
        const matchedFields = Object.keys(fields).filter(key => fields[key]!.toLocaleLowerCase().includes(query));
        return matchedFields.length ? [{ id: element.id, pageId: element.pageId, kind: element.kind, ...(element.shapeVariant ? { shapeVariant: element.shapeVariant } : {}), x: element.x, y: element.y, width: element.width, height: element.height, ...(element.label ? { label: element.label } : {}), ...(element.text ? { text: element.text } : {}), ...(element.parentId ? { parentId: element.parentId } : {}), ...(element.componentType ? { componentType: element.componentType } : {}), ...(element.from ? { fromElementId: element.from.elementId } : {}), ...(element.to ? { toElementId: element.to.elementId } : {}), matchedFields }] : [];
      });
      const limit = input.limit ?? L.DEFAULT_FIND_LIMIT;
      return { ...base, query: input.query, totalMatches: matches.length, truncated: matches.length > limit, matches: matches.slice(0, limit) };
    }
    if (request.operation === 'sketchdraw_analyze_document') {
      const counts = Object.fromEntries(['rectangle', 'ellipse', 'diamond', 'text', 'path', 'image', 'connector', 'container', 'component', 'sticky-note', 'annotation', 'table', 'web-embed', 'frame'].map(kind => [kind, 0])) as Record<ElementKind, number>;
      const findings: AnalyzeDocumentOutput['findings'] = [];
      const byId = new Map(document.elements.map(element => [element.id, element]));
      const parents = new Set(document.elements.flatMap(element => element.parentId ? [element.parentId] : []));
      let maxDepth = 0, bound = 0, partial = 0, unbound = 0;
      for (const element of document.elements) {
        counts[element.kind]++;
        let depth = 0, parent = element.parentId;
        while (parent && depth <= 32) { depth++; parent = byId.get(parent)?.parentId; }
        maxDepth = Math.max(maxDepth, depth);
        if (element.kind === 'connector') {
          const endpoints = Number(Boolean(element.from?.elementId)) + Number(Boolean(element.to?.elementId));
          if (endpoints === 2) bound++; else if (endpoints === 1) { partial++; findings.push({ code: 'PARTIALLY_BOUND_CONNECTOR', severity: 'info', elementId: element.id, message: 'One endpoint is unbound.' }); } else { unbound++; findings.push({ code: 'UNBOUND_CONNECTOR', severity: 'info', elementId: element.id, message: 'Both endpoints are unbound.' }); }
        }
        if (element.kind === 'container' && !parents.has(element.id)) findings.push({ code: 'EMPTY_CONTAINER', severity: 'info', elementId: element.id, message: 'Container has no children.' });
        // Lines and arrows usually carry no caption; reporting each of them would bury the findings that matter.
        if (!element.label && !element.text && element.kind !== 'connector' && element.kind !== 'path') findings.push({ code: 'UNLABELED_ELEMENT', severity: 'info', elementId: element.id, message: 'Element has no human-readable label.' });
      }
      // Page IDs are needed to add to a document with several pages; the analysis is the cheap place to learn them.
      const pages = document.pages.map(page => ({ id: page.id, name: page.name, elementCount: document.elements.filter(element => element.pageId === page.id).length }));
      // The types are what an agent needs to add a component; the read of the whole document carries every icon as well.
      let room = MAX_ANALYZED_COMPONENT_TYPES;
      const componentSets = document.componentSets.map(set => {
        const components = set.components.slice(0, room).map(component => ({ type: component.type, name: component.name }));
        room -= components.length;
        return { id: set.id, name: set.name, componentCount: set.components.length, components };
      });
      return { ...base, title: document.title, pages, componentSets, summary: { pageCount: document.pages.length, totalElements: document.elements.length, countsByKind: counts, containerCount: counts.container, maxContainerDepth: maxDepth, connectorCount: counts.connector, boundConnectorCount: bound, unboundConnectorCount: unbound, partiallyBoundConnectorCount: partial, assetCount: Object.keys(document.assets).length, totalAssetDataUrlBytes: Object.values(document.assets).reduce((total, asset) => total + new TextEncoder().encode(asset.dataUrl).length, 0), componentSetCount: document.componentSets.length, totalComponentDefinitions: document.componentSets.reduce((total, set) => total + set.components.length, 0) }, findings };
    }
    if (request.operation === 'sketchdraw_search_library' && 'query' in input) {
      // The sets of the document first: a type they define is usable as it is, and the first definition of a type wins.
      const further = options.loadLibraries ? await options.loadLibraries().catch(() => []) : [];
      check(request, false);
      const sources = [...document.componentSets.map(set => ({ set, inDocument: true })), ...[...(options.componentSets ?? []), ...further].filter(set => !document.componentSets.some(present => present.id === set.id)).map(set => ({ set, inDocument: false }))];
      const limit = input.limit ?? L.DEFAULT_LIBRARY_LIMIT;
      const found = searchLibrary(sources, input.query, 'provider' in input ? input.provider : undefined, limit);
      return { ...base, query: input.query, totalMatches: found.totalMatches, truncated: found.totalMatches > limit, matches: found.matches };
    }
    if (request.operation === 'sketchdraw_render_page') {
      const wanted = 'pageId' in input ? input.pageId : undefined;
      const page = wanted === undefined ? document.pages[0] : document.pages.find(entry => entry.id === wanted);
      if (!page) throw new AgentAccessError('VALIDATION_FAILED', `No page "${wanted}" in the document. Pages: ${document.pages.map(entry => `"${entry.id}" (${entry.name})`).join(', ')}.`, { issues: [{ path: 'pageId', code: 'UNKNOWN_PAGE_ID', message: `No page "${wanted}" in the document.` }] });
      if (!options.preview) throw new AgentAccessError('VALIDATION_FAILED', 'A picture of a page is not available for this document.');
      const svg = options.preview.svg(document, page.id);
      if (new TextEncoder().encode(svg).length > L.MAX_PREVIEW_SVG_BYTES) throw new AgentAccessError('REQUEST_TOO_LARGE', `The picture of page "${page.id}" is too large to hand over. Check it in parts with sketchdraw_find_elements instead.`);
      const about = { ...base, pageId: page.id, pageName: page.name, elementCount: document.elements.filter(element => element.pageId === page.id).length };
      const format = 'format' in input ? input.format : undefined;
      if (format !== 'svg' && options.preview.png) {
        const picture = await options.preview.png(svg, ('maxSize' in input ? input.maxSize : undefined) ?? L.DEFAULT_PREVIEW_SIZE).catch(() => null);
        check(request, false);
        if (picture && picture.data.length <= L.MAX_PREVIEW_PNG_BASE64_BYTES) return { ...about, format: 'png', mimeType: 'image/png', width: picture.width, height: picture.height, data: picture.data };
      }
      const note = format === 'svg' ? {} : { note: 'A PNG could not be drawn here; this is the SVG of the page instead.' };
      return { ...about, format: 'svg', mimeType: 'image/svg+xml', ...svgSize(svg), ...note, svg };
    }
    if (!('commandId' in input) || request.commandId !== input.commandId || request.expectedRevision !== input.expectedRevision) throw new AgentAccessError('VALIDATION_FAILED', 'Mutation metadata mismatch.');
    if (input.expectedRevision !== snapshot.revision) throw new AgentAccessError('REVISION_CONFLICT', 'The document changed since the revision you read. Read it again and apply the change to the current revision with a new commandId.', { currentRevision: snapshot.revision });
    if (request.operation === 'sketchdraw_save') {
      if (!options.save) throw new AgentAccessError('SAVE_UNAVAILABLE', 'This document cannot be saved by an agent.');
      const saved = await options.save();
      if (!saved.ok) throw new AgentAccessError(saved.reason === 'not-allowed' ? 'SAVE_NOT_ALLOWED' : 'SAVE_UNAVAILABLE', saved.message);
      check(request, true);
      return { documentId: document.id, commandId: input.commandId, previousRevision: input.expectedRevision, revision: snapshot.revision, changed: false, saved: true, persistence: 'saved-to-file', fileName: saved.fileName, deduplicated: false };
    }
    let command: DocumentCommand;
    let diagnostics: import('../domain').ParseDiagnostic[] = [];
    if ('code' in input) {
      const parsed = parseDiagram(input.code, document);
      if (!parsed.ok) throw new AgentAccessError('VALIDATION_FAILED', 'Diagram code is invalid.', { diagnostics: parsed.diagnostics });
      if (parsed.document.id !== document.id) throw new AgentAccessError('DOCUMENT_MISMATCH', 'Code cannot replace a different document.');
      diagnostics = parsed.diagnostics; command = { type: 'replace', document: parsed.document };
    } else if ('command' in input) {
      // Lean `add` commands are completed here; what cannot be completed is reported before anything is submitted (#176).
      // The further libraries are large; they are loaded only for a type that nothing at hand knows (#330).
      let sets = options.componentSets ?? [];
      if (options.loadLibraries && unknownComponentTypes(input.command, document, sets).length) sets = [...sets, ...await options.loadLibraries().catch(() => [])];
      const prepared = prepareAgentCommand(input.command, document, sets);
      if (prepared.issues.length) throw new AgentAccessError('VALIDATION_FAILED', summarizeIssues(prepared.issues), { issues: prepared.issues });
      command = prepared.command;
    } else throw new AgentAccessError('VALIDATION_FAILED', 'Unsupported operation.');
    check(request, true);
    const requestId = grant.binding.gateway.nextRequestId();
    if (!requestId) throw new AgentAccessError('BUSY', 'The document is busy with another operation. Read it again and retry with a new commandId.');
    const outcome = await grant.binding.gateway.submit({ requestId, expectedRevision: input.expectedRevision, action: { kind: 'dispatch', command } });
    if (outcome.status === 'outcome-unknown') throw new AgentAccessError('OUTCOME_UNKNOWN', 'The mutation outcome is not confirmed.');
    if (outcome.status === 'rejected') {
      const code = outcome.code === 'TRANSITION_PENDING' ? 'BUSY' : ['ACCESS_DENIED', 'ACCESS_REVOKED', 'SESSION_CHANGED', 'DOCUMENT_MISMATCH', 'REVISION_CONFLICT', 'REQUEST_TOO_LARGE', 'BUSY', 'REQUEST_TIMEOUT', 'REQUEST_ID_REUSED'].includes(outcome.code) ? outcome.code as import('./types').AgentAccessErrorCode : 'VALIDATION_FAILED';
      // The authority reports only a code. For a validation failure the domain is asked again, without committing, so the
      // agent learns which field is wrong instead of guessing (#176).
      const issues = code === 'VALIDATION_FAILED' ? explainCommandRejection(grant.binding.source.getSnapshot().document, command) : [];
      const message = code === 'REVISION_CONFLICT' ? 'The document changed since the revision you read. Read it again and apply the change to the current revision with a new commandId.' : code === 'BUSY' ? 'The document is busy with another operation. Read it again and retry with a new commandId.' : issues.length ? summarizeIssues(issues) : `Change was rejected by the shared document authority (${outcome.code}).`;
      throw new AgentAccessError(code, message, { currentRevision: outcome.currentRevision, ...(issues.length ? { issues } : {}) });
    }
    check(request, true);
    return { documentId: document.id, commandId: input.commandId, previousRevision: input.expectedRevision, revision: outcome.revision, changed: outcome.status === 'committed', saved: false, persistence: 'unsaved-open-document', deduplicated: false, elementCount: grant.binding.source.getSnapshot().document.elements.length, ...('code' in input ? { diagnostics } : {}) };
  }
  async function handleRequest(rawRequest: AgentRendererRequest): Promise<AgentRendererResponse> {
    const request = structuredClone(rawRequest);
    const base = { requestId: request.requestId, operation: request.operation, documentId: session.documentId, sessionEpoch: session.sessionEpoch };
    try {
      const write = AGENT_WRITE_OPERATIONS.has(request.operation);
      const grant = check(request, write);
      let result: AgentOperationOutput;
      if (write) {
        const payload = parseOperationInput(request.operation, request.payload);
        if (!('commandId' in payload) || payload.documentId !== session.documentId || request.commandId !== payload.commandId || request.expectedRevision !== payload.expectedRevision) throw new AgentAccessError('VALIDATION_FAILED', 'Invalid mutation envelope.');
        const canonical = canonicalizeMutationRequest({ operation: request.operation, documentId: payload.documentId, expectedRevision: payload.expectedRevision, canonicalPayload: payload });
        const previous = grant.journal.get(payload.commandId);
        if (previous) {
          if (previous.canonical !== undefined ? previous.canonical !== canonical : previous.fingerprint !== await digest(canonical)) throw new AgentAccessError('REQUEST_ID_REUSED', 'This commandId was already used for different arguments (a rejected call uses up its ID too). Send the corrected change with a new commandId.');
          result = { ...await previous.result, deduplicated: true };
        } else {
          if (grant.journal.size >= L.MAX_JOURNAL_ENTRIES_PER_GRANT) throw new AgentAccessError('JOURNAL_FULL', 'This document session has reached its command history limit. Ask the user to save, close and reopen the local document, then read it again before continuing.');
          const entry: Entry = { canonical, result: Promise.resolve().then(async () => {
            entry.fingerprint = await digest(canonical); entry.canonical = undefined;
            return execute(request, grant);
          }) };
          grant.journal.set(payload.commandId, entry);
          result = await entry.result;
        }
      } else result = await execute(request, grant);
      check(request, write);
      return { ...base, ok: true, revision: result.revision, result };
    } catch (error) {
      const mapped = error instanceof SessionAccessError ? new AgentAccessError(error.code === 'ACCESS_REVOKED' || error.code === 'SESSION_CHANGED' ? error.code : 'ACCESS_DENIED', 'Document authority is unavailable.') : error;
      return { ...base, ok: false, error: mapDomainErrorToPayload(mapped) };
    }
  }
  return { handleControl, handleRequest, revokeLocal, dispose: () => { closed = true; for (const id of grants.keys()) revokeLocal(id); } };
}
