// Generative séance ambience: a drone, a breath of wind and a slow music box.
// Composed in code (no audio files); each omen has its own theme.
import type { Omen } from '../shared/night';
import { audioGraph } from './sound';

type Theme = {
  root: number; // Hz of the drone
  scale: number[]; // semitones above the melody root
  melodyRoot: number;
  beat: number; // seconds between melody steps
  density: number; // chance a step plays a note
  wind: number; // 0..1 loudness of the wind
  wave: OscillatorType; // music-box timbre
  droneDetune: number; // cents; more = more unsettling
};

const MINOR_PENTA = [0, 3, 5, 7, 10, 12, 15];
const HARMONIC_MINOR = [0, 2, 3, 5, 7, 8, 11, 12];
const DORIAN = [0, 2, 3, 5, 7, 9, 10, 12];
const PHRYGIAN = [0, 1, 3, 5, 7, 8, 10, 12];
const LYDIAN_BRIGHT = [0, 2, 4, 6, 7, 9, 11, 12];

const THEMES: Record<Omen['id'], Theme> = {
  calm: { root: 55, scale: MINOR_PENTA, melodyRoot: 440, beat: 0.9, density: 0.45, wind: 0.25, wave: 'sine', droneDetune: 4 },
  restless: { root: 61.74, scale: DORIAN, melodyRoot: 493.88, beat: 0.42, density: 0.6, wind: 0.35, wave: 'triangle', droneDetune: 9 },
  bloodMoon: { root: 51.91, scale: PHRYGIAN, melodyRoot: 415.3, beat: 0.75, density: 0.4, wind: 0.3, wave: 'triangle', droneDetune: 16 },
  kindred: { root: 58.27, scale: HARMONIC_MINOR, melodyRoot: 466.16, beat: 0.6, density: 0.55, wind: 0.2, wave: 'sine', droneDetune: 5 },
  lanterns: { root: 65.41, scale: LYDIAN_BRIGHT, melodyRoot: 523.25, beat: 0.7, density: 0.5, wind: 0.15, wave: 'sine', droneDetune: 3 },
  fog: { root: 49, scale: MINOR_PENTA, melodyRoot: 392, beat: 1.1, density: 0.3, wind: 0.75, wave: 'sine', droneDetune: 7 },
};

let bus: GainNode | null = null;
let stopFns: (() => void)[] = [];
let timer: number | undefined;

const noiseBuffer = (ctx: AudioContext) => {
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; // brown-ish noise
    d[i] = last * 3.5;
  }
  return buf;
};

export const isMusicPlaying = () => bus !== null;

/** Starts the night's theme. Needs audio to be unlocked by a gesture first. */
export const startMusic = (omen: Omen) => {
  const g = audioGraph();
  if (!g || bus) return;
  const { ctx, out } = g;
  const t = THEMES[omen.id];
  const now = ctx.currentTime;

  bus = ctx.createGain();
  bus.gain.setValueAtTime(0.0001, now);
  bus.gain.exponentialRampToValueAtTime(0.55, now + 3);
  bus.connect(out);

  // echo for a cavernous parlour
  const delay = ctx.createDelay(1);
  delay.delayTime.value = 0.37;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.38;
  const damp = ctx.createBiquadFilter();
  damp.type = 'lowpass';
  damp.frequency.value = 1800;
  delay.connect(damp).connect(feedback).connect(delay);
  damp.connect(bus);

  // drone: root and fifth, slowly breathing
  const droneOut = ctx.createGain();
  droneOut.gain.value = 0.09;
  const droneLp = ctx.createBiquadFilter();
  droneLp.type = 'lowpass';
  droneLp.frequency.value = 520;
  droneOut.connect(droneLp).connect(bus);
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.04;
  lfo.connect(lfoGain).connect(droneOut.gain);
  lfo.start();
  const drones = [t.root, t.root * 1.5, t.root * 2].map((f, i) => {
    const o = ctx.createOscillator();
    o.type = i === 1 ? 'triangle' : 'sine';
    o.frequency.value = f;
    o.detune.value = (i - 1) * t.droneDetune;
    o.connect(droneOut);
    o.start();
    return o;
  });

  // wind
  const wind = ctx.createBufferSource();
  wind.buffer = noiseBuffer(ctx);
  wind.loop = true;
  const windBp = ctx.createBiquadFilter();
  windBp.type = 'bandpass';
  windBp.frequency.value = 500;
  windBp.Q.value = 0.8;
  const windGain = ctx.createGain();
  windGain.gain.value = 0.05 * t.wind;
  const windLfo = ctx.createOscillator();
  windLfo.frequency.value = 0.05;
  const windLfoGain = ctx.createGain();
  windLfoGain.gain.value = 300;
  windLfo.connect(windLfoGain).connect(windBp.frequency);
  wind.connect(windBp).connect(windGain).connect(bus);
  wind.start();
  windLfo.start();

  // music box: a random walk over the theme's scale, scheduled slightly ahead
  let step = Math.floor(t.scale.length / 2);
  let next = now + 1.2;
  const pluck = (when: number, freq: number, vel: number) => {
    const o = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const env = ctx.createGain();
    o.type = t.wave;
    o2.type = 'sine';
    o.frequency.value = freq;
    o2.frequency.value = freq * 3.01; // the metallic overtone of a comb tooth
    const o2g = ctx.createGain();
    o2g.gain.value = 0.18;
    env.gain.setValueAtTime(0.0001, when);
    env.gain.exponentialRampToValueAtTime(0.07 * vel, when + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, when + 1.8);
    o.connect(env);
    o2.connect(o2g).connect(env);
    env.connect(bus!);
    env.connect(delay);
    o.start(when);
    o2.start(when);
    o.stop(when + 1.9);
    o2.stop(when + 1.9);
  };
  const tick = () => {
    if (!bus) return;
    while (next < ctx.currentTime + 0.6) {
      if (Math.random() < t.density) {
        step = Math.max(0, Math.min(t.scale.length - 1, step + Math.floor(Math.random() * 5) - 2));
        const f = t.melodyRoot * 2 ** (t.scale[step]! / 12);
        pluck(next, f, 0.6 + Math.random() * 0.4);
        if (Math.random() < 0.18) pluck(next, f / 2, 0.5); // an occasional low octave
      }
      next += t.beat * (Math.random() < 0.15 ? 2 : 1);
    }
  };
  tick();
  timer = window.setInterval(tick, 200);

  stopFns = [
    () => drones.forEach((o) => o.stop()),
    () => lfo.stop(),
    () => wind.stop(),
    () => windLfo.stop(),
  ];
};

/** Fades the theme out and releases its nodes. */
export const stopMusic = (fade = 2) => {
  const g = audioGraph();
  if (!bus || !g) return;
  window.clearInterval(timer);
  const b = bus;
  const fns = stopFns;
  bus = null;
  stopFns = [];
  b.gain.cancelScheduledValues(g.ctx.currentTime);
  b.gain.setTargetAtTime(0.0001, g.ctx.currentTime, fade / 4);
  window.setTimeout(() => {
    fns.forEach((f) => f());
    b.disconnect();
  }, fade * 1000 + 200);
};
