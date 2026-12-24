// The Cooper's Yard v1.0.0 — smoke tests for the pure sim:
// actions, named free denials, steam-once, pull, hoop verdicts,
// ranks, budget/rack losses, immutability.
import {
  VERSION, LEVELS, createState, applyAction, legalActions,
  hoopCheck, rankFor, effectiveBow,
} from '../physics.js';

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
}

check('version 1.0.0', VERSION === '1.0.0', VERSION);
check('twelve orders at M4', LEVELS.length === 12);
check('pars sawtooth 8/10/13/11/14/16/14/16/15/17/18/18',
  JSON.stringify(LEVELS.map((l) => l.par)) ===
    '[8,10,13,11,14,16,14,16,15,17,18,18]');
for (const level of LEVELS) {
  check(`order ${level.n} target six slots bow 1-3`,
    level.target.length === 6 && level.target.every((b) => b >= 1 && b <= 3));
  check(`order ${level.n} queue staves carry bow/width/grain`,
    level.queue.every((s) => s.bow >= 1 && s.bow <= 3 &&
      s.width >= 1 && s.width <= 3 && (s.grain === 'L' || s.grain === 'R')));
  check(`order ${level.n} hint teaches one thing`, level.hint.length > 20);
}

let s = createState(1);
check('fresh state: front stave, no moves, playing',
  s.front && s.front.bow === 3 && s.moves === 0 && s.status === 'playing');
check('legal actions include places/discard, not steam at bow 3',
  legalActions(s).some((a) => a.type === 'place') &&
  legalActions(s).some((a) => a.type === 'discard') &&
  !legalActions(s).some((a) => a.type === 'steam'));

// Named free denials.
let res = applyAction(s, { type: 'steam' });
check('steam at full bow denied by name, free',
  !res.ok && /full bow/.test(res.denial) && res.state.moves === 0, res.denial);
res = applyAction(s, { type: 'hoop' });
check('hoop early names empty slots, free',
  !res.ok && /still empty/.test(res.denial) && res.state.moves === 0, res.denial);
res = applyAction(s, { type: 'pull', slot: 0 });
check('pull empty slot denied by name, free',
  !res.ok && /empty/.test(res.denial) && res.state.moves === 0, res.denial);

// Discard the bow-3 junk, then place; occupied denial.
s = applyAction(s, { type: 'discard' }).state;
check('discard costs a move and advances the rack',
  s.moves === 1 && s.front.bow === 2);
const beforePlace = s;
s = applyAction(s, { type: 'place', slot: 0 }).state;
check('place fits the stave and costs a move',
  s.slots[0].bow === 2 && s.moves === 2 && s.front.bow === 1);
check('sim never mutates its input',
  beforePlace.slots[0] === null && beforePlace.moves === 1);
res = applyAction(s, { type: 'place', slot: 0 });
check('place into occupied slot denied by name, free',
  !res.ok && /already holds/.test(res.denial) && res.state.moves === 2, res.denial);

// Pull spends the stave.
s = applyAction(s, { type: 'pull', slot: 0 }).state;
check('pull empties the slot and costs a move',
  s.slots[0] === null && s.moves === 3);

// Steam once per stave.
let s2 = createState(2);
s2 = applyAction(s2, { type: 'steam' }).state;
check('steam swells bow 1 to 2 and costs a move',
  s2.front.bow === 2 && s2.front.steamed && s2.moves === 1);
res = applyAction(s2, { type: 'steam' });
check('second steaming denied by name, free',
  !res.ok && /already been steamed/.test(res.denial) && res.state.moves === 1, res.denial);

