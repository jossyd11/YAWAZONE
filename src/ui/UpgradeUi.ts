import { activeSynergies, upgradeById, type Offer, type UpgradeId } from '../core/run/upgrades';

/**
 * The upgrade picker. The game is held while it is open (the game stops stepping, see `Game.pickerOpen`).
 * Click or tap a card, or press 1, 2 or 3. There is no timer and no way to dismiss it without choosing.
 */
export class UpgradeUi {
  private readonly root = document.getElementById('upgrade');
  private readonly cards = document.getElementById('up-cards');
  private readonly sub = document.getElementById('up-sub');
  private readonly have = document.getElementById('up-have');
  private offer: readonly Offer[] = [];
  private onPick: ((id: UpgradeId) => void) | null = null;

  constructor() {
    // the number keys choose a card; nothing else reaches the game while the picker is open
    window.addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      const n = /^Digit([1-3])$/.exec(e.code);
      if (n) {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.choose(Number(n[1]) - 1);
        return;
      }
      // Escape does not close it: the choice is part of the run
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
  }

  get isOpen(): boolean {
    return !!this.root && !this.root.hidden;
  }

  open(offer: readonly Offer[], tier: number, picked: readonly UpgradeId[], onPick: (id: UpgradeId) => void): void {
    if (!this.root || !this.cards || offer.length === 0) { return; }
    this.offer = offer;
    this.onPick = onPick;
    if (this.sub) this.sub.textContent = `TIER ${tier} REACHED · PICK ONE`;
    this.cards.replaceChildren(...offer.map((o, i) => {
      const def = upgradeById(o.id);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'up-card';
      b.dataset.upgrade = o.id;
      const key = document.createElement('span'); key.className = 'up-key'; key.textContent = `[ ${i + 1} ]`;
      const name = document.createElement('span'); name.className = 'up-name'; name.textContent = def?.name ?? o.id;
      const text = document.createElement('span'); text.className = 'up-text'; text.textContent = def?.text ?? '';
      b.append(key, name, text);
      if (o.completes.length) {
        const syn = document.createElement('span'); syn.className = 'up-syn'; syn.textContent = `SYNERGY · ${o.completes.join(', ')}`;
        b.append(syn);
      }
      b.addEventListener('click', () => this.choose(i));
      return b;
    }));
    const held = picked.map((id) => upgradeById(id)?.name).filter(Boolean);
    const syn = activeSynergies(picked).map((s) => s.name);
    if (this.have) this.have.textContent = held.length ? `YOUR BUILD: ${held.join(' · ')}${syn.length ? ` · ACTIVE: ${syn.join(', ')}` : ''}` : 'YOUR BUILD: NOTHING YET';
    this.root.hidden = false;
    (this.cards.querySelector('button') as HTMLElement | null)?.focus();
  }

  close(): void {
    if (this.root) this.root.hidden = true;
    this.offer = [];
    this.onPick = null;
  }

  private choose(i: number): void {
    const o = this.offer[i];
    const cb = this.onPick;
    if (!o || !cb) return;
    this.close();
    cb(o.id);
  }
}
