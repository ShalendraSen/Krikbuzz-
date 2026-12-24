export type ExtraType = 'wide' | 'no_ball' | 'bye' | 'leg_bye';

export type WicketKind = 'bowled' | 'caught' | 'lbw' | 'run_out' | 'stumped';

export interface DeliveryInput {
  batterRuns: number; // runs credited to batter (0,1,2,3,4,6)
  extraType?: ExtraType | null;
  extraRuns?: number; // total extra runs on this delivery (e.g. wide=1..5, no_ball=1+, bye=1..4, leg_bye=1..4)
  isWicket?: boolean;
  wicketKind?: WicketKind | null;
  dismissedBatter?: 'striker' | 'non_striker';
  bowler?: string; // optional explicit bowler override for tests
}

export interface BallDetails {
  deliveryType: string;
  line: string;
  length: string;
  speedKph: number;
  shot: string;
  fieldArea: string;
  fielder: string | null;
}

export interface WinProbability {
  teamA: number; // % for match teamA (0..100, teamA + teamB === 100)
  teamB: number; // % for match teamB (0..100)
  teamAShort: string;
  teamBShort: string;
  teamAName?: string;
  teamBName?: string;
  deltaA: number; // change vs previous ball
  deltaB: number;
}

export interface BallRecord {
  seq: number;
  matchId: string;
  cycle: number;
  innings: 1 | 2;
  over: number; // 1..20
  ball: number; // ball number within over (1..6 for legal, increments for extras too for display)
  legalBallNo: number; // 0 if no legal ball bowled yet on wide/no_ball before ball 1, otherwise 1..6
  batter: string;
  nonStriker: string;
  bowler: string;
  batterRuns: number;
  extraType: ExtraType | null;
  extraRuns: number;
  totalRuns: number;
  isLegal: boolean;
  isWicket: boolean;
  wicketKind: WicketKind | null;
  dismissedBatter: string | null;
  scoreRuns: number;
  scoreWickets: number;
  scoreOvers: string;
  commentary: string;
  aiCommentary?: string | null;
  details?: BallDetails | null;
  overSummary?: string | null;
  winProbability?: WinProbability | null;
  createdAt?: string;
}

export interface BatterStats {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  out: boolean;
  dismissal: string | null;
}

export interface BowlerStats {
  name: string;
  legalBalls: number;
  overs: string;
  runsConceded: number;
  wickets: number;
  wides: number;
  noBalls: number;
  economy: number;
  completedOvers: number;
}

export interface FallOfWicket {
  wicketNo: number;
  batter: string;
  runs: number;
  overs: string;
  bowler: string;
  kind: WicketKind | null;
}

export interface OverSummary {
  over: number;
  bowler: string;
  runs: number;
  wickets: number;
  balls: string[];
  legalBalls: number;
  completed: boolean;
}

export interface InningsState {
  innings: 1 | 2;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  extras: {
    total: number;
    wides: number;
    noBalls: number;
    byes: number;
    legByes: number;
  };
  batters: BatterStats[];
  bowlers: BowlerStats[];
  fallOfWickets: FallOfWicket[];
  overSummaries: OverSummary[];
  striker: string;
  nonStriker: string;
  currentBowler: string;
  lastOverBowler: string | null;
  nextBatterIndex: number;
  currentOverBalls: number;
  currentOverRuns: number;
  partnershipRuns: number;
  partnershipBalls: number;
  fours: number;
  sixes: number;
  lastWicket: FallOfWicket | null;
  completed: boolean;
  endReason: 'overs' | 'all_out' | 'target_chased' | null;
}

export interface MatchConfig {
  teamA: import('./teams.js').TeamRoster;
  teamB: import('./teams.js').TeamRoster;
  venueId: string;
  venueName: string;
  competitionId?: string;
  competitionName?: string;
  stage?: string;
  fixtureNo?: number;
}

export interface MatchState {
  matchId: string;
  cycle: number;
  config?: MatchConfig;
  status: 'live' | 'innings_break' | 'completed';
  currentInnings: 1 | 2;
  target: number | null;
  winner: string | null;
  resultText: string | null;
  innings1: InningsState;
  innings2: InningsState;
  openPrediction: {
    cycle: number;
    innings: 1 | 2;
    over: number;
  };
  overJustEnded: {
    innings: 1 | 2;
    over: number;
    runs: number;
    endedEarly: boolean;
  } | null;
  inningsJustEnded: 1 | 2 | null;
  winProbability?: WinProbability;
  lastBall: BallRecord | null;
}

export interface HighlightItem {
  key: string;
  label: string;
  value: string;
  numbers: number[];
}

export interface PublicBallMessage {
  type: 'ball';
  seq: number;
  matchId: string;
  cycle: number;
  innings: 1 | 2;
  over: number;
  ball: number;
  batter: string;
  bowler: string;
  runs: number;
  extras: {
    type: ExtraType | null;
    runs: number;
  };
  wicket: {
    isWicket: boolean;
    kind: WicketKind | null;
    batter: string | null;
  };
  score: {
    runs: number;
    wickets: number;
    overs: string;
    runRate: number;
    target: number | null;
    requiredRate: number | null;
    battingTeam: string;
    bowlingTeam: string;
  };
  commentary: string;
  details?: BallDetails | null;
  overSummary?: string | null;
  winProbability?: WinProbability | null;
}
