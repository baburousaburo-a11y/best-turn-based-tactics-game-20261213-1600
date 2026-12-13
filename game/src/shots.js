// Ember Banner — deterministic screenshot poses (?shot=battle|forecast|enemy|victory).
// Each pose builds a rich mid-battle state instantly: units repositioned and wounded,
// turn order advanced, overlays and panels set — no waiting, no randomness beyond seed.

import {
  computeOrder, missionRating, pathTo, reachableTiles,
} from './state.js';

function hero(game, name) {
  return game.units.find((u) => u.side === 'player' && u.name === name);
}

function foes(game) {
  return game.units.filter((u) => u.side === 'enemy');
}

function place(unit, x, y, hp) {
  unit.x = x; unit.y = y;
  unit.startX = x; unit.startY = y;
  if (hp !== undefined) unit.hp = hp;
  unit.alive = unit.hp > 0;
  unit.acted = false;
  unit.hasMoved = false;
  unit.guard = 0;
  unit.smoke = 0;
}

// Make `unit` the acting unit: everyone faster in the queue has already acted.
function makeCurrent(game, unit) {
  game.order = computeOrder(game);
  const idx = game.order.indexOf(unit.id);
  game.order.forEach((id, i) => {
    const u = game.units.find((x) => x.id === id);
    if (u) u.acted = i < idx;
  });
  game.turnPos = idx;
  game.phase = unit.side;
  unit.acted = false;
}

function resetApp(app) {
  app.floaters = [];
  app.particles = [];
  app.banner = null;
  app.splashTiles = null;
  app.healTargetIds = null;
  app.forecastTargetId = null;
  app.forecastOpts = null;
  app.inspectedId = null;
  app.previewPos = null;
  app.showDanger = false;
  app.showEnd = false;
  app.rating = null;
  app.helpOpen = false;
  app.shake = 0;
}

// Cover: round 3 on the Lantern Crossing. Tova the Ember Archer is acting —
// blue move range, red attack ring, white path, forecast vs the raider on the
// far bank, full turn-order queue, objective and both forces on the grid.
function shotBattle(app) {
  const game = app.game;
  game.round = 3;
  place(hero(game, 'Mira'), 7, 4, 26); // on the Stone Bridge
  place(hero(game, 'Tova'), 5, 3, 22);
  place(hero(game, 'Sef'), 4, 5, 19);
  place(hero(game, 'Ilya'), 4, 2, 20);
  place(hero(game, 'Ren'), 6, 5, 17);
  const [raiderA, raiderB, cinder, hound, brute, hexer] = foes(game);
  place(raiderA, 8, 3, 15);
  place(raiderB, 8, 5, 24);
  place(cinder, 10, 2, 19);
  place(hound, 9, 6, 11);
  place(brute, 9, 4, 31);
  place(hexer, 10, 5, 18);
  hero(game, 'Mira').guard = 3;
  makeCurrent(game, hero(game, 'Tova'));
  game.log = [
    'Ren darts across the road and knifes the Ember Hound for 7.',
    'Mira holds the Stone Bridge under her Aegis Guard.',
    'Tova draws her Cinder Bow — the raider is in range.',
  ];
  game.stats = { damageDealt: 41, damageTaken: 18, kills: 0, heals: 6, attacks: 6, hits: 5 };
  app.screen = 'battle';
  app.mode = 'forecast';
  app.selectedId = hero(game, 'Tova').id;
  app.forecastTargetId = raiderA.id;
  app.forecastOpts = { label: '⚔  COMBAT FORECAST — Cinder Bow, range 3' };
  app.reachable = reachableTiles(game, hero(game, 'Tova'));
  app.path = pathTo(app.reachable, 6, 3);
  app.cursor = { x: 8, y: 3 };
  app.hint = 'Blue = Tova can move there (number = cost). Red = bow range 2–3. '
    + 'Forecast shows damage, hit % and the counter before you commit.';
  app.message = '';
}

// Forecast: Ilya's Ember Nova over the shrine approach — splash cross lit,
// brute in the centre, raider and hound beside him taking half.
function shotForecast(app) {
  const game = app.game;
  game.round = 4;
  place(hero(game, 'Mira'), 4, 4, 24);
  place(hero(game, 'Tova'), 3, 6, 16);
  place(hero(game, 'Sef'), 4, 6, 24);
  place(hero(game, 'Ilya'), 4, 5, 20);
  place(hero(game, 'Ren'), 8, 4, 13);
  const [raiderA, raiderB, cinder, houndA, houndB, hexer, brute] = foes(game);
  place(brute, 6, 4, 29);
  place(raiderA, 7, 4, 18);
  place(houndA, 6, 5, 12);
  place(raiderB, 5, 4, 24);
  place(cinder, 8, 2, 19);
  place(houndB, 9, 5, 18);
  place(hexer, 5, 1, 18);
  makeCurrent(game, hero(game, 'Ilya'));
  game.log = [
    'Ren slips behind the pinewood, badly bitten.',
    'Sef mends Tova (+9 HP). The shrine is two steps beyond the brute.',
    'Ilya opens the Ember Tome — three foes stand in the Nova.',
  ];
  game.stats = { damageDealt: 63, damageTaken: 34, kills: 1, heals: 15, attacks: 9, hits: 8 };
  app.screen = 'battle';
  app.mode = 'forecast';
  app.selectedId = hero(game, 'Ilya').id;
  app.forecastTargetId = brute.id;
  app.forecastOpts = {
    label: '✦  EMBER NOVA — splash deals half beside the centre',
    confirmLabel: '✦ Unleash Nova',
    novaTile: { x: 6, y: 4 },
  };
  app.splashTiles = [
    { x: 6, y: 4 }, { x: 7, y: 4 }, { x: 5, y: 4 }, { x: 6, y: 5 }, { x: 6, y: 3 },
  ];
  app.reachable = reachableTiles(game, hero(game, 'Ilya'));
  app.path = null;
  app.cursor = { x: 6, y: 4 };
  app.hint = 'Ember Nova (Q): full damage at the centre, half to every enemy beside it. '
    + 'Seize the Ember Shrine behind the brute — or rout them all.';
  app.message = '';
}

