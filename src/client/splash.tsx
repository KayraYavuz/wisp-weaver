import './index.css';
import './splash.css';

import { requestExpandedMode } from '@devvit/web/client';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { StateResponse } from '../shared/api';
import { nightNumber, omenFor, utcDate } from '../shared/night';
import { shortDate } from '../shared/format';

export const Splash = () => {
  const date = utcDate();
  const omen = omenFor(date);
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
      <h1 className="display splash-title">Wisp Weaver</h1>
      <p className="splash-pitch">
        Draw loops to catch the drifting spirits before the candle burns down.
      </p>
      <p className="mono splash-date">
        Night {nightNumber(date)} · {shortDate(date)} · {omen.name}
      </p>

      <button
        className="gilt-btn"
        onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}
      >
        {solved ? 'See tonight’s result' : 'Begin the séance'}
      </button>

      <dl className="splash-stats" aria-live="polite">
        {solved ? (
          <div>
            <dt>Your score</dt>
            <dd className="mono">{solved.score.toLocaleString('en-US')}</dd>
          </div>
        ) : null}
        <div>
          <dt>Streak</dt>
          <dd className="mono">{state ? streak : '–'}</dd>
        </div>
        <div>
          <dt>Weavers tonight</dt>
          <dd className="mono">{state ? state.players : '–'}</dd>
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
