import './index.css';
import './game.css';

import {
  canRunAsUser,
  exitExpandedMode,
  showLoginPrompt,
  showShareSheet,
  showToast,
} from '@devvit/web/client';
import { StrictMode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent } from 'react';
import { createRoot } from 'react-dom/client';
import type { CommentResponse, StateResponse } from '../shared/api';
import {
  MEDIUM,
  clueText,
  evaluateAll,
  generatePuzzle,
  isSolved,
  utcDate,
} from '../shared/puzzle';
import type { Clue, Guest, Puzzle, Seating } from '../shared/puzzle';
import { formatTime, prettyDate } from '../shared/format';

type Selection = { id: string; seat: number | null } | null;
type Phase = 'loading' | 'playing' | 'settling' | 'done';

const HINT_KEY = 'seance-seating:seen-hint';

const involved = (c: Clue): string[] => ('b' in c ? [c.a, c.b] : [c.a]);

// ---------- small pieces ----------

const Medallion = ({ guest, size = 44 }: { guest: Guest; size?: number }) => (
  <span
    className="medallion display"
    style={{ '--hue': guest.hue, width: size, height: size, fontSize: size * 0.5 } as CSSProperties}
    aria-hidden="true"
  >
    {guest.initial}
  </span>
);

const useTicker = (running: boolean, startedAt: number | null) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [running]);
  return startedAt ? Math.max(0, now - startedAt) : 0;
};

const untilTomorrow = (): string => {
  const now = new Date();
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  const mins = Math.max(0, Math.round((next - now.getTime()) / 60000));
  return `${Math.floor(mins / 60)}h ${mins % 60}m`;
};

// ---------- table ----------

const Table = ({
  puzzle,
  seating,
  selection,
  highlight,
  glowing,
  onSeat,
}: {
  puzzle: Puzzle;
  seating: Seating;
  selection: Selection;
  highlight: Set<string>;
  glowing: boolean;
  onSeat: (i: number) => void;
}) => {
  const n = puzzle.seats;
  return (
    <div className={`table-wrap ${glowing ? 'is-glowing' : ''}`}>
      <span className="side-label mono window">◁ window</span>
      <span className="side-label mono hearth">hearth ▷</span>
      {n % 2 === 0 ? <span className="side-label mono foot">foot</span> : null}
      <div className="table" aria-hidden="true">
        <div className="table-cloth" />
        <div className="table-candle">
          <div className="flame" />
        </div>
      </div>
      {Array.from({ length: n }, (_, i) => {
        const angle = (i / n) * Math.PI * 2;
        const style = {
          left: `${50 + Math.sin(angle) * 41}%`,
          top: `${50 - Math.cos(angle) * 41}%`,
        };
        if (i === 0) {
          return (
            <div key={i} className="seat medium" style={style}>
              <span className="medallion medium-face display" aria-hidden="true">
                ☾
              </span>
              <span className="seat-name">the Medium</span>
            </div>
          );
        }
        const id = seating[i] ?? null;
        const guest = id ? puzzle.guests.find((g) => g.id === id) : undefined;
        const isSel = selection?.seat === i;
        const canDrop = !!selection && !isSel;
        const label = guest
          ? `Chair ${i}: ${guest.name}${isSel ? ', lifted' : ''}`
          : `Chair ${i}: empty`;
        return (
          <button
            key={i}
            className={`seat ${guest ? 'filled' : 'empty'} ${isSel ? 'selected' : ''} ${
              canDrop ? 'droppable' : ''
            } ${guest && highlight.has(guest.id) ? 'hl' : ''}`}
            style={style}
            onClick={() => onSeat(i)}
            aria-label={label}
          >
            {guest ? <Medallion guest={guest} /> : <span className="chair" />}
            <span className="seat-name">{guest ? guest.name.replace('the ', '') : ''}</span>
          </button>
        );
      })}
    </div>
  );
};

// ---------- end card ----------

