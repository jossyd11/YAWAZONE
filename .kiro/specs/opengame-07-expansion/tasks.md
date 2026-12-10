# SPEC 7: Expansion (tasks)

Each task ends with `bash /projects/sandbox/.og-cli/verify.sh`.

## Slice A: settings, accessibility foundation, onboarding
- [x] A.1 `profile.ts`: versioned save, migration, clamping, tests (A1).
- [x] A.2 `keymap.ts`, `Input` translation, tests (A3, A4).
- [x] A.3 Audio levels: `AudioEngine.setLevels`, tests (A2).
- [x] A.4 Shake setting (A5).
- [x] A.5 Settings screen: volume, shake, controls and rebinding, replay tutorial (A2, A3, A5, A8).
- [x] A.6 Credits screen (A6).
- [x] A.7 Tutorial: pure state machine, `Game.onFrame` probe, prompt UI (A7).
- [x] A.8 Browser verification at 1280×720 and 1024×640 (A1 to A9).
- [x] A.9 Docs, findings, PR.

## Slice B: run structure and depth
- [x] B.1 `core/run/upgrades.ts`: 7 upgrades, 5 synergies, seeded offer of 3, tests (B3).
- [x] B.2 `core/run/runMissions.ts`: 3 missions per run, one per group, seeded, paid once, tests (B2).
- [x] B.3 Game wiring: multipliers beside (not inside) the Daily modifiers, max-health getter, tier-up hook, picker holds the game (B3).
- [x] B.4 UI: picker (click, tap or keys 1 to 3), HUD mission list, results rows (B2, B3).
- [x] B.5 Final boss ends every run in victory (B1).
- [x] B.6 Browser verification: `.og-cli/verify-slice-b.cjs`.
## Slice C: meta progression
- [x] C.1 Profile v2 with `progress` and a 1 to 2 migration, tests (C1).
- [x] C.2 `core/meta/board.ts`: 3 persistent goals, seeded refills, one payment per goal, tests (C1).
- [x] C.3 `core/meta/shop.ts` and `progress.ts`: coins, items, level gate (OpenGame level or local rank), per-run pay, tests (C2, C3).
- [x] C.4 Game: dash trail colour, crosshair colour, starting upgrade for normal runs only; results rows.
- [x] C.5 Shop and mission board screen, title button with the coin count.
- [x] C.6 Browser verification: `.og-cli/verify-slice-c.cjs`.
## Slice D: feel and visual accessibility
- [x] D.1 `core/feel/motion.ts`: one motion policy from the shake setting and the system's reduced-motion request, tests (D1).
- [x] D.2 Apply it: camera kicks, HUD jitter, hit-stop length, `body.calm` for UI animation (D1).
- [x] D.3 Hostile fire is a diamond, friendly fire a streak; crosshair states differ by line style (D2).
- [x] D.4 Text floor of 11px (`--fs-min`) and layout fixes at 1024x640, 800x500 and 844x390 touch (D3).
- [x] D.5 Browser verification: `.og-cli/verify-slice-d.cjs`, `audit-text.cjs`.
