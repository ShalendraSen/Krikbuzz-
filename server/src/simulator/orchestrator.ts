import type { DbDatabase } from '../db/types.js';
import type { WsHub } from '../ws/hub.js';
import type { CommentaryWorker } from '../ai/commentaryWorker.js';
import type { LLMService } from '../llm/index.js';
import type { WebPushService } from '../push/service.js';
import type { MatchConfig, MatchState } from '../engine/types.js';
import {
  applyDelivery,
  createInitialState,
  MAX_WICKETS,
} from '../engine/matchEngine.js';
import { generateRandomDelivery, type RandomFn } from '../engine/deliveryGenerator.js';
import {
  buildIndSlSeriesSchedule,
  buildIplLeagueSchedule,
  COMPETITION_BY_ID,
  COMPETITIONS,
  getTeamById,
} from '../data/competitions.js';
import { getVenueById } from '../data/venues.js';
import {
  computeCompetitionStats,
  computeSeriesSummary,
  computeStandings,
  resolvePlayoffWinner,
  type CompetitionStats,
  type FinishedMatchResultRow,
  type SeriesScoreSummary,
  type StandingsRow,
} from '../services/standings.js';
import { MatchSimulator } from './simulator.js';

export const LIVE_SLOT_IDS = ['demo', 'ipl-2', 'series-1'] as const;
export const HOLD_DURATION_MS = 60_000;
export const INITIAL_IPL_SIM_COUNT = 25;

interface ScheduledFixture {
  competitionId: string;
  fixtureNo: number;
  stage: 'league' | 'qualifier_1' | 'eliminator' | 'qualifier_2' | 'final' | 't20i';
  teamAId: string;
  teamBId: string;
  venueId: string;
}

interface MatchSlotRow {
  id: string;
  competition_id: string | null;
  team_a_id: string | null;
  team_b_id: string | null;
  venue_id: string | null;
  fixture_no: number | null;
  stage: string | null;
  status: string;
  current_cycle: number;
  last_seq: number;
  hold_until: string | null;
}

function buildFastMatchResult(
  compId: string,
  compCycle: number,
  fixture: ScheduledFixture,
  rand: RandomFn,
  standings?: StandingsRow[],
): Omit<FinishedMatchResultRow, 'id' | 'completed_at'> & { match_cycle: number } {
  const teamA = getTeamById(fixture.teamAId);
  const teamB = getTeamById(fixture.teamBId);
  const venue = getVenueById(fixture.venueId);
  const config: MatchConfig = {
    teamA,
    teamB,
    venueId: venue.id,
    venueName: venue.name,
    competitionId: compId,
    stage: fixture.stage,
    fixtureNo: fixture.fixtureNo,
  };

  const matchId = `sim-${compId}-${compCycle}-${fixture.fixtureNo}`;
  let state = createInitialState(matchId, 1, config);
  let seq = 0;
  while (state.status !== 'completed' && seq < 400) {
    seq += 1;
    const delivery = generateRandomDelivery(rand);
    state = applyDelivery(state, delivery, seq).state;
  }

  const inn1 = state.innings1;
  const inn2 = state.innings2;
  const isPlayoff =
    fixture.stage === 'qualifier_1' ||
    fixture.stage === 'eliminator' ||
    fixture.stage === 'qualifier_2' ||
    fixture.stage === 'final';

  let winnerTeamId: string | null = null;
  let winnerName: string | null = null;
  let isTie = false;
  let resultText = state.resultText ?? 'Match completed';

  if (inn1.runs > inn2.runs) {
    winnerTeamId = teamA.id;
    winnerName = teamA.name;
  } else if (inn2.runs > inn1.runs) {
    winnerTeamId = teamB.id;
    winnerName = teamB.name;
  } else if (isPlayoff && standings && standings.length > 0) {
    const resolved = resolvePlayoffWinner({
      teamAId: teamA.id,
      teamBId: teamB.id,
      teamARuns: inn1.runs,
      teamBRuns: inn2.runs,
      standings,
    });
    winnerTeamId = resolved.winnerTeamId;
    winnerName = getTeamById(resolved.winnerTeamId).name;
    isTie = true;
    resultText = `Match tied — ${winnerName} advance on higher league rank`;
  } else {
    isTie = true;
    resultText = 'Match tied';
  }

  return {
    competition_id: compId,
    competition_cycle: compCycle,
    match_id: matchId,
    match_cycle: 1,
    fixture_no: fixture.fixtureNo,
    stage: fixture.stage,
    venue_id: venue.id,
    venue_name: venue.name,
    team_a_id: teamA.id,
    team_a_name: teamA.name,
    team_a_short: teamA.shortName,
    team_b_id: teamB.id,
    team_b_name: teamB.name,
    team_b_short: teamB.shortName,
    innings1_team_id: teamA.id,
    innings1_runs: inn1.runs,
    innings1_wickets: inn1.wickets,
    innings1_legal_balls: inn1.legalBalls,
    innings1_all_out: inn1.wickets >= MAX_WICKETS,
    innings2_team_id: teamB.id,
    innings2_runs: inn2.runs,
    innings2_wickets: inn2.wickets,
    innings2_legal_balls: inn2.legalBalls,
    innings2_all_out: inn2.wickets >= MAX_WICKETS,
    winner_team_id: winnerTeamId,
    winner_name: winnerName,
    is_tie: isTie,
    result_text: resultText,
    scorecard_json: {
      innings1: inn1,
      innings2: inn2,
    },
  };
}

