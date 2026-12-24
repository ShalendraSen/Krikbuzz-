import type http from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import type { PublicBallMessage } from '../engine/types.js';

export type WsOutboundMessage =
  | PublicBallMessage
  | {
      type: 'commentary';
      seq: number;
      matchId: string;
      text: string;
    }
  | {
      type: 'chat';
      id: number;
      matchId: string;
      userId: number;
      userName: string;
      text: string;
      createdAt: string;
    }
  | {
      type: 'leaderboard';
      matchId: string;
      cycle: number;
      leaderboard: Array<{
        rank: number;
        userId: number;
        name: string;
        points: number;
        correct: number;
        total: number;
      }>;
    }
  | {
      type: 'prediction_result';
      matchId: string;
      cycle: number;
      innings: 1 | 2;
      over: number;
      actualRuns: number;
      results: Array<{
        userId: number;
        bucket: string;
        points: number;
        isCorrect: boolean;
      }>;
    }
  | {
      type: 'summary';
      matchId: string;
      cycle: number;
      innings: 1 | 2;
      highlights: Array<{ key: string; label: string; value: string; numbers: number[] }>;
      text: string;
    }
  | {
      type: 'reaction';
      matchId: string;
      emoji: string;
      count: number;
      ts: number;
    };

export interface ReplayProvider {
  matchExists(matchId: string): Promise<boolean>;
  getBallsSince(matchId: string, sinceSeq: number): Promise<PublicBallMessage[]>;
}

interface ClientEntry {
  ws: WebSocket;
  matchId: string;
  isAlive: boolean;
  buffering: boolean;
  buffer: Array<{ seq: number; raw: string }>;
}

export interface WsHubOptions {
  server: http.Server;
  replayProvider: ReplayProvider;
  heartbeatMs?: number;
  maxBufferedBytes?: number;
  replayChunkSize?: number;
  replayStallTimeoutMs?: number;
  onPublish?: (matchId: string, message: WsOutboundMessage) => void;
}

export class WsHub {
  private readonly wss: WebSocketServer;
  private readonly rooms = new Map<string, Set<ClientEntry>>();
  private readonly replayProvider: ReplayProvider;
  private readonly maxBufferedBytes: number;
  private readonly replayChunkSize: number;
  private readonly replayStallTimeoutMs: number;
  private readonly onPublish?: (matchId: string, message: WsOutboundMessage) => void;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private lastBroadcastMs = 0;
  private totalBroadcasts = 0;
  private totalMessagesSent = 0;

  constructor(options: WsHubOptions) {
    this.replayProvider = options.replayProvider;
    this.maxBufferedBytes = options.maxBufferedBytes ?? 512 * 1024;
    this.replayChunkSize = options.replayChunkSize ?? 50;
    this.replayStallTimeoutMs = options.replayStallTimeoutMs ?? 10_000;
    this.onPublish = options.onPublish;
    const heartbeatMs = options.heartbeatMs ?? 30_000;

    this.wss = new WebSocketServer({
      server: options.server,
      path: '/ws',
      maxPayload: 32 * 1024,
    });

    this.wss.on('connection', (ws, req) => {
      void this.handleConnection(ws, req);
    });

    this.heartbeatTimer = setInterval(() => {
      this.runHeartbeat();
    }, heartbeatMs);
    this.heartbeatTimer.unref?.();
  }

  private getOrCreateRoom(matchId: string): Set<ClientEntry> {
    let room = this.rooms.get(matchId);
    if (!room) {
      room = new Set();
      this.rooms.set(matchId, room);
    }
    return room;
  }

  private removeClient(entry: ClientEntry): void {
    const room = this.rooms.get(entry.matchId);
    if (!room) return;
    room.delete(entry);
    if (room.size === 0) {
      this.rooms.delete(entry.matchId);
    }
  }

