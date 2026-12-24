import { DELIVERY_PROBABILITIES } from './deliveryGenerator.js';
import { TEAM_A, TEAM_B } from './teams.js';
import type { MatchState, WinProbability } from './types.js';

const MAX_BALLS = 120;
const MAX_WICKETS = 10;
const MAX_RUNS = 280; // covers realistic T20 totals cleanly

const R_STRIDE = MAX_RUNS + 1;
const W_STRIDE = MAX_WICKETS + 1;
const BW_STRIDE = R_STRIDE * W_STRIDE;

// Pre-split outcomes from the exact single source of truth
const ILLEGAL_OUTCOMES = DELIVERY_PROBABILITIES.filter((o) => !o.legal);
const LEGAL_OUTCOMES = DELIVERY_PROBABILITIES.filter((o) => o.legal);

let chaseTable: Float32Array | null = null;
let inn1Table: Float32Array | null = null;

function idx(ballsLeft: number, wicketsLeft: number, runsKey: number): number {
  return ballsLeft * BW_STRIDE + wicketsLeft * R_STRIDE + runsKey;
}

/**
 * Innings 2 DP: P(chasing team wins | ballsLeft, wicketsLeft, runsNeeded).
 * Ties (runsNeeded === 1 at terminal state) count as 0.5 so teamA + teamB === 100.
 * Illegal deliveries (wides & no-balls) reduce runsNeeded by >= 1 while keeping ballsLeft unchanged,
 * so iterating runsNeeded ascending from 1..MAX_RUNS solves the exact DP with zero cycles.
 */
