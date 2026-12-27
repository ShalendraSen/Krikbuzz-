import React from 'react';
import { ArrowUpRight, ChevronRight, MapPin } from 'lucide-react';
import type { CompetitionFixturesData, CompetitionSummary, FixtureItem, MatchSummary } from '../types';
import { TeamBadge } from './TeamBadge';

function formatStage(stage?: string): string {
  if (!stage || stage === 'league' || stage === 't20i') return '';
  return stage.replace(/_/g, ' ').toUpperCase();
}

function MatchScoreLine({
  short,
  flagCode,
  color,
  score,
  overs,
  dimmed,
  winner,
}: {
  short: string;
  flagCode?: string | null;
  color?: string | null;
  score: string;
  overs?: string | null;
  dimmed?: boolean;
  winner?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <TeamBadge shortName={short} flagCode={flagCode} primaryColor={color} size="sm" />
        <span
          className={`truncate text-sm ${
            dimmed
              ? 'font-normal text-[#A5B0BD]'
              : winner
              ? 'font-semibold text-[#F3F0E8]'
              : 'font-medium text-[#F3F0E8]/90'
          }`}
        >
          {short}
        </span>
      </div>
      <div className="shrink-0 text-right tabular-nums">
        <span
          className={`text-sm ${
            dimmed
              ? 'font-normal text-[#A5B0BD]'
              : winner
              ? 'font-bold text-[#F3F0E8]'
              : 'font-semibold text-[#F3F0E8]/85'
          }`}
        >
          {score}
        </span>
        {overs && <span className="ml-1.5 text-[11px] text-[#A5B0BD]">({overs})</span>}
      </div>
    </div>
  );
}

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
  const featured = matches[0] ?? null;
  const secondaryLive = matches.slice(1);

  const upcoming: Array<FixtureItem & { competitionName: string }> = [
    ...(iplFixtures?.upcoming.slice(0, 4).map((f) => ({ ...f, competitionName: 'IPL 2027' })) ?? []),
    ...(seriesFixtures?.upcoming.slice(0, 2).map((f) => ({ ...f, competitionName: 'IND vs SL' })) ?? []),
  ];

  const results: Array<FixtureItem & { competitionName: string }> = [
    ...(seriesFixtures?.results.slice(-2).reverse().map((f) => ({ ...f, competitionName: 'IND vs SL' })) ?? []),
    ...(iplFixtures?.results.slice(-4).reverse().map((f) => ({ ...f, competitionName: 'IPL 2027' })) ?? []),
  ];

  return (
    <div className="space-y-8 pb-24 sm:pb-10">
      {/* Live Matches — Editorial Lead + Secondary Grid */}
      <section aria-label="Live matches">
        <div className="section-rule mb-3">
          <div className="flex items-center gap-2">
            <span className="inline-block h-2 w-2 rounded-full bg-[#E5B95C]" aria-hidden="true" />
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#F3F0E8]">
              Live Match Centre
            </h2>
          </div>
          <span className="shrink-0 text-[11px] text-[#A5B0BD]">Simulated feed</span>
        </div>

        {loading && matches.length === 0 ? (
          <div className="space-y-3">
            <div className="h-44 animate-pulse rounded-md border border-[#304052] bg-[#19283A]" />
            <div className="grid gap-3 md:grid-cols-2">
              <div className="h-28 animate-pulse rounded-md border border-[#304052] bg-[#19283A]" />
              <div className="h-28 animate-pulse rounded-md border border-[#304052] bg-[#19283A]" />
            </div>
          </div>
        ) : matches.length === 0 ? (
          <div className="rounded-md border border-[#304052] bg-[#19283A] px-5 py-8 text-center">
            <p className="text-sm font-medium text-[#F3F0E8]">No live fixtures right now</p>
            <p className="mt-1 text-xs text-[#A5B0BD]">Check upcoming schedules or recent results below.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Featured Match Lead */}
            {featured && (() => {
              const isCompleted = featured.status === 'completed';
              const stage = formatStage(featured.stage);
              const inn1 = featured.innings1Score;
              const inn2 = featured.innings2Score;
              const inn2Started =
                featured.innings === 2 || (inn2 && (inn2.runs > 0 || inn2.overs !== '0.0'));
              const wp = featured.winProbability;
              const shortA = featured.teamAShort ?? featured.teamA.slice(0, 3);
              const shortB = featured.teamBShort ?? featured.teamB.slice(0, 3);

              return (
                <button
                  type="button"
                  onClick={() => onOpenMatch(featured.id)}
                  className="group block w-full rounded-md border border-[#304052] border-l-[3px] border-l-[#E5B95C] bg-[#19283A] p-4 text-left transition-colors hover:bg-[#223247] sm:p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.1em]">
                      <span className="font-semibold text-[#A5B0BD]">
                        {featured.competitionName ?? 'IPL 2027'}
                        {stage ? ` · ${stage}` : ''}
                      </span>
                      <span className="text-[#304052]">|</span>
                      {isCompleted ? (
                        <span className="font-semibold text-[#91B7A0]">Final</span>
                      ) : (
                        <span className="font-semibold text-[#E5B95C]">Live</span>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#91B7A0] group-hover:text-[#F3F0E8]">
                      {isCompleted ? 'Full summary' : 'Open match centre'}
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </span>
                  </div>

                  <div className="mt-4 grid gap-4 md:grid-cols-[1fr_auto_1fr] md:items-center">
                    <div className="flex items-center gap-3">
                      <TeamBadge
                        shortName={shortA}
                        flagCode={featured.teamAFlag}
                        primaryColor={featured.teamAColor}
                        size="lg"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#F3F0E8]">
                          {featured.teamA}
                        </p>
                        <p className="mt-0.5 tabular-nums">
                          <span className="text-[26px] font-bold leading-none tracking-tight text-[#F3F0E8] sm:text-[32px]">
                            {inn1 ? `${inn1.runs}/${inn1.wickets}` : `${featured.runs}/${featured.wickets}`}
                          </span>
                          <span className="ml-2 text-xs text-[#A5B0BD]">
                            {inn1 ? `${inn1.overs} ov` : `${featured.overs} ov`}
                          </span>
                        </p>
                      </div>
                    </div>

                    <span className="hidden text-[11px] font-semibold uppercase tracking-[0.2em] text-[#A5B0BD] md:inline">
                      vs
                    </span>

                    <div className="flex items-center gap-3 md:flex-row-reverse md:text-right">
                      <TeamBadge
                        shortName={shortB}
                        flagCode={featured.teamBFlag}
                        primaryColor={featured.teamBColor}
                        size="lg"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#F3F0E8]">
                          {featured.teamB}
                        </p>
                        <p className="mt-0.5 tabular-nums">
                          {inn2Started && inn2 ? (
                            <>
                              <span className="text-[26px] font-bold leading-none tracking-tight text-[#F3F0E8] sm:text-[32px]">
                                {inn2.runs}/{inn2.wickets}
                              </span>
                              <span className="ml-2 text-xs text-[#A5B0BD]">{inn2.overs} ov</span>
                            </>
                          ) : (
                            <span className="text-sm text-[#A5B0BD]">Yet to bat</span>
                          )}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Win probability slim bar + venue/status line */}
                  <div className="mt-4 space-y-2.5 border-t border-[#304052] pt-3">
                    {wp && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] tabular-nums">
                          <span className="inline-flex items-center gap-1.5 text-[#A5B0BD]">
                            <span className="h-2 w-2 rounded-[1px] bg-[#267653]" aria-hidden="true" />
                            <span>
                              {shortA}{' '}
                              <strong className="font-semibold text-[#F3F0E8]">
                                {wp.teamA.toFixed(1)}%
                              </strong>
                            </span>
                            {wp.deltaA !== 0 && (
                              <span
                                className={`text-[10px] ${
                                  wp.deltaA > 0 ? 'text-[#91B7A0]' : 'text-[#D66B6B]'
                                }`}
                              >
                                {wp.deltaA > 0 ? `+${wp.deltaA.toFixed(1)}` : wp.deltaA.toFixed(1)}
                              </span>
                            )}
                          </span>
                          <span className="text-[10px] uppercase tracking-[0.12em] text-[#A5B0BD]">
                            Win probability
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-[#A5B0BD]">
                            <span>
                              <strong className="font-semibold text-[#F3F0E8]">
                                {wp.teamB.toFixed(1)}%
                              </strong>{' '}
                              {shortB}
                            </span>
                            <span className="h-2 w-2 rounded-[1px] bg-[#739BCB]" aria-hidden="true" />
                          </span>
                        </div>
                        <div
                          className="relative flex h-1.5 w-full overflow-hidden rounded-[2px] bg-[#223247]"
                          role="img"
                          aria-label={`${shortA} win probability ${wp.teamA.toFixed(1)} percent, ${shortB} ${wp.teamB.toFixed(1)} percent`}
                        >
                          <div className="bg-[#267653]" style={{ width: `${wp.teamA}%` }} />
                          <div className="bg-[#739BCB]" style={{ width: `${wp.teamB}%` }} />
                          <span
                            className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-[#101C2C]/80"
                            aria-hidden="true"
                          />
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="inline-flex min-w-0 items-center gap-1.5 text-[#A5B0BD]">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{featured.venue ?? 'Cricket Ground'}</span>
                      </span>
                      <span className="font-medium tabular-nums text-[#91B7A0]">
                        {featured.resultText
                          ? featured.resultText
                          : featured.target !== null
                          ? `Target ${featured.target} · CRR ${featured.runRate}`
                          : `Run rate ${featured.runRate}`}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })()}

            {/* Secondary live matches — tighter ticker-style split row */}
            {secondaryLive.length > 0 && (
              <div className="grid gap-px overflow-hidden rounded-md border border-[#304052] bg-[#304052] md:grid-cols-2">
                {secondaryLive.map((m) => {
                  const isCompleted = m.status === 'completed';
                  const stage = formatStage(m.stage);
                  const inn1 = m.innings1Score;
                  const inn2 = m.innings2Score;
                  const inn2Started =
                    m.innings === 2 || (inn2 && (inn2.runs > 0 || inn2.overs !== '0.0'));

                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onOpenMatch(m.id)}
                      className="group flex flex-col justify-between bg-[#19283A] px-4 py-3 text-left transition-colors hover:bg-[#223247]"
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] uppercase tracking-[0.1em]">
                        <span className="truncate font-medium text-[#A5B0BD]">
                          {m.competitionName ?? 'Match'}
                          {stage ? ` · ${stage}` : ''}
                        </span>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1.5 font-semibold ${
                            isCompleted ? 'text-[#91B7A0]' : 'text-[#E5B95C]'
                          }`}
                        >
                          {!isCompleted && (
                            <span className="h-1.5 w-1.5 rounded-full bg-[#E5B95C]" aria-hidden="true" />
                          )}
                          {isCompleted ? 'Result' : 'Live'}
                        </span>
                      </div>

                      <div className="mt-2.5 space-y-1.5">
                        <MatchScoreLine
                          short={m.teamAShort ?? m.teamA.slice(0, 3)}
                          flagCode={m.teamAFlag}
                          color={m.teamAColor}
                          score={inn1 ? `${inn1.runs}/${inn1.wickets}` : `${m.runs}/${m.wickets}`}
                          overs={inn1 ? inn1.overs : m.overs}
                          winner
                        />
                        <MatchScoreLine
                          short={m.teamBShort ?? m.teamB.slice(0, 3)}
                          flagCode={m.teamBFlag}
                          color={m.teamBColor}
                          score={inn2Started && inn2 ? `${inn2.runs}/${inn2.wickets}` : 'Yet to bat'}
                          overs={inn2Started && inn2 ? inn2.overs : null}
                          dimmed={!inn2Started}
                          winner={Boolean(inn2Started)}
                        />
                      </div>

                      <div className="mt-2.5 flex items-center justify-between border-t border-[#304052]/80 pt-2 text-[11px]">
                        <span className="truncate text-[#A5B0BD]">{m.venue ?? 'Stadium'}</span>
                        <span className="ml-2 inline-flex shrink-0 items-center gap-0.5 font-medium text-[#91B7A0] group-hover:text-[#F3F0E8]">
                          {isCompleted ? 'Summary' : 'Follow'}
                          <ChevronRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Featured Competitions — Editorial Ledger (no heavy nested cards) */}
      {competitions.length > 0 && (
        <section aria-label="Competitions">
          <div className="section-rule mb-2">
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#F3F0E8]">
              Active Competitions
            </h2>
          </div>
          <div className="divide-y divide-[#304052] border-y border-[#304052]">
            {competitions.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onOpenSeries(c.id)}
                className="group flex w-full items-center justify-between gap-4 py-3.5 text-left transition-colors hover:bg-[#19283A]/70 sm:px-2"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#F3F0E8]">{c.name}</p>
                  <p className="mt-0.5 text-xs text-[#A5B0BD]">
                    {c.seriesSummary
                      ? c.seriesSummary.summaryText
                      : `${c.completedCount} completed · ${c.totalMatchesLabel}`}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2 text-xs font-medium text-[#91B7A0] group-hover:text-[#F3F0E8]">
                  <span className="hidden sm:inline">View standings</span>
                  <ChevronRight className="h-4 w-4" />
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Two-column Editorial Split: Recent Results + Upcoming Fixtures */}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
        {results.length > 0 && (
          <section aria-label="Recent results">
            <div className="section-rule mb-3">
              <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#F3F0E8]">
                Recent Results
              </h2>
            </div>
            <div className="divide-y divide-[#304052] rounded-md border border-[#304052] bg-[#19283A]">
              {results.map((f) => {
                const aWon = Boolean(f.winnerTeamId && f.winnerTeamId === f.teamA.id);
                const bWon = Boolean(f.winnerTeamId && f.winnerTeamId === f.teamB.id);
                return (
                  <div key={`res-${f.competitionName}-${f.fixtureNo}`} className="p-3.5">
                    <div className="flex items-center justify-between gap-2 text-[10px] uppercase tracking-[0.08em] text-[#A5B0BD]">
                      <span className="font-medium">
                        {f.competitionName} · Match {f.fixtureNo}
                      </span>
                      <span className="truncate normal-case tracking-normal">{f.venueName}</span>
                    </div>
                    <div className="mt-2 space-y-1.5">
                      <MatchScoreLine
                        short={f.teamA.shortName}
                        flagCode={f.teamA.flagCode}
                        color={f.teamA.primaryColor}
                        score={`${f.teamA.runs}/${f.teamA.wickets}`}
                        overs={f.teamA.overs}
                        winner={aWon}
                      />
                      <MatchScoreLine
                        short={f.teamB.shortName}
                        flagCode={f.teamB.flagCode}
                        color={f.teamB.primaryColor}
                        score={`${f.teamB.runs}/${f.teamB.wickets}`}
                        overs={f.teamB.overs}
                        winner={bWon}
                      />
                    </div>
                    <p className="mt-2 text-xs font-medium text-[#91B7A0]">{f.resultText}</p>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {upcoming.length > 0 && (
          <section aria-label="Upcoming matches">
            <div className="section-rule mb-3">
              <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#F3F0E8]">
                Upcoming Schedule
              </h2>
            </div>
            <ul className="divide-y divide-[#304052] border-y border-[#304052]">
              {upcoming.map((f) => (
                <li
                  key={`${f.competitionName}-${f.fixtureNo}`}
                  className="flex flex-col gap-1.5 py-3"
                >
                  <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.08em] text-[#A5B0BD]">
                    <span className="font-medium">
                      {f.competitionName} · Match {f.fixtureNo}
                    </span>
                    <span className="text-[#739BCB]">Upcoming</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <TeamBadge
                        shortName={f.teamA.shortName}
                        flagCode={f.teamA.flagCode}
                        primaryColor={f.teamA.primaryColor}
                        size="sm"
                      />
                      <span className="text-sm font-semibold text-[#F3F0E8]">
                        {f.teamA.shortName}
                      </span>
                    </div>
                    <span className="text-[11px] text-[#A5B0BD]">vs</span>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[#F3F0E8]">
                        {f.teamB.shortName}
                      </span>
                      <TeamBadge
                        shortName={f.teamB.shortName}
                        flagCode={f.teamB.flagCode}
                        primaryColor={f.teamB.primaryColor}
                        size="sm"
                      />
                    </div>
                  </div>
                  <p className="truncate text-[11px] text-[#A5B0BD]">{f.venueName}</p>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
