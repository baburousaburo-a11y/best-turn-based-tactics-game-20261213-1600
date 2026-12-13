// Ember Banner — static game data: board geometry, terrain, unit classes and missions.
// Everything the rules and the painter need to agree on lives here, so state.js, ai.js
// and render.js never hard-code a stat or a tile meaning of their own.

export const VIEW = { width: 1280, height: 720 };
export const BOARD = { x: 28, y: 70, tile: 64, cols: 12, rows: 9 };
export const PANEL = { x: 812, y: 70, width: 440, height: 576 };

// Terrain keyed by the character used in mission map rows.
// cost: movement points to enter (Infinity = impassable).
// def: bonus defence for a unit standing there. evade: hit-chance penalty for attackers.
// rangeBonus: extra maximum attack range for ranged units standing there.
export const TERRAIN = {
  '.': { name: 'Ember Meadow', cost: 1, def: 0, evade: 0, rangeBonus: 0 },
  'r': { name: 'Old Road', cost: 1, def: 0, evade: 0, rangeBonus: 0 },
  'F': { name: 'Pinewood', cost: 2, def: 2, evade: 15, rangeBonus: 0 },
  'H': { name: 'Lantern Hill', cost: 2, def: 1, evade: 10, rangeBonus: 1 },
  '~': { name: 'Mirror River', cost: Infinity, def: 0, evade: 0, rangeBonus: 0 },
  'B': { name: 'Stone Bridge', cost: 1, def: 0, evade: 0, rangeBonus: 0 },
  '#': { name: 'Broken Ruin', cost: Infinity, def: 0, evade: 0, rangeBonus: 0 },
  'S': { name: 'Ember Shrine', cost: 1, def: 2, evade: 5, rangeBonus: 0, heals: 4 },
  'V': { name: 'Lantern Village', cost: 1, def: 1, evade: 5, rangeBonus: 0, heals: 3 },
  'D': { name: 'Dune Scrub', cost: 2, def: 1, evade: 10, rangeBonus: 0 },
};

export function terrainAt(map, x, y) {
  if (x < 0 || y < 0 || x >= BOARD.cols || y >= BOARD.rows) return null;
  return TERRAIN[map[y][x]] || TERRAIN['.'];
}

export function terrainCharAt(map, x, y) {
  if (x < 0 || y < 0 || x >= BOARD.cols || y >= BOARD.rows) return '#';
  return map[y][x];
}

// The five heroes of the Ember Banner. Each has a distinct silhouette (drawn in art.js),
// a distinct job on the grid, and one named ability used with the Ability button or Q.
export const HERO_CLASSES = {
  knight: {
    className: 'Lantern Knight', glyph: 'K', weapon: 'Banner Blade',
    hp: 32, atk: 11, def: 6, move: 4, rangeMin: 1, rangeMax: 1, speed: 6, hit: 92, crit: 8,
    color: '#2e7f86', trim: '#ffd98a', skin: '#f2c79b', hair: '#3a2a4a',
    ability: 'Aegis Guard', abilityKind: 'guard',
    abilityText: 'Self and adjacent allies gain +3 DEF until their next turn.',
    blurb: 'Armoured anchor. Holds bridges and shrine steps.',
  },
  archer: {
    className: 'Ember Archer', glyph: 'A', weapon: 'Cinder Bow',
    hp: 22, atk: 10, def: 3, move: 5, rangeMin: 2, rangeMax: 3, speed: 8, hit: 94, crit: 14,
    color: '#b85c2e', trim: '#ffe3a3', skin: '#e8b088', hair: '#7a2e1d',
    ability: 'Piercing Shot', abilityKind: 'pierce',
    abilityText: 'Range 2–4 shot, +2 ATK, ignores Pinewood defence and evade.',
    blurb: 'Long bow over the river. Deadly from a Lantern Hill.',
  },
  warden: {
    className: 'Grove Warden', glyph: 'W', weapon: 'Thorn Staff',
    hp: 24, atk: 7, def: 4, move: 5, rangeMin: 1, rangeMax: 2, speed: 7, hit: 90, crit: 5,
    color: '#4d8a4a', trim: '#d8f3b0', skin: '#c98d5f', hair: '#274a2e',
    ability: 'Mend', abilityKind: 'heal',
    abilityText: 'Restore 13 HP to an ally (or self) within range 2.',
    blurb: 'Healer first, thorn-slinger second. Keep her covered.',
  },
  mage: {
    className: 'Spark Mage', glyph: 'M', weapon: 'Ember Tome',
    hp: 20, atk: 12, def: 2, move: 4, rangeMin: 2, rangeMax: 3, speed: 5, hit: 88, crit: 10,
    color: '#6a4a9e', trim: '#ffb3e2', skin: '#f6d7b8', hair: '#d8d3f0',
    ability: 'Ember Nova', abilityKind: 'nova',
    abilityText: 'Blast a tile at range 2–3; enemies beside it take half damage.',
    blurb: 'Fragile artillery. Splash punishes clustered foes.',
  },
  scout: {
    className: 'Swift Scout', glyph: 'S', weapon: 'Twin Knives',
    hp: 24, atk: 9, def: 3, move: 7, rangeMin: 1, rangeMax: 2, speed: 10, hit: 95, crit: 18,
    color: '#c9a227', trim: '#fff3c4', skin: '#a9713f', hair: '#1d1d2e',
    ability: 'Smoke Veil', abilityKind: 'smoke',
    abilityText: 'Gain +45 evade until next turn, then move again (half move).',
    blurb: 'Fastest feet on the field. First in the turn order.',
  },
};

