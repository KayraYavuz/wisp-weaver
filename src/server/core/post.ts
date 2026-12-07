import { reddit } from '@devvit/web/server';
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
