import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyCommand, createController, createDocument, type ComponentSet, type DocumentCommand, type SketchDocument } from '../../../src/domain';
import { createDocumentAuthority } from '../../../src/session';
import { createRendererAgentHandler, type RendererAgentOptions } from '../../../src/agent-access/renderer-handler';
import { prepareAgentCommand, unknownComponentTypes } from '../../../src/agent-access/agent-commands';
import { searchLibrary } from '../../../src/agent-access/library-search';
import { AGENT_ACCESS_LIMITS, AGENT_READ_OPERATIONS, AGENT_WRITE_OPERATIONS, type AgentAccessErrorPayload, type AgentOperationName, type AgentRendererRequest, type RenderPageOutput, type SearchLibraryOutput } from '../../../src/agent-access/types';
import { mcpOperationSchemas, operations } from '../../../src/agent-access/schema';
import { builtInComponentSets } from '../../../src/catalog';
import { toOfficialComponentSets } from '../../../src/catalog/official-sets';
import { prepareExport } from '../../../src/interop/export';
import { TOOL_DESCRIPTIONS } from '../../../src/mcp/guide';
import { toolSuccess } from '../../../src/mcp/tooling';

// #330: an agent finds a symbol in the libraries of the app, adds it by its type, and looks at the page it drew.
const cleanup: (() => void)[] = [];
afterEach(() => { for (const dispose of cleanup.splice(0)) dispose(); });

const icon = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" fill="#ED7100"/></svg>';
/** A library as the app loads it on demand: one set per category, types that the shipped starter sets do not have. */
const onDemand: ComponentSet[] = toOfficialComponentSets({ provider: 'aws', package: 'test', retrieved: '2026-12-10', sets: [
  { id: 'sketchdraw.aws.networking', name: 'AWS Networking', version: '1', category: 'Networking', components: [
    { type: 'aws.networking.elastic-load-balancing', name: 'Elastic Load Balancing', aliases: ['ELB', 'Load Balancer'], iconSvg: icon },
    { type: 'aws.networking.amazon-route-53', name: 'Amazon Route 53', aliases: ['DNS'], iconSvg: icon },
  ] },
  { id: 'sketchdraw.aws.compute', name: 'AWS Compute', version: '1', category: 'Compute', components: [
    { type: 'aws.compute.aws-lambda', name: 'AWS Lambda', aliases: ['Function'], iconSvg: icon },
    { type: 'aws.compute.service-amazon-elastic-container-service', name: 'Service · Amazon Elastic Container Service', iconSvg: icon },
  ] },
] });

function fixture(options: RendererAgentOptions = {}, start: SketchDocument = { ...createDocument('Library'), id: 'doc:library' }) {
  const controller = createController(start);
  const authority = createDocumentAuthority({ controller });
  const session = { documentId: start.id, sessionEpoch: 1, webContentsGeneration: 2 };
  const handler = createRendererAgentHandler(authority, session, options);
  cleanup.push(handler.dispose);
  const grant = { grantId: 'grant:library', actorId: 'agent:grant:library', grantGeneration: 1, documentId: start.id, sessionEpoch: 1, permission: 'write' as const, active: false, revoked: false, createdAt: 1 };
  expect(handler.handleControl({ type: 'install-grant', controlId: 'install', ...session, grant }).ok).toBe(true);
  let count = 0;
  const call = async (operation: AgentOperationName, payload: Record<string, unknown>) => {
    const requestId = `request-${++count}`;
    const write = 'commandId' in payload ? { commandId: payload.commandId as string, expectedRevision: payload.expectedRevision as number } : {};
    const request = { ...session, requestId, operation, grantId: grant.grantId, actorId: grant.actorId, grantGeneration: grant.grantGeneration, permission: 'write', ...write, payload: { documentId: start.id, ...payload } } as AgentRendererRequest;
    // One shape for both outcomes, so that a test reads `result` or `error` without narrowing first.
    return await handler.handleRequest(request) as { ok: boolean; result?: unknown; error?: AgentAccessErrorPayload };
  };
  return { controller, call };
}

