import { Hono } from 'hono';
import type { OnAppInstallRequest, TriggerResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { createPost, ensureTonightPost } from '../core/post';

export const triggers = new Hono();

triggers.post('/on-app-install', async (c) => {
  try {
    const post = await createPost();
    const input = await c.req.json<OnAppInstallRequest>();

    return c.json<TriggerResponse>(
      {
        status: 'success',
        message: `Post created in subreddit ${context.subredditName} with id ${post.id} (trigger: ${input.type})`,
      },
      200
    );
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<TriggerResponse>(
      {
        status: 'error',
        message: 'Failed to create post',
      },
      400
    );
  }
});

// After an update, make sure tonight's post exists (no-op if the scheduler already opened it).
triggers.post('/on-app-upgrade', async (c) => {
  try {
    const postId = await ensureTonightPost();
    return c.json<TriggerResponse>({ status: 'success', message: postId ? `Opened ${postId}` : 'Post already open' }, 200);
  } catch (error) {
    console.error(`Error opening tonight's post on upgrade: ${error}`);
    return c.json<TriggerResponse>({ status: 'error', message: 'Failed to create post' }, 400);
  }
});
