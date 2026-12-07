export type Stats = {
  streak: number;
  best: number;
  played: number;
  lastSolved: string | null;
};

export type TodayResult = {
  timeMs: number;
  moves: number;
  rank: number; // 1-based
  commented: boolean;
};

export type LeaderEntry = {
  username: string;
  timeMs: number;
};

export type StateResponse = {
  type: 'state';
  date: string;
  username: string | null;
  stats: Stats;
  today: TodayResult | null;
  solvers: number;
  leaders: LeaderEntry[];
};

export type SolveRequest = {
  date: string;
  seating: string[];
  timeMs: number;
  moves: number;
};

export type CommentResponse = { type: 'comment'; ok: boolean; message: string };

export type ErrorResponse = { status: 'error'; message: string };
