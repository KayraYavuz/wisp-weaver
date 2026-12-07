import { Hono } from 'hono';
import { context, redis, reddit } from '@devvit/web/server';
import type {
  CommentResponse,
  ErrorResponse,
  LeaderEntry,
  ScoreRequest,
  StateResponse,
  Stats,
  TodayResult,
} from '../../shared/api';
import { addDays, generateNight, maxPlausibleScore, utcDate } from '../../shared/night';
import { spiritMessage } from '../../shared/messages';

export const api = new Hono();

const userKey = (u: string) => `ww:user:${u}`;
const lbKey = (d: string) => `ww:lb:${d}`;
const resultKey = (d: string) => `ww:result:${d}`;
const commentKey = (d: string) => `ww:commented:${d}`;
const capKey = (d: string) => `ww:cap:${d}`;

type StoredResult = Omit<ScoreRequest, 'date'>;

const scoreCap = async (date: string): Promise<number> => {
  const cached = await redis.get(capKey(date));
  if (cached) return Number(cached);
  const cap = maxPlausibleScore(generateNight(date));
  await redis.set(capKey(date), String(cap));
  return cap;
};

const readStats = async (username: string | null): Promise<Stats> => {
  if (!username) return { streak: 0, best: 0, played: 0, bestScore: 0, lastPlayed: null };
  const h = await redis.hGetAll(userKey(username));
  const today = utcDate();
  const last = h.lastPlayed ?? null;
  // A streak survives only if the last séance was today or yesterday.
  const alive = last === today || last === addDays(today, -1);
  return {
    streak: alive ? Number(h.streak ?? 0) : 0,
    best: Number(h.best ?? 0),
    played: Number(h.played ?? 0),
    bestScore: Number(h.bestScore ?? 0),
    lastPlayed: last,
  };
};

const readToday = async (date: string, username: string | null): Promise<TodayResult | null> => {
  if (!username) return null;
  const raw = await redis.hGet(resultKey(date), username);
  if (!raw) return null;
  const r = JSON.parse(raw) as StoredResult;
  const [rank, total, commented] = await Promise.all([
    redis.zRank(lbKey(date), username),
    redis.zCard(lbKey(date)),
    redis.hGet(commentKey(date), username),
  ]);
  return { ...r, rank: total - (rank ?? 0), commented: commented === '1' };
};

const readLeaders = async (date: string): Promise<LeaderEntry[]> => {
  const rows = await redis.zRange(lbKey(date), 0, 4, { by: 'rank', reverse: true });
  return rows.map((r) => ({ username: r.member, score: r.score }));
};

const buildState = async (date: string): Promise<StateResponse> => {
  const username = (await reddit.getCurrentUsername()) ?? null;
  const [stats, today, players, leaders] = await Promise.all([
    readStats(username),
    readToday(date, username),
    redis.zCard(lbKey(date)),
    readLeaders(date),
  ]);
  return { type: 'state', date, username, stats, today, players, leaders };
};

const fail = (message: string): ErrorResponse => ({ status: 'error', message });
const int = (v: unknown, max: number) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));

api.get('/state', async (c) => {
  try {
    return c.json<StateResponse>(await buildState(utcDate()));
  } catch (error) {
    console.error('state error', error);
    return c.json(fail('Could not reach the spirits. Try again.'), 500);
  }
});

/** Records the player's FIRST run of the night; later runs are practice. */
api.post('/score', async (c) => {
  try {
    const body = await c.req.json<ScoreRequest>();
    const today = utcDate();
    // Yesterday is accepted too, so a run started just before midnight UTC still counts.
    if (body.date !== today && body.date !== addDays(today, -1)) {
      return c.json(fail('That night has passed.'), 400);
    }
    const username = (await reddit.getCurrentUsername()) ?? null;
    if (!username) return c.json<StateResponse>(await buildState(body.date));

    const cap = await scoreCap(body.date);
    const stored: StoredResult = {
      score: int(body.score, cap),
      caught: int(body.caught, 1000),
      bestCombo: int(body.bestCombo, 8),
      kindredLoops: int(body.kindredLoops, 1000),
    };
    const first = await redis.hSetNX(resultKey(body.date), username, JSON.stringify(stored));
    if (first === 1) {
      await redis.zAdd(lbKey(body.date), { member: username, score: stored.score });
      const h = await redis.hGetAll(userKey(username));
      const last = h.lastPlayed;
      const prev = Number(h.streak ?? 0);
      const newer = !last || last <= body.date;
      const streak = last === addDays(body.date, -1) ? prev + 1 : last === body.date ? prev : 1;
      await redis.hSet(userKey(username), {
        lastPlayed: newer ? body.date : (last ?? body.date),
        streak: String(newer ? streak : prev),
        best: String(Math.max(newer ? streak : prev, Number(h.best ?? 0))),
        played: String(Number(h.played ?? 0) + 1),
        bestScore: String(Math.max(stored.score, Number(h.bestScore ?? 0))),
      });
    }
    return c.json<StateResponse>(await buildState(body.date));
  } catch (error) {
    console.error('score error', error);
    return c.json(fail('Something rattled the table. Try again.'), 500);
  }
});

api.post('/comment', async (c) => {
  const { postId } = context;
  const date = utcDate();
  let username: string | undefined;
  try {
    username = await reddit.getCurrentUsername();
    if (!username || !postId) {
      return c.json<CommentResponse>({ type: 'comment', ok: false, message: 'Log in to sign the guestbook.' });
    }
    const raw = await redis.hGet(resultKey(date), username);
    if (!raw) return c.json<CommentResponse>({ type: 'comment', ok: false, message: 'Hold tonight’s séance first.' });
    const already = await redis.hSetNX(commentKey(date), username, '1');
    if (already === 0) {
      return c.json<CommentResponse>({ type: 'comment', ok: false, message: 'You already signed tonight’s guestbook.' });
    }
    const r = JSON.parse(raw) as StoredResult;
    const stats = await readStats(username);
    const night = generateNight(date);
    const streak = stats.streak > 1 ? ` · ${stats.streak}-night streak` : '';
    const text =
      `🕯️ Night ${night.number}: woven **${r.score.toLocaleString('en-US')}** ` +
      `(${r.caught} wisps, best combo ×${r.bestCombo})${streak}.\n\n` +
      `> *The spirit whispered: “${spiritMessage(date)}”*`;
    await reddit.submitComment({ id: postId, text, runAs: 'USER' });
    return c.json<CommentResponse>({ type: 'comment', ok: true, message: 'Signed into the guestbook.' });
  } catch (error) {
    console.error('comment error', error);
    if (username) await redis.hDel(commentKey(date), [username]);
    return c.json<CommentResponse>({ type: 'comment', ok: false, message: 'Couldn’t post the comment.' });
  }
});
