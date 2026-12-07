import './index.css';
import './splash.css';

import { requestExpandedMode } from '@devvit/web/client';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CIRCLE_GOAL, circleLit } from '../shared/api';
import type { StateResponse } from '../shared/api';
import { nightNumber, omenFor, utcDate } from '../shared/night';
import { Candelabra, MoonWindow } from './room';
import { prettyDate } from '../shared/format';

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
      <MoonWindow className="splash-window" date={date} omen={omen} />
      <h1 className="display splash-title">Wisp Weaver</h1>
      <p className="splash-pitch">
        Loop the drifting spirits before the candle burns down.
      </p>
      <p className="splash-date">
        Night {nightNumber(date)}, {prettyDate(date)}. <em>{omen.name}.</em>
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
            <dt>your score</dt>
            <dd className="mono">{solved.score.toLocaleString('en-US')}</dd>
          </div>
        ) : null}
        <div>
          <dt>night streak</dt>
          <dd className="mono">{state ? streak : '–'}</dd>
        </div>
        <div>
          <dt>weavers tonight</dt>
          <dd className="mono">{state ? state.players : '–'}</dd>
        </div>
        <div className="splash-circle">
          <dt>
            tonight’s circle, {(state?.circle ?? 0).toLocaleString('en-US')} of{' '}
            {CIRCLE_GOAL.toLocaleString('en-US')}
          </dt>
          <dd>
            <Candelabra className="splash-candelabra" lit={circleLit(state?.circle ?? 0)} />
          </dd>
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
