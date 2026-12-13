// Ember Banner — orchestration. Owns the app state, the player input flow
// (move → forecast → strike), enemy-turn sequencing with animation, banners,
// particles and screen transitions. Rules live in state.js, painting in
// render.js/art.js, the Ashen brain in ai.js, sound in audio.js.

import { BOARD, MISSIONS, classData } from './config.js';
import {
  canAttackFrom, createGame, currentUnit, endUnitTurn, livingUnits, logEvent,
  manhattan, missionRating, moveUnit, pathTo, reachableTiles, resolveAttack,
  resolveGuard, resolveHeal, resolveNova, undoMove, unitAt, unitById,
} from './state.js';
import { chooseEnemyAction } from './ai.js';
import { drawScene, tileCenter } from './render.js';
import { attachInput } from './input.js';
import { isMuted, playAttackSound, sfx, toggleMute } from './audio.js';
import { applyShot, shotMissionIndex } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seed = Number.parseInt(params.get('seed') || '7', 10) || 7;
const shotName = params.get('shot');

const canvas = document.getElementById('game');
canvas.width = 1280;
canvas.height = 720;
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

function loadProgress() {
  try {
    const raw = window.localStorage.getItem('ember-banner-progress');
    if (raw) return JSON.parse(raw);
  } catch (err) { /* private mode: progress simply does not persist */ }
  return { unlocked: 0, done: [] };
}

const progress = loadProgress();

const app = {
  screen: 'title',
  game: createGame(0, seed),
  mode: 'move',
  cursor: { x: 2, y: 4 },
  mouse: { x: 0, y: 0 },
  buttons: [],
  selectedId: null,
  inspectedId: null,
  forecastTargetId: null,
  forecastOpts: null,
  returnMode: 'move',
  reachable: null,
  path: null,
  previewPos: null,
  splashTiles: null,
  healTargetIds: null,
  abilityUsed: false,
  bonusMove: false,
  floaters: [],
  particles: [],
  unitOffsets: new Map(),
  banner: null,
  hint: '',
  message: '',
  time: 0,
  shake: 0,
  helpOpen: false,
  muted: false,
  showDanger: false,
  dangerToggle: false,
  showEnd: false,
  rating: null,
  unlocked: progress.unlocked || 0,
  campaignDone: progress.done || [],
  seed,
  frozen: Boolean(shotName),
  timers: [],
  anim: null,
  lastSide: null,
  enemyRunning: false,
};

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function saveProgress() {
  try {
    window.localStorage.setItem('ember-banner-progress', JSON.stringify({
      unlocked: app.unlocked, done: app.campaignDone,
    }));
  } catch (err) { /* ignore */ }
}

function after(ms, fn) {
  app.timers.push({ at: app.time + ms, fn });
}

function showBanner(main, sub, color, dur) {
  app.banner = { text: main, sub, color, t: 0, dur: dur || 1250 };
}

function spawnParticles(tileX, tileY, color, count) {
  const c = tileCenter(tileX, tileY);
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.4 + Math.random() * 1.6;
    app.particles.push({
      x: c.x, y: c.y - 8,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.9,
      r: 1.6 + Math.random() * 2.6,
      color, t: 0,
    });
  }
}

function addFloater(x, y, text, color, big) {
  app.floaters.push({ x, y, text, color, big: Boolean(big), t: 0 });
}

// ------------------------------------------------------------- turn flow ---

function startMission(index) {
  app.game = createGame(index, seed + index * 101);
  app.screen = 'battle';
  app.showEnd = false;
  app.rating = null;
  app.floaters = [];
  app.particles = [];
  app.unitOffsets.clear();
  app.timers = [];
  app.anim = null;
  app.enemyRunning = false;
  app.lastSide = null;
  const mission = MISSIONS[index];
  showBanner(mission.shortTitle, mission.objective, '#ffd98a', 1600);
  announce(`${mission.title}. ${mission.objective}.`);
  syncTurn(true);
}

