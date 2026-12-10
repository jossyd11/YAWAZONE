import '@fontsource/orbitron/latin-700.css';
import '@fontsource/orbitron/latin-900.css';
import '@fontsource/rajdhani/latin-500.css';
import '@fontsource/rajdhani/latin-600.css';
import './style.css';
import { loadProgress } from './core/perf/loadProgress';
import { barPercent } from './core/perf/loadBar';
import { Game } from './game/Game';
import { FpsMeter } from './ui/FpsMeter';
import { PlatformShell } from './game/platformShell';
import { registerServiceWorker } from './game/serviceWorker';
import { DocPages } from './ui/DocPages';
import { createGameRadio, mountPickerForCheck, ogPortraitUrl, ogService, parseAvatar, watchPlayerAvatar } from './platform/og';
import { MusicUi } from './ui/MusicUi';
import { ChallengeUi } from './ui/ChallengeUi';
import { OgPortraits } from './ui/OgPortrait';
import { OgCompanion } from './render/og/OgCompanion';
import { OgToggle } from './ui/OgToggle';
import { createRunSubmitter } from './platform/runSubmitter';
import { RunSaveStatus } from './ui/RunSaveStatus';
import { LeaderboardUi } from './ui/LeaderboardUi';
import { LevelLine } from './ui/LevelLine';
import { SettingsStore } from './game/settings';
import { SettingsUi } from './ui/SettingsUi';
import { TutorialUi } from './ui/TutorialUi';
import { ShopUi } from './ui/ShopUi';
import { settleRun } from './core/meta/progress';
import { colorOf, itemById, loadoutUpgrade } from './core/meta/shop';
import { CreditsUi } from './ui/CreditsUi';

const canvas = document.getElementById('scene') as HTMLCanvasElement;
const loading = document.getElementById('loading')!;
const loadingText = document.getElementById('loading-text')!;

/** After this long the loading line says the connection is slow, so it never looks frozen (ms). */
const SLOW_HINT_MS = 12_000;

function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch {
    return false;
  }
}

/**
 * Resolves after the browser has painted, so a status line shows before a long synchronous step.
 * Capped by a timeout: hidden tabs pause animation frames, and loading must not wait on them.
 */
function nextPaint(): Promise<void> {
  return new Promise((r) => {
    const t = setTimeout(r, 150);
    requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); r(); }));
  });
}

/**
 * The loading bar. It follows the bytes of the files the title waits for (CHAGY, the squirrel, the first enemy models),
 * never moves backwards, and is at 90% while the world is built and 100% when the title is playable.
 * `stage('building')` and `finish()` set the last two steps.
 */
function trackProgress(): { stage: () => void; finish: () => void; stop: () => void } {
  const t0 = performance.now();
  const bar = document.getElementById('loading-bar');
  const fill = document.getElementById('loading-fill');
  let phase: 'downloading' | 'building' | 'done' = 'downloading';
  const show = (): void => {
    const pct = barPercent(phase, loadProgress.fraction());
    if (fill) fill.style.width = `${pct}%`;
    bar?.setAttribute('aria-valuenow', String(pct));
    const slow = performance.now() - t0 > SLOW_HINT_MS && phase === 'downloading' ? ' Slow connection, still loading.' : '';
    loadingText.textContent = phase === 'building' ? 'Building the world…' : `Rewinding the lab… ${pct}%${slow}`;
  };
  const off = loadProgress.onChange(show);
  const timer = setInterval(show, 1000); // the slow-connection note
  show();
  return {
    stage: () => { phase = 'building'; show(); },
    finish: () => { phase = 'done'; show(); },
    stop: () => { clearInterval(timer); off(); },
  };
}

