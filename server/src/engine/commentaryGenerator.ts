import type { ExtraType, WicketKind } from './types.js';
import { getBowlingStyle, getShortNameForTeam, TEAM_A, TEAM_B, type BowlingStyle, type TeamRoster } from './teams.js';

export interface BallDetails {
  deliveryType: string;
  line: string;
  length: string;
  speedKph: number;
  shot: string;
  fieldArea: string;
  fielder: string | null;
}

export type CommentaryOutcome =
  | 'dot'
  | 'single'
  | 'two'
  | 'three'
  | 'four'
  | 'six'
  | 'wide'
  | 'no_ball'
  | 'bye'
  | 'leg_bye'
  | 'wicket';

const PACE_DELIVERIES = [
  { deliveryType: 'yorker', length: 'Yorker', min: 136, max: 146 },
  { deliveryType: 'full delivery', length: 'Full', min: 134, max: 144 },
  { deliveryType: 'good-length ball', length: 'Good length', min: 132, max: 145 },
  { deliveryType: 'hard-length seam-up ball', length: 'Back of a length', min: 135, max: 147 },
  { deliveryType: 'slower cutter', length: 'Length', min: 118, max: 127 },
  { deliveryType: 'short ball', length: 'Short', min: 136, max: 148 },
];

const SPIN_DELIVERIES = [
  { deliveryType: 'stock ball', length: 'Good length', min: 83, max: 91 },
  { deliveryType: 'flighted delivery', length: 'Full', min: 79, max: 86 },
  { deliveryType: 'arm ball', length: 'Good length', min: 88, max: 96 },
  { deliveryType: 'quicker one', length: 'Short of a length', min: 92, max: 99 },
  { deliveryType: 'tossed-up delivery', length: 'Full', min: 78, max: 85 },
  { deliveryType: 'flat dart', length: 'Length', min: 90, max: 97 },
];

const LINES_NORMAL = ['outside off', 'on the stumps', 'on the pads', 'just outside off', 'at middle and leg'];
const SHOT_AREAS: Record<string, Array<{ shot: string; fieldArea: string }>> = {
  dot: [
    { shot: 'defends solidly', fieldArea: 'cover' },
    { shot: 'taps back down the pitch', fieldArea: 'mid-on' },
    { shot: 'blocks watchfully', fieldArea: 'mid-off' },
    { shot: 'pushes cleanly', fieldArea: 'point' },
    { shot: 'leaves calmly', fieldArea: 'wicketkeeper' },
  ],
  single: [
    { shot: 'nudges it neatly', fieldArea: 'square leg' },
    { shot: 'works it smoothly', fieldArea: 'mid-wicket' },
    { shot: 'glides it late', fieldArea: 'third man' },
    { shot: 'drives firmly', fieldArea: 'long-off' },
    { shot: 'punches crisply', fieldArea: 'deep cover' },
  ],
  two: [
    { shot: 'whips it cleanly', fieldArea: 'deep mid-wicket' },
    { shot: 'steers it into the gap', fieldArea: 'deep backward point' },
    { shot: 'clips it skillfully', fieldArea: 'deep square leg' },
    { shot: 'threads the infield', fieldArea: 'extra cover' },
  ],
  three: [
    { shot: 'drives exquisitely into the gap', fieldArea: 'deep extra cover' },
    { shot: 'pulls into wide outfield', fieldArea: 'deep square leg' },
    { shot: 'punches down the ground', fieldArea: 'long-on' },
  ],
  four: [
    { shot: 'cracks it through the gap', fieldArea: 'deep cover' },
    { shot: 'whips it wide', fieldArea: 'deep square leg' },
    { shot: 'lofts it cleanly over the ring', fieldArea: 'long-off' },
    { shot: 'cuts it fiercely', fieldArea: 'deep backward point' },
    { shot: 'pulls with authority', fieldArea: 'deep mid-wicket' },
    { shot: 'drives straight past the bowler', fieldArea: 'long-on' },
  ],
  six: [
    { shot: 'launches it miles over', fieldArea: 'deep mid-wicket' },
    { shot: 'lofts it cleanly over', fieldArea: 'long-on' },
    { shot: 'smashes it effortlessly over', fieldArea: 'long-off' },
    { shot: 'hooks it high beyond', fieldArea: 'deep square leg' },
    { shot: 'slog-sweeps it deep over', fieldArea: 'cow corner' },
  ],
  catch: [
    { shot: 'skies a pull', fieldArea: 'deep mid-wicket' },
    { shot: 'edges a drive', fieldArea: 'slip' },
    { shot: 'lofts off the toe end', fieldArea: 'long-off' },
    { shot: 'checks a flick', fieldArea: 'short mid-wicket' },
    { shot: 'slices a cut', fieldArea: 'backward point' },
  ],
};

