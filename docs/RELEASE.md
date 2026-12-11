# Release runbook

How a change gets from this repository to an OpenGame deploy, and what is checked on the way. Nothing here deploys by itself, and **a deploy or a publish always needs the owner's yes.**

## 1. After every change set

```
npm run og:check            # opengame check . --build, with the repair loop applied (scripts/og-check.mjs)
```

Exit 0 means the check passed and every finding was already read and accepted (`scripts/known-findings.json`). Anything else:

| What the finding says | What to do |
|---|---|
| `fault: game`, `certainty: certain` | Change the game with the smallest `fix`, run its `verify` command (usually `npm run build`), run the check again. |
| `fault: game`, `certainty: heuristic` | Read the `evidence` first. Change code only if it is real. Either way, log it in `docs/OG_FINDINGS.md` (`npm run og:check -- --log` appends the run). If it is a false positive, add it to `scripts/known-findings.json` with the row that explains it. |
| `fault: platform` | **Do not edit working code.** Follow `retry` (`now`, `later`, `after-fix`, `never`) and `retryAfterSeconds`. |
| `fault: unknown` | Wait and run again. Do not change code. |

Exit codes: 0 done, 1 a check refused the game, 2 fix the command or `opengame.json`, 3 sign in, 4 an allowance is used (wait), 5 OpenGame or the network (game is fine), 6 `opengame upgrade`, 7 not open to creators yet, 75 a media file is still being checked.

## 2. What is caught before OpenGame sees it

| OpenGame check | Our check | Where |
|---|---|---|
| `case-mismatch` | asset names are lowercase letters, digits, `.` `_` `-`; no names that differ only by case; every import, `src`, `href` and `url()` matches the file on disk exactly | `npm run lint:files` |
| `missing-import` | the same references, and every `import("./chunk.js")` and file the built page names, must exist | `npm run lint:files`, `npm run preempt` |
| `static_build_required` | `dist/index.html` exists, loads no source or dev-server file, names no local address | `npm run preempt` |
| `bare-import` | no built chunk imports a package by name (`from"three"`) | `npm run preempt` |
| `ice-server` | real WebRTC relay terms (`RTCPeerConnection`, `iceServers`, `stun:`, `turn:`) fail; a property merely called `stun` (PAKO's present) is noted as a look-alike | `npm run preempt` |

## 3. Hooks (`.kiro/hooks`)

| Hook | When | What |
|---|---|---|
| `opengame-check-on-manifest-save` | `opengame.json` is saved | `node scripts/og-check.mjs` |
| `forbidden-scan-on-config-save` | a config file or `index.html` is saved | `node scripts/forbidden-scan.mjs` |
| `predeploy-checks` | before any shell command that runs `opengame deploy`, `publish` or `submit` (a `--dry-run` passes) | `scripts/hook-predeploy.mjs`: runs step 4 below. Any failure blocks the command with the reasons. If all pass it answers "ask", so the owner has to confirm. |
| `asset-add-checks` | a file is created under `src/assets/` or `public/` | file-name lint, asset size budget, and a reminder to record the source and licence in `docs/ASSETS.md` |
| `core-tests-on-save` | core logic or a test is saved | `npm test` |

## 4. Before asking for approval

```
npm run predeploy                     # add -- --rehearse to also run: opengame deploy . --dry-run
```

Runs, in order: the forbidden-content scan; the file-name lint; `opengame check . --build` (a new finding fails it); the build-output checks; the size and file-count report (written to `docs/DEPLOY_REPORT.md`); and with `--rehearse`, a dry run that builds, checks and packages without uploading. Limits it reports against: 25,000 files, 5 GiB unpacked, 1 GiB for one file, 768 bytes per path. The project's own budget of 250 kB gzip of first-download JavaScript is reported as **over (known)**: see `docs/PERF_BASELINE.md`.

## 5. Deploying (owner approval at every arrow)

1. Owner says the build is wanted. Run `npm run predeploy -- --rehearse`. Show the owner `docs/DEPLOY_REPORT.md`.
2. Sign in only when the owner says "ready": `opengame login --json` prints an approval address and a code that lasts **10 minutes**. In this sandbox: `XDG_CONFIG_HOME=<dir> OPENGAME_CREDENTIAL_STORE=file`. Log out and revoke afterwards (`opengame logout`).
3. **Owner yes** → `opengame deploy . --json` (private preview; add `--wait` to stay until the checks finish). Read the findings. The deploy page shows review.
4. Owner plays the private preview all the way through.
5. **Owner yes** → publish from the deploy page, or `opengame deploy . --publish --track <track> --models <list> --sponsor <list>` (see `opengame jams <slug>` for tracks). A person may enter at most two games; the entry must show **published** status. Never run `publish` or `submit` without the owner's yes.

## 6. When something goes wrong

- A dropped upload resumes by itself (`OPENGAME_UPLOAD_RESUME_ROUNDS`, default 4). If it exits, run the command it prints.
- `upload_restarted`, `deploy_day_limited`, `upload_expired`: run the error's `next`, or `opengame deploy . --json --idempotency-key "retry-$(date +%s)"` (the same key resumes one deploy, a new key starts another).
- Exit 4: wait `retryAfterSeconds`, run the same command. Daily deploy limit is 5 and the jam entry limit is 2 (`opengame limits`).
- Exit 5 or `fault: platform`: no code change. Wait and retry as the finding says.
- `opengame status --watch` follows a running deploy. `opengame rollback` and `opengame unpublish` exist; use them only with the owner's yes.

## 7. What this pipeline does not do

It cannot check what OpenGame's review decides, whether the hosted game plays well, or the jam rules that need a person (genre track, asset rights). Those stay with the owner (`docs/SUBMISSION.md`).
