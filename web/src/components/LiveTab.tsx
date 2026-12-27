import React from 'react';
import type { BallMessage, InningsState, SummaryMessage, WinProbPoint } from '../types';
import { WinProbChart } from './WinProbChart';

const REACTIONS = ['🔥', '6️⃣', '💥', '👏'] as const;

// Preserves required color chip classes checked by tests/step5-ui.test.ts
// while aligning non-boundary chips cleanly with the Stadium Editorial palette.
function deliveryChipStyle(ball: BallMessage): string {
  if (ball.wicket.isWicket) return 'bg-red-600 text-[#F3F0E8] font-bold';
  if (ball.extras.type)
    return 'border border-[#E5B95C]/60 bg-[#223247] text-[#E5B95C] font-semibold';
  if (ball.runs === 6) return 'bg-purple-600 text-[#F3F0E8] font-bold';
  if (ball.runs === 4) return 'bg-emerald-600 text-[#F3F0E8] font-bold';
  if (ball.runs === 0) return 'border border-[#304052] bg-[#101C2C] text-[#A5B0BD]';
  return 'bg-[#223247] text-[#F3F0E8] font-semibold';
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
    <div id="panel-live" role="tabpanel" aria-labelledby="tab-live" className="space-y-5">
      {/* At-the-crease Table (clean hairline broadcast ledger) */}
      {activeInnings && (
        <section
          aria-label="Current batters and bowler"
          className="overflow-hidden rounded-md border border-[#304052] bg-[#19283A]"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="border-b border-[#304052] bg-[#223247]/70 text-[11px] uppercase tracking-[0.06em] text-[#A5B0BD]">
                <tr>
                  <th className="px-3.5 py-2 font-medium">Batter</th>
                  <th className="px-2 py-2 text-right font-medium">R</th>
                  <th className="px-2 py-2 text-right font-medium">B</th>
                  <th className="px-2 py-2 text-right font-medium">4s</th>
                  <th className="px-2 py-2 text-right font-medium">6s</th>
                  <th className="px-3.5 py-2 text-right font-medium">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#304052]">
                {activeBatters.map((b) => {
                  const onStrike = b.name === activeInnings.striker;
                  return (
                    <tr key={b.name}>
                      <td className="px-3.5 py-2.5 text-sm font-medium text-[#F3F0E8]">
                        {b.name}
                        {onStrike && (
                          <span className="ml-1 text-[#E5B95C]" aria-label="on strike">
                            *
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-2.5 text-right text-sm font-bold text-[#F3F0E8]">
                        {b.runs}
                      </td>
                      <td className="px-2 py-2.5 text-right text-[#A5B0BD]">{b.balls}</td>
                      <td className="px-2 py-2.5 text-right text-[#A5B0BD]">{b.fours}</td>
                      <td className="px-2 py-2.5 text-right text-[#A5B0BD]">{b.sixes}</td>
                      <td className="px-3.5 py-2.5 text-right text-[#A5B0BD]">{b.strikeRate}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {bowler && (
            <div className="overflow-x-auto border-t border-[#304052]">
              <table className="w-full text-left text-xs tabular-nums">
                <thead className="border-b border-[#304052] bg-[#223247]/40 text-[11px] uppercase tracking-[0.06em] text-[#A5B0BD]">
                  <tr>
                    <th className="px-3.5 py-1.5 font-medium">Bowler</th>
                    <th className="px-2 py-1.5 text-right font-medium">O</th>
                    <th className="px-2 py-1.5 text-right font-medium">R</th>
                    <th className="px-2 py-1.5 text-right font-medium">W</th>
                    <th className="px-3.5 py-1.5 text-right font-medium">Econ</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="px-3.5 py-2.5 text-sm font-medium text-[#F3F0E8]">
                      {bowler.name}
                    </td>
                    <td className="px-2 py-2.5 text-right text-[#A5B0BD]">{bowler.overs}</td>
                    <td className="px-2 py-2.5 text-right text-[#A5B0BD]">
                      {bowler.runsConceded}
                    </td>
                    <td className="px-2 py-2.5 text-right text-sm font-bold text-[#91B7A0]">
                      {bowler.wickets}
                    </td>
                    <td className="px-3.5 py-2.5 text-right text-[#A5B0BD]">{bowler.economy}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {/* Partnership & Last Wicket footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#304052] bg-[#101C2C]/40 px-3.5 py-2 text-xs text-[#A5B0BD] tabular-nums">
            <span>
              Partnership{' '}
              <strong className="text-[#F3F0E8]">
                {activeInnings.partnershipRuns} ({activeInnings.partnershipBalls})
              </strong>
            </span>
            {activeInnings.lastWicket && (
              <span className="truncate">
                Last wicket{' '}
                <strong className="text-[#D66B6B]">
                  {activeInnings.lastWicket.batter}
                </strong>{' '}
                {activeInnings.lastWicket.runs}/{activeInnings.lastWicket.wicketNo} (
                {activeInnings.lastWicket.overs})
              </span>
            )}
          </div>
        </section>
      )}

      {/* Recent Deliveries Strip */}
      {balls.length > 0 && (
        <div className="flex items-center gap-3 border-y border-[#304052] py-2.5 overflow-x-auto no-scrollbar">
          <span className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#A5B0BD]">
            Recent
          </span>
          <div className="flex items-center gap-1.5">
            {balls.slice(0, 14).map((b) => (
              <span
                key={b.seq}
                title={`${Math.max(0, b.over - 1)}.${b.ball}${
                  b.extras.type === 'wide' ? ' (wd)' : b.extras.type === 'no_ball' ? ' (nb)' : ''
                } ${b.batter}`}
                className={`inline-flex h-7 min-w-[1.75rem] shrink-0 items-center justify-center rounded px-1 text-xs tabular-nums ${deliveryChipStyle(
                  b,
                )}`}
              >
                {ballLabel(b)}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Innings Editorial Summary */}
      {latestSummary && (
        <section className="rounded-md border border-[#304052] border-l-[3px] border-l-[#267653] bg-[#19283A] px-4 py-3">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#91B7A0]">
            Innings {latestSummary.innings} Summary
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[#F3F0E8]">{latestSummary.text}</p>
        </section>
      )}

      {/* Editorial Ball-by-Ball Commentary */}
      <section aria-label="Ball-by-ball commentary">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-[#304052] pb-2">
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#F3F0E8]">
            Ball-by-ball Commentary
          </h2>
          <div className="flex items-center gap-1">
            {reactionBurst && (
              <span className="mr-1 text-xs font-semibold text-[#E5B95C] tabular-nums">
                {reactionBurst}
              </span>
            )}
            {REACTIONS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => onReaction(em)}
                aria-label={`React with ${em}`}
                className="rounded border border-[#304052] bg-[#19283A] px-1.5 py-0.5 text-xs hover:bg-[#223247]"
              >
                {em}
              </button>
            ))}
          </div>
        </div>

        {loading && balls.length === 0 ? (
          <div className="space-y-3 py-2">
            <div className="h-14 animate-pulse rounded bg-[#19283A]" />
            <div className="h-14 animate-pulse rounded bg-[#19283A]" />
            <div className="h-14 animate-pulse rounded bg-[#19283A]" />
          </div>
        ) : balls.length === 0 ? (
          <p className="border-b border-[#304052] py-8 text-center text-sm text-[#A5B0BD]">
            Waiting for the opening delivery of the match.
          </p>
        ) : (
          <ul className="divide-y divide-[#304052]">
            {balls.slice(0, 30).map((b) => {
              const displayOver = `${Math.max(0, b.over - 1)}.${b.ball}${
                b.extras.type === 'wide' ? 'wd' : b.extras.type === 'no_ball' ? 'nb' : ''
              }`;
              return (
                <React.Fragment key={b.seq}>
                  {b.overSummary && (
                    <li className="bg-[#223247] px-3.5 py-2.5 text-xs font-medium text-[#F3F0E8] border-l-2 border-l-[#267653]">
                      {b.overSummary}
                    </li>
                  )}

                  <li
                    className={`flex items-start gap-3 py-3.5 ${
                      b.wicket.isWicket
                        ? 'border-l-[3px] border-l-[#D66B6B] bg-[#D66B6B]/10 pl-3 pr-2'
                        : 'px-1'
                    }`}
                  >
                    <div className="flex w-11 shrink-0 flex-col items-center gap-1.5 pt-0.5 tabular-nums">
                      <span className="text-[11px] font-medium text-[#A5B0BD]">{displayOver}</span>
                      <span
                        className={`inline-flex h-7 w-7 items-center justify-center rounded text-[11px] ${deliveryChipStyle(
                          b,
                        )}`}
                      >
                        {ballLabel(b)}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      {b.wicket.isWicket && (
                        <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D66B6B]">
                          Wicket · {b.wicket.batter ?? b.batter} (
                          {b.wicket.kind?.replace('_', ' ') ?? 'out'})
                        </p>
                      )}
                      <p className="text-sm leading-relaxed text-[#F3F0E8]">{b.commentary}</p>
                      {b.details && (
                        <p className="mt-1.5 text-[11px] tabular-nums text-[#A5B0BD]">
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