function ensureTables(): { w2: Float32Array; w1: Float32Array } {
  if (chaseTable && inn1Table) {
    return { w2: chaseTable, w1: inn1Table };
  }

  const totalSize = (MAX_BALLS + 1) * W_STRIDE * R_STRIDE;
  const w2 = new Float32Array(totalSize);

  // Base cases: b = 0 or w = 0
  for (let b = 0; b <= MAX_BALLS; b += 1) {
    for (let w = 0; w <= MAX_WICKETS; w += 1) {
      w2[idx(b, w, 0)] = 1.0; // Target reached
      if (b === 0 || w === 0) {
        w2[idx(b, w, 1)] = 0.5; // Scores level -> Tie
        // runsNeeded >= 2 stays 0.0 (team 1 wins)
      }
    }
  }

  for (let b = 1; b <= MAX_BALLS; b += 1) {
    const bPrevBase = (b - 1) * BW_STRIDE;
    const bCurrBase = b * BW_STRIDE;

    for (let w = 1; w <= MAX_WICKETS; w += 1) {
      const currRow = bCurrBase + w * R_STRIDE;
      const prevRowSameW = bPrevBase + w * R_STRIDE;
      const prevRowDropW = bPrevBase + (w - 1) * R_STRIDE;

      for (let r = 1; r <= MAX_RUNS; r += 1) {
        let prob = 0;
        // Illegal deliveries (wide/no-ball): ballsLeft unchanged, runsNeeded strictly drops
        for (let i = 0; i < ILLEGAL_OUTCOMES.length; i += 1) {
          const o = ILLEGAL_OUTCOMES[i];
          const nextR = r - o.runs;
          prob += o.prob * (nextR <= 0 ? 1.0 : w2[currRow + nextR]);
        }
        // Legal deliveries: ballsLeft decreases by 1
        for (let i = 0; i < LEGAL_OUTCOMES.length; i += 1) {
          const o = LEGAL_OUTCOMES[i];
          const nextR = r - o.runs;
          if (nextR <= 0) {
            prob += o.prob;
          } else {
            const targetRow = o.wicket ? prevRowDropW : prevRowSameW;
            prob += o.prob * w2[targetRow + nextR];
          }
        }
        w2[currRow + r] = prob;
      }
    }
  }

  /**
   * Innings 1 DP: P(team 2 / chasing team wins | ballsLeft, wicketsLeft, currentRuns).
   * At terminal states (b=0 or w=0), target = currentRuns + 1, so P(team 2 wins) = w2[MAX_BALLS, MAX_WICKETS, target].
   * Since runs strictly increase on wides/no-balls, iterating currentRuns downward from MAX_RUNS..0 is exact.
   */
  const w1 = new Float32Array(totalSize);
  const fullChaseBase = idx(MAX_BALLS, MAX_WICKETS, 0);

  for (let b = 0; b <= MAX_BALLS; b += 1) {
    for (let w = 0; w <= MAX_WICKETS; w += 1) {
      if (b === 0 || w === 0) {
        const base = idx(b, w, 0);
        for (let s = 0; s <= MAX_RUNS; s += 1) {
          const target = Math.min(MAX_RUNS, s + 1);
          w1[base + s] = w2[fullChaseBase + target];
        }
      }
    }
  }

  for (let b = 1; b <= MAX_BALLS; b += 1) {
    const bPrevBase = (b - 1) * BW_STRIDE;
    const bCurrBase = b * BW_STRIDE;

    for (let w = 1; w <= MAX_WICKETS; w += 1) {
      const currRow = bCurrBase + w * R_STRIDE;
      const prevRowSameW = bPrevBase + w * R_STRIDE;
      const prevRowDropW = bPrevBase + (w - 1) * R_STRIDE;

      for (let s = MAX_RUNS; s >= 0; s -= 1) {
        let prob = 0;
        for (let i = 0; i < ILLEGAL_OUTCOMES.length; i += 1) {
          const o = ILLEGAL_OUTCOMES[i];
          const nextS = Math.min(MAX_RUNS, s + o.runs);
          prob += o.prob * w1[currRow + nextS];
        }
        for (let i = 0; i < LEGAL_OUTCOMES.length; i += 1) {
          const o = LEGAL_OUTCOMES[i];
          const nextS = Math.min(MAX_RUNS, s + o.runs);
          const targetRow = o.wicket ? prevRowDropW : prevRowSameW;
          prob += o.prob * w1[targetRow + nextS];
        }
        w1[currRow + s] = prob;
      }
    }
  }

  chaseTable = w2;
  inn1Table = w1;
  return { w2, w1 };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function computeTeam2WinChance(params: {
  innings: 1 | 2;
  runs: number;
  wickets: number;
  legalBalls: number;
  target: number | null;
  status?: 'live' | 'innings_break' | 'completed';
}): number {
  const { w1, w2 } = ensureTables();
  const ballsLeft = Math.max(0, Math.min(MAX_BALLS, MAX_BALLS - params.legalBalls));
  const wicketsLeft = Math.max(0, Math.min(MAX_WICKETS, MAX_WICKETS - params.wickets));

  if (params.innings === 1 || params.status === 'innings_break') {
    if (params.status === 'innings_break' && params.target !== null) {
      const r = Math.max(0, Math.min(MAX_RUNS, params.target));
      return w2[idx(MAX_BALLS, MAX_WICKETS, r)];
    }
    const s = Math.max(0, Math.min(MAX_RUNS, params.runs));
    return w1[idx(ballsLeft, wicketsLeft, s)];
  }

  // Innings 2
  const target = params.target ?? 1;
  const needed = target - params.runs;
  if (needed <= 0) return 1.0;
  if (ballsLeft === 0 || wicketsLeft === 0) {
    return needed === 1 ? 0.5 : 0.0;
  }
  if (needed > MAX_RUNS) return 0.0;
  return w2[idx(ballsLeft, wicketsLeft, needed)];
}

export function computeWinProbability(
  state: MatchState,
  prevProbA: number | null = null,
): WinProbability {
  const teamA = state.config?.teamA ?? TEAM_A;
  const teamB = state.config?.teamB ?? TEAM_B;
  let probTeamB = 0.5;

  if (state.status === 'completed') {
    if (state.winner === teamA.name) probTeamB = 0.0;
    else if (state.winner === teamB.name) probTeamB = 1.0;
    else probTeamB = 0.5; // Tie
  } else if (state.status === 'innings_break') {
    probTeamB = computeTeam2WinChance({
      innings: 1,
      runs: state.innings1.runs,
      wickets: state.innings1.wickets,
      legalBalls: state.innings1.legalBalls,
      target: state.target,
      status: 'innings_break',
    });
  } else {
    const inn = state.currentInnings === 1 ? state.innings1 : state.innings2;
    probTeamB = computeTeam2WinChance({
      innings: state.currentInnings,
      runs: inn.runs,
      wickets: inn.wickets,
      legalBalls: inn.legalBalls,
      target: state.target,
      status: state.status,
    });
  }

  const pctB = round1(Math.max(0, Math.min(100, probTeamB * 100)));
  const pctA = round1(100 - pctB);
  const deltaA = prevProbA !== null ? round1(pctA - prevProbA) : 0;
  const deltaB = round1(-deltaA);

  return {
    teamA: pctA,
    teamB: pctB,
    teamAShort: teamA.shortName,
    teamBShort: teamB.shortName,
    teamAName: teamA.name,
    teamBName: teamB.name,
    deltaA,
    deltaB,
  };
}