function pickIndex(seed: number, length: number, salt: number): number {
  const mixed = Math.abs((seed * 2654435761 + salt * 1013904223) | 0);
  return mixed % length;
}

export function generateBallDetails(params: {
  seq: number;
  bowler: string;
  bowlingTeamName: string;
  bowlingTeam?: TeamRoster;
  batterRuns: number;
  extraType: ExtraType | null;
  isWicket: boolean;
  wicketKind: WicketKind | null;
}): BallDetails {
  const roster =
    params.bowlingTeam ?? (params.bowlingTeamName === TEAM_A.name ? TEAM_A : TEAM_B);
  const style: BowlingStyle = getBowlingStyle(params.bowler, roster);

  let pool = style === 'spin' ? SPIN_DELIVERIES : PACE_DELIVERIES;
  if (params.extraType === 'wide') {
    pool = style === 'spin'
      ? [{ deliveryType: 'drifter', length: 'Full', min: 80, max: 89 }]
      : [{ deliveryType: 'full wide delivery', length: 'Full', min: 132, max: 142 }];
  } else if (params.isWicket && params.wicketKind === 'bowled' && style === 'pace') {
    pool = [{ deliveryType: 'yorker', length: 'Yorker', min: 138, max: 146 }];
  } else if (params.batterRuns === 6) {
    pool = style === 'spin'
      ? SPIN_DELIVERIES.filter((d) => d.length === 'Full' || d.length === 'Length')
      : PACE_DELIVERIES.filter((d) => d.length === 'Full' || d.length === 'Short' || d.length === 'Length');
  }

  const chosen = pool[pickIndex(params.seq, pool.length, 3)];
  const speedKph = chosen.min + pickIndex(params.seq, chosen.max - chosen.min + 1, 7);

  let line = LINES_NORMAL[pickIndex(params.seq, LINES_NORMAL.length, 11)];
  if (params.extraType === 'wide') {
    line = params.seq % 2 === 0 ? 'wide outside off' : 'down the leg side';
  } else if (params.extraType === 'leg_bye') {
    line = 'on the pads';
  } else if (params.wicketKind === 'bowled' || params.wicketKind === 'lbw') {
    line = 'on the stumps';
  }

  let shot = 'defends solidly';
  let fieldArea = 'mid-off';
  let fielder: string | null = null;

  if (params.extraType === 'wide') {
    shot = 'lets it go';
    fieldArea = 'wicketkeeper';
  } else if (params.extraType === 'bye') {
    shot = 'misses the flick';
    fieldArea = 'wicketkeeper';
  } else if (params.extraType === 'leg_bye') {
    shot = 'deflects off the pad';
    fieldArea = 'fine leg';
  } else if (params.isWicket) {
    if (params.wicketKind === 'caught') {
      const choice = SHOT_AREAS.catch[pickIndex(params.seq, SHOT_AREAS.catch.length, 17)];
      shot = choice.shot;
      fieldArea = choice.fieldArea;
      const candidates = roster.batters.filter((n) => n !== params.bowler);
      fielder = candidates[pickIndex(params.seq, candidates.length, 23)];
    } else if (params.wicketKind === 'stumped') {
      shot = 'steps out and misses';
      fieldArea = 'wicketkeeper';
      fielder = roster.wicketkeeper;
    } else if (params.wicketKind === 'run_out') {
      shot = 'pushes and sets off';
      fieldArea = 'mid-off';
      const candidates = roster.batters.filter((n) => n !== params.bowler);
      fielder = candidates[pickIndex(params.seq, candidates.length, 29)];
    } else if (params.wicketKind === 'bowled') {
      shot = 'plays down the wrong line';
      fieldArea = 'stumps';
    } else {
      shot = 'trapped on the crease';
      fieldArea = 'pads';
    }
  } else {
    const key =
      params.batterRuns === 6
        ? 'six'
        : params.batterRuns === 4
        ? 'four'
        : params.batterRuns === 3
        ? 'three'
        : params.batterRuns === 2
        ? 'two'
        : params.batterRuns === 1
        ? 'single'
        : 'dot';
    const list = SHOT_AREAS[key];
    const choice = list[pickIndex(params.seq, list.length, 19)];
    shot = choice.shot;
    fieldArea = choice.fieldArea;
  }

  return {
    deliveryType: chosen.deliveryType,
    line,
    length: chosen.length,
    speedKph,
    shot,
    fieldArea,
    fielder,
  };
}