function syncTurn(first) {
  const game = app.game;
  app.forecastTargetId = null;
  app.forecastOpts = null;
  app.splashTiles = null;
  app.healTargetIds = null;
  app.path = null;
  app.previewPos = null;
  app.abilityUsed = false;
  app.bonusMove = false;
  if (game.over) {
    finishMission();
    return;
  }
  const current = currentUnit(game);
  if (!current) return;
  app.selectedId = current.id;
  app.inspectedId = current.side === 'enemy' ? current.id : null;
  app.cursor = { x: current.x, y: current.y };
  const sideChanged = app.lastSide !== null && app.lastSide !== current.side;
  app.lastSide = current.side;

  if (current.side === 'player') {
    app.mode = 'move';
    app.reachable = reachableTiles(game, current);
    app.showDanger = app.dangerToggle;
    const c = classData(current.kind, 'player');
    app.hint = `${current.name} the ${current.className} acts (SPD ${current.speed}). `
      + `Move ${current.move}, range ${current.rangeMin}–${current.rangeMax}. `
      + `Ability ✦ ${c.ability}: ${c.abilityText}`;
    announce(`${current.name}'s turn.`);
    if (sideChanged && !first) {
      showBanner('YOUR TURN', `${current.name} leads the queue`, '#8ae0e8', 1000);
      sfx.turn();
    }
  } else {
    app.mode = 'enemy';
    app.reachable = null;
    app.showDanger = true;
    app.hint = `${current.name} is acting for the Ashen Company…`;
    announce(`Enemy turn: ${current.name}.`);
    if (sideChanged || first) {
      showBanner('ENEMY TURN', 'The Ashen Company moves', '#ff9a8a', 1100);
      sfx.enemyTurn();
    }
    if (!app.frozen) after(sideChanged ? 780 : 420, () => runEnemyTurn(current));
  }
}

function finishMission() {
  const game = app.game;
  app.mode = 'over';
  app.reachable = null;
  app.path = null;
  app.forecastTargetId = null;
  app.rating = missionRating(game);
  if (game.winner === 'player') {
    if (!app.campaignDone.includes(game.missionIndex)) app.campaignDone.push(game.missionIndex);
    app.unlocked = Math.max(app.unlocked, Math.min(MISSIONS.length - 1, game.missionIndex + 1));
    saveProgress();
    showBanner('VICTORY!', game.mission.objective + ' — complete', '#ffd23c', 1700);
    sfx.victory();
    spawnParticles(5, 4, '#ffd23c', 26);
    spawnParticles(7, 4, '#ff9a3c', 26);
  } else {
    showBanner('DEFEAT', 'The banner falls…', '#ff9a8a', 1700);
    sfx.defeat();
  }
  announce(game.winner === 'player' ? 'Victory!' : 'Defeat.');
  if (app.frozen) app.showEnd = true;
  else after(1500, () => { app.showEnd = true; });
}

function advanceTurn() {
  const game = app.game;
  if (game.over) {
    finishMission();
    return;
  }
  endUnitTurn(game);
  syncTurn(false);
}

// ------------------------------------------------------------- animation ---

function animateMove(unit, path, done) {
  if (!path || path.length <= 1) {
    if (path && path.length === 1) moveUnit(app.game, unit, path[0].x, path[0].y);
    done();
    return;
  }
  app.mode = 'anim';
  app.anim = { type: 'move', unit, path, step: 0, t: 0, stepDur: 135, done };
  sfx.move();
}

function updateAnim(dt) {
  const anim = app.anim;
  if (!anim) return;
  if (anim.type === 'move') {
    anim.t += dt;
    const from = anim.path[anim.step];
    const to = anim.path[anim.step + 1];
    const frac = Math.min(1, anim.t / anim.stepDur);
    const unit = anim.unit;
    unit.x = from.x; unit.y = from.y;
    app.unitOffsets.set(unit.id, {
      x: (to.x - from.x) * BOARD.tile * frac,
      y: (to.y - from.y) * BOARD.tile * frac,
    });
    if (frac >= 1) {
      anim.step++;
      anim.t = 0;
      sfx.step();
      if (anim.step >= anim.path.length - 1) {
        const end = anim.path[anim.path.length - 1];
        app.unitOffsets.delete(unit.id);
        app.anim = null;
        moveUnit(app.game, unit, end.x, end.y);
        anim.done();
      }
    }
  } else if (anim.type === 'lunge') {
    anim.t += dt;
    const frac = Math.min(1, anim.t / anim.dur);
    const swing = Math.sin(frac * Math.PI);
    app.unitOffsets.set(anim.unit.id, {
      x: anim.dx * swing, y: anim.dy * swing,
    });
    if (frac >= 1) {
      app.unitOffsets.delete(anim.unit.id);
      app.anim = null;
      anim.done();
    }
  }
}

