// The Cooper's Yard v1.0.0 — pure deterministic sim.
// No DOM, no randomness: stave fitting, steam, hoop verdicts and
// ranks live here; the browser only animates them.
export const VERSION = '1.0.0';

// A barrel former has six stave slots in a ring. The order card
// shows the target bow (belly curvature 1-3) for each slot.
// Staves arrive one at a time at the front of the rack queue.
// Place the front stave into an empty slot, discard it to the
// offcut pile, steam it (+1 bow, once per stave), or pull a
// placed stave back out. Every action costs one move. When all
// six slots match the card, drive the hoop to finish.
//
// Depth systems unsealed at M4: width taught on VII, grain on
// VIII, hoop tension on IX, all three combined on X-XII. Each
// order carries its own rules; stave data carries width+grain:
//   width — placed widths must sum exactly to the ring
//           circumference (level.rules.width).
//   grain — neighbouring staves with the same grain direction
//           leak (level.rules.grain).
//   hoop tension — driving the hoop squeezes the two seam-end
//           slots (1 and 6): their effective bow drops by one,
//           so they must be fitted one bow proud of the card
//           (level.rules.hoopTension).
// The card shows the commissioned silhouette (the goal), never
// the move sequence. Par is a count, certified by the BFS solver
// in tests/bot.js.

const S = (bow, width, grain) => ({ bow, width, grain });

