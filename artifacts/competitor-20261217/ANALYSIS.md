# PRISMFALL — OpenGame Game Jam #1 Platformer Competitor Analysis
**Date:** 17 Dec 2026 (WIB) · **Close:** 19 Dec 2026 14:59 WIB (= 18 Dec 23:59 PT) · **Our entry:** https://opengame.io/g/vz8jf4yv2s (@ismalove, Platformer, published 8 Dec)
**Method:** public web search + text fetch of opengame.io pages only (no live browser, no gameplay). Play counts are only quoted where a search snippet / third-party counter showed them; most fetched game pages strip the play counter, so "plays not visible" ≠ 0. Visual style is from page text + screenshot alt-text, not from playing. All chance figures are **OPINI**.

## Jam frame (verified from official jam/rules pages)
- $100,000 pool: Best Overall $25,000/$17,500/$7,500; **each of 10 genres $2,500/$1,500/$1,000** (Platformer top-3 is our realistic prize zone; one cash award per entry).
- **Five criteria, equal weight:** 1) Creativity/originality, 2) Depth (more to find, systems build, reason to return), 3) Fun (first minute → second minute, still fun an hour later), 4) Performance (loads fast, smooth on ordinary laptop), 5) Visual fidelity (art/animation/lighting/effects cohesive in play).
- Judges nominate; OpenGame team/admins pick final winners. **Plays/likes do not decide** (per rules summaries) — but plays/showcase = visibility to nominators, so they still matter indirectly.
- Platformer ≈ **7% of entries** on the jam page breakdown — one of the less crowded tracks, but the top of it is strong.
- Winners date is inconsistent across sources (30 Dec 2026 on some pages, 11 Jan on the jam timeline) — do not promise Rey either date as certain.

## PRISMFALL as judges will see it
- Page pitch: "A night platformer where lantern light makes stone solid… Guide Rey, the lighthouse keeper, across **24 levels** of colour-locked stone — gold, teal and rose light reveal the path. Feed the lantern with fireflies and outrun the dark."
- Local build (README/opengame.json/levels, read 17 Dec): side-view low-poly Three.js; mouse aims lantern, A/D move, Space jump (variable height), **Q / 1-2-3 switch gold→teal→rose** (0.5s cooldown), wrong-colour stone is ghost/non-solid, colourblind shape-coding (diamond runes / dots+rings / dashes+crossed runes), fireflies refill lantern fuel (burns over time), 3 lives, 3 star-charts per level (beacon / all fireflies / 35s), WebAudio synth, 120 Hz physics, coyote time + input buffering, pause on focus loss. Levels on disk: 8 VESPER + 8 EMBER + 8 SOLENNE = 24, matching the page.
- **Inconsistency risk:** local README still describes only "VESPER 01 + EMBER 01 test crossing" — stale vs the 24-level page. If any judge-facing text/screenshot shows the old scope, depth reads far smaller than it is.

---

## Tier 1 — the ones to beat

### 1. Lullwood — @ndragun — https://opengame.io/g/qweehe53jc
- **Plays: 878 on 12 Dec — most-played entry in the whole jam** (neongamewall counter roundup, played each of top 5). Published 3 Dec, still updating: **v11.5.3 on 15 Dec** ("A kinder Hush Heart" — boss accessibility tuning).
- **Features:** clay whistle-spirit Ilo in a hand-painted night forest on a fallen sky-whale; run/glide/climb; **hold E to hum** — wakes lanterns, bridges, creatures (first hum grows a giant lotus to bounce on); F strikes ink-knots; short fights vs the Hush; NPC (Old Wick the tortoise), dream memories of the whale, flood escape, **Hush Heart boss + rhythm lullaby finale to dawn**; respawn at last lit flame. Declared tools Claude/Qwen/TRELLIS/ComfyUI; music by Scott Buckley.
- **Visual:** screenshot alt-text — small glowing clay spirit under a giant pink lotus, glowing mushrooms, night forest. Hand-painted, warm, instantly screenshot-able.
- **Judge love:** creativity (singing light back, sky-whale), depth (systems + story + boss + finale), fun (bounce/hum in minute one), visual (cohesive painted world). This is the Platformer favourite and a Best-Overall contender. Its weakness is only performance/scope-bugs — and v11.5.3 shows active fixing.

### 2. Squeak Peak — @voxvienne — https://opengame.io/g/b4in73hhas
- **Plays:** not visible in fetch. **Showcase-featured repeatedly** in official Jam #1 Showcases (the only platformer named again and again) — strongest staff-visibility signal after Lullwood.
- **Features:** **multiplayer 3D climbing** — you are a mouse, ordinary rooms are mountains, "new ones keep coming"; jump/pull legs in/chain leaps beside other players; cosmetics (hats/shades/capes, rare pieces); shortcuts; **per-map Top 10 race**.
- **Visual:** 3D, oversized domestic rooms, cute mouse — reads instantly in a thumbnail.
- **Judge love:** fun + depth via other people (replayability no single-player game matches), creativity of scale. Risks: multiplayer emptiness when judges play, 3D performance. If servers are populated at judging, top-3 lock; if empty, it can fall hard — that variance helps us.

