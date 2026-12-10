# SPEC 7: Game expansion, depth, completeness, polish (requirements)

Source: `.kiro/steering/opengame-jam.md`, SPEC 7. Facts about the game as it is: `docs/GAME_DESIGN_SNAPSHOT.md`.

SPEC 7 is the largest spec. It is delivered in four slices, each its own PR. Requirements are numbered by slice.

## Slice A: settings, accessibility foundation and onboarding (this PR)

A1. THE SYSTEM SHALL keep new local settings and progress in one versioned save (`chagy.profile`), SHALL migrate older or unknown versions without losing known fields, SHALL fall back to defaults on corrupt data, and SHALL NEVER store the player's OG recipe or anything built from it.

A2. THE SYSTEM SHALL let the player set master, music and effects volume from the Settings screen, applied at once and kept across visits. The existing sound on/off toggle SHALL keep working.

A3. THE SYSTEM SHALL let the player rebind these keys: move up, left, down and right, dash, melee, punch, jump, boost-hop, visor, vehicle, unbind, scrub glass, radio, camera shoulder, recenter camera and pause. Escape SHALL always pause and close menus, and weapon keys 1 to 7 and the arrow keys SHALL stay fixed.

A4. WHEN the player binds a key already used by another action, THE SYSTEM SHALL swap the two, so no action is ever left without a key and no two actions share one. Reset SHALL restore the defaults.

A5. THE SYSTEM SHALL provide a screen-shake setting. It SHALL default to off when the operating system asks for reduced motion, and SHALL otherwise default to on.

A6. THE SYSTEM SHALL provide a Credits screen listing what the game is built with, its third-party assets and their licences, accurately, and SHALL NOT credit anything the game does not use.

A7. WHEN a player starts their first run, THE SYSTEM SHALL teach move, aim and fire, dash and Time Debt in the first minute through short prompts that appear as the player acts, show the player's current keys for keyboard and mouse, and can be skipped at any time. It SHALL show only once unless replayed from Settings.

A8. THE SYSTEM SHALL make Settings reachable by mouse and keyboard from the title and pause menus, closable with Escape, and usable from 1024×640.

A9. THE SYSTEM SHALL keep gameplay, scoring and the leaderboard unchanged in this slice.

## Slice B: run structure and depth (next PR)
B1. Killing the final boss SHALL end any run in victory, and the results screen SHALL feed the leaderboard (SPEC 3).
B2. Each run SHALL offer 3 run missions with progress on the HUD and on the results screen.
B3. The player SHALL choose 1 of 3 build-defining upgrades at each tier-up, with synergies between them, and daily and challenge modifiers SHALL keep working.

## Slice C: meta progression (PR after)
C1. A persistent mission board SHALL grant soft currency and cosmetic unlocks. C2. A soft-currency shop SHALL sell cosmetics and starting-loadout options, with no real money and no chain. C3. Level and XP from `og.player.stats()` SHALL be shown in the menu (done in SPEC 3) and tied to unlocks.

## Slice D: feel and visual accessibility (last PR)
D1. Impact feedback and UI motion SHALL be consistent and respect the shake and reduced-motion settings. D2. Colour-blind-safe cues SHALL tell friendly from hostile fire without relying on colour alone. D3. Text SHALL stay readable at small window sizes.

## All slices
X1. THE SYSTEM SHALL pass `opengame check . --build` with no new finding and `scripts/forbidden-scan.mjs` with no hit.
X2. Every slice SHALL work with mouse and keyboard only, offline, and without any OpenGame feature.
