import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createTestHarness } from './helpers.js';

describe('Fix 2: leaderboard totals points across all cycles of a match', () => {
  let h: Awaited<ReturnType<typeof createTestHarness>>;
  let fanId = 0;

  beforeAll(async () => {
    h = await createTestHarness();
    const login = await fetch(`${h.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'fan@test.local', password: 'FanPassword123!' }),
    }).then((r) => r.json());
    fanId = login.user.id;
  });

  afterAll(async () => {
    await h.close();
  });

  it('keeps scored predictions per cycle and sums points across cycles on GET /api/matches/:id/leaderboard', async () => {
    // Seed scored predictions in cycle 1 (10 pts) and cycle 2 (3 pts) while match is now in cycle 3
    await h.db.query(
      `INSERT INTO predictions (user_id, match_id, cycle, innings, over_no, bucket, actual_runs, points, is_correct, voided, scored_at)
       VALUES
         ($1, 'demo', 1, 1, 1, '6-10', 8, 10, TRUE, FALSE, NOW()),
         ($1, 'demo', 2, 1, 1, '0-5', 7, 3, FALSE, FALSE, NOW())`,
      [fanId],
    );
    await h.db.query('UPDATE matches SET current_cycle = 3 WHERE id = $1', ['demo']);

    const res = await fetch(`${h.baseUrl}/api/matches/demo/leaderboard`).then((r) => r.json());
    expect(res.leaderboard).toEqual([
      { rank: 1, userId: fanId, name: 'Demo Fan', points: 13, correct: 1, total: 2 },
    ]);
  });
});
