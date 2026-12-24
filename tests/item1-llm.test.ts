import { describe, it, expect, vi, afterEach } from 'vitest';
import { loadConfig } from '../server/src/config.js';
import { createLLMService } from '../server/src/llm/index.js';
import { FakeLLMProvider } from '../server/src/llm/fake.js';
import { createTestHarness } from './helpers.js';

describe('Item 1: AI models, fallback, per-provider counters, logging, and Ask rate limit', () => {
  const savedGemini = process.env.GEMINI_MODEL;
  const savedGroq = process.env.GROQ_MODEL;

  afterEach(() => {
    if (savedGemini === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = savedGemini;
    if (savedGroq === undefined) delete process.env.GROQ_MODEL;
    else process.env.GROQ_MODEL = savedGroq;
    vi.restoreAllMocks();
  });

  it('defaults to openai/gpt-oss-20b for Groq and gemini-3.5-flash-lite for Gemini', () => {
    delete process.env.GEMINI_MODEL;
    delete process.env.GROQ_MODEL;
    const cfg = loadConfig({ nodeEnv: 'test', usePglite: true });
    expect(cfg.groqModel).toBe('openai/gpt-oss-20b');
    expect(cfg.geminiModel).toBe('gemini-3.5-flash-lite');
  });

  it('falls back from Groq to Gemini on moderation and ask errors, logs failure without keys or message text', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    const groqFail = new FakeLLMProvider({
      moderateChat: async () => {
        throw new Error('Groq HTTP 404 model decommissioned gsk_secretkey1234567890');
      },
      selectAskTool: async () => {
        throw new Error('Groq timeout gsk_secretkey1234567890');
      },
    });
    const geminiOk = new FakeLLMProvider({
      moderateChat: async () => ({ allow: false, reason: 'gemini blocked' }),
      selectAskTool: async () => ({ tool: 'get_score', args: {} }),
    });

    const cfg = loadConfig({
      nodeEnv: 'test',
      usePglite: true,
      groqApiKey: 'gsk_secretkey1234567890',
      geminiApiKey: 'AIzaSecretKey1234567890',
      llmDailyLimit: 5,
    });

    const llm = createLLMService(cfg, undefined, { groq: groqFail, gemini: geminiOk });

    const mod = await llm.moderation!.moderateChat('super-secret-user-chat-text', 1500);
    expect(mod.allow).toBe(false);
    expect(mod.reason).toBe('gemini blocked');
    expect(groqFail.calls.moderateChat).toBe(1);
    expect(geminiOk.calls.moderateChat).toBe(1);

    const tool = await llm.ask!.selectAskTool('super-secret-question-text', [], 1500);
    expect(tool.tool).toBe('get_score');
    expect(groqFail.calls.selectAskTool).toBe(1);
    expect(geminiOk.calls.selectAskTool).toBe(1);

    // Commentary calls Gemini first, leaving Groq counter unchanged
    await llm.commentary!.generateCommentaryBatch([], 1500);

    // Must log provider failures WITHOUT API keys or user message text
    expect(warnSpy).toHaveBeenCalled();
    const combinedLogs = warnSpy.mock.calls.map((c) => c.join(' ')).join('\n');
    expect(combinedLogs).not.toContain('gsk_secretkey1234567890');
    expect(combinedLogs).not.toContain('AIzaSecretKey1234567890');
    expect(combinedLogs).not.toContain('super-secret-user-chat-text');
    expect(combinedLogs).not.toContain('super-secret-question-text');

    // Separate daily counters per provider
    const status = llm.getStatus() as any;
    expect(status.providers?.groq).toBeDefined();
    expect(status.providers?.gemini).toBeDefined();
    expect(status.providers.groq.count).toBe(2);
    expect(status.providers.gemini.count).toBe(3);
    expect(status.providers.groq.count).not.toBe(status.providers.gemini.count);
  });

  it('rate limits POST /api/matches/:id/ask per user with 429 and Retry-After', async () => {
    const h = await createTestHarness();
    try {
      const login = await fetch(`${h.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'fan@test.local', password: 'FanPassword123!' }),
      }).then((r) => r.json());

      let got429 = false;
      let retryAfter: string | null = null;
      for (let i = 0; i < 15; i += 1) {
        const res = await fetch(`${h.baseUrl}/api/matches/demo/ask`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${login.token}`,
          },
          body: JSON.stringify({ question: 'What is the score?' }),
        });
        if (res.status === 429) {
          got429 = true;
          retryAfter = res.headers.get('retry-after');
          break;
        }
        expect(res.status).toBe(200);
      }
      expect(got429).toBe(true);
      expect(retryAfter).toBeTruthy();
    } finally {
      await h.close();
    }
  });
});