  private async handleConnection(ws: WebSocket, req: http.IncomingMessage): Promise<void> {
    const url = new URL(req.url ?? '/ws', 'http://localhost');
    const matchId = (url.searchParams.get('matchId') ?? 'demo').trim();
    const sinceRaw = url.searchParams.get('since');
    const hasSince = sinceRaw !== null && sinceRaw !== '';
    const parsedSince = hasSince ? Number(sinceRaw) : null;
    const sinceSeq =
      parsedSince !== null && Number.isFinite(parsedSince) && parsedSince >= 0
        ? Math.floor(parsedSince)
        : null;

    // Step 1: Subscribe to room in buffering mode BEFORE querying (prevents replay gaps!)
    const entry: ClientEntry = {
      ws,
      matchId,
      isAlive: true,
      buffering: sinceSeq !== null,
      buffer: [],
    };

    const room = this.getOrCreateRoom(matchId);
    room.add(entry);

    ws.on('pong', () => {
      entry.isAlive = true;
    });

    ws.on('close', () => {
      this.removeClient(entry);
    });

    ws.on('error', () => {
      this.removeClient(entry);
    });

    try {
      const exists = await this.replayProvider.matchExists(matchId);
      if (!exists) {
        this.removeClient(entry);
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          ws.close(4004, 'Unknown match');
        }
        return;
      }

      if (sinceSeq === null) {
        // Without `since`, send live balls only
        entry.buffering = false;
        return;
      }

      // Step 2: Query balls with seq > since and send them in chunks with backpressure awareness
      const missed = await this.replayProvider.getBallsSince(matchId, sinceSeq);
      let lastSentSeq = sinceSeq;

      if (ws.readyState !== WebSocket.OPEN) {
        this.removeClient(entry);
        return;
      }

      let chunkSent = 0;
      for (const ball of missed) {
        if (ball.seq > lastSentSeq) {
          const ok = await this.sendReplayMessage(entry, JSON.stringify(ball));
          if (!ok) return;
          lastSentSeq = ball.seq;
          chunkSent += 1;
          if (chunkSent >= this.replayChunkSize) {
            chunkSent = 0;
            const drained = await this.waitForBufferDrain(entry);
            if (!drained) return;
          }
        }
      }

      // Step 3: Send buffered live balls with seq greater than the last one sent
      // Drain in a loop in case more arrived during chunked sending
      while (entry.buffer.length > 0) {
        const pending = entry.buffer.splice(0, entry.buffer.length);
        pending.sort((a, b) => a.seq - b.seq);
        for (const item of pending) {
          if (item.seq > lastSentSeq) {
            const ok = await this.sendReplayMessage(entry, item.raw);
            if (!ok) return;
            lastSentSeq = item.seq;
            chunkSent += 1;
            if (chunkSent >= this.replayChunkSize) {
              chunkSent = 0;
              const drained = await this.waitForBufferDrain(entry);
              if (!drained) return;
            }
          }
        }
      }

      // Step 4: Switch to live
      entry.buffering = false;
    } catch {
      this.removeClient(entry);
      if (ws.readyState === WebSocket.OPEN) {
        ws.close(1011, 'Replay error');
      }
    }
  }

  private async waitForBufferDrain(entry: ClientEntry): Promise<boolean> {
    const highWater = Math.min(this.maxBufferedBytes, 256 * 1024);
    const lowWater = Math.floor(highWater / 2);

    if (entry.ws.readyState !== WebSocket.OPEN) {
      this.removeClient(entry);
      return false;
    }
    if (entry.ws.bufferedAmount <= highWater) {
      // Yield once per chunk so live broadcasts & event loop stay responsive
      await new Promise<void>((resolve) => setImmediate(resolve));
      return entry.ws.readyState === WebSocket.OPEN;
    }

    let lastAmount = entry.ws.bufferedAmount;
    let lastProgressAt = Date.now();

    while (entry.ws.readyState === WebSocket.OPEN && entry.ws.bufferedAmount > lowWater) {
      await new Promise<void>((resolve) => setTimeout(resolve, 15));
      const current = entry.ws.bufferedAmount;
      if (current < lastAmount) {
        // Socket is draining and making forward progress — reset stall timer
        lastAmount = current;
        lastProgressAt = Date.now();
      } else if (Date.now() - lastProgressAt >= this.replayStallTimeoutMs) {
        // Client completely stopped making progress; drop it
        this.removeClient(entry);
        try {
          entry.ws.terminate();
        } catch {
          // ignore
        }
        return false;
      }
    }

    if (entry.ws.readyState !== WebSocket.OPEN) {
      this.removeClient(entry);
      return false;
    }
    return true;
  }

  private async sendReplayMessage(entry: ClientEntry, raw: string): Promise<boolean> {
    const highWater = Math.min(this.maxBufferedBytes, 256 * 1024);
    if (entry.ws.bufferedAmount > highWater) {
      const ok = await this.waitForBufferDrain(entry);
      if (!ok) return false;
    }
    if (entry.ws.readyState !== WebSocket.OPEN) {
      this.removeClient(entry);
      return false;
    }
    entry.ws.send(raw);
    this.totalMessagesSent += 1;
    return true;
  }

  private safeSend(entry: ClientEntry, raw: string): boolean {
    if (entry.ws.readyState !== WebSocket.OPEN) {
      this.removeClient(entry);
      return false;
    }
    if (entry.ws.bufferedAmount > this.maxBufferedBytes) {
      // Backpressure: disconnect slow socket; it will reconnect and replay via `since`
      this.removeClient(entry);
      try {
        entry.ws.terminate();
      } catch {
        // ignore
      }
      return false;
    }
    entry.ws.send(raw);
    this.totalMessagesSent += 1;
    return true;
  }

  /**
   * Broadcasts locally AND invokes onPublish (for Redis pub/sub fan-out if enabled).
   */
  public broadcast(matchId: string, message: WsOutboundMessage): void {
    if (this.onPublish) {
      this.onPublish(matchId, message);
      return;
    }
    this.broadcastLocal(matchId, message);
  }

  /**
   * Delivers a message to sockets connected to this server instance.
   * Serializes JSON exactly once per broadcast.
   */
  public broadcastLocal(matchId: string, message: WsOutboundMessage): void {
    const started = performance.now();
    const room = this.rooms.get(matchId);
    if (!room || room.size === 0) return;

    const raw = JSON.stringify(message);
    const seq = message.type === 'ball' ? message.seq : null;

    for (const entry of Array.from(room)) {
      if (entry.buffering) {
        // Buffer only ball messages during replay so seq order is preserved without duplicates
        if (seq !== null) {
          entry.buffer.push({ seq, raw });
        }
        continue;
      }
      this.safeSend(entry, raw);
    }

    this.lastBroadcastMs = Math.round((performance.now() - started) * 100) / 100;
    this.totalBroadcasts += 1;
  }

  private runHeartbeat(): void {
    for (const room of this.rooms.values()) {
      for (const entry of Array.from(room)) {
        if (!entry.isAlive) {
          this.removeClient(entry);
          try {
            entry.ws.terminate();
          } catch {
            // ignore
          }
          continue;
        }
        entry.isAlive = false;
        try {
          if (entry.ws.readyState === WebSocket.OPEN) {
            entry.ws.ping();
          }
        } catch {
          this.removeClient(entry);
        }
      }
    }
  }

  public getConnectedCount(matchId?: string): number {
    if (matchId) return this.rooms.get(matchId)?.size ?? 0;
    let total = 0;
    for (const room of this.rooms.values()) {
      total += room.size;
    }
    return total;
  }

  public getStats(): {
    connectedClients: number;
    lastBroadcastMs: number;
    totalBroadcasts: number;
    totalMessagesSent: number;
  } {
    return {
      connectedClients: this.getConnectedCount(),
      lastBroadcastMs: this.lastBroadcastMs,
      totalBroadcasts: this.totalBroadcasts,
      totalMessagesSent: this.totalMessagesSent,
    };
  }

  public async close(): Promise<void> {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    for (const room of this.rooms.values()) {
      for (const entry of Array.from(room)) {
        try {
          entry.ws.close(1001, 'Server shutting down');
        } catch {
          // ignore
        }
      }
    }
    this.rooms.clear();
    await new Promise<void>((resolve) => {
      this.wss.close(() => resolve());
    });
  }
}
