import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lookupBowlerType } from '../data/bowlerTypes.js';
import { MATCH_VENUE } from '../engine/teams.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface CricsheetMatch {
  info: {
    dates: string[];
    venue?: string;
    teams: string[];
    outcome?: {
      winner?: string;
      result?: string;
      by?: { runs?: number; wickets?: number };
    };
  };
  innings?: Array<{
    team: string;
    overs?: Array<{
      deliveries?: Array<{
        bowler: string;
        runs?: { total?: number };
        wickets?: Array<{ kind?: string; player_out?: string }>;
      }>;
    }>;
  }>;
}

export interface VenueMatchSummary {
  date: string;
  teams: string[];
  team1Score: string;
  team2Score: string;
  innings1Runs: number;
  innings2Runs: number;
  winner: string | null;
  wonBy: 'bat_first' | 'chasing' | 'tie';
  resultText: string;
}

export interface VenueStatsReport {
  available: boolean;
  reason?: string;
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
  matches: VenueMatchSummary[];
  generatedAt?: string;
}

/**
 * Matches all known Cricsheet spellings of M. Chinnaswamy Stadium.
 */
export function isChinnaswamyVenue(venue: string | undefined): boolean {
  if (!venue) return false;
  const normalized = venue.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return normalized.includes('chinnaswamy');
}

const BOWLER_CREDITED_WICKETS = new Set([
  'bowled',
  'caught',
  'caught and bowled',
  'lbw',
  'stumped',
  'hit wicket',
]);

export function derivePitchDescription(stats: {
  matchCount: number;
  avgFirstInnings: number | null;
  batFirstWins: number;
  chasingWins: number;
  paceWickets: number;
  spinWickets: number;
}): string {
  if (stats.matchCount === 0 || stats.avgFirstInnings === null) {
    return 'Pitch description unavailable until historical venue data is loaded.';
  }

  const parts: string[] = [];
  if (stats.avgFirstInnings >= 190) {
    parts.push('High-scoring batting deck with short boundaries.');
  } else if (stats.avgFirstInnings >= 170) {
    parts.push('Balanced T20 surface with good value for shots.');
  } else {
    parts.push('Bowler-friendly surface where runs have been harder to come by.');
  }

  const knownWkts = stats.paceWickets + stats.spinWickets;
  if (knownWkts > 0) {
    const paceShare = stats.paceWickets / knownWkts;
    if (paceShare >= 0.65) {
      parts.push('Pace bowlers take the majority of wickets here.');
    } else if (paceShare <= 0.45) {
      parts.push('Spinners play a major wicket-taking role.');
    } else {
      parts.push('Wickets are shared fairly evenly between pace and spin.');
    }
  }

  if (stats.chasingWins > stats.batFirstWins) {
    parts.push('Chasing sides hold the edge in recent completed games.');
  } else if (stats.batFirstWins > stats.chasingWins) {
    parts.push('Teams batting first have defended slightly more often.');
  } else {
    parts.push('Recent results are split evenly between batting first and chasing.');
  }

  return parts.join(' ');
}

