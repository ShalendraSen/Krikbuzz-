import type { DbDatabase } from '../db/types.js';
import type { LLMService } from '../llm/index.js';
import type { CommentaryBatchInput } from '../llm/types.js';
import type { WsHub } from '../ws/hub.js';
import type { BallRecord } from '../engine/types.js';
import { validateBallCommentaryLine } from './guardrails.js';

export class CommentaryWorker {
  private readonly db: DbDatabase;
  private readonly wsHub: WsHub;
  private readonly llm: LLMService;
  private readonly batchIntervalMs: number;
  private readonly rosterProvider?: (matchId: string) => {
    rosterNames: string[];
    extraAllowedWords: string[];
  } | null;
  private readonly pendingByMatch = new Map<string, CommentaryBatchInput[]>();
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    db: DbDatabase,
    wsHub: WsHub,
    llm: LLMService,
    batchIntervalMs = 10_000,
    rosterProvider?: (matchId: string) => {
      rosterNames: string[];
      extraAllowedWords: string[];
    } | null,
  ) {
    this.db = db;
    this.wsHub = wsHub;
    this.llm = llm;
    this.batchIntervalMs = batchIntervalMs;
    this.rosterProvider = rosterProvider;
  }

  public start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.flushAll();
    }, this.batchIntervalMs);
    this.timer.unref?.();
  }

  public stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  public enqueue(ball: BallRecord): void {
    // Only batch when at least one client is watching and commentary LLM is available
    if (this.wsHub.getConnectedCount(ball.matchId) === 0) return;
    if (!this.llm.commentary) return;

    let queue = this.pendingByMatch.get(ball.matchId);
    if (!queue) {
      queue = [];
      this.pendingByMatch.set(ball.matchId, queue);
    }
    queue.push({
      seq: ball.seq,
      over: ball.over,
      ball: ball.ball,
      batter: ball.batter,
      bowler: ball.bowler,
      runs: ball.totalRuns,
      batterRuns: ball.batterRuns,
      extraType: ball.extraType,
      extraRuns: ball.extraRuns,
      isWicket: ball.isWicket,
      wicketKind: ball.wicketKind,
      scoreRuns: ball.scoreRuns,
      scoreWickets: ball.scoreWickets,
      deliveryType: ball.details?.deliveryType ?? null,
      line: ball.details?.line ?? null,
      length: ball.details?.length ?? null,
      speedKph: ball.details?.speedKph ?? null,
      shot: ball.details?.shot ?? null,
      fieldArea: ball.details?.fieldArea ?? null,
      fielder: ball.details?.fielder ?? null,
    });
    // Cap backlog so memory stays bounded
    if (queue.length > 10) {
      queue.splice(0, queue.length - 10);
    }
  }

  public async flushAll(): Promise<number> {
    if (this.running || !this.llm.commentary) return 0;
    this.running = true;
    let updatedCount = 0;

    try {
      for (const [matchId, queue] of Array.from(this.pendingByMatch.entries())) {
        if (queue.length === 0) continue;
        if (this.wsHub.getConnectedCount(matchId) === 0) {
          queue.length = 0;
          continue;
        }
        const batch = queue.splice(0, 8);
        const bySeq = new Map(batch.map((b) => [b.seq, b]));

        try {
          const lines = await this.llm.commentary.generateCommentaryBatch(batch, 6000);
          for (const item of lines) {
            const ballData = bySeq.get(item.seq);
            if (!ballData) continue;

            // Reject any line with invented numbers or unknown player names
            const rosterInfo = this.rosterProvider?.(matchId);
            if (
              !validateBallCommentaryLine(item.line, {
                ...ballData,
                rosterNames: rosterInfo?.rosterNames,
                extraAllowedWords: rosterInfo?.extraAllowedWords,
              })
            ) {
              continue;
            }

            await this.db.query(
              'UPDATE balls SET ai_commentary = $1 WHERE match_id = $2 AND seq = $3',
              [item.line, matchId, item.seq],
            );

            this.wsHub.broadcast(matchId, {
              type: 'commentary',
              seq: item.seq,
              matchId,
              text: item.line,
            });
            updatedCount += 1;
          }
        } catch {
          // On quota, timeout, or provider error keep instant template commentary
        }
      }
    } finally {
      this.running = false;
    }

    return updatedCount;
  }
}
