// Ember Banner — the Ashen Company's brain. For each enemy turn it scores every
// reachable tile against every hero it could strike from there, weighing damage,
// kills, counterattack risk, terrain cover and target value (a wounded Warden is
// worth more than a fresh Knight). With no shot on offer it advances toward the
// nearest hero, preferring cover on the way. Pure logic; main.js animates the plan.

import { terrainAt } from './config.js';
import {
  canAttackFrom, forecast, livingUnits, manhattan, reachableTiles,
} from './state.js';

function targetValue(game, hero) {
  let value = 0;
  if (hero.kind === 'warden') value += 26; // stop the healing
  if (hero.kind === 'mage') value += 18;
  if (hero.kind === 'archer') value += 12;
  value += (1 - hero.hp / hero.maxHp) * 40; // finish the wounded
  return value;
}

function coverScore(game, x, y) {
  const t = terrainAt(game.map, x, y);
  if (!t) return 0;
  return t.def * 7 + t.evade * 0.45 + (t.heals ? 10 : 0);
}

// Score one hypothetical: stand on (x,y), strike hero. The unit's real position
// is borrowed for the forecast (terrain/range depend on it) and restored after.
function scoreAttack(game, unit, x, y, hero) {
  const ox = unit.x; const oy = unit.y;
  unit.x = x; unit.y = y;
  const f = forecast(game, unit, hero, null);
  unit.x = ox; unit.y = oy;
  const expected = f.damage * (f.hit / 100) * (1 + f.crit / 200);
  let score = expected * 10 + targetValue(game, hero);
  if (f.kills) score += 90 + f.hit * 0.4;
  if (f.counter) {
    const counterExpected = f.counter.damage * (f.counter.hit / 100);
    score -= counterExpected * 7;
    if (f.counter.damage >= unit.hp) score -= 55; // suicide is rarely worth it
  }
  score += coverScore(game, x, y);
  // Ranged units dislike standing next to a healthy melee hero.
  if (unit.rangeMin > 1 && manhattan(x, y, hero.x, hero.y) === 1) score -= 18;
  // The captain presses; hounds harry the back line.
  if (unit.kind === 'captain') score += 8;
  return { score, forecast: f };
}

// Choose the enemy's whole turn: { moveTo:{x,y}|null, path, targetId|null, reason }
export function chooseEnemyAction(game, unit) {
  const heroes = livingUnits(game, 'player');
  if (!heroes.length) return { moveTo: null, path: null, targetId: null, reason: 'no prey' };
  const reachable = reachableTiles(game, unit);
  let best = null;

  for (const node of reachable.values()) {
    for (const hero of heroes) {
      if (!canAttackFrom(game, unit, node.x, node.y, hero)) continue;
      const { score } = scoreAttack(game, unit, node.x, node.y, hero);
      // Small preference for not wasting movement when scores tie.
      const total = score - node.cost * 0.35;
      if (!best || total > best.score) {
        best = { score: total, x: node.x, y: node.y, targetId: hero.id, node };
      }
    }
  }
  if (best) {
    return {
      moveTo: { x: best.x, y: best.y },
      targetId: best.targetId,
      reason: 'strike',
    };
  }

  // No attack available: advance. Minimise distance to the nearest hero,
  // break ties toward cover, and never end the move worse than staying put
  // unless it closes the gap.
  let advance = null;
  for (const node of reachable.values()) {
    let nearest = Infinity;
    for (const hero of heroes) {
      nearest = Math.min(nearest, manhattan(node.x, node.y, hero.x, hero.y));
    }
    // Ranged units stop at their preferred distance instead of hugging heroes.
    const ideal = unit.rangeMin > 1 ? unit.rangeMin : 1;
    const gapPenalty = Math.abs(nearest - ideal) * 14;
    const score = -gapPenalty + coverScore(game, node.x, node.y) - node.cost * 0.2;
    if (!advance || score > advance.score) {
      advance = { score, x: node.x, y: node.y, nearest };
    }
  }
  if (advance && (advance.x !== unit.x || advance.y !== unit.y)) {
    return { moveTo: { x: advance.x, y: advance.y }, targetId: null, reason: 'advance' };
  }
  return { moveTo: null, targetId: null, reason: 'hold' };
}

// A simple hero policy used only by the headless playtest: attack the best
// target in reach, heal when the Warden can, otherwise advance. It proves
// missions are winnable/losable without a human at the mouse.
export function chooseHeroActionForTest(game, unit) {
  const foes = livingUnits(game, 'enemy');
  const reachable = reachableTiles(game, unit);
  if (unit.kind === 'warden') {
    const wounded = livingUnits(game, 'player')
      .filter((u) => u.hp <= u.maxHp - 8)
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (wounded) {
      for (const node of reachable.values()) {
        if (manhattan(node.x, node.y, wounded.x, wounded.y) <= 2) {
          return { moveTo: { x: node.x, y: node.y }, healId: wounded.id, targetId: null };
        }
      }
    }
  }
  let best = null;
  for (const node of reachable.values()) {
    for (const foe of foes) {
      if (!canAttackFrom(game, unit, node.x, node.y, foe)) continue;
      const ox = unit.x; const oy = unit.y;
      unit.x = node.x; unit.y = node.y;
      const f = forecast(game, unit, foe, null);
      unit.x = ox; unit.y = oy;
      let score = f.damage * (f.hit / 100) * 10 + (f.kills ? 90 : 0)
        + (foe.kind === 'captain' ? 90 : 0) + (1 - foe.hp / foe.maxHp) * 34
        + coverScore(game, node.x, node.y)
        - (f.counter ? f.counter.damage * (f.counter.hit / 100) * 6 : 0)
        - node.cost * 0.3;
      if (!best || score > best.score) best = { score, x: node.x, y: node.y, targetId: foe.id };
    }
  }
  if (best) return { moveTo: { x: best.x, y: best.y }, targetId: best.targetId };
  let advance = null;
  for (const node of reachable.values()) {
    let nearest = Infinity;
    for (const foe of foes) nearest = Math.min(nearest, manhattan(node.x, node.y, foe.x, foe.y));
    const score = -nearest * 14 + coverScore(game, node.x, node.y);
    if (!advance || score > advance.score) advance = { score, x: node.x, y: node.y };
  }
  return advance
    ? { moveTo: { x: advance.x, y: advance.y }, targetId: null }
    : { moveTo: null, targetId: null };
}
