// Procedural séance sounds (Web Audio, no audio files): glass chimes, a bell, a low thud.
const MUTE_KEY = 'wisp-weaver:muted';
// A minor pentatonic over two octaves: always consonant, slightly eerie.
const SCALE = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25, 783.99, 880];

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = (() => {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
})();

/** Must be called from a user gesture (pointerdown) before sounds can play. */
export const unlockAudio = () => {
  if (ctx) {
    if (ctx.state === 'suspended') void ctx.resume();
    return;
  }
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  // silence everything while the post is off-screen
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) void ctx.suspend();
    else void ctx.resume();
  });
};

export const isMuted = () => muted;

/** Shared audio graph for the music module (null until unlocked by a gesture). */
export const audioGraph = (): { ctx: AudioContext; out: GainNode } | null =>
  ctx && master ? { ctx, out: master } : null;

export const setMuted = (m: boolean) => {
  muted = m;
  try {
    localStorage.setItem(MUTE_KEY, m ? '1' : '0');
  } catch {
    /* storage may be unavailable */
  }
  if (master && ctx) master.gain.setTargetAtTime(m ? 0 : 0.5, ctx.currentTime, 0.05);
};

const tone = (freq: number, at: number, dur: number, type: OscillatorType, peak: number) => {
  if (!ctx || !master || muted) return;
  const t = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.05);
};

/** A glassy chime for each caught wisp, climbing with the combo. */
export const sfxCatch = (count: number, combo: number, kindred: boolean) => {
  const base = Math.min(SCALE.length - 4, Math.max(0, combo - 1));
  const notes = Math.min(4, Math.max(1, count));
  for (let i = 0; i < notes; i++) {
    const f = SCALE[Math.min(SCALE.length - 1, base + i * (kindred ? 2 : 1))]!;
    tone(f, i * 0.055, 0.7, 'sine', 0.18);
    tone(f * 2, i * 0.055, 0.35, 'triangle', 0.04);
  }
};

export const sfxLantern = () => {
  tone(523.25, 0, 1.6, 'sine', 0.22);
  tone(1046.5, 0.01, 1.2, 'sine', 0.08);
  tone(1567.98, 0.02, 0.8, 'sine', 0.04);
};

export const sfxHex = () => {
  tone(82, 0, 0.5, 'sawtooth', 0.12);
  tone(61.7, 0.04, 0.6, 'sine', 0.25);
};

export const sfxStart = () => {
  [0, 2, 4, 7].forEach((i, k) => tone(SCALE[i]!, k * 0.09, 1.1, 'sine', 0.12));
};

export const sfxEnd = () => {
  [7, 5, 3, 0].forEach((i, k) => tone(SCALE[i]!, k * 0.14, 1.3, 'sine', 0.12));
};

export const buzz = (ms: number) => {
  // browsers refuse vibration until the frame has had a real tap
  const activated = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  if (activated && !activated.hasBeenActive) return;
  if (typeof navigator.vibrate === 'function') navigator.vibrate(ms);
};
