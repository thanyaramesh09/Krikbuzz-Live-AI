export type Role = 'fan' | 'admin';

export type ExtraType = 'wide' | 'noball' | 'bye' | 'legbye' | null;

export type Bucket = '0-5' | '6-10' | '11+';

export type CommentaryLang = 'en' | 'hi' | 'hinglish';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  createdAt?: string;
}

export interface WicketEvent {
  kind: 'bowled' | 'caught' | 'lbw' | 'runout' | 'stumped';
  playerOut: string;
  fielder?: string;
}

export interface BatterStats {
  name: string;
  role: 'opener' | 'top' | 'middle' | 'finisher' | 'bowler';
  team: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  out: boolean;
  dismissal?: string;
  order: number;
}

export interface BowlerStats {
  name: string;
  team: string;
  style: 'pace' | 'spin';
  legalBalls: number;
  runsConceded: number;
  wickets: number;
  dots: number;
  wides: number;
  noBalls: number;
  currentOverRuns: number;
  currentOverLegal: number;
  maidens: number;
}

export interface ScoreSnapshot {
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  requiredRunRate: number | null;
  target: number | null;
  innings: 1 | 2;
  battingTeam: string;
  bowlingTeam: string;
  striker: string;
  nonStriker: string;
  bowler: string;
  partnershipRuns: number;
  partnershipBalls: number;
  fours: number;
  sixes: number;
  extrasTotal: number;
  wides: number;
  noBalls: number;
  byes: number;
  legByes: number;
  winProbBatting: number;
  statusText: string;
  recentBalls: string[];
  strikerStats: { name: string; runs: number; balls: number; fours: number; sixes: number };
  nonStrikerStats: { name: string; runs: number; balls: number; fours: number; sixes: number };
  bowlerStats: { name: string; overs: string; runs: number; wickets: number; econ: number };
}

export interface BallMessage {
  type: 'ball';
  seq: number;
  matchId: string;
  cycle: number;
  innings: 1 | 2;
  over: number; // 1-based over number
  ball: number; // legal balls completed in this over (0..6)
  isLegal: boolean;
  batter: string;
  bowler: string;
  runsBat: number;
  extra: ExtraType;
  extraRuns: number;
  totalRuns: number;
  wicket: WicketEvent | null;
  label: string; // "4", "6", "W", "1", "•", "1wd", "2nb"
  score: ScoreSnapshot;
  commentary: string | null;
  commentaryLang?: {
    en: string;
    hi: string;
    hinglish: string;
  };
  sentAt: number;
  createdAt: string;
}

export interface OverSummary {
  cycle: number;
  innings: 1 | 2;
  over: number;
  runs: number;
  wickets: number;
  cumulativeRuns: number;
  cumulativeWickets: number;
  bowler: string;
  balls: string[];
}

export interface InningsSummary {
  cycle: number;
  innings: 1 | 2;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  overs: string;
  highlights: string[];
  topScorer: string;
  bestBowler: string;
  biggestOver: string;
  createdAt: string;
}

export interface MatchStateInternal {
  matchId: string;
  title: string;
  venue: string;
  format: 'T20';
  maxOvers: number;
  teamA: { name: string; short: string; color: string };
  teamB: { name: string; short: string; color: string };
  cycle: number;
  innings: 1 | 2;
  status: 'live' | 'paused' | 'innings_break';
  inningsBreakTicks: number;
  firstInningsScore: { runs: number; wickets: number; overs: string; team: string } | null;
  target: number | null;
  runs: number;
  wickets: number;
  legalBalls: number;
  fours: number;
  sixes: number;
  wides: number;
  noBalls: number;
  byes: number;
  legByes: number;
  partnershipRuns: number;
  partnershipBalls: number;
  batters: BatterStats[];
  bowlers: BowlerStats[];
  strikerIdx: number;
  nonStrikerIdx: number;
  nextBatterIdx: number;
  bowlerIdx: number;
  lastBowlerIdx: number;
  currentOverBalls: string[];
  currentOverRuns: number;
  currentOverWickets: number;
  recentBallLabels: string[];
  overHistory: OverSummary[];
  freeHitNext: boolean;
  statusText: string;
  seedState: number;
}

export interface MatchPublicDTO {
  id: string;
  title: string;
  venue: string;
  status: 'live' | 'paused' | 'innings_break';
  cycle: number;
  lastSeq: number;
  innings: 1 | 2;
  over: number; // current in-progress 1-based over
  openOver: { innings: 1 | 2; over: number };
  teamA: { name: string; short: string; color: string };
  teamB: { name: string; short: string; color: string };
  firstInningsScore: { runs: number; wickets: number; overs: string; team: string } | null;
  score: ScoreSnapshot;
  batters: BatterStats[];
  bowlers: BowlerStats[];
  overHistory: OverSummary[];
  summaries: InningsSummary[];
  viewers: number;
  updatedAt: string;
}

