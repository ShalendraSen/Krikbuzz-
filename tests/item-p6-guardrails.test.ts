import { describe, it, expect } from 'vitest';
import { validateBallCommentaryLine } from '../server/src/ai/guardrails.js';

const BALL = {
  over: 1,
  ball: 2,
  batter: 'Aarav Sharma',
  bowler: 'Anirudh Rao',
  runs: 4,
  extraRuns: 0,
  scoreRuns: 10,
  scoreWickets: 0,
};

describe('Fix 6: strict commentary guardrails (unknown people, number words, milestones)', () => {
  it('accepts valid grounded commentary using only this ball batter, bowler, and numbers', () => {
    expect(validateBallCommentaryLine('Aarav Sharma cracks 4 off Anirudh Rao, now 10/0.', BALL)).toBe(true);
    expect(validateBallCommentaryLine('Aarav Sharma drives Anirudh Rao cleanly to the rope!', BALL)).toBe(true);
  });

  it('rejects any person name other than this ball batter and bowler (e.g. Virat Kohli)', () => {
    expect(validateBallCommentaryLine('Virat Kohli smashes it for 4!', BALL)).toBe(false);
    expect(validateBallCommentaryLine('Rohit Sharma watches Aarav Sharma hit 4 off Anirudh Rao.', BALL)).toBe(false);
    expect(validateBallCommentaryLine('Classic shot like Dhoni off Anirudh Rao!', BALL)).toBe(false);
  });

  it('rejects number words and cricket milestones (e.g. fifty, century, hundred, hat-trick, dozen)', () => {
    expect(validateBallCommentaryLine('Aarav Sharma brings up a brilliant fifty!', BALL)).toBe(false);
    expect(validateBallCommentaryLine('What a century from Aarav Sharma off Anirudh Rao!', BALL)).toBe(false);
    expect(validateBallCommentaryLine('Aarav Sharma reaches a half-century!', BALL)).toBe(false);
    expect(validateBallCommentaryLine('Aarav Sharma hits a hundred off Anirudh Rao!', BALL)).toBe(false);
    expect(validateBallCommentaryLine('Anirudh Rao completes a hat-trick!', BALL)).toBe(false);
    expect(validateBallCommentaryLine('Aarav Sharma scores twelve off Anirudh Rao!', BALL)).toBe(false);
    expect(validateBallCommentaryLine('Aarav Sharma hits three off Anirudh Rao!', BALL)).toBe(false);
  });
});