// Enemy turn: round 3 opens with the Ember Hound (SPD 11, first in the queue)
// biting Ren south of the bridge. Danger zone washed red, banner up, damage
// number flying, nobody dimmed yet — the whole Ashen force still to act.
function shotEnemy(app) {
  const game = app.game;
  game.round = 3;
  place(hero(game, 'Mira'), 7, 4, 26);
  place(hero(game, 'Tova'), 5, 3, 22);
  place(hero(game, 'Sef'), 4, 5, 19);
  place(hero(game, 'Ilya'), 4, 2, 14);
  place(hero(game, 'Ren'), 6, 5, 12);
  const [raiderA, raiderB, cinder, hound, brute, hexer] = foes(game);
  place(raiderA, 8, 3, 15);
  place(raiderB, 8, 5, 24);
  place(cinder, 10, 2, 19);
  place(hound, 6, 6, 11);
  place(brute, 8, 4, 31);
  place(hexer, 10, 5, 18);
  hero(game, 'Mira').guard = 3;
  makeCurrent(game, hound);
  game.log = [
    'Round 3 — the Ember Hound is fastest in the queue (SPD 11).',
    'It lunges from the pinewood and bites Ren for 5.',
    'Raiders, Cinder Archer, Hexer and Brute still to act…',
  ];
  game.stats = { damageDealt: 48, damageTaken: 27, kills: 0, heals: 6, attacks: 7, hits: 6 };
  app.screen = 'battle';
  app.mode = 'enemy';
  app.selectedId = hound.id;
  app.inspectedId = hound.id;
  app.reachable = null;
  app.path = null;
  app.cursor = { x: 6, y: 5 };
  app.showDanger = true;
  app.banner = { text: 'ENEMY TURN', sub: 'Ember Hound strikes first — SPD 11', t: 0.5, color: '#ff9a8a' };
  app.floaters = [{ x: 6, y: 5, text: '-5', color: '#ff7a5c', t: 0.04, big: true }];
  app.hint = 'Red wash = tiles the Ashen can strike from where they stand (toggle with G). '
    + 'Plan around the queue: screen Sef and Ilya before the Hound runs.';
  app.message = '';
}

// Victory: mission 1 complete — stars, grade, survivors and campaign progress
// over the quieted crossing.
function shotVictory(app) {
  const game = app.game;
  game.round = 6;
  place(hero(game, 'Mira'), 8, 4, 21);
  place(hero(game, 'Tova'), 7, 3, 18);
  place(hero(game, 'Sef'), 7, 5, 24);
  place(hero(game, 'Ilya'), 6, 4, 15);
  place(hero(game, 'Ren'), 9, 5, 17);
  for (const foe of foes(game)) {
    foe.hp = 0;
    foe.alive = false;
  }
  game.over = true;
  game.winner = 'player';
  game.phase = 'won';
  game.log = [
    'Tova’s Piercing Shot drops the Hexer.',
    'Mira breaks the Ash Brute on the far bank.',
    'Victory! The Ember Banner still flies.',
  ];
  game.stats = { damageDealt: 138, damageTaken: 44, kills: 6, heals: 19, attacks: 17, hits: 15 };
  app.screen = 'battle';
  app.mode = 'over';
  app.selectedId = hero(game, 'Mira').id;
  app.inspectedId = hero(game, 'Mira').id;
  app.reachable = null;
  app.path = null;
  app.cursor = { x: 8, y: 4 };
  app.rating = missionRating(game);
  app.campaignDone = [0];
  app.unlocked = Math.max(app.unlocked || 0, 1);
  app.showEnd = true;
  app.hint = 'The crossing is yours. Next: the Shrine of First Embers.';
  app.message = '';
}

export const SHOT_NAMES = ['battle', 'forecast', 'enemy', 'victory'];

export function applyShot(app, name) {
  resetApp(app);
  if (name === 'battle') shotBattle(app);
  else if (name === 'forecast') shotForecast(app);
  else if (name === 'enemy') shotEnemy(app);
  else if (name === 'victory') shotVictory(app);
  else return false;
  return true;
}

// Which mission each pose is staged on.
export function shotMissionIndex(name) {
  return name === 'forecast' ? 1 : 0;
}
