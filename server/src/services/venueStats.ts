import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lookupBowlerType } from '../data/bowlerTypes.js';
import { getVenueById, matchesVenueAliases, VENUES, type VenueDefinition } from '../data/venues.js';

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
  matches: VenueMatchSummary[];
  generatedAt?: string;
}

export interface AllVenuesStatsFile {
  generatedAt: string;
  sources: string[];
  venues: Record<string, VenueStatsReport>;
}

export function isChinnaswamyVenue(venue: string | undefined): boolean {
  const chinnaswamy = getVenueById('chinnaswamy');
  return matchesVenueAliases(venue, chinnaswamy);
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
    parts.push('High-scoring batting deck with good carry.');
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

export function computeVenueStatsForDefinition(
  matches: CricsheetMatch[],
  venueDef: VenueDefinition,
  maxMatches = 10,
): VenueStatsReport {
  const sourceLabel =
    venueDef.dataset === 't20i'
      ? "Cricsheet Men's T20I JSON"
      : 'Cricsheet IPL JSON';

  const completed = matches
    .filter((m) => matchesVenueAliases(m.info.venue, venueDef))
    .filter(
      (m) =>
        m.info.outcome &&
        m.info.outcome.result !== 'no result' &&
        m.info.outcome.result !== 'abandoned',
    )
    .filter((m) => (m.innings?.length ?? 0) >= 2)
    .sort((a, b) => (b.info.dates[0] ?? '').localeCompare(a.info.dates[0] ?? ''))
    .slice(0, maxMatches);

  if (completed.length === 0) {
    return {
      available: false,
      reason: `No completed matches found for ${venueDef.name} in ${sourceLabel}.`,
      venueId: venueDef.id,
      venue: venueDef.name,
      source: sourceLabel,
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
    venueId: venueDef.id,
    venue: venueDef.name,
    source: `${sourceLabel} (last ${completed.length} completed matches)`,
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

export function computeVenueStatsFromCricsheet(
  matches: CricsheetMatch[],
  maxMatches = 10,
): VenueStatsReport {
  return computeVenueStatsForDefinition(matches, getVenueById('chinnaswamy'), maxMatches);
}

let cachedVenueFile: AllVenuesStatsFile | null | undefined = undefined;

export function clearVenueStatsCache(): void {
  cachedVenueFile = undefined;
}

export function loadSavedVenueStats(venueId = 'chinnaswamy'): VenueStatsReport {
  const venueDef = getVenueById(venueId);

  if (cachedVenueFile === undefined) {
    const candidates = [
      path.join(__dirname, '../data/venueStats.json'),
      path.resolve(process.cwd(), 'server/src/data/venueStats.json'),
      path.resolve(process.cwd(), 'server/dist/data/venueStats.json'),
    ];
    cachedVenueFile = null;
    for (const p of candidates) {
      if (fs.existsSync(p)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
          if (parsed && parsed.venues && typeof parsed.venues === 'object') {
            cachedVenueFile = parsed as AllVenuesStatsFile;
          } else if (parsed && typeof parsed.matchCount === 'number') {
            // Backwards compatible single-venue shape
            cachedVenueFile = {
              generatedAt: parsed.generatedAt ?? new Date().toISOString(),
              sources: [parsed.source ?? 'Cricsheet IPL JSON'],
              venues: { chinnaswamy: parsed as VenueStatsReport },
            };
          }
          break;
        } catch {
          // continue
        }
      }
    }
  }

  if (cachedVenueFile?.venues[venueDef.id]) {
    return cachedVenueFile.venues[venueDef.id];
  }

  return {
    available: false,
    reason: `Cricsheet data not loaded for ${venueDef.name}. Run scripts/fetch-cricsheet-venue.ts.`,
    venueId: venueDef.id,
    venue: venueDef.name,
    source: venueDef.dataset === 't20i' ? "Cricsheet Men's T20I JSON" : 'Cricsheet IPL JSON',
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

export { VENUES };
