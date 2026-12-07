// Wisp Weaver: deterministic "night" (daily level) generator.
// Every player gets the same spawns for a given UTC date.

export type WispKind = 'wisp' | 'hex' | 'lantern';
export type PathKind = 'drift' | 'sine' | 'orbit' | 'dart';

export type Spawn = {
  id: number;
  t: number; // seconds after the round starts
  kind: WispKind;
  color: number; // 0..3 for wisps; ignored otherwise
  path: PathKind;
  life: number; // seconds on screen
  // path parameters, normalised to the play area (0..1)
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  amp: number;
  freq: number;
  phase: number;
  r: number;
};

export type Omen = {
  id: 'calm' | 'restless' | 'bloodMoon' | 'kindred' | 'lanterns' | 'fog';
  name: string;
  text: string;
};

export type Night = {
  date: string;
  number: number;
  omen: Omen;
  duration: number;
  spawns: Spawn[];
};

export const WISP_COLORS = ['#ffcf7a', '#9fd8ff', '#ff9ec7', '#a8f0b4'] as const;
export const WISP_NAMES = ['Ember', 'Frost', 'Rose', 'Fern'] as const;
export const ROUND_SECONDS = 60;
export const EPOCH = '2026-12-07';

export const OMENS: readonly Omen[] = [
  { id: 'calm', name: 'A Calm Night', text: 'The spirits drift slowly tonight.' },
  { id: 'restless', name: 'Restless Spirits', text: 'The wisps are quick and nervous.' },
  { id: 'bloodMoon', name: 'Blood Moon', text: 'More hexes walk abroad. Mind your candles.' },
  { id: 'kindred', name: 'Kindred Night', text: 'Wisps gather in great flocks of one colour.' },
  { id: 'lanterns', name: 'Night of Lanterns', text: 'Golden lanterns appear more often.' },
  { id: 'fog', name: 'Thick Fog', text: 'Wisps vanish sooner. Be quick.' },
];

// ---------- seeded randomness ----------

const hashString = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

export const mulberry32 = (seed: number) => {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// ---------- dates ----------

export const utcDate = (d: Date = new Date()): string => d.toISOString().slice(0, 10);

export const addDays = (date: string, n: number): string => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return utcDate(d);
};

