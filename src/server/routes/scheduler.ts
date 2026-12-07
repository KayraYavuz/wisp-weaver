import { Hono } from 'hono';
import { ensureTonightPost } from '../core/post';

export const scheduler = new Hono();

// Runs daily at 00:05 UTC: opens a fresh post for the new night (once per date, even if retried).
scheduler.post('/daily-post', async (c) => {
  try {
    const postId = await ensureTonightPost();
    return c.json({ status: postId ? 'ok' : 'skipped', postId });
  } catch (error) {
    console.error('daily post failed', error);
    return c.json({ status: 'error' }, 500);
  }
});
