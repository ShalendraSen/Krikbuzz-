import React, { useEffect, useState } from 'react';
import { apiRequest } from '../api';
import type { CompetitionStatsData, CompetitionSummary } from '../types';

export function StatsView({
  competitions,
  selectedCompId,
  onSelectComp,
}: {
  competitions: CompetitionSummary[];
  selectedCompId: string;
  onSelectComp: (id: string) => void;
}) {
  const [stats, setStats] = useState<CompetitionStatsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void (async () => {
      try {
        const res = await apiRequest<CompetitionStatsData>(
          `/api/competitions/${selectedCompId}/stats`,
        );
        if (active) setStats(res);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedCompId]);

  return (
    <div className="space-y-4 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          {competitions.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onSelectComp(c.id)}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                c.id === selectedCompId
                  ? 'bg-[#1264F5] text-white'
                  : 'border border-[#244270] bg-[#0D1E38] text-slate-200 hover:bg-[#122748]'
              }`}
            >
              {c.shortName}
            </button>
          ))}
        </div>
        <span className="rounded-full bg-[#122748] px-2.5 py-1 text-[11px] font-medium text-slate-200">
          Updated live · Simulated
        </span>
      </div>

      {loading || !stats ? (
        <div className="grid gap-3 md:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-56 animate-pulse rounded-2xl bg-[#0D1E38]" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {/* Most Runs */}
          <section className="overflow-hidden rounded-2xl bg-[#F5F7FB] text-[#081426] shadow-sm">
            <h2 className="border-b border-slate-200 bg-[#E9EEF6] px-4 py-2.5 text-xs font-extrabold uppercase tracking-wide">
              Most Runs (Top 10)
            </h2>
            <table className="w-full text-left text-xs">
              <thead className="text-slate-600">
                <tr>
                  <th className="px-3 py-2">#</th>
                  <th className="px-2 py-2">Player</th>
                  <th className="px-2 py-2 text-right">Runs</th>
                  <th className="px-3 py-2 text-right">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {stats.mostRuns.map((r) => (
                  <tr key={`${r.teamId}-${r.playerName}`}>
                    <td className="px-3 py-2 font-mono font-bold text-slate-600">{r.rank}</td>
                    <td className="px-2 py-2">
                      <span className="font-bold">{r.playerName}</span>{' '}
                      <span className="text-[11px] text-slate-500">({r.teamShort})</span>
                    </td>
                    <td className="px-2 py-2 text-right font-mono font-extrabold text-[#1264F5]">
                      {r.runs}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-slate-700">{r.strikeRate}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* Most Wickets */}
          <section className="overflow-hidden rounded-2xl bg-[#F5F7FB] text-[#081426] shadow-sm">
            <h2 className="border-b border-slate-200 bg-[#E9EEF6] px-4 py-2.5 text-xs font-extrabold uppercase tracking-wide">
              Most Wickets (Top 10)
            </h2>
            <table className="w-full text-left text-xs">
              <thead className="text-slate-600">
                <tr>
                  <th className="px-3 py-2">#</th>
                  <th className="px-2 py-2">Player</th>
                  <th className="px-2 py-2 text-right">Wkts</th>
                  <th className="px-3 py-2 text-right">Econ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {stats.mostWickets.map((r) => (
                  <tr key={`${r.teamId}-${r.playerName}`}>
                    <td className="px-3 py-2 font-mono font-bold text-slate-600">{r.rank}</td>
                    <td className="px-2 py-2">
                      <span className="font-bold">{r.playerName}</span>{' '}
                      <span className="text-[11px] text-slate-500">({r.teamShort})</span>
                    </td>
                    <td className="px-2 py-2 text-right font-mono font-extrabold text-[#1264F5]">
                      {r.wickets}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-slate-700">{r.economy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* Highest Score */}
          <section className="overflow-hidden rounded-2xl bg-[#F5F7FB] text-[#081426] shadow-sm">
            <h2 className="border-b border-slate-200 bg-[#E9EEF6] px-4 py-2.5 text-xs font-extrabold uppercase tracking-wide">
              Highest Score (Top 10)
            </h2>
            <table className="w-full text-left text-xs">
              <thead className="text-slate-600">
                <tr>
                  <th className="px-3 py-2">#</th>
                  <th className="px-2 py-2">Player</th>
                  <th className="px-2 py-2 text-right">Score</th>
                  <th className="px-3 py-2 text-right">Balls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {stats.highestScores.map((r, i) => (
                  <tr key={`${r.teamId}-${r.playerName}-${i}`}>
                    <td className="px-3 py-2 font-mono font-bold text-slate-600">{r.rank}</td>
                    <td className="px-2 py-2">
                      <span className="font-bold">{r.playerName}</span>{' '}
                      <span className="text-[11px] text-slate-500">({r.teamShort})</span>
                    </td>
                    <td className="px-2 py-2 text-right font-mono font-extrabold text-[#1264F5]">
                      {r.display}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-slate-700">{r.balls}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* Best Bowling Spell */}
          <section className="overflow-hidden rounded-2xl bg-[#F5F7FB] text-[#081426] shadow-sm">
            <h2 className="border-b border-slate-200 bg-[#E9EEF6] px-4 py-2.5 text-xs font-extrabold uppercase tracking-wide">
              Best Bowling Spell (Top 10)
            </h2>
            <table className="w-full text-left text-xs">
              <thead className="text-slate-600">
                <tr>
                  <th className="px-3 py-2">#</th>
                  <th className="px-2 py-2">Player</th>
                  <th className="px-2 py-2 text-right">Spell</th>
                  <th className="px-3 py-2 text-right">Overs</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {stats.bestSpells.map((r, i) => (
                  <tr key={`${r.teamId}-${r.playerName}-${i}`}>
                    <td className="px-3 py-2 font-mono font-bold text-slate-600">{r.rank}</td>
                    <td className="px-2 py-2">
                      <span className="font-bold">{r.playerName}</span>{' '}
                      <span className="text-[11px] text-slate-500">({r.teamShort})</span>
                    </td>
                    <td className="px-2 py-2 text-right font-mono font-extrabold text-[#1264F5]">
                      {r.display}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-slate-700">{r.overs}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}
    </div>
  );
}
