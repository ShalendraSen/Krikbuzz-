import { describe, it, expect } from 'vitest';
import { validateBallCommentaryLine } from '../server/src/ai/guardrails.js';

const BALL = {
  over: 1,
  ball: 2,
  batter: 'Rohit Sharma',
  bowler: 'Bhuvneshwar Kumar',
  runs: 4,
  extraRuns: 0,
  scoreRuns: 10,
  scoreWickets: 0,
};

describe('Fix 6: strict commentary guardrails (unknown people, number words, milestones)', () => {
  it('accepts valid grounded commentary using only this ball batter, bowler, and numbers', () => {
    expect(validateBallCommentaryLine('Rohit Sharma cracks 4 off Bhuvneshwar Kumar, now 10/0.', BALL)).toBe(true);
    expect(validateBallCommentaryLine('Rohit Sharma drives Bhuvneshwar Kumar cleanly to the rope!', BALL)).toBe(true);
  });

  it('rejects any person name other than this ball batter and bowler (e.g. Virat Kohli, Jitesh Sharma, Dhoni)', () => {
    expect(validateBallCommentaryLine('Virat Kohli smashes it for 4!', BALL)).toBe(false);
    expect(validateBallCommentaryLine('Jitesh Sharma watches Rohit Sharma hit 4 off Bhuvneshwar Kumar.', BALL)).toBe(false);
    expect(validateBallCommentaryLine('Classic shot like Dhoni off Bhuvneshwar Kumar!', BALL)).toBe(false);
  });

  it('rejects number words and cricket milestones (e.g. fifty, century, hundred, hat-trick, dozen)', () => {
    expect(validateBallCommentaryLine('Rohit Sharma brings up a brilliant fifty!', BALL)).toBe(false);
    expect(validateBallCommentaryLine('What a century from Rohit Sharma off Bhuvneshwar Kumar!', BALL)).toBe(false);
    expect(validateBallCommentaryLine('Rohit Sharma reaches a half-century!', BALL)).toBe(false);
    expect(validateBallCommentaryLine('Rohit Sharma hits a hundred off Bhuvneshwar Kumar!', BALL)).toBe(false);
    expect(validateBallCommentaryLine('Bhuvneshwar Kumar completes a hat-trick!', BALL)).toBe(false);
    expect(validateBallCommentaryLine('Rohit Sharma scores twelve off Bhuvneshwar Kumar!', BALL)).toBe(false);
    expect(validateBallCommentaryLine('Rohit Sharma hits three off Bhuvneshwar Kumar!', BALL)).toBe(false);
  });
});
