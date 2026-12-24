import React from 'react';
import type { ScorecardData } from '../types';
import { OverCharts } from './Charts';

export function ScorecardTab({
  scorecard,
  scorecardOfflineAt,
}: {
  scorecard: ScorecardData | null;
  scorecardOfflineAt: string | null;
}) {
  return (
    <div id="panel-scorecard" role="tabpanel" aria-labelledby="tab-scorecard" className="space-y-3">
      {scorecardOfflineAt && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          Offline — last updated at {new Date(scorecardOfflineAt).toLocaleTimeString()}
        </div>
      )}
      {!scorecard ? (
        <p className="rounded-xl bg-slate-900 p-4 text-center text-sm text-slate-400">
          Scorecard is loading…
        </p>
      ) : (
        <>
          <OverCharts
            innings1Overs={scorecard.innings1.overSummaries}
            innings2Overs={scorecard.innings2.overSummaries}
            activeInnings={scorecard.currentInnings}
          />
          {[scorecard.innings1, scorecard.innings2].map((inn) => {
            if (inn.innings === 2 && inn.legalBalls === 0 && inn.runs === 0) return null;
            return (
              <section
                key={inn.innings}
                className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900"
              >
                <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/60 px-3 py-2">
                  <h2 className="text-sm font-bold text-white">
                    {inn.battingTeam} (Inn {inn.innings})
                  </h2>
                  <span className="font-mono text-sm font-bold text-emerald-300">
                    {inn.runs}/{inn.wickets} ({inn.overs})
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-800 text-slate-400">
                      <tr>
                        <th className="px-3 py-2">Batter</th>
                        <th className="px-2 py-2 text-right">R</th>
                        <th className="px-2 py-2 text-right">B</th>
                        <th className="px-2 py-2 text-right">4s</th>
                        <th className="px-2 py-2 text-right">6s</th>
                        <th className="px-3 py-2 text-right">SR</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {inn.batters.map((b) => (
                        <tr key={b.name}>
                          <td className="px-3 py-1.5">
                            <span className="font-medium text-white">
                              {b.name}
                              {!b.out && b.name === inn.striker ? ' *' : ''}
                            </span>
                            <p className="text-[11px] text-slate-400">
                              {b.out ? b.dismissal : 'not out'}
                            </p>
                          </td>
                          <td className="px-2 py-1.5 text-right font-mono font-bold text-white">{b.runs}</td>
                          <td className="px-2 py-1.5 text-right font-mono text-slate-300">{b.balls}</td>
                          <td className="px-2 py-1.5 text-right font-mono text-slate-300">{b.fours}</td>
                          <td className="px-2 py-1.5 text-right font-mono text-slate-300">{b.sixes}</td>
                          <td className="px-3 py-1.5 text-right font-mono text-slate-300">{b.strikeRate}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="border-t border-slate-800 px-3 py-2 text-[11px] text-slate-300">
                  Extras: <strong>{inn.extras.total}</strong> (wd {inn.extras.wides}, nb{' '}
                  {inn.extras.noBalls}, b {inn.extras.byes}, lb {inn.extras.legByes})
                </div>

                <div className="overflow-x-auto border-t border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-800 text-slate-400">
                      <tr>
                        <th className="px-3 py-2">Bowler</th>
                        <th className="px-2 py-2 text-right">O</th>
                        <th className="px-2 py-2 text-right">R</th>
                        <th className="px-2 py-2 text-right">W</th>
                        <th className="px-3 py-2 text-right">Econ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {inn.bowlers.map((bw) => (
                        <tr key={bw.name}>
                          <td className="px-3 py-1.5 font-medium text-white">{bw.name}</td>
                          <td className="px-2 py-1.5 text-right font-mono text-slate-300">{bw.overs}</td>
                          <td className="px-2 py-1.5 text-right font-mono text-slate-300">{bw.runsConceded}</td>
                          <td className="px-2 py-1.5 text-right font-mono font-bold text-emerald-400">{bw.wickets}</td>
                          <td className="px-3 py-1.5 text-right font-mono text-slate-300">{bw.economy}</td>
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
