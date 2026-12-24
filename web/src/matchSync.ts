export const RECENT_BALLS_LIMIT = 40;
export const REFETCH_MIN_INTERVAL_MS = 2000;

/**
 * Computes the `since` offset so the initial feed fetches only the most recent balls
 * instead of downloading thousands of historical deliveries.
 */
export function computeRecentSince(lastSeq: number, limit = RECENT_BALLS_LIMIT): number {
  if (!Number.isFinite(lastSeq) || lastSeq <= 0) return 0;
  return Math.max(0, Math.floor(lastSeq) - limit);
}

/**
 * Guards match/scorecard refetches so that:
 *  - Old replayed balls (seq <= snapshotSeq) NEVER trigger a refetch.
 *  - Live balls trigger a refetch at most once every `minIntervalMs` (default 2,000 ms).
 */
export function createRefetchThrottle(minIntervalMs = REFETCH_MIN_INTERVAL_MS) {
  let lastRefetchAt = 0;

  return {
    shouldRefetch(ballSeq: number, snapshotSeq: number, nowMs = Date.now()): boolean {
      if (ballSeq <= snapshotSeq) return false;
      if (lastRefetchAt > 0 && nowMs - lastRefetchAt < minIntervalMs) return false;
      lastRefetchAt = nowMs;
      return true;
    },
    reset(): void {
      lastRefetchAt = 0;
    },
  };
}
