import { useMemo } from 'react';
import { litPath, moonPhase } from '../shared/moon';
import { mulberry32 } from '../shared/night';
import type { Omen } from '../shared/night';

type Props = { date: string; omen: Omen; className?: string; curtains?: boolean };

/** The séance-room window: tonight's real moon phase, stars, curtains. Omens tint the scene. */
export const MoonWindow = ({ date, omen, className, curtains = true }: Props) => {
  const p = moonPhase(date);
  const blood = omen.id === 'bloodMoon';
  const fog = omen.id === 'fog';
  const lanterns = omen.id === 'lanterns';
  const stars = useMemo(() => {
    const rnd = mulberry32(date.split('-').reduce((a, n) => a * 31 + Number(n), 7));
    return Array.from({ length: 22 }, () => ({
      x: 22 + rnd() * 156,
      y: 30 + rnd() * 200,
      r: 0.5 + rnd() * 1.1,
      o: 0.35 + rnd() * 0.55,
    }));
  }, [date]);
  const moonLit = blood ? '#e0675c' : '#eef1fb';
  const glow = blood ? '#c2413b' : '#cfd6ea';
  const id = `w${date.replace(/-/g, '')}`;

  return (
    <svg className={className} viewBox="0 0 260 320" role="img" aria-label="A moonlit window">
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={blood ? '#2a0d17' : '#0f0b22'} />
          <stop offset="1" stopColor={blood ? '#3a1420' : '#231a3d'} />
        </linearGradient>
        <radialGradient id={`${id}-halo`}>
          <stop offset="0" stopColor={glow} stopOpacity="0.55" />
          <stop offset="1" stopColor={glow} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-drape`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#2a0f1a" />
          <stop offset="0.18" stopColor="#5a2032" />
          <stop offset="0.32" stopColor="#3a1422" />
          <stop offset="0.5" stopColor="#62243a" />
          <stop offset="0.7" stopColor="#35121f" />
          <stop offset="0.86" stopColor="#56203a" />
          <stop offset="1" stopColor="#24101a" />
        </linearGradient>
        <linearGradient id={`${id}-fog`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#cfd6ea" stopOpacity="0" />
          <stop offset="0.5" stopColor="#cfd6ea" stopOpacity="0.28" />
          <stop offset="1" stopColor="#cfd6ea" stopOpacity="0" />
        </linearGradient>
        <clipPath id={`${id}-glass`}>
          <path d="M40 300 V120 A90 90 0 0 1 220 120 V300 Z" />
        </clipPath>
      </defs>

      {/* glass and night */}
      <g clipPath={`url(#${id}-glass)`}>
        <rect x="0" y="0" width="260" height="320" fill={`url(#${id}-sky)`} />
        {stars.map((s, i) => (
          <circle key={i} cx={s.x + 30} cy={s.y} r={s.r} fill="#f4ecff" opacity={s.o} />
        ))}
        <circle cx="168" cy="96" r="58" fill={`url(#${id}-halo)`} />
        <circle cx="168" cy="96" r="24" fill={blood ? '#3b151b' : '#2a2640'} />
        <path d={litPath(p, 168, 96, 24)} fill={moonLit} />
        {lanterns ? (
          <g fill="#ffcf7a">
            <circle cx="78" cy="200" r="2.2" opacity="0.9" />
            <circle cx="112" cy="168" r="1.6" opacity="0.7" />
            <circle cx="196" cy="214" r="1.9" opacity="0.8" />
          </g>
        ) : null}
        {/* far rooftops */}
        <path
          d="M40 300 V250 h22 v-14 h10 v14 h30 v-26 l14 -12 l14 12 v26 h26 v-8 h12 v-18 h8 v18 h16 v-6 h28 V300 Z"
          fill="#0a0710"
          opacity="0.95"
        />
        {fog ? (
          <g className="fog-drift">
            <ellipse cx="90" cy="230" rx="120" ry="18" fill={`url(#${id}-fog)`} />
            <ellipse cx="190" cy="262" rx="130" ry="20" fill={`url(#${id}-fog)`} />
          </g>
        ) : null}
      </g>

      {/* frame and mullions */}
      <g fill="none" strokeLinejoin="round">
        <path d="M40 300 V120 A90 90 0 0 1 220 120 V300" stroke="#3b1d0e" strokeWidth="9" />
        <path d="M40 300 V120 A90 90 0 0 1 220 120 V300" stroke="#d9b56a" strokeWidth="1" opacity="0.6" />
        <path d="M130 30 V300 M40 190 H220 M40 250 H220" stroke="#3b1d0e" strokeWidth="5" />
        <path d="M130 30 V300 M40 190 H220 M40 250 H220" stroke="#d9b56a" strokeWidth="0.6" opacity="0.35" />
      </g>
      <rect x="28" y="298" width="204" height="12" rx="2" fill="#4a2614" />
      <rect x="28" y="298" width="204" height="1.2" fill="#d9b56a" opacity="0.55" />

      {curtains ? (
        <g>
          <path d="M0 0 H70 C64 90 56 170 74 230 C60 260 30 300 18 320 H0 Z" fill={`url(#${id}-drape)`} />
          <path d="M260 0 H190 C196 90 204 170 186 230 C200 260 230 300 242 320 H260 Z" fill={`url(#${id}-drape)`} />
          <path d="M0 0 H260 V14 Q130 26 0 14 Z" fill="#3a1422" />
          <path d="M0 14 Q130 26 260 14" stroke="#d9b56a" strokeWidth="1.2" fill="none" opacity="0.7" />
          <circle cx="70" cy="226" r="4" fill="#d9b56a" />
          <circle cx="190" cy="226" r="4" fill="#d9b56a" />
        </g>
      ) : null}
    </svg>
  );
};

/** Tonight's community candelabra: everyone's wisps light its candles. */
export const Candelabra = ({ lit, total = 5, className }: { lit: number; total?: number; className?: string }) => {
  const w = 120;
  const xs = Array.from({ length: total }, (_, i) => 12 + (i * (w - 24)) / (total - 1));
  return (
    <svg className={className} viewBox={`0 0 ${w} 56`} role="img" aria-label={`${lit} of ${total} candles lit`}>
      <defs>
        <radialGradient id="cdl-flame" cx="50%" cy="70%" r="60%">
          <stop offset="0" stopColor="#fff6d8" />
          <stop offset="0.45" stopColor="#ffcf7a" />
          <stop offset="1" stopColor="#e88a2c" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path
        d={`M${xs[0]} 40 Q ${w / 2} 58 ${xs[total - 1]} 40 M${w / 2} 44 V54 M${w / 2 - 14} 55 H${w / 2 + 14}`}
        stroke="#b48d45"
        strokeWidth="2.2"
        fill="none"
        strokeLinecap="round"
      />
      {xs.map((x, i) => {
        const on = i < lit;
        const top = i === Math.floor(total / 2) ? 16 : 22;
        return (
          <g key={i}>
            <rect x={x - 2.5} y={top} width="5" height={40 - top} rx="1" fill={on ? '#f3e8cf' : '#8f8578'} />
            <rect x={x - 5} y="39" width="10" height="3" rx="1.5" fill="#b48d45" />
            {on ? (
              <>
                <circle cx={x} cy={top - 6} r="7" fill="#ffcf7a" opacity="0.25" />
                <ellipse cx={x} cy={top - 5} rx="2.6" ry="4.4" fill="url(#cdl-flame)" />
              </>
            ) : (
              <line x1={x} y1={top} x2={x} y2={top - 3} stroke="#5c4f45" strokeWidth="1" />
            )}
          </g>
        );
      })}
    </svg>
  );
};