// The Ashen Company: six enemy kinds, each readable at a glance and each asking
// a different question of the player's positioning.
export const ENEMY_CLASSES = {
  raider: {
    className: 'Ash Raider', glyph: 'R', weapon: 'Notched Axe',
    hp: 24, atk: 10, def: 3, move: 5, rangeMin: 1, rangeMax: 1, speed: 7, hit: 88, crit: 8,
    color: '#8a3b34', trim: '#d8c9b8', skin: '#d9a878', hair: '#2e2e2e',
    blurb: 'Charges the nearest banner. Bait him onto open ground.',
  },
  cinder: {
    className: 'Cinder Archer', glyph: 'C', weapon: 'Ash Bow',
    hp: 19, atk: 9, def: 2, move: 4, rangeMin: 2, rangeMax: 3, speed: 6, hit: 90, crit: 10,
    color: '#7a4a2e', trim: '#f0c9a0', skin: '#c98d5f', hair: '#4a2e1d',
    blurb: 'Shoots over the front line. Rush her or break line of sight.',
  },
  brute: {
    className: 'Ash Brute', glyph: 'B', weapon: 'Gate Maul',
    hp: 38, atk: 13, def: 5, move: 3, rangeMin: 1, rangeMax: 1, speed: 3, hit: 84, crit: 6,
    color: '#5a4a5e', trim: '#c9b8d8', skin: '#b8a0c9', hair: '#1d1d24',
    blurb: 'A wall that hits back. Chip him with arrows and sparks.',
  },
  hexer: {
    className: 'Hexer', glyph: 'X', weapon: 'Coal Staff',
    hp: 18, atk: 11, def: 1, move: 4, rangeMin: 2, rangeMax: 3, speed: 5, hit: 86, crit: 8,
    color: '#3e5e6e', trim: '#a8e6e0', skin: '#e8d8c8', hair: '#6e3e5e',
    blurb: 'Glass cannon. One good knife or arrow ends the hex.',
  },
  hound: {
    className: 'Ember Hound', glyph: 'H', weapon: 'Hot Fangs',
    hp: 18, atk: 8, def: 2, move: 7, rangeMin: 1, rangeMax: 1, speed: 11, hit: 92, crit: 12,
    color: '#a85a2e', trim: '#ffd98a', skin: '#a85a2e', hair: '#5e2e1d',
    blurb: 'Acts before almost everyone. Screen your Warden.',
  },
  captain: {
    className: 'Captain Vex', glyph: 'V', weapon: 'Vexblade',
    hp: 30, atk: 12, def: 5, move: 5, rangeMin: 1, rangeMax: 2, speed: 8, hit: 93, crit: 14,
    color: '#4a1d2e', trim: '#ff8a7a', skin: '#e8b088', hair: '#e8e3d8',
    blurb: 'The Ashen Company’s captain. Defeat him to end the war.',
  },
};

export function classData(kind, side) {
  return side === 'player' ? HERO_CLASSES[kind] : ENEMY_CLASSES[kind];
}

