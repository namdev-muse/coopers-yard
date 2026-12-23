# The Cooper's Yard — devlog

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
