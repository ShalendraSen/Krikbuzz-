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

const DISALLOWED_NUMBER_OR_MILESTONE_WORDS = new Set([
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
  'twenty',
  'thirty',
  'forty',
  'fifty',
  'sixty',
  'seventy',
  'eighty',
  'ninety',
  'hundred',
  'hundreds',
  'thousand',
  'million',
  'dozen',
  'score',
  'century',
  'half-century',
  'halfcentury',
  'ton',
  'hat-trick',
  'hattrick',
  'fifer',
  'five-for',
  'fivefor',
  'milestone',
  'record',
]);

const ALLOWED_NON_PLAYER_CAPITALIZED = new Set([
  'i',
  'the',
  'a',
  'an',
  'what',
  'how',
  'who',
  'that',
  'this',
  'it',
  'he',
  'she',
  'they',
  'we',
  'now',
  'then',
  'over',
  'ball',
  'dot',
  'wide',
  'wides',
  'no',
  'no-ball',
  'bye',
  'byes',
  'leg',
  'wicket',
  'wickets',
  'out',
  'caught',
  'bowled',
  'lbw',
  'stumped',
  'run',
  'runs',
  'boundary',
  'six',
  'four',
  'classic',
  'crisp',
  'great',
  'huge',
  'massive',
  'clean',
  'solid',
  'sharp',
  'lovely',
  'brilliant',
  'superb',
  'nice',
  'smart',
  'quick',
  'fine',
  'deep',
  'long',
  'mid',
  'off',
  'on',
  'square',
  'extra',
  'cover',
  'point',
  'slip',
  'gully',
  'third',
  'man',
  'mumbai',
  'indians',
  'mi',
  'bengaluru',
  'royal',
  'challengers',
  'rcb',
  'chinnaswamy',
  'innings',
]);

export function hasDisallowedNumberWordOrMilestone(candidate: string): boolean {
  const lower = candidate.toLowerCase();
  if (/\bhalf[\s-]century\b|\bhat[\s-]trick\b|\bfive[\s-]for\b|\bking pair\b|\bdouble hundred\b/.test(lower)) {
    return true;
  }
  const words = lower
    .replace(/[^a-z-\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  for (const w of words) {
    // Allow literal "Score 10/0" label at start of sentence / after period, NOT "brings up a score" milestone
    if (w === 'score') continue;
    if (DISALLOWED_NUMBER_OR_MILESTONE_WORDS.has(w)) {
      return true;
    }
  }
  return false;
}

/**
 * Verifies that `candidate` does not mention any person name other than the ones listed
 * in `allowedPlayers` (neither other roster players nor external players like "Joe Root" / "Dhoni").
 * Handles shared surnames (e.g. Rohit Sharma vs Jitesh Sharma vs Suyash Sharma):
 *  - Full-name check always rejects disallowed players sharing a surname with an allowed player.
 *  - First-name check rejects "Jitesh" or "Suyash" when only "Rohit Sharma" is allowed.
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

  // 1. Reject any known roster player not present in this ball's data (including shared surnames!)
  for (const known of ALL_PLAYER_NAMES) {
    const kl = known.toLowerCase();
    if (allowedLower.has(kl)) continue;
    if (new RegExp(`\\b${kl.replace(/\s+/g, '\\s+')}\\b`, 'i').test(candidate)) return false;
    const parts = kl.split(/\s+/);
    const firstName = parts[0];
    const lastName = parts[parts.length - 1];
    if (firstName && firstName.length >= 3 && !allowedTokens.has(firstName)) {
      if (new RegExp(`\\b${firstName}\\b`, 'i').test(candidate)) return false;
    }
    if (lastName && lastName.length >= 4 && !allowedTokens.has(lastName)) {
      if (new RegExp(`\\b${lastName}\\b`, 'i').test(candidate)) return false;
    }
  }

  // 2. Reject any two-word capitalized name ("Virat Kohli", "Rohit Sharma") not in allowedPlayers
  const fullNameMatches = candidate.match(/\b[A-Z][a-z]+\s+[A-Z][a-z]+\b/g) ?? [];
  for (const match of fullNameMatches) {
    const ml = match.toLowerCase();
    if (!allowedLower.has(ml)) {
      const parts = ml.split(/\s+/);
      if (parts.some((p) => !allowedTokens.has(p) && !ALLOWED_NON_PLAYER_CAPITALIZED.has(p))) {
        return false;
      }
    }
  }

  // 3. Reject single capitalized proper nouns mid-sentence (e.g. "like Dhoni off ...")
  const rawTokens = candidate.match(/[A-Za-z][A-Za-z'-]*/g) ?? [];
  for (let i = 0; i < rawTokens.length; i += 1) {
    const tok = rawTokens[i];
    // Skip ALL-CAPS exclamation words like "FOUR", "SIX", "WICKET"
    if (tok === tok.toUpperCase()) continue;
    if (!/^[A-Z][a-z]+$/.test(tok)) continue;
    const tl = tok.toLowerCase();
    if (allowedTokens.has(tl)) continue;
    if (ALLOWED_NON_PLAYER_CAPITALIZED.has(tl)) continue;
    // Even at index 0, reject unknown capitalized words that aren't in the allow-list (e.g. "Kohli hits 4")
    return false;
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

  const strictNums = new Set<number>([
    ball.over,
    ball.ball,
    ball.runs,
    ball.extraRuns,
    ball.scoreRuns,
    ball.scoreWickets,
    Number(`${ball.over}.${ball.ball}`),
  ]);
  if (!hasOnlyAllowedNumbers(trimmed, strictNums)) {
    return false;
  }

  if (hasDisallowedNumberWordOrMilestone(trimmed)) {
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
