import type { DbDatabase } from '../db/types.js';
import type { BallRecord, DeliveryInput, MatchConfig, MatchState, PublicBallMessage } from '../engine/types.js';
import {
  applyDelivery,
  createInitialState,
  deriveScoreboard,
  toPublicBallMessage,
} from '../engine/matchEngine.js';
import { getTeamById } from '../data/competitions.js';
import { getVenueById } from '../data/venues.js';
import { generateRandomDelivery, type RandomFn } from '../engine/deliveryGenerator.js';
import type { WsHub } from '../ws/hub.js';
import type { CommentaryWorker } from '../ai/commentaryWorker.js';
import type { LLMService } from '../llm/index.js';
import type { WebPushService } from '../push/service.js';
import { scoreOverPredictions, voidUnbowledOvers } from '../predictions/service.js';
import { generateAndBroadcastInningsSummary } from '../ai/summaryWorker.js';

export interface SimulatorRow {
  seq: number;
  match_id: string;
  cycle: number;
  innings: number;
  over_no: number;
  ball_in_over: number;
  legal_ball_no: number;
  batter: string;
  non_striker: string;
  bowler: string;
  batter_runs: number;
  extra_type: BallRecord['extraType'];
  extra_runs: number;
  total_runs: number;
  is_legal: boolean;
  is_wicket: boolean;
  wicket_kind: BallRecord['wicketKind'];
  dismissed_batter: string | null;
  score_runs: number;
  score_wickets: number;
  score_overs: string;
  template_commentary: string;
  ai_commentary: string | null;
  delivery_type: string | null;
  line: string | null;
  length: string | null;
  speed_kph: number | null;
  shot: string | null;
  field_area: string | null;
  fielder: string | null;
  end_of_over_summary: string | null;
  win_prob_team_a: number | string | null;
  win_prob_team_b: number | string | null;
  win_prob_delta_a: number | string | null;
  created_at: string;
}

export function rowToBallRecord(
  row: SimulatorRow,
  teamAShort = 'A',
  teamBShort = 'B',
): BallRecord {
  const details = row.delivery_type
    ? {
        deliveryType: row.delivery_type,
        line: row.line ?? '',
        length: row.length ?? '',
        speedKph: Number(row.speed_kph ?? 0),
        shot: row.shot ?? '',
        fieldArea: row.field_area ?? '',
        fielder: row.fielder ?? null,
      }
    : null;
  const winProbability =
    row.win_prob_team_a !== null && row.win_prob_team_a !== undefined
      ? {
          teamA: Number(row.win_prob_team_a),
          teamB: Number(row.win_prob_team_b ?? 100 - Number(row.win_prob_team_a)),
          teamAShort,
          teamBShort,
          deltaA: Number(row.win_prob_delta_a ?? 0),
          deltaB: Math.round(-Number(row.win_prob_delta_a ?? 0) * 10) / 10,
        }
      : null;

  return {
    seq: Number(row.seq),
    matchId: row.match_id,
    cycle: Number(row.cycle),
    innings: row.innings as 1 | 2,
    over: Number(row.over_no),
    ball: Number(row.ball_in_over),
    legalBallNo: Number(row.legal_ball_no),
    batter: row.batter,
    nonStriker: row.non_striker,
    bowler: row.bowler,
    batterRuns: Number(row.batter_runs),
    extraType: row.extra_type,
    extraRuns: Number(row.extra_runs),
    totalRuns: Number(row.total_runs),
    isLegal: Boolean(row.is_legal),
    isWicket: Boolean(row.is_wicket),
    wicketKind: row.wicket_kind,
    dismissedBatter: row.dismissed_batter,
    scoreRuns: Number(row.score_runs),
    scoreWickets: Number(row.score_wickets),
    scoreOvers: row.score_overs,
    commentary: row.template_commentary,
    aiCommentary: row.ai_commentary,
    details,
    overSummary: row.end_of_over_summary ?? null,
    winProbability,
    createdAt: String(row.created_at),
  };
}