async function boot(): Promise<void> {
  // OpenGame starts in the background and is never awaited: the first frame and the title do not
  // depend on it, and with no OpenGame page the game runs offline (src/platform/ogService.ts)
  void ogService.start();
  // About / Terms / Privacy work from the first paint, even while the game loads
  new DocPages();
  if (!webglAvailable()) {
    loading.classList.add('done');
    document.getElementById('nowebgl')!.hidden = false;
    return;
  }
  const progress = trackProgress();
  let background: (() => void) | null = null;
  try {
    const game = await Game.create(canvas, async () => {
      progress.stage();
      await nextPaint();
    });
    background = () => game.startBackgroundLoads();
    // the OpenGame page's mute and pause. Both replay the current state when registered.
    ogService.onHostMute((muted) => game.setHostMuted(muted));
    ogService.onHostPause((paused) => { if (paused) game.pauseForHost(); });
    // run events go through the SDK only (no other reporting service); failures are ignored
    // Leaderboards: the buttons exist only while the page offers them (never offline)
    const portraits = new OgPortraits(ogPortraitUrl);
    const boardsUi = new LeaderboardUi(ogService, () => portraits.url(64));
    const boardButtons = ['btn-boards-title', 'btn-boards'].map((id) => document.getElementById(id)).filter((b): b is HTMLElement => !!b);
    const syncBoardButtons = (): void => { for (const b of boardButtons) b.hidden = !ogService.has('leaderboards'); };
    for (const b of boardButtons) b.addEventListener('click', () => boardsUi.open(b));
    // the OpenGame level, when known, also unlocks shop items (the shop works without it)
    let ogLevel: number | null = null;
    let shopUi: ShopUi | null = null;
    const levelLine = new LevelLine(ogService, document.getElementById('title-level'), (l) => { ogLevel = l; shopUi?.refresh(); });
    const refreshLevel = (): void => { void levelLine.refresh(); };
    ogService.onModeChange(() => { syncBoardButtons(); refreshLevel(); });
    // a guest can sign in mid-game and the id can change: read the level again
    ogService.onPlayerChange(refreshLevel);
    void ogService.start().then(() => { syncBoardButtons(); refreshLevel(); });
    // the player's OG as a companion that follows CHAGY. The model code loads only when an OG arrives.
    const companion = new OgCompanion();
    game.sceneRoot.add(companion.root);
    const ogToggle = new OgToggle((on) => companion.setEnabled(on));
    companion.setEnabled(ogToggle.enabled);
    watchPlayerAvatar((avatar) => {
      ogToggle.setAvailable(avatar !== null);
      portraits.set(avatar);
      void companion.setAvatar(avatar);
    });
    // OG Radio: the OpenGame page plays it, so it exists only on OpenGame. It never starts by itself.
    // `?debug` can supply a stand-in radio (window.__ogRadioStub) to check this wiring where there is no OpenGame page.
    const stub = new URLSearchParams(location.search).has('debug') ? (window as unknown as { __ogRadioStub?: Parameters<typeof createGameRadio>[0] }).__ogRadioStub : undefined;
    const radioService = createGameRadio(stub);
    const musicUi = new MusicUi(radioService, (on) => game.setMusicSuppressed(on));
    // the page's own mute button: the radio is not asked to play while muted; offer Play again afterwards
    ogService.onHostMute((muted) => radioService.hostMuted(muted));
    // async challenges: a friend's invite code starts a challenge; "Challenge a friend" sends one
    const challengeUi = new ChallengeUi(ogService, { previewChallenge: (c) => game.previewChallenge(c), setPendingChallenge: (c) => game.setPendingChallenge(c), startChallenge: (c) => game.startChallenge(c) });
    void ogService.start().then(() => challengeUi.joinFromInvite());
    const saveStatus = new RunSaveStatus();
    const submitter = createRunSubmitter(ogService);
    game.onRunStart = ({ mode }) => {
      saveStatus.clear();
      challengeUi.runStarted();
      ogService.track('run_start', { mode });
    };
    // settings and progress are made below; the run-end handler reads them when a run ends
    let settleMeta: ((r: { won: boolean; kills: number; tier: number; freed: number; missionsDone: number; upgradesPicked: number; score: number; seconds: number }) => [string, string][]) | null = null;
    game.onRunEnd = ({ runId, mode, challengeCode, cause, score, kills, flow, freed, durationMs, tier, newPersonalBest, missionsDone, upgradesPicked }) => {
      challengeUi.runEnded({ challengeCode });
      ogService.track('run_end', { mode, result: cause, score, duration_ms: durationMs, level: tier });
      // the score goes to the board once; the line on the results screen shows how that went
      saveStatus.begin(runId);
      void submitter.submit(runId, { score, kills, tier, flow, freed, durationMs, mode, newPersonalBest }, (r) => {
        saveStatus.show(r);
        // the run is on the board now: read the player's XP again
        if (r.final && (r.state === 'saved' || r.state === 'new-best')) refreshLevel();
      });
      // coins and the mission board count this run; the rows go on the results screen
      return settleMeta?.({ won: cause === 'victory', kills, tier, freed, missionsDone, upgradesPicked, score, seconds: durationMs / 1000 }) ?? [];
    };
    // settings: volume, shake, key bindings. Applied at once and saved; storage that refuses only means this visit.
    let storage: Storage | null = null;
    try { storage = window.localStorage; } catch { storage = null; }
    const settings = new SettingsStore(storage);
    settings.onChange((p) => {
      game.applySettings(p);
      game.setMeta({ trail: colorOf(p.progress, 'trail'), crosshair: colorOf(p.progress, 'crosshair'), loadout: loadoutUpgrade(p.progress) });
    });
    settleMeta = (r) => {
      const s = settleRun(settings.profile.progress, r);
      settings.update({ progress: s.progress });
      const rows: [string, string][] = [['COINS EARNED', `+${s.runCoins}`]];
      for (const c of s.completed) rows.push([`BOARD DONE · ${c.label}`, `+${c.coins}${c.unlock ? ` · ${itemById(c.unlock)?.name ?? ''}` : ''}`]);
      rows.push(['COINS', s.progress.coins.toLocaleString('en-US')]);
      return rows;
    };
    shopUi = new ShopUi(settings, () => ogLevel);
    const credits = new CreditsUi();
    // first-run tutorial: shown on the first run, skippable, replayable from Settings
    const tutorial = new TutorialUi({
      keys: () => settings.profile.keys,
      touch: () => game.touching,
      quiet: (on) => { game.quietStartHint = on; },
      done: () => { if (!settings.profile.tutorialDone) settings.update({ tutorialDone: true }); },
    });
    if (!settings.profile.tutorialDone) game.quietStartHint = true;
    game.onFrame = (f) => { companion.update(f); tutorial.frame(f); };
    const runStartedBefore = game.onRunStart;
    game.onRunStart = (info) => {
      runStartedBefore?.(info);
      if (tutorial.running) tutorial.runStarted();
      else if (!settings.profile.tutorialDone) tutorial.start();
    };
    new SettingsUi(settings, { replayTutorial: () => tutorial.start(), openCredits: () => credits.open() });
    game.setReady();
    // back button, backgrounding, WebGL context loss and the platform flag
    const shell = new PlatformShell(game.shellHooks(), canvas);
    // offline play: production web builds cache the shell and models (dist/sw.js)
    registerServiceWorker(shell.info);
    const debug = new URLSearchParams(location.search).has('debug');
    if (debug) {
      (window as unknown as { __chagy: unknown }).__chagy = {
        ...game.debugApi(),
        og: ogService,
        companion,
        radio: radioService,
        mountRealPicker: mountPickerForCheck,
        music: musicUi,
        // check hook: draw any recipe as the companion (kept in memory, never saved)
        showOgRecipe: (look: string, character?: string) => companion.setAvatar(parseAvatar({ look, character })),
        parseOgRecipe: (look: string, character?: string) => parseAvatar({ look, character }),
      };
    }
    // the FPS and frame-time readout for device testing: ?debug, or a build with VITE_PERF_HUD=1
    if (debug || import.meta.env.VITE_PERF_HUD === '1') {
      const meter = new FpsMeter();
      (window as unknown as { __chagyPerf: () => unknown }).__chagyPerf = () => meter.snapshot();
    }
  } catch (err) {
    progress.stop();
    console.error(err);
    loadingText.textContent = 'Failed to load. Reload the page to retry.';
    return;
  }
  progress.finish();
  progress.stop();
  loading.classList.add('done');
  // the title scene is up and the start button works: tell OpenGame the game is playable (sent once), then fetch what the title did not need
  void nextPaint().then(() => { ogService.ready(); background?.(); });
}

void boot();