function surname(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  return parts[parts.length - 1] ?? fullName;
}

export interface RichCommentaryInput {
  seq: number;
  innings: 1 | 2;
  over: number;
  ball: number;
  battingTeam: string;
  battingTeamShort?: string;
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
  target: number | null;
  legalBalls: number;
  details: BallDetails;
}

// Track last chosen template index per outcome so back-to-back repeats never occur
const lastTemplateByOutcome = new Map<CommentaryOutcome, number>();

export function resetCommentaryHistory(): void {
  lastTemplateByOutcome.clear();
}

function resolveOutcome(inp: RichCommentaryInput): CommentaryOutcome {
  if (inp.isWicket) return 'wicket';
  if (inp.extraType === 'wide') return 'wide';
  if (inp.extraType === 'no_ball') return 'no_ball';
  if (inp.extraType === 'bye') return 'bye';
  if (inp.extraType === 'leg_bye') return 'leg_bye';
  if (inp.batterRuns === 6) return 'six';
  if (inp.batterRuns === 4) return 'four';
  if (inp.batterRuns === 3) return 'three';
  if (inp.batterRuns === 2) return 'two';
  if (inp.batterRuns === 1) return 'single';
  return 'dot';
}

function buildTemplates(
  outcome: CommentaryOutcome,
  inp: RichCommentaryInput,
  batLast: string,
  equation: string,
): string[] {
  const d = inp.details;
  const completedOver = Math.max(0, inp.over - 1);
  const overPrefix =
    inp.extraType === 'wide'
      ? `${completedOver}.${inp.ball} (wd)`
      : inp.extraType === 'no_ball'
      ? `${completedOver}.${inp.ball} (nb)`
      : `${completedOver}.${inp.ball}`;
  const head = `${overPrefix}: ${inp.bowler} to ${inp.batter}`;
  const tail = equation ? ` ${equation}` : ` ${inp.battingTeamShort ?? getShortNameForTeam(inp.battingTeam)} ${inp.scoreRuns}/${inp.scoreWickets}.`;

  switch (outcome) {
    case 'four':
      return [
        `${head}, FOUR! ${d.length} ${d.line} at ${d.speedKph} kph, ${batLast} ${d.shot} past ${d.fieldArea}.${tail}`,
        `${head}, FOUR! Too ${d.length.toLowerCase()} ${d.line} (${d.speedKph} kph) and ${batLast} punishes it to ${d.fieldArea}.${tail}`,
        `${head}, FOUR! Crisp timing off that ${d.deliveryType} at ${d.speedKph} kph, racing away past ${d.fieldArea}.${tail}`,
        `${head}, FOUR! ${d.speedKph} kph ${d.line}, and ${batLast} finds the gap at ${d.fieldArea} with ease.${tail}`,
        `${head}, FOUR! Pure class from ${batLast} — meets the ${d.length.toLowerCase()} ball ${d.line} and beats ${d.fieldArea}.${tail}`,
        `${head}, FOUR! That ${d.deliveryType} sits up at ${d.speedKph} kph, and ${batLast} ${d.shot} to ${d.fieldArea}.${tail}`,
        `${head}, FOUR! Clean swing off ${d.length.toLowerCase()} ${d.line} (${d.speedKph} kph); no chance for ${d.fieldArea}.${tail}`,
        `${head}, FOUR! Picked off early at ${d.speedKph} kph, steered cleanly away to the ${d.fieldArea} boundary.${tail}`,
      ];

    case 'six':
      return [
        `${head}, SIX! ${d.length} ${d.line} at ${d.speedKph} kph, ${batLast} ${d.shot} ${d.fieldArea}!${tail}`,
        `${head}, SIX! Huge strike off that ${d.deliveryType} (${d.speedKph} kph), sailing deep over ${d.fieldArea}.${tail}`,
        `${head}, SIX! In the slot ${d.line} at ${d.speedKph} kph and ${batLast} deposits it beyond ${d.fieldArea}.${tail}`,
        `${head}, SIX! Fearless hitting from ${batLast} — climbs into the ${d.length.toLowerCase()} ball straight over ${d.fieldArea}.${tail}`,
        `${head}, SIX! Right out of the middle at ${d.speedKph} kph, flying high past ${d.fieldArea}.${tail}`,
        `${head}, SIX! ${inp.bowler} misses the spot ${d.line} and ${batLast} sends it into the stands past ${d.fieldArea}.${tail}`,
        `${head}, SIX! Sweet sound off the bat against ${d.speedKph} kph ${d.deliveryType}; well over ${d.fieldArea}.${tail}`,
        `${head}, SIX! Effortless power from ${batLast}, clearing ${d.fieldArea} comfortably.${tail}`,
      ];

    case 'wicket': {
      const kindLabel = (inp.wicketKind ?? 'out').replace('_', ' ');
      const victim = inp.dismissedBatter ?? inp.batter;
      const fielderPart = d.fielder ? `, caught by ${d.fielder} at ${d.fieldArea}` : ` (${d.fieldArea})`;
      return [
        `${head}, OUT! ${kindLabel.toUpperCase()}! ${d.length} ${d.line} at ${d.speedKph} kph, ${victim} ${d.shot}${d.fielder ? fielderPart : ''}.${tail}`,
        `${head}, WICKET! Huge breakthrough — ${victim} is ${kindLabel}${d.fielder ? ` (${d.fielder})` : ''} off a ${d.deliveryType} at ${d.speedKph} kph.${tail}`,
        `${head}, OUT! ${victim} departs ${kindLabel}! ${d.length} ${d.line} (${d.speedKph} kph) does the trick.${tail}`,
        `${head}, WICKET! Big roar as ${victim} falls ${kindLabel}${d.fielder ? ` via ${d.fielder}` : ''} off ${d.speedKph} kph ${d.deliveryType}.${tail}`,
        `${head}, OUT! That ${d.deliveryType} at ${d.speedKph} kph breaks through — ${victim} goes ${kindLabel} near ${d.fieldArea}.${tail}`,
        `${head}, WICKET! Disciplined ${d.length.toLowerCase()} ${d.line} (${d.speedKph} kph) and ${victim} is gone ${kindLabel}.${tail}`,
        `${head}, OUT! ${victim} walks back ${kindLabel}${d.fielder ? `, sharp work from ${d.fielder}` : ''} against ${d.speedKph} kph.${tail}`,
        `${head}, WICKET! Crucial strike off the ${d.deliveryType} (${d.speedKph} kph), ending ${victim}'s stay ${kindLabel}.${tail}`,
      ];
    }

    case 'dot':
      return [
        `${head}, no run. ${d.length} ${d.line} at ${d.speedKph} kph, ${batLast} ${d.shot} toward ${d.fieldArea}.${tail}`,
        `${head}, dot ball. Tight ${d.deliveryType} (${d.speedKph} kph) ${d.line}, met quietly to ${d.fieldArea}.${tail}`,
        `${head}, no run. Disciplined ${d.length.toLowerCase()} delivery at ${d.speedKph} kph, defended toward ${d.fieldArea}.${tail}`,
        `${head}, dot ball. ${batLast} ${d.shot} off the ${d.speedKph} kph ${d.deliveryType}, straight to ${d.fieldArea}.${tail}`,
        `${head}, no run. Good control ${d.line} (${d.speedKph} kph), no room to free the arms near ${d.fieldArea}.${tail}`,
        `${head}, dot ball. Solid respect shown to a ${d.length.toLowerCase()} ball at ${d.speedKph} kph.${tail}`,
        `${head}, no run. Building pressure with ${d.deliveryType} ${d.line} (${d.speedKph} kph), fielded at ${d.fieldArea}.${tail}`,
        `${head}, dot ball. Watchful play from ${batLast} off ${d.speedKph} kph, ball rolls to ${d.fieldArea}.${tail}`,
      ];

    case 'single':
      return [
        `${head}, 1 run. ${d.length} ${d.line} at ${d.speedKph} kph, ${batLast} ${d.shot} to ${d.fieldArea}.${tail}`,
        `${head}, 1 run. Smart strike rotation off a ${d.deliveryType} (${d.speedKph} kph) toward ${d.fieldArea}.${tail}`,
        `${head}, 1 run. Soft hands from ${batLast} against ${d.speedKph} kph ${d.line}, pushed to ${d.fieldArea}.${tail}`,
        `${head}, 1 run. Tucked away calmly near ${d.fieldArea} off a ${d.length.toLowerCase()} ball at ${d.speedKph} kph.${tail}`,
        `${head}, 1 run. Keeps the scoreboard ticking — ${d.deliveryType} (${d.speedKph} kph) played to ${d.fieldArea}.${tail}`,
        `${head}, 1 run. Easy single into ${d.fieldArea} off ${d.length.toLowerCase()} ${d.line} at ${d.speedKph} kph.${tail}`,
        `${head}, 1 run. Good awareness by ${batLast}, dabbing ${d.speedKph} kph toward ${d.fieldArea}.${tail}`,
        `${head}, 1 run. Controlled play off the ${d.deliveryType} (${d.speedKph} kph) out to ${d.fieldArea}.${tail}`,
      ];

    case 'two':
      return [
        `${head}, 2 runs. ${d.length} ${d.line} at ${d.speedKph} kph, ${batLast} ${d.shot} into ${d.fieldArea}.${tail}`,
        `${head}, 2 runs. Hard running between the wickets after steering ${d.speedKph} kph to ${d.fieldArea}.${tail}`,
        `${head}, 2 runs. Placed neatly into space at ${d.fieldArea} off the ${d.deliveryType} (${d.speedKph} kph).${tail}`,
        `${head}, 2 runs. Great placement from ${batLast} off ${d.length.toLowerCase()} ${d.line} at ${d.speedKph} kph.${tail}`,
        `${head}, 2 runs. Quick second taken as the ball slows toward ${d.fieldArea} (${d.speedKph} kph).${tail}`,
        `${head}, 2 runs. Exploits the gap near ${d.fieldArea} against a ${d.speedKph} kph ${d.deliveryType}.${tail}`,
        `${head}, 2 runs. Crisp strike off ${d.length.toLowerCase()} ${d.line} at ${d.speedKph} kph, cut off inside ${d.fieldArea}.${tail}`,
        `${head}, 2 runs. Busy batting from ${batLast}, turning a ${d.speedKph} kph ball into a brace at ${d.fieldArea}.${tail}`,
      ];

    case 'three':
      return [
        `${head}, 3 runs. ${d.length} ${d.line} at ${d.speedKph} kph, ${batLast} ${d.shot} deep to ${d.fieldArea}.${tail}`,
        `${head}, 3 runs. Super outfield chase saves the rope near ${d.fieldArea} after ${d.speedKph} kph ${d.deliveryType}.${tail}`,
        `${head}, 3 runs. Electric running between the wickets off ${d.length.toLowerCase()} ${d.line} (${d.speedKph} kph).${tail}`,
        `${head}, 3 runs. Driven well past the ring toward ${d.fieldArea} against ${d.speedKph} kph.${tail}`,
        `${head}, 3 runs. Brilliant gap-finding from ${batLast} off the ${d.deliveryType} (${d.speedKph} kph).${tail}`,
        `${head}, 3 runs. Pulled back inside the rope at ${d.fieldArea}, plenty of time for three (${d.speedKph} kph).${tail}`,
        `${head}, 3 runs. Timed nicely off ${d.length.toLowerCase()} ${d.line} at ${d.speedKph} kph toward ${d.fieldArea}.${tail}`,
        `${head}, 3 runs. Exhausting dash for the batters as ${d.fieldArea} keeps it in play (${d.speedKph} kph).${tail}`,
      ];

    case 'wide':
      return [
        `${head}, wide (${inp.extraRuns}). Drifts ${d.line} at ${d.speedKph} kph, extra ball coming up.${tail}`,
        `${head}, wide (${inp.extraRuns}). Strays ${d.line} (${d.speedKph} kph) past ${batLast}, umpire stretches the arms.${tail}`,
        `${head}, wide (${inp.extraRuns}). Loses radar ${d.line} at ${d.speedKph} kph, collected by ${d.fieldArea}.${tail}`,
        `${head}, wide (${inp.extraRuns}). Too far ${d.line} off that ${d.deliveryType} (${d.speedKph} kph).${tail}`,
        `${head}, wide (${inp.extraRuns}). Pressure shows as ${d.speedKph} kph slides ${d.line}.${tail}`,
        `${head}, wide (${inp.extraRuns}). Called wide after drifting ${d.line} at ${d.speedKph} kph.${tail}`,
        `${head}, wide (${inp.extraRuns}). ${batLast} leaves it alone ${d.line} (${d.speedKph} kph), free run added.${tail}`,
        `${head}, wide (${inp.extraRuns}). Oversteps line ${d.line} at ${d.speedKph} kph — has to reload.${tail}`,
      ];

    case 'no_ball':
      return [
        `${head}, NO-BALL! Overstepped on that ${d.deliveryType} at ${d.speedKph} kph; ${batLast} takes ${inp.batterRuns} (${inp.totalRuns} total).${tail}`,
        `${head}, NO-BALL! Siren sounds off ${d.speedKph} kph ${d.length.toLowerCase()} ball; ${inp.totalRuns} runs added.${tail}`,
        `${head}, NO-BALL! Costly mistake at ${d.speedKph} kph — ${batLast} adds ${inp.batterRuns} off the bat (${inp.totalRuns} total).${tail}`,
        `${head}, NO-BALL! Illegal delivery ${d.line} (${d.speedKph} kph); ${inp.totalRuns} total from the ball.${tail}`,
        `${head}, NO-BALL! Extra delivery owed after ${d.speedKph} kph ${d.deliveryType}; ${inp.totalRuns} total.${tail}`,
        `${head}, NO-BALL! Big moment at ${d.speedKph} kph — batters pick up ${inp.totalRuns} total runs.${tail}`,
        `${head}, NO-BALL! Front-foot error off ${d.length.toLowerCase()} ${d.line} (${d.speedKph} kph); ${inp.totalRuns} total.${tail}`,
        `${head}, NO-BALL! Bowler has to re-bowl after ${d.speedKph} kph; ${inp.totalRuns} total added to the board.${tail}`,
      ];

    case 'bye': {
      const unit = inp.extraRuns === 1 ? 'bye' : 'byes';
      return [
        `${head}, ${inp.extraRuns} ${unit} taken. ${d.length} ${d.line} at ${d.speedKph} kph, misses past ${d.fieldArea}.${tail}`,
        `${head}, ${inp.extraRuns} ${unit} stolen. ${batLast} plays and misses (${d.speedKph} kph), batters sneak through.${tail}`,
        `${head}, ${inp.extraRuns} ${unit} added. Sneaks past the keeper after that ${d.deliveryType} at ${d.speedKph} kph.${tail}`,
        `${head}, ${inp.extraRuns} ${unit} sneaked. Beats both bat and ${d.fieldArea} at ${d.speedKph} kph.${tail}`,
        `${head}, ${inp.extraRuns} ${unit} pinched. Sharp alertness to pinch extras off ${d.speedKph} kph ${d.line}.${tail}`,
        `${head}, ${inp.extraRuns} ${unit} gifted. Misfield allows extra run after ${d.length.toLowerCase()} ball (${d.speedKph} kph).${tail}`,
        `${head}, ${inp.extraRuns} ${unit} taken. Kept low ${d.line} at ${d.speedKph} kph and skipped past ${d.fieldArea}.${tail}`,
        `${head}, ${inp.extraRuns} ${unit} added. Bonus runs added off ${d.speedKph} kph ${d.deliveryType}.${tail}`,
      ];
    }

    case 'leg_bye': {
      const unit = inp.extraRuns === 1 ? 'leg bye' : 'leg byes';
      return [
        `${head}, ${inp.extraRuns} ${unit} taken. ${d.length} ${d.line} at ${d.speedKph} kph, deflects toward ${d.fieldArea}.${tail}`,
        `${head}, ${inp.extraRuns} ${unit} stolen. Off the pads against that ${d.deliveryType} (${d.speedKph} kph) to ${d.fieldArea}.${tail}`,
        `${head}, ${inp.extraRuns} ${unit} taken. Clips the thigh pad (${d.speedKph} kph) and rolls away to ${d.fieldArea}.${tail}`,
        `${head}, ${inp.extraRuns} ${unit} added. Hurried onto the pad ${d.line} at ${d.speedKph} kph; quick run taken.${tail}`,
        `${head}, ${inp.extraRuns} ${unit} sneaked. Batters cross cleanly off the pad toward ${d.fieldArea} (${d.speedKph} kph).${tail}`,
        `${head}, ${inp.extraRuns} ${unit} pinched. Brushes the pad off ${d.length.toLowerCase()} ${d.line} (${d.speedKph} kph).${tail}`,
        `${head}, ${inp.extraRuns} ${unit} taken. Deflected cleanly past the infield to ${d.fieldArea} (${d.speedKph} kph).${tail}`,
        `${head}, ${inp.extraRuns} ${unit} added. Smart running after ${d.speedKph} kph strikes the pad.${tail}`,
      ];
    }
  }
}

