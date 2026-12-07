import { Hono } from 'hono';
import { redis } from '@devvit/web/server';
import { createPost } from '../core/post';
import { utcDate } from '../../shared/puzzle';

export const scheduler = new Hono();

// Runs daily at 00:05 UTC: opens a fresh table post (once per date, even if retried).
scheduler.post('/daily-post', async (c) => {
  const date = utcDate();
  try {
    const fresh = await redis.hSetNX('daily-posts', date, 'pending');
    if (fresh === 0) return c.json({ status: 'skipped', date });
    const post = await createPost();
    await redis.hSet('daily-posts', { [date]: post.id });
    console.log(`daily post for ${date}: ${post.id}`);
    return c.json({ status: 'ok', date, postId: post.id });
  } catch (error) {
    await redis.hDel('daily-posts', [date]);
    console.error('daily post failed', error);
    return c.json({ status: 'error' }, 500);
  }
});
