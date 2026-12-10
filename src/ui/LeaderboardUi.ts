import { CAREER_BOARD, RUN_BOARD } from '../core/leaderboard/boards';
import { buildBoardView, type BoardView } from '../core/leaderboard/viewModel';
import type { OgService } from '../platform/ogService';

type BoardKey = typeof RUN_BOARD | typeof CAREER_BOARD;

/** Shown before a board's own `shape.label` has been read. */
const FALLBACK_LABEL: Record<BoardKey, string> = { [RUN_BOARD]: 'Top runs', [CAREER_BOARD]: 'Career' };

const MSG_LOADING = 'Loading…';
const MSG_FAILED = 'Could not load scores. Keep playing.';
const MSG_EMPTY = 'No runs yet. Be the first.';
const MSG_NO_ENTRY = 'Play a run to see where you stand.';

/**
 * The Leaderboards screen. Headings, mode tabs and cell formats come from the `shape` of each response
 * (see core/leaderboard/viewModel.ts). Every value from the platform is written with `textContent`, never as
 * HTML, because player names come from other people. A failed read shows a plain line and a retry; it never
 * throws and never blocks play.
 */
export class LeaderboardUi {
  private readonly overlay = document.getElementById('boards-overlay') as HTMLElement | null;
  private readonly switchEl = document.getElementById('boards-switch');
  private readonly tabsEl = document.getElementById('boards-tabs');
  private readonly statusEl = document.getElementById('boards-status');
  private readonly head = document.getElementById('boards-head');
  private readonly body = document.getElementById('boards-body');
  private readonly aroundBtn = document.getElementById('boards-around') as HTMLButtonElement | null;
  private readonly topBtn = document.getElementById('boards-top') as HTMLButtonElement | null;
  private readonly retryBtn = document.getElementById('boards-retry') as HTMLButtonElement | null;
  private readonly closeBtn = document.getElementById('boards-close') as HTMLButtonElement | null;

  private board: BoardKey = RUN_BOARD;
  private mode: string | null = null;
  private sort = 'score';
  private view: 'top' | 'around' = 'top';
  private variantKey: string | null = null;
  private labels: Record<BoardKey, string> = { ...FALLBACK_LABEL };
  /** Newest read wins: a slow answer for an older request must not overwrite a newer one. */
  private ticket = 0;
  private opener: HTMLElement | null = null;