function lunge(attacker, defender, done) {
  const dx = Math.sign(defender.x - attacker.x) * 20;
  const dy = Math.sign(defender.y - attacker.y) * 14;
  app.anim = { type: 'lunge', unit: attacker, dx, dy, t: 0, dur: 260, done };
}

// Present resolved combat events: floaters, particles, shake, sounds.
function presentEvents(events, attacker) {
  let delay = 0;
  for (const ev of events) {
    const at = delay;
    after(at, () => {
      if (ev.type === 'strike' || ev.type === 'counter') {
        if (ev.hit) {
          addFloater(ev.x, ev.y, `-${ev.damage}${ev.crit ? ' CRIT!' : ''}`,
            ev.crit ? '#ffd23c' : '#ff7a5c', ev.crit);
          spawnParticles(ev.x, ev.y, ev.nova ? '#ff9a3c' : '#ffb98a', ev.crit ? 22 : 13);
          if (ev.crit) { sfx.crit(); app.shake = 1; } else sfx.hit();
        } else {
          addFloater(ev.x, ev.y, 'MISS', '#bfe8ff', false);
          sfx.miss();
        }
      } else if (ev.type === 'heal') {
        addFloater(ev.x, ev.y, `+${ev.amount}`, '#8ae063', true);
        spawnParticles(ev.x, ev.y, '#a8e063', 16);
        sfx.heal();
      } else if (ev.type === 'guard') {
        addFloater(ev.x, ev.y, '+3 DEF', '#bfe8ff', false);
        spawnParticles(ev.x, ev.y, '#9ad8ff', 8);
      } else if (ev.type === 'death') {
        addFloater(ev.x, ev.y, '☠', '#ffd23c', true);
        spawnParticles(ev.x, ev.y, '#ffd98a', 24);
        sfx.death();
        app.shake = Math.max(app.shake, 0.7);
      }
    });
    if (ev.type === 'strike') delay += 420;
    if (ev.type === 'counter') delay += 420;
  }
  void attacker;
  return delay;
}

// ---------------------------------------------------------- player flow ----

function playerCurrent() {
  const current = currentUnit(app.game);
  return current && current.side === 'player' && !app.game.over ? current : null;
}

function openForecast(attacker, defender, opts) {
  app.returnMode = app.mode === 'forecast' ? app.returnMode : app.mode;
  app.mode = 'forecast';
  app.forecastTargetId = defender.id;
  app.forecastOpts = opts || null;
  app.cursor = { x: defender.x, y: defender.y };
  sfx.select();
}

function closeForecast() {
  app.forecastTargetId = null;
  app.forecastOpts = null;
  app.splashTiles = null;
  app.mode = app.returnMode === 'forecast' ? 'move' : app.returnMode;
  if (app.mode === 'move') {
    const current = playerCurrent();
    if (current && !current.hasMoved) app.reachable = reachableTiles(app.game, current);
  }
}

function afterPlayerMove(unit) {
  if (app.game.over) { finishMission(); return; }
  app.mode = 'action';
  app.reachable = null;
  app.path = null;
  app.previewPos = null;
  const c = classData(unit.kind, 'player');
  app.hint = `${unit.name} is in position. Click a red-ringed enemy to forecast, `
    + `use ✦ ${c.ability} (Q), or End Turn (E) to wait. Esc undoes the move.`;
  announce(`${unit.name} moved. Choose an action.`);
}

