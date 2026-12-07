import { afterEach, describe, expect, test, vi } from 'vitest';
import { createElement, type DesktopBridge, type SketchElement } from '@/domain';
import { createWhiteboardStore } from '@/renderer/state/whiteboard';
import type { PointerInput, WhiteboardStore } from '@/renderer/state/contract';
import { lanesOf, looseLaneContent, SWIMLANE, swimlaneRole } from '@/renderer/lib/bpmn';
import { diagramTemplate } from '@/renderer/lib/diagram-libraries';

// #321: lanes are taken out of a pool, put into it and put in another order, each with what is in it.
const stores: WhiteboardStore[] = [];
afterEach(() => { for (const store of stores.splice(0)) store.dispose(); });
function setup() {
  let clipboard = '';
  const bridge: DesktopBridge = {
    platform: 'electron', openDocument: vi.fn<DesktopBridge['openDocument']>(async () => ({ status: 'cancelled' })),
    saveDocument: vi.fn<DesktopBridge['saveDocument']>(async () => ({ status: 'saved', file: { handleId: 'handle', name: 'test.sketchdraw.json', versionToken: 'v1' } })),
    exportFile: vi.fn<DesktopBridge['exportFile']>(async () => ({ status: 'exported', name: 'test.sketchdraw.json' })),
    openExternal: vi.fn(async () => {}), onCloseRequested: () => () => {},
    respondToClose: vi.fn(async () => {}), onMenuCommand: () => () => {},
  };
  const store = createWhiteboardStore({ bridge, clipboard: { writeText: async (text: string) => { clipboard = text; }, readText: async () => clipboard } }); stores.push(store);
  store.setViewportSize(1200, 900);
  return store;
}
const point = (x: number, y: number, shiftKey = false): PointerInput => ({ x, y, button: 0, pointerType: 'mouse', shiftKey, altKey: false, metaOrCtrl: false, detail: 1 });
const elements = (store: WhiteboardStore) => store.state.document.elements;
const pool = (store: WhiteboardStore): SketchElement => elements(store).find((element) => swimlaneRole(element) === 'pool')!;
const lanes = (store: WhiteboardStore, of: SketchElement = pool(store)) => lanesOf(store.state.document, of.id);
const names = (store: WhiteboardStore, of?: SketchElement) => lanes(store, of).map((lane) => lane.text);
const find = (store: WhiteboardStore, id: string) => elements(store).find((element) => element.id === id)!;
/** The lanes fill their pool: stacked from its top to its bottom without gaps, as wide as the pool behind its strip. */
function expectFlush(store: WhiteboardStore, of: SketchElement = pool(store)): void {
  const frame = find(store, of.id);
  let y = frame.y;
  for (const lane of lanes(store, frame)) {
    expect(lane.x).toBeCloseTo(frame.x + SWIMLANE.strip, 6);
    expect(lane.width).toBeCloseTo(frame.width - SWIMLANE.strip, 6);
    expect(lane.y).toBeCloseTo(y, 6);
    y += lane.height;
  }
  expect(y).toBeCloseTo(frame.y + frame.height, 6);
}
/**
 * A pool with three lanes of 130 at (120, 100): Bahn 1 from 100, Bahn 2 from 230, Bahn 3 from 360. Bahn 2 holds a
 * child that was dropped into it and a shape that was only drawn over it; Bahn 3 holds a drawn shape.
 */
async function scene() {
  const store = setup();
  await store.insertElements(diagramTemplate('bpmn.pool-three-lanes')!.build(), { x: 500, y: 295 });
  await store.whenIdle();
  const frame = pool(store);
  expect({ x: frame.x, y: frame.y, width: frame.width, height: frame.height }).toEqual({ x: 120, y: 100, width: 760, height: 390 });
  const [, second] = lanes(store);
  await store.insertElements({ format: 'sketchdraw.elements', version: 1, assets: {}, componentSets: [], elements: [createElement('rectangle', { id: 'child', x: 0, y: 0, width: 100, height: 50 })] }, { x: 400, y: 295 });
  await store.whenIdle();
  const child = elements(store).find((element) => element.kind === 'rectangle')!;
  expect(child.parentId).toBe(second!.id);
  for (const [x, y] of [[600, 270], [600, 400]] as const) {
    store.setTool('rectangle'); store.pointerDown(point(x, y)); store.pointerMove(point(x + 80, y + 40)); store.pointerUp(point(x + 80, y + 40)); await store.whenIdle();
  }
  const [drawnInSecond, drawnInThird] = elements(store).filter((element) => element.kind === 'rectangle' && element.id !== child.id);
  expect(drawnInSecond!.parentId).toBeUndefined();
  store.setTool('select'); store.clearSelection();
  return { store, frame, child, drawnInSecond: drawnInSecond!, drawnInThird: drawnInThird! };
}
async function dragLane(store: WhiteboardStore, from: [number, number], to: [number, number], release = true) {
  store.setTool('select'); store.pointerDown(point(...from)); store.pointerMove(point(...to));
  if (release) { store.pointerUp(point(...to)); await store.whenIdle(); }
}

