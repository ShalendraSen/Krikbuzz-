import { describe, it, expect } from 'vitest';
import { createInitialState, applyDelivery } from '../server/src/engine/matchEngine.js';
import { answerMatchQuestion, REFUSAL_MESSAGE } from '../server/src/ai/askTools.js';

function buildSampleState() {
  let state = createInitialState('demo', 1);
  // Aarav Sharma faces ball 1: 4 runs
  state = applyDelivery(state, { batterRuns: 4 }, 1).state;
  // Aarav faces ball 2: 6 runs
  state = applyDelivery(state, { batterRuns: 6 }, 2).state;
  // Aarav faces ball 3: 1 run (rotates strike to Rohan Kulkarni)
  state = applyDelivery(state, { batterRuns: 1 }, 3).state;
  // Rohan faces ball 4: 6 runs
  state = applyDelivery(state, { batterRuns: 6 }, 4).state;
  // Rohan faces ball 5: 6 runs
  state = applyDelivery(state, { batterRuns: 6 }, 5).state;
  // Rohan faces ball 6: wicket bowled
  state = applyDelivery(state, { batterRuns: 0, isWicket: true, wicketKind: 'bowled' }, 6).state;
  return state;
}

describe('Fix 5: Ask the match routing and player-level accuracy', () => {
  it('"how many runs has Aarav Sharma scored?" returns Aarav Sharma stats, not team score', async () => {
    const state = buildSampleState();
    const res = await answerMatchQuestion('how many runs has Aarav Sharma scored?', state, null);
    expect(res.tool).toBe('get_player_stats');
    expect(res.answer).toContain('Aarav Sharma');
    expect(res.answer).toContain('11 runs');
  });

  it('"what did Virat Kohli score?" (and lowercase) states he is not in either team', async () => {
    const state = buildSampleState();
    const r1 = await answerMatchQuestion('what did Virat Kohli score?', state, null);
    expect(r1.answer.toLowerCase()).toContain('virat kohli');
    expect(r1.answer.toLowerCase()).toMatch(/not in|neither|couldn't find/);

    const r2 = await answerMatchQuestion('what did virat kohli score?', state, null);
    expect(r2.answer.toLowerCase()).toContain('virat kohli');
    expect(r2.answer.toLowerCase()).toMatch(/not in|neither|couldn't find/);
  });

  it('"how many boundaries so far?" returns boundary count instead of refusing', async () => {
    const state = buildSampleState();
    const res = await answerMatchQuestion('how many boundaries so far?', state, null);
    expect(res.answer).not.toBe(REFUSAL_MESSAGE);
    expect(res.answer).toContain('4 boundaries');
    expect(res.answer).toContain('1 fours');
    expect(res.answer).toContain('3 sixes');
  });

  it('"how many wickets have fallen?" returns wickets count instead of refusing', async () => {
    const state = buildSampleState();
    const res = await answerMatchQuestion('how many wickets have fallen?', state, null);
    expect(res.answer).not.toBe(REFUSAL_MESSAGE);
    expect(res.answer).toMatch(/1 wicket/i);
  });

  it('"who has hit the most sixes?" returns the player (Rohan Kulkarni), not team totals', async () => {
    const state = buildSampleState();
    const res = await answerMatchQuestion('who has hit the most sixes?', state, null);
    expect(res.answer).not.toBe(REFUSAL_MESSAGE);
    expect(res.answer).toContain('Rohan Kulkarni');
    expect(res.answer).toContain('2');
  });
});
