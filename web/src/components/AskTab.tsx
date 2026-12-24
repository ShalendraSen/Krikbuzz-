import React from 'react';
import { Mic, MicOff } from 'lucide-react';
import type { User } from '../types';

export function AskTab({
  user,
  question,
  history,
  busy,
  error,
  listening,
  speechSupported,
  onQuestionChange,
  onToggleVoice,
  onSubmit,
  onOpenAuth,
}: {
  user: User | null;
  question: string;
  history: Array<{ q: string; a: string }>;
  busy: boolean;
  error: string | null;
  listening: boolean;
  speechSupported: boolean;
  onQuestionChange: (val: string) => void;
  onToggleVoice: () => void;
  onSubmit: (e?: React.FormEvent) => void;
  onOpenAuth: () => void;
}) {
  return (
    <div id="panel-ask" role="tabpanel" aria-labelledby="tab-ask" className="space-y-3">
      <section className="rounded-xl border border-slate-800 bg-slate-900 p-3">
        <h2 className="text-sm font-bold text-white">Ask the Match</h2>
        <p className="mt-0.5 text-xs text-slate-400">
          Grounded answers computed directly from live ball data.
        </p>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {[
            'What is the score?',
            'Who is the top scorer?',
            'Who has hit the most sixes?',
            'How many wickets have fallen?',
          ].map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => onQuestionChange(prompt)}
              className="rounded-full border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
            >
              {prompt}
            </button>
          ))}
        </div>

        <form onSubmit={onSubmit} className="mt-3 space-y-2">
          {user ? (
            <div className="flex items-center gap-2">
              <label htmlFor="ask-input" className="sr-only">
                Ask a match question
              </label>
              <input
                id="ask-input"
                type="text"
                value={question}
                onChange={(e) => onQuestionChange(e.target.value)}
                placeholder="e.g. How many runs has Rohit Sharma scored?"
                className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500"
              />
              {speechSupported && (
                <button
                  type="button"
                  onClick={onToggleVoice}
                  aria-label={listening ? 'Stop voice input' : 'Speak question'}
                  className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                    listening
                      ? 'border-rose-500 bg-rose-600 text-white'
                      : 'border-slate-700 bg-slate-950 text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>
              )}
              <button
                type="submit"
                disabled={busy || !question.trim()}
                className="rounded-xl bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {busy ? '…' : 'Ask'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500"
            >
              Sign in to ask questions
            </button>
          )}

          {error && (
            <p role="alert" className="rounded-lg bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
              {error}
            </p>
          )}
        </form>

        <div className="mt-4 space-y-2">
          {history.length === 0 ? (
            <p className="text-center text-xs text-slate-400">
              Ask about scores, players, overs, boundaries, wickets, or extras.
            </p>
          ) : (
            history.map((item, i) => (
              <div key={i} className="rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs">
                <p className="font-semibold text-emerald-400">Q: {item.q}</p>
                <p className="mt-1 text-sm text-slate-100">{item.a}</p>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
