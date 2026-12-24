import React from 'react';
import { Send } from 'lucide-react';
import type { ChatMessage, User } from '../types';

export function ChatTab({
  messages,
  user,
  text,
  busy,
  error,
  onTextChange,
  onSubmit,
  onOpenAuth,
}: {
  messages: ChatMessage[];
  user: User | null;
  text: string;
  busy: boolean;
  error: string | null;
  onTextChange: (val: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onOpenAuth: () => void;
}) {
  return (
    <div id="panel-chat" role="tabpanel" aria-labelledby="tab-chat" className="space-y-3">
      <section className="flex flex-col overflow-hidden rounded-2xl border border-[#244270] bg-[#0D1E38]">
        <div className="border-b border-[#244270] bg-[#081426]/60 px-4 py-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">
            Fan Chat (Moderated)
          </h2>
        </div>
        <div className="max-h-96 min-h-[16rem] space-y-2 overflow-y-auto p-3">
          {messages.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-300">
              No messages yet. Say hello to fellow fans!
            </p>
          ) : (
            messages.map((m) => (
              <div key={m.id} className="rounded-xl bg-[#081426] px-3 py-2">
                <div className="flex items-baseline justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-[#19C37D]">{m.userName}</span>
                  <span className="text-slate-400">
                    {new Date(m.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <p className="mt-0.5 break-words text-sm text-white">{m.text}</p>
              </div>
            ))
          )}
        </div>
        <form onSubmit={onSubmit} className="border-t border-[#244270] p-2.5">
          {error && (
            <p role="alert" className="mb-2 rounded-lg bg-rose-500/20 px-2.5 py-1.5 text-xs text-rose-100">
              {error}
            </p>
          )}
          {user ? (
            <div className="flex items-center gap-2">
              <label htmlFor="chat-input" className="sr-only">
                Chat message
              </label>
              <input
                id="chat-input"
                type="text"
                maxLength={200}
                value={text}
                onChange={(e) => onTextChange(e.target.value)}
                placeholder="Write a message (1–200 chars)…"
                className="min-w-0 flex-1 rounded-xl border border-[#244270] bg-[#081426] px-3 py-2 text-sm text-white placeholder-slate-400"
              />
              <button
                type="submit"
                disabled={busy || !text.trim()}
                aria-label="Send chat message"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1264F5] text-white hover:bg-[#0E52CC] disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="w-full rounded-xl bg-[#1264F5] py-2.5 text-xs font-semibold text-white hover:bg-[#0E52CC]"
            >
              Sign in to join fan chat
            </button>
          )}
        </form>
      </section>
    </div>
  );
}