export class MatchOrchestrator {
  private readonly db: DbDatabase;
  private readonly wsHub: WsHub | null;
  private readonly commentaryWorker: CommentaryWorker | null;
  private readonly llm: LLMService;
  private readonly pushService: WebPushService | null;
  private readonly intervalMs: number;
  private readonly rand: RandomFn;
  private readonly holdDurationMs: number;

  private readonly simulators = new Map<string, MatchSimulator>();
  private readonly rosterCache = new Map<string, { rosterNames: string[]; extraAllowedWords: string[] }>();
  private readonly iplLeagueSchedule = buildIplLeagueSchedule();
  private readonly seriesSchedule = buildIndSlSeriesSchedule();
  private holdTimer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(options: {
    db: DbDatabase;
    wsHub: WsHub | null;
    commentaryWorker: CommentaryWorker | null;
    llm: LLMService;
    pushService: WebPushService | null;
    intervalMs: number;
    rand?: RandomFn;
    holdDurationMs?: number;
  }) {
    this.db = options.db;
    this.wsHub = options.wsHub;
    this.commentaryWorker = options.commentaryWorker;
    this.llm = options.llm;
    this.pushService = options.pushService;
    this.intervalMs = options.intervalMs;
    this.rand = options.rand ?? Math.random;
    this.holdDurationMs = options.holdDurationMs ?? HOLD_DURATION_MS;

    for (const slotId of LIVE_SLOT_IDS) {
      this.simulators.set(
        slotId,
        new MatchSimulator({
          db: this.db,
          matchId: slotId,
          intervalMs: this.intervalMs,
          rand: this.rand,
          wsHub: this.wsHub,
          commentaryWorker: this.commentaryWorker,
          llm: this.llm,
          pushService: this.pushService,
          autoRestartOnComplete: false,
          onMatchCompleted: (matchId, state) => this.handleMatchCompleted(matchId, state),
        }),
      );
    }
  }

  public getSimulator(matchId: string): MatchSimulator | null {
    return this.simulators.get(matchId) ?? null;
  }

  public getAllSimulators(): MatchSimulator[] {
    return Array.from(this.simulators.values());
  }

  public getPrimarySimulator(): MatchSimulator {
    return this.simulators.get('demo')!;
  }

  public getRosterInfo(matchId: string): { rosterNames: string[]; extraAllowedWords: string[] } | null {
    return this.rosterCache.get(matchId) ?? null;
  }

  private async refreshRosterCache(): Promise<void> {
    const res = await this.db.query<MatchSlotRow>(
      `SELECT id, team_a_id, team_b_id, venue_id FROM matches WHERE id = ANY($1::text[])`,
      [Array.from(LIVE_SLOT_IDS)],
    );
    for (const row of res.rows) {
      const teamA = getTeamById(row.team_a_id || 'MI');
      const teamB = getTeamById(row.team_b_id || 'RCB');
      const venue = getVenueById(row.venue_id || 'chinnaswamy');
      const extraWords = [
        ...teamA.name.split(/\s+/),
        teamA.shortName,
        ...teamB.name.split(/\s+/),
        teamB.shortName,
        ...venue.name.split(/\s+/),
        ...venue.city.split(/\s+/),
      ];
      this.rosterCache.set(row.id, {
        rosterNames: [...teamA.batters, ...teamB.batters],
        extraAllowedWords: extraWords,
      });
    }
  }

  /**
   * Ensures competitions exist, simulates the first 25 IPL matches on fresh start,
   * and assigns 3 disjoint live fixtures across demo, ipl-2, and series-1.
   */
  public async initialize(options?: { simulateInitialIpl?: boolean }): Promise<void> {
    const shouldSimInitial = options?.simulateInitialIpl ?? true;

    for (const comp of COMPETITIONS) {
      await this.db.query(
        `INSERT INTO competitions (id, name, short_name, kind, season, status, current_cycle)
         VALUES ($1, $2, $3, $4, $5, 'live', 1)
         ON CONFLICT (id) DO NOTHING`,
        [comp.id, comp.name, comp.shortName, comp.kind, comp.season],
      );
    }

    if (shouldSimInitial) {
      const countRes = await this.db.query<{ cnt: string | number }>(
        'SELECT COUNT(*) AS cnt FROM match_results WHERE competition_id = $1',
        ['ipl-2027'],
      );
      if (Number(countRes.rows[0]?.cnt ?? 0) === 0) {
        const initialBatch = this.iplLeagueSchedule.slice(0, INITIAL_IPL_SIM_COUNT);
        for (const f of initialBatch) {
          const result = buildFastMatchResult(
            'ipl-2027',
            1,
            {
              competitionId: 'ipl-2027',
              fixtureNo: f.fixtureNo,
              stage: 'league',
              teamAId: f.teamAId,
              teamBId: f.teamBId,
              venueId: f.venueId,
            },
            this.rand,
          );
          await this.saveMatchResult(result);
        }
      }
    }

    // Ensure the 3 live slots hold valid, disjoint fixtures
    await this.ensureSlotsAssigned();
    await this.refreshRosterCache();
  }

