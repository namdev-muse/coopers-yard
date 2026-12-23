// The Cooper's Yard v0.3.0 — bot harness: BFS solver certifies
// par for every order, the solver path replays through the real
// sim, seeded random bots and one-strategy bots must fail, and
// the sealed depth rules (width / grain / hoop tension) are
// ablation-tested so they provably bind when M4 unseals them.
import {
  LEVELS, createState, applyAction, legalActions, hoopCheck,
} from '../physics.js';

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
}

// BFS over the projected state (queue position, front bow/steam,
// slot bows). Width/grain do not bind on M1 orders, so the
// projection is exact; the winning path is then replayed through
// applyAction to prove it against the full sim.
function solve(level) {
  const start = {
    qi: 0, front: level.queue[0].bow, steamed: false,
    slots: [0, 0, 0, 0, 0, 0], moves: 0, path: [],
  };
  const key = (s) => [s.qi, s.front, s.steamed ? 1 : 0, ...s.slots].join(',');
  const seen = new Set([key(start)]);
  let frontier = [start];
  while (frontier.length) {
    const next = [];
    for (const s of frontier) {
      if (s.slots.every((v, i) => v === level.target[i])) {
        return { par: s.moves + 1, path: [...s.path, { type: 'hoop' }] };
      }
      const acts = [];
      if (s.qi < level.queue.length) {
        const advance = (slots) => ({
          qi: s.qi + 1,
          front: s.qi + 1 < level.queue.length ? level.queue[s.qi + 1].bow : 0,
          steamed: false, slots,
        });
        for (let i = 0; i < 6; i++) {
          if (!s.slots[i]) {
            acts.push([{ type: 'place', slot: i },
              advance(s.slots.map((v, j) => (j === i ? s.front : v)))]);
          }
        }
        acts.push([{ type: 'discard' }, advance(s.slots)]);
        if (!s.steamed && s.front < 3) {
          acts.push([{ type: 'steam' },
            { qi: s.qi, front: s.front + 1, steamed: true, slots: s.slots }]);
        }
      }
      for (let i = 0; i < 6; i++) {
        if (s.slots[i]) {
          acts.push([{ type: 'pull', slot: i },
            { qi: s.qi, front: s.front, steamed: s.steamed,
              slots: s.slots.map((v, j) => (j === i ? 0 : v)) }]);
        }
      }
      for (const [action, ns] of acts) {
        ns.moves = s.moves + 1;
        ns.path = [...s.path, action];
        if (ns.moves > level.budget) continue;
        const k = key(ns);
        if (!seen.has(k)) { seen.add(k); next.push(ns); }
      }
    }
    frontier = next;
  }
  return null;
}

function replay(level, path) {
  let state = createState(level.n);
  for (const action of path) {
    const res = applyAction(state, action);
    if (!res.ok) return { ok: false, state, denial: res.denial };
    state = res.state;
  }
  return { ok: state.status === 'won', state };
}

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

function randomClearPct(level, trials = 4000) {
  const rand = rng(20261223 + level.n * 7919);
  let wins = 0;
  for (let t = 0; t < trials; t++) {
    let state = createState(level.n);
    while (state.status === 'playing') {
      const acts = legalActions(state);
      if (!acts.length) break;
      state = applyAction(state, acts[Math.floor(rand() * acts.length)]).state;
    }
    if (state.status === 'won') wins++;
  }
  return (100 * wins) / trials;
}

// One-strategy bots. Each is greedy-sensible except for the one
// thing it refuses to do; the refusal must sink it.
function runBot(level, choose) {
  let state = createState(level.n);
  let guard = 0;
  while (state.status === 'playing' && guard++ < 200) {
    const action = choose(state, level);
    if (!action) break;
    const res = applyAction(state, action);
    if (!res.ok) break;
    state = res.state;
  }
  return state;
}

const matchingSlot = (state, level, bow) =>
  state.slots.findIndex((s, i) => !s && level.target[i] === bow);

const bots = {
  // Always fits the front stave into the first empty slot.
  firstEmpty(state, level) {
    if (hoopCheck(state).ok) return { type: 'hoop' };
    const slot = state.slots.findIndex((s) => !s);
    if (state.front && slot >= 0) return { type: 'place', slot };
    return null;
  },
  // Greedy matching + discard/pull, but never steams.
  neverSteam(state, level) {
    if (hoopCheck(state).ok) return { type: 'hoop' };
    if (!state.front) return null;
    const slot = matchingSlot(state, level, state.front.bow);
    if (slot >= 0) return { type: 'place', slot };
    return { type: 'discard' };
  },
  // Fits every stave it is handed (steaming when that helps);
  // never discards and never pulls.
  neverDiscard(state, level) {
    if (hoopCheck(state).ok) return { type: 'hoop' };
    if (!state.front) return null;
    const slot = matchingSlot(state, level, state.front.bow);
    if (slot >= 0) return { type: 'place', slot };
    if (!state.front.steamed && state.front.bow < 3 &&
        matchingSlot(state, level, state.front.bow + 1) >= 0) {
      return { type: 'steam' };
    }
    const empty = state.slots.findIndex((s) => !s);
    if (empty >= 0) return { type: 'place', slot: empty };
    return null;
  },
  // Does nothing at all.
  noInput() { return null; },
};

