# The Cooper's Yard

A 3D barrel-making puzzle. Six oak staves make a barrel: fit them to the
chalk order card, steam the bow where the oak falls short, mind what the
rack hands you next — then drive the hoop.

**Play:** https://namdev-muse.github.io/coopers-yard/

![The order board over the yard at golden hour](docs/screenshots/menu-1280x720.png)

## How to play

The order card shows the **bow** (belly curvature, 1–3) each of the six
slots on the former wants. Staves come off the rack one at a time; the
next few are chalked beside the former, so plan the queue.

- **Fit** — click a slot (or ←/→ to choose, Space to fit) to place the
  front stave.
- **Steam** (S) — swell the front stave one bow. Once per stave only.
- **Discard** (X) — send the front stave to the offcut pile.
- **Pull** (click a fitted stave, or ⌫) — take a stave back out. It is
  spent.
- **Hoop it** (Enter) — when all six bows match the card, drive the hoop
  to finish the order.

Every action costs a move. Rank (S/A/B) is graded against par, and each
order has a move budget. Refusals are named and free: an occupied slot,
a stave at full bow, a hoop driven early all tell you why. **R** restarts
free, **Q/E** turn the former, **P** pauses, **M** mutes.

![Order III, The Master's Tun, mid-build](docs/screenshots/order3-1280x720.png)

![Order XII, The Cooper's Crown, at first light](docs/screenshots/order12-1280x720.png)

## Orders (v1.0.0)

| Order | Name | Par | Budget | Teaches |
|---|---|---|---|---|
| I | The Rain Barrel | 8 | 13 | fit / discard |
| II | The Ale Cask | 10 | 15 | steam |
| III | The Master's Tun | 13 | 19 | pull / plan the queue |
| IV | The Perry Cask | 11 | 16 | steam now or wait |
| V | The Brandy Pipe | 14 | 19 | steam-heavy rack, spend discards |
| VI | The Cooper's Proof | 16 | 21 | plan the whole rack |
| VII | The Harvest Vat | 14 | 19 | **width binds**: widths sum to 12 |
| VIII | The Smuggler's Cask | 16 | 21 | **grain binds**: neighbours alternate |
| IX | The Night Watch | 15 | 20 | **hoop tension binds**: seam bows proud |
| X | The Admiral's Pipe | 17 | 22 | all three rules bind |
| XI | The Guild's Commission | 18 | 23 | all three; low bows hide late |
| XII | The Cooper's Crown | 18 | 23 | all three; the seam sits proud |

From Order VII the craft deepens, one rule at a time: **width** —
fitted stave widths must sum exactly to the ring (12); **grain** —
neighbouring staves must run opposite ways (↙ beside ↘) or the
barrel leaks; **hoop tension** — driving the hoop squeezes the two
seam slots, so they must be fitted one bow proud of the card. From
Order X all three bind together, and they interact: width decides
which staves can coexist, grain decides their order around the
ring, tension fights the card at the seam. The chips on the order
card chalk the live width sum, grain leaks and seam state as you
fit, and every hoop refusal names the rule that broke.

Pars are certified by a solver over the exact sim that tracks
width/grain identity; seeded random bots clear 0.00% of orders,
one-strategy bots (always first empty slot, never steam, never
discard) fail, and a greedy bot that fits bow matches but ignores
width/grain identity cannot reach par on orders V–XII. Solving
VII–XII with the depth rules stripped is strictly cheaper
(bow-only pars 11/14/12/14/13/13 against 14/16/15/17/18/18) —
the rules cost real moves. As the orders run, the yard relights
through dusk and deep night to first light, and the
finished-barrel stack grows with every rank.

## Tech

- Three.js 0.160.0 via jsdelivr importmap, no build step, static files.
- `physics.js` is a pure deterministic sim (no DOM, no randomness);
  `game.js` is scene, UI, Web Audio sound and input.
- Tests: `npm test` (smoke + bot + tail-check), `npm run render-check`
  (headless Chromium: menu, keyboard playthrough, hoop motion
  sequence, fail state, fps/draw-call evidence, size sweep,
  screenshots).
- v1.0.0 is the release build (PEAK scorecard 2.7, no category
  below 2; final live Order XII playthrough at par, Rank S).
- v0.5.0 is the presentation pass: chalk-guide ghost staves, a
  brick steam box with a living firebox, dressed shed (lit window,
  shelf jugs, hanging hoops, ladder, hills and tree line), bench
  tools, dust motes, shock-ring/marker-pop feedback, a ring
  diagram with a chalk hoop and seam diamond, and win/lost boards
  that dock right so the hooped barrel stays in frame.

## License

MIT — see [LICENSE](LICENSE).
