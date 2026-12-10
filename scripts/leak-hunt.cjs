// Repeats one gameplay action at a time and reads three.js's geometry and texture counts after each repeat. A count that keeps
// climbing across the repeats means the action leaves GPU resources behind. Usage: node scripts/leak-hunt.cjs [action-name-part]
// finds which gameplay actions leave GPU geometries behind: repeats an action and reads three's geometry/texture counts
const http = require('http'); const fs = require('fs'); const path = require('path');
const { chromium } = require('playwright');
const path0 = require('path');
const ROOT = path0.resolve(__dirname, '..', 'dist');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split('?')[0]); const f = path.join(ROOT, u === '/' ? 'index.html' : u); if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--expose-gc'] });
  const ctx = await b.newContext({ viewport: { width: 800, height: 450 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => localStorage.setItem('chagy.profile', JSON.stringify({ v: 2, tutorialDone: true })));
  const page = await ctx.newPage();
  await page.goto(`http://127.0.0.1:${srv.address().port}/?debug`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__chagy && !document.getElementById('btn-start').disabled, null, { timeout: 180000 });
  await page.evaluate(() => document.getElementById('btn-start').click());
  await page.waitForFunction(() => window.__chagy.game.phase === 'playing', null, { timeout: 120000 });
  const only = process.argv[2];
  const res = await page.evaluate(async (only) => {
    const g = window.__chagy.game; const d = window.__chagy; const out = [];
    const count = () => { g.gr.render(); const i = g.gr.renderer.info; const uniq = new Set(); g.gr.scene.traverse((o) => { if (o.geometry) uniq.add(o.geometry); }); return { geo: i.memory.geometries, tex: i.memory.textures, sceneGeo: uniq.size }; };
    const tick = (n) => { for (let i = 0; i < n; i++) d.soakFrame(1 / 60); };
    const exp = (name, fn, reps = 6) => { if (only && !name.includes(only)) return; try { tick(60); const a = count(); const trace = []; for (let r = 0; r < reps; r++) { fn(r); tick(120); trace.push(count().geo); } const z = count(); out.push({ name, before: a.geo, after: z.geo, texBefore: a.tex, texAfter: z.tex, orphansAfter: z.geo - z.sceneGeo, trace: trace.join(',') }); } catch (e) { out.push({ name, err: String(e) }); } };
    exp('idle', () => {});
    exp('pickups', () => { d.dropPower('echo', 3, -3); d.dropPower('overclock', -3, -3); });
    exp('newrun', () => { d.kill(); tick(240); tick(1); });
    exp('enemies', () => { d.spawn('scrapper', 3, -6); d.spawn('drone', -3, -6); d.spawn('brute', 0, -8); });
    exp('spire', () => { d.shatter(0); }, 3);
    exp('rift', () => { d.spawnRift(); tick(60); d.clearRifts(); }, 3);
    exp('lightning', () => { d.lightning(0, -12); });
    exp('tornado', () => { d.tornado(0, -30); }, 2);
    exp('powers', () => { for (const p of ['echo', 'dilation', 'overclock', 'aegis', 'slipstream', 'nova']) d.givePower(p); });
    exp('vehicle', () => { d.enter && d.enter(); });
    exp('squirrel', () => { d.joinSquad && d.joinSquad(); });
    exp('gunship', () => { d.gunship && d.gunship(); });
    return out;
  }, only);
  for (const r of res) console.log(JSON.stringify(r));
  await b.close(); srv.close();
})().catch((e) => { console.error(e); srv.close(); process.exit(1); });
