/* Polish 1B visual evidence: controlled display clock, actual keys, read-only
   snapshots. No player writes, fixture changes or gameplay shortcuts. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const base=process.argv[2]||'http://127.0.0.1:8000';
(async()=>{
 const browser=await chromium.launch({args:['--no-sandbox','--enable-unsafe-swiftshader']});
 const errors=[],report={};fs.mkdirSync('artifacts/keeper-1b',{recursive:true});
 for(const [width,height] of [[1024,640],[512,640],[390,844]]){
  const context=await browser.newContext({viewport:{width,height},serviceWorkers:'block'});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{let callbacks=[],time=0;performance.now=()=>time;
   window.requestAnimationFrame=fn=>callbacks.push(fn);window.__advance=(ms=1000/60)=>{time+=ms;const b=callbacks;callbacks=[];b.forEach(f=>f(time));};});
  const step=async(n=1)=>{for(let i=0;i<n;i++)await page.evaluate(()=>__advance());};
  const snap=()=>page.evaluate(()=>Prismfall.snapshot());
  const shot=async(name)=>{await page.screenshot({path:`artifacts/keeper-1b/${width}-${name}.png`});};
  await page.goto(base);await page.waitForFunction(()=>window.Prismfall);await step(2);
  assert.match(await page.locator('.keeper-name').textContent(),/REY/);
  await page.click('#primary');await step(3);
  const aim=await page.evaluate(()=>{const s=Prismfall.snapshot();return Prismfall.project(s.player.x+5,s.player.y+.1);});
  await page.mouse.move(aim.x,aim.y);await step(3);
  const idle=[];
  for(let i=0;i<4;i++){await step(15);idle.push(await snap());await shot(`idle-${i}`);}
  assert.ok(Math.abs(idle[0].keeper.chest-idle[3].keeper.chest)>.001,'idle breath visible in pose');
  assert.ok(Math.abs(idle[0].keeper.arms[1]-idle[3].keeper.arms[1])>.001,'idle lamp sway');
  assert.deepEqual(idle[0].player,idle[3].player,'idle pose never moves player');
  await page.keyboard.down('KeyD');const walk=[];
  for(let i=0;i<6;i++){await step(4);walk.push(await snap());await shot(`walk-${i}`);}
  assert.ok(walk.every(s=>s.player.grounded),'walk evidence stays on spawn stone');
  assert.ok(Math.max(...walk.map(s=>s.keeper.hips[0]))-Math.min(...walk.map(s=>s.keeper.hips[0]))>.2,'leg stride');
  assert.ok(walk.some(s=>Math.abs(s.keeper.hips[0]-s.keeper.hips[1])>.3),'alternating legs');
  assert.ok(Math.max(...walk.map(s=>s.keeper.arms[0]))-Math.min(...walk.map(s=>s.keeper.arms[0]))>.1,'free arm counter swing');
  const preTurn=(await snap()).keeper.facing;
  await page.keyboard.up('KeyD');await page.keyboard.down('KeyA');await step(1);
  const turn=(await snap()).keeper.facing;
  assert.ok(turn>preTurn&&turn<Math.PI-.1,'turn interpolates instead of flipping');
  await step(5);await page.keyboard.up('KeyA');await page.keyboard.down('KeyD');
  await page.keyboard.down('Space');const jump=[];
  for(let i=0;i<12;i++){await step(5);jump.push(await snap());await shot(`jump-${String(i).padStart(2,'0')}`);}
  const rising=jump.filter(s=>s.player.vy>2&&!s.player.grounded);
  const falling=jump.filter(s=>s.player.vy< -2&&!s.player.grounded);
  assert.ok(rising.length&&falling.length,'jump includes ascent and descent');
  const bend=s=>s.keeper.knees.reduce((a,k)=>a+Math.abs(k),0);
  assert.ok(Math.max(...rising.map(bend))>Math.min(...falling.map(bend))+.2,'knees tuck up and extend down');
  assert.ok(jump.some(s=>s.player.grounded),'landing captured');
  await page.keyboard.up('KeyD');await page.keyboard.up('Space');await step(15);await shot('landed');
  report[width]={idle,walk,turn:{before:preTurn,firstFrame:turn},jump};
  await context.close();console.log('PASS keeper motion and capture',width);
 }
 assert.deepEqual(errors,[]);fs.writeFileSync('artifacts/keeper-1b/motion.json',JSON.stringify(report,null,2));
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
