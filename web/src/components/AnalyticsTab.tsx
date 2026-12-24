import React from 'react';
import type { ScorecardData } from '../types';

const AREA_ANGLES_DEG: Record<string, number> = {
  'third man': 215,
  'fine leg': 145,
  'deep square leg': 115,
  'square leg': 110,
  'mid-wicket': 80,
  'deep mid-wicket': 78,
  'long-on': 25,
  'mid-on': 30,
  'bowler': 0,
  'straight': 0,
  'long-off': -25,
  'mid-off': -30,
  'extra cover': -55,
  'deep extra cover': -58,
  'cover': -75,
  'deep cover': -78,
  'point': -105,
  'backward point': -120,
  'deep point': -110,
  'wicketkeeper': 180,
  'slip': 200,
};

function angleForFieldArea(area: string, idx: number): number {
  const lower = area.toLowerCase();
  for (const [k, deg] of Object.entries(AREA_ANGLES_DEG)) {
    if (lower.includes(k)) {
      // slight deterministic jitter so overlapping shots remain visible
      return deg + (((idx * 17) % 15) - 7);
    }
  }
  return ((idx * 47) % 360) - 180;
}

export function AnalyticsTab({ scorecard }: { scorecard: ScorecardData | null }) {
  if (!scorecard) {
    return (
      <div className="rounded-2xl bg-[#F5F7FB] p-6 text-center text-sm text-slate-600">
        Loading match analytics…
      </div>
    );
  }

  const teamAShort = scorecard.teamA?.shortName ?? 'Team A';
  const teamBShort = scorecard.teamB?.shortName ?? 'Team B';
  const teamAColor = scorecard.teamA?.chartColor ?? '#1264F5';
  const teamBColor = scorecard.teamB?.chartColor ?? '#EF4444';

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
  const r = 82;
  const cx = 100;
  const cy = 100;

  return (
    <div id="panel-analytics" role="tabpanel" aria-labelledby="tab-analytics" className="space-y-4">
      {/* Wagon Wheel (light surface card) */}
      <section className="rounded-2xl bg-[#F5F7FB] p-4 text-[#081426] shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-extrabold">Wagon Wheel</h2>
            <p className="text-[11px] text-slate-600">
              Built from saved shot areas ({shots.length} scoring / wicket shots)
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-purple-600" /> 6s
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-600" /> 4s
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#1264F5]" /> 1-3
            </span>
          </div>
        </div>

        <div className="mt-3 flex flex-col items-center">
          <svg viewBox="0 0 200 200" className="h-56 w-56" role="img" aria-label="Wagon wheel of scoring shots">
            <circle cx={cx} cy={cy} r={r} fill="#0D1E38" stroke="#19C37D" strokeWidth="2.5" />
            <circle cx={cx} cy={cy} r={r * 0.45} fill="none" stroke="#94a3b8" strokeDasharray="3 3" strokeWidth="1" />
            <rect x={cx - 4} y={cy - 10} width="8" height="20" rx="2" fill="#e2e8f0" />
            {shots.map((s, idx) => {
              const deg = angleForFieldArea(s.fieldArea, idx);
              const rad = (deg * Math.PI) / 180;
              const dist =
                s.runs === 6 ? r * 0.96 : s.runs === 4 ? r * 0.88 : s.runs >= 2 ? r * 0.62 : r * 0.38;
              const x2 = cx + Math.sin(rad) * dist;
              const y2 = cy + Math.cos(rad) * dist;
              const color = s.isWicket
                ? '#EF4444'
                : s.runs === 6
                ? '#9333EA'
                : s.runs === 4
                ? '#10B981'
                : '#60A5FA';
              return (
                <line
                  key={idx}
                  x1={cx}
                  y1={cy}
                  x2={x2.toFixed(1)}
                  y2={y2.toFixed(1)}
                  stroke={color}
                  strokeWidth={s.runs >= 4 ? '2.2' : '1.3'}
                  strokeOpacity="0.85"
                />
              );
            })}
            <text x={cx} y="14" textAnchor="middle" fill="#cbd5e1" fontSize="8">
              Behind
            </text>
            <text x={cx} y="196" textAnchor="middle" fill="#cbd5e1" fontSize="8">
              Straight
            </text>
            <text x="12" y={cy + 3} fill="#cbd5e1" fontSize="8">
              Off
            </text>
            <text x="180" y={cy + 3} fill="#cbd5e1" fontSize="8">
              Leg
            </text>
          </svg>
        </div>
      </section>

      {/* Runs per Over (grouped bar chart, one colour per team) */}
      <section className="rounded-2xl bg-[#F5F7FB] p-4 text-[#081426] shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold">Runs per Over</h2>
          <div className="flex items-center gap-3 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: teamAColor }} />
              {teamAShort}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: teamBColor }} />
              {teamBShort}
            </span>
          </div>
        </div>

        <div className="mt-3 overflow-x-auto">
          <div className="flex h-36 min-w-[300px] items-end gap-1.5 border-b border-slate-300 px-1 pb-1">
            {Array.from({ length: maxOverCount }, (_, idx) => {
              const r1 = inn1Overs[idx]?.runs ?? 0;
              const r2 = inn2Overs[idx]?.runs ?? 0;
              const h1 = Math.max(r1 > 0 ? 6 : 0, (r1 / maxRunsInOver) * 112);
              const h2 = Math.max(r2 > 0 ? 6 : 0, (r2 / maxRunsInOver) * 112);
              return (
                <div key={idx} className="flex flex-1 flex-col items-center gap-0.5">
                  <div className="flex items-end gap-0.5">
                    <div
                      title={`${teamAShort} Ov ${idx + 1}: ${r1}`}
                      className="w-2 rounded-t sm:w-3"
                      style={{ height: `${h1}px`, backgroundColor: teamAColor }}
                    />
                    <div
                      title={`${teamBShort} Ov ${idx + 1}: ${r2}`}
                      className="w-2 rounded-t sm:w-3"
                      style={{ height: `${h2}px`, backgroundColor: teamBColor }}
                    />
                  </div>
                  <span className="font-mono text-[9px] text-slate-600">{idx + 1}</span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Run Worm (cumulative comparison, one colour per team) */}
      <section className="rounded-2xl bg-[#F5F7FB] p-4 text-[#081426] shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold">Run Worm</h2>
          <div className="flex items-center gap-3 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: teamAColor }} />
              {teamAShort} ({sum1})
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: teamBColor }} />
              {teamBShort} ({sum2})
            </span>
          </div>
        </div>

        <svg viewBox="0 0 320 120" className="mt-3 h-32 w-full" role="img" aria-label="Cumulative runs worm chart">
          <line x1="28" y1="100" x2="310" y2="100" stroke="#cbd5e1" strokeWidth="1" />
          <line x1="28" y1="55" x2="310" y2="55" stroke="#e2e8f0" strokeDasharray="3 3" strokeWidth="1" />
          <line x1="28" y1="12" x2="310" y2="12" stroke="#e2e8f0" strokeDasharray="3 3" strokeWidth="1" />
          <text x="4" y="103" fill="#475569" fontSize="8">0</text>
          <text x="4" y="58" fill="#475569" fontSize="8">{Math.round(maxWorm / 2)}</text>
          <text x="4" y="16" fill="#475569" fontSize="8">{maxWorm}</text>

          {worm1.length > 0 && (
            <polyline
              fill="none"
              stroke={teamAColor}
              strokeWidth="2.5"
              points={[`28,100`, ...worm1.map((v, i) => `${(28 + ((i + 1) / Math.max(1, maxOverCount)) * 282).toFixed(1)},${(100 - (v / maxWorm) * 88).toFixed(1)}`)].join(' ')}
            />
          )}
          {worm2.length > 0 && (
            <polyline
              fill="none"
              stroke={teamBColor}
              strokeWidth="2.5"
              points={[`28,100`, ...worm2.map((v, i) => `${(28 + ((i + 1) / Math.max(1, maxOverCount)) * 282).toFixed(1)},${(100 - (v / maxWorm) * 88).toFixed(1)}`)].join(' ')}
            />
          )}
        </svg>
      </section>
    </div>
  );
}