  private async ensureSlotsAssigned(): Promise<void> {
    const iplComp = await this.getCompetitionRow('ipl-2027');
    const seriesComp = await this.getCompetitionRow('ind-sl-2026');
    const iplFinished = await this.getFinishedResults('ipl-2027', Number(iplComp.current_cycle));
    const seriesFinished = await this.getFinishedResults('ind-sl-2026', Number(seriesComp.current_cycle));
    const finishedFixtureKeys = new Set<string>([
      ...iplFinished.map((r) => `ipl-2027:${Number(r.fixture_no)}`),
      ...seriesFinished.map((r) => `ind-sl-2026:${Number(r.fixture_no)}`),
    ]);

    const slotRowsRes = await this.db.query<MatchSlotRow>(
      `SELECT id, competition_id, team_a_id, team_b_id, venue_id, fixture_no, stage, status, current_cycle, last_seq, hold_until
       FROM matches WHERE id = ANY($1::text[])`,
      [Array.from(LIVE_SLOT_IDS)],
    );
    const byId = new Map(slotRowsRes.rows.map((r) => [r.id, r]));

    const isSlotActiveAndPending = (row: MatchSlotRow | undefined): boolean => {
      if (!row || !row.fixture_no || !row.team_a_id || !row.team_b_id || !row.competition_id) {
        return false;
      }
      return !finishedFixtureKeys.has(`${row.competition_id}:${Number(row.fixture_no)}`);
    };

    const activeTeams = new Set<string>();
    const activeFixtureKeys = new Set<string>();

    for (const id of LIVE_SLOT_IDS) {
      const row = byId.get(id);
      if (isSlotActiveAndPending(row) && row?.team_a_id && row.team_b_id && row.competition_id) {
        if (!activeTeams.has(row.team_a_id) && !activeTeams.has(row.team_b_id)) {
          activeTeams.add(row.team_a_id);
          activeTeams.add(row.team_b_id);
          activeFixtureKeys.add(`${row.competition_id}:${Number(row.fixture_no)}`);
        }
      }
    }

    const demoRow = byId.get('demo');
    let demoTeams: [string, string] | null =
      isSlotActiveAndPending(demoRow) && demoRow?.team_a_id && demoRow.team_b_id
        ? [demoRow.team_a_id, demoRow.team_b_id]
        : null;
    if (!demoTeams) {
      const next = await this.pickNextFixture('ipl-2027', iplComp.current_cycle, activeTeams, activeFixtureKeys);
      if (next) {
        await this.assignFixtureToSlot('demo', next, iplComp.current_cycle, demoRow);
        demoTeams = [next.teamAId, next.teamBId];
        activeTeams.add(next.teamAId);
        activeTeams.add(next.teamBId);
        activeFixtureKeys.add(`${next.competitionId}:${next.fixtureNo}`);
      }
    }

    const ipl2Row = byId.get('ipl-2');
    const ipl2OverlapsDemo =
      Boolean(demoTeams && ipl2Row?.team_a_id && ipl2Row.team_b_id) &&
      (demoTeams!.includes(ipl2Row!.team_a_id!) || demoTeams!.includes(ipl2Row!.team_b_id!));
    if (!isSlotActiveAndPending(ipl2Row) || ipl2OverlapsDemo) {
      const next = await this.pickNextFixture('ipl-2027', iplComp.current_cycle, activeTeams, activeFixtureKeys);
      if (next) {
        await this.assignFixtureToSlot('ipl-2', next, iplComp.current_cycle, ipl2Row);
        activeTeams.add(next.teamAId);
        activeTeams.add(next.teamBId);
        activeFixtureKeys.add(`${next.competitionId}:${next.fixtureNo}`);
      }
    }

    const seriesRow = byId.get('series-1');
    if (!isSlotActiveAndPending(seriesRow)) {
      const next = await this.pickNextFixture('ind-sl-2026', seriesComp.current_cycle, activeTeams, activeFixtureKeys);
      if (next) {
        await this.assignFixtureToSlot('series-1', next, seriesComp.current_cycle, seriesRow);
      }
    }
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    for (const sim of this.simulators.values()) {
      sim.start();
    }
    this.holdTimer = setInterval(() => {
      void this.advanceDueHolds().catch(() => undefined);
    }, 5_000);
    this.holdTimer.unref?.();
  }

