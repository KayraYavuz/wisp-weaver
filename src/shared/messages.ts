// One spirit message per day, the same for every sitter, so the comment thread can compare notes.
const MESSAGES = [
  'The key is beneath the third stair. It always was.',
  'Tell Margaret the roses forgave her.',
  'Do not wind the hall clock past midnight.',
  'I left the letter in the hymnal. Page forty-one.',
  'The lighthouse keeper saw everything. Ask him.',
  'Someone at this table has my pocket watch.',
  'It was never the butler. Stop asking.',
  'Water the fern. It remembers who forgets.',
  'The portrait in the hall is not a portrait.',
  'Three knocks for yes. Two for the cellar.',
  'I am not angry about the wallpaper. Mostly.',
  'Look again at the map. North was lying.',
  'The cat knows. The cat has always known.',
  'Leave a candle in the east window tonight.',
  'My recipe needed more nutmeg. Tell them.',
  'Count the chairs again. One is new.',
  'The tide returns what the river takes.',
  'Burn the second will. Keep the first.',
  'There is a draught on the landing. It is me.',
  'You are sitting where I used to sit.',
  'The music box plays one note too many.',
  'Forgive the Colonel. He did not see the stair.',
  'Gaslight hides more than it shows.',
  'Not all the footsteps upstairs are mine.',
  'I hid the brooch in the bread tin. Sorry.',
  'Someone has been reading my diary. Stop at June.',
  'The garden gate squeaks in a minor key.',
  'Ask the moon. She keeps better records than I do.',
  'I was quite well, thank you, until Tuesday.',
  'Close the piano lid gently. I am sleeping.',
];

const hash = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

export const spiritMessage = (date: string): string =>
  MESSAGES[hash(`spirit:${date}`) % MESSAGES.length]!;
