// Soak test for SPEC 8: steps the simulation for N minutes of game time (default 30) without drawing, driven by synthetic
// keyboard and mouse input, and records per minute: JS heap after a forced GC, three.js geometry / texture / program counts,
// scene children, and the sizes of the per-run collections. Draws one real frame each minute so shader programs and
// textures are exercised too.
//
// What it does NOT test: GPU memory, and per-frame drawing cost (the sandbox has no GPU, see docs/PERF_BASELINE.md).
//
// Usage: npm run build && node scripts/soak.cjs [--minutes=30] [--json=out.json]
// Needs `playwright` (NODE_PATH) and PLAYWRIGHT_BROWSERS_PATH.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const ROOT = path.resolve(arg('dist', path.join(__dirname, '..', 'dist')));
const MINUTES = Number(arg('minutes', 30));
const JSON_OUT = arg('json', '');
const SEED = Number(arg('seed', 12345));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  const file = path.join(ROOT, url === '/' ? 'index.html' : url);
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

// runs in the page: drives one simulated minute, returns what happened
function driveMinute(minute) {
  const g = window.__chagy.game;
  const S = (window.__soak = window.__soak || { t: 0, runs: 1, seed: window.__soakSeed, keys: new Set(), nextTurn: 0, nextWeapon: 0, nextDash: 0, mouse: false, deaths: 0, runT: 0, maru: false });
  const rnd = () => { S.seed = (Math.imul(S.seed, 1664525) + 1013904223) >>> 0; return S.seed / 4294967296; };
  const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true }));
  const steps = 3600; const dt = 1 / 60;
  for (let i = 0; i < steps; i++) {
    S.t += dt; S.runT += dt;
    if (g.phase === 'ended') { S.runs++; S.runT = 0; S.maru = false; S.tierDone = false; S.ending = false; S.mouse = false; }
    if (S.t >= S.nextTurn) {
      for (const c of S.keys) key('keyup', c); S.keys.clear();
      const dirs = [['KeyW'], ['KeyS'], ['KeyA'], ['KeyD'], ['KeyW', 'KeyD'], ['KeyW', 'KeyA'], ['KeyS', 'KeyD'], ['KeyS', 'KeyA'], []];
      for (const c of dirs[Math.floor(rnd() * dirs.length)]) { S.keys.add(c); key('keydown', c); }
      window.dispatchEvent(new PointerEvent('pointermove', { clientX: 200 + rnd() * 880, clientY: 100 + rnd() * 500, pointerType: 'mouse', bubbles: true }));
      S.nextTurn = S.t + 0.4 + rnd() * 1.2;
    }
    if (!S.mouse && g.phase === 'playing') { window.dispatchEvent(new PointerEvent('pointerdown', { button: 0, buttons: 1, clientX: 640, clientY: 300, pointerType: 'mouse', bubbles: true })); S.mouse = true; }
    if (S.t >= S.nextWeapon) { const c = 'Digit' + (1 + Math.floor(rnd() * 7)); key('keydown', c); key('keyup', c); S.nextWeapon = S.t + 3 + rnd() * 5; }
    if (S.t >= S.nextDash) { key('keydown', 'Space'); key('keyup', 'Space'); S.nextDash = S.t + 1.5 + rnd() * 3; }
    if (g.phase === 'playing') {
      if (!g.p.dead) g.p.hp = g.maxHp; // the soak is about memory, not survival
      if (g.debt.value > 60) g.debt.value = 60;
      // each run is cut to about three and a half minutes so that run starts and ends (resetWorld, results) are exercised many times:
      // at 40 s the first tier-up (the upgrade picker), at 90 s the late game and the boss, then the run ends by the boss
      // (every other run) or by dying
      if (S.runT > 40 && !S.tierDone) { S.tierDone = true; g.stats.kills = Math.max(g.stats.kills, 24); g.bumpTier(); }
      if (S.runT > 90 && !S.maru) { S.maru = true; window.__chagy.setTier(4); g.p.x = 92; g.p.z = -62; }
      if (S.maru && !S.ending) {
        const b = g.enemies.find((e) => e.kind === 'maru');
        if (S.runs % 2 === 0 && b && !b.spawning && b.invuln <= 0) { S.ending = true; window.__chagy.damageBoss(1e6); }
        else if (S.runT > 200) { S.ending = true; window.__chagy.kill(); }
      }
      if (Math.floor(S.t) % 180 === 0 && Math.abs(S.t - Math.floor(S.t)) < dt) { try { window.__chagy.givePower(['echo', 'dilation', 'overclock', 'aegis', 'slipstream', 'nova'][Math.floor(rnd() * 6)]); } catch (e) { /* ignore */ } }
    }
    window.__chagy.soakFrame(dt);
    // a real frame every ten seconds, with the camera following, so what the player walks past is drawn (and uploaded) as in play
    if (i % 600 === 599) { g.visuals(0.016); g.gr.render(); }
  }
  return { simMinutes: minute + 1, runs: S.runs };
}

