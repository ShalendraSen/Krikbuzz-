import type { DbDatabase } from '../db/types.js';
import type { LLMService } from '../llm/index.js';
import type { WsHub } from '../ws/hub.js';
import type { HighlightItem, InningsState } from '../engine/types.js';
import { computeInningsHighlights, generateTemplateSummary } from '../engine/matchEngine.js';
import { validateSummaryText } from './guardrails.js';

export async function generateAndBroadcastInningsSummary(
  db: DbDatabase,
  wsHub: WsHub | null,
  llm: LLMService,
  params: {
    matchId: string;
    cycle: number;
    innings: 1 | 2;
    inningsState: InningsState;
  },
): Promise<{ highlights: HighlightItem[]; text: string; usedLlm: boolean }> {
  const highlights = computeInningsHighlights(params.inningsState);
  let text = generateTemplateSummary(highlights);
  let usedLlm = false;

  if (llm.commentary) {
    try {
      const candidate = await llm.commentary.phraseSummary(highlights, 5000);
      if (candidate && validateSummaryText(candidate, highlights)) {
        text = candidate;
        usedLlm = true;
      }
    } catch {
      // Template fallback stands
    }
  }

  await db.query(
    `INSERT INTO innings_summaries (match_id, cycle, innings, highlights_json, summary_text, used_llm)
     VALUES ($1, $2, $3, $4::jsonb, $5, $6)
     ON CONFLICT (match_id, cycle, innings)
     DO UPDATE SET highlights_json = EXCLUDED.highlights_json, summary_text = EXCLUDED.summary_text, used_llm = EXCLUDED.used_llm`,
    [
      params.matchId,
      params.cycle,
      params.innings,
      JSON.stringify(highlights),
      text,
      usedLlm,
    ],
  );

  if (wsHub) {
    wsHub.broadcast(params.matchId, {
      type: 'summary',
      matchId: params.matchId,
      cycle: params.cycle,
      innings: params.innings,
      highlights,
      text,
    });
  }

  return { highlights, text, usedLlm };
}
