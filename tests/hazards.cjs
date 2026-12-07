/* Polish 2A: real input + controlled clock; fixtures change authored data only. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const base=process.argv[2]||'http://127.0.0.1:8000';
const baseline='19983ba';
(async()=>{
 fs.mkdirSync('artifacts',{recursive:true});
 const browser=await chromium.launch({args:['--no-sandbox','--enable-unsafe-swiftshader'],executablePath:process.env.CHROMIUM_PATH||undefined});
 const errors=[],evidence={};
 const all=fs.readdirSync('levels').filter(f=>f.endsWith('.json')).map(f=>JSON.parse(fs.readFileSync('levels/'+f)));
 for(const f of fs.readdirSync('levels').filter(f=>/^vesper.*json$/.test(f))){
  const prior=execFileSync('git',['show',baseline+':levels/'+f],{encoding:'utf8'});
  if(f==='vesper03.json'){const expected=JSON.parse(prior);expected.fireflies.push({x:-2.35,y:.8,hidden:true});assert.deepEqual(JSON.parse(fs.readFileSync('levels/'+f)),expected);}
  else if(f!=='vesper08.json')assert.equal(fs.readFileSync('levels/'+f,'utf8'),prior);
  else {const expected=JSON.parse(prior),actual=JSON.parse(fs.readFileSync('levels/'+f));expected.platforms[1].width=5.8;for(const p of expected.platforms.slice(2))p.x=+(p.x+2.8).toFixed(2);for(const f of expected.fireflies.slice(1))f.x=+(f.x+2.8).toFixed(2);for(const h of expected.hazards)if(h.type==='wind'){h.x1+=2.8;h.x2+=2.8;}expected.goal.x=+(expected.goal.x+2.8).toFixed(2);assert.deepEqual(actual,expected,'exact VESPER 08 bypass repair only');}
 }
 const changed=all.filter(l=>l.hazards.some(h=>['shade','moth','spout'].includes(h.type)));
 assert.deepEqual(all.filter(l=>l.hazards.some(h=>h.type==='shade')).map(l=>l.id),['solenne02','solenne04','solenne06','solenne07']);
 assert.deepEqual(all.filter(l=>l.hazards.some(h=>h.type==='moth')).map(l=>l.id),['ember05','ember06','solenne03','solenne05']);
 assert.deepEqual(all.filter(l=>l.hazards.some(h=>h.type==='spout')).map(l=>l.id),['ember07','ember08','solenne05','solenne06','solenne07','solenne08']);
 assert.equal(fs.readFileSync('levels/solenne04.json','utf8'),execFileSync('git',['show','89e293a:levels/solenne04.json'],{encoding:'utf8'}),'SOLENNE 04 untouched');
 for(const l of changed){const spouts=l.hazards.filter(h=>h.type==='spout');assert.ok(spouts.length<=1);for(const h of spouts){assert.ok(l.platforms.some(p=>!p.crumble&&Math.abs(h.x-p.x)<=p.width/2-.35&&h.y===p.y),'solid chimney support');assert.deepEqual([h.interval,h.orbSpeed,h.arc],[2.8,1.6,.4]);}}
 for(const l of changed)for(const h of l.hazards.filter(h=>h.type==='moth')){assert.ok(h.hideTime+h.outTime>=3.5&&h.outTime<=h.hideTime);assert.ok(l.platforms.some(p=>!p.crumble&&Math.abs(h.x-p.x)<=p.width/2-.4&&Math.abs(h.y-p.y-.08)<.01),'moth has solid support '+l.id);}
 for(const l of changed){assert.ok(!l.id.startsWith('vesper'));if(l.hazards.some(h=>h.type==='shade')&&l.hazards.some(h=>h.type==='bird'))assert.ok(!l.platforms.some(p=>p.crumble));}
 async function fixture(id='solenne02',hazard=null,width=1024){
  const context=await browser.newContext({viewport:{width,height:width===390?844:width===512?320:640},serviceWorkers:'block',hasTouch:width===390,isMobile:width===390});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(require('./level-fixture.cjs'));
  await page.addInitScript(()=>{let callbacks=[],time=0;performance.now=()=>time;requestAnimationFrame=f=>callbacks.push(f);window.__advance=(ms=50)=>{time+=ms;const b=callbacks;callbacks=[];b.forEach(f=>f(time))}});
  if(hazard)await page.route('**/bundle.js',r=>r.fulfill({contentType:'application/javascript',body:fs.readFileSync('levels/bundle.js','utf8')+'\n{const l=LANTERN_LEVELS.find(l=>l.id==='+JSON.stringify(id)+');l.platforms=[{x:0,y:0,width:80,depth:3}];l.fireflies=[];l.hazards=[{type:"sea",y:-5},'+JSON.stringify(hazard)+'];}'}));
  await page.goto(base+'?level='+id);await page.waitForFunction(()=>window.Prismfall);
  const step=async(n=1,ms=50)=>{for(let i=0;i<n;i++)await page.evaluate(ms=>__advance(ms),ms)};
  const snap=()=>page.evaluate(()=>Prismfall.snapshot());
  const aim=async(x,y)=>{const p=await page.evaluate(([x,y])=>Prismfall.project(x,y),[x,y]);await page.mouse.move(p.x,p.y)};
  await step();await page.click('#primary');await step();return {page,context,step,snap,aim};
 }
 const shade={type:'shade',x:2,y:.75,color:'gold',speed:.9,range:6};
 let f=await fixture('solenne02',shade);await f.aim(2,.75);await f.step(10);let a=await f.snap();assert.ok(a.hazards.shades[0].frozen);await f.step(10);let b=await f.snap();assert.equal(a.hazards.shades[0].x,b.hazards.shades[0].x);
 await f.page.keyboard.press('Digit2');await f.step(10);b=await f.snap();assert.ok(!b.hazards.shades[0].frozen);assert.ok(b.hazards.shades[0].x<a.hazards.shades[0].x-.4);
 await f.page.keyboard.down('KeyA');await f.step(35);await f.page.keyboard.up('KeyA');await f.step(60);b=await f.snap();assert.ok(Math.hypot(b.hazards.shades[0].x-2,b.hazards.shades[0].y-.75)<.01,'leash returns to anchor');await f.context.close();
 f=await fixture('solenne02',{...shade,x:0,color:'teal'});a=await f.snap();assert.ok(Math.abs(100-a.fuel-a.elapsed*4.5-15)<1e-6,'shade contact drains exactly 15');await f.context.close();evidence.shade=true;
 const moth={type:'moth',x:0,y:.08,color:'teal',hideTime:2.2,outTime:1.6,phase:0,drain:10};
 f=await fixture('ember05',moth);await f.aim(0,0);
 const at=async(t)=>{for(let i=0;i<800;i++){const s=await f.snap();assert.equal(s.state,'playing',JSON.stringify(s));if(s.elapsed>=t-1e-7)return;await f.step(1,Math.max(1,Math.min(50,Math.ceil((t-s.elapsed)*1000))))}throw new Error('clock stalled '+JSON.stringify(await f.snap()))};
 await at(1.69);a=await f.snap();assert.ok(!a.hazards.moths[0].out&&!a.hazards.moths[0].telegraph);
 await at(1.71);a=await f.snap();assert.ok(a.hazards.moths[0].telegraph&&!a.hazards.moths[0].out,'warning begins 0.5s before emergence');
 await at(2.19);assert.ok((await f.snap()).hazards.moths[0].telegraph);
 await at(2.21);a=await f.snap();assert.ok(a.hazards.moths[0].out&&a.hazards.moths[0].hit);assert.ok(Math.abs(100-a.fuel-a.elapsed*3.2-10)<1e-5,'moth drains exactly ten');
 await at(3.79);a=await f.snap();assert.ok(a.hazards.moths[0].out);assert.ok(Math.abs(100-a.fuel-a.elapsed*3.2-10)<1e-5,'no second hit even after invulnerability expires');
 await at(3.81);assert.ok(!(await f.snap()).hazards.moths[0].out);
 await at(6.01);a=await f.snap();assert.ok(a.hazards.moths[0].out&&a.hazards.moths[0].hit);assert.ok(Math.abs(100-a.fuel-a.elapsed*3.2-20)<1e-5,'next appearance may hit once again');await f.context.close();
 f=await fixture('ember05',moth);await f.aim(0,0);await f.page.keyboard.press('Digit2');await f.step(12);assert.ok((await f.snap()).hazards.moths[0].sealed);
 await f.page.keyboard.press('Digit1');await f.step(46);a=await f.snap();assert.equal(a.lanternColor,'gold');assert.ok(a.elapsed>2.2&&a.elapsed<3.8);assert.ok(a.hazards.moths[0].sealed&&!a.hazards.moths[0].out,'seal suppresses entire next emergence even after colour changes');
 await f.step(28);assert.ok(!(await f.snap()).hazards.moths[0].sealed,'seal clears for next cycle');await f.step(44);assert.ok((await f.snap()).hazards.moths[0].out,'unsealed next cycle rises');
 await f.page.keyboard.press('KeyP');a=await f.snap();await f.step(10);assert.deepEqual((await f.snap()).hazards.moths,a.hazards.moths,'pause freezes rhythm');await f.context.close();evidence.moth=true;
 console.log('Checking Sootspout mechanics');
 const spout={type:'spout',x:12,y:0,color:'teal',interval:2.8,orbSpeed:1.6,arc:.4};
 f=await fixture('ember07',spout);
 await at(2.29);assert.ok(!(await f.snap()).hazards.spouts[0].telegraph);
 await at(2.31);assert.ok((await f.snap()).hazards.spouts[0].telegraph,'half-second glow');
 await at(2.79);assert.equal((await f.snap()).hazards.orbs.length,0);
 await at(2.81);a=await f.snap();assert.equal(a.hazards.spouts[0].shots,1);assert.equal(a.hazards.orbs.length,1);assert.ok(!a.hazards.spouts[0].telegraph);
 await at(3.21);a=await f.snap();
 await f.page.keyboard.down('KeyA');await at(3.71);await f.page.keyboard.up('KeyA');b=await f.snap();
 assert.ok(Math.abs(b.hazards.orbs[0].x-a.hazards.orbs[0].x+1.6*(b.elapsed-a.elapsed))<1e-8,'fixed speed despite keeper moving');
 assert.ok(Math.abs(b.hazards.orbs[0].y-.65-.4*Math.sin(Math.PI*b.hazards.orbs[0].age/2.5))<1e-8,'shallow arc');
 await f.page.keyboard.press('KeyP');a=await f.snap();await f.step(20);assert.deepEqual((await f.snap()).hazards,a.hazards,'pause freezes shots and orbs');await f.page.keyboard.press('KeyP');
 await at(5.29);assert.equal((await f.snap()).hazards.orbs.length,1);
 await at(5.31);assert.equal((await f.snap()).hazards.orbs.length,0,'orb expires at 2.5 seconds');
 await at(5.59);assert.equal((await f.snap()).hazards.spouts[0].shots,1);
 await at(5.61);a=await f.snap();assert.equal(a.hazards.spouts[0].shots,2,'repeat every 2.8s');assert.equal(a.hazards.orbs.length,1);await f.context.close();
 f=await fixture('ember07',{...spout,x:.45});await f.aim(0,.75);await at(2.81);a=await f.snap();
 assert.equal(a.hazards.orbs.length,0,'contact consumes orb');assert.ok(Math.abs(100-a.fuel-a.elapsed*3.2-10)<1e-5,'wrong colour contact drains exactly ten');
 await at(4.01);a=await f.snap();assert.ok(Math.abs(100-a.fuel-a.elapsed*3.2-10)<1e-5,'consumed orb cannot hit again');await f.context.close();
 f=await fixture('ember07',{...spout,x:.45});await f.aim(0,.75);await f.page.keyboard.press('Digit2');await at(2.81);a=await f.snap();
 assert.equal(a.hazards.spouts[0].shots,1);assert.equal(a.hazards.orbs.length,0,'matching light dissolves before contact');assert.ok(Math.abs(100-a.fuel-a.elapsed*3.2)<1e-5,'dissolving prevents damage');await f.context.close();
 f=await fixture('ember07',{...spout,x:2});await f.page.keyboard.press('Digit2');await f.aim(-4,2);await at(2.81);assert.equal((await f.snap()).hazards.orbs.length,1,'matching colour outside light cannot dissolve');
 await f.aim(1.5,.75);await f.step();assert.equal((await f.snap()).hazards.orbs.length,0,'aiming matching light pops orb');
 // Retry clears the previous shot and clock; no stale projectile at spawn.
 await f.page.keyboard.down('KeyA');await f.step(300);await f.page.keyboard.up('KeyA');await f.page.click('#primary');await f.step();a=await f.snap();assert.equal(a.hazards.spouts[0].shots,0);assert.equal(a.hazards.orbs.length,0);await f.context.close();evidence.spout=true;console.log('PASS Sootspout mechanics');
 async function win(f){const {page,step,snap,aim}=f;
  const completeLevel=async({captureAt=null}={})=>{
    // Navigation auto-starts gameplay while this test owns RAF. Render the
    // destination camera before projecting aim points or checking visibility.
    await step();
    const data=await page.evaluate(()=>Prismfall.levelData());
    // Session 4a authors the upper branch first; lower stones are an alternate
    // route, exercised independently by depth.cjs, not successive landings.
    const route=data.platforms.filter(p=>p.route!=="lower");
    let current=0,jumping=false,switched=false;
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
      if(!jumping&&s.player.grounded&&s.player.x>p.x+p.width/2-.55){
        await page.keyboard.down('Space');jumping=true;switched=false;
      }
      // Taller authored steps use the existing second press near the first apex.
      if(jumping&&data.world!=='VESPER'&&(next.y-p.y>1.8||next.x-p.x>6)&&!s.player.grounded&&s.player.airJumpAvailable&&s.player.vy<1&&s.player.vy> -2){
        await page.keyboard.up('Space');await page.keyboard.down('Space');
      }
      if(jumping&&s.player.x>next.x-.45)await page.keyboard.up('KeyD');
      if(jumping&&s.player.grounded&&s.player.x>p.x+p.width/2+.1){
        current++;jumping=false;await page.keyboard.up('Space');await page.keyboard.down('KeyD');
      }
      await step();
    }
    await page.keyboard.up('KeyD');await page.keyboard.up('Space');
    throw new Error('auto-player timed out on '+data.id+' at platform '+current+' snapshot '+JSON.stringify(await snap()));
  };

