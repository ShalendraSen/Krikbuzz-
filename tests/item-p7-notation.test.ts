import { describe, it, expect } from 'vitest';
import { createInitialState, applyDelivery } from '../server/src/engine/matchEngine.js';

describe('Fix 7: normal cricket over notation in text and singular bye/leg bye grammar', () => {
  it('displays "5.3" in commentary when scoreboard is "5.3 ov" while keeping ball.over = 6', () => {
    let state = createInitialState('demo', 1);
    // Bowl 5 full overs (30 balls) + 3 balls of over 6 = 33 legal balls
    let lastBall = null;
    for (let i = 1; i <= 33; i += 1) {
      const res = applyDelivery(state, { batterRuns: 1 }, i);
      state = res.state;
      lastBall = res.ball;
    }

    expect(lastBall!.over).toBe(6);
    expect(lastBall!.ball).toBe(3);
    expect(lastBall!.scoreOvers).toBe('5.3');
    expect(lastBall!.commentary.startsWith('5.3:')).toBe(true);
    expect(lastBall!.commentary.startsWith('6.3:')).toBe(false);
  });

  it('uses singular "1 bye" and "1 leg bye" (never "1 byes" or "1 leg byes")', () => {
    let state = createInitialState('demo', 1);
    const b1 = applyDelivery(state, { batterRuns: 0, extraType: 'bye', extraRuns: 1 }, 1);
    expect(b1.ball.commentary).toContain('1 bye ');
    expect(b1.ball.commentary).not.toContain('1 byes');

    const lb1 = applyDelivery(b1.state, { batterRuns: 0, extraType: 'leg_bye', extraRuns: 1 }, 2);
    expect(lb1.ball.commentary).toContain('1 leg bye ');
    expect(lb1.ball.commentary).not.toContain('1 leg byes');

    const b2 = applyDelivery(lb1.state, { batterRuns: 0, extraType: 'bye', extraRuns: 2 }, 3);
    expect(b2.ball.commentary).toContain('2 byes ');
  });
});
