import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ClipboardList,
  Info,
  MessageSquare,
  RefreshCw,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { apiRequest, friendlyErrorMessage } from './api';
import { AdminBar } from './components/AdminBar';
import { AskTab } from './components/AskTab';
import { AuthModal } from './components/AuthModal';
import { ChatTab } from './components/ChatTab';
import { LiveTab } from './components/LiveTab';
import { MatchInfoTab } from './components/MatchInfoTab';
import { PredictTab } from './components/PredictTab';
import { ScoreHeader, type HeaderScoreModel } from './components/ScoreHeader';
import { ScorecardTab } from './components/ScorecardTab';
import { WinProbChart } from './components/WinProbChart';
import { useMatchSocket } from './hooks/useMatchSocket';
import {
  computeRecentSince,
  createRefetchThrottle,
  RECENT_BALLS_LIMIT,
  REFETCH_MIN_INTERVAL_MS,
} from './matchSync';
import type {
  BallMessage,
  ChatMessage,
  LeaderboardEntry,
  MatchSummary,
  MyPrediction,
  ScorecardData,
  SummaryMessage,
  User,
  WinProbPoint,
  WsEvent,
} from './types';

type TabId = 'live' | 'scorecard' | 'info' | 'predict' | 'chat' | 'ask';

const TABS: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'live', label: 'Live', icon: Activity },
  { id: 'scorecard', label: 'Scorecard', icon: ClipboardList },
  { id: 'info', label: 'Match Info', icon: Info },
  { id: 'predict', label: 'Predict', icon: Trophy },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'ask', label: 'Ask', icon: Sparkles },
];

const STORAGE_TOKEN = 'krikbuzz_token';
const STORAGE_USER = 'krikbuzz_user';
const STORAGE_LAST_SEQ = 'krikbuzz_last_seq';
const STORAGE_SCORECARD = 'krikbuzz_last_scorecard';

function loadSavedAuth(): { token: string | null; user: User | null } {
  try {
    const token = localStorage.getItem(STORAGE_TOKEN);
    const rawUser = localStorage.getItem(STORAGE_USER);
    if (token && rawUser) {
      return { token, user: JSON.parse(rawUser) as User };
    }
  } catch {
    // ignore
  }
  return { token: null, user: null };
}

function parseBallsFromOvers(overs: string): number {
  const [o, b] = overs.split('.');
  return (Number(o) || 0) * 6 + (Number(b) || 0);
}

