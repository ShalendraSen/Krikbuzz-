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
    <div id="panel-chat" role="tabpanel" aria-labelledby="tab-chat" className="space-y-4">
      <section className="flex flex-col overflow-hidden rounded-md border border-[#304052] bg-[#19283A]">
        <div className="flex items-center justify-between border-b border-[#304052] bg-[#223247]/70 px-4 py-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#F3F0E8]">
            Fan Chat
          </h2>
          <span className="text-[11px] text-[#A5B0BD]">Moderated · Live</span>
        </div>

        <div className="max-h-96 min-h-[16rem] divide-y divide-[#304052] overflow-y-auto px-4">
          {messages.length === 0 ? (
            <p className="py-12 text-center text-xs text-[#A5B0BD]">
              No messages yet. Join the match conversation below.
            </p>
          ) : (
            messages.map((m) => (
              <div key={m.id} className="py-3">
                <div className="flex items-baseline justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-[#91B7A0]">{m.userName}</span>
                  <span className="tabular-nums text-[#A5B0BD]">
                    {new Date(m.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <p className="mt-1 break-words text-sm leading-relaxed text-[#F3F0E8]">{m.text}</p>
              </div>
            ))
          )}
        </div>

        <form onSubmit={onSubmit} className="border-t border-[#304052] bg-[#101C2C]/40 p-3">
          {error && (
            <p
              role="alert"
              className="mb-2.5 rounded border border-[#D66B6B]/40 bg-[#D66B6B]/10 px-3 py-1.5 text-xs text-[#D66B6B]"
            >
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
                className="min-w-0 flex-1 rounded border border-[#304052] bg-[#101C2C] px-3 py-2 text-sm text-[#F3F0E8] placeholder-[#A5B0BD]/60 focus:border-[#267653]"
              />
              <button
                type="submit"
                disabled={busy || !text.trim()}
                aria-label="Send chat message"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded bg-[#267653] text-[#F3F0E8] hover:bg-[#2E8860] disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="w-full rounded bg-[#267653] py-2.5 text-xs font-semibold text-[#F3F0E8] hover:bg-[#2E8860]"
            >
              Sign in to join fan chat
            </button>
          )}
        </form>
      </section>
    </div>
  );
}
