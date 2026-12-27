import React from 'react';
import type { WinProbPoint } from '../types';

export function WinProbChart({
  points,
  teamAShort = 'Team A',
  teamBShort = 'Team B',
}: {
  points: WinProbPoint[];
  teamAShort?: string;
  teamBShort?: string;
  teamAColor?: string;
  teamBColor?: string;
}) {
  const colorA = '#267653';
  const colorB = '#739BCB';

  if (points.length < 2) {
    return (
      <section className="rounded-md border border-[#304052] bg-[#19283A] p-4">
        <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#F3F0E8]">
          Win Probability Trend
        </h3>
        <p className="mt-2 text-xs text-[#A5B0BD]">
          Chart updates automatically as deliveries are bowled.
        </p>
      </section>
    );
  }

  const width = 320;
  const height = 112;
  const padL = 30;
  const padR = 8;
  const padT = 10;
  const padB = 18;
  const usableW = width - padL - padR;
  const usableH = height - padT - padB;

  const toCoords = (selector: (p: WinProbPoint) => number) =>
    points
      .map((pt, i) => {
        const x = padL + (i / (points.length - 1)) * usableW;
        const val = Math.max(0, Math.min(100, selector(pt)));
        const y = padT + (1 - val / 100) * usableH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  const latest = points[points.length - 1];
  const firstLabel = points[0]?.overLabel ?? '0.0';
  const lastLabel = latest?.overLabel ?? '';

  return (
    <section
      aria-label="Win probability line graph"
      className="rounded-md border border-[#304052] bg-[#19283A] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <h3 className="font-semibold uppercase tracking-[0.12em] text-[#F3F0E8]">
          Win Probability
        </h3>
        <div className="flex items-center gap-3 text-[11px] tabular-nums">
          <span className="inline-flex items-center gap-1.5 text-[#F3F0E8]">
            <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: colorA }} />
            {teamAShort} <strong>{latest.teamA.toFixed(1)}%</strong>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#F3F0E8]">
            <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: colorB }} />
            {teamBShort} <strong>{latest.teamB.toFixed(1)}%</strong>
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="mt-3 h-28 w-full"
        role="img"
        aria-label={`${teamAShort} and ${teamBShort} win probability over time`}
      >
        <line x1={padL} y1={padT} x2={width - padR} y2={padT} stroke="#304052" strokeWidth="0.7" />
        <line
          x1={padL}
          y1={padT + usableH / 2}
          x2={width - padR}
          y2={padT + usableH / 2}
          stroke="#304052"
          strokeDasharray="3 3"
          strokeWidth="1"
        />
        <line
          x1={padL}
          y1={padT + usableH}
          x2={width - padR}
          y2={padT + usableH}
          stroke="#304052"
          strokeWidth="0.9"
        />
        <polyline fill="none" stroke={colorA} strokeWidth="2.2" points={toCoords((p) => p.teamA)} />
        <polyline fill="none" stroke={colorB} strokeWidth="2.2" points={toCoords((p) => p.teamB)} />
        <text x={0} y={padT + 3} fill="#A5B0BD" fontSize="8">100%</text>
        <text x={4} y={padT + usableH / 2 + 3} fill="#A5B0BD" fontSize="8">50%</text>
        <text x={10} y={padT + usableH + 3} fill="#A5B0BD" fontSize="8">0%</text>
        <text x={padL} y={height - 3} fill="#A5B0BD" fontSize="8">{firstLabel} ov</text>
        <text x={width - padR} y={height - 3} textAnchor="end" fill="#A5B0BD" fontSize="8">
          {lastLabel} ov
        </text>
      </svg>
    </section>
  );
}
