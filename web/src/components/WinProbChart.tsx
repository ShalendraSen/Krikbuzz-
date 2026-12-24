import React from 'react';
import type { WinProbPoint } from '../types';

export function WinProbChart({
  points,
  teamAShort = 'Team A',
  teamBShort = 'Team B',
  teamAColor = '#1264F5',
  teamBColor = '#EF4444',
}: {
  points: WinProbPoint[];
  teamAShort?: string;
  teamBShort?: string;
  teamAColor?: string;
  teamBColor?: string;
}) {
  if (points.length < 2) {
    return (
      <div className="rounded-2xl bg-[#F5F7FB] p-4 text-[#081426] shadow-sm">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
          Win Probability Trend
        </h3>
        <p className="mt-2 text-xs text-slate-600">
          Chart fills in as deliveries are bowled.
        </p>
      </div>
    );
  }

  const width = 320;
  const height = 96;
  const padX = 8;
  const padY = 10;
  const usableW = width - padX * 2;
  const usableH = height - padY * 2;

  const toCoords = (selector: (p: WinProbPoint) => number) =>
    points
      .map((pt, i) => {
        const x = padX + (i / (points.length - 1)) * usableW;
        const val = Math.max(0, Math.min(100, selector(pt)));
        const y = padY + (1 - val / 100) * usableH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  const latest = points[points.length - 1];

  return (
    <section
      aria-label="Win probability line graph"
      className="rounded-2xl bg-[#F5F7FB] p-4 text-[#081426] shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <h3 className="font-extrabold uppercase tracking-wider text-slate-700">
          Win Probability
        </h3>
        <div className="flex items-center gap-3 font-mono text-[11px] font-bold">
          <span className="inline-flex items-center gap-1 text-[#081426]">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: teamAColor }} />
            {teamAShort} {latest.teamA.toFixed(1)}%
          </span>
          <span className="inline-flex items-center gap-1 text-[#081426]">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: teamBColor }} />
            {teamBShort} {latest.teamB.toFixed(1)}%
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="mt-2 h-24 w-full"
        role="img"
        aria-label={`${teamAShort} and ${teamBShort} win probability over time`}
      >
        <line
          x1={padX}
          y1={padY + usableH / 2}
          x2={width - padX}
          y2={padY + usableH / 2}
          stroke="#cbd5e1"
          strokeDasharray="4 4"
          strokeWidth="1"
        />
        <polyline fill="none" stroke={teamAColor} strokeWidth="2.4" points={toCoords((p) => p.teamA)} />
        <polyline fill="none" stroke={teamBColor} strokeWidth="2.4" points={toCoords((p) => p.teamB)} />
        <text x={padX} y={10} fill="#475569" fontSize="8">100%</text>
        <text x={padX} y={padY + usableH / 2 - 2} fill="#475569" fontSize="8">50%</text>
        <text x={padX} y={height - 2} fill="#475569" fontSize="8">0%</text>
      </svg>
    </section>
  );
}
