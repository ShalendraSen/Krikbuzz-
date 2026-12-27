import { Router } from 'express';
import { z } from 'zod';
import type { DbDatabase } from '../db/types.js';
import type { MatchSimulator } from '../simulator/simulator.js';
import type { MatchOrchestrator } from '../simulator/orchestrator.js';
import type { WsHub } from '../ws/hub.js';
import type { LLMService } from '../llm/index.js';
import type { WebPushService } from '../push/service.js';
import type { RateLimiter } from '../auth/rateLimit.js';
import { getActiveInnings } from '../engine/matchEngine.js';
import {
  createPrediction,
  getLeaderboard,
  getUserPredictions,
} from '../predictions/service.js';
import { answerMatchQuestion } from '../ai/askTools.js';
import { loadSavedVenueStats } from '../services/venueStats.js';
import { WeatherService } from '../services/weather.js';
import { COMPETITION_BY_ID, COMPETITIONS, getTeamById } from '../data/competitions.js';
import { getVenueById } from '../data/venues.js';
import { HttpError } from '../errors.js';

const simulateSchema = z.object({
  balls: z.number().int().min(1).max(36).optional().default(1),
});

const predictionSchema = z.object({
  innings: z.union([z.literal(1), z.literal(2)]),
  over: z.number().int().min(1).max(20),
  bucket: z.enum(['0-5', '6-10', '11+']),
});

const askSchema = z.object({
  question: z.string().trim().min(1, 'Question is required').max(300),
});

const reactionSchema = z.object({
  emoji: z.enum(['🔥', '6️⃣', '💥', '👏', '😮', '🏏']),
});

const pushSubSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
});

