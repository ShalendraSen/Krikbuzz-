import React, { useEffect, useState } from 'react';
import { Trophy } from 'lucide-react';
import { apiRequest } from '../api';
import type {
  CompetitionFixturesData,
  CompetitionStatsData,
  CompetitionSummary,
  SeriesScoreSummary,
  StandingsRow,
} from '../types';
import { TeamBadge } from './TeamBadge';

export function SeriesView({
  competitions,
  selectedCompId,
  onSelectComp,
  onOpenMatch,
}: {
  competitions: CompetitionSummary[];
  selectedCompId: string;
  onSelectComp: (id: string) => void;
  onOpenMatch: (matchId: string) => void;
}) {
  const [subTab, setSubTab] = useState<'table' | 'fixtures' | 'stats'>('table');
  const [fixtures, setFixtures] = useState<CompetitionFixturesData | null>(null);
  const [standings, setStandings] = useState<StandingsRow[]>([]);
  const [seriesSummary, setSeriesSummary] = useState<SeriesScoreSummary | null>(null);
  const [winnerName, setWinnerName] = useState<string | null>(null);
  const [stats, setStats] = useState<CompetitionStatsData | null>(null);
  const [loading, setLoading] = useState(true);

  const selected = competitions.find((c) => c.id === selectedCompId);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void (async () => {
      try {
        const [fRes, sRes, stRes] = await Promise.all([
          apiRequest<CompetitionFixturesData>(`/api/competitions/${selectedCompId}/fixtures`),
          apiRequest<{
            standings: StandingsRow[];
            seriesSummary: SeriesScoreSummary | null;
            winnerName: string | null;
          }>(`/api/competitions/${selectedCompId}/standings`),
          apiRequest<CompetitionStatsData>(`/api/competitions/${selectedCompId}/stats`),
        ]);
        if (!active) return;
        setFixtures(fRes);
        setStandings(sRes.standings);
        setSeriesSummary(sRes.seriesSummary);
        setWinnerName(sRes.winnerName);
        setStats(stRes);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedCompId]);

  const isSeries = selected?.kind === 'series' || selectedCompId === 'ind-sl-2026';

  return (
    <div className="space-y-4 pb-24">
      {/* Competition Selector */}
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
          Simulated
        </span>
      </div>

      {/* Winner Banner or Series Scoreline */}
      {winnerName && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-amber-400/40 bg-amber-500/15 px-4 py-3 text-sm font-bold text-amber-100">
          <Trophy className="h-5 w-5 text-amber-300" />
          Champion: {winnerName}
        </div>
      )}

      {isSeries && seriesSummary && (
        <section className="rounded-2xl bg-[#F5F7FB] p-4 text-[#081426] shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">
            3-Match T20I Series · Simulated
          </p>
          <div className="mt-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <TeamBadge shortName="IND" flagCode="in" size="lg" />
              <span className="text-lg font-extrabold">{seriesSummary.teamAWins}</span>
            </div>
            <div className="text-center">
              <p className="text-sm font-extrabold text-[#1264F5]">{seriesSummary.summaryText}</p>
              <p className="text-[11px] text-slate-600">{seriesSummary.played} of 3 played</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-extrabold">{seriesSummary.teamBWins}</span>
              <TeamBadge shortName="SL" flagCode="lk" size="lg" />
            </div>
          </div>
        </section>
      )}

      {/* Sub-tabs */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
        {!isSeries && (
          <button
            type="button"
            onClick={() => setSubTab('table')}
            className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              subTab === 'table' ? 'bg-white text-[#081426]' : 'bg-[#0D1E38] text-slate-200'
            }`}
          >
            Points Table
          </button>
        )}
        <button
          type="button"
          onClick={() => setSubTab('fixtures')}
          className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold ${
            subTab === 'fixtures' || (isSeries && subTab === 'table')
              ? 'bg-white text-[#081426]'
              : 'bg-[#0D1E38] text-slate-200'
          }`}
        >
          Fixtures
        </button>
        <button
          type="button"
          onClick={() => setSubTab('stats')}
          className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold ${
            subTab === 'stats' ? 'bg-white text-[#081426]' : 'bg-[#0D1E38] text-slate-200'
          }`}
        >
          Stats
        </button>
      </div>

      {loading ? (
        <div className="h-60 animate-pulse rounded-2xl bg-[#0D1E38]" />
      ) : (
        <>
          {/* IPL Points Table (Light Surface Card) */}
          {!isSeries && subTab === 'table' && (
            <section className="overflow-hidden rounded-2xl bg-[#F5F7FB] text-[#081426] shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                <h2 className="text-sm font-extrabold">IPL 2027 Points Table</h2>
                <span className="text-[11px] font-medium text-slate-600">Top 4 qualify for Playoffs</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[480px] text-left text-xs">
                  <thead className="bg-[#E9EEF6] text-slate-700">
                    <tr>
                      <th className="px-3 py-2 font-bold">#</th>
                      <th className="px-3 py-2 font-bold">Team</th>
                      <th className="px-2 py-2 text-center font-bold">P</th>
                      <th className="px-2 py-2 text-center font-bold">W</th>
                      <th className="px-2 py-2 text-center font-bold">L</th>
                      <th className="px-2 py-2 text-center font-bold">T</th>
                      <th className="px-2 py-2 text-center font-bold">Pts</th>
                      <th className="px-2 py-2 text-right font-bold">NRR</th>
                      <th className="px-3 py-2 text-right font-bold">Last 5</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {standings.map((row) => (
                      <tr
                        key={row.teamId}
                        className={row.qualified ? 'bg-blue-50/75' : 'bg-[#F5F7FB]'}
                      >
                        <td className="px-3 py-2.5 font-mono font-bold">
                          <span
                            className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] ${
                              row.qualified
                                ? 'bg-[#1264F5] text-white'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {row.rank}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <TeamBadge
                              shortName={row.shortName}
                              primaryColor={row.primaryColor}
                              size="sm"
                            />
                            <span className="font-bold text-[#081426]">{row.shortName}</span>
                          </div>
                        </td>
                        <td className="px-2 py-2.5 text-center font-mono">{row.played}</td>
                        <td className="px-2 py-2.5 text-center font-mono">{row.won}</td>
                        <td className="px-2 py-2.5 text-center font-mono">{row.lost}</td>
                        <td className="px-2 py-2.5 text-center font-mono">{row.tied}</td>
                        <td className="px-2 py-2.5 text-center font-mono font-extrabold text-[#1264F5]">
                          {row.points}
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono font-semibold">
                          {row.nrr >= 0 ? `+${row.nrr.toFixed(3)}` : row.nrr.toFixed(3)}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            {row.last5.map((r, i) => (
                              <span
                                key={i}
                                className={`inline-flex h-4 w-4 items-center justify-center rounded text-[9px] font-bold text-white ${
                                  r === 'W'
                                    ? 'bg-emerald-700'
                                    : r === 'L'
                                    ? 'bg-rose-600'
                                    : 'bg-slate-600'
                                }`}
                              >
                                {r}
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Fixtures */}
          {(subTab === 'fixtures' || (isSeries && subTab === 'table')) && fixtures && (
            <div className="space-y-3">
              {fixtures.live.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-300">Live Now</h3>
                  {fixtures.live.map((f) => (
                    <button
                      key={`live-${f.fixtureNo}`}
                      type="button"
                      onClick={() => f.matchId && onOpenMatch(f.matchId)}
                      className="flex w-full items-center justify-between rounded-xl bg-[#F5F7FB] px-4 py-3 text-left text-[#081426]"
                    >
                      <div className="flex items-center gap-2 text-xs font-bold">
                        <span className="rounded bg-[#19C37D] px-1.5 py-0.5 text-[10px] font-extrabold text-[#081426]">
                          LIVE
                        </span>
                        <span>
                          {f.teamA.shortName} vs {f.teamB.shortName}
                        </span>
                        <span className="font-normal text-slate-600">· {f.venueName}</span>
                      </div>
                      <span className="font-mono text-xs font-bold text-[#1264F5]">Open →</span>
                    </button>
                  ))}
                </div>
              )}

              {fixtures.upcoming.length > 0 && (
                <div className="overflow-hidden rounded-2xl bg-[#F5F7FB] text-[#081426]">
                  <h3 className="border-b border-slate-200 px-4 py-2.5 text-xs font-extrabold uppercase tracking-wide text-slate-700">
                    Upcoming ({fixtures.upcoming.length})
                  </h3>
                  <ul className="divide-y divide-slate-200 text-xs">
                    {fixtures.upcoming.slice(0, 12).map((f) => (
                      <li key={`up-${f.fixtureNo}`} className="flex items-center justify-between px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <span className="w-6 font-mono text-slate-500">#{f.fixtureNo}</span>
                          <TeamBadge shortName={f.teamA.shortName} flagCode={f.teamA.flagCode} primaryColor={f.teamA.primaryColor} size="sm" />
                          <span className="font-bold">{f.teamA.shortName}</span>
                          <span className="text-slate-500">vs</span>
                          <span className="font-bold">{f.teamB.shortName}</span>
                          <TeamBadge shortName={f.teamB.shortName} flagCode={f.teamB.flagCode} primaryColor={f.teamB.primaryColor} size="sm" />
                        </div>
                        <span className="hidden text-[11px] text-slate-600 sm:inline">{f.venueName}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {fixtures.results.length > 0 && (
                <div className="overflow-hidden rounded-2xl bg-[#F5F7FB] text-[#081426]">
                  <h3 className="border-b border-slate-200 px-4 py-2.5 text-xs font-extrabold uppercase tracking-wide text-slate-700">
                    Results ({fixtures.results.length})
                  </h3>
                  <ul className="divide-y divide-slate-200 text-xs">
                    {[...fixtures.results].reverse().map((f) => (
                      <li key={`r-${f.fixtureNo}`} className="px-4 py-2.5">
                        <div className="flex items-center justify-between">
                          <span className="font-bold">
                            #{f.fixtureNo} {f.teamA.shortName} {f.teamA.runs}/{f.teamA.wickets} vs{' '}
                            {f.teamB.shortName} {f.teamB.runs}/{f.teamB.wickets}
                          </span>
                          <span className="text-[11px] text-slate-600">{f.venueName}</span>
                        </div>
                        <p className="mt-0.5 text-[11px] font-semibold text-[#1264F5]">{f.resultText}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Quick Top-5 Stats */}
          {subTab === 'stats' && stats && (
            <div className="grid gap-3 md:grid-cols-2">
              <div className="overflow-hidden rounded-2xl bg-[#F5F7FB] text-[#081426]">
                <h3 className="border-b border-slate-200 px-4 py-2.5 text-xs font-extrabold uppercase">Most Runs</h3>
                <ul className="divide-y divide-slate-200 text-xs">
                  {stats.mostRuns.slice(0, 5).map((r) => (
                    <li key={`${r.teamId}-${r.playerName}`} className="flex items-center justify-between px-4 py-2">
                      <span><strong>{r.rank}.</strong> {r.playerName} <span className="text-slate-500">({r.teamShort})</span></span>
                      <span className="font-mono font-bold text-[#1264F5]">{r.runs}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="overflow-hidden rounded-2xl bg-[#F5F7FB] text-[#081426]">
                <h3 className="border-b border-slate-200 px-4 py-2.5 text-xs font-extrabold uppercase">Most Wickets</h3>
                <ul className="divide-y divide-slate-200 text-xs">
                  {stats.mostWickets.slice(0, 5).map((r) => (
                    <li key={`${r.teamId}-${r.playerName}`} className="flex items-center justify-between px-4 py-2">
                      <span><strong>{r.rank}.</strong> {r.playerName} <span className="text-slate-500">({r.teamShort})</span></span>
                      <span className="font-mono font-bold text-[#1264F5]">{r.wickets}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
