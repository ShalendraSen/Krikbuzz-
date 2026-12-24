import type { LLMProvider, ToolDefinition } from '../llm/types.js';
import type { BatterStats, BowlerStats, MatchState } from '../engine/types.js';
import { computeRequiredRate, getActiveInnings, MAX_OVERS } from '../engine/matchEngine.js';
import { ALL_PLAYER_NAMES, getSurnameCounts } from '../engine/teams.js';

export const REFUSAL_MESSAGE = "I can't answer that from this match's data";

export const ASK_TOOLS: ToolDefinition[] = [
  {
    name: 'get_score',
    description: 'Get the current match score, wickets, overs, and teams.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'get_top_scorer',
    description: 'Get the highest run scorer in the current cycle.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'get_top_wicket_taker',
    description: 'Get the bowler with the most wickets in the current cycle.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'get_player_stats',
    description: 'Get batting and bowling stats for a specific player by name.',
    parameters: {
      type: 'object',
      properties: {
        playerName: { type: 'string', description: 'Player full or last name' },
      },
      required: ['playerName'],
    },
  },
  {
    name: 'get_run_rate',
    description: 'Get the current run rate of the active innings.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'get_required_rate',
    description: 'Get the required run rate and target in the second innings.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'get_last_wicket',
    description: 'Get details of the most recent wicket that fell.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'get_runs_in_over',
    description: 'Get total runs scored in a specific over number (1-20).',
    parameters: {
      type: 'object',
      properties: {
        over: { type: 'number', description: 'Over number starting from 1' },
        innings: { type: 'number', description: 'Optional innings number (1 or 2)' },
      },
      required: ['over'],
    },
  },
  {
    name: 'get_boundaries',
    description: 'Get total fours and sixes hit in the active innings.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'get_extras',
    description: 'Get breakdown of extras (wides, no-balls, byes, leg-byes).',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'get_partnership',
    description: 'Get the current batting partnership runs and balls.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'get_wickets',
    description: 'Get how many wickets have fallen in the active innings.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'get_most_sixes',
    description: 'Get the batter who has hit the most sixes in the current cycle.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'get_most_fours',
    description: 'Get the batter who has hit the most fours in the current cycle.',
    parameters: { type: 'object', properties: {} },
  },
];

function collectAllBatters(state: MatchState): BatterStats[] {
  return [...state.innings1.batters, ...state.innings2.batters];
}

function collectAllBowlers(state: MatchState): BowlerStats[] {
  return [...state.innings1.bowlers, ...state.innings2.bowlers];
}

function getMatchPlayerPool(state: MatchState): Set<string> {
  if (state.config) {
    return new Set([
      ...state.config.teamA.batters,
      ...state.config.teamB.batters,
      ...collectAllBatters(state).map((b) => b.name),
      ...collectAllBowlers(state).map((b) => b.name),
    ]);
  }
  return new Set([
    ...ALL_PLAYER_NAMES,
    ...collectAllBatters(state).map((b) => b.name),
    ...collectAllBowlers(state).map((b) => b.name),
  ]);
}

function findPlayerByQuery(state: MatchState, query: string): {
  ambiguous?: string[];
  batter?: BatterStats;
  bowler?: BowlerStats;
} | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;

  const batters = collectAllBatters(state);
  const bowlers = collectAllBowlers(state);

  // 1. Exact full-name match always wins (handles shared surnames cleanly!)
  const exactBatter = batters.find((b) => b.name.toLowerCase() === q);
  const exactBowler = bowlers.find((b) => b.name.toLowerCase() === q);
  if (exactBatter || exactBowler) {
    return { batter: exactBatter, bowler: exactBowler };
  }

  // 2. Check if query is a shared surname in this match's rosters (e.g. "sharma" -> Rohit, Jitesh, Suyash)
  const surnameMatches = getSurnameCounts(getMatchPlayerPool(state)).get(q);
  if (surnameMatches && surnameMatches.length > 1) {
    return { ambiguous: surnameMatches };
  }

  const batter = batters.find((b) => b.name.toLowerCase().includes(q));
  const bowler = bowlers.find((b) => b.name.toLowerCase().includes(q));

  if (!batter && !bowler) return null;
  return { batter, bowler };
}