function confirmForecast() {
  const game = app.game;
  const attacker = playerCurrent();
  const defender = unitById(game, app.forecastTargetId);
  if (!attacker || !defender) return;
  const opts = app.forecastOpts || {};
  app.mode = 'anim';
  app.forecastTargetId = null;
  const finish = () => after(650, advanceTurn);
  if (opts.novaTile) {
    playAttackSound('mage');
    spawnParticles(opts.novaTile.x, opts.novaTile.y, '#ff9a3c', 34);
    app.shake = 0.8;
    const events = resolveNova(game, attacker, opts.novaTile.x, opts.novaTile.y);
    app.splashTiles = null;
    app.forecastOpts = null;
    presentEvents(events, attacker);
    finish();
    return;
  }
  playAttackSound(attacker.kind);
  lunge(attacker, defender, () => {
    const events = resolveAttack(game, attacker, defender, opts);
    app.forecastOpts = null;
    const wait = presentEvents(events, attacker);
    const counter = events.find((e) => e.type === 'counter');
    if (counter && defender.alive) {
      after(360, () => { if (!app.anim) lunge(defender, attacker, () => {}); });
    }
    after(Math.max(650, wait + 250), advanceTurn);
    void finish;
  });
}

function useAbility() {
  const game = app.game;
  const unit = playerCurrent();
  if (!unit || app.mode === 'anim' || app.mode === 'forecast') return;
  if (app.abilityUsed) {
    app.hint = `${unit.name} already used their ability this turn.`;
    sfx.error();
    return;
  }
  const c = classData(unit.kind, 'player');
  if (c.abilityKind === 'guard') {
    app.mode = 'anim';
    const events = resolveGuard(game, unit);
    app.abilityUsed = true;
    sfx.guard();
    presentEvents(events, unit);
    after(800, advanceTurn);
  } else if (c.abilityKind === 'smoke') {
    unit.smoke = 45;
    app.abilityUsed = true;
    app.bonusMove = true;
    sfx.smoke();
    addFloater(unit.x, unit.y, 'SMOKE!', '#dfe9f2', false);
    spawnParticles(unit.x, unit.y, '#cfd8dc', 18);
    logEvent(game, `${unit.name} vanishes into a Smoke Veil (+45 evade) and slips away.`);
    app.mode = 'move';
    unit.hasMoved = false;
    unit.startX = unit.x; unit.startY = unit.y;
    app.reachable = reachableTiles(game, unit, Math.ceil(unit.move / 2));
    app.hint = 'Smoke Veil! Ren may move again (half move) — then attack or End Turn.';
  } else if (c.abilityKind === 'heal') {
    app.mode = 'ability';
    app.healTargetIds = livingUnits(game, 'player')
      .filter((u) => manhattan(u.x, u.y, unit.x, unit.y) <= 2)
      .map((u) => u.id);
    app.hint = '✦ Mend: click a green-ringed ally within range 2 to restore 13 HP.';
    sfx.select();
  } else if (c.abilityKind === 'pierce') {
    app.mode = 'ability';
    app.hint = '✦ Piercing Shot: click an enemy at range 2–4. +2 ATK, ignores Pinewood.';
    sfx.select();
  } else if (c.abilityKind === 'nova') {
    app.mode = 'ability';
    app.hint = '✦ Ember Nova: click a tile at range 2–3. Full damage at centre, half beside it.';
    sfx.select();
  }
}

