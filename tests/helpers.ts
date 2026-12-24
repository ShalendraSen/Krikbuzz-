import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { loadConfig, type AppConfig } from '../server/src/config.js';
import { createDatabase, runMigrations, seedDatabase } from '../server/src/db/index.js';
import { MemoryRateLimiter } from '../server/src/auth/rateLimit.js';
import { createLLMService } from '../server/src/llm/index.js';
import type { LLMProvider } from '../server/src/llm/types.js';
import { CommentaryWorker } from '../server/src/ai/commentaryWorker.js';
import { WebPushService } from '../server/src/push/service.js';
import { WsHub, type ReplayProvider } from '../server/src/ws/hub.js';
import { MatchSimulator } from '../server/src/simulator/simulator.js';
import { createApp } from '../server/src/app.js';

export async function createTestHarness(options: {
  configOverrides?: Partial<AppConfig>;
  llmProvider?: LLMProvider;
  wrapReplayProvider?: (base: ReplayProvider) => ReplayProvider;
} = {}) {
  const config = loadConfig({
    nodeEnv: 'test',
    usePglite: true,
    simEnabled: false,
    jwtSecret: 'test-jwt-secret-1234567890-abcdef',
    adminEmail: 'admin@test.local',
    adminPassword: 'AdminPassword123!',
    demoFanEmail: 'fan@test.local',
    demoFanPassword: 'FanPassword123!',
    ...options.configOverrides,
  });

  const db = await createDatabase(config);
  await runMigrations(db);
  await seedDatabase(db, config);

  const llm = createLLMService(config, options.llmProvider);
  const pushService = new WebPushService(db, config);
  const rateLimiter = new MemoryRateLimiter();
  const server = http.createServer();

  let simulatorRef: MatchSimulator | null = null;
  const baseReplay: ReplayProvider = {
    matchExists: async (matchId: string) => {
      const r = await db.query('SELECT id FROM matches WHERE id = $1', [matchId]);
      return r.rows.length > 0;
    },
    getBallsSince: async (matchId: string, sinceSeq: number) => {
      if (!simulatorRef) return [];
      return simulatorRef.getBallsSince(matchId, sinceSeq);
    },
  };

  const wsHub = new WsHub({
    server,
    replayProvider: options.wrapReplayProvider ? options.wrapReplayProvider(baseReplay) : baseReplay,
    heartbeatMs: 60_000,
  });

  const commentaryWorker = new CommentaryWorker(db, wsHub, llm, 60_000);
  const simulator = new MatchSimulator({
    db,
    matchId: 'demo',
    intervalMs: 1000,
    wsHub,
    commentaryWorker,
    llm,
    pushService,
  });
  simulatorRef = simulator;

  const app = createApp({
    config,
    db,
    rateLimiter,
    simulator,
    wsHub,
    llm,
    pushService,
  });
  server.on('request', app);

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  const wsUrl = `ws://127.0.0.1:${addr.port}`;

  const close = async () => {
    simulator.stop();
    commentaryWorker.stop();
    await wsHub.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await db.close();
  };

  return {
    config,
    db,
    app,
    server,
    baseUrl,
    wsUrl,
    wsHub,
    simulator,
    commentaryWorker,
    rateLimiter,
    llm,
    close,
  };
}
