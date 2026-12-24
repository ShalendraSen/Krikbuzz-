/**
 * Generates server/src/data/venueStats.json from Cricsheet IPL & Men's T20I JSON data
 * for all configured IPL 2027 and IND vs SL T20I venues (up to last 10 completed matches each).
 *
 * Usage:
 *   npx tsx scripts/fetch-cricsheet-venue.ts --ipl-dir <ipl_json_dir> [--t20i-dir <t20s_male_json_dir>]
 *   (or legacy single directory: --dir <ipl_json_dir>)
 *
 * Official sources:
 *   - https://cricsheet.org/downloads/ipl_json.zip
 *   - https://cricsheet.org/downloads/t20s_male_json.zip
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  computeVenueStatsForDefinition,
  type AllVenuesStatsFile,
  type CricsheetMatch,
} from '../server/src/services/venueStats.js';
import { VENUES } from '../server/src/data/venues.js';

function getArg(flag: string): string | null {
  const idx = process.argv.indexOf(flag);
  if (idx >= 0 && process.argv[idx + 1]) return process.argv[idx + 1];
  return null;
}

function readMatches(dir: string | null): CricsheetMatch[] {
  if (!dir || !fs.existsSync(dir)) return [];
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
  const matches: CricsheetMatch[] = [];
  for (const file of files) {
    try {
      const parsed = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')) as CricsheetMatch;
      if (parsed?.info?.dates && parsed?.info?.teams) {
        matches.push(parsed);
      }
    } catch {
      // skip unreadable JSON
    }
  }
  return matches;
}

function main() {
  const iplDir = getArg('--ipl-dir') ?? getArg('--dir');
  const t20iDir = getArg('--t20i-dir');

  if (!iplDir && !t20iDir) {
    console.error(
      'Usage: npx tsx scripts/fetch-cricsheet-venue.ts --ipl-dir <folder> [--t20i-dir <folder>]',
    );
    process.exit(1);
  }

  const iplMatches = readMatches(iplDir);
  const t20iMatches = readMatches(t20iDir);
  console.log(`Loaded ${iplMatches.length} IPL matches and ${t20iMatches.length} Men's T20I matches.`);

  const venues: AllVenuesStatsFile['venues'] = {};
  const allUnknown = new Set<string>();

  for (const v of VENUES) {
    const pool = v.dataset === 't20i' ? t20iMatches : iplMatches;
    const report = computeVenueStatsForDefinition(pool, v, 10);
    venues[v.id] = report;
    report.unknownBowlers.forEach((b) => allUnknown.add(b));
    console.log(
      `  [${v.dataset.toUpperCase()}] ${v.id}: ${report.matchCount} matches, avg1=${report.avgFirstInnings ?? '-'}, avg2=${report.avgSecondInnings ?? '-'}, pace=${report.paceWickets}, spin=${report.spinWickets}, unknown=${report.unknownWickets}`,
    );
  }

  const payload: AllVenuesStatsFile = {
    generatedAt: new Date().toISOString(),
    sources: [
      ...(iplMatches.length > 0 ? ['Cricsheet IPL JSON (cricsheet.org)'] : []),
      ...(t20iMatches.length > 0 ? ["Cricsheet Men's T20I JSON (cricsheet.org)"] : []),
    ],
    venues,
  };

  const outPath = path.resolve(process.cwd(), 'server/src/data/venueStats.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), 'utf8');
  console.log(`Wrote ${outPath} (${VENUES.length} venues).`);
  if (allUnknown.size > 0) {
    console.log(`Total unmapped bowlers (${allUnknown.size}): ${Array.from(allUnknown).sort().slice(0, 40).join(', ')}`);
  }
}

main();
