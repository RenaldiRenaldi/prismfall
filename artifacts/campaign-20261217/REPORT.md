# PRISMFALL campaign wardens + HUD + colour minute one (17 Dec 2026)

- HUD declutter: toast is a pill at bottom:128px, boss bar compact
  (420px, bottom:58px, label only "WARDENS LEFT: n"), footer clear below;
  gate measured toast/boss-bar/footer/hud rects — zero overlap.
  Reward text no longer repeated in sign+toast+boss bar; fuel status
  only shows on low/out warning; secrets counter hidden <900px.
- Patrol monsters integrated into campaign: vesper02-08 = 1 warden,
  ember = 2, solenne = 3, on route platforms (coloured stone preferred,
  so lantern colour gates the stomp), speed scales by world.
  Mario rules unchanged; campaign stomp pays +15 LIGHT +100 PTS,
  every 3rd +1 life. Boss bar hidden in campaign.
- Colour mechanic minute one: gold/teal/rose bonus islands above the
  vesper-01 route + "Q — MATCH THE STONE COLOUR" sign + start toast +
  tutorial prompt at x=6. Route stays ANY (no wall for new players).
- Warden brighter: lighter cloak, coloured belt, bigger glowing eyes.

Gate `tests/campaign-wardens.cjs` PASS: counts vesper-01=0, vesper02=1,
ember01=2, solenne01=3; bonus colours [gold,teal,rose]; HUD rects no
overlap; campaign stomp in vesper02 (count 1, 100 pts, lives 3).
Regression: `tests/browser.cjs` PASS full vesper-01 crossing 9.63s,
8 refills, 3 charts, zero errors. Warden-patrol mechanics verified
(patrol both ways, stomp bounce, side-touch hurts); its tutorial-text
assert updated to the shortened toast.
Honest: full campaign bot completion with wardens not re-run end-to-end
(progression/depth/session bots taught to jump wardens, syntax-checked);
real-GPU FPS still unproven (SwiftShader VM).
Live OpenGame NOT updated.
