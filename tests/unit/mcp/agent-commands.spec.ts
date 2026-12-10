import { describe, expect, it } from 'vitest';
import { applyCommand, createDocument, createElement, type DocumentCommand, type SketchElement } from '../../../src/domain';
import { explainCommandRejection, prepareAgentCommand, summarizeIssues } from '../../../src/agent-access/agent-commands';
import { builtInComponentSets } from '../../../src/catalog';

// #176: an agent that knows only the tool schema sends lean commands; they must become complete, valid elements.
const lean = (command: unknown) => command as DocumentCommand;
function base() {
  const document = createDocument('Agent');
  document.elements = [
    createElement('rectangle', { id: 'box:a', x: 100, y: 100, width: 160, height: 80 }),
    createElement('rectangle', { id: 'box:b', x: 420, y: 100, width: 160, height: 80 }),
    createElement('rectangle', { id: 'box:below', x: 100, y: 400, width: 160, height: 80 }),
  ];
  return document;
}
const added = (command: DocumentCommand) => (command as Extract<DocumentCommand, { type: 'add' }>).elements;

describe('prepareAgentCommand', () => {
  it('completes a lean shape with rotation, size and a centred default style, and leaves the page to the domain', () => {
    const document = createDocument('Agent');
    const { command, issues } = prepareAgentCommand(lean({ type: 'add', elements: [{ id: 'box:api', kind: 'rectangle', x: 40, y: 60, text: 'API' }] }), document);
    expect(issues).toEqual([]);
    const [element] = added(command);
    expect(element).toMatchObject({ id: 'box:api', kind: 'rectangle', x: 40, y: 60, width: 120, height: 80, rotation: 0, text: 'API', style: { textAlign: 'center', strokeDash: 'solid', opacity: 1 } });
    expect(element).not.toHaveProperty('pageId');
    // The completed command is what the domain accepts as it is.
    expect(applyCommand(document, command).elements).toHaveLength(1);
  });

  it('keeps every style key the agent chose and only fills the rest', () => {
    const { command } = prepareAgentCommand(lean({ type: 'add', elements: [
      { id: 'box:x', kind: 'rectangle', x: 0, y: 0, style: { fill: '#fee2e2', textAlign: 'left' } },
      { id: 'note:x', kind: 'sticky-note', x: 0, y: 200, text: 'Hinweis' },
    ] }), createDocument('Agent'));
    expect(added(command)[0]!.style).toMatchObject({ fill: '#fee2e2', textAlign: 'left', strokeWidth: 2 });
    // Kinds with their own look keep it; only plain shapes get centred captions.
    expect(added(command)[1]!.style.textAlign).toBe('left');
  });

  it('routes a connector that only names its two ends, on the sides that face each other', () => {
    const document = base();
    const { command, issues } = prepareAgentCommand(lean({ type: 'add', elements: [
      { id: 'link:ab', kind: 'connector', from: { elementId: 'box:a' }, to: { elementId: 'box:b' } },
      { id: 'link:down', kind: 'connector', from: { elementId: 'box:a' }, to: { elementId: 'box:below' }, connectorRouting: 'straight', endMarker: 'solid-arrow' },
    ] }), document);
    expect(issues).toEqual([]);
    const [across, down] = added(command) as [SketchElement, SketchElement];
    // Right side of A (x 260) to left side of B (x 420), both at mid height (y 140).
    expect(across).toMatchObject({ x: 260, y: 140, width: 160, height: 0, points: [{ x: 0, y: 0 }, { x: 160, y: 0 }], from: { elementId: 'box:a', anchor: { x: 1, y: 0.5 } }, to: { elementId: 'box:b', anchor: { x: 0, y: 0.5 } }, connectorRouting: 'elbowed', endMarker: 'line-arrow' });
    // Bottom of A (y 180) to top of the box below (y 400); what the agent specified stays.
    expect(down).toMatchObject({ x: 180, y: 180, width: 0, height: 220, points: [{ x: 0, y: 0 }, { x: 0, y: 220 }], from: { anchor: { x: 0.5, y: 1 } }, to: { anchor: { x: 0.5, y: 0 } }, connectorRouting: 'straight', endMarker: 'solid-arrow' });
    expect(applyCommand(document, command).elements).toHaveLength(5);
  });

  it('connects elements created in the same command, in a batch and regardless of their order', () => {
    const document = createDocument('Agent');
    const { command, issues } = prepareAgentCommand(lean({ type: 'batch', commands: [
      { type: 'add', elements: [
        { id: 'link:1', kind: 'connector', from: { elementId: 'n:1' }, to: { elementId: 'n:2' } },
        { id: 'n:1', kind: 'ellipse', x: 0, y: 0, width: 100, height: 100, text: 'Start' },
        { id: 'n:2', kind: 'diamond', x: 300, y: 0, width: 100, height: 100, text: 'Prüfung' },
      ] },
      { type: 'add', elements: [{ id: 'n:3', kind: 'rectangle', x: 600, y: 10 }, { id: 'link:2', kind: 'connector', from: { elementId: 'n:2' }, to: { elementId: 'n:3' } }] },
      { type: 'rename', title: 'Ablauf' },
    ] }), document);
    expect(issues).toEqual([]);
    const result = applyCommand(document, command);
    expect(result.title).toBe('Ablauf');
    expect(result.elements.map(element => element.id)).toEqual(['link:1', 'n:1', 'n:2', 'n:3', 'link:2']);
    expect(result.elements[0]).toMatchObject({ x: 100, y: 50, width: 200, from: { elementId: 'n:1' }, to: { elementId: 'n:2' } });
  });

  it('honours anchors, rotation and an explicit route', () => {
    const document = base();
    document.elements[1] = { ...document.elements[1]!, rotation: 90 };
    const { command } = prepareAgentCommand(lean({ type: 'add', elements: [
      { id: 'link:anchored', kind: 'connector', from: { elementId: 'box:a', anchor: { x: 0.5, y: 0 } }, to: { elementId: 'box:b', anchor: { x: 0.5, y: 0 } } },
      { id: 'link:manual', kind: 'connector', x: 5, y: 6, width: 10, height: 0, points: [{ x: 0, y: 0 }, { x: 10, y: 0 }], from: { elementId: 'box:a', anchor: { x: 1, y: 0.5 } } },
    ] }), document);
    const [anchored, manual] = added(command) as [SketchElement, SketchElement];
    // Top centre of A is (180,100); the top centre of B, rotated by 90° about (500,140), lies at (540,140).
    expect(anchored.x).toBeCloseTo(180); expect(anchored.y).toBeCloseTo(100);
    expect(anchored.width).toBeCloseTo(360); expect(anchored.height).toBeCloseTo(40);
    expect(manual).toMatchObject({ x: 5, y: 6, width: 10, points: [{ x: 0, y: 0 }, { x: 10, y: 0 }] });
    expect(manual.connectorRouting).toBe('straight');
  });

  it.each([
    ['points with the wrong type', { points: 'invalid' }, 'points'],
    ['a route with only one point', { points: [{ x: 4, y: 5 }] }, 'points'],
    ['an explicit invalid anchor', { from: { elementId: 'box:a', anchor: 'invalid' } }, 'from.anchor'],
    ['an explicit null anchor', { to: { elementId: 'box:b', anchor: null } }, 'to.anchor'],
    ['an explicit null routing', { connectorRouting: null }, 'connectorRouting'],
  ])('reports %s without silently repairing the command', (_name, fields, field) => {
    const document = base();
    const before = structuredClone(document);
    const original = lean({ type: 'add', elements: [{ id: 'link:invalid', kind: 'connector', from: { elementId: 'box:a' }, to: { elementId: 'box:b' }, ...fields }] });
    const { command, issues } = prepareAgentCommand(original, document);
    expect(command).toBe(original);
    expect(issues).toContainEqual(expect.objectContaining({ path: `elements[0].${field}` }));
    expect(document).toEqual(before);
  });

  it('the domain aligns a new connector with a target moved earlier in the same batch', () => {
    const document = base();
    const { command, issues } = prepareAgentCommand(lean({ type: 'batch', commands: [
      { type: 'update', changes: [{ id: 'box:a', patch: { x: 150, y: 150 } }] },
      { type: 'add', elements: [{ id: 'link:moved', kind: 'connector', from: { elementId: 'box:a' }, to: { elementId: 'box:b' } }] },
    ] }), document);
    expect(issues).toEqual([]);
    const result = applyCommand(document, command);
    const link = result.elements.find(element => element.id === 'link:moved')!;
    expect(link.x + link.points![0]!.x).toBe(310);
    expect(link.y + link.points![0]!.y).toBe(190);
    expect(link.x + link.points!.at(-1)!.x).toBe(420);
    expect(link.y + link.points!.at(-1)!.y).toBe(140);
    expect(document.elements[0]).toMatchObject({ x: 100, y: 100 });
  });

  it('chooses facing anchors after a target crosses the other shape in a batch', () => {
    const { command, issues } = prepareAgentCommand(lean({ type: 'batch', commands: [
      { type: 'update', changes: [{ id: 'box:a', patch: { x: 700 } }] },
      { type: 'add', elements: [{ id: 'link:crossed', kind: 'connector', from: { elementId: 'box:a' }, to: { elementId: 'box:b' } }] },
    ] }), base());
    expect(issues).toEqual([]);
    const link = applyCommand(base(), command).elements.find(element => element.id === 'link:crossed')!;
    expect(link.from?.anchor).toEqual({ x: 0, y: 0.5 });
    expect(link.to?.anchor).toEqual({ x: 1, y: 0.5 });
  });

  it('reports what it cannot complete with the path of the element, and then changes nothing', () => {
    const original = lean({ type: 'add', elements: [
      { kind: 'rectangle', x: 0, y: 0 },
      { id: 'web:1', kind: 'web-embed', x: 0, y: 0 },
      { id: 'img:1', kind: 'image', x: 0, y: 0 },
      { id: 'box:typo', kind: 'rectangle', x: 0, y: 0, colour: 'red', style: { background: 'red' } },
      { id: 'box:kind', kind: 'square', x: 0, y: 0 },
    ] });
    const { command, issues } = prepareAgentCommand(original, createDocument('Agent'));
    expect(command).toBe(original);
    expect(issues.map(issue => [issue.path, issue.code])).toEqual([
      ['elements[0].id', 'MISSING_ID'], ['elements[1].embedUrl', 'MISSING_EMBED_URL'], ['elements[2].assetId', 'MISSING_ASSET'],
      ['elements[3].colour', 'UNKNOWN_FIELD'], ['elements[3].style.background', 'UNKNOWN_FIELD'], ['elements[4].kind', 'INVALID_ELEMENT_KIND'],
    ]);
    expect(summarizeIssues(issues)).toBe('Command rejected: elements[0].id: Every added element needs an "id" you choose, for example "box:api". (+5 more in "issues")');
  });

  it('passes other commands, unknown references and non-objects through for the domain to judge', () => {
    const document = base();
    const update = lean({ type: 'update', changes: [{ id: 'box:a', patch: { text: 'A' } }] });
    expect(prepareAgentCommand(update, document)).toEqual({ command: update, issues: [] });
    // A connector to something that does not exist is named as such, not as a missing route.
    const dangling = prepareAgentCommand(lean({ type: 'add', elements: [{ id: 'link:x', kind: 'connector', from: { elementId: 'nope' }, to: { elementId: 'box:b' } }] }), document);
    expect(dangling.issues).toEqual([{ path: 'elements[0].from.elementId', code: 'UNKNOWN_CONNECTOR_TARGET', message: 'Cannot attach to "nope": no such shape in the document or in this command.' }]);
    // An unbound connector with its own geometry needs no targets.
    expect(prepareAgentCommand(lean({ type: 'add', elements: [{ id: 'line:free', kind: 'connector', x: 0, y: 0, width: 100, height: 0 }] }), document).issues).toEqual([]);
    for (const odd of ['rename', null, 7, { type: 'add', elements: 'none' }, { type: 'add', elements: [null, 'x'] }]) expect(prepareAgentCommand(lean(odd), document).issues).toEqual([]);
  });
});