export const BALL_SELECT_SQL = `
  seq, match_id, cycle, innings, over_no, ball_in_over, legal_ball_no,
  batter, non_striker, bowler, batter_runs, extra_type, extra_runs,
  total_runs, is_legal, is_wicket, wicket_kind, dismissed_batter,
  score_runs, score_wickets, score_overs, template_commentary, ai_commentary,
  delivery_type, line, length, speed_kph, shot, field_area, fielder,
  end_of_over_summary, win_prob_team_a, win_prob_team_b, win_prob_delta_a,
  created_at
`;

const KEEP_CYCLES = 20;

export class MatchSimulator {
  private readonly db: DbDatabase;
  private readonly matchId: string;
  private readonly intervalMs: number;
  private readonly rand: RandomFn;
  private readonly wsHub: WsHub | null;
  private readonly commentaryWorker: CommentaryWorker | null;
  private readonly llm: LLMService;
  private readonly pushService: WebPushService | null;
  private readonly onMatchCompleted?: (matchId: string, state: MatchState) => Promise<void> | void;
  private readonly autoRestartOnComplete: boolean;

  private writerChain: Promise<unknown> = Promise.resolve();
  private timer: NodeJS.Timeout | null = null;
  private nextTickAt = 0;
  private ticking = false;
  private running = false;

  constructor(options: {
    db: DbDatabase;
    matchId?: string;
    intervalMs?: number;
    rand?: RandomFn;
    wsHub: WsHub | null;
    commentaryWorker: CommentaryWorker | null;
    llm: LLMService;
    pushService: WebPushService | null;
    onMatchCompleted?: (matchId: string, state: MatchState) => Promise<void> | void;
    autoRestartOnComplete?: boolean;
  }) {
    this.db = options.db;
    this.matchId = options.matchId ?? 'demo';
    this.intervalMs = options.intervalMs ?? 6000;
    this.rand = options.rand ?? Math.random;
    this.wsHub = options.wsHub;
    this.commentaryWorker = options.commentaryWorker;
    this.llm = options.llm;
    this.pushService = options.pushService;
    this.onMatchCompleted = options.onMatchCompleted;
    this.autoRestartOnComplete = options.autoRestartOnComplete ?? true;
  }

  private buildMatchConfig(row: {
    team_a_id?: string | null;
    team_b_id?: string | null;
    venue_id?: string | null;
    competition_id?: string | null;
    stage?: string | null;
    fixture_no?: number | null;
  }): MatchConfig {
    const teamA = getTeamById(row.team_a_id || 'MI');
    const teamB = getTeamById(row.team_b_id || 'RCB');
    const venue = getVenueById(row.venue_id || 'chinnaswamy');
    return {
      teamA,
      teamB,
      venueId: venue.id,
      venueName: venue.name,
      competitionId: row.competition_id ?? undefined,
      stage: row.stage ?? undefined,
      fixtureNo: row.fixture_no ?? undefined,
    };
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.nextTickAt = Date.now() + this.intervalMs;
    this.scheduleNext();
  }