// Full order I solution at par -> rank S.
let s1 = createState(1);
const line1 = [
  { type: 'discard' },
  { type: 'place', slot: 0 }, { type: 'place', slot: 1 },
  { type: 'place', slot: 2 }, { type: 'place', slot: 3 },
  { type: 'place', slot: 4 }, { type: 'place', slot: 5 },
  { type: 'hoop' },
];
for (const a of line1) {
  res = applyAction(s1, a);
  if (!res.ok) break;
  s1 = res.state;
}
check('order I hoops in par 8, rank S',
  s1.status === 'won' && s1.moves === 8 && s1.rank === 'S',
  JSON.stringify({ status: s1.status, moves: s1.moves, rank: s1.rank }));
res = applyAction(s1, { type: 'discard' });
check('settled order refuses further actions', !res.ok && /settled/.test(res.denial));

// Hoop denial names mismatched slots.
let s3 = createState(1);
for (let i = 0; i < 6; i++) s3 = applyAction(s3, { type: 'place', slot: i }).state;
res = applyAction(s3, { type: 'hoop' });
check('hoop with wrong bows names the slots off the card',
  !res.ok && /off the card/.test(res.denial), res.denial);
check('hoopCheck reports mismatches', hoopCheck(s3).mismatched.length > 0);

// Rack-empty loss: discard everything on order I.
let s4 = createState(1);
while (s4.status === 'playing') s4 = applyAction(s4, { type: 'discard' }).state;
check('discarding the whole rack loses by rack',
  s4.status === 'lost' && s4.lostReason === 'rack', JSON.stringify(s4.lostReason));

// Budget loss: steam/discard dithering past the budget on order II.
let s5 = createState(2);
// Place/pull the same slot repeatedly to burn moves.
s5 = applyAction(s5, { type: 'place', slot: 0 }).state;
while (s5.status === 'playing' && s5.moves < 40) {
  s5 = s5.slots[0]
    ? applyAction(s5, { type: 'pull', slot: 0 }).state
    : applyAction(s5, { type: 'place', slot: 0 }).state;
  if (!s5.front && !s5.slots[0]) break;
}
check('burning moves past budget loses by budget or rack',
  s5.status === 'lost', JSON.stringify({ status: s5.status, moves: s5.moves }));

// Ranks.
check('rank S at par, A within par+3, B beyond',
  rankFor(LEVELS[0], 8) === 'S' && rankFor(LEVELS[0], 11) === 'A' &&
  rankFor(LEVELS[0], 12) === 'B');

// Depth rules are bound per order from VII (full ablation in bot.js).
check('order VII binds width only',
  JSON.stringify(LEVELS[6].rules) === '{"width":12}');
check('order VIII binds grain only',
  JSON.stringify(LEVELS[7].rules) === '{"grain":true}');
check('order IX binds hoop tension only',
  JSON.stringify(LEVELS[8].rules) === '{"hoopTension":true}');
check('orders X-XII bind all three',
  LEVELS.slice(9).every((l) => l.rules.width === 12 && l.rules.grain && l.rules.hoopTension));
check('orders I-VI unruled', LEVELS.slice(0, 6).every((l) => !l.rules));
// Hoop denial names the width sum on VII when bows match but sum is off.
{
  const probeW = createState(7);
  probeW.slots = LEVELS[6].target.map((bow) =>
    ({ bow, width: 3, grain: 'L', steamed: false }));
  probeW.front = null;
  const resW = applyAction(probeW, { type: 'hoop' });
  check('width denial names the sum, free',
    !resW.ok && /widths sum to 18, the ring wants 12/.test(resW.denial), resW.denial);
}
// Rule primitives behave.
const probe = createState(1);
probe.slots[0] = { bow: 3, width: 2, grain: 'L', steamed: false };
probe.slots[2] = { bow: 3, width: 2, grain: 'L', steamed: false };
check('effectiveBow squeezes only seam slots under tension',
  effectiveBow(probe, 0, { hoopTension: true }) === 2 &&
  effectiveBow(probe, 2, { hoopTension: true }) === 3 &&
  effectiveBow(probe, 0, {}) === 3);

console.log(`smoke: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