function abilityTileClick(unit, x, y) {
  const game = app.game;
  const c = classData(unit.kind, 'player');
  const target = unitAt(game, x, y);
  if (c.abilityKind === 'heal') {
    if (target && app.healTargetIds && app.healTargetIds.includes(target.id)) {
      if (target.hp >= target.maxHp) {
        app.hint = `${target.name} is already at full HP.`;
        sfx.error();
        return;
      }
      app.mode = 'anim';
      app.healTargetIds = null;
      app.abilityUsed = true;
      const events = resolveHeal(game, unit, target);
      presentEvents(events, unit);
      after(850, advanceTurn);
    } else {
      app.hint = 'Mend reaches allies within range 2 (green rings). Esc to go back.';
      sfx.error();
    }
    return;
  }
  if (c.abilityKind === 'pierce') {
    const d = manhattan(unit.x, unit.y, x, y);
    if (target && target.side === 'enemy' && d >= 2 && d <= 4) {
      openForecast(unit, target, {
        atkBonus: 2, ignoreTerrain: true,
        label: '✦  PIERCING SHOT — ignores Pinewood',
        confirmLabel: '✦ Loose!',
      });
    } else {
      app.hint = 'Piercing Shot needs an enemy at range 2–4. Esc to go back.';
      sfx.error();
    }
    return;
  }
  if (c.abilityKind === 'nova') {
    const d = manhattan(unit.x, unit.y, x, y);
    if (d < 2 || d > 3) {
      app.hint = 'Ember Nova lands at range 2–3. Esc to go back.';
      sfx.error();
      return;
    }
    const splash = [{ x, y }, { x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 }]
      .filter((t) => t.x >= 0 && t.y >= 0 && t.x < BOARD.cols && t.y < BOARD.rows);
    const centre = unitAt(game, x, y);
    const victims = splash.map((t) => unitAt(game, t.x, t.y))
      .filter((u) => u && u.side === 'enemy');
    if (!victims.length) {
      app.hint = 'No enemy in that Nova — pick a tile beside (or on) a foe.';
      sfx.error();
      return;
    }
    app.splashTiles = splash;
    const shown = centre && centre.side === 'enemy' ? centre : victims[0];
    openForecast(unit, shown, {
      label: '✦  EMBER NOVA — splash deals half beside the centre',
      confirmLabel: '✦ Unleash Nova',
      novaTile: { x, y },
    });
  }
}

function onTileClick(x, y) {
  if (app.screen !== 'battle' || app.helpOpen || app.game.over) return;
  if (app.mode === 'anim' || app.mode === 'enemy') return;
  const game = app.game;
  const unit = playerCurrent();
  app.cursor = { x, y };
  if (!unit) return;
  const target = unitAt(game, x, y);

  if (app.mode === 'forecast') {
    if (target && target.id === app.forecastTargetId) confirmForecast();
    else closeForecast();
    return;
  }
  if (app.mode === 'ability') {
    abilityTileClick(unit, x, y);
    return;
  }

  // Attack straight from where the unit stands (move or action mode).
  if (target && target.side === 'enemy') {
    if (canAttackFrom(game, unit, unit.x, unit.y, target)) {
      openForecast(unit, target, null);
    } else {
      app.inspectedId = target.id;
      const d = manhattan(unit.x, unit.y, x, y);
      app.hint = `${target.name} is ${d} tiles away — ${unit.name}'s range is `
        + `${unit.rangeMin}–${unit.rangeMax}. Move into the red ring first.`;
      sfx.error();
    }
    return;
  }
  if (target && target.id !== unit.id) {
    app.inspectedId = target.id;
    sfx.select();
    return;
  }

  if (app.mode === 'move') {
    if (x === unit.x && y === unit.y) {
      afterPlayerMove(unit);
      return;
    }
    if (app.reachable && app.reachable.has(`${x},${y}`)) {
      const path = pathTo(app.reachable, x, y);
      app.path = null;
      app.previewPos = null;
      animateMove(unit, path, () => afterPlayerMove(unit));
    } else {
      app.hint = `Out of reach — ${unit.name} moves ${unit.move} `
        + '(Pinewood and hills cost 2, river and ruins block).';
      sfx.error();
    }
    return;
  }
  if (app.mode === 'action') {
    app.hint = `${unit.name} has moved. Attack, use ✦ ${classData(unit.kind, 'player').ability}, `
      + 'End Turn (E), or Esc to undo the move.';
  }
}

function onHover(x, y) {
  if (app.screen !== 'battle' || app.helpOpen) return;
  app.cursor = { x, y };
  const game = app.game;
  const unit = playerCurrent();
  if (app.mode === 'move' && unit && app.reachable) {
    if (app.reachable.has(`${x},${y}`)) {
      app.path = pathTo(app.reachable, x, y);
      app.previewPos = { x, y };
    } else {
      app.path = null;
      app.previewPos = null;
    }
  }
  if (app.mode !== 'forecast') {
    const occ = unitAt(game, x, y);
    app.inspectedId = occ && (!unit || occ.id !== unit.id) ? occ.id : null;
  }
}

