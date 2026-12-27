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
    <div id="panel-predict" role="tabpanel" aria-labelledby="tab-predict" className="space-y-5">
      {/* Prediction Input Panel */}
      <section className="rounded-md border border-[#304052] bg-[#19283A] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#304052] pb-3">
          <div>
            <h2 className="text-sm font-semibold text-[#F3F0E8]">Predict Next Over Runs</h2>
            <p className="mt-0.5 text-xs text-[#A5B0BD]">
              10 pts exact · 3 pts adjacent bucket · 0 pts otherwise
            </p>
          </div>
          {streak > 0 && (
            <span className="inline-flex items-center gap-1 rounded border border-[#E5B95C]/40 bg-[#101C2C] px-2.5 py-1 text-xs font-semibold text-[#E5B95C] tabular-nums">
              <Flame className="h-3.5 w-3.5" /> {streak} streak
            </span>
          )}
        </div>

        {openPred ? (
          <div className="mt-4 space-y-3">
            <p className="text-xs text-[#A5B0BD] tabular-nums">
              Open window:{' '}
              <strong className="text-[#E5B95C]">
                Innings {openPred.innings}, Over {openPred.over}
              </strong>
            </p>

            {!user ? (
              <button
                type="button"
                onClick={onOpenAuth}
                className="w-full rounded bg-[#267653] py-2.5 text-sm font-semibold text-[#F3F0E8] hover:bg-[#2E8860]"
              >
                Sign in to place prediction
              </button>
            ) : openPredMine ? (
              <p className="rounded border border-[#267653]/60 bg-[#101C2C] px-3.5 py-2.5 text-xs text-[#91B7A0] tabular-nums">
                Locked in: <strong className="text-[#F3F0E8]">{openPredMine.bucket}</strong> runs
                for over {openPredMine.over}.
              </p>
            ) : (
              <div className="grid grid-cols-3 gap-2.5">
                {BUCKETS.map((b) => (
                  <button
                    key={b}
                    type="button"
                    disabled={predictBusy}
                    onClick={() => onSubmit(b)}
                    className="rounded border border-[#304052] bg-[#101C2C] py-3.5 text-sm font-bold tabular-nums text-[#F3F0E8] transition-colors hover:border-[#267653] hover:bg-[#267653] disabled:opacity-60"
                  >
                    {b}
                  </button>
                ))}
              </div>
            )}

            {predictMsg && (
              <p
                role="status"
                className={`rounded border px-3 py-2 text-xs ${
                  predictMsg.kind === 'ok'
                    ? 'border-[#267653]/50 bg-[#101C2C] text-[#91B7A0]'
                    : 'border-[#D66B6B]/50 bg-[#D66B6B]/10 text-[#D66B6B]'
                }`}
              >
                {predictMsg.text}
              </p>
            )}
          </div>
        ) : (
          <p className="mt-3 text-sm text-[#A5B0BD]">No open prediction window right now.</p>
        )}
      </section>

      {/* Personal History */}
      {user && (
        <section className="overflow-hidden rounded-md border border-[#304052] bg-[#19283A]">
          <h3 className="border-b border-[#304052] bg-[#223247]/70 px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#F3F0E8]">
            My Predictions
          </h3>
          {myPredictions.length === 0 ? (
            <p className="p-4 text-xs text-[#A5B0BD]">No predictions placed yet in this match.</p>
          ) : (
            <ul className="divide-y divide-[#304052] text-xs tabular-nums">
              {myPredictions.slice(0, 8).map((p) => (
                <li key={p.id} className="flex items-center justify-between px-4 py-2.5">
                  <span className="text-[#F3F0E8]">
                    Inn {p.innings} Over {p.over} ·{' '}
                    <strong className="text-[#91B7A0]">{p.bucket}</strong>
                  </span>
                  <span className={p.voided ? 'text-[#A5B0BD]' : p.isCorrect ? 'font-semibold text-[#91B7A0]' : 'text-[#A5B0BD]'}>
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

      {/* Match Leaderboard */}
      <section className="overflow-hidden rounded-md border border-[#304052] bg-[#19283A]">
        <h3 className="border-b border-[#304052] bg-[#223247]/70 px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#F3F0E8]">
          Match Leaderboard
        </h3>
        {leaderboard.length === 0 ? (
          <p className="p-4 text-xs text-[#A5B0BD]">
            No scored predictions yet. Standings update as overs complete.
          </p>
        ) : (
          <ol className="divide-y divide-[#304052] text-xs tabular-nums">
            {leaderboard.map((entry) => (
              <li
                key={entry.userId}
                className={`flex items-center justify-between px-4 py-2.5 ${
                  entry.rank === 1 ? 'border-l-2 border-l-[#E5B95C] bg-[#223247]/35' : ''
                }`}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`w-6 font-semibold ${
                      entry.rank === 1 ? 'text-[#E5B95C]' : 'text-[#A5B0BD]'
                    }`}
                  >
                    #{entry.rank}
                  </span>
                  <span className="font-medium text-[#F3F0E8]">{entry.name}</span>
                </div>
                <div className="text-[#A5B0BD]">
                  <strong className="text-[#F3F0E8]">{entry.points}</strong> pts ({entry.correct}/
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
