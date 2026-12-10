/**
 * "YOUR OG: ON/OFF" on the title and pause menus. The buttons exist only while the player has an OG.
 * The only thing saved is the choice itself, as '1' or '0' under `chagy.og`. Never the OG, never its recipe.
 */
export const OG_PREF_KEY = 'chagy.og';

function readPref(): boolean {
  try {
    return localStorage.getItem(OG_PREF_KEY) !== '0'; // on unless the player turned it off
  } catch {
    return true;
  }
}

function writePref(on: boolean): void {
  try {
    localStorage.setItem(OG_PREF_KEY, on ? '1' : '0');
  } catch {
    /* storage unavailable: the choice lasts for this visit */
  }
}

export class OgToggle {
  private on = readPref();
  private available = false;
  private readonly buttons: HTMLButtonElement[];

  constructor(private readonly onChange: (on: boolean) => void, ids: readonly string[] = ['btn-og', 'btn-og2']) {
    this.buttons = ids.map((id) => document.getElementById(id)).filter((b): b is HTMLButtonElement => b instanceof HTMLButtonElement);
    for (const b of this.buttons) {
      b.addEventListener('click', () => {
        this.on = !this.on;
        writePref(this.on);
        this.paint();
        this.onChange(this.on);
      });
    }
    this.paint();
  }

  get enabled(): boolean {
    return this.on;
  }

  setAvailable(available: boolean): void {
    this.available = available;
    this.paint();
  }

  private paint(): void {
    for (const b of this.buttons) {
      b.hidden = !this.available;
      b.textContent = `YOUR OG: ${this.on ? 'ON' : 'OFF'}`;
      b.setAttribute('aria-pressed', String(this.on));
    }
  }
}
