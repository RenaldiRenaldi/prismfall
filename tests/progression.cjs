/* Session 4a: real-input branches, colour chains/gauntlet, medals and fuel. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const base=process.argv[2]||'http://127.0.0.1:8000';
(async()=>{
  fs.mkdirSync('artifacts',{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,
    args:['--no-sandbox','--enable-unsafe-swiftshader']});
  // This suite rewrites network fixtures; the separate PWA suite owns SW behavior.
  const context=await browser.newContext({viewport:{width:1024,height:640},serviceWorkers:'block'});
  const page=await context.newPage(),errors=[];
  let landings=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.addInitScript(()=>{
    if(new URLSearchParams(location.search).get('storage')==='session')
      Object.defineProperty(window,'localStorage',{configurable:true,get(){throw new Error('storage denied')}});
    let callbacks=[],time=performance.now();
    window.requestAnimationFrame=fn=>callbacks.push(fn);
    window.__advance=(ms=50)=>{time+=ms;const batch=callbacks;callbacks=[];batch.forEach(fn=>fn(time))};
  });
  const step=async(n=1,ms=50)=>{for(let i=0;i<n;i++)await page.evaluate(ms=>__advance(ms),ms)};
  const snap=()=>page.evaluate(()=>Prismfall.snapshot());
  const aim=async(x,y)=>{const p=await page.evaluate(([x,y])=>Prismfall.project(x,y),[x,y]);await page.mouse.move(p.x,p.y)};
  const openLevel=async(id)=>{
    const url=new URL(base);url.searchParams.set('level',id);await page.goto(url.href);
    await page.waitForFunction(()=>window.Prismfall);await step();
    await page.waitForFunction(()=>window.Prismfall.snapshot().render.calls>0);
  };
  const start=async()=>{
    if((await snap()).state==='title'){await page.click('#primary');await step()}
    assert.equal((await snap()).state,'playing');
  };
  const completeLevel=async({captureAt=null,branch="upper"}={})=>{
    // Navigation auto-starts gameplay while this test owns RAF. Render the
    // destination camera before projecting aim points or checking visibility.
    await step();
    const data=await page.evaluate(()=>Prismfall.levelData());
    const route=data.platforms.filter(p=>!p.route||p.route===branch).sort((a,b)=>a.x-b.x);
    landings=[];let current=0,jumping=false,switched=false;
    if(captureAt!==null){
      await page.screenshot({path:`artifacts/depth-${data.id}-1024.png`});
      await page.setViewportSize({width:512,height:320});await page.waitForTimeout(100);await step(2);
      await page.screenshot({path:`artifacts/depth-${data.id}-512.png`});
      await page.setViewportSize({width:1024,height:640});await page.waitForTimeout(100);await step(2);captureAt=null;
    }
    await page.keyboard.down('KeyD');
    for(let frame=0;frame<1600;frame++){
      const s=await snap();
      if(s.state==='complete'){await page.keyboard.up('Space');await page.keyboard.up('KeyD');return s}
      assert.equal(s.state,'playing','unexpected state '+s.state+' at '+data.id+' island '+current);
      if(data.world==='SOLENNE'&&frame%20===0){
        const tower=await page.evaluate(g=>[Prismfall.project(g.x,g.y),Prismfall.project(g.x,g.y+6.1)],data.goal);
        assert.ok(tower.every(p=>p.x>0&&p.x<1024&&p.y>0&&p.y<640),'SOLENNE lighthouse stays on screen');
      }
      const p=route[Math.min(current,route.length-1)];
      const next=route[Math.min(current+1,route.length-1)];
      await aim(s.player.x+5,s.player.y+.1);
      let required=next.color&&next.color!=='any'?next.color:null;
      const targetFly=data.fireflies.find(f=>Math.abs(f.x-next.x)<.2);
      if(!required&&targetFly?.color)required=targetFly.color;
      if(jumping&&!switched&&required&&required!==s.lanternColor&&s.player.y>p.y+.55&&s.switchCooldown<=0){
        await page.keyboard.press({gold:'Digit1',teal:'Digit2',rose:'Digit3'}[required]);switched=true;
      }
      const _w=s.walkers?.find(w=>w.alive);
      if(!jumping&&s.player.grounded&&_w&&_w.x-s.player.x>0.6&&_w.x-s.player.x<2.4&&Math.abs(_w.y-s.player.y)<1.2){await page.keyboard.down('Space');jumping=true;switched=false;}
      else if(!jumping&&s.player.grounded&&s.player.x>p.x+p.width/2-.55){
        await page.keyboard.down('Space');jumping=true;switched=false;
      }
      // Taller authored steps use the existing second press near the first apex.
      if(jumping&&data.world!=='VESPER'&&(next.y-p.y>1.8||next.x-p.x>6)&&!s.player.grounded&&s.player.airJumpAvailable&&s.player.vy<1&&s.player.vy> -2){
        await page.keyboard.up('Space');await page.keyboard.down('Space');
      }
      if(jumping&&s.player.x>next.x-.45)await page.keyboard.up('KeyD');
      if(jumping&&s.player.grounded&&s.player.x>p.x+p.width/2+.1){
        landings.push({x:next.x,y:s.player.y,color:s.lanternColor});
        current++;jumping=false;await page.keyboard.up('Space');await page.keyboard.down('KeyD');
      }
      await step();
    }
    await page.keyboard.up('KeyD');await page.keyboard.up('Space');
    throw new Error('auto-player timed out on '+data.id+' at platform '+current+' snapshot '+JSON.stringify(await snap()));
  };

  await openLevel('vesper-01'); await start(); await completeLevel();
  assert.equal((await snap()).profile.unlocked.includes('vesper02'),true);
  for(const width of [390,512,1024]) {
    await page.setViewportSize({width,height:width===390?844:640});await step();
    await page.screenshot({path:`artifacts/progression-next-${width}.png`});
    assert.ok(await page.locator('#next-level').isVisible());
  }
  await Promise.all([page.waitForURL(/level=vesper02/),page.click('#next-level')]);
  await page.waitForTimeout(160); await step();assert.equal((await snap()).state,'playing');
  await page.keyboard.press('Escape');await page.click('#secondary');
  assert.equal(await page.locator('[data-level="vesper03"]:disabled').count(),1);
  for(const width of [390,512,1024]) {
    await page.setViewportSize({width,height:width===390?844:640});await step();
    await page.screenshot({path:`artifacts/progression-lock-${width}.png`});
  }
  await page.goto(base+'?level=vesper03');await page.waitForFunction(()=>window.Prismfall);await step();
  assert.equal((await snap()).level,'vesper-01','locked URL cannot start later level');
  await openLevel('vesper02');await start();await completeLevel();
  await page.reload();await page.waitForFunction(()=>window.Prismfall);await step();
  await page.click('#select-open');
  assert.equal(await page.locator('[data-level="vesper03"]:not(:disabled)').count(),1);
  // Use an explicit saved-progress fixture for the world-boundary navigation check.
  await page.evaluate(()=>{const p=JSON.parse(localStorage.getItem('prismfall-profile'));p.unlocked.push('vesper08');localStorage.setItem('prismfall-profile',JSON.stringify(p))});
  await openLevel('vesper08');await start();await completeLevel();
  assert.ok(await page.locator('#upgrade-shop').isVisible());
  await Promise.all([page.waitForURL(/level=ember01/),page.click('#next-level')]);
  await page.waitForTimeout(160);await step();assert.equal((await snap()).state,'playing');
  assert.equal((await snap()).level,'ember01');
  assert.deepEqual(errors,[]);await browser.close();
  console.log('PASS: goal-only locks, Next, world boundary, locked URL, reload and 390/512/1024 layout');
})().catch(e=>{console.error(e);process.exit(1)});
