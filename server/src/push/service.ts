import webpush from 'web-push';
import type { AppConfig } from '../config.js';
import type { DbDatabase } from '../db/types.js';
import type { BallRecord } from '../engine/types.js';

export interface PushSubscriptionInput {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export class WebPushService {
  private readonly db: DbDatabase;
  private readonly enabled: boolean;
  private readonly publicKey: string | null;
  private readonly queue: BallRecord[] = [];
  private draining = false;

  constructor(db: DbDatabase, config: AppConfig) {
    this.db = db;
    this.enabled = config.webPushEnabled;
    this.publicKey = config.vapidPublicKey ?? null;

    if (this.enabled && config.vapidPublicKey && config.vapidPrivateKey) {
      webpush.setVapidDetails(config.vapidSubject, config.vapidPublicKey, config.vapidPrivateKey);
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public getPublicKey(): string | null {
    return this.publicKey;
  }

  public async subscribe(userId: number | null, sub: PushSubscriptionInput): Promise<void> {
    await this.db.query(
      `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (endpoint) DO UPDATE SET user_id = EXCLUDED.user_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth`,
      [userId, sub.endpoint, sub.keys.p256dh, sub.keys.auth],
    );
  }

  public async unsubscribe(endpoint: string): Promise<void> {
    await this.db.query('DELETE FROM push_subscriptions WHERE endpoint = $1', [endpoint]);
  }

  public enqueueWicket(ball: BallRecord): void {
    if (!this.enabled || !ball.isWicket) return;
    this.queue.push(ball);
    if (!this.draining) {
      void this.drain();
    }
  }

  private async drain(): Promise<void> {
    this.draining = true;
    try {
      while (this.queue.length > 0) {
        const ball = this.queue.shift()!;
        const subs = await this.db.query<{
          id: string | number;
          endpoint: string;
          p256dh: string;
          auth: string;
          last_wicket_seq: number;
        }>(
          'SELECT id, endpoint, p256dh, auth, last_wicket_seq FROM push_subscriptions WHERE last_wicket_seq < $1',
          [ball.seq],
        );

        const payload = JSON.stringify({
          title: `WICKET! ${ball.dismissedBatter ?? ball.batter}`,
          body: `${ball.scoreRuns}/${ball.scoreWickets} (${ball.scoreOvers}) — ${ball.wicketKind ?? 'out'} b ${ball.bowler}`,
          url: '/',
          seq: ball.seq,
        });

        for (const sub of subs.rows) {
          try {
            await webpush.sendNotification(
              { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
              payload,
            );
            await this.db.query(
              'UPDATE push_subscriptions SET last_wicket_seq = $1 WHERE id = $2',
              [ball.seq, sub.id],
            );
          } catch (err: unknown) {
            const status = (err as { statusCode?: number }).statusCode;
            if (status === 404 || status === 410) {
              // Remove dead subscriptions
              await this.db.query('DELETE FROM push_subscriptions WHERE id = $1', [sub.id]);
            }
          }
        }
      }
    } finally {
      this.draining = false;
    }
  }
}
