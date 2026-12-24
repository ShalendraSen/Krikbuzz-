import { Redis } from 'ioredis';
import { randomUUID } from 'node:crypto';
import type { WsHub, WsOutboundMessage } from '../ws/hub.js';
import type { PublicBallMessage } from '../engine/types.js';
import { RedisRateLimiter, type RateLimiter } from '../auth/rateLimit.js';

const PUBSUB_CHANNEL = 'krikbuzz:events';
const LEADER_LOCK_KEY = 'krikbuzz:leader';
const LEADER_TTL_MS = 10_000;
const LEADER_RENEW_MS = 3_500;

export interface GapFiller {
  getBallsBetween(matchId: string, afterSeq: number, beforeSeq: number): Promise<PublicBallMessage[]>;
}

export class RedisCoordinator {
  public readonly instanceId = randomUUID().slice(0, 8);
  private readonly pub: Redis;
  private readonly sub: Redis;
  private readonly wsHub: WsHub;
  private readonly gapFiller: GapFiller;
  private readonly lastSeenSeq = new Map<string, number>();
  private leaderTimer: NodeJS.Timeout | null = null;
  private isLeader = false;
  private onLeadershipChange?: (isLeader: boolean) => void;

  constructor(
    redisUrl: string,
    wsHub: WsHub,
    gapFiller: GapFiller,
    onLeadershipChange?: (isLeader: boolean) => void,
  ) {
    this.pub = new Redis(redisUrl, { maxRetriesPerRequest: 3 });
    this.sub = new Redis(redisUrl, { maxRetriesPerRequest: 3 });
    this.wsHub = wsHub;
    this.gapFiller = gapFiller;
    this.onLeadershipChange = onLeadershipChange;
  }

  public createRateLimiter(): RateLimiter {
    return new RedisRateLimiter(this.pub as unknown as ConstructorParameters<typeof RedisRateLimiter>[0]);
  }

  public async start(): Promise<void> {
    await this.sub.subscribe(PUBSUB_CHANNEL);
    this.sub.on('message', (_channel, raw) => {
      void this.handleIncoming(raw);
    });

    await this.tryAcquireOrRenew();
    this.leaderTimer = setInterval(() => {
      void this.tryAcquireOrRenew();
    }, LEADER_RENEW_MS);
    this.leaderTimer.unref?.();
  }

  public getIsLeader(): boolean {
    return this.isLeader;
  }

  public publish(matchId: string, message: WsOutboundMessage): void {
    void this.pub.publish(PUBSUB_CHANNEL, JSON.stringify({ matchId, message }));
  }

  private async handleIncoming(raw: string): Promise<void> {
    try {
      const envelope = JSON.parse(raw) as { matchId: string; message: WsOutboundMessage };
      const { matchId, message } = envelope;

      if (message.type === 'ball') {
        const last = this.lastSeenSeq.get(matchId);
        // Fill any seq gap from the database before forwarding to local clients
        if (last !== undefined && message.seq > last + 1) {
          const missed = await this.gapFiller.getBallsBetween(matchId, last, message.seq);
          for (const m of missed) {
            this.wsHub.broadcastLocal(matchId, m);
          }
        }
        this.lastSeenSeq.set(matchId, Math.max(last ?? 0, message.seq));
      }

      this.wsHub.broadcastLocal(matchId, message);
    } catch {
      // ignore malformed pub/sub payload
    }
  }

  private async tryAcquireOrRenew(): Promise<void> {
    try {
      const acquired = await this.pub.set(
        LEADER_LOCK_KEY,
        this.instanceId,
        'PX',
        LEADER_TTL_MS,
        'NX',
      );
      let nextLeader = false;
      if (acquired === 'OK') {
        nextLeader = true;
      } else {
        // Renew TTL only if we still own the lock
        const lua =
          "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('pexpire', KEYS[1], ARGV[2]) else return 0 end";
        const renewed = await this.pub.eval(lua, 1, LEADER_LOCK_KEY, this.instanceId, LEADER_TTL_MS);
        nextLeader = Number(renewed) === 1;
      }

      if (nextLeader !== this.isLeader) {
        this.isLeader = nextLeader;
        this.onLeadershipChange?.(this.isLeader);
      }
    } catch {
      if (this.isLeader) {
        this.isLeader = false;
        this.onLeadershipChange?.(false);
      }
    }
  }

  public async stop(): Promise<void> {
    if (this.leaderTimer) {
      clearInterval(this.leaderTimer);
      this.leaderTimer = null;
    }
    try {
      if (this.isLeader) {
        const lua =
          "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end";
        await this.pub.eval(lua, 1, LEADER_LOCK_KEY, this.instanceId);
      }
    } catch {
      // ignore
    }
    this.isLeader = false;
    await this.sub.quit();
    await this.pub.quit();
  }
}
