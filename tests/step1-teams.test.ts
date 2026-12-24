import { describe, it, expect } from 'vitest';
import { TEAM_A, TEAM_B, getBowlingStyle, MATCH_VENUE } from '../server/src/engine/teams.js';
import { createInitialState, applyDelivery } from '../server/src/engine/matchEngine.js';
import { validateBallCommentaryLine } from '../server/src/ai/guardrails.js';
import { answerMatchQuestion } from '../server/src/ai/askTools.js';
import { createDatabase, runMigrations, seedDatabase } from '../server/src/db/index.js';
import { loadConfig } from '../server/src/config.js';

describe('Step 1: MI vs RCB rosters, shared surnames (Sharma), and cycle rollover', () => {
  it('uses exact MI and RCB squads, bowling attacks, styles, and M. Chinnaswamy Stadium', () => {
    expect(TEAM_A.shortName).toBe('MI');
    expect(TEAM_A.name).toBe('Mumbai Indians');
    expect(TEAM_A.batters.length).toBe(11);
    expect(TEAM_A.captain).toBe('Rohit Sharma');
    expect(TEAM_A.wicketkeeper).toBe('Ryan Rickelton');
    expect(TEAM_A.bowlers).toEqual([
      'Jasprit Bumrah',
      'Arshdeep Singh',
      'Matheesha Pathirana',
      'Mitchell Santner',
      'Shardul Thakur',
      'Will Jacks',
    ]);

    expect(TEAM_B.shortName).toBe('RCB');
    expect(TEAM_B.name).toBe('Royal Challengers Bengaluru');
    expect(TEAM_B.batters.length).toBe(11);
    expect(TEAM_B.captain).toBe('Rajat Patidar');
    expect(TEAM_B.wicketkeeper).toBe('Jitesh Sharma');
    expect(TEAM_B.bowlers).toEqual([
      'Bhuvneshwar Kumar',
      'Josh Hazlewood',
      'Rasikh Dar',
      'Suyash Sharma',
      'Krunal Pandya',
      'Romario Shepherd',
    ]);

    expect(getBowlingStyle('Jasprit Bumrah')).toBe('pace');
    expect(getBowlingStyle('Mitchell Santner')).toBe('spin');
    expect(getBowlingStyle('Will Jacks')).toBe('spin');
    expect(getBowlingStyle('Suyash Sharma')).toBe('spin');
    expect(getBowlingStyle('Krunal Pandya')).toBe('spin');
    expect(getBowlingStyle('Romario Shepherd')).toBe('pace');
    expect(MATCH_VENUE).toContain('Chinnaswamy');
  });

  it('handles shared surname Sharma strictly in both guardrails and Ask', async () => {
    const ball = {
      over: 1,
      ball: 1,
      batter: 'Rohit Sharma',
      bowler: 'Suyash Sharma',
      runs: 4,
      extraRuns: 0,
      scoreRuns: 4,
      scoreWickets: 0,
    };

    // Both Rohit Sharma and Suyash Sharma are on this ball -> allowed
    expect(validateBallCommentaryLine('Rohit Sharma cracks 4 off Suyash Sharma!', ball)).toBe(true);
    // Jitesh Sharma shares surname Sharma but is NOT on this ball -> must be rejected
    expect(validateBallCommentaryLine('Jitesh Sharma watches Rohit Sharma hit 4!', ball)).toBe(false);
    expect(validateBallCommentaryLine('Jitesh appeals as Rohit Sharma hits 4!', ball)).toBe(false);

    // Ask disambiguates bare "Sharma"
    let state = createInitialState('demo', 1);
    state = applyDelivery(state, { batterRuns: 4 }, 1).state;
    const amb = await answerMatchQuestion('how did sharma do?', state, null);
    expect(amb.answer).toContain('Rohit Sharma');
    expect(amb.answer).toContain('Jitesh Sharma');
    expect(amb.answer).toContain('Suyash Sharma');

    // Full name resolves exact player
    const exact = await answerMatchQuestion('how many runs has Rohit Sharma scored?', state, null);
    expect(exact.answer).toContain('Rohit Sharma');
    expect(exact.answer).toContain('4 runs');
  });

  it('starts a new cycle without resetting seq when upgrading old team names', async () => {
    const cfg = loadConfig({ nodeEnv: 'test', usePglite: true });
    const db = await createDatabase(cfg);
    try {
      await runMigrations(db);
      await db.query(
        `INSERT INTO matches (id, title, team_a, team_b, status, current_cycle, current_innings, next_open_cycle, next_open_innings, next_open_over, last_seq)
         VALUES ('demo', 'Mumbai Mavericks vs Bengaluru Blazers', 'Mumbai Mavericks', 'Bengaluru Blazers', 'live', 3, 1, 3, 1, 4, 150)`,
      );

      await seedDatabase(db, cfg);

      const m = await db.query<{
        team_a: string;
        team_b: string;
        current_cycle: number;
        last_seq: number;
        next_open_cycle: number;
        next_open_innings: number;
        next_open_over: number;
      }>('SELECT team_a, team_b, current_cycle, last_seq, next_open_cycle, next_open_innings, next_open_over FROM matches WHERE id = $1', ['demo']);

      expect(m.rows[0].team_a).toBe('Mumbai Indians');
      expect(m.rows[0].team_b).toBe('Royal Challengers Bengaluru');
      expect(m.rows[0].current_cycle).toBe(4);
      expect(m.rows[0].last_seq).toBe(150); // seq NEVER resets!
      expect(m.rows[0].next_open_cycle).toBe(4);
      expect(m.rows[0].next_open_innings).toBe(1);
      expect(m.rows[0].next_open_over).toBe(1);
    } finally {
      await db.close();
    }
  });
});