export default function App() {
  const initialAuth = useMemo(() => loadSavedAuth(), []);
  const [token, setToken] = useState<string | null>(initialAuth.token);
  const [user, setUser] = useState<User | null>(initialAuth.user);
  const [authOpen, setAuthOpen] = useState(false);

  const [activeTab, setActiveTab] = useState<TabId>('live');
  const [match, setMatch] = useState<MatchSummary | null>(null);
  const [scorecard, setScorecard] = useState<ScorecardData | null>(() => {
    try {
      const cached = localStorage.getItem(STORAGE_SCORECARD);
      return cached ? (JSON.parse(cached) as ScorecardData) : null;
    } catch {
      return null;
    }
  });
  const [scorecardOfflineAt, setScorecardOfflineAt] = useState<string | null>(null);
  const [balls, setBalls] = useState<BallMessage[]>([]);
  const [winProbHistory, setWinProbHistory] = useState<WinProbPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');

  // Catch me up banner
  const [catchup, setCatchup] = useState<{ ballsCount: number; runs: number; wickets: number } | null>(null);

  // Predict state
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [myPredictions, setMyPredictions] = useState<MyPrediction[]>([]);
  const [predictBusy, setPredictBusy] = useState(false);
  const [predictMsg, setPredictMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Chat state
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatText, setChatText] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  // Ask state
  const [askQuestion, setAskQuestion] = useState('');
  const [askHistory, setAskHistory] = useState<Array<{ q: string; a: string }>>([]);
  const [askBusy, setAskBusy] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<any>(null);

  // Summary, reactions & admin ops
  const [latestSummary, setLatestSummary] = useState<SummaryMessage | null>(null);
  const [reactionBurst, setReactionBurst] = useState<string | null>(null);
  const [opsOpen, setOpsOpen] = useState(false);
  const [opsData, setOpsData] = useState<any>(null);
  const [simBusy, setSimBusy] = useState(false);
  const [simFeedback, setSimFeedback] = useState<string | null>(null);

  // Web push state (Phase 10b)
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushSubscribed, setPushSubscribed] = useState(false);

  const speechSupported = useMemo(
    () =>
      typeof window !== 'undefined' &&
      ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window),
    [],
  );

  const matchId = 'demo';
  const [snapshotLoaded, setSnapshotLoaded] = useState(false);
  const [snapshotSeq, setSnapshotSeq] = useState(0);
  const snapshotSeqRef = useRef(0);
  const scorecardRef = useRef<ScorecardData | null>(scorecard);
  const refetchThrottleRef = useRef(createRefetchThrottle(REFETCH_MIN_INTERVAL_MS));

  useEffect(() => {
    scorecardRef.current = scorecard;
  }, [scorecard]);

  const fetchMatchAndScorecard = useCallback(async (): Promise<MatchSummary | null> => {
    try {
      const [mRes, scRes] = await Promise.all([
        apiRequest<{ matches: MatchSummary[] }>('/api/matches'),
        apiRequest<ScorecardData>(`/api/matches/${matchId}/scorecard`),
      ]);
      const found = mRes.matches.find((m) => m.id === matchId) ?? mRes.matches[0] ?? null;
      setMatch(found);
      setScorecard(scRes);
      if (scRes.winProbabilityHistory?.length) {
        setWinProbHistory(scRes.winProbabilityHistory.slice(-120));
      }
      setScorecardOfflineAt(null);
      setLoadError(null);
      try {
        localStorage.setItem(STORAGE_SCORECARD, JSON.stringify(scRes));
      } catch {
        // ignore storage quota
      }
      if (scRes.summaries.length > 0) {
        const last = scRes.summaries[scRes.summaries.length - 1];
        setLatestSummary({
          type: 'summary',
          matchId,
          cycle: scRes.cycle,
          innings: last.innings as 1 | 2,
          highlights: last.highlights,
          text: last.text,
        });
      }
      return found;
    } catch (err) {
      if (!navigator.onLine && scorecardRef.current) {
        setScorecardOfflineAt(scorecardRef.current.updatedAt);
      } else {
        setLoadError(friendlyErrorMessage(err));
      }
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchLeaderboard = useCallback(async () => {
    try {
      const res = await apiRequest<{ leaderboard: LeaderboardEntry[] }>(
        `/api/matches/${matchId}/leaderboard`,
      );
      setLeaderboard(res.leaderboard);
    } catch {
      // ignore
    }
  }, []);

  const fetchMyPredictions = useCallback(async () => {
    if (!token) {
      setMyPredictions([]);
      return;
    }
    try {
      const res = await apiRequest<{ predictions: MyPrediction[] }>(
        `/api/matches/${matchId}/predictions/me`,
        { token },
      );
      setMyPredictions(res.predictions);
    } catch {
      // ignore
    }
  }, [token]);

  const fetchChat = useCallback(async () => {
    try {
      const res = await apiRequest<{ messages: ChatMessage[] }>(
        `/api/matches/${matchId}/chat?limit=50`,
      );
      setChatMessages(res.messages);
    } catch {
      // ignore
    }
  }, []);

  // Initial load: load snapshot FIRST, fetch only recent balls, THEN connect WebSocket with since=match.lastSeq
  useEffect(() => {
    const savedSeq = Number(localStorage.getItem(STORAGE_LAST_SEQ) ?? 0);

    void (async () => {
      const [found] = await Promise.all([
        fetchMatchAndScorecard(),
        fetchLeaderboard(),
        fetchChat(),
      ]);
      const latestSeq = found?.lastSeq ?? 0;
      snapshotSeqRef.current = latestSeq;
      setSnapshotSeq(latestSeq);

      try {
        const recentSince = computeRecentSince(latestSeq, RECENT_BALLS_LIMIT);
        const recent = await apiRequest<{ balls: BallMessage[] }>(
          `/api/matches/${matchId}/balls?since=${recentSince}`,
        );
        setBalls(recent.balls.slice(-RECENT_BALLS_LIMIT).reverse());
        if (savedSeq > 0 && latestSeq > savedSeq) {
          const cu = await apiRequest<{ ballsCount: number; runs: number; wickets: number }>(
            `/api/matches/${matchId}/catchup?since=${savedSeq}`,
          );
          if (cu.ballsCount > 0) setCatchup(cu);
        }
      } catch {
        // ignore
      }
      try {
        const keyInfo = await apiRequest<{ enabled: boolean; publicKey: string | null }>(
          '/api/push/vapid-key',
        );
        setPushEnabled(keyInfo.enabled);
      } catch {
        // ignore
      }
      setSnapshotLoaded(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void fetchMyPredictions();
  }, [fetchMyPredictions]);

  const handleBall = useCallback(
    (ball: BallMessage) => {
      try {
        localStorage.setItem(STORAGE_LAST_SEQ, String(ball.seq));
      } catch {
        // ignore
      }

      setBalls((prev) => {
        if (prev.some((b) => b.seq === ball.seq)) return prev;
        return [ball, ...prev].slice(0, 50);
      });

      if (ball.winProbability) {
        setWinProbHistory((prev) => {
          if (prev.some((p) => p.seq === ball.seq)) return prev;
          return [
            ...prev,
            {
              seq: ball.seq,
              innings: ball.innings,
              overLabel: ball.score.overs,
              teamA: ball.winProbability!.teamA,
              teamB: ball.winProbability!.teamB,
            },
          ].slice(-120);
        });
      }

      setMatch((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          cycle: ball.cycle,
          lastSeq: Math.max(prev.lastSeq, ball.seq),
          innings: ball.innings,
          battingTeam: ball.score.battingTeam,
          bowlingTeam: ball.score.bowlingTeam,
          runs: ball.score.runs,
          wickets: ball.score.wickets,
          overs: ball.score.overs,
          runRate: ball.score.runRate,
          target: ball.score.target,
          winProbability: ball.winProbability ?? prev.winProbability,
        };
      });

      // Accessibility announcements for wickets, boundaries, and over completions
      if (ball.wicket.isWicket) {
        setAnnouncement(
          `Wicket! ${ball.wicket.batter ?? ball.batter} out off ${ball.bowler}. Score ${ball.score.runs} for ${ball.score.wickets}.`,
        );
      } else if (ball.runs === 6 && !ball.extras.type) {
        setAnnouncement(`Six! ${ball.batter} hits a six. Score ${ball.score.runs} for ${ball.score.wickets}.`);
      } else if (ball.runs === 4 && !ball.extras.type) {
        setAnnouncement(`Four! ${ball.batter} hits a four. Score ${ball.score.runs} for ${ball.score.wickets}.`);
      } else if (ball.score.overs.endsWith('.0') && !ball.extras.type) {
        setAnnouncement(
          `End of over ${ball.over}. Score ${ball.score.runs} for ${ball.score.wickets}.`,
        );
      }

      // Refresh openPrediction & scorecard at most once every 2 s, NEVER for old replayed balls
      if (
        (ball.wicket.isWicket || ball.score.overs.endsWith('.0') || ball.ball === 1) &&
        refetchThrottleRef.current.shouldRefetch(ball.seq, snapshotSeqRef.current, Date.now())
      ) {
        void fetchMatchAndScorecard();
      }
    },
    [fetchMatchAndScorecard],
  );

  const handleWsEvent = useCallback(
    (evt: WsEvent) => {
      if (evt.type === 'commentary') {
        setBalls((prev) =>
          prev.map((b) => (b.seq === evt.seq ? { ...b, commentary: evt.text } : b)),
        );
      } else if (evt.type === 'chat') {
        setChatMessages((prev) => {
          if (prev.some((m) => m.id === evt.id)) return prev;
          return [...prev, evt].slice(-100);
        });
      } else if (evt.type === 'leaderboard') {
        setLeaderboard(evt.leaderboard);
        void fetchMyPredictions();
      } else if (evt.type === 'prediction_result') {
        void fetchMyPredictions();
        void fetchLeaderboard();
      } else if (evt.type === 'summary') {
        setLatestSummary(evt);
        void fetchMatchAndScorecard();
      } else if (evt.type === 'reaction') {
        setReactionBurst(`${evt.emoji} ${evt.count}`);
        window.setTimeout(() => setReactionBurst(null), 1600);
      }
    },
    [fetchLeaderboard, fetchMatchAndScorecard, fetchMyPredictions],
  );

  const { status: wsStatus } = useMatchSocket({
    matchId,
    initialSeq: snapshotSeq,
    enabled: snapshotLoaded,
    onBall: handleBall,
    onEvent: handleWsEvent,
  });

  const handleAuthSuccess = (newToken: string, newUser: User) => {
    setToken(newToken);
    setUser(newUser);
    try {
      localStorage.setItem(STORAGE_TOKEN, newToken);
      localStorage.setItem(STORAGE_USER, JSON.stringify(newUser));
    } catch {
      // ignore
    }
  };

  const handleLogout = () => {
    setToken(null);
    setUser(null);
    setMyPredictions([]);
    try {
      localStorage.removeItem(STORAGE_TOKEN);
      localStorage.removeItem(STORAGE_USER);
    } catch {
      // ignore
    }
  };

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setActiveTab(TABS[(idx + 1) % TABS.length].id);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setActiveTab(TABS[(idx - 1 + TABS.length) % TABS.length].id);
    }
  };

  const submitPrediction = async (bucket: '0-5' | '6-10' | '11+') => {
    if (!token) {
      setAuthOpen(true);
      return;
    }
    const open = match?.openPrediction;
    if (!open) return;
    setPredictBusy(true);
    setPredictMsg(null);
    try {
      await apiRequest(`/api/matches/${matchId}/predictions`, {
        method: 'POST',
        token,
        body: { innings: open.innings, over: open.over, bucket },
      });
      setPredictMsg({
        kind: 'ok',
        text: `Locked in "${bucket}" for innings ${open.innings}, over ${open.over}.`,
      });
      await fetchMyPredictions();
    } catch (err) {
      setPredictMsg({ kind: 'err', text: friendlyErrorMessage(err) });
    } finally {
      setPredictBusy(false);
    }
  };

  const submitChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      setAuthOpen(true);
      return;
    }
    const trimmed = chatText.trim();
    if (!trimmed) return;
    setChatBusy(true);
    setChatError(null);
    try {
      await apiRequest(`/api/matches/${matchId}/chat`, {
        method: 'POST',
        token,
        body: { text: trimmed },
      });
      setChatText('');
    } catch (err) {
      setChatError(friendlyErrorMessage(err));
    } finally {
      setChatBusy(false);
    }
  };

  const submitAsk = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!token) {
      setAuthOpen(true);
      return;
    }
    const q = askQuestion.trim();
    if (!q) return;
    setAskBusy(true);
    setAskError(null);
    try {
      const res = await apiRequest<{ answer: string }>(`/api/matches/${matchId}/ask`, {
        method: 'POST',
        token,
        body: { question: q },
      });
      setAskHistory((prev) => [{ q, a: res.answer }, ...prev].slice(0, 15));
      setAskQuestion('');
    } catch (err) {
      setAskError(friendlyErrorMessage(err));
    } finally {
      setAskBusy(false);
    }
  };

  const toggleVoiceInput = () => {
    if (!speechSupported) return;
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const rec = new SR();
    rec.lang = 'en-IN';
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.onresult = (evt: any) => {
      const transcript = Array.from(evt.results)
        .map((r: any) => r[0]?.transcript ?? '')
        .join('');
      setAskQuestion(transcript);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const triggerSimulate = async (count: number) => {
    if (!token) return;
    setSimBusy(true);
    setSimFeedback(null);
    try {
      const res = await apiRequest<{ simulated: number; lastSeq: number }>(
        `/api/matches/${matchId}/simulate`,
        { method: 'POST', token, body: { balls: count } },
      );
      setSimFeedback(`Bowled ${res.simulated} ball(s).`);
      await fetchMatchAndScorecard();
    } catch (err) {
      setSimFeedback(friendlyErrorMessage(err));
    } finally {
      setSimBusy(false);
    }
  };

  const toggleOpsPanel = async () => {
    if (!token) return;
    if (opsOpen) {
      setOpsOpen(false);
      return;
    }
    try {
      const data = await apiRequest('/api/admin/ops', { token });
      setOpsData(data);
      setOpsOpen(true);
    } catch (err) {
      setSimFeedback(friendlyErrorMessage(err));
    }
  };

  const sendReaction = async (emoji: '🔥' | '6️⃣' | '💥' | '👏') => {
    try {
      await apiRequest(`/api/matches/${matchId}/reactions`, {
        method: 'POST',
        token,
        body: { emoji },
      });
    } catch {
      // ignore reaction rate limit silently
    }
  };

  const togglePush = async () => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
    try {
      const reg = await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      if (existing) {
        await apiRequest('/api/push/unsubscribe', {
          method: 'POST',
          body: { endpoint: existing.endpoint },
        });
        await existing.unsubscribe();
        setPushSubscribed(false);
        return;
      }
      const keyRes = await apiRequest<{ enabled: boolean; publicKey: string | null }>(
        '/api/push/vapid-key',
      );
      if (!keyRes.enabled || !keyRes.publicKey) return;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyRes.publicKey,
      });
      await apiRequest('/api/push/subscribe', {
        method: 'POST',
        token,
        body: sub.toJSON(),
      });
      setPushSubscribed(true);
    } catch {
      // ignore
    }
  };

  const streak = useMemo(() => {
    let s = 0;
    for (const p of myPredictions.filter((x) => x.scored && !x.voided)) {
      if (p.isCorrect) s += 1;
      else break;
    }
    return s;
  }, [myPredictions]);

  const activeInnings = useMemo(() => {
    if (!scorecard) return null;
    return scorecard.currentInnings === 2 ? scorecard.innings2 : scorecard.innings1;
  }, [scorecard]);

  const headerScore = useMemo<HeaderScoreModel | null>(() => {
    const srcMatch = match;
    const srcSc = scorecard;
    if (!srcMatch && !srcSc) return null;

    const inn1 = srcSc?.innings1 ?? null;
    const inn2 = srcSc?.innings2 ?? null;
    const isInn2 = (srcMatch?.innings ?? srcSc?.currentInnings ?? 1) === 2;
    const runs = srcMatch?.runs ?? (isInn2 ? inn2?.runs : inn1?.runs) ?? 0;
    const wickets = srcMatch?.wickets ?? (isInn2 ? inn2?.wickets : inn1?.wickets) ?? 0;
    const overs = srcMatch?.overs ?? (isInn2 ? inn2?.overs : inn1?.overs) ?? '0.0';
    const runRate = srcMatch?.runRate ?? (isInn2 ? inn2?.runRate : inn1?.runRate) ?? 0;
    const target = srcMatch?.target ?? srcSc?.target ?? null;
    const legalBalls = parseBallsFromOvers(overs);
    const ballsLeft = isInn2 && target !== null ? Math.max(0, 120 - legalBalls) : null;
    const needRuns = isInn2 && target !== null ? Math.max(0, target - runs) : null;
    const requiredRate =
      isInn2 && target !== null && ballsLeft !== null && ballsLeft > 0 && needRuns !== null
        ? Math.round((needRuns / ballsLeft) * 6 * 100) / 100
        : null;

    return {
      battingTeam: srcMatch?.battingTeam ?? (isInn2 ? 'Royal Challengers Bengaluru' : 'Mumbai Indians'),
      bowlingTeam: srcMatch?.bowlingTeam ?? (isInn2 ? 'Mumbai Indians' : 'Royal Challengers Bengaluru'),
      runs,
      wickets,
      overs,
      runRate,
      target,
      requiredRate,
      needRuns,
      ballsLeft,
      resultText: srcMatch?.resultText ?? srcSc?.resultText ?? null,
      winProbability: srcMatch?.winProbability ?? srcSc?.winProbability ?? null,
      offlineUpdatedAt:
        scorecardOfflineAt || (!srcMatch && srcSc && !navigator.onLine ? srcSc.updatedAt : null),
      inn1Score: inn1
        ? { short: 'MI', score: `${inn1.runs}/${inn1.wickets}`, overs: inn1.overs }
        : isInn2
        ? null
        : { short: 'MI', score: `${runs}/${wickets}`, overs },
      inn2Score:
        inn2 && (inn2.legalBalls > 0 || inn2.runs > 0 || isInn2)
          ? { short: 'RCB', score: `${isInn2 ? runs : inn2.runs}/${isInn2 ? wickets : inn2.wickets}`, overs: isInn2 ? overs : inn2.overs }
          : null,
    };
  }, [match, scorecard, scorecardOfflineAt]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50">
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      <ScoreHeader
        headerScore={headerScore}
        scorecard={scorecard}
        loading={loading}
        wsStatus={wsStatus}
        user={user}
        pushEnabled={pushEnabled}
        pushSubscribed={pushSubscribed}
        tabs={TABS}
        activeTab={activeTab}
        offlineLabel="Offline — last updated at"
        onSelectTab={setActiveTab}
        onTabKeyDown={handleTabKeyDown}
        onTogglePush={() => void togglePush()}
        onOpenAuth={() => setAuthOpen(true)}
        onLogout={handleLogout}
      />

      <main className="mx-auto max-w-5xl px-3 py-3 sm:px-4">
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
          {/* Primary Column */}
          <div className="min-w-0 space-y-3">
            {loadError && (
              <div role="alert" className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-100">
                <span>{loadError}</span>
                <button
                  type="button"
                  onClick={() => void fetchMatchAndScorecard()}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 font-medium text-white"
                >
                  <RefreshCw className="h-3 w-3" /> Retry
                </button>
              </div>
            )}

            {wsStatus === 'reconnecting' && (
              <div role="status" className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                Reconnecting to live feed… missed balls will replay automatically in order.
              </div>
            )}

            {catchup && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-100">
                <span>
                  <strong>Since you left:</strong> {catchup.runs} runs, {catchup.wickets} wicket
                  {catchup.wickets === 1 ? '' : 's'} ({catchup.ballsCount} balls replayed).
                </span>
                <button
                  type="button"
                  onClick={() => setCatchup(null)}
                  className="rounded px-2 py-0.5 text-emerald-300 hover:bg-emerald-900/50"
                >
                  Dismiss
                </button>
              </div>
            )}

            {user?.role === 'admin' && (
              <AdminBar
                simBusy={simBusy}
                simFeedback={simFeedback}
                opsOpen={opsOpen}
                opsData={opsData}
                onSimulate={(c) => void triggerSimulate(c)}
                onToggleOps={() => void toggleOpsPanel()}
              />
            )}

            {activeTab === 'live' && (
              <LiveTab
                activeInnings={activeInnings}
                balls={balls}
                loading={loading}
                latestSummary={latestSummary}
                winProbHistory={winProbHistory}
                reactionBurst={reactionBurst}
                onReaction={(em) => void sendReaction(em)}
              />
            )}

            {activeTab === 'scorecard' && (
              <ScorecardTab scorecard={scorecard} scorecardOfflineAt={scorecardOfflineAt} />
            )}

            {activeTab === 'info' && <MatchInfoTab matchId={matchId} />}

            {activeTab === 'predict' && (
              <PredictTab
                match={match}
                user={user}
                myPredictions={myPredictions}
                leaderboard={leaderboard}
                predictBusy={predictBusy}
                predictMsg={predictMsg}
                streak={streak}
                onSubmit={(b) => void submitPrediction(b)}
                onOpenAuth={() => setAuthOpen(true)}
              />
            )}

            {activeTab === 'chat' && (
              <ChatTab
                messages={chatMessages}
                user={user}
                text={chatText}
                busy={chatBusy}
                error={chatError}
                onTextChange={setChatText}
                onSubmit={submitChat}
                onOpenAuth={() => setAuthOpen(true)}
              />
            )}

            {activeTab === 'ask' && (
              <AskTab
                user={user}
                question={askQuestion}
                history={askHistory}
                busy={askBusy}
                error={askError}
                listening={listening}
                speechSupported={speechSupported}
                onQuestionChange={setAskQuestion}
                onToggleVoice={toggleVoiceInput}
                onSubmit={submitAsk}
                onOpenAuth={() => setAuthOpen(true)}
              />
            )}
          </div>

          {/* Desktop Sidebar */}
          <aside className="hidden space-y-3 lg:block">
            <WinProbChart points={winProbHistory} />

            <section className="rounded-xl border border-slate-800 bg-slate-900 p-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Leaderboard
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('predict')}
                  className="text-[11px] text-emerald-400 hover:underline"
                >
                  Predict
                </button>
              </div>
              {leaderboard.length === 0 ? (
                <p className="mt-2 text-xs text-slate-400">
                  No scored predictions yet.
                </p>
              ) : (
                <ol className="mt-2 divide-y divide-slate-800 text-xs">
                  {leaderboard.slice(0, 5).map((entry) => (
                    <li key={entry.userId} className="flex items-center justify-between py-1.5">
                      <span className="truncate text-slate-200">
                        <strong className="mr-1.5 font-mono text-emerald-400">#{entry.rank}</strong>
                        {entry.name}
                      </span>
                      <span className="font-mono font-semibold text-white">{entry.points}</span>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </aside>
        </div>
      </main>

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onSuccess={handleAuthSuccess}
      />
    </div>
  );
}
