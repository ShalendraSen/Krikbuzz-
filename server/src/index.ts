import 'dotenv/config';
import http from 'node:http';
import { loadConfig } from './config.js';
import { createDatabase, runMigrations, seedDatabase } from './db/index.js';
import { MemoryRateLimiter, type RateLimiter } from './auth/rateLimit.js';
import { createLLMService } from './llm/index.js';
import { CommentaryWorker } from './ai/commentaryWorker.js';
import { WebPushService } from './push/service.js';
import { WsHub } from './ws/hub.js';
import { LIVE_SLOT_IDS, MatchOrchestrator } from './simulator/orchestrator.js';
import { reconcilePendingPredictions } from './predictions/service.js';
import { RedisCoordinator } from './scale/redisCoordinator.js';
import { createApp } from './app.js';

async function main() {
  const config = loadConfig();
  const db = await createDatabase(config);
  await runMigrations(db);
  await seedDatabase(db, config);

  const llm = createLLMService(config);
  const pushService = new WebPushService(db, config);

  let rateLimiter: RateLimiter = new MemoryRateLimiter();
  let redisCoordinator: RedisCoordinator | null = null;
  let orchestratorRef: MatchOrchestrator | null = null;

  const server = http.createServer();

  const wsHub = new WsHub({
    server,
    replayProvider: {
      matchExists: async (matchId: string) => {
        const r = await db.query('SELECT id FROM matches WHERE id = $1', [matchId]);
        return r.rows.length > 0;
      },
      getBallsSince: async (matchId: string, sinceSeq: number) => {
        const sim = orchestratorRef?.getSimulator(matchId) ?? orchestratorRef?.getPrimarySimulator();
        if (!sim) return [];
        return sim.getBallsSince(matchId, sinceSeq);
      },
    },
    onPublish: config.redisUrl
      ? (matchId, msg) => {
          if (redisCoordinator) {
            redisCoordinator.publish(matchId, msg);
          } else {
            wsHub.broadcastLocal(matchId, msg);
          }
        }
      : undefined,
  });

  const commentaryWorker = new CommentaryWorker(
    db,
    wsHub,
    llm,
    10_000,
    (matchId) => orchestratorRef?.getRosterInfo(matchId) ?? null,
  );
  const orchestrator = new MatchOrchestrator({
    db,
    wsHub,
    commentaryWorker,
    llm,
    pushService,
    intervalMs: config.simIntervalMs,
  });
  orchestratorRef = orchestrator;
  await orchestrator.initialize({ simulateInitialIpl: true });
  const simulator = orchestrator.getPrimarySimulator();

  // Score or void any prediction whose over already finished before restart
  for (const slotId of LIVE_SLOT_IDS) {
    await reconcilePendingPredictions(db, wsHub, slotId).catch(() => undefined);
  }

  if (config.redisUrl) {
    redisCoordinator = new RedisCoordinator(
      config.redisUrl,
      wsHub,
      {
        getBallsBetween: (matchId, afterSeq, beforeSeq) =>
          (orchestrator.getSimulator(matchId) ?? simulator).getBallsBetween(matchId, afterSeq, beforeSeq),
      },
      (isLeader) => {
        if (config.simEnabled) {
          if (isLeader) {
            orchestrator.start();
            commentaryWorker.start();
          } else {
            orchestrator.stop();
            commentaryWorker.stop();
          }
        }
      },
    );
    await redisCoordinator.start();
    rateLimiter = redisCoordinator.createRateLimiter();
  } else if (config.simEnabled) {
    orchestrator.start();
    commentaryWorker.start();
  }

  const app = createApp({
    config,
    db,
    rateLimiter,
    simulator,
    orchestrator,
    wsHub,
    llm,
    pushService,
  });
  server.on('request', app);

  await new Promise<void>((resolve) => {
    server.listen(config.port, '0.0.0.0', resolve);
  });

  console.log(
    `Krikbuzz Live listening on :${config.port} (db=${db.kind}, redis=${config.redisUrl ? 'on' : 'off'}, sim=${config.simEnabled ? `${config.simIntervalMs}ms` : 'off'}, slots=${LIVE_SLOT_IDS.join(',')})`,
  );

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Received ${signal}, shutting down gracefully...`);
    orchestrator.stop();
    commentaryWorker.stop();
    if (redisCoordinator) await redisCoordinator.stop();
    await wsHub.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await db.close();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
