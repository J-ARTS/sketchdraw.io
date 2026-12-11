import { describe, expect, it } from 'vitest';
import {
  createDocument,
  createElement,
  validateDocument,
  type CommentThread,
  type SketchTask,
} from '../../../src/domain';
import { createController } from '../../../src/domain/controller';
import { areCommentThreadsEqual, areTasksEqual, cloneTask } from '../../../src/domain/geometry';
import { createCrdtController, createCrdtControllerFromUpdate } from '../../../src/crdt/controller';
import { importSvg, prepareSvgExport } from '../../../src/interop';
import { builtInComponentSets, searchCatalogComponents } from '../../../src/catalog';
import { resolveCatalogIcon } from '../../../src/catalog/icon';

describe('Core review fixes: Undo/Redo, SVG gradient scoping, CRDT repair, equality & caching', () => {
  it('reverts and reapplies connectorRouting, startMarker, and endMarker on undo/redo', () => {
    const base = createDocument('Connector Undo');
    const conn = createElement('connector', {
      id: 'conn-1',
      x: 10,
      y: 10,
      width: 100,
      height: 100,
      points: [{ x: 0, y: 0 }, { x: 100, y: 100 }],
      connectorRouting: 'straight',
      startMarker: 'none',
      endMarker: 'line-arrow',
    });
    const controller = createController({ ...base, elements: [conn] });

    controller.dispatch(
      {
        type: 'update',
        changes: [
          {
            id: 'conn-1',
            patch: {
              connectorRouting: 'elbowed',
              startMarker: 'circle',
              endMarker: 'diamond',
            },
          },
        ],
      },
      { actorId: 'user-1', expectedRevision: 0, source: 'human' },
    );

    const updated = controller.getSnapshot().document.elements[0]!;
    expect(updated.connectorRouting).toBe('elbowed');
    expect(updated.startMarker).toBe('circle');
    expect(updated.endMarker).toBe('diamond');

    const undone = controller.undo('user-1').document.elements[0]!;
    expect(undone.connectorRouting).toBe('straight');
    expect(undone.startMarker).toBe('none');
    expect(undone.endMarker).toBe('line-arrow');

    const redone = controller.redo('user-1').document.elements[0]!;
    expect(redone.connectorRouting).toBe('elbowed');
    expect(redone.startMarker).toBe('circle');
    expect(redone.endMarker).toBe('diamond');
  });

  it('scopes gradient IDs per element on SVG export so multiple identical Azure gradient icons re-import cleanly', () => {
    const doc = createDocument('Duplicate Gradients');
    const azureSet = builtInComponentSets.find((s) => s.components.some((c) => c.type === 'azure.compute.vm'))!;
    doc.componentSets = [azureSet];
    doc.elements = [
      createElement('component', { id: 'c1', x: 20, y: 20, width: 160, height: 120, componentType: 'azure.compute.vm', label: 'VM A' }),
      createElement('component', { id: 'c2', x: 240, y: 20, width: 160, height: 120, componentType: 'azure.compute.vm', label: 'VM B' }),
    ];

    const svg = prepareSvgExport(doc).contents;
    expect(svg).toContain('id="sd-0-i-f34d9569-2bd0-4002-8f16-3d01d8106cb5"');
    expect(svg).toContain('url(#sd-0-i-f34d9569-2bd0-4002-8f16-3d01d8106cb5)');
    expect(svg).toContain('id="sd-1-i-f34d9569-2bd0-4002-8f16-3d01d8106cb5"');
    expect(svg).toContain('url(#sd-1-i-f34d9569-2bd0-4002-8f16-3d01d8106cb5)');

    const imported = importSvg(svg);
    expect(imported.fidelity).toBe('own-roundtrip');
    expect(imported.document.elements).toHaveLength(2);
    expect(imported.document.elements.map((e) => e.label)).toEqual(['VM A', 'VM B']);
  });

  it('converges CRDT replicas deterministically when a component set is deleted concurrently with an element referencing it', () => {
    const base = createDocument('Concurrent Repair');
    base.componentSets = [
      {
        id: 'custom.set',
        name: 'Custom Set',
        version: '1.0.0',
        components: [
          {
            type: 'custom.node',
            name: 'Node',
            provider: 'generic',
            category: 'Test',
            defaultWidth: 120,
            defaultHeight: 80,
            style: {},
          },
        ],
      },
    ];
    const peerA = createCrdtController(base);
    const peerB = createCrdtControllerFromUpdate(peerA.encodeUpdate());

    // Peer A removes the componentSet
    peerA.dispatch(
      { type: 'set-component-sets', sets: [] },
      { actorId: 'a', expectedRevision: peerA.getSnapshot().revision, source: 'human' },
    );
    // Peer B concurrently adds a component referencing custom.node
    peerB.dispatch(
      {
        type: 'add',
        elements: [createElement('component', { id: 'comp-1', x: 10, y: 10, width: 120, height: 80, componentType: 'custom.node' })],
      },
      { actorId: 'b', expectedRevision: peerB.getSnapshot().revision, source: 'human' },
    );

    const updateFromA = peerA.encodeUpdate();
    const updateFromB = peerB.encodeUpdate();

    peerA.applyRemoteUpdate(updateFromB, { actorId: 'b', role: 'editor', source: 'peer' });
    peerB.applyRemoteUpdate(updateFromA, { actorId: 'a', role: 'owner', source: 'peer' });

    const docA = peerA.getSnapshot().document;
    const docB = peerB.getSnapshot().document;
    expect(docA.elements).toHaveLength(1);
    expect(docB.elements).toHaveLength(1);
    expect(docA.elements[0]!.kind).toBe('rectangle');
    expect(docB.elements[0]!.kind).toBe('rectangle');
    expect(docA.elements[0]!.componentType).toBeUndefined();
    expect(docB.elements[0]!.componentType).toBeUndefined();

    peerA.destroy();
    peerB.destroy();
  });

  it('deep-clones task.external and compares tasks and comment threads independent of property order', () => {
    const taskA: SketchTask = {
      id: 't1',
      title: 'Fix',
      description: 'Desc',
      status: 'todo',
      rank: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      external: {
        provider: 'jira',
        remoteId: '100',
        key: 'SK-1',
        url: 'https://example.atlassian.net/browse/SK-1',
        remoteStatus: 'To Do',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    };
    const cloned = cloneTask(taskA);
    cloned.external!.key = 'MUTATED';
    expect(taskA.external!.key).toBe('SK-1');

    const taskReordered: SketchTask = {
      updatedAt: '2026-01-01T00:00:00.000Z',
      createdAt: '2026-01-01T00:00:00.000Z',
      rank: 1,
      status: 'todo',
      description: 'Desc',
      title: 'Fix',
      id: 't1',
      external: {
        updatedAt: '2026-01-01T00:00:00.000Z',
        remoteStatus: 'To Do',
        url: 'https://example.atlassian.net/browse/SK-1',
        key: 'SK-1',
        remoteId: '100',
        provider: 'jira',
      },
    };
    expect(areTasksEqual([taskA], [taskReordered])).toBe(true);

    const threadA: CommentThread = {
      id: 'th-1',
      target: { pageId: 'page:1', anchor: { x: 10, y: 20 }, fallback: { x: 10, y: 20 } },
      resolved: false,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      messages: [{ id: 'm1', authorId: 'u1', authorName: 'Alice', body: 'Hi', createdAt: '2026-01-01T00:00:00.000Z' }],
    };
    const threadReordered: CommentThread = {
      updatedAt: '2026-01-01T00:00:00.000Z',
      createdAt: '2026-01-01T00:00:00.000Z',
      resolved: false,
      messages: [{ createdAt: '2026-01-01T00:00:00.000Z', body: 'Hi', authorName: 'Alice', authorId: 'u1', id: 'm1' }],
      target: { fallback: { y: 20, x: 10 }, anchor: { y: 20, x: 10 }, pageId: 'page:1' },
      id: 'th-1',
    };
    expect(areCommentThreadsEqual([threadA], [threadReordered])).toBe(true);
  });

  it('rejects foreignObject/image/use/entity-encoded SVG icons in domain validation and caches resolveCatalogIcon', () => {
    const doc = createDocument('Icon Security');
    for (const badSvg of [
      '<svg viewBox="0 0 24 24"><foreignObject><div>x</div></foreignObject></svg>',
      '<svg viewBox="0 0 24 24"><iframe src="https://evil.example/"/></svg>',
      '<svg viewBox="0 0 24 24"><object data="https://evil.example/"/></svg>',
      '<svg viewBox="0 0 24 24"><rect onload="alert(1)"/></svg>',
    ]) {
      expect(() =>
        validateDocument({
          ...doc,
          componentSets: [
            {
              id: 'bad.set',
              name: 'Bad',
              version: '1.0.0',
              components: [
                {
                  type: 'bad.icon',
                  name: 'Bad',
                  provider: 'generic',
                  category: 'Test',
                  iconSvg: badSvg,
                  defaultWidth: 100,
                  defaultHeight: 60,
                  style: {},
                },
              ],
            },
          ],
        }),
      ).toThrow();
    }

    const validSvg = '<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20"/></svg>';
    const first = resolveCatalogIcon(validSvg);
    const second = resolveCatalogIcon(validSvg);
    expect(first).toBe(second);
    expect(first.isFallback).toBe(false);

    const searchResults = searchCatalogComponents(builtInComponentSets, '');
    expect(searchResults.length).toBeGreaterThan(0);
  });
});
