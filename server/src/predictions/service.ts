import type { DbDatabase } from '../db/types.js';
import { HttpError } from '../errors.js';
import type { WsHub } from '../ws/hub.js';

export type PredictionBucket = '0-5' | '6-10' | '11+';

const BUCKET_INDEX: Record<PredictionBucket, number> = {
  '0-5': 0,
  '6-10': 1,
  '11+': 2,
};

export function bucketForRuns(runs: number): PredictionBucket {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function scorePredictionBucket(
  predicted: PredictionBucket,
  actualRuns: number,
): { points: number; isCorrect: boolean; actualBucket: PredictionBucket } {
  const actualBucket = bucketForRuns(actualRuns);
  const diff = Math.abs(BUCKET_INDEX[predicted] - BUCKET_INDEX[actualBucket]);
  if (diff === 0) return { points: 10, isCorrect: true, actualBucket };
  if (diff === 1) return { points: 3, isCorrect: false, actualBucket };
  return { points: 0, isCorrect: false, actualBucket };
}

export interface LeaderboardEntry {
  rank: number;
  userId: number;
  name: string;
  points: number;
  correct: number;
  total: number;
}

export async function createPrediction(
  db: DbDatabase,
  params: {
    userId: number;
    matchId: string;
    innings: 1 | 2;
    over: number;
    bucket: PredictionBucket;
  },
) {
  return db.transaction(async (client) => {
    // Lock the exact same match row the simulator locks (atomic lock check!)
    const matchRes = await client.query<{
      id: string;
      status: string;
      current_cycle: number;
      current_innings: number;
      next_open_cycle: number;
      next_open_innings: number;
      next_open_over: number;
    }>(
      `SELECT id, status, current_cycle, current_innings, next_open_cycle, next_open_innings, next_open_over
       FROM matches
       WHERE id = $1
       FOR UPDATE`,
      [params.matchId],
    );

    const match = matchRes.rows[0];
    if (!match) {
      throw new HttpError(404, 'MATCH_NOT_FOUND', 'Match not found');
    }

    const openCycle = Number(match.next_open_cycle ?? match.current_cycle);

    // Only the next over that has not started (openPrediction) is accepted
    // (When a chase ends early, openPrediction points to next cycle's innings 1 over 1.)
    if (params.innings !== match.next_open_innings || params.over !== match.next_open_over) {
      throw new HttpError(
        409,
        'OVER_LOCKED',
        `Over ${params.innings}.${params.over} is locked. Currently open: innings ${match.next_open_innings}, over ${match.next_open_over}.`,
      );
    }

    // Double check no ball exists for this over in the open cycle
    const ballCheck = await client.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt
       FROM balls
       WHERE match_id = $1 AND cycle = $2 AND innings = $3 AND over_no = $4`,
      [params.matchId, openCycle, params.innings, params.over],
    );
    if (Number(ballCheck.rows[0]?.cnt ?? 0) > 0) {
      throw new HttpError(409, 'OVER_LOCKED', 'This over has already started.');
    }

    // Check duplicate prediction inside transaction
    const existing = await client.query<{ id: string }>(
      `SELECT id FROM predictions
       WHERE user_id = $1 AND match_id = $2 AND cycle = $3 AND innings = $4 AND over_no = $5`,
      [params.userId, params.matchId, openCycle, params.innings, params.over],
    );
    if (existing.rows.length > 0) {
      throw new HttpError(409, 'ALREADY_PREDICTED', 'You have already predicted this over.');
    }

    try {
      const insert = await client.query<{
        id: string | number;
        user_id: string | number;
        match_id: string;
        cycle: number;
        innings: number;
        over_no: number;
        bucket: PredictionBucket;
        created_at: string;
      }>(
        `INSERT INTO predictions (user_id, match_id, cycle, innings, over_no, bucket)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, user_id, match_id, cycle, innings, over_no, bucket, created_at`,
        [params.userId, params.matchId, openCycle, params.innings, params.over, params.bucket],
      );
      const row = insert.rows[0];
      return {
        id: Number(row.id),
        userId: Number(row.user_id),
        matchId: row.match_id,
        cycle: row.cycle,
        innings: row.innings as 1 | 2,
        over: row.over_no,
        bucket: row.bucket,
        createdAt: String(row.created_at),
      };
    } catch (err: unknown) {
      const pgErr = err as { code?: string };
      if (pgErr.code === '23505') {
        throw new HttpError(409, 'ALREADY_PREDICTED', 'You have already predicted this over.');
      }
      throw err;
    }
  });
}

export async function getLeaderboard(
  db: DbDatabase,
  matchId: string,
  cycle?: number,
): Promise<{ cycle: number; leaderboard: LeaderboardEntry[] }> {
  let targetCycle = cycle;
  if (targetCycle === undefined) {
    const m = await db.query<{ current_cycle: number }>(
      'SELECT current_cycle FROM matches WHERE id = $1',
      [matchId],
    );
    if (!m.rows[0]) {
      throw new HttpError(404, 'MATCH_NOT_FOUND', 'Match not found');
    }
    targetCycle = m.rows[0].current_cycle;
  }

  const res = await db.query<{
    user_id: string | number;
    name: string;
    points: string | number;
    correct: string | number;
    total: string | number;
  }>(
    `SELECT
       p.user_id,
       u.name,
       COALESCE(SUM(CASE WHEN p.scored_at IS NOT NULL AND NOT p.voided THEN p.points ELSE 0 END), 0) AS points,
       COALESCE(SUM(CASE WHEN p.scored_at IS NOT NULL AND NOT p.voided AND p.is_correct THEN 1 ELSE 0 END), 0) AS correct,
       COALESCE(SUM(CASE WHEN p.scored_at IS NOT NULL AND NOT p.voided THEN 1 ELSE 0 END), 0) AS total
     FROM predictions p
     JOIN users u ON u.id = p.user_id
     WHERE p.match_id = $1 AND p.cycle = $2 AND p.scored_at IS NOT NULL AND NOT p.voided
     GROUP BY p.user_id, u.name
     ORDER BY points DESC, correct DESC, total ASC, u.name ASC`,
    [matchId, targetCycle],
  );

  const leaderboard: LeaderboardEntry[] = [];
  let rank = 0;
  let prevKey = '';
  res.rows.forEach((row, idx) => {
    const points = Number(row.points);
    const correct = Number(row.correct);
    const total = Number(row.total);
    const key = `${points}:${correct}`;
    if (key !== prevKey) {
      rank = idx + 1;
      prevKey = key;
    }
    leaderboard.push({
      rank,
      userId: Number(row.user_id),
      name: row.name,
      points,
      correct,
      total,
    });
  });

  return { cycle: targetCycle, leaderboard };
}

export async function scoreOverPredictions(
  db: DbDatabase,
  wsHub: WsHub | null,
  params: {
    matchId: string;
    cycle: number;
    innings: 1 | 2;
    over: number;
    actualRuns: number;
  },
): Promise<number> {
  const scoredResults = await db.transaction(async (client) => {
    // Only score predictions that have NOT been scored yet (idempotent across restarts!)
    const pending = await client.query<{
      id: string | number;
      user_id: string | number;
      bucket: PredictionBucket;
    }>(
      `SELECT id, user_id, bucket
       FROM predictions
       WHERE match_id = $1 AND cycle = $2 AND innings = $3 AND over_no = $4 AND scored_at IS NULL
       FOR UPDATE`,
      [params.matchId, params.cycle, params.innings, params.over],
    );

    if (pending.rows.length === 0) return [];

    const results: Array<{
      userId: number;
      bucket: string;
      points: number;
      isCorrect: boolean;
    }> = [];

    for (const row of pending.rows) {
      const scored = scorePredictionBucket(row.bucket, params.actualRuns);
      await client.query(
        `UPDATE predictions
         SET actual_runs = $1, points = $2, is_correct = $3, voided = FALSE, scored_at = NOW()
         WHERE id = $4 AND scored_at IS NULL`,
        [params.actualRuns, scored.points, scored.isCorrect, row.id],
      );
      results.push({
        userId: Number(row.user_id),
        bucket: row.bucket,
        points: scored.points,
        isCorrect: scored.isCorrect,
      });
    }

    return results;
  });

  if (scoredResults.length > 0 && wsHub) {
    wsHub.broadcast(params.matchId, {
      type: 'prediction_result',
      matchId: params.matchId,
      cycle: params.cycle,
      innings: params.innings,
      over: params.over,
      actualRuns: params.actualRuns,
      results: scoredResults,
    });
    const lb = await getLeaderboard(db, params.matchId, params.cycle);
    wsHub.broadcast(params.matchId, {
      type: 'leaderboard',
      matchId: params.matchId,
      cycle: params.cycle,
      leaderboard: lb.leaderboard,
    });
  }

  return scoredResults.length;
}

export async function voidUnbowledOvers(
  db: DbDatabase,
  params: {
    matchId: string;
    cycle: number;
    innings: 1 | 2;
    lastBowledOver: number;
  },
): Promise<number> {
  const res = await db.query(
    `UPDATE predictions
     SET voided = TRUE, scored_at = NOW()
     WHERE match_id = $1 AND cycle = $2 AND innings = $3 AND over_no > $4 AND scored_at IS NULL`,
    [params.matchId, params.cycle, params.innings, params.lastBowledOver],
  );
  return res.rowCount;
}

export async function getUserPredictions(
  db: DbDatabase,
  userId: number,
  matchId: string,
  cycle: number,
) {
  const res = await db.query<{
    id: string | number;
    innings: number;
    over_no: number;
    bucket: PredictionBucket;
    actual_runs: number | null;
    points: number | null;
    is_correct: boolean | null;
    voided: boolean;
    scored_at: string | null;
    created_at: string;
  }>(
    `SELECT id, innings, over_no, bucket, actual_runs, points, is_correct, voided, scored_at, created_at
     FROM predictions
     WHERE user_id = $1 AND match_id = $2 AND cycle = $3
     ORDER BY innings DESC, over_no DESC`,
    [userId, matchId, cycle],
  );
  return res.rows.map((r) => ({
    id: Number(r.id),
    innings: r.innings as 1 | 2,
    over: r.over_no,
    bucket: r.bucket,
    actualRuns: r.actual_runs,
    points: r.points,
    isCorrect: r.is_correct,
    voided: r.voided,
    scored: r.scored_at !== null,
    createdAt: String(r.created_at),
  }));
}
