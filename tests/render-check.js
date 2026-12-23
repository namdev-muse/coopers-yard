// The Cooper's Yard v0.5.0 — headless render check: menu over the
// live yard (twelve order cards, no scroll at any size), keyboard
// playthrough of order I at par, named denials, order III mid-play,
// order XII solver line, settings wiring, size sweep
// (1280x720 / 2560x1080 / 1080x2340) with screenshots for the eye.
import path from 'node:path';
import fs from 'node:fs';
import { launchGame, makeChecker, GAME_DIR } from './browser-harness.js';

const { check, summary } = makeChecker('render-check');
const SHOTS = path.join(GAME_DIR, 'docs', 'screenshots');

async function shotCheck(game, file) {
  const ok = await game.shot(file);
  const size = ok && fs.existsSync(file) ? fs.statSync(file).size : 0;
  check(`screenshot ${path.basename(file)} captured (${size} bytes)`, ok && size > 20000);
}

const game = await launchGame({ width: 1280, height: 720 });
const { page } = game;
const state = () => page.evaluate(() => window.__cooper.state());

try {
  await game.goto('?unlock=1');
  let s = await state();
  check('hook reports version 0.5.0', s.version === '0.5.0', s.version);
  check('menu first', s.screen === 'menu', s.screen);
  check('menu title visible', await page.locator('.title').isVisible());
  check('twelve order cards', await page.locator('.order-card').count() === 12);
  const boardFit = await page.evaluate(() => {
    const board = document.querySelector('#menu .board');
    const cards = [...document.querySelectorAll('.order-card')];
    return {
      scrolls: board.scrollHeight > board.clientHeight + 1,
      cardsOut: cards.filter((c) => {
        const r = c.getBoundingClientRect();
        return r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight;
      }).length,
    };
  });
  check('menu board fits twelve cards no-scroll at 1280x720',
    !boardFit.scrolls && boardFit.cardsOut === 0, JSON.stringify(boardFit));
  check('bound rule chips on menu', await page.locator('#menu-chips .chip.bound').count() === 3);
  await page.waitForTimeout(700);
  await shotCheck(game, path.join(SHOTS, 'menu-1280x720.png'));

  // Start order I from its card; hoop-early denial is named + free.
  await page.locator('.order-card').first().click();
  await page.waitForTimeout(500);
  s = await state();
  check('order I starts in play', s.screen === 'play' && s.level === 1, JSON.stringify(s));
  check('sealed chips in HUD', await page.locator('#rule-chips .chip.sealed').count() === 3);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  s = await state();
  check('hoop early denied by name, no move spent',
    s.moves === 0 && /still empty/.test(s.readout), s.readout);
  await shotCheck(game, path.join(SHOTS, 'order1-1280x720.png'));

  // Keyboard playthrough at par: X discard junk, 1..6 + Space fit, Enter hoop.
  await page.keyboard.press('x');
  for (let slot = 1; slot <= 6; slot++) {
    await page.keyboard.press(String(slot));
    await page.keyboard.press(' ');
    await page.waitForTimeout(420);
  }
  s = await state();
  check('all six slots fitted true to the card', s.hoopable && s.moves === 7, JSON.stringify(s));
  await shotCheck(game, path.join(SHOTS, 'order1-fitted-1280x720.png'));
  // Motion sequence: the driven hoop, anticipation -> impact ->
  // aftermath, captured unpaused (a still cannot prove timing).
  await page.keyboard.press('Enter');
  await page.waitForTimeout(130);
  await shotCheck(game, path.join(SHOTS, 'motion-hoop-1-1280x720.png'));
  await page.waitForTimeout(220);
  await shotCheck(game, path.join(SHOTS, 'motion-hoop-2-1280x720.png'));
  await page.waitForTimeout(320);
  await shotCheck(game, path.join(SHOTS, 'motion-hoop-3-1280x720.png'));
  await page.waitForFunction(() => window.__cooper.state().screen === 'win', null, { timeout: 15000 });
  await page.waitForTimeout(400);
  s = await state();
  check('order I hooped at par 8, rank S, win screen',
    s.screen === 'win' && s.moves === 8 && s.rank === 'S', JSON.stringify(s));
  check('finished stack grew with the rank (2 + 1 ranked = 3)',
    s.finishedBarrels === 3, String(s.finishedBarrels));
  await shotCheck(game, path.join(SHOTS, 'win-1280x720.png'));

  // Next order: steam denial path + steam works.
  await page.locator('#next-btn').click();
  await page.waitForTimeout(500);
  s = await state();
  check('order II starts', s.screen === 'play' && s.level === 2, JSON.stringify(s));
  await page.keyboard.press('s');
  await page.waitForTimeout(300);
  s = await state();
  check('steam swells front stave to bow 2', s.front === 2 && s.moves === 1, JSON.stringify(s));
  await page.keyboard.press('s');
  await page.waitForTimeout(200);
  s = await state();
  check('second steaming denied by name, free',
    s.moves === 1 && /already been steamed/.test(s.readout), s.readout);
  await page.keyboard.press('r');
  await page.waitForTimeout(300);
  s = await state();
  check('R restarts free', s.moves === 0 && s.level === 2, JSON.stringify(s));

  // Order III mid-play via deep link + hook actions.
  await game.goto('?level=3&unlock=1');
  await page.waitForTimeout(400);
  const acts = [
    { type: 'place', slot: 1 }, { type: 'place', slot: 5 },
    { type: 'discard' }, { type: 'place', slot: 3 },
    { type: 'steam' }, { type: 'place', slot: 0 },
  ];
  for (const a of acts) {
    await page.evaluate((action) => window.__cooper.act(action), a);
    await page.waitForTimeout(420);
  }
  s = await state();
  check('order III mid-play state sane', s.level === 3 && s.moves === 6 && s.status === 'playing',
    JSON.stringify(s));
  await shotCheck(game, path.join(SHOTS, 'order3-1280x720.png'));

  // Pull by clicking a fitted stave is exercised via the hook path
  // in smoke; here check the pull button + pause/settings wiring.
  await page.locator('#pull-btn').click();
  await page.waitForTimeout(300);
  s = await state();
  check('pull button spends a move', s.moves === 7, JSON.stringify(s));
  await page.keyboard.press('p');
  await page.waitForTimeout(250);
  check('pause overlay shows', await page.locator('#pause').isVisible());
  await page.locator('#resume-btn').click();
  await page.waitForTimeout(250);
  check('resume hides pause', !(await page.locator('#pause').isVisible()));

  // Order VII: width chip bound alone, grain/tension still sealed.
  await game.goto('?level=7&unlock=1');
  await page.waitForTimeout(500);
  s = await state();
  check('order VII binds width only',
    s.rules.width === 12 && !s.rules.grain && !s.rules.hoopTension, JSON.stringify(s.rules));
  check('order VII one bound chip, two sealed',
    await page.locator('#rule-chips .chip.bound').count() === 1 &&
    await page.locator('#rule-chips .chip.sealed').count() === 2);
  check('order VII width chip chalks live sum',
    /Width 0\/12/.test(await page.locator('#rule-chips').innerText()));
  await shotCheck(game, path.join(SHOTS, 'order7-1280x720.png'));

  // Order XII (the Crown: width+grain+tension) full solver line
  // via the hook to par 18, rank S, first-light relight.
  await game.goto('?level=12&unlock=1');
  await page.waitForTimeout(500);
  s = await state();
  check('order XII starts, par 18, all rules bound',
    s.level === 12 && s.par === 18 && s.rules.width === 12 &&
    s.rules.grain && s.rules.hoopTension, JSON.stringify(s));
  check('order XII three bound chips',
    await page.locator('#rule-chips .chip.bound').count() === 3);
  await shotCheck(game, path.join(SHOTS, 'order12-1280x720.png'));
  const line12 = [
    { type: 'discard' }, { type: 'discard' },
    { type: 'steam' }, { type: 'place', slot: 5 },
    { type: 'discard' },
    { type: 'steam' }, { type: 'place', slot: 2 },
    { type: 'discard' },
    { type: 'steam' }, { type: 'place', slot: 1 },
    { type: 'steam' }, { type: 'place', slot: 3 },
    { type: 'discard' },
    { type: 'steam' }, { type: 'place', slot: 0 },
    { type: 'steam' }, { type: 'place', slot: 4 },
    { type: 'hoop' },
  ];
  for (const a of line12) {
    await page.evaluate((action) => window.__cooper.act(action), a);
    await page.waitForTimeout(300);
  }
  await page.waitForFunction(() => window.__cooper.state().screen === 'win', null, { timeout: 15000 });
  s = await state();
  check('order XII hooped at par 18, rank S',
    s.moves === 18 && s.rank === 'S', JSON.stringify(s));
  await shotCheck(game, path.join(SHOTS, 'order12-win-1280x720.png'));

  // Fail state evidence: burn the rack on order I, lost board
  // docks right, then R recovers instantly.
  await game.goto('?level=1&unlock=1');
  await page.waitForTimeout(400);
  for (let i = 0; i < 22; i++) {
    const st = await state();
    if (st.status !== 'playing') break;
    await page.evaluate(() => window.__cooper.act({ type: 'discard' }));
    await page.waitForTimeout(60);
  }
  await page.waitForFunction(() => window.__cooper.state().screen === 'lost', null, { timeout: 15000 });
  s = await state();
  check('fail state reached by burning the rack', s.screen === 'lost' && s.status === 'lost',
    JSON.stringify(s));
  await shotCheck(game, path.join(SHOTS, 'lost-1280x720.png'));
  await page.keyboard.press('r');
  await page.waitForTimeout(300);
  s = await state();
  check('R recovers from the fail state free', s.screen === 'play' && s.moves === 0,
    JSON.stringify(s));

  // Performance evidence: rolling fps + renderer load, headless
  // swiftshader numbers (a real GPU runs far hotter).
  await page.waitForTimeout(1200);
  s = await state();
  check(`performance evidence fps=${s.fps} drawCalls=${s.drawCalls} triangles=${s.triangles}`,
    s.fps >= 8 && s.drawCalls > 0 && s.drawCalls < 450 && s.triangles > 0,
    JSON.stringify({ fps: s.fps, drawCalls: s.drawCalls, triangles: s.triangles }));

  check('no console errors (1280x720)', game.errors.length === 0, game.errors.join(' | '));
} finally {
  await game.close();
}

