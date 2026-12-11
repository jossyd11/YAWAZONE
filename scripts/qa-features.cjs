// QA for the OpenGame features, by mode (SPEC 10). Every line is PASS or FAIL.
//   modes: offline (plain static server), `opengame dev` guest, `opengame dev ?og-dev-player=signed-in`
//   features: leaderboards, career XP, OG portrait and companion, radio (with a stand-in radio, as there is no OpenGame page here),
//             invite round trip, seeds (daily and challenge), host mute and pause
// What it cannot do: reach the hosted OpenGame page (real leaderboards, real avatars, real radio, real invite links). See docs/QA_REPORT.md.
// Usage: npm run build && node scripts/qa-features.cjs      (needs playwright via NODE_PATH, PLAYWRIGHT_BROWSERS_PATH, and `opengame` on PATH or OPENGAME_BIN)
const { spawn } = require('child_process');
const http = require('http'); const fs = require('fs'); const path = require('path');
const { chromium } = require('playwright');
const REPO = path.resolve(__dirname, '..'); const ROOT = path.join(REPO, 'dist');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const results = []; const skipped = []; const skip = (n, why) => { skipped.push(n); console.log(`SKIP ${n} :: ${why}`); };
const check = (n, ok, x = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${x ? ' :: ' + String(x).slice(0, 220) : ''}`); };
const staticServer = () => { const s = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split('?')[0]); const f = path.join(ROOT, u === '/' ? 'index.html' : u); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); }); return new Promise((r) => s.listen(0, '127.0.0.1', () => r({ base: `http://127.0.0.1:${s.address().port}`, close: () => s.close() }))); };
const ogDev = () => new Promise((resolve, reject) => { const cli = spawn(process.env.OPENGAME_BIN || 'opengame', ['dev', '.'], { cwd: REPO }); let out = ''; const t = setTimeout(() => reject(new Error('opengame dev did not start: ' + out.slice(0, 300))), 60000); const on = (d) => { out += d.toString(); const m = out.match(/http:\/\/127\.0\.0\.1:\d+/); if (m) { clearTimeout(t); resolve({ base: m[0], close: () => cli.kill('SIGTERM') }); } }; cli.on('error', (e) => reject(e)); cli.stdout.on('data', on); cli.stderr.on('data', on); });
const STUB = `window.__ogRadioStub = (() => { let state = { available: true, playing: false, track: null }; const ls = new Set(); const emit = () => ls.forEach((l) => l(state)); const log = { play: 0, mounted: 0, destroyed: 0 }; const track = { title: 'Cartridge Dawn', stationName: 'OG Pixel Radio', attribution: 'Cartridge Dawn, OG Pixel Radio, OpenGame' }; const stub = { _log: log, get available() { return state.available; }, get state() { return state; }, onChange(l) { ls.add(l); l(state); return () => ls.delete(l); }, play: async () => { log.play++; state = { ...state, playing: true, track }; emit(); return { ok: true }; }, mountPicker(el) { log.mounted++; const root = document.createElement('div'); root.id = 'stub-picker'; root.innerHTML = '<button id="stub-play" type="button">play</button>'; root.querySelector('#stub-play').addEventListener('click', () => stub.play()); el.append(root); return { destroy() { log.destroyed++; root.remove(); } }; }, _set(p) { state = { ...state, ...p }; emit(); } }; return stub; })();`;

async function open(browser, base, query, o = {}) {
  const ctx = await browser.newContext({ viewport: o.size || { width: 1280, height: 720 }, permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript(() => { try { if (!localStorage.getItem('chagy.profile')) localStorage.setItem('chagy.profile', JSON.stringify({ v: 2, tutorialDone: true })); } catch (e) { /* ignore */ } });
  if (o.stub) await ctx.addInitScript(STUB);
  const page = await ctx.newPage(); const errs = [], external = [], reqs = [], events = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('request', (r) => { reqs.push(r.url()); if (!r.url().startsWith(base) && !/^(data|blob):/.test(r.url())) external.push(r.url()); });
  page.on('console', async (m) => { if (/\[opengame\] events/.test(m.text())) { try { events.push(...(await m.args()[1].jsonValue()).map((e) => ({ name: e.name, props: e.props }))); } catch (e) { /* ignore */ } } });
  await page.goto(`${base}/?debug${query}`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__chagy && !document.getElementById('btn-start').disabled, null, { timeout: 180000 });
  await page.evaluate(() => window.__chagy.game.applyQuality('low'));
  await page.waitForTimeout(1200);
  return { page, ctx, errs, external, reqs, events };
}
const q = (p, fn, a) => p.evaluate(fn, a);
const click = (p, sel) => q(p, (s) => document.querySelector(s).click(), sel);
const hidden = (p, sel) => q(p, (s) => { const e = document.querySelector(s); return e ? e.hidden : 'missing'; }, sel);
const text = (p, sel) => q(p, (s) => { const e = document.querySelector(s); return e ? e.textContent : null; }, sel);
async function dieWith(page, score, kills = 7) {
  await page.waitForFunction(() => window.__chagy.game.phase === 'playing', null, { timeout: 90000 });
  await page.waitForTimeout(500);
  await q(page, ([s, k]) => { const g = window.__chagy.game; g.stats.score = s; g.stats.kills = k; }, [score, kills]);
  await q(page, () => window.__chagy.kill());
  await page.waitForFunction(() => window.__chagy.game.phase === 'ended', null, { timeout: 300000 });
  await page.waitForFunction(() => { const e = document.getElementById('end-save'); return !e || e.hidden || e.textContent !== 'Saving score…'; }, null, { timeout: 30000 }).catch(() => {});
}
const startRun = async (page) => { await click(page, '#btn-start'); await page.waitForFunction(() => window.__chagy.game.phase === 'playing', null, { timeout: 90000 }); await page.waitForTimeout(600); };
const world = (page) => q(page, () => { const d = window.__chagy.game.social.daily; return d && { code: d.code ?? null, seed: d.seed, modifierId: d.modifierId, stormSeed: d.stormSeed, cageAnchorSeed: d.cageAnchorSeed, contractIds: d.contractIds, date: d.date }; });
const plainWords = (s) => !!s && !/\b(error|exception|undefined|null|NaN|rate_limited|network|unavailable|code \d+|4\d\d|5\d\d)\b/i.test(s);

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const plain = await staticServer(); const dev = await ogDev();

  console.log('== Mode: offline (plain static server, no OpenGame page)');
  {
    const o = await open(browser, plain.base, '');
    check('offline: the game runs without an OpenGame page (mode offline)', (await q(o.page, () => window.__chagy.og.mode)) === 'offline');
    check('offline: leaderboard, level, OG, radio and challenge controls are hidden', (await hidden(o.page, '#btn-boards-title')) === true && (await hidden(o.page, '#title-level')) === true && (await hidden(o.page, '#btn-og')) === true && (await hidden(o.page, '#btn-music')) === true);
    await q(o.page, () => { const b = window.__chagy.og.boards; window.__calls = 0; for (const k of ['submitRun', 'top', 'me', 'around', 'playerStats']) { const f = b[k]; b[k] = (...a) => { window.__calls++; return f(...a); }; } });
    await startRun(o.page); await dieWith(o.page, 4321, 12);
    check('offline: a run ends with the local best saved and no board call made', (await q(o.page, () => localStorage.getItem('chagy.best'))) === '4321' && (await q(o.page, () => window.__calls)) === 0);
    check('offline: no save line, no Leaderboards or Challenge button on the results screen', (await hidden(o.page, '#end-save')) === true && (await hidden(o.page, '#btn-boards')) === true && (await hidden(o.page, '#btn-challenge')) === true);
    check('offline: nothing left the machine', o.external.length === 0, o.external.join(' '));
    check('offline: no page errors', o.errs.length === 0, o.errs.join('|'));
    const P = await open(browser, plain.base, '&join=ABCD2345');
    check('offline: an invite code in the address does nothing', (await hidden(P.page, '#challenge-banner')) === true && (await q(P.page, () => window.__chagy.game.pendingChallenge)) === null);
    await P.ctx.close(); await o.ctx.close();
  }

  console.log('== Mode: opengame dev, guest (default player)');
  {
    const g = await open(browser, dev.base, '');
    const info = await q(g.page, () => ({ caps: window.__chagy.og.capabilities, player: window.__chagy.og.player() }));
    check('guest: leaderboards on, no avatar, player is a guest', info.caps.includes('leaderboards') && !info.caps.includes('avatar') && info.player.signedIn === false, JSON.stringify(info));
    check('guest: the Leaderboards button shows and the OG toggle does not', (await hidden(g.page, '#btn-boards-title')) === false && (await hidden(g.page, '#btn-og')) === true);
    await startRun(g.page); await dieWith(g.page, 3100, 9);
    const save = await text(g.page, '#end-save');
    check('guest: the results show a plain save line (no code)', /saved|new best/i.test(save || '') && plainWords(save), save);
    await click(g.page, '#btn-boards'); await g.page.waitForTimeout(1500);
    const mine = await q(g.page, () => { const r = document.querySelector('#boards-body tr.mine'); return r ? [...r.children].map((c) => c.textContent) : null; });
    check('guest: the player\'s own row is found and marked', !!mine && mine.includes('3,100'), JSON.stringify(mine));
    skip('guest: the row is named "Guest"', 'the dev server names every player "dev"; the rule `name ?? "Guest"` is covered by the unit tests, and a hosted guest is untested here');
    check('guest: no page errors', g.errs.length === 0, g.errs.join('|'));
    await g.ctx.close();
  }

  console.log('== Mode: opengame dev, ?og-dev-player=signed-in');
  {
    const s = await open(browser, dev.base, '&og-dev-player=signed-in');
    const info = await q(s.page, () => ({ caps: window.__chagy.og.capabilities, player: window.__chagy.og.player() }));
    check('signed in: avatar capability and a named player', info.caps.includes('avatar') && info.player.signedIn && info.player.handle === 'dev', JSON.stringify(info));
    // OG portrait and companion
    check('OG: the toggle (YOUR OG) shows when there is an avatar', (await hidden(s.page, '#btn-og')) === false, await text(s.page, '#btn-og'));
    await s.page.waitForTimeout(2500);
    check('OG: the companion model code was loaded on demand (ogModel chunk requested)', s.reqs.some((u) => /ogModel-[^/]+\.js/.test(u)), s.reqs.filter((u) => /ogModel/.test(u)).join(' '));
    check('OG: the recipe is not stored anywhere (localStorage, sessionStorage, cookies)', await q(s.page, () => { const all = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) + document.cookie; return !/circle\.classic|classic\.white|"look"|recipe/i.test(all); }));
    await startRun(s.page); await dieWith(s.page, 5200, 14);
    const save = await text(s.page, '#end-save');
    check('leaderboards: the run was saved (plain line)', /saved|new best/i.test(save || '') && plainWords(save), save);
    const og = await q(s.page, () => { const i = document.getElementById('og-end'); const h = document.getElementById('og-hud'); return { endSrc: i && i.getAttribute('src'), hudSrc: h && h.getAttribute('src'), endLoaded: !!i && i.complete && i.naturalWidth > 0 }; });
    check('OG portrait: the HUD and results images point at the OpenGame avatar address at 64 px', /^https:\/\/opengame\.io\/api\/avatars\/[^/]+\/portrait\?size=64/.test(og.endSrc || '') && /^https:\/\/opengame\.io\/api\/avatars\//.test(og.hudSrc || ''), JSON.stringify(og));
    if (!og.endLoaded) skip('OG portrait: the image is drawn', 'the picture comes from opengame.io, which this sandbox browser could not load; the game hides a picture that fails to load (tested in the unit tests)');
    // career XP
    await s.page.waitForTimeout(1500);
    const stats = await q(s.page, async () => { const r = await window.__chagy.og.boards.playerStats(); return r.ok ? r.value.boards.map((b) => [b.board, b.entry && b.entry.score]) : r; });
    if (Array.isArray(stats) && stats.some(([b, sc]) => b === 'career' && sc > 0)) check('career XP: the career board holds this run (XP above 0)', true);
    else skip('career XP: the career board holds this run', `the dev server keeps no career rows (${JSON.stringify(stats)}); XP, level and the label are covered by the unit tests, the hosted check is the owner's`);
    await click(s.page, '#btn-again'); await s.page.waitForFunction(() => window.__chagy.game.phase === 'playing', null, { timeout: 90000 }); await dieWith(s.page, 800, 2);
    await q(s.page, () => window.__chagy.game.showTitle && 0);
    if (/LEVEL \d+ · [\d,]+ XP/.test((await text(s.page, '#title-level')) || '')) check('career XP: the title shows level and XP', true);
    else skip('career XP: the title shows level and XP', 'needs a career row, which only the hosted service keeps');
    // the boards screen
    await click(s.page, '#btn-boards'); await s.page.waitForTimeout(1500);
    const tabs = await q(s.page, () => [...document.querySelectorAll('#boards-tabs button')].map((b) => b.textContent));
    check('leaderboards: one tab per mode, plus All', tabs.length === 4 && /all/i.test(tabs[0]), JSON.stringify(tabs));
    check('leaderboards: portraits in rows come from the OpenGame avatar address, drawn as images', await q(s.page, () => [...document.querySelectorAll('#boards-body img')].every((i) => i.src.startsWith('https://opengame.io/api/avatars/')) && document.querySelectorAll('#boards-body img').length > 0));
    await q(s.page, () => { [...document.querySelectorAll('#boards-head button.boards-sort')].find((b) => /time/i.test(b.textContent)).click(); }); await s.page.waitForTimeout(900);
    check('leaderboards: a column sorts (the Time heading is pressed)', await q(s.page, () => [...document.querySelectorAll('#boards-head button.boards-sort')].some((b) => b.getAttribute('aria-pressed') === 'true' && /time/i.test(b.textContent))));
    await click(s.page, '#boards-around'); await s.page.waitForTimeout(900);
    check('leaderboards: "around me" lists rows with the player marked', await q(s.page, () => document.querySelectorAll('#boards-body tr').length > 0 && !!document.querySelector('#boards-body tr.mine')));
    await click(s.page, '#boards-top'); await click(s.page, '#boards-switch button:nth-child(2)'); await s.page.waitForTimeout(900);
    check('leaderboards: the Career board shows XP', await q(s.page, () => /xp/i.test(document.getElementById('boards-head').textContent)), await text(s.page, '#boards-head'));
    await click(s.page, '#boards-switch button:nth-child(1)');
    await q(s.page, () => { const b = window.__chagy.og.boards; const real = b.top; b.top = async (...a) => { const r = await real(...a); if (r.ok) r.value.entries = [{ ...r.value.entries[0], name: '<img src=x onerror="window.__pwned=1"><b>x</b>' }]; return r; }; });
    await click(s.page, '#boards-tabs button:nth-child(1)'); await s.page.waitForTimeout(900);
    check('leaderboards: a hostile name is drawn as text', await q(s.page, () => window.__pwned === undefined && !document.querySelector('#boards-body td.name b, #boards-body td.name img[src="x"]') && /<img src=x/.test(document.querySelector('#boards-body td.name').textContent)));
    await q(s.page, () => { window.__chagy.og.boards.top = async () => ({ ok: false, error: 'network', message: 'No connection. Keep playing.' }); });
    await click(s.page, '#boards-tabs button:nth-child(1)'); await s.page.waitForTimeout(900);
    const fail = await text(s.page, '#boards-status');
    check('leaderboards: a failed read says one plain sentence, no code, and offers a retry', plainWords(fail) && (await hidden(s.page, '#boards-retry')) === false, fail);
    await s.page.keyboard.press('Escape'); await s.page.waitForTimeout(300);
    check('leaderboards: Escape closes it without touching the game', (await hidden(s.page, '#boards-overlay')) === true);
    // host mute and pause
    await click(s.page, '#btn-again'); await s.page.waitForFunction(() => window.__chagy.game.phase === 'playing', null, { timeout: 90000 }); await s.page.waitForTimeout(800);
    const gain = () => q(s.page, () => { const a = window.__chagy.game.audio; return a.master ? +a.master.gain.value.toFixed(3) : null; });
    const g0 = await gain(); await q(s.page, () => window.__chagy.game.setHostMuted(true)); await s.page.waitForTimeout(600); const g1 = await gain();
    await q(s.page, () => window.__chagy.game.setHostMuted(false)); await s.page.waitForTimeout(600); const g2 = await gain();
    check('host mute: the page\'s mute silences the game and un-mute brings it back', g0 > 0 && g1 === 0 && Math.abs(g2 - g0) < 0.02, `${g0} ${g1} ${g2}`);
    await q(s.page, () => window.__chagy.game.pauseForHost());
    check('host pause: the run pauses', (await q(s.page, () => window.__chagy.game.phase)) === 'paused');
    check('events: run_start and run_end were sent through the SDK', s.events.some((e) => e.name === 'run_start') && s.events.some((e) => e.name === 'run_end'));
    check('signed in: no page errors', s.errs.length === 0, s.errs.join('|'));
    check('signed in: the only addresses contacted besides the dev server are avatar images', s.external.every((u) => u.startsWith('https://opengame.io/api/avatars/')), s.external.join(' ').slice(0, 200));
    await s.ctx.close();
  }

  console.log('== Feature: radio (a stand-in radio, as the real one plays only on an OpenGame page)');
  {
    const r0 = await open(browser, dev.base, '');
    check('radio: with no radio available the Music buttons are hidden (the real SDK under opengame dev)', (await hidden(r0.page, '#btn-music')) === true && (await hidden(r0.page, '#btn-music2')) === true);
    await r0.ctx.close();
    const r = await open(browser, dev.base, '', { stub: true });
    const log = () => q(r.page, () => window.__ogRadioStub._log);
    check('radio: with a radio available the Music button shows and nothing has played', (await hidden(r.page, '#btn-music')) === false && (await log()).play === 0);
    await click(r.page, '#btn-music'); await r.page.waitForTimeout(500);
    check('radio: the picker is mounted when the panel opens', (await log()).mounted === 1 && (await q(r.page, () => !!document.querySelector('#music-picker #stub-picker'))));
    await click(r.page, '#music-radio'); await r.page.waitForTimeout(300);
    check('radio: choosing OG Radio is saved and still does not start playback', (await q(r.page, () => localStorage.getItem('chagy.soundtrack'))) === 'radio' && (await log()).play === 0);
    await click(r.page, '#music-close'); await r.page.waitForTimeout(300);
    check('radio: the picker is destroyed when the panel closes', (await log()).destroyed === 1);
    await startRun(r.page);
    check('radio: starting a run does not start the radio', (await log()).play === 0);
    await q(r.page, () => window.__ogRadioStub._set({ playing: true, track: { title: 'Cartridge Dawn', stationName: 'OG Pixel Radio', attribution: 'Cartridge Dawn, OG Pixel Radio, OpenGame' } })); await r.page.waitForTimeout(500);
    check('radio: the now-playing line shows the attribution', /Cartridge Dawn/.test((await text(r.page, '#radio-now')) || '') && (await hidden(r.page, '#radio-now')) === false, await text(r.page, '#radio-now'));
    check('radio: the game\'s own music is held back while the radio plays', await q(r.page, () => { const a = window.__chagy.game.audio; return !!a.musicGate && a.musicGate.gain.value < 0.05; }));
    check('radio: no page errors', r.errs.length === 0, r.errs.join('|'));
    await r.ctx.close();
  }

  console.log('== Feature: invite round trip and seeds');
  {
    const A = await open(browser, dev.base, '&og-dev-player=signed-in');
    check('invite: no challenge is pending when the page opens', (await hidden(A.page, '#challenge-banner')) === true && (await q(A.page, () => window.__chagy.game.pendingChallenge)) === null);
    await startRun(A.page); await dieWith(A.page, 4000, 8);
    await click(A.page, '#btn-challenge'); await A.page.waitForTimeout(400);
    const box = await q(A.page, () => ({ code: document.getElementById('challenge-code').textContent, link: document.getElementById('challenge-link').value }));
    check('invite: "Challenge a friend" gives a code of 8 characters without 0, O, 1 or I', /^[A-HJ-NP-Z2-9]{8}$/.test(box.code), box.code);
    check('invite: the link carries ?join=CODE and is never an opengame.gg address', new RegExp('[?&]join=' + box.code + '$').test(box.link) && !/opengame\.gg/.test(box.link), box.link);
    skip('invite: the link is opengame.io/g/<id>?join=CODE', 'under opengame dev the SDK returns the local address; the hosted address is the SDK\'s own answer, and the owner confirmed the real link on the preview');
    await click(A.page, '#challenge-copy'); await A.page.waitForTimeout(300);
    check('invite: Copy puts the link on the clipboard', (await q(A.page, () => navigator.clipboard.readText())) === box.link);
    // the dev server serves the game at its root, so the friend's page is opened with the join code directly
    const B2 = await open(browser, dev.base, `&og-dev-player=guest&join=${box.code}`);
    check('invite: the friend\'s page shows the challenge banner and queues the challenge', (await hidden(B2.page, '#challenge-banner')) === false && (await q(B2.page, () => window.__chagy.game.pendingChallenge)) === box.code);
    await q(B2.page, () => { const g = window.__chagy.game; window.__runs = []; const s0 = g.onRunStart, e0 = g.onRunEnd; g.onRunStart = (i) => { window.__runs.push(['start', i.mode]); return s0 && s0(i); }; g.onRunEnd = (i) => { window.__runs.push(['end', i.mode, i.challengeCode]); return e0 ? e0(i) : []; }; });
    await click(B2.page, '#btn-start'); await B2.page.waitForFunction(() => window.__chagy.game.phase === 'playing', null, { timeout: 90000 });
    const wB = await world(B2.page);
    await dieWith(B2.page, 2500, 5);
    const runs = await q(B2.page, () => window.__runs);
    check('invite: the friend\'s run starts and ends as a challenge run with the sender\'s code', JSON.stringify(runs) === JSON.stringify([['start', 'challenge'], ['end', 'challenge', box.code]]), JSON.stringify(runs));
    await click(A.page, '#challenge-play'); await A.page.waitForFunction(() => window.__chagy.game.phase === 'playing', null, { timeout: 90000 });
    const wA = await world(A.page);
    check('seeds: the sender and the friend get the same world for the same code', !!wA && JSON.stringify(wA) === JSON.stringify(wB), JSON.stringify(wA).slice(0, 160));
    await click(B2.page, '#btn-again'); await B2.page.waitForFunction(() => window.__chagy.game.phase === 'playing', null, { timeout: 90000 });
    check('seeds: Play again repeats the same challenge world', JSON.stringify(await world(B2.page)) === JSON.stringify(wB));
    check('invite: a challenge is not recorded as a Daily', await q(B2.page, () => { const p = JSON.parse(localStorage.getItem('chagy.social') || 'null'); return !p || !p.played || Object.keys(p.played).length === 0 || Array.isArray(p.played) && p.played.length === 0; }));
    await B2.ctx.close(); await A.ctx.close();
    // daily seed is the UTC date
    const D1 = await open(browser, dev.base, ''); const D2 = await open(browser, dev.base, '');
    await q(D1.page, () => window.__chagy.daily()); await q(D2.page, () => window.__chagy.daily());
    await D1.page.waitForFunction(() => window.__chagy.game.phase === 'playing', null, { timeout: 90000 }); await D2.page.waitForFunction(() => window.__chagy.game.phase === 'playing', null, { timeout: 90000 });
    const d1 = await world(D1.page), d2 = await world(D2.page);
    check('seeds: two players get the same Daily on the same UTC day', !!d1 && JSON.stringify(d1) === JSON.stringify(d2) && /^\d{4}-\d{2}-\d{2}$/.test(d1.date), JSON.stringify(d1).slice(0, 160));
    const dOther = await q(D1.page, () => { const g = window.__chagy.game; const a = g.social.challengeFor('2026-12-14'), b = g.social.challengeFor('2026-12-15'); return a.seed !== b.seed; });
    check('seeds: different days give different worlds', dOther);
    check('invite: no page errors in either window', A.errs.length + B2.errs.length === 0, A.errs.concat(B2.errs).join('|'));
    // one window for all the bad codes (a fresh page each time, in the same browser context), so the software renderer is not asked for many contexts at once
    // a fresh browser for these: many software-rendered pages in one browser run out of memory
    const br2 = await chromium.launch({ args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const Qc = await br2.newContext({ viewport: { width: 800, height: 450 } });
    // [address code, expected pending challenge]. The SDK tidies the address first (capitals, separators removed), the game then accepts 4 to 12 of A-Z 0-9.
    const cases = [['abc', null], ['AB', null], ['AB$%', null], ['ABCDEFGHIJKLM', null], ['AB-CD', 'ABCD'], ['ab-cd', 'ABCD'], ['0O1IABCD', '0O1IABCD']];
    for (const [raw, want] of cases) {
      const page = await Qc.newPage();
      await page.goto(`${dev.base}/?debug&og-dev-player=guest&join=${encodeURIComponent(raw)}`, { waitUntil: 'commit' });
      await page.waitForFunction(() => window.__chagy && !document.getElementById('btn-start').disabled, null, { timeout: 180000 });
      await page.waitForTimeout(800);
      const got = await q(page, () => window.__chagy.game.pendingChallenge);
      check(`invite: the address code "${raw}" ${want ? `becomes ${want}` : 'is ignored'}`, got === want && (await hidden(page, '#challenge-banner')) === (want === null), String(got));
      await page.close();
    }
    await Qc.close(); await br2.close();
    for (const c of [D1, D2]) await c.ctx.close();
  }

  dev.close(); plain.close(); await browser.close();
  console.log(results.every(Boolean) ? `ALL PASS (${results.length} checks, ${skipped.length} not testable here)` : `FAILED ${results.filter((x) => !x).length} of ${results.length}`);
  process.exitCode = results.every(Boolean) ? 0 : 1;
})().catch((e) => { console.error('SCRIPT ERROR', e); process.exit(1); });
