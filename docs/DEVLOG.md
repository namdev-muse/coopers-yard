# The Cooper's Yard — devlog

## v1.0.0 — M6: release (2026-12-24)

- Release-only bump from the playtested v0.5.0 build: no gameplay,
  feel or UI code changes. Twelve orders, width/grain/hoop-tension
  depth systems, golden-hour-to-first-light yard, chalk order board.
- PEAK visual scorecard 2.7 average, no category below 2
  (hero/world/lighting/UI 3), scored on active-play captures.
- Final live playthrough of Order XII at par 18, Rank S, FUN GO
  before the v1.0.0 tag was published.

## v0.5.0 — M5: the yard at its best (2026-12-24)

- Presentation max-out against the M3 baseline scorecard (1.9):
  ghost staves are now dashed chalk guides, not glass; the steam
  box is a brick firebox with an arched mouth, logs and animated
  flame tongues under an iron-banded oak chest; rack staves are
  smaller, fanned and staggered with a brass tally tag on the
  front stave.
- The shed works for a living: lit window with lamp and shelf
  jars in the glass, clay pots on the sill, spare hoops and a
  rope coil on the wall, a jug shelf, a ladder to a shingled
  roof, hills and a tree line over the roofline. Bench-top
  mallet, drawknife and chalk stub; leaning hoop, offcut crate,
  water bucket; dust motes and a low sun glow; warm rim light.
- Materials: finer oak grain with pores, knots and edge shading;
  weathered plank with butt joints and nail heads; worn dirt
  with straw flecks instead of spots; brick, shingle and
  chalkboard procedural textures.
- Feedback: shock rings on place/steam/hoop, slot-marker pops
  when a stave sits true (and a cascade on the hoop), banner
  pop, staggered order-card entrance, menu camera pull-back so
  the live yard frames the board, chalk-smudge board texture
  with a brass inner rule, oak-grain buttons, riveted iron.
- HUD: the ring diagram is larger with a dashed chalk hoop and
  a brass seam diamond; slot chips no longer crowd. Win/lost
  boards dock right so the finished barrel is never covered.
- Evidence: hoop motion sequence (anticipation/impact/aftermath),
  fail-state capture with free R recovery, and fps/draw-call/
  triangle counts asserted in render-check (shavings instanced
  to hold the draw-call budget).

## v0.4.0 — M4: the depth systems unseal (2026-12-24)

- Width, grain and hoop tension now bind, taught one at a time:
  VII The Harvest Vat binds **width** (fitted widths sum to the
  ring, 12), VIII The Smuggler's Cask binds **grain** (neighbours
  alternate ↙/↘ or it leaks), IX The Night Watch binds **hoop
  tension** (the hoop squeezes seam slots one and six, so they
  are fitted one bow proud of the card). X–XII bind all three
  together; the systems interact — width constrains which
  staves coexist, grain their order, tension fights the card.
- VII–XII retuned by solver search (the old seam targets made
  tension impossible: a card 3 at the seam would need a fitted
  4). New targets/racks keep the sawtooth pars
  14/16/15/17/18/18. The bot solver now tracks width/grain
  identity (queue position, filled mask, width sum, grain bits),
  not just bow projection; pars replay through the real sim,
  random bots clear 0.00%, one-strategy bots fail, and the
  identity-blind greedy bot cannot reach par on V–XII.
- Ablation: solving VII–XII with the rules stripped is strictly
  cheaper (bow-only 11/14/12/14/13/13 vs par 14/16/15/17/18/18),
  so each rule costs real moves. Hoop refusals name the broken
  rule (width sum, leaking grain seams, off-card bows).
- The order card's rule chips are live: bound rules chalk the
  running width sum, grain leaks and seam-proud count (brass
  when satisfied, ember when broken); untaught rules stay sealed,
  taught-but-resting rules say so. Ring chips show each fitted
  stave's width and grain; the rack preview chalks width/grain
  for the next three staves; seam ghosts show the proud bow.

## v0.3.0 — M3: the full twelve orders (2026-12-24)

