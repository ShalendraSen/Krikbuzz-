export interface ModerationDecision {
  allow: boolean;
  reason: string;
}

export interface CommentaryBatchInput {
  seq: number;
  over: number;
  ball: number;
  batter: string;
  bowler: string;
  runs: number;
  batterRuns?: number;
  extraType: string | null;
  extraRuns: number;
  isWicket: boolean;
  wicketKind: string | null;
  scoreRuns: number;
  scoreWickets: number;
  deliveryType?: string | null;
  line?: string | null;
  length?: string | null;
  speedKph?: number | null;
  shot?: string | null;
  fieldArea?: string | null;
  fielder?: string | null;
  target?: number | null;
  ballsLeft?: number | null;
}

export interface CommentaryBatchOutput {
  seq: number;
  line: string;
}

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: {
    type: 'object';
    properties: Record<string, { type: string; description: string }>;
    required?: string[];
  };
}

export interface ToolSelection {
  tool: string | null;
  args: Record<string, unknown>;
}

export interface LLMProvider {
  readonly name: string;
  moderateChat(text: string, timeoutMs: number): Promise<ModerationDecision>;
  generateCommentaryBatch(
    balls: CommentaryBatchInput[],
    timeoutMs: number,
  ): Promise<CommentaryBatchOutput[]>;
  selectAskTool(
    question: string,
    tools: ToolDefinition[],
    timeoutMs: number,
  ): Promise<ToolSelection>;
  phraseSummary(
    highlights: Array<{ key: string; label: string; value: string; numbers: number[] }>,
    timeoutMs: number,
  ): Promise<string>;
}

export class DailyCallCounter {
  private dayKey = '';
  private count = 0;
  private readonly limit: number;

  constructor(limit: number) {
    this.limit = limit;
  }

  private refresh(): void {
    const today = new Date().toISOString().slice(0, 10);
    if (today !== this.dayKey) {
      this.dayKey = today;
      this.count = 0;
    }
  }

  public canCall(): boolean {
    this.refresh();
    return this.count < this.limit;
  }

  public increment(): void {
    this.refresh();
    this.count += 1;
  }

  public getStats(): { day: string; count: number; limit: number } {
    this.refresh();
    return { day: this.dayKey, count: this.count, limit: this.limit };
  }
}

export async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export class RateBackoff {
  private backoffUntil = 0;
  private consecutive429 = 0;

  public isCoolingDown(): boolean {
    return Date.now() < this.backoffUntil;
  }

  public record429(): void {
    this.consecutive429 += 1;
    const delayMs = Math.min(5 * 60_000, 10_000 * 2 ** (this.consecutive429 - 1));
    this.backoffUntil = Date.now() + delayMs;
  }

  public recordSuccess(): void {
    this.consecutive429 = 0;
    this.backoffUntil = 0;
  }
}