  public stop(): void {
    this.running = false;
    for (const sim of this.simulators.values()) {
      sim.stop();
    }
    if (this.holdTimer) {
      clearInterval(this.holdTimer);
      this.holdTimer = null;
    }
  }

  private async getCompetitionRow(compId: string): Promise<{
    id: string;
    name: string;
    short_name: string;
    kind: 'ipl' | 'series';
    season: string;
    status: string;
    current_cycle: number;
    winner_team_id: string | null;
    winner_name: string | null;
  }> {
    const res = await this.db.query<{
      id: string;
      name: string;
      short_name: string;
      kind: 'ipl' | 'series';
      season: string;
      status: string;
      current_cycle: number;
      winner_team_id: string | null;
      winner_name: string | null;
    }>('SELECT * FROM competitions WHERE id = $1', [compId]);
    if (res.rows[0]) return res.rows[0];
    const def = COMPETITION_BY_ID.get(compId) ?? COMPETITIONS[0];
    return {
      id: def.id,
      name: def.name,
      short_name: def.shortName,
      kind: def.kind,
      season: def.season,
      status: 'live',
      current_cycle: 1,
      winner_team_id: null,
      winner_name: null,
    };
  }

  private async getFinishedResults(
    compId: string,
    compCycle?: number,
  ): Promise<FinishedMatchResultRow[]> {
    const comp = await this.getCompetitionRow(compId);
    const cycle = compCycle ?? Number(comp.current_cycle);
    const res = await this.db.query<FinishedMatchResultRow>(
      `SELECT competition_id, competition_cycle, match_id, fixture_no, stage, venue_id, venue_name,
              team_a_id, team_a_name, team_a_short, team_b_id, team_b_name, team_b_short,
              innings1_team_id, innings1_runs, innings1_wickets, innings1_legal_balls, innings1_all_out,
              innings2_team_id, innings2_runs, innings2_wickets, innings2_legal_balls, innings2_all_out,
              winner_team_id, winner_name, is_tie, result_text, scorecard_json
       FROM match_results
       WHERE competition_id = $1 AND competition_cycle = $2
       ORDER BY fixture_no ASC`,
      [compId, cycle],
    );
    return res.rows;
  }

  private async saveMatchResult(
    row: Omit<FinishedMatchResultRow, 'id' | 'completed_at'> & { match_cycle: number },
  ): Promise<void> {
    await this.db.query(
      `INSERT INTO match_results (
        competition_id, competition_cycle, match_id, match_cycle, fixture_no, stage,
        venue_id, venue_name,
        team_a_id, team_a_name, team_a_short,
        team_b_id, team_b_name, team_b_short,
        innings1_team_id, innings1_runs, innings1_wickets, innings1_legal_balls, innings1_all_out,
        innings2_team_id, innings2_runs, innings2_wickets, innings2_legal_balls, innings2_all_out,
        winner_team_id, winner_name, is_tie, result_text, scorecard_json
      ) VALUES (
        $1,$2,$3,$4,$5,$6,
        $7,$8,
        $9,$10,$11,
        $12,$13,$14,
        $15,$16,$17,$18,$19,
        $20,$21,$22,$23,$24,
        $25,$26,$27,$28,$29::jsonb
      )
      ON CONFLICT (competition_id, competition_cycle, fixture_no) DO NOTHING`,
      [
        row.competition_id,
        row.competition_cycle,
        row.match_id,
        row.match_cycle,
        row.fixture_no,
        row.stage,
        row.venue_id,
        row.venue_name,
        row.team_a_id,
        row.team_a_name,
        row.team_a_short,
        row.team_b_id,
        row.team_b_name,
        row.team_b_short,
        row.innings1_team_id,
        row.innings1_runs,
        row.innings1_wickets,
        row.innings1_legal_balls,
        row.innings1_all_out,
        row.innings2_team_id,
        row.innings2_runs,
        row.innings2_wickets,
        row.innings2_legal_balls,
        row.innings2_all_out,
        row.winner_team_id,
        row.winner_name,
        row.is_tie,
        row.result_text,
        JSON.stringify(row.scorecard_json),
      ],
    );
  }