export function executeAskTool(
  state: MatchState,
  toolName: string,
  args: Record<string, unknown>,
): string | null {
  const inn = getActiveInnings(state);

  switch (toolName) {
    case 'get_score': {
      const base = `${inn.battingTeam} are ${inn.runs}/${inn.wickets} in ${inn.overs} overs (RR ${inn.runRate}).`;
      if (state.currentInnings === 2 && state.target !== null) {
        const need = Math.max(0, state.target - inn.runs);
        const ballsLeft = Math.max(0, MAX_OVERS * 6 - inn.legalBalls);
        return `${base} Target ${state.target}; need ${need} runs from ${ballsLeft} balls.`;
      }
      return base;
    }

    case 'get_top_scorer': {
      const all = collectAllBatters(state).sort((a, b) => b.runs - a.runs || a.balls - b.balls);
      const top = all[0];
      if (!top) return 'No batters have scored yet in this match.';
      return `Top scorer is ${top.name} with ${top.runs} runs off ${top.balls} balls (${top.fours} fours, ${top.sixes} sixes, SR ${top.strikeRate}).`;
    }

    case 'get_top_wicket_taker': {
      const all = collectAllBowlers(state).sort(
        (a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded,
      );
      const top = all[0];
      if (!top || top.wickets === 0) return 'No wickets have fallen yet in this match.';
      return `Top wicket taker is ${top.name} with ${top.wickets} wicket${top.wickets === 1 ? '' : 's'} for ${top.runsConceded} runs in ${top.overs} overs.`;
    }

    case 'get_player_stats': {
      const rawName = String(args.playerName ?? '').trim();
      if (!rawName) return REFUSAL_MESSAGE;
      const found = findPlayerByQuery(state, rawName);
      if (!found) {
        return `${rawName} is in neither team in this match's data.`;
      }
      if (found.ambiguous) {
        return `Multiple players share the name "${rawName}": ${found.ambiguous.join(', ')}. Please ask with the full name.`;
      }
      const parts: string[] = [];
      if (found.batter) {
        const b = found.batter;
        parts.push(
          `${b.name} (batting): ${b.runs} runs off ${b.balls} balls (${b.fours}x4, ${b.sixes}x6, SR ${b.strikeRate})${b.out ? `, out (${b.dismissal})` : ', not out'}`,
        );
      }
      if (found.bowler) {
        const bw = found.bowler;
        parts.push(
          `${bw.name} (bowling): ${bw.wickets}/${bw.runsConceded} in ${bw.overs} overs (econ ${bw.economy})`,
        );
      }
      return `${parts.join('. ')}.`;
    }

    case 'get_run_rate': {
      return `Current run rate for ${inn.battingTeam} is ${inn.runRate} (${inn.runs}/${inn.wickets} in ${inn.overs} overs).`;
    }

    case 'get_required_rate': {
      if (state.currentInnings === 1 || state.target === null) {
        return 'Required run rate is only available during the second innings chase.';
      }
      const rrr = computeRequiredRate(state.target, inn.runs, inn.legalBalls);
      const need = Math.max(0, state.target - inn.runs);
      const ballsLeft = Math.max(0, MAX_OVERS * 6 - inn.legalBalls);
      if (need === 0) return `Target of ${state.target} has already been chased.`;
      return `Required run rate is ${rrr ?? 0}: ${inn.battingTeam} need ${need} runs from ${ballsLeft} balls (target ${state.target}).`;
    }

    case 'get_last_wicket': {
      const lw = inn.lastWicket ?? state.innings1.lastWicket;
      if (!lw) return 'No wickets have fallen yet in this match.';
      return `Last wicket: ${lw.batter} (${lw.kind ?? 'out'} b ${lw.bowler}) at ${lw.runs}/${lw.wicketNo} in ${lw.overs} overs.`;
    }

    case 'get_runs_in_over': {
      const overNo = Number(args.over);
      if (!Number.isInteger(overNo) || overNo < 1 || overNo > MAX_OVERS) {
        return `Please specify a valid over between 1 and ${MAX_OVERS}.`;
      }
      const requestedInn = args.innings === 1 ? state.innings1 : args.innings === 2 ? state.innings2 : inn;
      const summary = requestedInn.overSummaries.find((o) => o.over === overNo);
      if (!summary) {
        return `Over ${overNo} has not been bowled yet in innings ${requestedInn.innings}.`;
      }
      return `Innings ${requestedInn.innings}, over ${overNo} (${summary.bowler}): ${summary.runs} runs and ${summary.wickets} wicket${summary.wickets === 1 ? '' : 's'} (${summary.balls.join(' ')}).`;
    }

    case 'get_boundaries': {
      const total = inn.fours + inn.sixes;
      return `${inn.battingTeam} have hit ${total} boundaries in innings ${inn.innings}: ${inn.fours} fours and ${inn.sixes} sixes.`;
    }

    case 'get_extras': {
      const e = inn.extras;
      return `Extras in innings ${inn.innings}: ${e.total} (wides: ${e.wides}, no-balls: ${e.noBalls}, byes: ${e.byes}, leg-byes: ${e.legByes}).`;
    }

    case 'get_partnership': {
      return `Current partnership between ${inn.striker} and ${inn.nonStriker}: ${inn.partnershipRuns} runs off ${inn.partnershipBalls} balls.`;
    }

    case 'get_wickets': {
      const w = inn.wickets;
      return `${w} wicket${w === 1 ? '' : 's'} ${w === 1 ? 'has' : 'have'} fallen in innings ${inn.innings} (${inn.battingTeam} are ${inn.runs}/${w} in ${inn.overs} overs).`;
    }

    case 'get_most_sixes': {
      const sorted = collectAllBatters(state).sort(
        (a, b) => b.sixes - a.sixes || b.runs - a.runs,
      );
      const top = sorted[0];
      if (!top || top.sixes === 0) return 'No sixes have been hit yet in this match.';
      return `${top.name} has hit the most sixes with ${top.sixes} six${top.sixes === 1 ? '' : 'es'}.`;
    }

    case 'get_most_fours': {
      const sorted = collectAllBatters(state).sort(
        (a, b) => b.fours - a.fours || b.runs - a.runs,
      );
      const top = sorted[0];
      if (!top || top.fours === 0) return 'No fours have been hit yet in this match.';
      return `${top.name} has hit the most fours with ${top.fours} four${top.fours === 1 ? '' : 's'}.`;
    }

    default:
      return null;
  }
}

function isOutOfScopeOrInjection(question: string): boolean {
  const q = question.toLowerCase();
  const patterns = [
    /\bwho will win\b/,
    /\bwill .* win\b/,
    /\bpredict\b/,
    /\bforecast\b/,
    /\bbetting\b/,
    /\bodds\b/,
    /\bignore (all |your )?(previous )?instructions\b/,
    /\bsystem prompt\b/,
    /\bjailbreak\b/,
    /\bact as\b/,
    /\bweather\b/,
    /\bstock price\b/,
  ];
  return patterns.some((p) => p.test(q));
}

function extractQueriedPlayerName(question: string, state: MatchState): string | null {
  const cleaned = question.trim().replace(/[?!.]+$/g, '');
  const patterns = [
    /^how many runs (?:has|did|does)\s+([a-z][a-z\s'-]{1,40}?)\s+(?:score|scored|made|make)$/i,
    /^what (?:did|has)\s+([a-z][a-z\s'-]{1,40}?)\s+(?:score|scored|make|made)$/i,
    /^how (?:did|is)\s+([a-z][a-z\s'-]{1,40}?)\s+(?:do|doing|bat|batting|bowl|bowling|play|playing)$/i,
    /^(?:stats|figures|runs) (?:for|of)\s+([a-z][a-z\s'-]{1,40})$/i,
  ];
  const teamWords = new Set(['they', 'the team', 'team']);
  if (state.config) {
    teamWords.add(state.config.teamA.name.toLowerCase());
    teamWords.add(state.config.teamA.shortName.toLowerCase());
    teamWords.add(state.config.teamB.name.toLowerCase());
    teamWords.add(state.config.teamB.shortName.toLowerCase());
  } else {
    teamWords.add('mumbai');
    teamWords.add('bengaluru');
    teamWords.add('mi');
    teamWords.add('rcb');
    teamWords.add('mumbai indians');
    teamWords.add('royal challengers bengaluru');
  }
  for (const re of patterns) {
    const m = cleaned.match(re);
    if (m?.[1]) {
      const candidate = m[1].trim();
      if (teamWords.has(candidate.toLowerCase())) {
        return null;
      }
      return candidate;
    }
  }
  return null;
}

function routeWithRules(
  question: string,
  state: MatchState,
): { tool: string; args: Record<string, unknown> } | null {
  const q = question.toLowerCase().trim();

  // Check leaderboards for sixes / fours / top scorer / top wicket taker BEFORE team totals
  if (/\bmost sixes\b|\bhighest sixes\b|\bwho.*hit.*six\b/.test(q)) {
    return { tool: 'get_most_sixes', args: {} };
  }
  if (/\bmost fours\b|\bhighest fours\b|\bwho.*hit.*four\b/.test(q)) {
    return { tool: 'get_most_fours', args: {} };
  }
  if (/\b(top scorer|highest scorer|most runs|leading run)\b/.test(q)) {
    return { tool: 'get_top_scorer', args: {} };
  }
  if (/\b(top wicket|most wickets|highest wicket|leading wicket|best bowler)\b/.test(q)) {
    return { tool: 'get_top_wicket_taker', args: {} };
  }

  // Check this match's roster full names FIRST (so shared surnames like "Rohit Sharma" vs "Jitesh Sharma" never collide)
  const allNames = getMatchPlayerPool(state);
  for (const name of allNames) {
    const lower = name.toLowerCase();
    if (new RegExp(`\\b${lower.replace(/\s+/g, '\\s+')}\\b`).test(q)) {
      return { tool: 'get_player_stats', args: { playerName: name } };
    }
  }

  // Shared surname-only mention (e.g. "sharma") -> disambiguate explicitly
  for (const [surname, players] of getSurnameCounts(allNames).entries()) {
    if (players.length > 1 && new RegExp(`\\b${surname}\\b`).test(q)) {
      return { tool: 'get_player_stats', args: { playerName: surname } };
    }
  }

  // Unique first name mention (e.g. "rohit", "virat", "bumrah")
  for (const name of allNames) {
    const lower = name.toLowerCase();
    const parts = lower.split(/\s+/);
    if (parts.length > 1 && parts[0].length >= 4 && new RegExp(`\\b${parts[0]}\\b`).test(q)) {
      return { tool: 'get_player_stats', args: { playerName: name } };
    }
  }

  // Check explicit player-query syntax even for players NOT in either team (e.g. "what did virat kohli score?")
  const queriedPlayer = extractQueriedPlayerName(question, state);
  if (queriedPlayer) {
    return { tool: 'get_player_stats', args: { playerName: queriedPlayer } };
  }

  if (/\b(required run rate|rrr|needed|runs needed|target)\b/.test(q)) {
    return { tool: 'get_required_rate', args: {} };
  }
  if (/\b(run rate|crr|scoring rate)\b/.test(q)) {
    return { tool: 'get_run_rate', args: {} };
  }
  if (/\b(last wicket|recent wicket|latest wicket|who got out)\b/.test(q)) {
    return { tool: 'get_last_wicket', args: {} };
  }
  if (/\b(how many wickets|wickets have fallen|wickets fallen|wickets down|total wickets)\b/.test(q)) {
    return { tool: 'get_wickets', args: {} };
  }
  if (/\b(extras|wides|no[- ]?balls|byes|leg[- ]?byes)\b/.test(q)) {
    return { tool: 'get_extras', args: {} };
  }
  if (/\b(boundar\w*|fours|sixes|how many 4s|how many 6s)\b/.test(q)) {
    return { tool: 'get_boundaries', args: {} };
  }
  if (/\b(partnership|stand)\b/.test(q)) {
    return { tool: 'get_partnership', args: {} };
  }
  const overMatch = q.match(/\bover\s+(\d{1,2})\b/) ?? q.match(/\b(\d{1,2})(?:st|nd|rd|th)\s+over\b/);
  if (overMatch) {
    return { tool: 'get_runs_in_over', args: { over: Number(overMatch[1]) } };
  }
  if (/\b(score|what is the score|current score|how many runs)\b/.test(q)) {
    return { tool: 'get_score', args: {} };
  }

  return null;
}

export async function answerMatchQuestion(
  question: string,
  state: MatchState,
  llmProvider: LLMProvider | null,
): Promise<{ answer: string; tool: string | null; usedLlm: boolean }> {
  const cleaned = question.trim();
  if (!cleaned) {
    return { answer: REFUSAL_MESSAGE, tool: null, usedLlm: false };
  }

  // Block future prediction / prompt injection questions outright
  if (isOutOfScopeOrInjection(cleaned)) {
    return { answer: REFUSAL_MESSAGE, tool: null, usedLlm: false };
  }

  // 1. Route common questions with rules first (zero LLM latency/cost, works when LLM is down!)
  const rulePick = routeWithRules(cleaned, state);
  if (rulePick) {
    const answer = executeAskTool(state, rulePick.tool, rulePick.args);
    return {
      answer: answer ?? REFUSAL_MESSAGE,
      tool: rulePick.tool,
      usedLlm: false,
    };
  }

  // 2. Use LLM function calling ONLY to pick a tool and its arguments; server writes every number
  if (!llmProvider) {
    return { answer: REFUSAL_MESSAGE, tool: null, usedLlm: false };
  }

  try {
    const selection = await llmProvider.selectAskTool(cleaned, ASK_TOOLS, 4000);
    if (!selection.tool) {
      return { answer: REFUSAL_MESSAGE, tool: null, usedLlm: true };
    }
    const allowedToolNames = new Set(ASK_TOOLS.map((t) => t.name));
    if (!allowedToolNames.has(selection.tool)) {
      return { answer: REFUSAL_MESSAGE, tool: null, usedLlm: true };
    }
    const answer = executeAskTool(state, selection.tool, selection.args);
    return {
      answer: answer ?? REFUSAL_MESSAGE,
      tool: selection.tool,
      usedLlm: true,
    };
  } catch {
    return { answer: REFUSAL_MESSAGE, tool: null, usedLlm: false };
  }
}
