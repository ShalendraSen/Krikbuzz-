import { describe, it, expect } from 'vitest';
import {
  generateBallDetails,
  generateRichTemplateCommentary,
  resetCommentaryHistory,
} from '../server/src/engine/commentaryGenerator.js';
import { TEAM_A, TEAM_B } from '../server/src/engine/teams.js';
import { createInitialState, applyDelivery } from '../server/src/engine/matchEngine.js';
import { validateBallCommentaryLine } from '../server/src/ai/guardrails.js';
import { createTestHarness } from './helpers.js';

describe('Step 2: realistic ball details, rich commentary, and updated guardrails', () => {
  it('generates style-consistent delivery details for pace vs spin and valid bowling-team fielders', () => {
    const pace = generateBallDetails({
      seq: 1,
      bowler: 'Jasprit Bumrah',
      bowlingTeamName: TEAM_A.name,
      batterRuns: 4,
      extraType: null,
      isWicket: false,
      wicketKind: null,
    });
    expect(pace.speedKph).toBeGreaterThanOrEqual(118);
    expect(pace.speedKph).toBeLessThanOrEqual(148);

    const spin = generateBallDetails({
      seq: 2,
      bowler: 'Suyash Sharma',
      bowlingTeamName: TEAM_B.name,
      batterRuns: 1,
      extraType: null,
      isWicket: false,
      wicketKind: null,
    });
    expect(spin.speedKph).toBeGreaterThanOrEqual(78);
    expect(spin.speedKph).toBeLessThanOrEqual(99);

    const caught = generateBallDetails({
      seq: 7,
      bowler: 'Jasprit Bumrah',
      bowlingTeamName: TEAM_A.name,
      batterRuns: 0,
      extraType: null,
      isWicket: true,
      wicketKind: 'caught',
    });
    expect(caught.fielder).toBeTruthy();
    expect(TEAM_A.batters).toContain(caught.fielder);
    expect(caught.fielder).not.toBe('Jasprit Bumrah');
  });

  it('produces at least 8 unique variations per outcome and never repeats back-to-back', () => {
    resetCommentaryHistory();
    const seen = new Set<string>();
    let prev = '';
    for (let i = 1; i <= 20; i += 1) {
      const details = generateBallDetails({
        seq: i,
        bowler: 'Jasprit Bumrah',
        bowlingTeamName: TEAM_A.name,
        batterRuns: 4,
        extraType: null,
        isWicket: false,
        wicketKind: null,
      });
      const text = generateRichTemplateCommentary({
        seq: i,
        innings: 2,
        over: 17,
        ball: 1,
        battingTeam: TEAM_B.name,
        batter: 'Virat Kohli',
        bowler: 'Jasprit Bumrah',
        batterRuns: 4,
        extraType: null,
        extraRuns: 0,
        totalRuns: 4,
        isWicket: false,
        wicketKind: null,
        dismissedBatter: null,
        scoreRuns: 160,
        scoreWickets: 3,
        target: 171,
        legalBalls: 96,
        details,
      });
      expect(text).not.toBe(prev);
      expect(text).toContain('RCB need 11 more from 24 balls.');
      prev = text;
      seen.add(text);
    }
    expect(seen.size).toBeGreaterThanOrEqual(8);
  });

  it('adds end-of-over summary on over completion and persists ball details to DB', async () => {
    let state = createInitialState('demo', 1);
    let last = null;
    for (let i = 1; i <= 6; i += 1) {
      const res = applyDelivery(state, { batterRuns: 1 }, i);
      state = res.state;
      last = res.ball;
    }
    expect(last!.overSummary).toContain('End of over 1');
    expect(last!.details?.speedKph).toBeGreaterThan(0);

    const h = await createTestHarness();
    try {
      await h.simulator.step(1, [{ batterRuns: 4 }]);
      const loaded = await h.simulator.getBallsSince('demo', 0);
      expect(loaded[0].details?.deliveryType).toBeTruthy();
      expect(loaded[0].details?.speedKph).toBeGreaterThan(0);
    } finally {
      await h.close();
    }
  });

  it('guardrails allow FOUR/SIX only when true, accept ball details & 350 chars, reject false claims', () => {
    const fourBall = {
      over: 1,
      ball: 2,
      batter: 'Virat Kohli',
      bowler: 'Jasprit Bumrah',
      runs: 4,
      batterRuns: 4,
      extraType: null,
      extraRuns: 0,
      scoreRuns: 10,
      scoreWickets: 0,
      speedKph: 138,
      target: 171,
      ballsLeft: 24,
    };

    expect(
      validateBallCommentaryLine(
        'Jasprit Bumrah to Virat Kohli, FOUR! Full on the pads at 138 kph, Kohli whips it past deep square leg. Need 161 from 24 balls.',
        fourBall,
      ),
    ).toBe(true);

    // False SIX on a 4-run ball must be rejected
    expect(
      validateBallCommentaryLine('Jasprit Bumrah to Virat Kohli, SIX! Full at 138 kph!', fourBall),
    ).toBe(false);

    // False FOUR on a 1-run ball must be rejected
    expect(
      validateBallCommentaryLine('Jasprit Bumrah to Virat Kohli, FOUR! 1 run.', {
        ...fourBall,
        runs: 1,
        batterRuns: 1,
      }),
    ).toBe(false);

    // Up to 350 characters allowed, >350 rejected
    const longValid = `Virat Kohli cracks 4 off Jasprit Bumrah at 138 kph, ${'great shot '.repeat(22).trim()}.`;
    expect(longValid.length).toBeGreaterThan(260);
    expect(longValid.length).toBeLessThanOrEqual(350);
    expect(validateBallCommentaryLine(longValid, fourBall)).toBe(true);
    expect(validateBallCommentaryLine('a'.repeat(351), fourBall)).toBe(false);
  });
});
