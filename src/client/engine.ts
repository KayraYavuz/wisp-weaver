// Wisp Weaver canvas engine: wisps, loop drawing, capture, particles.
import {
  LANTERN_POINTS,
  MAX_COMBO,
  WISP_COLORS,
  loopPoints,
  positionAt,
} from '../shared/night';
import type { Night, Spawn } from '../shared/night';
import { startMusic, stopMusic } from './music';
import { buzz, sfxCatch, sfxEnd, sfxHex, sfxLantern, sfxStart, unlockAudio } from './sound';

export type RunResult = {
  score: number;
  caught: number;
  loops: number;
  kindredLoops: number;
  bestCombo: number;
  bestLoop: number;
  hexes: number;
  candlesLeft: number;
};

export type HudState = {
  score: number;
  timeLeft: number;
  candles: number;
  combo: number;
  slowed: boolean;
};

type Callbacks = {
  onStart: () => void;
  onHud: (h: HudState) => void;
  onEnd: (r: RunResult) => void;
};

type Pt = { x: number; y: number; t: number };
type Particle = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number };
type Popup = { text: string; x: number; y: number; age: number; color: string; size: number };
type Ring = { x: number; y: number; age: number; color: string };
type Live = { s: Spawn; x: number; y: number; tail: { x: number; y: number }[]; caught: boolean; ang?: number };

const HEX_COLOR = '#c2413b';
const LANTERN_COLOR = '#fff1b8';
const TRAIL_MAX_AGE = 0.9;
const TRAIL_MAX_LEN = 1150;
const COMBO_WINDOW = 1.6;
const SLOW_SECONDS = 4;

// Pre-rendered glow sprites: one radial gradient per colour, drawn once, then blitted.
const spriteCache = new Map<string, HTMLCanvasElement>();
const SPRITE_R = 64;
const glowSprite = (color: string): HTMLCanvasElement => {
  const hit = spriteCache.get(color);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = c.height = SPRITE_R * 2;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(SPRITE_R, SPRITE_R, 0, SPRITE_R, SPRITE_R, SPRITE_R);
  grad.addColorStop(0, color);
  grad.addColorStop(0.25, color + 'aa');
  grad.addColorStop(1, color + '00');
  g.fillStyle = grad;
  g.fillRect(0, 0, SPRITE_R * 2, SPRITE_R * 2);
  spriteCache.set(color, c);
  return c;
};

const MAX_PARTICLES = 260;

const segIntersect = (a: Pt, b: Pt, c: Pt, d: Pt): { x: number; y: number } | null => {
  const r1x = b.x - a.x;
  const r1y = b.y - a.y;
  const r2x = d.x - c.x;
  const r2y = d.y - c.y;
  const den = r1x * r2y - r1y * r2x;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c.x - a.x) * r2y - (c.y - a.y) * r2x) / den;
  const u = ((c.x - a.x) * r1y - (c.y - a.y) * r1x) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { x: a.x + t * r1x, y: a.y + t * r1y };
};

const inPolygon = (x: number, y: number, poly: { x: number; y: number }[]): boolean => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
};

const polyArea = (poly: { x: number; y: number }[]): number => {
  let s = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    s += (poly[j]!.x + poly[i]!.x) * (poly[j]!.y - poly[i]!.y);
  }
  return Math.abs(s / 2);
};

export class WispEngine {
  private ctx: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  private dpr = 1;
  private raf = 0;
  private last = 0;
  private phase: 'intro' | 'play' | 'over' = 'intro';
  private clock = 0; // round seconds (slows with lanterns)
  private realClock = 0;
  private next = 0; // index into spawns
  private live: Live[] = [];
  private trail: Pt[] = [];
  private drawing = false;
  private particles: Particle[] = [];
  private popups: Popup[] = [];
  private rings: Ring[] = [];
  private flash: { color: string; a: number } | null = null;
  private shake = 0;
  private slowUntil = -1;
  private lastLoopAt = -99;
  private combo = 0;
  private result: RunResult = {
    score: 0,
    caught: 0,
    loops: 0,
    kindredLoops: 0,
    bestCombo: 0,
    bestLoop: 0,
    hexes: 0,
    candlesLeft: 3,
  };
  private hudKey = '';
  private paused = false;
  private readonly intro: Live[] = [];
  private loopPoly: { pts: { x: number; y: number }[]; age: number; ok: boolean } | null = null;

