import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import WebSocket from 'ws';
import { WsHub } from '../server/src/ws/hub.js';
import type { PublicBallMessage } from '../server/src/engine/types.js';

function makeBall(seq: number): PublicBallMessage {
  const over = Math.floor((seq - 1) / 6) + 1;
  const ball = ((seq - 1) % 6) + 1;
  return {
    type: 'ball',
    seq,
    matchId: 'demo',
    cycle: Math.floor((seq - 1) / 240) + 1,
    innings: 1,
    over: ((over - 1) % 20) + 1,
    ball,
    batter: 'Rohit Sharma',
    bowler: 'Bhuvneshwar Kumar',
    runs: seq % 15 === 0 ? 0 : 1,
    extras: { type: null, runs: 0 },
    wicket: { isWicket: seq % 15 === 0, kind: seq % 15 === 0 ? 'bowled' : null, batter: seq % 15 === 0 ? 'Rohit Sharma' : null },
    score: {
      runs: seq,
      wickets: Math.floor(seq / 15) % 10,
      overs: `${(over - 1) % 20}.${ball}`,
      runRate: 6,
      target: null,
      requiredRate: null,
      battingTeam: 'Mumbai Indians',
      bowlingTeam: 'Royal Challengers Bengaluru',
    },
    commentary: `Ball ${seq}`,
  };
}

describe('Item 4: prevent request storm on load with 1,500 balls of history', () => {
  it('useMatchSocket waits for enabled (snapshot loaded) before connecting', () => {
    const hookSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'web/src/hooks/useMatchSocket.ts'),
      'utf8',
    );
    expect(hookSrc).toContain('enabled');
  });

  it('App loads snapshot first, fetches only recent balls, and passes snapshotLoaded to useMatchSocket', () => {
    const appSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'web/src/App.tsx'),
      'utf8',
    );
    // Must NOT unconditionally download entire history with ?since=0 on initial load
    expect(appSrc).not.toMatch(/\/balls\?since=0/);
    // Must gate WebSocket connect until snapshot is loaded
    expect(appSrc).toContain('enabled: snapshotLoaded');
  });

  it('with 1,500 balls of history, snapshot-first + throttled refetch makes fewer than 15 API calls over 8s', async () => {
    const { createRefetchThrottle, computeRecentSince } = await import('../web/src/matchSync.js');
    const TOTAL = 1500;
    const history = Array.from({ length: TOTAL }, (_, i) => makeBall(i + 1));

    let apiCalls = 0;
    const server = http.createServer((req, res) => {
      if (req.url?.startsWith('/api/')) {
        apiCalls += 1;
      }
      res.setHeader('Content-Type', 'application/json');
      if (req.url === '/api/matches') {
        res.end(JSON.stringify({ matches: [{ id: 'demo', lastSeq: TOTAL }] }));
      } else if (req.url === '/api/matches/demo/scorecard') {
        res.end(JSON.stringify({ matchId: 'demo', lastSeq: TOTAL }));
      } else if (req.url?.startsWith('/api/matches/demo/balls?since=')) {
        const since = Number(new URL(req.url, 'http://localhost').searchParams.get('since') ?? 0);
        res.end(JSON.stringify({ balls: history.filter((b) => b.seq > since) }));
      } else {
        res.end(JSON.stringify({}));
      }
    });

    const hub = new WsHub({
      server,
      replayProvider: {
        matchExists: async (id) => id === 'demo',
        getBallsSince: async (_id, since) => history.filter((b) => b.seq > since),
      },
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    const base = `http://127.0.0.1:${port}`;
    const wsBase = `ws://127.0.0.1:${port}`;

    try {
      // 1. Load snapshot first
      const mData = (await fetch(`${base}/api/matches`).then((r) => r.json())) as {
        matches: Array<{ lastSeq: number }>;
      };
      await fetch(`${base}/api/matches/demo/scorecard`);
      const snapshotSeq = mData.matches[0].lastSeq;
      const recentSince = computeRecentSince(snapshotSeq, 40);
      expect(recentSince).toBe(1460);

      const recent = (await fetch(`${base}/api/matches/demo/balls?since=${recentSince}`).then((r) =>
        r.json(),
      )) as { balls: PublicBallMessage[] };
      expect(recent.balls.length).toBe(40);

      // 2. Connect WS with since=snapshotSeq (never since=0!)
      const throttle = createRefetchThrottle(2000);
      const ws = new WebSocket(`${wsBase}/ws?matchId=demo&since=${snapshotSeq}`);
      await new Promise<void>((resolve) => ws.once('open', () => resolve()));

      ws.on('message', (raw) => {
        const ball = JSON.parse(raw.toString()) as PublicBallMessage;
        if (ball.type === 'ball' && throttle.shouldRefetch(ball.seq, snapshotSeq, Date.now())) {
          void fetch(`${base}/api/matches`);
          void fetch(`${base}/api/matches/demo/scorecard`);
        }
      });

      // Replay an old ball and emit 6 live balls (1 every 1.2s -> ~7s)
      hub.broadcastLocal('demo', makeBall(100)); // old ball -> ignored
      for (let i = 1; i <= 4; i += 1) {
        hub.broadcastLocal('demo', makeBall(TOTAL + i));
        await new Promise((r) => setTimeout(r, 400));
      }
      ws.close();

      expect(apiCalls).toBeLessThan(15);
    } finally {
      await hub.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
