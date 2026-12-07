export type Stats = {
  streak: number;
  best: number; // longest streak
  played: number;
  bestScore: number;
  lastPlayed: string | null;
};

export type TodayResult = {
  score: number;
  caught: number;
  bestCombo: number;
  kindredLoops: number;
  rank: number; // 1-based, by score
  commented: boolean;
};

export type LeaderEntry = { username: string; score: number; avatar: string | null };

export type StateResponse = {
  type: 'state';
  date: string;
  username: string | null;
  stats: Stats;
  today: TodayResult | null;
  players: number;
  leaders: LeaderEntry[];
  circle: number; // wisps woven tonight by everyone
};

/** Tonight's shared goal: everyone's wisps light the candelabra. */
export const CIRCLE_GOAL = 500;
export const CIRCLE_CANDLES = 5;
export const circleLit = (wisps: number): number =>
  Math.min(CIRCLE_CANDLES, Math.floor((wisps / CIRCLE_GOAL) * CIRCLE_CANDLES));

export type ScoreRequest = {
  date: string;
  score: number;
  caught: number;
  bestCombo: number;
  kindredLoops: number;
};

export type CommentResponse = { type: 'comment'; ok: boolean; message: string };

export type ErrorResponse = { status: 'error'; message: string };
