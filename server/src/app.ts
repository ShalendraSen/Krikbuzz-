import express, { type Express, type Request, type Response, type NextFunction } from 'express';
import helmet from 'helmet';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { AppConfig } from './config.js';
import type { DbDatabase } from './db/types.js';
import type { RateLimiter } from './auth/rateLimit.js';
import type { MatchSimulator } from './simulator/simulator.js';
import type { MatchOrchestrator } from './simulator/orchestrator.js';
import type { WsHub } from './ws/hub.js';
import type { LLMService } from './llm/index.js';
import type { WebPushService } from './push/service.js';
import { createAuthMiddleware } from './auth/middleware.js';
import { createAuthRouter } from './auth/routes.js';
import { createChatRouter } from './chat/routes.js';
import { createMatchRouter } from './routes/matches.js';
import { errorBody, HttpError } from './errors.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface AppDeps {
  config: AppConfig;
  db: DbDatabase;
  rateLimiter: RateLimiter;
  simulator: MatchSimulator;
  orchestrator?: MatchOrchestrator;
  wsHub: WsHub;
  llm: LLMService;
  pushService: WebPushService;
}

export function createApp(deps?: AppDeps): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    }),
  );
  app.use(express.json({ limit: '64kb' }));

  // Optional CORS allow-list when frontend is hosted separately (e.g. Vercel -> Render)
  const allowedOrigins = new Set(deps?.config.corsOrigins ?? []);
  if (allowedOrigins.size > 0) {
    app.use((req: Request, res: Response, next: NextFunction) => {
      const origin = typeof req.headers.origin === 'string' ? req.headers.origin.replace(/\/+$/, '') : '';
      if (origin && allowedOrigins.has(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
        res.setHeader('Access-Control-Max-Age', '86400');
      }
      if (req.method === 'OPTIONS') {
        res.status(origin && allowedOrigins.has(origin) ? 204 : 403).end();
        return;
      }
      next();
    });
  }

  // Phase 1 invariant: GET /api/health returns exactly {"status":"ok"} without touching DB
  app.get('/api/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok' });
  });

  if (deps) {
    const authMw = createAuthMiddleware(deps.db, deps.config.jwtSecret);
    app.use('/api/auth', createAuthRouter(deps.db, deps.config, deps.rateLimiter));
    app.use(
      '/api/matches/:id/chat',
      createChatRouter(deps.db, deps.wsHub, deps.rateLimiter, deps.llm, authMw.requireAuth),
    );
    app.use(
      '/api',
      createMatchRouter({
        db: deps.db,
        simulator: deps.simulator,
        orchestrator: deps.orchestrator,
        wsHub: deps.wsHub,
        llm: deps.llm,
        pushService: deps.pushService,
        rateLimiter: deps.rateLimiter,
        requireAuth: authMw.requireAuth,
        optionalAuth: authMw.optionalAuth,
        requireRole: authMw.requireRole,
      }),
    );
  }

  // Never let SPA fallback catch /api or /ws
  app.use(['/api', '/ws'], (_req: Request, res: Response) => {
    res.status(404).json(errorBody('NOT_FOUND', 'Endpoint not found'));
  });

  const webDist = path.resolve(__dirname, '../../web/dist');
  if (fs.existsSync(webDist)) {
    app.use(express.static(webDist));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/ws')) {
        res.status(404).json(errorBody('NOT_FOUND', 'Endpoint not found'));
        return;
      }
      res.sendFile(path.join(webDist, 'index.html'));
    });
  } else {
    app.get('/', (_req: Request, res: Response) => {
      res
        .status(200)
        .send(
          '<!doctype html><html><body><h1>Krikbuzz Live</h1><p>Run npm run build to serve web/dist.</p></body></html>',
        );
    });
  }

  // Unified error handler — never leak stack traces
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) {
      if (err.headers) {
        for (const [k, v] of Object.entries(err.headers)) {
          res.setHeader(k, v);
        }
      }
      res.status(err.status).json(errorBody(err.code, err.message));
      return;
    }

    const bodyParserErr = err as { type?: string };
    if (bodyParserErr?.type === 'entity.parse.failed') {
      res.status(400).json(errorBody('INVALID_JSON', 'Malformed JSON request body'));
      return;
    }
    if (bodyParserErr?.type === 'entity.too.large') {
      res.status(413).json(errorBody('PAYLOAD_TOO_LARGE', 'Request body is too large'));
      return;
    }

    res.status(500).json(errorBody('INTERNAL_ERROR', 'Internal server error'));
  });

  return app;
}
