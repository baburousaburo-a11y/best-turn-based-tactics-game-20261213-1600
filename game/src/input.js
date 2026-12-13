// Ember Banner — keyboard and mouse. Translates raw events into app callbacks:
// tile hover/click, button clicks (hit-tested against render's registry),
// cursor movement, confirm/cancel, end turn, help and mute.

import { VIEW } from './config.js';
import { tileAtPixel } from './render.js';

// Convert a browser event to logical 1280x720 canvas coordinates.
export function eventToLogical(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = VIEW.width / rect.width;
  const scaleY = VIEW.height / rect.height;
  return {
    x: (event.clientX - rect.left) * scaleX,
    y: (event.clientY - rect.top) * scaleY,
  };
}

export function attachInput(canvas, app, handlers) {
  canvas.addEventListener('mousemove', (event) => {
    const p = eventToLogical(canvas, event);
    app.mouse = p;
    const tile = tileAtPixel(p.x, p.y);
    if (tile) handlers.onHover(tile.x, tile.y);
  });

  canvas.addEventListener('mousedown', (event) => {
    const p = eventToLogical(canvas, event);
    app.mouse = p;
    // Buttons first: they float above the board.
    for (let i = app.buttons.length - 1; i >= 0; i--) {
      const b = app.buttons[i];
      if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
        handlers.onButton(b.id);
        return;
      }
    }
    const tile = tileAtPixel(p.x, p.y);
    if (tile) handlers.onTileClick(tile.x, tile.y);
    else handlers.onOutsideClick();
  });

  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    handlers.onCancel();
  });

  window.addEventListener('keydown', (event) => {
    const key = event.key;
    const lower = key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab'].includes(lower)) {
      event.preventDefault();
    }
    if (key === 'ArrowUp' || lower === 'w') handlers.onCursorMove(0, -1);
    else if (key === 'ArrowDown' || lower === 's') handlers.onCursorMove(0, 1);
    else if (key === 'ArrowLeft' || lower === 'a') handlers.onCursorMove(-1, 0);
    else if (key === 'ArrowRight' || lower === 'd') handlers.onCursorMove(1, 0);
    else if (key === 'Enter' || key === ' ') handlers.onConfirm();
    else if (key === 'Escape') handlers.onCancel();
    else if (key === 'Tab') handlers.onCycleUnit();
    else if (lower === 'e') handlers.onButton('endturn');
    else if (lower === 'q') handlers.onButton('ability');
    else if (lower === 'h') handlers.onButton('help');
    else if (lower === 'm') handlers.onButton('mute');
    else if (lower === 'r' && app.game && app.game.over) handlers.onButton('retry');
  });

  // Holding D (without WASD conflict: D is cursor-right, so danger uses G)
  // — G toggles the enemy danger zone; also auto-shown on enemy turns.
  window.addEventListener('keydown', (event) => {
    if (event.key.toLowerCase() === 'g') handlers.onToggleDanger();
  });
}