export const nightNumber = (date: string): number =>
  Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${EPOCH}T00:00:00Z`)) / 86400000) + 1;

export const omenFor = (date: string): Omen => {
  const rnd = mulberry32(hashString(`omen:${date}`));
  return OMENS[Math.floor(rnd() * OMENS.length)]!;
};

// ---------- generation ----------

export const generateNight = (date: string): Night => {
  const rnd = mulberry32(hashString(`wisp-weaver:${date}`));
  const omen = omenFor(date);
  const r = (a: number, b: number) => a + rnd() * (b - a);
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)]!;

  const speed = omen.id === 'restless' ? 1.35 : omen.id === 'calm' ? 0.75 : 1;
  const lifeScale = omen.id === 'fog' ? 0.7 : 1;
  const hexChance = omen.id === 'bloodMoon' ? 0.22 : 0.1;
  const lanternCount = omen.id === 'lanterns' ? 5 : 2;
  const flockSize = omen.id === 'kindred' ? [4, 6] : [3, 4];

  const spawns: Spawn[] = [];
  let id = 0;
  const add = (s: Omit<Spawn, 'id'>) => spawns.push({ ...s, id: id++ });

  const edgePoint = (): [number, number] => {
    const side = Math.floor(rnd() * 4);
    const u = r(0.1, 0.9);
    return side === 0 ? [-0.06, u] : side === 1 ? [1.06, u] : side === 2 ? [u, -0.06] : [u, 1.06];
  };

  let t = 0.6;
  while (t < ROUND_SECONDS - 1.5) {
    const progress = t / ROUND_SECONDS;
    const roll = rnd();
    if (roll < 0.34) {
      // a flock: same colour, orbiting one centre. Best target for a kindred loop.
      const color = Math.floor(rnd() * 4);
      const n = Math.floor(r(flockSize[0]!, flockSize[1]! + 1));
      const cx = r(0.22, 0.78);
      const cy = r(0.22, 0.78);
      const radius = r(0.06, 0.12);
      const life = r(6, 9) * lifeScale;
      const freq = r(0.5, 0.9) * speed * (rnd() < 0.5 ? -1 : 1);
      for (let i = 0; i < n; i++) {
        const isHex = progress > 0.25 && i === 0 && rnd() < hexChance * 2;
        add({
          t,
          kind: isHex ? 'hex' : 'wisp',
          color,
          path: 'orbit',
          life,
          x0: cx,
          y0: cy,
          x1: cx,
          y1: cy,
          amp: 0,
          freq,
          phase: (i / n) * Math.PI * 2,
          r: isHex ? radius * 1.8 : radius,
        });
      }
      t += r(1.4, 2.2) / (0.8 + progress);
    } else {
      const kind: WispKind = progress > 0.12 && rnd() < hexChance ? 'hex' : 'wisp';
      const path = pick<PathKind>(['drift', 'sine', 'dart', 'drift']);
      const [x0, y0] = edgePoint();
      const [x1, y1] = path === 'dart' ? [r(0.15, 0.85), r(0.15, 0.85)] : [1 - x0 + r(-0.2, 0.2), 1 - y0 + r(-0.2, 0.2)];
      add({
        t,
        kind,
        color: Math.floor(rnd() * 4),
        path,
        life: (path === 'dart' ? r(5, 7) : r(6, 9) / speed) * lifeScale,
        x0: path === 'dart' ? r(0.15, 0.85) : x0,
        y0: path === 'dart' ? r(0.15, 0.85) : y0,
        x1,
        y1,
        amp: r(0.04, 0.12),
        freq: r(0.6, 1.4) * speed,
        phase: r(0, Math.PI * 2),
        r: 0,
      });
      t += r(0.35, 0.8) / (0.7 + progress * 1.1);
    }
  }

  for (let i = 0; i < lanternCount; i++) {
    const [x0, y0] = edgePoint();
    add({
      t: r(8, ROUND_SECONDS - 10),
      kind: 'lantern',
      color: 0,
      path: 'sine',
      life: 6 * lifeScale,
      x0,
      y0,
      x1: 1 - x0,
      y1: 1 - y0,
      amp: 0.08,
      freq: 0.8,
      phase: r(0, 6),
      r: 0,
    });
  }

  spawns.sort((a, b) => a.t - b.t || a.id - b.id);
  return { date, number: nightNumber(date), omen, duration: ROUND_SECONDS, spawns };
};

// ---------- motion ----------

const ease = (x: number) => x * x * (3 - 2 * x);

/** Normalised position of a spawn `age` seconds after it appeared. */
export const positionAt = (s: Spawn, age: number): [number, number] => {
  const k = Math.min(1, Math.max(0, age / s.life));
  switch (s.path) {
    case 'orbit': {
      const a = s.phase + age * s.freq * Math.PI;
      const breathe = 1 + 0.15 * Math.sin(age * 1.7 + s.phase);
      return [s.x0 + Math.cos(a) * s.r * breathe, s.y0 + Math.sin(a) * s.r * breathe * 1.1];
    }
    case 'dart': {
      // hop between seeded points, pausing in between
      const hop = Math.floor(age / 1.3);
      const local = ease(Math.min(1, (age % 1.3) / 0.7));
      const pt = (n: number): [number, number] => {
        const rr = mulberry32(s.id * 7919 + n * 104729);
        return n === 0 ? [s.x0, s.y0] : [0.12 + rr() * 0.76, 0.12 + rr() * 0.76];
      };
      const [ax, ay] = pt(hop);
      const [bx, by] = pt(hop + 1);
      return [ax + (bx - ax) * local, ay + (by - ay) * local];
    }
    case 'sine': {
      const x = s.x0 + (s.x1 - s.x0) * k;
      const y = s.y0 + (s.y1 - s.y0) * k;
      const dx = s.x1 - s.x0;
      const dy = s.y1 - s.y0;
      const len = Math.hypot(dx, dy) || 1;
      const w = Math.sin(age * s.freq * Math.PI + s.phase) * s.amp;
      return [x + (-dy / len) * w, y + (dx / len) * w];
    }
    case 'drift':
    default: {
      const x = s.x0 + (s.x1 - s.x0) * k;
      const y = s.y0 + (s.y1 - s.y0) * k;
      return [x + Math.sin(age * s.freq + s.phase) * s.amp * 0.5, y + Math.cos(age * s.freq * 0.8 + s.phase) * s.amp * 0.5];
    }
  }
};

// ---------- scoring ----------

export const WISP_POINTS = 10;
export const LANTERN_POINTS = 50;
export const MAX_COMBO = 8;

/** Points for one loop: kindred (all same colour) loops grow with the square of their size. */
export const loopPoints = (colors: number[], lanterns: number, combo: number): { points: number; kindred: boolean } => {
  const n = colors.length;
  const kindred = n >= 2 && colors.every((c) => c === colors[0]);
  const base = n * WISP_POINTS + (kindred ? n * n * WISP_POINTS : 0) + lanterns * LANTERN_POINTS;
  return { points: base * Math.min(combo, MAX_COMBO), kindred };
};

/** Generous upper bound used by the server to reject impossible scores. */
export const maxPlausibleScore = (night: Night): number => {
  const wisps = night.spawns.filter((s) => s.kind !== 'hex').length;
  return wisps * (WISP_POINTS + 9 * WISP_POINTS + LANTERN_POINTS) * MAX_COMBO;
};
