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

  const maxRunsInOver = Math.max(12, ...active.map((o) => o.runs));

  const buildCumulative = (overs: OverSummary[]) => {
    let sum = 0;
    return overs.map((o) => {
      sum += o.runs;
      return { over: o.over, total: sum };
    });
  };

  const c1 = buildCumulative(innings1Overs);
  const c2 = buildCumulative(innings2Overs);
  const maxCum = Math.max(20, ...c1.map((p) => p.total), ...c2.map((p) => p.total));

  const toPolyline = (pts: Array<{ over: number; total: number }>) =>
    pts
      .map((p) => {
        const x = 28 + (p.over / 20) * 282;
        const y = 94 - (p.total / maxCum) * 80;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  return (
    <section aria-label="Match charts" className="grid gap-4 md:grid-cols-2">
      <div className="rounded-md border border-[#304052] bg-[#19283A] p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#F3F0E8]">
            Runs per Over · Inn {activeInnings}
          </h3>
          <span className="text-[10px] text-[#D66B6B]">Red = wicket over</span>
        </div>
        <svg viewBox="0 0 320 110" className="mt-2.5 h-28 w-full" role="img" aria-label="Runs per over bar chart">
          <line x1="22" y1="92" x2="314" y2="92" stroke="#304052" strokeWidth="1" />
          <text x="0" y="16" fill="#A5B0BD" fontSize="8">{maxRunsInOver}</text>
          <text x="10" y="94" fill="#A5B0BD" fontSize="8">0</text>
          {active.map((o) => {
            const barW = 10;
            const x = 24 + (o.over - 1) * 14.3;
            const h = Math.max(3, (o.runs / maxRunsInOver) * 78);
            const y = 92 - h;
            return (
              <g key={o.over}>
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={h}
                  rx={1.5}
                  fill={o.wickets > 0 ? '#D66B6B' : '#267653'}
                >
                  <title>{`Over ${o.over}: ${o.runs} runs, ${o.wickets} wkts`}</title>
                </rect>
                <text x={x + barW / 2} y={104} textAnchor="middle" fill="#A5B0BD" fontSize="7">
                  {o.over}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="rounded-md border border-[#304052] bg-[#19283A] p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#F3F0E8]">
            Cumulative Progression
          </h3>
          <div className="flex items-center gap-2.5 text-[10px] text-[#A5B0BD]">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm bg-[#267653]" /> Inn 1
            </span>
            {c2.length > 0 && (
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-sm bg-[#739BCB]" /> Inn 2
              </span>
            )}
          </div>
        </div>
        <svg viewBox="0 0 320 110" className="mt-2.5 h-28 w-full" role="img" aria-label="Cumulative runs worm chart">
          <line x1="28" y1="94" x2="310" y2="94" stroke="#304052" strokeWidth="1" />
          <line x1="28" y1="54" x2="310" y2="54" stroke="#304052" strokeDasharray="3 3" strokeWidth="0.8" />
          <text x="0" y="16" fill="#A5B0BD" fontSize="8">{maxCum}</text>
          <text x="12" y="96" fill="#A5B0BD" fontSize="8">0</text>
          {c1.length > 0 && (
            <polyline fill="none" stroke="#267653" strokeWidth="2.2" points={toPolyline(c1)} />
          )}
          {c2.length > 0 && (
            <polyline fill="none" stroke="#739BCB" strokeWidth="2.2" points={toPolyline(c2)} />
          )}
        </svg>
      </div>
    </section>
  );
}