export const LEVELS = [
  {
    n: 1, name: 'The Rain Barrel', yard: 'The Open Yard',
    target: [2, 1, 2, 1, 2, 1],
    queue: [
      S(3, 2, 'L'), S(2, 2, 'R'), S(1, 2, 'L'), S(2, 3, 'R'),
      S(1, 2, 'R'), S(2, 2, 'L'), S(1, 1, 'L'),
    ],
    par: 8, budget: 13,
    hint: 'Click a slot (or ←/→ + Space) to fit the front stave. X discards a stave that fits nowhere.',
    sky: [0x3d5a73, 0xf2b879], fog: 0xd9a877, sun: 0xffc98a, ground: 0x8a6b4a,
    sunAt: [9, 10], lamp: 12,
  },
  {
    n: 2, name: 'The Ale Cask', yard: 'By the Steam Box',
    target: [3, 2, 3, 1, 2, 1],
    queue: [
      S(1, 2, 'R'), S(2, 2, 'L'), S(1, 3, 'L'), S(2, 2, 'R'),
      S(2, 1, 'L'), S(1, 2, 'R'), S(2, 2, 'R'),
    ],
    par: 10, budget: 15,
    hint: 'Steam (S) swells the front stave one bow, once only. Some bows only arrive by steam.',
    sky: [0x46586e, 0xf7c489], fog: 0xe0ae7c, sun: 0xffd09a, ground: 0x90704c,
    sunAt: [8.5, 9], lamp: 13,
  },
  {
    n: 3, name: "The Master's Tun", yard: 'Under the Shed Roof',
    target: [3, 1, 3, 2, 3, 1],
    queue: [
      S(1, 2, 'L'), S(1, 1, 'R'), S(1, 3, 'L'), S(2, 2, 'R'),
      S(1, 2, 'R'), S(2, 3, 'L'), S(1, 2, 'L'), S(2, 2, 'R'),
      S(2, 1, 'L'), S(2, 2, 'L'),
    ],
    par: 13, budget: 19,
    hint: 'A wrong stave can be pulled out again (click it, or ⌫) — but the rack is short. Plan the queue.',
    sky: [0x37475e, 0xeaa06a], fog: 0xc98f66, sun: 0xffbe78, ground: 0x7d6042,
    sunAt: [8, 8], lamp: 14,
  },
  {
    n: 4, name: 'The Perry Cask', yard: 'By the Lantern Post',
    target: [3, 3, 2, 2, 1, 3],
    queue: [
      S(2, 2, 'L'), S(2, 1, 'R'), S(2, 3, 'L'), S(1, 2, 'R'),
      S(1, 1, 'L'), S(2, 2, 'R'), S(2, 3, 'R'),
    ],
    par: 11, budget: 16,
    hint: 'Steam or wait? A steamed stave cannot be steamed again — count the threes still owed.',
    sky: [0x3a4f68, 0xf0a868], fog: 0xd69a6b, sun: 0xffb877, ground: 0x84644a,
    sunAt: [7, 7], lamp: 16,
  },
  {
    n: 5, name: 'The Brandy Pipe', yard: 'In the Last Light',
    target: [3, 3, 3, 3, 2, 1],
    queue: [
      S(1, 2, 'R'), S(2, 3, 'L'), S(1, 1, 'R'), S(1, 2, 'L'),
      S(2, 2, 'R'), S(1, 3, 'L'), S(2, 1, 'R'), S(2, 2, 'L'),
      S(1, 2, 'R'), S(2, 1, 'L'),
    ],
    par: 14, budget: 19,
    hint: 'The rack runs thin and hot: nearly every stave wants the steam box. Spend discards like coin.',
    sky: [0x2f4258, 0xe88a52], fog: 0xc4835c, sun: 0xffa05e, ground: 0x77573f,
    sunAt: [5, 4.5], lamp: 22,
  },
  {
    n: 6, name: "The Cooper's Proof", yard: 'Under the First Stars',
    target: [1, 3, 3, 2, 3, 3],
    queue: [
      S(2, 2, 'L'), S(1, 1, 'R'), S(1, 3, 'L'), S(2, 2, 'R'),
      S(1, 2, 'L'), S(1, 1, 'R'), S(2, 3, 'L'), S(1, 2, 'R'),
      S(1, 1, 'L'), S(2, 2, 'R'), S(1, 3, 'L'), S(2, 1, 'R'),
    ],
    par: 16, budget: 21,
    hint: 'The last-light order. Plan the whole rack before the first fit — greedy hands run dry.',
    sky: [0x24344c, 0xd97a4e], fog: 0xa87458, sun: 0xff9450, ground: 0x6b4e38,
    sunAt: [3, 3], lamp: 30,
  },
  {
    n: 7, name: 'The Harvest Vat', yard: 'By Lantern Light',
    target: [3, 2, 3, 1, 2, 3],
    queue: [
      S(1, 2, 'L'), S(1, 2, 'R'), S(2, 3, 'L'), S(3, 3, 'R'),
      S(1, 2, 'L'), S(2, 2, 'R'), S(2, 2, 'L'), S(1, 2, 'R'),
      S(1, 1, 'L'),
    ],
    par: 14, budget: 19, rules: { width: 12 },
    hint: 'Width binds now: fitted widths must sum to the ring, 12. A wide stave that fits the bow can still break the sum.',
    sky: [0x1f2f47, 0xc96a42], fog: 0x8f6248, sun: 0xff8a48, ground: 0x644832,
    sunAt: [2.5, 2.5], lamp: 34, sunI: 1.5, hemiI: 0.72,
  },
  {
    n: 8, name: "The Smuggler's Cask", yard: 'In the Deep Dusk',
    target: [1, 2, 3, 3, 3, 3],
    queue: [
      S(1, 2, 'L'), S(1, 1, 'L'), S(1, 3, 'R'), S(2, 2, 'L'),
      S(1, 1, 'L'), S(2, 2, 'R'), S(2, 3, 'R'), S(2, 1, 'R'),
      S(2, 2, 'R'), S(2, 3, 'R'), S(2, 2, 'L'),
    ],
    par: 16, budget: 21, rules: { grain: true },
    hint: 'Grain binds now: neighbours must run opposite ways, ↙ beside ↘, or the barrel leaks at the seam.',
    sky: [0x182740, 0xb85a3c], fog: 0x7d5540, sun: 0xff7f40, ground: 0x5c4230,
    sunAt: [2, 2], lamp: 38, sunI: 1.25, hemiI: 0.66,
  },
  {
    n: 9, name: 'The Night Watch', yard: 'By the Steam Box Fire',
    target: [2, 2, 3, 2, 3, 1],
    queue: [
      S(2, 2, 'L'), S(1, 1, 'R'), S(1, 3, 'L'), S(1, 2, 'R'),
      S(2, 1, 'L'), S(1, 2, 'R'), S(1, 3, 'L'), S(2, 1, 'R'),
      S(1, 2, 'L'),
    ],
    par: 15, budget: 20, rules: { hoopTension: true },
    hint: 'Hoop tension binds now: the hoop squeezes seam slots one and six, so fit them one bow proud of the card.',
    sky: [0x12203a, 0x9a5638], fog: 0x6e4c3a, sun: 0xff7438, ground: 0x54402e,
    sunAt: [1.5, 1.8], lamp: 42, sunI: 1.05, hemiI: 0.6,
  },
  {
    n: 10, name: "The Admiral's Pipe", yard: 'Under the Moon',
    target: [1, 2, 3, 3, 3, 2],
    queue: [
      S(2, 2, 'R'), S(2, 3, 'L'), S(2, 3, 'L'), S(2, 2, 'R'),
      S(2, 2, 'R'), S(3, 3, 'R'), S(2, 2, 'R'), S(2, 2, 'L'),
      S(2, 2, 'L'), S(2, 3, 'L'), S(1, 1, 'R'),
    ],
    par: 17, budget: 22, rules: { width: 12, grain: true, hoopTension: true },
    hint: 'All three bind: widths sum to 12, grain alternates, seam bows sit proud. Plan the whole rack before fitting.',
    sky: [0x101e36, 0x8a5a44], fog: 0x655040, sun: 0xbdd0e8, ground: 0x4e3c2c,
    sunAt: [-4, 7], lamp: 44, sunI: 0.85, hemiI: 0.58,
  },
  {
    n: 11, name: "The Guild's Commission", yard: 'In the Coldest Hour',
    target: [1, 3, 1, 3, 2, 2],
    queue: [
      S(1, 1, 'R'), S(2, 2, 'R'), S(1, 2, 'L'), S(1, 3, 'L'),
      S(1, 2, 'L'), S(1, 1, 'R'), S(1, 3, 'R'), S(2, 2, 'R'),
      S(1, 2, 'R'), S(2, 3, 'R'), S(2, 2, 'R'), S(1, 1, 'L'),
    ],
    par: 18, budget: 23, rules: { width: 12, grain: true, hoopTension: true },
    hint: 'The guild counts every move, and all three rules bind. The low bows hide late — do not spend them early.',
    sky: [0x0e1a30, 0x7a5240], fog: 0x5c4638, sun: 0xaec6e2, ground: 0x483826,
    sunAt: [-5, 8], lamp: 46, sunI: 0.75, hemiI: 0.55,
  },
  {
    n: 12, name: "The Cooper's Crown", yard: 'At First Light',
    target: [1, 3, 3, 3, 2, 1],
    queue: [
      S(2, 2, 'R'), S(2, 3, 'L'), S(1, 1, 'R'), S(2, 2, 'R'),
      S(2, 3, 'L'), S(2, 2, 'R'), S(2, 2, 'R'), S(2, 2, 'R'),
      S(3, 3, 'R'), S(1, 2, 'L'), S(1, 2, 'L'),
    ],
    par: 18, budget: 23, rules: { width: 12, grain: true, hoopTension: true },
    hint: 'The Crown: width, grain and tension together, and the seam bows must sit proud. Every stave is a decision.',
    sky: [0x2c4258, 0xe89a5e], fog: 0xa87a58, sun: 0xffb877, ground: 0x6e5138,
    sunAt: [-6, 4], lamp: 16, sunI: 1.7, hemiI: 0.78,
  },
];

