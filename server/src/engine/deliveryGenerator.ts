import type { DeliveryInput, WicketKind } from './types.js';

export type RandomFn = () => number;

export function createSeededRandom(seed: number): RandomFn {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

export function generateRandomDelivery(rand: RandomFn = Math.random): DeliveryInput {
  const r = rand();
  // Extras (~7% combined)
  if (r < 0.03) {
    return { batterRuns: 0, extraType: 'wide', extraRuns: rand() < 0.15 ? 2 : 1 };
  }
  if (r < 0.045) {
    const bat = rand() < 0.2 ? 4 : rand() < 0.5 ? 1 : 0;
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
  // Normal scoring distribution tuned for lively T20 (~8.5 RPO)
  const s = rand();
  if (s < 0.32) return { batterRuns: 0 };
  if (s < 0.66) return { batterRuns: 1 };
  if (s < 0.78) return { batterRuns: 2 };
  if (s < 0.80) return { batterRuns: 3 };
  if (s < 0.92) return { batterRuns: 4 };
  return { batterRuns: 6 };
}
