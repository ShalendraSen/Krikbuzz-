import React from 'react';
import { Mic, MicOff, Sparkles } from 'lucide-react';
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
    <div id="panel-ask" role="tabpanel" aria-labelledby="tab-ask" className="space-y-4">
      <section className="rounded-md border border-[#304052] bg-[#19283A] p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3 border-b border-[#304052] pb-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#91B7A0]">
              <Sparkles className="h-3.5 w-3.5" />
              Match Intelligence
            </p>
            <h2 className="mt-1 text-base font-semibold text-[#F3F0E8]">Ask the Match</h2>
            <p className="mt-0.5 text-xs text-[#A5B0BD]">
              Every figure is computed directly from stored live ball data — never invented.
            </p>
          </div>
        </div>

        {/* Suggested prompts */}
        <div className="mt-3.5 flex flex-wrap gap-1.5">
          {[
            'What is the score?',
            'Who is the top scorer?',
            'Who has hit the most sixes?',
            'How many wickets have fallen?',
            'What is the required run rate?',
          ].map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => onQuestionChange(prompt)}
              className="rounded border border-[#304052] bg-[#101C2C] px-2.5 py-1 text-[11px] text-[#F3F0E8] transition-colors hover:border-[#267653] hover:bg-[#223247]"
            >
              {prompt}
            </button>
          ))}
        </div>

        <form onSubmit={onSubmit} className="mt-4 space-y-2.5">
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
                placeholder="Ask about batters, bowlers, overs, boundaries, or run rate…"
                className="min-w-0 flex-1 rounded border border-[#304052] bg-[#101C2C] px-3 py-2 text-sm text-[#F3F0E8] placeholder-[#A5B0BD]/60 focus:border-[#267653]"
              />
              {speechSupported && (
                <button
                  type="button"
                  onClick={onToggleVoice}
                  aria-label={listening ? 'Stop voice input' : 'Speak question'}
                  className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded border ${
                    listening
                      ? 'border-[#D66B6B] bg-[#D66B6B] text-[#101C2C]'
                      : 'border-[#304052] bg-[#101C2C] text-[#F3F0E8] hover:bg-[#223247]'
                  }`}
                >
                  {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>
              )}
              <button
                type="submit"
                disabled={busy || !question.trim()}
                className="h-10 rounded bg-[#267653] px-4 text-sm font-semibold text-[#F3F0E8] hover:bg-[#2E8860] disabled:opacity-50"
              >
                {busy ? 'Thinking…' : 'Ask'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="w-full rounded bg-[#267653] py-2.5 text-sm font-semibold text-[#F3F0E8] hover:bg-[#2E8860]"
            >
              Sign in to ask match questions
            </button>
          )}

          {error && (
            <p
              role="alert"
              className="rounded border border-[#D66B6B]/40 bg-[#D66B6B]/10 px-3 py-2 text-xs text-[#D66B6B]"
            >
              {error}
            </p>
          )}
        </form>

        {/* Grounded Q&A transcript */}
        <div className="mt-5">
          {history.length === 0 ? (
            <div className="border-t border-[#304052] py-6 text-center text-xs text-[#A5B0BD]">
              Select a prompt above or enter a question to query the live match record.
            </div>
          ) : (
            <div className="divide-y divide-[#304052] border-t border-[#304052]">
              {history.map((item, i) => (
                <article key={i} className="py-3.5">
                  <p className="text-xs font-medium text-[#A5B0BD]">{item.q}</p>
                  <p className="mt-1.5 border-l-2 border-l-[#267653] pl-3 text-sm leading-relaxed text-[#F3F0E8]">
                    {item.a}
                  </p>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
