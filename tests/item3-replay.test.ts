import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import WebSocket from 'ws';
import { WsHub } from '../server/src/ws/hub.js';
import type { PublicBallMessage } from '../server/src/engine/types.js';

function makeBall(seq: number): PublicBallMessage {
  return {
    type: 'ball',
    seq,
    matchId: 'demo',
    cycle: 1,
    innings: 1,
    over: Math.min(20, Math.floor((seq - 1) / 6) + 1),
    ball: ((seq - 1) % 6) + 1,
    batter: 'Rohit Sharma',
    bowler: 'Bhuvneshwar Kumar',
    runs: 1,
    extras: { type: null, runs: 0 },
    wicket: { isWicket: false, kind: null, batter: null },
    score: {
      runs: seq,
      wickets: 0,
      overs: `${Math.floor(seq / 6)}.${seq % 6}`,
      runRate: 6,
      target: null,
      requiredRate: null,
      battingTeam: 'Mumbai Indians',
      bowlingTeam: 'Royal Challengers Bengaluru',
    },
    commentary: `Ball ${seq}: Rohit Sharma works a neat single into the leg side off Bhuvneshwar Kumar, keeping the scoreboard ticking steadily with smart rotation.`,
  };
}

describe('Item 3: chunked backpressure-aware WebSocket replay', () => {
  const TOTAL_MISSED = 3000;
  let server: http.Server;
  let hub: WsHub;
  let wsUrl = '';
  let allBalls: PublicBallMessage[] = [];

  beforeAll(async () => {
    allBalls = Array.from({ length: TOTAL_MISSED }, (_, i) => makeBall(i + 1));
    server = http.createServer();
    hub = new WsHub({
      server,
      maxBufferedBytes: 512 * 1024,
      replayProvider: {
        matchExists: async (id) => id === 'demo',
        getBallsSince: async (_id, since) => allBalls.filter((b) => b.seq > since),
      },
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address() as AddressInfo;
    wsUrl = `ws://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await hub.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('delivers all 3,000 missed balls plus concurrent live balls to a slow reader in order without duplicates or dropping', async () => {
    const seqs: number[] = [];
    let closedEarly = false;
    let closeCode = 0;

    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(`${wsUrl}/ws?matchId=demo&since=0`);
      const socket = (ws as any)._socket;

      ws.on('open', () => {
        // Simulate a slow reader: pause socket reads briefly every burst
        if (socket?.pause && socket?.resume) {
          socket.pause();
          setTimeout(() => socket.resume(), 120);
        }

        // Publish 5 live balls while replay is actively streaming
        for (let s = TOTAL_MISSED + 1; s <= TOTAL_MISSED + 5; s += 1) {
          hub.broadcastLocal('demo', makeBall(s));
        }
      });

      ws.on('message', (data) => {
        const msg = JSON.parse(data.toString()) as { type: string; seq: number };
        if (msg.type === 'ball') {
          seqs.push(msg.seq);
          // Periodically apply tiny backpressure to mimic a slow mobile link
          if (seqs.length % 400 === 0 && socket?.pause && socket?.resume) {
            socket.pause();
            setTimeout(() => socket.resume(), 15);
          }
          if (seqs.length === TOTAL_MISSED + 5) {
            ws.close(1000);
            resolve();
          }
        }
      });

      ws.on('close', (code) => {
        closeCode = code;
        if (seqs.length < TOTAL_MISSED + 5) {
          closedEarly = true;
          resolve();
        }
      });

      ws.on('error', reject);

      setTimeout(() => {
        if (seqs.length < TOTAL_MISSED + 5) {
          closedEarly = true;
          ws.close();
          resolve();
        }
      }, 15_000);
    });

    expect(closedEarly, `closed early (code=${closeCode}) after ${seqs.length} balls`).toBe(false);
    expect(seqs.length).toBe(TOTAL_MISSED + 5);
    for (let i = 0; i < seqs.length; i += 1) {
      if (seqs[i] !== i + 1) {
        throw new Error(`Order/duplicate mismatch at index ${i}: got ${seqs[i]}, expected ${i + 1}`);
      }
    }
  });
});
