import { describe, it, expect } from 'vitest';
import http from 'node:http';
import {
  calculateNrr,
  computeCompetitionStats,
  computeSeriesSummary,
  computeStandings,
  effectiveOversForNrr,
  resolvePlayoffWinner,
  type FinishedMatchResultRow,
} from '../server/src/services/standings.js';
import { createInitialState } from '../server/src/engine/matchEngine.js';
import { getTeamById, buildIplLeagueSchedule } from '../server/src/data/competitions.js';
import { createDatabase, runMigrations, seedDatabase } from '../server/src/db/index.js';
import { loadConfig } from '../server/src/config.js';
import { createLLMService } from '../server/src/llm/index.js';
import { MemoryRateLimiter } from '../server/src/auth/rateLimit.js';
import { WebPushService } from '../server/src/push/service.js';
import { WsHub } from '../server/src/ws/hub.js';
import { CommentaryWorker } from '../server/src/ai/commentaryWorker.js';
import { MatchOrchestrator, LIVE_SLOT_IDS } from '../server/src/simulator/orchestrator.js';
import { createApp } from '../server/src/app.js';
import { loadSavedVenueStats } from '../server/src/services/venueStats.js';

function makeResult(overrides: Partial<FinishedMatchResultRow>): FinishedMatchResultRow {
  const inn1 = createInitialState('m', 1).innings1;
  const inn2 = createInitialState('m', 1).innings2;
  return {
    competition_id: 'ipl-2027',
    competition_cycle: 1,
    match_id: 'm1',
    fixture_no: 1,
    stage: 'league',
    venue_id: 'wankhede',
    venue_name: 'Wankhede Stadium',
    team_a_id: 'MI',
    team_a_name: 'Mumbai Indians',
    team_a_short: 'MI',
    team_b_id: 'CSK',
    team_b_name: 'Chennai Super Kings',
    team_b_short: 'CSK',
    innings1_team_id: 'MI',
    innings1_runs: 180,
    innings1_wickets: 5,
    innings1_legal_balls: 120,
    innings1_all_out: false,
    innings2_team_id: 'CSK',
    innings2_runs: 160,
    innings2_wickets: 10,
    innings2_legal_balls: 102, // 17.0 overs bowled out -> counts as 20.0 overs for NRR!
    innings2_all_out: true,
    winner_team_id: 'MI',
    winner_name: 'Mumbai Indians',
    is_tie: false,
    result_text: 'MI won by 20 runs',
    scorecard_json: { innings1: inn1, innings2: inn2 },
    ...overrides,
  };
}

