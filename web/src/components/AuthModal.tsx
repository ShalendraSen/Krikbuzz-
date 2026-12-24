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
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-dialog-title"
    >
      <div className="w-full max-w-md rounded-t-2xl border border-emerald-900/70 bg-stadium-900 p-5 shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between">
          <h2 id="auth-dialog-title" className="text-lg font-bold text-white">
            {mode === 'login' ? 'Sign in to Krikbuzz' : 'Create fan account'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="rounded-lg p-1.5 text-emerald-200 hover:bg-stadium-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-stadium-950 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`rounded-lg py-2 text-sm font-medium ${
              mode === 'login' ? 'bg-emerald-600 text-white' : 'text-emerald-200/70 hover:text-white'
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
            className={`rounded-lg py-2 text-sm font-medium ${
              mode === 'signup' ? 'bg-emerald-600 text-white' : 'text-emerald-200/70 hover:text-white'
            }`}
          >
            Sign up
          </button>
        </div>

        <form onSubmit={submit} className="mt-4 space-y-3">
          {mode === 'signup' && (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-medium text-emerald-200">
                Display name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-emerald-900 bg-stadium-950 px-3 py-2.5 text-sm text-white placeholder-emerald-200/40"
                placeholder="Your fan name"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-emerald-200">
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-xl border border-emerald-900 bg-stadium-950 px-3 py-2.5 text-sm text-white placeholder-emerald-200/40"
              placeholder="you@example.com"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-medium text-emerald-200">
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
              className="mt-1 w-full rounded-xl border border-emerald-900 bg-stadium-950 px-3 py-2.5 text-sm text-white placeholder-emerald-200/40"
              placeholder="••••••••"
            />
          </div>

          {error && (
            <p role="alert" className="rounded-lg bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
          >
            {busy ? 'Please wait...' : mode === 'login' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        <div className="mt-4 border-t border-emerald-900/50 pt-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => void quickDemoLogin()}
            className="w-full rounded-xl border border-emerald-700/70 bg-stadium-850 py-2 text-xs font-medium text-emerald-200 hover:bg-stadium-800 disabled:opacity-60"
          >
            One-tap Demo Fan Login
          </button>
        </div>
      </div>
    </div>
  );
}
