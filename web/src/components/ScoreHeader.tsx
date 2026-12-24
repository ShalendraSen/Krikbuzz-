import React from 'react';
import { Bell, BellOff, LogIn, LogOut, Wifi, WifiOff } from 'lucide-react';
import type { ScorecardData, User, WinProbability } from '../types';
import type { SocketStatus } from '../hooks/useMatchSocket';

export interface HeaderScoreModel {
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  overs: string;
  runRate: number;
  target: number | null;
  requiredRate: number | null;
  needRuns: number | null;
  ballsLeft: number | null;
  resultText: string | null;
  winProbability: WinProbability | null;
  offlineUpdatedAt: string | null;
  inn1Score: { short: string; score: string; overs: string } | null;
  inn2Score: { short: string; score: string; overs: string } | null;
}

export function buildTeamBadge(name: string): { short: string; bg: string; ring: string } {
  if (name.includes('Mumbai') || name === 'MI') {
    return { short: 'MI', bg: 'bg-[#004BA0]', ring: 'ring-blue-400/50' };
  }
  return { short: 'RCB', bg: 'bg-[#EC1C24]', ring: 'ring-red-400/50' };
}

export function ScoreHeader<T extends string>({
  headerScore,
  scorecard,
  loading,
  wsStatus,
  user,
  pushEnabled,
  pushSubscribed,
  tabs,
  activeTab,
  offlineLabel,
  onSelectTab,
  onTabKeyDown,
  onTogglePush,
  onOpenAuth,
  onLogout,
}: {
  headerScore: HeaderScoreModel | null;
  scorecard: ScorecardData | null;
  loading: boolean;
  wsStatus: SocketStatus;
  user: User | null;
  pushEnabled: boolean;
  pushSubscribed: boolean;
  tabs: Array<{ id: T; label: string; icon: React.ComponentType<{ className?: string }> }>;
  activeTab: T;
  offlineLabel: string;
  onSelectTab: (id: T) => void;
  onTabKeyDown: (e: React.KeyboardEvent, idx: number) => void;
  onTogglePush: () => void;
  onOpenAuth: () => void;
  onLogout: () => void;
}) {
  const wp = headerScore?.winProbability ?? scorecard?.winProbability ?? null;
  const miPct = wp ? wp.teamA : 50;
  const rcbPct = wp ? wp.teamB : 50;
  const deltaA = wp?.deltaA ?? 0;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-950/95 backdrop-blur">
      <div className="mx-auto max-w-5xl px-3 py-2 sm:px-4">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-xs font-extrabold text-white">
              KB
            </span>
            <h1 className="truncate text-sm font-bold tracking-tight text-white sm:text-base">
              Krikbuzz Live
            </h1>
            <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-300">
              Simulated match
            </span>
            <span
              className={`hidden items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium sm:inline-flex ${
                wsStatus === 'live'
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : wsStatus === 'offline'
                  ? 'bg-rose-500/20 text-rose-200'
                  : 'bg-amber-500/20 text-amber-200'
              }`}
            >
              {wsStatus === 'offline' ? <WifiOff className="h-3 w-3" /> : <Wifi className="h-3 w-3" />}
              {wsStatus === 'live' ? 'Live' : wsStatus === 'offline' ? 'Offline' : 'Reconnecting'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {pushEnabled && (
              <button
                type="button"
                onClick={onTogglePush}
                aria-label={pushSubscribed ? 'Disable wicket push alerts' : 'Enable wicket push alerts'}
                className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-200 hover:bg-slate-800"
              >
                {pushSubscribed ? <Bell className="h-4 w-4 text-emerald-400" /> : <BellOff className="h-4 w-4" />}
              </button>
            )}
            {user ? (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-800"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="max-w-[72px] truncate">{user.name}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                <LogIn className="h-3.5 w-3.5" />
                Sign in
              </button>
            )}
          </div>
        </div>

        {/* Scoreboard card */}
        {headerScore ? (
          <div className="mt-2 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3">
                {/* Team 1 (MI) */}
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-[11px] font-extrabold text-white ring-1 ${buildTeamBadge('MI').bg} ${buildTeamBadge('MI').ring}`}
                  >
                    MI
                  </span>
                  <div>
                    <p className="font-mono text-base font-extrabold leading-none text-white sm:text-lg">
                      {headerScore.inn1Score?.score ?? `${headerScore.runs}/${headerScore.wickets}`}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                      {headerScore.inn1Score?.overs ?? `${headerScore.overs}`} ov
                    </p>
                  </div>
                </div>

                <span className="text-xs font-semibold text-slate-600">vs</span>

                {/* Team 2 (RCB) */}
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-[11px] font-extrabold text-white ring-1 ${buildTeamBadge('RCB').bg} ${buildTeamBadge('RCB').ring}`}
                  >
                    RCB
                  </span>
                  <div>
                    <p className="font-mono text-base font-extrabold leading-none text-white sm:text-lg">
                      {headerScore.inn2Score ? headerScore.inn2Score.score : 'Yet to bat'}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                      {headerScore.inn2Score ? `${headerScore.inn2Score.overs} ov` : '—'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Rates & chase equation */}
              <div className="text-right text-[11px]">
                <div className="flex items-center justify-end gap-2 font-mono text-slate-300">
                  <span>CRR <strong>{headerScore.runRate}</strong></span>
                  {headerScore.requiredRate !== null && (
                    <span className="text-amber-300">RRR <strong>{headerScore.requiredRate}</strong></span>
                  )}
                </div>
                {headerScore.resultText ? (
                  <p className="mt-0.5 font-semibold text-emerald-300">{headerScore.resultText}</p>
                ) : headerScore.needRuns !== null && headerScore.ballsLeft !== null && headerScore.needRuns > 0 ? (
                  <p className="mt-0.5 font-semibold text-amber-300">
                    Need {headerScore.needRuns} from {headerScore.ballsLeft} balls
                  </p>
                ) : headerScore.target !== null ? (
                  <p className="mt-0.5 font-semibold text-amber-300">Target {headerScore.target}</p>
                ) : (
                  <p className="mt-0.5 text-slate-400">M. Chinnaswamy Stadium, Bengaluru</p>
                )}
                {headerScore.offlineUpdatedAt && (
                  <p className="mt-0.5 text-amber-300">
                    {offlineLabel} {new Date(headerScore.offlineUpdatedAt).toLocaleTimeString()}
                  </p>
                )}
              </div>
            </div>

            {/* Win prediction bar */}
            {wp && (
              <div className="mt-2 pt-2 border-t border-slate-800/80">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="font-semibold text-blue-300">
                    MI {miPct.toFixed(1)}%
                    {deltaA !== 0 && (
                      <span className={`ml-1 text-[10px] ${deltaA > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        ({deltaA > 0 ? `+${deltaA.toFixed(1)}` : deltaA.toFixed(1)})
                      </span>
                    )}
                  </span>
                  <span className="text-[10px] uppercase tracking-wider text-slate-400">
                    Live Win Prediction
                  </span>
                  <span className="font-semibold text-red-300">RCB {rcbPct.toFixed(1)}%</span>
                </div>
                <div className="mt-1 flex h-2 w-full overflow-hidden rounded-full bg-slate-800" role="img" aria-label={`MI win probability ${miPct} percent, RCB ${rcbPct} percent`}>
                  <div className="bg-[#004BA0] transition-all duration-300" style={{ width: `${miPct}%` }} />
                  <div className="bg-[#EC1C24] transition-all duration-300" style={{ width: `${rcbPct}%` }} />
                </div>
              </div>
            )}
          </div>
        ) : loading ? (
          <div className="mt-2 h-20 animate-pulse rounded-xl bg-slate-900" />
        ) : null}

        {/* Tabs */}
        <nav
          role="tablist"
          aria-label="Match sections"
          className="mt-2 grid grid-cols-6 gap-1"
        >
          {tabs.map((t, idx) => {
            const Icon = t.icon;
            const selected = activeTab === t.id;
            return (
              <button
                key={t.id}
                id={`tab-${t.id}`}
                role="tab"
                type="button"
                aria-selected={selected}
                aria-controls={`panel-${t.id}`}
                tabIndex={selected ? 0 : -1}
                onKeyDown={(e) => onTabKeyDown(e, idx)}
                onClick={() => onSelectTab(t.id)}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[10px] font-medium transition sm:text-[11px] ${
                  selected
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="truncate">{t.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