### 3. Penumbra — @jahanzaib — http://opengame.io/g/yhwscyr7x6
- **Plays:** not visible. Published 7 Dec. **Our most dangerous direct rival** — same light-makes-floor family, executed with a twist judges can describe in one sentence.
- **Features:** paper puppet escaped mid-show; **mouse steers the candle, its shadows of hanging props become bridges/lifts/walls** while keyboard runs/jumps — "both hands, two jobs, at the same time"; ink crawlers, hunting follow-spot, Puppeteer's giant hand grabs at you; cathedral stained-glass casts **coloured light that opens same-colour doors**; live audience gasps/cheers; **18 scenes / 3 acts**, hidden sparks, best time per act.
- **Visual:** painted theatre backdrops (hillside/workshop/cathedral), shadow-play silhouette.
- **Judge love:** creativity (shadow-geometry platforming), depth (3 acts, antagonist, audience system), visual cohesion. It makes PRISMFALL's colour-lock look like a subset unless our colour-switching + mouse-aim + fuel pressure reads clearly as its own system.

### 4. Wolf Note — @jiinjeon — https://opengame.io/g/uaczvxxb8h
- **Plays:** not visible. Published 1 Dec.
- **Features:** floors are **real vibrating strings**; stomp sends a blue wave that flips gold on return — meet it and jump for 5× height; pluck/press/slacken strings, carry waves between strings, throw felt Mutes, cancel a wolf's howl with your own; **18 stages / 4 movements, boss, finale that replays what you played, endless Cadenza mode**; all art/sound by code.
- **Judge love:** arguably the most original mechanic in the track; depth (endless + finale) and audio-visual unity. Risk: learning curve / first-minute fun.

### 5. It's Watching — @Thecodecoyote — https://opengame.io/g/7grk5pwpe2
- **Plays:** not visible. Published 19 Nov (early).
- **Features:** specimen jar on legs; a giant eye **watches your habits for 2 rooms** (landing spots, edge distance, idle time) then **builds rooms from your habits with 26 traps aimed at how you play**; talks between rooms, remembers between runs; 15 rooms, 10–15 min.
- **Judge love:** creativity headline ("the level designer is studying you"), replay depth. Risk: short, visual simplicity.

## Tier 2 — strong / mechanic cousins

### 6. VERSO — http://opengame.io/g/drd9ijb3hd (13 Dec)
Precision platformer as double-sided printing: flip copper/cobalt to swap which platforms/spikes/vents/launch pads are solid; wall jumps, mid-air flips, momentum lifts; **16 rooms + ghost race + daily sheet + endless mode**. Judge love: depth/replay systems most entries lack; clean two-colour identity. Direct cousin of our colour-solid idea with better replay hooks.

### 7. Phaseleap — @nikoyaka1118 — https://opengame.io/g/pj87j7ijff (4 Dec)
Two phases (amber SOL / violet ECHO), one key swaps world under your feet mid-air; 10 handcrafted stages, phase-bound shards, **instant respawns**. Judge love: tight, readable, fast fun. Shows judges will compare "swap which colour is solid" games against each other — we must win on mouse-aim + fuel + 3 colours + worlds, not on the swap alone.

### 8. Pot-Hat Penguin: The Runaway Egg — @fate — https://opengame.io/g/uebca8ce5z
**96 plays** (snippet, published 4 Dec). Coloured-pencil **storybook film that rolls into a 2.5D platformer**; saucepan-hat penguin, 10 hand-drawn levels, **King Gulper showdown every level**; PixiJS. Judge love: visual charm + first-minute delight. Depth is thinner than Tier 1.

### 9. Lumen Leap — @inijune — http://opengame.io/g/zbgeff3ju8 (10 Dec) ⚠️ identity threat
"A little lantern spirit crosses flooded crypts where **platforms hold only inside your light**" — 12 levels, 3 biomes, 36 stars, keep flame alive. **Near-identical premise sentence to PRISMFALL.** We beat it on paper (24 vs 12 levels, 3 colour-locks vs plain light, mouse aim, fuel/fireflies) — but only if the page/first minute makes colour-lock unmistakable. If a judge plays both and remembers one "lantern makes platforms solid" game, differentiation decides.

## Lantern cluster (theme crowding, weaker signals)
- **The Last Lamplighter** — @sethman — http://opengame.io/g/akc4pekyws — **8 plays**, v1.4, 11 Dec: light street lamps across **8 fog districts** before flame dies; shades, oil management, **unlock stronger lamplighters**, saved progress, desktop+mobile. More systems than plays suggest; low visibility.
- **Lantern Leap: Festival Isles** — @bayu_jabrik — http://opengame.io/g/n5fwfbyvsk — **0 plays**, 16 Dec: 3 floating festival islands, light lanterns to open sky gate, drum bounces, stomp tiki guards, gems/combos. Late + unseen; not a threat unless it updates fast.
- **Lampwalker** — @bars26 — appears in Platformer listing only; no page text/plays found in search. Treat as unknown, not as a ranked rival.
- **Second "Prismfall"** — http://opengame.io/g/u94ub3aqa5 (14 Dec) is **Puzzle & casual, not Platformer**: gravity-flip colour-mixing shards, 12 stages + endless. No direct track competition; risk is only name confusion in search/judge memory — another reason our page must say "lantern / colour-locked stone / 24 levels" loudly.