export const SLOT_NAMES = ['one', 'two', 'three', 'four', 'five', 'six'];

export function levelByN(n) {
  return LEVELS.find((l) => l.n === n) || LEVELS[0];
}

function cloneStave(s) {
  return s ? { bow: s.bow, width: s.width, grain: s.grain, steamed: !!s.steamed } : null;
}

export function createState(levelN) {
  const level = levelByN(levelN);
  return {
    level: level.n,
    slots: [null, null, null, null, null, null],
    queueIdx: 0,
    front: level.queue.length ? cloneStave(level.queue[0]) : null,
    moves: 0,
    status: 'playing', // playing | won | lost
    lostReason: null,
    rank: null,
  };
}

function cloneState(state) {
  return {
    level: state.level,
    slots: state.slots.map(cloneStave),
    queueIdx: state.queueIdx,
    front: cloneStave(state.front),
    moves: state.moves,
    status: state.status,
    lostReason: state.lostReason,
    rank: state.rank,
  };
}

// Effective bow of a placed stave once the hoop is driven. Only
// the seam-end slots (0 and 5) squeeze, and only under the hoop
// tension rule.
export function effectiveBow(state, slot, rules) {
  const stave = state.slots[slot];
  if (!stave) return 0;
  if (rules && rules.hoopTension && (slot === 0 || slot === 5)) {
    return stave.bow - 1;
  }
  return stave.bow;
}

