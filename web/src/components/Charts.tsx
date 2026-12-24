import React from 'react';
import type { OverSummary } from '../types';

export function OverCharts({
  innings1Overs,
  innings2Overs,
  activeInnings,
}: {
  innings1Overs: OverSummary[];
  innings2Overs: OverSummary[];
  activeInnings: 1 | 2;
}) {
  const active = activeInnings === 2 ? innings2Overs : innings1Overs;
  if (active.length === 0) return null;

  const maxRunsInOver = Math.max(
    12,
    ...active.map((o) => o.runs),
  );

  const buildCumulative = (overs: OverSummary[]) => {
    let sum = 0;
    return overs.map((o) => {
      sum += o.runs;
      return { over: o.over, total: sum };
    });
  };

  const c1 = buildCumulative(innings1Overs);
  const c2 = buildCumulative(innings2Overs);
  const maxCum = Math.max(
    20,
    ...c1.map((p) => p.total),
    ...c2.map((p) => p.total),
  );

  const toPolyline = (pts: Array<{ over: number; total: number }>) =>
    pts
      .map((p) => {
        const x = (p.over / 20) * 300;
        const y = 95 - (p.total / maxCum) * 85;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  return (
    <section aria-label="Match charts" className="grid gap-3 md:grid-cols-2">
      <div className="rounded-xl border border-emerald-900/50 bg-stadium-900 p-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
          Manhattan (runs/over — Inn {activeInnings})
        </h3>
        <svg viewBox="0 0 320 110" className="mt-2 h-28 w-full" role="img" aria-label="Runs per over bar chart">
          {active.map((o) => {
            const barW = 11;
            const x = 10 + (o.over - 1) * 15;
            const h = Math.max(3, (o.runs / maxRunsInOver) * 80);
            const y = 92 - h;
            return (
              <g key={o.over}>
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={h}
                  rx={2}
                  fill={o.wickets > 0 ? '#f43f5e' : '#22c55e'}
                  fillOpacity={0.85}
                />
                <text x={x + barW / 2} y={104} textAnchor="middle" fill="#a7f3d0" fontSize="7">
                  {o.over}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="rounded-xl border border-emerald-900/50 bg-stadium-900 p-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
          Worm (cumulative runs)
        </h3>
        <svg viewBox="0 0 310 110" className="mt-2 h-28 w-full" role="img" aria-label="Cumulative runs worm chart">
          <line x1="0" y1="95" x2="305" y2="95" stroke="#1f4434" strokeWidth="1" />
          {c1.length > 0 && (
            <polyline fill="none" stroke="#34d399" strokeWidth="2.5" points={toPolyline(c1)} />
          )}
          {c2.length > 0 && (
            <polyline fill="none" stroke="#fbbf24" strokeWidth="2.5" points={toPolyline(c2)} />
          )}
          <text x="4" y="14" fill="#34d399" fontSize="8">Inn 1</text>
          {c2.length > 0 && (
            <text x="36" y="14" fill="#fbbf24" fontSize="8">Inn 2</text>
          )}
        </svg>
      </div>
    </section>
  );
}