describe('putting lanes in another order (#321)', () => {
  test('a lane dragged past the next one changes places with it, and what is in the lanes goes along', async () => {
    const { store, frame, child, drawnInSecond, drawnInThird } = await scene();
    const before = { child: child.y, drawnInSecond: drawnInSecond.y, drawnInThird: drawnInThird.y };
    // Bahn 2 is taken at an empty place and moved down by 100: its middle passes the middle of Bahn 3.
    await dragLane(store, [300, 340], [300, 440]);
    expect(names(store)).toEqual(['Bahn 1', 'Bahn 3', 'Bahn 2']);
    expectFlush(store);
    expect(lanes(store).map((lane) => lane.height)).toEqual([130, 130, 130]);
    expect(find(store, frame.id)).toMatchObject({ x: 120, y: 100, width: 760, height: 390 });
    expect(find(store, child.id).y).toBe(before.child + 130);
    expect(find(store, drawnInSecond.id).y).toBe(before.drawnInSecond + 130);
    expect(find(store, drawnInThird.id).y).toBe(before.drawnInThird - 130);
    // One step in the history.
    store.undo(); await store.whenIdle();
    expect(names(store)).toEqual(['Bahn 1', 'Bahn 2', 'Bahn 3']);
    expect(find(store, child.id).y).toBe(before.child);
    expect(find(store, drawnInThird.id).y).toBe(before.drawnInThird);
  });

  test('while it is dragged the lane follows the pointer; let go before it passed a lane, nothing changes', async () => {
    const { store, drawnInSecond } = await scene();
    const revision = store.state.revision;
    await dragLane(store, [300, 340], [300, 380], false);
    const shown = store.state.displayElements.find((element) => element.text === 'Bahn 2')!;
    expect(shown.y).toBe(270);
    expect(store.state.displayElements.find((element) => element.id === drawnInSecond.id)!.y).toBe(drawnInSecond.y + 40);
    // Sideways movement is not part of it: the lane stays in its pool.
    store.pointerMove(point(520, 380));
    expect(store.state.displayElements.find((element) => element.text === 'Bahn 2')!.x).toBe(shown.x);
    store.pointerUp(point(520, 380)); await store.whenIdle();
    expect(store.state.revision).toBe(revision);
    expect(names(store)).toEqual(['Bahn 1', 'Bahn 2', 'Bahn 3']);
    expectFlush(store);
  });

  test('a lane can be dragged to the top and never leaves the pool', async () => {
    const { store } = await scene();
    await dragLane(store, [300, 470], [300, -400]);
    expect(names(store)).toEqual(['Bahn 3', 'Bahn 1', 'Bahn 2']);
    expectFlush(store);
  });

  test('the arrow keys move the selected lane one place up or down', async () => {
    const { store } = await scene();
    store.select([lanes(store)[0]!.id]);
    store.nudge(0, 1); await store.whenIdle();
    expect(names(store)).toEqual(['Bahn 2', 'Bahn 1', 'Bahn 3']);
    store.nudge(0, -1); await store.whenIdle();
    store.nudge(0, -1); await store.whenIdle();
    store.nudge(10, 0); await store.whenIdle();
    expect(names(store)).toEqual(['Bahn 1', 'Bahn 2', 'Bahn 3']);
    expectFlush(store);
  });

  test('the pool is moved by its title strip, and the only lane of a pool still moves its pool', async () => {
    const { store, frame, child } = await scene();
    await dragLane(store, [130, 300], [170, 320]);
    expect(find(store, frame.id)).toMatchObject({ x: 160, y: 120 });
    expect(find(store, child.id).x).toBe(child.x + 40);
    expectFlush(store);

    const single = setup();
    await single.insertElements(diagramTemplate('bpmn.pool')!.build(), { x: 500, y: 300 });
    await single.whenIdle();
    single.select([pool(single).id]);
    await single.addBpmnLane();
    const start = pool(single);
    await dragLane(single, [500, 300], [530, 340]);
    expect(find(single, start.id)).toMatchObject({ x: start.x + 30, y: start.y + 40 });
  });
});

