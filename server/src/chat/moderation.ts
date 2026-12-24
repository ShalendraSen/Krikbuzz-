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

// English, Hindi & Hinglish abuse roots matched as WHOLE words only (never across word boundaries)
const BLOCKED_EXACT_WORDS = new Set([
  'fuck',
  'fucking',
  'fucker',
  'fcuk',
  'fck',
  'phuck',
  'shit',
  'asshole',
  'bitch',
  'bich',
  'bastard',
  'dick',
  'pussy',
  'cunt',
  'slut',
  'whore',
  'nigger',
  'faggot',
  'retard',
  'idiot',
  'madarchod',
  'maderchod',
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
  'terimaa',
]);

const BLOCKED_PHRASES = [
  /\bkill yourself\b/,
  /\bkys\b/,
  /\bgo die\b/,
  /\bgo and die\b/,
  /\bteri maa\b/,
];

const DEVANAGARI_BLOCKED = ['मादरचोद', 'बहनचोद', 'चूतिया', 'गांडू', 'भोसडीके', 'रंडी', 'हरामी'];

function normalizeText(input: string): { spaced: string; tokens: Set<string> } {
  const lowered = input.toLowerCase();
  let mapped = '';
  for (const ch of lowered) {
    mapped += LEET_MAP[ch] ?? ch;
  }

  // Replace non-letters with spaces so punctuation separators (f.u.c.k, c-h-u-t-i-y-a) become single-letter tokens
  const cleaned = mapped
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const rawWords = cleaned.split(' ').filter(Boolean);
  const tokens = new Set<string>();

  const addVariants = (word: string) => {
    tokens.add(word);
    tokens.add(word.replace(/(.)\1{2,}/g, '$1$1'));
    tokens.add(word.replace(/(.)\1+/g, '$1'));
  };

  for (const w of rawWords) {
    addVariants(w);
  }

  // Join ONLY consecutive single-letter runs (e.g. "f u c k" -> "fuck"), NEVER across normal multi-letter words
  let singleRun = '';
  for (const w of rawWords) {
    if (w.length === 1) {
      singleRun += w;
    } else {
      if (singleRun.length >= 2) addVariants(singleRun);
      singleRun = '';
    }
  }
  if (singleRun.length >= 2) addVariants(singleRun);

  return { spaced: cleaned, tokens };
}

export function runLocalModerationFilter(text: string): LocalFilterResult {
  for (const word of DEVANAGARI_BLOCKED) {
    if (text.includes(word)) {
      return { allow: false, reason: 'Blocked by local abuse filter' };
    }
  }

  const { tokens, spaced } = normalizeText(text);

  for (const tok of tokens) {
    if (BLOCKED_EXACT_WORDS.has(tok)) {
      return { allow: false, reason: 'Blocked by local abuse filter' };
    }
  }

  for (const pattern of BLOCKED_PHRASES) {
    if (pattern.test(spaced)) {
      return { allow: false, reason: 'Blocked by local abuse filter' };
    }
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
