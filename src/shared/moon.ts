// Approximate lunar phase for a date: 0 = new, 0.25 = first quarter, 0.5 = full, 0.75 = last quarter.
const SYNODIC = 29.530588853;
const KNOWN_NEW_MOON = Date.UTC(2000, 0, 6, 18, 14); // 2000-01-06 18:14 UTC

export const moonPhase = (date: string): number => {
  const days = (Date.parse(`${date}T12:00:00Z`) - KNOWN_NEW_MOON) / 86400000;
  const p = (days / SYNODIC) % 1;
  return p < 0 ? p + 1 : p;
};

export const moonName = (p: number): string => {
  if (p < 0.03 || p > 0.97) return 'a new moon';
  if (p < 0.22) return 'a waxing crescent';
  if (p < 0.28) return 'a first-quarter moon';
  if (p < 0.47) return 'a waxing gibbous moon';
  if (p < 0.53) return 'a full moon';
  if (p < 0.72) return 'a waning gibbous moon';
  if (p < 0.78) return 'a last-quarter moon';
  return 'a waning crescent';
};

/** SVG path of the lit part of a moon disc of radius r centred at (cx, cy). */
export const litPath = (p: number, cx: number, cy: number, r: number): string => {
  const waxing = p < 0.5;
  const rx = Math.abs(Math.cos(p * 2 * Math.PI)) * r;
  const crescent = p < 0.25 || p > 0.75;
  // outer limb: top -> bottom along the lit side
  const outerSweep = waxing ? 1 : 0;
  // terminator: bottom -> top; bulges toward the lit side for crescents
  const innerSweep = waxing ? (crescent ? 0 : 1) : crescent ? 1 : 0;
  return `M ${cx} ${cy - r} A ${r} ${r} 0 0 ${outerSweep} ${cx} ${cy + r} A ${rx} ${r} 0 0 ${innerSweep} ${cx} ${cy - r} Z`;
};
