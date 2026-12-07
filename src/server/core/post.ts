import { reddit } from '@devvit/web/server';
import { generatePuzzle, utcDate } from '../../shared/puzzle';
import { prettyDate } from '../../shared/format';

export const createPost = async () => {
  const date = utcDate();
  const p = generatePuzzle(date);
  return await reddit.submitCustomPost({
    title: `Séance Seating · Table No. ${p.number} · ${prettyDate(date)} (${p.guests.length} guests)`,
    textFallback: {
      text: `Today's séance: seat ${p.guests.length} guests around the Medium's table so every clue holds. Open on new Reddit or the app to play.`,
    },
  });
};
