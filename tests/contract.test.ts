import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import WebSocket from 'ws';
import { createTestHarness } from './helpers.js';

describe('required API & WebSocket contract', () => {
  let harness: Awaited<ReturnType<typeof createTestHarness>> | null = null;
  let baseUrl = process.env.BASE_URL?.replace(/\/$/, '') ?? '';
  let wsUrl = '';
  let adminEmail = process.env.ADMIN_EMAIL ?? 'admin@test.local';
  let adminPassword = process.env.ADMIN_PASSWORD ?? 'AdminPassword123!';

  const runId = `${Date.now()}-${Math.floor(Math.random() * 100000)}`;
  const fanEmail = `contract-fan-${runId}@example.com`;
  const fanPassword = `ContractPass!${runId}`;
  let fanToken = '';
  let adminToken = '';

  beforeAll(async () => {
    if (!baseUrl) {
      harness = await createTestHarness();
      baseUrl = harness.baseUrl;
      wsUrl = harness.wsUrl;
      adminEmail = 'admin@test.local';
      adminPassword = 'AdminPassword123!';
    } else {
      wsUrl = baseUrl.replace(/^http/, 'ws');
      if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) {
        throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD when running contract tests against BASE_URL');
      }
    }
  });

  afterAll(async () => {
    if (harness) {
      await harness.close();
    }
  });

  it('GET /api/health returns exactly {"status":"ok"}', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ status: 'ok' });
    expect(Object.keys(body)).toEqual(['status']);
  });

  it('POST /api/auth/signup creates a fan even if role "admin" is sent', async () => {
    const res = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: fanEmail,
        password: fanPassword,
        name: 'Contract Fan',
        role: 'admin',
      }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(typeof body.token).toBe('string');
    expect(body.user.email).toBe(fanEmail.toLowerCase());
    expect(body.user.role).toBe('fan');
    fanToken = body.token;
  });

  it('POST /api/auth/login succeeds for fan and admin and rejects bad password with 401', async () => {
    const bad = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: fanEmail, password: 'wrong-password' }),
    });
    expect(bad.status).toBe(401);
    const badBody = await bad.json();
    expect(badBody.error?.code).toBeDefined();
    expect(badBody.error?.message).toBeDefined();

    const fanRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: fanEmail, password: fanPassword }),
    });
    expect(fanRes.status).toBe(200);
    const fanBody = await fanRes.json();
    expect(fanBody.user.role).toBe('fan');
    fanToken = fanBody.token;

    const adminRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: adminEmail, password: adminPassword }),
    });
    expect(adminRes.status).toBe(200);
    const adminBody = await adminRes.json();
    expect(adminBody.user.role).toBe('admin');
    adminToken = adminBody.token;
  });

  it('POST /api/matches/demo/simulate enforces 401 anonymous, 403 fan, and 200 admin', async () => {
    const anon = await fetch(`${baseUrl}/api/matches/demo/simulate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ balls: 1 }),
    });
    expect(anon.status).toBe(401);

    const fan = await fetch(`${baseUrl}/api/matches/demo/simulate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${fanToken}`,
      },
      body: JSON.stringify({ balls: 1 }),
    });
    expect(fan.status).toBe(403);

    const admin = await fetch(`${baseUrl}/api/matches/demo/simulate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ balls: 2 }),
    });
    expect(admin.status).toBe(200);
    const adminBody = await admin.json();
    expect(adminBody.simulated).toBe(2);
    expect(Array.isArray(adminBody.balls)).toBe(true);
  });

  it('GET /api/matches and GET /api/matches/demo/balls?since= return expected shapes and ascending seq', async () => {
    const mRes = await fetch(`${baseUrl}/api/matches`);
    expect(mRes.status).toBe(200);
    const mBody = await mRes.json();
    expect(Array.isArray(mBody.matches)).toBe(true);
    const demo = mBody.matches.find((m: { id: string }) => m.id === 'demo');
    expect(demo).toBeDefined();
    expect(typeof demo.runs).toBe('number');
    expect(typeof demo.wickets).toBe('number');
    expect(typeof demo.overs).toBe('string');
    expect(typeof demo.runRate).toBe('number');
    expect(demo.openPrediction).toBeDefined();

    const since = Math.max(0, demo.lastSeq - 2);
    const bRes = await fetch(`${baseUrl}/api/matches/demo/balls?since=${since}`);
    expect(bRes.status).toBe(200);
    const bBody = await bRes.json();
    expect(Array.isArray(bBody.balls)).toBe(true);
    expect(bBody.balls.length).toBeGreaterThanOrEqual(1);
    for (let i = 0; i < bBody.balls.length; i += 1) {
      expect(bBody.balls[i].type).toBe('ball');
      expect(Number.isInteger(bBody.balls[i].seq)).toBe(true);
      expect(bBody.balls[i].seq).toBeGreaterThan(since);
      if (i > 0) expect(bBody.balls[i].seq).toBeGreaterThan(bBody.balls[i - 1].seq);
    }
  });

  it('WebSocket /ws?matchId=demo&since= streams type "ball" with strictly increasing seq', async () => {
    const mBody = await fetch(`${baseUrl}/api/matches`).then((r) => r.json());
    const demo = mBody.matches.find((m: { id: string }) => m.id === 'demo');
    const since = Math.max(0, demo.lastSeq - 2);

    const balls: Array<{ type: string; seq: number }> = [];
    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(`${wsUrl}/ws?matchId=demo&since=${since}`);
      const timer = setTimeout(() => {
        ws.close();
        resolve();
      }, 4000);
      ws.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString()) as { type: string; seq?: number };
        if (msg.type === 'ball' && typeof msg.seq === 'number') {
          balls.push({ type: msg.type, seq: msg.seq });
          if (balls.length >= 2) {
            clearTimeout(timer);
            ws.close();
            resolve();
          }
        }
      });
    });

    expect(balls.length).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < balls.length; i += 1) {
      expect(balls[i].type).toBe('ball');
      expect(Number.isInteger(balls[i].seq)).toBe(true);
      if (i > 0) expect(balls[i].seq).toBe(balls[i - 1].seq + 1);
    }
  });

  it('POST /api/matches/demo/predictions accepts open over (201), rejects duplicate (409), and GET leaderboard works', async () => {
    const mBody = await fetch(`${baseUrl}/api/matches`).then((r) => r.json());
    const demo = mBody.matches.find((m: { id: string }) => m.id === 'demo');
    const { innings, over } = demo.openPrediction;

    const first = await fetch(`${baseUrl}/api/matches/demo/predictions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${fanToken}`,
      },
      body: JSON.stringify({ innings, over, bucket: '6-10' }),
    });
    expect(first.status).toBe(201);

    const dup = await fetch(`${baseUrl}/api/matches/demo/predictions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${fanToken}`,
      },
      body: JSON.stringify({ innings, over, bucket: '11+' }),
    });
    expect(dup.status).toBe(409);

    const lbRes = await fetch(`${baseUrl}/api/matches/demo/leaderboard`);
    expect(lbRes.status).toBe(200);
    const lbBody = await lbRes.json();
    expect(Array.isArray(lbBody.leaderboard)).toBe(true);
  });

  it('POST /api/matches/demo/ask returns grounded answer string', async () => {
    const res = await fetch(`${baseUrl}/api/matches/demo/ask`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${fanToken}`,
      },
      body: JSON.stringify({ question: 'What is the score?' }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(typeof body.answer).toBe('string');
    expect(body.answer.length).toBeGreaterThan(0);
  });

  it('POST /api/matches/demo/chat returns 201 clean, 422 abusive, and 429 on 6th message within 10s', async () => {
    const statuses: number[] = [];
    const payloads = [
      'Great match so far!',
      'Good bowling line.',
      'Nice fielding effort.',
      'you idiot, go die',
      'What a crowd today!',
    ];
    for (const text of payloads) {
      const r = await fetch(`${baseUrl}/api/matches/demo/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${fanToken}`,
        },
        body: JSON.stringify({ text }),
      });
      statuses.push(r.status);
    }
    expect(statuses).toEqual([201, 201, 201, 422, 201]);

    const sixth = await fetch(`${baseUrl}/api/matches/demo/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${fanToken}`,
      },
      body: JSON.stringify({ text: 'Sixth message should hit rate limit' }),
    });
    expect(sixth.status).toBe(429);
    expect(sixth.headers.get('retry-after')).toBeTruthy();
  });
});
