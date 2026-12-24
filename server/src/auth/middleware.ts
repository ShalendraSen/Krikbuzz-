import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import type { DbDatabase } from '../db/types.js';
import { HttpError } from '../errors.js';

export type UserRole = 'fan' | 'admin';

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  role: UserRole;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

interface JwtPayload {
  sub: string;
}

export function signAuthToken(userId: number, secret: string, expiresIn: string): string {
  return jwt.sign({ sub: String(userId) }, secret, {
    expiresIn: expiresIn as jwt.SignOptions['expiresIn'],
  });
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

async function resolveUserFromToken(
  token: string,
  db: DbDatabase,
  jwtSecret: string,
): Promise<AuthUser | null> {
  try {
    const decoded = jwt.verify(token, jwtSecret) as JwtPayload;
    const userId = Number(decoded.sub);
    if (!Number.isInteger(userId) || userId <= 0) return null;

    // Always read role fresh from database (Invariant 8)
    const res = await db.query<{
      id: string | number;
      email: string;
      name: string;
      role: UserRole;
    }>('SELECT id, email, name, role FROM users WHERE id = $1', [userId]);

    const row = res.rows[0];
    if (!row) return null;

    return {
      id: Number(row.id),
      email: row.email,
      name: row.name,
      role: row.role,
    };
  } catch {
    return null;
  }
}

export function createAuthMiddleware(db: DbDatabase, jwtSecret: string) {
  const requireAuth = async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const token = extractBearer(req);
      if (!token) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const user = await resolveUserFromToken(token, db, jwtSecret);
      if (!user) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Invalid or expired token');
      }
      req.user = user;
      next();
    } catch (err) {
      next(err);
    }
  };

  const optionalAuth = async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const token = extractBearer(req);
      if (token) {
        const user = await resolveUserFromToken(token, db, jwtSecret);
        if (user) req.user = user;
      }
      next();
    } catch {
      next();
    }
  };

  const requireRole = (role: UserRole) => {
    return async (req: Request, _res: Response, next: NextFunction) => {
      try {
        if (!req.user) {
          throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
        }
        // Re-verify role from DB on every privileged call
        const res = await db.query<{ role: UserRole }>('SELECT role FROM users WHERE id = $1', [
          req.user.id,
        ]);
        const currentRole = res.rows[0]?.role;
        if (!currentRole) {
          throw new HttpError(401, 'UNAUTHORIZED', 'User not found');
        }
        req.user.role = currentRole;
        if (currentRole !== role) {
          throw new HttpError(403, 'FORBIDDEN', 'Insufficient permissions');
        }
        next();
      } catch (err) {
        next(err);
      }
    };
  };

  return { requireAuth, optionalAuth, requireRole };
}
