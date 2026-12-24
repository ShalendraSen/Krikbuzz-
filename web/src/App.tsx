import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bell,
  BellOff,
  Flame,
  LogIn,
  LogOut,
  MessageSquare,
  Mic,
  MicOff,
  Play,
  RefreshCw,
  Send,
  Shield,
  Sparkles,
  Trophy,
  Wifi,
  WifiOff,
  ClipboardList,
} from 'lucide-react';
import { apiRequest, friendlyErrorMessage } from './api';
import { AuthModal } from './components/AuthModal';
import { OverCharts } from './components/Charts';
import { useMatchSocket } from './hooks/useMatchSocket';
import { computeRecentSince, createRefetchThrottle, RECENT_BALLS_LIMIT, REFETCH_MIN_INTERVAL_MS } from './matchSync';
import type {
  BallMessage,
  ChatMessage,
  LeaderboardEntry,
  MatchSummary,
  MyPrediction,
  ScorecardData,
  SummaryMessage,
  User,
  WsEvent,
} from './types';

type TabId = 'live' | 'scorecard' | 'predict' | 'chat' | 'ask';

const TABS: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'live', label: 'Live', icon: Activity },
  { id: 'scorecard', label: 'Scorecard', icon: ClipboardList },
  { id: 'predict', label: 'Predict', icon: Trophy },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'ask', label: 'Ask', icon: Sparkles },
];

const BUCKETS: Array<'0-5' | '6-10' | '11+'> = ['0-5', '6-10', '11+'];
const REACTIONS = ['🔥', '6️⃣', '💥', '👏'] as const;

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

function ballChipStyle(ball: BallMessage): string {
  if (ball.wicket.isWicket) return 'bg-rose-600 text-white';
  if (ball.extras.type) return 'bg-amber-500/20 text-amber-200 border border-amber-500/40';
  if (ball.runs === 6) return 'bg-emerald-500 text-stadium-950 font-bold';
  if (ball.runs === 4) return 'bg-sky-500 text-white font-bold';
  if (ball.runs === 0) return 'bg-stadium-800 text-emerald-200/70';
  return 'bg-stadium-700 text-white';
}

