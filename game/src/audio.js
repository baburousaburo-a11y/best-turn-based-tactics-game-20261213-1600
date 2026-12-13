// Ember Banner — synthesised sound. No audio files: every select click, bowstring,
// blade hit, heal chime and victory horn is a small WebAudio recipe. M mutes.

let ctx = null;
let muted = false;
let master = null;

export function isMuted() { return muted; }

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

function ensureContext() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  return ctx;
}

// One oscillator note with a soft envelope; optional pitch slide.
function tone(freq, dur, type, gain, slideTo, delay) {
  const ac = ensureContext();
  if (!ac || muted) return;
  const t0 = ac.currentTime + (delay || 0);
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain || 0.18, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

// Filtered noise burst for impacts, splashes and whooshes.
function noise(dur, gain, filterFreq, delay, type) {
  const ac = ensureContext();
  if (!ac || muted) return;
  const t0 = ac.currentTime + (delay || 0);
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = type || 'lowpass';
  filter.frequency.value = filterFreq || 900;
  const g = ac.createGain();
  g.gain.setValueAtTime(gain || 0.2, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.09, 'triangle', 0.12, 880); },
  cursor() { tone(440, 0.04, 'sine', 0.05); },
  move() { noise(0.16, 0.08, 600); tone(196, 0.12, 'sine', 0.05, 147); },
  step() { noise(0.05, 0.05, 500); },
  bow() { noise(0.18, 0.14, 2600, 0, 'bandpass'); tone(880, 0.16, 'sine', 0.06, 440); },
  blade() { noise(0.14, 0.16, 3400, 0, 'highpass'); tone(1175, 0.1, 'triangle', 0.08, 587); },
  magic() { tone(523, 0.3, 'sine', 0.12, 1047); tone(784, 0.34, 'sine', 0.09, 1568, 0.05); noise(0.3, 0.07, 1800, 0, 'bandpass'); },
  hit() { noise(0.18, 0.26, 700); tone(110, 0.2, 'sine', 0.22, 55); },
  crit() { noise(0.24, 0.3, 900); tone(1568, 0.22, 'square', 0.07, 784); tone(82, 0.3, 'sine', 0.26, 41); },
  miss() { noise(0.2, 0.1, 2200, 0, 'bandpass'); },
  heal() { tone(659, 0.32, 'sine', 0.12); tone(880, 0.38, 'sine', 0.11, null, 0.09); tone(1319, 0.44, 'sine', 0.09, null, 0.18); },
  guard() { tone(262, 0.3, 'triangle', 0.14); tone(392, 0.34, 'triangle', 0.12, null, 0.07); },
  smoke() { noise(0.4, 0.12, 900, 0, 'bandpass'); },
  death() { tone(220, 0.45, 'sawtooth', 0.08, 55); noise(0.35, 0.14, 500); },
  turn() { tone(392, 0.14, 'triangle', 0.1); tone(523, 0.18, 'triangle', 0.1, null, 0.09); },
  enemyTurn() { tone(311, 0.16, 'triangle', 0.1); tone(233, 0.22, 'triangle', 0.1, null, 0.1); },
  error() { tone(185, 0.16, 'square', 0.06, 147); },
  victory() {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.55, 'triangle', 0.16, null, i * 0.14));
    tone(1319, 0.9, 'sine', 0.12, null, 0.6);
    noise(0.7, 0.05, 5000, 0.2, 'highpass');
  },
  defeat() {
    [392, 349, 311, 233].forEach((f, i) => tone(f, 0.6, 'triangle', 0.14, null, i * 0.18));
  },
};

export function playAttackSound(kind) {
  if (kind === 'archer' || kind === 'cinder') sfx.bow();
  else if (kind === 'mage' || kind === 'hexer' || kind === 'warden') sfx.magic();
  else sfx.blade();
}
