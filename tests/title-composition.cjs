// Title composition gate: patrol wardens visible on title, bottom
// band filled, balanced frame. Screenshots 1280x720 + 960x540.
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
  await new Promise(r => srv.listen(8945, '127.0.0.1', r));
  fs.mkdirSync('artifacts/title-20261217', { recursive: true });
  const b = await chromium.launch({ args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
  const errors = [];
  async function shot(w, h, file) {
    const pg = await b.newPage({ viewport: { width: w, height: h } });
    pg.on('pageerror', e => errors.push(String(e)));
    await pg.addInitScript(() => { let cbs = [], t = performance.now();
      window.requestAnimationFrame = f => cbs.push(f);
      window.__advance = (ms = 50) => { t += ms; const b = cbs; cbs = []; for (const f of b) f(t); }; });
    await pg.goto('http://127.0.0.1:8945/');
    await pg.waitForFunction(() => window.Prismfall, null, { polling: 200 });
    // Let camera settle on title framing + wardens patrol.
    await pg.evaluate(() => { for (let i = 0; i < 45; i++) __advance(50); });
    const s = await pg.evaluate(() => Prismfall.snapshot());
    const pts = [];
    for (const tw of s.titleWardens)
      pts.push(await pg.evaluate(([x, y]) => Prismfall.project(x, y), [tw.x, tw.y + 0.7]));
    const x0 = s.titleWardens.map(t => t.x);
    await pg.evaluate(() => { for (let i = 0; i < 25; i++) __advance(50); });
    const s2 = await pg.evaluate(() => Prismfall.snapshot());
    const moved = s2.titleWardens.some((t, i) => Math.abs(t.x - x0[i]) > 0.15);
    await pg.screenshot({ path: file });
    await pg.close();
    return { s, pts, moved };
  }
  const a = await shot(1280, 720, 'artifacts/title-20261217/01-title-1280.png');
  const c = await shot(960, 540, 'artifacts/title-20261217/02-title-960.png');
  console.log('wardens', a.s.titleWardens, 'pts', a.pts, 'moved', a.moved);
  const inFrame = a.pts.every(p => p.x > 380 && p.x < 1240 && p.y > 430 && p.y < 700);
  const spread = Math.max(...a.pts.map(p => p.x)) - Math.min(...a.pts.map(p => p.x));
  const checks = {
    titleState: a.s.state === 'title',
    threeWardens: a.s.titleWardens.length === 3 && a.s.titleWardens.every(t => t.visible),
    colours: a.s.titleWardens.map(t => t.color).join(',') === 'gold,teal,rose',
    bottomBand: inFrame,
    balancedSpread: spread > 300,
    patrolling: a.moved && c.moved,
    noErrors: errors.length === 0,
  };
  console.log('checks', checks, 'spread', Math.round(spread), 'errors', errors);
  fs.writeFileSync('artifacts/title-20261217/gate.json',
    JSON.stringify({ checks, wardens: a.s.titleWardens, pts: a.pts, spread, errors }, null, 2));
  await b.close(); srv.close();
  if (!Object.values(checks).every(Boolean)) process.exit(1);
  console.log('TITLE COMPOSITION GATE PASS');
})().catch(e => { console.error(e); process.exit(1); });