Also seen in listings/showcase orbit (not deep-checked): Pycho Gun (actually Action & adventure track, showcase), Sketchfall, LOOM, RAIL RUN (40 levels), Relic Runner, Clockwork Climb, Altitude, SHRINEFIRE — the track is deep; late entries can still appear before close.

---

## Gap analysis vs PRISMFALL (5 equal criteria, OPINI scores /10)
| Criterion | PRISMFALL | Tier-1 bar | Gap |
|---|---|---|---|
| Creativity | 7 — 3-colour lock + mouse-aimed light + fuel is a real system, but light-solid/colour-swap family is crowded (Penumbra, Lumen Leap, Phaseleap, VERSO) | 8.5–9.5 (Wolf Note, It's Watching, Penumbra) | **−1.5** |
| Depth | 7 — 24 levels/3 worlds, stars, fireflies; no endless/daily/ghost/unlocks/boss seen | 8.5 (Lullwood story+boss, Squeak multiplayer, VERSO daily/endless) | **−1.5** |
| Fun (1st minute) | 6.5 — mouse aim + Q-switch + fuel is 3 things to learn at once; fall-restart confirmation adds friction | 8 (Squeak, Pot-Hat, Phaseleap instant respawn) | **−1.5** |
| Performance | 8 — small local build, no runtime fetches, synth audio; unproven on ordinary laptop in this research | 7–8 (3D/multiplayer rivals carry risk) | **even / slight edge — protect it** |
| Visual fidelity | 7 — low-poly night + coloured light can be beautiful; must prove cohesion vs hand-painted Lullwood/Pot-Hat/Penumbra | 8.5–9 | **−1.5** |

**Honest read:** PRISMFALL is a credible top-10 platformer with a clear, complete loop — not currently a top-3 favourite. Lullwood and Squeak Peak start ahead on visibility + depth; Penumbra/Wolf Note/It's Watching start ahead on originality. Our path to top-3 is not more levels; it is **first-minute clarity, a memorable finale/payoff, replay hooks, and zero performance/bug losses** — the criteria where Tier 1 can still stumble (empty multiplayer, learning curves, heavy builds).

## Concrete fixable gaps before 19 Dec 14:59 WIB (~2 days — polish only, no rebuild)
**P0 — do these, in order:**
1. **First 60 seconds teach everything:** Level 1 must force, in order, move/jump → mouse-aim light onto stone → Q colour switch on an unmissable colour gate → firefly refill, with on-screen prompts that fade. A judge who never discovers Q scores creativity/depth near zero.
2. **Remove friction:** instant respawn on fall (Phaseleap standard); drop any restart-confirmation in normal play; generous checkpoints. Fun criterion is won/lost here.
3. **Page = pitch:** update OpenGame description/screenshots to show (a) three colours solid/ghost in one frame, (b) 3 worlds by name, (c) controls incl. mouse+Q, (d) stars/fireflies/fuel, (e) colourblind shape-coding. Fix stale README scope text. First screenshot must not look like Lumen Leap.
4. **Performance proof:** cold-load + FPS check on an ordinary-laptop profile; cap pixel ratio/effects if needed; verify all 24 levels completable, no soft-locks when fuel dies mid-gap (firefly always reachable or respawn always possible).
5. **Finale payoff:** last level → lighthouse lit / dawn / summary screen (stars, time, fireflies). Lullwood ends with a lullaby to dawn; we need an ending judges remember, even if simple.

**P1 — if P0 is green:**
6. Replay hook cheaply: per-level best time + star persistence + level select with unlocks (saved progress); "all fireflies" already exists — surface it on level select.
7. Juice within scope: colour-switch flash/ring, stone-solidify pop, firefly burst, landing dust, lantern sway — visual fidelity without new art pipeline. Volume/mute control visible.
8. One "wow" set-piece using existing systems (dark chase / rising dark / long colour-chain descent) in a late level — depth judges can quote.

**Do NOT:** add levels/worlds, new mechanics, multiplayer, or a boss system in 2 days; do not chase Lullwood's scope. Every hour goes to clarity, feel, stability, presentation.

## Honest chance — OPINI
- **Platformer top-3 ($2,500/$1,500/$1,000): 15–25%** as-is; **25–35% if all P0 lands** and Squeak Peak's multiplayer is quiet at judging.
- **Platformer top-10: 35–50%.** Best Overall top-3: <5%.
- Not "menang/unggul" — below the 80% bar by a wide margin. The realistic goal for the remaining 2 days is converting a good complete game into the clearest, smoothest, most memorable version of itself.

## Sources
Official jam + rules pages (opengame.io/jam, /rules), official showcases blog, individual game pages listed above (fetched 17 Dec 2026), neongamewall most-played roundup (12 Dec counters), vibeboardgames jam tracker. Play counts dated where shown; pages without visible counters are marked as such, never estimated.
