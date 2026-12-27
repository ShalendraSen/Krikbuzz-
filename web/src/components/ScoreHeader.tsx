import React from 'react';
import { ArrowLeft, Bell, BellOff, LogIn, LogOut, Wifi, WifiOff } from 'lucide-react';
import type { ScorecardData, User, WinProbability } from '../types';
import type { SocketStatus } from '../hooks/useMatchSocket';
import { BrandMark } from './BrandMark';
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

  return (
    <header className="sticky top-0 z-30 border-b border-[#304052] bg-[#101C2C]">
      <div className="mx-auto max-w-5xl px-3 pt-2.5 sm:px-4">
        {/* Top broadcast bar */}
        <div className="flex items-center justify-between gap-2 pb-2">
          <div className="flex min-w-0 items-center gap-2">
            {onBackHome && (
              <button
                type="button"
                onClick={onBackHome}
                aria-label="Back to home"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded border border-[#304052] bg-[#19283A] text-[#F3F0E8] transition-colors hover:bg-[#223247]"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <BrandMark compact />
            <span className="hidden rounded-sm border border-[#304052] bg-[#19283A]/70 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.08em] text-[#A5B0BD] sm:inline-flex">
              Simulated match
            </span>
            <span
              className={`hidden items-center gap-1 text-[11px] font-medium md:inline-flex ${
                wsStatus === 'live'
                  ? 'text-[#E5B95C]'
                  : wsStatus === 'offline'
                  ? 'text-[#D66B6B]'
                  : 'text-[#A5B0BD]'
              }`}
            >
              {wsStatus === 'offline' ? (
                <WifiOff className="h-3.5 w-3.5" />
              ) : (
                <Wifi className="h-3.5 w-3.5" />
              )}
              {wsStatus === 'live' ? 'Live' : wsStatus === 'offline' ? 'Offline' : 'Reconnecting'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {pushEnabled && (
              <button
                type="button"
                onClick={onTogglePush}
                aria-label={pushSubscribed ? 'Disable wicket push alerts' : 'Enable wicket push alerts'}
                className="rounded border border-[#304052] bg-[#19283A] p-1.5 text-[#F3F0E8] hover:bg-[#223247]"
              >
                {pushSubscribed ? (
                  <Bell className="h-4 w-4 text-[#91B7A0]" />
                ) : (
                  <BellOff className="h-4 w-4 text-[#A5B0BD]" />
                )}
              </button>
            )}
            {user ? (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded border border-[#304052] bg-[#19283A] px-2.5 py-1.5 text-xs font-medium text-[#F3F0E8] hover:bg-[#223247]"
              >
                <LogOut className="h-3.5 w-3.5 text-[#A5B0BD]" />
                <span className="max-w-[80px] truncate">{user.name}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex items-center gap-1.5 rounded bg-[#267653] px-3 py-1.5 text-xs font-semibold text-[#F3F0E8] hover:bg-[#2E8860]"
              >
                <LogIn className="h-3.5 w-3.5" />
                Sign in
              </button>
            )}
          </div>
        </div>

        {/* Scoreboard strip */}
        {headerScore ? (
          <div className="border-t border-[#304052] py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                {/* Team A */}
                <div className="flex items-center gap-2.5">
                  <TeamBadge
                    shortName={shortA}
                    flagCode={headerScore.teamAFlag}
                    primaryColor={headerScore.teamAColor}
                    size="md"
                  />
                  <div className="tabular-nums">
                    <p className="text-xl font-bold leading-none tracking-tight text-[#F3F0E8] sm:text-2xl">
                      {headerScore.inn1Score?.score ?? `${headerScore.runs}/${headerScore.wickets}`}
                    </p>
                    <p className="mt-1 text-[11px] text-[#A5B0BD]">
                      <span className="font-semibold text-[#F3F0E8]">{shortA}</span> ·{' '}
                      {headerScore.inn1Score?.overs ?? headerScore.overs} ov
                    </p>
                  </div>
                </div>

                <span className="text-[11px] uppercase tracking-widest text-[#304052]">|</span>

                {/* Team B */}
                <div className="flex items-center gap-2.5">
                  <TeamBadge
                    shortName={shortB}
                    flagCode={headerScore.teamBFlag}
                    primaryColor={headerScore.teamBColor}
                    size="md"
                  />
                  <div className="tabular-nums">
                    <p
                      className={`leading-none tracking-tight ${
                        headerScore.inn2Score
                          ? 'text-xl font-bold text-[#F3F0E8] sm:text-2xl'
                          : 'text-sm font-medium text-[#A5B0BD]'
                      }`}
                    >
                      {headerScore.inn2Score ? headerScore.inn2Score.score : 'Yet to bat'}
                    </p>
                    <p className="mt-1 text-[11px] text-[#A5B0BD]">
                      <span className="font-semibold text-[#F3F0E8]">{shortB}</span>
                      {headerScore.inn2Score ? ` · ${headerScore.inn2Score.overs} ov` : ''}
                    </p>
                  </div>
                </div>
              </div>

              {/* Rates & equation */}
              <div className="text-left text-xs tabular-nums sm:text-right">
                <div className="flex items-center gap-3 text-[#A5B0BD] sm:justify-end">
                  <span>
                    CRR <strong className="text-[#F3F0E8]">{headerScore.runRate}</strong>
                  </span>
                  {headerScore.requiredRate !== null && (
                    <span>
                      RRR <strong className="text-[#E5B95C]">{headerScore.requiredRate}</strong>
                    </span>
                  )}
                </div>
                {headerScore.resultText ? (
                  <p className="mt-1 font-semibold text-[#91B7A0]">{headerScore.resultText}</p>
                ) : headerScore.needRuns !== null &&
                  headerScore.ballsLeft !== null &&
                  headerScore.needRuns > 0 ? (
                  <p className="mt-1 font-medium text-[#E5B95C]">
                    Need {headerScore.needRuns} from {headerScore.ballsLeft} balls
                  </p>
                ) : headerScore.target !== null ? (
                  <p className="mt-1 font-medium text-[#E5B95C]">Target {headerScore.target}</p>
                ) : (
                  <p className="mt-1 text-[#A5B0BD]">{headerScore.venue}</p>
                )}
                {headerScore.offlineUpdatedAt && (
                  <p className="mt-1 text-[#E5B95C]">
                    {offlineLabel} {new Date(headerScore.offlineUpdatedAt).toLocaleTimeString()}
                  </p>
                )}
              </div>
            </div>

            {/* Compact Win Probability Meter with midpoint tick and clear colour swatches */}
            {wp && (
              <div className="mt-2.5">
                <div className="flex items-center justify-between text-[11px] tabular-nums">
                  <span className="inline-flex items-center gap-1.5 text-[#F3F0E8]">
                    <span className="h-2 w-2 rounded-[1px] bg-[#267653]" aria-hidden="true" />
                    <strong>{shortA}</strong> {pctA.toFixed(1)}%
                    {deltaA !== 0 && (
                      <span
                        className={`text-[10px] font-medium ${
                          deltaA > 0 ? 'text-[#91B7A0]' : 'text-[#D66B6B]'
                        }`}
                      >
                        {deltaA > 0 ? `+${deltaA.toFixed(1)}` : deltaA.toFixed(1)}
                      </span>
                    )}
                  </span>
                  <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-[#A5B0BD]">
                    Win probability
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[#F3F0E8]">
                    {pctB.toFixed(1)}% <strong>{shortB}</strong>
                    <span className="h-2 w-2 rounded-[1px] bg-[#739BCB]" aria-hidden="true" />
                  </span>
                </div>
                <div
                  className="relative mt-1 flex h-1.5 w-full overflow-hidden rounded-[2px] bg-[#223247]"
                  role="img"
                  aria-label={`${shortA} win probability ${pctA} percent, ${shortB} ${pctB} percent`}
                >
                  <div
                    className="bg-[#267653] transition-all duration-300"
                    style={{ width: `${pctA}%` }}
                  />
                  <div
                    className="bg-[#739BCB] transition-all duration-300"
                    style={{ width: `${pctB}%` }}
                  />
                  <span
                    className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-[#101C2C]/80"
                    aria-hidden="true"
                  />
                </div>
              </div>
            )}
          </div>
        ) : loading ? (
          <div className="my-2.5 h-20 animate-pulse rounded bg-[#19283A]" />
        ) : null}

        {/* Editorial underline tabs — horizontally scrollable on mobile */}
        <nav
          role="tablist"
          aria-label="Match sections"
          className="no-scrollbar flex gap-1 overflow-x-auto border-t border-[#304052]"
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
                className={`relative inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-medium transition-colors ${
                  selected
                    ? 'border-[#267653] text-[#F3F0E8]'
                    : 'border-transparent text-[#A5B0BD] hover:text-[#F3F0E8]'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${selected ? 'text-[#91B7A0]' : ''}`} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
