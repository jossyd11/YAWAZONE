# SPEC 8 tasks

Each ends with `bash /projects/sandbox/.og-cli/verify.sh`.

- [x] 8.1 Baseline "before": bytes, draw calls, throttled time to playable, soak (P1).
- [x] 8.2 `scripts/soak.cjs` with orphan detection and self-test; `scripts/leak-hunt.cjs` (P11).
- [x] 8.3 Fix what they found: dispose pizza and cage meshes, drop dead enemies from lookup tables, cap the idle bullet pool (P10).
- [x] 8.4 Graphics modes (Auto, High, Medium, Low), frame watch, per-tier caps, enemy ceiling, tests (P5, P6).
- [x] 8.5 Context loss, resize coalescing, pixel-ratio and fullscreen, `scripts/verify-resilience.cjs` (P7, P8, P9).
- [x] 8.6 Loading bar by bytes; squirrel and PAKO after the title; `scripts/verify-loading.cjs` (P2, P3).
- [x] 8.7 Bundle: reviewed, not changed (P4). See `docs/PERF_BASELINE.md`.
- [x] 8.8 "After" numbers, regression run of the earlier browser scripts, docs, PR (P1, P12).
