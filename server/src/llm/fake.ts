import type {
  CommentaryBatchInput,
  CommentaryBatchOutput,
  LLMProvider,
  ModerationDecision,
  ToolDefinition,
  ToolSelection,
} from './types.js';

export interface FakeProviderHandlers {
  moderateChat?: (text: string, timeoutMs: number) => Promise<ModerationDecision>;
  generateCommentaryBatch?: (
    balls: CommentaryBatchInput[],
    timeoutMs: number,
  ) => Promise<CommentaryBatchOutput[]>;
  selectAskTool?: (
    question: string,
    tools: ToolDefinition[],
    timeoutMs: number,
  ) => Promise<ToolSelection>;
  phraseSummary?: (
    highlights: Array<{ key: string; label: string; value: string; numbers: number[] }>,
    timeoutMs: number,
  ) => Promise<string>;
}

export class FakeLLMProvider implements LLMProvider {
  public readonly name = 'fake';
  public calls = {
    moderateChat: 0,
    generateCommentaryBatch: 0,
    selectAskTool: 0,
    phraseSummary: 0,
  };
  private readonly handlers: FakeProviderHandlers;

  constructor(handlers: FakeProviderHandlers = {}) {
    this.handlers = handlers;
  }

  async moderateChat(text: string, timeoutMs: number): Promise<ModerationDecision> {
    this.calls.moderateChat += 1;
    if (this.handlers.moderateChat) return this.handlers.moderateChat(text, timeoutMs);
    return { allow: true, reason: 'clean' };
  }

  async generateCommentaryBatch(
    balls: CommentaryBatchInput[],
    timeoutMs: number,
  ): Promise<CommentaryBatchOutput[]> {
    this.calls.generateCommentaryBatch += 1;
    if (this.handlers.generateCommentaryBatch) {
      return this.handlers.generateCommentaryBatch(balls, timeoutMs);
    }
    return balls.map((b) => ({
      seq: b.seq,
      line: `${b.batter} faces ${b.bowler} and scores ${b.runs} run${b.runs === 1 ? '' : 's'}.`,
    }));
  }

  async selectAskTool(
    question: string,
    tools: ToolDefinition[],
    timeoutMs: number,
  ): Promise<ToolSelection> {
    this.calls.selectAskTool += 1;
    if (this.handlers.selectAskTool) return this.handlers.selectAskTool(question, tools, timeoutMs);
    return { tool: null, args: {} };
  }

  async phraseSummary(
    highlights: Array<{ key: string; label: string; value: string; numbers: number[] }>,
    timeoutMs: number,
  ): Promise<string> {
    this.calls.phraseSummary += 1;
    if (this.handlers.phraseSummary) return this.handlers.phraseSummary(highlights, timeoutMs);
    return highlights.map((h) => h.value).join(' ');
  }
}