  private buildPendingFixtures(
    compId: string,
    finished: FinishedMatchResultRow[],
  ): ScheduledFixture[] {
    const doneSet = new Set(finished.map((r) => Number(r.fixture_no)));

    if (compId === 'ind-sl-2026') {
      return this.seriesSchedule
        .filter((f) => !doneSet.has(f.fixtureNo))
        .map((f) => ({
          competitionId: compId,
          fixtureNo: f.fixtureNo,
          stage: 't20i' as const,
          teamAId: f.teamAId,
          teamBId: f.teamBId,
          venueId: f.venueId,
        }));
    }

    const pending: ScheduledFixture[] = this.iplLeagueSchedule
      .filter((f) => !doneSet.has(f.fixtureNo))
      .map((f) => ({
        competitionId: compId,
        fixtureNo: f.fixtureNo,
        stage: 'league' as const,
        teamAId: f.teamAId,
        teamBId: f.teamBId,
        venueId: f.venueId,
      }));

    if (pending.length === 0) {
      // League complete -> generate IPL playoffs from standings
      const standings = computeStandings(COMPETITIONS[0].teamIds, finished);
      const q1Done = finished.find((r) => r.fixture_no === 46);
      const elDone = finished.find((r) => r.fixture_no === 47);
      const q2Done = finished.find((r) => r.fixture_no === 48);
      const finDone = finished.find((r) => r.fixture_no === 49);

      if (!q1Done) {
        pending.push({
          competitionId: compId,
          fixtureNo: 46,
          stage: 'qualifier_1',
          teamAId: standings[0].teamId,
          teamBId: standings[1].teamId,
          venueId: getTeamById(standings[0].teamId).homeVenueId ?? 'wankhede',
        });
      }
      if (!elDone) {
        pending.push({
          competitionId: compId,
          fixtureNo: 47,
          stage: 'eliminator',
          teamAId: standings[2].teamId,
          teamBId: standings[3].teamId,
          venueId: getTeamById(standings[2].teamId).homeVenueId ?? 'chinnaswamy',
        });
      }
      if (q1Done && elDone && !q2Done) {
        const q1Winner = q1Done.winner_team_id ?? standings[0].teamId;
        const q1Loser = q1Done.team_a_id === q1Winner ? q1Done.team_b_id : q1Done.team_a_id;
        const elWinner = elDone.winner_team_id ?? standings[2].teamId;
        pending.push({
          competitionId: compId,
          fixtureNo: 48,
          stage: 'qualifier_2',
          teamAId: q1Loser,
          teamBId: elWinner,
          venueId: 'ahmedabad',
        });
      }
      if (q1Done && q2Done && !finDone) {
        const q1Winner = q1Done.winner_team_id ?? standings[0].teamId;
        const q2Winner = q2Done.winner_team_id ?? q2Done.team_a_id;
        pending.push({
          competitionId: compId,
          fixtureNo: 49,
          stage: 'final',
          teamAId: q1Winner,
          teamBId: q2Winner,
          venueId: 'ahmedabad',
        });
      }
    }

    return pending;
  }

  private async pickNextFixture(
    compId: string,
    compCycle: number,
    activeTeams: Set<string>,
    activeFixtureKeys: Set<string>,
  ): Promise<ScheduledFixture | null> {
    const finished = await this.getFinishedResults(compId, compCycle);
    const pending = this.buildPendingFixtures(compId, finished);
    for (const f of pending) {
      if (activeFixtureKeys.has(`${compId}:${f.fixtureNo}`)) continue;
      if (activeTeams.has(f.teamAId) || activeTeams.has(f.teamBId)) continue;
      return f;
    }
    return null;
  }

  private async assignFixtureToSlot(
    slotId: string,
    fixture: ScheduledFixture,
    _compCycle: number,
    existingRow?: MatchSlotRow,
  ): Promise<void> {
    const teamA = getTeamById(fixture.teamAId);
    const teamB = getTeamById(fixture.teamBId);
    const title = `${teamA.name} vs ${teamB.name}`;

    if (!existingRow) {
      await this.db.query(
        `INSERT INTO matches (
          id, title, team_a, team_b, status, current_cycle, current_innings,
          next_open_cycle, next_open_innings, next_open_over, last_seq,
          competition_id, team_a_id, team_b_id, team_a_short, team_b_short,
          venue_id, fixture_no, stage, hold_until
        ) VALUES (
          $1, $2, $3, $4, 'live', 1, 1,
          1, 1, 1, 0,
          $5, $6, $7, $8, $9,
          $10, $11, $12, NULL
        )`,
        [
          slotId,
          title,
          teamA.name,
          teamB.name,
          fixture.competitionId,
          teamA.id,
          teamB.id,
          teamA.shortName,
          teamB.shortName,
          fixture.venueId,
          fixture.fixtureNo,
          fixture.stage,
        ],
      );
      return;
    }

    // Invariant 2: NEVER reset last_seq! Increment cycle when advancing to a new fixture.
    const nextCycle = Number(existingRow.last_seq) > 0 ? Number(existingRow.current_cycle) + 1 : Number(existingRow.current_cycle);
    await this.db.query(
      `UPDATE matches
       SET title = $2,
           team_a = $3,
           team_b = $4,
           status = 'live',
           current_cycle = $5,
           current_innings = 1,
           next_open_cycle = $5,
           next_open_innings = 1,
           next_open_over = 1,
           competition_id = $6,
           team_a_id = $7,
           team_b_id = $8,
           team_a_short = $9,
           team_b_short = $10,
           venue_id = $11,
           fixture_no = $12,
           stage = $13,
           hold_until = NULL,
           updated_at = NOW()
       WHERE id = $1`,
      [
        slotId,
        title,
        teamA.name,
        teamB.name,
        nextCycle,
        fixture.competitionId,
        teamA.id,
        teamB.id,
        teamA.shortName,
        teamB.shortName,
        fixture.venueId,
        fixture.fixtureNo,
        fixture.stage,
      ],
    );
  }

