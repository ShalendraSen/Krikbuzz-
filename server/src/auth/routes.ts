import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import type { DbDatabase } from '../db/types.js';
import type { AppConfig } from '../config.js';
import type { RateLimiter } from './rateLimit.js';
import { signAuthToken } from './middleware.js';
import { HttpError } from '../errors.js';

const signupSchema = z.object({
  email: z.string().trim().email('Valid email is required').max(254),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  name: z.string().trim().min(1, 'Name is required').max(80),
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required').max(254),
  password: z.string().min(1, 'Password is required').max(128),
});

const INVALID_LOGIN_MESSAGE = 'Invalid email or password';
const LOGIN_MAX_FAILURES = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

export function createAuthRouter(db: DbDatabase, config: AppConfig, rateLimiter: RateLimiter) {
  const router = Router();

  router.post('/signup', async (req, res, next) => {
    try {
      const parsed = signupSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new HttpError(
          400,
          'INVALID_INPUT',
          parsed.error.issues[0]?.message ?? 'Invalid signup input',
        );
      }

      const email = parsed.data.email.toLowerCase();
      const passwordHash = await bcrypt.hash(parsed.data.password, 10);

      // Invariant 8: signup ALWAYS creates a fan regardless of any role field in body
      const existing = await db.query<{ id: string }>(
        'SELECT id FROM users WHERE lower(email) = $1',
        [email],
      );
      if (existing.rows.length > 0) {
        throw new HttpError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
      }

      let inserted: { id: string | number; email: string; name: string; role: 'fan' | 'admin' };
      try {
        const result = await db.query<{
          id: string | number;
          email: string;
          name: string;
          role: 'fan' | 'admin';
        }>(
          `INSERT INTO users (email, password_hash, name, role)
           VALUES ($1, $2, $3, 'fan')
           RETURNING id, email, name, role`,
          [email, passwordHash, parsed.data.name],
        );
        inserted = result.rows[0];
      } catch (err: unknown) {
        const pgErr = err as { code?: string };
        if (pgErr.code === '23505') {
          throw new HttpError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
        }
        throw err;
      }

      const userId = Number(inserted.id);
      const token = signAuthToken(userId, config.jwtSecret, config.jwtExpiresIn);

      res.status(201).json({
        token,
        user: {
          id: userId,
          email: inserted.email,
          name: inserted.name,
          role: 'fan',
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/login', async (req, res, next) => {
    try {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new HttpError(
          400,
          'INVALID_INPUT',
          parsed.error.issues[0]?.message ?? 'Invalid login input',
        );
      }

      const email = parsed.data.email.toLowerCase();
      const limitKey = `login-fail:${email}`;
      const limitCheck = await rateLimiter.check(limitKey, LOGIN_MAX_FAILURES, LOGIN_WINDOW_MS, false);
      if (!limitCheck.allowed) {
        throw new HttpError(
          429,
          'RATE_LIMITED',
          'Too many failed login attempts for this email. Please try again later.',
          { 'Retry-After': String(limitCheck.retryAfterSeconds) },
        );
      }

      const result = await db.query<{
        id: string | number;
        email: string;
        password_hash: string;
        name: string;
        role: 'fan' | 'admin';
      }>(
        'SELECT id, email, password_hash, name, role FROM users WHERE lower(email) = $1',
        [email],
      );

      const user = result.rows[0];
      if (!user) {
        await rateLimiter.record(limitKey, LOGIN_WINDOW_MS);
        throw new HttpError(401, 'INVALID_CREDENTIALS', INVALID_LOGIN_MESSAGE);
      }

      const valid = await bcrypt.compare(parsed.data.password, user.password_hash);
      if (!valid) {
        await rateLimiter.record(limitKey, LOGIN_WINDOW_MS);
        throw new HttpError(401, 'INVALID_CREDENTIALS', INVALID_LOGIN_MESSAGE);
      }

      await rateLimiter.reset(limitKey);
      const userId = Number(user.id);
      const token = signAuthToken(userId, config.jwtSecret, config.jwtExpiresIn);

      res.status(200).json({
        token,
        user: {
          id: userId,
          email: user.email,
          name: user.name,
          role: user.role,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
