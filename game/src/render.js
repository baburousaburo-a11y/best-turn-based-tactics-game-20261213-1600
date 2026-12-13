// Ember Banner — scene rendering. Draws the board, overlays (move range, attack
// range, path, danger zone), units with HP bars, the initiative turn-order queue,
// objective and forecast panels, action buttons, banners, title/help/end screens.
// Buttons drawn here are registered on app.buttons so input.js can click them.

import { BOARD, HELP_LINES, MISSIONS, PANEL, VIEW, classData, terrainAt, terrainCharAt } from './config.js';
import { drawEmberMotes, drawPortrait, drawTerrainTile, drawUnitFigure, roundRect } from './art.js';
import {
  attackTilesFrom, currentUnit, dangerTiles, forecast, livingUnits, unitAt, unitById,
} from './state.js';

export const FONT_UI = '"Trebuchet MS", Verdana, sans-serif';
export const FONT_TITLE = 'Georgia, "Times New Roman", serif';

export function tileCenter(x, y) {
  return {
    x: BOARD.x + x * BOARD.tile + BOARD.tile / 2,
    y: BOARD.y + y * BOARD.tile + BOARD.tile / 2,
  };
}

export function tileAtPixel(px, py) {
  const x = Math.floor((px - BOARD.x) / BOARD.tile);
  const y = Math.floor((py - BOARD.y) / BOARD.tile);
  if (x < 0 || y < 0 || x >= BOARD.cols || y >= BOARD.rows) return null;
  return { x, y };
}

function text(ctx, str, x, y, size, color, opts) {
  const o = opts || {};
  ctx.font = `${o.weight || ''} ${size}px ${o.font || FONT_UI}`.trim();
  ctx.textAlign = o.align || 'left';
  ctx.textBaseline = o.baseline || 'alphabetic';
  if (o.shadow) {
    ctx.fillStyle = 'rgba(6,14,18,0.75)';
    ctx.fillText(str, x + 1.5, y + 1.5);
  }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.textAlign = 'left';
  return ctx.measureText(str).width;
}

function wrapText(ctx, str, x, y, maxWidth, lineHeight, size, color, opts) {
  const o = opts || {};
  ctx.font = `${o.weight || ''} ${size}px ${o.font || FONT_UI}`.trim();
  const words = String(str).split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, cy, size, color, o);
      line = word;
      cy += lineHeight;
    } else line = trial;
  }
  if (line) text(ctx, line, x, cy, size, color, o);
  return cy + lineHeight;
}

function panelBox(ctx, x, y, w, h, opts) {
  const o = opts || {};
  ctx.save();
  if (o.shadow !== false) {
    ctx.fillStyle = 'rgba(4,10,14,0.45)';
    roundRect(ctx, x + 3, y + 4, w, h, o.r || 12);
    ctx.fill();
  }
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, o.top || 'rgba(28,48,58,0.96)');
  g.addColorStop(1, o.bottom || 'rgba(16,30,40,0.97)');
  ctx.fillStyle = g;
  roundRect(ctx, x, y, w, h, o.r || 12);
  ctx.fill();
  ctx.strokeStyle = o.border || 'rgba(255,201,120,0.45)';
  ctx.lineWidth = o.lineWidth || 1.6;
  ctx.stroke();
  ctx.restore();
}

function registerButton(app, id, x, y, w, h) {
  app.buttons.push({ id, x, y, w, h });
}

export function drawButton(ctx, app, id, x, y, w, h, label, opts) {
  const o = opts || {};
  const hovered = app.mouse && app.mouse.x >= x && app.mouse.x <= x + w
    && app.mouse.y >= y && app.mouse.y <= y + h;
  ctx.save();
  if (o.disabled) ctx.globalAlpha = 0.42;
  const g = ctx.createLinearGradient(x, y, x, y + h);
  if (o.primary) {
    g.addColorStop(0, hovered ? '#e87a3c' : '#d9632e');
    g.addColorStop(1, '#a83f1d');
  } else if (o.active) {
    g.addColorStop(0, '#3e7a86');
    g.addColorStop(1, '#27555f');
  } else {
    g.addColorStop(0, hovered ? '#3a5a68' : '#2c4654');
    g.addColorStop(1, '#1d323e');
  }
  ctx.fillStyle = g;
  roundRect(ctx, x, y, w, h, 9);
  ctx.fill();
  ctx.strokeStyle = o.primary ? '#ffd98a' : 'rgba(255,217,138,0.55)';
  ctx.lineWidth = o.active || hovered ? 2.2 : 1.4;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, o.size || 15, '#fff6e0',
    { align: 'center', baseline: 'middle', weight: 'bold', shadow: true });
  ctx.restore();
  if (!o.disabled) registerButton(app, id, x, y, w, h);
}

