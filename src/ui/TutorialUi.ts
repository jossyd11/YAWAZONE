import { actionKeyLabel, type Bindings } from '../core/input/keymap';
import { observe, skip, startTutorial, stepNumber, STEPS, type Probe, type StepId, type TutorialState } from '../core/tutorial/tutorial';

/** The words for each step. Pure, so it can be tested. Keys are shown as the player has them bound. */
export function stepText(step: StepId, keys: Readonly<Bindings>, touch: boolean): string {
  switch (step) {
    case 'move':
      return touch ? 'DRAG THE LEFT STICK TO WALK' : `WALK WITH ${['moveUp', 'moveLeft', 'moveDown', 'moveRight'].map((a) => actionKeyLabel(keys, a as keyof Bindings)).join(' ')}`;
    case 'weapon':
      return touch ? 'TAP A WEAPON BUTTON' : 'PRESS 1 TO MATERIALIZE A WEAPON';
    case 'fire':
      return touch ? 'TAP FIRE' : 'CLICK TO FIRE';
    case 'dash':
      return touch ? 'TAP DASH' : `PRESS ${actionKeyLabel(keys, 'dash')} TO DASH`;
    case 'debt':
      return 'EVERY WEAPON ADDS TIME DEBT. KEEP THE DEBT BAR LOW';
  }
}

/**
 * The first-run prompt. It shows one step at a time at the top of the screen, moves on when the player does the
 * thing, and can be skipped with the button or Backspace. It only reads the game; it never changes it.
 */
export class TutorialUi {
  private readonly root = document.getElementById('tutorial');
  private readonly stepEl = document.getElementById('tut-step');
  private readonly textEl = document.getElementById('tut-text');
  private state: TutorialState | null = null;
  private lastShown = '';

  constructor(
    private readonly deps: {
      keys: () => Bindings;
      touch: () => boolean;
      /** Called once when the tutorial ends, finished or skipped. */
      done: () => void;
      /** Tells the game the plain run-start hint can be left out (or put back). */
      quiet: (on: boolean) => void;
    },
  ) {
    document.getElementById('tut-skip')?.addEventListener('click', () => this.skip());
    window.addEventListener('keydown', (e) => {
      if (!this.state || e.code !== 'Backspace' || e.repeat) return;
      if (!document.body.classList.contains('playing')) return;
      e.preventDefault();
      this.skip();
    });
  }

  get running(): boolean {
    return this.state !== null;
  }

  /** Begins (or restarts) the tutorial. It is shown from the next run frame. */
  start(): void {
    this.state = startTutorial();
    this.deps.quiet(true);
    this.render();
  }

  /** Call every frame with the game's frame data. */
  frame(f: { dt: number; active: boolean; x: number; z: number; probe: { armed: boolean; shots: number; dashes: number } }): void {
    if (!this.state) return;
    const probe: Probe = { active: f.active, x: f.x, z: f.z, ...f.probe };
    const before = this.state;
    const after = observe(before, probe, f.dt);
    if (after !== before) {
      this.state = after;
      if (after.step === null) { this.finish(); return; }
    }
    this.render();
  }

  /** A new run began: a restarted run starts the steps again if the tutorial is still running. */
  runStarted(): void {
    if (this.state) { this.state = startTutorial(); this.render(); }
  }

  skip(): void {
    if (!this.state) return;
    this.state = skip(this.state);
    this.finish();
  }

  private finish(): void {
    this.state = null;
    this.root && (this.root.hidden = true);
    this.lastShown = '';
    this.deps.quiet(false);
    this.deps.done();
  }

  private render(): void {
    if (!this.root || !this.state || this.state.step === null) return;
    const playing = document.body.classList.contains('playing');
    this.root.hidden = !playing;
    const text = stepText(this.state.step, this.deps.keys(), this.deps.touch());
    const label = `${stepNumber(this.state)}/${STEPS.length}`;
    const key = `${label}|${text}`;
    if (key === this.lastShown) return;
    this.lastShown = key;
    if (this.stepEl) this.stepEl.textContent = label;
    if (this.textEl) this.textEl.textContent = text;
  }
}
