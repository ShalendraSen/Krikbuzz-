import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { ApiError, friendlyErrorMessage, resolveApiUrl, resolveWsUrl } from '../web/src/api.js';
import { loadConfig } from '../server/src/config.js';
import { createApp } from '../server/src/app.js';

describe('Split-origin Vercel / backend URL resolution and CORS', () => {
  it('keeps relative same-origin URLs when VITE_API_BASE_URL is unset', () => {
    expect(resolveApiUrl('/api/matches', '')).toBe('/api/matches');
    expect(
      resolveWsUrl('/ws?matchId=demo&since=0', {
        apiBase: '',
        wsBase: '',
        location: { protocol: 'https:', host: 'krickbuzz-jet.vercel.app' },
      }),
    ).toBe('wss://krickbuzz-jet.vercel.app/ws?matchId=demo&since=0');
  });

  it('derives API and WSS URLs cleanly from VITE_API_BASE_URL (stripping trailing slashes and /api)', () => {
    expect(resolveApiUrl('/api/matches', 'https://krikbuzz-api.onrender.com/')).toBe(
      'https://krikbuzz-api.onrender.com/api/matches',
    );
    expect(resolveApiUrl('/api/matches', 'https://krikbuzz-api.onrender.com/api/')).toBe(
      'https://krikbuzz-api.onrender.com/api/matches',
    );
    expect(
      resolveWsUrl('/ws?matchId=demo&since=42', {
        apiBase: 'https://krikbuzz-api.onrender.com/api',
        wsBase: '',
      }),
    ).toBe('wss://krikbuzz-api.onrender.com/ws?matchId=demo&since=42');
    expect(
      resolveWsUrl('/ws?matchId=demo', {
        apiBase: 'http://localhost:3000',
        wsBase: '',
      }),
    ).toBe('ws://localhost:3000/ws?matchId=demo');
  });

  it('turns raw HTML/missing-backend 404s into an actionable error message while preserving JSON 404s', () => {
    const missingBackend = new ApiError(404, 'REQUEST_FAILED', 'Request failed (404)');
    expect(friendlyErrorMessage(missingBackend)).toContain('VITE_API_BASE_URL');

    const realNotFound = new ApiError(404, 'MATCH_NOT_FOUND', 'Match not found');
    expect(friendlyErrorMessage(realNotFound)).toBe('Match not found');
  });

  it('allows configured CORS_ORIGIN origins and blocks unknown preflight origins', async () => {
    const config = loadConfig({
      nodeEnv: 'test',
      usePglite: true,
      corsOrigins: ['https://krickbuzz-jet.vercel.app'],
    });
    const app = createApp({
      config,
      db: {} as never,
      rateLimiter: {} as never,
      simulator: {} as never,
      wsHub: {} as never,
      llm: {} as never,
      pushService: {} as never,
    });

    const allowed = await request(app)
      .options('/api/health')
      .set('Origin', 'https://krickbuzz-jet.vercel.app');
    expect(allowed.status).toBe(204);
    expect(allowed.headers['access-control-allow-origin']).toBe('https://krickbuzz-jet.vercel.app');

    const blocked = await request(app)
      .options('/api/health')
      .set('Origin', 'https://evil.example.com');
    expect(blocked.status).toBe(403);
    expect(blocked.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('defaults CORS origins to localhost in development and empty strict allow-list in production', () => {
    const prevCors = process.env.CORS_ORIGIN;
    delete process.env.CORS_ORIGIN;
    try {
      const devCfg = loadConfig({ nodeEnv: 'development', usePglite: true });
      expect(devCfg.corsOrigins).toContain('http://localhost:5173');
      expect(devCfg.corsOrigins).toContain('http://localhost:3000');

      const prodCfg = loadConfig({
        nodeEnv: 'production',
        databaseUrl: 'postgres://user:pass@db.example.com:5432/krikbuzz',
        jwtSecret: 'ProductionTestSecretKey_1234567890abcdef!',
        adminPassword: 'StrongProdAdminPassword#2026',
      });
      expect(prodCfg.corsOrigins).toEqual([]);
    } finally {
      if (prevCors !== undefined) process.env.CORS_ORIGIN = prevCors;
    }
  });
});