describe('sketchdraw_search_library', () => {
  it('is a registered read tool with a schema and a description', () => {
    for (const operation of ['sketchdraw_search_library', 'sketchdraw_render_page'] as const) {
      expect(operations).toContain(operation);
      expect(AGENT_READ_OPERATIONS.has(operation)).toBe(true);
      expect(AGENT_WRITE_OPERATIONS.has(operation)).toBe(false);
      expect(TOOL_DESCRIPTIONS[operation]).toContain('Changes nothing');
    }
    const schema = mcpOperationSchemas.sketchdraw_search_library;
    expect(schema.safeParse({ query: 'lambda' }).success).toBe(true);
    expect(schema.safeParse({ query: 'lambda', provider: 'aws', limit: 5 }).success).toBe(true);
    for (const bad of [{}, { query: 'x', provider: 'oracle' }, { query: 'x', limit: 0 }, { query: 'x', limit: AGENT_ACCESS_LIMITS.MAX_LIBRARY_LIMIT + 1 }, { query: 'x', path: '/tmp' }]) expect(schema.safeParse(bad).success).toBe(false);
  });

  it('matches every word against type, name, provider, category and aliases, best match first, without the icons', () => {
    const sources = [...builtInComponentSets, ...onDemand].map((set) => ({ set, inDocument: false }));
    const lambda = searchLibrary(sources, 'lambda', undefined, 10);
    // A name that holds the word comes before a symbol that only has it as an alias.
    expect(lambda.matches.map((match) => match.type)).toEqual(['aws.compute.lambda', 'aws.compute.aws-lambda', 'generic.isometric.function']);
    expect(lambda.matches[0]).toEqual({ type: 'aws.compute.lambda', name: 'AWS Lambda', provider: 'aws', category: 'Compute', setId: 'sketchdraw.aws', setName: 'AWS Architecture (Official Starter)', inDocument: false });
    expect(JSON.stringify(lambda)).not.toContain('<svg');
    // An alias and several words in any order; separators of type names are no words.
    expect(searchLibrary(sources, 'balancer load', undefined, 10).matches.map((match) => match.type)).toContain('aws.networking.elastic-load-balancing');
    expect(searchLibrary(sources, 'route-53', undefined, 10).matches.map((match) => match.type)).toEqual(['aws.networking.amazon-route-53']);
    expect(searchLibrary(sources, 'lambda kubernetes', undefined, 10).totalMatches).toBe(0);
    // An abbreviation finds the name it is made of, though no alias lists it; two letters are no abbreviation.
    expect(searchLibrary(sources, 'ECS', 'aws', 10).matches.map((match) => match.type)).toEqual(['aws.compute.service-amazon-elastic-container-service']);
    expect(searchLibrary(sources, 'elb', undefined, 10).matches.map((match) => match.type)).toEqual(['aws.networking.elastic-load-balancing']);
    expect(searchLibrary(sources, 'ec', 'aws', 10).matches.map((match) => match.type)).not.toContain('aws.compute.service-amazon-elastic-container-service');
    // The provider narrows the search, the limit cuts the list but not the count.
    const databases = searchLibrary(sources, 'database', undefined, 2);
    expect(databases.matches).toHaveLength(2);
    expect(databases.totalMatches).toBeGreaterThan(2);
    expect(searchLibrary(sources, 'database', 'gcp', 50).matches.every((match) => match.provider === 'gcp')).toBe(true);
    expect(searchLibrary(sources, '', 'kubernetes', 50).totalMatches).toBe(8);
  });

  it('answers through the handler with the sets of the document, the shipped sets and the libraries loaded on demand', async () => {
    const loadLibraries = vi.fn(async () => onDemand);
    const { call, controller } = fixture({ componentSets: builtInComponentSets, loadLibraries });
    const found = await call('sketchdraw_search_library', { query: 'load balancer' });
    expect(found.ok).toBe(true);
    const result = found.result as SearchLibraryOutput;
    // The name that starts with the words first; the two that only have them as an alias follow in the order of their sets.
    expect(result.matches.map((match) => [match.type, match.inDocument])).toEqual([['generic.isometric.load-balancer', false], ['kubernetes.network.service', false], ['aws.networking.elastic-load-balancing', false]]);
    expect(result).toMatchObject({ documentId: 'doc:library', revision: 0, query: 'load balancer', totalMatches: 3, truncated: false });
    expect(controller.getSnapshot().revision).toBe(0);

    // A library that cannot be loaded leaves the search with what is at hand.
    const broken = fixture({ componentSets: builtInComponentSets, loadLibraries: async () => { throw new Error('offline'); } });
    expect(((await broken.call('sketchdraw_search_library', { query: 'load balancer' })).result as SearchLibraryOutput).totalMatches).toBe(2);
    const limited = (await call('sketchdraw_search_library', { query: '', limit: 3 })).result as SearchLibraryOutput;
    expect(limited).toMatchObject({ truncated: true });
    expect(limited.matches).toHaveLength(3);
  });

  it('adds a type of a library loaded on demand by its type alone and loads that library only then', async () => {
    const loadLibraries = vi.fn(async () => onDemand);
    const { call, controller } = fixture({ componentSets: builtInComponentSets, loadLibraries });
    // A shape and a shipped type need no further library.
    const plain = await call('sketchdraw_apply_commands', { expectedRevision: 0, commandId: 'plain', command: { type: 'add', elements: [{ id: 'box', kind: 'rectangle', x: 0, y: 0 }, { id: 'fn', kind: 'component', componentType: 'aws.compute.lambda', x: 300, y: 0 }] } });
    expect(plain.ok).toBe(true);
    expect(loadLibraries).not.toHaveBeenCalled();

    const added = await call('sketchdraw_apply_commands', { expectedRevision: 1, commandId: 'elb', command: { type: 'add', elements: [{ id: 'lb', kind: 'component', componentType: 'aws.networking.elastic-load-balancing', x: 0, y: 300, text: 'Public LB' }] } });
    expect(added.ok).toBe(true);
    expect(loadLibraries).toHaveBeenCalledTimes(1);
    const document = controller.getSnapshot().document;
    // Only the set of that one category came into the document.
    expect(document.componentSets.map((set) => set.id)).toEqual(['sketchdraw.aws', 'sketchdraw.aws.networking']);
    expect(document.elements.find((element) => element.id === 'lb')).toMatchObject({ kind: 'component', componentType: 'aws.networking.elastic-load-balancing', text: 'Public LB', width: 168, height: 168 });
    // The set is in the document now: the search says so, and the next use loads nothing.
    const again = (await call('sketchdraw_search_library', { query: 'route 53' })).result as SearchLibraryOutput;
    expect(again.matches).toEqual([expect.objectContaining({ type: 'aws.networking.amazon-route-53', inDocument: true })]);

    // A type no library has is still refused with the types that resemble it.
    const unknown = await call('sketchdraw_apply_commands', { expectedRevision: 2, commandId: 'unknown', command: { type: 'add', elements: [{ id: 'x', kind: 'component', componentType: 'aws.networking.route53', x: 0, y: 0 }] } });
    expect(unknown.ok).toBe(false);
    expect(unknown.error).toMatchObject({ code: 'VALIDATION_FAILED' });
    expect(unknown.error!.message).toContain('"aws.networking.amazon-route-53" (Amazon Route 53)');
    expect(unknown.error!.message).toContain('sketchdraw_search_library');
  });

  it('names the types a command uses that nothing at hand knows', () => {
    const document = createDocument('Types');
    const command = { type: 'batch', commands: [
      { type: 'add', elements: [{ id: 'a', kind: 'component', componentType: 'aws.compute.lambda', x: 0, y: 0 }, { id: 'b', kind: 'component', componentType: 'aws.compute.aws-lambda', x: 0, y: 0 }, { id: 'c', kind: 'rectangle', x: 0, y: 0 }] },
      { type: 'update', changes: [{ id: 'a', patch: { componentType: 'aws.networking.amazon-route-53' } }] },
    ] } as unknown as DocumentCommand;
    expect(unknownComponentTypes(command, document, builtInComponentSets)).toEqual(['aws.compute.aws-lambda', 'aws.networking.amazon-route-53']);
    expect(unknownComponentTypes(command, document, [...builtInComponentSets, ...onDemand])).toEqual([]);
    // A command that sets the component sets itself is left alone.
    expect(unknownComponentTypes({ type: 'batch', commands: [{ type: 'set-component-sets', sets: [] }, command] }, document, builtInComponentSets)).toEqual([]);
  });
});