export interface PredictionRecord {
  userId: string;
  matchId: string;
  cycle: number;
  innings: 1 | 2;
  overNo: number;
  bucket: Bucket;
  actualRuns: number | null;
  points: number | null;
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  points: number;
  predictionsCount: number;
  exactHits: number;
  nearHits: number;
  currentStreak: number;
  badges: string[];
}

export interface ChatMessageDTO {
  id: number;
  matchId: string;
  userId: string;
  userName: string;
  userRole: Role;
  text: string;
  createdAt: string;
}

export interface AskResponseDTO {
  answer: string;
  intent: string;
  grounded: boolean;
  sources: Array<{ label: string; value: string; seq?: number }>;
  cached?: boolean;
}

export interface HighlightItem {
  seq: number;
  cycle: number;
  innings: 1 | 2;
  over: number;
  ball: number;
  kind: 'wicket' | 'six' | 'big_over';
  title: string;
  detail: string;
  label: string;
  runs: number;
}

export type ServerWsEvent =
  | BallMessage
  | { type: 'commentary'; matchId: string; seq: number; text: string; lang: { en: string; hi: string; hinglish: string }; source: 'ai' | 'cached' | 'template' }
  | { type: 'leaderboard'; matchId: string; leaderboard: LeaderboardEntry[] }
  | { type: 'chat'; matchId: string; message: ChatMessageDTO }
  | { type: 'innings_summary'; matchId: string; summary: InningsSummary }
  | { type: 'reaction_burst'; matchId: string; counts: Record<string, number> }
  | { type: 'viewers'; matchId: string; count: number }
  | { type: 'match_status'; matchId: string; status: 'live' | 'paused' | 'innings_break'; statusText: string; openOver: { innings: 1 | 2; over: number }; cycle: number };

export const BUCKET_ORDER: readonly Bucket[] = ['0-5', '6-10', '11+'] as const;

export const ALLOWED_REACTIONS = ['🔥', '🏏', '🙌', '💥', '😱', '👏'] as const;

export const CRICKET_GLOSSARY: Array<{ term: string; short: string; detail: string; keywords: string[] }> = [
  {
    term: 'Powerplay',
    short: 'First 6 overs with fielding restrictions.',
    detail: 'In T20 cricket, only two fielders are allowed outside the 30-yard circle during overs 1 to 6, encouraging aggressive batting.',
    keywords: ['powerplay', 'pp', 'fielding restriction'],
  },
  {
    term: 'Free Hit',
    short: 'A ball after a no-ball where the batter cannot be bowled or caught out.',
    detail: 'Following any foot-fault or waist-high no-ball, the next delivery is a Free Hit. Only a run-out can dismiss the batter.',
    keywords: ['free hit', 'freehit'],
  },
  {
    term: 'No-ball',
    short: 'Illegal delivery giving 1 extra run and re-bowled.',
    detail: 'Does not count toward the 6 legal balls of the over. Runs scored off the bat also count, and the next ball is a Free Hit.',
    keywords: ['no ball', 'no-ball', 'noball', 'nb'],
  },
  {
    term: 'Wide',
    short: 'Ball bowled too far from the batter to hit.',
    detail: 'Adds 1 extra run to the team total and is not counted as a legal delivery, so the bowler must bowl an extra ball.',
    keywords: ['wide', 'wd'],
  },
  {
    term: 'LBW',
    short: 'Leg Before Wicket dismissal.',
    detail: 'Given out when a legal delivery hits the batter’s body (usually pad) and would otherwise have struck the stumps without hitting the bat first.',
    keywords: ['lbw', 'leg before'],
  },
  {
    term: 'Maiden',
    short: 'A completed over with zero runs charged to the bowler.',
    detail: 'Six legal deliveries bowled without conceding a single run off the bat, wide, or no-ball. Rare and valuable in T20.',
    keywords: ['maiden', 'dot over'],
  },
  {
    term: 'Run Rate',
    short: 'Average runs scored per over (6 legal balls).',
    detail: 'Calculated as (total runs × 6) ÷ legal balls bowled. Required Run Rate (RRR) shows what the chasing side needs per over to win.',
    keywords: ['run rate', 'crr', 'rrr', 'required rate'],
  },
  {
    term: 'Death Overs',
    short: 'Final overs (16–20) of a T20 innings.',
    detail: 'Batters swing hard for boundaries while bowlers rely on yorkers and slower balls to restrict scoring.',
    keywords: ['death', 'slog', 'final over'],
  },
  {
    term: 'Strike Rate',
    short: 'Runs scored per 100 balls faced by a batter.',
    detail: 'A batter with 30 runs off 15 balls has a strike rate of 200.0. In T20, 140+ is generally strong.',
    keywords: ['strike rate', 'sr'],
  },
  {
    term: 'Economy Rate',
    short: 'Average runs conceded per over by a bowler.',
    detail: 'Calculated as (runs conceded × 6) ÷ legal balls bowled by that bowler. Byes and leg-byes are excluded.',
    keywords: ['economy', 'econ'],
  },
];
