import { CAREER_BOARD, levelInfo, levelLabel } from '../core/leaderboard/boards';
import type { OgService } from '../platform/ogService';

/**
 * The player's level and XP under the title, from `og.player.stats()` (their row on the career board).
 * `level = floor(xp / XP_PER_LEVEL) + 1`. Shown only on OpenGame: offline there is no career, and the local
 * mock keeps no career rows, so the line stays hidden in both rather than showing a made-up level.
 * A player with no accepted run yet is level 1 with 0 XP.
 */
export class LevelLine {
  private ticket = 0;

  constructor(
    private readonly og: Pick<OgService, 'boards' | 'has' | 'mode'>,
    private readonly el: HTMLElement | null = document.getElementById('title-level'),
  ) {}

  async refresh(): Promise<void> {
    const mine = ++this.ticket;
    if (!this.el) return;
    if (this.og.mode !== 'hosted' || !this.og.has('leaderboards')) return this.hide();
    const r = await this.og.boards.playerStats();
    if (mine !== this.ticket) return; // a newer read is on its way
    if (!r.ok) return this.hide();
    const career = r.value.boards.find((b) => b.board === CAREER_BOARD);
    this.el.textContent = levelLabel(levelInfo(career?.entry?.score ?? 0));
    this.el.hidden = false;
  }

  private hide(): void {
    this.ticket++;
    if (!this.el) return;
    this.el.hidden = true;
    this.el.textContent = '';
  }
}
