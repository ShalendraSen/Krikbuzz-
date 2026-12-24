export type UserRole = 'fan' | 'admin';

export interface User {
  id: number;
  email: string;
  name: string;
  role: UserRole;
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
  teamA: number;
  teamB: number;
  teamAShort: string;
  teamBShort: string;
  teamAName?: string;
  teamBName?: string;
  deltaA: number;
  deltaB: number;
}

export interface WinProbPoint {
  seq: number;
  innings: 1 | 2;
  overLabel: string;
  teamA: number;
  teamB: number;
}

export interface ShotRecord {
  innings: 1 | 2;
  batter: string;
  runs: number;
  isWicket: boolean;
  shot: string;
  fieldArea: string;
}

export interface TeamMeta {
  id: string;
  name: string;
  shortName: string;
  primaryColor: string;
  chartColor: string;
  flagCode: string | null;
  captain?: string;
  wicketkeeper?: string;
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

export interface OverSummary {
  over: number;
  bowler: string;
  runs: number;
  wickets: number;
  balls: string[];
  legalBalls: number;
  completed: boolean;
}

export interface FallOfWicket {
  wicketNo: number;
  batter: string;
  runs: number;
  overs: string;
  bowler: string;
  kind: string | null;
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
  extras: { total: number; wides: number; noBalls: number; byes: number; legByes: number };
  batters: BatterStats[];
  bowlers: BowlerStats[];
  fallOfWickets: FallOfWicket[];
  overSummaries: OverSummary[];
  striker: string;
  nonStriker: string;
  currentBowler: string;
  partnershipRuns: number;
  partnershipBalls: number;
  fours: number;
  sixes: number;
  lastWicket: FallOfWicket | null;
}

export interface MatchSummary {
  id: string;
  title: string;
  teamA: string;
  teamB: string;
  teamAId?: string;
  teamBId?: string;
  teamAShort?: string;
  teamBShort?: string;
  teamAColor?: string;
  teamBColor?: string;
  teamAChartColor?: string;
  teamBChartColor?: string;
  teamAFlag?: string | null;
  teamBFlag?: string | null;
  venueId?: string;
  venue?: string;
  competitionId?: string;
  competitionName?: string;
  stage?: string;
  fixtureNo?: number | null;
  holdUntil?: string | null;
  innings1Score?: { runs: number; wickets: number; overs: string };
  innings2Score?: { runs: number; wickets: number; overs: string };
  status: 'live' | 'innings_break' | 'completed';
  cycle: number;
  lastSeq: number;
  innings: 1 | 2;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  overs: string;
  runRate: number;
  target: number | null;
  resultText: string | null;
  batters: BatterStats[];
  bowler: BowlerStats | null;
  winProbability: WinProbability | null;
  openPrediction: { cycle?: number; innings: 1 | 2; over: number };
}

export interface ScorecardData {
  matchId: string;
  cycle: number;
  lastSeq: number;
  status: 'live' | 'innings_break' | 'completed';
  currentInnings: 1 | 2;
  target: number | null;
  winner: string | null;
  resultText: string | null;
  holdUntil?: string | null;
  competitionId?: string;
  competitionName?: string;
  stage?: string;
  venueId?: string;
  venue?: string;
  teamA?: TeamMeta;
  teamB?: TeamMeta;
  openPrediction: { cycle?: number; innings: 1 | 2; over: number };
  innings1: InningsState;
  innings2: InningsState;
  winProbability: WinProbability | null;
  winProbabilityHistory: WinProbPoint[];
  shotHistory?: ShotRecord[];
  summaries: Array<{
    innings: number;
    highlights: Array<{ key: string; label: string; value: string }>;
    text: string;
  }>;
  updatedAt: string;
}

export interface BallMessage {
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
  extras: { type: string | null; runs: number };
  wicket: { isWicket: boolean; kind: string | null; batter: string | null };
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

export interface ChatMessage {
  type?: 'chat';
  id: number;
  matchId: string;
  userId: number;
  userName: string;
  text: string;
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: number;
  name: string;
  points: number;
  correct: number;
  total: number;
}

export interface MyPrediction {
  id: number;
  innings: 1 | 2;
  over: number;
  bucket: '0-5' | '6-10' | '11+';
  actualRuns: number | null;
  points: number | null;
  isCorrect: boolean | null;
  voided: boolean;
  scored: boolean;
}

export interface SummaryMessage {
  type: 'summary';
  matchId: string;
  cycle: number;
  innings: 1 | 2;
  highlights: Array<{ key: string; label: string; value: string }>;
  text: string;
}

export interface VenueStatsReport {
  available: boolean;
  reason?: string;
  venueId?: string;
  venue: string;
  source: string;
  matchCount: number;
  avgFirstInnings: number | null;
  avgSecondInnings: number | null;
  batFirstWins: number;
  chasingWins: number;
  highestTotal: number | null;
  lowestTotal: number | null;
  paceWickets: number;
  spinWickets: number;
  unknownWickets: number;
  unknownBowlers: string[];
  pitchDescription: string;
  matches: Array<{
    date: string;
    teams: string[];
    team1Score: string;
    team2Score: string;
    innings1Runs: number;
    innings2Runs: number;
    winner: string | null;
    wonBy: 'bat_first' | 'chasing' | 'tie';
    resultText: string;
  }>;
}

export interface WeatherReport {
  available: boolean;
  status: 'ok' | 'unavailable';
  venueId?: string;
  venue: string;
  source: string;
  condition?: string;
  temperatureC?: number;
  humidityPct?: number;
  rainChancePct?: number;
  fetchedAt?: string;
}

export interface CompetitionSummary {
  id: string;
  name: string;
  shortName: string;
  kind: 'ipl' | 'series';
  season: string;
  status: string;
  cycle: number;
  winnerTeamId: string | null;
  winnerName: string | null;
  completedCount: number;
  totalMatchesLabel: string;
  seriesSummary: SeriesScoreSummary | null;
}

export interface SeriesScoreSummary {
  kind: 'series';
  teamAId: string;
  teamAName: string;
  teamAShort: string;
  teamAWins: number;
  teamBId: string;
  teamBName: string;
  teamBShort: string;
  teamBWins: number;
  ties: number;
  played: number;
  summaryText: string;
}

export interface StandingsRow {
  rank: number;
  teamId: string;
  teamName: string;
  shortName: string;
  primaryColor: string;
  played: number;
  won: number;
  lost: number;
  tied: number;
  points: number;
  nrr: number;
  last5: Array<'W' | 'L' | 'T'>;
  qualified: boolean;
}

export interface FixtureTeam {
  id: string;
  name: string;
  shortName: string;
  flagCode: string | null;
  primaryColor: string;
  runs?: number;
  wickets?: number;
  overs?: string;
}

export interface FixtureItem {
  fixtureNo: number;
  stage: string;
  status: 'live' | 'upcoming' | 'completed';
  matchId: string | null;
  venueId: string;
  venueName: string;
  teamA: FixtureTeam;
  teamB: FixtureTeam;
  winnerTeamId?: string | null;
  winnerName?: string | null;
  isTie?: boolean;
  resultText?: string | null;
}

export interface CompetitionFixturesData {
  competitionId: string;
  cycle: number;
  live: FixtureItem[];
  upcoming: FixtureItem[];
  results: FixtureItem[];
}

export interface CompetitionStatsData {
  competitionId: string;
  mostRuns: Array<{
    rank: number;
    teamId: string;
    teamShort: string;
    playerName: string;
    runs: number;
    balls: number;
    innings: number;
    fours: number;
    sixes: number;
    strikeRate: number;
  }>;
  mostWickets: Array<{
    rank: number;
    teamId: string;
    teamShort: string;
    playerName: string;
    wickets: number;
    runsConceded: number;
    overs: string;
    economy: number;
  }>;
  highestScores: Array<{
    rank: number;
    teamId: string;
    teamShort: string;
    playerName: string;
    runs: number;
    balls: number;
    notOut: boolean;
    display: string;
  }>;
  bestSpells: Array<{
    rank: number;
    teamId: string;
    teamShort: string;
    playerName: string;
    wickets: number;
    runsConceded: number;
    overs: string;
    display: string;
  }>;
}

export type WsEvent =
  | BallMessage
  | { type: 'commentary'; seq: number; matchId: string; text: string }
  | (ChatMessage & { type: 'chat' })
  | { type: 'leaderboard'; matchId: string; cycle: number; leaderboard: LeaderboardEntry[] }
  | {
      type: 'prediction_result';
      matchId: string;
      cycle: number;
      innings: 1 | 2;
      over: number;
      actualRuns: number;
      results: Array<{ userId: number; bucket: string; points: number; isCorrect: boolean }>;
    }
  | SummaryMessage
  | { type: 'reaction'; matchId: string; emoji: string; count: number; ts: number };
