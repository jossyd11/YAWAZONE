/** What the loading bar shows, as a whole percent. Pure.
 *  Downloads fill the first 85%, building the world sits at 90%, and the title being playable is 100%. */
export type LoadPhase = 'downloading' | 'building' | 'done';

export function barPercent(phase: LoadPhase, downloaded: number): number {
  if (phase === 'done') return 100;
  if (phase === 'building') return 90;
  const f = Number.isFinite(downloaded) ? Math.min(1, Math.max(0, downloaded)) : 0;
  return Math.round(f * 85);
}
