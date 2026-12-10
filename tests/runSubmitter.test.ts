import { afterEach, describe, expect, it, vi } from 'vitest';
import fc from 'fast-check';
import { createRunSubmitter, MSG_NEW_BEST, MSG_NOT_SAVED, MSG_SAVED, MSG_SAVING, RETRY_DELAY_MS, type SubmitReport, type SubmittableRun } from '../src/platform/runSubmitter';
import type { OgResult, OgService, ScoreReceiptLike } from '../src/platform/ogService';

const run: SubmittableRun = { score: 5000, kills: 20, tier: 1, flow: 5, freed: 0, durationMs: 120_000, mode: 'standard', newPersonalBest: false };
const receipt = (over: Partial<ScoreReceiptLike> = {}): OgResult<ScoreReceiptLike> => ({ ok: true, value: { score: 5000, state: 'ok', best: true, preview: false, ignored: [], ...over } });
const failure = (error: string): OgResult<ScoreReceiptLike> => ({ ok: false, error, message: 'x' });

function mockService(results: Array<OgResult<ScoreReceiptLike> | Error>, hasBoards = true) {
  const calls: Array<{ board: string; run: unknown }> = [];
  let i = 0;
  const service = {
    has: (c: string) => hasBoards && c === 'leaderboards',
    boards: {
      submitRun: async (board: string, r: unknown) => {
        calls.push({ board, run: r });
        const next = results[Math.min(i++, results.length - 1)];
        if (next instanceof Error) throw next;
        return next;
      },
    },
  } as unknown as Pick<OgService, 'boards' | 'has'>;
  return { service, calls };
}

afterEach(() => { vi.useRealTimers(); });

describe('one submission per run (R3)', () => {
  it('sends the run to the run board with clamped stats and the mode tag', async () => {
    const m = mockService([receipt()]);
    await createRunSubmitter(m.service).submit(1, run);
    expect(m.calls).toHaveLength(1);
    expect(m.calls[0].board).toBe('zone_score');
    expect(m.calls[0].run).toEqual({ value: 5000, stats: { kills: 20, tier: 1, flow: 5, freed: 0, time: 120 }, tags: { mode: 'standard' }, meta: { mode: 'standard', duration_ms: 120_000 } });
  });

  it('never submits the same run twice, however often it is asked', async () => {
    const m = mockService([receipt()]);
    const s = createRunSubmitter(m.service);
    const a = s.submit('run-1', run);
    const b = s.submit('run-1', run);
    const c = s.submit('run-1', { ...run, score: 9999 });
    expect(await a).toBe(await b);
    expect(await c).toBe(await a);
    expect(m.calls).toHaveLength(1);
  });

  it('submits a different run separately', async () => {
    const m = mockService([receipt()]);
    const s = createRunSubmitter(m.service);
    await s.submit(1, run);
    await s.submit(2, run);
    expect(m.calls).toHaveLength(2);
  });

  it('sends a daily run tagged daily', async () => {
    const m = mockService([receipt()]);
    await createRunSubmitter(m.service).submit(1, { ...run, mode: 'daily' });
    expect((m.calls[0].run as { tags: unknown }).tags).toEqual({ mode: 'daily' });
  });
});

describe('nothing to send (R3, R8)', () => {
  it('skips a run with a score of 0 without calling the SDK', async () => {
    const m = mockService([receipt()]);
    const r = await createRunSubmitter(m.service).submit(1, { ...run, score: 0 });
    expect(r).toMatchObject({ state: 'skipped', message: '', final: true });
    expect(m.calls).toHaveLength(0);
  });

  it('skips every run while offline, without calling the SDK', async () => {
    const m = mockService([receipt()], false);
    const updates: SubmitReport[] = [];
    const r = await createRunSubmitter(m.service).submit(1, run, (u) => updates.push(u));
    expect(r.state).toBe('skipped');
    expect(updates.map((u) => u.state)).toEqual(['skipped']);
    expect(m.calls).toHaveLength(0);
  });
});

