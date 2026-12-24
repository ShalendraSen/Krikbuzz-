import { Router, type Request } from 'express';
import { z } from 'zod';
import type { DbDatabase } from '../db/types.js';
import type { RateLimiter } from '../auth/rateLimit.js';
import type { LLMService } from '../llm/index.js';
import type { WsHub } from '../ws/hub.js';
import { HttpError } from '../errors.js';
import { moderateChatMessage } from './moderation.js';

const chatBodySchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Message must be between 1 and 200 characters')
    .max(200, 'Message must be between 1 and 200 characters'),
});

const CHAT_MAX_MESSAGES = 5;
const CHAT_WINDOW_MS = 10_000;

export function createChatRouter(
  db: DbDatabase,
  wsHub: WsHub,
  rateLimiter: RateLimiter,
  llm: LLMService,
  requireAuth: (req: any, res: any, next: any) => void,
) {
  const router = Router({ mergeParams: true });

  router.get('/', async (req: Request<{ id: string }>, res, next) => {
    try {
      const matchId = String(req.params.id ?? '');
      const limitRaw = Number(req.query.limit ?? 50);
      const limit = Number.isFinite(limitRaw)
        ? Math.min(100, Math.max(1, Math.floor(limitRaw)))
        : 50;

      const exists = await db.query<{ id: string }>('SELECT id FROM matches WHERE id = $1', [
        matchId,
      ]);
      if (exists.rows.length === 0) {
        throw new HttpError(404, 'MATCH_NOT_FOUND', 'Match not found');
      }

      const result = await db.query<{
        id: string | number;
        match_id: string;
        user_id: string | number;
        user_name: string;
        text: string;
        created_at: string;
      }>(
        `SELECT id, match_id, user_id, user_name, text, created_at
         FROM chat_messages
         WHERE match_id = $1
         ORDER BY id DESC
         LIMIT $2`,
        [matchId, limit],
      );

      const messages = result.rows.reverse().map((row) => ({
        id: Number(row.id),
        matchId: row.match_id,
        userId: Number(row.user_id),
        userName: row.user_name,
        text: row.text,
        createdAt: String(row.created_at),
      }));

      res.status(200).json({ messages });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', requireAuth, async (req: Request<{ id: string }>, res, next) => {
    try {
      const matchId = String(req.params.id ?? '');
      const user = req.user!;

      // 1. Validate
      const parsed = chatBodySchema.safeParse(req.body);
      if (!parsed.success) {
        throw new HttpError(
          400,
          'INVALID_INPUT',
          parsed.error.issues[0]?.message ?? 'Invalid chat message',
        );
      }

      const exists = await db.query<{ id: string }>('SELECT id FROM matches WHERE id = $1', [
        matchId,
      ]);
      if (exists.rows.length === 0) {
        throw new HttpError(404, 'MATCH_NOT_FOUND', 'Match not found');
      }

      // 2. Rate limit (sliding window, 5 per 10s per user — blocked messages COUNT!)
      const rl = await rateLimiter.check(`chat:${user.id}`, CHAT_MAX_MESSAGES, CHAT_WINDOW_MS, true);
      if (!rl.allowed) {
        throw new HttpError(
          429,
          'RATE_LIMITED',
          `Slow down! Please wait ${rl.retryAfterSeconds}s before sending another message.`,
          { 'Retry-After': String(rl.retryAfterSeconds) },
        );
      }

      // 3. Local filter + 4. LLM moderation (1.5s timeout, local stands on failure)
      const mod = await moderateChatMessage(parsed.data.text, llm.moderation, 1500);
      if (!mod.allow) {
        throw new HttpError(
          422,
          'MESSAGE_BLOCKED',
          'Your message could not be posted because it violates chat guidelines.',
        );
      }

      // 5. Save to database
      const inserted = await db.query<{
        id: string | number;
        match_id: string;
        user_id: string | number;
        user_name: string;
        text: string;
        created_at: string;
      }>(
        `INSERT INTO chat_messages (match_id, user_id, user_name, text)
         VALUES ($1, $2, $3, $4)
         RETURNING id, match_id, user_id, user_name, text, created_at`,
        [matchId, user.id, user.name, parsed.data.text],
      );
      const row = inserted.rows[0];
      const message = {
        type: 'chat' as const,
        id: Number(row.id),
        matchId: row.match_id,
        userId: Number(row.user_id),
        userName: row.user_name,
        text: row.text,
        createdAt: String(row.created_at),
      };

      // 6. Broadcast
      wsHub.broadcast(matchId, message);

      res.status(201).json({ message });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
