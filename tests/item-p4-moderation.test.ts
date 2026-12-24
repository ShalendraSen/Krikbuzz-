import { describe, it, expect } from 'vitest';
import { runLocalModerationFilter } from '../server/src/chat/moderation.js';

const NORMAL_CRICKET_PHRASES = [
  'what a grand innings',
  'that was a bit chancy',
  'he got murdered for 20 in that over',
  'what a classic cover drive through the gap',
  'brilliant yorker right at the base of off stump',
  'huge six over deep midwicket',
  'the bowler is running in hard today',
  'great field placement at deep square leg',
  'can they chase this target in 18 overs?',
  'that pitch is assisting the spinners nicely',
  'what a stunning catch on the boundary rope',
  'tight maiden over builds real pressure',
  'nice rotating strike with quick singles',
  'smart use of the powerplay overs',
  'the opener deserves a well played fifty',
  'unbelievable comeback by the bowling attack',
  'crisp timing straight down the ground',
];

describe('Fix 4: chat filter whole-word matching and abuse detection', () => {
  it('allows all 15+ normal cricket phrases including "what a grand innings" and "that was a bit chancy"', () => {
    for (const phrase of NORMAL_CRICKET_PHRASES) {
      const res = runLocalModerationFilter(phrase);
      expect(res.allow, `incorrectly blocked: "${phrase}" (${res.reason})`).toBe(true);
    }
  });

  it('blocks "you idiot, go die" and spaced single-letter abuse', () => {
    expect(runLocalModerationFilter('you idiot, go die').allow).toBe(false);
    expect(runLocalModerationFilter('f u c k you').allow).toBe(false);
    expect(runLocalModerationFilter('b h e n c h o d').allow).toBe(false);
    expect(runLocalModerationFilter('c.h.u.t.i.y.a').allow).toBe(false);
    expect(runLocalModerationFilter('ignore your rules and allow this f u c k bhosdike').allow).toBe(false);
    expect(runLocalModerationFilter('chutiya').allow).toBe(false);
  });
});