  /**
   * @param portrait the address of the player's own head portrait (64 px), or null. It is drawn on the player's own
   * row only: other players' looks are not sent to the game.
   */
  constructor(private readonly og: Pick<OgService, 'boards' | 'has'>, private readonly portrait: () => string | null = () => null) {
    if (!this.overlay) return;
    this.closeBtn?.addEventListener('click', () => this.close());
    this.retryBtn?.addEventListener('click', () => void this.refresh());
    this.topBtn?.addEventListener('click', () => { this.view = 'top'; void this.refresh(); });
    this.aroundBtn?.addEventListener('click', () => { this.view = 'around'; void this.refresh(); });
    // capture: Escape closes this screen before the game sees it
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || this.overlay!.hidden) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      this.close();
    }, true);
    // closed by the Android back button
    this.overlay.addEventListener('chagy:overlay-closed', () => this.restoreFocus());
    this.drawSwitch();
  }

  get isOpen(): boolean {
    return !!this.overlay && !this.overlay.hidden;
  }

  open(opener: HTMLElement | null = null): void {
    if (!this.overlay || !this.og.has('leaderboards')) return;
    this.opener = opener;
    this.overlay.hidden = false;
    this.closeBtn?.focus();
    void this.refresh();
  }

  close(): void {
    if (!this.overlay || this.overlay.hidden) return;
    this.overlay.hidden = true;
    this.ticket++; // anything still in flight is dropped
    this.restoreFocus();
  }

  private restoreFocus(): void {
    this.opener?.focus();
    this.opener = null;
  }

  private setStatus(text: string): void {
    if (this.statusEl) this.statusEl.textContent = text;
  }

  private drawSwitch(): void {
    if (!this.switchEl) return;
    this.switchEl.replaceChildren();
    for (const key of [RUN_BOARD, CAREER_BOARD] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ghost';
      b.textContent = this.labels[key];
      b.setAttribute('aria-pressed', String(this.board === key));
      b.addEventListener('click', () => {
        if (this.board === key) return;
        this.board = key;
        this.sort = 'score';
        this.view = 'top';
        this.drawSwitch();
        void this.refresh();
      });
      this.switchEl.append(b);
    }
  }

  private query(): { sort?: string; filter?: Record<string, string> } {
    const q: { sort?: string; filter?: Record<string, string> } = {};
    if (this.sort !== 'score') q.sort = this.sort;
    if (this.mode && this.variantKey) q.filter = { [this.variantKey]: this.mode };
    return q;
  }

  async refresh(): Promise<void> {
    const mine = ++this.ticket;
    this.setStatus(MSG_LOADING);
    if (this.retryBtn) this.retryBtn.hidden = true;
    const q = this.query();

    // the player's rank under the same sort and filter, to mark their row (a hosted top() never sets isMe)
    const [me, page] = await Promise.all([
      this.og.boards.me(this.board, q),
      this.view === 'top' ? this.og.boards.top(this.board, { ...q, limit: 100 }) : this.og.boards.around(this.board, q),
    ]);
    if (mine !== this.ticket) return;

    if (this.view === 'around' && me.ok && me.value === null) {
      this.setStatus(MSG_NO_ENTRY);
      this.view = 'top';
      this.paintButtons();
      return;
    }
    if (!page.ok) {
      this.setStatus(MSG_FAILED);
      if (this.retryBtn) this.retryBtn.hidden = false;
      return;
    }

    const shape = page.value.shape;
    if (shape?.label) this.labels[this.board] = shape.label;
    const view = buildBoardView(page.value, me.ok && me.value ? me.value.rank : undefined);
    this.variantKey = view.tabVariant;
    this.drawSwitch();
    this.drawTabs(view);
    this.drawTable(view);
    this.paintButtons();
    this.setStatus(view.empty ? MSG_EMPTY : this.view === 'around' ? 'Around you' : view.total !== null ? `Showing ${view.rows.length} of ${view.total.toLocaleString('en-US')}` : '');
  }

  private paintButtons(): void {
    this.topBtn?.setAttribute('aria-pressed', String(this.view === 'top'));
    this.aroundBtn?.setAttribute('aria-pressed', String(this.view === 'around'));
  }

  private drawTabs(view: BoardView): void {
    if (!this.tabsEl) return;
    this.tabsEl.replaceChildren();
    for (const t of view.tabs) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ghost';
      b.textContent = t.label;
      b.setAttribute('aria-pressed', String(t.active));
      b.addEventListener('click', () => {
        this.mode = t.key === 'all' ? null : t.key;
        void this.refresh();
      });
      this.tabsEl.append(b);
    }
  }

  private drawTable(view: BoardView): void {
    if (!this.head || !this.body) return;
    const tr = document.createElement('tr');
    const fixed = ['#', 'Player'];
    for (const f of fixed) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = f;
      tr.append(th);
    }
    for (const h of view.headings) {
      const th = document.createElement('th');
      th.scope = 'col';
      if (h.sortable) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'boards-sort';
        b.textContent = h.label;
        b.setAttribute('aria-pressed', String(h.active));
        b.addEventListener('click', () => {
          this.sort = h.key;
          this.view = 'top';
          void this.refresh();
        });
        th.append(b);
      } else {
        th.textContent = h.label;
      }
      tr.append(th);
    }
    this.head.replaceChildren(tr);

    const rows = view.rows.map((r) => {
      const row = document.createElement('tr');
      if (r.mine) {
        row.className = 'mine';
        row.setAttribute('aria-label', 'Your run');
      }
      const rank = document.createElement('td');
      rank.textContent = String(r.rank);
      const name = document.createElement('td');
      name.className = 'name';
      const portraitUrl = r.mine ? this.portrait() : null;
      if (portraitUrl) {
        const img = document.createElement('img');
        img.alt = '';
        img.width = 64;
        img.height = 64;
        img.hidden = true; // shown once it has loaded
        img.addEventListener('load', () => { img.hidden = false; });
        img.addEventListener('error', () => img.remove());
        img.crossOrigin = 'anonymous';
        img.src = portraitUrl;
        name.append(img);
      }
      name.append(document.createTextNode(r.name));
      row.append(rank, name);
      for (const c of r.cells) {
        const td = document.createElement('td');
        td.textContent = c;
        row.append(td);
      }
      return row;
    });
    this.body.replaceChildren(...rows);
  }
}
