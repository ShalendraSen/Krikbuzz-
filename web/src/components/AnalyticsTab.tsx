import React from 'react';
import type { ScorecardData } from '../types';
import { OverCharts } from './Charts';

const AREA_ANGLES_DEG: Record<string, number> = {
  'third man': 215,
  'fine leg': 145,
  'deep square leg': 115,
  'square leg': 110,
  'mid-wicket': 80,
  'deep mid-wicket': 78,
  'long-on': 25,
  'mid-on': 30,
  bowler: 0,
  straight: 0,
  'long-off': -25,
  'mid-off': -30,
  'extra cover': -55,
  'deep extra cover': -58,
  cover: -75,
  'deep cover': -78,
  point: -105,
  'backward point': -120,
  'deep point': -110,
  wicketkeeper: 180,
  slip: 200,
};

function angleForFieldArea(area: string, idx: number): number {
  const lower = area.toLowerCase();
  for (const [k, deg] of Object.entries(AREA_ANGLES_DEG)) {
    if (lower.includes(k)) {
      return deg + (((idx * 17) % 15) - 7);
    }
  }
  return ((idx * 47) % 360) - 180;
}

export function AnalyticsTab({ scorecard }: { scorecard: ScorecardData | null }) {
  if (!scorecard) {
    return (
      <div className="space-y-4">
        <div className="h-56 animate-pulse rounded-md border border-[#304052] bg-[#19283A]" />
        <div className="h-44 animate-pulse rounded-md border border-[#304052] bg-[#19283A]" />
      </div>
    );
  }

  const teamAShort = scorecard.teamA?.shortName ?? 'Team A';
  const teamBShort = scorecard.teamB?.shortName ?? 'Team B';
  const colorA = '#267653';
  const colorB = '#739BCB';

  const inn1Overs = scorecard.innings1.overSummaries;
  const inn2Overs = scorecard.innings2.overSummaries;
  const maxOverCount = Math.max(1, inn1Overs.length, inn2Overs.length);
  const maxRunsInOver = Math.max(
    12,
    ...inn1Overs.map((o) => o.runs),
    ...inn2Overs.map((o) => o.runs),
  );

  // Build cumulative Run Worm series
  const worm1: number[] = [];
  let sum1 = 0;
  for (const o of inn1Overs) {
    sum1 += o.runs;
    worm1.push(sum1);
  }
  const worm2: number[] = [];
  let sum2 = 0;
  for (const o of inn2Overs) {
    sum2 += o.runs;
    worm2.push(sum2);
  }
  const maxWorm = Math.max(40, sum1, sum2);

  const shots = (scorecard.shotHistory ?? []).filter((s) => s.runs > 0 || s.isWicket);
  const boundary4s = shots.filter((s) => s.runs === 4 && !s.isWicket).length;
  const boundary6s = shots.filter((s) => s.runs === 6 && !s.isWicket).length;
  const wicketShots = shots.filter((s) => s.isWicket).length;

  const r = 82;
  const cx = 100;
  const cy = 100;

  return (
    <div id="panel-analytics" role="tabpanel" aria-labelledby="tab-analytics" className="space-y-5">
      {/* Wagon Wheel */}
      <section className="rounded-md border border-[#304052] bg-[#19283A] p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#304052] pb-2.5">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#F3F0E8]">
              Shot Distribution · Wagon Wheel
            </h2>
            <p className="mt-0.5 text-[11px] text-[#A5B0BD] tabular-nums">
              Derived from saved delivery shot areas ({shots.length} scoring / wicket deliveries)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#A5B0BD] tabular-nums">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm bg-[#E5B95C]" /> 6s ({boundary6s})
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm bg-[#91B7A0]" /> 4s ({boundary4s})
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm bg-[#739BCB]" /> 1–3
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm bg-[#D66B6B]" /> W ({wicketShots})
            </span>
          </div>
        </div>

        <div className="mt-4 flex flex-col items-center">
          <svg
            viewBox="0 0 200 200"
            className="h-56 w-56 sm:h-60 sm:w-60"
            role="img"
            aria-label="Wagon wheel of scoring shots and wickets"
          >
            <circle cx={cx} cy={cy} r={r} fill="#101C2C" stroke="#267653" strokeWidth="2" />
            <circle
              cx={cx}
              cy={cy}
              r={r * 0.46}
              fill="none"
              stroke="#304052"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
            <rect x={cx - 3.5} y={cy - 10} width="7" height="20" rx="1" fill="#A5B0BD" fillOpacity="0.6" />
            {shots.map((s, idx) => {
              const deg = angleForFieldArea(s.fieldArea, idx);
              const rad = (deg * Math.PI) / 180;
              const dist =
                s.runs === 6 ? r * 0.96 : s.runs === 4 ? r * 0.88 : s.runs >= 2 ? r * 0.6 : r * 0.38;
              const x2 = cx + Math.sin(rad) * dist;
              const y2 = cy + Math.cos(rad) * dist;
              const color = s.isWicket
                ? '#D66B6B'
                : s.runs === 6
                ? '#E5B95C'
                : s.runs === 4
                ? '#91B7A0'
                : '#739BCB';
              return (
                <line
                  key={idx}
                  x1={cx}
                  y1={cy}
                  x2={x2.toFixed(1)}
                  y2={y2.toFixed(1)}
                  stroke={color}
                  strokeWidth={s.runs >= 4 || s.isWicket ? '2.1' : '1.3'}
                  strokeOpacity="0.88"
                >
                  <title>{`${s.batter}: ${s.isWicket ? 'WICKET' : `${s.runs} runs`} (${s.fieldArea})`}</title>
                </line>
              );
            })}
            <text x={cx} y="14" textAnchor="middle" fill="#A5B0BD" fontSize="7.5">Behind</text>
            <text x={cx} y="196" textAnchor="middle" fill="#A5B0BD" fontSize="7.5">Straight</text>
            <text x="10" y={cy + 3} fill="#A5B0BD" fontSize="7.5">Off</text>
            <text x="180" y={cy + 3} fill="#A5B0BD" fontSize="7.5">Leg</text>
          </svg>
        </div>
      </section>

      {/* Runs per Over Comparison */}
      <section className="rounded-md border border-[#304052] bg-[#19283A] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#304052] pb-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#F3F0E8]">
            Runs per Over Comparison
          </h2>
          <div className="flex items-center gap-3 text-[11px] tabular-nums text-[#F3F0E8]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: colorA }} />
              {teamAShort}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: colorB }} />
              {teamBShort}
            </span>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <div className="flex h-36 min-w-[300px] items-end gap-1.5 border-b border-[#304052] px-1 pb-1">
            {Array.from({ length: maxOverCount }, (_, idx) => {
              const r1 = inn1Overs[idx]?.runs ?? 0;
              const r2 = inn2Overs[idx]?.runs ?? 0;
              const h1 = Math.max(r1 > 0 ? 5 : 0, (r1 / maxRunsInOver) * 112);
              const h2 = Math.max(r2 > 0 ? 5 : 0, (r2 / maxRunsInOver) * 112);
              return (
                <div key={idx} className="flex flex-1 flex-col items-center gap-1">
                  <div className="flex items-end gap-0.5">
                    <div
                      title={`${teamAShort} Over ${idx + 1}: ${r1} runs`}
                      className="w-2 rounded-t-[2px] sm:w-3"
                      style={{ height: `${h1}px`, backgroundColor: colorA }}
                    />
                    <div
                      title={`${teamBShort} Over ${idx + 1}: ${r2} runs`}
                      className="w-2 rounded-t-[2px] sm:w-3"
                      style={{ height: `${h2}px`, backgroundColor: colorB }}
                    />
                  </div>
                  <span className="text-[10px] tabular-nums text-[#A5B0BD]">{idx + 1}</span>
                </div>
              );
            })}
          </div>
          <p className="mt-1.5 text-[10px] text-[#A5B0BD]">X-axis: Over number · Y-axis max: {maxRunsInOver} runs</p>
        </div>
      </section>

      {/* Run Worm */}
      <section className="rounded-md border border-[#304052] bg-[#19283A] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#304052] pb-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#F3F0E8]">
            Scoring Progression · Run Worm
          </h2>
          <div className="flex items-center gap-3 text-[11px] tabular-nums text-[#F3F0E8]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: colorA }} />
              {teamAShort} ({sum1})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: colorB }} />
              {teamBShort} ({sum2})
            </span>
          </div>
        </div>

        <svg viewBox="0 0 320 124" className="mt-3 h-32 w-full" role="img" aria-label="Cumulative runs worm chart">
          <line x1="30" y1="100" x2="310" y2="100" stroke="#304052" strokeWidth="1" />
          <line x1="30" y1="56" x2="310" y2="56" stroke="#304052" strokeDasharray="3 3" strokeWidth="0.8" />
          <line x1="30" y1="12" x2="310" y2="12" stroke="#304052" strokeDasharray="3 3" strokeWidth="0.8" />
          <text x="14" y="103" fill="#A5B0BD" fontSize="8">0</text>
          <text x="6" y="59" fill="#A5B0BD" fontSize="8">{Math.round(maxWorm / 2)}</text>
          <text x="6" y="15" fill="#A5B0BD" fontSize="8">{maxWorm}</text>
          <text x="30" y="117" fill="#A5B0BD" fontSize="8">0 ov</text>
          <text x="310" y="117" textAnchor="end" fill="#A5B0BD" fontSize="8">{maxOverCount} ov</text>

          {worm1.length > 0 && (
            <polyline
              fill="none"
              stroke={colorA}
              strokeWidth="2.4"
              points={[
                `30,100`,
                ...worm1.map(
                  (v, i) =>
                    `${(30 + ((i + 1) / Math.max(1, maxOverCount)) * 280).toFixed(1)},${(
                      100 -
                      (v / maxWorm) * 88
                    ).toFixed(1)}`,
                ),
              ].join(' ')}
            />
          )}
          {worm2.length > 0 && (
            <polyline
              fill="none"
              stroke={colorB}
              strokeWidth="2.4"
              points={[
                `30,100`,
                ...worm2.map(
                  (v, i) =>
                    `${(30 + ((i + 1) / Math.max(1, maxOverCount)) * 280).toFixed(1)},${(
                      100 -
                      (v / maxWorm) * 88
                    ).toFixed(1)}`,
                ),
              ].join(' ')}
            />
          )}
        </svg>
      </section>

      {/* Active Innings Manhattan & Progression */}
      <OverCharts
        innings1Overs={inn1Overs}
        innings2Overs={inn2Overs}
        activeInnings={scorecard.currentInnings}
      />
    </div>
  );
}