return completeLevel();}
 for(const l of changed){
  console.log('Checking win/loss',l.id);
  const f=await fixture(l.id);const won=await win(f);assert.equal(won.state,'complete');assert.equal(won.lives,3);
  await f.context.close();const loss=await fixture(l.id);await loss.page.keyboard.down('KeyA');await loss.step(70);assert.equal((await loss.snap()).state,'dead');await loss.context.close();
  evidence[l.id]={win:true,loss:true};
 }
 for(const width of [390,512,1024]){const f=await fixture('solenne02',null,width);await f.step(20);await f.page.screenshot({path:`artifacts/hazard-shade-${width}.png`});await f.context.close();}
 for(const width of [390,512,1024]){
  const f=await fixture('ember05',null,width);await f.aim(2,.08);await f.step(35);
  assert.ok((await f.snap()).hazards.moths[0].telegraph);await f.page.screenshot({path:`artifacts/hazard-moth-telegraph-${width}.png`});
  await f.step(16);assert.ok((await f.snap()).hazards.moths[0].out);await f.page.screenshot({path:`artifacts/hazard-moth-out-${width}.png`});
  await f.page.keyboard.press('Digit2');await f.step(32);assert.ok((await f.snap()).hazards.moths[0].sealed);await f.page.screenshot({path:`artifacts/hazard-moth-sealed-${width}.png`});await f.context.close();
 }
 for(const width of [390,512,1024]){
  const f=await fixture('ember07',null,width);await f.aim(2,.65);await f.step(48);
  assert.ok((await f.snap()).hazards.spouts[0].telegraph);await f.page.screenshot({path:`artifacts/hazard-spout-telegraph-${width}.png`});
  await f.step(10);assert.equal((await f.snap()).hazards.orbs.length,1);await f.page.screenshot({path:`artifacts/hazard-spout-shot-${width}.png`});
  await f.page.keyboard.press('Digit2');await f.step();assert.equal((await f.snap()).hazards.orbs.length,0);await f.page.screenshot({path:`artifacts/hazard-spout-dissolve-${width}.png`});await f.context.close();
 }
 assert.deepEqual(errors,[]);await browser.close();fs.writeFileSync('artifacts/hazards-qa.json',JSON.stringify(evidence,null,2));console.log('PASS hazards',evidence);
})().catch(e=>{console.error(e);process.exit(1)});
