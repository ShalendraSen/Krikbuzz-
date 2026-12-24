import { TEAM_A, TEAM_B, type TeamRoster } from './teams.js';
import {
  generateBallDetails,
  generateEndOfOverSummary,
  generateRichTemplateCommentary,
} from './commentaryGenerator.js';
import { computeWinProbability } from './winProbability.js';
import type {
  BallRecord,
  BatterStats,
  BowlerStats,
  DeliveryInput,
  ExtraType,
  HighlightItem,
  InningsState,
  MatchConfig,
  MatchState,
  PublicBallMessage,
  WicketKind,
} from './types.js';

export const MAX_OVERS = 20;
export const MAX_WICKETS = 10;
export const MAX_BOWLER_OVERS = 4;

export function formatOvers(legalBalls: number): string {
  const completed = Math.floor(legalBalls / 6);
  const rem = legalBalls % 6;
  return `${completed}.${rem}`;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function computeRunRate(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return round2((runs / legalBalls) * 6);
}

export function computeRequiredRate(
  target: number | null,
  currentRuns: number,
  legalBalls: number,
): number | null {
  if (target === null) return null;
  const needed = target - currentRuns;
  if (needed <= 0) return 0;
  const ballsLeft = MAX_OVERS * 6 - legalBalls;
  if (ballsLeft <= 0) return null;
  return round2((needed / ballsLeft) * 6);
}

export function getTeamsForInnings(
  innings: 1 | 2,
  config?: MatchConfig,
): { batting: TeamRoster; bowling: TeamRoster } {
  const a = config?.teamA ?? TEAM_A;
  const b = config?.teamB ?? TEAM_B;
  return innings === 1 ? { batting: a, bowling: b } : { batting: b, bowling: a };
}

function createInitialInnings(innings: 1 | 2, config?: MatchConfig): InningsState {
  const { batting, bowling } = getTeamsForInnings(innings, config);
  const batters: BatterStats[] = batting.batters.slice(0, 2).map((name) => ({
    name,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    strikeRate: 0,
    out: false,
    dismissal: null,
  }));

  const firstBowler = bowling.bowlers[0];
  const bowlers: BowlerStats[] = [
    {
      name: firstBowler,
      legalBalls: 0,
      overs: '0.0',
      runsConceded: 0,
      wickets: 0,
      wides: 0,
      noBalls: 0,
      economy: 0,
      completedOvers: 0,
    },
  ];

  return {
    innings,
    battingTeam: batting.name,
    bowlingTeam: bowling.name,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    overs: '0.0',
    runRate: 0,
    extras: { total: 0, wides: 0, noBalls: 0, byes: 0, legByes: 0 },
    batters,
    bowlers,
    fallOfWickets: [],
    overSummaries: [],
    striker: batting.batters[0],
    nonStriker: batting.batters[1],
    currentBowler: firstBowler,
    lastOverBowler: null,
    nextBatterIndex: 2,
    currentOverBalls: 0,
    currentOverRuns: 0,
    partnershipRuns: 0,
    partnershipBalls: 0,
    fours: 0,
    sixes: 0,
    lastWicket: null,
    completed: false,
    endReason: null,
  };
}

export function createInitialState(matchId: string, cycle: number, config?: MatchConfig): MatchState {
  const base: MatchState = {
    matchId,
    cycle,
    config,
    status: 'live',
    currentInnings: 1,
    target: null,
    winner: null,
    resultText: null,
    innings1: createInitialInnings(1, config),
    innings2: createInitialInnings(2, config),
    openPrediction: { cycle, innings: 1, over: 1 },
    overJustEnded: null,
    inningsJustEnded: null,
    lastBall: null,
  };
  base.winProbability = computeWinProbability(base, null);
  return base;
}

export function selectNextBowler(innings: InningsState, roster: TeamRoster): string {
  const bowlerMap = new Map(innings.bowlers.map((b) => [b.name, b]));
  const eligible = roster.bowlers.filter((name) => {
    if (name === innings.lastOverBowler) return false;
    const stats = bowlerMap.get(name);
    return !stats || stats.completedOvers < MAX_BOWLER_OVERS;
  });

  if (eligible.length === 0) {
    // Fallback if somehow exhausted (shouldn't happen with 6 bowlers x 4 overs = 24 > 20)
    return roster.bowlers.find((n) => n !== innings.lastOverBowler) ?? roster.bowlers[0];
  }

  // Pick the eligible bowler with fewest completed overs, rotating deterministically by index
  const overIndex = Math.floor(innings.legalBalls / 6);
  const rotated = [...eligible.slice(overIndex % eligible.length), ...eligible.slice(0, overIndex % eligible.length)];
  rotated.sort((a, b) => {
    const ao = bowlerMap.get(a)?.completedOvers ?? 0;
    const bo = bowlerMap.get(b)?.completedOvers ?? 0;
    return ao - bo;
  });
  return rotated[0];
}

function ballBadge(
  batterRuns: number,
  extraType: ExtraType | null,
  extraRuns: number,
  isWicket: boolean,
): string {
  if (isWicket) return 'W';
  if (extraType === 'wide') return extraRuns > 1 ? `${extraRuns}Wd` : 'Wd';
  if (extraType === 'no_ball') {
    const total = batterRuns + extraRuns;
    return total > 1 ? `${total}Nb` : 'Nb';
  }
  if (extraType === 'bye') return `${extraRuns}B`;
  if (extraType === 'leg_bye') return `${extraRuns}Lb`;
  return String(batterRuns);
}

export function generateTemplateCommentary(ball: {
  over: number;
  ball: number;
  batter: string;
  bowler: string;
  batterRuns: number;
  extraType: ExtraType | null;
  extraRuns: number;
  totalRuns: number;
  isWicket: boolean;
  wicketKind: WicketKind | null;
  dismissedBatter: string | null;
  scoreRuns: number;
  scoreWickets: number;
}): string {
  const completedOver = Math.max(0, ball.over - 1);
  const overLabel =
    ball.extraType === 'wide'
      ? `${completedOver}.${ball.ball} (wd)`
      : ball.extraType === 'no_ball'
      ? `${completedOver}.${ball.ball} (nb)`
      : `${completedOver}.${ball.ball}`;
  if (ball.isWicket) {
    const kind = ball.wicketKind ? ball.wicketKind.replace('_', ' ') : 'out';
    const dismissed = ball.dismissedBatter ?? ball.batter;
    return `${overLabel}: WICKET! ${dismissed} is ${kind} off ${ball.bowler}. Score ${ball.scoreRuns}/${ball.scoreWickets}.`;
  }
  if (ball.extraType === 'wide') {
    return `${overLabel}: ${ball.bowler} drifts wide, ${ball.extraRuns} extra run${ball.extraRuns > 1 ? 's' : ''}. Score ${ball.scoreRuns}/${ball.scoreWickets}.`;
  }
  if (ball.extraType === 'no_ball') {
    return `${overLabel}: No-ball by ${ball.bowler}! ${ball.batter} picks up ${ball.batterRuns}, ${ball.totalRuns} total. Score ${ball.scoreRuns}/${ball.scoreWickets}.`;
  }
  if (ball.extraType === 'bye' || ball.extraType === 'leg_bye') {
    const label =
      ball.extraType === 'bye'
        ? ball.extraRuns === 1
          ? 'bye'
          : 'byes'
        : ball.extraRuns === 1
        ? 'leg bye'
        : 'leg byes';
    return `${overLabel}: ${ball.extraRuns} ${label} off ${ball.bowler}. Score ${ball.scoreRuns}/${ball.scoreWickets}.`;
  }
  if (ball.batterRuns === 6) {
    return `${overLabel}: SIX! ${ball.batter} launches ${ball.bowler} over the ropes! Score ${ball.scoreRuns}/${ball.scoreWickets}.`;
  }
  if (ball.batterRuns === 4) {
    return `${overLabel}: FOUR! ${ball.batter} finds the boundary off ${ball.bowler}. Score ${ball.scoreRuns}/${ball.scoreWickets}.`;
  }
  if (ball.batterRuns === 0) {
    return `${overLabel}: Dot ball from ${ball.bowler} to ${ball.batter}. Score ${ball.scoreRuns}/${ball.scoreWickets}.`;
  }
  return `${overLabel}: ${ball.batter} takes ${ball.batterRuns} run${ball.batterRuns > 1 ? 's' : ''} off ${ball.bowler}. Score ${ball.scoreRuns}/${ball.scoreWickets}.`;
}

function getOrCreateBatter(batters: BatterStats[], name: string): BatterStats {
  let found = batters.find((b) => b.name === name);
  if (!found) {
    found = {
      name,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      strikeRate: 0,
      out: false,
      dismissal: null,
    };
    batters.push(found);
  }
  return found;
}

function getOrCreateBowler(bowlers: BowlerStats[], name: string): BowlerStats {
  let found = bowlers.find((b) => b.name === name);
  if (!found) {
    found = {
      name,
      legalBalls: 0,
      overs: '0.0',
      runsConceded: 0,
      wickets: 0,
      wides: 0,
      noBalls: 0,
      economy: 0,
      completedOvers: 0,
    };
    bowlers.push(found);
  }
  return found;
}

function cloneInnings(src: InningsState): InningsState {
  return {
    ...src,
    extras: { ...src.extras },
    batters: src.batters.map((b) => ({ ...b })),
    bowlers: src.bowlers.map((b) => ({ ...b })),
    fallOfWickets: src.fallOfWickets.map((f) => ({ ...f })),
    overSummaries: src.overSummaries.map((o) => ({ ...o, balls: [...o.balls] })),
    lastWicket: src.lastWicket ? { ...src.lastWicket } : null,
  };
}

export function applyDelivery(
  prevState: MatchState,
  delivery: DeliveryInput,
  seq = 0,
): { state: MatchState; ball: BallRecord } {
  // Clone state so applyDelivery is completely pure
  const state: MatchState = {
    ...prevState,
    innings1: cloneInnings(prevState.innings1),
    innings2: cloneInnings(prevState.innings2),
    openPrediction: { ...prevState.openPrediction },
    overJustEnded: null,
    inningsJustEnded: null,
  };

  if (state.status === 'innings_break') {
    state.status = 'live';
    state.currentInnings = 2;
  }

  const inningsKey: 'innings1' | 'innings2' = state.currentInnings === 1 ? 'innings1' : 'innings2';
  const inn = state[inningsKey];
  const { batting, bowling } = getTeamsForInnings(state.currentInnings, state.config);

  const extraType: ExtraType | null = delivery.extraType ?? null;
  const isWide = extraType === 'wide';
  const isNoBall = extraType === 'no_ball';
  const isBye = extraType === 'bye';
  const isLegBye = extraType === 'leg_bye';
  const isLegal = !isWide && !isNoBall;

  const extraRuns = extraType ? Math.max(1, delivery.extraRuns ?? 1) : 0;
  const batterRuns = isWide || isBye || isLegBye ? 0 : Math.max(0, delivery.batterRuns);
  const totalRuns = batterRuns + extraRuns;

  const isWicket = Boolean(delivery.isWicket) && !isWide;
  const wicketKind: WicketKind | null = isWicket ? (delivery.wicketKind ?? 'caught') : null;

  const overNo = Math.floor(inn.legalBalls / 6) + 1;

  // Choose bowler (override only if valid/provided by tests)
  const bowlerName = delivery.bowler ?? inn.currentBowler;
  inn.currentBowler = bowlerName;

  const strikerName = inn.striker;
  const nonStrikerName = inn.nonStriker;

  const batter = getOrCreateBatter(inn.batters, strikerName);
  const bowler = getOrCreateBowler(inn.bowlers, bowlerName);

  // Team runs & extras
  inn.runs += totalRuns;
  inn.currentOverRuns += totalRuns;
  inn.partnershipRuns += totalRuns;

  if (extraType === 'wide') {
    inn.extras.wides += extraRuns;
    inn.extras.total += extraRuns;
    bowler.wides += extraRuns;
    bowler.runsConceded += extraRuns;
  } else if (extraType === 'no_ball') {
    inn.extras.noBalls += extraRuns;
    inn.extras.total += extraRuns;
    bowler.noBalls += extraRuns;
    bowler.runsConceded += extraRuns + batterRuns;
  } else if (extraType === 'bye') {
    inn.extras.byes += extraRuns;
    inn.extras.total += extraRuns;
    // Byes are NOT charged to bowler
  } else if (extraType === 'leg_bye') {
    inn.extras.legByes += extraRuns;
    inn.extras.total += extraRuns;
    // Leg-byes are NOT charged to bowler
  } else {
    bowler.runsConceded += batterRuns;
  }

  // Batter stats: wides do NOT count as balls faced; no-balls DO count as balls faced in T20
  if (!isWide) {
    batter.balls += 1;
    inn.partnershipBalls += 1;
  }
  batter.runs += batterRuns;
  if (batterRuns === 4) {
    batter.fours += 1;
    inn.fours += 1;
  } else if (batterRuns === 6) {
    batter.sixes += 1;
    inn.sixes += 1;
  }
  batter.strikeRate = batter.balls > 0 ? round2((batter.runs / batter.balls) * 100) : 0;

  // Legal ball advancement (never exceeds 6 balls per over)
  inn.currentOverBalls += 1;
  let legalBallInOver = inn.legalBalls % 6;
  if (isLegal) {
    inn.legalBalls += 1;
    bowler.legalBalls += 1;
    legalBallInOver = ((inn.legalBalls - 1) % 6) + 1;
  }
  const ballInOver = legalBallInOver;
  inn.overs = formatOvers(inn.legalBalls);
  inn.runRate = computeRunRate(inn.runs, inn.legalBalls);
  bowler.overs = formatOvers(bowler.legalBalls);
  bowler.completedOvers = Math.floor(bowler.legalBalls / 6);
  bowler.economy = computeRunRate(bowler.runsConceded, bowler.legalBalls);

  // Over summary
  let overSummary = inn.overSummaries.find((o) => o.over === overNo);
  if (!overSummary) {
    overSummary = {
      over: overNo,
      bowler: bowlerName,
      runs: 0,
      wickets: 0,
      balls: [],
      legalBalls: 0,
      completed: false,
    };
    inn.overSummaries.push(overSummary);
  }
  overSummary.runs += totalRuns;
  overSummary.balls.push(ballBadge(batterRuns, extraType, extraRuns, isWicket));
  if (isLegal) overSummary.legalBalls += 1;

  // Wickets
  let dismissedBatterName: string | null = null;
  if (isWicket) {
    inn.wickets += 1;
    overSummary.wickets += 1;
    const isNonStrikerOut = delivery.dismissedBatter === 'non_striker';
    dismissedBatterName = isNonStrikerOut ? nonStrikerName : strikerName;

    const dismissedStats = getOrCreateBatter(inn.batters, dismissedBatterName);
    dismissedStats.out = true;
    dismissedStats.dismissal =
      wicketKind === 'run_out'
        ? 'run out'
        : `${wicketKind} b ${bowlerName}`;

    // Run-outs are not credited to bowler
    if (wicketKind !== 'run_out') {
      bowler.wickets += 1;
    }

    const fow = {
      wicketNo: inn.wickets,
      batter: dismissedBatterName,
      runs: inn.runs,
      overs: inn.overs,
      bowler: bowlerName,
      kind: wicketKind,
    };
    inn.fallOfWickets.push(fow);
    inn.lastWicket = fow;
    inn.partnershipRuns = 0;
    inn.partnershipBalls = 0;

    if (inn.wickets < MAX_WICKETS && inn.nextBatterIndex < batting.batters.length) {
      const incoming = batting.batters[inn.nextBatterIndex];
      inn.nextBatterIndex += 1;
      getOrCreateBatter(inn.batters, incoming);
      if (isNonStrikerOut) {
        inn.nonStriker = incoming;
      } else {
        inn.striker = incoming;
      }
    }
  }

  // Strike rotation on odd runs (runs completed off bat, wide extras beyond 1, bye, leg-bye)
  const runningRuns =
    isWide || isBye || isLegBye ? Math.max(0, isWide ? extraRuns - 1 : extraRuns) : batterRuns;
  if (runningRuns % 2 === 1) {
    const tmp = inn.striker;
    inn.striker = inn.nonStriker;
    inn.nonStriker = tmp;
  }

  const overCompleted = isLegal && inn.legalBalls % 6 === 0;
  const chaseCompleted = state.currentInnings === 2 && state.target !== null && inn.runs >= state.target;
  const allOut = inn.wickets >= MAX_WICKETS;
  const oversCompleted = inn.legalBalls >= MAX_OVERS * 6;
  const inningsEnded = chaseCompleted || allOut || oversCompleted;

  if (overCompleted || inningsEnded) {
    overSummary.completed = true;
    state.overJustEnded = {
      innings: state.currentInnings,
      over: overNo,
      runs: overSummary.runs,
      endedEarly: inningsEnded && !overCompleted,
    };
  }

  if (overCompleted && !inningsEnded) {
    // Rotate strike at end of over and choose next bowler
    const tmp = inn.striker;
    inn.striker = inn.nonStriker;
    inn.nonStriker = tmp;
    inn.lastOverBowler = bowlerName;
    inn.currentBowler = selectNextBowler(inn, bowling);
    inn.currentOverBalls = 0;
    inn.currentOverRuns = 0;
  }

  if (inningsEnded) {
    inn.completed = true;
    inn.endReason = chaseCompleted ? 'target_chased' : allOut ? 'all_out' : 'overs';
    state.inningsJustEnded = state.currentInnings;

    if (state.currentInnings === 1) {
      state.target = inn.runs + 1;
      state.status = 'innings_break';
      state.openPrediction = { cycle: state.cycle, innings: 2, over: 1 };
    } else {
      state.status = 'completed';
      if (state.target !== null && inn.runs >= state.target) {
        const wktsLeft = MAX_WICKETS - inn.wickets;
        state.winner = state.innings2.battingTeam;
        state.resultText = `${state.innings2.battingTeam} won by ${wktsLeft} wicket${wktsLeft === 1 ? '' : 's'}`;
      } else if (state.innings1.runs > inn.runs) {
        const margin = state.innings1.runs - inn.runs;
        state.winner = state.innings1.battingTeam;
        state.resultText = `${state.innings1.battingTeam} won by ${margin} run${margin === 1 ? '' : 's'}`;
      } else {
        state.winner = 'Tie';
        state.resultText = 'Match tied';
      }
      // Open next cycle's innings 1 over 1 until its first ball is bowled
      state.openPrediction = { cycle: state.cycle + 1, innings: 1, over: 1 };
    }
  } else {
    // Open prediction is always the next over that has NOT started yet.
    // Once over 20 starts:
    //  - innings 1 -> open innings 2 over 1 (same cycle)
    //  - innings 2 -> open innings 1 over 1 (next cycle)
    const currentOverNo = Math.floor(inn.legalBalls / 6) + 1;
    const nextOverNotStarted = currentOverNo + 1;
    if (nextOverNotStarted > MAX_OVERS) {
      if (state.currentInnings === 1) {
        state.openPrediction = { cycle: state.cycle, innings: 2, over: 1 };
      } else {
        state.openPrediction = { cycle: state.cycle + 1, innings: 1, over: 1 };
      }
    } else {
      state.openPrediction = {
        cycle: state.cycle,
        innings: state.currentInnings,
        over: nextOverNotStarted,
      };
    }
  }

  const details = generateBallDetails({
    seq,
    bowler: bowlerName,
    bowlingTeamName: inn.bowlingTeam,
    bowlingTeam: bowling,
    batterRuns,
    extraType,
    isWicket,
    wicketKind,
  });

  const commentary = generateRichTemplateCommentary({
    seq,
    innings: state.currentInnings,
    over: overNo,
    ball: ballInOver,
    battingTeam: inn.battingTeam,
    battingTeamShort: batting.shortName,
    batter: strikerName,
    bowler: bowlerName,
    batterRuns,
    extraType,
    extraRuns,
    totalRuns,
    isWicket,
    wicketKind,
    dismissedBatter: dismissedBatterName,
    scoreRuns: inn.runs,
    scoreWickets: inn.wickets,
    target: state.currentInnings === 2 ? state.target : null,
    legalBalls: inn.legalBalls,
    details,
  });

  const overSummaryText =
    overCompleted || inningsEnded
      ? generateEndOfOverSummary({
          over: overNo,
          bowler: bowlerName,
          runsInOver: overSummary.runs,
          wicketsInOver: overSummary.wickets,
          battingTeam: inn.battingTeam,
          battingTeamShort: batting.shortName,
          scoreRuns: inn.runs,
          scoreWickets: inn.wickets,
          innings: state.currentInnings,
          target: state.currentInnings === 2 ? state.target : null,
          legalBalls: inn.legalBalls,
        })
      : null;

  const ballRecord: BallRecord = {
    seq,
    matchId: state.matchId,
    cycle: state.cycle,
    innings: state.currentInnings,
    over: overNo,
    ball: ballInOver,
    legalBallNo: isLegal ? legalBallInOver : 0,
    batter: strikerName,
    nonStriker: nonStrikerName,
    bowler: bowlerName,
    batterRuns,
    extraType,
    extraRuns,
    totalRuns,
    isLegal,
    isWicket,
    wicketKind,
    dismissedBatter: dismissedBatterName,
    scoreRuns: inn.runs,
    scoreWickets: inn.wickets,
    scoreOvers: inn.overs,
    commentary,
    aiCommentary: null,
    details,
    overSummary: overSummaryText,
    winProbability: null,
  };

  state.lastBall = ballRecord;
  const prevProbA = prevState.winProbability?.teamA ?? null;
  const winProb = computeWinProbability(state, prevProbA);
  ballRecord.winProbability = winProb;
  state.winProbability = winProb;
  return { state, ball: ballRecord };
}

export function deriveScoreboard(
  matchId: string,
  cycle: number,
  balls: BallRecord[],
  config?: MatchConfig,
): MatchState {
  let state = createInitialState(matchId, cycle, config);
  const sorted = [...balls].sort((a, b) => a.seq - b.seq);
  for (const b of sorted) {
    if (b.cycle !== cycle) continue;
    if (state.status === 'completed') break;
    const res = applyDelivery(
      state,
      {
        batterRuns: b.batterRuns,
        extraType: b.extraType,
        extraRuns: b.extraRuns,
        isWicket: b.isWicket,
        wicketKind: b.wicketKind,
        dismissedBatter:
          b.isWicket && b.dismissedBatter === state[state.currentInnings === 1 ? 'innings1' : 'innings2'].nonStriker
            ? 'non_striker'
            : 'striker',
        bowler: b.bowler,
      },
      b.seq,
    );
    state = res.state;
    if (state.lastBall) {
      state.lastBall.commentary = b.aiCommentary || b.commentary;
      state.lastBall.aiCommentary = b.aiCommentary ?? null;
    }
  }
  return state;
}

export function getActiveInnings(state: MatchState): InningsState {
  return state.currentInnings === 1 ? state.innings1 : state.innings2;
}

export function toPublicBallMessage(ball: BallRecord, state: MatchState): PublicBallMessage {
  const inn = ball.innings === 1 ? state.innings1 : state.innings2;
  const target = ball.innings === 2 ? state.target : null;
  const legalBallsSoFar =
    ball.scoreOvers.includes('.')
      ? Number(ball.scoreOvers.split('.')[0]) * 6 + Number(ball.scoreOvers.split('.')[1])
      : 0;
  return {
    type: 'ball',
    seq: ball.seq,
    matchId: ball.matchId,
    cycle: ball.cycle,
    innings: ball.innings,
    over: ball.over,
    ball: ball.ball,
    batter: ball.batter,
    bowler: ball.bowler,
    runs: ball.totalRuns,
    extras: {
      type: ball.extraType,
      runs: ball.extraRuns,
    },
    wicket: {
      isWicket: ball.isWicket,
      kind: ball.wicketKind,
      batter: ball.dismissedBatter,
    },
    score: {
      runs: ball.scoreRuns,
      wickets: ball.scoreWickets,
      overs: ball.scoreOvers,
      runRate: computeRunRate(ball.scoreRuns, legalBallsSoFar),
      target,
      requiredRate: computeRequiredRate(target, ball.scoreRuns, legalBallsSoFar),
      battingTeam: inn.battingTeam,
      bowlingTeam: inn.bowlingTeam,
    },
    commentary: ball.aiCommentary || ball.commentary,
    details: ball.details ?? null,
    overSummary: ball.overSummary ?? null,
    winProbability: ball.winProbability ?? null,
  };
}

export function computeInningsHighlights(inn: InningsState): HighlightItem[] {
  const topBatter = [...inn.batters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
  const topBowler = [...inn.bowlers].sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded)[0];
  const bestOver = [...inn.overSummaries].sort((a, b) => b.runs - a.runs)[0];

  const items: HighlightItem[] = [];
  items.push({
    key: 'total',
    label: 'Innings total',
    value: `${inn.battingTeam} finished on ${inn.runs}/${inn.wickets} in ${inn.overs} overs (RR ${inn.runRate}).`,
    numbers: [inn.runs, inn.wickets, inn.runRate],
  });
  if (topBatter) {
    items.push({
      key: 'top_batter',
      label: 'Top batter',
      value: `${topBatter.name} led the batting with ${topBatter.runs} off ${topBatter.balls} balls (${topBatter.fours} fours, ${topBatter.sixes} sixes).`,
      numbers: [topBatter.runs, topBatter.balls, topBatter.fours, topBatter.sixes],
    });
  }
  if (topBowler) {
    items.push({
      key: 'top_bowler',
      label: 'Pick of the bowlers',
      value: `${topBowler.name} returned ${topBowler.wickets}/${topBowler.runsConceded} in ${topBowler.overs} overs.`,
      numbers: [topBowler.wickets, topBowler.runsConceded],
    });
  } else if (bestOver) {
    items.push({
      key: 'best_over',
      label: 'Biggest over',
      value: `Over ${bestOver.over} yielded ${bestOver.runs} runs.`,
      numbers: [bestOver.over, bestOver.runs],
    });
  }
  return items.slice(0, 3);
}

export function generateTemplateSummary(highlights: HighlightItem[]): string {
  return highlights.map((h) => h.value).join(' ');
}
