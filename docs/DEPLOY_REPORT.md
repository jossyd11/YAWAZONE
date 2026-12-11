# Deploy report

Written by `scripts/predeploy.mjs` on 2026-12-11 03:59 UTC. Commit 428ad2d. CLI 0.13.17.

Result: **READY for the owner to approve a deploy**.

## Steps

| Step | Result | Detail |
|---|---|---|
| Forbidden-content scan | pass | forbidden-scan: clean |
| File-name and reference lint | pass | lint-filenames: clean (28 asset names, 558 references checked) |
| opengame check . --build | pass | exit 0, 44 files, 3 accepted finding(s), 0 new |
| Build-output checks | pass | preempt: clean (44 files, 39 references checked in dist/) /   note: ice-server look-alike in assets/index-CZ4saNES.js: r.present.stun, e.stun, t.stun, n.stun, this.p.stun, r.stun (a property named stun; the PAKO present's stun time) |
| Size and file count | pass | 44 files, 13,651,877 bytes |
| Rehearsal: opengame deploy . --dry-run | pass | built, checked and packaged; nothing uploaded |

## Size and file count

| Item | Value | Limit | |
|---|---|---|---|
| Files | 44 | 25,000 | ok |
| Total bytes | 13,651,877 | 5,368,709,120 | ok |
| Largest file | 3,822,288 | 1,073,741,824 | ok |
| Longest path (bytes) | 53 | 768 | ok |
| Initial JavaScript, gzip (project budget) | 427,995 | 250,000 | over (known) |

### By type

| Type | Files | Bytes |
|---|---|---|
| .glb | 17 | 10,987,220 |
| .js | 6 | 1,622,072 |
| .png | 4 | 867,551 |
| .css | 2 | 56,556 |
| .woff2 | 4 | 43,744 |
| .woff | 4 | 41,224 |
| .html | 5 | 32,200 |
| .webmanifest | 1 | 675 |
| .svg | 1 | 635 |

### Largest files

| File | Bytes |
|---|---|
| assets/chagy-BW6llGYR.glb | 3,822,288 |
| assets/pako-Db9-kFNh.glb | 1,264,548 |
| assets/bld_shared_tower_walker_a_lod0-OS14UjKQ.glb | 965,564 |
| assets/squirrel-D3EL23Th.glb | 913,792 |
| og.png | 820,956 |
| assets/three-2eaKSUTx.js | 729,101 |
| assets/index-CZ4saNES.js | 722,529 |
| assets/veh_shared_crab_red_a_lod0-L0tSxjrJ.glb | 614,948 |

## Findings from `opengame check`

| Check | Where | Decision |
|---|---|---|
| outbound-origin | about.html:33 | accepted: A credit link on a static page. Nothing is fetched. Kept as a credit. |
| outbound-origin | about.html:34 | accepted: A credit link on a static page. Nothing is fetched. Kept as a credit. |
| ice-server | assets/index-CZ4saNES.js:2 | accepted: False positive: r.present.stun is the PAKO present ability's stun time (src/core/allies/pakoAbilities.ts). The game has no WebRTC code. |
