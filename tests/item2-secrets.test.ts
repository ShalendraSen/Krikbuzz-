import { describe, it, expect, afterEach } from 'vitest';
import { loadConfig } from '../server/src/config.js';
import { createDatabase, runMigrations, seedDatabase } from '../server/src/db/index.js';
import bcrypt from 'bcryptjs';

describe('Item 2: production secret guards and admin password hash sync', () => {
  const envBackup = { ...process.env };

  afterEach(() => {
    for (const k of Object.keys(process.env)) {
      if (!(k in envBackup)) delete process.env[k];
    }
    Object.assign(process.env, envBackup);
  });

  it('refuses to start in production when ADMIN_PASSWORD is missing', () => {
    delete process.env.ADMIN_PASSWORD;
    process.env.JWT_SECRET = 'real-production-jwt-secret-that-is-very-long-12345';
    expect(() => loadConfig({ nodeEnv: 'production' })).toThrow(/ADMIN_PASSWORD/);
  });

  it('refuses to start in production when ADMIN_PASSWORD is a dev default or .env.example placeholder', () => {
    process.env.JWT_SECRET = 'real-production-jwt-secret-that-is-very-long-12345';
    for (const bad of ['AdminPass123!', 'replace-with-strong-admin-password', '   ']) {
      process.env.ADMIN_PASSWORD = bad;
      expect(() => loadConfig({ nodeEnv: 'production' })).toThrow(/ADMIN_PASSWORD/);
    }
  });

  it('refuses to start in production when JWT_SECRET is missing, dev default, or .env.example placeholder', () => {
    process.env.ADMIN_PASSWORD = 'StrongUniqueProdPassword!99';
    delete process.env.JWT_SECRET;
    expect(() => loadConfig({ nodeEnv: 'production' })).toThrow(/JWT_SECRET/);

    for (const bad of [
      'dev-only-jwt-secret-change-in-production-32chars',
      'replace-with-a-long-random-secret-at-least-32-chars',
      '   ',
    ]) {
      process.env.JWT_SECRET = bad;
      expect(() => loadConfig({ nodeEnv: 'production' })).toThrow(/JWT_SECRET/);
    }
  });

  it('updates stored admin password hash on startup when ADMIN_PASSWORD changes, while keeping demo fan working', async () => {
    const cfg1 = loadConfig({
      nodeEnv: 'test',
      usePglite: true,
      adminEmail: 'admin@krikbuzz.local',
      adminPassword: 'OldAdminPassword123!',
      demoFanEmail: 'fan@krikbuzz.local',
      demoFanPassword: 'FanPass123!',
    });

    const db = await createDatabase(cfg1);
    try {
      await runMigrations(db);
      await seedDatabase(db, cfg1);

      const firstAdmin = await db.query<{ password_hash: string }>(
        'SELECT password_hash FROM users WHERE lower(email) = $1',
        ['admin@krikbuzz.local'],
      );
      expect(await bcrypt.compare('OldAdminPassword123!', firstAdmin.rows[0].password_hash)).toBe(true);

      // Rotate ADMIN_PASSWORD and re-run seedDatabase (simulating restart)
      const cfg2 = loadConfig({
        nodeEnv: 'test',
        usePglite: true,
        adminEmail: 'admin@krikbuzz.local',
        adminPassword: 'NewRotatedAdminPassword456!',
        demoFanEmail: 'fan@krikbuzz.local',
        demoFanPassword: 'FanPass123!',
      });
      await seedDatabase(db, cfg2);

      const secondAdmin = await db.query<{ password_hash: string }>(
        'SELECT password_hash FROM users WHERE lower(email) = $1',
        ['admin@krikbuzz.local'],
      );
      expect(await bcrypt.compare('NewRotatedAdminPassword456!', secondAdmin.rows[0].password_hash)).toBe(true);
      expect(await bcrypt.compare('OldAdminPassword123!', secondAdmin.rows[0].password_hash)).toBe(false);

      // Demo fan still works
      const fanRow = await db.query<{ password_hash: string; role: string }>(
        'SELECT password_hash, role FROM users WHERE lower(email) = $1',
        ['fan@krikbuzz.local'],
      );
      expect(fanRow.rows[0].role).toBe('fan');
      expect(await bcrypt.compare('FanPass123!', fanRow.rows[0].password_hash)).toBe(true);
    } finally {
      await db.close();
    }
  });
});
