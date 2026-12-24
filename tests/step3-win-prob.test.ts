import { describe, it, expect } from 'vitest';
import {
  computeTeam2WinChance,
  computeWinProbability,
} from '../server/src/engine/winProbability.js';
import { createInitialState, applyDelivery } from '../server/src/engine/matchEngine.js';
import { DELIVERY_PROBABILITIES } from '../server/src/engine/deliveryGenerator.js';
import { createTestHarness } from './helpers.js';

describe('Step 3: exact DP live win probability engine', () => {
  it('probabilities sum to 100 and delivery probability distribution sums to 1', () => {
    const sum = DELIVERY_PROBABILITIES.reduce((s, o) => s + o.prob, 0);
    expect(Math.abs(sum - 1)).toBeLessThan(1e-6);

    const state = createInitialState('demo', 1);
    const wp = computeWinProbability(state, null);
    expect(Math.round((wp.teamA + wp.teamB) * 10) / 10).toBe(100);
    expect(wp.teamAShort).toBe('MI');
    expect(wp.teamBShort).toBe('RCB');
    expect(wp.teamA + wp.teamB).toBeCloseTo(100, 1);
  });

  it('monotonicity in innings 2: fewer runs needed, more balls left, and more wickets left increase RCB win probability', () => {
    const hardChase = computeTeam2WinChance({ innings: 2, runs: 100, wickets: 5, legalBalls: 90, target: 180 });
    const easyChase = computeTeam2WinChance({ innings: 2, runs: 160, wickets: 5, legalBalls: 90, target: 180 });
    expect(easyChase).toBeGreaterThan(hardChase);

    const fewerWkts = computeTeam2WinChance({ innings: 2, runs: 150, wickets: 8, legalBalls: 90, target: 180 });
    const moreWkts = computeTeam2WinChance({ innings: 2, runs: 150, wickets: 2, legalBalls: 90, target: 180 });
    expect(moreWkts).toBeGreaterThan(fewerWkts);

    const lessBalls = computeTeam2WinChance({ innings: 2, runs: 150, wickets: 3, legalBalls: 110, target: 180 });
    const moreBalls = computeTeam2WinChance({ innings: 2, runs: 150, wickets: 3, legalBalls: 80, target: 180 });
    expect(moreBalls).toBeGreaterThan(lessBalls);
  });

  it('handles terminal wins (100/0) and ties (50/50)', () => {
    let state = createInitialState('demo', 1);
    // MI bowled out for 6 -> target 7
    state = applyDelivery(state, { batterRuns: 6 }, 1).state;
    for (let i = 2; i <= 11; i += 1) {
      state = applyDelivery(state, { batterRuns: 0, isWicket: true, wicketKind: 'bowled' }, i).state;
    }

    // Tie scenario: RCB scores 6 and loses all 10 wickets
    let tieState = applyDelivery(state, { batterRuns: 6 }, 12).state;
    for (let i = 13; i <= 22; i += 1) {
      tieState = applyDelivery(tieState, { batterRuns: 0, isWicket: true, wicketKind: 'bowled' }, i).state;
    }
    expect(tieState.status).toBe('completed');
    expect(tieState.winner).toBe('Tie');
    expect(tieState.winProbability?.teamA).toBe(50);
    expect(tieState.winProbability?.teamB).toBe(50);

    // Win scenario: RCB scores 6 then 4 -> wins by 10 wickets -> 0 / 100
    let winState = applyDelivery(state, { batterRuns: 6 }, 12).state;
    winState = applyDelivery(winState, { batterRuns: 4 }, 13).state;
    expect(winState.status).toBe('completed');
    expect(winState.winProbability?.teamA).toBe(0);
    expect(winState.winProbability?.teamB).toBe(100);
  });

  it('persists winProbability per ball so replay returns the exact same value and delta', async () => {
    const h = await createTestHarness();
    try {
      const stepped = await h.simulator.step(3, [
        { batterRuns: 6 },
        { batterRuns: 0, isWicket: true, wicketKind: 'bowled' },
        { batterRuns: 0, extraType: 'wide', extraRuns: 1 },
      ]);
      const replayed = await h.simulator.getBallsSince('demo', 0);
      expect(replayed.length).toBe(3);

      for (let i = 0; i < 3; i += 1) {
        expect(replayed[i].winProbability?.teamA).toBe(stepped.balls[i].winProbability?.teamA);
        expect(replayed[i].winProbability?.teamB).toBe(stepped.balls[i].winProbability?.teamB);
        expect(replayed[i].winProbability?.deltaA).toBe(stepped.balls[i].winProbability?.deltaA);
      }
      // Six increases MI win %, wicket decreases MI win %
      expect(stepped.balls[0].winProbability!.deltaA).toBeGreaterThan(0);
      expect(stepped.balls[1].winProbability!.deltaA).toBeLessThan(0);

      const mRes = await fetch(`${h.baseUrl}/api/matches`).then((r) => r.json());
      expect(mRes.matches[0].winProbability.teamA).toBe(stepped.balls[2].winProbability?.teamA);
    } finally {
      await h.close();
    }
  });
});
