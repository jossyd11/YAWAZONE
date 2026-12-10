/**
 * Sends a finished run to the run board, once.
 *
 * - Never submits the same run twice (guard by run id).
 * - Never shows a code: every message is a plain sentence.
 * - On `rate_limited` it retries once, after 60 seconds, and never again.
 * - A run with nothing to rank (score 0) and any run while offline send nothing at all.
 * - A `clamped` or `rejected` receipt is shown as not saved, because only an `ok` run appears on the board.
 */
import { buildRun, RUN_BOARD, type FinishedRun } from '../core/leaderboard/boards';
import type { OgService } from './ogService';

export const RETRY_DELAY_MS = 60_000;

export const MSG_SAVING = 'Saving score…';
export const MSG_SAVED = 'Saved';
export const MSG_NEW_BEST = 'New best! Saved';
export const MSG_NOT_SAVED = 'Score not saved. Keep playing.';

export type SubmitState = 'saving' | 'saved' | 'new-best' | 'not-saved' | 'skipped';

export interface SubmitReport {
  runId: string | number;
  state: SubmitState;
  /** What the player reads. Empty when `skipped`. */
  message: string;
  /** True when no further update will follow for this run. */
  final: boolean;
}

/** A finished run plus whether it beat the player's previous personal best on this device. */
export interface SubmittableRun extends FinishedRun {
  newPersonalBest: boolean;
}

export interface RunSubmitter {
  /** Submits once per `runId`. Resolves with the first outcome; a scheduled retry reports through `onUpdate`. */
  submit(runId: string | number, run: SubmittableRun, onUpdate?: (r: SubmitReport) => void): Promise<SubmitReport>;
}

export interface RunSubmitterOptions {
  retryDelayMs?: number;
  /** Replaces `setTimeout` (tests). */
  schedule?: (fn: () => void, ms: number) => unknown;
}

type Boards = Pick<OgService, 'boards' | 'has'>;

export function createRunSubmitter(service: Boards, options: RunSubmitterOptions = {}): RunSubmitter {
  const retryDelay = options.retryDelayMs ?? RETRY_DELAY_MS;
  const schedule = options.schedule ?? ((fn, ms) => setTimeout(fn, ms));
  const seen = new Map<string | number, Promise<SubmitReport>>();

  const report = (runId: string | number, state: SubmitState, final: boolean): SubmitReport => ({
    runId,
    state,
    final,
    message: state === 'saving' ? MSG_SAVING : state === 'saved' ? MSG_SAVED : state === 'new-best' ? MSG_NEW_BEST : state === 'not-saved' ? MSG_NOT_SAVED : '',
  });

  async function attempt(run: SubmittableRun, payload: NonNullable<ReturnType<typeof buildRun>>): Promise<{ state: 'saved' | 'new-best' | 'not-saved'; retryable: boolean }> {
    let r;
    try {
      r = await service.boards.submitRun(RUN_BOARD, payload);
    } catch {
      return { state: 'not-saved', retryable: false };
    }
    if (!r.ok) return { state: 'not-saved', retryable: r.error === 'rate_limited' };
    if (r.value.state !== 'ok') return { state: 'not-saved', retryable: false };
    return { state: r.value.best && run.newPersonalBest ? 'new-best' : 'saved', retryable: false };
  }

  async function run(runId: string | number, input: SubmittableRun, onUpdate: (r: SubmitReport) => void): Promise<SubmitReport> {
    const payload = buildRun(input);
    if (payload === null || !service.has('leaderboards')) {
      const skipped = report(runId, 'skipped', true);
      onUpdate(skipped);
      return skipped;
    }
    onUpdate(report(runId, 'saving', false));
    const first = await attempt(input, payload);
    if (first.state === 'not-saved' && first.retryable) {
      // too many requests: say so plainly now, and try exactly once more after a minute
      const waiting = report(runId, 'not-saved', false);
      onUpdate(waiting);
      schedule(() => {
        void attempt(input, payload).then((second) => onUpdate(report(runId, second.state, true)));
      }, retryDelay);
      return waiting;
    }
    const done = report(runId, first.state, true);
    onUpdate(done);
    return done;
  }

  return {
    submit(runId, input, onUpdate = () => {}) {
      const existing = seen.get(runId);
      if (existing) return existing;
      const p = run(runId, input, onUpdate).catch(() => {
        const failed = report(runId, 'not-saved', true);
        onUpdate(failed);
        return failed;
      });
      seen.set(runId, p);
      return p;
    },
  };
}
