/* Authored opening rises: real input, no player writes or replaced level data. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const base=process.argv[2]||'http://127.0.0.1:8000';
(async()=>{
 fs.mkdirSync('artifacts/tallstones',{recursive:true});
 for(const name of ['vesper','vesper02','solenne04'])assert.equal(fs.readFileSync(`levels/${name}.json`,'utf8'),execFileSync('git',['show',`995264a:levels/${name}.json`],{encoding:'utf8'}));
 const browser=await chromium.launch({args:['--no-sandbox','--enable-unsafe-swiftshader'],executablePath:process.env.CHROMIUM_PATH||undefined});
 const report=[],errors=[];
 for(const width of [1024,512,390]){
  const context=await browser.newContext({viewport:{width,height:width===390?844:640},serviceWorkers:'block'});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(require('./level-fixture.cjs'));
  await page.addInitScript(()=>{let q=[],t=0;performance.now=()=>t;requestAnimationFrame=f=>q.push(f);window.__advance=()=>{t+=20;const b=q;q=[];b.forEach(f=>f(t))}});
  const step=()=>page.evaluate(()=>__advance()),snap=()=>page.evaluate(()=>Prismfall.snapshot());
  for(const world of ['ember','solenne'])for(let n=1;n<=8;n++){
   if(world==='solenne'&&n===4)continue;
   if(width!==1024&&!(world==='solenne'&&n===1))continue;
   const id=world+String(n).padStart(2,'0');await page.goto(base+'?level='+id);await page.waitForFunction(()=>window.Prismfall);await step();await page.click('#primary');await step();
   const data=await page.evaluate(()=>Prismfall.levelData()),p=data.platforms[1];
   assert.ok(world==='ember'?p.y>=1.6&&p.y<=2.02:p.y>=2.35&&p.y<=2.63);
   await page.keyboard.down('KeyD');let launched=false,boost=false,landed=false;
   for(let i=0;i<220;i++){
    const s=await snap();assert.equal(s.state,'playing',id);
    const point=await page.evaluate(s=>Prismfall.project(s.player.x+5,s.player.y+.1),s);await page.mouse.move(point.x,point.y);
    if(!launched&&s.player.x>2.45){await page.keyboard.down('Space');launched=true}
    if(launched&&!boost&&s.player.vy<1&&s.player.y>1){
     if(!process.env.TALLSTONES_NO_BOOST){await page.keyboard.up('Space');await page.keyboard.down('Space')}
     boost=true;
    }
    if(launched&&s.player.x>p.x-.35)await page.keyboard.up('KeyD');
    if(launched&&s.player.grounded&&Math.abs(s.player.y-p.y)<.01){landed=true;break}
    await step();
   }
   assert.ok(landed,id+' must reach raised stone');await page.keyboard.up('Space');await page.keyboard.up('KeyD');
   if(world==='solenne'&&n===1)await page.screenshot({path:`artifacts/tallstones/solenne-${width}.png`});
   // A missed/aborted crossing has a fair route back to the broad spawn ledge.
   await page.keyboard.down('KeyA');await page.keyboard.down('Space');let returned=false;
   for(let i=0;i<160;i++){
    const s=await snap();assert.equal(s.state,'playing',id+' return');
    const point=await page.evaluate(s=>Prismfall.project(s.player.x-4,s.player.y-.5),s);await page.mouse.move(point.x,point.y);
    if(s.player.x<1.5)await page.keyboard.up('KeyA');
    if(s.player.grounded&&s.player.y===0){returned=true;break}
    await step();
   }
   assert.ok(returned,id+' return to spawn');await page.keyboard.up('Space');await page.keyboard.up('KeyA');
   report.push({id,width,rise:p.y,landed,returned});console.log('PASS rise and return',id,width,p.y);
  }
  await context.close();
 }
 assert.deepEqual(errors,[]);await browser.close();fs.writeFileSync('artifacts/tallstones/reachability.json',JSON.stringify(report,null,2));
})().catch(e=>{console.error(e);process.exit(1)});
