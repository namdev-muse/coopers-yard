// The Cooper's Yard v0.5.0 — bot harness: BFS solver certifies
// par for every order, the solver path replays through the real
// sim, seeded random bots and one-strategy bots must fail, and
// the depth rules (width / grain / hoop tension, unsealed at M4)
// are ablation-tested: ignoring them must cost moves.
import {
  LEVELS, createState, applyAction, legalActions, hoopCheck,
} from '../physics.js';

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
}

// Solver over (queue position, filled mask, fitted width sum,
// fitted grain bits, front steamed). Width/grain identity is
// tracked, not just bow projection. Exact for par: optimal play
// never pulls (place+pull = discard plus a wasted move, stave
// spent either way) and never fits a bow the slot does not need
// (it would have to be pulled before the hoop), so placements in
// an optimal line always match the needed fitted bow — card bow,
// plus one proud at the seam under hoop tension. The winning
// path is replayed through applyAction against the full sim.
function neededBow(level, i, rules) {
  return level.target[i] +
    (rules.hoopTension && (i === 0 || i === 5) ? 1 : 0);
}
function solve(level, ignoreRules = false) {
  const rules = ignoreRules ? {} : (level.rules || {});
  const need = level.target.map((_, i) => neededBow(level, i, rules));
  const start = { qi: 0, mask: 0, wsum: 0, grain: 0, steamed: false,
    moves: 0, parent: null, action: null };
  const key = (s) => [s.qi, s.mask, s.wsum, s.grain, s.steamed ? 1 : 0].join(',');
  const seen = new Set([key(start)]);
  let frontier = [start];
  const pathOf = (s) => {
    const p = [];
    for (let x = s; x && x.action; x = x.parent) p.unshift(x.action);
    return p;
  };
  while (frontier.length) {
    const next = [];
    for (const s of frontier) {
      if (s.mask === 63 && (!rules.width || s.wsum === rules.width)) {
        let ok = true;
        if (rules.grain) {
          for (let i = 0; i < 6; i++) {
            if (((s.grain >> i) & 1) === ((s.grain >> ((i + 1) % 6)) & 1)) ok = false;
          }
        }
        if (ok) return { par: s.moves + 1, path: [...pathOf(s), { type: 'hoop' }] };
      }
      if (s.qi >= level.queue.length) continue;
      const q = level.queue[s.qi];
      const frontBow = q.bow + (s.steamed ? 1 : 0);
      const acts = [];
      for (let i = 0; i < 6; i++) {
        if ((s.mask >> i) & 1 || frontBow !== need[i]) continue;
        if (rules.grain) {
          const g = q.grain === 'R' ? 1 : 0;
          const L = (i + 5) % 6, R = (i + 1) % 6;
          if (((s.mask >> L) & 1) && ((s.grain >> L) & 1) === g) continue;
          if (((s.mask >> R) & 1) && ((s.grain >> R) & 1) === g) continue;
        }
        if (rules.width) {
          const sum = s.wsum + q.width;
          const filled = s.mask.toString(2).split('1').length - 1;
          const rem = 6 - filled - 1;
          if (sum + rem > rules.width || sum + rem * 3 < rules.width) continue;
        }
        acts.push([{ type: 'place', slot: i }, {
          qi: s.qi + 1, mask: s.mask | (1 << i), wsum: s.wsum + q.width,
          grain: q.grain === 'R' ? s.grain | (1 << i) : s.grain & ~(1 << i),
          steamed: false,
        }]);
      }
      acts.push([{ type: 'discard' }, {
        qi: s.qi + 1, mask: s.mask, wsum: s.wsum, grain: s.grain, steamed: false,
      }]);
      if (!s.steamed && frontBow < 3 &&
          need.some((nb, i) => !((s.mask >> i) & 1) && nb === frontBow + 1)) {
        acts.push([{ type: 'steam' }, {
          qi: s.qi, mask: s.mask, wsum: s.wsum, grain: s.grain, steamed: true,
        }]);
      }
      for (const [action, ns] of acts) {
        ns.moves = s.moves + 1;
        ns.parent = s;
        ns.action = action;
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
  state.slots.findIndex((s, i) => !s &&
    neededBow(level, i, level.rules || {}) === bow);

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

// --- Depth rules bind (ablation, M4) ---
// Solving VII-XII with the rules stripped must be strictly
// cheaper: the rules cost real moves, they are not decoration.
// The greedy bot above already ignores width/grain identity and
// cannot reach par on VII-XII.
for (const level of LEVELS.slice(6)) {
  const stripped = solve(level, true);
  check(`order ${level.n} rules bind: bow-only par ${stripped && stripped.par} < par ${level.par}`,
    !!stripped && stripped.par < level.par,
    stripped && String(stripped.par));
}
// Rule placement per order: VII width, VIII grain, IX tension,
// X-XII all three; I-VI unruled.
{
  const shape = LEVELS.map((l) => {
    const r = l.rules || {};
    return [r.width ? 'W' : '-', r.grain ? 'G' : '-', r.hoopTension ? 'T' : '-'].join('');
  }).join(' ');
  check('rule shapes I-XII', shape ===
    '--- --- --- --- --- --- W-- -G- --T WGT WGT WGT', shape);
}

// --- Depth-rule primitives (ablation) ---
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
