# PRISMFALL Warden visibility fix — 17 Dec 2026
Rey could not see the monster: old Dark Warden was a near-black blob at
x12.5±3, y4.2±0.8, cropped at the top-right edge.
Fix: rebuilt HUGE BRIGHT FULL-BODY — vivid violet hide, magenta/rose wings,
ivory horns/fangs/claws, glowing weak-colour eyes + core + halo ring, arms,
legs, feet, tail. Arena anchors it centre-right of the player
(player.x+8.6±0.9, y3.45±0.30, smoothed) so horns/wingtips/feet never crop.
Sign moved up-left. SW cache v19-warden-visible. Live OpenGame NOT updated.
Gate tests/warden-visibility.cjs PASS (1280x720, errors []):
centre 849px start / 852px after advance (66% width, centre-right),
horns y125, feet y425 (>300px tall), wingtips x634..1064 all in frame,
burn proven HP 100 -> 98.3 with real aim input. Honest: bot died (light out,
lives 1, respawned x0) during the advance loop — visibility + burn proven,
full kill still unproven by bot. FPS real GPU unproven (SwiftShader).
