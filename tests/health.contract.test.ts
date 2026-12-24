import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../server/src/app.js';

describe('health contract', () => {
  let server: http.Server | null = null;
  let baseUrl = process.env.BASE_URL?.replace(/\/$/, '') ?? '';

  beforeAll(async () => {
    if (!baseUrl) {
      const app = createApp();
      server = http.createServer(app);
      await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
      const addr = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
    }
  });

  afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve, reject) => server!.close((err) => (err ? reject(err) : resolve())));
    }
  });

  it('GET /api/health returns exactly {"status":"ok"}', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ status: 'ok' });
    expect(Object.keys(body)).toEqual(['status']);
  });

  it('SPA fallback never catches /api or /ws', async () => {
    const apiRes = await fetch(`${baseUrl}/api/does-not-exist`);
    expect(apiRes.status).toBe(404);
    const apiBody = await apiRes.json();
    expect(apiBody.error).toBeDefined();

    const wsRes = await fetch(`${baseUrl}/ws/does-not-exist`);
    expect(wsRes.status).toBe(404);
    const wsBody = await wsRes.json();
    expect(wsBody.error).toBeDefined();
  });
});