function measure() {
  const g = window.__chagy.game;
  if (window.gc) window.gc();
  const info = g.gr.renderer.info;
  g.gr.render(); // one real frame: programs and textures get used
  let meshes = 0; g.gr.scene.traverse((o) => { if (o.isMesh) meshes++; });
  const inScene = new Set(); g.gr.scene.traverse((o) => { if (o.geometry) inScene.add(o.geometry); });
  const hist = {}; for (const x of inScene) { const k = `${x.type}:${x.attributes.position ? x.attributes.position.count : 0}:${x.index ? x.index.count : 0}`; hist[k] = (hist[k] || 0) + 1; }
  const orphanList = window.__geoAlive ? [...window.__geoAlive].filter((x) => !inScene.has(x)) : [];
  const orphanTypes = {}; for (const x of orphanList) { const k = `${x.type}:${x.attributes.position ? x.attributes.position.count : 0}`; orphanTypes[k] = (orphanTypes[k] || 0) + 1; }
  return {
    spawnSites: { ...window.__spawnSites }, geoHist: hist, orphans: orphanList.length, orphanTypes, sceneGeos: inScene.size, tracked: window.__geoAlive ? window.__geoAlive.size : -1,
    heapMb: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1),
    geometries: info.memory.geometries, textures: info.memory.textures, programs: info.programs ? info.programs.length : -1, meshes,
    ...window.__chagy.soakCounts(), phase: g.phase,
  };
}

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--expose-gc', '--enable-precise-memory-info'] });
  const ctx = await browser.newContext({ viewport: { width: 800, height: 450 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { localStorage.setItem('chagy.profile', JSON.stringify({ v: 2, tutorialDone: true })); } catch (e) { /* ignore */ } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(0);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  await page.goto(`${origin}/?debug`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__chagy && !document.getElementById('btn-start').disabled, null, { timeout: 180000 });
  await page.evaluate(() => document.getElementById('btn-start').click());
  await page.waitForFunction(() => window.__chagy.game.phase === 'playing', null, { timeout: 120000 });
  await page.evaluate((seed) => {
    window.__soakSeed = seed;
    // where enemies come from, by the code that asked for them (positions in the built file), so a pile-up can be traced
    const g = window.__chagy.game; const orig = g.spawnEnemy.bind(g); window.__spawnSites = {};
    g.spawnEnemy = (kind, x, z, mode) => { const st = (new Error().stack || '').split('\n').slice(2, 3).map((l) => l.trim().replace(/^at /, '').replace(/https?:\/\/[^/]+/, '')).join(''); const k = `${mode || 'hunt'} ${st}`; window.__spawnSites[k] = (window.__spawnSites[k] || 0) + 1; return orig(kind, x, z, mode); };
  }, SEED);
  // track every geometry three.js uploads, until it is disposed. One that is still tracked but no longer in the scene was
  // thrown away without being disposed: that is a GPU memory leak, whatever the counters say.
  await page.evaluate(() => {
    const g = window.__chagy.game; let any; g.gr.scene.traverse((o) => { if (!any && o.geometry) any = o.geometry; });
    const proto = Object.getPrototypeOf(any); const orig = proto.addEventListener;
    window.__geoAlive = new Set();
    proto.addEventListener = function (type, fn) {
      if (type === 'dispose' && this.isBufferGeometry && !window.__geoAlive.has(this)) { window.__geoAlive.add(this); const self = this; orig.call(this, 'dispose', function () { window.__geoAlive.delete(self); }); }
      return orig.apply(this, arguments);
    };
  });
  // self-test of the detector: upload a geometry, drop it from the scene without disposing it, and expect to see it
  const selfTest = await page.evaluate(() => {
    const g = window.__chagy.game; let src;
    g.gr.scene.traverse((o) => { if (!src && o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o.visible && o.geometry.attributes.position) src = o; });
    const leaked = src.clone(); leaked.geometry = src.geometry.clone(); leaked.frustumCulled = false; leaked.visible = true;
    g.gr.scene.add(leaked); g.gr.render(); g.gr.scene.remove(leaked); // thrown away, never disposed
    const inScene = new Set(); g.gr.scene.traverse((o) => { if (o.geometry) inScene.add(o.geometry); });
    const seen = window.__geoAlive.has(leaked.geometry) && !inScene.has(leaked.geometry) ? 1 : 0;
    leaked.geometry.dispose(); // clean up, so the real run starts without it
    return seen;
  });
  // warm-up: look at every part of the map once, so landmarks, trees and other things that are built the first time they
  // are seen are counted before the soak starts. Growth after this is not exploration.
  const seen = await page.evaluate(() => {
    const g = window.__chagy.game; const d = window.__chagy;
    const half = 130; let n = 0;
    for (let x = -half; x <= half; x += 40) for (let z = -half; z <= half; z += 40) {
      d.teleport(x, z);
      for (let i = 0; i < 20; i++) d.soakFrame(1 / 60);
      g.visuals(0.016); g.gr.render(); n++;
    }
    d.teleport(0, 0); g.p.x = 0; g.p.z = 0;
    return n;
  });
  console.log(`warm-up: looked at ${seen} places`);
  const rows = [];
  const t0 = Date.now();
  const first = await page.evaluate(measure);
  rows.push({ minute: 0, ...first });
  console.log('min  heapMB  geom  tex  prog  meshes  bullets pool  enem  corps pick  ramCd sqCd  taunt echo  swarm scene  runs sceneGeo tracked');
  for (let m = 0; m < MINUTES; m++) {
    const r = await page.evaluate(driveMinute, m);
    const x = await page.evaluate(measure);
    rows.push({ minute: m + 1, runs: r.runs, ...x });
    console.log([String(m + 1).padStart(3), String(x.heapMb).padStart(7), String(x.geometries).padStart(5), String(x.textures).padStart(4), String(x.programs).padStart(5), String(x.meshes).padStart(7), String(x.bullets).padStart(7), String(x.bulletPool).padStart(5), String(x.enemies).padStart(5), String(x.corpses).padStart(5), String(x.pickups).padStart(5), String(x.ramCd).padStart(6), String(x.squirrelStrikeCd).padStart(5), String(x.taunted).padStart(6), String(x.echoPending).padStart(5), String(x.swarms).padStart(6), String(x.sceneChildren).padStart(5), String(r.runs).padStart(5), String(x.sceneGeos).padStart(8), String(x.tracked).padStart(7)].join(' '));
  }
  // verdict. Heap: slope after a 5 minute warm-up. GPU-object counts rise while new kinds of things are seen for the first
  // time, so they are judged by their high-water mark: the highest value in the last third of the run must not beat the
  // highest value in the middle third by more than a small allowance. Collections must stay under fixed ceilings.
  const tail = rows.filter((r) => r.minute >= Math.min(5, MINUTES - 1));
  const n = tail.length; const mx = tail.reduce((a, r) => a + r.minute, 0) / n; const my = tail.reduce((a, r) => a + r.heapMb, 0) / n;
  const slope = n > 2 ? tail.reduce((a, r) => a + (r.minute - mx) * (r.heapMb - my), 0) / tail.reduce((a, r) => a + (r.minute - mx) ** 2, 0) : 0;
  const third = Math.max(1, Math.floor(MINUTES / 3));
  const mid = rows.filter((r) => r.minute > third && r.minute <= 2 * third);
  const last = rows.filter((r) => r.minute > 2 * third);
  const hw = (set, k) => Math.max(...set.map((r) => r[k]));
  const ALLOW = { textures: 10, programs: 6, meshes: 40, sceneChildren: 15 };
  const CEIL = { bullets: 240, bulletPool: 96, enemies: 40, corpses: 60, pickups: 60, ramCd: 60, squirrelStrikeCd: 60, taunted: 60, echoPending: 400, thunderQueue: 100, strikes: 100, alerts: 400, swarms: 40 };
  const checks = [{ name: 'heap slope under 1 MB per minute', value: +slope.toFixed(3), ok: slope < 1 }];
  for (const [k, allow] of Object.entries(ALLOW)) { const g = hw(last, k) - hw(mid, k); checks.push({ name: `${k}: high-water growth, last third vs middle third (allowance ${allow})`, value: g, ok: g <= allow }); }
  for (const [k, ceil] of Object.entries(CEIL)) { const m = Math.max(...rows.map((r) => r[k])); checks.push({ name: `${k} peak under ${ceil}`, value: m, ok: m <= ceil }); }
  const lastRow = rows[rows.length - 1];
  // The raw geometry count is not a leak test: it follows what is alive (a field of 26 robots holds about 100 geometries more than an empty one).
  // The leak test is the orphan count: uploaded, no longer in the scene, never disposed.
  const orphanPeak = Math.max(...rows.map((r) => r.orphans));
  checks.push({ name: 'geometries thrown away without being disposed (orphans), peak, allowance 3', value: orphanPeak, ok: orphanPeak <= 3 });
  checks.push({ name: 'detector self-test: a deliberately leaked geometry was seen', value: selfTest, ok: selfTest >= 1 });
  checks.push({ name: 'no page errors', value: errors.length, ok: errors.length === 0 });
  const out = {
    minutes: MINUTES, wallSeconds: Math.round((Date.now() - t0) / 1000), runsStarted: rows[rows.length - 1].runs,
    heapSlopeMbPerMin: +slope.toFixed(3), heapStartMb: rows[0].heapMb, heapEndMb: rows[rows.length - 1].heapMb,
    geometries: { start: rows[0].geometries, end: rows[rows.length - 1].geometries, peak: Math.max(...rows.map((r) => r.geometries)) },
    textures: { start: rows[0].textures, end: rows[rows.length - 1].textures, peak: Math.max(...rows.map((r) => r.textures)) },
    programs: { start: rows[0].programs, end: rows[rows.length - 1].programs, peak: Math.max(...rows.map((r) => r.programs)) },
    orphansAtEnd: lastRow.orphans, orphanTypesAtEnd: lastRow.orphanTypes,
    checks, errors: errors.slice(0, 5),
  };
  { const a = rows[Math.min(3, rows.length - 1)].geoHist, z = rows[rows.length - 1].geoHist; const d = Object.keys({ ...a, ...z }).map((k) => [k, (z[k] || 0) - (a[k] || 0)]).filter((x) => x[1] !== 0).sort((p, q) => Math.abs(q[1]) - Math.abs(p[1])).slice(0, 12); console.log('geometry kinds that changed most between minute 3 and the end (type:vertices:indices, change):'); for (const [k, v] of d) console.log('   ', k, v); }
  for (const c of checks) console.log(`${c.ok ? 'PASS' : 'FAIL'} ${c.name} :: ${c.value}`);
  out.pass = checks.every((c) => c.ok);
  console.log(JSON.stringify(out, null, 2));
  if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify({ summary: out, rows }, null, 2));
  await browser.close(); server.close();
  process.exitCode = out.pass ? 0 : 1;
})().catch((e) => { console.error('SOAK ERROR', e); server.close(); process.exit(1); });
