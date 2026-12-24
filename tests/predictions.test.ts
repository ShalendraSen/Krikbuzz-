import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createTestHarness } from './helpers.js';
import {
  scoreOverPredictions,
  scorePredictionBucket,
  voidUnbowledOvers,
} from '../server/src/predictions/service.js';

describe('Phase 5: predictions and leaderboard', () => {
  let h: Awaited<ReturnType<typeof createTestHarness>>;
  let fanToken = '';
  let fanId = 0;

  beforeAll(async () => {
    h = await createTestHarness();
    const login = await fetch(`${h.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'fan@test.local', password: 'FanPassword123!' }),
    }).then((r) => r.json());
    fanToken = login.token;
    fanId = login.user.id;
  });

  afterAll(async () => {
    await h.close();
  });

  it('scores all 9 bucket combinations correctly (10 exact, 3 adjacent, 0 otherwise)', () => {
    const matrix: Array<['0-5' | '6-10' | '11+', number, number]> = [
      ['0-5', 3, 10],
      ['0-5', 8, 3],
      ['0-5', 14, 0],
      ['6-10', 2, 3],
      ['6-10', 7, 10],
      ['6-10', 12, 3],
      ['11+', 4, 0],
      ['11+', 9, 3],
      ['11+', 18, 10],
    ];
    for (const [predicted, actualRuns, expected] of matrix) {
      expect(scorePredictionBucket(predicted, actualRuns).points).toBe(expected);
    }
  });

  it('20 identical concurrent requests create exactly 1 row (1x 201, 19x 409)', async () => {
    const reqs = Array.from({ length: 20 }, () =>
      fetch(`${h.baseUrl}/api/matches/demo/predictions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${fanToken}`,
        },
        body: JSON.stringify({ innings: 1, over: 1, bucket: '6-10' }),
      }),
    );
    const responses = await Promise.all(reqs);
    const statuses = responses.map((r) => r.status);
    expect(statuses.filter((s) => s === 201).length).toBe(1);
    expect(statuses.filter((s) => s === 409).length).toBe(19);

    const rows = await h.db.query<{ cnt: string }>(
      'SELECT COUNT(*)::text AS cnt FROM predictions WHERE user_id = $1 AND match_id = $2',
      [fanId, 'demo'],
    );
    expect(Number(rows.rows[0].cnt)).toBe(1);
  });

  it('returns 409 for a started over and scores over exactly once (restart safe)', async () => {
    // Bowl first ball of over 1 (locks over 1, opens over 2)
    await h.simulator.step(1, [{ batterRuns: 2 }]);

    const lockedRes = await fetch(`${h.baseUrl}/api/matches/demo/predictions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${fanToken}`,
      },
      body: JSON.stringify({ innings: 1, over: 1, bucket: '0-5' }),
    });
    expect(lockedRes.status).toBe(409);

    // Finish over 1 (5 more legal balls totaling 8 runs -> 6-10 bucket => 10 pts)
    await h.simulator.step(5, [
      { batterRuns: 1 },
      { batterRuns: 1 },
      { batterRuns: 2 },
      { batterRuns: 1 },
      { batterRuns: 1 },
    ]);

    // Give fire-and-forget scorer a moment
    await new Promise((r) => setTimeout(r, 150));

    // Re-run scorer simulating a restart — must score 0 additional rows
    const rescored = await scoreOverPredictions(h.db, h.wsHub, {
      matchId: 'demo',
      cycle: 1,
      innings: 1,
      over: 1,
      actualRuns: 8,
    });
    expect(rescored).toBe(0);

    const lb = await fetch(`${h.baseUrl}/api/matches/demo/leaderboard`).then((r) => r.json());
    expect(lb.leaderboard).toEqual([
      { rank: 1, userId: fanId, name: 'Demo Fan', points: 10, correct: 1, total: 1 },
    ]);
  });

  it('voids never-bowled overs when innings ends early', async () => {
    await h.db.query(
      `INSERT INTO predictions (user_id, match_id, cycle, innings, over_no, bucket)
       VALUES ($1, 'demo', 1, 1, 19, '6-10')`,
      [fanId],
    );
    const voided = await voidUnbowledOvers(h.db, {
      matchId: 'demo',
      cycle: 1,
      innings: 1,
      lastBowledOver: 12,
    });
    expect(voided).toBe(1);
    const row = await h.db.query<{ voided: boolean }>(
      'SELECT voided FROM predictions WHERE over_no = 19',
    );
    expect(row.rows[0].voided).toBe(true);
  });
});