describe('Multi-match NRR, standings, playoffs, and stat ties', () => {
  it('treats all-out innings as 20.0 overs for NRR calculation', () => {
    expect(effectiveOversForNrr(90, true)).toBe(20);
    expect(effectiveOversForNrr(90, false)).toBe(15);
    expect(calculateNrr(180, 20, 160, 20)).toBe(1);

    const standings = computeStandings(['MI', 'CSK', 'RCB', 'KKR', 'SRH'], [makeResult({})]);
    const mi = standings.find((s) => s.teamId === 'MI')!;
    const csk = standings.find((s) => s.teamId === 'CSK')!;
    expect(mi.points).toBe(2);
    expect(mi.oversAgainst).toBe(20); // CSK bowled out in 17.0 counts as 20.0
    expect(mi.nrr).toBe(1);
    expect(csk.nrr).toBe(-1);
    expect(csk.oversFor).toBe(20);
    expect(standings.filter((s) => s.qualified).length).toBe(4);
  });

  it('resolves tied playoff to the higher-ranked league team', () => {
    const standings = computeStandings(
      ['MI', 'CSK', 'RCB', 'KKR'],
      [
        makeResult({ fixture_no: 1, innings1_team_id: 'MI', innings2_team_id: 'CSK', winner_team_id: 'MI' }),
        makeResult({ fixture_no: 2, innings1_team_id: 'RCB', innings2_team_id: 'KKR', winner_team_id: 'RCB', innings1_runs: 170, innings2_runs: 165, innings2_all_out: false, innings2_legal_balls: 120 }),
      ],
    );
    const rank1 = standings[0];
    const rank2 = standings[1];
    const res = resolvePlayoffWinner({
      teamAId: rank2.teamId,
      teamBId: rank1.teamId,
      teamARuns: 175,
      teamBRuns: 175,
      standings,
    });
    expect(res.tiedResolvedByRank).toBe(true);
    expect(res.winnerTeamId).toBe(rank1.teamId);
  });

  it('computes series scoreline summary text instead of a table', () => {
    const summary1 = computeSeriesSummary('IND', 'SL', [
      makeResult({
        competition_id: 'ind-sl-2026',
        stage: 't20i',
        team_a_id: 'IND',
        team_b_id: 'SL',
        innings1_team_id: 'IND',
        innings2_team_id: 'SL',
        winner_team_id: 'IND',
        winner_name: 'India',
      }),
    ]);
    expect(summary1.summaryText).toBe('India lead 1-0');
  });

  it('keeps Tilak Varma separated by team+name and breaks batting/bowling ties properly', () => {
    const miState = createInitialState('m1', 1, {
      teamA: getTeamById('MI'),
      teamB: getTeamById('CSK'),
      venueId: 'wankhede',
      venueName: 'Wankhede Stadium',
    });
    miState.innings1.batters = [
      { name: 'Tilak Varma', runs: 50, balls: 30, fours: 5, sixes: 2, strikeRate: 166.67, out: false, dismissal: null },
      { name: 'Rohit Sharma', runs: 50, balls: 30, fours: 4, sixes: 3, strikeRate: 166.67, out: true, dismissal: 'bowled' },
    ];
    miState.innings2.legalBalls = 48;
    miState.innings2.runs = 48;
    miState.innings2.bowlers = [
      { name: 'Jasprit Bumrah', legalBalls: 24, overs: '4.0', runsConceded: 20, wickets: 3, wides: 0, noBalls: 0, economy: 5, completedOvers: 4 },
      { name: 'Arshdeep Singh', legalBalls: 24, overs: '4.0', runsConceded: 28, wickets: 3, wides: 1, noBalls: 0, economy: 7, completedOvers: 4 },
    ];

    const indState = createInitialState('m2', 1, {
      teamA: getTeamById('IND'),
      teamB: getTeamById('SL'),
      venueId: 'rajkot',
      venueName: 'Rajkot',
    });
    indState.innings1.batters = [
      { name: 'Tilak Varma', runs: 42, balls: 25, fours: 4, sixes: 1, strikeRate: 168, out: true, dismissal: 'caught' },
    ];

    const stats = computeCompetitionStats('combined', [], [
      { teamAId: 'MI', teamBId: 'CSK', state: miState },
      { teamAId: 'IND', teamBId: 'SL', state: indState },
    ]);

    const tilakMi = stats.mostRuns.find((r) => r.teamId === 'MI' && r.playerName === 'Tilak Varma');
    const tilakInd = stats.mostRuns.find((r) => r.teamId === 'IND' && r.playerName === 'Tilak Varma');
    expect(tilakMi?.runs).toBe(50);
    expect(tilakInd?.runs).toBe(42);

    // Highest score tie-break: 50* (not out) ranks ahead of 50 (out)
    expect(stats.highestScores[0].display).toBe('50*');
    expect(stats.highestScores[1].display).toBe('50');

    // Best bowling spell tie-break: 3/20 ranks ahead of 3/28
    expect(stats.bestSpells[0].display).toBe('3/20');
    expect(stats.bestSpells[1].display).toBe('3/28');
  });

  it('builds 45 disjoint single round-robin IPL league fixtures', () => {
    const schedule = buildIplLeagueSchedule();
    expect(schedule.length).toBe(45);
    const seen = new Set<string>();
    for (const f of schedule) {
      expect(f.teamAId).not.toBe(f.teamBId);
      const pairKey = [f.teamAId, f.teamBId].sort().join(':');
      expect(seen.has(pairKey)).toBe(false);
      seen.add(pairKey);
    }
  });

  it('loads real Cricsheet venue stats for IPL and T20I venues', () => {
    const chinnaswamy = loadSavedVenueStats('chinnaswamy');
    expect(chinnaswamy.available).toBe(true);
    expect(chinnaswamy.matchCount).toBe(10);

    const rajkot = loadSavedVenueStats('rajkot');
    expect(rajkot.available).toBe(true);
    expect(rajkot.matchCount).toBeGreaterThan(0);
    expect(rajkot.matchCount).toBeLessThanOrEqual(10);
  });

  it('runs 3 concurrent live matches with disjoint teams, seeds 25 IPL matches, and isolates data per match', async () => {
    const config = loadConfig({
      USE_PGLITE: 'true',
      PGLITE_DIR: '',
      SIM_ENABLED: 'false',
      NODE_ENV: 'test',
    });
    const db = await createDatabase(config);
    await runMigrations(db);
    await seedDatabase(db, config);
    const llm = createLLMService(config);
    const pushService = new WebPushService(db, config);
    const server = http.createServer();
    const wsHub = new WsHub({
      server,
      replayProvider: {
        matchExists: async (id) => (await db.query('SELECT id FROM matches WHERE id = $1', [id])).rows.length > 0,
        getBallsSince: async () => [],
      },
    });
    const worker = new CommentaryWorker(db, wsHub, llm, 60_000);
    const orchestrator = new MatchOrchestrator({
      db,
      wsHub,
      commentaryWorker: worker,
      llm,
      pushService,
      intervalMs: 6000,
    });
    await orchestrator.initialize({ simulateInitialIpl: true });

    const app = createApp({
      config,
      db,
      rateLimiter: new MemoryRateLimiter(),
      simulator: orchestrator.getPrimarySimulator(),
      orchestrator,
      wsHub,
      llm,
      pushService,
    });
    server.on('request', app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address() as { port: number };
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    try {
      // 1. 25 IPL matches were simulated permanently into match_results
      const countRes = await db.query<{ cnt: string | number }>(
        'SELECT COUNT(*) AS cnt FROM match_results WHERE competition_id = $1',
        ['ipl-2027'],
      );
      expect(Number(countRes.rows[0].cnt)).toBe(25);

      // 2. All 3 live slots exist and have ZERO overlapping teams
      const mJson = (await fetch(`${baseUrl}/api/matches`).then((r) => r.json())) as {
        matches: Array<{
          id: string;
          teamAId: string;
          teamBId: string;
          venueId: string;
          winProbability: { teamA: number; teamB: number };
        }>;
      };
      expect(mJson.matches.length).toBe(LIVE_SLOT_IDS.length);
      const activeTeams = new Set<string>();
      for (const m of mJson.matches) {
        expect(activeTeams.has(m.teamAId)).toBe(false);
        expect(activeTeams.has(m.teamBId)).toBe(false);
        activeTeams.add(m.teamAId);
        activeTeams.add(m.teamBId);
      }

      // 3. Balls stay isolated per match
      await orchestrator.getSimulator('demo')!.step(2);
      await orchestrator.getSimulator('ipl-2')!.step(1);
      await orchestrator.getSimulator('series-1')!.step(3);

      const bDemo = await fetch(`${baseUrl}/api/matches/demo/balls?since=0`).then((r) => r.json());
      const bIpl2 = await fetch(`${baseUrl}/api/matches/ipl-2/balls?since=0`).then((r) => r.json());
      const bSeries = await fetch(`${baseUrl}/api/matches/series-1/balls?since=0`).then((r) => r.json());
      expect(bDemo.balls.length).toBe(2);
      expect(bIpl2.balls.length).toBe(1);
      expect(bSeries.balls.length).toBe(3);
      expect(bDemo.balls.every((b: { matchId: string }) => b.matchId === 'demo')).toBe(true);
      expect(bIpl2.balls.every((b: { matchId: string }) => b.matchId === 'ipl-2')).toBe(true);
      expect(bSeries.balls.every((b: { matchId: string }) => b.matchId === 'series-1')).toBe(true);

      // 4. Venue info endpoint returns each match's own venue
      const seriesInfo = await fetch(`${baseUrl}/api/matches/series-1/info`).then((r) => r.json());
      expect(seriesInfo.venueId).toBe('rajkot');
      expect(seriesInfo.available).toBe(true);

      // 5. Competition standings, fixtures & stats endpoints return real populated data
      const comps = await fetch(`${baseUrl}/api/competitions`).then((r) => r.json());
      expect(comps.competitions.length).toBe(2);

      const allFixturesRes = await fetch(`${baseUrl}/api/fixtures`);
      expect(allFixturesRes.status).toBe(200);
      const allFixtures = await allFixturesRes.json();
      expect(allFixtures.live.length).toBeGreaterThanOrEqual(3);
      expect(allFixtures.upcoming.length).toBeGreaterThan(0);
      expect(allFixtures.results.length).toBe(25);
      expect(allFixtures.competitions.length).toBe(2);

      const iplFixtures = await fetch(`${baseUrl}/api/competitions/ipl-2027/fixtures`).then((r) => r.json());
      expect(iplFixtures.results.length).toBe(25);

      const iplStandings = await fetch(`${baseUrl}/api/competitions/ipl-2027/standings`).then((r) => r.json());
      expect(iplStandings.standings.length).toBe(10);
      expect(iplStandings.standings.filter((r: { qualified: boolean }) => r.qualified).length).toBe(4);

      const iplStats = await fetch(`${baseUrl}/api/competitions/ipl-2027/stats`).then((r) => r.json());
      expect(iplStats.mostRuns.length).toBe(10);
      expect(iplStats.mostWickets.length).toBe(10);

      const seriesStandings = await fetch(`${baseUrl}/api/competitions/ind-sl-2026/standings`).then((r) => r.json());
      expect(seriesStandings.standings.length).toBe(0);
      expect(seriesStandings.seriesSummary.kind).toBe('series');
    } finally {
      orchestrator.stop();
      await wsHub.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await db.close();
    }
  });
});
