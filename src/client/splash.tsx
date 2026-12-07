import './index.css';
import './splash.css';

import { requestExpandedMode } from '@devvit/web/client';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { StateResponse } from '../shared/api';
import { generatePuzzle, utcDate } from '../shared/puzzle';
import { formatTime, prettyDate } from '../shared/format';

export const Splash = () => {
  const date = utcDate();
  const puzzle = generatePuzzle(date);
  const [state, setState] = useState<StateResponse | null>(null);

  useEffect(() => {
    fetch('/api/state')
      .then((r) => (r.ok ? r.json() : null))
      .then((s: StateResponse | null) => setState(s))
      .catch(() => setState(null));
  }, []);

  const solved = state?.today ?? null;
  const streak = state?.stats.streak ?? 0;

  return (
    <main className="splash">
      <div className="splash-candle" aria-hidden="true">
        <div className="flame" />
        <div className="wick" />
      </div>
      <h1 className="display splash-title">Séance Seating</h1>
      <p className="splash-pitch">
        Seat tonight’s guests around the Medium’s table so every clue holds.
      </p>
      <p className="mono splash-date">
        Table No. {puzzle.number} · {prettyDate(date)} · {puzzle.guests.length} guests
      </p>

      <button
        className="gilt-btn"
        onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}
      >
        {solved ? 'See your reading' : 'Take your seat'}
      </button>

      <dl className="splash-stats" aria-live="polite">
        {solved ? (
          <div>
            <dt>Your time</dt>
            <dd className="mono">{formatTime(solved.timeMs)}</dd>
          </div>
        ) : null}
        <div>
          <dt>Streak</dt>
          <dd className="mono">{state ? streak : '–'}</dd>
        </div>
        <div>
          <dt>Seated today</dt>
          <dd className="mono">{state ? state.solvers : '–'}</dd>
        </div>
      </dl>
    </main>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
