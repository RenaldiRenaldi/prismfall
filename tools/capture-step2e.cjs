/* Final Pages capture: real inputs, 30fps fixed game clock, game's own offline-rendered audio.
   No source/level rewrites. Saved unlocks only select the three previously reached crossings.
   DRY_RUN=1 uses localhost and records state only; final capture fails on stale Pages bytes. */
const {chromium}=require('playwright');
const fs=require('node:fs'),net=require('node:net'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {spawnSync,execFileSync}=require('node:child_process');
const dry=!!process.env.DRY_RUN,out='media',work='../polish-2e-checks/clip-frames';
const local=!!process.env.LOCAL_FINAL;
const base=(dry||local)?'http://127.0.0.1:8000/':'https://renaldirenaldi.github.io/prismfall/';
async function proxy(){
 const raw=process.env.HTTPS_PROXY||process.env.https_proxy;if(!raw||dry)return null;
 const u=new URL(raw),auth=Buffer.from(decodeURIComponent(u.username)+':'+decodeURIComponent(u.password)).toString('base64');
 const server=net.createServer(client=>{
  let head=Buffer.alloc(0);client.once('error',()=>{});
  const read=chunk=>{
   head=Buffer.concat([head,chunk]);const end=head.indexOf('\r\n\r\n');if(end<0)return;client.off('data',read);
   const match=head.toString().match(/^CONNECT (\S+) HTTP/);if(!match)return client.end();
   const upstream=net.connect(Number(u.port||3128),u.hostname,()=>upstream.write(`CONNECT ${match[1]} HTTP/1.1\r\nHost: ${match[1]}\r\nProxy-Authorization: Basic ${auth}\r\n\r\n`));
   upstream.on('error',()=>client.destroy());client.on('close',()=>upstream.destroy());
   let response=Buffer.alloc(0);const accept=data=>{response=Buffer.concat([response,data]);const stop=response.indexOf('\r\n\r\n');if(stop<0)return;upstream.off('data',accept);if(!response.toString().startsWith('HTTP/1.1 200')&&!response.toString().startsWith('HTTP/1.0 200'))return client.end();client.write('HTTP/1.1 200 Connection Established\r\n\r\n');if(response.length>stop+4)client.write(response.subarray(stop+4));if(head.length>end+4)upstream.write(head.subarray(end+4));upstream.pipe(client);client.pipe(upstream)};upstream.on('data',accept);
  };client.on('data',read);
 });await new Promise(r=>server.listen(0,'127.0.0.1',r));return server;
}
(async()=>{
 fs.mkdirSync(out,{recursive:true});fs.mkdirSync(work,{recursive:true});
 const relay=await proxy();const browser=await chromium.launch({args:['--no-sandbox','--enable-unsafe-swiftshader','--ignore-certificate-errors',...(relay?['--proxy-server=http://127.0.0.1:'+relay.address().port]:[])]});
 const report={source:base,build:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),fps:30,duration:30,clock:'host-stepped 1/30 s; 1x playback',audio:'Game Web Audio graph scheduled on the same clock into OfflineAudioContext, 48kHz stereo; no replacement music',files:{},takes:[]};
 const errors=[];
 for(const [shot,id] of ['ember07','solenne02','ember07'].entries()){
  const context=await browser.newContext({viewport:{width:1024,height:640},deviceScaleFactor:1,serviceWorkers:'block'}),page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({id,dry})=>{
   const p=JSON.parse(localStorage.getItem('lanternfall-profile')||'{}');p.unlocked=['vesper-01',id];p.secrets=[];p.muted=false;localStorage.setItem('lanternfall-profile',JSON.stringify(p));
   let queue=[],time=0;performance.now=()=>time;requestAnimationFrame=f=>queue.push(f);
   window.__advance=()=>{time+=1000/30;const batch=queue;queue=[];batch.forEach(f=>f(time))};
   let audioStart=0;window.__filmTime=()=>Math.max(0,time/1000-audioStart);
   if(!dry)window.AudioContext=function(){
    audioStart=time/1000;const a=new OfflineAudioContext(2,48000*10,48000);window.__filmAudio=a;
    Object.defineProperty(a,'currentTime',{get:()=>__filmTime()});Object.defineProperty(a,'state',{get:()=> 'running'});a.resume=()=>Promise.resolve();return a;
   };
  },{id,dry});
  const response=await page.goto(base+'?level='+id,{waitUntil:'load',timeout:60000});assert.equal(response.status(),200);await page.waitForFunction(()=>window.Prismfall);
  if(shot===0&&!dry){
   for(const file of ['index.html','game.js','style.css','sw.js','levels/bundle.js']){
    const remote=await page.evaluate(async file=>{const r=await fetch(file,{cache:'no-store'});if(!r.ok)throw Error(file+' HTTP '+r.status);return Array.from(new Uint8Array(await r.arrayBuffer()))},file);
    const served=Buffer.from(remote),local=fs.readFileSync(file);assert.ok(served.equals(local),'Pages must match final build: '+file);report.files[file]=crypto.createHash('sha256').update(served).digest('hex');
   }
  }
  await page.evaluate(()=>__advance());await page.click('#primary');
  const data=await page.evaluate(()=>Prismfall.levelData());assert.equal(data.fireflies.filter(f=>f.hidden).length,0,'take has no hidden pickups');
  const route=data.platforms.filter(p=>p.route!=='lower');let current=0,jumping=false,switched=false,wait=15;
  const take={level:id,frames:[],switches:[],hazards:data.hazards.map(h=>h.type)};
  for(let frame=0;frame<300;frame++){
   const s=await page.evaluate(()=>Prismfall.snapshot());assert.equal(s.state,'playing',`${id} frame ${frame}: ${s.state}`);assert.equal(s.lives,3);assert.equal(s.profile.secrets.length,0);assert.ok(s.fuel>0);
   const p=route[Math.min(current,route.length-1)],next=route[Math.min(current+1,route.length-1)];
   const aim=await page.evaluate(s=>Prismfall.project(s.player.x+5,s.player.y+.1),s);await page.mouse.move(aim.x,aim.y);
   if(wait>0 || s.player.x > data.goal.x - 11){await page.keyboard.up('KeyD');await page.keyboard.up('Space');if(wait>0)wait--}else{
    await page.keyboard.down('KeyD');
    const fly=data.fireflies.find(f=>Math.abs(f.x-next.x)<.2);const required=next.color&&next.color!=='any'?next.color:fly?.color;
    if(jumping&&!switched&&required&&required!==s.lanternColor&&s.player.y>p.y+.55&&s.switchCooldown<=0){await page.keyboard.press({gold:'Digit1',teal:'Digit2',rose:'Digit3'}[required]);take.switches.push({frame,time:frame/30,color:required});switched=true}
    if(!jumping&&s.player.grounded&&s.player.x>p.x+p.width/2-.55){await page.keyboard.down('Space');jumping=true;switched=false}
    if(jumping&&(next.y-p.y>1.8||next.x-p.x>6)&&!s.player.grounded&&s.player.airJumpAvailable&&s.player.vy<1&&s.player.vy> -2){await page.keyboard.up('Space');await page.keyboard.down('Space')}
    if(jumping&&s.player.x>next.x-.45)await page.keyboard.up('KeyD');
    if(jumping&&s.player.grounded&&s.player.x>p.x+p.width/2+.1){current++;jumping=false;await page.keyboard.up('Space');await page.keyboard.up('KeyD');wait=10}
   }
   // Stay on the final ledge, leaving victory and further crossings to the player.
   if(current===route.length-1&&s.player.x>data.goal.x-6.0)await page.keyboard.up('KeyD');
   await page.evaluate(()=>__advance());const rendered=await page.evaluate(()=>Prismfall.snapshot());
   assert.ok(['playing','complete'].includes(rendered.state),`${id} frame ${frame} after input`);
   if(rendered.state==='complete') { take.completedAt=frame; break; }
   assert.equal(rendered.lives,3);assert.equal(rendered.profile.secrets.length,0);
   take.frames.push({frame,elapsed:rendered.elapsed,x:rendered.player.x,y:rendered.player.y,color:rendered.lanternColor,fuel:rendered.fuel,solid:rendered.solid,shots:rendered.hazards.spouts.map(s=>s.shots)});
   if(!dry)await page.screenshot({path:`${work}/${String(shot*300+frame).padStart(4,'0')}.png`});
  }
  assert.ok(Math.abs(take.frames.at(-1).elapsed-10)<.009,'10 seconds of actual gameplay');
  if(shot===0)assert.ok(take.switches.some(s=>s.time<10),'colour twist in opening 10 seconds');
  if(!dry){
   const pcm=await page.evaluate(async()=>{const b=await __filmAudio.startRendering();return {rate:b.sampleRate,channels:[Array.from(b.getChannelData(0)),Array.from(b.getChannelData(1))]}});
   let peak=0,energy=0;const count=pcm.channels[0].length,wav=Buffer.alloc(44+count*4);wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(2,22);wav.writeUInt32LE(pcm.rate,24);wav.writeUInt32LE(pcm.rate*4,28);wav.writeUInt16LE(4,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(count*4,40);
   for(let i=0;i<count;i++)for(let c=0;c<2;c++){const v=pcm.channels[c][i];assert.ok(Number.isFinite(v));peak=Math.max(peak,Math.abs(v));energy+=v*v;wav.writeInt16LE(Math.round(Math.max(-1,Math.min(1,v))*32767),44+(i*2+c)*2)}
   take.audio={peak,rms:Math.sqrt(energy/(count*2)),samples:count};assert.ok(peak<.9&&take.audio.rms>.001,'audible unclipped game audio');fs.writeFileSync(`${work}/shot-${shot}.wav`,wav);
  }
  report.takes.push(take);fs.writeFileSync(`${work}/${dry?'rehearsal':'manifest-progress'}.json`,JSON.stringify(report,null,2));console.log('PASS take',id,take.switches,take.frames.at(-1),take.audio||'rehearsal');await context.close();
 }
 assert.deepEqual(errors,[]);await browser.close();if(relay)relay.close();
 if(!dry){
  const args=['-y','-framerate','30','-i',`${work}/%04d.png`,...Array.from({length:3},(_,i)=>['-i',`${work}/shot-${i}.wav`]).flat(),'-filter_complex','[1:a]afade=t=in:d=0.015,afade=t=out:st=9.97:d=0.03[a0];[2:a]afade=t=in:d=0.015,afade=t=out:st=9.97:d=0.03[a1];[3:a]afade=t=in:d=0.015,afade=t=out:st=9.97:d=0.03[a2];[a0][a1][a2]concat=n=3:v=0:a=1[a]','-map','0:v','-map','[a]','-c:v','libx264','-preset','medium','-crf','25','-pix_fmt','yuv420p','-c:a','aac','-b:a','128k','-movflags','+faststart','-t','30',`${out}/prismfall-gameplay-30s.mp4`];
  assert.equal(spawnSync('ffmpeg',args,{stdio:'inherit'}).status,0);report.output={path:`${out}/prismfall-gameplay-30s.mp4`,bytes:fs.statSync(`${out}/prismfall-gameplay-30s.mp4`).size,sha256:crypto.createHash('sha256').update(fs.readFileSync(`${out}/prismfall-gameplay-30s.mp4`)).digest('hex')};
  fs.writeFileSync(`${out}/gameplay-30s-manifest.json`,JSON.stringify(report,null,2));
 }
})().catch(e=>{console.error(e);process.exit(1)});
