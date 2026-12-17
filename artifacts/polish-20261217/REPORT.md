# PRISMFALL polish audit — 17 Dec 2026

Live: https://opengame.io/g/vz8jf4yv2s (Platformer, entered 8 Dec). NOT updated live — awaiting Rey.

## Competitor audit (OpenGame platformer list, 17 Dec)
- Crowded track: Lullwood (most-played platformer ~878 plays 12 Dec), Squeak Peak (showcased), Lantern Leap, Blackout Courier, The Last Lamplighter, Lampwalker — lantern/light theme is NOT unique.
- A second "Prismfall" (Puzzle & casual, colour-mixing gravity, published 14 Dec) now exists — name collision; our page must lead with "lantern light makes stone solid" to differentiate.
- Our edge: 24 levels / 3 worlds, colour-locked stone mechanic, hazards, secrets, records — depth above most jam platformers. Gap: first-minute visual (keeper small/dark), no proven real-GPU FPS.

## Fixes this round (perf)
- HUD: elements cached, DOM writes only on change (was ~12 writes + querySelectorAll every frame).
- Fog colour: preallocated (was new THREE.Color every frame).
- Adaptive pixel ratio: steps down to 0.6 on sustained slow frames, recovers slowly (was fixed up to 1.75).
- Simulation backlog capped at 6 steps (slow frame no longer piles input delay).
- SW cache prismfall-v15-perf.

## Gate
- tests/browser.cjs PASS (win/fuel/pause/coyote/buffer/ghost fall/3 lives/retry/resize, zero errors).
- Own load check: ready 3.9s SwiftShader, playing, clock/fuel/colour HUD correct, errors [].
- tests/hud-timer.cjs timed out waiting for window load event in this VM (page itself loads via domcontentloaded; browser suite passes) — not proven green this round.
- Screenshots: title + play in this folder; play shot is softer because adaptive resolution stepped down under SwiftShader — expected on weak GPU, full res on capable hardware (unproven, no GPU in VM).
