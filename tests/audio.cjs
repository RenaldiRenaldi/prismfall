/* Synth-only score: real browser output, strict gesture unlock and real inputs.
   PCM evidence is measurement, not human listening approval. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const base=process.argv[2]||'http://127.0.0.1:8000';
(async()=>{
 fs.mkdirSync('artifacts/audio',{recursive:true});
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--enable-unsafe-swiftshader','--autoplay-policy=document-user-activation-required']});
 const context=await browser.newContext({serviceWorkers:'block',viewport:{width:512,height:320}}),page=await context.newPage(),errors=[],report=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(require('./level-fixture.cjs'));
 await page.addInitScript(()=>{
  let q=[],t=0;performance.now=()=>t;requestAnimationFrame=f=>q.push(f);
  window.__advance=()=>{t+=50;const b=q;q=[];b.forEach(f=>f(t))};
  const Native=window.AudioContext;
  window.AudioContext=function(...args){
   const ctx=new Native(...args),create=ctx.createGain.bind(ctx);let count=0,master,music;
   window.__audio={ctx,blocks:[],events:[]};
   ctx.createGain=()=>{
    const g=create();count++;
    if(count===1)master=g;
    if(count===2){
     music=g;
     const merger=ctx.createChannelMerger(4),effects=create(),processor=ctx.createScriptProcessor(2048,4,1),silent=create();silent.gain.value=0;
     master.connect(merger,0,0);music.connect(merger,0,1);effects.connect(merger,0,2);
     merger.connect(processor);processor.connect(silent).connect(ctx.destination);
     processor.onaudioprocess=e=>__audio.blocks.push([0,1,2].map(i=>Array.from(e.inputBuffer.getChannelData(i))));
     __audio.master=master;__audio.music=music;
     const connect=AudioNode.prototype.connect;
     AudioNode.prototype.connect=function(dest,...rest){
      if(dest===master&&this!==music)connect.call(this,effects);
      return connect.call(this,dest,...rest);
     };
    }
    return g;
   };
   return ctx;
  };
 });
 const step=()=>page.evaluate(()=>__advance()),snap=()=>page.evaluate(()=>Prismfall.snapshot());
 async function open(id,fixture=''){
  await page.unrouteAll();
  if(process.env.AUDIO_NEGATIVE)await page.route('**/game.js',r=>r.fulfill({contentType:'application/javascript',body:fs.readFileSync('game.js','utf8').replace('musicGain.connect(masterGain)','/* planted disconnected score bus */')}));
  if(fixture)await page.route('**/bundle.js',r=>r.fulfill({contentType:'application/javascript',body:fs.readFileSync('levels/bundle.js','utf8')+fixture}));
  await page.goto(base+'?level='+id);await page.waitForFunction(()=>window.Prismfall);await step();
  await page.click('#primary');await step();await page.waitForFunction(()=>__audio.ctx.state==='running');
  return page.evaluate(()=>Prismfall.levelData());
 }
 async function capture(name,n=50,action=null){
  await page.evaluate(()=>{__audio.blocks=[]});
  for(let i=0;i<n;i++){if(action)await action(i);await step();await page.waitForTimeout(20)}
  const data=await page.evaluate(()=>({blocks:__audio.blocks,rate:__audio.ctx.sampleRate}));
  assert.ok(data.blocks.length>5,'actual PCM callback count '+name);
  const channels=[0,1,2].map(c=>data.blocks.flatMap(b=>b[c]));
  const metrics=channels.map(samples=>({rms:Math.sqrt(samples.reduce((s,v)=>s+v*v,0)/samples.length),peak:samples.reduce((p,v)=>Math.max(p,Math.abs(v)),0)}));
  // Compare contemporaneous 20ms windows; a music peak before a cue is not masking.
  const windowSize=Math.round(data.rate*.02);let best=0,at=0;
  for(let start=0;start+windowSize<=channels[2].length;start+=windowSize){
   let energy=0;for(let i=start;i<start+windowSize;i++)energy+=channels[2][i]**2;
   if(energy>best){best=energy;at=start;}
  }
  let musicEnergy=0;for(let i=at;i<Math.min(at+windowSize,channels[1].length);i++)musicEnergy+=channels[1][i]**2;
  metrics[0].cue={sfxRms:Math.sqrt(best/windowSize),musicRms:Math.sqrt(musicEnergy/windowSize),leadDb:best>0?10*Math.log10(best/Math.max(1e-20,musicEnergy)):-999};
  const frames=channels[0].length,buf=Buffer.alloc(44+frames*2);
  buf.write('RIFF');buf.writeUInt32LE(buf.length-8,4);buf.write('WAVEfmt ',8);buf.writeUInt32LE(16,16);buf.writeUInt16LE(1,20);buf.writeUInt16LE(1,22);buf.writeUInt32LE(data.rate,24);buf.writeUInt32LE(data.rate*2,28);buf.writeUInt16LE(2,32);buf.writeUInt16LE(16,34);buf.write('data',36);buf.writeUInt32LE(frames*2,40);
  channels[0].forEach((v,i)=>buf.writeInt16LE(Math.round(Math.max(-1,Math.min(1,v))*32767),44+i*2));
  fs.writeFileSync('artifacts/audio/'+name+'.wav',buf);
  assert.ok(metrics.every(m=>Number.isFinite(m.rms)&&m.peak<.9),'finite unclipped output '+name);
  console.log('PCM',name,JSON.stringify(metrics));
  return metrics;
 }
 for(const [index,id] of ['vesper-01','ember01','solenne01'].entries()){
  const data=await open(id),route=data.platforms.filter(p=>p.route!=='lower');
  const quiet=await capture(id+'-score',65);
  assert.ok(quiet[0].rms>.010,'master output contains prominent score '+id);
  assert.ok(quiet[1].rms>.010,'music present above original bed '+id);
  const bpm=(await snap()).audio.bpm;assert.equal(bpm,[104,116,124][index]);
  let current=0,jumping=false,switched=false,done,maxProgress=0;
  await page.keyboard.down('KeyD');
  for(let frame=0;frame<1600;frame++){
   const s=await snap();maxProgress=Math.max(maxProgress,s.audio.progress);
   if(s.state==='complete'){done=s;break}assert.equal(s.state,'playing',id+' platform '+current);
   const p=route[current],next=route[Math.min(current+1,route.length-1)];
   const a=await page.evaluate(s=>Prismfall.project(s.player.x+5,s.player.y+.1),s);await page.mouse.move(a.x,a.y);
   const required=next.color&&next.color!=='any'?next.color:data.fireflies.find(f=>Math.abs(f.x-next.x)<.2)?.color;
   if(jumping&&!switched&&required&&required!==s.lanternColor&&s.player.y>p.y+.55&&s.switchCooldown<=0){await page.keyboard.press({gold:'Digit1',teal:'Digit2',rose:'Digit3'}[required]);switched=true}
   if(!jumping&&s.player.grounded&&s.player.x>p.x+p.width/2-.55){await page.keyboard.down('Space');jumping=true;switched=false}
   if(jumping&&data.world!=='VESPER'&&(next.y-p.y>1.8||next.x-p.x>6)&&!s.player.grounded&&s.player.airJumpAvailable&&s.player.vy<1&&s.player.vy> -2){await page.keyboard.up('Space');await page.keyboard.down('Space')}
   if(jumping&&s.player.x>next.x-.45)await page.keyboard.up('KeyD');
   if(jumping&&s.player.grounded&&s.player.x>p.x+p.width/2+.1){current++;jumping=false;await page.keyboard.up('Space');await page.keyboard.down('KeyD')}
   await step();
  }
  await page.keyboard.up('Space');await page.keyboard.up('KeyD');assert.ok(done,id+' actual win');assert.ok(maxProgress>.9);
  const goal=await capture(id+'-goal');assert.ok(goal[0].cue.leadDb>3.5,'goal SFX lead score');assert.equal((await snap()).audio.tension,0);
  await open(id);await page.keyboard.down('KeyA');
  for(let i=0;i<140&&(await snap()).state==='playing';i++)await step();
  await page.keyboard.up('KeyA');assert.equal((await snap()).state,'dead',id+' actual loss');
  const loss=await capture(id+'-loss');report.push({id,bpm,quiet,goal,loss,win:true,lossConfirmed:true});
 }
 // A wide, safe network fixture lets fuel run down without any runtime writes.
 const safe='\n{const l=LANTERN_LEVELS.find(l=>l.id==="ember01");l.platforms=[{x:0,y:0,width:100,depth:3}];l.fireflies=[];l.hazards=[{type:"sea",y:-5}];}';
 await open('ember01',safe);await page.keyboard.press('Digit2');await page.waitForTimeout(500);
 let s;for(let i=0;i<900;i++){s=await snap();if(s.fuel<12)break;await step()}
 assert.equal(s.state,'playing');assert.ok(s.audio.tension>.59,'low fuel raises tension');
 const tense=await capture('low-fuel',35);
 await open('ember01',safe);await page.waitForTimeout(500);
 // Jump is an actual cue over the active score, measured on separate output taps.
 const sfx=await capture('jump-over-score',12,async i=>{if(i===2)await page.keyboard.press('Space')});
 assert.ok(sfx[0].cue.leadDb>3.5,'jump leads music by >3.5 dB in its active window');
 await page.click('#mute-button');await page.waitForTimeout(300);
 const mute=await capture('muted',30,async i=>{if(i===2)await page.keyboard.press('Space')});
 assert.ok(mute[0].peak<.00001,'mute silences already scheduled music and SFX');
 assert.ok(mute[1].rms>.001,'negative control: score still running upstream of mute');
 await page.reload();await page.waitForFunction(()=>window.Prismfall);await step();assert.equal((await snap()).audio.muted,true,'mute persists');
 await page.click('#primary');await page.waitForTimeout(300);const persisted=await capture('persisted-mute',25);assert.ok(persisted[0].peak<.00001);
 await page.click('#mute-button');await page.waitForTimeout(300);const unmute=await capture('unmuted',30);assert.ok(unmute[0].rms>.002,'unmute restores score');
 const danger=safe.replace('l.hazards=[{type:"sea",y:-5}]','l.hazards=[{type:"sea",y:-5},{type:"wisp",x:2,y:1,color:"teal",speed:0,phase:0,rangeX:0,rangeY:0}]');
 await open('ember01',danger);assert.ok((await snap()).audio.tension>.4,'nearby hazard raises tension at full fuel');
 await page.waitForTimeout(500);
 const hit=await capture('hazard-over-score',35,async i=>{if(i===2)await page.keyboard.down('KeyD');if(i===14)await page.keyboard.up('KeyD')});
 assert.ok((await snap()).fuel<85,'actual hazard hit');assert.ok(hit[0].cue.leadDb>3.5,'hazard SFX lead score');
 const fly=safe.replace('l.fireflies=[]','l.fireflies=[{x:1.6,y:.8,color:"gold"}]');
 await open('ember01',fly);await page.waitForTimeout(500);
 const pickup=await capture('pickup-over-score',35,async i=>{if(i===2)await page.keyboard.down('KeyD');if(i===12)await page.keyboard.up('KeyD')});
 assert.equal((await snap()).collected,1);assert.ok(pickup[0].cue.leadDb>3.5,'pickup SFX lead score');
 report.push({hit,pickup});
 report.push({tense,sfx,mute,persisted,unmute});
 assert.deepEqual(errors,[]);fs.writeFileSync('artifacts/audio/report.json',JSON.stringify(report,null,2));
 await browser.close();console.log('PASS audio: 3 world wins/losses, PCM score/goal/loss, fuel/hazard layers, SFX hierarchy, mute persistence and restoration. No human listening approval.');
})().catch(e=>{console.error(e);process.exit(1)});