export function createMatchRouter(deps: {
  db: DbDatabase;
  simulator: MatchSimulator;
  orchestrator?: MatchOrchestrator;
  wsHub: WsHub;
  llm: LLMService;
  pushService: WebPushService;
  rateLimiter: RateLimiter;
  requireAuth: (req: any, res: any, next: any) => void;
  optionalAuth: (req: any, res: any, next: any) => void;
  requireRole: (role: 'admin' | 'fan') => (req: any, res: any, next: any) => void;
}) {
  const { db, simulator, orchestrator, wsHub, llm, pushService, rateLimiter, requireAuth, optionalAuth, requireRole } = deps;
  const router = Router();
  const reactionCounts = new Map<string, Map<string, number>>();
  const weatherService = new WeatherService();

  const resolveSim = (matchId: string): MatchSimulator => {
    return orchestrator?.getSimulator(matchId) ?? simulator;
  };

  // GET /api/matches -> { matches: [...] }
  router.get('/matches', async (_req, res, next) => {
    try {
      const matchRows = await db.query<{
        id: string;
        title: string;
        team_a: string;
        team_b: string;
        team_a_id: string | null;
        team_b_id: string | null;
        team_a_short: string | null;
        team_b_short: string | null;
        venue_id: string | null;
        competition_id: string | null;
        fixture_no: number | null;
        stage: string | null;
        hold_until: string | null;
        status: string;
        current_cycle: number;
        last_seq: number;
        next_open_cycle: number;
        next_open_innings: number;
        next_open_over: number;
      }>(
        `SELECT id, title, team_a, team_b, team_a_id, team_b_id, team_a_short, team_b_short,
                venue_id, competition_id, fixture_no, stage, hold_until,
                status, current_cycle, last_seq, next_open_cycle, next_open_innings, next_open_over
         FROM matches ORDER BY created_at ASC`,
      );

      const matches = [];
      for (const row of matchRows.rows) {
        const sim = resolveSim(row.id);
        const loaded = await sim.loadCurrentState(row.id);
        const inn = getActiveInnings(loaded.state);
        const striker = inn.batters.find((b) => b.name === inn.striker);
        const nonStriker = inn.batters.find((b) => b.name === inn.nonStriker);
        const bowler = inn.bowlers.find((b) => b.name === inn.currentBowler);
        const teamA = getTeamById(row.team_a_id || 'MI');
        const teamB = getTeamById(row.team_b_id || 'RCB');
        const venue = getVenueById(row.venue_id || 'chinnaswamy');
        const comp = row.competition_id ? COMPETITION_BY_ID.get(row.competition_id) : null;

        matches.push({
          id: row.id,
          title: row.title,
          teamA: row.team_a,
          teamB: row.team_b,
          teamAId: teamA.id,
          teamBId: teamB.id,
          teamAShort: row.team_a_short ?? teamA.shortName,
          teamBShort: row.team_b_short ?? teamB.shortName,
          teamAColor: teamA.primaryColor,
          teamBColor: teamB.primaryColor,
          teamAChartColor: teamA.chartColor,
          teamBChartColor: teamB.chartColor,
          teamAFlag: teamA.flagCode ?? null,
          teamBFlag: teamB.flagCode ?? null,
          venueId: venue.id,
          venue: venue.name,
          competitionId: row.competition_id ?? 'ipl-2027',
          competitionName: comp?.shortName ?? 'IPL 2027',
          stage: row.stage ?? 'league',
          fixtureNo: row.fixture_no ? Number(row.fixture_no) : null,
          holdUntil: row.hold_until ?? null,
          innings1Score: {
            runs: loaded.state.innings1.runs,
            wickets: loaded.state.innings1.wickets,
            overs: loaded.state.innings1.overs,
          },
          innings2Score: {
            runs: loaded.state.innings2.runs,
            wickets: loaded.state.innings2.wickets,
            overs: loaded.state.innings2.overs,
          },
          status: loaded.state.status,
          cycle: loaded.cycle,
          lastSeq: loaded.lastSeq,
          innings: loaded.state.currentInnings,
          battingTeam: inn.battingTeam,
          bowlingTeam: inn.bowlingTeam,
          runs: inn.runs,
          wickets: inn.wickets,
          overs: inn.overs,
          runRate: inn.runRate,
          target: loaded.state.target,
          resultText: loaded.state.resultText,
          batters: [striker, nonStriker].filter(Boolean),
          bowler: bowler ?? null,
          winProbability: loaded.state.winProbability ?? null,
          openPrediction: {
            cycle: Number(row.next_open_cycle ?? loaded.cycle),
            innings: row.next_open_innings as 1 | 2,
            over: row.next_open_over,
          },
        });
      }

      res.status(200).json({ matches });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/fixtures -> combined fixtures across all competitions
  router.get('/fixtures', async (_req, res, next) => {
    try {
      if (!orchestrator) {
        res.status(200).json({ live: [], upcoming: [], results: [], competitions: [] });
        return;
      }
      const perComp = await Promise.all(
        COMPETITIONS.map(async (c) => {
          const data = await orchestrator.getCompetitionFixtures(c.id);
          return {
            competitionId: c.id,
            competitionName: c.shortName,
            cycle: data.cycle,
            live: data.live.map((f) => ({ ...f, competitionId: c.id, competitionName: c.shortName })),
            upcoming: data.upcoming.map((f) => ({ ...f, competitionId: c.id, competitionName: c.shortName })),
            results: data.results.map((f) => ({ ...f, competitionId: c.id, competitionName: c.shortName })),
          };
        }),
      );
      res.status(200).json({
        live: perComp.flatMap((c) => c.live),
        upcoming: perComp.flatMap((c) => c.upcoming),
        results: perComp.flatMap((c) => c.results),
        competitions: perComp,
      });
    } catch (err) {
      next(err);
    }
  });

  // Competition endpoints (IPL 2027 + IND vs SL T20I series)
  router.get('/competitions', async (_req, res, next) => {
    try {
      if (!orchestrator) {
        res.status(200).json({ competitions: [] });
        return;
      }
      const competitions = await orchestrator.getCompetitionsSummary();
      res.status(200).json({ competitions });
    } catch (err) {
      next(err);
    }
  });

  router.get('/competitions/:id/fixtures', async (req, res, next) => {
    try {
      const compId = String(req.params.id ?? '');
      if (!COMPETITION_BY_ID.has(compId)) {
        throw new HttpError(404, 'COMPETITION_NOT_FOUND', 'Competition not found');
      }
      if (!orchestrator) {
        res.status(200).json({ competitionId: compId, cycle: 1, live: [], upcoming: [], results: [] });
        return;
      }
      const data = await orchestrator.getCompetitionFixtures(compId);
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  });

  router.get('/competitions/:id/standings', async (req, res, next) => {
    try {
      const compId = String(req.params.id ?? '');
      if (!COMPETITION_BY_ID.has(compId)) {
        throw new HttpError(404, 'COMPETITION_NOT_FOUND', 'Competition not found');
      }
      if (!orchestrator) {
        res.status(200).json({ standings: [], seriesSummary: null, winnerName: null });
        return;
      }
      const data = await orchestrator.getCompetitionStandings(compId);
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  });

  router.get('/competitions/:id/stats', async (req, res, next) => {
    try {
      const compId = String(req.params.id ?? '');
      if (!COMPETITION_BY_ID.has(compId)) {
        throw new HttpError(404, 'COMPETITION_NOT_FOUND', 'Competition not found');
      }
      if (!orchestrator) {
        res.status(200).json({
          competitionId: compId,
          mostRuns: [],
          mostWickets: [],
          highestScores: [],
          bestSpells: [],
        });
        return;
      }
      const data = await orchestrator.getCompetitionStats(compId);
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  });

  // GET /api/matches/:id/balls?since=<seq>
  router.get('/matches/:id/balls', async (req, res, next) => {
    try {
      const matchId = String(req.params.id ?? '');
      const exists = await db.query<{ id: string }>('SELECT id FROM matches WHERE id = $1', [
        matchId,
      ]);
      if (exists.rows.length === 0) {
        throw new HttpError(404, 'MATCH_NOT_FOUND', 'Match not found');
      }

      const sinceRaw = req.query.since;
      const since =
        sinceRaw !== undefined && sinceRaw !== '' && Number.isFinite(Number(sinceRaw))
          ? Math.max(0, Math.floor(Number(sinceRaw)))
          : 0;

      const balls = await resolveSim(matchId).getBallsSince(matchId, since);
      res.status(200).json({ balls });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/matches/:id/scorecard
  router.get('/matches/:id/scorecard', async (req, res, next) => {
    try {
      const matchId = String(req.params.id ?? '');
      const exists = await db.query<{
        id: string;
        team_a_id: string | null;
        team_b_id: string | null;
        venue_id: string | null;
        competition_id: string | null;
        stage: string | null;
        hold_until: string | null;
      }>(
        'SELECT id, team_a_id, team_b_id, venue_id, competition_id, stage, hold_until FROM matches WHERE id = $1',
        [matchId],
      );
      if (exists.rows.length === 0) {
        throw new HttpError(404, 'MATCH_NOT_FOUND', 'Match not found');
      }

      const mRow = exists.rows[0];
      const loaded = await resolveSim(matchId).loadCurrentState(matchId);
      const teamA = getTeamById(mRow.team_a_id || 'MI');
      const teamB = getTeamById(mRow.team_b_id || 'RCB');
      const venue = getVenueById(mRow.venue_id || 'chinnaswamy');
      const comp = mRow.competition_id ? COMPETITION_BY_ID.get(mRow.competition_id) : null;

      const summariesRes = await db.query<{
        innings: number;
        highlights_json: unknown;
        summary_text: string;
      }>(
        `SELECT innings, highlights_json, summary_text
         FROM innings_summaries
         WHERE match_id = $1 AND cycle = $2
         ORDER BY innings ASC`,
        [matchId, loaded.cycle],
      );

      res.status(200).json({
        matchId,
        cycle: loaded.cycle,
        lastSeq: loaded.lastSeq,
        status: loaded.state.status,
        currentInnings: loaded.state.currentInnings,
        target: loaded.state.target,
        winner: loaded.state.winner,
        resultText: loaded.state.resultText,
        holdUntil: mRow.hold_until ?? null,
        competitionId: mRow.competition_id ?? 'ipl-2027',
        competitionName: comp?.shortName ?? 'IPL 2027',
        stage: mRow.stage ?? 'league',
        venueId: venue.id,
        venue: venue.name,
        teamA: {
          id: teamA.id,
          name: teamA.name,
          shortName: teamA.shortName,
          primaryColor: teamA.primaryColor,
          chartColor: teamA.chartColor,
          flagCode: teamA.flagCode ?? null,
          captain: teamA.captain,
          wicketkeeper: teamA.wicketkeeper,
        },
        teamB: {
          id: teamB.id,
          name: teamB.name,
          shortName: teamB.shortName,
          primaryColor: teamB.primaryColor,
          chartColor: teamB.chartColor,
          flagCode: teamB.flagCode ?? null,
          captain: teamB.captain,
          wicketkeeper: teamB.wicketkeeper,
        },
        openPrediction: loaded.state.openPrediction,
        innings1: loaded.state.innings1,
        innings2: loaded.state.innings2,
        winProbability: loaded.state.winProbability ?? null,
        winProbabilityHistory: loaded.balls
          .filter((b) => b.winProbability)
          .map((b) => ({
            seq: b.seq,
            innings: b.innings,
            overLabel: b.scoreOvers,
            teamA: b.winProbability!.teamA,
            teamB: b.winProbability!.teamB,
          })),
        shotHistory: loaded.balls
          .filter((b) => b.details?.fieldArea && !b.extraType)
          .map((b) => ({
            innings: b.innings,
            batter: b.batter,
            runs: b.batterRuns,
            isWicket: b.isWicket,
            shot: b.details!.shot,
            fieldArea: b.details!.fieldArea,
          })),
        summaries: summariesRes.rows.map((s) => ({
          innings: s.innings,
          highlights: s.highlights_json,
          text: s.summary_text,
        })),
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/matches/:id/simulate (admin only)
  router.post(
    '/matches/:id/simulate',
    requireAuth,
    requireRole('admin'),
    async (req, res, next) => {
      try {
        const matchId = String(req.params.id ?? '');
        const exists = await db.query<{ id: string }>('SELECT id FROM matches WHERE id = $1', [
          matchId,
        ]);
        if (exists.rows.length === 0) {
          throw new HttpError(404, 'MATCH_NOT_FOUND', 'Match not found');
        }

        const parsed = simulateSchema.safeParse(req.body ?? {});
        if (!parsed.success) {
          throw new HttpError(
            400,
            'INVALID_INPUT',
            parsed.error.issues[0]?.message ?? 'balls must be between 1 and 36',
          );
        }

        const result = await resolveSim(matchId).step(parsed.data.balls);
        res.status(200).json({
          simulated: result.balls.length,
          lastSeq: result.balls[result.balls.length - 1]?.seq ?? 0,
          balls: result.balls,
          status: result.state.status,
          openPrediction: result.state.openPrediction,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  // POST /api/matches/:id/predictions (auth)
  router.post('/matches/:id/predictions', requireAuth, async (req, res, next) => {
    try {
      const matchId = String(req.params.id ?? '');
      const parsed = predictionSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new HttpError(
          400,
          'INVALID_INPUT',
          parsed.error.issues[0]?.message ?? 'Invalid prediction input',
        );
      }

      const prediction = await createPrediction(db, {
        userId: req.user!.id,
        matchId,
        innings: parsed.data.innings,
        over: parsed.data.over,
        bucket: parsed.data.bucket,
      });

      res.status(201).json({ prediction });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/matches/:id/predictions/me (extension helper for UI)
  router.get('/matches/:id/predictions/me', requireAuth, async (req, res, next) => {
    try {
      const matchId = String(req.params.id ?? '');
      const m = await db.query<{ current_cycle: number }>(
        'SELECT current_cycle FROM matches WHERE id = $1',
        [matchId],
      );
      if (!m.rows[0]) {
        throw new HttpError(404, 'MATCH_NOT_FOUND', 'Match not found');
      }
      const predictions = await getUserPredictions(db, req.user!.id, matchId, m.rows[0].current_cycle);
      res.status(200).json({ cycle: m.rows[0].current_cycle, predictions });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/matches/:id/info (Cricsheet venue & pitch report)
  router.get('/matches/:id/info', async (req, res, next) => {
    try {
      const matchId = String(req.params.id ?? '');
      const exists = await db.query<{ id: string; venue_id: string | null }>(
        'SELECT id, venue_id FROM matches WHERE id = $1',
        [matchId],
      );
      if (exists.rows.length === 0) {
        throw new HttpError(404, 'MATCH_NOT_FOUND', 'Match not found');
      }
      const stats = loadSavedVenueStats(exists.rows[0].venue_id || 'chinnaswamy');
      res.status(200).json(stats);
    } catch (err) {
      next(err);
    }
  });

  // GET /api/matches/:id/weather (Open-Meteo, 30-min cache)
  router.get('/matches/:id/weather', async (req, res, next) => {
    try {
      const matchId = String(req.params.id ?? '');
      const exists = await db.query<{ id: string; venue_id: string | null }>(
        'SELECT id, venue_id FROM matches WHERE id = $1',
        [matchId],
      );
      if (exists.rows.length === 0) {
        throw new HttpError(404, 'MATCH_NOT_FOUND', 'Match not found');
      }
      const weather = await weatherService.getWeather(exists.rows[0].venue_id || 'chinnaswamy');
      res.status(200).json(weather);
    } catch (err) {
      next(err);
    }
  });

  // GET /api/matches/:id/leaderboard
  router.get('/matches/:id/leaderboard', async (req, res, next) => {
    try {
      const matchId = String(req.params.id ?? '');
      const lb = await getLeaderboard(db, matchId);
      res.status(200).json({ leaderboard: lb.leaderboard });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/matches/:id/ask (auth + per-user rate limit)
  router.post('/matches/:id/ask', requireAuth, async (req, res, next) => {
    try {
      const matchId = String(req.params.id ?? '');
      const rl = await rateLimiter.check(`ask:${req.user!.id}`, 10, 60_000, true);
      if (!rl.allowed) {
        throw new HttpError(
          429,
          'RATE_LIMITED',
          `Too many questions. Please wait ${rl.retryAfterSeconds}s before asking again.`,
          { 'Retry-After': String(rl.retryAfterSeconds) },
        );
      }

      const parsed = askSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new HttpError(
          400,
          'INVALID_INPUT',
          parsed.error.issues[0]?.message ?? 'Please enter a valid question',
        );
      }

      const exists = await db.query<{ id: string }>('SELECT id FROM matches WHERE id = $1', [
        matchId,
      ]);
      if (exists.rows.length === 0) {
        throw new HttpError(404, 'MATCH_NOT_FOUND', 'Match not found');
      }

      const loaded = await resolveSim(matchId).loadCurrentState(matchId);
      const outcome = await answerMatchQuestion(parsed.data.question, loaded.state, llm.ask);
      res.status(200).json({ answer: outcome.answer, tool: outcome.tool });
    } catch (err) {
      next(err);
    }
  });

  // Extra 1: Catch me up summary since last seen seq
  router.get('/matches/:id/catchup', async (req, res, next) => {
    try {
      const matchId = String(req.params.id ?? '');
      const since = Math.max(0, Math.floor(Number(req.query.since ?? 0)));
      const exists = await db.query<{ id: string }>('SELECT id FROM matches WHERE id = $1', [
        matchId,
      ]);
      if (exists.rows.length === 0) {
        throw new HttpError(404, 'MATCH_NOT_FOUND', 'Match not found');
      }
      const balls = await resolveSim(matchId).getBallsSince(matchId, since);
      const runs = balls.reduce((sum, b) => sum + b.runs, 0);
      const wickets = balls.filter((b) => b.wicket.isWicket).length;
      const fours = balls.filter((b) => b.runs === 4 && !b.extras.type).length;
      const sixes = balls.filter((b) => b.runs === 6 && !b.extras.type).length;
      res.status(200).json({
        since,
        ballsCount: balls.length,
        runs,
        wickets,
        fours,
        sixes,
        latestSeq: balls[balls.length - 1]?.seq ?? since,
      });
    } catch (err) {
      next(err);
    }
  });

  // Extra 5: Rate-limited emoji reactions
  router.post('/matches/:id/reactions', optionalAuth, async (req, res, next) => {
    try {
      const matchId = String(req.params.id ?? '');
      const parsed = reactionSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new HttpError(400, 'INVALID_INPUT', 'Unsupported reaction emoji');
      }
      const actorKey = req.user ? `react:${req.user.id}` : `react:guest:${matchId}`;
      const rl = await rateLimiter.check(actorKey, 15, 10_000, true);
      if (!rl.allowed) {
        throw new HttpError(429, 'RATE_LIMITED', 'Reaction limit reached; try again shortly.', {
          'Retry-After': String(rl.retryAfterSeconds),
        });
      }
      let matchMap = reactionCounts.get(matchId);
      if (!matchMap) {
        matchMap = new Map();
        reactionCounts.set(matchId, matchMap);
      }
      const nextCount = (matchMap.get(parsed.data.emoji) ?? 0) + 1;
      matchMap.set(parsed.data.emoji, nextCount);

      wsHub.broadcast(matchId, {
        type: 'reaction',
        matchId,
        emoji: parsed.data.emoji,
        count: nextCount,
        ts: Date.now(),
      });
      res.status(200).json({ emoji: parsed.data.emoji, count: nextCount });
    } catch (err) {
      next(err);
    }
  });

  // Extra 2: Admin Ops panel
  router.get('/admin/ops', requireAuth, requireRole('admin'), async (_req, res, next) => {
    try {
      const wsStats = wsHub.getStats();
      const llmStatus = llm.getStatus();
      const loaded = await simulator.loadCurrentState('demo');
      res.status(200).json({
        ws: wsStats,
        llm: llmStatus,
        match: {
          cycle: loaded.cycle,
          lastSeq: loaded.lastSeq,
          status: loaded.state.status,
          overs: getActiveInnings(loaded.state).overs,
        },
        uptimeSeconds: Math.floor(process.uptime()),
        pushEnabled: pushService.isEnabled(),
      });
    } catch (err) {
      next(err);
    }
  });

  // Phase 10b: Opt-in Web Push endpoints
  router.get('/push/vapid-key', (_req, res) => {
    res.status(200).json({
      enabled: pushService.isEnabled(),
      publicKey: pushService.getPublicKey(),
    });
  });

  router.post('/push/subscribe', optionalAuth, async (req, res, next) => {
    try {
      const parsed = pushSubSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new HttpError(400, 'INVALID_INPUT', 'Invalid push subscription object');
      }
      await pushService.subscribe(req.user?.id ?? null, parsed.data);
      res.status(201).json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.post('/push/unsubscribe', async (req, res, next) => {
    try {
      const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint : '';
      if (!endpoint) {
        throw new HttpError(400, 'INVALID_INPUT', 'endpoint is required');
      }
      await pushService.unsubscribe(endpoint);
      res.status(200).json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