function ballChipLabel(ball: BallMessage): string {
  if (ball.wicket.isWicket) return 'W';
  if (ball.extras.type === 'wide') return `${ball.extras.runs > 1 ? ball.extras.runs : ''}Wd`;
  if (ball.extras.type === 'no_ball') return `${ball.runs > 1 ? ball.runs : ''}Nb`;
  if (ball.extras.type === 'bye') return `${ball.extras.runs}B`;
  if (ball.extras.type === 'leg_bye') return `${ball.extras.runs}Lb`;
  return String(ball.runs);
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

  // Summary & reactions & ops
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

  const { status: wsStatus, lastSeq } = useMatchSocket({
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
        {
          method: 'POST',
          token,
          body: { balls: count },
        },
      );
      setSimFeedback(`Bowled ${res.simulated} ball(s) (seq #${res.lastSeq}).`);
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

  const sendReaction = async (emoji: (typeof REACTIONS)[number]) => {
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

  // Current over prediction status & streak
  const openPred = match?.openPrediction;
  const openPredMine = openPred
    ? myPredictions.find((p) => p.innings === openPred.innings && p.over === openPred.over)
    : undefined;

  const streak = useMemo(() => {
    let s = 0;
    for (const p of myPredictions.filter((x) => x.scored && !x.voided)) {
      if (p.isCorrect) s += 1;
      else break;
    }
    return s;
  }, [myPredictions]);

  const headerScore = useMemo(() => {
    if (match) {
      return {
        battingTeam: match.battingTeam,
        bowlingTeam: match.bowlingTeam,
        cycle: match.cycle,
        runs: match.runs,
        wickets: match.wickets,
        overs: match.overs,
        runRate: match.runRate,
        target: match.target,
        lastSeq: lastSeq || match.lastSeq,
        offlineUpdatedAt: scorecardOfflineAt,
      };
    }
    if (scorecard) {
      const inn = scorecard.currentInnings === 2 ? scorecard.innings2 : scorecard.innings1;
      return {
        battingTeam: inn.battingTeam,
        bowlingTeam: inn.bowlingTeam,
        cycle: scorecard.cycle,
        runs: inn.runs,
        wickets: inn.wickets,
        overs: inn.overs,
        runRate: inn.runRate,
        target: scorecard.target,
        lastSeq: scorecard.lastSeq,
        offlineUpdatedAt: scorecardOfflineAt || (!navigator.onLine ? scorecard.updatedAt : null),
      };
    }
    return null;
  }, [match, scorecard, lastSeq, scorecardOfflineAt]);

  return (
    <div className="min-h-screen bg-stadium-950 text-emerald-50">
      {/* Screen-reader live region for wickets, boundaries & over completions */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {/* Sticky Scoreboard */}
      <header className="sticky top-0 z-30 border-b border-emerald-900/70 bg-stadium-950/95 backdrop-blur">
        <div className="mx-auto max-w-3xl px-3 py-2.5 sm:px-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-xs font-extrabold text-white">
                KB
              </span>
              <h1 className="truncate text-sm font-bold text-white sm:text-base">
                Krikbuzz Live
              </h1>
              <span className="hidden rounded-full border border-emerald-700/60 bg-stadium-900 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-emerald-300 sm:inline-block">
                Simulated match
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  wsStatus === 'live'
                    ? 'bg-emerald-500/20 text-emerald-300'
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
                  onClick={() => void togglePush()}
                  aria-label={pushSubscribed ? 'Disable wicket push alerts' : 'Enable wicket push alerts'}
                  className="rounded-lg border border-emerald-900 bg-stadium-900 p-1.5 text-emerald-200 hover:bg-stadium-800"
                >
                  {pushSubscribed ? <Bell className="h-4 w-4 text-emerald-400" /> : <BellOff className="h-4 w-4" />}
                </button>
              )}
              {user ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-900 bg-stadium-900 px-2.5 py-1.5 text-xs font-medium text-emerald-100 hover:bg-stadium-800"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="max-w-[70px] truncate">{user.name}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setAuthOpen(true)}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  Sign in
                </button>
              )}
            </div>
          </div>

          {/* Score line (falls back to cached scorecard offline) */}
          {headerScore ? (
            <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2 rounded-xl border border-emerald-900/50 bg-stadium-900 px-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-xs text-emerald-200/80">
                  {headerScore.battingTeam} vs {headerScore.bowlingTeam} · Cycle #{headerScore.cycle}
                </p>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <span className="font-mono text-2xl font-extrabold tracking-tight text-white">
                    {headerScore.runs}/{headerScore.wickets}
                  </span>
                  <span className="font-mono text-xs text-emerald-300">({headerScore.overs} ov)</span>
                  <span className="text-xs text-emerald-200/70">RR {headerScore.runRate}</span>
                </div>
                {headerScore.offlineUpdatedAt && (
                  <p className="mt-0.5 text-[11px] text-amber-300">
                    Offline — last updated at {new Date(headerScore.offlineUpdatedAt).toLocaleTimeString()}
                  </p>
                )}
              </div>
              <div className="text-right text-[11px] text-emerald-200/80">
                {headerScore.target !== null && (
                  <p className="font-semibold text-amber-300">Target {headerScore.target}</p>
                )}
                <p className="font-mono text-emerald-300/70">seq #{headerScore.lastSeq}</p>
              </div>
            </div>
          ) : loading ? (
            <div className="mt-2 h-14 animate-pulse rounded-xl bg-stadium-900" />
          ) : null}

          {/* Tabs (keyboard navigable with ArrowLeft / ArrowRight) */}
          <nav
            role="tablist"
            aria-label="Match sections"
            className="mt-2 grid grid-cols-5 gap-1"
          >
            {TABS.map((t, idx) => {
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
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  onClick={() => setActiveTab(t.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[11px] font-medium transition ${
                    selected
                      ? 'bg-emerald-600 text-white'
                      : 'bg-stadium-900/70 text-emerald-200/75 hover:bg-stadium-800 hover:text-white'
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

      <main className="mx-auto max-w-3xl space-y-3 px-3 py-3 sm:px-4">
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

        {/* Admin controls */}
        {user?.role === 'admin' && (
          <section className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-stadium-900 p-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
              <Shield className="h-4 w-4" /> Admin Controls
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={simBusy}
                onClick={() => void triggerSimulate(1)}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-60"
              >
                <Play className="h-3 w-3" /> Simulate 1
              </button>
              <button
                type="button"
                disabled={simBusy}
                onClick={() => void triggerSimulate(6)}
                className="rounded-lg bg-amber-700/80 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-600 disabled:opacity-60"
              >
                Simulate 6
              </button>
              <button
                type="button"
                onClick={() => void toggleOpsPanel()}
                className="rounded-lg border border-amber-500/40 px-2.5 py-1 text-xs font-medium text-amber-200 hover:bg-stadium-800"
              >
                {opsOpen ? 'Hide Ops' : 'Ops'}
              </button>
            </div>
            {simFeedback && <p className="w-full text-[11px] text-amber-200/90">{simFeedback}</p>}
            {opsOpen && opsData && (
              <div className="grid w-full grid-cols-2 gap-2 rounded-lg bg-stadium-950 p-2.5 text-[11px] sm:grid-cols-4">
                <div>
                  <span className="text-emerald-300/60">Fans</span>
                  <p className="font-mono font-bold text-white">{opsData.ws?.connectedClients ?? 0}</p>
                </div>
                <div>
                  <span className="text-emerald-300/60">Broadcast</span>
                  <p className="font-mono font-bold text-white">{opsData.ws?.lastBroadcastMs ?? 0}ms</p>
                </div>
                <div>
                  <span className="text-emerald-300/60">AI Calls</span>
                  <p className="font-mono font-bold text-white">
                    {opsData.llm?.callsToday ?? 0}/{opsData.llm?.dailyLimit ?? 500}
                  </p>
                </div>
                <div>
                  <span className="text-emerald-300/60">Uptime</span>
                  <p className="font-mono font-bold text-white">{opsData.uptimeSeconds ?? 0}s</p>
                </div>
              </div>
            )}
          </section>
        )}

        {/* TAB 1: LIVE */}
        {activeTab === 'live' && (
          <div id="panel-live" role="tabpanel" aria-labelledby="tab-live" className="space-y-3">
            {/* Emoji reaction strip */}
            <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-900/50 bg-stadium-900 px-3 py-2">
              <div className="flex items-center gap-1.5">
                {REACTIONS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => void sendReaction(em)}
                    aria-label={`Send reaction ${em}`}
                    className="rounded-lg border border-emerald-900 bg-stadium-950 px-2.5 py-1 text-sm hover:bg-stadium-800"
                  >
                    {em}
                  </button>
                ))}
              </div>
              {reactionBurst && (
                <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-bold text-emerald-300">
                  {reactionBurst}
                </span>
              )}
            </div>

            {latestSummary && (
              <section className="rounded-xl border border-emerald-600/40 bg-emerald-950/40 p-3">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  Innings {latestSummary.innings} Summary
                </h2>
                <p className="mt-1 text-sm text-emerald-50">{latestSummary.text}</p>
              </section>
            )}

            {/* Recent balls strip */}
            {balls.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {balls.slice(0, 12).map((b) => (
                  <span
                    key={b.seq}
                    title={`${Math.max(0, b.over - 1)}.${b.ball}${b.extras.type === 'wide' ? ' (wd)' : b.extras.type === 'no_ball' ? ' (nb)' : ''} ${b.batter}`}
                    className={`inline-flex h-8 min-w-[2rem] shrink-0 items-center justify-center rounded-full px-1.5 font-mono text-xs ${ballChipStyle(b)}`}
                  >
                    {ballChipLabel(b)}
                  </span>
                ))}
              </div>
            )}

            {/* Commentary feed */}
            <section className="rounded-xl border border-emerald-900/50 bg-stadium-900">
              <div className="border-b border-emerald-900/50 px-3 py-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  Ball-by-ball Commentary
                </h2>
              </div>
              {loading && balls.length === 0 ? (
                <div className="space-y-2 p-3">
                  <div className="h-12 animate-pulse rounded-lg bg-stadium-800" />
                  <div className="h-12 animate-pulse rounded-lg bg-stadium-800" />
                </div>
              ) : balls.length === 0 ? (
                <p className="p-4 text-center text-sm text-emerald-200/70">
                  Waiting for the first ball of the match…
                </p>
              ) : (
                <ul className="divide-y divide-emerald-900/40">
                  {balls.slice(0, 25).map((b) => (
                    <li key={b.seq} className="flex items-start gap-2.5 p-3">
                      <span
                        className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-[11px] ${ballChipStyle(b)}`}
                      >
                        {ballChipLabel(b)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-emerald-300/80">
                          <span className="font-mono font-semibold">
                            {Math.max(0, b.over - 1)}.{b.ball}
                            {b.extras.type === 'wide'
                              ? ' (wd)'
                              : b.extras.type === 'no_ball'
                              ? ' (nb)'
                              : ''}{' '}
                            · {b.batter}
                          </span>
                          <span className="font-mono">
                            {b.score.runs}/{b.score.wickets}
                          </span>
                        </div>
                        <p className="mt-0.5 text-sm leading-snug text-emerald-50">{b.commentary}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}

        {/* TAB 2: SCORECARD */}
        {activeTab === 'scorecard' && (
          <div id="panel-scorecard" role="tabpanel" aria-labelledby="tab-scorecard" className="space-y-3">
            {scorecardOfflineAt && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                Offline — last updated at {new Date(scorecardOfflineAt).toLocaleTimeString()}
              </div>
            )}
            {!scorecard ? (
              <p className="rounded-xl bg-stadium-900 p-4 text-center text-sm text-emerald-200/70">
                Scorecard is loading…
              </p>
            ) : (
              <>
                <OverCharts
                  innings1Overs={scorecard.innings1.overSummaries}
                  innings2Overs={scorecard.innings2.overSummaries}
                  activeInnings={scorecard.currentInnings}
                />
                {[scorecard.innings1, scorecard.innings2].map((inn) => {
                  if (inn.innings === 2 && inn.legalBalls === 0 && inn.runs === 0) return null;
                  return (
                    <section
                      key={inn.innings}
                      className="overflow-hidden rounded-xl border border-emerald-900/50 bg-stadium-900"
                    >
                      <div className="flex items-center justify-between border-b border-emerald-900/50 bg-stadium-850 px-3 py-2">
                        <h2 className="text-sm font-bold text-white">
                          {inn.battingTeam} (Inn {inn.innings})
                        </h2>
                        <span className="font-mono text-sm font-bold text-emerald-300">
                          {inn.runs}/{inn.wickets} ({inn.overs})
                        </span>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-emerald-900/40 text-emerald-300/80">
                            <tr>
                              <th className="px-3 py-2">Batter</th>
                              <th className="px-2 py-2 text-right">R</th>
                              <th className="px-2 py-2 text-right">B</th>
                              <th className="px-2 py-2 text-right">4s</th>
                              <th className="px-2 py-2 text-right">6s</th>
                              <th className="px-3 py-2 text-right">SR</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-emerald-900/30">
                            {inn.batters.map((b) => (
                              <tr key={b.name}>
                                <td className="px-3 py-1.5">
                                  <span className="font-medium text-white">
                                    {b.name}
                                    {!b.out && b.name === inn.striker ? ' *' : ''}
                                  </span>
                                  <p className="text-[11px] text-emerald-200/60">
                                    {b.out ? b.dismissal : 'not out'}
                                  </p>
                                </td>
                                <td className="px-2 py-1.5 text-right font-mono font-bold text-white">
                                  {b.runs}
                                </td>
                                <td className="px-2 py-1.5 text-right font-mono text-emerald-200/80">
                                  {b.balls}
                                </td>
                                <td className="px-2 py-1.5 text-right font-mono text-emerald-200/80">
                                  {b.fours}
                                </td>
                                <td className="px-2 py-1.5 text-right font-mono text-emerald-200/80">
                                  {b.sixes}
                                </td>
                                <td className="px-3 py-1.5 text-right font-mono text-emerald-200/80">
                                  {b.strikeRate}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div className="border-t border-emerald-900/40 px-3 py-2 text-[11px] text-emerald-200/80">
                        Extras: <strong>{inn.extras.total}</strong> (wd {inn.extras.wides}, nb{' '}
                        {inn.extras.noBalls}, b {inn.extras.byes}, lb {inn.extras.legByes})
                      </div>

                      <div className="overflow-x-auto border-t border-emerald-900/40">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-emerald-900/40 text-emerald-300/80">
                            <tr>
                              <th className="px-3 py-2">Bowler</th>
                              <th className="px-2 py-2 text-right">O</th>
                              <th className="px-2 py-2 text-right">R</th>
                              <th className="px-2 py-2 text-right">W</th>
                              <th className="px-3 py-2 text-right">Econ</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-emerald-900/30">
                            {inn.bowlers.map((bw) => (
                              <tr key={bw.name}>
                                <td className="px-3 py-1.5 font-medium text-white">{bw.name}</td>
                                <td className="px-2 py-1.5 text-right font-mono">{bw.overs}</td>
                                <td className="px-2 py-1.5 text-right font-mono">
                                  {bw.runsConceded}
                                </td>
                                <td className="px-2 py-1.5 text-right font-mono font-bold text-emerald-300">
                                  {bw.wickets}
                                </td>
                                <td className="px-3 py-1.5 text-right font-mono">{bw.economy}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  );
                })}
              </>
            )}
          </div>
        )}

        {/* TAB 3: PREDICT */}
        {activeTab === 'predict' && (
          <div id="panel-predict" role="tabpanel" aria-labelledby="tab-predict" className="space-y-3">
            <section className="rounded-xl border border-emerald-900/50 bg-stadium-900 p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-white">Predict Next Over Runs</h2>
                  <p className="text-xs text-emerald-200/75">
                    10 pts exact · 3 pts adjacent bucket · 0 pts otherwise
                  </p>
                </div>
                {streak > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-1 text-xs font-bold text-amber-300">
                    <Flame className="h-3.5 w-3.5" /> {streak} streak
                  </span>
                )}
              </div>

              {openPred ? (
                <div className="mt-3 rounded-xl border border-emerald-800/60 bg-stadium-950 p-3">
                  <p className="text-xs text-emerald-300">
                    Open for prediction: <strong>Innings {openPred.innings}, Over {openPred.over}</strong>
                  </p>

                  {!user ? (
                    <button
                      type="button"
                      onClick={() => setAuthOpen(true)}
                      className="mt-3 w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500"
                    >
                      Sign in to place prediction
                    </button>
                  ) : openPredMine ? (
                    <p className="mt-2 rounded-lg bg-emerald-500/15 px-3 py-2 text-xs text-emerald-200">
                      Locked in: <strong>{openPredMine.bucket}</strong> runs for over {openPredMine.over}.
                    </p>
                  ) : (
                    <div className="mt-3 grid grid-cols-3 gap-2">
                      {BUCKETS.map((b) => (
                        <button
                          key={b}
                          type="button"
                          disabled={predictBusy}
                          onClick={() => void submitPrediction(b)}
                          className="rounded-xl border border-emerald-700 bg-stadium-850 py-3 font-mono text-sm font-bold text-white hover:bg-emerald-600 disabled:opacity-60"
                        >
                          {b}
                        </button>
                      ))}
                    </div>
                  )}

                  {predictMsg && (
                    <p
                      role="status"
                      className={`mt-2 rounded-lg px-3 py-2 text-xs ${
                        predictMsg.kind === 'ok'
                          ? 'bg-emerald-500/15 text-emerald-200'
                          : 'bg-rose-500/15 text-rose-200'
                      }`}
                    >
                      {predictMsg.text}
                    </p>
                  )}
                </div>
              ) : (
                <p className="mt-2 text-sm text-emerald-200/70">No open prediction right now.</p>
              )}
            </section>

            {/* My recent predictions */}
            {user && (
              <section className="rounded-xl border border-emerald-900/50 bg-stadium-900 p-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  My Predictions (Cycle #{match?.cycle ?? 1})
                </h3>
                {myPredictions.length === 0 ? (
                  <p className="mt-2 text-xs text-emerald-200/70">No predictions placed yet in this cycle.</p>
                ) : (
                  <ul className="mt-2 divide-y divide-emerald-900/40 text-xs">
                    {myPredictions.slice(0, 8).map((p) => (
                      <li key={p.id} className="flex items-center justify-between py-2">
                        <span>
                          Inn {p.innings} Over {p.over} · <strong className="font-mono">{p.bucket}</strong>
                        </span>
                        <span className="font-mono">
                          {p.voided
                            ? 'Void'
                            : p.scored
                            ? `${p.actualRuns} runs → +${p.points} pts`
                            : 'Pending'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {/* Leaderboard */}
            <section className="rounded-xl border border-emerald-900/50 bg-stadium-900 p-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                Leaderboard
              </h3>
              {leaderboard.length === 0 ? (
                <p className="mt-2 text-xs text-emerald-200/70">
                  No scored predictions yet. Points appear once an over completes.
                </p>
              ) : (
                <ol className="mt-2 divide-y divide-emerald-900/40 text-xs">
                  {leaderboard.map((entry) => (
                    <li key={entry.userId} className="flex items-center justify-between py-2">
                      <div className="flex items-center gap-2">
                        <span className="w-6 font-mono font-bold text-emerald-300">
                          #{entry.rank}
                        </span>
                        <span className="font-medium text-white">{entry.name}</span>
                      </div>
                      <div className="font-mono text-emerald-200">
                        <strong className="text-white">{entry.points}</strong> pts ({entry.correct}/
                        {entry.total})
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>
        )}

        {/* TAB 4: CHAT */}
        {activeTab === 'chat' && (
          <div id="panel-chat" role="tabpanel" aria-labelledby="tab-chat" className="space-y-3">
            <section className="flex flex-col rounded-xl border border-emerald-900/50 bg-stadium-900">
              <div className="border-b border-emerald-900/50 px-3 py-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  Fan Chat (Moderated)
                </h2>
              </div>
              <div className="max-h-96 min-h-[16rem] space-y-2 overflow-y-auto p-3">
                {chatMessages.length === 0 ? (
                  <p className="py-10 text-center text-xs text-emerald-200/70">
                    No messages yet. Say hello to fellow fans!
                  </p>
                ) : (
                  chatMessages.map((m) => (
                    <div key={m.id} className="rounded-lg bg-stadium-950 px-3 py-2">
                      <div className="flex items-baseline justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-emerald-300">{m.userName}</span>
                        <span className="text-emerald-200/50">
                          {new Date(m.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="mt-0.5 break-words text-sm text-emerald-50">{m.text}</p>
                    </div>
                  ))
                )}
              </div>
              <form onSubmit={submitChat} className="border-t border-emerald-900/50 p-2.5">
                {chatError && (
                  <p role="alert" className="mb-2 rounded-lg bg-rose-500/15 px-2.5 py-1.5 text-xs text-rose-200">
                    {chatError}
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
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                      placeholder="Write a message (1–200 chars)…"
                      className="min-w-0 flex-1 rounded-xl border border-emerald-900 bg-stadium-950 px-3 py-2 text-sm text-white placeholder-emerald-200/40"
                    />
                    <button
                      type="submit"
                      disabled={chatBusy || !chatText.trim()}
                      aria-label="Send chat message"
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-50"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setAuthOpen(true)}
                    className="w-full rounded-xl border border-emerald-700 bg-stadium-850 py-2 text-xs font-medium text-emerald-200 hover:bg-stadium-800"
                  >
                    Sign in to join fan chat
                  </button>
                )}
              </form>
            </section>
          </div>
        )}

        {/* TAB 5: ASK */}
        {activeTab === 'ask' && (
          <div id="panel-ask" role="tabpanel" aria-labelledby="tab-ask" className="space-y-3">
            <section className="rounded-xl border border-emerald-900/50 bg-stadium-900 p-3">
              <h2 className="text-sm font-bold text-white">Ask the Match</h2>
              <p className="mt-0.5 text-xs text-emerald-200/75">
                Grounded answers computed directly from live ball data.
              </p>

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {[
                  'What is the score?',
                  'Who is the top scorer?',
                  'Who is the top wicket taker?',
                  'Extras summary',
                ].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => setAskQuestion(prompt)}
                    className="rounded-full border border-emerald-800 bg-stadium-950 px-2.5 py-1 text-[11px] text-emerald-200 hover:bg-stadium-800"
                  >
                    {prompt}
                  </button>
                ))}
              </div>

              <form onSubmit={submitAsk} className="mt-3 space-y-2">
                {user ? (
                  <div className="flex items-center gap-2">
                    <label htmlFor="ask-input" className="sr-only">
                      Ask a match question
                    </label>
                    <input
                      id="ask-input"
                      type="text"
                      value={askQuestion}
                      onChange={(e) => setAskQuestion(e.target.value)}
                      placeholder="e.g. Runs in over 1?"
                      className="min-w-0 flex-1 rounded-xl border border-emerald-900 bg-stadium-950 px-3 py-2 text-sm text-white placeholder-emerald-200/40"
                    />
                    {speechSupported && (
                      <button
                        type="button"
                        onClick={toggleVoiceInput}
                        aria-label={listening ? 'Stop voice input' : 'Speak question'}
                        className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                          listening
                            ? 'border-rose-500 bg-rose-600 text-white'
                            : 'border-emerald-800 bg-stadium-950 text-emerald-200 hover:bg-stadium-800'
                        }`}
                      >
                        {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={askBusy || !askQuestion.trim()}
                      className="rounded-xl bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                    >
                      {askBusy ? '…' : 'Ask'}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setAuthOpen(true)}
                    className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500"
                  >
                    Sign in to ask questions
                  </button>
                )}

                {askError && (
                  <p role="alert" className="rounded-lg bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                    {askError}
                  </p>
                )}
              </form>

              <div className="mt-4 space-y-2">
                {askHistory.length === 0 ? (
                  <p className="text-center text-xs text-emerald-200/60">
                    Ask a question about scores, players, overs, boundaries, or extras.
                  </p>
                ) : (
                  askHistory.map((item, i) => (
                    <div key={i} className="rounded-xl border border-emerald-900/50 bg-stadium-950 p-3 text-xs">
                      <p className="font-semibold text-emerald-300">Q: {item.q}</p>
                      <p className="mt-1 text-sm text-emerald-50">{item.a}</p>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        )}
      </main>

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onSuccess={handleAuthSuccess}
      />
    </div>
  );
}