// Full hoop verdict. Pure read: names every reason the barrel
// would not hold, so denials can be specific and free.
export function hoopCheck(state, rulesOverride) {
  const level = levelByN(state.level);
  const rules = rulesOverride !== undefined ? rulesOverride : (level.rules || {});
  const empty = [];
  const mismatched = [];
  for (let i = 0; i < 6; i++) {
    if (!state.slots[i]) empty.push(i);
    else if (effectiveBow(state, i, rules) !== level.target[i]) mismatched.push(i);
  }
  let widthSum = 0;
  for (const s of state.slots) if (s) widthSum += s.width;
  const widthOk = !rules.width || widthSum === rules.width;
  const grainLeaks = [];
  if (rules.grain) {
    for (let i = 0; i < 6; i++) {
      const a = state.slots[i];
      const b = state.slots[(i + 1) % 6];
      if (a && b && a.grain === b.grain) grainLeaks.push([i, (i + 1) % 6]);
    }
  }
  const ok = empty.length === 0 && mismatched.length === 0 &&
    widthOk && grainLeaks.length === 0;
  return { ok, empty, mismatched, widthSum, widthOk, grainLeaks, rules };
}

export function rankFor(level, moves) {
  if (moves <= level.par) return 'S';
  if (moves <= level.par + 3) return 'A';
  return 'B';
}

function advanceQueue(state) {
  const level = levelByN(state.level);
  state.queueIdx += 1;
  state.front = state.queueIdx < level.queue.length
    ? cloneStave(level.queue[state.queueIdx]) : null;
}

// After a paid action, decide whether the order is lost: over
// budget, or the rack is empty and the barrel cannot be hooped
// (pulling a stave out cannot help with nothing to replace it).
function settle(state) {
  const level = levelByN(state.level);
  if (state.status !== 'playing') return state;
  if (state.moves > level.budget) {
    state.status = 'lost';
    state.lostReason = 'budget';
    return state;
  }
  if (!state.front && !hoopCheck(state).ok) {
    state.status = 'lost';
    state.lostReason = 'rack';
  }
  return state;
}

const deny = (state, denial) => ({ ok: false, state, denial });

