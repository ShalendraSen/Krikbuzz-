import type { InningsState, MatchState } from '../engine/types.js';
import { getTeamById, playerKey } from '../data/competitions.js';

export interface FinishedMatchResultRow {
  competition_id: string;
  competition_cycle: number;
  match_id: string;
  fixture_no: number;
  stage: string;
  venue_id: string;
  venue_name: string;
  team_a_id: string;
  team_a_name: string;
  team_a_short: string;
  team_b_id: string;
  team_b_name: string;
  team_b_short: string;
  innings1_team_id: string;
  innings1_runs: number;
  innings1_wickets: number;
  innings1_legal_balls: number;
  innings1_all_out: boolean;
  innings2_team_id: string;
  innings2_runs: number;
  innings2_wickets: number;
  innings2_legal_balls: number;
  innings2_all_out: boolean;
  winner_team_id: string | null;
  winner_name: string | null;
  is_tie: boolean;
  result_text: string;
  scorecard_json: {
    innings1: InningsState;
    innings2: InningsState;
  };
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
  runsFor: number;
  oversFor: number;
  runsAgainst: number;
  oversAgainst: number;
  last5: Array<'W' | 'L' | 'T'>;
  qualified: boolean;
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

export interface BattingLeader {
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
}

export interface HighScoreEntry {
  rank: number;
  teamId: string;
  teamShort: string;
  playerName: string;
  runs: number;
  balls: number;
  notOut: boolean;
  display: string; // e.g. "87*" or "64"
}

export interface BowlingLeader {
  rank: number;
  teamId: string;
  teamShort: string;
  playerName: string;
  wickets: number;
  runsConceded: number;
  legalBalls: number;
  overs: string;
  economy: number;
}

export interface BestBowlingSpell {
  rank: number;
  teamId: string;
  teamShort: string;
  playerName: string;
  wickets: number;
  runsConceded: number;
  overs: string;
  display: string; // e.g. "4/22"
}

export interface CompetitionStats {
  competitionId: string;
  mostRuns: BattingLeader[];
  mostWickets: BowlingLeader[];
  highestScores: HighScoreEntry[];
  bestSpells: BestBowlingSpell[];
}

export function effectiveOversForNrr(legalBalls: number, allOut: boolean): number {
  if (allOut) return 20;
  return legalBalls / 6;
}

export function calculateNrr(
  runsFor: number,
  oversFor: number,
  runsAgainst: number,
  oversAgainst: number,
): number {
  if (oversFor <= 0 || oversAgainst <= 0) return 0;
  const nrr = runsFor / oversFor - runsAgainst / oversAgainst;
  return Math.round(nrr * 1000) / 1000;
}

export function computeStandings(
  teamIds: string[],
  results: FinishedMatchResultRow[],
): StandingsRow[] {
  const map = new Map<string, StandingsRow>();
  for (const id of teamIds) {
    const def = getTeamById(id);
    map.set(id, {
      rank: 0,
      teamId: id,
      teamName: def.name,
      shortName: def.shortName,
      primaryColor: def.primaryColor,
      played: 0,
      won: 0,
      lost: 0,
      tied: 0,
      points: 0,
      nrr: 0,
      runsFor: 0,
      oversFor: 0,
      runsAgainst: 0,
      oversAgainst: 0,
      last5: [],
      qualified: false,
    });
  }

  // Only league-stage matches count toward the points table
  const league = [...results]
    .filter((r) => r.stage === 'league')
    .sort((a, b) => a.fixture_no - b.fixture_no);

  for (const r of league) {
    const row1 = map.get(r.innings1_team_id);
    const row2 = map.get(r.innings2_team_id);
    const o1 = effectiveOversForNrr(r.innings1_legal_balls, r.innings1_all_out);
    const o2 = effectiveOversForNrr(r.innings2_legal_balls, r.innings2_all_out);

    if (row1 && row2) {
      row1.played += 1;
      row2.played += 1;

      row1.runsFor += r.innings1_runs;
      row1.oversFor += o1;
      row1.runsAgainst += r.innings2_runs;
      row1.oversAgainst += o2;

      row2.runsFor += r.innings2_runs;
      row2.oversFor += o2;
      row2.runsAgainst += r.innings1_runs;
      row2.oversAgainst += o1;

      if (r.is_tie || !r.winner_team_id) {
        row1.tied += 1;
        row2.tied += 1;
        row1.points += 1;
        row2.points += 1;
        row1.last5.push('T');
        row2.last5.push('T');
      } else if (r.winner_team_id === row1.teamId) {
        row1.won += 1;
        row1.points += 2;
        row2.lost += 1;
        row1.last5.push('W');
        row2.last5.push('L');
      } else {
        row2.won += 1;
        row2.points += 2;
        row1.lost += 1;
        row2.last5.push('W');
        row1.last5.push('L');
      }
    }
  }

  const rows = Array.from(map.values()).map((row) => ({
    ...row,
    oversFor: Math.round(row.oversFor * 1000) / 1000,
    oversAgainst: Math.round(row.oversAgainst * 1000) / 1000,
    nrr: calculateNrr(row.runsFor, row.oversFor, row.runsAgainst, row.oversAgainst),
    last5: row.last5.slice(-5),
  }));

  rows.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.nrr !== a.nrr) return b.nrr - a.nrr;
    if (b.won !== a.won) return b.won - a.won;
    return a.shortName.localeCompare(b.shortName);
  });

  rows.forEach((row, idx) => {
    row.rank = idx + 1;
    row.qualified = idx < 4;
  });

  return rows;
}

