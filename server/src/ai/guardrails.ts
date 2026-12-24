import { ALL_PLAYER_NAMES } from '../engine/teams.js';

/**
 * Extracts all numeric literals (integers and decimals) from a string.
 */
export function extractNumbers(text: string): number[] {
  const matches = text.match(/\d+(?:\.\d+)?/g);
  if (!matches) return [];
  return matches.map((m) => Number(m)).filter((n) => Number.isFinite(n));
}

/**
 * Verifies every number mentioned in `candidate` appears in `allowedNumbers`.
 */
export function hasOnlyAllowedNumbers(candidate: string, allowedNumbers: Set<number>): boolean {
  const found = extractNumbers(candidate);
  for (const num of found) {
    if (!allowedNumbers.has(num)) {
      return false;
    }
  }
  return true;
}

/**
 * Verifies that `candidate` does not mention any player name from the rosters
 * other than the ones listed in `allowedPlayers`. Also flags unknown capitalized full names
 * matching "First Last" pattern that aren't allowed.
 */
export function hasOnlyAllowedPlayers(candidate: string, allowedPlayers: Set<string>): boolean {
  const lower = candidate.toLowerCase();
  const allowedLower = new Set(Array.from(allowedPlayers).map((p) => p.toLowerCase()));
  const allowedTokens = new Set<string>();
  for (const p of allowedLower) {
    for (const part of p.split(/\s+/)) {
      if (part.length >= 2) allowedTokens.add(part);
    }
  }

  // Reject any known roster player not present in this ball's data
  for (const known of ALL_PLAYER_NAMES) {
    const kl = known.toLowerCase();
    if (allowedLower.has(kl)) continue;
    if (lower.includes(kl)) return false;
    const parts = kl.split(/\s+/);
    const lastName = parts[parts.length - 1];
    if (lastName && lastName.length >= 4 && !allowedTokens.has(lastName)) {
      const re = new RegExp(`\\b${lastName}\\b`, 'i');
      if (re.test(candidate)) return false;
    }
  }

  return true;
}

export function validateBallCommentaryLine(
  line: string,
  ball: {
    over: number;
    ball: number;
    batter: string;
    bowler: string;
    runs: number;
    extraRuns: number;
    scoreRuns: number;
    scoreWickets: number;
  },
): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 260) return false;

  const allowedNums = new Set<number>([
    ball.over,
    ball.ball,
    ball.runs,
    ball.extraRuns,
    ball.scoreRuns,
    ball.scoreWickets,
    0,
    1,
    2,
    4,
    6,
  ]);
  // Check numbers strictly: allow 0/1/2/4/6 only if actually relevant or part of ball data
  const strictNums = new Set<number>([
    ball.over,
    ball.ball,
    ball.runs,
    ball.extraRuns,
    ball.scoreRuns,
    ball.scoreWickets,
    Number(`${ball.over}.${ball.ball}`),
  ]);
  if (!hasOnlyAllowedNumbers(trimmed, strictNums) && !hasOnlyAllowedNumbers(trimmed, allowedNums)) {
    return false;
  }
  if (!hasOnlyAllowedNumbers(trimmed, strictNums)) {
    // Reject invented numbers (even small ones like 3, 5, 12, 100)
    return false;
  }

  const allowedPlayers = new Set<string>([ball.batter, ball.bowler]);
  if (!hasOnlyAllowedPlayers(trimmed, allowedPlayers)) {
    return false;
  }

  return true;
}

export function validateSummaryText(
  text: string,
  highlights: Array<{ value: string; numbers: number[] }>,
): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 800) return false;

  const allowedNums = new Set<number>();
  for (const h of highlights) {
    for (const n of h.numbers) allowedNums.add(n);
    for (const n of extractNumbers(h.value)) allowedNums.add(n);
  }
  return hasOnlyAllowedNumbers(trimmed, allowedNums);
}
