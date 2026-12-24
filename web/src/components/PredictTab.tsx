import React from 'react';
import { Flame } from 'lucide-react';
import type { LeaderboardEntry, MatchSummary, MyPrediction, User } from '../types';

const BUCKETS: Array<'0-5' | '6-10' | '11+'> = ['0-5', '6-10', '11+'];

export function PredictTab({
  match,
  user,
  myPredictions,
  leaderboard,
  predictBusy,
  predictMsg,
  streak,
  onSubmit,
  onOpenAuth,
}: {
  match: MatchSummary | null;
  user: User | null;
  myPredictions: MyPrediction[];
  leaderboard: LeaderboardEntry[];
  predictBusy: boolean;
  predictMsg: { kind: 'ok' | 'err'; text: string } | null;
  streak: number;
  onSubmit: (bucket: '0-5' | '6-10' | '11+') => void;
  onOpenAuth: () => void;
}) {
  const openPred = match?.openPrediction;
  const openPredMine = openPred
    ? myPredictions.find((p) => p.innings === openPred.innings && p.over === openPred.over)
    : undefined;

  return (
    <div id="panel-predict" role="tabpanel" aria-labelledby="tab-predict" className="space-y-4">
      <section className="rounded-2xl bg-[#F5F7FB] p-4 text-[#081426] shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-extrabold">Predict Next Over Runs</h2>
            <p className="text-xs text-slate-600">
              10 pts exact · 3 pts adjacent bucket · 0 pts otherwise
            </p>
          </div>
          {streak > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900">
              <Flame className="h-3.5 w-3.5 text-amber-600" /> {streak} streak
            </span>
          )}
        </div>

        {openPred ? (
          <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
            <p className="text-xs font-medium text-slate-700">
              Open for prediction:{' '}
              <strong className="text-[#1264F5]">
                Innings {openPred.innings}, Over {openPred.over}
              </strong>
            </p>

            {!user ? (
              <button
                type="button"
                onClick={onOpenAuth}
                className="mt-3 w-full rounded-xl bg-[#1264F5] py-2.5 text-sm font-semibold text-white hover:bg-[#0E52CC]"
              >
                Sign in to place prediction
              </button>
            ) : openPredMine ? (
              <p className="mt-2 rounded-lg bg-blue-50 px-3 py-2 text-xs text-[#081426]">
                Locked in: <strong className="font-mono">{openPredMine.bucket}</strong> runs for
                over {openPredMine.over}.
              </p>
            ) : (
              <div className="mt-3 grid grid-cols-3 gap-2">
                {BUCKETS.map((b) => (
                  <button
                    key={b}
                    type="button"
                    disabled={predictBusy}
                    onClick={() => onSubmit(b)}
                    className="rounded-xl border border-slate-300 bg-[#F5F7FB] py-3 font-mono text-sm font-bold text-[#081426] hover:border-[#1264F5] hover:bg-[#1264F5] hover:text-white disabled:opacity-60"
                  >
                    {b}
                  </button>
                ))}
              </div>
            )}

            {predictMsg && (
              <p
                role="status"
                className={`mt-2 rounded-lg px-3 py-2 text-xs font-medium ${
                  predictMsg.kind === 'ok'
                    ? 'bg-blue-50 text-[#081426]'
                    : 'bg-rose-50 text-rose-800'
                }`}
              >
                {predictMsg.text}
              </p>
            )}
          </div>
        ) : (
          <p className="mt-2 text-sm text-slate-600">No open prediction right now.</p>
        )}
      </section>

      {user && (
        <section className="overflow-hidden rounded-2xl bg-[#F5F7FB] text-[#081426] shadow-sm">
          <h3 className="border-b border-slate-200 bg-[#E9EEF6] px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-slate-700">
            My Predictions
          </h3>
          {myPredictions.length === 0 ? (
            <p className="p-4 text-xs text-slate-600">No predictions placed yet.</p>
          ) : (
            <ul className="divide-y divide-slate-200 text-xs">
              {myPredictions.slice(0, 8).map((p) => (
                <li key={p.id} className="flex items-center justify-between px-4 py-2.5">
                  <span>
                    Inn {p.innings} Over {p.over} ·{' '}
                    <strong className="font-mono">{p.bucket}</strong>
                  </span>
                  <span className="font-mono font-semibold text-slate-700">
                    {p.voided
                      ? 'Void'
                      : p.scored
                      ? `${p.actualRuns} runs → +${p.points} pts`
                      : 'Pending'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="overflow-hidden rounded-2xl bg-[#F5F7FB] text-[#081426] shadow-sm">
        <h3 className="border-b border-slate-200 bg-[#E9EEF6] px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-slate-700">
          Leaderboard
        </h3>
        {leaderboard.length === 0 ? (
          <p className="p-4 text-xs text-slate-600">
            No scored predictions yet. Points appear once an over completes.
          </p>
        ) : (
          <ol className="divide-y divide-slate-200 text-xs">
            {leaderboard.map((entry) => (
              <li key={entry.userId} className="flex items-center justify-between px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="w-6 font-mono font-extrabold text-[#1264F5]">
                    #{entry.rank}
                  </span>
                  <span className="font-bold text-[#081426]">{entry.name}</span>
                </div>
                <div className="font-mono text-slate-700">
                  <strong className="text-[#081426]">{entry.points}</strong> pts ({entry.correct}/
                  {entry.total})
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
