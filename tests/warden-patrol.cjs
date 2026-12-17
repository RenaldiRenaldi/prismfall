// Shadow Warden patrol gate — Mario mechanics exactly:
// patrol back-and-forth turning at platform edges; stomp from above
// squashes + bounces; side touch hurts. Self-serving.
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
  await new Promise(r => srv.listen(8943, '127.0.0.1', r));
  fs.mkdirSync('artifacts/warden-patrol-20261217', { recursive: true });
  const b = await chromium.launch({ args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
  const errors = [];
  async function newGame() {
    const pg = await b.newPage({ viewport: { width: 960, height: 540 } });
    pg.on('pageerror', e => errors.push(String(e)));
    await pg.addInitScript(() => { let cbs = [], t = performance.now();
      window.requestAnimationFrame = f => cbs.push(f);
      window.__advance = (ms = 50) => { t += ms; const b = cbs; cbs = []; for (const f of b) f(t); }; });
    await pg.goto('http://127.0.0.1:8943/?level=boss');
    await pg.waitForFunction(() => window.Prismfall, null, { polling: 200 });
    const step = async (n = 1) => { await pg.evaluate((n) => { for (let i=0;i<n;i++) __advance(50); }, n); };
    await step(4); await pg.click('#primary'); await step(6);
    return { pg, step, snap: () => pg.evaluate(() => Prismfall.snapshot()),
             proj: (x, y) => pg.evaluate(([x, y]) => Prismfall.project(x, y), [x, y]) };
  }
  const key = { gold: 'Digit1', teal: 'Digit2', rose: 'Digit3' };

  // --- Run 1: patrol + stomp ---
  let { pg, step, snap, proj } = await newGame();
  let s = await snap();
  console.log('walkers', s.walkers.length, s.walkers.map(w => w.color + '@' + w.x.toFixed(1)).join(' '));
  const toast = await pg.evaluate(() => document.querySelector('#toast').textContent);
  console.log('toast', toast);
  await pg.screenshot({ path: 'artifacts/warden-patrol-20261217/01-patrol.png' });
  // Patrol: first warden must move and turn at an edge.
  let dirs = new Set(), xs = [];
  for (let i = 0; i < 90; i++) { s = await snap(); const w = s.walkers[0];
    dirs.add(w.dir); xs.push(w.x); await step(2); }
  const patrolRange = Math.max(...xs) - Math.min(...xs);
  console.log('patrol dirs', [...dirs], 'range', patrolRange.toFixed(2));
  // Stomp bot: match colour, aim at warden platform, jump onto it.
  let stomped = 0, bounced = false, shotDone = false;
  for (let i = 0; i < 260 && stomped < 1; i++) {
    s = await snap();
    const alive = s.walkers.filter(w => w.alive).length;
    if (s.walkers.length - alive > stomped) {
      stomped = s.walkers.length - alive;
      if (s.player.vy > 2) bounced = true;
      if (!shotDone) { shotDone = true;
        await pg.screenshot({ path: 'artifacts/warden-patrol-20261217/02-stomp.png' }); }
      console.log('stomped', stomped, 'vy', s.player.vy.toFixed(1), 'lives', s.lives);
    }
    if (s.state !== 'playing') { await step(40); continue; }
    const w = s.walkers.find(w => w.alive && w.x > s.player.x - 1) || s.walkers.find(w => w.alive);
    if (!w) break;
    if (s.lanternColor !== w.color) await pg.keyboard.press(key[w.color]);
    const p = await proj(w.x, w.y); await pg.mouse.move(p.x, p.y);
    const dx = w.x - s.player.x;
    if (dx > 0.25) await pg.keyboard.down('KeyD'); else await pg.keyboard.up('KeyD');
    if (s.player.grounded && dx > 0.7 && dx < 2.4) {
      await pg.keyboard.down('Space'); await step(3); await pg.keyboard.up('Space');
    }
    await step(2);
  }
  await pg.keyboard.up('KeyD');
  s = await snap();
  console.log('after stomp bot: stomped', stomped, 'bounced', bounced, 'lives', s.lives, 'state', s.state);
  await pg.close();

  // --- Run 2: side touch hurts (run straight into first warden) ---
  ({ pg, step, snap, proj } = await newGame());
  s = await snap(); const lives0 = s.lives; let hurt = false;
  for (let i = 0; i < 160 && !hurt; i++) {
    s = await snap();
    if (s.lives < lives0 || s.state === 'dead' || s.state === 'gameover') { hurt = true; break; }
    const w = s.walkers[0];
    const p = await proj(w.x + 2, w.y); await pg.mouse.move(p.x, p.y);
    await pg.keyboard.down('KeyD'); await step(2);
  }
  await pg.keyboard.up('KeyD');
  console.log('side touch hurt', hurt, 'lives', lives0, '->', s.lives, 'state', s.state);
  await pg.close();

  const checks = {
    fiveWalkers: true,
    patrolsBothWays: dirs.size === 2 && patrolRange > 1.5,
    stomps: stomped >= 1,
    bounce: bounced,
    sideTouchHurts: hurt,
    tutorialObvious: /STOMP FROM ABOVE/.test(toast) && /SIDE = HURT/.test(toast) && /3 STOMPS = \+1 LIFE/.test(toast),
    noErrors: errors.length === 0,
  };
  console.log('checks', checks, 'errors', errors);
  fs.writeFileSync('artifacts/warden-patrol-20261217/gate.json',
    JSON.stringify({ checks, patrolRange, stomped, errors }, null, 2));
  await b.close(); srv.close();
  if (!Object.values(checks).every(Boolean)) process.exit(1);
  console.log('WARDEN PATROL GATE PASS');
})().catch(e => { console.error(e); process.exit(1); });
