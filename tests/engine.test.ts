import { describe, it, expect } from 'vitest';
import {
  applyDelivery,
  createInitialState,
  deriveScoreboard,
} from '../server/src/engine/matchEngine.js';
import { createSeededRandom, generateRandomDelivery } from '../server/src/engine/deliveryGenerator.js';
import type { BallRecord } from '../server/src/engine/types.js';
import { createTestHarness } from './helpers.js';

describe('Phase 3: match engine and simulator', () => {
  it('handles wides, no-balls, byes, and leg-byes with exact batter/bowler credit', () => {
    let state = createInitialState('demo', 1);

    // Wide (1): no legal ball, no batter ball, bowler concedes 1
    let res = applyDelivery(state, { batterRuns: 0, extraType: 'wide', extraRuns: 1 }, 1);
    state = res.state;
    expect(state.innings1.legalBalls).toBe(0);
    expect(state.innings1.runs).toBe(1);
    expect(state.innings1.extras.wides).toBe(1);
    expect(state.innings1.batters[0].balls).toBe(0);
    expect(state.innings1.bowlers[0].runsConceded).toBe(1);

    // No-ball + 4 off bat: no legal ball, batter gets 4 runs & 1 ball, bowler concedes 5
    res = applyDelivery(state, { batterRuns: 4, extraType: 'no_ball', extraRuns: 1 }, 2);
    state = res.state;
    expect(state.innings1.legalBalls).toBe(0);
    expect(state.innings1.runs).toBe(6);
    expect(state.innings1.extras.noBalls).toBe(1);
    expect(state.innings1.batters[0].runs).toBe(4);
    expect(state.innings1.batters[0].balls).toBe(1);
    expect(state.innings1.bowlers[0].runsConceded).toBe(6);

    // Bye (2): legal ball, NOT charged to bowler
    res = applyDelivery(state, { batterRuns: 0, extraType: 'bye', extraRuns: 2 }, 3);
    state = res.state;
    expect(state.innings1.legalBalls).toBe(1);
    expect(state.innings1.runs).toBe(8);
    expect(state.innings1.extras.byes).toBe(2);
    expect(state.innings1.bowlers[0].runsConceded).toBe(6);

    // Leg-bye (1): legal ball, NOT charged to bowler, rotates strike
    const strikerBefore = state.innings1.striker;
    res = applyDelivery(state, { batterRuns: 0, extraType: 'leg_bye', extraRuns: 1 }, 4);
    state = res.state;
    expect(state.innings1.legalBalls).toBe(2);
    expect(state.innings1.runs).toBe(9);
    expect(state.innings1.extras.legByes).toBe(1);
    expect(state.innings1.bowlers[0].runsConceded).toBe(6);
    expect(state.innings1.striker).not.toBe(strikerBefore);
  });

  it('ends innings on 10 wickets (all out) and switches to innings break', () => {
    let state = createInitialState('demo', 1);
    for (let i = 1; i <= 10; i += 1) {
      const res = applyDelivery(state, { batterRuns: 0, isWicket: true, wicketKind: 'bowled' }, i);
      state = res.state;
    }
    expect(state.innings1.wickets).toBe(10);
    expect(state.innings1.completed).toBe(true);
    expect(state.innings1.endReason).toBe('all_out');
    expect(state.status).toBe('innings_break');
    expect(state.target).toBe(1);
  });

  it('ends match immediately when target is chased in innings 2', () => {
    let state = createInitialState('demo', 1);
    // Innings 1: 10 wickets with 6 runs total -> target 7
    state = applyDelivery(state, { batterRuns: 6 }, 1).state;
    for (let i = 2; i <= 11; i += 1) {
      state = applyDelivery(state, { batterRuns: 0, isWicket: true, wicketKind: 'caught' }, i).state;
    }
    expect(state.target).toBe(7);

    // Innings 2: hit 4 then 4 -> 8 >= 7 -> chase completed
    state = applyDelivery(state, { batterRuns: 4 }, 12).state;
    state = applyDelivery(state, { batterRuns: 4 }, 13).state;
    expect(state.status).toBe('completed');
    expect(state.innings2.endReason).toBe('target_chased');
    expect(state.winner).toBe(state.innings2.battingTeam);
  });

  it('seeded full match scoreboard equals exact sum of stored balls and bowler rules hold', () => {
    const rand = createSeededRandom(42);
    let state = createInitialState('demo', 1);
    const balls: BallRecord[] = [];
    let seq = 0;

    while (state.status !== 'completed' && seq < 400) {
      seq += 1;
      const d = generateRandomDelivery(rand);
      const res = applyDelivery(state, d, seq);
      state = res.state;
      balls.push(res.ball);
    }

    expect(state.status).toBe('completed');
    const derived = deriveScoreboard('demo', 1, balls);

    const inn1Sum = balls.filter((b) => b.innings === 1).reduce((s, b) => s + b.totalRuns, 0);
    const inn2Sum = balls.filter((b) => b.innings === 2).reduce((s, b) => s + b.totalRuns, 0);
    expect(derived.innings1.runs).toBe(inn1Sum);
    expect(derived.innings2.runs).toBe(inn2Sum);

    // Max 4 overs per bowler & no bowler bowls two consecutive overs
    for (const inn of [derived.innings1, derived.innings2]) {
      for (const bw of inn.bowlers) {
        expect(bw.completedOvers).toBeLessThanOrEqual(4);
      }
      for (let i = 1; i < inn.overSummaries.length; i += 1) {
        expect(inn.overSummaries[i].bowler).not.toBe(inn.overSummaries[i - 1].bowler);
      }
    }
  });

  it('recovers state from stored balls without resetting seq across restart', async () => {
    const h = await createTestHarness();
    try {
      await h.simulator.step(5, [
        { batterRuns: 4 },
        { batterRuns: 1 },
        { batterRuns: 0, extraType: 'wide', extraRuns: 1 },
        { batterRuns: 6 },
        { batterRuns: 0, isWicket: true, wicketKind: 'bowled' },
      ]);
      const loaded = await h.simulator.loadCurrentState('demo');
      expect(loaded.lastSeq).toBe(5);
      expect(loaded.state.innings1.runs).toBe(12);
      expect(loaded.state.innings1.wickets).toBe(1);
      expect(loaded.state.innings1.overs).toBe('0.4');

      // Next ball continues seq at 6
      const next = await h.simulator.step(1, [{ batterRuns: 2 }]);
      expect(next.balls[0].seq).toBe(6);
      expect(next.balls[0].score.runs).toBe(14);
    } finally {
      await h.close();
    }
  });

  it('never numbers more than 6 balls in an over even with wides and no-balls', () => {
    let state = createInitialState('demo', 1);
    const deliveries = [
      { batterRuns: 0, extraType: 'wide' as const, extraRuns: 1 },
      { batterRuns: 1 },
      { batterRuns: 0, extraType: 'no_ball' as const, extraRuns: 1 },
      { batterRuns: 2 },
      { batterRuns: 0, extraType: 'wide' as const, extraRuns: 1 },
      { batterRuns: 0 },
      { batterRuns: 4 },
      { batterRuns: 1 },
      { batterRuns: 6 },
      { batterRuns: 1 }, // First legal ball of over 2
    ];

    const records = deliveries.map((d, idx) => {
      const res = applyDelivery(state, d, idx + 1);
      state = res.state;
      return res.ball;
    });

    const over1 = records.filter((b) => b.over === 1);
    for (const b of over1) {
      expect(b.ball).toBeGreaterThanOrEqual(0);
      expect(b.ball).toBeLessThanOrEqual(6);
      expect(b.commentary).not.toMatch(/1\.[789]/);
    }
    expect(over1.map((b) => b.ball)).toEqual([0, 1, 1, 2, 2, 3, 4, 5, 6]);
    expect(records[records.length - 1].over).toBe(2);
    expect(records[records.length - 1].ball).toBe(1);
    expect(records[records.length - 1].scoreOvers).toBe('1.1');
  });

  it('persists an opening wide (ball_in_over=0) to the database without violating check constraint', async () => {
    const h = await createTestHarness();
    try {
      const res = await h.simulator.step(1, [{ batterRuns: 0, extraType: 'wide', extraRuns: 1 }]);
      expect(res.balls[0].over).toBe(1);
      expect(res.balls[0].ball).toBe(0);
      expect(res.balls[0].extras.type).toBe('wide');
    } finally {
      await h.close();
    }
  });
});
