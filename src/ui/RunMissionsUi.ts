import type { MissionProgress } from '../core/run/runMissions';

/** The three run missions on the HUD. Only changes the page when the text changes. */
export class RunMissionsUi {
  private readonly root = document.getElementById('runmissions');
  private last = '';

  render(list: readonly MissionProgress[]): void {
    if (!this.root) return;
    const key = list.map((m) => `${m.id}:${m.value}:${m.done ? 1 : 0}`).join('|');
    if (key === this.last) return;
    this.last = key;
    this.root.hidden = list.length === 0;
    this.root.replaceChildren(...list.map((m) => {
      const row = document.createElement('div');
      row.className = m.done ? 'rm done' : 'rm';
      const full = document.createElement('span'); full.className = 'rm-full'; full.textContent = m.label;
      const short = document.createElement('span'); short.className = 'rm-short'; short.textContent = m.short;
      row.append(full, short);
      const n = document.createElement('b');
      n.textContent = m.done ? 'DONE' : `${m.value}/${m.goal}`;
      row.append(n);
      return row;
    }));
  }

  hide(): void {
    this.last = '';
    if (this.root) { this.root.hidden = true; this.root.replaceChildren(); }
  }
}