  private async handleMatchCompleted(matchId: string, state: MatchState): Promise<void> {
    const res = await this.db.query<MatchSlotRow>(
      `SELECT id, competition_id, team_a_id, team_b_id, venue_id, fixture_no, stage, status, current_cycle, last_seq, hold_until
       FROM matches WHERE id = $1`,
      [matchId],
    );
    const row = res.rows[0];
    if (!row || !row.competition_id || !row.fixture_no) return;

    const comp = await this.getCompetitionRow(row.competition_id);
    const teamA = getTeamById(row.team_a_id || 'MI');
    const teamB = getTeamById(row.team_b_id || 'RCB');
    const venue = getVenueById(row.venue_id || 'chinnaswamy');
    const stage = row.stage ?? 'league';

    const isPlayoff =
      stage === 'qualifier_1' ||
      stage === 'eliminator' ||
      stage === 'qualifier_2' ||
      stage === 'final';

    let winnerTeamId: string | null = null;
    let winnerName: string | null = null;
    let isTie = false;
    let resultText = state.resultText ?? 'Match completed';

    if (state.innings1.runs > state.innings2.runs) {
      winnerTeamId = teamA.id;
      winnerName = teamA.name;
    } else if (state.innings2.runs > state.innings1.runs) {
      winnerTeamId = teamB.id;
      winnerName = teamB.name;
    } else if (isPlayoff && comp.kind === 'ipl') {
      const finished = await this.getFinishedResults(comp.id, comp.current_cycle);
      const standings = computeStandings(COMPETITIONS[0].teamIds, finished);
      const resolved = resolvePlayoffWinner({
        teamAId: teamA.id,
        teamBId: teamB.id,
        teamARuns: state.innings1.runs,
        teamBRuns: state.innings2.runs,
        standings,
      });
      winnerTeamId = resolved.winnerTeamId;
      winnerName = getTeamById(resolved.winnerTeamId).name;
      isTie = true;
      resultText = `Match tied — ${winnerName} advance on higher league rank`;
    } else {
      isTie = true;
      resultText = 'Match tied';
    }

    await this.saveMatchResult({
      competition_id: comp.id,
      competition_cycle: Number(comp.current_cycle),
      match_id: matchId,
      match_cycle: Number(row.current_cycle),
      fixture_no: Number(row.fixture_no),
      stage,
      venue_id: venue.id,
      venue_name: venue.name,
      team_a_id: teamA.id,
      team_a_name: teamA.name,
      team_a_short: teamA.shortName,
      team_b_id: teamB.id,
      team_b_name: teamB.name,
      team_b_short: teamB.shortName,
      innings1_team_id: teamA.id,
      innings1_runs: state.innings1.runs,
      innings1_wickets: state.innings1.wickets,
      innings1_legal_balls: state.innings1.legalBalls,
      innings1_all_out: state.innings1.wickets >= MAX_WICKETS,
      innings2_team_id: teamB.id,
      innings2_runs: state.innings2.runs,
      innings2_wickets: state.innings2.wickets,
      innings2_legal_balls: state.innings2.legalBalls,
      innings2_all_out: state.innings2.wickets >= MAX_WICKETS,
      winner_team_id: winnerTeamId,
      winner_name: winnerName,
      is_tie: isTie,
      result_text: resultText,
      scorecard_json: {
        innings1: state.innings1,
        innings2: state.innings2,
      },
    });

    // Check if the competition just finished (IPL Final or 3rd T20I)
    if (
      (comp.id === 'ipl-2027' && Number(row.fixture_no) === 49) ||
      (comp.id === 'ind-sl-2026' && Number(row.fixture_no) === 3)
    ) {
      let championId = winnerTeamId;
      let championName = winnerName;
      if (comp.id === 'ind-sl-2026') {
        const allRes = await this.getFinishedResults(comp.id, comp.current_cycle);
        const s = computeSeriesSummary('IND', 'SL', allRes);
        if (s.teamAWins > s.teamBWins) {
          championId = s.teamAId;
          championName = s.teamAName;
        } else if (s.teamBWins > s.teamAWins) {
          championId = s.teamBId;
          championName = s.teamBName;
        }
      }
      await this.db.query(
        `UPDATE competitions SET status = 'completed', winner_team_id = $2, winner_name = $3, updated_at = NOW() WHERE id = $1`,
        [comp.id, championId, championName],
      );
    }

    // Hold result on screen for 60 seconds before advancing to the next match
    const holdUntil = new Date(Date.now() + this.holdDurationMs).toISOString();
    await this.db.query('UPDATE matches SET hold_until = $2, updated_at = NOW() WHERE id = $1', [
      matchId,
      holdUntil,
    ]);
    this.simulators.get(matchId)?.stop();
  }

