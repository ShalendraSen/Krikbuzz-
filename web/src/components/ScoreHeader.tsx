import React from 'react';
import { ArrowLeft, Bell, BellOff, LogIn, LogOut, Wifi, WifiOff } from 'lucide-react';
import type { ScorecardData, User, WinProbability } from '../types';
import type { SocketStatus } from '../hooks/useMatchSocket';
import { TeamBadge } from './TeamBadge';

export interface HeaderScoreModel {
  teamAShort: string;
  teamBShort: string;
  teamAColor: string;
  teamBColor: string;
  teamAFlag?: string | null;
  teamBFlag?: string | null;
  venue: string;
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
  onBackHome,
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
  onBackHome?: () => void;
}) {
  const wp = headerScore?.winProbability ?? scorecard?.winProbability ?? null;
  const pctA = wp ? wp.teamA : 50;
  const pctB = wp ? wp.teamB : 50;
  const deltaA = wp?.deltaA ?? 0;
  const shortA = headerScore?.teamAShort ?? wp?.teamAShort ?? 'A';
  const shortB = headerScore?.teamBShort ?? wp?.teamBShort ?? 'B';
  const colorA = headerScore?.teamAColor ?? '#1264F5';
  const colorB = headerScore?.teamBColor ?? '#EF4444';

  return (
    <header className="sticky top-0 z-30 border-b border-[#244270] bg-[#081426]/95 backdrop-blur">
      <div className="mx-auto max-w-5xl px-3 py-2 sm:px-4">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {onBackHome && (
              <button
                type="button"
                onClick={onBackHome}
                aria-label="Back to home"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#244270] bg-[#0D1E38] text-white hover:bg-[#122748]"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#1264F5] text-xs font-extrabold text-white">
              KB
            </span>
            <h1 className="truncate text-sm font-bold tracking-tight text-white sm:text-base">
              Krikbuzz Live
            </h1>
            <span className="hidden rounded-full border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-200 sm:inline-flex">
              Simulated match
            </span>
            <span
              className={`hidden items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold md:inline-flex ${
                wsStatus === 'live'
                  ? 'bg-[#19C37D] text-[#081426]'
                  : wsStatus === 'offline'
                  ? 'bg-rose-500/20 text-rose-100'
                  : 'bg-amber-500/20 text-amber-100'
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
                className="rounded-lg border border-[#244270] bg-[#0D1E38] p-1.5 text-slate-100 hover:bg-[#122748]"
              >
                {pushSubscribed ? <Bell className="h-4 w-4 text-[#19C37D]" /> : <BellOff className="h-4 w-4" />}
              </button>
            )}
            {user ? (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1 rounded-lg border border-[#244270] bg-[#0D1E38] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#122748]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="max-w-[72px] truncate">{user.name}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex items-center gap-1 rounded-lg bg-[#1264F5] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0E52CC]"
              >
                <LogIn className="h-3.5 w-3.5" />
                Sign in
              </button>
            )}
          </div>
        </div>

        {/* Scoreboard card */}
        {headerScore ? (
          <div className="mt-2 rounded-xl border border-[#244270] bg-[#0D1E38] px-3 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <TeamBadge
                    shortName={shortA}
                    flagCode={headerScore.teamAFlag}
                    primaryColor={colorA}
                    size="md"
                  />
                  <div>
                    <p className="font-mono text-base font-extrabold leading-none text-white sm:text-lg">
                      {headerScore.inn1Score?.score ?? `${headerScore.runs}/${headerScore.wickets}`}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-300">
                      {shortA} · {headerScore.inn1Score?.overs ?? `${headerScore.overs}`} ov
                    </p>
                  </div>
                </div>

                <span className="text-xs font-semibold text-slate-400">vs</span>

                <div className="flex items-center gap-2">
                  <TeamBadge
                    shortName={shortB}
                    flagCode={headerScore.teamBFlag}
                    primaryColor={colorB}
                    size="md"
                  />
                  <div>
                    <p className="font-mono text-base font-extrabold leading-none text-white sm:text-lg">
                      {headerScore.inn2Score ? headerScore.inn2Score.score : 'Yet to bat'}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-300">
                      {shortB} · {headerScore.inn2Score ? `${headerScore.inn2Score.overs} ov` : '—'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Rates & chase equation */}
              <div className="text-right text-[11px]">
                <div className="flex items-center justify-end gap-2 font-mono text-slate-200">
                  <span>
                    CRR <strong>{headerScore.runRate}</strong>
                  </span>
                  {headerScore.requiredRate !== null && (
                    <span className="text-amber-300">
                      RRR <strong>{headerScore.requiredRate}</strong>
                    </span>
                  )}
                </div>
                {headerScore.resultText ? (
                  <p className="mt-0.5 font-semibold text-[#19C37D]">{headerScore.resultText}</p>
                ) : headerScore.needRuns !== null &&
                  headerScore.ballsLeft !== null &&
                  headerScore.needRuns > 0 ? (
                  <p className="mt-0.5 font-semibold text-amber-300">
                    Need {headerScore.needRuns} from {headerScore.ballsLeft} balls
                  </p>
                ) : headerScore.target !== null ? (
                  <p className="mt-0.5 font-semibold text-amber-300">Target {headerScore.target}</p>
                ) : (
                  <p className="mt-0.5 text-slate-300">{headerScore.venue}</p>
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
              <div className="mt-2 border-t border-[#244270] pt-2">
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="font-semibold text-white">
                    {shortA} {pctA.toFixed(1)}%
                    {deltaA !== 0 && (
                      <span
                        className={`ml-1 text-[10px] ${
                          deltaA > 0 ? 'text-[#19C37D]' : 'text-rose-300'
                        }`}
                      >
                        ({deltaA > 0 ? `+${deltaA.toFixed(1)}` : deltaA.toFixed(1)})
                      </span>
                    )}
                  </span>
                  <span className="text-[10px] uppercase tracking-wider text-slate-300">
                    Win Prediction
                  </span>
                  <span className="font-semibold text-white">
                    {shortB} {pctB.toFixed(1)}%
                  </span>
                </div>
                <div
                  className="mt-1 flex h-2 w-full overflow-hidden rounded-full bg-[#19325A]"
                  role="img"
                  aria-label={`${shortA} win probability ${pctA} percent, ${shortB} ${pctB} percent`}
                >
                  <div className="transition-all duration-300" style={{ width: `${pctA}%`, backgroundColor: colorA }} />
                  <div className="transition-all duration-300" style={{ width: `${pctB}%`, backgroundColor: colorB }} />
                </div>
              </div>
            )}
          </div>
        ) : loading ? (
          <div className="mt-2 h-20 animate-pulse rounded-xl bg-[#0D1E38]" />
        ) : null}

        {/* Scrollable 7-tab bar (360px friendly!) */}
        <nav
          role="tablist"
          aria-label="Match sections"
          className="mt-2 flex gap-1.5 overflow-x-auto no-scrollbar"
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
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  selected
                    ? 'bg-[#1264F5] text-white'
                    : 'bg-[#0D1E38] text-slate-200 hover:bg-[#122748]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
