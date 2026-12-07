import { reddit, redis } from '@devvit/web/server';
import { generateNight, utcDate } from '../../shared/night';
import { prettyDate } from '../../shared/format';

export const createPost = async () => {
  const date = utcDate();
  const night = generateNight(date);
  return await reddit.submitCustomPost({
    title: `Wisp Weaver · Night ${night.number} · ${prettyDate(date)} · ${night.omen.name}`,
    textFallback: {
      text: `Tonight's séance: loop the drifting wisps before the candle burns down. Omen: ${night.omen.text} Open on new Reddit or the app to play.`,
    },
  });
};

/** Opens tonight's post once per date; returns its id, or null if one already exists. */
export const ensureTonightPost = async (): Promise<string | null> => {
  const date = utcDate();
  const fresh = await redis.hSetNX('daily-posts', date, 'pending');
  if (fresh === 0) return null;
  try {
    const post = await createPost();
    await redis.hSet('daily-posts', { [date]: post.id });
    console.log(`tonight's post for ${date}: https://www.reddit.com${post.permalink}`);
    return post.id;
  } catch (error) {
    await redis.hDel('daily-posts', [date]);
    throw error;
  }
};
