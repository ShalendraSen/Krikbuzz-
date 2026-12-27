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

  const topBatter = stats?.mostRuns[0] ?? null;
  const topBowler = stats?.mostWickets[0] ?? null;
  const topScore = stats?.highestScores[0] ?? null;
  const topSpell = stats?.bestSpells[0] ?? null;

  return (
    <div className="space-y-7 pb-24 sm:pb-10">
      {/* Header & Competition Switcher */}
      <div className="space-y-3 border-b border-[#304052] pb-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A5B0BD]">
              Tournament Records
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-[#F3F0E8]">
              Competition Statistics
            </h2>
          </div>
          <span className="text-[11px] text-[#A5B0BD]">Live updated · Simulated</span>
        </div>

        <div className="flex flex-wrap gap-2">
          {competitions.map((c) => {
            const active = c.id === selectedCompId;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => onSelectComp(c.id)}
                className={`rounded border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[#267653] bg-[#267653] text-[#F3F0E8]'
                    : 'border-[#304052] bg-[#19283A] text-[#A5B0BD] hover:text-[#F3F0E8]'
                }`}
              >
                {c.shortName}
              </button>
            );
          })}
        </div>
      </div>

      {/* Editorial Stat Spotlight Strip */}
      {!loading && (topBatter || topBowler || topScore || topSpell) && (
        <section
          aria-label="Category leaders"
          className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-[#304052] bg-[#304052] lg:grid-cols-4"
        >
          {[
            { label: 'Leading Scorer', value: topBatter ? String(topBatter.runs) : '—', sub: topBatter ? `${topBatter.playerName} (${topBatter.teamShort})` : 'No data' },
            { label: 'Leading Wickets', value: topBowler ? String(topBowler.wickets) : '—', sub: topBowler ? `${topBowler.playerName} (${topBowler.teamShort})` : 'No data' },
            { label: 'Highest Score', value: topScore ? topScore.display : '—', sub: topScore ? `${topScore.playerName} (${topScore.teamShort})` : 'No data' },
            { label: 'Best Figures', value: topSpell ? topSpell.display : '—', sub: topSpell ? `${topSpell.playerName} (${topSpell.teamShort})` : 'No data' },
          ].map((item) => (
            <div key={item.label} className="bg-[#19283A] p-4 tabular-nums">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A5B0BD]">
                {item.label}
              </p>
              <p className="mt-1.5 text-2xl font-bold tracking-tight text-[#F3F0E8]">
                {item.value}
              </p>
              <p className="mt-1 truncate text-xs text-[#91B7A0]">{item.sub}</p>
            </div>
          ))}
        </section>
      )}

      {loading || !stats ? (
        <div className="grid gap-5 md:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-56 animate-pulse rounded-md border border-[#304052] bg-[#19283A]" />
          ))}
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {/* Most Runs */}
          <section className="overflow-hidden rounded-md border border-[#304052] bg-[#19283A]">
            <h3 className="border-b border-[#304052] bg-[#223247]/70 px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#F3F0E8]">
              Most Runs · Top 10
            </h3>
            {stats.mostRuns.length === 0 ? (
              <p className="p-4 text-xs text-[#A5B0BD]">No batting records yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="border-b border-[#304052] text-[11px] uppercase tracking-[0.06em] text-[#A5B0BD]">
                    <tr>
                      <th className="px-3 py-2 font-medium">#</th>
                      <th className="px-2 py-2 font-medium">Player</th>
                      <th className="px-2 py-2 text-right font-medium">Runs</th>
                      <th className="px-3 py-2 text-right font-medium">SR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#304052]">
                    {stats.mostRuns.map((r) => (
                      <tr key={`${r.teamId}-${r.playerName}`}>
                        <td className="px-3 py-2 text-[#A5B0BD]">{r.rank}</td>
                        <td className="px-2 py-2 text-[#F3F0E8]">
                          <span className="font-medium">{r.playerName}</span>{' '}
                          <span className="text-[11px] text-[#A5B0BD]">({r.teamShort})</span>
                        </td>
                        <td className="px-2 py-2 text-right font-bold text-[#91B7A0]">{r.runs}</td>
                        <td className="px-3 py-2 text-right text-[#A5B0BD]">{r.strikeRate}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Most Wickets */}
          <section className="overflow-hidden rounded-md border border-[#304052] bg-[#19283A]">
            <h3 className="border-b border-[#304052] bg-[#223247]/70 px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#F3F0E8]">
              Most Wickets · Top 10
            </h3>
            {stats.mostWickets.length === 0 ? (
              <p className="p-4 text-xs text-[#A5B0BD]">No bowling records yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="border-b border-[#304052] text-[11px] uppercase tracking-[0.06em] text-[#A5B0BD]">
                    <tr>
                      <th className="px-3 py-2 font-medium">#</th>
                      <th className="px-2 py-2 font-medium">Player</th>
                      <th className="px-2 py-2 text-right font-medium">Wkts</th>
                      <th className="px-3 py-2 text-right font-medium">Econ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#304052]">
                    {stats.mostWickets.map((r) => (
                      <tr key={`${r.teamId}-${r.playerName}`}>
                        <td className="px-3 py-2 text-[#A5B0BD]">{r.rank}</td>
                        <td className="px-2 py-2 text-[#F3F0E8]">
                          <span className="font-medium">{r.playerName}</span>{' '}
                          <span className="text-[11px] text-[#A5B0BD]">({r.teamShort})</span>
                        </td>
                        <td className="px-2 py-2 text-right font-bold text-[#91B7A0]">{r.wickets}</td>
                        <td className="px-3 py-2 text-right text-[#A5B0BD]">{r.economy}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Highest Score */}
          <section className="overflow-hidden rounded-md border border-[#304052] bg-[#19283A]">
            <h3 className="border-b border-[#304052] bg-[#223247]/70 px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#F3F0E8]">
              Highest Score · Top 10
            </h3>
            {stats.highestScores.length === 0 ? (
              <p className="p-4 text-xs text-[#A5B0BD]">No individual innings yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="border-b border-[#304052] text-[11px] uppercase tracking-[0.06em] text-[#A5B0BD]">
                    <tr>
                      <th className="px-3 py-2 font-medium">#</th>
                      <th className="px-2 py-2 font-medium">Player</th>
                      <th className="px-2 py-2 text-right font-medium">Score</th>
                      <th className="px-3 py-2 text-right font-medium">Balls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#304052]">
                    {stats.highestScores.map((r, i) => (
                      <tr key={`${r.teamId}-${r.playerName}-${i}`}>
                        <td className="px-3 py-2 text-[#A5B0BD]">{r.rank}</td>
                        <td className="px-2 py-2 text-[#F3F0E8]">
                          <span className="font-medium">{r.playerName}</span>{' '}
                          <span className="text-[11px] text-[#A5B0BD]">({r.teamShort})</span>
                        </td>
                        <td className="px-2 py-2 text-right font-bold text-[#F3F0E8]">{r.display}</td>
                        <td className="px-3 py-2 text-right text-[#A5B0BD]">{r.balls}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Best Bowling Spell */}
          <section className="overflow-hidden rounded-md border border-[#304052] bg-[#19283A]">
            <h3 className="border-b border-[#304052] bg-[#223247]/70 px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#F3F0E8]">
              Best Bowling Spell · Top 10
            </h3>
            {stats.bestSpells.length === 0 ? (
              <p className="p-4 text-xs text-[#A5B0BD]">No bowling spells yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="border-b border-[#304052] text-[11px] uppercase tracking-[0.06em] text-[#A5B0BD]">
                    <tr>
                      <th className="px-3 py-2 font-medium">#</th>
                      <th className="px-2 py-2 font-medium">Player</th>
                      <th className="px-2 py-2 text-right font-medium">Spell</th>
                      <th className="px-3 py-2 text-right font-medium">Overs</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#304052]">
                    {stats.bestSpells.map((r, i) => (
                      <tr key={`${r.teamId}-${r.playerName}-${i}`}>
                        <td className="px-3 py-2 text-[#A5B0BD]">{r.rank}</td>
                        <td className="px-2 py-2 text-[#F3F0E8]">
                          <span className="font-medium">{r.playerName}</span>{' '}
                          <span className="text-[11px] text-[#A5B0BD]">({r.teamShort})</span>
                        </td>
                        <td className="px-2 py-2 text-right font-bold text-[#F3F0E8]">{r.display}</td>
                        <td className="px-3 py-2 text-right text-[#A5B0BD]">{r.overs}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
