import React from 'react';
import type { BallMessage, InningsState, SummaryMessage, WinProbPoint } from '../types';
import { WinProbChart } from './WinProbChart';

const REACTIONS = ['🔥', '6️⃣', '💥', '👏'] as const;

function squareChipStyle(ball: BallMessage): string {
  if (ball.wicket.isWicket) return 'bg-red-600 text-white font-bold';
  if (ball.extras.type) return 'bg-amber-600/25 text-amber-200 border border-amber-500/40 font-semibold';
  if (ball.runs === 6) return 'bg-purple-600 text-white font-bold';
  if (ball.runs === 4) return 'bg-emerald-600 text-white font-bold';
  if (ball.runs === 0) return 'bg-slate-800 text-slate-400';
  return 'bg-slate-700 text-white font-semibold';
}

function ballLabel(ball: BallMessage): string {
  if (ball.wicket.isWicket) return 'W';
  if (ball.extras.type === 'wide') return `${ball.extras.runs > 1 ? ball.extras.runs : ''}Wd`;
  if (ball.extras.type === 'no_ball') return `${ball.runs > 1 ? ball.runs : ''}Nb`;
  if (ball.extras.type === 'bye') return `${ball.extras.runs}B`;
  if (ball.extras.type === 'leg_bye') return `${ball.extras.runs}Lb`;
  if (ball.runs === 0) return '•';
  return String(ball.runs);
}