function onCancel() {
  if (app.helpOpen) { app.helpOpen = false; return; }
  if (app.screen !== 'battle' || app.mode === 'anim' || app.mode === 'enemy') return;
  const unit = playerCurrent();
  if (app.mode === 'forecast') { closeForecast(); sfx.cursor(); return; }
  if (app.mode === 'ability' || app.mode === 'target') {
    app.healTargetIds = null;
    app.mode = unit && unit.hasMoved ? 'action' : 'move';
    if (app.mode === 'move' && unit) app.reachable = reachableTiles(app.game, unit);
    sfx.cursor();
    return;
  }
  if (app.mode === 'action' && unit && unit.hasMoved && !app.abilityUsed) {
    undoMove(app.game, unit);
    app.mode = 'move';
    app.reachable = reachableTiles(app.game, unit);
    app.cursor = { x: unit.x, y: unit.y };
    app.hint = `Move undone. ${unit.name} may choose another tile.`;
    sfx.cursor();
    return;
  }
  app.inspectedId = null;
}

function onButton(id) {
  if (id === 'help') { app.helpOpen = !app.helpOpen; sfx.select(); return; }
  if (id === 'close-help') { app.helpOpen = false; sfx.select(); return; }
  if (id === 'mute') {
    app.muted = toggleMute();
    app.hint = app.muted ? 'Sound off (M to unmute).' : 'Sound on.';
    return;
  }
  if (app.helpOpen) return;
  if (id.startsWith('mission-')) {
    const index = Number(id.split('-')[1]);
    sfx.turn();
    startMission(index);
    return;
  }
  if (id === 'next-mission') { sfx.turn(); startMission(app.game.missionIndex + 1); return; }
  if (id === 'retry') { sfx.turn(); startMission(app.game.missionIndex); return; }
  if (id === 'to-title') {
    app.screen = 'title';
    app.showEnd = false;
    app.game = createGame(0, seed);
    sfx.select();
    return;
  }
  if (app.screen !== 'battle' || app.game.over) return;
  if (id === 'confirm' && app.mode === 'forecast') { confirmForecast(); return; }
  if (id === 'cancel' && app.mode === 'forecast') { closeForecast(); return; }
  const unit = playerCurrent();
  if (!unit || app.mode === 'anim' || app.mode === 'enemy') return;
  if (id === 'endturn') {
    logEvent(app.game, `${unit.name} waits, banner high.`);
    sfx.cursor();
    advanceTurn();
  } else if (id === 'attack') {
    const foesInRange = livingUnits(app.game, 'enemy')
      .filter((f) => canAttackFrom(app.game, unit, unit.x, unit.y, f));
    if (!foesInRange.length) {
      app.hint = `No enemy in ${unit.name}'s range ${unit.rangeMin}–${unit.rangeMax} from here — move first.`;
      sfx.error();
      return;
    }
    app.mode = 'target';
    app.hint = `⚔ ${unit.name}: click a red-ringed enemy to see the forecast.`;
    sfx.select();
  } else if (id === 'ability') {
    useAbility();
  }
}

// ----------------------------------------------------------- enemy flow ----

function runEnemyTurn(unit) {
  const game = app.game;
  if (game.over || app.screen !== 'battle') return;
  const current = currentUnit(game);
  if (!current || current.id !== unit.id || !unit.alive) { syncTurn(false); return; }
  app.enemyRunning = true;
  const plan = chooseEnemyAction(game, unit);
  const reachable = reachableTiles(game, unit);
  const path = plan.moveTo ? pathTo(reachable, plan.moveTo.x, plan.moveTo.y) : null;

  const strike = () => {
    if (game.over) { finishMission(); return; }
    const target = plan.targetId ? unitById(game, plan.targetId) : null;
    if (target && target.alive && canAttackFrom(game, unit, unit.x, unit.y, target)) {
      app.inspectedId = unit.id;
      app.cursor = { x: target.x, y: target.y };
      playAttackSound(unit.kind);
      lunge(unit, target, () => {
        const events = resolveAttack(game, unit, target, null);
        const wait = presentEvents(events, unit);
        const counter = events.find((e) => e.type === 'counter');
        if (counter && target.alive) {
          after(360, () => { if (!app.anim) lunge(target, unit, () => {}); });
        }
        after(Math.max(700, wait + 300), () => {
          app.enemyRunning = false;
          advanceTurn();
        });
      });
    } else {
      if (plan.reason === 'advance') {
        logEvent(game, `${unit.name} advances through the dusk.`);
      }
      after(380, () => {
        app.enemyRunning = false;
        advanceTurn();
      });
    }
  };

  if (path && path.length > 1) {
    app.mode = 'anim';
    animateMove(unit, path, () => {
      app.mode = 'enemy';
      after(220, strike);
    });
  } else {
    after(240, strike);
  }
}

