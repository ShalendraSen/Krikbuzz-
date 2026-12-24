import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createTestHarness } from './helpers.js';
import { createInitialState, applyDelivery } from '../server/src/engine/matchEngine.js';

describe('Fix 1: prediction open pointers across over 20, early chases, and 3 full cycles', () => {
  let h: Awaited<ReturnType<typeof createTestHarness>>;
  let fanToken = '';

  beforeAll(async () => {
    h = await createTestHarness();
    const login = await fetch(`${h.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'fan@test.local', password: 'FanPassword123!' }),
    }).then((r) => r.json());
    fanToken = login.token;
  });

  afterAll(async () => {
    await h.close();
  });

  it('(a) during innings 1 over 20, openPrediction is 2.1 (not 1.20) and accepts prediction for 2.1', async () => {
    // Bowl 19 overs (114 legal balls) + 1 ball of over 20 (115 balls total)
    const dots = Array.from({ length: 115 }, () => ({ batterRuns: 0 }));
    await h.simulator.step(115, dots);

    const mRes = await fetch(`${h.baseUrl}/api/matches`).then((r) => r.json());
    expect(mRes.matches[0].openPrediction.innings).toBe(2);
    expect(mRes.matches[0].openPrediction.over).toBe(1);

    // 1.20 must be 409
    const r120 = await fetch(`${h.baseUrl}/api/matches/demo/predictions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${fanToken}` },
      body: JSON.stringify({ innings: 1, over: 20, bucket: '0-5' }),
    });
    expect(r120.status).toBe(409);

    // 2.1 must be 201
    const r21 = await fetch(`${h.baseUrl}/api/matches/demo/predictions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${fanToken}` },
      body: JSON.stringify({ innings: 2, over: 1, bucket: '0-5' }),
    });
    expect(r21.status).toBe(201);
  });

  it('(b) opens 1.1 for next cycle during innings 2 over 20 and after early chase across 3 full cycles', async () => {
    // Pure engine check for 3 full cycles (including early chase)
    let state = createInitialState('demo', 1);
    for (let cycle = 1; cycle <= 3; cycle += 1) {
      if (cycle > 1) {
        state = createInitialState('demo', cycle);
      }
      // Innings 1: 114 balls (19 overs) + 1 ball (into over 20)
      for (let i = 0; i < 115; i += 1) {
        state = applyDelivery(state, { batterRuns: 1 }, i + 1).state;
      }
      expect(state.openPrediction.innings).toBe(2);
      expect(state.openPrediction.over).toBe(1);

      // Finish innings 1 (5 more balls)
      for (let i = 0; i < 5; i += 1) {
        state = applyDelivery(state, { batterRuns: 0 }, 200 + i).state;
      }
      expect(state.status).toBe('innings_break');
      expect(state.openPrediction.innings).toBe(2);
      expect(state.openPrediction.over).toBe(1);

      if (cycle === 2) {
        // Early chase completed in over 1
        while (state.status !== 'completed') {
          state = applyDelivery(state, { batterRuns: 6 }, 500).state;
        }
        expect(state.openPrediction.innings).toBe(1);
        expect(state.openPrediction.over).toBe(1);
        expect((state.openPrediction as any).cycle).toBe(cycle + 1);
      } else {
        // Bowl into innings 2 over 20 (115 balls of 0 runs)
        for (let i = 0; i < 115; i += 1) {
          state = applyDelivery(state, { batterRuns: 0 }, 300 + i).state;
        }
        expect(state.openPrediction.innings).toBe(1);
        expect(state.openPrediction.over).toBe(1);
        expect((state.openPrediction as any).cycle).toBe(cycle + 1);
      }
    }

    // Real DB check: finish cycle 1 innings 1 (5 dots -> target 115), then chase early with 6s -> cycle 1 completed
    await h.simulator.step(5, Array.from({ length: 5 }, () => ({ batterRuns: 0 })));
    // Wait: innings 1 had 115 dots -> target 1! First ball of innings 2 with 1 run completes chase immediately!
    await h.simulator.step(1, [{ batterRuns: 1 }]);

    const afterChase = await fetch(`${h.baseUrl}/api/matches`).then((r) => r.json());
    expect(afterChase.matches[0].status).toBe('completed');
    expect(afterChase.matches[0].openPrediction.innings).toBe(1);
    expect(afterChase.matches[0].openPrediction.over).toBe(1);

    // Must be able to predict 1.1 for cycle 2 BEFORE cycle 2's first ball!
    const predC2 = await fetch(`${h.baseUrl}/api/matches/demo/predictions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${fanToken}` },
      body: JSON.stringify({ innings: 1, over: 1, bucket: '6-10' }),
    });
    expect(predC2.status).toBe(201);
    const bodyC2 = await predC2.json();
    expect(bodyC2.prediction.cycle).toBe(2);

    // Start cycle 2 with ball 1 (now cycle 2, innings 1, over 1 is locked -> open is 1.2)
    await h.simulator.step(1, [{ batterRuns: 4 }]);
    const afterStart = await fetch(`${h.baseUrl}/api/matches`).then((r) => r.json());
    expect(afterStart.matches[0].cycle).toBe(2);
    expect(afterStart.matches[0].openPrediction.innings).toBe(1);
    expect(afterStart.matches[0].openPrediction.over).toBe(2);
  });
});
