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
    <div id="panel-scorecard" role="tabpanel" aria-labelledby="tab-scorecard" className="space-y-4">
      {scorecardOfflineAt && (
        <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-xs text-amber-100">
          Offline — last updated at {new Date(scorecardOfflineAt).toLocaleTimeString()}
        </div>
      )}
      {!scorecard ? (
        <p className="rounded-2xl bg-[#F5F7FB] p-6 text-center text-sm text-slate-600">
          Scorecard is loading…
        </p>
      ) : (
        <>
          {[scorecard.innings1, scorecard.innings2].map((inn) => {
            if (inn.innings === 2 && inn.legalBalls === 0 && inn.runs === 0) return null;
            return (
              <section
                key={inn.innings}
                className="overflow-hidden rounded-2xl bg-[#F5F7FB] text-[#081426] shadow-sm"
              >
                <div className="flex items-center justify-between border-b border-slate-200 bg-[#E9EEF6] px-4 py-2.5">
                  <h2 className="text-sm font-extrabold">
                    {inn.battingTeam} (Inn {inn.innings})
                  </h2>
                  <span className="font-mono text-sm font-extrabold text-[#1264F5]">
                    {inn.runs}/{inn.wickets} ({inn.overs})
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="px-3 py-2">Batter</th>
                        <th className="px-2 py-2 text-right">R</th>
                        <th className="px-2 py-2 text-right">B</th>
                        <th className="px-2 py-2 text-right">4s</th>
                        <th className="px-2 py-2 text-right">6s</th>
                        <th className="px-3 py-2 text-right">SR</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {inn.batters.map((b) => (
                        <tr key={b.name}>
                          <td className="px-3 py-2">
                            <span className="font-bold text-[#081426]">
                              {b.name}
                              {!b.out && b.name === inn.striker ? ' *' : ''}
                            </span>
                            <p className="text-[11px] text-slate-600">
                              {b.out ? b.dismissal : 'not out'}
                            </p>
                          </td>
                          <td className="px-2 py-2 text-right font-mono font-extrabold">{b.runs}</td>
                          <td className="px-2 py-2 text-right font-mono text-slate-700">{b.balls}</td>
                          <td className="px-2 py-2 text-right font-mono text-slate-700">{b.fours}</td>
                          <td className="px-2 py-2 text-right font-mono text-slate-700">{b.sixes}</td>
                          <td className="px-3 py-2 text-right font-mono text-slate-700">{b.strikeRate}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="border-t border-slate-200 bg-white px-4 py-2 text-[11px] text-slate-700">
                  Extras: <strong>{inn.extras.total}</strong> (wd {inn.extras.wides}, nb{' '}
                  {inn.extras.noBalls}, b {inn.extras.byes}, lb {inn.extras.legByes})
                </div>

                <div className="overflow-x-auto border-t border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-[#E9EEF6] text-slate-600">
                      <tr>
                        <th className="px-3 py-2">Bowler</th>
                        <th className="px-2 py-2 text-right">O</th>
                        <th className="px-2 py-2 text-right">R</th>
                        <th className="px-2 py-2 text-right">W</th>
                        <th className="px-3 py-2 text-right">Econ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {inn.bowlers.map((bw) => (
                        <tr key={bw.name}>
                          <td className="px-3 py-2 font-bold text-[#081426]">{bw.name}</td>
                          <td className="px-2 py-2 text-right font-mono text-slate-700">{bw.overs}</td>
                          <td className="px-2 py-2 text-right font-mono text-slate-700">{bw.runsConceded}</td>
                          <td className="px-2 py-2 text-right font-mono font-extrabold text-[#1264F5]">
                            {bw.wickets}
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-slate-700">{bw.economy}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}
