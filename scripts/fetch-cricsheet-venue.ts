/**
 * Generates server/src/data/venueStats.json from Cricsheet IPL JSON match data
 * for the last 10 completed matches at M. Chinnaswamy Stadium.
 *
 * Usage:
 *   npx tsx scripts/fetch-cricsheet-venue.ts --dir ./path/to/ipl_json
 *
 * Official data source: https://cricsheet.org/downloads/ipl_json.zip
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  computeVenueStatsFromCricsheet,
  type CricsheetMatch,
} from '../server/src/services/venueStats.js';

function getArg(flag: string): string | null {
  const idx = process.argv.indexOf(flag);
  if (idx >= 0 && process.argv[idx + 1]) return process.argv[idx + 1];
  return null;
}

function main() {
  const dir = getArg('--dir');
  if (!dir) {
    console.error(
      'Usage: npx tsx scripts/fetch-cricsheet-venue.ts --dir <folder-with-extracted-cricsheet-ipl-json-files>\n' +
        'Download the official archive from https://cricsheet.org/downloads/ipl_json.zip and extract it first.',
    );
    process.exit(1);
  }

  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
  const matches: CricsheetMatch[] = [];
  for (const file of files) {
    try {
      const parsed = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')) as CricsheetMatch;
      if (parsed?.info?.dates && parsed?.info?.teams) {
        matches.push(parsed);
      }
    } catch {
      // skip unreadable file
    }
  }

  const report = computeVenueStatsFromCricsheet(matches, 10);
  const outPath = path.resolve(process.cwd(), 'server/src/data/venueStats.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');

  console.log(
    `Wrote ${outPath}: ${report.matchCount} matches, avg 1st=${report.avgFirstInnings}, avg 2nd=${report.avgSecondInnings}, pace=${report.paceWickets}, spin=${report.spinWickets}, unknownBowlers=${report.unknownBowlers.length}`,
  );
  if (report.unknownBowlers.length > 0) {
    console.log('Unknown bowlers (add to server/src/data/bowlerTypes.ts):', report.unknownBowlers.join(', '));
  }
}

main();