describe('sketchdraw_render_page', () => {
  const svg = (document: SketchDocument, pageId: string) => prepareExport(document, 'svg', { pageId, embedDocument: false }).contents;
  const drawn = (): SketchDocument => {
    let document: SketchDocument = { ...createDocument('Picture'), id: 'doc:library' };
    for (const command of [
      { type: 'add', elements: [{ id: 'api', kind: 'rectangle', x: 100, y: 100, width: 160, height: 80, text: 'API' }, { id: 'db', kind: 'component', componentType: 'generic.database', x: 420, y: 100 }, { id: 'link', kind: 'connector', from: { elementId: 'api' }, to: { elementId: 'db' }, text: 'SQL' }] },
      { type: 'add-page', page: { id: 'page:empty', name: 'Empty' } },
    ]) document = applyCommand(document, prepareAgentCommand(command as unknown as DocumentCommand, document, builtInComponentSets).command);
    return document;
  };

  it('accepts a page, a format and a size within its limits', () => {
    const schema = mcpOperationSchemas.sketchdraw_render_page;
    expect(schema.safeParse({}).success).toBe(true);
    expect(schema.safeParse({ pageId: 'page:1', format: 'svg', maxSize: 800 }).success).toBe(true);
    for (const bad of [{ format: 'jpeg' }, { maxSize: AGENT_ACCESS_LIMITS.MIN_PREVIEW_SIZE - 1 }, { maxSize: AGENT_ACCESS_LIMITS.MAX_PREVIEW_SIZE + 1 }, { pageId: '../x y' }, { path: '/tmp/out.png' }]) expect(schema.safeParse(bad).success).toBe(false);
  });

  it('draws the first page as SVG with the export of the app and changes nothing', async () => {
    const { call, controller } = fixture({ preview: { svg } }, drawn());
    const answer = await call('sketchdraw_render_page', { format: 'svg' });
    expect(answer.ok).toBe(true);
    const result = answer.result as RenderPageOutput;
    expect(result).toMatchObject({ documentId: 'doc:library', revision: 0, pageId: 'page:1', pageName: 'Seite 1', elementCount: 3, format: 'svg', mimeType: 'image/svg+xml' });
    expect(result.svg).toContain('<svg');
    expect(result.svg).toContain('API');
    expect(result.svg).toContain('SQL');
    // No copy of the document travels inside the picture.
    expect(result.svg).not.toContain('sketchdraw:document');
    expect(result.width).toBeGreaterThan(400);
    expect(result.height).toBeGreaterThan(80);
    expect(result).not.toHaveProperty('note');
    expect(controller.getSnapshot().revision).toBe(0);
    // An empty page is a page as well.
    expect((await call('sketchdraw_render_page', { pageId: 'page:empty', format: 'svg' })).result).toMatchObject({ pageId: 'page:empty', pageName: 'Empty', elementCount: 0, format: 'svg' });
  });

  it('hands a PNG over where the app can draw one, and the SVG where it cannot', async () => {
    const png = vi.fn(async (_svg: string, maxSize: number) => ({ data: 'iVBORw0KGgo=', width: maxSize, height: Math.round(maxSize / 2) }));
    const { call } = fixture({ preview: { svg, png } }, drawn());
    expect((await call('sketchdraw_render_page', {})).result).toMatchObject({ format: 'png', mimeType: 'image/png', width: AGENT_ACCESS_LIMITS.DEFAULT_PREVIEW_SIZE, height: 800, data: 'iVBORw0KGgo=' });
    expect((await call('sketchdraw_render_page', { maxSize: 512 })).result).toMatchObject({ format: 'png', width: 512 });
    expect(png).toHaveBeenLastCalledWith(expect.stringContaining('<svg'), 512);
    // Asked for as SVG, nothing is rasterised.
    await call('sketchdraw_render_page', { format: 'svg' });
    expect(png).toHaveBeenCalledTimes(2);

    for (const failing of [undefined, async () => { throw new Error('no window'); }, async () => ({ data: 'A'.repeat(AGENT_ACCESS_LIMITS.MAX_PREVIEW_PNG_BASE64_BYTES + 1), width: 1, height: 1 })]) {
      const fallback = (await fixture({ preview: failing ? { svg, png: failing } : { svg } }, drawn()).call('sketchdraw_render_page', {})).result as RenderPageOutput;
      expect(fallback).toMatchObject({ format: 'svg', mimeType: 'image/svg+xml', note: 'A PNG could not be drawn here; this is the SVG of the page instead.' });
      expect(fallback.svg).toContain('<svg');
      expect(fallback).not.toHaveProperty('data');
    }
  });

  it('names the pages for a page that does not exist and refuses a picture that is too large', async () => {
    const { call } = fixture({ preview: { svg } }, drawn());
    const unknown = await call('sketchdraw_render_page', { pageId: 'page:deploy' });
    expect(unknown.ok).toBe(false);
    expect(unknown.error).toMatchObject({ code: 'VALIDATION_FAILED', issues: [{ path: 'pageId', code: 'UNKNOWN_PAGE_ID' }] });
    expect(unknown.error!.message).toContain('"page:1" (Seite 1), "page:empty" (Empty)');

    const huge = fixture({ preview: { svg: () => `<svg viewBox="0 0 10 10">${'x'.repeat(AGENT_ACCESS_LIMITS.MAX_PREVIEW_SVG_BYTES)}</svg>` } }, drawn());
    const refused = await huge.call('sketchdraw_render_page', {});
    expect(refused.error).toMatchObject({ code: 'REQUEST_TOO_LARGE' });
    expect(refused.error!.message).toContain('sketchdraw_find_elements');

    // Without the export of the app there is no picture; the document is untouched either way.
    expect((await fixture({}, drawn()).call('sketchdraw_render_page', {})).error).toMatchObject({ code: 'VALIDATION_FAILED' });
  });

  it('travels as an image block: the picture is not repeated as text', () => {
    const response = toolSuccess('sketchdraw_render_page', { documentId: 'doc:library', revision: 3, pageId: 'page:1', pageName: 'Seite 1', elementCount: 3, format: 'png', mimeType: 'image/png', width: 1600, height: 800, data: 'iVBORw0KGgo=' });
    expect(response.content[0].text).toContain('The picture of the page is the image of this result.');
    expect(response.content[0].text).not.toContain('iVBORw0KGgo=');
    expect(response.content[1]).toEqual({ type: 'image', data: 'iVBORw0KGgo=', mimeType: 'image/png' });
    expect(response.structuredContent).toEqual({ documentId: 'doc:library', revision: 3, pageId: 'page:1', pageName: 'Seite 1', elementCount: 3, format: 'png', mimeType: 'image/png', width: 1600, height: 800 });
    // The SVG is text and is delivered like every other read: as structured content and as the same JSON.
    const vector = toolSuccess('sketchdraw_render_page', { format: 'svg', svg: '<svg/>' });
    expect(vector.content).toEqual([{ type: 'text', text: '{"format":"svg","svg":"<svg/>"}' }]);
    expect(vector.structuredContent).toEqual({ format: 'svg', svg: '<svg/>' });
  });
});
