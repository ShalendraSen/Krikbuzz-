import type { AppConfig } from '../config.js';
import { GeminiProvider } from './gemini.js';
import { GroqProvider } from './groq.js';
import {
  type CommentaryBatchInput,
  type CommentaryBatchOutput,
  DailyCallCounter,
  type LLMProvider,
  type ModerationDecision,
  type ToolDefinition,
  type ToolSelection,
} from './types.js';

export interface ProviderCounterStatus {
  day: string;
  count: number;
  limit: number;
}

export interface LLMService {
  moderation: LLMProvider | null;
  commentary: LLMProvider | null;
  ask: LLMProvider | null;
  counter: DailyCallCounter;
  counters: {
    gemini: DailyCallCounter;
    groq: DailyCallCounter;
  };
  getStatus(): {
    day: string;
    callsToday: number;
    dailyLimit: number;
    geminiConfigured: boolean;
    groqConfigured: boolean;
    providers: {
      gemini: ProviderCounterStatus;
      groq: ProviderCounterStatus;
    };
  };
}

/**
 * Sanitizes an error before logging so API keys, bearer tokens, and raw user text are never printed.
 */
export function sanitizeProviderError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  return raw
    .replace(/gsk_[A-Za-z0-9_-]+/g, '[redacted-key]')
    .replace(/AIza[A-Za-z0-9_-]+/g, '[redacted-key]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [redacted]')
    .slice(0, 160);
}

function logProviderFailure(provider: string, operation: string, err: unknown): void {
  console.warn(`[llm] provider=${provider} op=${operation} error="${sanitizeProviderError(err)}"`);
}

class CountingProviderWrapper implements LLMProvider {
  public readonly name: string;
  private readonly inner: LLMProvider;
  private readonly counter: DailyCallCounter;
  private readonly tracksInternally: boolean;

  constructor(name: string, inner: LLMProvider, counter: DailyCallCounter, tracksInternally: boolean) {
    this.name = name;
    this.inner = inner;
    this.counter = counter;
    this.tracksInternally = tracksInternally;
  }

  private tick(): void {
    if (!this.tracksInternally) {
      if (!this.counter.canCall()) {
        throw new Error(`Daily LLM call limit reached for ${this.name}`);
      }
      this.counter.increment();
    }
  }

  async moderateChat(text: string, timeoutMs: number): Promise<ModerationDecision> {
    this.tick();
    return this.inner.moderateChat(text, timeoutMs);
  }

  async generateCommentaryBatch(
    balls: CommentaryBatchInput[],
    timeoutMs: number,
  ): Promise<CommentaryBatchOutput[]> {
    this.tick();
    return this.inner.generateCommentaryBatch(balls, timeoutMs);
  }

  async selectAskTool(
    question: string,
    tools: ToolDefinition[],
    timeoutMs: number,
  ): Promise<ToolSelection> {
    this.tick();
    return this.inner.selectAskTool(question, tools, timeoutMs);
  }

  async phraseSummary(
    highlights: Array<{ key: string; label: string; value: string; numbers: number[] }>,
    timeoutMs: number,
  ): Promise<string> {
    this.tick();
    return this.inner.phraseSummary(highlights, timeoutMs);
  }
}

class FallbackLLMProvider implements LLMProvider {
  public readonly name: string;
  private readonly chain: LLMProvider[];

  constructor(chain: LLMProvider[]) {
    this.chain = chain;
    this.name = chain.map((p) => p.name).join('->');
  }

  private async run<T>(op: string, fn: (p: LLMProvider) => Promise<T>): Promise<T> {
    let lastErr: unknown;
    for (const provider of this.chain) {
      try {
        return await fn(provider);
      } catch (err) {
        logProviderFailure(provider.name, op, err);
        lastErr = err;
      }
    }
    throw lastErr ?? new Error(`All LLM providers failed for ${op}`);
  }

  moderateChat(text: string, timeoutMs: number): Promise<ModerationDecision> {
    return this.run('moderateChat', (p) => p.moderateChat(text, timeoutMs));
  }

  generateCommentaryBatch(
    balls: CommentaryBatchInput[],
    timeoutMs: number,
  ): Promise<CommentaryBatchOutput[]> {
    return this.run('generateCommentaryBatch', (p) => p.generateCommentaryBatch(balls, timeoutMs));
  }

  selectAskTool(
    question: string,
    tools: ToolDefinition[],
    timeoutMs: number,
  ): Promise<ToolSelection> {
    return this.run('selectAskTool', (p) => p.selectAskTool(question, tools, timeoutMs));
  }

  phraseSummary(
    highlights: Array<{ key: string; label: string; value: string; numbers: number[] }>,
    timeoutMs: number,
  ): Promise<string> {
    return this.run('phraseSummary', (p) => p.phraseSummary(highlights, timeoutMs));
  }
}

export function createLLMService(
  config: AppConfig,
  overrideProvider?: LLMProvider,
  injectedProviders?: { groq?: LLMProvider | null; gemini?: LLMProvider | null },
): LLMService {
  const geminiCounter = new DailyCallCounter(config.llmDailyLimit);
  const groqCounter = new DailyCallCounter(config.llmDailyLimit);

  const buildStatus = (geminiConfigured: boolean, groqConfigured: boolean) => {
    const g = geminiCounter.getStats();
    const q = groqCounter.getStats();
    return {
      day: g.day,
      callsToday: g.count + q.count,
      dailyLimit: config.llmDailyLimit,
      geminiConfigured,
      groqConfigured,
      providers: {
        gemini: g,
        groq: q,
      },
    };
  };

  if (overrideProvider) {
    const wrapped = new CountingProviderWrapper('override', overrideProvider, geminiCounter, false);
    const fb = new FallbackLLMProvider([wrapped]);
    return {
      moderation: fb,
      commentary: fb,
      ask: fb,
      counter: geminiCounter,
      counters: { gemini: geminiCounter, groq: groqCounter },
      getStatus: () => buildStatus(true, true),
    };
  }

  const groqNative: LLMProvider | null = injectedProviders
    ? injectedProviders.groq
      ? new CountingProviderWrapper('groq', injectedProviders.groq, groqCounter, false)
      : null
    : (() => {
        const g = new GroqProvider(config.groqApiKey, config.groqModel, groqCounter);
        return g.isConfigured() ? g : null;
      })();

  const geminiNative: LLMProvider | null = injectedProviders
    ? injectedProviders.gemini
      ? new CountingProviderWrapper('gemini', injectedProviders.gemini, geminiCounter, false)
      : null
    : (() => {
        const g = new GeminiProvider(config.geminiApiKey, config.geminiModel, geminiCounter);
        return g.isConfigured() ? g : null;
      })();

  const groqFirstChain = [groqNative, geminiNative].filter((p): p is LLMProvider => p !== null);
  const geminiFirstChain = [geminiNative, groqNative].filter((p): p is LLMProvider => p !== null);

  return {
    moderation: groqFirstChain.length > 0 ? new FallbackLLMProvider(groqFirstChain) : null,
    ask: groqFirstChain.length > 0 ? new FallbackLLMProvider(groqFirstChain) : null,
    commentary: geminiFirstChain.length > 0 ? new FallbackLLMProvider(geminiFirstChain) : null,
    counter: geminiCounter,
    counters: { gemini: geminiCounter, groq: groqCounter },
    getStatus: () => buildStatus(Boolean(geminiNative), Boolean(groqNative)),
  };
}
