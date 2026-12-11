# SPEC 9 design

Pure logic lives in `scripts/lib/release.mjs` and `scripts/lib/preempt.mjs` (with `.d.mts` types), so it is tested by vitest (`tests/release.test.ts`). The scripts are thin: `og-check.mjs` (repair loop), `lint-filenames.mjs`, `preempt.mjs` (built folder), `predeploy.mjs` (orchestrator, writes `docs/DEPLOY_REPORT.md`), `hook-predeploy.mjs` (the Kiro hook). `tests/preemptCli.test.ts` builds small broken sites in a temp folder and runs `preempt.mjs` on them.

Decisions:
- A finding's identity is its check, file (build hashes and built-file line numbers removed) and text. That keeps a hash change from reopening an accepted finding while a moved line in `about.html` does.
- The hook never lets a deploy through silently: pass means "ask". Block means exit 2 with reasons.
- A `--dry-run` deploy passes the hook, since it uploads nothing. It is the rehearsal.
- The forbidden-content scan's own output quotes the term it found, so the report names only the file, line and rule. Otherwise the report would fail the next scan.
- `ice-server`: the OpenGame check is heuristic and flags a property called `stun`. Ours separates real WebRTC terms (fail) from that look-alike (note). The game was not changed for the look-alike.
