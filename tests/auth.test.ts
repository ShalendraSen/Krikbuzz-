import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createTestHarness } from './helpers.js';

describe('Phase 2: database, auth, and roles', () => {
  let h: Awaited<ReturnType<typeof createTestHarness>>;

  beforeAll(async () => {
    h = await createTestHarness();
  });

  afterAll(async () => {
    await h.close();
  });

  it('rejects invalid signup with 400 and error shape', async () => {
    const res = await fetch(`${h.baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'not-an-email', password: '123', name: '' }),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBeDefined();
    expect(body.error.message).toBeDefined();
  });

  it('ignores client-supplied role "admin" during signup and stores hashed password', async () => {
    const res = await fetch(`${h.baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'Alice@Example.com',
        password: 'StrongPassword123!',
        name: 'Alice',
        role: 'admin',
      }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.token).toBeTruthy();
    expect(body.user.role).toBe('fan');
    expect(body.user.email).toBe('alice@example.com');

    const dbRow = await h.db.query<{ password_hash: string; role: string }>(
      'SELECT password_hash, role FROM users WHERE lower(email) = $1',
      ['alice@example.com'],
    );
    expect(dbRow.rows[0].role).toBe('fan');
    expect(dbRow.rows[0].password_hash).not.toBe('StrongPassword123!');
    expect(dbRow.rows[0].password_hash.startsWith('$2')).toBe(true);
  });

  it('returns 409 for duplicate email regardless of casing', async () => {
    const res = await fetch(`${h.baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'ALICE@example.com',
        password: 'AnotherPassword123!',
        name: 'Alice2',
      }),
    });
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error.code).toBe('EMAIL_EXISTS');
  });

  it('returns 401 with identical message for wrong email and wrong password', async () => {
    const r1 = await fetch(`${h.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nobody@example.com', password: 'WrongPassword!' }),
    });
    const r2 = await fetch(`${h.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'alice@example.com', password: 'WrongPassword!' }),
    });
    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    const b1 = await r1.json();
    const b2 = await r2.json();
    expect(b1.error.message).toBe(b2.error.message);
  });

  it('rate limits failed logins per email with 429', async () => {
    const email = 'brute@example.com';
    for (let i = 0; i < 5; i += 1) {
      const r = await fetch(`${h.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: 'bad' }),
      });
      expect(r.status).toBe(401);
    }
    const blocked = await fetch(`${h.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'bad' }),
    });
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('retry-after')).toBeTruthy();
  });

  it('enforces 401 / 403 / 200 on POST /api/matches/:id/simulate', async () => {
    const unauth = await fetch(`${h.baseUrl}/api/matches/demo/simulate`, { method: 'POST' });
    expect(unauth.status).toBe(401);

    const fanLogin = await fetch(`${h.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'fan@test.local', password: 'FanPassword123!' }),
    }).then((r) => r.json());

    const fanRes = await fetch(`${h.baseUrl}/api/matches/demo/simulate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${fanLogin.token}`,
      },
      body: JSON.stringify({ balls: 2 }),
    });
    expect(fanRes.status).toBe(403);

    const adminLogin = await fetch(`${h.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@test.local', password: 'AdminPassword123!' }),
    }).then((r) => r.json());

    const adminRes = await fetch(`${h.baseUrl}/api/matches/demo/simulate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminLogin.token}`,
      },
      body: JSON.stringify({ balls: 2 }),
    });
    expect(adminRes.status).toBe(200);
    const body = await adminRes.json();
    expect(body.simulated).toBe(2);
    expect(body.balls.map((b: { seq: number }) => b.seq)).toEqual([1, 2]);
  });
});