describe('explainCommandRejection', () => {
  it('names the field the domain refuses and stays silent for a valid command', () => {
    const document = base();
    expect(explainCommandRejection(document, lean({ type: 'rename', title: 'Neu' }))).toEqual([]);
    const unknown = explainCommandRejection(document, lean({ type: 'update', changes: [{ id: 'nope', patch: { text: 'x' } }] }));
    expect(unknown[0]).toMatchObject({ path: expect.stringContaining('changes[0]') });
    expect(unknown[0]!.message).toContain('nope');
    const type = explainCommandRejection(document, lean({ type: 'create_box' }));
    expect(type.length).toBeGreaterThan(0);
    expect(summarizeIssues(type)).toMatch(/^Command rejected: /);
    expect(summarizeIssues([])).toBe('Change was rejected by the shared document authority.');
    // At most twenty issues travel to the agent.
    const many = explainCommandRejection(document, lean({ type: 'delete', ids: Array.from({ length: 60 }, (_, index) => `missing:${index}`) }));
    expect(many).toHaveLength(20);
  });
});

// #325: an agent names a component by its type; the set the app ships comes into the document in the same step.
describe('prepareAgentCommand with the component sets of the app', () => {
  const sets = builtInComponentSets;
  const commandsOf = (command: DocumentCommand) => (command as Extract<DocumentCommand, { type: 'batch' }>).commands;

  it('completes a component from its definition and brings the shipped set along once', () => {
    const document = createDocument('Agent');
    const { command, issues } = prepareAgentCommand(lean({ type: 'add', elements: [
      { id: 'fn:resize', kind: 'component', componentType: 'aws.compute.lambda', x: 100, y: 100 },
      { id: 'fn:notify', kind: 'component', componentType: 'aws.compute.lambda', x: 400, y: 100, text: 'Notify', width: 96, height: 96, style: { fill: '#ffffff' } },
      { id: 'link:fn', kind: 'connector', from: { elementId: 'fn:resize' }, to: { elementId: 'fn:notify' } },
    ] }), document, sets);
    expect(issues).toEqual([]);
    const [setSets, add] = commandsOf(command);
    expect((setSets as Extract<DocumentCommand, { type: 'set-component-sets' }>).sets.map((set) => set.id)).toEqual(['sketchdraw.aws']);
    const [first, second] = added(add!);
    expect(first).toMatchObject({ componentType: 'aws.compute.lambda', width: 168, height: 168, text: 'AWS Lambda', label: 'AWS Lambda', documentationUrl: 'https://docs.aws.amazon.com/lambda/', style: { stroke: '#b45309', fill: '#fffbeb' }, metadata: { provenance: 'official-architecture-icon' } });
    // What the agent chose stays; the definition only fills the rest.
    expect(second).toMatchObject({ text: 'Notify', width: 96, height: 96, style: { stroke: '#b45309', fill: '#ffffff' } });
    expect(second).not.toHaveProperty('label');
    const next = applyCommand(document, command);
    expect(next.componentSets.map((set) => set.id)).toEqual(['sketchdraw.aws']);
    expect(next.elements.map((element) => element.id)).toEqual(['fn:resize', 'fn:notify', 'link:fn']);

    // The set is in the document now: the next component of it is a plain add, and the other sets stay.
    const again = prepareAgentCommand(lean({ type: 'batch', commands: [
      { type: 'add', elements: [{ id: 'bucket', kind: 'component', componentType: 'aws.storage.object', x: 0, y: 400 }] },
      { type: 'add', elements: [{ id: 'user', kind: 'component', componentType: 'generic.user', x: 300, y: 400 }] },
    ] }), next, sets);
    expect(again.issues).toEqual([]);
    const batch = commandsOf(again.command);
    // A batch takes the sets as its first step instead of being wrapped, so its depth stays.
    expect(batch).toHaveLength(3);
    expect((batch[0] as Extract<DocumentCommand, { type: 'set-component-sets' }>).sets.map((set) => set.id)).toEqual(['sketchdraw.aws', 'sketchdraw.generic']);
    expect(applyCommand(next, again.command).elements).toHaveLength(5);
  });

  it('brings the set along when an update changes a component to a shipped type', () => {
    const document = applyCommand(createDocument('Agent'), prepareAgentCommand(lean({ type: 'add', elements: [{ id: 'store', kind: 'component', componentType: 'generic.database', x: 0, y: 0 }] }), createDocument('Agent'), sets).command);
    const { command, issues } = prepareAgentCommand(lean({ type: 'update', changes: [{ id: 'store', patch: { componentType: 'gcp.database.sql' } }] }), document, sets);
    expect(issues).toEqual([]);
    expect(applyCommand(document, command).componentSets.map((set) => set.id)).toEqual(['sketchdraw.generic', 'sketchdraw.gcp']);
  });

  it('names similar types for one that does not exist, and a missing type', () => {
    const { command, issues } = prepareAgentCommand(lean({ type: 'add', elements: [
      { id: 'a', kind: 'component', componentType: 'aws.lambda', x: 0, y: 0 },
      { id: 'b', kind: 'component', x: 0, y: 200 },
    ] }), createDocument('Agent'), sets);
    expect(issues.map((issue) => [issue.path, issue.code])).toEqual([['elements[0].componentType', 'UNKNOWN_COMPONENT_TYPE'], ['elements[1].componentType', 'MISSING_COMPONENT_TYPE']]);
    expect(issues[0]!.message).toContain('"aws.compute.lambda" (AWS Lambda)');
    // Nothing is completed when something is wrong.
    expect(command).toEqual({ type: 'add', elements: [{ id: 'a', kind: 'component', componentType: 'aws.lambda', x: 0, y: 0 }, { id: 'b', kind: 'component', x: 0, y: 200 }] });
  });

  it('gives a text without a size a box that holds its caption, and keeps a size the agent chose', () => {
    const { command, issues } = prepareAgentCommand(lean({ type: 'add', elements: [
      { id: 'title', kind: 'text', x: 0, y: 0, text: 'Checkout service, production', style: { fontSize: 28 } },
      { id: 'short', kind: 'text', x: 0, y: 100, text: 'EDGE' },
      { id: 'lines', kind: 'text', x: 0, y: 200, text: 'first line\nsecond line\nthird line' },
      { id: 'long', kind: 'text', x: 0, y: 300, text: 'word '.repeat(60).trim() },
      { id: 'narrow', kind: 'text', x: 0, y: 500, width: 100, text: 'a caption that wraps in a narrow box' },
      { id: 'fixed', kind: 'text', x: 0, y: 700, width: 80, height: 20, text: 'a caption in a box the agent chose' },
    ] }), createDocument('Agent'), sets);
    expect(issues).toEqual([]);
    const [title, short, lines, long, narrow, fixed] = added(command);
    // 28 characters at 28 px need more than the default 160; one line of 28 px needs more than 32.
    expect(title).toMatchObject({ width: 488, height: 35 });
    expect(short).toMatchObject({ width: 160, height: 32 });
    expect(lines).toMatchObject({ width: 160, height: 60 });
    // A very long caption wraps at the limit and gets the height of its lines.
    expect(long!.width).toBe(960);
    expect(long!.height).toBe(3 * 20);
    expect(narrow).toMatchObject({ width: 100, height: 80 });
    expect(fixed).toMatchObject({ width: 80, height: 20 });
  });

  it('adds nothing on behalf of a command that sets the component sets itself', () => {
    const own = { id: 'custom.team.icons', name: 'Team', version: '1.0.0', components: [{ type: 'custom.team.gateway', name: 'Gateway', provider: 'custom', category: 'Network', defaultWidth: 140, defaultHeight: 90, style: { stroke: '#0f766e' } }] };
    const { command, issues } = prepareAgentCommand(lean({ type: 'batch', commands: [
      { type: 'set-component-sets', sets: [own] },
      { type: 'add', elements: [{ id: 'gw', kind: 'component', componentType: 'custom.team.gateway', x: 0, y: 0, width: 140, height: 90, text: 'Gateway' }] },
    ] }), createDocument('Agent'), sets);
    expect(issues).toEqual([]);
    expect(commandsOf(command)).toHaveLength(2);
    expect(applyCommand(createDocument('Agent'), command).componentSets.map((set) => set.id)).toEqual(['custom.team.icons']);
  });
});
