/**
 * Smoke-check real LLM providers configured in .env:
 *   npx tsx scripts/check-llm.ts
 *
 * Makes one minimal call per configured provider and prints status without revealing keys.
 */
import 'dotenv/config';
import { loadConfig } from '../server/src/config.js';
import { GeminiProvider } from '../server/src/llm/gemini.js';
import { GroqProvider } from '../server/src/llm/groq.js';
import { DailyCallCounter } from '../server/src/llm/types.js';
import { sanitizeProviderError } from '../server/src/llm/index.js';

async function main() {
  const cfg = loadConfig({ nodeEnv: 'development', usePglite: true });

  console.log(`Configured models: gemini=${cfg.geminiModel}, groq=${cfg.groqModel}`);

  if (!cfg.geminiApiKey) {
    console.log('GEMINI: SKIPPED (GEMINI_API_KEY not set — unverified)');
  } else {
    const start = Date.now();
    try {
      const gemini = new GeminiProvider(cfg.geminiApiKey, cfg.geminiModel, new DailyCallCounter(10));
      const res = await gemini.moderateChat('Great cover drive for four!', 8000);
      console.log(`GEMINI (${cfg.geminiModel}): OK in ${Date.now() - start}ms allow=${res.allow}`);
    } catch (err) {
      console.error(`GEMINI (${cfg.geminiModel}): FAIL in ${Date.now() - start}ms error="${sanitizeProviderError(err)}"`);
      process.exitCode = 1;
    }
  }

  if (!cfg.groqApiKey) {
    console.log('GROQ: SKIPPED (GROQ_API_KEY not set — unverified)');
  } else {
    const start = Date.now();
    try {
      const groq = new GroqProvider(cfg.groqApiKey, cfg.groqModel, new DailyCallCounter(10));
      const res = await groq.moderateChat('Great cover drive for four!', 8000);
      console.log(`GROQ (${cfg.groqModel}): OK in ${Date.now() - start}ms allow=${res.allow}`);
    } catch (err) {
      console.error(`GROQ (${cfg.groqModel}): FAIL in ${Date.now() - start}ms error="${sanitizeProviderError(err)}"`);
      process.exitCode = 1;
    }
  }
}

main().catch((err) => {
  console.error('check-llm fatal:', sanitizeProviderError(err));
  process.exit(1);
});