export function computeVenueStatsFromCricsheet(
  matches: CricsheetMatch[],
  maxMatches = 10,
): VenueStatsReport {
  const completed = matches
    .filter((m) => isChinnaswamyVenue(m.info.venue))
    .filter((m) => m.info.outcome && m.info.outcome.result !== 'no result' && m.info.outcome.result !== 'abandoned')
    .filter((m) => (m.innings?.length ?? 0) >= 2)
    .sort((a, b) => (b.info.dates[0] ?? '').localeCompare(a.info.dates[0] ?? ''))
    .slice(0, maxMatches);

  if (completed.length === 0) {
    return {
      available: false,
      reason: 'No completed M. Chinnaswamy Stadium matches found in dataset.',
      venue: MATCH_VENUE,
      source: 'Cricsheet IPL JSON',
      matchCount: 0,
      avgFirstInnings: null,
      avgSecondInnings: null,
      batFirstWins: 0,
      chasingWins: 0,
      highestTotal: null,
      lowestTotal: null,
      paceWickets: 0,
      spinWickets: 0,
      unknownWickets: 0,
      unknownBowlers: [],
      pitchDescription: 'Pitch description unavailable until historical venue data is loaded.',
      matches: [],
    };
  }

  let sum1 = 0;
  let sum2 = 0;
  let batFirstWins = 0;
  let chasingWins = 0;
  let highest = -Infinity;
  let lowest = Infinity;
  let paceWickets = 0;
  let spinWickets = 0;
  let unknownWickets = 0;
  const unknownSet = new Set<string>();
  const summaries: VenueMatchSummary[] = [];

  for (const m of completed) {
    const inn1 = m.innings![0];
    const inn2 = m.innings![1];

    const tally = (inn: NonNullable<CricsheetMatch['innings']>[number]) => {
      let runs = 0;
      let wkts = 0;
      for (const over of inn.overs ?? []) {
        for (const d of over.deliveries ?? []) {
          runs += d.runs?.total ?? 0;
          for (const wk of d.wickets ?? []) {
            wkts += 1;
            const kind = (wk.kind ?? '').toLowerCase();
            if (BOWLER_CREDITED_WICKETS.has(kind)) {
              const cat = lookupBowlerType(d.bowler);
              if (cat === 'pace') paceWickets += 1;
              else if (cat === 'spin') spinWickets += 1;
              else {
                unknownWickets += 1;
                unknownSet.add(d.bowler);
              }
            }
          }
        }
      }
      return { runs, wkts };
    };

    const t1 = tally(inn1);
    const t2 = tally(inn2);
    sum1 += t1.runs;
    sum2 += t2.runs;
    highest = Math.max(highest, t1.runs, t2.runs);
    lowest = Math.min(lowest, t1.runs, t2.runs);

    const winner = m.info.outcome?.winner ?? null;
    let wonBy: 'bat_first' | 'chasing' | 'tie' = 'tie';
    if (winner === inn1.team) {
      wonBy = 'bat_first';
      batFirstWins += 1;
    } else if (winner === inn2.team) {
      wonBy = 'chasing';
      chasingWins += 1;
    }

    const byRuns = m.info.outcome?.by?.runs;
    const byWkts = m.info.outcome?.by?.wickets;
    const resultText = winner
      ? byRuns
        ? `${winner} won by ${byRuns} runs`
        : byWkts
        ? `${winner} won by ${byWkts} wkts`
        : `${winner} won`
      : m.info.outcome?.result ?? 'Tie';

    summaries.push({
      date: m.info.dates[0] ?? 'Unknown',
      teams: [inn1.team, inn2.team],
      team1Score: `${inn1.team} ${t1.runs}/${t1.wkts}`,
      team2Score: `${inn2.team} ${t2.runs}/${t2.wkts}`,
      innings1Runs: t1.runs,
      innings2Runs: t2.runs,
      winner,
      wonBy,
      resultText,
    });
  }

  const avgFirstInnings = Math.round(sum1 / completed.length);
  const avgSecondInnings = Math.round(sum2 / completed.length);

  return {
    available: true,
    venue: MATCH_VENUE,
    source: 'Cricsheet IPL JSON (last 10 completed matches at venue)',
    matchCount: completed.length,
    avgFirstInnings,
    avgSecondInnings,
    batFirstWins,
    chasingWins,
    highestTotal: highest === -Infinity ? null : highest,
    lowestTotal: lowest === Infinity ? null : lowest,
    paceWickets,
    spinWickets,
    unknownWickets,
    unknownBowlers: Array.from(unknownSet).sort(),
    pitchDescription: derivePitchDescription({
      matchCount: completed.length,
      avgFirstInnings,
      batFirstWins,
      chasingWins,
      paceWickets,
      spinWickets,
    }),
    matches: summaries,
    generatedAt: new Date().toISOString(),
  };
}

export function loadSavedVenueStats(): VenueStatsReport {
  const candidates = [
    path.join(__dirname, '../data/venueStats.json'),
    path.resolve(process.cwd(), 'server/src/data/venueStats.json'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      try {
        return JSON.parse(fs.readFileSync(p, 'utf8')) as VenueStatsReport;
      } catch {
        break;
      }
    }
  }
  return {
    available: false,
    reason: 'Cricsheet IPL data not yet loaded. Run scripts/fetch-cricsheet-venue.ts to populate venueStats.json.',
    venue: MATCH_VENUE,
    source: 'Cricsheet IPL JSON',
    matchCount: 0,
    avgFirstInnings: null,
    avgSecondInnings: null,
    batFirstWins: 0,
    chasingWins: 0,
    highestTotal: null,
    lowestTotal: null,
    paceWickets: 0,
    spinWickets: 0,
    unknownWickets: 0,
    unknownBowlers: [],
    pitchDescription: 'Pitch description unavailable until Cricsheet venue data is loaded.',
    matches: [],
  };
}
