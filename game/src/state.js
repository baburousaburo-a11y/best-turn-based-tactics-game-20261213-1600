// Ember Banner — the rules engine. Pure, DOM-free logic: turn order, movement,
// line of sight, combat forecasts and resolution, abilities and win/lose checks.
// main.js animates what this module decides; node can import it to playtest headlessly.

import { BOARD, MISSIONS, classData, terrainAt, terrainCharAt } from './config.js';

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function rng() {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

let nextUnitId = 1;

export function makeUnit(spec, side) {
  const c = classData(spec.kind, side);
  return {
    id: nextUnitId++,
    kind: spec.kind,
    side,
    name: spec.name,
    className: c.className,
    x: spec.x, y: spec.y,
    hp: c.hp, maxHp: c.hp,
    atk: c.atk, def: c.def, move: c.move,
    rangeMin: c.rangeMin, rangeMax: c.rangeMax,
    speed: c.speed, hit: c.hit, crit: c.crit,
    alive: true,
    acted: false,      // has taken its turn this round
    hasMoved: false,   // has spent its movement this turn
    guard: 0,          // temporary +DEF from Aegis Guard
    smoke: 0,          // temporary evade from Smoke Veil
    startX: spec.x, startY: spec.y, // for undo-move
  };
}

export function createGame(missionIndex, seed) {
  const mission = MISSIONS[missionIndex];
  const units = [
    ...mission.heroes.map((s) => makeUnit(s, 'player')),
    ...mission.enemies.map((s) => makeUnit(s, 'enemy')),
  ];
  const game = {
    missionIndex,
    mission,
    map: mission.map,
    units,
    round: 1,
    order: [],
    turnPos: 0,
    phase: 'player', // 'player' | 'enemy' | 'won' | 'lost' — mirrors current unit side
    over: false,
    winner: null,
    rng: makeRng(seed),
    seed,
    log: [],
    stats: { damageDealt: 0, damageTaken: 0, kills: 0, heals: 0, attacks: 0, hits: 0 },
  };
  beginRound(game);
  logEvent(game, `${mission.shortTitle} — ${mission.objective}.`);
  return game;
}

export function logEvent(game, text) {
  game.log.push(text);
  if (game.log.length > 40) game.log.shift();
}

export function livingUnits(game, side) {
  return game.units.filter((u) => u.alive && (!side || u.side === side));
}

export function unitAt(game, x, y) {
  return game.units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

export function unitById(game, id) {
  return game.units.find((u) => u.id === id) || null;
}

export function manhattan(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

// Initiative: fastest first; ties go to the heroes, then to the unit that
// has waited longest in deployment order. Recomputed each round.
export function computeOrder(game) {
  return livingUnits(game)
    .slice()
    .sort((a, b) => (b.speed - a.speed)
      || (a.side === b.side ? a.id - b.id : a.side === 'player' ? -1 : 1))
    .map((u) => u.id);
}

export function beginRound(game) {
  for (const u of game.units) {
    u.acted = false;
    u.hasMoved = false;
  }
  game.order = computeOrder(game);
  game.turnPos = 0;
  startCurrentTurn(game);
}

export function currentUnit(game) {
  if (game.over) return null;
  while (game.turnPos < game.order.length) {
    const u = unitById(game, game.order[game.turnPos]);
    if (u && u.alive && !u.acted) return u;
    game.turnPos++;
  }
  return null;
}

// Start-of-turn upkeep: terrain healing, expiring stances.
export function startCurrentTurn(game) {
  const u = currentUnit(game);
  if (!u) return null;
  u.hasMoved = false;
  u.startX = u.x; u.startY = u.y;
  u.guard = 0;
  u.smoke = 0;
  const t = terrainAt(game.map, u.x, u.y);
  if (t && t.heals && u.hp < u.maxHp) {
    const healed = Math.min(t.heals, u.maxHp - u.hp);
    u.hp += healed;
    logEvent(game, `${u.name} rests on the ${t.name} (+${healed} HP).`);
  }
  game.phase = u.side;
  return u;
}

// Advance after the current unit finishes. Returns the next unit, or null if
// the round ended (a fresh round is begun automatically) or the game is over.
export function endUnitTurn(game) {
  const u = currentUnit(game);
  if (u) u.acted = true;
  checkEnd(game);
  if (game.over) return null;
  game.turnPos++;
  const next = currentUnit(game);
  if (!next) {
    game.round++;
    beginRound(game);
    logEvent(game, `— Round ${game.round} —`);
    return currentUnit(game);
  }
  return startCurrentTurn(game);
}

export function inBounds(x, y) {
  return x >= 0 && y >= 0 && x < BOARD.cols && y < BOARD.rows;
}

// Dijkstra over terrain costs. Enemies block passage entirely; allies may be
// passed through but not stopped on. Returns Map key "x,y" -> {x,y,cost,prev}.
export function reachableTiles(game, unit, movePoints) {
  const budget = movePoints === undefined ? unit.move : movePoints;
  const best = new Map();
  const key = (x, y) => `${x},${y}`;
  best.set(key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0, prev: null });
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    const curNode = best.get(key(cur.x, cur.y));
    if (!curNode || cur.cost > curNode.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const t = terrainAt(game.map, nx, ny);
      if (!t || !Number.isFinite(t.cost)) continue;
      const occupant = unitAt(game, nx, ny);
      if (occupant && occupant.side !== unit.side) continue; // foes block the way
      const cost = cur.cost + t.cost;
      if (cost > budget) continue;
      const k = key(nx, ny);
      if (!best.has(k) || cost < best.get(k).cost) {
        best.set(k, { x: nx, y: ny, cost, prev: key(cur.x, cur.y) });
        frontier.push({ x: nx, y: ny, cost });
      }
    }
  }
  // Cannot stop on an ally's tile (own tile stays, for "stay and act").
  for (const [k, node] of [...best.entries()]) {
    const occupant = unitAt(game, node.x, node.y);
    if (occupant && occupant.id !== unit.id) best.delete(k);
  }
  return best;
}

export function pathTo(reachable, x, y) {
  const path = [];
  let node = reachable.get(`${x},${y}`);
  if (!node) return null;
  while (node) {
    path.unshift({ x: node.x, y: node.y });
    node = node.prev ? reachable.get(node.prev) : null;
  }
  return path;
}

// Effective attack range from a tile: hills stretch ranged weapons by one.
export function effectiveRange(game, unit, x, y) {
  const t = terrainAt(game.map, x, y);
  const bonus = unit.rangeMax > 1 && t ? t.rangeBonus : 0;
  return { min: unit.rangeMin, max: unit.rangeMax + bonus };
}

// Ruins block ranged shots. Bresenham line between tile centres.
export function hasLineOfSight(game, ax, ay, bx, by) {
  let x = ax; let y = ay;
  const dx = Math.abs(bx - ax);
  const dy = Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1;
  const sy = ay < by ? 1 : -1;
  let err = dx - dy;
  for (let guard = 0; guard < 64; guard++) {
    if (x === bx && y === by) return true;
    if (!(x === ax && y === ay) && terrainCharAt(game.map, x, y) === '#') return false;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
  return true;
}

export function canAttackFrom(game, attacker, ax, ay, defender) {
  const range = effectiveRange(game, attacker, ax, ay);
  const d = manhattan(ax, ay, defender.x, defender.y);
  if (d < range.min || d > range.max) return false;
  if (d > 1 && !hasLineOfSight(game, ax, ay, defender.x, defender.y)) return false;
  return true;
}

// Tiles the unit could strike from where it stands (for the red overlay).
export function attackTilesFrom(game, unit, x, y) {
  const range = effectiveRange(game, unit, x, y);
  const tiles = [];
  for (let ty = 0; ty < BOARD.rows; ty++) {
    for (let tx = 0; tx < BOARD.cols; tx++) {
      const d = manhattan(x, y, tx, ty);
      if (d < range.min || d > range.max) continue;
      if (d > 1 && !hasLineOfSight(game, x, y, tx, ty)) continue;
      tiles.push({ x: tx, y: ty });
    }
  }
  return tiles;
}

export function defenceOf(game, unit, opts) {
  const t = terrainAt(game.map, unit.x, unit.y);
  let def = unit.def + (t ? t.def : 0) + (unit.guard || 0);
  if (opts && opts.ignoreTerrain && t) def -= t.def;
  return def;
}

export function evadeOf(game, unit, opts) {
  const t = terrainAt(game.map, unit.x, unit.y);
  let evade = (t ? t.evade : 0) + (unit.smoke || 0);
  if (unit.kind === 'scout') evade += 8;
  if (unit.kind === 'hound') evade += 6;
  if (opts && opts.ignoreTerrain && t) evade -= t.evade;
  return evade;
}

// The forecast panel's numbers: damage, hit chance, crit chance, and whether
// the defender can counter from where it stands.
export function forecast(game, attacker, defender, opts) {
  const o = opts || {};
  const atk = attacker.atk + (o.atkBonus || 0);
  const damage = Math.max(1, atk - defenceOf(game, defender, o));
  const hit = Math.max(30, Math.min(99, attacker.hit - evadeOf(game, defender, o)
    + (terrainCharAt(game.map, attacker.x, attacker.y) === 'H' ? 5 : 0)));
  const crit = attacker.crit;
  let counter = null;
  if (defender.alive && canAttackFrom(game, defender, defender.x, defender.y, attacker)) {
    const cDamage = Math.max(1, defender.atk - defenceOf(game, attacker, null));
    const cHit = Math.max(30, Math.min(99, defender.hit - evadeOf(game, attacker, null)));
    counter = { damage: cDamage, hit: cHit, crit: defender.crit };
  }
  return { damage, hit, crit, counter, kills: damage >= defender.hp };
}

function rollStrike(game, attacker, defender, opts) {
  const f = forecast(game, attacker, defender, opts);
  const hitRoll = game.rng() * 100;
  if (hitRoll >= f.hit) {
    return { hit: false, crit: false, damage: 0, forecast: f };
  }
  const crit = game.rng() * 100 < f.crit;
  const damage = crit ? Math.round(f.damage * 1.5) : f.damage;
  return { hit: true, crit, damage, forecast: f };
}

function applyDamage(game, source, target, damage, events) {
  target.hp = Math.max(0, target.hp - damage);
  if (source && source.side === 'player' && target.side === 'enemy') game.stats.damageDealt += damage;
  if (source && source.side === 'enemy' && target.side === 'player') game.stats.damageTaken += damage;
  if (target.hp <= 0 && target.alive) {
    target.alive = false;
    if (source && source.side === 'player') game.stats.kills++;
    events.push({ type: 'death', unitId: target.id, x: target.x, y: target.y });
    logEvent(game, `${target.name} falls!`);
  }
}

// Resolve one attack (and counterattack). Returns an event list the UI animates:
// strikes with hit/crit/damage, deaths, and log lines already recorded.
export function resolveAttack(game, attacker, defender, opts) {
  const events = [];
  game.stats.attacks++;
  const strike = rollStrike(game, attacker, defender, opts);
  if (strike.hit) {
    game.stats.hits++;
    applyDamage(game, attacker, defender, strike.damage, events);
    logEvent(game, `${attacker.name} hits ${defender.name} for ${strike.damage}${strike.crit ? ' (crit!)' : ''}.`);
  } else {
    logEvent(game, `${attacker.name} misses ${defender.name} — ${evadeOf(game, defender, opts) > 0 ? 'the terrain hides them' : 'a clean dodge'}.`);
  }
  events.unshift({
    type: 'strike', attackerId: attacker.id, defenderId: defender.id,
    hit: strike.hit, crit: strike.crit, damage: strike.damage,
    x: defender.x, y: defender.y,
  });
  if (defender.alive && canAttackFrom(game, defender, defender.x, defender.y, attacker)) {
    const counter = rollStrike(game, defender, attacker, null);
    if (counter.hit) {
      applyDamage(game, defender, attacker, counter.damage, events);
      logEvent(game, `${defender.name} counters for ${counter.damage}${counter.crit ? ' (crit!)' : ''}.`);
    } else {
      logEvent(game, `${defender.name} counters — and misses!`);
    }
    events.push({
      type: 'counter', attackerId: defender.id, defenderId: attacker.id,
      hit: counter.hit, crit: counter.crit, damage: counter.damage,
      x: attacker.x, y: attacker.y,
    });
  }
  checkEnd(game);
  return events;
}

// Ember Nova: full damage on the target tile's enemy, half to adjacent enemies.
export function resolveNova(game, mage, tx, ty) {
  const events = [];
  const centre = unitAt(game, tx, ty);
  const targets = [];
  if (centre && centre.side !== mage.side) targets.push({ unit: centre, scale: 1 });
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const u = unitAt(game, tx + dx, ty + dy);
    if (u && u.side !== mage.side) targets.push({ unit: u, scale: 0.5 });
  }
  for (const { unit, scale } of targets) {
    const f = forecast(game, mage, unit, null);
    const hit = game.rng() * 100 < f.hit;
    const damage = hit ? Math.max(1, Math.round(f.damage * scale)) : 0;
    if (hit) applyDamage(game, mage, unit, damage, events);
    events.push({
      type: 'strike', attackerId: mage.id, defenderId: unit.id,
      hit, crit: false, damage, x: unit.x, y: unit.y, nova: true,
    });
    logEvent(game, hit
      ? `Ember Nova scorches ${unit.name} for ${damage}.`
      : `${unit.name} slips out of the Nova!`);
  }
  if (!targets.length) logEvent(game, 'Ember Nova bursts over empty ground.');
  checkEnd(game);
  return events;
}

export function resolveHeal(game, healer, target) {
  const amount = Math.min(13, target.maxHp - target.hp);
  target.hp += amount;
  game.stats.heals += amount;
  logEvent(game, `${healer.name} mends ${target.name} (+${amount} HP).`);
  return [{ type: 'heal', unitId: target.id, amount, x: target.x, y: target.y }];
}

export function resolveGuard(game, knight) {
  const events = [];
  const allies = livingUnits(game, knight.side)
    .filter((u) => manhattan(u.x, u.y, knight.x, knight.y) <= 1);
  for (const u of allies) {
    u.guard = 3;
    events.push({ type: 'guard', unitId: u.id, x: u.x, y: u.y });
  }
  logEvent(game, `${knight.name} raises the Aegis Guard (+3 DEF nearby).`);
  return events;
}

export function moveUnit(game, unit, x, y) {
  unit.x = x;
  unit.y = y;
  unit.hasMoved = true;
  checkEnd(game); // seizing the shrine ends mission 2 the moment a hero steps on it
}

export function undoMove(game, unit) {
  unit.x = unit.startX;
  unit.y = unit.startY;
  unit.hasMoved = false;
}

export function checkEnd(game) {
  if (game.over) return game.winner;
  const heroes = livingUnits(game, 'player');
  const foes = livingUnits(game, 'enemy');
  if (!heroes.length) {
    game.over = true; game.winner = 'enemy'; game.phase = 'lost';
    logEvent(game, 'The banner falls. The Ashen hold the field.');
    return game.winner;
  }
  const kind = game.mission.objectiveKind;
  let won = false;
  if (kind === 'rout' && !foes.length) won = true;
  if (kind === 'boss' && !foes.some((u) => u.kind === 'captain')) won = true;
  if (kind === 'seize') {
    if (!foes.length) won = true;
    if (heroes.some((u) => terrainCharAt(game.map, u.x, u.y) === 'S')) won = true;
  }
  if (won) {
    game.over = true; game.winner = 'player'; game.phase = 'won';
    logEvent(game, 'Victory! The Ember Banner still flies.');
  }
  return game.winner;
}

// End-of-mission rating: speed against par, survivors, and damage dealt.
export function missionRating(game) {
  const survivors = livingUnits(game, 'player').length;
  const speedBonus = Math.max(0, (game.mission.par + 3 - game.round)) * 60;
  const score = survivors * 200 + game.stats.kills * 100
    + game.stats.damageDealt * 2 + game.stats.heals * 3 + speedBonus;
  let grade = 'C';
  if (score >= 1500) grade = 'S';
  else if (score >= 1200) grade = 'A';
  else if (score >= 900) grade = 'B';
  return { score, grade, survivors, rounds: game.round, par: game.mission.par };
}

// Tiles an enemy could strike next turn (danger zone), for the enemy-turn overlay.
export function dangerTiles(game, side) {
  const seen = new Set();
  const tiles = [];
  for (const u of livingUnits(game, side)) {
    for (const t of attackTilesFrom(game, u, u.x, u.y)) {
      const k = `${t.x},${t.y}`;
      if (!seen.has(k)) { seen.add(k); tiles.push(t); }
    }
  }
  return tiles;
}
