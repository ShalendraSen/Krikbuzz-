import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import bcrypt from 'bcryptjs';
import type { AppConfig } from '../config.js';
import type { DbClient, DbDatabase, QueryResult } from './types.js';
import { MATCH_TITLE, TEAM_A, TEAM_B } from '../engine/teams.js';
import { COMPETITIONS, getTeamById } from '../data/competitions.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

class PgDatabase implements DbDatabase {
  public readonly kind = 'pg' as const;
  private readonly pool: pg.Pool;

  constructor(connectionString: string) {
    const isLocal =
      connectionString.includes('localhost') ||
      connectionString.includes('127.0.0.1') ||
      connectionString.includes('@postgres:');
    this.pool = new pg.Pool({
      connectionString,
      max: 15,
      ssl: isLocal ? undefined : { rejectUnauthorized: false },
    });
  }

  async query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<QueryResult<T>> {
    const res = await this.pool.query(text, params);
    return {
      rows: res.rows as T[],
      rowCount: res.rowCount ?? res.rows.length,
    };
  }

  async exec(sql: string): Promise<void> {
    await this.pool.query(sql);
  }

  async transaction<T>(fn: (client: DbClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const wrapped: DbClient = {
        query: async <R = Record<string, unknown>>(text: string, params?: unknown[]) => {
          const res = await client.query(text, params);
          return { rows: res.rows as R[], rowCount: res.rowCount ?? res.rows.length };
        },
        release: () => client.release(),
      };
      const result = await fn(wrapped);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

class PgliteDatabase implements DbDatabase {
  public readonly kind = 'pglite' as const;
  private readonly db: {
    query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[]; affectedRows?: number }>;
    exec: (sql: string) => Promise<unknown>;
    close: () => Promise<void>;
  };
  private txChain: Promise<void> = Promise.resolve();

  constructor(db: {
    query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[]; affectedRows?: number }>;
    exec: (sql: string) => Promise<unknown>;
    close: () => Promise<void>;
  }) {
    this.db = db;
  }

  private async runExclusive<T>(fn: () => Promise<T>): Promise<T> {
    let release!: () => void;
    const prev = this.txChain;
    this.txChain = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }

  async query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<QueryResult<T>> {
    return this.runExclusive(async () => {
      const res = await this.db.query(text, params);
      return {
        rows: res.rows as T[],
        rowCount: res.affectedRows ?? res.rows.length,
      };
    });
  }

  async exec(sql: string): Promise<void> {
    await this.runExclusive(async () => {
      await this.db.exec(sql);
    });
  }

  async transaction<T>(fn: (client: DbClient) => Promise<T>): Promise<T> {
    return this.runExclusive(async () => {
      await this.db.exec('BEGIN');
      const client: DbClient = {
        query: async <R = Record<string, unknown>>(text: string, params?: unknown[]) => {
          const res = await this.db.query(text, params);
          return {
            rows: res.rows as R[],
            rowCount: res.affectedRows ?? res.rows.length,
          };
        },
        release: () => {
          /* managed by PGlite */
        },
      };
      try {
        const result = await fn(client);
        await this.db.exec('COMMIT');
        return result;
      } catch (err) {
        await this.db.exec('ROLLBACK');
        throw err;
      }
    });
  }

  async close(): Promise<void> {
    await this.db.close();
  }
}

export async function createDatabase(config: AppConfig): Promise<DbDatabase> {
  if (!config.usePglite && config.databaseUrl) {
    return new PgDatabase(config.databaseUrl);
  }
  // Dynamic import so production builds don't need devDependency unless USE_PGLITE=true
  const { PGlite } = await import('@electric-sql/pglite');
  const instance = config.pgliteDir ? new PGlite(config.pgliteDir) : new PGlite();
  return new PgliteDatabase(instance);
}

function getMigrationsDir(): string {
  // Handle both tsx (server/src/db) and compiled (server/dist/db)
  const local = path.join(__dirname, 'migrations');
  if (fs.existsSync(local)) return local;
  return path.resolve(__dirname, '../../src/db/migrations');
}

export async function runMigrations(db: DbDatabase): Promise<void> {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const migrationsDir = getMigrationsDir();
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  for (const file of files) {
    const existing = await db.query<{ name: string }>(
      'SELECT name FROM schema_migrations WHERE name = $1',
      [file],
    );
    if (existing.rows.length > 0) continue;

    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    await db.exec(sql);
    await db.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
  }
}

export async function seedDatabase(db: DbDatabase, config: AppConfig): Promise<void> {
  for (const comp of COMPETITIONS) {
    await db.query(
      `INSERT INTO competitions (id, name, short_name, kind, season, status, current_cycle)
       VALUES ($1, $2, $3, $4, $5, 'live', 1)
       ON CONFLICT (id) DO NOTHING`,
      [comp.id, comp.name, comp.shortName, comp.kind, comp.season],
    );
  }

  const existingMatch = await db.query<{
    id: string;
    team_a: string;
    team_b: string;
    team_a_id: string | null;
    current_cycle: number;
    last_seq: number;
  }>(
    'SELECT id, team_a, team_b, team_a_id, current_cycle, last_seq FROM matches WHERE id = $1',
    ['demo'],
  );

  if (existingMatch.rows.length === 0) {
    await db.query(
      `INSERT INTO matches (
         id, title, team_a, team_b, status, current_cycle, current_innings,
         next_open_cycle, next_open_innings, next_open_over, last_seq,
         competition_id, team_a_id, team_b_id, team_a_short, team_b_short,
         venue_id, fixture_no, stage
       )
       VALUES ($1, $2, $3, $4, 'live', 1, 1, 1, 1, 1, 0, 'ipl-2027', $5, $6, $7, $8, 'chinnaswamy', 1, 'league')`,
      ['demo', MATCH_TITLE, TEAM_A.name, TEAM_B.name, TEAM_A.id, TEAM_B.id, TEAM_A.shortName, TEAM_B.shortName],
    );
  } else {
    const row = existingMatch.rows[0];
    // Preserve multi-match assignments once team_a_id is set; only backfill legacy rows.
    if (!row.team_a_id) {
      const teamA = getTeamById('MI');
      const teamB = getTeamById('RCB');
      const sameTeams = row.team_a === teamA.name && row.team_b === teamB.name;
      const nextCycle =
        !sameTeams && Number(row.last_seq) > 0
          ? Number(row.current_cycle) + 1
          : Number(row.current_cycle);
      // Invariant 2: NEVER reset last_seq!
      await db.query(
        `UPDATE matches
         SET title = $2,
             team_a = $3,
             team_b = $4,
             status = 'live',
             current_cycle = $5,
             current_innings = 1,
             next_open_cycle = $5,
             next_open_innings = 1,
             next_open_over = 1,
             competition_id = COALESCE(competition_id, 'ipl-2027'),
             team_a_id = $6,
             team_b_id = $7,
             team_a_short = $8,
             team_b_short = $9,
             venue_id = COALESCE(venue_id, 'chinnaswamy'),
             stage = COALESCE(stage, 'league'),
             updated_at = NOW()
         WHERE id = $1`,
        [
          'demo',
          MATCH_TITLE,
          teamA.name,
          teamB.name,
          nextCycle,
          teamA.id,
          teamB.id,
          teamA.shortName,
          teamB.shortName,
        ],
      );
    }
  }

  const adminEmail = config.adminEmail.trim().toLowerCase();
  const existingAdmin = await db.query<{ id: string | number; password_hash: string }>(
    'SELECT id, password_hash FROM users WHERE lower(email) = $1',
    [adminEmail],
  );
  if (existingAdmin.rows.length === 0) {
    const hash = await bcrypt.hash(config.adminPassword, 10);
    await db.query(
      'INSERT INTO users (email, password_hash, name, role) VALUES ($1, $2, $3, $4)',
      [adminEmail, hash, 'Match Admin', 'admin'],
    );
  } else {
    const matches = await bcrypt.compare(config.adminPassword, existingAdmin.rows[0].password_hash);
    if (!matches) {
      const hash = await bcrypt.hash(config.adminPassword, 10);
      await db.query(
        'UPDATE users SET password_hash = $1 WHERE id = $2',
        [hash, existingAdmin.rows[0].id],
      );
    }
  }

  const fanEmail = config.demoFanEmail.trim().toLowerCase();
  const existingFan = await db.query<{ id: string }>(
    'SELECT id FROM users WHERE lower(email) = $1',
    [fanEmail],
  );
  if (existingFan.rows.length === 0) {
    const hash = await bcrypt.hash(config.demoFanPassword, 10);
    await db.query(
      'INSERT INTO users (email, password_hash, name, role) VALUES ($1, $2, $3, $4)',
      [fanEmail, hash, 'Demo Fan', 'fan'],
    );
  }
}
