/* Final 2F gaps only. session3/balance own all authored wins, balance owns pit
 * routes, bird/hazards own their mechanics and exact damage. This gate adds
 * every-level visible death + working retry, natural fuel exhaustion in each
 * world, hazard-driven death, strict wisp damage, and console collection.
 * Only hazard contact fixtures edit network level data; no runtime writes. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const base=process.argv[2]||'http://127.0.0.1:8000';
(async()=>{
 fs.mkdirSync('artifacts/qa-gate',{recursive:true});
 const browser=await chromium.launch({args:['--no-sandbox','--enable-unsafe-swiftshader']});
 const errors=[],report={source:require('child_process').execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),losses:[],fuel:[],hazards:[]};
 async function setup(id,hazard){
  const ctx=await browser.newContext({viewport:{width:1024,height:640},serviceWorkers:'block'}),page=await ctx.newPage();
  page.on('pageerror',e=>errors.push({id,error:e.message}));page.on('console',m=>{if(m.type()==='error')errors.push({id,error:m.text()})});
  await page.addInitScript(require('./level-fixture.cjs'));
  await page.addInitScript(()=>{let q=[],t=0;performance.now=()=>t;requestAnimationFrame=f=>q.push(f);window.__advance=()=>{t+=50;const b=q;q=[];b.forEach(f=>f(t))}});
  if(hazard)await page.route('**/levels/bundle.js',r=>r.fulfill({contentType:'application/javascript',body:fs.readFileSync('levels/bundle.js','utf8')+';{const l=LANTERN_LEVELS.find(l=>l.id==='+JSON.stringify(id)+');l.platforms=[{x:0,y:0,width:80,depth:3}];l.fireflies=[];l.hazards=[{type:"sea",y:-5},'+JSON.stringify(hazard)+'];}'}));
  await page.goto(base+'?level='+id);await page.waitForFunction(()=>window.Prismfall,{},{polling:100});
  const step=async(n=1)=>{for(let i=0;i<n;i++)await page.evaluate(()=>__advance())},snap=()=>page.evaluate(()=>Prismfall.snapshot());
  await step();await page.click('#primary');await step();assert.equal((await snap()).state,'playing');
  return {ctx,page,step,snap};
 }
 async function death(f,label,max=180){
  let s;for(let i=0;i<max;i++){s=await f.snap();if(s.state==='dead')break;assert.equal(s.state,'playing',label);await f.step()}
  assert.equal(s.state,'dead',label+' bounded death');assert.equal(s.lives,2);
  assert.equal(await f.page.locator('#screen-title').innerText(),'LIGHT\nLOST');assert.ok(await f.page.locator('#primary').isVisible());
  const frozen=s.elapsed;await f.step(5);assert.equal((await f.snap()).elapsed,frozen);
  await f.page.keyboard.up('KeyA');await f.page.keyboard.up('KeyD');
  await f.page.click('#primary');await f.step();s=await f.snap();assert.equal(s.state,'playing',label+' retry');assert.equal(s.lives,2);assert.ok(s.fuel>98);assert.ok(s.elapsed<.1);
  const x=s.player.x;await f.page.keyboard.down('KeyD');await f.step(3);await f.page.keyboard.up('KeyD');assert.ok((await f.snap()).player.x>x,label+' responsive retry');
  return true;
 }
 const levels=fs.readdirSync('levels').filter(x=>x.endsWith('.json')).map(x=>JSON.parse(fs.readFileSync('levels/'+x)));assert.equal(levels.length,24);
 for(const l of levels){const f=await setup(l.id);await f.page.keyboard.down('KeyA');await death(f,l.id);report.losses.push({id:l.id,death:true,retry:true});await f.ctx.close();console.log('PASS death + retry',l.id)}
 // Ordinary authored spawn, no fuel edits: wait safely rather than collect refills.
 for(const id of ['vesper-01','ember01','solenne01']){const f=await setup(id);let exhausted=false;
  for(let i=0;i<800;i++){const s=await f.snap();if(s.fuel===0)exhausted=true;if(s.state==='dead')break;assert.equal(s.state,'playing');await f.step()}
  assert.ok(exhausted,id+' natural fuel exhaustion observed');await death(f,id+' fuel',1);report.fuel.push(id);await f.ctx.close();console.log('PASS natural fuel death + retry',id)}
 // Wisp's existing session3 assertion has a 0.2 tolerance; isolate a first
 // contact and require exact floating-point damage after ordinary clock drain.
 const fixtures=[{type:'wisp',x:3,y:.75,rangeX:0,rangeY:0,speed:0,phase:0},{type:'shade',x:3,y:.75,color:'teal',speed:.9,range:6},{type:'bird',x1:2.9,x2:3.1,y:.75,bob:0,speed:.05,phase:0},{type:'moth',x:3,y:.08,color:'teal',hideTime:2.2,outTime:1.6,phase:0,drain:10},{type:'spout',x:3.45,y:0,color:'teal',interval:2.8,orbSpeed:1.6,arc:.4}];
 // Hazards sit at x≈3, away from the x=0 spawn, so a retry respawns on safe
 // ground; the bot walks to the hazard for first contact instead.
 const targetX=(s,h)=>h.type==='wisp'?s.hazards.wisps[0]?.x:h.type==='shade'?s.hazards.shades[0]?.x:h.type==='bird'?s.hazards.birds[0]?.x:h.type==='moth'?s.hazards.moths[0]?.x:h.type==='spout'?s.hazards.spouts[0]?.x:0;
 for(const h of fixtures){const f=await setup('ember01',h);let hit;
  for(let i=0;i<120;i++){const s=await f.snap(),damage=100-s.fuel-s.elapsed*3.2;if(damage>1){hit=s;assert.ok(Math.abs(damage-(['wisp','shade'].includes(h.type)?15:10))<1e-8,h.type+' exact LIGHT');break}const t=targetX(s,h);await f.page.keyboard.up('KeyA');await f.page.keyboard.up('KeyD');if(t!==undefined&&Math.abs(s.player.x-t)>.15)await f.page.keyboard.down(s.player.x>t?'KeyA':'KeyD');await f.step()}
  assert.ok(hit,h.type+' contact actually happened');
  // Deliberate repeated contact: track the moving hazard using real movement.
  for(let i=0;i<800;i++){const s=await f.snap();if(s.state==='dead')break;assert.equal(s.state,'playing');const target=targetX(s,h);await f.page.keyboard.up('KeyA');await f.page.keyboard.up('KeyD');if(target!==undefined&&Math.abs(s.player.x-target)>.15)await f.page.keyboard.down(s.player.x>target?'KeyA':'KeyD');await f.step()}
  await death(f,h.type+' contact/fuel',1);report.hazards.push({type:h.type,exactDamage:true,death:true,retry:true});await f.ctx.close();console.log('PASS exact damage, contact death + retry',h.type)
 }
 assert.equal(report.losses.length,24);assert.deepEqual(errors,[]);report.consoleErrors=errors;fs.writeFileSync('artifacts/qa-gate/report.json',JSON.stringify(report,null,2));await browser.close();console.log('PASS final QA gaps',JSON.stringify(report));
})().catch(e=>{console.error(e);process.exit(1)});
