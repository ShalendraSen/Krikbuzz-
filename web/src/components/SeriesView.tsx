import React, { useEffect, useState } from 'react';
import { Award } from 'lucide-react';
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
    <div className="space-y-6 pb-24 sm:pb-10">
      {/* Editorial Header + Competition Switcher */}
      <div className="space-y-3 border-b border-[#304052] pb-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A5B0BD]">
              Competitions &amp; Standings
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-[#F3F0E8]">
              {selected?.name ?? 'Series'}
            </h2>
          </div>
          <span className="text-[11px] text-[#A5B0BD]">Simulated season</span>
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

      {/* Champion Banner */}
      {winnerName && (
        <div className="flex items-center gap-2.5 rounded-md border border-[#E5B95C]/40 border-l-[3px] border-l-[#E5B95C] bg-[#19283A] px-4 py-3 text-sm font-semibold text-[#F3F0E8]">
          <Award className="h-4 w-4 text-[#E5B95C]" />
          Champion: {winnerName}
        </div>
      )}

      {/* Bilateral Series Scoreline */}
      {isSeries && seriesSummary && (
        <section className="rounded-md border border-[#304052] bg-[#19283A] p-4 sm:p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#A5B0BD]">
            3-Match T20I Series
          </p>
          <div className="mt-3 flex items-center justify-between gap-4 tabular-nums">
            <div className="flex items-center gap-3">
              <TeamBadge shortName="IND" flagCode="in" size="lg" />
              <span className="text-2xl font-bold text-[#F3F0E8]">{seriesSummary.teamAWins}</span>
            </div>
            <div className="text-center">
              <p className="text-sm font-semibold text-[#91B7A0]">{seriesSummary.summaryText}</p>
              <p className="mt-0.5 text-xs text-[#A5B0BD]">{seriesSummary.played} of 3 completed</p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-2xl font-bold text-[#F3F0E8]">{seriesSummary.teamBWins}</span>
              <TeamBadge shortName="SL" flagCode="lk" size="lg" />
            </div>
          </div>
        </section>
      )}

      {/* Underline Sub-tabs */}
      <div className="no-scrollbar flex gap-1 overflow-x-auto border-b border-[#304052]">
        {!isSeries && (
          <button
            type="button"
            onClick={() => setSubTab('table')}
            className={`shrink-0 border-b-2 px-3 py-2 text-xs font-medium ${
              subTab === 'table'
                ? 'border-[#267653] text-[#F3F0E8]'
                : 'border-transparent text-[#A5B0BD] hover:text-[#F3F0E8]'
            }`}
          >
            Points Table
          </button>
        )}
        <button
          type="button"
          onClick={() => setSubTab('fixtures')}
          className={`shrink-0 border-b-2 px-3 py-2 text-xs font-medium ${
            subTab === 'fixtures' || (isSeries && subTab === 'table')
              ? 'border-[#267653] text-[#F3F0E8]'
              : 'border-transparent text-[#A5B0BD] hover:text-[#F3F0E8]'
          }`}
        >
          Fixtures &amp; Results
        </button>
        <button
          type="button"
          onClick={() => setSubTab('stats')}
          className={`shrink-0 border-b-2 px-3 py-2 text-xs font-medium ${
            subTab === 'stats'
              ? 'border-[#267653] text-[#F3F0E8]'
              : 'border-transparent text-[#A5B0BD] hover:text-[#F3F0E8]'
          }`}
        >
          Leaders
        </button>
      </div>

      {loading ? (
        <div className="h-64 animate-pulse rounded-md border border-[#304052] bg-[#19283A]" />
      ) : (
        <>
          {/* Compact Editorial Points Table */}
          {!isSeries && subTab === 'table' && (
            <section className="overflow-hidden rounded-md border border-[#304052] bg-[#19283A]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#304052] px-4 py-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#F3F0E8]">
                  Standings
                </h3>
                <span className="text-[11px] text-[#91B7A0]">Top 4 qualify for Playoffs</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-xs tabular-nums">
                  <thead className="border-b border-[#304052] bg-[#223247]/70 text-[11px] uppercase tracking-[0.06em] text-[#A5B0BD]">
                    <tr>
                      <th className="px-3 py-2 font-medium">Pos</th>
                      <th className="px-3 py-2 font-medium">Team</th>
                      <th className="px-2 py-2 text-center font-medium">P</th>
                      <th className="px-2 py-2 text-center font-medium">W</th>
                      <th className="px-2 py-2 text-center font-medium">L</th>
                      <th className="px-2 py-2 text-center font-medium">T</th>
                      <th className="px-2 py-2 text-center font-medium">Pts</th>
                      <th className="px-2 py-2 text-right font-medium">NRR</th>
                      <th className="px-3 py-2 text-right font-medium">Form</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#304052]">
                    {standings.map((row) => (
                      <tr
                        key={row.teamId}
                        className={`${
                          row.qualified ? 'border-l-2 border-l-[#267653] bg-[#223247]/35' : ''
                        }`}
                      >
                        <td className="px-3 py-2.5 font-semibold text-[#A5B0BD]">{row.rank}</td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <TeamBadge
                              shortName={row.shortName}
                              primaryColor={row.primaryColor}
                              size="sm"
                            />
                            <span className="font-semibold text-[#F3F0E8]">{row.shortName}</span>
                          </div>
                        </td>
                        <td className="px-2 py-2.5 text-center text-[#A5B0BD]">{row.played}</td>
                        <td className="px-2 py-2.5 text-center text-[#F3F0E8]">{row.won}</td>
                        <td className="px-2 py-2.5 text-center text-[#A5B0BD]">{row.lost}</td>
                        <td className="px-2 py-2.5 text-center text-[#A5B0BD]">{row.tied}</td>
                        <td className="px-2 py-2.5 text-center font-bold text-[#F3F0E8]">
                          {row.points}
                        </td>
                        <td
                          className={`px-2 py-2.5 text-right font-medium ${
                            row.nrr >= 0 ? 'text-[#91B7A0]' : 'text-[#D66B6B]'
                          }`}
                        >
                          {row.nrr >= 0 ? `+${row.nrr.toFixed(3)}` : row.nrr.toFixed(3)}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            {row.last5.map((r, i) => (
                              <span
                                key={i}
                                className={`inline-flex h-4 w-4 items-center justify-center rounded-[2px] text-[9px] font-bold ${
                                  r === 'W'
                                    ? 'bg-[#267653] text-[#F3F0E8]'
                                    : r === 'L'
                                    ? 'bg-[#D66B6B] text-[#101C2C]'
                                    : 'bg-[#304052] text-[#F3F0E8]'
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

          {/* Fixtures & Results */}
          {(subTab === 'fixtures' || (isSeries && subTab === 'table')) && fixtures && (
            <div className="space-y-6">
              {fixtures.live.length > 0 && (
                <div>
                  <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#E5B95C]">
                    Live Now
                  </h3>
                  <div className="divide-y divide-[#304052] rounded-md border border-[#304052] bg-[#19283A]">
                    {fixtures.live.map((f) => (
                      <button
                        key={`live-${f.fixtureNo}`}
                        type="button"
                        onClick={() => f.matchId && onOpenMatch(f.matchId)}
                        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#223247]"
                      >
                        <div className="flex min-w-0 items-center gap-2.5 text-xs">
                          <span className="h-2 w-2 shrink-0 rounded-full bg-[#E5B95C]" />
                          <span className="font-semibold text-[#F3F0E8]">
                            {f.teamA.shortName} vs {f.teamB.shortName}
                          </span>
                          <span className="truncate text-[#A5B0BD]">{f.venueName}</span>
                        </div>
                        <span className="shrink-0 text-xs font-medium text-[#91B7A0]">Open →</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {fixtures.upcoming.length > 0 && (
                <div>
                  <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#A5B0BD]">
                    Upcoming ({fixtures.upcoming.length})
                  </h3>
                  <ul className="divide-y divide-[#304052] border-y border-[#304052]">
                    {fixtures.upcoming.slice(0, 12).map((f) => (
                      <li
                        key={`up-${f.fixtureNo}`}
                        className="flex items-center justify-between gap-2 py-2.5 text-xs"
                      >
                        <div className="flex items-center gap-2.5 tabular-nums">
                          <span className="w-7 text-[#A5B0BD]">#{f.fixtureNo}</span>
                          <TeamBadge
                            shortName={f.teamA.shortName}
                            flagCode={f.teamA.flagCode}
                            primaryColor={f.teamA.primaryColor}
                            size="sm"
                          />
                          <span className="font-semibold text-[#F3F0E8]">{f.teamA.shortName}</span>
                          <span className="text-[#A5B0BD]">vs</span>
                          <span className="font-semibold text-[#F3F0E8]">{f.teamB.shortName}</span>
                          <TeamBadge
                            shortName={f.teamB.shortName}
                            flagCode={f.teamB.flagCode}
                            primaryColor={f.teamB.primaryColor}
                            size="sm"
                          />
                        </div>
                        <span className="hidden truncate text-[11px] text-[#A5B0BD] sm:inline">
                          {f.venueName}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {fixtures.results.length > 0 && (
                <div>
                  <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#A5B0BD]">
                    Results ({fixtures.results.length})
                  </h3>
                  <ul className="divide-y divide-[#304052] border-y border-[#304052]">
                    {[...fixtures.results].reverse().map((f) => (
                      <li key={`r-${f.fixtureNo}`} className="py-3 text-xs tabular-nums">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-[#F3F0E8]">
                            #{f.fixtureNo} {f.teamA.shortName} {f.teamA.runs}/{f.teamA.wickets} vs{' '}
                            {f.teamB.shortName} {f.teamB.runs}/{f.teamB.wickets}
                          </span>
                          <span className="text-[11px] text-[#A5B0BD]">{f.venueName}</span>
                        </div>
                        <p className="mt-1 text-[#91B7A0]">{f.resultText}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Leaders Digest */}
          {subTab === 'stats' && stats && (
            <div className="grid gap-6 md:grid-cols-2">
              <section>
                <h3 className="mb-2 border-b border-[#304052] pb-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#F3F0E8]">
                  Most Runs
                </h3>
                <ul className="divide-y divide-[#304052] text-xs tabular-nums">
                  {stats.mostRuns.slice(0, 5).map((r) => (
                    <li
                      key={`${r.teamId}-${r.playerName}`}
                      className="flex items-center justify-between py-2.5"
                    >
                      <span className="text-[#F3F0E8]">
                        <span className="mr-2 text-[#A5B0BD]">{r.rank}.</span>
                        <strong>{r.playerName}</strong>{' '}
                        <span className="text-[#A5B0BD]">({r.teamShort})</span>
                      </span>
                      <span className="font-bold text-[#91B7A0]">{r.runs}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <section>
                <h3 className="mb-2 border-b border-[#304052] pb-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#F3F0E8]">
                  Most Wickets
                </h3>
                <ul className="divide-y divide-[#304052] text-xs tabular-nums">
                  {stats.mostWickets.slice(0, 5).map((r) => (
                    <li
                      key={`${r.teamId}-${r.playerName}`}
                      className="flex items-center justify-between py-2.5"
                    >
                      <span className="text-[#F3F0E8]">
                        <span className="mr-2 text-[#A5B0BD]">{r.rank}.</span>
                        <strong>{r.playerName}</strong>{' '}
                        <span className="text-[#A5B0BD]">({r.teamShort})</span>
                      </span>
                      <span className="font-bold text-[#91B7A0]">{r.wickets}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
