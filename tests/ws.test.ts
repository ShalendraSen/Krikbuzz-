import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import WebSocket from 'ws';
import { createTestHarness } from './helpers.js';

describe('Phase 4: WebSocket hub and replay', () => {
  let h: Awaited<ReturnType<typeof createTestHarness>>;
  let releaseReplay!: () => void;
  let replayGate: Promise<void> = Promise.resolve();

  beforeAll(async () => {
    h = await createTestHarness({
      wrapReplayProvider: (base) => ({
        matchExists: (id) => base.matchExists(id),
        getBallsSince: async (id, since) => {
          await replayGate;
          return base.getBallsSince(id, since);
        },
      }),
    });
  });

  afterAll(async () => {
    await h.close();
  });

  it('closes unknown match with code 4004', async () => {
    const closeCode = await new Promise<number>((resolve) => {
      const ws = new WebSocket(`${h.wsUrl}/ws?matchId=does-not-exist`);
      ws.on('close', (code) => resolve(code));
    });
    expect(closeCode).toBe(4004);
  });

  it('replays missed balls and flushes live balls that arrived during a slow query in order with no duplicates', async () => {
    // Seed balls 1..3
    await h.simulator.step(3, [{ batterRuns: 1 }, { batterRuns: 2 }, { batterRuns: 4 }]);

    // Hold replay query open while live balls 4..6 are published!
    replayGate = new Promise<void>((resolve) => {
      releaseReplay = resolve;
    });

    const received: Array<{ type: string; seq: number }> = [];
    const ws = new WebSocket(`${h.wsUrl}/ws?matchId=demo&since=1`);
    await new Promise<void>((resolve) => ws.once('open', () => resolve()));

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString()) as { type: string; seq: number };
      received.push(msg);
    });

    // Give server a moment to subscribe client in buffering mode and hit replayGate
    await new Promise((r) => setTimeout(r, 80));

    // Publish live balls 4, 5, 6 while replay query is paused
    await h.simulator.step(3, [{ batterRuns: 0 }, { batterRuns: 6 }, { batterRuns: 1 }]);

    // Now release the slow replay query (which returns balls 2..6 or 2..3 depending on DB timing)
    releaseReplay();

    // Wait for replay + buffer flush
    await new Promise((r) => setTimeout(r, 200));

    // Publish ball 7 in live mode
    await h.simulator.step(1, [{ batterRuns: 4 }]);
    await new Promise((r) => setTimeout(r, 150));

    ws.close();

    const seqs = received.filter((m) => m.type === 'ball').map((m) => m.seq);
    expect(seqs).toEqual([2, 3, 4, 5, 6, 7]);
  });

  it('without since sends live balls only', async () => {
    const received: number[] = [];
    const ws = new WebSocket(`${h.wsUrl}/ws?matchId=demo`);
    await new Promise<void>((resolve) => ws.once('open', () => resolve()));
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString()) as { type: string; seq?: number };
      if (msg.type === 'ball' && typeof msg.seq === 'number') received.push(msg.seq);
    });

    await new Promise((r) => setTimeout(r, 80));
    await h.simulator.step(1, [{ batterRuns: 1 }]);
    await new Promise((r) => setTimeout(r, 120));
    ws.close();

    expect(received).toEqual([8]);
  });
});