// Apply one action. Returns { ok, state, denial?, event? }.
// Denials are named and free: the returned state is the input
// state, untouched, and no move is spent. Successful actions
// return a fresh state (the sim never mutates its input).
export function applyAction(input, action) {
  const level = levelByN(input.level);
  if (input.status !== 'playing') {
    return deny(input, 'The order is settled. Start it again with R.');
  }
  const state = cloneState(input);
  switch (action.type) {
    case 'place': {
      const slot = action.slot;
      if (!state.front) return deny(input, 'The rack is empty — no stave to fit.');
      if (slot < 0 || slot > 5) return deny(input, 'There is no such slot on the former.');
      if (state.slots[slot]) {
        return deny(input, `Slot ${SLOT_NAMES[slot]} already holds a stave. Pull it first if it is wrong.`);
      }
      const stave = state.front;
      state.slots[slot] = stave;
      advanceQueue(state);
      state.moves += 1;
      return { ok: true, state: settle(state), event: { type: 'place', slot, stave } };
    }
    case 'discard': {
      if (!state.front) return deny(input, 'The rack is empty — nothing to discard.');
      const stave = state.front;
      advanceQueue(state);
      state.moves += 1;
      return { ok: true, state: settle(state), event: { type: 'discard', stave } };
    }
    case 'steam': {
      if (!state.front) return deny(input, 'The rack is empty — nothing to steam.');
      if (state.front.steamed) {
        return deny(input, 'That stave has already been steamed; a second steaming splits it.');
      }
      if (state.front.bow >= 3) {
        return deny(input, 'That stave is already at full bow — steam cannot swell it further.');
      }
      state.front = { ...state.front, bow: state.front.bow + 1, steamed: true };
      state.moves += 1;
      return { ok: true, state: settle(state), event: { type: 'steam', stave: state.front } };
    }
    case 'pull': {
      const slot = action.slot;
      if (slot < 0 || slot > 5 || !state.slots[slot]) {
        return deny(input, `Slot ${SLOT_NAMES[slot] || '?'} is empty — nothing to pull.`);
      }
      const stave = state.slots[slot];
      state.slots[slot] = null;
      state.moves += 1;
      return { ok: true, state: settle(state), event: { type: 'pull', slot, stave } };
    }
    case 'hoop': {
      const verdict = hoopCheck(state);
      if (!verdict.ok) {
        const parts = [];
        if (verdict.empty.length) {
          parts.push(`slot${verdict.empty.length > 1 ? 's' : ''} ` +
            verdict.empty.map((i) => SLOT_NAMES[i]).join(', ') + ' still empty');
        }
        if (verdict.mismatched.length) {
          parts.push(`slot${verdict.mismatched.length > 1 ? 's' : ''} ` +
            verdict.mismatched.map((i) => SLOT_NAMES[i]).join(', ') +
            ' off the card\'s bow');
        }
        if (!verdict.widthOk) {
          parts.push(`stave widths sum to ${verdict.widthSum}, the ring wants ${verdict.rules.width}`);
        }
        if (verdict.grainLeaks.length) {
          parts.push('grain runs the same way at ' +
            verdict.grainLeaks.map(([a, b]) => `${SLOT_NAMES[a]}–${SLOT_NAMES[b]}`).join(', ') +
            ' — it would leak');
        }
        return deny(input, `The hoop will not hold: ${parts.join('; ')}.`);
      }
      state.moves += 1;
      if (state.moves > level.budget) {
        state.status = 'lost';
        state.lostReason = 'budget';
        return { ok: true, state, event: { type: 'hoop-late' } };
      }
      state.status = 'won';
      state.rank = rankFor(level, state.moves);
      return { ok: true, state, event: { type: 'hoop', rank: state.rank } };
    }
    default:
      return deny(input, 'The cooper shakes his head at that.');
  }
}

// Every action the player could meaningfully take right now.
// Denied actions are excluded; the hoop appears only when it
// would hold (the UI still offers it, to teach via denial).
export function legalActions(state) {
  if (state.status !== 'playing') return [];
  const acts = [];
  if (state.front) {
    for (let i = 0; i < 6; i++) {
      if (!state.slots[i]) acts.push({ type: 'place', slot: i });
    }
    acts.push({ type: 'discard' });
    if (!state.front.steamed && state.front.bow < 3) acts.push({ type: 'steam' });
  }
  for (let i = 0; i < 6; i++) {
    if (state.slots[i]) acts.push({ type: 'pull', slot: i });
  }
  if (hoopCheck(state).ok) acts.push({ type: 'hoop' });
  return acts;
}
