/* PRISMFALL — original jam implementation. World units: player feet, platform tops. */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const touchDevice = matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
  if (touchDevice) {
    document.body.classList.add("touch");
    $("play-footer").firstElementChild.textContent = "◀ ▶ MOVE · JUMP · DRAG TO AIM · ● SWITCH COLOUR";
    $("instructions").innerHTML = '<div><b>◀ ▶</b><span>MOVE</span></div><div><b>JUMP</b><span>JUMP</span></div><div><b>DRAG</b><span>AIM LIGHT</span></div><div><b>● COLOUR</b><span>SWITCH COLOUR</span></div>';
  }
  const fpsMeter = $("fps-meter");
  fpsMeter.hidden = new URLSearchParams(location.search).get("fps") !== "1";
  const frameTimes = [];
  let meterLastFrame = null, meterLastUpdate = -Infinity;
  function updateFpsMeter(now) {
    // Raw rAF intervals, independent of the capped simulation timestep.
    if (fpsMeter.hidden) return;
    if (meterLastFrame !== null && now > meterLastFrame) {
      frameTimes.push(now - meterLastFrame);
      if (frameTimes.length > 120) frameTimes.shift();
    }
    meterLastFrame = now;
    if (!frameTimes.length || now - meterLastUpdate < 500) return;
    meterLastUpdate = now;
    const sorted = frameTimes.slice().sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    const p95 = sorted[Math.ceil(sorted.length * .95) - 1];
    const { calls, triangles } = renderer.info.render;
    fpsMeter.textContent = `FPS ${Math.round(1000 / median)} (med) · p95 ${p95.toFixed(1)}ms · ${calls} calls · ${triangles.toLocaleString("en-US")} tris`;
  }
  const requested = new URLSearchParams(location.search).get("level");
  const requestedId=requested==="vesper01"?"vesper-01":requested;
  const campaign = [
    ["vesper-01", ...Array.from({length:7},(_,i)=>"vesper"+String(i+2).padStart(2,"0"))],
    Array.from({length:8},(_,i)=>"ember"+String(i+1).padStart(2,"0")),
    Array.from({length:8},(_,i)=>"solenne"+String(i+1).padStart(2,"0")),
  ];
  const campaignIds = campaign.flat();
  const memoryStore = {};
  const blankProfile = () => ({
    unlocked:["vesper-01"], bank:0, banked:[], secrets:[], upgrades:{capacity:0,radius:0,magnet:0},
    autoAdvance:false, muted:false, bestLevels:{}, bestWorlds:{}, bestTotal:{bestTime:null,bestScore:0},
    runWorlds:{}, runLevels:{}, runTime:0, runScore:0,
  });
  function availableStores() {
    const stores=[];
    try{stores.push(window.localStorage)}catch{}
    try{stores.push(window.sessionStorage)}catch{}
    return stores;
  }
  function readStored(key, fallback) {
    for (const store of availableStores()) {
      try { const value=store.getItem(key); if(value!==null) return JSON.parse(value); } catch {}
    }
    return memoryStore[key] === undefined ? fallback : memoryStore[key];
  }
  function writeStored(key, value) {
    memoryStore[key]=value;
    for (const store of availableStores()) {
      try { store.setItem(key,JSON.stringify(value)); return true; } catch {}
    }
    return false;
  }
  const profile = Object.assign(blankProfile(), readStored("prismfall-profile",{}));
  profile.upgrades = Object.assign({capacity:0,radius:0,magnet:0},profile.upgrades||{});
  for (const key of ["capacity","radius","magnet"]) profile.upgrades[key]=Math.max(0,Math.min(2,Math.floor(Number(profile.upgrades[key])||0)));
  profile.unlocked = Array.isArray(profile.unlocked) ? profile.unlocked : ["vesper-01"];
  profile.banked = Array.isArray(profile.banked) ? profile.banked : [];
  profile.secrets = ["VESPER","EMBER","SOLENNE"].filter(world => Array.isArray(profile.secrets) && profile.secrets.includes(world));
  profile.bestWorlds ||= {}; profile.runWorlds ||= {};
  const worldOpeners = campaign.map(w => w[0]); // judges see every world + colour mechanic at once
  const isUnlocked = (id) => worldOpeners.includes(id) || profile.unlocked.includes(id);
  // P0 depth: monster boss arena + endless-style Prism Trial (daily seed).
  const mode = requestedId === "boss" ? "boss" : requestedId === "trial" ? "trial" : "campaign";
  function syntheticLevel() {
    const cols = ["gold","teal","rose"];
    if (mode === "boss") return { id:"boss", world:"EMBER", name:"The Dark Warden", spawn:{x:0,y:0},
      fuel:{capacity:100,drain:2.4,pickup:30},
      platforms:[{x:0,y:0,width:8,depth:2.7},{x:6.5,y:.7,width:4.2,depth:2.2,color:"gold"},{x:11.5,y:1.4,width:4.2,depth:2.2,color:"teal"},{x:16.5,y:.7,width:4.2,depth:2.2,color:"rose"},{x:21.5,y:1.4,width:4.2,depth:2.2,color:"gold"},{x:27,y:0.6,width:7,depth:3.4}],
      fireflies:cols.concat(cols).map((c,i)=>({x:6+i*4.2,y:3.4,color:c})),
      signs:[{x:0.5,y:7.1,text:"⚠ THE DARK WARDEN — BURN IT WITH ITS WEAK COLOUR"}],
      hazards:[{type:"sea",y:-5}], goal:{x:28.5,y:0.6},
      charts:{timeTarget:90,fireflyTarget:4,descriptions:["Slay the Dark Warden","Gather fireflies","Arrive within 90 seconds"]}, par:60 };
    let seed = Number(new Date().toISOString().slice(0,10).replace(/-/g,"")) || 731;
    const rnd = () => { seed=(seed*1664525+1013904223)>>>0; return seed/4294967296; };
    const platforms=[{x:0,y:0,width:7,depth:2.7}], fireflies=[]; let y=0;
    for (let i=1;i<=48;i++){ y=Math.max(-1,Math.min(4,y+(rnd()-.45)*1.6));
      const c=cols[i%3]; platforms.push({x:i*4.6,y:+y.toFixed(2),width:Math.max(2.2,3.4-i*.02),depth:2.2,color:c});
      if(i%2===0)fireflies.push({x:i*4.6,y:+(y+1.2).toFixed(2),color:c}); }
    platforms.push({x:49*4.6,y:1,width:8,depth:3.4});
    return { id:"trial", world:"SOLENNE", name:"Prism Trial — daily endless", spawn:{x:0,y:0},
      fuel:{capacity:100,drain:2.2,pickup:26}, platforms, fireflies,
      signs:[{x:5,y:5.4,text:"PRISM TRIAL — OUTRUN THE WARDEN · Q SWITCH COLOUR"}],
      hazards:[{type:"sea",y:-5}], goal:{x:49*4.6+1,y:1},
      charts:{timeTarget:120,fireflyTarget:12,descriptions:["Finish the Trial","Gather fireflies","Arrive within 120 seconds"]}, par:90 };
  }
  // Apply the same lock to links/bookmarks as to the picker.
  const level = mode !== "campaign" ? syntheticLevel()
    : window.LANTERN_LEVELS.find(l => l.id === requestedId && isUnlocked(l.id)) || window.LANTERN_LEVELS[0];
  if (requestedId && requestedId !== level.id) {
    const url = new URL(location.href); url.searchParams.set("level", level.id);
    history.replaceState(null, "", url);
    sessionRemove("prismfall-autostart"); sessionRemove("prismfall-continue-run");
  }
  const prismatic = level.world !== "VESPER";
  const campaignIndex = campaignIds.indexOf(level.id);
  const worldNumber = mode === "boss" ? 1 : mode === "trial" ? 2
    : campaign.findIndex(list => list.includes(level.id));
  function saveProfile(){ writeStored("prismfall-profile",profile); }
  function sessionGet(key) { try{return sessionStorage.getItem(key)}catch{return memoryStore[key]??null} }
  function sessionSet(key,value) { try{sessionStorage.setItem(key,String(value))}catch{memoryStore[key]=String(value)} }
  function sessionRemove(key) { try{sessionStorage.removeItem(key)}catch{} delete memoryStore[key]; }
  const colors = ["gold", "teal", "rose"];
  // Bright hues stay legible as the primary visual signal at small sizes.
  const palette = { gold: 0xffc928, teal: 0x00edc2, rose: 0xff4387 };
  let lanternColor = "gold", switchCooldown = 0;
  const matches = (color) => !color || color === "any" || color === lanternColor;
  const T = THREE;
  let renderer;
  try {
    renderer = new T.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
  } catch (e) {
    $("error").hidden = false;
    $("error").textContent =
      "PRISMFALL needs WebGL. Please enable hardware acceleration and reopen the game.";
    return;
  }
  let pixelRatio = Math.min(devicePixelRatio || 1, 1.75);
  renderer.setPixelRatio(pixelRatio);
  renderer.setClearColor(0x0b1026);
  renderer.outputColorSpace = T.SRGBColorSpace;
  $("game").appendChild(renderer.domElement);
  const scene = new T.Scene();
  scene.fog = new T.FogExp2(0x18244d, 0.015);
  const camera = new T.OrthographicCamera(-14, 14, 8, -8, 0.1, 160);
  const ambient = new T.HemisphereLight(0xb8ceff, 0x3d2d65, 2.35);
  scene.add(ambient);
  const moon = new T.DirectionalLight(0xb1c8ff, 2.8);
  moon.position.set(-8, 14, 9);
  scene.add(moon);
  const warm = new T.PointLight(0xffbd58, 22, 11, 1.7);
  scene.add(warm);
  const beaconLight = new T.PointLight(0xffd166, 55, 19, 1.5);
  beaconLight.position.set(level.goal.x, 7, 2);
  scene.add(beaconLight);
  let seed = 731;
  function rand() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const material = (color, extra = {}) =>
    new T.MeshStandardMaterial({
      color,
      flatShading: true,
      roughness: 1,
      ...extra,
    });
  function mesh(geo, mat, x = 0, y = 0, z = 0, parent = scene) {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }
  function box(w, h, d, mat, x, y, z, parent) {
    return mesh(new T.BoxGeometry(w, h, d), mat, x, y, z, parent);
  }
  const uniforms = {
    pool: { value: new T.Vector2(3, 0) },
    power: { value: 1 },
    clock: { value: 0 },
    tint: { value: new T.Color(0xffd166) },
    stoneMode: { value: 0 },
    activeMode: { value: 1 },
    litRadius: { value: 3.8 },
  };
  const rockMaterial = new T.ShaderMaterial({
    transparent: true,
    uniforms,
    vertexShader: `
 varying vec3 world; varying vec3 norm;
 void main(){ world=(modelMatrix*vec4(position,1.)).xyz;norm=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*vec4(world,1.); }`,
    fragmentShader: `
 uniform vec3 tint; uniform float stoneMode; uniform float activeMode; uniform vec2 pool; uniform float power; uniform float clock; uniform float litRadius; uniform float crumbleAlpha; varying vec3 world; varying vec3 norm;
 void main(){float d=distance(world.xy,pool);float lit=(1.-smoothstep(litRadius-.35,litRadius+.05,d))*power;
 if(stoneMode>0. && abs(stoneMode-activeMode)>.1) lit=0.;
 float facet=.38+.45*max(0.,dot(normalize(norm),normalize(vec3(-.4,1.,.8))));
 vec3 ghost=vec3(.12,.16,.29)*facet;vec3 stone=mix(vec3(.31,.30,.38),vec3(1.,.72,.20),max(0.,norm.y))*facet;
 if(activeMode>1. || stoneMode>0.) stone=mix(vec3(.20,.24,.34),tint,max(0.,norm.y))*facet;
 vec3 litStone=stone*(1.+lit*.72)+tint*lit*.32;
 gl_FragColor=vec4(mix(ghost,litStone,lit),mix(.32,1.,lit)*crumbleAlpha);
 #include <colorspace_fragment>
 }`,
  });
  const platforms = level.platforms.map((p, i) => {
    const group = new T.Group();
    scene.add(group);
    const mode = colors.indexOf(p.color) + 1;
    const stone = rockMaterial.clone();
    stone.uniforms = { ...uniforms, stoneMode: { value: mode }, crumbleAlpha: { value: 1 } };
    box(p.width, 0.3, p.depth, stone, p.x, p.y - 0.15, 0, group);
    const rock = mesh(
      new T.CylinderGeometry(1, 0.35, 1.65, 5, 1),
      stone,
      p.x,
      p.y - 1.1,
      0,
      group,
    );
    rock.scale.set(p.width * 0.56, 1, p.depth * 0.6);
    rock.rotation.y = 0.3 + i * 0.71;
    // Fine edge glints make the next island legible even before it wakes.
    const edge = box(
      p.width,
      0.025,
      0.035,
      material(0x8ea6c9, {
        emissive: 0x4b668e,
        emissiveIntensity: 0.6,
        transparent: true,
        opacity: 0.68,
      }),
      p.x,
      p.y + 0.015,
      p.depth / 2,
      group,
    );
    if (mode) {
      edge.visible = false;
      // One shader face per stone: solid / dotted / dashed rim and distinct runes.
      const face = new T.ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: { ...uniforms, mode: { value: mode },
          hue: { value: new T.Color(palette[p.color]) },
          center: { value: new T.Vector2(p.x, p.y) }, width: { value: p.width } },
        vertexShader: `varying vec2 uvv;void main(){uvv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `varying vec2 uvv;uniform vec3 hue;uniform float mode;uniform float activeMode;
          uniform float width;uniform vec2 center;uniform vec2 pool;uniform float power;uniform float litRadius;
          void main(){vec2 w=center+vec2((uvv.x-.5)*width,(uvv.y-1.)*.52);
          float lit=(1.-smoothstep(litRadius-.35,litRadius+.05,distance(w,pool)))*power*step(abs(mode-activeMode),.1);
          float phase=mod(uvv.x*width,.44);
          float pattern=mode<1.5?1.:mode<2.5?1.-step(.10,phase):1.-step(.29,phase);
          float rim=step(.89,uvv.y)*pattern;
          vec2 r=vec2(fract(uvv.x*width/ .8)-.5,(uvv.y-.47)*1.4);
          float rune=mode<1.5?1.-step(.055,abs(abs(r.x)+abs(r.y)-.26)):
            mode<2.5?1.-step(.055,abs(length(r)-.23)):
            1.-step(.055,abs(abs(r.x)-abs(r.y)));
          rune*=step(.20,uvv.y)*(1.-step(.77,uvv.y));
          float a=max(rim,rune);float brightness=mode<1.5?1.:mode<2.5?.78:.58;
          gl_FragColor=vec4(mix(hue,vec3(1.),.24*(1.-lit))*brightness*(1.+lit*1.8),a*(.66+.34*lit));
          #include <colorspace_fragment>
          }`,
      });
      mesh(new T.PlaneGeometry(p.width, .52), face, p.x, p.y-.16, p.depth/2+.025, group);
    }
    const cracks = [];
    if (p.crumble) {
      for (const [ox, oy, angle] of [[-.28, .02, .75], [.08, -.02, -1.1], [.36, .01, .55]]) {
        const mark = box(.34, .035, .035, material(0x171423, { emissive: 0x46334c, emissiveIntensity: .45, transparent:true }), p.x + ox, p.y + oy, p.depth / 2 + .045, group);
        mark.rotation.z = angle; mark.visible = false; cracks.push(mark);
      }
    }
    return { ...p, group, edge, cracks, stone, crumbleTime: 0, crumbleActivated: false, crumbled: false };
  });
  // A radial, warm pool in the actual XY collision plane. No textures.
  const haloMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { gold: { value: new T.Color(0xffbc25) } },
    vertexShader: `varying vec2 uvv;void main(){uvv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 uvv;uniform vec3 gold;void main(){float d=length(uvv-.5)*2.;float a=pow(max(0.,1.-d),1.8)*.27;gl_FragColor=vec4(gold,a);
      #include <colorspace_fragment>
    }`,
  });
  const poolHalo = mesh(new T.PlaneGeometry(8.8, 8.8), haloMat, 3, 0, -0.5);
  const personalHalo = mesh(
    new T.PlaneGeometry(6, 6),
    haloMat.clone(),
    0,
    -0.55,
    1,
  );
  const keeperTrail = [];
  for (let i = 0; i < 3; i++) {
    keeperTrail.push(mesh(new T.CircleGeometry(0.16 - i * 0.025, 12),
      new T.MeshBasicMaterial({ color: i === 0 ? 0xffd166 : 0xf5a623,
        transparent: true, opacity: 0.18 - i * 0.045, depthWrite: false }),
      0, 0, 1.2 - i * 0.02));
  }
  // One quad, with analytic angular/longitudinal falloff: no hard triangle edge.
  const beamGeo = new T.PlaneGeometry(1, 1);
  const beam = mesh(beamGeo, new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide,
    blending: T.AdditiveBlending,
    uniforms: { tint: { value: new T.Color(palette.gold) } },
    vertexShader: `varying vec2 uvv;void main(){uvv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 uvv;uniform vec3 tint;void main(){
      float along=uvv.y;
      float spread=.025+.975*along;
      float radial=abs(uvv.x-.5)*2./spread;
      float feather=exp(-radial*radial*3.5)*(1.-smoothstep(.65,1.,radial));
      float endFade=1.-smoothstep(.32,1.,along);
      float density=(.64*exp(-along*2.2)+.14)*endFade;
      gl_FragColor=vec4(tint*1.3,feather*density);
      #include <colorspace_fragment>
    }`,
  }));
  const lanternWorld = new T.Vector3();
  const sourceGlow = mesh(new T.PlaneGeometry(2.3, 2.3), new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { tint: { value: new T.Color(palette.gold) } },
    vertexShader: `varying vec2 uvv;void main(){uvv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 uvv;uniform vec3 tint;void main(){
      float d=length(uvv-.5)*2.;
      float halo=exp(-d*d*7.)*(1.-smoothstep(.65,1.,d))*.52;
      float core=exp(-d*d*270.);
      gl_FragColor=vec4(mix(tint,vec3(1.,.97,.85),core),halo+core*.9);
      #include <colorspace_fragment>
    }`,
  }));
  // Controlled black/navy cloth with a thin hue rim; bright scene lights cannot
  // turn the coat into a saturated body. The same material works on every screen.
  const keeperTint = { value: new T.Color(palette.gold) };
  function cloth(base) {
    return new T.ShaderMaterial({
      uniforms: { tint: keeperTint, base: { value: new T.Color(base) } },
      vertexShader: `varying vec3 n;varying vec3 eye;void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);
        eye=normalize(-p.xyz);gl_Position=projectionMatrix*p;}`,
      fragmentShader: `uniform vec3 tint;uniform vec3 base;varying vec3 n;varying vec3 eye;
        void main(){float rim=pow(1.-abs(dot(normalize(n),normalize(eye))),5.);
        float lanternEdge=smoothstep(-.1,.9,normalize(n).x);
        gl_FragColor=vec4(base*(.95+.45*max(0.,normalize(n).y))+tint*(rim*.42+lanternEdge*.05),1.);
        #include <colorspace_fragment>
      }`,
    });
  }
  // Adventurer explorer: wide-brim hat, teal cloak, mustard scarf, backpack
  // with bedroll, belt and boots, hand wrapped over the lantern handle.
  // Render parts only; collision and player height stay independent.
  const keeper = new T.Group();
  scene.add(keeper);
  const coat = cloth(0x1f7a6d), dark = cloth(0x4a3220), red = cloth(0xe8a33d),
    pack = cloth(0x8a5a2b), cloak = cloth(0x14665a), cream = cloth(0xf2e3c2),
    skin = new T.MeshBasicMaterial({ color: 0xd8a36a }),
    eye = new T.MeshBasicMaterial({ color: 0xffe5a2 }),
    gold = material(0xffffb7, { emissive: 0xffb522, emissiveIntensity: 0.9 });
  function joint(parent, x, y, z) {
    const g = new T.Group(); g.position.set(x, y, z); parent.add(g); return g;
  }
  const torso = joint(keeper, 0, .69, 0);
  // Cloak sweeping behind the back (-x is behind; the face looks +x).
  const cloakBack = box(.10, .78, .40, cloak, -.27, .22, 0, torso);
  cloakBack.rotation.z = -.10;
  const cloakHem = box(.16, .20, .44, cloak, -.33, -.14, 0, torso);
  cloakHem.rotation.z = -.18;
  box(.44, .64, .30, coat, 0, .31, 0, torso);
  box(.52, .17, .32, cloak, 0, .54, 0, torso);
  // Cream shirt front, crossed chest strap and belt with brass buckle.
  box(.30, .44, .02, cream, 0, .26, .16, torso);
  const strap = box(.09, .58, .02, pack, 0, .30, .175, torso);
  strap.rotation.z = .55;
  box(.46, .10, .32, dark, 0, .02, 0, torso);
  box(.11, .07, .02, red, .08, .02, .17, torso);
  // Mustard scarf with a tail over the shoulder.
  box(.30, .10, .30, red, 0, .61, 0, torso);
  const scarfTail = box(.12, .30, .03, red, -.10, .42, .17, torso);
  scarfTail.rotation.z = .12;
  // Backpack with flap, bedroll on top and a side pouch.
  box(.24, .48, .38, pack, -.34, .34, 0, torso);
  box(.26, .16, .40, dark, -.34, .52, 0, torso);
  const bedroll = mesh(new T.CylinderGeometry(.10, .10, .44, 10), red, -.34, .68, 0, torso);
  bedroll.rotation.x = Math.PI / 2;
  box(.16, .20, .10, cream, -.36, .20, .24, torso);
  box(.27, .12, .27, cloak, 0, .65, 0, torso);
  const head = joint(torso, 0, .78, 0);
  box(.20, .24, .19, skin, .025, 0, .035, head);
  // Hair under the hat, then a wide-brim explorer hat with a band.
  box(.22, .10, .21, dark, -.01, .10, .02, head);
  const brim = mesh(new T.CylinderGeometry(.30, .32, .035, 14), pack, 0, .16, .01, head);
  brim.rotation.z = -.06;
  mesh(new T.CylinderGeometry(.155, .175, .17, 12), pack, 0, .25, .01, head);
  mesh(new T.CylinderGeometry(.180, .185, .055, 12), red, 0, .185, .01, head);
  const nose = mesh(new T.TetrahedronGeometry(.045), skin, .12, -.012, .055, head);
  nose.scale.set(.8, 1, 1);
  mesh(new T.PlaneGeometry(.13, .035), dark, .035, .085, .145, head);
  mesh(new T.PlaneGeometry(.035, .021), dark, .074, .035, .130, head);
  mesh(new T.PlaneGeometry(.014, .012), eye, .082, .035, .140, head);
  const knees = [], legs = [-1, 1].map(side => {
    const hip = joint(keeper, side * .095, .70, side * .065);
    box(.115, .30, .145, dark, 0, -.15, 0, hip);
    const knee = joint(hip, 0, -.30, 0); knees.push(knee);
    box(.105, .27, .13, dark, 0, -.135, 0, knee);
    // One closed boot profile replaces two overlapping boxes.
    const bootShape = new T.Shape();
    bootShape.moveTo(-.065, -.24); bootShape.lineTo(.065, -.24);
    bootShape.lineTo(.065, -.30); bootShape.lineTo(.155, -.307);
    bootShape.lineTo(.155, -.382); bootShape.lineTo(-.065, -.382);
    bootShape.closePath();
    const bootGeometry = new T.ExtrudeGeometry(bootShape,
      { depth: .19, bevelEnabled: false, steps: 1 });
    bootGeometry.translate(0, .30, 0);
    mesh(bootGeometry, dark, 0, -.30, -.07, knee);
    return hip;
  });
  const freeArm = joint(torso, -.17, .54, -.07);
  box(.135, .28, .15, coat, 0, -.14, 0, freeArm);
  box(.12, .24, .14, coat, .045, -.37, .01, freeArm);
  box(.10, .12, .12, skin, .06, -.53, .01, freeArm);
  const carryArm = joint(torso, .16, .54, .13);
  const upperSleeve = box(.14, .30, .16, coat, .075, -.105, 0, carryArm);
  upperSleeve.rotation.z = .62;
  box(.30, .125, .15, coat, .25, -.17, 0, carryArm);
  box(.105, .11, .13, skin, .435, -.17, 0, carryArm);
  // Thumb curls down beside the handle. Hand, handle and lamp share a rig.
  const thumb = mesh(new T.TetrahedronGeometry(.045), skin, .47, -.205, .055, carryArm);
  thumb.scale.set(.5, 1, .6);
  const lantern = new T.Group();
  carryArm.add(lantern);
  lantern.position.set(.46, -.43, 0);
  const lanternMaterial = gold.clone();
  box(.20, .30, .19, lanternMaterial, 0, 0, 0, lantern);
  box(.27, .055, .25, dark, 0, .18, 0, lantern);
  box(.26, .05, .24, dark, 0, -.18, 0, lantern);
  mesh(new T.TorusGeometry(.10, .018, 3, 4), dark, 0, .25, 0, lantern);

  // Batch the small articulated pieces by material. Source joints remain the
  // rig, but only five merged surfaces draw, keeping the existing scene budget.
  const keeperBatches = new Map();
  keeper.traverse(part => {
    if (!part.isMesh || part.material === lanternMaterial) return;
    const geometry = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry;
    const entry = { part, geometry, offset: 0 };
    if (!keeperBatches.has(part.material)) keeperBatches.set(part.material, { parts: [], count: 0 });
    const batch = keeperBatches.get(part.material);
    entry.offset = batch.count; batch.count += geometry.attributes.position.count;
    batch.parts.push(entry); part.visible = false;
  });
  for (const [mat, batch] of keeperBatches) {
    const geometry = new T.BufferGeometry();
    for (const key of ['position', 'normal']) geometry.setAttribute(key,
      new T.BufferAttribute(new Float32Array(batch.count * 3), 3).setUsage(T.DynamicDrawUsage));
    batch.mesh = new T.Mesh(geometry, mat); batch.mesh.frustumCulled = false;
    keeper.add(batch.mesh);
  }
  const keeperInverse = new T.Matrix4(), partMatrix = new T.Matrix4(),
    partNormal = new T.Matrix3(), partVertex = new T.Vector3();
  function updateKeeperSurfaces() {
    keeper.updateMatrixWorld(true);
    keeperInverse.copy(keeper.matrixWorld).invert();
    for (const batch of keeperBatches.values()) {
      for (const { part, geometry, offset } of batch.parts) {
        partMatrix.multiplyMatrices(keeperInverse, part.matrixWorld);
        partNormal.getNormalMatrix(partMatrix);
        for (const key of ['position', 'normal']) {
          const source = geometry.attributes[key], target = batch.mesh.geometry.attributes[key];
          for (let i = 0; i < source.count; i++) {
            partVertex.fromBufferAttribute(source, i);
            if (key === 'position') partVertex.applyMatrix4(partMatrix);
            else partVertex.applyMatrix3(partNormal).normalize();
            target.setXYZ(offset + i, partVertex.x, partVertex.y, partVertex.z);
          }
        }
      }
      batch.mesh.geometry.attributes.position.needsUpdate = true;
      batch.mesh.geometry.attributes.normal.needsUpdate = true;
    }
  }
  // Cosmetic pose state never feeds back into the fixed-step player.
  let gaitPhase = 0, gaitWeight = 0, airWeight = 0, lastPoseX = null,
    poseFacing = .1, poseClock = 0;
  function poseKeeper(dt, active) {
    const poseDt = state === "paused" ? 0 : dt;
    poseClock += poseDt;
    const blend = 1 - Math.exp(-poseDt * 14);
    const speed = active ? Math.abs(player.vx) : 0;
    const moving = active && player.grounded ? Math.min(1, speed / 2) : 0;
    gaitWeight += (moving - gaitWeight) * blend;
    airWeight += ((active && !player.grounded ? 1 : 0) - airWeight) * blend;
    const distance = lastPoseX === null ? 0 : Math.abs(player.x - lastPoseX);
    if (active && player.grounded && distance < 1) gaitPhase += distance / 1.5 * Math.PI * 2;
    lastPoseX = player.x;
    const targetFacing = player.facing < 0 ? Math.PI - .1 : .1;
    poseFacing += (targetFacing - poseFacing) * (1 - Math.exp(-poseDt * 12));
    keeper.rotation.y = poseFacing;
    const landing = active && player.landSquash > 0
      ? Math.sin(player.landSquash / .14 * Math.PI) : 0;
    const bob = (.5 - .5 * Math.cos(gaitPhase * 2)) * .025 * gaitWeight;
    torso.position.y = .69 + bob - landing * .035;
    torso.scale.y = 1 + Math.sin(poseClock * 1.8) * .008 * (1 - gaitWeight);
    // Look briefly toward the horizon once per slow idle cycle.
    head.rotation.y = Math.pow(Math.max(0, Math.sin(poseClock * .45)), 8) * .22 * (1 - gaitWeight);
    head.rotation.z = Math.sin(poseClock * 1.8 + .3) * .012;
    const stride = .16 + Math.min(1, speed / 5.2) * .10;
    legs.forEach((hip, i) => {
      const cycle = (gaitPhase / (Math.PI * 2) + i * .5) % 1;
      // Half-cycle planted sweep; half-cycle eased return with toe clearance.
      const swing = cycle < .5 ? 0 : Math.sin((cycle - .5) * Math.PI * 2);
      const footX = cycle < .5 ? stride * (1 - cycle * 4)
        : -stride * Math.cos((cycle - .5) * Math.PI * 2);
      const tuck = player.vy > 0 ? .17 : .035;
      const x = footX * gaitWeight + (i ? -.08 : .13) * airWeight;
      const y = -.598 + .048 * gaitWeight + swing * .14 * gaitWeight + tuck * airWeight + landing * .07;
      const length = Math.min(.598, Math.hypot(x, y));
      // Two equal segments: knee bends forward, boots stay level on contact.
      const bend = Math.acos(length / .60);
      hip.rotation.z = Math.atan2(x, -y) + bend;
      knees[i].rotation.z = -2 * bend;
      hip.position.y = .70 + bob - .04 * gaitWeight - landing * .035;
      // Boots are the last two source shapes below each knee.
      knees[i].children.slice(1).forEach(boot => {
        boot.rotation.z = -(hip.rotation.z + knees[i].rotation.z) * (1 - swing * .4);
      });
    });
    freeArm.rotation.z = -Math.sin(gaitPhase) * (.18 + speed * .025) * gaitWeight - airWeight * .20;
    // The carry arm has a restrained counter-swing; hand and handle cannot detach.
    carryArm.rotation.z = Math.sin(gaitPhase) * .055 * gaitWeight
      + Math.sin(poseClock * 1.4) * .025 * (1 - gaitWeight) - airWeight * .07;
  }
  // Black sea and scattered moonlit ripples beneath the crossing.
  const sea = mesh(
    new T.PlaneGeometry(240, 160),
    material(0x071323, { metalness: 0.5, roughness: 0.45 }),
    22,
    -5.7,
    -18,
  );
  sea.rotation.x = -Math.PI / 2;
  const ripples = [];
  for (let i = 0; i < 95; i++) {
    const m = box(
      0.2 + rand() * 2,
      0.012,
      0.035,
      material(i % 5 === 0 ? 0x375169 : 0x1b304c),
      rand() * 100 - 25,
      -5.64,
      rand() * 55 - 22,
    );
    ripples.push(m);
  }
  for (let i = 0; i < 20; i++) {
    const x = rand() * 120 - 35,
      h = 1 + rand() * 1.4;
    const m = mesh(
      new T.ConeGeometry(0.9 + rand() * 1.5, h, 4),
      material(i % 2 ? 0x171c38 : 0x20223d),
      x,
      -5.2 + h / 2,
      -8 - rand() * 14,
    );
    m.rotation.y = rand() * 3;
  }
  // Blue hour: clip-space geometry remains a distant backdrop at every aspect
  // ratio. Reserve the top 19% for HUD, and end the veils above the play line.
  // A separate PRNG deliberately leaves every existing atmosphere seed intact.
  let skySeed = 190731;
  const skyRand = () => ((skySeed = (skySeed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const skyClock = { value: 0 };
  const skyBlocks = { value:Array.from({length:4},()=>new T.Vector4(-2,-2,-1,-1)) };
  const skyResolution = { value:new T.Vector2(1,1) };
  let skyLayoutKey="";
  const skyBlockUniforms={skyBlock0:{value:skyBlocks.value[0]},skyBlock1:{value:skyBlocks.value[1]},
    skyBlock2:{value:skyBlocks.value[2]},skyBlock3:{value:skyBlocks.value[3]}};
  const skyMaskShader=`uniform vec4 skyBlock0;uniform vec4 skyBlock1;uniform vec4 skyBlock2;uniform vec4 skyBlock3;
    float skyHit(vec4 b,vec2 p){return step(b.x-.012,p.x)*step(p.x,b.z+.012)*step(b.y-.02,p.y)*step(p.y,b.w+.02);}
    float clearSky(vec2 p){return 1.-max(max(skyHit(skyBlock0,p),skyHit(skyBlock1,p)),
      max(skyHit(skyBlock2,p),skyHit(skyBlock3,p)));}`;
  const skyLayer = new T.Group();
  scene.add(skyLayer);
  const skyVertex = `varying vec2 uvv;varying vec2 screenUV;
    void main(){uvv=uv;vec4 p=modelMatrix*vec4(position,1.);screenUV=p.xy*.5+.5;
    gl_Position=vec4(p.xy,-.16+p.z,1.);}`;
  function skyQuad(w,h,x,y,fragment,extra={},additive=true,order=-100) {
    const m = mesh(new T.PlaneGeometry(w,h),new T.ShaderMaterial({
      transparent:additive,depthWrite:!additive,depthTest:true,fog:false,
      blending:additive?T.AdditiveBlending:T.NormalBlending,
      uniforms:{clock:skyClock,...skyBlockUniforms,skyResolution,...extra},vertexShader:skyVertex,
      fragmentShader:`varying vec2 uvv;varying vec2 screenUV;uniform float clock;uniform vec2 skyResolution;
        ${skyMaskShader}
        ${additive?fragment.replace("void main()","void skyFragment()"):fragment}
        ${additive?"void main(){skyFragment();gl_FragColor.a*=clearSky(gl_FragCoord.xy/skyResolution);}":""}`,
    }),x,y,0,skyLayer);
    m.frustumCulled=false;m.renderOrder=order;
    return m;
  }
  const skyGradient = skyQuad(2,2,0,0,`
    void main(){float y=screenUV.y;
      vec3 indigo=vec3(.030,.045,.135),violet=vec3(.235,.145,.455);
      vec3 rose=vec3(.640,.255,.460),gold=vec3(.960,.620,.280);
      vec3 c=mix(violet,indigo,smoothstep(.70,1.,y));
      c=mix(c,rose*.62,exp(-pow((y-.685)/.115,2.)));
      c=mix(c,gold*.52,exp(-pow((y-.628)/.030,2.))*.80);
      c+=vec3(.10,.16,.22)*exp(-pow((y-.80)/.10,2.));
      c=mix(vec3(.026,.043,.094),c,smoothstep(.48,.63,y));
      gl_FragColor=vec4(c,1.);
    }`,{},false);
  // One faint stellar river, with a broad, irregular dust glow underneath.
  const milkyGlow = skyQuad(2,.46,0,.44,`
    void main(){float d=(uvv.y-.5-(uvv.x-.5)*.38)*4.;
      float dust=.62+.22*sin(uvv.x*27.)+.16*sin(uvv.x*63.+uvv.y*18.);
      float a=exp(-d*d*8.)*dust*.115;
      a*=(1.-smoothstep(.76,.80,screenUV.y))*smoothstep(.63,.68,screenUV.y);
      gl_FragColor=vec4(vec3(.55,.60,.85),a);
    }`);
  function skyPoints(count,heroes) {
    const pos=[],tints=[],sizes=[],phases=[];
    for(let i=0;i<count;i++) {
      const x=skyRand()*1.98-.99;
      const y=heroes ? .18+skyRand()*.43 : .44+x*.085+(skyRand()+skyRand()+skyRand()-1.5)*.065;
      pos.push(x,y,0);
      const c=new T.Color([0xf4eedb,0xd5e4ef,0xa6d5d7][i%3]);
      tints.push(c.r,c.g,c.b);sizes.push(heroes?2.3+skyRand()*1.1:.75+skyRand()*1.1);
      phases.push(heroes&&i<7?skyRand()*6.28:-10);
    }
    const geo=new T.BufferGeometry();
    for(const [key,values,n] of [['position',pos,3],['tint',tints,3],['size',sizes,1],['phase',phases,1]])
      geo.setAttribute(key,new T.Float32BufferAttribute(values,n));
    const points=new T.Points(geo,new T.ShaderMaterial({
      transparent:true,depthWrite:false,uniforms:{clock:skyClock,...skyBlockUniforms,pixelRatio:{value:Math.min(devicePixelRatio,1.75)},resolution:{value:new T.Vector2(1,1)}},
      vertexShader:`attribute vec3 tint;attribute float size;attribute float phase;uniform float pixelRatio;
        varying vec3 color;varying vec2 screenUV;varying float twinkle;varying float glow;uniform float clock;
        void main(){color=tint;screenUV=position.xy*.5+.5;glow=phase<0.?0.:1.;twinkle=phase<0.?1.:.94+.06*sin(clock*.65+phase);
        gl_Position=vec4(position.xy,-.17,1.);gl_PointSize=size*pixelRatio${heroes?'*(phase<0.?1.:2.4)':''};}`,
      fragmentShader:`varying vec3 color;varying vec2 screenUV;varying float twinkle;varying float glow;uniform vec2 resolution;${skyMaskShader}
        void main(){float r=length(gl_PointCoord-.5)*2.;
        // Mask per fragment, not at the star centre: a point sprite's
        // varying is constant across its fragments, so a star centred just
        // outside a HUD box would otherwise bleed 1px inside it (two leaked
        // pixels at 512px once the mute box moved to y=80 in Session 4b).
        gl_FragColor=vec4(color,clearSky(gl_FragCoord.xy/resolution)*${heroes?'.96':'.50'}*twinkle*mix(1.-smoothstep(.45,1.,r),(1.-smoothstep(.15,.43,r))+.08*pow(max(0.,1.-r),2.),glow));
        #include <colorspace_fragment>
        }`,
    }));
    points.frustumCulled=false;points.renderOrder=-98;skyLayer.add(points);return points;
  }
  const milkyStars=skyPoints(580,false),heroStars=skyPoints(52,true);
  // Two curtains, each one quad: vertical folds with a feathered lower edge.
  const auroras=[0x2ec4b6,0xff4387].map((color,i)=>skyQuad(1.7,.37,i?.18:-.16,i?.36:.42,`
    uniform vec3 tint;uniform float phase;uniform float alpha;
    void main(){float x=uvv.x+sin(clock*.209+phase)*.016;
      float crest=.60+.12*sin(x*7.+clock*.16+phase)+.045*sin(x*20.-clock*.12);
      float folds=pow(.5+.5*sin(x*92.+sin(x*17.+clock*.2)*2.),3.);
      float veil=exp(-pow((uvv.y-crest)/.22,2.))*(.24+folds*.76);
      float mask=smoothstep(0.,.18,uvv.x)*(1.-smoothstep(.80,1.,uvv.x));
      mask*=smoothstep(.60,.65,screenUV.y)*(1.-smoothstep(.78,.81,screenUV.y));
      gl_FragColor=vec4(tint,veil*mask*alpha);
      #include <colorspace_fragment>
    }`,{tint:{value:new T.Color(color)},phase:{value:i*2.4},alpha:{value:i?.09:.12}},true,-97));
  // Three broad scalloped puffs, lit above with a dark belly. Each costs one quad.
  const skyClouds=[[-.71,.35,.88,.23,.0016], [.12,.30,.73,.21,-.0011], [.70,.38,.66,.22,.0008]].map(([x,y,w,h,speed],i)=>{
    const m=skyQuad(w,h,x,y,`
      void main(){vec2 p=uvv;
        float d=min(length((p-vec2(.25,.45))/vec2(.25,.31)),
          min(length((p-vec2(.48,.55))/vec2(.28,.39)),length((p-vec2(.74,.43))/vec2(.25,.28))));
        float a=(1.-smoothstep(.50,1.,d))*.20;
        vec3 c=mix(vec3(.16,.13,.32),vec3(.85,.72,.78),smoothstep(.30,.72,p.y));c+=vec3(.28,.16,.05)*pow(smoothstep(.55,.95,p.y),2.);
        gl_FragColor=vec4(c,a);
        #include <colorspace_fragment>
      }`,{},true,-96);
    // Normal blending preserves the darker underside rather than adding haze.
    m.material.blending=T.NormalBlending;
    m.position.z=-i*.002;
    return {mesh:m,x,speed,phase:i};
  });
  // Keep the moon's established lighthouse-side position, with soft layered halos.
  const moonSkyVertex=`varying vec2 uvv;varying vec2 screenUV;void main(){uvv=uv;
    vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);
    // Counter the downward view's depth offset; the moon stays at its world X.
    p.y=.49+position.y*projectionMatrix[1][1];p.z=-.2;screenUV=p.xy*.5+.5;gl_Position=p;}`;
  const moonHalos=[ [5.4,.045], [3.5,.085], [2.1,.18] ].map(([radius,alpha])=>
    mesh(new T.PlaneGeometry(radius*2,radius*2),new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      uniforms:{alpha:{value:alpha},...skyBlockUniforms,skyResolution},vertexShader:moonSkyVertex,
      fragmentShader:`varying vec2 uvv;varying vec2 screenUV;uniform float alpha;uniform vec2 skyResolution;${skyMaskShader}
      void main(){float r=length((uvv-.5)*2.);
        gl_FragColor=vec4(.52,.63,.88,pow(max(0.,1.-r),2.)*alpha*clearSky(gl_FragCoord.xy/skyResolution));
        #include <colorspace_fragment>
      }`,
    }),39,8.2,-27));
  const moonDisc=mesh(new T.CircleGeometry(1.35,32),new T.ShaderMaterial({
    transparent:true,uniforms:{...skyBlockUniforms,skyResolution},vertexShader:moonSkyVertex,
    fragmentShader:`varying vec2 screenUV;varying vec2 uvv;uniform vec2 skyResolution;${skyMaskShader}
      void main(){float a=clearSky(gl_FragCoord.xy/skyResolution);if(a<.5)discard;vec2 q=uvv-.5;float crater=smoothstep(.16,.05,length(q-vec2(-.14,.10)))*.10+smoothstep(.11,.03,length(q-vec2(.16,-.06)))*.08+smoothstep(.08,.02,length(q-vec2(.02,.22)))*.07;float shade=.92+.14*uvv.x-crater;gl_FragColor=vec4(vec3(.93,.94,.99)*shade,.96);}`,
  }),39,8.2,-26.8);
  moonDisc.frustumCulled=false;
  moonHalos.forEach(m=>{m.frustumCulled=false;});
  const mist = [];
  const mistMaterial = new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { tint: { value: new T.Color(0x8794b5) }, alpha: { value: 0.05 } },
    vertexShader: `varying vec2 uvv;void main(){uvv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 uvv;uniform vec3 tint;uniform float alpha;void main(){float d=length((uvv-.5)*2.);float a=pow(max(0.,1.-d),2.)*alpha;gl_FragColor=vec4(tint,a);
      #include <colorspace_fragment>
    }`,
  });
  for (let i = 0; i < 7; i++) {
    const puff = mesh(new T.PlaneGeometry(1, 1), mistMaterial.clone(),
      rand() * 70 - 12, -0.3 + rand() * 6, -13 - rand() * 8);
    puff.scale.set(4 + rand() * 6, 0.45 + rand() * 0.65, 1);
    puff.material.uniforms.alpha.value = 0.045 + rand() * 0.025;
    mist.push({ mesh: puff, speed: 0.08 + rand() * 0.12 });
  }
  const motes = [];
  for (let i = 0; i < 34; i++) {
    const mote = mesh(new T.IcosahedronGeometry(0.045 + rand() * 0.045, 0),
      new T.MeshBasicMaterial({ color: i % 4 ? 0x2ec4b6 : 0xffd166,
        transparent: true, opacity: 0.32 + rand() * 0.45 }),
      rand() * 78 - 12, rand() * 10 - 1, -5 - rand() * 8);
    motes.push({ mesh: mote, x: mote.position.x, y: mote.position.y, phase: rand() * 6.28, speed: 0.2 + rand() * 0.25 });
  }
  // Water reads as a distant surface through sparse moving moonlit strokes.
  const waterGlints = [];
  for (let i = 0; i < 36; i++) {
    const glint = box(0.35 + rand() * 1.5, 0.018, 0.025,
      material(i % 4 ? 0x314766 : 0x607392, { transparent: true, opacity: 0.18 + rand() * 0.22, emissive: 0x182942, emissiveIntensity: 0.3 }),
      rand() * 90 - 15, -2.4 - rand() * 2.2, -3 - rand() * 7);
    waterGlints.push({ mesh: glint, x: glint.position.x, phase: rand() * 6.28 });
  }
  const starPositions = [];
  for (let i = 0; i < 220; i++)
    starPositions.push(rand() * 160 - 50, rand() * 18 - 5, -28 - rand() * 25);
  const starGeo = new T.BufferGeometry();
  starGeo.setAttribute(
    "position",
    new T.Float32BufferAttribute(starPositions, 3),
  );
  scene.add(
    new T.Points(
      starGeo,
      new T.PointsMaterial({
        color: 0xb9c9e4,
        size: 1.2,
        transparent: true,
        opacity: 0.65,
        sizeAttenuation: false,
      }),
    ),
  );
  // Lighthouse: warm window, octagonal stone tower, balcony, and a long amber beam.
  const tower = new T.Group();
  tower.position.set(level.goal.x, level.goal.y, 0);
  scene.add(tower);
  mesh(
    new T.CylinderGeometry(0.51, 0.8, 4.2, 8),
    material(0xabb3bf),
    0,
    2.1,
    0,
    tower,
  );
  mesh(
    new T.CylinderGeometry(0.56, 0.66, 0.55, 8),
    material(0x334b63),
    0,
    0.3,
    0,
    tower,
  );
  box(0.35, 0.65, 0.05, dark, 0, 0.36, 0.77, tower);
  for (let y = 1.4; y < 4; y += 1.1)
    box(0.19, 0.33, 0.06, gold, 0, y, 0.62 - y * 0.022, tower);
  mesh(
    new T.CylinderGeometry(0.92, 0.92, 0.15, 8),
    material(0x263a50),
    0,
    4.2,
    0,
    tower,
  );
  mesh(new T.CylinderGeometry(0.58, 0.58, 0.85, 8), gold, 0, 4.72, 0, tower);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    box(
      0.055,
      1,
      0.055,
      dark,
      Math.cos(a) * 0.6,
      4.7,
      Math.sin(a) * 0.6,
      tower,
    );
  }
  mesh(new T.ConeGeometry(0.95, 0.7, 8), material(0x243b50), 0, 5.5, 0, tower);
  mesh(new T.ConeGeometry(0.05, 0.6, 4), gold, 0, 6.1, 0, tower);
  const beaconBeam = mesh(
    new T.ConeGeometry(0.62, 12, 32, 1, true),
    new T.MeshBasicMaterial({
      color: 0xfff0bd,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
    }),
    -7,
    4.7,
    -1,
    tower,
  );
  beaconBeam.rotation.z = -Math.PI / 2;
  for (let i = 0; i < 14; i++) {
    const a = rand() * Math.PI * 2;
    mesh(
      new T.ConeGeometry(0.3 + rand() * 0.4, 0.6 + rand(), 4),
      material(0x42616a),
      level.goal.x + Math.cos(a) * 2,
      level.goal.y - 0.1,
      Math.sin(a) * 1.5,
    );
  }
  const visualBursts = [];
  function spawnBurst(x,y,color,layers=1) {
    for(let i=0;i<layers;i++){
      const ring=mesh(new T.TorusGeometry(.16,.025,4,24),
        new T.MeshBasicMaterial({color,transparent:true,opacity:.86,depthWrite:false,
          blending:T.AdditiveBlending}),x,y,.55);
      visualBursts.push({ring,start:simTime+i*.045,duration:.34,spread:1+i*.45});
    }
  }
  const fireflies = level.fireflies.map((f, i) => {
    const group = new T.Group();
    scene.add(group);
    group.position.set(f.x, f.y, 0);
    const core = mesh(
      new T.OctahedronGeometry(0.13),
      material(0x72ffe0, { emissive: 0x2ec4b6, emissiveIntensity: 2 }),
      0,
      0,
      0,
      group,
    );
    const glow = mesh(
      new T.PlaneGeometry(1.5, 1.5),
      haloMat.clone(),
      0,
      0,
      0.05,
      group,
    );
    glow.material.uniforms.gold.value = new T.Color(0x2ec4b6);
    for (let k = 0; k < 3; k++)
      mesh(
        new T.OctahedronGeometry(0.035),
        material(0xc1fff0, { emissive: 0x2ec4b6, emissiveIntensity: 2 }),
        Math.sin(k * 2) * 0.3,
        Math.cos(k * 2) * 0.25,
        0.1,
        group,
      );
    const lock = mesh(new T.TorusGeometry(.24, .025, 4, 12),
      new T.MeshBasicMaterial({ color: palette[f.color] || 0xffffff }), 0, 0, .12, group);
    lock.visible = false;
    return { ...f, group, core, glow, lock, taken: false, index: i };
  });
  const regularFireflyCount = fireflies.filter(f => !f.hidden).length;
  const secretNear = f => fuel > 0 && Math.hypot(player.x-f.x, player.y+.8-f.y) < 1.6;
  const signs = (level.signs || []).map((sign) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1024; canvas.height = 100;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#10182ddd"; ctx.fillRect(0, 0, 1024, 100);
    ctx.strokeStyle = "#7186a1"; ctx.strokeRect(2, 2, 1020, 96);
    ctx.font = "bold 34px Arial"; ctx.textAlign = "center";
    ctx.fillStyle = "#e4ebed"; ctx.fillText(sign.text, 512, 62);
    const sprite = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(canvas), depthTest: false }));
    sprite.position.set(sign.x, sign.y, 0); sprite.scale.set(7.5, .73, 1);
    scene.add(sprite); return { sprite, x: sign.x, hazard: /^(SHADES|SHINE ITS|SOOT)/.test(sign.text) };
  });
  // --- THE DARK WARDEN (monster boss / trial chaser) ---
  const boss = { hp: mode==="boss" ? 100 : 999, weak:"gold", phase:0, x: mode==="boss"?8.6:-14, y:3.45,
    orbTimer:2.2, hitFlash:0, dead:false, group:new T.Group() };
  const bossOrbs = [];
  if (mode !== "campaign") {
    scene.add(boss.group);
    // HUGE, BRIGHT, FULL-BODY monster (Rey could not see the old dark blob
    // cropped at top-right): vivid violet/magenta emissive surfaces, ivory
    // horns/claws/fangs, glowing weak-colour eyes + core, halo ring behind.
    // Local span ~9.2 wide (wingtips) x ~6.4 tall (horns to feet); the arena
    // code anchors it centre-right of the player so it is never cropped.
    const hide = material(0x6d28d9,{emissive:0x7c3aed,emissiveIntensity:.95});
    const hideBright = material(0x8b5cf6,{emissive:0xa855f7,emissiveIntensity:1.0});
    const bellyMat = material(0xd8b4fe,{emissive:0xc084fc,emissiveIntensity:.75});
    const wingMat = material(0xc026d3,{emissive:0xd946ef,emissiveIntensity:.85});
    const wingInner = material(0xf472b6,{emissive:0xec4899,emissiveIntensity:.8});
    const ivory = new T.MeshBasicMaterial({color:0xfff7d6});
    const weakMat = () => new T.MeshBasicMaterial({color:palette.gold});
    // Halo disc + ring so the silhouette pops against the dark sky.
    mesh(new T.CircleGeometry(3.25,40),
      new T.MeshBasicMaterial({color:0x7c3aed,transparent:true,opacity:.20,depthWrite:false}),
      0,.15,-.85,boss.group);
    boss.halo = mesh(new T.TorusGeometry(3.25,.075,8,48), weakMat(), 0,.15,-.8,boss.group);
    // Wings (outer magenta + inner rose), flapped in tick().
    const wingL = mesh(new T.ConeGeometry(1.75,4.3,4), wingMat, -2.75,1.15,-.45,boss.group);
    wingL.scale.z=.20;
    const wingR = mesh(new T.ConeGeometry(1.75,4.3,4), wingMat, 2.75,1.15,-.45,boss.group);
    wingR.scale.z=.20; boss.wings=[wingL,wingR];
    const innerL = mesh(new T.ConeGeometry(1.05,3.0,4), wingInner, -2.35,.85,-.30,boss.group);
    innerL.scale.z=.16;
    const innerR = mesh(new T.ConeGeometry(1.05,3.0,4), wingInner, 2.35,.85,-.30,boss.group);
    innerR.scale.z=.16; boss.wingInners=[innerL,innerR];
    // Tail with ivory spade tip.
    const tail = mesh(new T.ConeGeometry(.55,2.6,6), hide, 0,-2.15,-.55,boss.group);
    tail.rotation.x=Math.PI; tail.scale.z=.55;
    mesh(new T.ConeGeometry(.42,.95,4), ivory, 0,-3.15,-.55,boss.group).rotation.x=Math.PI;
    // Legs, feet and toe claws — full body down to the feet.
    for (const side of [-1,1]) {
      const leg = box(.62,1.55,.62, hide, side*.82,-1.95,.05,boss.group);
      leg.rotation.z=side*-.14;
      box(1.0,.42,.95, hideBright, side*.95,-2.82,.22,boss.group);
      for (let i=-1;i<=1;i++) {
        const claw = mesh(new T.ConeGeometry(.15,.62,5), ivory, side*.95+i*.34,-2.92,.78,boss.group);
        claw.rotation.x=Math.PI/2.25;
      }
    }
    // Torso + bright belly.
    const torso = mesh(new T.SphereGeometry(1.5,14,12), hide, 0,-.35,0,boss.group);
    torso.scale.set(1.08,1.28,.78);
    const belly = mesh(new T.SphereGeometry(1.0,14,12), bellyMat, 0,-.62,.58,boss.group);
    belly.scale.set(.84,1.08,.48);
    // Arms with clawed hands.
    for (const side of [-1,1]) {
      const arm = box(.55,1.9,.55, hideBright, side*1.78,-.55,.18,boss.group);
      arm.rotation.z=side*.52;
      mesh(new T.SphereGeometry(.46,10,8), hideBright, side*2.28,-1.42,.35,boss.group);
      for (let i=-1;i<=1;i++) {
        const claw = mesh(new T.ConeGeometry(.14,.72,5), ivory, side*2.28+i*.30,-1.98,.48,boss.group);
        claw.rotation.x=Math.PI;
      }
    }
    // Head: bright, with brow, snout, ears and big ivory horns.
    const head = mesh(new T.SphereGeometry(1.22,16,12), hideBright, 0,1.48,.08,boss.group);
    head.scale.set(1.14,1.0,.84);
    box(1.7,.34,.5, hide, 0,2.02,.72,boss.group); // brow ridge
    const snout = mesh(new T.SphereGeometry(.72,12,10), bellyMat, 0,1.02,.72,boss.group);
    snout.scale.set(1.05,.72,.72);
    for (const side of [-1,1]) {
      const horn = mesh(new T.ConeGeometry(.44,2.15,7), ivory, side*1.08,2.72,-.05,boss.group);
      horn.rotation.z=side*-.48;
      const ear = mesh(new T.ConeGeometry(.42,1.25,5), wingInner, side*1.52,1.72,-.12,boss.group);
      ear.rotation.z=side*-1.15; ear.scale.z=.35;
      mesh(new T.SphereGeometry(.11,8,8), new T.MeshBasicMaterial({color:0x2a0a3a}),
        side*.30,1.22,1.28,boss.group); // nostrils
    }
    // Glowing weak-colour eyes with pupils and glints.
    boss.eyes=[-0.55,0.55].map(x=>mesh(new T.SphereGeometry(.31,12,10), weakMat(), x,1.74,.92,boss.group));
    for (const side of [-1,1]) {
      mesh(new T.SphereGeometry(.12,8,8), new T.MeshBasicMaterial({color:0x12041f}),
        side*.55,1.74,1.19,boss.group);
      mesh(new T.SphereGeometry(.055,6,6), new T.MeshBasicMaterial({color:0xffffff}),
        side*.45,1.86,1.24,boss.group);
    }
    // Open mouth with big white fangs.
    box(1.35,.46,.22, new T.MeshBasicMaterial({color:0x7f1d3a}), 0,.78,1.02,boss.group);
    for (const side of [-1,1]) {
      const fang = mesh(new T.ConeGeometry(.19,.85,6), ivory, side*.46,.42,1.08,boss.group);
      fang.rotation.x=Math.PI;
      const fangUp = mesh(new T.ConeGeometry(.14,.58,6), ivory, side*.16,.62,1.08,boss.group);
    }
    // Weak-colour core in a glowing ring on the belly.
    boss.coreRing = mesh(new T.TorusGeometry(.80,.09,8,32), weakMat(), 0,-.58,1.02,boss.group);
    boss.core = mesh(new T.OctahedronGeometry(.56), weakMat(), 0,-.58,1.08,boss.group);
    boss.group.position.set(boss.x,boss.y,-.4);
  }
  // Authored hazards; seabirds keep a generous band above the main route.
  const wisps = (level.hazards || []).filter((h) => ["wisp", "shade"].includes(h.type)).map((h) => {
    const group = new T.Group(); scene.add(group);
    const body = mesh(new T.IcosahedronGeometry(.48, 1),
      new T.MeshStandardMaterial({ color: 0x121225, emissive: 0x211a35, roughness: .72, flatShading: true }), 0, 0, 0, group);
    const ring = mesh(new T.TorusGeometry(.56, .035, 5, 18),
      new T.MeshBasicMaterial({ color: palette[h.color] || 0x8c78aa, transparent: true, opacity: .72 }), 0, 0, .03, group);
    const beads = [];
    for (let i=0;i<(h.type === "shade" ? 0 : 6);i++) {
      const a=i*Math.PI/3;
      beads.push(mesh(new T.IcosahedronGeometry(.055,0),
        new T.MeshBasicMaterial({color:0xc1a8dc}),Math.cos(a)*.57,Math.sin(a)*.57,.05,group));
    }
    group.position.set(h.x,h.y,-.2);
    return {...h,group,body,ring,beads,frozen:false,returning:false};
  });
  // Fixed rhythm, with a seal latched until this emergence has passed.
  const moths = (level.hazards || []).filter(h=>h.type === "moth").map(h=>{
    const pool=mesh(new T.CircleGeometry(.48,16),
      new T.MeshBasicMaterial({color:0x171426,side:T.DoubleSide}),h.x,h.y,.12);
    pool.rotation.x=-Math.PI/2;
    const rim=mesh(new T.TorusGeometry(.46,.035,4,16),
      new T.MeshBasicMaterial({color:palette[h.color],transparent:true,opacity:.45}),h.x,h.y+.015,.12);
    rim.rotation.x=-Math.PI/2;
    const geometry=new T.BufferGeometry();
    geometry.setAttribute("position",new T.Float32BufferAttribute([
      0,0,0,-.62,.3,0,-.32,-.27,0, 0,0,0,.62,.3,0,.32,-.27,0,
      -.09,-.26,.02,.09,-.26,.02,0,.3,.02],3));
    const body=mesh(geometry,new T.MeshBasicMaterial({color:palette[h.color],side:T.DoubleSide}),h.x,h.y,-.05);
    body.visible=false;
    return {...h,pool,rim,body,cycle:-1,sealed:false,out:false,telegraph:false,warned:false,hit:false};
  });
  // Fixed soot chimneys fire left along the starting ledge, never at a target.
  // Shared orb resources keep repeated shots bounded; removed orbs own no resources.
  const sootGeometry=new T.IcosahedronGeometry(.25,1), sootMaterial=material(0x211d30);
  const spouts=(level.hazards||[]).filter(h=>h.type === "spout").map(h=>{
    const group=new T.Group();group.position.set(h.x,h.y,0);scene.add(group);
    mesh(new T.CylinderGeometry(.24,.34,.6,6),material(0x252236),0,.3,0,group);
    const mouth=mesh(new T.TorusGeometry(.24,.065,4,12),
      new T.MeshBasicMaterial({color:palette[h.color],transparent:true,opacity:.35}),-.28,.65,.06,group);
    mouth.rotation.y=Math.PI/2;
    const glow=mesh(new T.IcosahedronGeometry(.18,0),
      new T.MeshBasicMaterial({color:palette[h.color],transparent:true,opacity:.15}),-.28,.65,.06,group);
    const orbMaterial=new T.MeshBasicMaterial({color:palette[h.color],wireframe:true});
    return {...h,group,mouth,glow,orbMaterial,telegraph:false,shots:0};
  });
  const sootOrbs=[];
  function removeSootOrb(index,pop=false){
    const orb=sootOrbs[index];
    if(pop)spawnBurst(orb.mesh.position.x,orb.mesh.position.y,palette[orb.color]);
    scene.remove(orb.mesh);sootOrbs.splice(index,1);
  }
  // One mesh, ten flat triangles: dark seabird, pale belly and warm wing edges.
  // Constant horizontal speed, reflected at the band ends; no dives or targeting.
  function birdPose(b, time) {
    const width = b.x2-b.x1, travel = (time*b.speed+b.phase) % (2*width);
    return {x:b.x1+(travel<=width?travel:2*width-travel),
      y:b.y+Math.sin(time*.8+b.phase)*b.bob, facing:travel<=width?1:-1};
  }
  const birds = (level.hazards || []).filter(h=>h.type === "bird").map(h=>{
    const vertices=[], tints=[], wingVertices=[];
    function triangle(points,color,wing=false) {
      const c=new T.Color(color);
      for(const [x,y] of points){if(wing)wingVertices.push(vertices.length/3);vertices.push(x,y,0);tints.push(c.r,c.g,c.b);}
    }
    triangle([[-.42,0],[.32,.2],[.46,-.08]],0x202337);
    triangle([[-.42,0],[.46,-.08],[-.18,-.2]],0x323449);
    triangle([[-.28,-.07],[.35,-.08],[-.12,-.16]],0xd7b99a);
    triangle([[.28,.12],[.43,.29],[.57,.08]],0x282b3f);
    triangle([[.51,.16],[.73,.1],[.54,.05]],0xc9a783);
    triangle([[-.3,0],[-.68,.16],[-.59,-.14]],0x38394c);
    for(const side of [-1,1]){
      triangle([[0,.04],[side*1.02,.46],[side*.58,-.09]],0x24283d,true);
      triangle([[0,.04],[side*.99,.48],[side*1.02,.40]],0xf2d6a8,true);
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
    geometry.setAttribute("color",new T.Float32BufferAttribute(tints,3));
    const group=mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false}),0,0,.1);
    group.frustumCulled=false;
    return {...h,group,wingVertices,rest:vertices};
  });
  const winds = (level.hazards || []).filter((h) => h.type === "wind").map((h) => {
    const group = new T.Group(); scene.add(group);
    const width = h.x2-h.x1, height = h.y2-h.y1;
    const band = mesh(new T.PlaneGeometry(width,height),
      new T.MeshBasicMaterial({color:0x9dc6d8,transparent:true,opacity:.055,depthWrite:false,side:T.DoubleSide}),
      (h.x1+h.x2)/2,(h.y1+h.y2)/2,-.45,group);
    const streaks=[];
    for(let i=0;i<16;i++) {
      const y=h.y1+(height*(i+.5)/16), x=h.x1+((i*7)%13)/13*width;
      const streak=box(.55,.025,.025,new T.MeshBasicMaterial({color:0xa7d9e8,transparent:true,opacity:.32}),x,y,-.38,group);
      streaks.push({mesh:streak,x,y,phase:i*.67});
    }
    return {...h,group,band,streaks};
  });
  const nextButton = document.createElement("button");
  nextButton.id = "next-level"; nextButton.className = "secondary"; nextButton.hidden = true;
  nextButton.textContent = "Next crossing →";
  $("primary").after(nextButton);
  nextButton.onclick = () => {
    if (state === "paused") { showLevelSelect(); return; }
    if (state !== "complete") return;
    if (mode !== "campaign") { navigateTo(mode); return; }
    if (campaignIndex === campaignIds.length - 1) { showShop(); return; }
    navigateTo(campaignIds[campaignIndex + 1], true, true);
  };
  const shopButton = document.createElement("button");
  shopButton.id = "upgrade-shop"; shopButton.className = "secondary"; shopButton.hidden = true;
  shopButton.textContent = "Open the upgrade shop →";
  nextButton.after(shopButton); shopButton.onclick = showShop;
  const worldNames = ["VESPER / THE DROWNED SHORE","EMBER / THE PRISMATIC CROSSING","SOLENNE / THE LAST NIGHT"];
  const levelNumber = mode==="boss"?"☠":mode==="trial"?"∞":String((campaignIndex % 8) + 1).padStart(2,"0");
  document.querySelector(".location .eyebrow").textContent = "WORLD 0" + (worldNumber+1) + " / " + worldNames[worldNumber].split(" / ")[1];
  document.querySelector(".location strong").innerHTML = level.world + " <small>" + levelNumber + "</small>";
  $("footer-level").textContent = levelNumber + " — " + level.world;
  let audio = null, hum = null, ambientGain = null, ambientNoiseGain = null, muted = !!profile.muted;
  let masterGain = null, musicGain = null, nextBeat = 0, musicStep = 0, duckUntil = 0;
  let musicTension = 0, musicProgress = 0;
  const score = [
    {bpm:104, root:146.83, notes:[0,7,12,10,7,3,5,7], wave:"sine"},
    {bpm:116, root:164.81, notes:[0,3,7,12,10,7,5,3], wave:"triangle"},
    {bpm:124, root:196, notes:[0,7,10,14,12,7,5,2], wave:"triangle"},
  ][worldNumber];
  // All sequenced notes use the audio clock, with a bounded look-ahead.
  function musicNote(hz, time, length, gain, wave="sine", endHz=hz) {
    const oscillator=audio.createOscillator(), envelope=audio.createGain();
    oscillator.type=wave;oscillator.frequency.setValueAtTime(hz,time);
    oscillator.frequency.exponentialRampToValueAtTime(endHz,time+length);
    envelope.gain.setValueAtTime(0,time);
    envelope.gain.linearRampToValueAtTime(gain,time+.008);
    envelope.gain.exponentialRampToValueAtTime(.0001,time+length);
    oscillator.connect(envelope).connect(musicGain);
    oscillator.onended=()=>{oscillator.disconnect();envelope.disconnect();};
    oscillator.start(time);oscillator.stop(time+length+.01);
  }
  function updateMusic() {
    if(!audio || audio.state!=="running")return;
    const now=audio.currentTime, playing=state==="playing";
    musicProgress=Math.max(0,Math.min(1,(player.x-level.spawn.x)/Math.max(1,level.goal.x-level.spawn.x)));
    let danger=0;
    const near=(x,y)=>Math.max(0,1-Math.hypot(player.x-x,player.y+.7-y)/4);
    if(playing){
      for(const w of wisps)if(!w.frozen)danger=Math.max(danger,near(w.group.position.x,w.group.position.y));
      for(const b of birds){const p=birdPose(b,elapsed);danger=Math.max(danger,near(p.x,p.y));}
      for(const m of moths)if(!m.sealed&&(m.out||m.telegraph))danger=Math.max(danger,near(m.x,m.y+.5));
      for(const o of sootOrbs)danger=Math.max(danger,near(o.mesh.position.x,o.mesh.position.y));
      for(const s of spouts)if(s.telegraph)danger=Math.max(danger,near(s.x,s.y+.6));
      for(const w of winds)if(player.x>=w.x1&&player.x<=w.x2&&player.y>=w.y1&&player.y<=w.y2)danger=Math.max(danger,.45);
      for(const p of platforms)if(p.crumble&&p.crumbleTime>0&&!p.crumbled)danger=Math.max(danger,near(p.x,p.y));
    }
    musicTension=playing?Math.max(danger,Math.max(0,Math.min(1,(30-fuel)/30))):0;
    musicGain.gain.setTargetAtTime(now<duckUntil?.22:playing?1.05:state==="complete"?.65:.35,now,now<duckUntil?.008:.08);
    // Do not catch up a hidden tab by emitting an overdue burst.
    if(nextBeat<now-.12)nextBeat=now+.01;
    while(nextBeat<now+.12){
      const step=musicStep++%16, t=nextBeat, beat=60/score.bpm/2;
      const hz=score.root*Math.pow(2,score.notes[step%8]/12);
      if(state==="complete"){
        if(step%8===0)for(const n of [0,4,7,12])musicNote(score.root*Math.pow(2,n/12),t,1.2,.012);
      }else if(playing){
        musicNote(hz,t,beat*.85,.028,score.wave);
        if(step%4===0)musicNote(score.root/2,t,beat*2,.040,"triangle");
        if(step%2===0)musicNote(110,t,.11,.026,"sine",45);
        if(musicProgress>.28&&step%2===1)musicNote(hz*2,t,beat*.6,.012,score.wave);
        if(musicProgress>.62&&step%4===2)musicNote(hz*1.5,t,beat*1.5,.014);
        if(musicTension>.12)musicNote(score.root*(step%2?1.05946:1),t,.10,.024*musicTension,"triangle");
      }else if(step%4===0)musicNote(hz,t,beat*3,.012);
      nextBeat+=beat;
    }
  }
  function startAudio() {
    if (!audio) {
      try {
        audio = new (window.AudioContext || window.webkitAudioContext)();
        masterGain=audio.createGain();masterGain.gain.value=muted?0:1;
        masterGain.connect(audio.destination);
        musicGain=audio.createGain();musicGain.gain.value=.35;musicGain.connect(masterGain);
        nextBeat=audio.currentTime+.01;
        const o=audio.createOscillator(),g=audio.createGain();
        o.type="sine";o.frequency.value=73.42;g.gain.value=.006;o.connect(g).connect(musicGain);o.start();hum=g;
        const filter=audio.createBiquadFilter();filter.type="lowpass";filter.frequency.value=380;
        const wind=audio.createOscillator(),windGain=audio.createGain();
        wind.type="triangle";wind.frequency.value=47;windGain.gain.value=.003;
        wind.connect(filter).connect(windGain).connect(musicGain);wind.start();
        const buffer=audio.createBuffer(1,audio.sampleRate*2,audio.sampleRate),data=buffer.getChannelData(0);
        for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
        const noise=audio.createBufferSource(),noiseFilter=audio.createBiquadFilter(),noiseGain=audio.createGain();
        noise.buffer=buffer;noise.loop=true;noiseFilter.type="bandpass";noiseFilter.frequency.value=260;noiseFilter.Q.value=.45;
        noiseGain.gain.value=.006;noise.connect(noiseFilter).connect(noiseGain).connect(musicGain);noise.start();
        ambientGain=windGain;ambientNoiseGain=noiseGain;
      } catch { return; }
    }
    audio.resume();
  }
  function sound(type) {
    if (!audio || muted) return;
    const notes={
      jump:[260,390],"air-jump":[523,784],land:[150,220],pickup:[659,988,1318],
      "colour-switch":[440,660],"hazard-hit":[190,135,85],"moth-warning":[110],
      death:[180,110,65],win:[392,494,587,784,988],
    }[type];
    if(!notes)return;
    const now=audio.currentTime;
    duckUntil=Math.max(duckUntil,now+(type==="win"?.85:type==="pickup"?.48:.32));
    musicGain.gain.cancelScheduledValues(now);
    musicGain.gain.setTargetAtTime(.22,now,.008);
    notes.forEach((n,i)=>{
      const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+i*(type==="win"?.11:.075);
      o.type=type==="jump"||type==="colour-switch"?"triangle":"sine";
      o.frequency.setValueAtTime(n,t);
      if(type==="hazard-hit")o.frequency.exponentialRampToValueAtTime(Math.max(40,n*.62),t+.18);
      g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(type==="win"?.06:.05,t+.012);
      g.gain.exponentialRampToValueAtTime(.001,t+.24);
      o.connect(g).connect(masterGain);
      o.onended=()=>{o.disconnect();g.disconnect();};o.start(t);o.stop(t+.26);
    });
  }
  function setMuted(value) {
    muted=!!value;profile.muted=muted;saveProfile();
    if(masterGain){
      masterGain.gain.cancelScheduledValues(audio.currentTime);
      masterGain.gain.setTargetAtTime(muted?0:1,audio.currentTime,.008);
    }
    document.querySelectorAll("#mute-button").forEach((b)=>b.textContent=muted?"Sound: off":"Sound: on");
  }
  addEventListener("pointerdown",()=>startAudio(),{once:true});
  let state = "title",
    lives = 3,
    fuel = 100,
    elapsed = 0,
    collected = 0,
    deaths = 0,
    toastTime = 0,
    hazardInvuln = 0;
  const player = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    grounded: true,
    airJumpAvailable: true,
    coyote: 0.14,
    buffer: 0,
    facing: 1,
  };
  const keys = new Set();
  // Each button owns its pointers; moving and jumping never share a held flag.
  const touchHeld = new Map();
  const aimTouches = new Map();
  function clearTouchInput() {
    for (const pointers of touchHeld.values()) pointers.clear();
    aimTouches.clear();
    document.querySelectorAll("#touch-controls .pressed").forEach(b => b.classList.remove("pressed"));
    if (touchDevice) mouse.active = false;
  }
  function pressJump() { if (state === "playing") player.buffer = 0.14; }
  function releaseJump() { if (player.vy > 3) player.vy *= 0.48; }
  function selectColor(next) {
    if (state === "playing" && switchCooldown <= 0 && next !== lanternColor) {
      lanternColor = next;
      switchCooldown = .5;
      spawnBurst(player.x, player.y + .9, palette[next], 2);
      sound("colour-switch");
    }
  }
  const cycleColor = () => selectColor(colors[(colors.indexOf(lanternColor)+1)%3]);
  const mouse = { x: innerWidth * 0.65, y: innerHeight * 0.56, active: false };
  let aim = new T.Vector2(1, -0.25),
    cameraX = 5,
    cameraY = 2.1,
    accumulator = 0,
    last = performance.now(),
    simTime = 0,
    impactTime = 0,
    airJumpFlash = 0,
    airJumpCount = 0;
  const ray = new T.Raycaster(),
    ndc = new T.Vector2(),
    worldMouse = new T.Vector3(),
    plane = new T.Plane(new T.Vector3(0, 0, 1), 0);
  function resize() {
    const w = innerWidth,
      h = innerHeight;
    renderer.setSize(w, h);
    // SOLENNE keeps the destination in view from the first landing to the last.
    const halfH = level.world === "SOLENNE"
      ? Math.max(6.8, (level.goal.x-level.spawn.x+8)*h/(2*w))
      : Math.max(6.8, Math.min(10.5, (14 * h) / w));
    camera.left = (-halfH * w) / h;
    camera.right = (halfH * w) / h;
    camera.top = halfH;
    camera.bottom = -halfH;
    camera.updateProjectionMatrix();
  }
  addEventListener("resize", resize);
  resize();
  function updateAim() {
    if (mouse.active) {
      ndc.set((mouse.x / innerWidth) * 2 - 1, 1 - (mouse.y / innerHeight) * 2);
      ray.setFromCamera(ndc, camera);
      ray.ray.intersectPlane(plane, worldMouse);
      aim.set(worldMouse.x - player.x, worldMouse.y - (player.y + 0.9));
      if (aim.length() > 0.1) aim.normalize();
    } else aim.set(player.facing, -0.25).normalize();
    uniforms.pool.value.set(
      player.x + aim.x * 2.8,
      player.y + 0.9 + aim.y * 2.8,
    );
    uniforms.power.value = fuel > 0 ? 1 : 0;
  }
  // Three tiers include the starting lantern; two purchases reach the final tier.
  const upgradeCosts = [6, 12];
  const runUpgrades = Object.assign({ capacity: 0, radius: 0, magnet: 0 }, profile.upgrades);
  const upgradeEffects = () => ({
    capacity: 100 + 25 * runUpgrades.capacity,
    radius: 3.8 + 0.4 * runUpgrades.radius,
    magnet: [0.85, 1.36, 1.87][runUpgrades.magnet],
  });
  function isLit(x, y) {
    return fuel > 0 && Math.hypot(x - uniforms.pool.value.x, y - uniforms.pool.value.y) < upgradeEffects().radius;
  }
  function notify(text, duration = 3) {
    $("toast").textContent = text;
    toastTime = duration;
    $("toast").style.opacity = 1;
  }
  function resetLevel(newRun = false) {
    if (newRun) {
      lives = 3;
      deaths = 0;
    }
    lanternColor = "gold";
    switchCooldown = 0;
    hazardInvuln = 0;
    airJumpFlash = 0;
    airJumpCount = 0;
    fuel = upgradeEffects().capacity;
    elapsed = 0;
    collected = 0;
    Object.assign(player, {
      x: level.spawn.x,
      y: level.spawn.y,
      vx: 0,
      vy: 0,
      grounded: true,
      airJumpAvailable: true,
      coyote: 0.14,
      buffer: 0,
      facing: 1,
    });
    platforms.forEach((p) => {
      p.crumbleTime = 0; p.crumbleActivated = false; p.crumbled = false; p.group.visible = true;
      p.stone.uniforms.crumbleAlpha.value = 1;
      p.cracks.forEach((c)=>c.visible=false);
      p.group.children.forEach((child) => { if (child.material) child.material.opacity = 1; });
    });
    fireflies.forEach((f) => {
      f.taken = false;
      f.group.visible = true;
    });
    wisps.filter(w=>w.type === "shade").forEach(w=>{
      w.group.position.set(w.x,w.y,-.2); w.frozen=false; w.returning=false;
    });
    while(sootOrbs.length)removeSootOrb(sootOrbs.length-1);
    spouts.forEach(s=>{s.shots=0;s.telegraph=false;s.mouth.material.opacity=.35;s.glow.material.opacity=.15;});
    moths.forEach(m=>{m.cycle=-1;m.sealed=false;m.out=false;m.telegraph=false;m.warned=false;m.hit=false;m.body.visible=false;});
    cameraX = level.world === "SOLENNE" ? (level.spawn.x+level.goal.x)/2 : 5;
    cameraY = 2.1;
    mouse.active = false;
    keys.clear();
    updateAim();
  }
  function formatTime(t) {
    return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
  }
  function scoreForLevel() {
    const target=level.charts.timeTarget;
    const timePoints=Math.round(500*Math.max(0,Math.min(1,2-elapsed/target)));
    return 1000+timePoints+collected*100;
  }
  const medalFor = (time, par) => time <= par ? "gold" : time <= par * 1.25 ? "silver" : time <= par * 1.6 ? "bronze" : null;
  function recordCompletion() {
    if (mode !== "campaign") {
      const key = mode==="boss" ? "bestBoss" : "bestTrial";
      if (!profile[key] || elapsed < profile[key]) profile[key]=elapsed;
      saveProfile(); return;
    }
    profile.bestLevels ||= {};
    const best=profile.bestLevels[level.id];
    const bestTime=best ? Math.min(best.bestTime,elapsed) : elapsed;
    profile.bestLevels[level.id]={bestTime,medal:medalFor(bestTime,level.par)};
    const previous=profile.bestWorlds[level.world]||{bestTime:null,bestScore:0};
    // Replaying one crossing must neither duplicate its score nor turn a
    // selected world finale into a faster eight-crossing world record.
    profile.runLevels ||= {};
    profile.runLevels[level.id]={time:elapsed,score:scoreForLevel()};
    const sum=(ids)=>ids.reduce((total,id)=>{
      const result=profile.runLevels[id];
      if(result){total.time+=result.time;total.score+=result.score;}
      return total;
    },{time:0,score:0});
    const run=sum(campaign[worldNumber]);profile.runWorlds[level.world]=run;
    if(campaign[worldNumber].every(id=>profile.runLevels[id]))profile.bestWorlds[level.world]={
      bestTime:previous.bestTime==null?run.time:Math.min(previous.bestTime,run.time),
      bestScore:Math.max(previous.bestScore,run.score)};
    const aggregate=sum(campaignIds);profile.runTime=aggregate.time;profile.runScore=aggregate.score;
    if(campaignIds.every(id=>profile.runLevels[id])){
      const total=profile.bestTotal||{bestTime:null,bestScore:0};
      profile.bestTotal={bestTime:total.bestTime==null?profile.runTime:Math.min(total.bestTime,profile.runTime),
        bestScore:Math.max(total.bestScore,profile.runScore)};
    }
    const next=campaignIds[campaignIndex+1];
    if(next&&!profile.unlocked.includes(next))profile.unlocked.push(next);
    saveProfile();
  }
  function navigateTo(id,carryLives=false,continueRun=false) {
    if (!isUnlocked(id)) return;
    if(carryLives)sessionSet("prismfall-next-lives",lives);
    if(continueRun){sessionSet("prismfall-continue-run","1");sessionSet("prismfall-autostart","1");}
    const url=new URL(location.href);url.searchParams.set("level",id);location.href=url.href;
  }
  function showTitleTools(visible) {
    const tools=$("title-tools");if(tools)tools.hidden=!visible;
    nextButton.hidden=visible||!["paused","complete"].includes(state);
  }
  function showMenu(title,kicker,description,html) {
    $("screen-kicker").textContent=kicker;$("screen-title").innerHTML=title;
    $("screen-rule").textContent="";$("screen-description").innerHTML=description;
    $("primary").hidden=true;$("secondary").hidden=true;
    $("instructions").hidden=true;$("screen-note").hidden=true;
    $("results").hidden=false;$("results").innerHTML=html;
    document.querySelector(".intro-line").hidden=true;showTitleTools(false);
    nextButton.hidden=true; shopButton.hidden=true;
  }
  function returnToTitle(){setState("title");showTitleTools(true);}
  function showLevelSelect() {
    setState("title");
    const worlds=[["VESPER",campaign[0]],["EMBER",campaign[1]],["SOLENNE",campaign[2]]];
    const groups=worlds.map(([world,ids],wi)=>'<section class="level-world"><h3>0'+(wi+1)+' · '+world+'</h3><div class="level-grid">'+ids.map((id,i)=>{
      const data=window.LANTERN_LEVELS.find((l)=>l.id===id),unlocked=isUnlocked(id);
      const best=profile.bestLevels?.[id],medal=best?.medal;
      const time=Number.isFinite(best?.bestTime)?'<small class="level-best" aria-label="Best time '+formatTime(best.bestTime)+'">BEST '+formatTime(best.bestTime)+'</small>':"";
      return '<button class="level-choice '+(unlocked?"":"locked")+'" data-level="'+id+'" '+(unlocked?"":"disabled")+'><b>'+String(i+1).padStart(2,"0")+'</b><span>'+data.name+'</span>'+time+(medal?'<i class="medal '+medal+'" aria-label="'+medal+' medal">◆ '+medal.toUpperCase()+'</i>':unlocked?"":"<i class=\"lock\" aria-label=\"Locked\">&#128274;</i>")+'</button>';
    }).join("")+'</div></section>').join("");
    showMenu("CHOOSE A<span> CROSSING</span>","WORLD / LEVEL SELECT","The route opens one crossing at a time.",groups+'<button class="secondary" data-back>Back to the night</button>');
    $("results").querySelectorAll("[data-level]").forEach((b)=>b.onclick=()=>navigateTo(b.dataset.level));
    $("results").querySelector("[data-back]").onclick=returnToTitle;
  }
  function showLeaderboard() {
    setState("title");
    const rows=["VESPER","EMBER","SOLENNE"].map((world,i)=>{
      const r=profile.bestWorlds[world]||{};
      return '<tr><th>0'+(i+1)+' · '+world+'</th><td>'+(r.bestTime==null?"—":formatTime(r.bestTime))+'</td><td>'+(r.bestScore||0).toLocaleString()+'</td></tr>';
    }).join("");
    const total=profile.bestTotal||{};
    showMenu("NIGHT<span> RECORDS</span>","LOCAL BESTS","Your fastest crossings and highest scores stay on this device.",
      '<div class="leaderboard"><table><thead><tr><th>WORLD</th><th>BEST TIME</th><th>BEST SCORE</th></tr></thead><tbody>'+rows+'</tbody><tfoot><tr><th>TOTAL</th><td>'+(total.bestTime==null?"—":formatTime(total.bestTime))+'</td><td>'+(total.bestScore||0).toLocaleString()+'</td></tr></tfoot></table></div><button class="secondary" data-back>Back</button>');
    $("results").querySelector("[data-back]").onclick=returnToTitle;
  }
  function showShop() {
    setState("title");
    const effects=upgradeEffects();
    const names={capacity:"Lantern capacity",radius:"Lit radius",magnet:"Firefly magnet"};
    const values={capacity:["100","125","150"],radius:["3.8","4.2","4.6"],magnet:["0.85","1.36","1.87"]};
    const cards=Object.keys(names).map((key)=>{
      const tier=runUpgrades[key],cost=upgradeCosts[tier],max=tier>=2;
      const effect=key==="capacity"?values.capacity[tier+1]+" LIGHT":key==="radius"?values.radius[tier+1]+" units":values.magnet[tier+1]+" units";
      return '<article class="upgrade-card"><h3>'+names[key]+' · TIER '+(tier+1)+'/3</h3><p>Current: '+(key==="capacity"?effects.capacity+" LIGHT":key==="radius"?effects.radius+" units":effects.magnet+" units")+'</p><p>Next: '+(max?"MAX":effect)+'</p><button class="upgrade-buy" data-upgrade="'+key+'" '+(max||profile.bank<cost?"disabled":"")+'>Buy · '+(max?"MAX":cost+" fireflies")+'</button></article>';
    }).join("");
    const nextWorld=worldNumber<2?campaign[worldNumber+1][0]:null;
    const story=[
      "I carried VESPER’s gold through the drowned shore. My coat is black with night, but the lantern still remembers the sun.",
      "In EMBER, teal answered the gold in my lantern. I carry both across the coloured tides, toward the last unlit shore.",
      "SOLENNE gave my lantern its rose light. Gold, teal and rose now burn together; I can see the lighthouse guiding me home.",
    ][worldNumber];
    showMenu("BETWEEN<span> WORLDS</span>","REY · KEEPER’S LOG","“"+story+"”<br>Each little light found along the way can strengthen the next crossing.",
      '<p class="bank">FIREFLY BANK · <b id="shop-bank">'+profile.bank+'</b></p><div class="upgrade-shop">'+cards+'</div><button class="primary" id="next-world">'+(nextWorld?"Set out for "+(worldNumber===0?"EMBER":"SOLENNE"):"Return to the lighthouse")+' →</button><button class="secondary" data-leaderboard>View local bests</button>');
    $("results").querySelectorAll("[data-upgrade]").forEach((b)=>b.onclick=()=>{
      const key=b.dataset.upgrade,tier=runUpgrades[key],cost=upgradeCosts[tier];
      if(tier<2&&profile.bank>=cost){profile.bank-=cost;runUpgrades[key]++;profile.upgrades[key]=runUpgrades[key];saveProfile();showShop();}
    });
    $("results").querySelector("#next-world").onclick=()=>nextWorld?navigateTo(nextWorld,true,true):returnToTitle();
    $("results").querySelector("[data-leaderboard]").onclick=showLeaderboard;
  }

  let autoAdvanceTimer=null;
  function setState(next) {
    if(autoAdvanceTimer){clearTimeout(autoAdvanceTimer);autoAdvanceTimer=null;}
    shopButton.hidden=true;
    $("primary").className=next==="complete"?"secondary":"primary";
    const previousState=state;
    state = next;
    if(next==="complete"&&previousState!=="complete")recordCompletion();
    if (next === "title") {
      cameraX = 34;
      cameraY = 2;
    } else if (["dead", "gameover", "complete"].includes(next)) {
      const fell = ["dead", "gameover"].includes(next) &&
        player.y < level.hazards.find((h) => h.type === "sea").y;
      cameraX = (fell ? level.spawn.x : player.x) - 8;
      cameraY = Math.max(1.5, (fell ? level.spawn.y : player.y) * 0.35 + 1.8);
    }
    keys.clear();
    clearTouchInput();
    player.buffer = 0;
    accumulator = 0;
    const playing = next === "playing";
    $("hud").hidden = !playing;
    $("play-footer").hidden = !playing;
    $("touch-controls").hidden = !playing;
    $("screen").hidden = playing;
    if (hum) {
      hum.gain.setTargetAtTime(playing ? 0.012 : 0.004, audio.currentTime, 0.2);
      nextBeat=audio.currentTime+.01;musicStep=0;
      updateMusic();
    }
    nextButton.hidden = !["paused", "complete"].includes(next);
    nextButton.className=next==="complete"?"primary":"secondary";
    $("results").innerHTML = "";
    if (playing) { showTitleTools(false); $("toast").hidden = false; return; }
    showTitleTools(next === "title");
    $("toast").style.opacity = 0;
    $("toast").hidden = true;
    toastTime = 0;
    $("results").hidden = true;
    $("primary").hidden = false;
    $("secondary").hidden = next === "title";
    $("secondary").textContent = "Return to title";
    $("primary").textContent = "Continue crossing →";
    $("instructions").hidden = next !== "title";
    $("screen-note").hidden = next !== "title";
    document.querySelector(".intro-line").hidden = next !== "title";
    const info = {
      title: [
        "A NIGHTFALL PLATFORMER",
        "PRISM<span>FALL</span>",
        "LIGHT IS THE PATH",
        "The sea took the roads.<br>Carry their light back to the lighthouse.",
        "Enter the night",
      ],
      paused: [
        "THE NIGHT CAN WAIT",
        "TAKE A<span>BREATH</span>",
        "PAUSED",
        "Your light is safe here.",
        "Continue crossing",
      ],
      dead: [
        "THE SEA REMEMBERS",
        "LIGHT<span>LOST</span>",
        "KEEP THE FLAME",
        `${lives} ${lives === 1 ? "life" : "lives"} left. Jump to the next stone — aim your light where you land.<br>Fireflies refill your lantern.`,
        "Try the crossing",
      ],
      gameover: [
        "THE LAST EMBER",
        "NIGHT<span>FALLS</span>",
        "GAME OVER",
        "Even a lighthouse keeper starts again.<br>Three new lives. One small light.",
        "Rekindle lantern",
      ],
      complete: [
        "WORLD 0" + (worldNumber+1) + " / " + level.world,
        (campaignIndex+1)%8===0 ? "A WORLD<span> REMEMBERS</span>" : "A LIGHT<span> RETURNS</span>",
        (campaignIndex+1)%8===0 ? "WORLD COMPLETE" : "THE SHORE REMEMBERS",
        (campaignIndex+1)%8===0 ? "The lighthouse opens a new horizon.<br>Your fireflies can strengthen the next crossing." : "The lighthouse is burning again.<br>For tonight, the sea has lost.",
        "Cross again",
      ],
    }[next];
    $("screen-kicker").textContent = info[0];
    $("screen-title").innerHTML = info[1];
    $("screen-rule").textContent = info[2];
    $("screen-description").innerHTML = info[3];
    $("primary").innerHTML = info[4] + " <span>→</span>";
    if (next === "paused") {
      const controls=touchDevice ? [
        ["Move","◀ / ▶"],["Jump / double jump","JUMP · tap again in air"],
        ["Aim light","Drag on the world"],["Switch colour","COLOUR button"],
        ["Mute","Sound button"],["Pause / resume","Ⅱ / Continue crossing"],
      ] : [
        ["Move","A / D or ← / →"],["Jump / double jump","SPACE / W / ↑ · press again in air"],
        ["Aim light","Mouse"],["Switch colour","Q or 1 / 2 / 3"],
        ["Mute","Sound button"],["Pause / resume","ESC / P"],
      ];
      $("results").hidden=false;
      $("results").innerHTML='<dl id="pause-controls" aria-label="Controls">'+controls.map(([action,input])=>'<div><dt>'+action+'</dt><dd>'+input+'</dd></div>').join("")+'</dl>';
    }
    if (next === "complete") {
      nextButton.textContent=mode!=="campaign"?(mode==="boss"?"Fight the Warden again →":"Run the Trial again →")
        :campaignIndex===23?"Journey complete →":"Next crossing →";
      nextButton.className="primary";
      $("primary").before(nextButton);
      shopButton.hidden=(campaignIndex+1)%8!==0 || campaignIndex===23;
      $("primary").textContent="Replay this crossing";
      $("secondary").textContent="World / level select";
      $("secondary").hidden=false;
      const earned = [
        true,
        collected >= level.charts.fireflyTarget,
        elapsed <= level.charts.timeTarget,
      ];
      $("results").hidden = false;
      $("results").innerHTML =
        `<div class="stats"><div>${formatTime(elapsed)}<small>CROSSING TIME</small></div><div>${collected} / ${regularFireflyCount}<small>FIREFLIES</small></div><div>${earned.filter(Boolean).length} / 3<small>STAR CHARTS</small></div></div><div class="charts">${earned.map((e, i) => `<div class="chart ${e ? "earned" : ""}" title="${level.charts.descriptions[i]}" aria-label="${level.charts.descriptions[i]}: ${e ? "earned" : "not earned"}">✧</div>`).join("")}</div>`;
      const medal=medalFor(elapsed,level.par);
      $("results").insertAdjacentHTML("afterbegin",`<p class="medal ${medal||""}" id="level-medal">PAR ${formatTime(level.par)} — ${medal?medal.toUpperCase():"NO MEDAL"}</p>`);
    }
    if(next==="complete"&&profile.autoAdvance&&mode==="campaign"&&campaignIndex<23)autoAdvanceTimer=setTimeout(()=>nextButton.click(),3200);
    // Instant respawn: a fall costs a life, not a menu trip.
    if(next==="dead")autoAdvanceTimer=setTimeout(()=>{if(state==="dead")$("primary").click();},1600);
  }
  $("primary").onclick = () => {
    startAudio();
    if (state === "paused") {
      setState("playing");
      return;
    }
    const startingTitle=state==="title";
    const startingNewRun=startingTitle||state==="gameover";
    const continuingRun=startingTitle&&sessionGet("prismfall-continue-run")==="1";
    if(startingNewRun){
      sessionRemove("prismfall-continue-run");
      if(!continuingRun){
        profile.bank=0;profile.banked=[];profile.upgrades={capacity:0,radius:0,magnet:0};
        profile.runWorlds={};profile.runLevels={};profile.runTime=0;profile.runScore=0;
        runUpgrades.capacity=runUpgrades.radius=runUpgrades.magnet=0;saveProfile();
      }
    }
    resetLevel(state !== "dead");
    if(startingTitle){
      const carried=Number(sessionGet("prismfall-next-lives"));
      if(carried>=1&&carried<=3)lives=carried;
      sessionRemove("prismfall-next-lives");
    }
    setState("playing");
    notify("AIM AT THE STONE. JUMP INTO THE LIGHT.", 4);
  };
  $("secondary").onclick = () => {
    if(state==="complete"||state==="paused"){showLevelSelect();return;}
    resetLevel(true);returnToTitle();
  };
  $("select-open").onclick=showLevelSelect;
  $("boss-open").onclick=()=>navigateTo("boss");
  $("trial-open").onclick=()=>navigateTo("trial");
  $("leaderboard-open").onclick=showLeaderboard;
  $("auto-advance").onclick=()=>{profile.autoAdvance=!profile.autoAdvance;saveProfile();$("auto-advance").textContent="Auto advance: "+(profile.autoAdvance?"ON":"OFF")};
  $("auto-advance").textContent="Auto advance: "+(profile.autoAdvance?"ON":"OFF");
  $("mute-button").textContent=muted?"Sound: off":"Sound: on";
  $("mute-button").onclick=()=>{startAudio();setMuted(!muted)};
  function pause() {
    if (state === "playing") setState("paused");
    else if (state === "paused") setState("playing");
  }
  $("pause-button").onclick = pause;
  addEventListener("keydown", (e) => {
    if (
      ["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(
        e.code,
      )
    )
      e.preventDefault();
    if (e.code === "F3") {
      e.preventDefault();
      if (!e.repeat) {
        fpsMeter.hidden = !fpsMeter.hidden;
        frameTimes.length = 0;
        meterLastFrame = null;
        meterLastUpdate = -Infinity;
      }
      return;
    }
    if (e.repeat) return;
    if (state === "dead" && ["Space","KeyR","Enter"].includes(e.code)) { $("primary").click(); return; }
    if (e.code === "Escape" || e.code === "KeyP") {
      pause();
      return;
    }
    if (state === "playing" && ["KeyQ", "Digit1", "Digit2", "Digit3"].includes(e.code)) {
      const next = e.code === "KeyQ" ? colors[(colors.indexOf(lanternColor)+1)%3] : colors[Number(e.code.slice(-1))-1];
      selectColor(next);
      return;
    }
    keys.add(e.code);
    if (state === "playing" && ["Space", "KeyW", "ArrowUp"].includes(e.code))
      pressJump();
  });
  addEventListener("keyup", (e) => {
    keys.delete(e.code);
    if (["Space", "KeyW", "ArrowUp"].includes(e.code)) releaseJump();
  });
  addEventListener("mousemove", (e) => {
    // Touch compatibility mouse events must not latch aim after a drag/tap ends.
    if (touchDevice) return;
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
  });
  if (touchDevice) {
    for (const [id, action] of [["touch-left", "left"], ["touch-right", "right"], ["touch-jump", "jump"], ["touch-colour", "colour"]]) {
      const button = $(id), pointers = new Set();
      touchHeld.set(action, pointers);
      button.addEventListener("touchstart", e => { e.preventDefault(); e.stopPropagation(); }, { passive: false });
      button.addEventListener("pointerdown", e => {
        e.preventDefault(); e.stopPropagation();
        if (state !== "playing" || pointers.has(e.pointerId)) return;
        // Re-register after pause/reset clears all input.
        touchHeld.set(action, pointers);
        pointers.add(e.pointerId); button.classList.add("pressed");
        if (action === "jump") pressJump();
        if (action === "colour") cycleColor();
      });
      const release = e => {
        e.preventDefault(); e.stopPropagation();
        if (!pointers.delete(e.pointerId)) return;
        if (!pointers.size) {
          button.classList.remove("pressed");
          if (action === "jump") releaseJump();
        }
      };
      for (const event of ["pointerup", "pointercancel", "pointerleave", "lostpointercapture"]) button.addEventListener(event, release);
      // Touch pointers implicitly capture: release that capture so sliding off
      // a button produces pointerleave, just like mouse/pen input.
      button.addEventListener("gotpointercapture", e => button.releasePointerCapture(e.pointerId));
      button.addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); });
    }
    const canvas = renderer.domElement;
    const aimTouch = e => {
      if (e.pointerType !== "touch" || state !== "playing") return;
      e.preventDefault();
      aimTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      Object.assign(mouse, aimTouches.get(e.pointerId), { active: true });
    };
    canvas.addEventListener("pointerdown", e => {
      aimTouch(e);
      if (aimTouches.has(e.pointerId)) canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener("pointermove", e => { if (aimTouches.has(e.pointerId)) aimTouch(e); });
    const endAim = e => {
      if (!aimTouches.delete(e.pointerId)) return;
      const remaining = [...aimTouches.values()].pop();
      if (remaining) Object.assign(mouse, remaining, { active: true });
      else mouse.active = false;
    };
    for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) canvas.addEventListener(event, endAim);
  }
  addEventListener("blur", () => {
    keys.clear();
    if (state === "playing") setState("paused");
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && state === "playing") setState("paused");
  });
  function loseLife() {
    lives--;
    deaths++;
    sound("death");
    setState(lives > 0 ? "dead" : "gameover");
  }
  function tick(dt) {
    if (state !== "playing") return;
    elapsed += dt;
    switchCooldown = Math.max(0, switchCooldown - dt);
    // First-minute teaching (level 1): aim -> Q colour -> firefly -> double jump.
    if (level.id === "vesper-01") {
      const steps=[[3,"A/D MOVE · MOUSE AIMS YOUR LIGHT"],[13,"PRESS Q — SWITCH LANTERN COLOUR ✦ GOLD·TEAL·ROSE"],
        [23,"FIREFLIES REFILL YOUR LANTERN"],[33,"SPACE TWICE — DOUBLE JUMP"]];
      for (const [x,text] of steps) if (player.x>x && !profile["tut"+x]) { profile["tut"+x]=1; notify(text,3.2); }
    }
    if (mode !== "campaign" && !boss.dead) {
      if (mode === "trial") { // chaser: speed grows, catch = lose life
        boss.x += dt * (2.1 + elapsed*.012); boss.y = player.y + 2.9 + Math.sin(elapsed*2)*.35;
        if (player.x < boss.x - 1.2) { notify("THE WARDEN CAUGHT YOU",2); loseLife(); return; }
        if (Math.floor(player.x/46) > boss.phase) { boss.phase=Math.floor(player.x/46);
          notify("PRISM TRIAL · "+(boss.phase*46)+"m — THE WARDEN QUICKENS",2.4); }
      } else { // boss arena: hover, weak colour, burn with matching light
        const bossTx = player.x + 8.6 + Math.sin(elapsed*.55)*.9;
        boss.x += (bossTx-boss.x)*Math.min(1,dt*2.4); boss.y = 3.45 + Math.sin(elapsed*1.7)*.30;
        const pool = uniforms.pool.value;
        if (lanternColor === boss.weak && fuel>0 && Math.hypot(pool.x-boss.x,pool.y-boss.y) < 4.8) {
          const onWeakStone = platforms.some(pl=>pl.color===boss.weak && player.grounded &&
            Math.abs(player.y-pl.y)<.1 && Math.abs(player.x-pl.x)<pl.width/2);
          boss.hp -= dt*(onWeakStone?34:16); boss.hitFlash=.15; // stone+lantern+monster one system
          if (boss.hp <= 0) { boss.dead=true; boss.group.visible=false;
            spawnBurst(boss.x,boss.y,0xffefbd,3); sound("win");
            profile.bossSlain=(profile.bossSlain||0)+1; saveProfile();
            notify("THE DARK WARDEN IS SLAIN — REACH THE LIGHTHOUSE →",4); }
          else if (boss.hp < 100-(boss.phase+1)*25) { boss.phase++;
            boss.weak = colors[boss.phase%3];
            boss.eyes.forEach(e=>e.material.color.setHex(palette[boss.weak]));
            boss.core.material.color.setHex(palette[boss.weak]);
            if(boss.halo)boss.halo.material.color.setHex(palette[boss.weak]);
            if(boss.coreRing)boss.coreRing.material.color.setHex(palette[boss.weak]);
            spawnBurst(boss.x,boss.y,palette[boss.weak],3); sound("hazard-hit");
            notify("WARDEN WOUNDED — NOW BURN IT "+boss.weak.toUpperCase()+" (Q)",3); }
        }
        boss.orbTimer -= dt;
        if (boss.orbTimer <= 0 && boss.hp>0) { boss.orbTimer = Math.max(1.1, 2.4-boss.phase*.35);
          const m = mesh(new T.SphereGeometry(.34,8,8),
            new T.MeshBasicMaterial({color:0x8b5cf6}), boss.x, boss.y-.8, .3);
          const dx=player.x-boss.x, dy=(player.y+.8)-(boss.y-.8), d=Math.hypot(dx,dy)||1;
          bossOrbs.push({m,vx:dx/d*5.2,vy:dy/d*5.2,life:4}); sound("hazard-hit"); }
      }
      boss.group.position.set(boss.x,boss.y,-.4);
      boss.group.rotation.z = Math.sin(elapsed*1.3)*.07;
      if (boss.wings) boss.wings.forEach((w,i)=>w.rotation.z=(i? -1:1)*(2.25+Math.sin(elapsed*6)*.16));
      if (boss.wingInners) boss.wingInners.forEach((w,i)=>w.rotation.z=(i? -1:1)*(2.25+Math.sin(elapsed*6)*.16));
      if (boss.core) { boss.core.rotation.y += dt*3; const s=1+Math.sin(elapsed*5)*.18; boss.core.scale.set(s,s,s); }
      boss.hitFlash=Math.max(0,boss.hitFlash-dt);
      boss.group.scale.setScalar(boss.hitFlash>0?1.04:1);
      const bar=$("boss-bar"); if(bar){ bar.hidden=false;
        $("boss-fill").style.width=(mode==="boss"?Math.max(0,boss.hp):100)+"%";
        $("boss-label").textContent = mode==="boss"
          ? "☠ WARDEN WEAK TO "+boss.weak.toUpperCase()+" — STAND ON "+boss.weak.toUpperCase()+" STONE FOR ×2 BURN"
          : "☠ THE WARDEN IS COMING — RUN"; }
    }
    for (let i=bossOrbs.length-1;i>=0;i--){ const o=bossOrbs[i]; o.life-=dt;
      o.m.position.x+=o.vx*dt; o.m.position.y+=o.vy*dt;
      if (Math.hypot(player.x-o.m.position.x,player.y+.8-o.m.position.y)<.62 && hazardInvuln<=0) {
        fuel=Math.max(0,fuel-15); hazardInvuln=1; impactTime=.22; o.life=0;
        sound("hazard-hit"); notify("WARDEN ORB · −15 LIGHT",1.4); }
      if (o.life<=0){ scene.remove(o.m); bossOrbs.splice(i,1); } }
    fuel = Math.max(0, fuel - level.fuel.drain * dt);
    updateAim();
    const direction =
      (keys.has("KeyD") || keys.has("ArrowRight") || touchHeld.get("right")?.size ? 1 : 0) -
      (keys.has("KeyA") || keys.has("ArrowLeft") || touchHeld.get("left")?.size ? 1 : 0);
    // Include wind in the desired airborne drift so input acceleration does not
    // erase the gust on the following physics tick.
    const gust = player.grounded ? 0 : winds.reduce((sum,w)=>sum+(
      player.x>=w.x1&&player.x<=w.x2&&player.y>=w.y1&&player.y<=w.y2
        ? w.strength*w.direction*.45 : 0),0);
    const target = T.MathUtils.clamp(direction * 5.8 + gust,-8.5,8.5);
    player.vx += Math.max(-35 * dt, Math.min(35 * dt, target - player.vx));
    if (direction) player.facing = direction;
    player.coyote = player.grounded ? 0.14 : Math.max(0, player.coyote - dt);
    player.buffer = Math.max(0, player.buffer - dt);
    if (player.buffer > 0 && player.coyote > 0) {
      player.vy = 9.6;
      player.grounded = false;
      player.coyote = 0;
      player.buffer = 0;
      sound("jump");
    } else if (player.buffer > 0 && player.airJumpAvailable) {
      // Height scales with speed squared: 70% of the ground jump's apex.
      player.vy = 9.6 * Math.sqrt(.7);
      player.airJumpAvailable = false;
      player.buffer = 0;
      airJumpFlash = .24;
      airJumpCount++;
      spawnBurst(player.x, player.y + .2, palette[lanternColor], 2);
      sound("air-jump");
    }
    airJumpFlash = Math.max(0, airJumpFlash - dt);
    const oldY = player.y;
    const wasGrounded = player.grounded;
    player.vy -= 24 * dt;
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    player.grounded = false;
    updateAim();
    if (player.vy <= 0) {
      for (const p of platforms) {
        if (
          player.x + 0.22 > p.x - p.width / 2 &&
          player.x - 0.22 < p.x + p.width / 2 &&
          oldY >= p.y - 0.035 &&
          player.y <= p.y &&
          ((isLit(player.x, p.y) || (mode==='boss' && p.color===boss.weak && lanternColor===boss.weak)) && matches(p.color) && !p.crumbled)
        ) {
          player.y = p.y;
          player.vy = 0;
          player.grounded = true;
          player.airJumpAvailable = true;
          if (!wasGrounded) {
            player.landSquash = 0.14;
            sound("land");
          }
          break;
        }
      }
    }
    const standing = platforms.find((p) => player.grounded && Math.abs(player.y-p.y)<.001 &&
      player.x+.22>p.x-p.width/2 && player.x-.22<p.x+p.width/2);
    for (const p of platforms) {
      if (!p.crumble) continue;
      if (standing === p && !p.crumbled) p.crumbleActivated = true;
      if (p.crumbleActivated && !p.crumbled) {
        p.crumbleTime += dt;
        if (p.crumbleTime >= 2) { p.crumbled = true; if(standing===p){player.grounded=false;player.vy=Math.min(player.vy,0);} }
      }
    }
    for (const f of fireflies) {
      if (!f.taken && (!f.hidden || secretNear(f)) && matches(f.color) && Math.hypot(player.x - f.x, player.y + 0.8 - f.y) < upgradeEffects().magnet) {
        f.taken = true;
        f.group.visible = false;
        if (f.hidden) {
          if (!profile.secrets.includes(level.world)) { profile.secrets.push(level.world); saveProfile(); }
          spawnBurst(f.x,f.y,0xffd166);
          sound("pickup");
          notify("SECRET FOUND · "+profile.secrets.length+" / 3", 2);
          continue;
        }
        collected++;
        const bankKey=level.id+":"+f.index;
        if(!profile.banked.includes(bankKey)){profile.banked.push(bankKey);profile.bank++;saveProfile();}
        fuel = Math.min(upgradeEffects().capacity, fuel + level.fuel.pickup);
        spawnBurst(f.x,f.y,f.color&&f.color!=="any"?palette[f.color]:0x72ffe0);
        sound("pickup");
        notify("+24 LIGHT · FIREFLY FOUND", 1.3);
      }
    }
    for (const w of wisps) {
      if (w.type !== "shade") continue;
      const pos=w.group.position;
      // The keeper leaving the anchor's leash ends pursuit until home again.
      if (Math.hypot(player.x-w.x,player.y+.75-w.y)>w.range ||
          Math.hypot(pos.x-w.x,pos.y-w.y)>w.range) w.returning=true;
      w.frozen=isLit(pos.x,pos.y)&&matches(w.color);
      if (!w.frozen) {
        const tx=w.returning?w.x:player.x, ty=w.returning?w.y:player.y+.75;
        const distance=Math.hypot(tx-pos.x,ty-pos.y), step=Math.min(distance,w.speed*dt);
        if(distance>0){pos.x+=(tx-pos.x)/distance*step;pos.y+=(ty-pos.y)/distance*step;}
        if(w.returning&&distance<=step)w.returning=false;
      }
    }
    for (const m of moths) {
      const total=m.hideTime+m.outTime, clock=elapsed+(m.phase||0);
      const cycle=Math.floor(clock/total), t=clock-cycle*total;
      if(cycle!==m.cycle){m.cycle=cycle;m.sealed=false;m.hit=false;m.warned=false;}
      if(t<m.hideTime && isLit(m.x,m.y) && matches(m.color))m.sealed=true;
      m.telegraph=!m.sealed && t>=m.hideTime-.5 && t<m.hideTime;
      if(m.telegraph&&!m.warned){m.warned=true;sound("moth-warning");}
      m.out=!m.sealed && t>=m.hideTime;
      const rise=m.out?Math.min(1,(t-m.hideTime)/.2,(total-t)/.2):0;
      m.body.position.y=m.y+rise;
      m.body.visible=m.out;
      m.body.scale.x=.8+.2*Math.sin(elapsed*18);
      m.rim.material.opacity=m.sealed?.18:m.telegraph?.7+.3*Math.sin(elapsed*24):m.out?.9:.45;
      m.pool.material.color.set(m.sealed?0x090b13:m.telegraph?palette[m.color]:0x171426);
      const pulse=m.telegraph?1+.16*Math.sin(elapsed*24):1;
      m.rim.scale.setScalar(pulse);
    }
    for(const s of spouts){
      const shots=Math.floor((elapsed+1e-9)/s.interval);
      s.telegraph=elapsed-shots*s.interval>=s.interval-.5;
      s.mouth.material.opacity=s.telegraph?1:.35;
      s.glow.material.opacity=s.telegraph?.8+.2*Math.sin(elapsed*24):.15;
      s.glow.scale.setScalar(s.telegraph?1.3+.2*Math.sin(elapsed*24):1);
      if(shots>s.shots){
        s.shots=shots;
        const orb=new T.Group();
        mesh(sootGeometry,sootMaterial,0,0,0,orb);
        const rim=mesh(sootGeometry,s.orbMaterial,0,0,.01,orb);rim.scale.setScalar(1.15);
        scene.add(orb);
        sootOrbs.push({mesh:orb,color:s.color,x:s.x-.45,y:s.y+.65,
          born:shots*s.interval,speed:s.orbSpeed,arc:s.arc});
      }
    }
    for(let i=sootOrbs.length-1;i>=0;i--){
      const o=sootOrbs[i],age=elapsed-o.born;
      if(age>=2.5){removeSootOrb(i);continue;}
      // An analytic shallow arc: velocity never depends on the keeper.
      o.mesh.position.set(o.x-o.speed*age,o.y+o.arc*Math.sin(Math.PI*age/2.5),.12);
      o.mesh.rotation.z=age*2;
      if(isLit(o.mesh.position.x,o.mesh.position.y)&&matches(o.color))removeSootOrb(i,true);
    }
    hazardInvuln = Math.max(0, hazardInvuln - dt);
    if (hazardInvuln <= 0) {
      for (const w of wisps) {
        if (Math.hypot(player.x-w.group.position.x, player.y+.75-w.group.position.y) < .82) {
          fuel = Math.max(0, fuel - 15);
          hazardInvuln = 1;
          const away = player.x < w.group.position.x ? -1 : 1;
          player.vx = away * 5.2; player.vy = Math.max(player.vy, 3.1); player.grounded = false;
          impactTime=.22;
          sound("hazard-hit");
          notify((w.type === "shade" ? "GLOOMSHADE" : "GLOOM WISP")+" · −15 LIGHT",1.2);
          break;
        }
      }
    }
    if (hazardInvuln <= 0) {
      for (const b of birds) {
        const p=birdPose(b,elapsed);
        if (Math.hypot(player.x-p.x,player.y+.75-p.y) < .72) {
          fuel=Math.max(0,fuel-10); hazardInvuln=1;
          const away=player.x<p.x?-1:1;
          // A tiny nudge only on safe support. Never add lateral motion in air
          // or toward a ledge; the small upward lift cannot remove support.
          const support=platforms.find(p=>player.grounded && !p.crumbled &&
            matches(p.color) && isLit(p.x,p.y) && Math.abs(player.y-p.y)<.1 &&
            Math.abs(player.x+away*.3-p.x)<p.width/2-.5);
          player.vx=support?away*.6:0;
          player.vy=Math.max(player.vy,1.2); player.grounded=false;
          impactTime=.22;
          sound("hazard-hit"); notify("SEABIRD · −10 LIGHT",1.2);
          break;
        }
      }
    }
    if(hazardInvuln<=0)for(const m of moths){
      if(m.out&&!m.hit&&Math.hypot(player.x-m.x,player.y+.75-m.body.position.y)<1){
        m.hit=true;fuel=Math.max(0,fuel-m.drain);hazardInvuln=1;impactTime=.22;
        sound("hazard-hit");notify("DUSKMOTH · −10 LIGHT",1.2);break;
      }
    }
    if(hazardInvuln<=0)for(let i=sootOrbs.length-1;i>=0;i--){
      const o=sootOrbs[i];
      if(Math.hypot(player.x-o.mesh.position.x,player.y+.75-o.mesh.position.y)<.65){
        removeSootOrb(i,true);fuel=Math.max(0,fuel-10);hazardInvuln=1;impactTime=.22;
        sound("hazard-hit");notify("SOOTSPOUT · −10 LIGHT",1.2);break;
      }
    }
    if (player.y < level.hazards.find((h) => h.type === "sea").y) {
      loseLife();
      return;
    }
    if (mode==="boss" && !boss.dead && player.x > 24.5) notify("SLAY THE WARDEN FIRST — BURN IT "+boss.weak.toUpperCase(),1.6);
    if (player.grounded && Math.abs(player.x - level.goal.x) < 1 && !(mode==="boss" && !boss.dead)) {
      // One expanding lighthouse ring keeps the completion flourish within the render budget.
      spawnBurst(level.goal.x,level.goal.y+4.7,0xffefbd);
      sound("win");
      setState("complete");
      return;
    }
    if (fuel < 20 && toastTime <= 0) notify("LOW LIGHT · FIND A FIREFLY", 1.5);
    if (toastTime > 0) {
      toastTime -= dt;
      if (toastTime <= 0) $("toast").style.opacity = 0;
    }
  }
  const hudEls = { bar:$("fuel-bar"), num:$("fuel-number"), label:$("fuel-label"), status:$("fuel-status"),
    flies:$("flies"), secrets:$("secrets"), lives:$("lives"), clock:$("clock"),
    indicators:[...document.querySelectorAll(".color-indicator")] };
  const hudCache = {};
  const setHud = (key, el, prop, value) => { if (hudCache[key] !== value) { hudCache[key] = value; el[prop] = value; } };
  const fogSolenne = new T.Color(0x10152e), fogNight = new T.Color(0x18244d), fogDawn = new T.Color(0x9a91b8);
  function draw(dt) {
    simTime += dt;
    uniforms.clock.value = simTime;
    skyClock.value += dt;
    impactTime=Math.max(0,impactTime-dt);
    $("juice-flash").style.opacity=String(.48*(impactTime/.22));
    // Read layout only on state/viewport changes, before this frame's DOM writes.
    const skyKey=state+":"+innerWidth+":"+innerHeight;
    if(skyKey!==skyLayoutKey){
      skyLayoutKey=skyKey;
      [".location",".fuel-block",".counters","#mute-button"].forEach((selector,i)=>{
        const el=document.querySelector(selector),r=el.getBoundingClientRect();
        const visible=r.width>0&&r.height>0;
        skyBlocks.value[i].set(visible?(r.left-18)/innerWidth:-2,visible?1-(r.bottom+18)/innerHeight:-2,
          visible?(r.right+18)/innerWidth:-1,visible?1-(r.top-18)/innerHeight:-1);
      });
    }
    skyResolution.value.set(renderer.domElement.width,renderer.domElement.height);
    for(const pts of [milkyStars,heroStars])pts.material.uniforms.resolution.value.copy(skyResolution.value);
    auroras.forEach((veil,i)=>{veil.position.x=(i?.18:-.16)+Math.sin(skyClock.value*.209+i*2.4)*.028;});
    skyClouds.forEach(cloud=>{cloud.mesh.position.x=cloud.x+Math.sin(skyClock.value*.04+cloud.phase)*cloud.speed/.04;});
    uniforms.activeMode.value = colors.indexOf(lanternColor) + 1;
    uniforms.litRadius.value = upgradeEffects().radius;
    uniforms.tint.value.set(palette[lanternColor]);
    warm.color.set(palette[lanternColor]);
    beam.material.uniforms.tint.value.set(palette[lanternColor]);
    haloMat.uniforms.gold.value.set(palette[lanternColor]);
    personalHalo.material.uniforms.gold.value.copy(haloMat.uniforms.gold.value);
    keeperTint.value.set(palette[lanternColor]);
    lanternMaterial.color.set(0xfff5db).lerp(keeperTint.value, .25);
    lanternMaterial.emissive.set(palette[lanternColor]);
    sourceGlow.material.uniforms.tint.value.copy(keeperTint.value);
    keeperTrail.forEach((t) => t.material.color.set(palette[lanternColor]));
    wisps.forEach((w) => {
      if(w.type === "shade") {
        w.body.material.color.set(w.frozen?0xa8a9bf:0x121225);
        w.body.material.emissive.set(w.frozen?palette[w.color]:0x211a35);
        w.body.material.emissiveIntensity=w.frozen?.65:1;
        w.ring.material.opacity=w.frozen?1:.6;
        return;
      }
      w.group.position.set(w.x + Math.sin(simTime*w.speed+w.phase)*w.rangeX,
        w.y + Math.sin(simTime*w.speed*.73+w.phase)*w.rangeY,-.2);
      w.group.rotation.z = simTime*.28;
      w.ring.material.opacity = .58 + .16*Math.sin(simTime*3+w.phase);
    });
    birds.forEach(b=>{
      const pose=birdPose(b,elapsed);
      b.group.position.set(pose.x,pose.y,.1); b.group.scale.set(pose.facing*1.3,1.3,1.3);
      const points=b.group.geometry.attributes.position;
      const flap=Math.sin(elapsed*2.2)*.2;
      b.wingVertices.forEach(i=>{points.array[i*3+1]=b.rest[i*3+1]+Math.abs(b.rest[i*3])*flap;});
      points.needsUpdate=true;
    });
    winds.forEach((w) => w.streaks.forEach((st) => {
      const bandWidth=w.x2-w.x1;
      const drift=(st.x-w.x1 + simTime*(.65+Math.abs(w.strength)*.12)*w.direction + bandWidth)%bandWidth;
      st.mesh.position.x=w.x1+(drift+bandWidth)%bandWidth;
      st.mesh.position.y = st.y + Math.sin(simTime*1.5+st.phase)*.05;
    }));
    platforms.forEach((p) => {
      if (!p.crumble) return;
      const fading = p.crumbleTime >= 1.5;
      p.stone.uniforms.crumbleAlpha.value = fading ? Math.max(.22,1-(p.crumbleTime-1.5)*1.25) : 1;
      p.cracks.forEach((c,i) => { c.visible = fading; c.material.opacity = Math.min(.95,.25+(p.crumbleTime-1.5)*1.35+i*.12); });
      if (fading && !p.crumbled) p.group.children.forEach((child) => {
        if (child.material) child.material.opacity = Math.max(.22,1-(p.crumbleTime-1.5)*1.25);
      });
      if (p.crumbled) p.group.visible = false;
    });
    signs.forEach((s) => {
      if(s.hazard){
        const width=2*camera.right*Math.min(innerWidth-32,500)/innerWidth;
        s.sprite.scale.set(width,width/10.24,1);
      }
      s.sprite.visible = state === "playing" || state === "paused";
      // Keep the whole sign on screen: the clamp must clear the sprite's
      // actual half-width. The old 4.25 constant assumed the 7.5-wide sign,
      // but hazard signs are scaled to viewport width, so their left edge
      // clipped at spawn on SOLENNE 02 at 390/512/1024 (coordinator fix 6 Dec).
      s.sprite.position.x = Math.max(s.x, cameraX - camera.right + s.sprite.scale.x / 2 + 0.25);
    });
    const title = state === "title";
    const outcomePose = ["dead", "gameover"].includes(state) &&
      player.y < level.hazards.find((h) => h.type === "sea").y;
    const titlePlatform = title ? level.platforms.reduce((best, p) =>
      Math.abs(p.x - (cameraX + 4)) < Math.abs(best.x - (cameraX + 4)) ? p : best,
    level.platforms[0]) : null;
    const displayX = title ? titlePlatform.x : outcomePose ? level.spawn.x : state === "complete" ? player.x - 2 : player.x;
    const displayY = title ? titlePlatform.y : outcomePose ? level.spawn.y : player.y;
    const resultScreen = ["dead", "gameover", "complete"].includes(state);
    const tx = title ? 34 : resultScreen
      ? displayX - 8
      : level.world === "SOLENNE" ? (level.spawn.x+level.goal.x)/2
      : Math.max(3.5, Math.min(40, player.x + 4)),
      ty = title ? 2 : Math.max(1.5, displayY * 0.35 + 1.8);
    cameraX += (tx - cameraX) * (1 - Math.exp(-dt * 4));
    cameraY += (ty - cameraY) * (1 - Math.exp(-dt * 4));
    const shake=impactTime>0?Math.sin(simTime*95)*.035*(impactTime/.22):0;
    camera.position.set(cameraX+shake, cameraY+5.5+shake*.55, 24);
    camera.lookAt(cameraX+shake, cameraY+shake*.55, 0);
    camera.updateMatrixWorld();
    if (title) {
      player.x = 0;
      player.y = 0;
      aim.set(0.98, -0.18).normalize();
      uniforms.pool.value.set(displayX + aim.x * 2.8, displayY + 0.9 + aim.y * 2.8);
      uniforms.power.value = 1;
    } else if (outcomePose || state === "complete") {
      aim.set(player.facing, -0.25).normalize();
      uniforms.pool.value.set(displayX + aim.x * 2.8, displayY + 0.9 + aim.y * 2.8);
      uniforms.power.value = 1;
    } else updateAim();
    keeper.position.set(displayX, displayY, 0);
    keeper.rotation.z = state === "playing" ? -player.vx * 0.015 : 0;
    if (player.landSquash > 0) player.landSquash = Math.max(0, player.landSquash - dt);
    const squash = player.landSquash ? 1 - Math.sin((player.landSquash / 0.14) * Math.PI) * 0.14 : 1;
    keeper.scale.set(1.45 + (1 - squash) * 0.35, 1.45 * squash, 1.45);
    poseKeeper(dt, state === "playing");
    warm.position.set(displayX + 0.5, displayY + 1, 1.5);
    lantern.children[0].material.emissiveIntensity =
      fuel > 0 || outcomePose ? 0.85 + Math.sin(simTime * 11) * 0.1 : 0.15;
    sourceGlow.scale.setScalar(1 + .65 * airJumpFlash / .24);
    lantern.children[0].material.emissiveIntensity += 2 * airJumpFlash / .24;
    personalHalo.position.set(displayX, displayY + 0.7, -0.55);
    keeperTrail.forEach((trail, i) => {
      trail.position.set(displayX - player.vx * (0.035 + i * 0.035),
        displayY + 0.65 - i * 0.06, 1.18 - i * 0.025);
      const puff = airJumpFlash / .24;
      trail.scale.setScalar(1 + puff * (1.6 + i * .3));
      trail.position.y -= puff * i * .18;
      trail.material.opacity = state === "playing" && !player.grounded ? .18 - i * .045 + puff * .4 : .035 - i * .008;
    });
    poolHalo.position.set(uniforms.pool.value.x, uniforms.pool.value.y, -0.4);
    poolHalo.visible = fuel > 0 || outcomePose;
    // Use the carried lantern after keeper scale, lean and facing are applied.
    updateKeeperSurfaces();
    lantern.getWorldPosition(lanternWorld);
    sourceGlow.position.copy(lanternWorld);
    sourceGlow.position.z += .2;
    warm.position.copy(lanternWorld);
    warm.position.z += 1.3;
    const pos = beamGeo.attributes.position;
    const dx = uniforms.pool.value.x - lanternWorld.x;
    const dy = uniforms.pool.value.y - lanternWorld.y;
    const length = Math.hypot(dx, dy) || 1;
    const ux = dx / length, uy = dy / length;
    const reach = length + 2.4, width = 3.8;
    // PlaneGeometry vertex order: upper-left, upper-right, lower-left, lower-right.
    for (let i = 0; i < 4; i++) {
      const far = i < 2, side = i % 2 ? 1 : -1;
      pos.setXYZ(i, lanternWorld.x + (far ? ux * reach : 0) - uy * width * side,
        lanternWorld.y + (far ? uy * reach : 0) + ux * width * side,
        far ? -.25 : lanternWorld.z);
    }
    pos.needsUpdate = true;
    beamGeo.computeBoundingSphere();
    beam.visible = sourceGlow.visible = fuel > 0 || outcomePose;
    fireflies.forEach((f) => {
      f.group.visible = !f.taken && (!f.hidden || secretNear(f));
      f.group.position.y = f.y + Math.sin(simTime * 2.2 + f.index) * 0.12;
      f.core.rotation.y = simTime;
      const locked = !matches(f.color);
      f.lock.visible = locked;
      f.core.material.emissiveIntensity = locked ? .15 : 2;
      f.core.material.color.set(f.color && f.color !== "any" ? palette[f.color] : 0x72ffe0);
      f.core.material.emissive.set(f.color && f.color !== "any" ? palette[f.color] : 0x2ec4b6);
      f.glow.visible = !locked;
      f.glow.material.uniforms.gold.value.copy(f.core.material.emissive);
    });
    mist.forEach(({ mesh: cloud, speed }, i) => {
      cloud.position.x += dt * speed;
      if (cloud.position.x > cameraX + 28) cloud.position.x = cameraX - 40 - i * 2;
    });
    motes.forEach((m) => {
      m.mesh.position.x = m.x + Math.sin(simTime * m.speed + m.phase) * 0.7;
      m.mesh.position.y = m.y + Math.sin(simTime * m.speed * 1.7 + m.phase) * 0.36;
    });
    waterGlints.forEach((g) => {
      g.mesh.position.x = g.x + Math.sin(simTime * 0.45 + g.phase) * 0.18;
      g.mesh.material.opacity = 0.18 + (0.5 + 0.5 * Math.sin(simTime * 1.5 + g.phase)) * 0.24;
    });
    beaconBeam.rotation.z = -Math.PI / 2 + Math.sin(simTime * 0.15) * 0.14;
    beaconBeam.rotation.x = Math.sin(simTime * 0.2) * 0.035;
    for(let i=visualBursts.length-1;i>=0;i--){
      const effect=visualBursts[i],age=simTime-effect.start;
      if(age<0)continue;
      const progress=Math.min(1,age/effect.duration);
      effect.ring.scale.setScalar(.45+progress*3.8*effect.spread);
      effect.ring.material.opacity=.86*(1-progress);
      if(progress>=1){scene.remove(effect.ring);effect.ring.geometry.dispose();effect.ring.material.dispose();visualBursts.splice(i,1);}
    }
    const dawn = T.MathUtils.smoothstep(player.x, 34, 45);
    ambient.intensity = 2.1 + dawn * 1.2;
    scene.background = null;
    const solenne = level.world === "SOLENNE";
    scene.fog.color.copy(solenne?fogSolenne:fogNight).lerp(fogDawn, solenne?0:dawn*.65);
    scene.fog.density = solenne ? .021 : .015;

    const capacity = upgradeEffects().capacity;
    const barWidth = Math.round(1000 * fuel / capacity) / 10 + "%";
    if (hudCache.barWidth !== barWidth) { hudCache.barWidth = barWidth; hudEls.bar.style.width = barWidth; }
    setHud("num", hudEls.num, "textContent", String(Math.ceil(fuel)));
    if (hudCache.capacity !== capacity) { hudCache.capacity = capacity; hudEls.num.dataset.capacity = String(capacity); }
    setHud("label", hudEls.label, "textContent", "✦ LIGHT / " + capacity);
    const barBg = fuel < 20 ? "#ef826f" : "#ffd166";
    if (hudCache.barBg !== barBg) { hudCache.barBg = barBg; hudEls.bar.style.background = barBg; }
    setHud("status", hudEls.status, "textContent",
      fuel === 0 ? "THE FLAME IS OUT" : fuel < 20 ? "LOW LIGHT — SEEK FIREFLIES" : "YOUR LANTERN MAKES STONE REAL");
    if (hudCache.color !== lanternColor) {
      hudCache.color = lanternColor;
      for (const indicator of hudEls.indicators) {
        indicator.textContent = lanternColor.toUpperCase();
        indicator.dataset.color = lanternColor;
        indicator.style.setProperty("--light", "#"+palette[lanternColor].toString(16).padStart(6,"0"));
      }
    }
    setHud("flies", hudEls.flies, "textContent", `✧ ${collected} / ${regularFireflyCount}`);
    setHud("secrets", hudEls.secrets, "textContent", `Secrets ${profile.secrets.length}/3`);
    setHud("lives", hudEls.lives, "textContent", "Ⅰ".repeat(lives));
    const tenths = Math.floor((elapsed + 1e-7) * 10);
    setHud("clock", hudEls.clock, "textContent", formatTime(tenths / 10) + "." + tenths % 10);
    renderer.render(scene, camera);
  }
  let slowFrames = 0, fastFrames = 0;
  function frame(now) {
    const rawDt = (now - last) / 1000;
    const dt = Math.min(rawDt, 0.05);
    last = now;
    // Adaptive resolution: weak GPUs step down fast, recover slowly.
    if (rawDt > 0.024 && rawDt < 0.5) { if (++slowFrames >= 12 && pixelRatio > 0.75) { pixelRatio = Math.max(0.75, pixelRatio - 0.25); renderer.setPixelRatio(pixelRatio); resize(); slowFrames = 0; } fastFrames = 0; }
    else if (rawDt > 0 && rawDt < 0.012) { if (++fastFrames >= 240 && pixelRatio < Math.min(devicePixelRatio || 1, 1.75)) { pixelRatio = Math.min(Math.min(devicePixelRatio || 1, 1.75), pixelRatio + 0.25); renderer.setPixelRatio(pixelRatio); resize(); fastFrames = 0; } slowFrames = 0; }
    if (state === "playing") {
      accumulator = Math.min(accumulator + dt, 6 / 120);
      while (accumulator >= 1 / 120) {
        tick(1 / 120);
        accumulator -= 1 / 120;
      }
    }
    updateMusic();
    draw(dt);
    updateFpsMeter(now);
    requestAnimationFrame(frame);
  }
  resetLevel(true);
  setState("title");
  if(sessionGet("prismfall-autostart")==="1"){
    sessionRemove("prismfall-autostart");
    setTimeout(()=>$("primary").click(),80);
  }
  requestAnimationFrame(frame);
  // Read-only snapshots for reproducible browser QA. No gameplay state writes.
  window.Prismfall = {
    medalFor,
    snapshot: () => ({
      state,
      level: level.id,
      world:level.world,
      audio:{ready:!!audio,muted,tension:musicTension,progress:musicProgress,bpm:score.bpm,step:musicStep},
      upgrades:{...runUpgrades},
      effects:upgradeEffects(),
      bank:profile.bank,
      profile:JSON.parse(JSON.stringify(profile)),
      hazards:{spouts:spouts.map(s=>({x:s.x,y:s.y,telegraph:s.telegraph,shots:s.shots})),
        orbs:sootOrbs.map(o=>({x:o.mesh.position.x,y:o.mesh.position.y,age:elapsed-o.born,color:o.color})),moths:moths.map(m=>({x:m.x,y:m.body.position.y,cycle:m.cycle,sealed:m.sealed,out:m.out,telegraph:m.telegraph,hit:m.hit})),birds:birds.map(b=>({...birdPose(b,elapsed),invulnerable:hazardInvuln})),shades:wisps.filter(w=>w.type === "shade").map(w=>({x:w.group.position.x,y:w.group.position.y,frozen:w.frozen,returning:w.returning,invulnerable:hazardInvuln})),wisps:wisps.filter(w=>w.type === "wisp").map(w=>({x:w.group.position.x,y:w.group.position.y,invulnerable:hazardInvuln})),
        winds:winds.map(w=>({x1:w.x1,x2:w.x2,y1:w.y1,y2:w.y2,direction:w.direction,strength:w.strength})),
        crumble:platforms.map((p,i)=>({index:i,time:p.crumbleTime,crumbled:p.crumbled,alpha:p.stone.uniforms.crumbleAlpha.value}))},
      lanternColor, mode, boss:{hp:boss.hp,weak:boss.weak,dead:boss.dead,x:boss.x,y:boss.y,orbs:bossOrbs.length},
      airJump: {count:airJumpCount, flash:airJumpFlash, puffs:visualBursts.length},
      switchCooldown,
      solid: platforms.map((p) => isLit(p.x, p.y) && matches(p.color) && !p.crumbled),
      fireflies: fireflies.map((f) => ({ taken: f.taken, locked: !matches(f.color), hidden: !!f.hidden, visible: f.group.visible })),
      player: { ...player },
      fuel,
      elapsed,
      collected,
      lives,
      lit: platforms.map((p) => isLit(p.x, p.y)),
      pool: { x: uniforms.pool.value.x, y: uniforms.pool.value.y },
      camera: { x: cameraX, y: cameraY },
      light: {
        beamTint: beam.material.uniforms.tint.value.getHex(),
        sourceTint: sourceGlow.material.uniforms.tint.value.getHex(),
        rimTint: keeperTint.value.getHex(),
        lanternPosition: lanternWorld.toArray(),
        beamOrigin: [0, 1, 2].map((i) => (beamGeo.attributes.position.array[6+i] +
          beamGeo.attributes.position.array[9+i]) / 2),
      },
      keeper: {
        facing: keeper.rotation.y, scale: keeper.scale.toArray(),
        hips: legs.map(l => l.rotation.z), knees: knees.map(k => k.rotation.z),
        arms: [freeArm.rotation.z, carryArm.rotation.z],
        head: head.rotation.y, chest: torso.scale.y, gaitPhase,
      },
      sky: {
        milkyStars:milkyStars.geometry.attributes.position.count,heroStars:heroStars.geometry.attributes.position.count,
        veils:auroras.map(m=>({x:m.position.x,alpha:m.material.uniforms.alpha.value})),
        clouds:skyClouds.map(c=>({x:c.mesh.position.x,y:c.mesh.position.y,depth:c.mesh.position.z})),
        exclusions:skyBlocks.value.map(b=>b.toArray()),
        moonRadius:moonDisc.geometry.parameters.radius,haloRadii:[5.4,3.5,2.1],clock:skyClock.value,
      },
      render: {
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
      },
    }),
    levelData: () => level,
    project: (x, y) => {
      const p = new T.Vector3(x, y, 0).project(camera);
      return {
        x: ((p.x + 1) * innerWidth) / 2,
        y: ((1 - p.y) * innerHeight) / 2,
      };
    },
  };
})();