export function resolvePlayoffWinner(params: {
  teamAId: string;
  teamBId: string;
  teamARuns: number;
  teamBRuns: number;
  standings: StandingsRow[];
}): { winnerTeamId: string; tiedResolvedByRank: boolean } {
  if (params.teamARuns > params.teamBRuns) {
    return { winnerTeamId: params.teamAId, tiedResolvedByRank: false };
  }
  if (params.teamBRuns > params.teamARuns) {
    return { winnerTeamId: params.teamBId, tiedResolvedByRank: false };
  }
  // Tied playoff goes to higher-ranked team in league table
  const rankA = params.standings.find((s) => s.teamId === params.teamAId)?.rank ?? 99;
  const rankB = params.standings.find((s) => s.teamId === params.teamBId)?.rank ?? 99;
  return {
    winnerTeamId: rankA <= rankB ? params.teamAId : params.teamBId,
    tiedResolvedByRank: true,
  };
}

export function computeSeriesSummary(
  teamAId: string,
  teamBId: string,
  results: FinishedMatchResultRow[],
): SeriesScoreSummary {
  const defA = getTeamById(teamAId);
  const defB = getTeamById(teamBId);
  let winsA = 0;
  let winsB = 0;
  let ties = 0;

  for (const r of results) {
    if (r.is_tie || !r.winner_team_id) ties += 1;
    else if (r.winner_team_id === teamAId) winsA += 1;
    else if (r.winner_team_id === teamBId) winsB += 1;
  }

  let summaryText = `${defA.name} vs ${defB.name} — Series yet to start`;
  if (results.length > 0) {
    if (winsA === winsB) {
      summaryText = `Series tied ${winsA}-${winsB}`;
    } else if (winsA > winsB) {
      summaryText = `${defA.name} ${results.length >= 3 ? 'won' : 'lead'} ${winsA}-${winsB}`;
    } else {
      summaryText = `${defB.name} ${results.length >= 3 ? 'won' : 'lead'} ${winsB}-${winsA}`;
    }
  }

  return {
    kind: 'series',
    teamAId,
    teamAName: defA.name,
    teamAShort: defA.shortName,
    teamAWins: winsA,
    teamBId,
    teamBName: defB.name,
    teamBShort: defB.shortName,
    teamBWins: winsB,
    ties,
    played: results.length,
    summaryText,
  };
}

