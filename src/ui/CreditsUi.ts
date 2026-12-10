/** The Credits screen. Plain text in `index.html`; this only opens and closes it. Escape closes it. */
export class CreditsUi {
  private readonly overlay = document.getElementById('credits-overlay') as HTMLElement | null;
  private opener: HTMLElement | null = null;

  constructor() {
    document.getElementById('credits-close')?.addEventListener('click', () => this.close());
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !this.isOpen) return;
      e.preventDefault();
      e.stopImmediatePropagation(); // before the Settings screen below it sees the same key
      this.close();
    }, true);
    this.overlay?.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
    this.overlay?.addEventListener('chagy:overlay-closed', () => this.afterClose());
  }

  get isOpen(): boolean {
    return !!this.overlay && !this.overlay.hidden;
  }

  open(opener: HTMLElement | null = document.activeElement as HTMLElement | null): void {
    if (!this.overlay) return;
    this.opener = opener;
    this.overlay.hidden = false;
    document.getElementById('credits-close')?.focus();
  }

  close(): void {
    if (!this.overlay || this.overlay.hidden) return;
    this.overlay.hidden = true;
    this.afterClose();
  }

  private afterClose(): void {
    this.opener?.focus();
    this.opener = null;
  }
}
