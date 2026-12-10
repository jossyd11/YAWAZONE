import { ACTIONS, isAllowedKey, keyLabel, rebind, type ActionId } from '../core/input/keymap';
import { shakeEnabled } from '../core/profile/profile';
import type { SettingsStore } from '../game/settings';

const PROMPT = 'PRESS A KEY…';
const MSG_BAD_KEY = 'LETTERS AND SPACE ONLY. ESC CANCELS.';

/**
 * The Settings screen: volume, screen shake, key bindings, tutorial replay and the way to the Credits.
 * Every change is applied at once and saved. While it is open its keys do not reach the game (as with the
 * Music screen), and while a key is being captured the next key press goes to the binding, not to the game.
 */
export class SettingsUi {
  private readonly overlay = document.getElementById('settings-overlay') as HTMLElement | null;
  private readonly keysEl = document.getElementById('set-keys');
  private readonly status = document.getElementById('set-status');
  private readonly shakeBtn = document.getElementById('set-shake') as HTMLButtonElement | null;
  private readonly sliders: Array<{ id: 'master' | 'music' | 'sfx'; input: HTMLInputElement | null; out: HTMLElement | null }>;
  private readonly openers: HTMLElement[];
  private opener: HTMLElement | null = null;
  private capturing: ActionId | null = null;
  private readonly osReduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  constructor(
    private readonly store: SettingsStore,
    private readonly hooks: { replayTutorial(): void; openCredits(): void },
    openerIds: readonly string[] = ['btn-settings', 'btn-settings2'],
  ) {
    this.sliders = (['master', 'music', 'sfx'] as const).map((id) => ({ id, input: document.getElementById(`vol-${id}`) as HTMLInputElement | null, out: document.getElementById(`vol-${id}-out`) }));
    this.openers = openerIds.map((id) => document.getElementById(id)).filter((b): b is HTMLElement => !!b);
    for (const b of this.openers) b.addEventListener('click', () => this.open(b));
    document.getElementById('set-close')?.addEventListener('click', () => this.close());
    document.getElementById('set-credits')?.addEventListener('click', () => this.hooks.openCredits());
    document.getElementById('set-tutorial')?.addEventListener('click', () => { this.hooks.replayTutorial(); this.close(); });
    document.getElementById('set-keys-reset')?.addEventListener('click', () => { this.cancelCapture(); this.store.resetKeys(); this.say('KEYS RESET TO THE DEFAULTS'); });
    this.shakeBtn?.addEventListener('click', () => {
      const now = shakeEnabled(this.store.profile, this.osReduced.matches);
      this.store.update({ shake: !now });
    });
    for (const s of this.sliders) {
      s.input?.addEventListener('input', () => {
        const v = Math.min(1, Math.max(0, Number(s.input!.value) / 100));
        this.store.update({ volume: { ...this.store.profile.volume, [s.id]: v } });
      });
    }
    // capture: the next key press while binding goes to the binding. Escape cancels it. Otherwise Escape closes the screen.
    window.addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      if (this.capturing) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.code === 'Escape') { this.cancelCapture(); return; }
        if (e.repeat || ['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight'].includes(e.code)) return;
        if (!isAllowedKey(e.code)) { this.say(MSG_BAD_KEY); return; }
        const action = this.capturing;
        this.capturing = null;
        this.store.update({ keys: rebind(this.store.profile.keys, action, e.code) });
        this.say('');
        return;
      }
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      this.close();
    }, true);
    // every other key stops at the overlay, so it never reaches the game's window listeners (keyup is left alone)
    this.overlay?.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
    this.overlay?.addEventListener('chagy:overlay-closed', () => this.afterClose());
    this.osReduced.addEventListener('change', () => this.paint());
    this.store.onChange(() => this.paint());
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
    (document.getElementById('vol-master') ?? document.getElementById('set-close'))?.focus();
  }

  close(): void {
    if (!this.overlay || this.overlay.hidden) return;
    this.overlay.hidden = true;
    this.afterClose();
  }

  private afterClose(): void {
    this.cancelCapture();
    this.opener?.focus();
    this.opener = null;
  }

  private say(text: string): void {
    if (this.status) this.status.textContent = text;
  }

  private cancelCapture(): void {
    if (!this.capturing) return;
    this.capturing = null;
    this.say('');
    this.paint();
  }

  private paint(): void {
    const p = this.store.profile;
    for (const s of this.sliders) {
      const pct = Math.round(p.volume[s.id] * 100);
      if (s.input && s.input.value !== String(pct)) s.input.value = String(pct);
      s.input?.setAttribute('aria-valuetext', `${pct} percent`);
      if (s.out) s.out.textContent = `${pct}%`;
    }
    if (this.shakeBtn) {
      const on = shakeEnabled(p, this.osReduced.matches);
      this.shakeBtn.textContent = `SCREEN SHAKE: ${on ? 'ON' : 'OFF'}`;
      this.shakeBtn.setAttribute('aria-pressed', String(on));
    }
    if (!this.keysEl) return;
    const rows = ACTIONS.map((a) => {
      const row = document.createElement('div');
      row.className = 'set-key-row';
      const label = document.createElement('span');
      label.textContent = a.label;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ghost set-key';
      const waiting = this.capturing === a.id;
      btn.textContent = waiting ? PROMPT : keyLabel(p.keys[a.id]);
      btn.setAttribute('aria-label', `${a.label}: ${keyLabel(p.keys[a.id])}. Press to change.`);
      btn.setAttribute('aria-pressed', String(waiting));
      btn.addEventListener('click', () => {
        this.capturing = this.capturing === a.id ? null : a.id;
        this.say(this.capturing ? 'PRESS THE NEW KEY. ESC CANCELS.' : '');
        this.paint();
      });
      row.append(label, btn);
      return row;
    });
    this.keysEl.replaceChildren(...rows);
  }
}