// Size sweep: menu + play at ultrawide and portrait, no clipping.
for (const [w, h] of [[2560, 1080], [1080, 2340]]) {
  const g = await launchGame({ width: w, height: h });
  try {
    await g.goto('?unlock=1');
    await g.page.waitForTimeout(600);
    await shotCheck(g, path.join(SHOTS, `menu-${w}x${h}.png`));
    const overflow = await g.page.evaluate(() => ({
      sw: document.documentElement.scrollWidth, iw: innerWidth,
      sh: document.documentElement.scrollHeight, ih: innerHeight,
    }));
    check(`menu no page overflow ${w}x${h}`,
      overflow.sw <= overflow.iw + 1 && overflow.sh <= overflow.ih + 1, JSON.stringify(overflow));
    const fit = await g.page.evaluate(() => {
      const board = document.querySelector('#menu .board');
      return board.scrollHeight <= board.clientHeight + 1;
    });
    check(`menu board no-scroll ${w}x${h}`, fit);
    await g.page.evaluate(() => window.__cooper.start(3));
    await g.page.waitForTimeout(600);
    await shotCheck(g, path.join(SHOTS, `order3-${w}x${h}.png`));
    const hudOverflow = await g.page.evaluate(() => {
      const bad = [];
      for (const el of document.querySelectorAll('#order-card, #rack-card, #controls')) {
        const r = el.getBoundingClientRect();
        if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1) {
          bad.push(el.id + ':' + JSON.stringify({ l: r.left, r: r.right, t: r.top, b: r.bottom }));
        }
      }
      return bad;
    });
    check(`HUD inside viewport ${w}x${h}`, hudOverflow.length === 0, hudOverflow.join(' | '));
    check(`no console errors ${w}x${h}`, g.errors.length === 0, g.errors.join(' | '));
  } finally {
    await g.close();
  }
}

process.exit(summary() ? 1 : 0);
