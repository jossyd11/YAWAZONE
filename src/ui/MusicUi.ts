import type { RadioService, RadioView } from '../platform/radioService';

/**
 * The Music screen and its small companions: the soundtrack choice (Original or OG Radio), the SDK's radio picker,
 * the now-playing line and the Play again button. Nothing here starts the radio: only the picker's own buttons and
 * the Play again button, both pressed by the player, do.
 *
 * While the screen is open the game gets no keyboard input from it, so the picker's keys (/, Space, N, P, S, R, -, =)
 * can never pause, resume or move the game. Escape closes the screen.
 */
export class MusicUi {
  private readonly overlay = document.getElementById('music-overlay') as HTMLElement | null;
  private readonly host = document.getElementById('music-picker');
  private readonly status = document.getElementById('music-status');
  private readonly closeBtn = document.getElementById('music-close') as HTMLButtonElement | null;
  private readonly originalBtn = document.getElementById('music-original') as HTMLButtonElement | null;
  private readonly radioBtn = document.getElementById('music-radio') as HTMLButtonElement | null;
  private readonly againInPanel = document.getElementById('music-again') as HTMLButtonElement | null;
  private readonly againFloating = document.getElementById('radio-again') as HTMLButtonElement | null;
  private readonly nowLine = document.getElementById('radio-now');
  private readonly openers: HTMLElement[];
  private opener: HTMLElement | null = null;

  constructor(
    private readonly radio: RadioService,
    private readonly setMusicSuppressed: (on: boolean) => void,
    openerIds: readonly string[] = ['btn-music', 'btn-music2'],
  ) {
    this.openers = openerIds.map((id) => document.getElementById(id)).filter((b): b is HTMLElement => !!b);
    for (const b of this.openers) b.addEventListener('click', () => this.open(b));
    this.closeBtn?.addEventListener('click', () => this.close());
    this.originalBtn?.addEventListener('click', () => this.radio.setSoundtrack('original'));
    this.radioBtn?.addEventListener('click', () => this.radio.setSoundtrack('radio'));
    for (const b of [this.againInPanel, this.againFloating]) b?.addEventListener('click', () => void this.radio.playAgain());

    // capture: Escape closes the screen before the game sees it (Escape also resumes a paused run)
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !this.isOpen) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      this.close();
    }, true);
    // bubble, on the overlay: every other key stops here and never reaches the game's window listeners.
    // (keyup is left alone: it only clears a key, so nothing can stay stuck.)
    this.overlay?.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
    // closed by the Android back button
    this.overlay?.addEventListener('chagy:overlay-closed', () => this.afterClose());

    this.radio.onView((v) => this.paint(v));
  }

  get isOpen(): boolean {
    return !!this.overlay && !this.overlay.hidden;
  }

  open(opener: HTMLElement | null = null): void {
    if (!this.overlay || !this.host || !this.radio.view.available) return;
    this.opener = opener;
    this.overlay.hidden = false;
    this.radio.mountPicker(this.host);
    this.closeBtn?.focus();
    this.paint(this.radio.view);
  }

  close(): void {
    if (!this.overlay || this.overlay.hidden) return;
    this.overlay.hidden = true;
    this.afterClose();
  }

  private afterClose(): void {
    this.radio.closePicker();
    this.host?.replaceChildren();
    this.opener?.focus();
    this.opener = null;
  }

  private paint(v: RadioView): void {
    for (const b of this.openers) b.hidden = !v.available;
    // the page stopped offering the radio while the screen was open
    if (!v.available && this.isOpen) this.close();

    this.originalBtn?.setAttribute('aria-pressed', String(v.soundtrack === 'original'));
    this.radioBtn?.setAttribute('aria-pressed', String(v.soundtrack === 'radio'));

    if (this.status) this.status.textContent = v.message ?? (v.nowPlaying ? `Now playing: ${v.nowPlaying}` : '');
    for (const b of [this.againInPanel, this.againFloating]) if (b) b.hidden = !v.offerPlayAgain;
    if (this.nowLine) {
      this.nowLine.hidden = !v.nowPlaying;
      this.nowLine.textContent = v.nowPlaying ?? '';
    }
    this.setMusicSuppressed(v.musicSuppressed);
  }
}
