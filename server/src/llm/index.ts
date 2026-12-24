import type { AppConfig } from '../config.js';
import { GeminiProvider } from './gemini.js';
import { GroqProvider } from './groq.js';
import { DailyCallCounter, type LLMProvider } from './types.js';

export interface LLMService {
  moderation: LLMProvider | null;
  commentary: LLMProvider | null;
  ask: LLMProvider | null;
  counter: DailyCallCounter;
  getStatus(): {
    day: string;
    callsToday: number;
    dailyLimit: number;
    geminiConfigured: boolean;
    groqConfigured: boolean;
  };
}

export function createLLMService(config: AppConfig, overrideProvider?: LLMProvider): LLMService {
  const counter = new DailyCallCounter(config.llmDailyLimit);

  if (overrideProvider) {
    return {
      moderation: overrideProvider,
      commentary: overrideProvider,
      ask: overrideProvider,
      counter,
      getStatus: () => {
        const s = counter.getStats();
        return {
          day: s.day,
          callsToday: s.count,
          dailyLimit: s.limit,
          geminiConfigured: true,
          groqConfigured: true,
        };
      },
    };
  }

  const gemini = new GeminiProvider(config.geminiApiKey, config.geminiModel, counter);
  const groq = new GroqProvider(config.groqApiKey, config.groqModel, counter);

  return {
    moderation: groq.isConfigured() ? groq : null,
    commentary: gemini.isConfigured() ? gemini : groq.isConfigured() ? groq : null,
    ask: groq.isConfigured() ? groq : gemini.isConfigured() ? gemini : null,
    counter,
    getStatus: () => {
      const s = counter.getStats();
      return {
        day: s.day,
        callsToday: s.count,
        dailyLimit: s.limit,
        geminiConfigured: gemini.isConfigured(),
        groqConfigured: groq.isConfigured(),
      };
    },
  };
}
