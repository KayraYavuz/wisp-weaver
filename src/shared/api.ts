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

export type LeaderEntry = { username: string; score: number };

export type StateResponse = {
  type: 'state';
  date: string;
  username: string | null;
  stats: Stats;
  today: TodayResult | null;
  players: number;
  leaders: LeaderEntry[];
};

export type ScoreRequest = {
  date: string;
  score: number;
  caught: number;
  bestCombo: number;
  kindredLoops: number;
};

export type CommentResponse = { type: 'comment'; ok: boolean; message: string };

export type ErrorResponse = { status: 'error'; message: string };
