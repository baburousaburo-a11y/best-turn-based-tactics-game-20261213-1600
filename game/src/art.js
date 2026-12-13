// Ember Banner — all painting. Terrain tiles (meadow, pinewood, hill, river, bridge,
// ruin, shrine, village) and every unit's silhouette are drawn from code at dusk:
// deep teal shadows, ember-orange light, gold trim. No image files anywhere.

import { classData } from './config.js';

// Deterministic per-tile hash so speckles never shimmer between frames.
export function tileHash(x, y, salt) {
  let h = (x * 374761393 + y * 668265263 + (salt || 0) * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
export { roundRect };

function speckles(ctx, px, py, size, x, y, colors, count, salt) {
  for (let i = 0; i < count; i++) {
    const rx = tileHash(x, y, salt + i * 3);
    const ry = tileHash(x, y, salt + i * 3 + 1);
    const rr = 1 + tileHash(x, y, salt + i * 3 + 2) * 2.2;
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.arc(px + 5 + rx * (size - 10), py + 5 + ry * (size - 10), rr, 0, Math.PI * 2);
    ctx.fill();
  }
}

function pine(ctx, cx, cy, s, tone) {
  ctx.fillStyle = '#4a3421';
  ctx.fillRect(cx - s * 0.06, cy + s * 0.28, s * 0.12, s * 0.3);
  const layers = [
    [0.52, 0.34, '#1d4a3a'],
    [0.42, 0.1, '#256049'],
    [0.3, -0.14, '#2e7a5c'],
  ];
  for (const [w, oy, col] of layers) {
    ctx.fillStyle = tone ? col : col;
    ctx.beginPath();
    ctx.moveTo(cx - s * w, cy + s * (oy + 0.3));
    ctx.lineTo(cx, cy + s * (oy - 0.34));
    ctx.lineTo(cx + s * w, cy + s * (oy + 0.3));
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255, 201, 120, 0.5)';
  ctx.beginPath();
  ctx.arc(cx, cy - s * 0.46, s * 0.05, 0, Math.PI * 2);
  ctx.fill();
}

function lantern(ctx, cx, cy, s, glow) {
  if (glow) {
    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, s * 1.5);
    g.addColorStop(0, 'rgba(255, 190, 90, 0.55)');
    g.addColorStop(1, 'rgba(255, 190, 90, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, s * 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#3a2a1d';
  ctx.fillRect(cx - s * 0.05, cy - s * 0.1, s * 0.1, s * 0.75);
  ctx.fillStyle = '#ffca7a';
  roundRect(ctx, cx - s * 0.24, cy - s * 0.55, s * 0.48, s * 0.52, s * 0.14);
  ctx.fill();
  ctx.strokeStyle = '#7a4a21';
  ctx.lineWidth = Math.max(1, s * 0.06);
  ctx.stroke();
  ctx.fillStyle = '#5e3a1d';
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.36, cy - s * 0.55);
  ctx.lineTo(cx, cy - s * 0.85);
  ctx.lineTo(cx + s * 0.36, cy - s * 0.55);
  ctx.closePath();
  ctx.fill();
}

// Paint one terrain tile. (px,py) is its top-left pixel, size its edge.
export function drawTerrainTile(ctx, ch, px, py, size, x, y, time) {
  const checker = (x + y) % 2 === 0;
  let base;
  if (ch === '~') base = checker ? '#1d5a74' : '#1a5269';
  else if (ch === 'F') base = checker ? '#2a5e42' : '#27573d';
  else if (ch === 'H') base = checker ? '#7a8a4d' : '#71824a';
  else if (ch === 'D') base = checker ? '#b89a5e' : '#ad9157';
  else if (ch === '#') base = checker ? '#5e5a66' : '#57535f';
  else if (ch === 'r' || ch === 'B') base = checker ? '#a8895e' : '#9d7f57';
  else if (ch === 'S') base = checker ? '#6e7a52' : '#65704d';
  else base = checker ? '#5e8a4d' : '#57824a'; // meadow / village green
  ctx.fillStyle = base;
  ctx.fillRect(px, py, size, size);

  // Soft dusk light from the top-left of every tile.
  const light = ctx.createLinearGradient(px, py, px + size, py + size);
  light.addColorStop(0, 'rgba(255, 214, 150, 0.13)');
  light.addColorStop(0.55, 'rgba(255,255,255,0)');
  light.addColorStop(1, 'rgba(10, 24, 40, 0.16)');
  ctx.fillStyle = light;
  ctx.fillRect(px, py, size, size);

  if (ch === '.' || ch === 'V') {
    speckles(ctx, px, py, size, x, y, ['rgba(255,240,180,0.5)', 'rgba(30,70,35,0.55)', 'rgba(255,170,90,0.55)'], 9, 11);
    // Grass tufts.
    ctx.strokeStyle = 'rgba(24, 64, 34, 0.65)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 4; i++) {
      const gx = px + 8 + tileHash(x, y, 40 + i) * (size - 16);
      const gy = py + size - 7 - tileHash(x, y, 50 + i) * 12;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx - 3, gy - 7);
      ctx.moveTo(gx + 3, gy);
      ctx.lineTo(gx + 5, gy - 8);
      ctx.stroke();
    }
  }
  if (ch === 'r') {
    speckles(ctx, px, py, size, x, y, ['rgba(90,64,38,0.5)', 'rgba(230,205,160,0.5)'], 10, 21);
    ctx.fillStyle = 'rgba(90, 64, 38, 0.35)';
    ctx.fillRect(px, py + size * 0.46, size, 3);
  }
  if (ch === 'D') {
    speckles(ctx, px, py, size, x, y, ['rgba(120,90,45,0.55)', 'rgba(255,235,190,0.5)'], 10, 31);
    ctx.strokeStyle = 'rgba(110, 84, 40, 0.7)';
    ctx.lineWidth = 2;
    const sx = px + size * (0.3 + tileHash(x, y, 7) * 0.4);
    ctx.beginPath();
    ctx.moveTo(sx, py + size * 0.8);
    ctx.quadraticCurveTo(sx + 6, py + size * 0.5, sx - 2, py + size * 0.3);
    ctx.stroke();
  }
  if (ch === 'F') {
    speckles(ctx, px, py, size, x, y, ['rgba(16,44,30,0.6)'], 6, 61);
    pine(ctx, px + size * 0.3, py + size * 0.42, size * 0.62);
    pine(ctx, px + size * 0.68, py + size * 0.55, size * 0.78);
    pine(ctx, px + size * 0.48, py + size * 0.3, size * 0.46);
  }
  if (ch === 'H') {
    // A rounded hill with contour rings and a lantern at its crest.
    ctx.fillStyle = 'rgba(90, 104, 52, 0.9)';
    ctx.beginPath();
    ctx.ellipse(px + size / 2, py + size * 0.66, size * 0.46, size * 0.32, 0, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 240, 200, 0.4)';
    ctx.lineWidth = 2;
    for (const r of [0.36, 0.26]) {
      ctx.beginPath();
      ctx.ellipse(px + size / 2, py + size * 0.66, size * r, size * r * 0.62, 0, Math.PI, 0);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(70, 82, 40, 0.8)';
    ctx.beginPath();
    ctx.ellipse(px + size / 2, py + size * 0.42, size * 0.2, size * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
    lantern(ctx, px + size * 0.78, py + size * 0.5, size * 0.34, true);
    speckles(ctx, px, py, size, x, y, ['rgba(255,240,190,0.45)'], 5, 71);
  }
  if (ch === '~') {
    ctx.strokeStyle = 'rgba(190, 235, 255, 0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + size * (0.24 + i * 0.26);
      const phase = tileHash(x, y, 80 + i) * 10 + (time ? time * 0.0012 : 0);
      ctx.beginPath();
      for (let sIdx = 0; sIdx <= 4; sIdx++) {
        const wx = px + 6 + sIdx * (size - 12) / 4;
        const wob = Math.sin(phase + sIdx * 1.4) * 2.4;
        if (sIdx === 0) ctx.moveTo(wx, wy + wob);
        else ctx.lineTo(wx, wy + wob);
      }
      ctx.stroke();
    }
    speckles(ctx, px, py, size, x, y, ['rgba(220,250,255,0.5)'], 4, 91);
  }
  if (ch === 'B') {
    // Planked bridge with rails; river shows at the edges.
    ctx.fillStyle = '#1d5a74';
    ctx.fillRect(px, py, size, 7);
    ctx.fillRect(px, py + size - 7, size, 7);
    ctx.fillStyle = '#8a6a42';
    ctx.fillRect(px, py + 7, size, size - 14);
    ctx.strokeStyle = 'rgba(70, 48, 26, 0.8)';
    ctx.lineWidth = 2;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(px + (size / 4) * i, py + 8);
      ctx.lineTo(px + (size / 4) * i, py + size - 8);
      ctx.stroke();
    }
    ctx.fillStyle = '#6e5232';
    ctx.fillRect(px, py + 5, size, 5);
    ctx.fillRect(px, py + size - 10, size, 5);
    lantern(ctx, px + size * 0.14, py + size * 0.42, size * 0.3, true);
    lantern(ctx, px + size * 0.86, py + size * 0.42, size * 0.3, true);
  }
  if (ch === '#') {
    speckles(ctx, px, py, size, x, y, ['rgba(30,28,38,0.55)', 'rgba(210,205,220,0.35)'], 8, 101);
    // Broken columns and a fallen lintel.
    ctx.fillStyle = '#8d8798';
    ctx.fillRect(px + size * 0.16, py + size * 0.3, size * 0.2, size * 0.55);
    ctx.fillRect(px + size * 0.62, py + size * 0.16, size * 0.2, size * 0.69);
    ctx.fillStyle = '#a49db2';
    ctx.fillRect(px + size * 0.13, py + size * 0.24, size * 0.26, size * 0.1);
    ctx.fillRect(px + size * 0.59, py + size * 0.1, size * 0.26, size * 0.1);
    ctx.save();
    ctx.translate(px + size * 0.5, py + size * 0.82);
    ctx.rotate(-0.16);
    ctx.fillStyle = '#7d7789';
    ctx.fillRect(-size * 0.34, -size * 0.07, size * 0.68, size * 0.14);
    ctx.restore();
    ctx.strokeStyle = 'rgba(40,38,50,0.6)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px + size * 0.68, py + size * 0.2);
    ctx.lineTo(px + size * 0.74, py + size * 0.5);
    ctx.lineTo(px + size * 0.66, py + size * 0.72);
    ctx.stroke();
  }
  if (ch === 'S') {
    // Ember shrine: stone dais, twin lanterns, a floating ember flame.
    ctx.fillStyle = '#9a927e';
    ctx.beginPath();
    ctx.ellipse(px + size / 2, py + size * 0.8, size * 0.42, size * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b3aa92';
    ctx.beginPath();
    ctx.ellipse(px + size / 2, py + size * 0.74, size * 0.34, size * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7a4a3a';
    ctx.fillRect(px + size * 0.2, py + size * 0.18, size * 0.09, size * 0.56);
    ctx.fillRect(px + size * 0.71, py + size * 0.18, size * 0.09, size * 0.56);
    ctx.fillStyle = '#9e5a44';
    ctx.fillRect(px + size * 0.12, py + size * 0.1, size * 0.76, size * 0.11);
    ctx.fillRect(px + size * 0.2, py + size * 0.3, size * 0.6, size * 0.07);
    const flicker = time ? Math.sin(time * 0.006 + x) * 1.6 : 0;
    const g = ctx.createRadialGradient(px + size / 2, py + size * 0.55, 1, px + size / 2, py + size * 0.55, size * 0.42);
    g.addColorStop(0, 'rgba(255, 200, 110, 0.85)');
    g.addColorStop(1, 'rgba(255, 140, 60, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px + size / 2, py + size * 0.55, size * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.moveTo(px + size / 2, py + size * 0.38 + flicker);
    ctx.quadraticCurveTo(px + size * 0.62, py + size * 0.58, px + size / 2, py + size * 0.68);
    ctx.quadraticCurveTo(px + size * 0.38, py + size * 0.58, px + size / 2, py + size * 0.38 + flicker);
    ctx.fill();
    ctx.fillStyle = '#fff0c0';
    ctx.beginPath();
    ctx.ellipse(px + size / 2, py + size * 0.6, size * 0.055, size * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
    lantern(ctx, px + size * 0.14, py + size * 0.66, size * 0.3, false);
    lantern(ctx, px + size * 0.86, py + size * 0.66, size * 0.3, false);
  }
  if (ch === 'V') {
    // Lantern village hut with a warm window.
    ctx.fillStyle = '#e8d9b8';
    ctx.fillRect(px + size * 0.22, py + size * 0.44, size * 0.56, size * 0.42);
    ctx.fillStyle = '#8a4a34';
    ctx.beginPath();
    ctx.moveTo(px + size * 0.14, py + size * 0.46);
    ctx.lineTo(px + size / 2, py + size * 0.16);
    ctx.lineTo(px + size * 0.86, py + size * 0.46);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffca7a';
    ctx.fillRect(px + size * 0.4, py + size * 0.56, size * 0.2, size * 0.2);
    ctx.strokeStyle = '#6e5232';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + size * 0.4, py + size * 0.56, size * 0.2, size * 0.2);
    lantern(ctx, px + size * 0.86, py + size * 0.62, size * 0.34, true);
  }

  // Subtle grid line so the board always reads as a grid.
  ctx.strokeStyle = 'rgba(12, 30, 28, 0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, size - 1, size - 1);
}

// ---- Unit figures -----------------------------------------------------------
// Each class is a distinct silhouette: banner-blade knight, hooded archer with a
// tall bow, antlered warden, pointed-hat mage, scarfed scout; axe raider, ash
// archer, horned brute, coal hexer, four-legged hound, caped Captain Vex.

function shadow(ctx, cx, cy, s) {
  ctx.fillStyle = 'rgba(8, 20, 24, 0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + s * 0.42, s * 0.34, s * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
}

function body(ctx, cx, cy, s, c, bulky) {
  const w = bulky ? 0.34 : 0.27;
  ctx.fillStyle = c.color;
  ctx.beginPath();
  ctx.moveTo(cx - s * w, cy + s * 0.42);
  ctx.quadraticCurveTo(cx - s * (w + 0.04), cy - s * 0.05, cx - s * 0.16, cy - s * 0.14);
  ctx.lineTo(cx + s * 0.16, cy - s * 0.14);
  ctx.quadraticCurveTo(cx + s * (w + 0.04), cy - s * 0.05, cx + s * w, cy + s * 0.42);
  ctx.closePath();
  ctx.fill();
  // Belt and trim.
  ctx.fillStyle = c.trim;
  ctx.fillRect(cx - s * (w - 0.03), cy + s * 0.18, s * (w - 0.03) * 2, s * 0.07);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.moveTo(cx - s * w, cy + s * 0.42);
  ctx.quadraticCurveTo(cx - s * (w + 0.04), cy - s * 0.05, cx - s * 0.16, cy - s * 0.14);
  ctx.lineTo(cx - s * 0.05, cy - s * 0.14);
  ctx.quadraticCurveTo(cx - s * 0.12, cy + s * 0.1, cx - s * 0.1, cy + s * 0.42);
  ctx.closePath();
  ctx.fill();
}

function head(ctx, cx, cy, s, c) {
  ctx.fillStyle = c.skin;
  ctx.beginPath();
  ctx.arc(cx, cy - s * 0.3, s * 0.19, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = c.hair;
  ctx.beginPath();
  ctx.arc(cx, cy - s * 0.35, s * 0.19, Math.PI * 1.02, Math.PI * 1.98);
  ctx.quadraticCurveTo(cx, cy - s * 0.3, cx - s * 0.19, cy - s * 0.35);
  ctx.fill();
  ctx.fillStyle = '#26303a';
  ctx.beginPath();
  ctx.arc(cx - s * 0.07, cy - s * 0.29, s * 0.022, 0, Math.PI * 2);
  ctx.arc(cx + s * 0.07, cy - s * 0.29, s * 0.022, 0, Math.PI * 2);
  ctx.fill();
}

function blade(ctx, cx, cy, s, angle, len, tint) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = '#5e4630';
  ctx.fillRect(-s * 0.03, -s * 0.02, s * 0.06, s * 0.16);
  ctx.fillStyle = tint || '#dfe9f2';
  ctx.beginPath();
  ctx.moveTo(-s * 0.045, -s * 0.02);
  ctx.lineTo(0, -s * (len || 0.52));
  ctx.lineTo(s * 0.045, -s * 0.02);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#c9a227';
  ctx.fillRect(-s * 0.1, -s * 0.05, s * 0.2, s * 0.05);
  ctx.restore();
}

function bow(ctx, cx, cy, s, tint) {
  ctx.strokeStyle = '#6e4630';
  ctx.lineWidth = Math.max(2, s * 0.055);
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.4, -Math.PI * 0.62, Math.PI * 0.62);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(240,240,230,0.85)';
  ctx.lineWidth = 1.4;
  const topX = cx + Math.cos(-Math.PI * 0.62) * s * 0.4;
  const topY = cy + Math.sin(-Math.PI * 0.62) * s * 0.4;
  const botY = cy + Math.sin(Math.PI * 0.62) * s * 0.4;
  ctx.beginPath();
  ctx.moveTo(topX, topY);
  ctx.lineTo(topX, botY);
  ctx.stroke();
  // Nocked ember arrow.
  ctx.strokeStyle = tint || '#ffb347';
  ctx.lineWidth = Math.max(1.6, s * 0.04);
  ctx.beginPath();
  ctx.moveTo(topX - s * 0.05, cy);
  ctx.lineTo(cx + s * 0.42, cy);
  ctx.stroke();
  ctx.fillStyle = tint || '#ffb347';
  ctx.beginPath();
  ctx.moveTo(cx + s * 0.52, cy);
  ctx.lineTo(cx + s * 0.4, cy - s * 0.06);
  ctx.lineTo(cx + s * 0.4, cy + s * 0.06);
  ctx.closePath();
  ctx.fill();
}

function staff(ctx, cx, cy, s, orb) {
  ctx.strokeStyle = '#5e4630';
  ctx.lineWidth = Math.max(2, s * 0.06);
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.42);
  ctx.lineTo(cx + s * 0.08, cy - s * 0.52);
  ctx.stroke();
  const g = ctx.createRadialGradient(cx + s * 0.09, cy - s * 0.58, 1, cx + s * 0.09, cy - s * 0.58, s * 0.3);
  g.addColorStop(0, orb);
  g.addColorStop(1, 'rgba(255,180,80,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx + s * 0.09, cy - s * 0.58, s * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = orb;
  ctx.beginPath();
  ctx.arc(cx + s * 0.09, cy - s * 0.58, s * 0.11, 0, Math.PI * 2);
  ctx.fill();
}

function drawHound(ctx, cx, cy, s, c) {
  shadow(ctx, cx, cy, s);
  // Legs.
  ctx.fillStyle = '#7a4023';
  for (const lx of [-0.26, -0.12, 0.14, 0.28]) {
    ctx.fillRect(cx + s * lx, cy + s * 0.16, s * 0.09, s * 0.26);
  }
  // Body with ember cracks.
  ctx.fillStyle = c.color;
  ctx.beginPath();
  ctx.ellipse(cx, cy + s * 0.05, s * 0.4, s * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffb347';
  ctx.lineWidth = Math.max(1.4, s * 0.035);
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.24, cy - s * 0.06);
  ctx.lineTo(cx - s * 0.1, cy + s * 0.06);
  ctx.lineTo(cx + s * 0.02, cy - s * 0.04);
  ctx.stroke();
  // Tail flame.
  ctx.fillStyle = '#ff8a3c';
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.38, cy);
  ctx.quadraticCurveTo(cx - s * 0.58, cy - s * 0.3, cx - s * 0.46, cy - s * 0.42);
  ctx.quadraticCurveTo(cx - s * 0.34, cy - s * 0.22, cx - s * 0.3, cy + s * 0.06);
  ctx.closePath();
  ctx.fill();
  // Head, ears, glowing eyes, fangs.
  ctx.fillStyle = c.color;
  ctx.beginPath();
  ctx.arc(cx + s * 0.36, cy - s * 0.14, s * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx + s * 0.24, cy - s * 0.28);
  ctx.lineTo(cx + s * 0.3, cy - s * 0.5);
  ctx.lineTo(cx + s * 0.4, cy - s * 0.3);
  ctx.moveTo(cx + s * 0.42, cy - s * 0.3);
  ctx.lineTo(cx + s * 0.52, cy - s * 0.48);
  ctx.lineTo(cx + s * 0.56, cy - s * 0.24);
  ctx.fill();
  ctx.fillStyle = '#8a4a2a';
  ctx.beginPath();
  ctx.ellipse(cx + s * 0.52, cy - s * 0.04, s * 0.13, s * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff6e0';
  ctx.beginPath();
  ctx.moveTo(cx + s * 0.46, cy + s * 0.02);
  ctx.lineTo(cx + s * 0.5, cy + s * 0.12);
  ctx.lineTo(cx + s * 0.54, cy + s * 0.02);
  ctx.fill();
  ctx.fillStyle = '#ffd23c';
  ctx.beginPath();
  ctx.arc(cx + s * 0.4, cy - s * 0.18, s * 0.04, 0, Math.PI * 2);
  ctx.fill();
}

// Draw a unit figure centred at (cx,cy); s is roughly the tile size.
// opts: { dim, bob } — dim greys out units that have already acted.
export function drawUnitFigure(ctx, unit, cx, cy, s, opts) {
  const c = classData(unit.kind, unit.side);
  const o = opts || {};
  ctx.save();
  if (o.dim) ctx.globalAlpha = 0.55;
  const bobY = o.bob ? Math.sin(o.bob) * s * 0.02 : 0;
  cy += bobY;
  const kind = unit.kind;

  if (kind === 'hound') {
    drawHound(ctx, cx, cy, s, c);
    ctx.restore();
    return;
  }

  shadow(ctx, cx, cy, s);

  if (kind === 'captain') {
    // Tattered cape behind everything.
    ctx.fillStyle = '#2e1220';
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.2, cy - s * 0.2);
    ctx.quadraticCurveTo(cx - s * 0.52, cy + s * 0.1, cx - s * 0.44, cy + s * 0.46);
    ctx.lineTo(cx - s * 0.24, cy + s * 0.36);
    ctx.lineTo(cx - s * 0.12, cy + s * 0.46);
    ctx.lineTo(cx + s * 0.05, cy + s * 0.2);
    ctx.closePath();
    ctx.fill();
  }
  if (kind === 'knight') {
    // The ember banner on her back.
    ctx.strokeStyle = '#5e4630';
    ctx.lineWidth = Math.max(2, s * 0.05);
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.3, cy + s * 0.4);
    ctx.lineTo(cx - s * 0.3, cy - s * 0.72);
    ctx.stroke();
    ctx.fillStyle = '#c9542e';
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.3, cy - s * 0.72);
    ctx.quadraticCurveTo(cx - s * 0.02, cy - s * 0.64, cx + s * 0.06, cy - s * 0.5);
    ctx.quadraticCurveTo(cx - s * 0.12, cy - s * 0.44, cx - s * 0.3, cy - s * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.arc(cx - s * 0.16, cy - s * 0.56, s * 0.055, 0, Math.PI * 2);
    ctx.fill();
  }

  body(ctx, cx, cy, s, c, kind === 'brute' || kind === 'captain');
  head(ctx, cx, cy, s, c);

  if (kind === 'knight') {
    // Helm crest + shield with lantern sigil + blade.
    ctx.fillStyle = '#9fb6c4';
    ctx.beginPath();
    ctx.arc(cx, cy - s * 0.33, s * 0.2, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#ffca7a';
    ctx.beginPath();
    ctx.ellipse(cx, cy - s * 0.56, s * 0.07, s * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#256a72';
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.44, cy - s * 0.12);
    ctx.lineTo(cx - s * 0.16, cy - s * 0.12);
    ctx.lineTo(cx - s * 0.16, cy + s * 0.2);
    ctx.quadraticCurveTo(cx - s * 0.3, cy + s * 0.4, cx - s * 0.44, cy + s * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffd98a';
    ctx.lineWidth = Math.max(1.6, s * 0.04);
    ctx.stroke();
    ctx.fillStyle = '#ffca7a';
    ctx.beginPath();
    ctx.arc(cx - s * 0.3, cy + s * 0.05, s * 0.07, 0, Math.PI * 2);
    ctx.fill();
    blade(ctx, cx + s * 0.34, cy + s * 0.05, s, 0.5, 0.56);
  } else if (kind === 'archer' || kind === 'cinder') {
    // Hood.
    ctx.fillStyle = kind === 'archer' ? '#8a4526' : '#5e3a26';
    ctx.beginPath();
    ctx.arc(cx, cy - s * 0.32, s * 0.24, Math.PI * 0.95, Math.PI * 2.05);
    ctx.quadraticCurveTo(cx + s * 0.24, cy - s * 0.05, cx + s * 0.12, cy - s * 0.12);
    ctx.lineTo(cx - s * 0.12, cy - s * 0.12);
    ctx.quadraticCurveTo(cx - s * 0.24, cy - s * 0.05, cx - s * 0.24, cy - s * 0.32);
    ctx.fill();
    // Face framed by the hood.
    ctx.fillStyle = c.skin;
    ctx.beginPath();
    ctx.arc(cx, cy - s * 0.28, s * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = c.hair;
    ctx.beginPath();
    ctx.arc(cx, cy - s * 0.34, s * 0.15, Math.PI * 1.05, Math.PI * 1.95);
    ctx.quadraticCurveTo(cx, cy - s * 0.3, cx - s * 0.15, cy - s * 0.34);
    ctx.fill();
    ctx.fillStyle = '#26303a';
    ctx.beginPath();
    ctx.arc(cx - s * 0.055, cy - s * 0.27, s * 0.02, 0, Math.PI * 2);
    ctx.arc(cx + s * 0.055, cy - s * 0.27, s * 0.02, 0, Math.PI * 2);
    ctx.fill();
    // Quiver.
    ctx.save();
    ctx.translate(cx - s * 0.28, cy - s * 0.05);
    ctx.rotate(0.4);
    ctx.fillStyle = '#6e4630';
    ctx.fillRect(-s * 0.07, -s * 0.2, s * 0.14, s * 0.42);
    ctx.strokeStyle = '#ffb347';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-s * 0.03, -s * 0.2); ctx.lineTo(-s * 0.05, -s * 0.34);
    ctx.moveTo(s * 0.03, -s * 0.2); ctx.lineTo(s * 0.06, -s * 0.34);
    ctx.stroke();
    ctx.restore();
    bow(ctx, cx + s * 0.18, cy - s * 0.08, s, kind === 'archer' ? '#ffb347' : '#c9c2b8');
  } else if (kind === 'warden') {
    // Antlers and leaf cloak clasp.
    ctx.strokeStyle = '#8a6a42';
    ctx.lineWidth = Math.max(2, s * 0.05);
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + dir * s * 0.12, cy - s * 0.46);
      ctx.quadraticCurveTo(cx + dir * s * 0.3, cy - s * 0.62, cx + dir * s * 0.34, cy - s * 0.8);
      ctx.moveTo(cx + dir * s * 0.24, cy - s * 0.58);
      ctx.lineTo(cx + dir * s * 0.38, cy - s * 0.62);
      ctx.stroke();
    }
    ctx.fillStyle = '#d8f3b0';
    ctx.beginPath();
    ctx.ellipse(cx, cy - s * 0.08, s * 0.08, s * 0.05, 0.6, 0, Math.PI * 2);
    ctx.fill();
    staff(ctx, cx + s * 0.32, cy, s, '#a8e063');
  } else if (kind === 'mage' || kind === 'hexer') {
    // Tall pointed hat, brim, tome.
    ctx.fillStyle = kind === 'mage' ? '#4a3578' : '#2e4450';
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.3, cy - s * 0.42);
    ctx.quadraticCurveTo(cx - s * 0.05, cy - s * 0.95, cx + s * 0.22, cy - s * 1.02);
    ctx.quadraticCurveTo(cx + s * 0.12, cy - s * 0.7, cx + s * 0.3, cy - s * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, cy - s * 0.42, s * 0.32, s * 0.08, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = kind === 'mage' ? '#ffb3e2' : '#a8e6e0';
    ctx.beginPath();
    ctx.arc(cx + s * 0.2, cy - s * 1.0, s * 0.055, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = kind === 'mage' ? '#7a2e4a' : '#24343e';
    ctx.fillRect(cx - s * 0.42, cy + s * 0.02, s * 0.26, s * 0.32);
    ctx.fillStyle = '#f6ead0';
    ctx.fillRect(cx - s * 0.39, cy + s * 0.05, s * 0.2, s * 0.26);
    staff(ctx, cx + s * 0.34, cy, s, kind === 'mage' ? '#ff9a3c' : '#7ae0d8');
  } else if (kind === 'scout') {
    // Headband tails and twin knives, low stance.
    ctx.fillStyle = '#c9542e';
    ctx.fillRect(cx - s * 0.2, cy - s * 0.44, s * 0.4, s * 0.09);
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.2, cy - s * 0.4);
    ctx.quadraticCurveTo(cx - s * 0.48, cy - s * 0.3, cx - s * 0.52, cy - s * 0.08);
    ctx.quadraticCurveTo(cx - s * 0.34, cy - s * 0.16, cx - s * 0.18, cy - s * 0.3);
    ctx.closePath();
    ctx.fill();
    blade(ctx, cx + s * 0.36, cy + s * 0.1, s, 0.9, 0.4);
    blade(ctx, cx - s * 0.36, cy + s * 0.14, s, -0.9, 0.4);
  } else if (kind === 'raider') {
    // Horned helm and axe.
    ctx.fillStyle = '#6e6a72';
    ctx.beginPath();
    ctx.arc(cx, cy - s * 0.33, s * 0.21, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#e8dcc4';
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + dir * s * 0.18, cy - s * 0.42);
      ctx.quadraticCurveTo(cx + dir * s * 0.42, cy - s * 0.5, cx + dir * s * 0.44, cy - s * 0.68);
      ctx.quadraticCurveTo(cx + dir * s * 0.28, cy - s * 0.52, cx + dir * s * 0.14, cy - s * 0.34);
      ctx.closePath();
      ctx.fill();
    }
    ctx.save();
    ctx.translate(cx + s * 0.36, cy + s * 0.05);
    ctx.rotate(0.55);
    ctx.strokeStyle = '#5e4630';
    ctx.lineWidth = Math.max(2.4, s * 0.07);
    ctx.beginPath();
    ctx.moveTo(0, s * 0.3);
    ctx.lineTo(0, -s * 0.42);
    ctx.stroke();
    ctx.fillStyle = '#b8c4ce';
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.46);
    ctx.quadraticCurveTo(s * 0.34, -s * 0.4, s * 0.3, -s * 0.08);
    ctx.quadraticCurveTo(s * 0.14, -s * 0.18, 0, -s * 0.14);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (kind === 'brute') {
    // Shoulder plates, jaw guard, gate maul.
    ctx.fillStyle = '#3e3448';
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(cx + dir * s * 0.32, cy - s * 0.12, s * 0.17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c9b8d8';
      ctx.beginPath();
      ctx.moveTo(cx + dir * s * 0.32, cy - s * 0.42);
      ctx.lineTo(cx + dir * s * 0.26, cy - s * 0.22);
      ctx.lineTo(cx + dir * s * 0.38, cy - s * 0.22);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#3e3448';
    }
    ctx.fillStyle = '#2e2838';
    ctx.fillRect(cx - s * 0.16, cy - s * 0.22, s * 0.32, s * 0.12);
    ctx.fillStyle = '#e8dcc4';
    for (const tx of [-0.1, -0.03, 0.04]) {
      ctx.beginPath();
      ctx.moveTo(cx + s * tx, cy - s * 0.2);
      ctx.lineTo(cx + s * (tx + 0.03), cy - s * 0.3);
      ctx.lineTo(cx + s * (tx + 0.06), cy - s * 0.2);
      ctx.fill();
    }
    ctx.save();
    ctx.translate(cx + s * 0.42, cy + s * 0.08);
    ctx.rotate(0.4);
    ctx.strokeStyle = '#5e4630';
    ctx.lineWidth = Math.max(2.6, s * 0.08);
    ctx.beginPath();
    ctx.moveTo(0, s * 0.34);
    ctx.lineTo(0, -s * 0.3);
    ctx.stroke();
    ctx.fillStyle = '#6e6a72';
    roundRect(ctx, -s * 0.16, -s * 0.52, s * 0.32, s * 0.26, s * 0.05);
    ctx.fill();
    ctx.fillStyle = '#8d8798';
    ctx.fillRect(-s * 0.16, -s * 0.52, s * 0.32, s * 0.08);
    ctx.restore();
  } else if (kind === 'captain') {
    // White mane, circlet, long vexblade.
    ctx.fillStyle = '#e8e3d8';
    ctx.beginPath();
    ctx.arc(cx, cy - s * 0.34, s * 0.22, Math.PI * 0.95, Math.PI * 2.05);
    ctx.quadraticCurveTo(cx + s * 0.26, cy - s * 0.02, cx + s * 0.14, cy - s * 0.1);
    ctx.lineTo(cx - s * 0.14, cy - s * 0.1);
    ctx.quadraticCurveTo(cx - s * 0.26, cy - s * 0.02, cx - s * 0.22, cy - s * 0.34);
    ctx.fill();
    ctx.fillStyle = c.skin;
    ctx.beginPath();
    ctx.arc(cx, cy - s * 0.28, s * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#26303a';
    ctx.beginPath();
    ctx.arc(cx - s * 0.055, cy - s * 0.27, s * 0.02, 0, Math.PI * 2);
    ctx.arc(cx + s * 0.055, cy - s * 0.27, s * 0.02, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c9a227';
    ctx.fillRect(cx - s * 0.19, cy - s * 0.46, s * 0.38, s * 0.06);
    ctx.fillStyle = '#ff5a4a';
    ctx.beginPath();
    ctx.arc(cx, cy - s * 0.43, s * 0.05, 0, Math.PI * 2);
    ctx.fill();
    blade(ctx, cx + s * 0.38, cy + s * 0.02, s, 0.42, 0.68, '#f2d8d8');
  }

  ctx.restore();
}

// Small portrait for the turn-order queue and unit cards: figure on a disc.
export function drawPortrait(ctx, unit, cx, cy, r, opts) {
  const c = classData(unit.kind, unit.side);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  const g = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
  g.addColorStop(0, unit.side === 'player' ? '#2a5a66' : '#5e2e34');
  g.addColorStop(1, '#16242e');
  ctx.fillStyle = g;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  drawUnitFigure(ctx, unit, cx, cy + r * 0.28, r * 1.55, opts);
  ctx.restore();
  ctx.strokeStyle = c.trim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
}

// Drifting ember motes over the whole scene — cheap atmosphere.
export function drawEmberMotes(ctx, width, height, time, count) {
  ctx.save();
  for (let i = 0; i < (count || 36); i++) {
    const speed = 0.008 + tileHash(i, 7, 3) * 0.02;
    const x = ((tileHash(i, 3, 5) * width + time * speed * 0.6) % (width + 40)) - 20;
    const y = height - ((tileHash(i, 5, 9) * height + time * speed) % (height + 40)) + 20;
    const r = 1 + tileHash(i, 11, 13) * 2.2;
    const tw = 0.35 + 0.4 * Math.abs(Math.sin(time * 0.001 + i * 1.7));
    ctx.fillStyle = `rgba(255, ${170 + Math.floor(tileHash(i, 2, 2) * 60)}, 90, ${tw})`;
    ctx.beginPath();
    ctx.arc(x, y + Math.sin(time * 0.0008 + i) * 6, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