  public async advanceDueHolds(force = false): Promise<number> {
    const res = await this.db.query<MatchSlotRow>(
      `SELECT id, competition_id, team_a_id, team_b_id, venue_id, fixture_no, stage, status, current_cycle, last_seq, hold_until
       FROM matches WHERE id = ANY($1::text[])`,
      [Array.from(LIVE_SLOT_IDS)],
    );
    const now = Date.now();
    let advanced = 0;

    const activeTeams = new Set<string>();
    const activeFixtures = new Set<string>();
    for (const r of res.rows) {
      const holdMs = r.hold_until ? new Date(r.hold_until).getTime() : 0;
      const due = r.status === 'completed' && (force || (holdMs > 0 && holdMs <= now));
      if (!due && r.team_a_id && r.team_b_id && r.competition_id && r.fixture_no) {
        activeTeams.add(r.team_a_id);
        activeTeams.add(r.team_b_id);
        activeFixtures.add(`${r.competition_id}:${r.fixture_no}`);
      }
    }

    for (const r of res.rows) {
      const holdMs = r.hold_until ? new Date(r.hold_until).getTime() : 0;
      const due = r.status === 'completed' && (force || (holdMs > 0 && holdMs <= now));
      if (!due || !r.competition_id) continue;

      const comp = await this.getCompetitionRow(r.competition_id);
      let cycle = Number(comp.current_cycle);

      // Restart competition if it completed
      if (comp.status === 'completed') {
        cycle += 1;
        await this.db.query(
          `UPDATE competitions SET status = 'live', current_cycle = $2, winner_team_id = NULL, winner_name = NULL, updated_at = NOW() WHERE id = $1`,
          [comp.id, cycle],
        );
      }

      const next = await this.pickNextFixture(comp.id, cycle, activeTeams, activeFixtures);
      if (!next) continue;

      await this.assignFixtureToSlot(r.id, next, cycle, r);
      activeTeams.add(next.teamAId);
      activeTeams.add(next.teamBId);
      activeFixtures.add(`${comp.id}:${next.fixtureNo}`);
      advanced += 1;

      if (this.running) {
        this.simulators.get(r.id)?.start();
      }
    }

    if (advanced > 0) {
      await this.refreshRosterCache();
    }
    return advanced;
  }

  public async getCompetitionsSummary() {
    const compRows = await this.db.query<{
      id: string;
      name: string;
      short_name: string;
      kind: 'ipl' | 'series';
      season: string;
      status: string;
      current_cycle: number;
      winner_team_id: string | null;
      winner_name: string | null;
    }>('SELECT * FROM competitions ORDER BY id ASC');

    const summaries = [];
    for (const row of compRows.rows) {
      const def = COMPETITION_BY_ID.get(row.id);
      const finished = await this.getFinishedResults(row.id, Number(row.current_cycle));
      summaries.push({
        id: row.id,
        name: row.name,
        shortName: row.short_name,
        kind: row.kind,
        season: row.season,
        status: row.status,
        cycle: Number(row.current_cycle),
        winnerTeamId: row.winner_team_id,
        winnerName: row.winner_name,
        completedCount: finished.length,
        totalMatchesLabel: def?.totalMatchesLabel ?? '',
        seriesSummary:
          row.kind === 'series' ? computeSeriesSummary('IND', 'SL', finished) : null,
      });
    }
    return summaries;
  }