// ----------------------------------------------------------------- input ---

attachInput(canvas, app, {
  onHover,
  onTileClick,
  onButton,
  onCancel,
  onOutsideClick() {},
  onCursorMove(dx, dy) {
    if (app.screen !== 'battle' || app.helpOpen) return;
    const nx = Math.max(0, Math.min(BOARD.cols - 1, app.cursor.x + dx));
    const ny = Math.max(0, Math.min(BOARD.rows - 1, app.cursor.y + dy));
    onHover(nx, ny);
    sfx.cursor();
  },
  onConfirm() {
    if (app.helpOpen) { app.helpOpen = false; return; }
    if (app.screen === 'title') { startMission(Math.min(app.unlocked, MISSIONS.length - 1)); return; }
    if (app.game.over && app.showEnd) {
      onButton(app.game.winner === 'player' && app.game.missionIndex < MISSIONS.length - 1
        ? 'next-mission' : 'retry');
      return;
    }
    if (app.mode === 'forecast') { confirmForecast(); return; }
    onTileClick(app.cursor.x, app.cursor.y);
  },
  onCycleUnit() {
    if (app.screen !== 'battle') return;
    const heroes = livingUnits(app.game, 'player');
    if (!heroes.length) return;
    const idx = heroes.findIndex((h) => h.id === app.inspectedId);
    const next = heroes[(idx + 1) % heroes.length];
    app.inspectedId = next.id;
    app.cursor = { x: next.x, y: next.y };
    sfx.select();
  },
  onToggleDanger() {
    app.dangerToggle = !app.dangerToggle;
    app.showDanger = app.dangerToggle || app.mode === 'enemy';
    app.hint = app.dangerToggle
      ? 'Danger zone on: red wash = tiles the Ashen can strike from where they stand.'
      : 'Danger zone off (G to show).';
  },
});

// ------------------------------------------------------------------- loop --

let lastTimestamp = performance.now();

function frame(now) {
  const dt = Math.min(50, now - lastTimestamp);
  lastTimestamp = now;
  if (!app.frozen) {
    app.time += dt;
    // Timers.
    const due = app.timers.filter((t) => t.at <= app.time);
    app.timers = app.timers.filter((t) => t.at > app.time);
    for (const t of due) t.fn();
    updateAnim(dt);
    // Floaters and particles.
    for (const f of app.floaters) f.t += dt / 1150;
    app.floaters = app.floaters.filter((f) => f.t < 1);
    for (const p of app.particles) {
      p.t += dt / 800;
      p.x += p.vx * dt * 0.06;
      p.y += p.vy * dt * 0.06;
      p.vy += dt * 0.0012;
    }
    app.particles = app.particles.filter((p) => p.t < 1);
    if (app.banner) {
      app.banner.t += dt / app.banner.dur;
      if (app.banner.t >= 1) app.banner = null;
    }
    if (app.shake > 0) app.shake = Math.max(0, app.shake - dt / 320);
  }
  app.muted = isMuted();
  drawScene(ctx, app);
  requestAnimationFrame(frame);
}

// Boot: title screen, or a frozen screenshot pose.
if (shotName) {
  startMission(shotMissionIndex(shotName));
  app.timers = [];
  app.banner = null;
  applyShot(app, shotName);
  app.time = 1200;
} else {
  app.screen = 'title';
  announce('Ember Banner. Choose a battle to begin.');
}
requestAnimationFrame(frame);
