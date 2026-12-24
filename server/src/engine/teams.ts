export type BowlingStyle = 'pace' | 'spin';

export interface PlayerMeta {
  name: string;
  role?: 'c' | 'wk' | 'c & wk';
  bowlingStyle?: BowlingStyle;
}

export interface TeamRoster {
  name: string;
  shortName: string;
  primaryColor: string;
  accentColor: string;
  captain: string;
  wicketkeeper: string;
  batters: string[];
  bowlers: string[]; // subset of batters, ordered as bowling attack (at least 5 bowlers)
  players: PlayerMeta[];
}

export const MATCH_VENUE = 'M. Chinnaswamy Stadium, Bengaluru';
export const MATCH_TITLE = 'Mumbai Indians vs Royal Challengers Bengaluru';

export const TEAM_A: TeamRoster = {
  name: 'Mumbai Indians',
  shortName: 'MI',
  primaryColor: '#004BA0',
  accentColor: '#D1AB3E',
  captain: 'Rohit Sharma',
  wicketkeeper: 'Ryan Rickelton',
  batters: [
    'Rohit Sharma',
    'Ryan Rickelton',
    'Suryakumar Yadav',
    'Tilak Varma',
    'Naman Dhir',
    'Will Jacks',
    'Mitchell Santner',
    'Shardul Thakur',
    'Arshdeep Singh',
    'Jasprit Bumrah',
    'Matheesha Pathirana',
  ],
  bowlers: [
    'Jasprit Bumrah',
    'Arshdeep Singh',
    'Matheesha Pathirana',
    'Mitchell Santner',
    'Shardul Thakur',
    'Will Jacks',
  ],
  players: [
    { name: 'Rohit Sharma', role: 'c' },
    { name: 'Ryan Rickelton', role: 'wk' },
    { name: 'Suryakumar Yadav' },
    { name: 'Tilak Varma' },
    { name: 'Naman Dhir' },
    { name: 'Will Jacks', bowlingStyle: 'spin' },
    { name: 'Mitchell Santner', bowlingStyle: 'spin' },
    { name: 'Shardul Thakur', bowlingStyle: 'pace' },
    { name: 'Arshdeep Singh', bowlingStyle: 'pace' },
    { name: 'Jasprit Bumrah', bowlingStyle: 'pace' },
    { name: 'Matheesha Pathirana', bowlingStyle: 'pace' },
  ],
};

export const TEAM_B: TeamRoster = {
  name: 'Royal Challengers Bengaluru',
  shortName: 'RCB',
  primaryColor: '#EC1C24',
  accentColor: '#2B2A29',
  captain: 'Rajat Patidar',
  wicketkeeper: 'Jitesh Sharma',
  batters: [
    'Virat Kohli',
    'Phil Salt',
    'Rajat Patidar',
    'Jitesh Sharma',
    'Tim David',
    'Krunal Pandya',
    'Romario Shepherd',
    'Rasikh Dar',
    'Bhuvneshwar Kumar',
    'Josh Hazlewood',
    'Suyash Sharma',
  ],
  bowlers: [
    'Bhuvneshwar Kumar',
    'Josh Hazlewood',
    'Rasikh Dar',
    'Suyash Sharma',
    'Krunal Pandya',
    'Romario Shepherd',
  ],
  players: [
    { name: 'Virat Kohli' },
    { name: 'Phil Salt' },
    { name: 'Rajat Patidar', role: 'c' },
    { name: 'Jitesh Sharma', role: 'wk' },
    { name: 'Tim David' },
    { name: 'Krunal Pandya', bowlingStyle: 'spin' },
    { name: 'Romario Shepherd', bowlingStyle: 'pace' },
    { name: 'Rasikh Dar', bowlingStyle: 'pace' },
    { name: 'Bhuvneshwar Kumar', bowlingStyle: 'pace' },
    { name: 'Josh Hazlewood', bowlingStyle: 'pace' },
    { name: 'Suyash Sharma', bowlingStyle: 'spin' },
  ],
};

export const ALL_PLAYER_NAMES: Set<string> = new Set([
  ...TEAM_A.batters,
  ...TEAM_B.batters,
]);

export const BOWLER_STYLES: Map<string, BowlingStyle> = new Map(
  [...TEAM_A.players, ...TEAM_B.players]
    .filter((p): p is PlayerMeta & { bowlingStyle: BowlingStyle } => Boolean(p.bowlingStyle))
    .map((p) => [p.name, p.bowlingStyle]),
);

export function getBowlingStyle(name: string): BowlingStyle {
  return BOWLER_STYLES.get(name) ?? 'pace';
}

export function getTeamByShortName(shortName: string): TeamRoster {
  return shortName === TEAM_A.shortName ? TEAM_A : TEAM_B;
}

export function getShortNameForTeam(teamName: string): string {
  if (teamName === TEAM_A.name) return TEAM_A.shortName;
  if (teamName === TEAM_B.name) return TEAM_B.shortName;
  return teamName.slice(0, 3).toUpperCase();
}

export function getSurnameCounts(): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const name of ALL_PLAYER_NAMES) {
    const parts = name.split(/\s+/);
    const surname = parts[parts.length - 1].toLowerCase();
    const list = map.get(surname) ?? [];
    list.push(name);
    map.set(surname, list);
  }
  return map;
}