const report = [];
for (const level of LEVELS) {
  const sol = solve(level);
  check(`order ${level.n} solver finds a line`, !!sol);
  if (sol) {
    check(`order ${level.n} solver par ${sol.par} == card par ${level.par}`,
      sol.par === level.par, `solver ${sol.par} card ${level.par}`);
    const rep = replay(level, sol.path);
    check(`order ${level.n} solver path replays to a win in par`,
      rep.ok && rep.state.moves === level.par && rep.state.rank === 'S',
      JSON.stringify({ status: rep.state.status, moves: rep.state.moves }));
  }
  check(`order ${level.n} budget ${level.budget} leaves room over par`,
    level.budget >= level.par + 4);
  const pct = randomClearPct(level);
  report.push({ n: level.n, par: level.par, budget: level.budget, randomBotClearPct: pct });
  check(`order ${level.n} random bot clears <1% (${pct.toFixed(2)}%)`, pct < 1);
  for (const [name, choose] of Object.entries(bots)) {
    const end = runBot(level, choose);
    // Order I teaches place/discard and needs no steam, so the
    // never-steam bot legitimately clears it; it must fail every
    // order where steam is load-bearing (II onward).
    if (name === 'neverSteam' && level.n === 1) {
      check('order 1 neverSteam bot clears (steam not taught yet)',
        end.status === 'won', end.status);
    } else {
      check(`order ${level.n} ${name} bot fails`, end.status !== 'won', end.status);
    }
  }
}
console.log('  orders: ' + report.map((r) =>
  `#${r.n} par ${r.par} budget ${r.budget} random ${r.randomBotClearPct.toFixed(2)}%`).join(' · '));

// Greedy-but-sensible bot: fit a match, else steam if the swelled
// bow matches, else discard. It must not reach par on the late
// orders — planning the rack has to beat greedy hands (M2 depth).
function greedySteam(state, level) {
  if (hoopCheck(state).ok) return { type: 'hoop' };
  if (!state.front) return null;
  const slot = matchingSlot(state, level, state.front.bow);
  if (slot >= 0) return { type: 'place', slot };
  if (!state.front.steamed && state.front.bow < 3 &&
      matchingSlot(state, level, state.front.bow + 1) >= 0) {
    return { type: 'steam' };
  }
  return { type: 'discard' };
}
for (const level of LEVELS) {
  const end = runBot(level, greedySteam);
  console.log(`  greedySteam order ${level.n}: ${end.status} in ${end.moves} (par ${level.par})`);
  if (level.n >= 5) {
    check(`order ${level.n} greedySteam cannot reach par`,
      end.status !== 'won' || end.moves > level.par,
      `${end.status} ${end.moves} vs par ${level.par}`);
  }
}

// --- Sealed depth rules bind (ablation) ---
// Build a barrel that matches order I's card exactly, then show
// each rule, switched on alone, refuses it for its own reason —
// and that fitting for the rule makes it hold again.
function fittedState(level, staves) {
  const state = createState(level.n);
  state.slots = staves.map((s) => ({ ...s, steamed: false }));
  state.front = null;
  state.queueIdx = level.queue.length;
  return state;
}
{
  const level = LEVELS[0]; // target 2 1 2 1 2 1
  const plain = fittedState(level, level.target.map((bow) =>
    ({ bow, width: 2, grain: 'L' })));
  check('ablation: card-matched barrel hoops with no rules on',
    hoopCheck(plain, {}).ok);
  // Width: six width-2 staves sum to 12; a ring wanting 11 refuses.
  const widthVerdict = hoopCheck(plain, { width: 11 });
  check('ablation: width rule refuses a wrong sum',
    !widthVerdict.ok && !widthVerdict.widthOk && widthVerdict.widthSum === 12);
  check('ablation: width rule accepts the exact sum',
    hoopCheck(plain, { width: 12 }).ok);
  // Grain: all-L neighbours leak at every seam.
  const grainVerdict = hoopCheck(plain, { grain: true });
  check('ablation: grain rule refuses same-grain neighbours',
    !grainVerdict.ok && grainVerdict.grainLeaks.length === 6,
    JSON.stringify(grainVerdict.grainLeaks));
  const alternating = fittedState(level, level.target.map((bow, i) =>
    ({ bow, width: 2, grain: i % 2 ? 'R' : 'L' })));
  check('ablation: grain rule accepts alternating grain',
    hoopCheck(alternating, { grain: true }).ok);
  // Hoop tension: seam slots 1 and 6 squeeze one bow, so a
  // card-exact barrel comes up short at both ends...
  const tensionVerdict = hoopCheck(alternating, { hoopTension: true });
  check('ablation: hoop tension refuses card-exact seam bows',
    !tensionVerdict.ok &&
    JSON.stringify(tensionVerdict.mismatched) === JSON.stringify([0, 5]),
    JSON.stringify(tensionVerdict.mismatched));
  // ...and fitting the seam slots one bow proud holds.
  const proud = fittedState(level, level.target.map((bow, i) =>
    ({ bow: (i === 0 || i === 5) ? bow + 1 : bow, width: 2,
       grain: i % 2 ? 'R' : 'L' })));
  check('ablation: hoop tension accepts seam bows fitted proud',
    hoopCheck(proud, { hoopTension: true }).ok);
  check('ablation: proud seam bows fail without the tension rule',
    !hoopCheck(proud, {}).ok);
}

console.log(`bot: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
