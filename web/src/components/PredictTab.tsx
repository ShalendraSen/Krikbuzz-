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
    <div id="panel-predict" role="tabpanel" aria-labelledby="tab-predict" className="space-y-3">
      <section className="rounded-xl border border-slate-800 bg-slate-900 p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-white">Predict Next Over Runs</h2>
            <p className="text-xs text-slate-400">
              10 pts exact · 3 pts adjacent bucket · 0 pts otherwise
            </p>
          </div>
          {streak > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-1 text-xs font-bold text-amber-300">
              <Flame className="h-3.5 w-3.5" /> {streak} streak
            </span>
          )}
        </div>

        {openPred ? (
          <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950 p-3">
            <p className="text-xs text-emerald-300">
              Open for prediction: <strong>Innings {openPred.innings}, Over {openPred.over}</strong>
            </p>

            {!user ? (
              <button
                type="button"
                onClick={onOpenAuth}
                className="mt-3 w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500"
              >
                Sign in to place prediction
              </button>
            ) : openPredMine ? (
              <p className="mt-2 rounded-lg bg-emerald-500/15 px-3 py-2 text-xs text-emerald-200">
                Locked in: <strong>{openPredMine.bucket}</strong> runs for over {openPredMine.over}.
              </p>
            ) : (
              <div className="mt-3 grid grid-cols-3 gap-2">
                {BUCKETS.map((b) => (
                  <button
                    key={b}
                    type="button"
                    disabled={predictBusy}
                    onClick={() => onSubmit(b)}
                    className="rounded-xl border border-slate-700 bg-slate-900 py-3 font-mono text-sm font-bold text-white hover:bg-emerald-600 disabled:opacity-60"
                  >
                    {b}
                  </button>
                ))}
              </div>
            )}

            {predictMsg && (
              <p
                role="status"
                className={`mt-2 rounded-lg px-3 py-2 text-xs ${
                  predictMsg.kind === 'ok'
                    ? 'bg-emerald-500/15 text-emerald-200'
                    : 'bg-rose-500/15 text-rose-200'
                }`}
              >
                {predictMsg.text}
              </p>
            )}
          </div>
        ) : (
          <p className="mt-2 text-sm text-slate-400">No open prediction right now.</p>
        )}
      </section>

      {user && (
        <section className="rounded-xl border border-slate-800 bg-slate-900 p-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            My Predictions
          </h3>
          {myPredictions.length === 0 ? (
            <p className="mt-2 text-xs text-slate-400">No predictions placed yet.</p>
          ) : (
            <ul className="mt-2 divide-y divide-slate-800 text-xs">
              {myPredictions.slice(0, 8).map((p) => (
                <li key={p.id} className="flex items-center justify-between py-2 text-slate-200">
                  <span>
                    Inn {p.innings} Over {p.over} · <strong className="font-mono">{p.bucket}</strong>
                  </span>
                  <span className="font-mono">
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

      <section className="rounded-xl border border-slate-800 bg-slate-900 p-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Leaderboard
        </h3>
        {leaderboard.length === 0 ? (
          <p className="mt-2 text-xs text-slate-400">
            No scored predictions yet. Points appear once an over completes.
          </p>
        ) : (
          <ol className="mt-2 divide-y divide-slate-800 text-xs">
            {leaderboard.map((entry) => (
              <li key={entry.userId} className="flex items-center justify-between py-2">
                <div className="flex items-center gap-2">
                  <span className="w-6 font-mono font-bold text-emerald-400">#{entry.rank}</span>
                  <span className="font-medium text-white">{entry.name}</span>
                </div>
                <div className="font-mono text-slate-300">
                  <strong className="text-white">{entry.points}</strong> pts ({entry.correct}/{entry.total})
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
