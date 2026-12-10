import { templateOf } from '../core/meta/board';
import { purseOf, withPurse } from '../core/meta/progress';
import { ITEMS, buy, effectiveLevel, equip, itemById, whyNot, type ItemKind, type ShopItem } from '../core/meta/shop';
import type { SettingsStore } from '../game/settings';

const hex = (c: number | undefined): string => `#${(c ?? 0).toString(16).padStart(6, '0')}`;

/**
 * The shop and the mission board. Coins come only from playing. Items change how the game looks (a trail colour,
 * a crosshair colour) or start a normal run with one upgrade. Every change is saved at once through the settings store.
 * While it is open its keys do not reach the game; Escape closes it.
 */
export class ShopUi {
  private readonly overlay = document.getElementById('shop-overlay') as HTMLElement | null;
  private readonly status = document.getElementById('shop-status');
  private readonly head = document.getElementById('shop-head');
  private opener: HTMLElement | null = null;

  constructor(private readonly store: SettingsStore, private readonly ogLevel: () => number | null, openerIds: readonly string[] = ['btn-shop']) {
    for (const id of openerIds) {
      const b = document.getElementById(id);
      b?.addEventListener('click', () => this.open(b));
    }
    document.getElementById('shop-close')?.addEventListener('click', () => this.close());
    window.addEventListener('keydown', (e) => {
      if (!this.isOpen || e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      this.close();
    }, true);
    this.overlay?.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
    this.overlay?.addEventListener('chagy:overlay-closed', () => this.afterClose());
    this.store.onChange(() => { this.paintTitle(); if (this.isOpen) this.paint(); });
  }

  get isOpen(): boolean {
    return !!this.overlay && !this.overlay.hidden;
  }

  open(opener: HTMLElement | null = null): void {
    if (!this.overlay) return;
    this.opener = opener;
    this.overlay.hidden = false;
    this.say('');
    this.paint();
    document.getElementById('shop-close')?.focus();
  }

  close(): void {
    if (!this.overlay || this.overlay.hidden) return;
    this.overlay.hidden = true;
    this.afterClose();
  }

  /** Call when the OpenGame level changes, so locked items update. */
  refresh(): void {
    if (this.isOpen) this.paint();
  }

  private afterClose(): void {
    this.opener?.focus();
    this.opener = null;
  }

  private say(t: string): void {
    if (this.status) this.status.textContent = t;
  }

  private level(): number {
    return effectiveLevel(this.store.profile.progress.earned, this.ogLevel());
  }

  private paintTitle(): void {
    const el = document.getElementById('shop-coins-title');
    if (el) el.textContent = this.store.profile.progress.coins.toLocaleString('en-US');
  }

  private paint(): void {
    const p = this.store.profile.progress;
    this.paintTitle();
    if (this.head) this.head.textContent = `${p.coins.toLocaleString('en-US')} COINS · LEVEL ${this.level()} · ${p.runs} RUNS · ${p.wins} WINS`;
    const board = document.getElementById('shop-board');
    board?.replaceChildren(...p.board.map((s) => {
      const t = templateOf(s.id);
      const row = document.createElement('div');
      row.className = 'board-row';
      const left = document.createElement('div');
      left.textContent = t?.label ?? s.id;
      const bar = document.createElement('i');
      const fill = document.createElement('u');
      fill.style.width = `${Math.round(100 * Math.min(1, s.value / (t?.goal ?? 1)))}%`;
      bar.append(fill);
      left.append(bar);
      const right = document.createElement('b');
      const reward = t ? `+${t.coins}${t.unlock ? ` + ${itemById(t.unlock)?.name ?? ''}` : ''}` : '';
      right.textContent = `${s.value}/${t?.goal ?? '?'} · ${reward}`;
      row.append(left, right);
      return row;
    }));
    this.fillList('shop-trails', 'trail');
    this.fillList('shop-crosshairs', 'crosshair');
    this.fillList('shop-loadouts', 'loadout');
  }

  private fillList(id: string, kind: ItemKind): void {
    const host = document.getElementById(id);
    if (!host) return;
    host.replaceChildren(...ITEMS.filter((i) => i.kind === kind).map((it) => this.row(it)));
  }

  private row(it: ShopItem): HTMLElement {
    const p = this.store.profile.progress;
    const w = purseOf(p);
    const owned = w.owned.includes(it.id);
    const equipped = (it.kind === 'trail' ? w.trail : it.kind === 'crosshair' ? w.crosshair : w.loadout) === it.id;
    const row = document.createElement('div');
    row.className = 'shop-row';
    const label = document.createElement('span');
    if (it.color !== undefined) {
      const sw = document.createElement('span');
      sw.className = 'swatch';
      sw.style.background = hex(it.color);
      sw.setAttribute('aria-hidden', 'true');
      label.append(sw);
    }
    label.append(document.createTextNode(it.name));
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ghost';
    if (owned) {
      btn.textContent = equipped ? 'EQUIPPED · CLICK TO REMOVE' : 'EQUIP';
      btn.setAttribute('aria-pressed', String(equipped));
      btn.addEventListener('click', () => {
        this.store.update({ progress: withPurse(p, equip(w, it.kind, equipped ? null : it.id)) });
        this.say(equipped ? `${it.name} REMOVED` : `${it.name} EQUIPPED`);
      });
    } else {
      const why = whyNot(w, it.id, this.level());
      const sub = document.createElement('span');
      sub.className = 'shop-sub';
      sub.textContent = why === 'level' ? `NEEDS LEVEL ${it.minLevel}` : `${it.price} COINS`;
      label.append(sub);
      btn.textContent = why === 'level' ? `LEVEL ${it.minLevel} NEEDED` : why === 'coins' ? `NEED ${it.price - p.coins} MORE` : `BUY · ${it.price}`;
      btn.disabled = why !== null;
      btn.addEventListener('click', () => {
        const bought = buy(w, it.id, this.level());
        if (!bought) return;
        this.store.update({ progress: withPurse(p, equip(bought, it.kind, it.id)) });
        this.say(`BOUGHT AND EQUIPPED ${it.name}`);
      });
    }
    row.append(label, btn);
    return row;
  }
}
