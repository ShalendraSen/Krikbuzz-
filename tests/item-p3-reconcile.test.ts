import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createTestHarness } from './helpers.js';

describe('Fix 3: reconcile unscored predictions on startup', () => {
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

  it('scores finished overs and voids never-bowled overs on startup reconciliation', async () => {
    // Bowl 1 full over (6 legal balls totaling 8 runs -> bucket 6-10)
    await h.simulator.step(6, [
      { batterRuns: 2 },
      { batterRuns: 1 },
      { batterRuns: 1 },
      { batterRuns: 2 },
      { batterRuns: 1 },
      { batterRuns: 1 },
    ]);

    // Insert unscored predictions simulating a crash right before fire-and-forget scoring ran:
    // - cycle 1, inn 1, over 1 (completed with 8 runs -> should score 10 pts!)
    // - cycle 1, inn 1, over 19 (never bowled; suppose cycle 1 already finished -> should void!)
    await h.db.query(
      `INSERT INTO predictions (user_id, match_id, cycle, innings, over_no, bucket)
       VALUES
         ($1, 'demo', 1, 1, 1, '6-10'),
         ($1, 'demo', 1, 1, 19, '0-5')`,
      [fanId],
    );
    // Advance match to cycle 2 so cycle 1 over 19 is clearly a finished/never-bowled past over
    await h.db.query('UPDATE matches SET current_cycle = 2 WHERE id = $1', ['demo']);

    const svc = await import('../server/src/predictions/service.js');
    expect(typeof (svc as any).reconcilePendingPredictions).toBe('function');

    await (svc as any).reconcilePendingPredictions(h.db, h.wsHub, 'demo');

    const rows = await h.db.query<{ over_no: number; points: number | null; voided: boolean; scored_at: string | null }>(
      'SELECT over_no, points, voided, scored_at FROM predictions WHERE match_id = $1 ORDER BY over_no ASC',
      ['demo'],
    );
    expect(rows.rows[0].over_no).toBe(1);
    expect(rows.rows[0].scored_at).not.toBeNull();
    expect(rows.rows[0].voided).toBe(false);
    expect(rows.rows[0].points).toBe(10);

    expect(rows.rows[1].over_no).toBe(19);
    expect(rows.rows[1].scored_at).not.toBeNull();
    expect(rows.rows[1].voided).toBe(true);
  });
});
