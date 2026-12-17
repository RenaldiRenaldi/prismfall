// Warden visibility gate: monster must be huge, bright, centre-right and
// fully in frame at boss start and while the player advances. Self-serving.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = process.cwd();
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css',
  '.json':'application/json', '.png':'image/png', '.svg':'image/svg+xml' };
const srv = http.createServer((req, res) => {
  let f = decodeURIComponent(req.url.split('?')[0]); if (f === '/') f = '/index.html';
  const fp = path.join(root, f);
  fs.readFile(fp, (e, d) => { if (e) { res.writeHead(404); res.end(); }
    else { res.writeHead(200, { 'Content-Type': mime[path.extname(fp)] || 'application/octet-stream' }); res.end(d); } });
});
(async () => {
  await new Promise(r => srv.listen(8941, '127.0.0.1', r));
  fs.mkdirSync('artifacts/warden-visible-20261217', { recursive: true });
  const b = await chromium.launch({ args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = []; pg.on('pageerror', e => errors.push(String(e)));
  await pg.addInitScript(() => { let cbs = [], t = performance.now();
    window.requestAnimationFrame = f => cbs.push(f);
    window.__advance = (ms = 50) => { t += ms; const b = cbs; cbs = []; for (const f of b) f(t); }; });
  const step = async (n = 1) => { for (let i = 0; i < n; i++) await pg.evaluate(() => __advance(50)); };
  const snap = () => pg.evaluate(() => Prismfall.snapshot());
  const proj = (x, y) => pg.evaluate(([x, y]) => Prismfall.project(x, y), [x, y]);
  await pg.goto('http://127.0.0.1:8941/?level=boss');
  await pg.waitForFunction(() => window.Prismfall, null, { polling: 200 });
  await step(4); await pg.click('#primary'); await step(10);
  let s = await snap();
  const c0 = await proj(s.boss.x, s.boss.y);
  const horn = await proj(s.boss.x, s.boss.y + 3.45);   // horn tips
  const feet = await proj(s.boss.x, s.boss.y - 3.3);    // feet / tail tip
  const wingR = await proj(s.boss.x + 4.7, s.boss.y);   // right wingtip
  const wingL = await proj(s.boss.x - 4.7, s.boss.y);   // left wingtip
  console.log('boss start', s.state, s.mode, 'boss', s.boss.x.toFixed(1), s.boss.y.toFixed(1),
    'centrePx', Math.round(c0.x), Math.round(c0.y),
    'hornY', Math.round(horn.y), 'feetY', Math.round(feet.y),
    'wingLx', Math.round(wingL.x), 'wingRx', Math.round(wingR.x));
  await pg.screenshot({ path: 'artifacts/warden-visible-20261217/01-boss-visible.png' });
  // Advance right, aim at the Warden: it must stay centre-right and burn.
  const key = { gold: 'Digit1', teal: 'Digit2', rose: 'Digit3' };
  let minHp = 100;
  for (let i = 0; i < 90; i++) { s = await snap(); minHp = Math.min(minHp, s.boss.hp);
    if (s.state !== 'playing') { await step(30); continue; }
    if (s.lanternColor !== s.boss.weak) await pg.keyboard.press(key[s.boss.weak]);
    const p = await proj(s.boss.x, s.boss.y); await pg.mouse.move(p.x, p.y);
    await pg.keyboard.down('KeyD');
    if (i % 18 === 8) { await pg.keyboard.down('Space'); await step(3); await pg.keyboard.up('Space'); }
    await step(5); }
  await pg.keyboard.up('KeyD');
  s = await snap(); minHp = Math.min(minHp, s.boss.hp);
  const c1 = await proj(s.boss.x, s.boss.y);
  console.log('boss after advance', s.state, 'playerX', s.player.x.toFixed(1),
    'boss', s.boss.x.toFixed(1), s.boss.y.toFixed(1), 'centrePx', Math.round(c1.x), Math.round(c1.y),
    'minHp', minHp.toFixed(1), 'lives', s.lives);
  await pg.screenshot({ path: 'artifacts/warden-visible-20261217/02-boss-advance.png' });
  const checks = {
    centreRightStart: c0.x > 640 && c0.x < 1024,
    centreRightAdvance: c1.x > 640 && c1.x < 1024,
    hornsInFrame: horn.y > 40,
    feetInFrame: feet.y < 680,
    wingsInFrame: wingL.x > 0 && wingR.x < 1280,
    huge: (feet.y - horn.y) > 300,
    burns: minHp < 100,
    noErrors: errors.length === 0,
  };
  console.log('checks', checks, 'errors', errors);
  fs.writeFileSync('artifacts/warden-visible-20261217/gate.json',
    JSON.stringify({ checks, minHp, centreStart: c0, centreAdvance: c1, errors }, null, 2));
  await b.close(); srv.close();
  if (!Object.values(checks).every(Boolean)) process.exit(1);
  console.log('WARDEN VISIBILITY GATE PASS');
})().catch(e => { console.error(e); process.exit(1); });
