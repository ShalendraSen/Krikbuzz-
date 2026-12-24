import { getTeamById, type BowlingStyle, type PlayerMeta, type TeamDefinition } from '../data/competitions.js';
import { getVenueById } from '../data/venues.js';

export type { BowlingStyle, PlayerMeta };

export interface TeamRoster {
  id: string;
  name: string;
  shortName: string;
  primaryColor: string;
  accentColor: string;
  chartColor: string;
  flagCode?: string;
  captain: string;
  wicketkeeper: string;
  batters: string[];
  bowlers: string[];
  players: PlayerMeta[];
}

export const MATCH_VENUE = getVenueById('chinnaswamy').name;
export const TEAM_A: TeamRoster = getTeamById('MI');
export const TEAM_B: TeamRoster = getTeamById('RCB');
export const MATCH_TITLE = `${TEAM_A.name} vs ${TEAM_B.name}`;

export const ALL_PLAYER_NAMES: Set<string> = new Set([
  ...TEAM_A.batters,
  ...TEAM_B.batters,
]);

export const BOWLER_STYLES: Map<string, BowlingStyle> = new Map(
  [...TEAM_A.players, ...TEAM_B.players]
    .filter((p): p is PlayerMeta & { bowlingStyle: BowlingStyle } => Boolean(p.bowlingStyle))
    .map((p) => [p.name, p.bowlingStyle]),
);

export function getBowlingStyle(name: string, team?: TeamRoster | TeamDefinition): BowlingStyle {
  if (team) {
    const found = team.players.find((p) => p.name === name);
    if (found?.bowlingStyle) return found.bowlingStyle;
  }
  return BOWLER_STYLES.get(name) ?? 'pace';
}

export function getTeamByShortName(shortName: string): TeamRoster {
  return getTeamById(shortName);
}

export function getShortNameForTeam(teamName: string, teamA?: TeamRoster, teamB?: TeamRoster): string {
  if (teamA && teamA.name === teamName) return teamA.shortName;
  if (teamB && teamB.name === teamName) return teamB.shortName;
  if (teamName === TEAM_A.name) return TEAM_A.shortName;
  if (teamName === TEAM_B.name) return TEAM_B.shortName;
  return teamName.slice(0, 3).toUpperCase();
}

export function getSurnameCounts(playerPool?: Iterable<string>): Map<string, string[]> {
  const pool = playerPool ? new Set(playerPool) : ALL_PLAYER_NAMES;
  const map = new Map<string, string[]>();
  for (const name of pool) {
    const parts = name.split(/\s+/);
    const surname = parts[parts.length - 1].toLowerCase();
    const list = map.get(surname) ?? [];
    list.push(name);
    map.set(surname, list);
  }
  return map;
}
