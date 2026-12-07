import './index.css';
import './game.css';

import {
  canRunAsUser,
  exitExpandedMode,
  showLoginPrompt,
  showShareSheet,
  showToast,
} from '@devvit/web/client';
import { StrictMode, useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { createRoot } from 'react-dom/client';
import type { CommentResponse, StateResponse } from '../shared/api';
import { generateNight, utcDate } from '../shared/night';
import type { Night } from '../shared/night';
import { spiritMessage } from '../shared/messages';
import { prettyDate } from '../shared/format';
import { WispEngine } from './engine';
import { MoonWindow } from './room';
import type { HudState, RunResult } from './engine';

type Phase = 'loading' | 'intro' | 'play' | 'done';

const reducedMotion = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const untilTomorrow = (): string => {
  const now = new Date();
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  const mins = Math.max(0, Math.round((next - now.getTime()) / 60000));
  return `${Math.floor(mins / 60)}h ${mins % 60}m`;
};

const fmt = (n: number) => n.toLocaleString('en-US');

// ---------- HUD ----------

const Hud = ({ hud, night }: { hud: HudState; night: Night }) => {
  const pct = (hud.timeLeft / night.duration) * 100;
  return (
    <header className="hud">
      <div className="hud-score">
        <span className="mono hud-num">{fmt(hud.score)}</span>
        {hud.combo >= 2 ? <span className="mono hud-combo">combo ×{hud.combo}</span> : null}
      </div>
      <div className="hud-candles" aria-label={`${hud.candles} candles left`}>
        {[0, 1, 2].map((i) => (
          <span key={i} className={`mini-candle ${i < hud.candles ? 'lit' : 'out'}`}>
            <span className="mini-flame" />
          </span>
        ))}
      </div>
      <div className={`mono hud-time ${hud.timeLeft < 10 ? 'low' : ''} ${hud.slowed ? 'slow' : ''}`}>
        {Math.ceil(hud.timeLeft)}s
      </div>
      <div className="wax" aria-hidden="true">
        <div className="wax-fill" style={{ width: `${pct}%` }} />
      </div>
    </header>
  );
};

// ---------- result card ----------

type CardProps = {
  night: Night;
  state: StateResponse | null;
  run: RunResult | null;
  practice: boolean;
  onComment: (e: MouseEvent) => void;
  commenting: boolean;
  onPractice: () => void;
};

const ResultCard = ({ night, state, run, practice, onComment, commenting, onPractice }: CardProps) => {
  const today = state?.today ?? null;
  const shown = practice && run ? run : (today ?? run);
  const loggedIn = !!state?.username;
  const snuffed = !!run && run.candlesLeft === 0;
  const score = shown?.score ?? 0;
  return (
    <section className="result" role="dialog" aria-labelledby="result-title">
      <p className="result-kicker">
        Night {night.number}, {night.omen.name}
      </p>
      <h2 id="result-title" className="display result-title">
        {practice
          ? 'A practice séance'
          : snuffed
            ? 'All three candles snuffed.'
            : 'The candle gutters out.'}
      </h2>
      <p className="mono result-score">{fmt(score)}</p>
      <div className="result-grid">
        <div>
          <span className="mono">{shown?.caught ?? 0}</span>
          <span className="lbl">wisps caught</span>
        </div>
        <div>
          <span className="mono">×{shown?.bestCombo ?? 0}</span>
          <span className="lbl">best combo</span>
        </div>
        <div>
          <span className="mono">{loggedIn ? (state?.stats.streak ?? 0) : '–'}</span>
          <span className="lbl">night streak</span>
        </div>
        <div>
          <span className="mono">{today ? `#${today.rank}` : '–'}</span>
          <span className="lbl">of {Math.max(1, state?.players ?? 1)} tonight</span>
        </div>
      </div>

      <figure className="spirit">
        <span className="seal" aria-hidden="true">W</span>
        <blockquote>“{spiritMessage(night.date)}”</blockquote>
        <figcaption>whispered at tonight’s séance</figcaption>
      </figure>

      {state && state.leaders.length > 0 ? (
        <ol className="leaders" aria-label="Tonight's best weavers">
          {state.leaders.map((l, i) => (
            <li key={l.username} className={l.username === state.username ? 'me' : ''}>
              <span className="mono">{i + 1}</span>
              <span className="who">u/{l.username}</span>
              <span className="mono">{fmt(l.score)}</span>
            </li>
          ))}
        </ol>
      ) : null}

      <div className="result-actions">
        {!loggedIn ? (
          <button className="gilt-btn" onClick={() => showLoginPrompt()}>
            Log in to keep a streak
          </button>
        ) : today?.commented ? (
          <button className="gilt-btn" onClick={(e) => exitExpandedMode(e.nativeEvent)}>
            Read the guestbook
          </button>
        ) : (
          <button className="gilt-btn" onClick={onComment} disabled={commenting || !today}>
            {commenting ? 'Signing…' : 'Sign the guestbook'}
          </button>
        )}
        <button
          className="ghost-btn"
          onClick={() =>
            void showShareSheet({
              title: 'Wisp Weaver',
              text: `I wove ${fmt(today?.score ?? score)} on Night ${night.number} of Wisp Weaver. Can you beat it?`,
            })
          }
        >
          Share
        </button>
      </div>
      <p className="result-foot">
        {loggedIn && today && !today.commented ? 'Signing posts your score and the whisper as a comment. ' : ''}
        Only your first séance counts.{' '}
        <button className="link-btn" onClick={onPractice}>
          Practise again
        </button>
      </p>
      <p className="result-foot">The next night begins in {untilTomorrow()}.</p>
    </section>
  );
};

// ---------- app ----------

const freshHud = (night: Night): HudState => ({
  score: 0,
  timeLeft: night.duration,
  candles: 3,
  combo: 0,
  slowed: false,
});

export const App = () => {
  const date = useMemo(() => utcDate(), []);
  const night = useMemo(() => generateNight(date), [date]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [state, setState] = useState<StateResponse | null>(null);
  const [hud, setHud] = useState<HudState>(() => freshHud(night));
  const [run, setRun] = useState<RunResult | null>(null);
  const [practice, setPractice] = useState(false);
  const [commenting, setCommenting] = useState(false);
  const [runId, setRunId] = useState(0);

  useEffect(() => {
    fetch('/api/state')
      .then((r) => (r.ok ? r.json() : null))
      .then((s: StateResponse | null) => {
        setState(s);
        setPhase(s?.today ? 'done' : 'intro');
      })
      .catch(() => setPhase('intro'));
  }, []);

  const engineActive = phase === 'intro' || phase === 'play';

  // One engine per run; runId restarts it for practice runs.
  useEffect(() => {
    if (!engineActive || !canvasRef.current) return;
    const isPractice = practice;
    const engine = new WispEngine(
      canvasRef.current,
      night,
      {
        onStart: () => setPhase('play'),
        onHud: setHud,
        onEnd: (r) => {
          setRun(r);
          setPhase('done');
          if (isPractice) return;
          fetch('/api/score', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              date,
              score: r.score,
              caught: r.caught,
              bestCombo: r.bestCombo,
              kindredLoops: r.kindredLoops,
            }),
          })
            .then((res) => (res.ok ? res.json() : null))
            .then((s: StateResponse | null) => {
              if (s) setState(s);
            })
            .catch(() => showToast('Your score could not be saved.'));
        },
      },
      reducedMotion()
    );
    return () => engine.destroy();
  }, [engineActive, runId, night, date, practice]);

  const onComment = async (e: MouseEvent) => {
    setCommenting(true);
    try {
      const allowed = await canRunAsUser(e.nativeEvent);
      if (!allowed) {
        showToast('Permission is needed to comment as you.');
        return;
      }
      const r = await fetch('/api/comment', { method: 'POST' });
      const res = (await r.json()) as CommentResponse;
      showToast(res.message);
      if (res.ok && state?.today) setState({ ...state, today: { ...state.today, commented: true } });
    } catch {
      showToast('Couldn’t post the comment.');
    } finally {
      setCommenting(false);
    }
  };

  const onPractice = () => {
    setPractice(true);
    setRun(null);
    setHud(freshHud(night));
    setRunId((n) => n + 1);
    setPhase('intro');
  };

  return (
    <main className={`stage phase-${phase}`}>
      <div className="room" aria-hidden="true">
        <MoonWindow className="room-window" date={date} omen={night.omen} />
        <div className="table-edge" />
        <div className="big-candle">
          <div className="flame" />
          <div
            className="wax-stick"
            style={{ height: `${18 + (hud.timeLeft / night.duration) * 42}px` }}
          />
          <div className="holder" />
        </div>
      </div>

      <canvas
        ref={canvasRef}
        className="field"
        aria-label="Séance room. Draw loops around the wisps."
      />

      {phase === 'play' ? <Hud hud={hud} night={night} /> : null}

      {phase === 'intro' ? (
        <div className="intro" aria-live="polite">
          <p className="intro-kicker">
            {practice ? 'Practice, ' : ''}Night {night.number}, {prettyDate(date)}
          </p>
          <h1 className="display intro-title">{night.omen.name}</h1>
          <p className="intro-omen">{night.omen.text}</p>
          <div className="intro-bottom">
            <p className="intro-hint">Draw a loop around the wisps to begin</p>
            <p className="intro-legend">
              <span className="dot kin" /> same colour scores more
              <span className="dot hex" /> hexes snuff candles
            </p>
          </div>
        </div>
      ) : null}

      {phase === 'loading' ? (
        <div className="loading">
          <div className="flame" aria-label="Loading" />
        </div>
      ) : null}

      {phase === 'done' ? (
        <div className="scrim">
          <ResultCard
            night={night}
            state={state}
            run={run}
            practice={practice}
            onComment={(e) => void onComment(e)}
            commenting={commenting}
            onPractice={onPractice}
          />
        </div>
      ) : null}
    </main>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
