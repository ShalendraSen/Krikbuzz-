import React, { useState } from 'react';
import { X } from 'lucide-react';
import { apiRequest, friendlyErrorMessage } from '../api';
import type { User } from '../types';

export function AuthModal({
  open,
  onClose,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  onSuccess: (token: string, user: User) => void;
}) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/signup';
      const body = mode === 'login' ? { email, password } : { email, password, name };
      const data = await apiRequest<{ token: string; user: User }>(endpoint, {
        method: 'POST',
        body,
      });
      onSuccess(data.token, data.user);
      onClose();
    } catch (err) {
      setError(friendlyErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const quickDemoLogin = async () => {
    setError(null);
    setBusy(true);
    try {
      const data = await apiRequest<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: { email: 'fan@krikbuzz.local', password: 'FanPass123!' },
      });
      onSuccess(data.token, data.user);
      onClose();
    } catch (err) {
      setError(friendlyErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-dialog-title"
    >
      <div className="w-full max-w-md rounded-t-md border border-[#304052] bg-[#19283A] p-5 sm:rounded-md">
        <div className="flex items-center justify-between border-b border-[#304052] pb-3">
          <h2 id="auth-dialog-title" className="text-base font-bold text-[#F3F0E8]">
            {mode === 'login' ? 'Sign in to Krikbuzz' : 'Create fan account'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="rounded p-1 text-[#A5B0BD] hover:bg-[#223247] hover:text-[#F3F0E8]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-1 rounded border border-[#304052] bg-[#101C2C] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`rounded py-1.5 text-xs font-semibold ${
              mode === 'login' ? 'bg-[#267653] text-[#F3F0E8]' : 'text-[#A5B0BD] hover:text-[#F3F0E8]'
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError(null);
            }}
            className={`rounded py-1.5 text-xs font-semibold ${
              mode === 'signup' ? 'bg-[#267653] text-[#F3F0E8]' : 'text-[#A5B0BD] hover:text-[#F3F0E8]'
            }`}
          >
            Sign up
          </button>
        </div>

        <form onSubmit={submit} className="mt-4 space-y-3">
          {mode === 'signup' && (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-medium text-[#A5B0BD]">
                Display name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded border border-[#304052] bg-[#101C2C] px-3 py-2 text-sm text-[#F3F0E8] placeholder-[#A5B0BD]/60 focus:border-[#267653]"
                placeholder="Your fan name"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-[#A5B0BD]">
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded border border-[#304052] bg-[#101C2C] px-3 py-2 text-sm text-[#F3F0E8] placeholder-[#A5B0BD]/60 focus:border-[#267653]"
              placeholder="you@example.com"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-medium text-[#A5B0BD]">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={mode === 'signup' ? 6 : 1}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded border border-[#304052] bg-[#101C2C] px-3 py-2 text-sm text-[#F3F0E8] placeholder-[#A5B0BD]/60 focus:border-[#267653]"
              placeholder="••••••••"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded border border-[#D66B6B]/40 bg-[#D66B6B]/10 px-3 py-2 text-xs text-[#D66B6B]"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded bg-[#267653] py-2.5 text-sm font-semibold text-[#F3F0E8] hover:bg-[#2E8860] disabled:opacity-60"
          >
            {busy ? 'Please wait...' : mode === 'login' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        <div className="mt-4 border-t border-[#304052] pt-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => void quickDemoLogin()}
            className="w-full rounded border border-[#304052] bg-[#223247] py-2 text-xs font-medium text-[#F3F0E8] hover:bg-[#304052] disabled:opacity-60"
          >
            One-tap Demo Fan Login
          </button>
        </div>
      </div>
    </div>
  );
}
