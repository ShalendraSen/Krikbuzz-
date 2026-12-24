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
  'full',
  'good',
  'length',
  'back',
  'short',
  'yorker',
  'slower',
  'cutter',
  'flighted',
  'arm',
  'quicker',
  'tossed',
  'flat',
  'dart',
  'drifter',
  'stock',
  'delivery',
  'outside',
  'pads',
  'stumps',
  'middle',
  'kph',
  'pure',
  'class',
  'sweet',
  'effortless',
  'power',
  'fearless',
  'disciplined',
  'controlled',
  'crucial',
  'huge',
  'big',
  'roar',
  'costly',
  'mistake',
  'extra',
  'siren',
  'sounds',
  'pressure',
  'shows',
  'strays',
  'loses',
  'radar',
  'oversteps',
  'called',
  'bonus',
  'kept',
  'low',
  'sneaks',
  'beats',
  'misfield',
  'clips',
  'thigh',
  'brushes',
  'hurried',
  'deflected',
  'batters',
  'cross',
  'watchful',
  'play',
  'building',
  'keeps',
  'scoreboard',
  'ticking',
  'soft',
  'hands',
  'tucked',
  'away',
  'easy',
  'single',
  'hard',
  'running',
  'placed',
  'neatly',
  'space',
  'exploits',
  'gap',
  'busy',
  'batting',
  'super',
  'outfield',
  'chase',
  'saves',
  'rope',
  'electric',
  'driven',
  'pulled',
  'timed',
  'exhausting',
  'dash',
  'right',
  'picked',
  'early',
  'steered',
  'clean',
  'swing',
  'too',
  'in',
  'slot',
  'departs',
  'walks',
  'need',
  'more',
  'from',
  'balls',
  'end',
  'of',
]);

export function hasDisallowedNumberWordOrMilestone(
  candidate: string,
  actualBatRuns?: number | null,
): boolean {
  const lower = candidate.toLowerCase();
  if (/\bhalf[\s-]century\b|\bhat[\s-]trick\b|\bfive[\s-]for\b|\bking pair\b|\bdouble hundred\b/.test(lower)) {
    return true;
  }
  const rawWords = candidate
    .replace(/[^A-Za-z-\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  for (const raw of rawWords) {
    // Allow FOUR only when actualBatRuns === 4, and SIX only when actualBatRuns === 6
    if (raw === 'FOUR' && actualBatRuns === 4) continue;
    if (raw === 'SIX' && actualBatRuns === 6) continue;
    const w = raw.toLowerCase();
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
export function hasOnlyAllowedPlayers(
  candidate: string,
  allowedPlayers: Set<string>,
  knownRoster: Iterable<string> = ALL_PLAYER_NAMES,
  extraAllowedWords: Iterable<string> = [],
): boolean {
  const allowedLower = new Set(Array.from(allowedPlayers).map((p) => p.toLowerCase()));
  const allowedTokens = new Set<string>();
  for (const p of allowedLower) {
    for (const part of p.split(/\s+/)) {
      if (part.length >= 2) allowedTokens.add(part);
    }
  }
  const extraAllowed = new Set(Array.from(extraAllowedWords).map((w) => w.toLowerCase()));

  // 1. Reject any known roster player not present in this ball's data (including shared surnames!)
  for (const known of knownRoster) {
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
      if (
        parts.some(
          (p) => !allowedTokens.has(p) && !ALLOWED_NON_PLAYER_CAPITALIZED.has(p) && !extraAllowed.has(p),
        )
      ) {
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
    if (extraAllowed.has(tl)) continue;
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
    batterRuns?: number | null;
    extraType?: string | null;
    extraRuns: number;
    scoreRuns: number;
    scoreWickets: number;
    speedKph?: number | null;
    fielder?: string | null;
    target?: number | null;
    ballsLeft?: number | null;
    rosterNames?: Iterable<string>;
    extraAllowedWords?: Iterable<string>;
  },
): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 350) return false;

  // Allow FOUR / SIX labels ONLY when the actual ball was a four or six off the bat
  const actualBatRuns =
    typeof ball.batterRuns === 'number'
      ? ball.batterRuns
      : ball.extraType
      ? 0
      : ball.runs;
  if (/\bFOUR\b/.test(trimmed) && actualBatRuns !== 4) {
    return false;
  }
  if (/\bSIX\b/.test(trimmed) && actualBatRuns !== 6) {
    return false;
  }

  const strictNums = new Set<number>([
    ball.over,
    Math.max(0, ball.over - 1),
    ball.ball,
    ball.runs,
    actualBatRuns,
    ball.extraRuns,
    ball.scoreRuns,
    ball.scoreWickets,
    Number(`${ball.over}.${ball.ball}`),
    Number(`${Math.max(0, ball.over - 1)}.${ball.ball}`),
  ]);
  if (typeof ball.speedKph === 'number' && Number.isFinite(ball.speedKph)) {
    strictNums.add(ball.speedKph);
  }
  if (typeof ball.target === 'number' && Number.isFinite(ball.target)) {
    strictNums.add(ball.target);
    const need = Math.max(0, ball.target - ball.scoreRuns);
    strictNums.add(need);
  }
  if (typeof ball.ballsLeft === 'number' && Number.isFinite(ball.ballsLeft)) {
    strictNums.add(ball.ballsLeft);
  }

  if (!hasOnlyAllowedNumbers(trimmed, strictNums)) {
    return false;
  }

  if (hasDisallowedNumberWordOrMilestone(trimmed, actualBatRuns)) {
    return false;
  }

  const allowedPlayers = new Set<string>([ball.batter, ball.bowler]);
  if (ball.fielder) allowedPlayers.add(ball.fielder);
  if (!hasOnlyAllowedPlayers(trimmed, allowedPlayers, ball.rosterNames, ball.extraAllowedWords)) {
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
