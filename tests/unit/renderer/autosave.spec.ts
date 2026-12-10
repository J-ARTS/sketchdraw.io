import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTOSAVE_IDLE_MS, AUTOSAVE_MAX_WAIT_MS, createAutoSaveScheduler, decideAutoSave, type AutoSaveFacts } from '@/renderer/lib/autosave';

// Autosave rules and timing (#324).
const ready: AutoSaveFacts = { enabled: true, disposed: false, guest: false, hasFile: true, dirty: true, conflict: false, failed: false, transitioning: false, saving: false, midEdit: false };

describe('decideAutoSave', () => {
  it('saves a changed document that already has a local file', () => {
    expect(decideAutoSave(ready)).toBe('save');
  });
  it('does nothing unless the setting is on', () => {
    expect(decideAutoSave({ ...ready, enabled: false })).toBe('skip');
  });
  it.each([
    ['disposed', { disposed: true }],
    ['a guest of a shared room', { guest: true }],
    ['no file yet (a save would open a dialog or start a download)', { hasFile: false }],
    ['nothing changed', { dirty: false }],
    ['a conflict with the file on disk', { conflict: true }],
    ['a failed save, which autosave never retries by itself', { failed: true }],
  ] as const)('skips for %s', (_name, patch) => {
    expect(decideAutoSave({ ...ready, ...patch })).toBe('skip');
  });
  it.each([
    ['a running transition', { transitioning: true }],
    ['a save in progress', { saving: true }],
    ['something half-way (a draft, composing text, a nudge)', { midEdit: true }],
  ] as const)('waits during %s', (_name, patch) => {
    expect(decideAutoSave({ ...ready, ...patch })).toBe('wait');
  });
  it('lets a persistent reason win over a transient one', () => {
    expect(decideAutoSave({ ...ready, conflict: true, midEdit: true })).toBe('skip');
  });
});

describe('createAutoSaveScheduler', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  function setup(initial: 'save' | 'wait' | 'skip' = 'save') {
    let decision = initial;
    const run = vi.fn(async () => {});
    const scheduler = createAutoSaveScheduler({ decide: () => decision, run });
    return { scheduler, run, set: (value: typeof decision) => { decision = value; } };
  }

  it('writes once after the quiet period', async () => {
    const { scheduler, run } = setup();
    scheduler.touch();
    await vi.advanceTimersByTimeAsync(AUTOSAVE_IDLE_MS - 1);
    expect(run).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('turns a burst of changes into one write', async () => {
    const { scheduler, run, set } = setup();
    for (let i = 0; i < 5; i++) { scheduler.touch(); await vi.advanceTimersByTimeAsync(AUTOSAVE_IDLE_MS - 500); }
    expect(run).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(500);
    expect(run).toHaveBeenCalledTimes(1);
    set('skip');
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MAX_WAIT_MS * 2);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('still writes during steady editing after the longest wait', async () => {
    const { scheduler, run } = setup();
    const step = AUTOSAVE_IDLE_MS - 500;
    let elapsed = 0;
    while (elapsed < AUTOSAVE_MAX_WAIT_MS) { scheduler.touch(); await vi.advanceTimersByTimeAsync(step); elapsed += step; }
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('tries again after the next quiet period while something is half-way', async () => {
    const { scheduler, run, set } = setup('wait');
    scheduler.touch();
    await vi.advanceTimersByTimeAsync(AUTOSAVE_IDLE_MS * 3);
    expect(run).not.toHaveBeenCalled();
    set('save');
    await vi.advanceTimersByTimeAsync(AUTOSAVE_IDLE_MS);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('starts no timer when there is nothing to do and drops pending ones on cancel', async () => {
    const skipped = setup('skip');
    skipped.scheduler.touch();
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MAX_WAIT_MS * 2);
    expect(skipped.run).not.toHaveBeenCalled();
    const cancelled = setup();
    cancelled.scheduler.touch(); cancelled.scheduler.cancel();
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MAX_WAIT_MS * 2);
    expect(cancelled.run).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('survives a failing write', async () => {
    const run = vi.fn(async () => { throw new Error('disk'); });
    const scheduler = createAutoSaveScheduler({ decide: () => 'save', run });
    scheduler.touch();
    await vi.advanceTimersByTimeAsync(AUTOSAVE_IDLE_MS);
    expect(run).toHaveBeenCalledTimes(1);
    scheduler.cancel();
  });
});