// Three missions, one campaign: a river crossing, a shrine race through pinewood,
// and a ruin-yard duel with Captain Vex. Maps are 12x9, one character per tile.
export const MISSIONS = [
  {
    id: 'river',
    title: 'Mission 1 — The Lantern Crossing',
    shortTitle: 'The Lantern Crossing',
    objective: 'Defeat all Ashen raiders',
    objectiveKind: 'rout',
    intro: 'Raiders hold the far bank. Cross the Stone Bridge, use the Pinewood, and break them.',
    par: 7,
    map: [
      '..F....~..F.',
      '.F..H..~.F..',
      '....F..~..H.',
      '..V....B....',
      '.F..rr.Br.F.',
      '....rr.B..F.',
      '..H....~....',
      '.F..F..~.H..',
      '....F..~..F.',
    ],
    heroes: [
      { kind: 'knight', name: 'Mira', x: 2, y: 4 },
      { kind: 'archer', name: 'Tova', x: 1, y: 3 },
      { kind: 'warden', name: 'Sef', x: 1, y: 5 },
      { kind: 'mage', name: 'Ilya', x: 0, y: 4 },
      { kind: 'scout', name: 'Ren', x: 3, y: 5 },
    ],
    enemies: [
      { kind: 'raider', name: 'Ash Raider', x: 9, y: 3 },
      { kind: 'raider', name: 'Ash Raider', x: 9, y: 5 },
      { kind: 'cinder', name: 'Cinder Archer', x: 10, y: 2 },
      { kind: 'hound', name: 'Ember Hound', x: 8, y: 6 },
      { kind: 'brute', name: 'Ash Brute', x: 10, y: 4 },
      { kind: 'hexer', name: 'Hexer', x: 11, y: 6 },
    ],
  },
  {
    id: 'shrine',
    title: 'Mission 2 — Shrine of First Embers',
    shortTitle: 'Shrine of First Embers',
    objective: 'Seize the Ember Shrine (or rout the foe)',
    objectiveKind: 'seize',
    intro: 'Reach the shrine steps at the heart of the pinewood — or drive the Ashen off entirely.',
    par: 8,
    map: [
      '.F...F...F..',
      '..F..H..F...',
      '.F..###..F..',
      '....#S#..H..',
      '..F.....F...',
      '.H..F.F....V',
      '....~~B~~...',
      '.F..~~.~~.F.',
      '....F...F...',
    ],
    heroes: [
      { kind: 'knight', name: 'Mira', x: 5, y: 8 },
      { kind: 'archer', name: 'Tova', x: 3, y: 8 },
      { kind: 'warden', name: 'Sef', x: 4, y: 7 },
      { kind: 'mage', name: 'Ilya', x: 6, y: 8 },
      { kind: 'scout', name: 'Ren', x: 7, y: 7 },
    ],
    enemies: [
      { kind: 'raider', name: 'Ash Raider', x: 4, y: 4 },
      { kind: 'raider', name: 'Ash Raider', x: 7, y: 4 },
      { kind: 'cinder', name: 'Cinder Archer', x: 8, y: 2 },
      { kind: 'hound', name: 'Ember Hound', x: 2, y: 3 },
      { kind: 'hound', name: 'Ember Hound', x: 9, y: 5 },
      { kind: 'hexer', name: 'Hexer', x: 5, y: 1 },
      { kind: 'brute', name: 'Ash Brute', x: 6, y: 4 },
    ],
  },
  {
    id: 'vex',
    title: 'Mission 3 — Captain Vex at Dusk',
    shortTitle: 'Captain Vex at Dusk',
    objective: 'Defeat Captain Vex',
    objectiveKind: 'boss',
    intro: 'Vex waits in the ruin yard behind his brute and his hexer. Cut through and end it.',
    par: 9,
    map: [
      '..F..#...F..',
      '.H...#..H...',
      '....F....F..',
      '..##..rr.##.',
      '.V...rr....S',
      '..##..rr.##.',
      '....F....F..',
      '.F...#...H..',
      '..F..#...F..',
    ],
    heroes: [
      { kind: 'knight', name: 'Mira', x: 2, y: 4 },
      { kind: 'archer', name: 'Tova', x: 1, y: 3 },
      { kind: 'warden', name: 'Sef', x: 1, y: 5 },
      { kind: 'mage', name: 'Ilya', x: 0, y: 4 },
      { kind: 'scout', name: 'Ren', x: 3, y: 6 },
    ],
    enemies: [
      { kind: 'raider', name: 'Ash Raider', x: 7, y: 3 },
      { kind: 'raider', name: 'Ash Raider', x: 7, y: 5 },
      { kind: 'cinder', name: 'Cinder Archer', x: 9, y: 2 },
      { kind: 'hound', name: 'Ember Hound', x: 8, y: 6 },
      { kind: 'brute', name: 'Ash Brute', x: 8, y: 4 },
      { kind: 'hexer', name: 'Hexer', x: 10, y: 6 },
      { kind: 'captain', name: 'Captain Vex', x: 10, y: 4 },
    ],
  },
];

export const HELP_LINES = [
  ['Goal', 'Win each mission objective. Heroes act in initiative order — the queue on the right.'],
  ['Move', 'Click a blue tile (or move the cursor and press Enter). The white path previews the route.'],
  ['Attack', 'Click a red-ringed enemy to see the forecast, then click again (or Enter) to strike.'],
  ['Ability', 'Each hero has one ability: button or Q. Mend heals, Nova splashes, Piercing Shot reaches 4.'],
  ['Terrain', 'Pinewood +2 DEF & evade, costs 2. Hill +1 range. Shrine/Village heal. River & ruins block.'],
  ['Forecast', 'Damage, hit % and counterattack are shown before you commit. Esc undoes a move.'],
  ['Keys', 'Arrows/WASD cursor · Enter/Space confirm · Tab next hero · E end turn · H help · M mute'],
];
