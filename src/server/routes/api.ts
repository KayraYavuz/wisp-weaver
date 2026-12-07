import { Hono } from 'hono';
import { context, redis, reddit } from '@devvit/web/server';
import type {
  CommentResponse,
  ErrorResponse,
  LeaderEntry,
  SolveRequest,
  StateResponse,
  Stats,
  TodayResult,
} from '../../shared/api';
import { addDays, generatePuzzle, isSolved, utcDate } from '../../shared/puzzle';
import { formatTime } from '../../shared/format';

export const api = new Hono();

const userKey = (u: string) => `user:${u}`;
const lbKey = (d: string) => `lb:${d}`;
const resultKey = (d: string) => `result:${d}`;
const commentKey = (d: string) => `commented:${d}`;

const readStats = async (username: string | null): Promise<Stats> => {
  if (!username) return { streak: 0, best: 0, played: 0, lastSolved: null };
  const h = await redis.hGetAll(userKey(username));
  const today = utcDate();
  const last = h.lastSolved ?? null;
  // A streak only survives if the last solve was today or yesterday.
  const alive = last === today || last === addDays(today, -1);
  return {
    streak: alive ? Number(h.streak ?? 0) : 0,
    best: Number(h.best ?? 0),
    played: Number(h.played ?? 0),
    lastSolved: last,
  };
};

const readToday = async (date: string, username: string | null): Promise<TodayResult | null> => {
  if (!username) return null;
  const raw = await redis.hGet(resultKey(date), username);
  if (!raw) return null;
  const { timeMs, moves } = JSON.parse(raw) as { timeMs: number; moves: number };
  const [rank, commented] = await Promise.all([
    redis.zRank(lbKey(date), username),
    redis.hGet(commentKey(date), username),
  ]);
  return { timeMs, moves, rank: (rank ?? 0) + 1, commented: commented === '1' };
};

const readLeaders = async (date: string): Promise<LeaderEntry[]> => {
  const rows = await redis.zRange(lbKey(date), 0, 4);
  return rows.map((r) => ({ username: r.member, timeMs: r.score }));
};

const buildState = async (date: string): Promise<StateResponse> => {
  const username = (await reddit.getCurrentUsername()) ?? null;
  const [stats, today, solvers, leaders] = await Promise.all([
    readStats(username),
    readToday(date, username),
    redis.zCard(lbKey(date)),
    readLeaders(date),
  ]);
  return { type: 'state', date, username, stats, today, solvers, leaders };
};

const fail = (message: string): ErrorResponse => ({ status: 'error', message });

api.get('/state', async (c) => {
  try {
    return c.json<StateResponse>(await buildState(utcDate()));
  } catch (error) {
    console.error('state error', error);
    return c.json(fail('Could not reach the spirits. Try again.'), 500);
  }
});

api.post('/solve', async (c) => {
  try {
    const body = await c.req.json<SolveRequest>();
    const today = utcDate();
    // Accept a solve for yesterday's table too, so a puzzle started before midnight UTC still counts.
    if (body.date !== today && body.date !== addDays(today, -1)) {
      return c.json(fail('That table has already been cleared.'), 400);
    }
    const puzzle = generatePuzzle(body.date);
    if (!isSolved(puzzle, body.seating)) return c.json(fail('The spirits disagree.'), 400);

    const username = (await reddit.getCurrentUsername()) ?? null;
    if (!username) return c.json<StateResponse>(await buildState(body.date));

    const timeMs = Math.max(1000, Math.min(Math.round(body.timeMs), 24 * 3600 * 1000));
    const moves = Math.max(0, Math.round(body.moves));
    const first = await redis.hSetNX(
      resultKey(body.date),
      username,
      JSON.stringify({ timeMs, moves })
    );
    if (first === 1) {
      await redis.zAdd(lbKey(body.date), { member: username, score: timeMs });
      const h = await redis.hGetAll(userKey(username));
      const last = h.lastSolved;
      const prev = Number(h.streak ?? 0);
      const streak = last === addDays(body.date, -1) ? prev + 1 : last === body.date ? prev : 1;
      const best = Math.max(streak, Number(h.best ?? 0));
      const newer = !last || last <= body.date;
      await redis.hSet(userKey(username), {
        lastSolved: newer ? body.date : last,
        streak: String(newer ? streak : prev),
        best: String(best),
        played: String(Number(h.played ?? 0) + 1),
      });
    }
    return c.json<StateResponse>(await buildState(body.date));
  } catch (error) {
    console.error('solve error', error);
    return c.json(fail('Something rattled the table. Try again.'), 500);
  }
});

api.post('/comment', async (c) => {
  const { postId } = context;
  try {
    const username = await reddit.getCurrentUsername();
    if (!username || !postId) return c.json<CommentResponse>({ type: 'comment', ok: false, message: 'Log in to leave a note.' });
    const date = utcDate();
    const raw = await redis.hGet(resultKey(date), username);
    if (!raw) return c.json<CommentResponse>({ type: 'comment', ok: false, message: 'Seat the table first.' });
    const already = await redis.hSetNX(commentKey(date), username, '1');
    if (already === 0) return c.json<CommentResponse>({ type: 'comment', ok: false, message: 'You already signed today’s guestbook.' });

    const { timeMs } = JSON.parse(raw) as { timeMs: number };
    const stats = await readStats(username);
    const puzzle = generatePuzzle(date);
    const streak = stats.streak > 1 ? ` · ${stats.streak}-night streak` : '';
    const text = `🕯️ Seated Table No. ${puzzle.number} in ${formatTime(timeMs)}${streak}.`;
    await reddit.submitComment({ id: postId, text, runAs: 'USER' });
    return c.json<CommentResponse>({ type: 'comment', ok: true, message: 'Signed into the guestbook.' });
  } catch (error) {
    console.error('comment error', error);
    await redis.hDel(commentKey(utcDate()), [(await reddit.getCurrentUsername()) ?? '']);
    return c.json<CommentResponse>({ type: 'comment', ok: false, message: 'Couldn’t post the comment.' });
  }
});