  public stop(): void {
    this.running = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private scheduleNext(): void {
    if (!this.running) return;
    const delay = Math.max(0, this.nextTickAt - Date.now());
    this.timer = setTimeout(() => {
      if (!this.running) return;
      this.nextTickAt += this.intervalMs;
      // Avoid burst catch-up if event loop stalled briefly
      if (this.nextTickAt < Date.now()) {
        this.nextTickAt = Date.now() + this.intervalMs;
      }
      if (!this.ticking) {
        this.ticking = true;
        void this.step(1)
          .catch(() => {
            // Logged lightly; never crash timer loop
          })
          .finally(() => {
            this.ticking = false;
            this.scheduleNext();
          });
      } else {
        this.scheduleNext();
      }
    }, delay);
    this.timer.unref?.();
  }

  /**
   * Single-writer queue shared by timer and POST /api/matches/:id/simulate.
   * Ensures no overlapping ticks or concurrent seq races within this process.
   */
  public step(count = 1, explicitDeliveries?: DeliveryInput[]): Promise<{
    balls: PublicBallMessage[];
    state: MatchState;
  }> {
    const task = this.writerChain.then(() => this.runBatch(count, explicitDeliveries));
    this.writerChain = task.catch(() => undefined);
    return task;
  }

  public async loadCurrentState(targetMatchId = this.matchId): Promise<{
    cycle: number;
    lastSeq: number;
    config: MatchConfig;
    state: MatchState;
    balls: BallRecord[];
  }> {
    const matchRes = await this.db.query<{
      id: string;
      current_cycle: number;
      last_seq: number;
      team_a_id: string | null;
      team_b_id: string | null;
      venue_id: string | null;
      competition_id: string | null;
      stage: string | null;
      fixture_no: number | null;
    }>(
      `SELECT id, current_cycle, last_seq, team_a_id, team_b_id, venue_id, competition_id, stage, fixture_no
       FROM matches WHERE id = $1`,
      [targetMatchId],
    );

    const match = matchRes.rows[0];
    if (!match) {
      throw new Error(`Match ${targetMatchId} not found`);
    }

    const config = this.buildMatchConfig(match);
    const ballsRes = await this.db.query<SimulatorRow>(
      `SELECT ${BALL_SELECT_SQL}
       FROM balls
       WHERE match_id = $1 AND cycle = $2
       ORDER BY seq ASC`,
      [targetMatchId, match.current_cycle],
    );

    const balls = ballsRes.rows.map((r) =>
      rowToBallRecord(r, config.teamA.shortName, config.teamB.shortName),
    );
    const state = deriveScoreboard(targetMatchId, Number(match.current_cycle), balls, config);
    return {
      cycle: Number(match.current_cycle),
      lastSeq: Number(match.last_seq),
      config,
      state,
      balls,
    };
  }

  public async getBallsSince(matchId: string, sinceSeq: number): Promise<PublicBallMessage[]> {
    const matchRes = await this.db.query<{
      team_a_id: string | null;
      team_b_id: string | null;
      venue_id: string | null;
      competition_id: string | null;
      stage: string | null;
      fixture_no: number | null;
    }>(
      'SELECT team_a_id, team_b_id, venue_id, competition_id, stage, fixture_no FROM matches WHERE id = $1',
      [matchId],
    );
    const config = this.buildMatchConfig(matchRes.rows[0] ?? {});

    const res = await this.db.query<SimulatorRow>(
      `SELECT ${BALL_SELECT_SQL}
       FROM balls
       WHERE match_id = $1 AND seq > $2
       ORDER BY seq ASC`,
      [matchId, sinceSeq],
    );
    if (res.rows.length === 0) return [];

    const cycles = Array.from(new Set(res.rows.map((r) => Number(r.cycle))));
    const stateByCycle = new Map<number, MatchState>();
    for (const c of cycles) {
      const cBallsRes = await this.db.query<SimulatorRow>(
        `SELECT ${BALL_SELECT_SQL}
         FROM balls
         WHERE match_id = $1 AND cycle = $2
         ORDER BY seq ASC`,
        [matchId, c],
      );
      stateByCycle.set(
        c,
        deriveScoreboard(
          matchId,
          c,
          cBallsRes.rows.map((r) =>
            rowToBallRecord(r, config.teamA.shortName, config.teamB.shortName),
          ),
          config,
        ),
      );
    }

    return res.rows.map((row) => {
      const ball = rowToBallRecord(row, config.teamA.shortName, config.teamB.shortName);
      const st = stateByCycle.get(ball.cycle) ?? createInitialState(matchId, ball.cycle, config);
      return toPublicBallMessage(ball, st);
    });
  }

  public async getBallsBetween(
    matchId: string,
    afterSeq: number,
    beforeSeq: number,
  ): Promise<PublicBallMessage[]> {
    const all = await this.getBallsSince(matchId, afterSeq);
    return all.filter((b) => b.seq < beforeSeq);
  }

  private async runBatch(
    count: number,
    explicitDeliveries?: DeliveryInput[],
  ): Promise<{ balls: PublicBallMessage[]; state: MatchState }> {
    const emitted: PublicBallMessage[] = [];
    let latestState: MatchState | null = null;

    for (let i = 0; i < count; i += 1) {
      const delivery = explicitDeliveries?.[i] ?? generateRandomDelivery(this.rand);
      const outcome = await this.writeOneBall(delivery);
      emitted.push(outcome.publicMsg);
      latestState = outcome.state;

      // Invariant 1: Ball is already committed to DB before broadcast happens!
      if (this.wsHub) {
        this.wsHub.broadcast(this.matchId, outcome.publicMsg);
      }

      // Non-blocking background side effects (Invariant 6: never delay ball write/broadcast)
      if (this.commentaryWorker) {
        this.commentaryWorker.enqueue(outcome.ball);
      }
      if (this.pushService && outcome.ball.isWicket) {
        this.pushService.enqueueWicket(outcome.ball);
      }

      if (outcome.state.overJustEnded) {
        const overInfo = outcome.state.overJustEnded;
        void scoreOverPredictions(this.db, this.wsHub, {
          matchId: this.matchId,
          cycle: outcome.ball.cycle,
          innings: overInfo.innings,
          over: overInfo.over,
          actualRuns: overInfo.runs,
        }).catch(() => undefined);
      }

      if (outcome.state.inningsJustEnded) {
        const endedInn = outcome.state.inningsJustEnded;
        const innState = endedInn === 1 ? outcome.state.innings1 : outcome.state.innings2;
        const lastBowledOver = Math.max(1, innState.overSummaries.length);
        void voidUnbowledOvers(this.db, {
          matchId: this.matchId,
          cycle: outcome.ball.cycle,
          innings: endedInn,
          lastBowledOver,
        }).catch(() => undefined);

        void generateAndBroadcastInningsSummary(this.db, this.wsHub, this.llm, {
          matchId: this.matchId,
          cycle: outcome.ball.cycle,
          innings: endedInn,
          inningsState: innState,
        }).catch(() => undefined);
      }

      if (outcome.prunedCycleCutoff !== null) {
        void this.db
          .query('DELETE FROM balls WHERE match_id = $1 AND cycle < $2', [
            this.matchId,
            outcome.prunedCycleCutoff,
          ])
          .catch(() => undefined);
      }

      if (outcome.state.status === 'completed' && this.onMatchCompleted) {
        await Promise.resolve(this.onMatchCompleted(this.matchId, outcome.state)).catch(() => undefined);
        if (!this.autoRestartOnComplete) break;
      }
    }

    if (!latestState) {
      const loaded = await this.loadCurrentState();
      latestState = loaded.state;
    }

    return { balls: emitted, state: latestState };
  }

  private async writeOneBall(delivery: DeliveryInput): Promise<{
    ball: BallRecord;
    publicMsg: PublicBallMessage;
    state: MatchState;
    prunedCycleCutoff: number | null;
  }> {
    return this.db.transaction(async (client) => {
      // Lock the match row (same lock used by predictions!)
      const matchRes = await client.query<{
        id: string;
        current_cycle: number;
        last_seq: number;
        status: string;
        team_a_id: string | null;
        team_b_id: string | null;
        venue_id: string | null;
        competition_id: string | null;
        stage: string | null;
        fixture_no: number | null;
        hold_until: string | null;
      }>(
        `SELECT id, current_cycle, last_seq, status, team_a_id, team_b_id, venue_id, competition_id, stage, fixture_no, hold_until
         FROM matches WHERE id = $1 FOR UPDATE`,
        [this.matchId],
      );
      const match = matchRes.rows[0];
      if (!match) {
        throw new Error(`Match ${this.matchId} not found`);
      }

      const config = this.buildMatchConfig(match);
      let cycle = Number(match.current_cycle);
      const nextSeq = Number(match.last_seq) + 1;

      const ballsRes = await client.query<SimulatorRow>(
        `SELECT ${BALL_SELECT_SQL}
         FROM balls
         WHERE match_id = $1 AND cycle = $2
         ORDER BY seq ASC`,
        [this.matchId, cycle],
      );

      let state = deriveScoreboard(
        this.matchId,
        cycle,
        ballsRes.rows.map((r) =>
          rowToBallRecord(r, config.teamA.shortName, config.teamB.shortName),
        ),
        config,
      );
      let prunedCycleCutoff: number | null = null;

      // If previous match cycle completed, start a brand-new cycle immediately without resetting seq!
      if (state.status === 'completed') {
        cycle += 1;
        state = createInitialState(this.matchId, cycle, config);
        if (cycle > KEEP_CYCLES) {
          prunedCycleCutoff = cycle - KEEP_CYCLES + 1;
        }
      }

      const applied = applyDelivery(state, delivery, nextSeq);
      state = applied.state;
      const ball = applied.ball;

      await client.query(
        `INSERT INTO balls (
          match_id, seq, cycle, innings, over_no, ball_in_over, legal_ball_no,
          batter, non_striker, bowler, batter_runs, extra_type, extra_runs,
          total_runs, is_legal, is_wicket, wicket_kind, dismissed_batter,
          score_runs, score_wickets, score_overs, template_commentary,
          delivery_type, line, length, speed_kph, shot, field_area, fielder,
          end_of_over_summary, win_prob_team_a, win_prob_team_b, win_prob_delta_a
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7,
          $8, $9, $10, $11, $12, $13,
          $14, $15, $16, $17, $18,
          $19, $20, $21, $22,
          $23, $24, $25, $26, $27, $28, $29,
          $30, $31, $32, $33
        )`,
        [
          ball.matchId,
          ball.seq,
          ball.cycle,
          ball.innings,
          ball.over,
          ball.ball,
          ball.legalBallNo,
          ball.batter,
          ball.nonStriker,
          ball.bowler,
          ball.batterRuns,
          ball.extraType,
          ball.extraRuns,
          ball.totalRuns,
          ball.isLegal,
          ball.isWicket,
          ball.wicketKind,
          ball.dismissedBatter,
          ball.scoreRuns,
          ball.scoreWickets,
          ball.scoreOvers,
          ball.commentary,
          ball.details?.deliveryType ?? null,
          ball.details?.line ?? null,
          ball.details?.length ?? null,
          ball.details?.speedKph ?? null,
          ball.details?.shot ?? null,
          ball.details?.fieldArea ?? null,
          ball.details?.fielder ?? null,
          ball.overSummary ?? null,
          ball.winProbability?.teamA ?? null,
          ball.winProbability?.teamB ?? null,
          ball.winProbability?.deltaA ?? null,
        ],
      );

      // Update match pointer atomically inside same transaction
      await client.query(
        `UPDATE matches
         SET status = $2,
             current_cycle = $3,
             current_innings = $4,
             next_open_cycle = $5,
             next_open_innings = $6,
             next_open_over = $7,
             last_seq = $8,
             updated_at = NOW()
         WHERE id = $1`,
        [
          this.matchId,
          state.status,
          cycle,
          state.currentInnings,
          state.openPrediction.cycle,
          state.openPrediction.innings,
          state.openPrediction.over,
          nextSeq,
        ],
      );

      const publicMsg = toPublicBallMessage(ball, state);
      return { ball, publicMsg, state, prunedCycleCutoff };
    });
  }
}
