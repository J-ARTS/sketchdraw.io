/**
 * Autosave of the open local document (#324): rules and timing as pure code, so the store only supplies the facts.
 *
 * It is a personal setting that is off by default. Autosave writes the file and nothing else: no Git commit or push and
 * no publication to a wiki happen on its own; those stay with an explicit save.
 */

/** Quiet time after the last change before the file is written, so a burst of edits saves once. */
export const AUTOSAVE_IDLE_MS = 2000;
/** Longest time a change may wait, so steady editing (or a stream of agent changes) still reaches the disk. */
export const AUTOSAVE_MAX_WAIT_MS = 30000;

/** What the store knows at this moment. */
export interface AutoSaveFacts {
  /** The setting is on. */
  enabled: boolean;
  disposed: boolean;
  /** A guest of a shared room: it has no authority over a local file. */
  guest: boolean;
  /** The document was saved to a local file before. Without one, saving would open a dialog or start a download. */
  hasFile: boolean;
  /** The document differs from what was last saved. */
  dirty: boolean;
  /** The file was changed outside Sketchdraw; only a save by hand can resolve that. */
  conflict: boolean;
  /** The last save failed; autosave does not retry by itself. */
  failed: boolean;
  /** A document switch, import or similar is running. */
  transitioning: boolean;
  saving: boolean;
  /** Something is half-way: an open draft, text being composed, a title or a nudge in progress, an unconfirmed write. */
  midEdit: boolean;
}

/**
 * `save`: write now. `wait`: not now, try again after the next quiet period. `skip`: do not save and do not try
 * again until something changes.
 */
export type AutoSaveDecision = 'save' | 'wait' | 'skip';

export function decideAutoSave(facts: AutoSaveFacts): AutoSaveDecision {
  if (!facts.enabled || facts.disposed || facts.guest || !facts.hasFile || !facts.dirty || facts.conflict || facts.failed) return 'skip';
  if (facts.transitioning || facts.saving || facts.midEdit) return 'wait';
  return 'save';
}

export interface AutoSaveScheduler {
  /** Something may have changed: (re)start the quiet period. */
  touch(): void;
  /** Drop every pending timer, e.g. when the document is replaced or the setting is switched off. */
  cancel(): void;
}

export interface AutoSaveSchedulerOptions {
  decide(): AutoSaveDecision;
  /** Writes the file. Rejections are the caller's to handle. */
  run(): Promise<unknown>;
  idleMs?: number;
  maxWaitMs?: number;
}

export function createAutoSaveScheduler(options: AutoSaveSchedulerOptions): AutoSaveScheduler {
  const idleMs = options.idleMs ?? AUTOSAVE_IDLE_MS;
  const maxWaitMs = options.maxWaitMs ?? AUTOSAVE_MAX_WAIT_MS;
  let idle: ReturnType<typeof setTimeout> | undefined;
  let longest: ReturnType<typeof setTimeout> | undefined;

  function cancel(): void {
    clearTimeout(idle); clearTimeout(longest);
    idle = undefined; longest = undefined;
  }

  function arm(withLongest: boolean): void {
    clearTimeout(idle);
    idle = setTimeout(fire, idleMs);
    if (withLongest && longest === undefined) longest = setTimeout(fire, maxWaitMs);
  }

  function fire(): void {
    cancel();
    const decision = options.decide();
    if (decision === 'save') {
      void options.run().catch(() => undefined).finally(() => { if (options.decide() !== 'skip') arm(true); });
    } else if (decision === 'wait') arm(false);
  }

  return {
    touch() {
      if (options.decide() === 'skip') { cancel(); return; }
      arm(true);
    },
    cancel,
  };
}