const EndCard = ({
  puzzle,
  state,
  localTime,
  onComment,
  commenting,
}: {
  puzzle: Puzzle;
  state: StateResponse | null;
  localTime: number;
  onComment: (e: MouseEvent) => void;
  commenting: boolean;
}) => {
  const today = state?.today ?? null;
  const time = today?.timeMs ?? localTime;
  const loggedIn = !!state?.username;
  const streak = state?.stats.streak ?? 0;
  return (
    <section className="end-card" role="dialog" aria-labelledby="end-title">
      <p className="mono end-kicker">Table No. {puzzle.number} · {prettyDate(puzzle.date)}</p>
      <h2 id="end-title" className="display end-title">
        The spirits are satisfied.
      </h2>
      <div className="end-figures">
        <div>
          <span className="mono big">{formatTime(time)}</span>
          <span className="lbl">time</span>
        </div>
        <div>
          <span className="mono big">{loggedIn ? streak : '–'}</span>
          <span className="lbl">night streak</span>
        </div>
        <div>
          <span className="mono big">{today ? `#${today.rank}` : '–'}</span>
          <span className="lbl">of {state?.solvers ?? 1} today</span>
        </div>
      </div>

      {state && state.leaders.length > 0 ? (
        <ol className="leaders" aria-label="Fastest sitters today">
          {state.leaders.map((l, i) => (
            <li key={l.username} className={l.username === state.username ? 'me' : ''}>
              <span className="mono">{i + 1}</span>
              <span className="who">u/{l.username}</span>
              <span className="mono">{formatTime(l.timeMs)}</span>
            </li>
          ))}
        </ol>
      ) : null}

      <div className="end-actions">
        {!loggedIn ? (
          <button className="gilt-btn" onClick={() => showLoginPrompt()}>
            Log in to keep a streak
          </button>
        ) : today?.commented ? (
          <button className="gilt-btn" onClick={(e) => exitExpandedMode(e.nativeEvent)}>
            Read the guestbook
          </button>
        ) : (
          <button className="gilt-btn" onClick={onComment} disabled={commenting}>
            {commenting ? 'Signing…' : 'Sign the guestbook'}
          </button>
        )}
        <button
          className="ghost-btn"
          onClick={() =>
            void showShareSheet({
              title: 'Séance Seating',
              text: `I seated Table No. ${puzzle.number} in ${formatTime(time)}. Can you?`,
            })
          }
        >
          Share
        </button>
      </div>
      <p className="end-foot">
        {loggedIn && !today?.commented
          ? 'Leaves your time as a comment, so others can compare. '
          : ''}
        A new table is laid in {untilTomorrow()}.
      </p>
    </section>
  );
};

// ---------- app ----------