function formatOvers(legalBalls: number): string {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

export function computeCompetitionStats(
  competitionId: string,
  finished: FinishedMatchResultRow[],
  liveStates: Array<{ teamAId: string; teamBId: string; state: MatchState }>,
): CompetitionStats {
  const battingMap = new Map<
    string,
    { teamId: string; teamShort: string; playerName: string; runs: number; balls: number; innings: number; fours: number; sixes: number }
  >();
  const bowlingMap = new Map<
    string,
    { teamId: string; teamShort: string; playerName: string; wickets: number; runsConceded: number; legalBalls: number }
  >();
  const highScores: HighScoreEntry[] = [];
  const spells: BestBowlingSpell[] = [];

  const ingestInnings = (teamId: string, bowlTeamId: string, inn: InningsState) => {
    const batShort = getTeamById(teamId).shortName;
    const bowlShort = getTeamById(bowlTeamId).shortName;

    for (const b of inn.batters) {
      if (b.balls === 0 && b.runs === 0 && !b.out) continue;
      // Key strictly by teamId + playerName (e.g. MI::Tilak Varma vs IND::Tilak Varma)
      const key = playerKey(teamId, b.name);
      const curr = battingMap.get(key) ?? {
        teamId,
        teamShort: batShort,
        playerName: b.name,
        runs: 0,
        balls: 0,
        innings: 0,
        fours: 0,
        sixes: 0,
      };
      curr.runs += b.runs;
      curr.balls += b.balls;
      curr.innings += 1;
      curr.fours += b.fours;
      curr.sixes += b.sixes;
      battingMap.set(key, curr);

      highScores.push({
        rank: 0,
        teamId,
        teamShort: batShort,
        playerName: b.name,
        runs: b.runs,
        balls: b.balls,
        notOut: !b.out,
        display: `${b.runs}${!b.out ? '*' : ''}`,
      });
    }

    for (const bw of inn.bowlers) {
      if (bw.legalBalls === 0 && bw.wickets === 0 && bw.runsConceded === 0) continue;
      const key = playerKey(bowlTeamId, bw.name);
      const curr = bowlingMap.get(key) ?? {
        teamId: bowlTeamId,
        teamShort: bowlShort,
        playerName: bw.name,
        wickets: 0,
        runsConceded: 0,
        legalBalls: 0,
      };
      curr.wickets += bw.wickets;
      curr.runsConceded += bw.runsConceded;
      curr.legalBalls += bw.legalBalls;
      bowlingMap.set(key, curr);

      spells.push({
        rank: 0,
        teamId: bowlTeamId,
        teamShort: bowlShort,
        playerName: bw.name,
        wickets: bw.wickets,
        runsConceded: bw.runsConceded,
        overs: bw.overs,
        display: `${bw.wickets}/${bw.runsConceded}`,
      });
    }
  };

  for (const r of finished) {
    if (r.scorecard_json?.innings1) {
      ingestInnings(r.innings1_team_id, r.innings2_team_id, r.scorecard_json.innings1);
    }
    if (r.scorecard_json?.innings2 && (r.innings2_legal_balls > 0 || r.innings2_runs > 0)) {
      ingestInnings(r.innings2_team_id, r.innings1_team_id, r.scorecard_json.innings2);
    }
  }

  for (const live of liveStates) {
    ingestInnings(live.teamAId, live.teamBId, live.state.innings1);
    if (live.state.innings2.legalBalls > 0 || live.state.innings2.runs > 0) {
      ingestInnings(live.teamBId, live.teamAId, live.state.innings2);
    }
  }

  const mostRuns = Array.from(battingMap.values())
    .sort((a, b) => b.runs - a.runs || a.balls - b.balls || a.playerName.localeCompare(b.playerName))
    .slice(0, 10)
    .map((x, i) => ({
      rank: i + 1,
      ...x,
      strikeRate: x.balls > 0 ? Math.round((x.runs / x.balls) * 10000) / 100 : 0,
    }));

  const mostWickets = Array.from(bowlingMap.values())
    .sort(
      (a, b) =>
        b.wickets - a.wickets ||
        a.runsConceded - b.runsConceded ||
        a.playerName.localeCompare(b.playerName),
    )
    .slice(0, 10)
    .map((x, i) => ({
      rank: i + 1,
      ...x,
      overs: formatOvers(x.legalBalls),
      economy: x.legalBalls > 0 ? Math.round((x.runsConceded / x.legalBalls) * 600) / 100 : 0,
    }));

  const topHighScores = highScores
    .sort(
      (a, b) =>
        b.runs - a.runs ||
        Number(b.notOut) - Number(a.notOut) ||
        a.balls - b.balls ||
        a.playerName.localeCompare(b.playerName),
    )
    .slice(0, 10)
    .map((x, i) => ({ ...x, rank: i + 1 }));

  const topSpells = spells
    .sort(
      (a, b) =>
        b.wickets - a.wickets ||
        a.runsConceded - b.runsConceded ||
        a.playerName.localeCompare(b.playerName),
    )
    .slice(0, 10)
    .map((x, i) => ({ ...x, rank: i + 1 }));

  return {
    competitionId,
    mostRuns,
    mostWickets,
    highestScores: topHighScores,
    bestSpells: topSpells,
  };
}