export function LiveTab({
  activeInnings,
  balls,
  loading,
  latestSummary,
  winProbHistory,
  teamAShort,
  teamBShort,
  teamAColor,
  teamBColor,
  reactionBurst,
  onReaction,
}: {
  activeInnings: InningsState | null;
  balls: BallMessage[];
  loading: boolean;
  latestSummary: SummaryMessage | null;
  winProbHistory: WinProbPoint[];
  teamAShort?: string;
  teamBShort?: string;
  teamAColor?: string;
  teamBColor?: string;
  reactionBurst: string | null;
  onReaction: (emoji: (typeof REACTIONS)[number]) => void;
}) {
  const striker = activeInnings?.batters.find((b) => b.name === activeInnings.striker);
  const nonStriker = activeInnings?.batters.find((b) => b.name === activeInnings.nonStriker);
  const activeBatters = [striker, nonStriker].filter(Boolean) as NonNullable<typeof striker>[];
  const bowler = activeInnings?.bowlers.find((b) => b.name === activeInnings.currentBowler) ?? null;

  return (
    <div id="panel-live" role="tabpanel" aria-labelledby="tab-live" className="space-y-3">
      {/* Live Batters + Bowler Card */}
      {activeInnings && (
        <section className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 bg-slate-950/60 text-slate-400">
                <tr>
                  <th className="px-3 py-2 font-medium">Batter</th>
                  <th className="px-2 py-2 text-right font-medium">R</th>
                  <th className="px-2 py-2 text-right font-medium">B</th>
                  <th className="px-2 py-2 text-right font-medium">4s</th>
                  <th className="px-2 py-2 text-right font-medium">6s</th>
                  <th className="px-3 py-2 text-right font-medium">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {activeBatters.map((b) => (
                  <tr key={b.name}>
                    <td className="px-3 py-2 font-medium text-white">
                      {b.name}
                      {b.name === activeInnings.striker ? ' *' : ''}
                    </td>
                    <td className="px-2 py-2 text-right font-mono font-bold text-white">{b.runs}</td>
                    <td className="px-2 py-2 text-right font-mono text-slate-300">{b.balls}</td>
                    <td className="px-2 py-2 text-right font-mono text-slate-300">{b.fours}</td>
                    <td className="px-2 py-2 text-right font-mono text-slate-300">{b.sixes}</td>
                    <td className="px-3 py-2 text-right font-mono text-slate-300">{b.strikeRate}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {bowler && (
            <div className="overflow-x-auto border-t border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 bg-slate-950/40 text-slate-400">
                  <tr>
                    <th className="px-3 py-1.5 font-medium">Bowler</th>
                    <th className="px-2 py-1.5 text-right font-medium">O</th>
                    <th className="px-2 py-1.5 text-right font-medium">R</th>
                    <th className="px-2 py-1.5 text-right font-medium">W</th>
                    <th className="px-3 py-1.5 text-right font-medium">Econ</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="px-3 py-2 font-medium text-white">{bowler.name}</td>
                    <td className="px-2 py-2 text-right font-mono text-slate-300">{bowler.overs}</td>
                    <td className="px-2 py-2 text-right font-mono text-slate-300">{bowler.runsConceded}</td>
                    <td className="px-2 py-2 text-right font-mono font-bold text-emerald-400">{bowler.wickets}</td>
                    <td className="px-3 py-2 text-right font-mono text-slate-300">{bowler.economy}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {/* Partnership + Last wicket */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-slate-950/40 px-3 py-2 text-[11px] text-slate-300">
            <span>
              <strong className="text-slate-400">Partnership:</strong>{' '}
              {activeInnings.partnershipRuns} ({activeInnings.partnershipBalls})
            </span>
            {activeInnings.lastWicket && (
              <span className="truncate">
                <strong className="text-slate-400">Last wkt:</strong>{' '}
                {activeInnings.lastWicket.batter} {activeInnings.lastWicket.runs}/{activeInnings.lastWicket.wicketNo} ({activeInnings.lastWicket.overs})
              </span>
            )}
          </div>
        </section>
      )}

      {/* This-over strip */}
      {balls.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto rounded-xl border border-slate-800 bg-slate-900 px-3 py-2">
          <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Recent
          </span>
          <div className="flex items-center gap-1.5">
            {balls.slice(0, 12).map((b) => (
              <span
                key={b.seq}
                title={`${Math.max(0, b.over - 1)}.${b.ball}${b.extras.type === 'wide' ? ' (wd)' : b.extras.type === 'no_ball' ? ' (nb)' : ''} ${b.batter}`}
                className={`inline-flex h-7 min-w-[1.75rem] shrink-0 items-center justify-center rounded-md px-1 font-mono text-xs ${squareChipStyle(b)}`}
              >
                {ballLabel(b)}
              </span>
            ))}
          </div>
        </div>
      )}

      {latestSummary && (
        <section className="rounded-xl border border-emerald-700/50 bg-emerald-950/35 p-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
            Innings {latestSummary.innings} Summary
          </h2>
          <p className="mt-1 text-sm text-slate-100">{latestSummary.text}</p>
        </section>
      )}

      {/* Dark-slate Ball-by-Ball Commentary */}
      <section className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/60 px-3 py-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Ball-by-ball Commentary
          </h2>
          {/* Compact reactions tucked away on the right */}
          <div className="flex items-center gap-1">
            {reactionBurst && (
              <span className="mr-1 rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-bold text-emerald-300">
                {reactionBurst}
              </span>
            )}
            {REACTIONS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => onReaction(em)}
                aria-label={`React with ${em}`}
                className="rounded border border-slate-700/80 bg-slate-900 px-1.5 py-0.5 text-xs hover:bg-slate-800"
              >
                {em}
              </button>
            ))}
          </div>
        </div>

        {loading && balls.length === 0 ? (
          <div className="space-y-2 p-3">
            <div className="h-14 animate-pulse rounded-lg bg-slate-800" />
            <div className="h-14 animate-pulse rounded-lg bg-slate-800" />
          </div>
        ) : balls.length === 0 ? (
          <p className="p-5 text-center text-sm text-slate-400">
            Waiting for the first ball of the match…
          </p>
        ) : (
          <ul className="divide-y divide-slate-800/80">
            {balls.slice(0, 30).map((b) => {
              const displayOver = `${Math.max(0, b.over - 1)}.${b.ball}${
                b.extras.type === 'wide' ? 'wd' : b.extras.type === 'no_ball' ? 'nb' : ''
              }`;
              return (
                <React.Fragment key={b.seq}>
                  {/* End-of-over summary card */}
                  {b.overSummary && (
                    <li className="bg-slate-950/80 px-3 py-2.5 text-xs font-medium text-emerald-300">
                      {b.overSummary}
                    </li>
                  )}

                  {/* Special Wicket Card or Standard Delivery Row */}
                  <li
                    className={`flex items-start gap-2.5 p-3 ${
                      b.wicket.isWicket ? 'border-l-4 border-l-red-500 bg-red-950/25' : ''
                    }`}
                  >
                    <div className="flex w-10 shrink-0 flex-col items-center gap-1 pt-0.5">
                      <span className="font-mono text-[11px] font-semibold text-slate-400">
                        {displayOver}
                      </span>
                      <span
                        className={`inline-flex h-7 w-7 items-center justify-center rounded-md font-mono text-[11px] ${squareChipStyle(b)}`}
                      >
                        {ballLabel(b)}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      {b.wicket.isWicket && (
                        <span className="mb-1 inline-block rounded bg-red-600/90 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                          WICKET · {b.wicket.batter ?? b.batter} ({b.wicket.kind?.replace('_', ' ') ?? 'out'})
                        </span>
                      )}
                      <p className="text-sm leading-relaxed text-slate-100">{b.commentary}</p>
                      {b.details && (
                        <p className="mt-1 font-mono text-[10px] text-slate-400">
                          {b.details.length} · {b.details.line} · {b.details.speedKph} kph
                          {b.details.fielder ? ` · Fielder: ${b.details.fielder}` : ''}
                        </p>
                      )}
                    </div>
                  </li>
                </React.Fragment>
              );
            })}
          </ul>
        )}
      </section>

      {/* Win Probability Line Graph (compact on mobile, also shown nicely in desktop sidebar) */}
      <div className="lg:hidden">
        <WinProbChart
          points={winProbHistory}
          teamAShort={teamAShort}
          teamBShort={teamBShort}
          teamAColor={teamAColor}
          teamBColor={teamBColor}
        />
      </div>
    </div>
  );
}
