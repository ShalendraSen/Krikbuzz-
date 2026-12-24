import type { DeliveryInput, WicketKind } from './types.js';

export type RandomFn = () => number;

export interface DeliveryOutcomeProb {
  runs: number;
  wicket: boolean;
  legal: boolean;
  prob: number;
}

/**
 * Single source of truth for delivery probabilities shared by BOTH
 * the random simulator and the dynamic-programming win probability engine.
 */
export const DELIVERY_PROBABILITIES: DeliveryOutcomeProb[] = [
  // Extras (total 0.068)
  { runs: 1, wicket: false, legal: false, prob: 0.03 * 0.85 }, // wide 1
  { runs: 2, wicket: false, legal: false, prob: 0.03 * 0.15 }, // wide 2
  { runs: 1, wicket: false, legal: false, prob: 0.015 * 0.5 }, // no-ball + 0
  { runs: 2, wicket: false, legal: false, prob: 0.015 * 0.3 }, // no-ball + 1
  { runs: 5, wicket: false, legal: false, prob: 0.015 * 0.2 }, // no-ball + 4
  { runs: 1, wicket: false, legal: true, prob: 0.013 * 0.75 }, // leg-bye 1
  { runs: 2, wicket: false, legal: true, prob: 0.013 * 0.25 }, // leg-bye 2
  { runs: 1, wicket: false, legal: true, prob: 0.01 }, // bye 1
  // Wickets (0.055)
  { runs: 0, wicket: true, legal: true, prob: 0.055 },
  // Normal scoring (0.877)
  { runs: 0, wicket: false, legal: true, prob: 0.877 * 0.32 },
  { runs: 1, wicket: false, legal: true, prob: 0.877 * 0.34 },
  { runs: 2, wicket: false, legal: true, prob: 0.877 * 0.12 },
  { runs: 3, wicket: false, legal: true, prob: 0.877 * 0.02 },
  { runs: 4, wicket: false, legal: true, prob: 0.877 * 0.12 },
  { runs: 6, wicket: false, legal: true, prob: 0.877 * 0.08 },
];

export function createSeededRandom(seed: number): RandomFn {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

export function generateRandomDelivery(rand: RandomFn = Math.random): DeliveryInput {
  const r = rand();
  // Extras (~6.8% combined)
  if (r < 0.03) {
    return { batterRuns: 0, extraType: 'wide', extraRuns: rand() < 0.15 ? 2 : 1 };
  }
  if (r < 0.045) {
    const nb = rand();
    const bat = nb < 0.2 ? 4 : nb < 0.5 ? 1 : 0;
    return { batterRuns: bat, extraType: 'no_ball', extraRuns: 1 };
  }
  if (r < 0.058) {
    return { batterRuns: 0, extraType: 'leg_bye', extraRuns: rand() < 0.25 ? 2 : 1 };
  }
  if (r < 0.068) {
    return { batterRuns: 0, extraType: 'bye', extraRuns: 1 };
  }
  // Wickets (~5.5%)
  if (r < 0.123) {
    const kinds: WicketKind[] = ['caught', 'bowled', 'lbw', 'run_out', 'stumped'];
    const wkIdx = Math.floor(rand() * kinds.length);
    const wicketKind = kinds[wkIdx];
    return {
      batterRuns: 0,
      isWicket: true,
      wicketKind,
      dismissedBatter: wicketKind === 'run_out' && rand() < 0.35 ? 'non_striker' : 'striker',
    };
  }
  // Normal scoring distribution tuned for lively T20
  const s = rand();
  if (s < 0.32) return { batterRuns: 0 };
  if (s < 0.66) return { batterRuns: 1 };
  if (s < 0.78) return { batterRuns: 2 };
  if (s < 0.80) return { batterRuns: 3 };
  if (s < 0.92) return { batterRuns: 4 };
  return { batterRuns: 6 };
}
