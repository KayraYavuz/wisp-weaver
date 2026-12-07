// Séance Seating: deterministic daily puzzle generator.
// Shared by client (to render and check the table) and server (to validate solves).

export type Guest = {
  id: string;
  name: string;
  initial: string;
  note: string;
  hue: number;
};

export const GUEST_POOL: readonly Guest[] = [
  { id: 'widow', name: 'the Widow', initial: 'W', note: 'in black crêpe, still hopeful', hue: 300 },
  { id: 'colonel', name: 'the Colonel', initial: 'C', note: 'back from Bombay, sceptical', hue: 10 },
  { id: 'heiress', name: 'the Heiress', initial: 'H', note: 'pearls, and a family secret', hue: 340 },
  { id: 'professor', name: 'the Professor', initial: 'P', note: 'taking careful notes', hue: 200 },
  { id: 'vicar', name: 'the Vicar', initial: 'V', note: 'here strictly to observe', hue: 260 },
  { id: 'sailor', name: 'the Sailor', initial: 'S', note: 'smells faintly of brine', hue: 190 },
  { id: 'duchess', name: 'the Duchess', initial: 'D', note: 'has seen better séances', hue: 280 },
  { id: 'botanist', name: 'the Botanist', initial: 'B', note: 'brought a fern, for luck', hue: 120 },
  { id: 'magician', name: 'the Magician', initial: 'M', note: 'suspiciously calm', hue: 45 },
  { id: 'nurse', name: 'the Nurse', initial: 'N', note: 'keeps smelling salts ready', hue: 160 },
  { id: 'archivist', name: 'the Archivist', initial: 'A', note: 'dusty gloves, sharp eyes', hue: 30 },
  { id: 'lamplighter', name: 'the Lamplighter', initial: 'L', note: 'nervous of the dark', hue: 55 },
];

export type Side = 'window' | 'hearth';

export type Clue =
  | { kind: 'beside'; a: string; b: string }
  | { kind: 'notBeside'; a: string; b: string }
  | { kind: 'oneBetween'; a: string; b: string }
  | { kind: 'across'; a: string; b: string }
  | { kind: 'handOfMedium'; a: string }
  | { kind: 'notBesideMedium'; a: string }
  | { kind: 'side'; a: string; side: Side }
  | { kind: 'nearer'; a: string; b: string }
  | { kind: 'foot'; a: string };

export type Puzzle = {
  date: string; // YYYY-MM-DD (UTC)
  number: number; // Table No.
  seats: number; // total chairs incl. the Medium at seat 0
  guests: Guest[];
  clues: Clue[];
  solution: string[]; // guest id per seat; index 0 is 'medium'
};

/** A seating: guest id (or null) per seat. Seat 0 is always the Medium. */
export type Seating = (string | null)[];

export const MEDIUM = 'medium';
export const EPOCH = '2026-12-07';

// ---------- seeded randomness ----------

const hashString = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

const mulberry32 = (seed: number) => {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const shuffle = <T>(arr: T[], rnd: () => number): T[] => {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const tmp = out[i]!;
    out[i] = out[j]!;
    out[j] = tmp;
  }
  return out;
};

// ---------- dates ----------

export const utcDate = (d: Date = new Date()): string => d.toISOString().slice(0, 10);

export const addDays = (date: string, n: number): string => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return utcDate(d);
};