function hpBar(ctx, x, y, w, unit, h) {
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = 'rgba(8,16,20,0.78)';
  roundRect(ctx, x - 1, y - 1, w + 2, (h || 7) + 2, 4);
  ctx.fill();
  ctx.fillStyle = frac > 0.5 ? '#7ac74f' : frac > 0.28 ? '#e8b13c' : '#e05252';
  if (frac > 0) {
    roundRect(ctx, x, y, Math.max(4, w * frac), h || 7, 3);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(x, y, w * frac, 2);
}

function shortName(unit) {
  if (unit.kind === 'captain') return 'Vex';
  if (unit.side === 'player') return unit.name;
  if (unit.kind === 'cinder') return 'Cinder';
  return unit.name.replace('Ash ', '').replace('Ember ', '');
}

// ---------------------------------------------------------------- board ----

function drawBoard(ctx, app) {
  const game = app.game;
  const { x: bx, y: by, tile, cols, rows } = BOARD;
  // Board frame with a warm wooden edge.
  ctx.save();
  ctx.fillStyle = 'rgba(4,10,14,0.5)';
  roundRect(ctx, bx - 8, by - 4, cols * tile + 16, rows * tile + 16, 14);
  ctx.fill();
  ctx.fillStyle = '#4a3421';
  roundRect(ctx, bx - 7, by - 7, cols * tile + 14, rows * tile + 14, 13);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,201,120,0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.rect(bx, by, cols * tile, rows * tile);
  ctx.clip();

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      drawTerrainTile(ctx, terrainCharAt(game.map, x, y),
        bx + x * tile, by + y * tile, tile, x, y, app.time);
    }
  }

  const current = currentUnit(game);
  const selected = app.selectedId ? unitById(game, app.selectedId) : current;

  // Danger zone (enemy strike tiles) — shown on enemy turns / with D held.
  if (app.showDanger && !game.over) {
    for (const t of dangerTiles(game, 'enemy')) {
      ctx.fillStyle = 'rgba(255, 92, 60, 0.26)';
      ctx.fillRect(bx + t.x * tile + 2, by + t.y * tile + 2, tile - 4, tile - 4);
    }
  }

  // Movement range: blue wash that never hides the terrain.
  if (app.reachable && (app.mode === 'move' || app.mode === 'forecast')) {
    for (const node of app.reachable.values()) {
      const px = bx + node.x * tile;
      const py = by + node.y * tile;
      ctx.fillStyle = node.cost === 0 ? 'rgba(120,220,255,0.34)' : 'rgba(64,156,255,0.34)';
      ctx.fillRect(px + 2, py + 2, tile - 4, tile - 4);
      ctx.strokeStyle = 'rgba(160,220,255,0.75)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(px + 3, py + 3, tile - 6, tile - 6);
      if (node.cost > 0) {
        text(ctx, String(node.cost), px + tile - 7, py + tile - 6, 12,
          'rgba(230,246,255,0.95)', { align: 'right', weight: 'bold', shadow: true });
      }
    }
  }

  // Attack range from the acting unit's tile: red ring tiles.
  if (selected && selected.alive && !game.over
    && (app.mode === 'move' || app.mode === 'action' || app.mode === 'target' || app.mode === 'forecast')
    && selected.side === 'player' && current && selected.id === current.id) {
    const from = app.previewPos || { x: selected.x, y: selected.y };
    for (const t of attackTilesFrom(game, selected, from.x, from.y)) {
      if (app.reachable && app.reachable.has(`${t.x},${t.y}`) && app.mode === 'move') {
        // overlap tile: keep blue, add red corner ticks
        ctx.strokeStyle = 'rgba(255,96,80,0.9)';
        ctx.lineWidth = 2.4;
        const px = bx + t.x * tile; const py = by + t.y * tile;
        ctx.beginPath();
        ctx.moveTo(px + 4, py + 14); ctx.lineTo(px + 4, py + 4); ctx.lineTo(px + 14, py + 4);
        ctx.moveTo(px + tile - 14, py + tile - 4); ctx.lineTo(px + tile - 4, py + tile - 4);
        ctx.lineTo(px + tile - 4, py + tile - 14);
        ctx.stroke();
        continue;
      }
      ctx.fillStyle = 'rgba(255, 70, 55, 0.30)';
      ctx.fillRect(bx + t.x * tile + 2, by + t.y * tile + 2, tile - 4, tile - 4);
      ctx.strokeStyle = 'rgba(255,120,100,0.8)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(bx + t.x * tile + 3, by + t.y * tile + 3, tile - 6, tile - 6);
    }
  }

  // Ability splash preview (Ember Nova) / heal targets.
  if (app.splashTiles) {
    for (const t of app.splashTiles) {
      ctx.fillStyle = 'rgba(255, 160, 60, 0.42)';
      ctx.fillRect(bx + t.x * tile + 2, by + t.y * tile + 2, tile - 4, tile - 4);
      ctx.strokeStyle = '#ffb347';
      ctx.lineWidth = 2.4;
      ctx.strokeRect(bx + t.x * tile + 4, by + t.y * tile + 4, tile - 8, tile - 8);
    }
  }

  // Path preview to the cursor.
  if (app.path && app.path.length > 1 && (app.mode === 'move' || app.mode === 'forecast')) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,240,200,0.95)';
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.setLineDash([1, 9]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    app.path.forEach((p, i) => {
      const c = tileCenter(p.x, p.y);
      if (i === 0) ctx.moveTo(c.x, c.y);
      else ctx.lineTo(c.x, c.y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    const end = tileCenter(app.path[app.path.length - 1].x, app.path[app.path.length - 1].y);
    ctx.fillStyle = '#fff0c0';
    ctx.beginPath();
    ctx.arc(end.x, end.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#a86a1d';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  // Coordinate labels in the corners.
  ctx.fillStyle = 'rgba(255,246,224,0.55)';
  ctx.font = `bold 10px ${FONT_UI}`;
  for (let x = 0; x < cols; x++) ctx.fillText('ABCDEFGHIJKL'[x], bx + x * tile + 4, by + 12);
  for (let y = 0; y < rows; y++) ctx.fillText(String(y + 1), bx + 4, by + y * tile + tile - 5);

  drawUnits(ctx, app, current, selected);

  // Cursor brackets.
  if (app.cursor && app.screen === 'battle' && !game.over) {
    const px = bx + app.cursor.x * tile;
    const py = by + app.cursor.y * tile;
    const pulse = 2 + Math.sin(app.time * 0.006) * 1.4;
    ctx.strokeStyle = '#ffd23c';
    ctx.lineWidth = 3;
    const L = 15;
    ctx.beginPath();
    ctx.moveTo(px + pulse, py + pulse + L); ctx.lineTo(px + pulse, py + pulse); ctx.lineTo(px + pulse + L, py + pulse);
    ctx.moveTo(px + tile - pulse - L, py + pulse); ctx.lineTo(px + tile - pulse, py + pulse); ctx.lineTo(px + tile - pulse, py + pulse + L);
    ctx.moveTo(px + tile - pulse, py + tile - pulse - L); ctx.lineTo(px + tile - pulse, py + tile - pulse); ctx.lineTo(px + tile - pulse - L, py + tile - pulse);
    ctx.moveTo(px + pulse + L, py + tile - pulse); ctx.lineTo(px + pulse, py + tile - pulse); ctx.lineTo(px + pulse, py + tile - pulse - L);
    ctx.stroke();
  }

  // Floating damage / heal numbers.
  for (const f of app.floaters) {
    const c = tileCenter(f.x, f.y);
    const rise = f.t * 34;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - f.t * 0.85);
    ctx.font = `bold ${f.big ? 34 : 26}px ${FONT_TITLE}`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(10,16,20,0.9)';
    ctx.strokeText(f.text, c.x, c.y - 26 - rise);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, c.x, c.y - 26 - rise);
    ctx.restore();
  }

  // Particles (ember bursts, heal sparkles).
  for (const p of app.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - p.t);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore(); // un-clip
}

function drawUnits(ctx, app, current, selected) {
  const game = app.game;
  const sorted = game.units.filter((u) => u.alive).slice().sort((a, b) => a.y - b.y);
  for (const unit of sorted) {
    const c = tileCenter(unit.x, unit.y);
    const off = app.unitOffsets.get(unit.id) || { x: 0, y: 0 };
    const cx = c.x + off.x;
    const cy = c.y + off.y + 4;
    const isCurrent = current && unit.id === current.id;
    const isSelected = selected && unit.id === selected.id;
    const isTarget = app.forecastTargetId === unit.id;

    // Side ring on the ground.
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy + 26, 27, 10, 0, 0, Math.PI * 2);
    ctx.fillStyle = unit.side === 'player' ? 'rgba(46,160,170,0.4)' : 'rgba(200,70,55,0.42)';
    ctx.fill();
    ctx.strokeStyle = unit.side === 'player' ? '#5ad0dc' : '#ff8a70';
    ctx.lineWidth = isCurrent ? 3.4 : 2;
    ctx.stroke();
    ctx.restore();

    if (isCurrent && !game.over) {
      const pulse = 30 + Math.sin(app.time * 0.007) * 3;
      ctx.strokeStyle = 'rgba(255,210,60,0.95)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 26, pulse, pulse * 0.38, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Bouncing chevron.
      const bounce = Math.abs(Math.sin(app.time * 0.005)) * 6;
      ctx.fillStyle = '#ffd23c';
      ctx.beginPath();
      ctx.moveTo(cx - 9, cy - 58 - bounce);
      ctx.lineTo(cx + 9, cy - 58 - bounce);
      ctx.lineTo(cx, cy - 46 - bounce);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,55,10,0.9)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    if (isTarget) {
      ctx.strokeStyle = '#ff5040';
      ctx.lineWidth = 3.2;
      const r = 30 + Math.sin(app.time * 0.01) * 2;
      for (const a of [0.4, 1.97, 3.54, 5.11]) {
        ctx.beginPath();
        ctx.arc(cx, cy - 4, r, a, a + 0.75);
        ctx.stroke();
      }
    }
    if (app.healTargetIds && app.healTargetIds.includes(unit.id)) {
      ctx.strokeStyle = '#8ae063';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 26, 30, 11, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    const dim = unit.acted && !isCurrent && !game.over;
    drawUnitFigure(ctx, unit, cx, cy, 58, {
      dim,
      bob: isCurrent ? app.time * 0.006 : 0,
    });

    // Status pips: guard shield / smoke.
    if (unit.guard > 0) {
      ctx.fillStyle = '#3e7ab8';
      ctx.beginPath();
      ctx.moveTo(cx - 38, cy - 44);
      ctx.lineTo(cx - 24, cy - 44);
      ctx.lineTo(cx - 24, cy - 34);
      ctx.quadraticCurveTo(cx - 31, cy - 26, cx - 38, cy - 34);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#bfe8ff';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      text(ctx, '+', cx - 31, cy - 33, 12, '#fff6e0', { align: 'center', weight: 'bold' });
    }
    if (unit.smoke > 0) {
      ctx.fillStyle = 'rgba(223,233,242,0.9)';
      for (const [ox, oy, r] of [[22, -36, 7], [30, -39, 9], [38, -36, 7]]) {
        ctx.beginPath();
        ctx.arc(cx + ox, cy + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (dim) {
      ctx.fillStyle = 'rgba(20,36,44,0.85)';
      ctx.beginPath();
      ctx.arc(cx + 24, cy - 38, 9, 0, Math.PI * 2);
      ctx.fill();
      text(ctx, '✓', cx + 24, cy - 33, 13, '#9ad8a8', { align: 'center', weight: 'bold' });
    }

    // HP bar + number under the figure.
    hpBar(ctx, cx - 23, cy + 31, 40, unit, 7);
    text(ctx, String(unit.hp), cx + 20, cy + 38, 12,
      unit.hp <= unit.maxHp * 0.3 ? '#ff9a8a' : '#fff6e0',
      { weight: 'bold', shadow: true });
    // Class glyph chip.
    const cd = classData(unit.kind, unit.side);
    ctx.fillStyle = unit.side === 'player' ? 'rgba(24,80,88,0.92)' : 'rgba(96,36,32,0.92)';
    ctx.beginPath();
    ctx.arc(cx - 25, cy - 36, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = cd.trim;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    text(ctx, cd.glyph, cx - 25, cy - 32, 11, '#fff6e0', { align: 'center', weight: 'bold' });
    void isSelected;
  }
}

// ---------------------------------------------------------------- panels ---

function drawTopBar(ctx, app) {
  const game = app.game;
  panelBox(ctx, 16, 10, VIEW.width - 32, 48, { r: 12 });
  text(ctx, '⚑ EMBER BANNER', 32, 42, 24, '#ffd98a',
    { font: FONT_TITLE, weight: 'bold', shadow: true });
  text(ctx, game.mission.title, 282, 41, 17, '#e8f2f0', { weight: 'bold' });
  const current = currentUnit(game);
  const phaseText = game.over
    ? (game.winner === 'player' ? 'VICTORY' : 'DEFEAT')
    : current && current.side === 'player'
      ? `YOUR TURN — ${current.name}`
      : `ENEMY TURN — ${current ? shortName(current) : ''}`;
  const pillW = 252;
  const pillX = 806;
  ctx.fillStyle = game.over ? '#7a5a1d'
    : current && current.side === 'player' ? '#1d6a72' : '#8a3324';
  roundRect(ctx, pillX, 18, pillW, 32, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.7)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  text(ctx, phaseText, pillX + pillW / 2, 40, 16, '#fff6e0',
    { align: 'center', weight: 'bold', shadow: true });
  text(ctx, `Round ${game.round}`, 1076, 41, 17, '#ffd98a', { weight: 'bold' });
  drawButton(ctx, app, 'help', 1168, 18, 40, 32, '?', { size: 18 });
  drawButton(ctx, app, 'mute', 1216, 18, 40, 32, app.muted ? '✕♪' : '♪', { size: 16 });
}

function drawTurnOrder(ctx, app, x, y, w) {
  const game = app.game;
  const current = currentUnit(game);
  text(ctx, 'TURN ORDER', x, y + 15, 14, '#ffd98a', { weight: 'bold' });
  text(ctx, 'fastest acts first · ✓ = done', x + w, y + 15, 11.5, '#9fc4c9', { align: 'right' });
  const ids = game.order.filter((id) => {
    const u = unitById(game, id);
    return u && u.alive;
  });
  const chipW = (w - 18) / 4;
  const chipH = 46;
  ids.forEach((id, i) => {
    const unit = unitById(game, id);
    const cx = x + (i % 4) * (chipW + 6);
    const cy = y + 22 + Math.floor(i / 4) * (chipH + 5);
    const isCurrent = current && unit.id === current.id;
    ctx.save();
    if (unit.acted && !isCurrent) ctx.globalAlpha = 0.48;
    ctx.fillStyle = isCurrent ? 'rgba(122,84,20,0.95)'
      : unit.side === 'player' ? 'rgba(24,74,82,0.92)' : 'rgba(92,38,34,0.92)';
    roundRect(ctx, cx, cy, chipW, chipH, 9);
    ctx.fill();
    ctx.strokeStyle = isCurrent ? '#ffd23c' : 'rgba(255,217,138,0.35)';
    ctx.lineWidth = isCurrent ? 2.8 : 1.2;
    ctx.stroke();
    drawPortrait(ctx, unit, cx + 22, cy + chipH / 2, 17, { dim: unit.acted && !isCurrent });
    text(ctx, shortName(unit), cx + 44, cy + 19, 13.5, '#fff6e0', { weight: 'bold' });
    text(ctx, `SPD ${unit.speed}${unit.acted && !isCurrent ? '  ✓' : ''}${isCurrent ? '  ▶' : ''}`,
      cx + 44, cy + 35, 11, isCurrent ? '#ffe9a8' : '#bcd8dc');
    hpBar(ctx, cx + 44, cy + chipH - 8, chipW - 52, unit, 4);
    ctx.restore();
  });
  const rows = Math.ceil(ids.length / 4);
  return y + 22 + rows * (chipH + 5);
}

function statChip(ctx, x, y, label, value) {
  ctx.fillStyle = 'rgba(10,24,32,0.75)';
  roundRect(ctx, x, y, 62, 34, 7);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.3)';
  ctx.lineWidth = 1;
  ctx.stroke();
  text(ctx, label, x + 31, y + 13, 10, '#9fc4c9', { align: 'center', weight: 'bold' });
  text(ctx, String(value), x + 31, y + 29, 15, '#fff6e0', { align: 'center', weight: 'bold' });
}

function drawUnitCard(ctx, app, x, y, w, unit) {
  const game = app.game;
  const c = classData(unit.kind, unit.side);
  panelBox(ctx, x, y, w, 150, { r: 12, top: 'rgba(24,44,54,0.97)', bottom: 'rgba(14,28,38,0.97)' });
  drawPortrait(ctx, unit, x + 52, y + 56, 40, {});
  text(ctx, unit.name, x + 106, y + 34, 22, '#fff6e0', { font: FONT_TITLE, weight: 'bold' });
  text(ctx, `${unit.className} · ${c.weapon}`, x + 106, y + 55, 13.5, '#ffd98a');
  const terr = terrainAt(game.map, unit.x, unit.y);
  text(ctx, `on ${terr.name}${terr.def ? ` (+${terr.def} DEF)` : ''}${terr.evade ? `, evade ${terr.evade}` : ''}`,
    x + 106, y + 74, 12.5, '#9fc4c9');
  // HP line.
  text(ctx, `HP ${unit.hp}/${unit.maxHp}`, x + 106, y + 96, 14, '#fff6e0', { weight: 'bold' });
  hpBar(ctx, x + 186, y + 85, 150, unit, 11);
  if (unit.guard > 0) text(ctx, '◆ Guarded +3 DEF', x + 344, y + 96, 12.5, '#bfe8ff');
  if (unit.smoke > 0) text(ctx, '◆ Smoke +45 evade', x + 344, y + 96, 12.5, '#dfe9f2');
  const range = unit.rangeMin === unit.rangeMax
    ? String(unit.rangeMax) : `${unit.rangeMin}–${unit.rangeMax}`;
  const stats = [
    ['MOVE', unit.move], ['RANGE', range], ['ATK', unit.atk],
    ['DEF', unit.def], ['SPD', unit.speed], ['HIT', `${unit.hit}%`],
  ];
  stats.forEach(([label, value], i) => {
    statChip(ctx, x + 12 + i * 68, y + 108, label, value);
  });
  return y + 150;
}

function drawForecastCard(ctx, app, x, y, w) {
  const game = app.game;
  const attacker = unitById(game, app.selectedId) || currentUnit(game);
  const defender = unitById(game, app.forecastTargetId);
  if (!attacker || !defender) return y;
  const opts = app.forecastOpts || {};
  const f = forecast(game, attacker, defender, opts);
  panelBox(ctx, x, y, w, 150, {
    r: 12, top: 'rgba(66,36,30,0.97)', bottom: 'rgba(38,24,28,0.97)',
    border: 'rgba(255,150,110,0.75)', lineWidth: 2,
  });
  text(ctx, opts.label || '⚔  COMBAT FORECAST', x + 14, y + 24, 14, '#ffb98a', { weight: 'bold' });
  drawPortrait(ctx, attacker, x + 46, y + 66, 32, {});
  text(ctx, attacker.name, x + 46, y + 118, 14, '#fff6e0', { align: 'center', weight: 'bold' });
  text(ctx, `HP ${attacker.hp}`, x + 46, y + 136, 12, '#9fc4c9', { align: 'center' });
  text(ctx, 'VS', x + w / 2, y + 72, 24, '#ffd23c',
    { align: 'center', font: FONT_TITLE, weight: 'bold', shadow: true });
  drawPortrait(ctx, defender, x + w - 46, y + 66, 32, {});
  text(ctx, shortName(defender), x + w - 46, y + 118, 14, '#fff6e0', { align: 'center', weight: 'bold' });
  text(ctx, `HP ${defender.hp}${f.kills ? '  ☠' : ''}`, x + w - 46, y + 136, 12,
    f.kills ? '#ff9a8a' : '#9fc4c9', { align: 'center', weight: f.kills ? 'bold' : '' });
  const midX = x + w / 2;
  text(ctx, `DMG ${f.damage}`, midX, y + 98, 19, '#fff6e0',
    { align: 'center', weight: 'bold', shadow: true });
  text(ctx, `HIT ${f.hit}% · CRIT ${f.crit}%`, midX, y + 118, 13.5, '#ffd98a', { align: 'center' });
  if (f.counter) {
    text(ctx, `Counter: ${f.counter.damage} dmg · ${f.counter.hit}%`, midX, y + 138, 12.5,
      '#ff9a8a', { align: 'center' });
  } else {
    text(ctx, 'No counterattack', midX, y + 138, 12.5, '#9ad8a8', { align: 'center' });
  }
  if (f.kills) {
    text(ctx, 'LETHAL!', midX, y + 44, 15, '#ff5040', { align: 'center', weight: 'bold', shadow: true });
  }
  return y + 150;
}

function drawSidePanel(ctx, app) {
  const game = app.game;
  const x = PANEL.x;
  const w = PANEL.width;
  panelBox(ctx, x - 6, PANEL.y - 6, w + 12, PANEL.height + 12, { r: 14 });
  let y = drawTurnOrder(ctx, app, x + 8, PANEL.y + 2, w - 16);

  // Objective strip.
  y += 6;
  const foes = livingUnits(game, 'enemy').length;
  const heroes = livingUnits(game, 'player').length;
  ctx.fillStyle = 'rgba(10,24,32,0.8)';
  roundRect(ctx, x + 8, y, w - 16, 44, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.4)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  text(ctx, '🎯 OBJECTIVE', x + 20, y + 19, 12, '#ffd98a', { weight: 'bold' });
  text(ctx, `Foes ${foes} · Heroes ${heroes}/5`, x + w - 20, y + 19, 12.5, '#9fc4c9', { align: 'right' });
  text(ctx, game.mission.objective, x + 20, y + 38, 15.5, '#fff6e0', { weight: 'bold' });
  y += 52;

  const current = currentUnit(game);
  const inspected = app.inspectedId ? unitById(game, app.inspectedId) : null;
  if (app.forecastTargetId && app.mode === 'forecast') {
    y = drawForecastCard(ctx, app, x + 8, y, w - 16) + 8;
  } else {
    const shown = inspected || current || livingUnits(game, 'player')[0];
    if (shown) y = drawUnitCard(ctx, app, x + 8, y, w - 16, shown) + 8;
  }

  // Action buttons.
  const isPlayerTurn = current && current.side === 'player' && !game.over
    && app.screen === 'battle';
  const busy = app.mode === 'anim' || app.mode === 'enemy';
  if (app.mode === 'forecast') {
    drawButton(ctx, app, 'confirm', x + 8, y, (w - 24) / 2, 44,
      app.forecastOpts && app.forecastOpts.confirmLabel ? app.forecastOpts.confirmLabel : '⚔ Strike!',
      { primary: true, size: 17 });
    drawButton(ctx, app, 'cancel', x + 16 + (w - 24) / 2, y, (w - 24) / 2, 44, '← Back (Esc)', { size: 15 });
  } else {
    const bw = (w - 32) / 3;
    const abilityName = current && current.side === 'player'
      ? classData(current.kind, 'player').ability : 'Ability';
    drawButton(ctx, app, 'attack', x + 8, y, bw, 44, '⚔ Attack',
      { disabled: !isPlayerTurn || busy, active: app.mode === 'target', size: 15 });
    drawButton(ctx, app, 'ability', x + 16 + bw, y, bw, 44, `✦ ${abilityName}`,
      { disabled: !isPlayerTurn || busy, active: app.mode === 'ability', size: 13.5 });
    drawButton(ctx, app, 'endturn', x + 24 + bw * 2, y, bw, 44, '⏭ End Turn',
      { disabled: !isPlayerTurn || busy, primary: isPlayerTurn && !busy, size: 15 });
  }
  y += 52;

  // Ability / hint line.
  const hint = app.hint || (current && current.side === 'player'
    ? classData(current.kind, 'player').abilityText
    : 'The Ashen Company is moving…');
  y = wrapText(ctx, hint, x + 12, y + 14, w - 24, 17, 13, '#cfe4e2') + 2;

  // Battle log, newest last.
  const lines = game.log.slice(-3);
  ctx.fillStyle = 'rgba(8,18,24,0.65)';
  roundRect(ctx, x + 8, y, w - 16, 58, 9);
  ctx.fill();
  lines.forEach((line, i) => {
    text(ctx, line, x + 18, y + 19 + i * 17, 12.5,
      i === lines.length - 1 ? '#ffe9c4' : '#8fb4ba');
  });
}

function drawBottomBar(ctx, app) {
  const y = 656;
  panelBox(ctx, 16, y, VIEW.width - 32, 52, { r: 12 });
  const game = app.game;
  let left = app.message || '';
  if (app.cursor) {
    const t = terrainAt(game.map, app.cursor.x, app.cursor.y);
    const occ = unitAt(game, app.cursor.x, app.cursor.y);
    const coord = `${'ABCDEFGHIJKL'[app.cursor.x]}${app.cursor.y + 1}`;
    left = `${coord} · ${t.name} — move ${Number.isFinite(t.cost) ? t.cost : '✕'}`
      + `${t.def ? `, +${t.def} DEF` : ''}${t.evade ? `, evade ${t.evade}` : ''}`
      + `${t.rangeBonus ? ', +1 range' : ''}${t.heals ? `, heals ${t.heals}` : ''}`
      + (occ ? `  ·  ${occ.name} (${occ.className}) HP ${occ.hp}/${occ.maxHp}` : '');
  }
  text(ctx, left, 32, y + 32, 14.5, '#ffe9c4', { weight: 'bold' });
  text(ctx, 'Click blue tile to move · red enemy = forecast · Tab hero · E end · H help · M mute',
    VIEW.width - 32, y + 32, 13, '#9fc4c9', { align: 'right' });
}

// ---------------------------------------------------------------- banners --

function drawBanner(ctx, app) {
  if (!app.banner) return;
  const { text: main, sub, t, color } = app.banner;
  const alpha = t < 0.18 ? t / 0.18 : t > 0.78 ? Math.max(0, (1 - t) / 0.22) : 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  const cx = BOARD.x + (BOARD.cols * BOARD.tile) / 2;
  const cy = BOARD.y + (BOARD.rows * BOARD.tile) / 2 - 40;
  ctx.fillStyle = 'rgba(10,20,28,0.82)';
  roundRect(ctx, cx - 250, cy - 46, 500, sub ? 104 : 82, 16);
  ctx.fill();
  ctx.strokeStyle = color || '#ffd98a';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  text(ctx, main, cx, cy + 10, 38, color || '#ffd98a',
    { align: 'center', font: FONT_TITLE, weight: 'bold', shadow: true });
  if (sub) text(ctx, sub, cx, cy + 38, 16, '#e8f2f0', { align: 'center' });
  ctx.restore();
}

// ---------------------------------------------------------------- screens --

function drawTitle(ctx, app) {
  const game = app.game;
  // Painted map backdrop (mission 1) under a dusk veil.
  for (let y = 0; y < BOARD.rows; y++) {
    for (let x = 0; x < BOARD.cols; x++) {
      drawTerrainTile(ctx, terrainCharAt(MISSIONS[0].map, x, y),
        x * (VIEW.width / BOARD.cols), y * (VIEW.height / BOARD.rows),
        VIEW.width / BOARD.cols + 1, x, y, app.time);
    }
  }
  ctx.fillStyle = 'rgba(10,22,34,0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const grad = ctx.createRadialGradient(640, 300, 80, 640, 360, 760);
  grad.addColorStop(0, 'rgba(255,170,80,0.20)');
  grad.addColorStop(1, 'rgba(6,14,24,0.55)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Hero line-up.
  const heroes = game.units.filter((u) => u.side === 'player');
  heroes.forEach((hero, i) => {
    drawUnitFigure(ctx, hero, 430 + i * 105, 252 + (i % 2) * 10, 92,
      { bob: app.time * 0.004 + i });
  });

  text(ctx, '⚑  EMBER BANNER', 640, 148, 76, '#ffd98a',
    { align: 'center', font: FONT_TITLE, weight: 'bold', shadow: true });
  text(ctx, 'Turn-based tactics at dusk — five heroes, one banner, three battles.',
    640, 186, 19, '#e8f2f0', { align: 'center', shadow: true });

  panelBox(ctx, 330, 356, 620, 252, { r: 16 });
  text(ctx, 'CHOOSE YOUR BATTLE', 640, 392, 16, '#ffd98a',
    { align: 'center', weight: 'bold' });
  MISSIONS.forEach((mission, i) => {
    const y = 406 + i * 58;
    const locked = i > app.unlocked;
    drawButton(ctx, app, `mission-${i}`, 366, y, 548, 50,
      `${locked ? '🔒 ' : ''}${mission.title}`,
      { disabled: locked, primary: i === 0, size: 16 });
  });
  text(ctx, 'Mouse + keyboard · H for help · M to mute · ?seed=N replays the same luck',
    640, 642, 14, '#9fc4c9', { align: 'center' });
  drawEmberMotes(ctx, VIEW.width, VIEW.height, app.time, 44);
}

function drawHelp(ctx, app) {
  ctx.fillStyle = 'rgba(6,14,22,0.78)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panelBox(ctx, 240, 86, 800, 548, { r: 18, lineWidth: 2.2 });
  text(ctx, '⚑  HOW TO PLAY', 640, 140, 36, '#ffd98a',
    { align: 'center', font: FONT_TITLE, weight: 'bold' });
  let y = 182;
  for (const [head, body] of HELP_LINES) {
    text(ctx, head, 292, y, 16, '#ffd98a', { weight: 'bold' });
    y = wrapText(ctx, body, 420, y, 560, 21, 15.5, '#e8f2f0') + 12;
  }
  // Legend swatches.
  const legend = [
    ['rgba(64,156,255,0.7)', 'Move range'],
    ['rgba(255,70,55,0.7)', 'Attack range'],
    ['rgba(255,92,60,0.45)', 'Enemy danger (G)'],
    ['#ffd23c', 'Cursor / acting unit'],
  ];
  legend.forEach(([color, label], i) => {
    const lx = 292 + i * 196;
    ctx.fillStyle = color;
    roundRect(ctx, lx, y + 2, 26, 26, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,246,224,0.7)';
    ctx.stroke();
    text(ctx, label, lx + 34, y + 20, 13.5, '#e8f2f0');
  });
  drawButton(ctx, app, 'close-help', 540, 566, 200, 46, 'Back to battle (H)', { primary: true, size: 16 });
}

function drawEndScreen(ctx, app) {
  const game = app.game;
  const won = game.winner === 'player';
  ctx.fillStyle = won ? 'rgba(16,34,30,0.66)' : 'rgba(30,14,18,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panelBox(ctx, 340, 120, 600, 470, {
    r: 20, lineWidth: 2.6,
    border: won ? '#ffd23c' : '#ff8a70',
    top: won ? 'rgba(30,56,50,0.98)' : 'rgba(52,30,34,0.98)',
    bottom: 'rgba(14,26,34,0.98)',
  });
  text(ctx, won ? '⚑  VICTORY!' : '✕  DEFEAT', 640, 196, 58,
    won ? '#ffd23c' : '#ff9a8a',
    { align: 'center', font: FONT_TITLE, weight: 'bold', shadow: true });
  text(ctx, won ? game.mission.objective + ' — complete.' : 'The banner falls… but embers can be rekindled.',
    640, 232, 17, '#e8f2f0', { align: 'center' });

  const heroes = game.units.filter((u) => u.side === 'player');
  heroes.forEach((hero, i) => {
    drawPortrait(ctx, hero, 470 + i * 85, 292, 34, { dim: !hero.alive });
    text(ctx, hero.alive ? `${hero.hp} HP` : 'fallen', 470 + i * 85, 344, 12.5,
      hero.alive ? '#9ad8a8' : '#ff9a8a', { align: 'center', weight: 'bold' });
  });

  if (app.rating) {
    const r = app.rating;
    // Stars from grade.
    const stars = r.grade === 'S' ? 3 : r.grade === 'A' ? 3 : r.grade === 'B' ? 2 : 1;
    for (let i = 0; i < 3; i++) {
      text(ctx, i < stars && won ? '★' : '☆', 588 + i * 52, 400, 42,
        i < stars && won ? '#ffd23c' : '#5a6a72', { align: 'center', shadow: true });
    }
    text(ctx, `Grade ${r.grade} · Score ${r.score}`, 640, 436, 20, '#fff6e0',
      { align: 'center', weight: 'bold' });
    text(ctx, `Rounds ${r.rounds} (par ${r.par}) · Survivors ${r.survivors}/5 · `
      + `Kills ${game.stats.kills} · Damage ${game.stats.damageDealt} · Healed ${game.stats.heals}`,
      640, 464, 15, '#cfe4e2', { align: 'center' });
    const done = app.campaignDone || [];
    text(ctx, `Campaign: ${MISSIONS.map((m, i) => `${done.includes(i) ? '✓' : '○'} ${m.shortTitle}`).join('   ')}`,
      640, 492, 13.5, '#9fc4c9', { align: 'center' });
  }

  const hasNext = won && game.missionIndex < MISSIONS.length - 1;
  if (hasNext) {
    drawButton(ctx, app, 'next-mission', 430, 516, 200, 50, '▶ Next Mission', { primary: true, size: 17 });
    drawButton(ctx, app, 'retry', 650, 516, 200, 50, '↻ Replay', { size: 16 });
  } else if (won) {
    drawButton(ctx, app, 'to-title', 470, 516, 340, 50, '⚑ Campaign Complete — Title', { primary: true, size: 17 });
  } else {
    drawButton(ctx, app, 'retry', 430, 516, 200, 50, '↻ Try Again', { primary: true, size: 17 });
    drawButton(ctx, app, 'to-title', 650, 516, 200, 50, 'Title', { size: 16 });
  }
}

// ------------------------------------------------------------------ scene --

export function drawScene(ctx, app) {
  app.buttons = [];
  ctx.save();
  if (app.shake > 0) {
    const s = app.shake * 7;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  // Dusk backdrop.
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  bg.addColorStop(0, '#142c3a');
  bg.addColorStop(0.6, '#10222e');
  bg.addColorStop(1, '#0b1822');
  ctx.fillStyle = bg;
  ctx.fillRect(-12, -12, VIEW.width + 24, VIEW.height + 24);

  if (app.screen === 'title') {
    drawTitle(ctx, app);
    if (app.helpOpen) drawHelp(ctx, app);
    ctx.restore();
    return;
  }

  drawBoard(ctx, app);
  drawSidePanel(ctx, app);
  drawTopBar(ctx, app);
  drawBottomBar(ctx, app);
  drawEmberMotes(ctx, VIEW.width, VIEW.height, app.time, 26);
  drawBanner(ctx, app);
  if (app.game.over && app.showEnd) drawEndScreen(ctx, app);
  if (app.helpOpen) drawHelp(ctx, app);
  ctx.restore();
}