export const App = () => {
  const date = useMemo(() => utcDate(), []);
  const puzzle = useMemo(() => generatePuzzle(date), [date]);
  const [seating, setSeating] = useState<Seating>(() => [
    MEDIUM,
    ...Array<string | null>(puzzle.seats - 1).fill(null),
  ]);
  const [selection, setSelection] = useState<Selection>(null);
  const [highlight, setHighlight] = useState<Set<string>>(new Set());
  const [phase, setPhase] = useState<Phase>('loading');
  const [state, setState] = useState<StateResponse | null>(null);
  const [moves, setMoves] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [finalMs, setFinalMs] = useState(0);
  const [hint, setHint] = useState<string | null>(null);
  const [commenting, setCommenting] = useState(false);
  const firstVisit = useRef(false);

  const elapsed = useTicker(phase === 'playing' && startedAt !== null, startedAt);

  useEffect(() => {
    try {
      firstVisit.current = !localStorage.getItem(HINT_KEY);
    } catch {
      firstVisit.current = true;
    }
    fetch('/api/state')
      .then((r) => (r.ok ? r.json() : null))
      .then((s: StateResponse | null) => {
        setState(s);
        if (s?.today) {
          setSeating([...puzzle.solution]);
          setFinalMs(s.today.timeMs);
          setPhase('done');
        } else setPhase('playing');
      })
      .catch(() => setPhase('playing'));
  }, [puzzle]);

  useEffect(() => {
    if (phase === 'playing' && firstVisit.current) {
      setHint('Tap a guest in the parlour, then tap a chair.');
    }
  }, [phase]);

  const results = useMemo(() => evaluateAll(puzzle, seating), [puzzle, seating]);
  const unseated = puzzle.guests.filter((g) => !seating.includes(g.id));
  const kept = results.filter((r) => r === true).length;

  const finish = useCallback(
    (final: Seating, ms: number, totalMoves: number) => {
      setFinalMs(ms);
      setPhase('settling');
      const req = fetch('/api/solve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date, seating: final, timeMs: ms, moves: totalMoves }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((s: StateResponse | null) => {
          if (s) setState(s);
        })
        .catch(() => showToast('Your result could not be saved.'));
      const settle = new Promise((res) => setTimeout(res, 1400));
      void Promise.all([req, settle]).then(() => setPhase('done'));
    },
    [date]
  );

  const commitMove = useCallback(
    (next: Seating) => {
      const start = startedAt ?? Date.now();
      if (startedAt === null) setStartedAt(start);
      setSeating(next);
      setSelection(null);
      setMoves(moves + 1);
      if (isSolved(puzzle, next)) {
        finish(next, Date.now() - start, moves + 1);
        return;
      }
      if (firstVisit.current) {
        firstVisit.current = false;
        try {
          localStorage.setItem(HINT_KEY, '1');
        } catch {
          /* storage may be unavailable in the webview */
        }
        setHint('Clues glow when they hold and burn red when broken.');
        setTimeout(() => setHint(null), 4500);
      }
    },
    [startedAt, moves, puzzle, finish]
  );

  const onSeat = (i: number) => {
    if (phase !== 'playing') return;
    const occupant = seating[i] ?? null;
    if (!selection) {
      if (occupant) setSelection({ id: occupant, seat: i });
      else if (unseated.length) setHint('Choose a guest from the parlour first.');
      return;
    }
    if (selection.seat === i) {
      setSelection(null);
      return;
    }
    const next = [...seating];
    if (selection.seat === null) {
      next[i] = selection.id; // occupant (if any) returns to the parlour
    } else {
      next[selection.seat] = occupant;
      next[i] = selection.id;
    }
    commitMove(next);
  };

  const onParlourGuest = (id: string) => {
    if (phase !== 'playing') return;
    setHint(null);
    setSelection(selection?.id === id ? null : { id, seat: null });
  };

  const onParlourDrop = () => {
    if (!selection || selection.seat === null) return;
    const next = [...seating];
    next[selection.seat] = null;
    commitMove(next);
  };

  const onComment = async (e: MouseEvent) => {
    setCommenting(true);
    try {
      const allowed = await canRunAsUser(e.nativeEvent);
      if (!allowed) {
        showToast('Permission needed to comment as you.');
        return;
      }
      const r = await fetch('/api/comment', { method: 'POST' });
      const res = (await r.json()) as CommentResponse;
      showToast(res.message);
      if (res.ok && state?.today) {
        setState({ ...state, today: { ...state.today, commented: true } });
      }
    } catch {
      showToast('Couldn’t post the comment.');
    } finally {
      setCommenting(false);
    }
  };

  const selectedGuest = selection ? puzzle.guests.find((g) => g.id === selection.id) : null;

  if (phase === 'loading') {
    return (
      <main className="game loading">
        <div className="flame" aria-label="Loading" />
      </main>
    );
  }

  return (
    <main className={`game ${phase !== 'playing' ? 'is-over' : ''}`}>
      <header className="bar">
        <div>
          <h1 className="display bar-title">Table No. {puzzle.number}</h1>
          <p className="bar-sub">{prettyDate(date)}</p>
        </div>
        <div className="bar-right">
          <span className="mono timer" aria-label="Time">
            {formatTime(phase === 'playing' ? elapsed : finalMs)}
          </span>
          <span className="mono kept">
            {kept}/{puzzle.clues.length} clues
          </span>
        </div>
      </header>

      <Table
        puzzle={puzzle}
        seating={seating}
        selection={selection}
        highlight={highlight}
        glowing={phase !== 'playing'}
        onSeat={onSeat}
      />

      {phase === 'playing' ? (
        <>
          <section
            className={`parlour ${selection?.seat != null ? 'droppable' : ''}`}
            aria-label="Guests waiting in the parlour"
            onClick={(e) => {
              if (e.target === e.currentTarget) onParlourDrop();
            }}
          >
            <p className="hint" aria-live="polite">
              {selectedGuest
                ? selection?.seat != null
                  ? `${cap(selectedGuest.name)} is up. Tap another chair to swap, or here to send them back.`
                  : `${cap(selectedGuest.name)}, ${selectedGuest.note}. Choose a chair.`
                : (hint ?? (unseated.length ? 'Waiting in the parlour' : 'Tap a seated guest to move them.'))}
            </p>
            <div className="parlour-guests" onClick={onParlourDrop}>
              {unseated.map((g) => (
                <button
                  key={g.id}
                  className={`guest-chip ${selection?.id === g.id ? 'selected' : ''} ${
                    highlight.has(g.id) ? 'hl' : ''
                  }`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onParlourGuest(g.id);
                  }}
                  aria-pressed={selection?.id === g.id}
                >
                  <Medallion guest={g} size={30} />
                  <span>{g.name.replace('the ', '')}</span>
                </button>
              ))}
            </div>
          </section>

          <ul className="clues" aria-label="Clues">
            {puzzle.clues.map((c, i) => {
              const r = results[i];
              const status = r === true ? 'kept' : r === false ? 'broken' : 'open';
              return (
                <li key={i}>
                  <button
                    className={`clue ${status}`}
                    onPointerEnter={() => setHighlight(new Set(involved(c)))}
                    onPointerLeave={() => setHighlight(new Set())}
                    onFocus={() => setHighlight(new Set(involved(c)))}
                    onBlur={() => setHighlight(new Set())}
                    onClick={() => setHighlight(new Set(involved(c)))}
                  >
                    <span className="clue-mark" aria-hidden="true">
                      {status === 'kept' ? '✦' : status === 'broken' ? '✕' : '·'}
                    </span>
                    <span className="clue-text">{clueText(puzzle, c)}</span>
                    <span className="sr-only">
                      {status === 'kept' ? ' (holds)' : status === 'broken' ? ' (broken)' : ''}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}

      {phase === 'done' ? (
        <div className="end-scrim">
          <EndCard
            puzzle={puzzle}
            state={state}
            localTime={finalMs}
            onComment={(e) => void onComment(e)}
            commenting={commenting}
          />
        </div>
      ) : null}
    </main>
  );
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
