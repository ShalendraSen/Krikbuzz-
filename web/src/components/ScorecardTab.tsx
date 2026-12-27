import React from 'react';
import type { ScorecardData } from '../types';

export function ScorecardTab({
  scorecard,
  scorecardOfflineAt,
}: {
  scorecard: ScorecardData | null;
  scorecardOfflineAt: string | null;
}) {
  return (
    <div id="panel-scorecard" role="tabpanel" aria-labelledby="tab-scorecard" className="space-y-6">
      {scorecardOfflineAt && (
        <div className="rounded-md border border-[#E5B95C]/40 border-l-[3px] border-l-[#E5B95C] bg-[#19283A] px-3.5 py-2.5 text-xs text-[#E5B95C]">
          Offline — last updated at {new Date(scorecardOfflineAt).toLocaleTimeString()}
        </div>
      )}
      {!scorecard ? (
        <div className="space-y-3">
          <div className="h-48 animate-pulse rounded-md border border-[#304052] bg-[#19283A]" />
          <div className="h-48 animate-pulse rounded-md border border-[#304052] bg-[#19283A]" />
        </div>
      ) : (
        <>
          {[scorecard.innings1, scorecard.innings2].map((inn) => {
            if (inn.innings === 2 && inn.legalBalls === 0 && inn.runs === 0) return null;
            return (
              <section
                key={inn.innings}
                className="overflow-hidden rounded-md border border-[#304052] bg-[#19283A]"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#304052] bg-[#223247]/80 px-4 py-3 tabular-nums">
                  <h2 className="text-sm font-semibold text-[#F3F0E8]">
                    {inn.battingTeam} <span className="font-normal text-[#A5B0BD]">· Innings {inn.innings}</span>
                  </h2>
                  <span className="text-base font-bold text-[#F3F0E8]">
                    {inn.runs}/{inn.wickets}{' '}
                    <span className="text-xs font-normal text-[#A5B0BD]">({inn.overs} ov)</span>
                  </span>
                </div>

                {/* Batting Card */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead className="border-b border-[#304052] text-[11px] uppercase tracking-[0.06em] text-[#A5B0BD]">
                      <tr>
                        <th className="px-4 py-2 font-medium">Batter</th>
                        <th className="px-2 py-2 text-right font-medium">R</th>
                        <th className="px-2 py-2 text-right font-medium">B</th>
                        <th className="px-2 py-2 text-right font-medium">4s</th>
                        <th className="px-2 py-2 text-right font-medium">6s</th>
                        <th className="px-4 py-2 text-right font-medium">SR</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#304052]">
                      {inn.batters.map((b) => (
                        <tr key={b.name}>
                          <td className="px-4 py-2">
                            <span className="font-medium text-[#F3F0E8]">
                              {b.name}
                              {!b.out && b.name === inn.striker ? (
                                <span className="ml-1 text-[#E5B95C]">*</span>
                              ) : null}
                            </span>
                            <p className="mt-0.5 text-[11px] text-[#A5B0BD]">
                              {b.out ? b.dismissal : 'not out'}
                            </p>
                          </td>
                          <td className="px-2 py-2 text-right text-sm font-bold text-[#F3F0E8]">
                            {b.runs}
                          </td>
                          <td className="px-2 py-2 text-right text-[#A5B0BD]">{b.balls}</td>
                          <td className="px-2 py-2 text-right text-[#A5B0BD]">{b.fours}</td>
                          <td className="px-2 py-2 text-right text-[#A5B0BD]">{b.sixes}</td>
                          <td className="px-4 py-2 text-right text-[#A5B0BD]">{b.strikeRate}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Extras Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#304052] bg-[#101C2C]/40 px-4 py-2 text-xs text-[#A5B0BD] tabular-nums">
                  <span>
                    Extras <strong className="text-[#F3F0E8]">{inn.extras.total}</strong>
                    <span className="ml-2">
                      (wd {inn.extras.wides}, nb {inn.extras.noBalls}, b {inn.extras.byes}, lb{' '}
                      {inn.extras.legByes})
                    </span>
                  </span>
                  <span>
                    Run rate <strong className="text-[#F3F0E8]">{inn.runRate}</strong>
                  </span>
                </div>

                {/* Bowling Card */}
                <div className="overflow-x-auto border-t border-[#304052]">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead className="border-b border-[#304052] bg-[#223247]/50 text-[11px] uppercase tracking-[0.06em] text-[#A5B0BD]">
                      <tr>
                        <th className="px-4 py-2 font-medium">Bowler</th>
                        <th className="px-2 py-2 text-right font-medium">O</th>
                        <th className="px-2 py-2 text-right font-medium">R</th>
                        <th className="px-2 py-2 text-right font-medium">W</th>
                        <th className="px-4 py-2 text-right font-medium">Econ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#304052]">
                      {inn.bowlers.map((bw) => (
                        <tr key={bw.name}>
                          <td className="px-4 py-2 font-medium text-[#F3F0E8]">{bw.name}</td>
                          <td className="px-2 py-2 text-right text-[#A5B0BD]">{bw.overs}</td>
                          <td className="px-2 py-2 text-right text-[#A5B0BD]">{bw.runsConceded}</td>
                          <td className="px-2 py-2 text-right font-bold text-[#91B7A0]">
                            {bw.wickets}
                          </td>
                          <td className="px-4 py-2 text-right text-[#A5B0BD]">{bw.economy}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Fall of Wickets */}
                {inn.fallOfWickets.length > 0 && (
                  <div className="border-t border-[#304052] px-4 py-2.5 text-[11px] text-[#A5B0BD] tabular-nums">
                    <span className="font-semibold uppercase tracking-[0.08em] text-[#F3F0E8]">
                      Fall of wickets:{' '}
                    </span>
                    {inn.fallOfWickets
                      .map((f) => `${f.wicketNo}-${f.runs} (${f.batter}, ${f.overs})`)
                      .join(', ')}
                  </div>
                )}
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}