  constructor(
    private canvas: HTMLCanvasElement,
    private night: Night,
    private cb: Callbacks,
    private reduced: boolean
  ) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D not available');
    this.ctx = ctx;
    this.resize();
    // three gentle ember wisps: looping them is the tutorial and the start button
    for (let i = 0; i < 3; i++) {
      const s: Spawn = {
        id: -1 - i,
        t: 0,
        kind: 'wisp',
        color: 0,
        path: 'orbit',
        life: 1e9,
        x0: 0.5,
        y0: 0.45,
        x1: 0.5,
        y1: 0.45,
        amp: 0,
        freq: 0.35,
        phase: (i / 3) * Math.PI * 2,
        r: 0.07,
      };
      this.intro.push({ s, x: 0, y: 0, tail: [], caught: false });
    }
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onUp);
    window.addEventListener('resize', this.resize);
    document.addEventListener('visibilitychange', this.onVisibility);
    if (location.search.includes('demo')) (window as unknown as { __wisps?: () => unknown }).__wisps = () => this.snapshot();
    this.raf = requestAnimationFrame(this.frame);
  }

  /** Demo-recording hook (only exposed with ?demo in the URL): live spirit positions. */
  snapshot() {
    const pool = this.phase === 'intro' ? this.intro : this.live;
    return {
      phase: this.phase,
      wisps: pool
        .filter((l) => !l.caught && this.alphaFor(l) > 0.6)
        .map((l) => ({ x: l.x, y: l.y, kind: l.s.kind, color: l.s.color })),
    };
  }

  /** Leaving the post mid-round freezes the séance instead of burning the candle. */
  private onVisibility = () => {
    this.paused = document.hidden;
    this.drawing = false;
    this.trail = [];
    this.last = 0;
  };

  destroy() {
    cancelAnimationFrame(this.raf);
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointermove', this.onMove);
    this.canvas.removeEventListener('pointerup', this.onUp);
    this.canvas.removeEventListener('pointercancel', this.onUp);
    window.removeEventListener('resize', this.resize);
    document.removeEventListener('visibilitychange', this.onVisibility);
    stopMusic(0.5);
  }

  private resize = () => {
    const rect = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(rect.width < 600 ? 1.5 : 2, window.devicePixelRatio || 1);
    this.w = rect.width;
    this.h = rect.height;
    this.canvas.width = Math.round(rect.width * this.dpr);
    this.canvas.height = Math.round(rect.height * this.dpr);
  };

  // ---------- input ----------

  private point(e: PointerEvent): Pt {
    const rect = this.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top, t: this.realClock };
  }

  private onDown = (e: PointerEvent) => {
    if (this.phase === 'over') return;
    unlockAudio();
    startMusic(this.night.omen);
    this.canvas.setPointerCapture(e.pointerId);
    this.drawing = true;
    this.trail = [this.point(e)];
  };

  private onMove = (e: PointerEvent) => {
    if (!this.drawing) return;
    const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [e];
    for (const ev of events.length ? events : [e]) this.addPoint(this.point(ev));
  };

  private onUp = () => {
    this.drawing = false;
  };

  private addPoint(p: Pt) {
    const lastPt = this.trail[this.trail.length - 1];
    if (lastPt && Math.hypot(p.x - lastPt.x, p.y - lastPt.y) < 6) return;
    this.trail.push(p);
    if (!this.reduced && Math.random() < 0.25 && this.particles.length < MAX_PARTICLES) {
      this.particles.push({
        x: p.x,
        y: p.y,
        vx: (Math.random() - 0.5) * 20,
        vy: -10 - Math.random() * 20,
        life: 0,
        max: 0.6,
        color: '#cfeee4',
        size: 1.5,
      });
    }
    const n = this.trail.length;
    if (n < 4) return;
    const a = this.trail[n - 2]!;
    const b = this.trail[n - 1]!;
    for (let i = n - 4; i >= 0; i--) {
      const hit = segIntersect(this.trail[i]!, this.trail[i + 1]!, a, b);
      if (!hit) continue;
      const poly = [hit, ...this.trail.slice(i + 1, n - 1)];
      if (polyArea(poly) > 700) this.closeLoop(poly);
      this.trail = [{ ...hit, t: p.t }, b];
      return;
    }
  }

  // ---------- capture ----------

  private closeLoop(poly: { x: number; y: number }[]) {
    const pool = this.phase === 'intro' ? this.intro : this.live;
    const inside = pool.filter((l) => !l.caught && inPolygon(l.x, l.y, poly));
    if (!inside.length) {
      this.loopPoly = { pts: poly, age: 0, ok: false };
      return;
    }
    const hex = inside.find((l) => l.s.kind === 'hex');
    if (hex) {
      this.loopPoly = { pts: poly, age: 0, ok: false };
      hex.caught = true;
      this.result.hexes++;
      this.result.candlesLeft = Math.max(0, this.result.candlesLeft - 1);
      this.combo = 0;
      this.burst(hex.x, hex.y, HEX_COLOR, 30);
      this.rings.push({ x: hex.x, y: hex.y, age: 0, color: HEX_COLOR });
      this.popup('A candle is snuffed!', hex.x, hex.y - 20, HEX_COLOR, 22);
      this.flash = { color: HEX_COLOR, a: 0.35 };
      sfxHex();
      if (!this.reduced) {
        this.shake = 0.35;
        buzz(70);
      }
      if (this.result.candlesLeft === 0) this.end();
      return;
    }

    this.loopPoly = { pts: poly, age: 0, ok: true };
    for (const l of inside) {
      l.caught = true;
      const color = l.s.kind === 'lantern' ? LANTERN_COLOR : WISP_COLORS[l.s.color]!;
      this.burst(l.x, l.y, color, this.reduced ? 6 : 16);
      this.rings.push({ x: l.x, y: l.y, age: 0, color });
    }
    const cx = inside.reduce((s, l) => s + l.x, 0) / inside.length;
    const cy = inside.reduce((s, l) => s + l.y, 0) / inside.length;

    if (this.phase === 'intro') {
      if (this.intro.every((l) => l.caught) || inside.length >= 2) {
        for (const l of this.intro) l.caught = true;
        this.popup('The séance begins', this.w / 2, this.h * 0.45, '#ffcf7a', 30);
        this.phase = 'play';
        sfxStart();
        this.cb.onStart();
      }
      return;
    }

    const now = this.realClock;
    this.combo = now - this.lastLoopAt <= COMBO_WINDOW ? Math.min(MAX_COMBO, this.combo + 1) : 1;
    this.lastLoopAt = now;
    const wisps = inside.filter((l) => l.s.kind === 'wisp');
    const lanterns = inside.length - wisps.length;
    const { points, kindred } = loopPoints(
      wisps.map((l) => l.s.color),
      lanterns,
      this.combo
    );
    this.result.score += points;
    this.result.caught += inside.length;
    this.result.loops++;
    this.result.bestCombo = Math.max(this.result.bestCombo, this.combo);
    this.result.bestLoop = Math.max(this.result.bestLoop, inside.length);
    if (kindred) this.result.kindredLoops++;
    sfxCatch(inside.length, this.combo, kindred);
    if (lanterns) sfxLantern();
    if (!this.reduced) buzz(12);

    const color = kindred ? WISP_COLORS[wisps[0]!.s.color]! : '#eadfce';
    this.popup(`+${points}`, cx, cy, color, 26 + Math.min(20, inside.length * 2));
    if (kindred && wisps.length >= 3) this.popup(`Kindred ×${wisps.length}`, cx, cy + 28, color, 20);
    if (this.combo >= 2) this.popup(`Combo ×${this.combo}`, cx, cy - 30, '#ffcf7a', 18);
    if (lanterns) {
      this.slowUntil = this.clock + SLOW_SECONDS;
      this.popup(`Time slows · +${LANTERN_POINTS}`, cx, cy + 52, LANTERN_COLOR, 18);
    }
    if (kindred && wisps.length >= 4) this.flash = { color, a: 0.22 };
  }

  private end() {
    if (this.phase === 'over') return;
    this.phase = 'over';
    sfxEnd();
    stopMusic(3);
    this.drawing = false;
    this.trail = [];
    this.pushHud(true);
    setTimeout(() => this.cb.onEnd({ ...this.result }), 900);
  }

  // ---------- effects ----------

  private burst(x: number, y: number, color: string, n: number) {
    const room = Math.max(0, MAX_PARTICLES - this.particles.length);
    for (let i = 0; i < Math.min(n, room); i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 40 + Math.random() * 160;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0,
        max: 0.5 + Math.random() * 0.6,
        color,
        size: 1.5 + Math.random() * 2.5,
      });
    }
  }

  private popup(text: string, x: number, y: number, color: string, size: number) {
    this.popups.push({ text, x, y, age: 0, color, size });
  }

  // ---------- loop ----------

  private frame = (ts: number) => {
    const dt = Math.min(0.05, this.last ? (ts - this.last) / 1000 : 0);
    this.last = ts;
    if (!this.paused) this.update(dt);
    this.render();
    this.raf = requestAnimationFrame(this.frame);
  };

  private update(dt: number) {
    this.realClock += dt;
    const slowed = this.clock < this.slowUntil;
    const wdt = this.phase === 'play' ? dt * (slowed ? 0.45 : 1) : 0;
    this.clock += wdt;

    if (this.phase === 'play') {
      const spawns = this.night.spawns;
      while (this.next < spawns.length && spawns[this.next]!.t <= this.clock) {
        this.live.push({ s: spawns[this.next]!, x: -100, y: -100, tail: [], caught: false });
        this.next++;
      }
      if (this.clock >= this.night.duration) this.end();
      if (this.combo && this.realClock - this.lastLoopAt > COMBO_WINDOW) this.combo = 0;
    }

    const pool = this.phase === 'intro' ? this.intro : this.live;
    const age = (l: Live) => (this.phase === 'intro' ? this.realClock : this.clock - l.s.t);
    for (const l of pool) {
      const [nx, ny] = positionAt(l.s, age(l));
      l.x = nx * this.w;
      l.y = ny * this.h;
      l.tail.unshift({ x: l.x, y: l.y });
      if (l.tail.length > 6) l.tail.pop();
    }
    if (this.phase !== 'intro') {
      this.live = this.live.filter((l) => !l.caught && this.clock - l.s.t < l.s.life);
    }

    const cutoff = this.realClock - TRAIL_MAX_AGE;
    while (this.trail.length > 1 && this.trail[0]!.t < cutoff) this.trail.shift();
    let len = 0;
    for (let i = this.trail.length - 1; i > 0; i--) {
      len += Math.hypot(this.trail[i]!.x - this.trail[i - 1]!.x, this.trail[i]!.y - this.trail[i - 1]!.y);
      if (len > TRAIL_MAX_LEN) {
        this.trail = this.trail.slice(i);
        break;
      }
    }

    for (const p of this.particles) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy = p.vy * 0.94 - 12 * dt;
    }
    this.particles = this.particles.filter((p) => p.life < p.max);
    for (const p of this.popups) p.age += dt;
    this.popups = this.popups.filter((p) => p.age < 1.2);
    for (const r of this.rings) r.age += dt;
    this.rings = this.rings.filter((r) => r.age < 0.6);
    if (this.loopPoly) {
      this.loopPoly.age += dt;
      if (this.loopPoly.age > 0.5) this.loopPoly = null;
    }
    if (this.flash) {
      this.flash.a -= dt * 0.8;
      if (this.flash.a <= 0) this.flash = null;
    }
    this.shake = Math.max(0, this.shake - dt);
    this.pushHud(false);
  }

  private pushHud(force: boolean) {
    const timeLeft = Math.max(0, this.night.duration - this.clock);
    const hud: HudState = {
      score: this.result.score,
      timeLeft,
      candles: this.result.candlesLeft,
      combo: this.combo,
      slowed: this.clock < this.slowUntil,
    };
    const key = `${hud.score}|${Math.ceil(timeLeft)}|${hud.candles}|${hud.combo}|${hud.slowed}`;
    if (force || key !== this.hudKey) {
      this.hudKey = key;
      this.cb.onHud(hud);
    }
  }

  // ---------- drawing ----------

  private render() {
    const { ctx, w, h } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (this.shake > 0) {
      const s = this.shake * 14;
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }

    if (this.phase === 'intro') this.drawGuide();

    // loop flash
    if (this.loopPoly) {
      const k = 1 - this.loopPoly.age / 0.5;
      ctx.beginPath();
      this.loopPoly.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      ctx.fillStyle = this.loopPoly.ok ? `rgba(207, 238, 228, ${0.22 * k})` : `rgba(194, 65, 59, ${0.18 * k})`;
      ctx.fill();
    }

    const pool = this.phase === 'intro' ? this.intro : this.live;
    for (const l of pool) if (!l.caught && l.s.kind === 'hex') this.drawHexFace(l);
    for (const l of pool) if (!l.caught) this.drawWisp(l);

    this.drawTrail();

    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.particles) {
      const k = 1 - p.life / p.max;
      ctx.globalAlpha = k;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + k * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    for (const r of this.rings) {
      const k = r.age / 0.6;
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(r.x, r.y, 10 + k * 46, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    for (const p of this.popups) {
      const k = p.age / 1.2;
      ctx.globalAlpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      ctx.font = `${p.size}px 'IM Fell English', Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y - p.age * 40);
    }
    ctx.globalAlpha = 1;

    if (this.clock < this.slowUntil) {
      const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.7);
      g.addColorStop(0, 'rgba(255, 241, 184, 0)');
      g.addColorStop(1, 'rgba(255, 207, 122, 0.18)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    if (this.flash) {
      ctx.fillStyle = this.flash.color;
      ctx.globalAlpha = Math.max(0, this.flash.a);
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }
  }

  private alphaFor(l: Live): number {
    if (this.phase === 'intro') return 1;
    const age = this.clock - l.s.t;
    return Math.max(0, Math.min(1, age / 0.4, (l.s.life - age) / 0.7));
  }

  private heading(l: Live): number {
    const back = l.tail[Math.min(3, l.tail.length - 1)];
    if (!back) return -Math.PI / 2;
    const dx = l.x - back.x;
    const dy = l.y - back.y;
    if (dx * dx + dy * dy < 0.5) return l.ang ?? -Math.PI / 2;
    l.ang = Math.atan2(dy, dx);
    return l.ang;
  }

  /** Teardrop spirit body facing `ang`, with a tail that sways behind it. */
  private bodyPath(x: number, y: number, R: number, ang: number, sway: number, len: number) {
    const { ctx } = this;
    const nx = Math.cos(ang);
    const ny = Math.sin(ang);
    const px = -ny;
    const py = nx;
    const tipX = x - nx * R * len + px * sway;
    const tipY = y - ny * R * len + py * sway;
    ctx.beginPath();
    ctx.arc(x, y, R, ang + Math.PI / 2, ang - Math.PI / 2, true);
    ctx.quadraticCurveTo(x - nx * R * 1.5 - px * R * 0.7, y - ny * R * 1.5 - py * R * 0.7, tipX, tipY);
    ctx.quadraticCurveTo(x - nx * R * 1.5 + px * R * 0.7, y - ny * R * 1.5 + py * R * 0.7, x + px * R, y + py * R);
    ctx.closePath();
  }

  private eyes(x: number, y: number, R: number, ang: number, color: string, id: number, slit: boolean) {
    const { ctx } = this;
    const nx = Math.cos(ang);
    const ny = Math.sin(ang);
    const fx = x + nx * R * 0.28;
    const fy = y + ny * R * 0.28;
    const blink = !slit && Math.sin(this.realClock * 0.9 + id * 1.7) > 0.975;
    ctx.fillStyle = color;
    for (const side of [-1, 1]) {
      const ex = fx - ny * R * 0.34 * side;
      const ey = fy + nx * R * 0.34 * side;
      ctx.beginPath();
      if (slit) {
        ctx.ellipse(ex, ey, R * 0.26, R * 0.09, ang + side * 0.5, 0, Math.PI * 2);
      } else {
        ctx.ellipse(ex, ey, R * 0.15, blink ? R * 0.03 : R * 0.24, ang, 0, Math.PI * 2);
      }
      ctx.fill();
    }
  }

  private drawWisp(l: Live) {
    const { ctx } = this;
    const a = this.alphaFor(l);
    if (a <= 0) return;
    const kind = l.s.kind;
    const color = kind === 'hex' ? HEX_COLOR : kind === 'lantern' ? LANTERN_COLOR : WISP_COLORS[l.s.color]!;
    const pulse = 1 + Math.sin(this.realClock * 5 + l.s.id) * 0.1;

    // glow (cached sprite, additive)
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = a * (kind === 'hex' ? 0.8 : 1);
    const gr = (kind === 'lantern' ? 46 : 32) * pulse;
    ctx.drawImage(glowSprite(color), l.x - gr, l.y - gr, gr * 2, gr * 2);
    ctx.globalCompositeOperation = 'source-over';

    if (kind === 'lantern') {
      this.drawLantern(l, a);
      ctx.globalAlpha = 1;
      return;
    }

    const R = kind === 'hex' ? 10 : 8.5;
    const ang = this.heading(l);
    const sway = Math.sin(this.realClock * 7 + l.s.id) * R * 0.7;
    this.bodyPath(l.x, l.y, R, ang, sway, 3.9);
    ctx.globalAlpha = a * 0.92;
    ctx.fillStyle = kind === 'hex' ? '#1c0709' : color;
    ctx.fill();
    if (kind === 'hex') {
      ctx.strokeStyle = HEX_COLOR;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      this.eyes(l.x, l.y, R, ang, '#ff6a5c', l.s.id, true);
    } else {
      // pale face inside the body
      ctx.globalAlpha = a * 0.9;
      ctx.fillStyle = '#fffaf0';
      ctx.beginPath();
      ctx.arc(l.x + Math.cos(ang) * R * 0.15, l.y + Math.sin(ang) * R * 0.15, R * 0.72, 0, Math.PI * 2);
      ctx.fill();
      this.eyes(l.x, l.y, R, ang, '#2b1a10', l.s.id, false);
    }
    ctx.globalAlpha = 1;
  }

  private drawLantern(l: Live, a: number) {
    const { ctx } = this;
    const x = l.x;
    const y = l.y + Math.sin(this.realClock * 3 + l.s.id) * 2;
    ctx.globalAlpha = a;
    // handle ring
    ctx.strokeStyle = '#b48d45';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x, y - 13, 3.5, Math.PI, 0);
    ctx.stroke();
    // cap
    ctx.fillStyle = '#8a6a2e';
    ctx.beginPath();
    ctx.moveTo(x - 8, y - 8);
    ctx.lineTo(x, y - 13);
    ctx.lineTo(x + 8, y - 8);
    ctx.closePath();
    ctx.fill();
    // glass with flame
    ctx.fillStyle = '#fff1b8';
    ctx.fillRect(x - 6, y - 8, 12, 15);
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.ellipse(x, y + 1, 2.4, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    // frame
    ctx.strokeStyle = '#b48d45';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(x - 6, y - 8, 12, 15);
    ctx.beginPath();
    ctx.moveTo(x, y - 8);
    ctx.lineTo(x, y + 7);
    ctx.stroke();
    ctx.fillStyle = '#8a6a2e';
    ctx.fillRect(x - 8, y + 7, 16, 3);
  }

  private drawHexFace(l: Live) {
    const { ctx } = this;
    ctx.globalAlpha = this.alphaFor(l) * 0.85;
    ctx.strokeStyle = HEX_COLOR;
    ctx.lineWidth = 1.2;
    const spikes = 9;
    const r0 = 17;
    ctx.beginPath();
    for (let i = 0; i <= spikes * 2; i++) {
      const ang = (i / (spikes * 2)) * Math.PI * 2 + this.realClock * 1.2;
      const rr = i % 2 ? r0 : r0 + 6 + Math.sin(this.realClock * 6 + i) * 1.5;
      const x = l.x + Math.cos(ang) * rr;
      const y = l.y + Math.sin(ang) * rr;
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  private drawTrail() {
    const { ctx, trail } = this;
    const n = trail.length;
    if (n < 2) return;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const BANDS = 4;
    for (let pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass === 0 ? '#7fe3c4' : '#e8fff6';
      for (let b = 0; b < BANDS; b++) {
        const from = Math.floor((b / BANDS) * (n - 1));
        const to = Math.floor(((b + 1) / BANDS) * (n - 1));
        if (to <= from) continue;
        const k = (b + 1) / BANDS;
        ctx.globalAlpha = pass === 0 ? k * 0.25 : k * 0.95;
        ctx.lineWidth = pass === 0 ? 14 * k + 2 : 3 * k + 1;
        ctx.beginPath();
        ctx.moveTo(trail[from]!.x, trail[from]!.y);
        for (let i = from + 1; i <= to; i++) ctx.lineTo(trail[i]!.x, trail[i]!.y);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawGuide() {
    const { ctx } = this;
    const cx = this.w * 0.5;
    const cy = this.h * 0.45;
    const r = Math.min(this.w, this.h) * 0.07 + 34;
    ctx.save();
    ctx.strokeStyle = 'rgba(207, 238, 228, 0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 10]);
    ctx.lineDashOffset = -this.realClock * 30;
    ctx.beginPath();
    ctx.arc(cx, cy, r + Math.sin(this.realClock * 2.5) * 4, 0, Math.PI * 2);
    ctx.stroke();
    // a ghostly fingertip tracing the loop
    const ang = this.realClock * 2.2;
    const fx = cx + Math.cos(ang) * r;
    const fy = cy + Math.sin(ang) * r;
    ctx.setLineDash([]);
    ctx.drawImage(glowSprite('#7fe3c4'), fx - 22, fy - 22, 44, 44);
    ctx.fillStyle = 'rgba(232, 255, 246, 0.9)';
    ctx.beginPath();
    ctx.arc(fx, fy, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
