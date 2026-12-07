/* 2b-3: all 24 authored levels, actual keyboard/mouse, no runtime writes. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const base=process.argv[2]||'http://127.0.0.1:8000';
(async()=>{
 fs.mkdirSync('artifacts/tallstones',{recursive:true});
 const browser=await chromium.launch({args:['--no-sandbox','--enable-unsafe-swiftshader'],executablePath:process.env.CHROMIUM_PATH||undefined});
 const context=await browser.newContext({viewport:{width:1024,height:640},serviceWorkers:'block'}),page=await context.newPage(),errors=[],report=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(require('./level-fixture.cjs'));
 await page.addInitScript(()=>{let q=[],t=0;performance.now=()=>t;requestAnimationFrame=f=>q.push(f);window.__advance=()=>{t+=50;const b=q;q=[];b.forEach(f=>f(t))}});
 const step=()=>page.evaluate(()=>__advance()),snap=()=>page.evaluate(()=>Prismfall.snapshot());
 async function open(id){await page.goto(base+'?level='+id);await page.waitForFunction(()=>window.Prismfall);await step();await page.click('#primary');await step();return page.evaluate(()=>Prismfall.levelData())}
 async function aim(s){const p=await page.evaluate(s=>Prismfall.project(s.player.x+5,s.player.y+.1),s);await page.mouse.move(p.x,p.y)}
 await page.goto(base);await page.waitForFunction(()=>window.Prismfall);const ids=await page.evaluate(()=>LANTERN_LEVELS.map(l=>l.id));assert.equal(ids.length,24);
 const selected=process.env.BALANCE_LEVEL?[process.env.BALANCE_LEVEL]:ids;assert.ok(selected.every(id=>ids.includes(id)));
 for(const id of selected){
  const data=await open(id),route=data.platforms.filter(p=>p.route!=='lower');let current=0,jumping=false,switched=false,air=false,done,landings=[];
  await page.keyboard.down('KeyD');
  for(let frame=0;frame<1600;frame++){
   const s=await snap();if(process.env.BALANCE_TRACE&&current===2)console.log('TRACE',JSON.stringify(s.player),s.airJump.count);if(s.state==='complete'){done=s;break}assert.equal(s.state,'playing',id+' route '+current);
   const p=route[current],next=route[Math.min(current+1,route.length-1)];await aim(s);
   let required=next.color&&next.color!=='any'?next.color:data.fireflies.find(f=>Math.abs(f.x-next.x)<.2)?.color;
   if(jumping&&!switched&&required&&required!==s.lanternColor&&s.player.y>p.y+.55&&s.switchCooldown<=0){await page.keyboard.press({gold:'Digit1',teal:'Digit2',rose:'Digit3'}[required]);switched=true}
   if(!jumping&&s.player.grounded&&s.player.x>p.x+p.width/2-.55){await page.keyboard.down('Space');jumping=true;switched=false;air=false}
   if(jumping&&!air&&data.world!=='VESPER'&&(next.y-p.y>1.8||next.x-p.x>6)&&!s.player.grounded&&s.player.airJumpAvailable&&s.player.vy<1&&s.player.vy> -2){await page.keyboard.up('Space');await page.keyboard.down('Space');air=true}
   if(jumping&&s.player.x>next.x-.45)await page.keyboard.up('KeyD');
   if(jumping&&s.player.grounded&&s.player.x>p.x+p.width/2+.1){assert.ok(Math.abs(s.player.y-next.y)<.01,id+' actual landing');landings.push({x:next.x,y:s.player.y,color:s.lanternColor});current++;jumping=false;await page.keyboard.up('Space');await page.keyboard.down('KeyD')}
   await step();
  }
  await page.keyboard.up('Space');await page.keyboard.up('KeyD');assert.ok(done,id+' win');assert.equal(done.lives,3);
  const keyed=route.filter(p=>p.color&&p.color!=='any');assert.ok(keyed.every(p=>landings.some(l=>l.x===p.x&&l.y===p.y&&l.color===p.color)),id+' land on every authored colour key');
  assert.ok(done.collected>=data.fireflies.filter(f=>!f.hidden).length-1,id+' seek refills');
  const noRefillUpperBound=100-done.elapsed*data.fuel.drain,refillBenefit=done.fuel-noRefillUpperBound;
  assert.ok(refillBenefit>5,id+' refills must contribute >5 fuel, got '+refillBenefit);
  // Deliberate loss uses the same second press while moving away from safety.
  await open(id);await page.keyboard.down('KeyA');await page.keyboard.down('Space');for(let i=0;i<8;i++)await step();await page.keyboard.up('Space');await page.keyboard.down('Space');await step();assert.equal((await snap()).airJump.count,1,id+' losing run uses double jump');
  let lost;for(let i=0;i<140;i++){lost=await snap();if(lost.state==='dead')break;await step()}
  assert.equal(lost.state,'dead',id+' actual sea loss');assert.equal(lost.lives,2);await page.keyboard.up('Space');await page.keyboard.up('KeyA');
  // Try to bypass the full colour route by retaining one light and using the
  // longer jump on every crossing. This is an adversarial route, not a proof
  // over every possible input sequence. Successful bypasses fail this gate.
  let bypass=null;
  if(keyed.length){
   await open(id);const counts={gold:0,teal:0,rose:0};keyed.forEach(p=>counts[p.color]++);const wrong=Object.keys(counts).sort((a,b)=>counts[a]-counts[b])[0];await page.keyboard.press({gold:'Digit1',teal:'Digit2',rose:'Digit3'}[wrong]);await page.keyboard.down('KeyD');let inJump=false,boost=false;
   for(let i=0;i<500;i++){
    const s=await snap();if(s.state!=='playing'){bypass=s.state;break}await aim(s);
    if(s.player.grounded){inJump=false;boost=false;const standing=data.platforms.find(p=>Math.abs(p.y-s.player.y)<.01&&Math.abs(p.x-s.player.x)<p.width/2+.22);if(standing&&s.player.x>standing.x+standing.width/2-.35){await page.keyboard.up('Space');await page.keyboard.down('Space');inJump=true}}
    else if(!boost&&!s.player.grounded&&s.player.airJumpAvailable&&s.player.vy<1){await page.keyboard.up('Space');await page.keyboard.down('Space');boost=true;inJump=true}
    await step();
   }
   await page.keyboard.up('Space');await page.keyboard.up('KeyD');assert.equal(bypass,'dead',id+' fixed-light double-jump bypass must fail');
  }
  const row={id,win:true,loss:true,airJumps:done.airJump.count,collected:done.collected,fuel:done.fuel,elapsed:done.elapsed,noRefillUpperBound,refillBenefit,landings,bypass};report.push(row);fs.writeFileSync('artifacts/tallstones/balance.json',JSON.stringify(report,null,2));console.log('PASS balance',JSON.stringify(row));
 }
 assert.deepEqual(errors,[]);await browser.close();console.log('PASS',selected.length,'wins and double-jump losses, colour landings, refill contribution and fixed-light bypass attempts');
})().catch(e=>{console.error(e);process.exit(1)});
