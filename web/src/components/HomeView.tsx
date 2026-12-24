import React from 'react';
import { ChevronRight, MapPin, Radio } from 'lucide-react';
import type { CompetitionFixturesData, CompetitionSummary, FixtureItem, MatchSummary } from '../types';
import { TeamBadge } from './TeamBadge';

export function HomeView({
  matches,
  competitions,
  iplFixtures,
  seriesFixtures,
  loading,
  onOpenMatch,
  onOpenSeries,
}: {
  matches: MatchSummary[];
  competitions: CompetitionSummary[];
  iplFixtures: CompetitionFixturesData | null;
  seriesFixtures: CompetitionFixturesData | null;
  loading: boolean;
  onOpenMatch: (matchId: string) => void;
  onOpenSeries: (compId: string) => void;
}) {
  const upcoming: Array<FixtureItem & { competitionName: string }> = [
    ...(iplFixtures?.upcoming.slice(0, 4).map((f) => ({ ...f, competitionName: 'IPL 2027' })) ?? []),
    ...(seriesFixtures?.upcoming.slice(0, 2).map((f) => ({ ...f, competitionName: 'IND vs SL' })) ?? []),
  ];

  const results: Array<FixtureItem & { competitionName: string }> = [
    ...(seriesFixtures?.results.slice(-2).reverse().map((f) => ({ ...f, competitionName: 'IND vs SL' })) ?? []),
    ...(iplFixtures?.results.slice(-4).reverse().map((f) => ({ ...f, competitionName: 'IPL 2027' })) ?? []),
  ];

  return (
    <div className="space-y-5 pb-24">
      {/* Live Matches */}
      <section aria-label="Live matches">
        <div className="mb-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-2.5 w-2.5 rounded-full bg-[#19C37D]" />
            <h2 className="text-base font-bold tracking-tight text-white">Live Matches</h2>
          </div>
          <span className="rounded-full bg-[#122748] px-2.5 py-0.5 text-[11px] font-medium text-slate-200">
            Simulated
          </span>
        </div>

        {loading && matches.length === 0 ? (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-36 animate-pulse rounded-2xl bg-[#0D1E38]" />
            ))}
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {matches.map((m) => {
              const isCompleted = m.status === 'completed';
              const stageLabel =
                m.stage && m.stage !== 'league' && m.stage !== 't20i'
                  ? ` · ${m.stage.replace('_', ' ').toUpperCase()}`
                  : '';
              const inn1 = m.innings1Score;
              const inn2 = m.innings2Score;
              const inn2Started = m.innings === 2 || (inn2 && (inn2.runs > 0 || inn2.overs !== '0.0'));

              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onOpenMatch(m.id)}
                  className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-[#F5F7FB] p-4 text-left text-[#081426] shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div>
                    {/* Top row */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                        {m.competitionName ?? 'IPL 2027'}
                        {stageLabel} · Simulated
                      </span>
                      {isCompleted ? (
                        <span className="shrink-0 rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                          Result
                        </span>
                      ) : (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#19C37D] px-2 py-0.5 text-[10px] font-bold uppercase text-[#081426]">
                          <Radio className="h-3 w-3" /> Live
                        </span>
                      )}
                    </div>

                    {/* Teams & VS */}
                    <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                      <div className="flex flex-col items-start gap-1">
                        <div className="flex items-center gap-2">
                          <TeamBadge
                            shortName={m.teamAShort ?? m.teamA.slice(0, 3)}
                            flagCode={m.teamAFlag}
                            primaryColor={m.teamAColor}
                            size="md"
                          />
                          <span className="text-sm font-bold text-[#081426]">
                            {m.teamAShort ?? m.teamA}
                          </span>
                        </div>
                        <p className="font-mono text-sm font-extrabold text-[#081426]">
                          {inn1 ? `${inn1.runs}/${inn1.wickets}` : `${m.runs}/${m.wickets}`}{' '}
                          <span className="text-[11px] font-normal text-slate-600">
                            ({inn1 ? inn1.overs : m.overs})
                          </span>
                        </p>
                      </div>

                      <span className="rounded-md bg-[#E9EEF6] px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                        VS
                      </span>

                      <div className="flex flex-col items-end gap-1 text-right">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-[#081426]">
                            {m.teamBShort ?? m.teamB}
                          </span>
                          <TeamBadge
                            shortName={m.teamBShort ?? m.teamB.slice(0, 3)}
                            flagCode={m.teamBFlag}
                            primaryColor={m.teamBColor}
                            size="md"
                          />
                        </div>
                        <p className="font-mono text-sm font-extrabold text-[#081426]">
                          {inn2Started && inn2 ? (
                            <>
                              {inn2.runs}/{inn2.wickets}{' '}
                              <span className="text-[11px] font-normal text-slate-600">
                                ({inn2.overs})
                              </span>
                            </>
                          ) : (
                            <span className="text-xs font-medium text-slate-500">Yet to bat</span>
                          )}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Footer */}
                  <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-2.5 text-[11px]">
                    <span className="inline-flex min-w-0 items-center gap-1 truncate text-slate-600">
                      <MapPin className="h-3 w-3 shrink-0" />
                      <span className="truncate">{m.venue ?? 'Stadium'}</span>
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-[#1264F5]">
                      {isCompleted ? 'Summary' : 'Watch Live'}
                      <ChevronRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Series quick banners */}
      {competitions.length > 0 && (
        <section className="grid gap-2.5 sm:grid-cols-2">
          {competitions.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onOpenSeries(c.id)}
              className="flex items-center justify-between rounded-xl border border-[#244270] bg-[#0D1E38] px-4 py-3 text-left transition hover:bg-[#122748]"
            >
              <div>
                <p className="text-xs font-bold text-white">{c.name}</p>
                <p className="mt-0.5 text-[11px] text-slate-300">
                  {c.seriesSummary
                    ? c.seriesSummary.summaryText
                    : `${c.completedCount} completed · ${c.totalMatchesLabel}`}
                </p>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
            </button>
          ))}
        </section>
      )}

      {/* Upcoming */}
      {upcoming.length > 0 && (
        <section aria-label="Upcoming matches">
          <h2 className="mb-2.5 text-base font-bold tracking-tight text-white">Upcoming</h2>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {upcoming.map((f) => (
              <div
                key={`${f.competitionName}-${f.fixtureNo}`}
                className="rounded-xl border border-[#244270] bg-[#0D1E38] p-3.5"
              >
                <div className="flex items-center justify-between text-[11px] text-slate-300">
                  <span className="font-semibold">{f.competitionName} · Match {f.fixtureNo}</span>
                  <span>Simulated</span>
                </div>
                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <TeamBadge shortName={f.teamA.shortName} flagCode={f.teamA.flagCode} primaryColor={f.teamA.primaryColor} size="sm" />
                    <span className="text-sm font-bold text-white">{f.teamA.shortName}</span>
                  </div>
                  <span className="text-[10px] font-bold text-slate-400">VS</span>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-white">{f.teamB.shortName}</span>
                    <TeamBadge shortName={f.teamB.shortName} flagCode={f.teamB.flagCode} primaryColor={f.teamB.primaryColor} size="sm" />
                  </div>
                </div>
                <p className="mt-2 truncate text-[11px] text-slate-300">{f.venueName}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recent Results */}
      {results.length > 0 && (
        <section aria-label="Recent results">
          <h2 className="mb-2.5 text-base font-bold tracking-tight text-white">Recent Results</h2>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {results.map((f) => (
              <div
                key={`res-${f.competitionName}-${f.fixtureNo}`}
                className="rounded-xl border border-slate-200 bg-[#F5F7FB] p-3.5 text-[#081426]"
              >
                <div className="flex items-center justify-between text-[11px] text-slate-600">
                  <span className="font-semibold">{f.competitionName} · #{f.fixtureNo}</span>
                  <span>Completed</span>
                </div>
                <div className="mt-2 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <TeamBadge shortName={f.teamA.shortName} flagCode={f.teamA.flagCode} primaryColor={f.teamA.primaryColor} size="sm" />
                      <span className="font-bold">{f.teamA.shortName}</span>
                    </div>
                    <span className="font-mono font-bold">
                      {f.teamA.runs}/{f.teamA.wickets} ({f.teamA.overs})
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <TeamBadge shortName={f.teamB.shortName} flagCode={f.teamB.flagCode} primaryColor={f.teamB.primaryColor} size="sm" />
                      <span className="font-bold">{f.teamB.shortName}</span>
                    </div>
                    <span className="font-mono font-bold">
                      {f.teamB.runs}/{f.teamB.wickets} ({f.teamB.overs})
                    </span>
                  </div>
                </div>
                <p className="mt-2 border-t border-slate-200 pt-1.5 text-[11px] font-semibold text-[#1264F5]">
                  {f.resultText}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
