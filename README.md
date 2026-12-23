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

## Orders (v0.3.0)

| Order | Name | Par | Budget | Teaches |
|---|---|---|---|---|
| I | The Rain Barrel | 8 | 13 | fit / discard |
| II | The Ale Cask | 10 | 15 | steam |
| III | The Master's Tun | 13 | 19 | pull / plan the queue |
| IV | The Perry Cask | 11 | 16 | steam now or wait |
| V | The Brandy Pipe | 14 | 19 | steam-heavy rack, spend discards |
| VI | The Cooper's Proof | 16 | 21 | plan the whole rack |
| VII | The Harvest Vat | 14 | 19 | width chalked, soon to bind |
| VIII | The Smuggler's Cask | 16 | 21 | grain chalked, soon to bind |
| IX | The Night Watch | 15 | 20 | hoop tension foreshadowed |
| X | The Admiral's Pipe | 17 | 22 | five threes, a rack of ones |
| XI | The Guild's Commission | 18 | 23 | the low bows hide late |
| XII | The Cooper's Crown | 18 | 23 | every kept stave takes the steam |

Pars are certified by a BFS solver over the exact sim; seeded random
bots clear 0.00% of orders, and one-strategy bots (always first empty
slot, never steam, never discard) fail. Even a greedy bot that fits
matches and steams when it helps cannot reach par on orders V–XII —
the rack has to be planned. As the orders run, the yard relights
through dusk and deep night to first light, and the
finished-barrel stack grows with every rank. Deeper work is coming:
deeper work binds **width** (stave widths must sum to the ring),
**grain** (same-grain neighbours leak) and **hoop tension** (the hoop
squeezes the seam bows) — width and grain are already chalked on every
stave.

## Tech

- Three.js 0.160.0 via jsdelivr importmap, no build step, static files.
- `physics.js` is a pure deterministic sim (no DOM, no randomness);
  `game.js` is scene, UI, Web Audio sound and input.
- Tests: `npm test` (smoke + bot + tail-check), `npm run render-check`
  (headless Chromium: menu, keyboard playthrough, size sweep,
  screenshots).

## License

MIT — see [LICENSE](LICENSE).