  public async getCompetitionFixtures(compId: string) {
    const comp = await this.getCompetitionRow(compId);
    const finished = await this.getFinishedResults(compId, Number(comp.current_cycle));

    const liveRes = await this.db.query<MatchSlotRow>(
      `SELECT id, competition_id, team_a_id, team_b_id, venue_id, fixture_no, stage, status, current_cycle, last_seq, hold_until
       FROM matches WHERE competition_id = $1`,
      [compId],
    );
    const liveByFixture = new Map<number, MatchSlotRow>();
    for (const r of liveRes.rows) {
      if (r.fixture_no) liveByFixture.set(Number(r.fixture_no), r);
    }

    const pending = this.buildPendingFixtures(compId, finished);

    const results = finished.map((r) => ({
      fixtureNo: Number(r.fixture_no),
      stage: r.stage,
      status: 'completed' as const,
      matchId: r.match_id,
      venueId: r.venue_id,
      venueName: r.venue_name,
      teamA: {
        id: r.team_a_id,
        name: r.team_a_name,
        shortName: r.team_a_short,
        flagCode: getTeamById(r.team_a_id).flagCode ?? null,
        primaryColor: getTeamById(r.team_a_id).primaryColor,
        runs: Number(r.innings1_runs),
        wickets: Number(r.innings1_wickets),
        overs: `${Math.floor(Number(r.innings1_legal_balls) / 6)}.${Number(r.innings1_legal_balls) % 6}`,
      },
      teamB: {
        id: r.team_b_id,
        name: r.team_b_name,
        shortName: r.team_b_short,
        flagCode: getTeamById(r.team_b_id).flagCode ?? null,
        primaryColor: getTeamById(r.team_b_id).primaryColor,
        runs: Number(r.innings2_runs),
        wickets: Number(r.innings2_wickets),
        overs: `${Math.floor(Number(r.innings2_legal_balls) / 6)}.${Number(r.innings2_legal_balls) % 6}`,
      },
      winnerTeamId: r.winner_team_id,
      winnerName: r.winner_name,
      isTie: r.is_tie,
      resultText: r.result_text,
    }));

    const live = [];
    const upcoming = [];
    for (const f of pending) {
      const teamA = getTeamById(f.teamAId);
      const teamB = getTeamById(f.teamBId);
      const venue = getVenueById(f.venueId);
      const slot = liveByFixture.get(f.fixtureNo);
      if (slot) {
        const sim = this.simulators.get(slot.id);
        const loaded = sim ? await sim.loadCurrentState(slot.id) : null;
        live.push({
          fixtureNo: f.fixtureNo,
          stage: f.stage,
          status: 'live' as const,
          matchId: slot.id,
          venueId: venue.id,
          venueName: venue.name,
          teamA: {
            id: teamA.id,
            name: teamA.name,
            shortName: teamA.shortName,
            flagCode: teamA.flagCode ?? null,
            primaryColor: teamA.primaryColor,
            runs: loaded?.state.innings1.runs ?? 0,
            wickets: loaded?.state.innings1.wickets ?? 0,
            overs: loaded?.state.innings1.overs ?? '0.0',
          },
          teamB: {
            id: teamB.id,
            name: teamB.name,
            shortName: teamB.shortName,
            flagCode: teamB.flagCode ?? null,
            primaryColor: teamB.primaryColor,
            runs: loaded?.state.innings2.runs ?? 0,
            wickets: loaded?.state.innings2.wickets ?? 0,
            overs: loaded?.state.innings2.overs ?? '0.0',
          },
          resultText: loaded?.state.resultText ?? null,
        });
      } else {
        upcoming.push({
          fixtureNo: f.fixtureNo,
          stage: f.stage,
          status: 'upcoming' as const,
          matchId: null,
          venueId: venue.id,
          venueName: venue.name,
          teamA: {
            id: teamA.id,
            name: teamA.name,
            shortName: teamA.shortName,
            flagCode: teamA.flagCode ?? null,
            primaryColor: teamA.primaryColor,
          },
          teamB: {
            id: teamB.id,
            name: teamB.name,
            shortName: teamB.shortName,
            flagCode: teamB.flagCode ?? null,
            primaryColor: teamB.primaryColor,
          },
        });
      }
    }

    return { competitionId: compId, cycle: Number(comp.current_cycle), live, upcoming, results };
  }

  public async getCompetitionStandings(
    compId: string,
  ): Promise<{ standings: StandingsRow[]; seriesSummary: SeriesScoreSummary | null; winnerName: string | null }> {
    const comp = await this.getCompetitionRow(compId);
    const finished = await this.getFinishedResults(compId, Number(comp.current_cycle));
    if (comp.kind === 'series') {
      return {
        standings: [],
        seriesSummary: computeSeriesSummary('IND', 'SL', finished),
        winnerName: comp.winner_name,
      };
    }
    const def = COMPETITION_BY_ID.get(compId) ?? COMPETITIONS[0];
    return {
      standings: computeStandings(def.teamIds, finished),
      seriesSummary: null,
      winnerName: comp.winner_name,
    };
  }

  public async getCompetitionStats(compId: string): Promise<CompetitionStats> {
    const comp = await this.getCompetitionRow(compId);
    const finished = await this.getFinishedResults(compId, Number(comp.current_cycle));

    const liveRes = await this.db.query<MatchSlotRow>(
      `SELECT id, team_a_id, team_b_id, status FROM matches WHERE competition_id = $1 AND status != 'completed'`,
      [compId],
    );
    const liveStates = [];
    for (const r of liveRes.rows) {
      const sim = this.simulators.get(r.id);
      if (!sim) continue;
      const loaded = await sim.loadCurrentState(r.id);
      liveStates.push({
        teamAId: r.team_a_id || 'MI',
        teamBId: r.team_b_id || 'RCB',
        state: loaded.state,
      });
    }

    return computeCompetitionStats(compId, finished, liveStates);
  }
}