- Orders VII–XII join the board: VII The Harvest Vat (par 14),
  VIII The Smuggler's Cask (par 16), IX The Night Watch (par 15),
  X The Admiral's Pipe (par 17), XI The Guild's Commission
  (par 18), XII The Cooper's Crown (par 18 — no stave on the rack
  fits the card as it stands; every kept stave takes the steam).
  Sawtooth pars 8/10/13/11/14/16/14/16/15/17/18/18, designed by
  solver search and BFS-certified in the bot harness; seeded
  random bots clear 0.00%; one-strategy bots fail; the greedy
  fit-or-steam bot cannot reach par on any of V–XII.
- The depth systems stay sealed until M4, but VII/VIII/IX now
  foreshadow width, grain and hoop tension in their hints, and
  the new racks are seeded for them: on each order's par line the
  fitted widths already sum to the ring and the grains already
  alternate.
- The yard relights through the night: lantern light, deep dusk,
  the steam-box fire, moonlight, the coldest hour, then first
  light for the Crown. The order board is rebuilt as a
  four-column chalk grid so all twelve cards fit without
  scrolling at 720p, ultrawide and portrait (asserted in the
  render check).
- Fixed: the lantern/fire flicker loop was overwriting the
  per-order relight intensities every frame; it now flickers
  around the order's own lamp and fire levels.

## v0.2.0 — M2: six orders, dusk relight (2026-12-24)

- Orders IV–VI join the board: IV The Perry Cask (par 11, a rest beat
  after III — steam now or wait), V The Brandy Pipe (par 14, a
  steam-heavy rack where discards are coin), VI The Cooper's Proof
  (par 16, plan the whole rack; greedy hands run dry). Sawtooth pars
  8/10/13/11/14/16, all BFS-certified; seeded random bots clear
  0.00%; first-empty / never-steam / never-discard bots fail; a
  greedy fit-or-steam bot reaches par through IV but not V (15 vs
  par 14) or VI (17 vs par 16).
- The yard relights per order: the sun sinks west and low, the
  lantern and steam-box fire take over, until VI is played under
  the first stars. The finished-barrel stack grows with every
  ranked order (two standing barrels, +1 per rank).
- Slot mini-cards on the order card no longer overlap; the order
  board fits six cards without scrolling at 720p.

## v0.1.0 — M1 core (2026-12-23, local build)

First build of game #63, chained from The Glassblower's Breath finale.
A 3D barrel-making puzzle in a cooper's yard at golden hour: oak staves,
iron hoops, a steaming steam box, chalk order board, timber shed,
finished barrels and shavings underfoot.

- One verb: **fit staves**. Six slots on the former, the chalk card
  shows the target bow (1–3) per slot, staves arrive from a visible
  rack queue. Fit / discard / steam (+1 bow, once) / pull, every action
  one move, then hoop it. S/A/B rank against solver par.
- Three orders: I The Rain Barrel (par 8, fit/discard), II The Ale
  Cask (par 10, steam), III The Master's Tun (par 13, pull/queue
  planning). Pars BFS-certified; seeded random bots clear 0.00%;
  first-empty / never-steam / never-discard / no-input bots fail
  (never-steam legitimately clears the teaching order I).
- Depth systems defined and ablation-tested in `physics.js`, sealed as
  "?" chips in the UI: **width** (widths sum to the ring), **grain**
  (same-grain neighbours leak), **hoop tension** (seam bows squeeze).
  Staves already carry and display width + grain.
- Named free denials (occupied slot, full bow, second steaming, hoop
  early naming the slots off the card), free restart, full keyboard
  play (arrows/1–6 + Space, S/X/⌫/Enter, Q/E turn the former),
  order-board menu over the live animated yard, settings (sound,
  volume, reduce shake, reduce flashing) wired.
- Web Audio SFX (place thunk, steam hiss, hoop clang), no external
  assets; ACES tone mapping, warm key light with shadows, DPR cap 2.
- Tests green locally: smoke, bot (solver + bot gates + ablation),
  tail-check, headless render-check with size sweep; screenshots
  eye-checked. Deploy + live FUN playtest is the first milestone
  run's job — not yet live.