describe('deleting a lane (#321)', () => {
  test('the lanes below move up with what is in them, the pool gets shorter and no lane changes its size', async () => {
    const { store, frame, child, drawnInSecond, drawnInThird } = await scene();
    store.select([lanes(store)[1]!.id]);
    store.deleteSelection(); await store.whenIdle();
    expect(names(store)).toEqual(['Bahn 1', 'Bahn 3']);
    expect(lanes(store).map((lane) => lane.height)).toEqual([130, 130]);
    expect(find(store, frame.id)).toMatchObject({ y: 100, height: 260 });
    expectFlush(store);
    // What was in the lane is gone, also the shape that was only drawn there.
    expect(find(store, child.id)).toBeUndefined();
    expect(find(store, drawnInSecond.id)).toBeUndefined();
    expect(find(store, drawnInThird.id).y).toBe(drawnInThird.y - 130);
    store.undo(); await store.whenIdle();
    expect(names(store)).toEqual(['Bahn 1', 'Bahn 2', 'Bahn 3']);
    expect(find(store, frame.id).height).toBe(390);
    expect(find(store, child.id).y).toBe(child.y);
    expect(find(store, drawnInSecond.id).y).toBe(drawnInSecond.y);
    expectFlush(store);
  });

  test('the first lane leaves the top edge of the pool where it is; the last lanes leave the pool as it is', async () => {
    const { store, frame } = await scene();
    store.select([lanes(store)[0]!.id]);
    store.deleteSelection(); await store.whenIdle();
    expect(find(store, frame.id)).toMatchObject({ y: 100, height: 260 });
    expectFlush(store);
    store.select(lanes(store).map((lane) => lane.id));
    store.deleteSelection(); await store.whenIdle();
    expect(lanes(store)).toHaveLength(0);
    expect(find(store, frame.id)).toMatchObject({ y: 100, height: 260 });
  });
});

describe('copying a lane (#321)', () => {
  test('pasted over a pool it becomes a lane at the boundary nearest to the pointer, with what is in it', async () => {
    const { store, frame, child } = await scene();
    store.select([lanes(store)[1]!.id]);
    await store.copySelection();
    // Just below the top edge of the pool: above the first lane.
    store.pointerMove(point(500, 110));
    await store.pasteSelection(); await store.whenIdle();
    expect(names(store)).toEqual(['Bahn 2', 'Bahn 1', 'Bahn 2', 'Bahn 3']);
    expect(lanes(store).map((lane) => lane.height)).toEqual([130, 130, 130, 130]);
    expect(find(store, frame.id)).toMatchObject({ y: 100, height: 520 });
    expectFlush(store);
    const [pasted] = lanes(store);
    expect(store.state.selection).toEqual([pasted!.id]);
    const copy = elements(store).find((element) => element.parentId === pasted!.id)!;
    expect(copy).toMatchObject({ kind: 'rectangle', x: child.x, y: child.y - 130 });
    expect(find(store, child.id).y).toBe(child.y + 130);

    // Between the third and the fourth lane, and at the very bottom.
    store.pointerMove(point(500, 480));
    await store.pasteSelection(); await store.whenIdle();
    expect(names(store)).toEqual(['Bahn 2', 'Bahn 1', 'Bahn 2', 'Bahn 2', 'Bahn 3']);
    store.pointerMove(point(500, 745));
    await store.pasteSelection(); await store.whenIdle();
    expect(names(store)).toEqual(['Bahn 2', 'Bahn 1', 'Bahn 2', 'Bahn 2', 'Bahn 3', 'Bahn 2']);
    expectFlush(store);
    // Each paste is one step.
    store.undo(); await store.whenIdle();
    expect(names(store)).toHaveLength(5);
    expectFlush(store);
  });

  test('pasted where no pool is it gets a pool of its own', async () => {
    const { store, frame } = await scene();
    store.select([lanes(store)[1]!.id]);
    await store.copySelection();
    store.pointerMove(point(500, 700));
    await store.pasteSelection(); await store.whenIdle();
    const pools = elements(store).filter((element) => swimlaneRole(element) === 'pool');
    expect(pools).toHaveLength(2);
    const own = pools.find((entry) => entry.id !== frame.id)!;
    expect(names(store, own)).toEqual(['Bahn 2']);
    expectFlush(store, own);
    expect(own.height).toBe(130);
    expect(names(store, frame)).toEqual(['Bahn 1', 'Bahn 2', 'Bahn 3']);
    // The pool is drawn below its lane.
    expect(elements(store).indexOf(own)).toBeLessThan(elements(store).indexOf(lanes(store, own)[0]!));
  });

  test('the duplicate of a lane stands directly below it', async () => {
    const { store, frame, child } = await scene();
    store.select([lanes(store)[1]!.id]);
    store.duplicateSelection(); await store.whenIdle();
    expect(names(store)).toEqual(['Bahn 1', 'Bahn 2', 'Bahn 2', 'Bahn 3']);
    expect(find(store, frame.id).height).toBe(520);
    expectFlush(store);
    const copy = lanes(store)[2]!;
    expect(store.state.selection).toEqual([copy.id]);
    expect(elements(store).find((element) => element.parentId === copy.id)).toMatchObject({ x: child.x, y: child.y + 130 });
  });

  test('a shape that is attached at both ends follows its shapes and is not moved on its own', async () => {
    const { store, drawnInSecond } = await scene();
    const lane = lanes(store)[1]!;
    expect(looseLaneContent(store.state.document, lane).map((element) => element.id)).toEqual([drawnInSecond.id]);
    expect(looseLaneContent(store.state.document, pool(store))).toEqual([]);
  });
});
