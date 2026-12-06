/* Polish 2A: real input + controlled clock; fixtures change authored data only. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const base=process.argv[2]||'http://127.0.0.1:8000';
const baseline='19983ba';
(async()=>{
 const browser=await chromium.launch({args:['--no-sandbox','--enable-unsafe-swiftshader'],executablePath:process.env.CHROMIUM_PATH||undefined});
 const errors=[],evidence={};
 const all=fs.readdirSync('levels').filter(f=>f.endsWith('.json')).map(f=>JSON.parse(fs.readFileSync('levels/'+f)));
 for(const f of fs.readdirSync('levels').filter(f=>/^vesper.*json$/.test(f)))assert.equal(fs.readFileSync('levels/'+f,'utf8'),execFileSync('git',['show',baseline+':levels/'+f],{encoding:'utf8'}));
 const changed=all.filter(l=>l.hazards.some(h=>['shade','moth','spout'].includes(h.type)));
 assert.deepEqual(all.filter(l=>l.hazards.some(h=>h.type==='shade')).map(l=>l.id),['solenne02','solenne04','solenne06','solenne07']);
 for(const l of changed){assert.ok(!l.id.startsWith('vesper'));if(l.hazards.some(h=>h.type==='shade')&&l.hazards.some(h=>h.type==='bird'))assert.ok(!l.platforms.some(p=>p.crumble));}
 async function fixture(id='solenne02',hazard=null,width=1024){
  const context=await browser.newContext({viewport:{width,height:width===390?844:width===512?320:640},serviceWorkers:'block',hasTouch:width===390,isMobile:width===390});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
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
 assert.deepEqual(errors,[]);await browser.close();fs.writeFileSync('artifacts/hazards-qa.json',JSON.stringify(evidence,null,2));console.log('PASS hazards',evidence);
})().catch(e=>{console.error(e);process.exit(1)});