describe('what the player reads (R5, R6)', () => {
  it('shows Saving, then Saved', async () => {
    const m = mockService([receipt()]);
    const updates: SubmitReport[] = [];
    await createRunSubmitter(m.service).submit(1, run, (u) => updates.push(u));
    expect(updates.map((u) => [u.state, u.message, u.final])).toEqual([['saving', MSG_SAVING, false], ['saved', MSG_SAVED, true]]);
  });

  it('celebrates only when the board kept the run as ok AND it beat the personal best', async () => {
    const table: Array<[Partial<ScoreReceiptLike>, boolean, string]> = [
      [{ best: true, state: 'ok' }, true, 'new-best'],
      [{ best: true, state: 'ok' }, false, 'saved'],
      [{ best: false, state: 'ok' }, true, 'saved'],
    ];
    for (const [over, pb, expected] of table) {
      const m = mockService([receipt(over)]);
      const r = await createRunSubmitter(m.service).submit(1, { ...run, newPersonalBest: pb });
      expect(r.state).toBe(expected);
      expect(r.message).toBe(expected === 'new-best' ? MSG_NEW_BEST : MSG_SAVED);
    }
  });

  it('shows not saved when the board clamped or rejected the run, since it will not appear', async () => {
    for (const state of ['clamped', 'rejected'] as const) {
      const m = mockService([receipt({ state, best: true })]);
      const r = await createRunSubmitter(m.service).submit(1, { ...run, newPersonalBest: true });
      expect(r).toMatchObject({ state: 'not-saved', message: MSG_NOT_SAVED, final: true });
    }
  });

  it('shows the plain sentence for any failure, with no code, and never retries a non-rate-limit error', async () => {
    vi.useFakeTimers();
    for (const error of ['network', 'timeout', 'invalid_run', 'unavailable', 'session_changed', 'made_up']) {
      const m = mockService([failure(error)]);
      const r = await createRunSubmitter(m.service).submit(1, run);
      expect(r).toMatchObject({ state: 'not-saved', message: MSG_NOT_SAVED, final: true });
      expect(r.message).not.toContain(error);
      await vi.advanceTimersByTimeAsync(RETRY_DELAY_MS * 3);
      expect(m.calls).toHaveLength(1);
    }
  });

  it('survives an SDK that throws', async () => {
    const m = mockService([new Error('boom')]);
    expect(await createRunSubmitter(m.service).submit(1, run)).toMatchObject({ state: 'not-saved', final: true });
  });
});

describe('rate limit: retry once after a minute (R7)', () => {
  it('says not saved at once, retries after 60 s, and reports Saved if the retry works', async () => {
    vi.useFakeTimers();
    const m = mockService([failure('rate_limited'), receipt()]);
    const updates: SubmitReport[] = [];
    const first = await createRunSubmitter(m.service).submit(1, run, (u) => updates.push(u));
    expect(first).toMatchObject({ state: 'not-saved', final: false });
    expect(m.calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(RETRY_DELAY_MS - 1);
    expect(m.calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(2);
    expect(m.calls).toHaveLength(2);
    expect(updates.map((u) => [u.state, u.final])).toEqual([['saving', false], ['not-saved', false], ['saved', true]]);
  });

  it('retries exactly once, then gives up, even if it is rate limited again', async () => {
    vi.useFakeTimers();
    const m = mockService([failure('rate_limited')]);
    const updates: SubmitReport[] = [];
    await createRunSubmitter(m.service).submit(1, run, (u) => updates.push(u));
    await vi.advanceTimersByTimeAsync(RETRY_DELAY_MS * 10);
    expect(m.calls).toHaveLength(2);
    expect(updates.at(-1)).toMatchObject({ state: 'not-saved', final: true });
  });

  it('asking again while a retry is pending does not add a submission', async () => {
    vi.useFakeTimers();
    const m = mockService([failure('rate_limited'), receipt()]);
    const s = createRunSubmitter(m.service);
    await s.submit(1, run);
    await s.submit(1, run);
    await s.submit(1, run);
    await vi.advanceTimersByTimeAsync(RETRY_DELAY_MS * 5);
    expect(m.calls).toHaveLength(2);
  });

  it('a retry can celebrate a new best', async () => {
    vi.useFakeTimers();
    const m = mockService([failure('rate_limited'), receipt({ best: true })]);
    const updates: SubmitReport[] = [];
    await createRunSubmitter(m.service).submit(1, { ...run, newPersonalBest: true }, (u) => updates.push(u));
    await vi.advanceTimersByTimeAsync(RETRY_DELAY_MS + 1);
    expect(updates.at(-1)).toMatchObject({ state: 'new-best', message: MSG_NEW_BEST, final: true });
  });
});

describe('property: never more than two calls per run, never a code in a message', () => {
  it('holds for any sequence of answers', async () => {
    vi.useFakeTimers();
    const answer = fc.constantFrom('ok', 'clamped', 'rejected', 'rate_limited', 'network', 'timeout', 'invalid_run', 'throw');
    await fc.assert(fc.asyncProperty(fc.array(answer, { minLength: 1, maxLength: 4 }), fc.boolean(), async (seq, pb) => {
      const results = seq.map((a) => (a === 'throw' ? new Error('x') : a === 'ok' || a === 'clamped' || a === 'rejected' ? receipt({ state: a }) : failure(a)));
      const m = mockService(results);
      const updates: SubmitReport[] = [];
      await createRunSubmitter(m.service).submit(7, { ...run, newPersonalBest: pb }, (u) => updates.push(u));
      await vi.advanceTimersByTimeAsync(RETRY_DELAY_MS * 3);
      expect(m.calls.length).toBeLessThanOrEqual(2);
      for (const u of updates) expect(u.message).not.toMatch(/_|error|rate|clamped|rejected/i);
      expect(updates.filter((u) => u.final)).toHaveLength(1);
      return true;
    }), { numRuns: 60 });
  });
});