export function generateRichTemplateCommentary(inp: RichCommentaryInput): string {
  const outcome = resolveOutcome(inp);
  const batLast = surname(inp.batter);

  let equation = '';
  if (inp.innings === 2 && inp.target !== null) {
    const short = inp.battingTeamShort ?? getShortNameForTeam(inp.battingTeam);
    const need = inp.target - inp.scoreRuns;
    const ballsLeft = Math.max(0, 120 - inp.legalBalls);
    if (need > 0 && ballsLeft > 0) {
      equation = `${short} need ${need} more from ${ballsLeft} balls.`;
    } else if (need <= 0) {
      equation = `${short} have chased down ${inp.target}!`;
    }
  }

  const templates = buildTemplates(outcome, inp, batLast, equation) as string[];
  const lastIdx = lastTemplateByOutcome.get(outcome) ?? -1;
  let idx = pickIndex(inp.seq, templates.length, 31);
  if (idx === lastIdx) {
    idx = (idx + 1) % templates.length;
  }
  lastTemplateByOutcome.set(outcome, idx);
  return templates[idx];
}

export function generateEndOfOverSummary(params: {
  over: number;
  bowler: string;
  runsInOver: number;
  wicketsInOver: number;
  battingTeam: string;
  battingTeamShort?: string;
  scoreRuns: number;
  scoreWickets: number;
  innings: 1 | 2;
  target: number | null;
  legalBalls: number;
}): string {
  const short = params.battingTeamShort ?? getShortNameForTeam(params.battingTeam);
  const base = `End of over ${params.over}: ${params.runsInOver} run${params.runsInOver === 1 ? '' : 's'}, ${params.wicketsInOver} wicket${params.wicketsInOver === 1 ? '' : 's'} from ${params.bowler}. ${short} are ${params.scoreRuns}/${params.scoreWickets}.`;
  if (params.innings === 2 && params.target !== null) {
    const need = params.target - params.scoreRuns;
    const ballsLeft = Math.max(0, 120 - params.legalBalls);
    if (need > 0 && ballsLeft > 0) {
      return `${base} ${short} need ${need} from ${ballsLeft} balls.`;
    }
  }
  return base;
}

export const TEMPLATE_COUNTS_PER_OUTCOME = 8;
