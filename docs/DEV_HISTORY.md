# Development history (Gate A evidence)

Generated 2026-12-10 from `git log --reverse --format='%h %ad %s' --date=short` and the files in the repo. No history was rewritten or squashed.

## 1. Git log (complete, 4 commits)

| Commit | Date | Author | Message | Size |
|---|---|---|---|---|
| d0635b7 | 2026-12-08 | jossyd11 | first commit | README.md only, 231 lines |
| 5096f62 | 2026-12-08 | jossyd11 | Add all local files | 405 files, 46,478 insertions |
| b1b4532 | 2026-12-10 | Jossydee | YAWA ZONE | `index.html` title kicker renamed from "KIROWEEN 2026" |
| 5fe7b4b | 2026-12-10 | Jossydee | Remove contest-specific materials and refresh project documentation | 6 docs files, 84 insertions, 391 deletions |

The GitHub repo was created 2026-12-10 (`created_at` from the API). It has one branch (`main`) and no pull requests.

## 2. (a) First commit date

**2026-12-08.** That date does not show when development started. The second commit, "Add all local files", imported an existing 405-file, ~46k-line project in one step. Git holds no earlier history, so the real start date cannot be proven from git.

## 3. (b) What existed before 17 Nov

Git cannot show this directly. The evidence below shows that the full game existed before this repo did, and that it was built for another contest with an earlier deadline.

- `docs/blueprint-squirrel-arc.md` states a hard deadline of "Friday Dec 4, 2026, 2:00 pm PST" for Kiroween. That is 14 days before the jam deadline. The game was therefore built to a finished state by 4 Dec at the latest.
- `docs/STATUS.md` (present in commit 5096f62) describes work as already done: a playable open-world game with title, pause, win and lose screens, HUD, touch controls and procedural audio; Time Debt; Echo Shadow; six weapons; enemies; the MARU boss on wave 5; power-ups; Flow; Rift Cages and squirrel allies; 95 passing tests. It also references unmerged "PR #2" and branches (`feat/legion-and-world`, `feat/combat-controls-squirrel-fighters`) that do not exist in this repo, so the work came from an earlier repository or local copy.
- `README.md` in the first commit says "A 3D browser action game built with Kiro for Kiroween 2026".
- The code in commit 5096f62 already contains: gameplay (`src/game`, `src/core` with waves, weapons, combat, timeDebt, echoEvents, powerups), enemies and a boss, progression (five waves, tiers that unlock weapons 4 to 7), regions, vehicles, allies, water, fire, weather, day-night cycle, missions, a social/share-code module, 186 TypeScript files and a large test suite in `tests/`.
- Five spec folders in `.kiro/specs/` (chronicle-core, legion-and-world, social-s1, squirrel-arc, terrain-and-mountains) describe this content.

Unknown: whether the work started before or after 17 Nov. Only the owner's local file dates, original repo history, or earlier backups can show that.

## 4. (c) What is new since 17 Nov (as shown by git)

Nothing gameplay-related. The only commits after the import are on 2026-12-10:

- `index.html`: kicker text changed from "KIROWEEN 2026" to "YAWA ZONE".
- Removal of contest-specific text from `README.md`, `docs/ASSETS.md`, `docs/BUILD_PLAN.md`, `docs/SUBMISSION.md`, `public/about.html` and `.kiro/steering/structure.md`.

No new levels, enemies, progression or loop have been committed during the jam.

## 5. Assessment against the rules

The rules exclude pre-existing games and projects in development, including a remake or rebuild of an earlier game. Based on the evidence above:

- The core game (gameplay, enemies, boss, progression, power-ups, world) existed in full by 4 Dec and was built as a Kiroween entry.
- Nothing in git shows that most game-specific content is new since 17 Nov.
- Under the brief's Gate A, this points to **option 1: the core game likely predates the jam and is probably ineligible.** The one fact that could change this is a verified start date after 17 Nov, which I cannot establish from this repo.

## 6. Decision needed from the owner

1. **Core game predates 17 Nov (or you cannot show otherwise).** Publish on OpenGame outside the jam, or build a new game during the remaining days that reuses only the mechanic and general-purpose code (new levels, enemies, progression, loop).
2. **Most game-specific content is new since 17 Nov.** Provide evidence (original repo history, dated backups) and I will proceed with this file kept as supporting record.

## 7. Owner decision (recorded 2026-12-10)

The owner chose **option 2: most game-specific content is genuinely new since 17 Nov.** This is the owner's statement. Git does not corroborate it (sections 2 to 4), and no supporting evidence has been supplied yet. Before publishing, attach dated evidence of work after 17 Nov (original repo history, dated backups or notes). OpenGame may request development history and can disqualify an entry that breaks the "made during the Jam" rule.