export const tableNumber = (date: string): number =>
  Math.round(
    (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${EPOCH}T00:00:00Z`)) / 86400000
  ) + 1;

/** Guests per day: a gentle weekly difficulty curve (Mon/Tue 5, Wed/Thu 6, Fri–Sun 7). */
export const guestCountFor = (date: string): number => {
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay(); // 0 = Sun
  if (dow === 1 || dow === 2) return 5;
  if (dow === 3 || dow === 4) return 6;
  return 7;
};

// ---------- geometry ----------

export const distance = (i: number, j: number, seats: number): number => {
  const d = Math.abs(i - j) % seats;
  return Math.min(d, seats - d);
};

/** Seats are numbered clockwise from the Medium at the head (top). Right of screen = hearth. */
export const sideOf = (seat: number, seats: number): Side | null => {
  if (seat === 0) return null;
  if (seats % 2 === 0 && seat === seats / 2) return null; // foot of the table
  return seat < seats / 2 ? 'hearth' : 'window';
};

// ---------- clue logic ----------

const seatMap = (seating: Seating): Map<string, number> => {
  const m = new Map<string, number>();
  seating.forEach((g, i) => {
    if (g) m.set(g, i);
  });
  return m;
};

/** true = kept, false = broken, null = not yet decidable (someone still unseated). */
export const evaluateClue = (
  clue: Clue,
  where: Map<string, number>,
  seats: number
): boolean | null => {
  const a = where.get(clue.a);
  if (a === undefined) return null;
  switch (clue.kind) {
    case 'handOfMedium':
      return distance(a, 0, seats) === 1;
    case 'notBesideMedium':
      return distance(a, 0, seats) !== 1;
    case 'side':
      return sideOf(a, seats) === clue.side;
    case 'foot':
      return seats % 2 === 0 && a === seats / 2;
    default: {
      const b = where.get(clue.b);
      if (b === undefined) return null;
      const d = distance(a, b, seats);
      switch (clue.kind) {
        case 'beside':
          return d === 1;
        case 'notBeside':
          return d !== 1;
        case 'oneBetween':
          return d === 2;
        case 'across':
          return seats % 2 === 0 && d === seats / 2;
        case 'nearer':
          return distance(a, 0, seats) < distance(b, 0, seats);
      }
    }
  }
};

export const evaluateAll = (puzzle: Puzzle, seating: Seating): (boolean | null)[] => {
  const where = seatMap(seating);
  return puzzle.clues.map((c) => evaluateClue(c, where, puzzle.seats));
};

export const isSolved = (puzzle: Puzzle, seating: Seating): boolean => {
  if (seating.length !== puzzle.seats) return false;
  const ids = new Set(puzzle.guests.map((g) => g.id));
  const seated = seating.slice(1);
  if (seated.some((g) => !g || !ids.has(g))) return false;
  if (new Set(seated).size !== seated.length) return false;
  return evaluateAll(puzzle, seating).every((r) => r === true);
};

/** Counts seatings satisfying all clues (stops early at `limit`). */
const countSolutions = (
  guests: string[],
  seats: number,
  clues: Clue[],
  limit = 2
): number => {
  const where = new Map<string, number>();
  const used: boolean[] = new Array(seats).fill(false);
  let count = 0;
  const rec = (k: number) => {
    if (count >= limit) return;
    if (k === guests.length) {
      count++;
      return;
    }
    const g = guests[k]!;
    for (let s = 1; s < seats; s++) {
      if (used[s]) continue;
      used[s] = true;
      where.set(g, s);
      // prune: every clue that is now decidable must hold
      let ok = true;
      for (const c of clues) {
        if (evaluateClue(c, where, seats) === false) {
          ok = false;
          break;
        }
      }
      if (ok) rec(k + 1);
      where.delete(g);
      used[s] = false;
    }
  };
  rec(0);
  return count;
};

const allTrueClues = (solution: string[], seats: number): Clue[] => {
  const where = new Map<string, number>();
  solution.forEach((g, i) => {
    if (i > 0) where.set(g, i);
  });
  const ids = solution.slice(1);
  const out: Clue[] = [];
  for (const a of ids) {
    out.push({ kind: 'handOfMedium', a }, { kind: 'notBesideMedium', a }, { kind: 'foot', a });
    out.push({ kind: 'side', a, side: 'window' }, { kind: 'side', a, side: 'hearth' });
    for (const b of ids) {
      if (a === b) continue;
      out.push({ kind: 'nearer', a, b });
      if (a < b) {
        out.push(
          { kind: 'beside', a, b },
          { kind: 'notBeside', a, b },
          { kind: 'oneBetween', a, b },
          { kind: 'across', a, b }
        );
      }
    }
  }
  return out.filter((c) => evaluateClue(c, where, seats) === true);
};

// Lower weight = more likely to be picked first. Keeps puzzles varied and not too "free".
const KIND_WEIGHT: Record<Clue['kind'], number> = {
  beside: 1,
  oneBetween: 1,
  across: 1,
  side: 1.1,
  nearer: 1.2,
  notBeside: 1.4,
  handOfMedium: 1.3,
  notBesideMedium: 1.6,
  foot: 1.5,
};

export const generatePuzzle = (date: string): Puzzle => {
  const rnd = mulberry32(hashString(`seance-seating:${date}`));
  const n = guestCountFor(date);
  const seats = n + 1;
  const guests = shuffle([...GUEST_POOL], rnd).slice(0, n);
  const ids = guests.map((g) => g.id);
  const solution = [MEDIUM, ...shuffle(ids, rnd)];

  const pool = allTrueClues(solution, seats)
    .map((c) => ({ c, k: rnd() * KIND_WEIGHT[c.kind] }))
    .sort((x, y) => x.k - y.k)
    .map((x) => x.c);

  // Greedy: add clues until unique, avoiding too many clues of one kind.
  const chosen: Clue[] = [];
  const perKind = new Map<string, number>();
  for (const c of pool) {
    if ((perKind.get(c.kind) ?? 0) >= 3) continue;
    const before = countSolutions(ids, seats, chosen, 50);
    const after = countSolutions(ids, seats, [...chosen, c], 50);
    if (after < before) {
      chosen.push(c);
      perKind.set(c.kind, (perKind.get(c.kind) ?? 0) + 1);
      if (after === 1) break;
    }
  }
  if (countSolutions(ids, seats, chosen) !== 1) {
    // Fallback: allow any kind without caps (should be rare).
    for (const c of pool) {
      if (countSolutions(ids, seats, chosen) === 1) break;
      if (!chosen.includes(c)) chosen.push(c);
    }
  }

  // Prune redundant clues (random order) for a lean, fair clue set.
  for (const c of shuffle(chosen, rnd)) {
    const without = chosen.filter((x) => x !== c);
    if (countSolutions(ids, seats, without) === 1) chosen.splice(chosen.indexOf(c), 1);
  }

  return { date, number: tableNumber(date), seats, guests, clues: shuffle(chosen, rnd), solution };
};

// ---------- text ----------

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const guestName = (puzzle: Puzzle, id: string): string =>
  puzzle.guests.find((g) => g.id === id)?.name ?? id;

export const clueText = (puzzle: Puzzle, clue: Clue): string => {
  const A = cap(guestName(puzzle, clue.a));
  const b = 'b' in clue ? guestName(puzzle, clue.b) : '';
  switch (clue.kind) {
    case 'beside':
      return `${A} sits beside ${b}.`;
    case 'notBeside':
      return `${A} refuses to sit beside ${b}.`;
    case 'oneBetween':
      return `Exactly one chair separates ${guestName(puzzle, clue.a)} and ${b}.`;
    case 'across':
      return `${A} sits directly across from ${b}.`;
    case 'handOfMedium':
      return `${A} holds the Medium's hand.`;
    case 'notBesideMedium':
      return `${A} will not sit beside the Medium.`;
    case 'side':
      return `${A} sits on the ${clue.side} side.`;
    case 'nearer':
      return `${A} sits nearer the Medium than ${b}.`;
    case 'foot':
      return `${A} sits at the foot of the table.`;
  }
};
