import { withTimeout, type LLMProvider } from '../llm/types.js';

export interface LocalFilterResult {
  allow: boolean;
  reason: string;
}

const LEET_MAP: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '!': 'i',
  '3': 'e',
  '4': 'a',
  '@': 'a',
  '5': 's',
  '$': 's',
  '7': 't',
  '8': 'b',
  '9': 'g',
};

// English, Hindi & Hinglish abuse roots (matched after normalizing spacing & letter swaps)
const BLOCKED_EXACT_WORDS = new Set([
  'fuck',
  'fucking',
  'fucker',
  'shit',
  'asshole',
  'bitch',
  'bastard',
  'dick',
  'pussy',
  'cunt',
  'slut',
  'whore',
  'nigger',
  'faggot',
  'retard',
  'madarchod',
  'behenchod',
  'bhenchod',
  'mc',
  'bc',
  'chutiya',
  'chutiye',
  'chutia',
  'gandu',
  'gaandu',
  'harami',
  'haramzada',
  'kamina',
  'kamine',
  'kutta',
  'kutte',
  'saala',
  'sala',
  'randi',
  'bhosdi',
  'bhosdike',
  'bsdk',
  'lodu',
  'laudu',
  'lund',
  'jhatu',
  'suar',
  'ullu',
  'teri maa',
  'terimaa',
]);

// Compact forms checked against space-stripped text so "f u c k", "b h e n c h o d", "c.h.u.t.i.y.a" are caught
const BLOCKED_COMPACT_SUBSTRINGS = [
  'fuck',
  'bitch',
  'asshole',
  'bastard',
  'nigger',
  'faggot',
  'madarchod',
  'behenchod',
  'bhenchod',
  'chutiya',
  'chutiye',
  'bhosdik',
  'bhosdi',
  'haramzada',
  'gaandu',
  'gandu',
  'randi',
  'maderchod',
];

function normalizeText(input: string): { spaced: string; compact: string; tokens: string[] } {
  // Lowercase + replace leetspeak symbols
  let lowered = input.toLowerCase();
  let mapped = '';
  for (const ch of lowered) {
    mapped += LEET_MAP[ch] ?? ch;
  }

  // Collapse punctuation separators like f.u.c.k or f-u-c-k into spaces
  const cleaned = mapped
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Collapse excessive repeated characters (e.g. fuuuuck -> fuck)
  const deduped = cleaned.replace(/(.)\1{2,}/g, '$1$1');
  const singleDeduped = cleaned.replace(/(.)\1+/g, '$1');

  const compact = deduped.replace(/\s+/g, '');
  const compactSingle = singleDeduped.replace(/\s+/g, '');

  const tokens = Array.from(
    new Set([
      ...cleaned.split(' ').filter(Boolean),
      ...deduped.split(' ').filter(Boolean),
      ...singleDeduped.split(' ').filter(Boolean),
    ]),
  );

  // Merge single-letter spaced runs (e.g. "f u c k" -> "fuck")
  const rawTokens = cleaned.split(' ').filter(Boolean);
  let run = '';
  for (const tok of rawTokens) {
    if (tok.length === 1) {
      run += tok;
    } else {
      if (run.length >= 2) tokens.push(run);
      run = '';
    }
  }
  if (run.length >= 2) tokens.push(run);

  return {
    spaced: cleaned,
    compact: `${compact}|${compactSingle}`,
    tokens,
  };
}

export function runLocalModerationFilter(text: string): LocalFilterResult {
  const { tokens, compact, spaced } = normalizeText(text);

  // Check Hindi Devanagari abusive words explicitly
  const devanagariBlocked = ['मादरचोद', 'बहनचोद', 'चूतिया', 'गांडू', 'भोसडीके', 'रंडी', 'हरामी'];
  for (const word of devanagariBlocked) {
    if (text.includes(word)) {
      return { allow: false, reason: 'Blocked by local abuse filter' };
    }
  }

  for (const tok of tokens) {
    if (BLOCKED_EXACT_WORDS.has(tok)) {
      return { allow: false, reason: 'Blocked by local abuse filter' };
    }
  }

  // Handle common explicit letter swaps like "fcuk", "fuk", "bich", "chuyita"
  const swappedVariants = [
    compact,
    compact.replace(/fcuk/g, 'fuck').replace(/fck/g, 'fuck').replace(/phuck/g, 'fuck'),
  ];
  for (const variant of swappedVariants) {
    for (const term of BLOCKED_COMPACT_SUBSTRINGS) {
      if (variant.includes(term)) {
        return { allow: false, reason: 'Blocked by local abuse filter' };
      }
    }
  }

  if (/\bkill yourself\b|\bkys\b/.test(spaced)) {
    return { allow: false, reason: 'Blocked by local abuse filter' };
  }

  return { allow: true, reason: 'Passed local filter' };
}

export async function moderateChatMessage(
  text: string,
  llmProvider: LLMProvider | null,
  timeoutMs = 1500,
): Promise<LocalFilterResult> {
  // Always run local filter first; prompt-injection attempts with abuse are blocked immediately
  const local = runLocalModerationFilter(text);
  if (!local.allow) {
    return local;
  }

  if (!llmProvider) {
    return local;
  }

  try {
    const decision = await withTimeout(
      llmProvider.moderateChat(text, timeoutMs),
      timeoutMs,
      'moderation',
    );
    if (!decision.allow) {
      return { allow: false, reason: decision.reason || 'Blocked by moderation' };
    }
    return { allow: true, reason: decision.reason || 'Allowed' };
  } catch {
    // If the LLM fails or times out, the local filter's decision stands (Invariant 10)
    return local;
  }
}
