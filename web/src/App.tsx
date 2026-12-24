import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  ClipboardList,
  Home,
  Info,
  LogIn,
  LogOut,
  MessageSquare,
  PieChart,
  RefreshCw,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { apiRequest, friendlyErrorMessage } from './api';
import { AdminBar } from './components/AdminBar';
import { AnalyticsTab } from './components/AnalyticsTab';
import { AskTab } from './components/AskTab';
import { AuthModal } from './components/AuthModal';
import { ChatTab } from './components/ChatTab';
import { HomeView } from './components/HomeView';
import { LiveTab } from './components/LiveTab';
import { MatchInfoTab } from './components/MatchInfoTab';
import { PredictTab } from './components/PredictTab';
import { ScoreHeader, type HeaderScoreModel } from './components/ScoreHeader';
import { ScorecardTab } from './components/ScorecardTab';
import { SeriesView } from './components/SeriesView';
import { StatsView } from './components/StatsView';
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
  CompetitionFixturesData,
  CompetitionSummary,
  LeaderboardEntry,
  MatchSummary,
  MyPrediction,
  ScorecardData,
  SummaryMessage,
  User,
  WinProbPoint,
  WsEvent,
} from './types';

type TopView = 'home' | 'series' | 'stats' | 'match';
type TabId = 'live' | 'scorecard' | 'analytics' | 'info' | 'predict' | 'chat' | 'ask';

const TABS: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'live', label: 'Live', icon: Activity },
  { id: 'scorecard', label: 'Scorecard', icon: ClipboardList },
  { id: 'analytics', label: 'Analytics', icon: PieChart },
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

  const [view, setView] = useState<TopView>('home');
  const [selectedCompId, setSelectedCompId] = useState('ipl-2027');
  const [matchId, setMatchId] = useState('demo');
  const [activeTab, setActiveTab] = useState<TabId>('live');

  // Top-level multi-match data
  const [allMatches, setAllMatches] = useState<MatchSummary[]>([]);
  const [competitions, setCompetitions] = useState<CompetitionSummary[]>([]);
  const [iplFixtures, setIplFixtures] = useState<CompetitionFixturesData | null>(null);
  const [seriesFixtures, setSeriesFixtures] = useState<CompetitionFixturesData | null>(null);

  // Selected match data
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

  // Web push state
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushSubscribed, setPushSubscribed] = useState(false);

  const speechSupported = useMemo(
    () =>
      typeof window !== 'undefined' &&
      ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window),
    [],
  );

  const [snapshotLoaded, setSnapshotLoaded] = useState(false);
  const [snapshotSeq, setSnapshotSeq] = useState(0);
  const snapshotSeqRef = useRef(0);
  const scorecardRef = useRef<ScorecardData | null>(scorecard);
  const refetchThrottleRef = useRef(createRefetchThrottle(REFETCH_MIN_INTERVAL_MS));

  useEffect(() => {
    scorecardRef.current = scorecard;
  }, [scorecard]);

  const fetchOverview = useCallback(async () => {
    try {
      const [mRes, cRes, iplF, serF] = await Promise.all([
        apiRequest<{ matches: MatchSummary[] }>('/api/matches'),
        apiRequest<{ competitions: CompetitionSummary[] }>('/api/competitions').catch(() => ({
          competitions: [],
        })),
        apiRequest<CompetitionFixturesData>('/api/competitions/ipl-2027/fixtures').catch(() => null),
        apiRequest<CompetitionFixturesData>('/api/competitions/ind-sl-2026/fixtures').catch(() => null),
      ]);
      setAllMatches(mRes.matches);
      setCompetitions(cRes.competitions);
      if (iplF) setIplFixtures(iplF);
      if (serF) setSeriesFixtures(serF);
      setLoadError(null);
      return mRes.matches;
    } catch (err) {
      if (!navigator.onLine && scorecardRef.current) {
        setScorecardOfflineAt(scorecardRef.current.updatedAt);
      } else {
        setLoadError(friendlyErrorMessage(err));
      }
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchMatchAndScorecard = useCallback(
    async (targetId = matchId): Promise<MatchSummary | null> => {
      try {
        const [mRes, scRes] = await Promise.all([
          apiRequest<{ matches: MatchSummary[] }>('/api/matches'),
          apiRequest<ScorecardData>(`/api/matches/${targetId}/scorecard`),
        ]);
        setAllMatches(mRes.matches);
        const found = mRes.matches.find((m) => m.id === targetId) ?? mRes.matches[0] ?? null;
        setMatch(found);
        setScorecard(scRes);
        if (scRes.winProbabilityHistory?.length) {
          setWinProbHistory(scRes.winProbabilityHistory.slice(-120));
        } else {
          setWinProbHistory([]);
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
            matchId: targetId,
            cycle: scRes.cycle,
            innings: last.innings as 1 | 2,
            highlights: last.highlights,
            text: last.text,
          });
        } else {
          setLatestSummary(null);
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
    },
    [matchId],
  );

  const fetchLeaderboard = useCallback(async (targetId = matchId) => {
    try {
      const res = await apiRequest<{ leaderboard: LeaderboardEntry[] }>(
        `/api/matches/${targetId}/leaderboard`,
      );
      setLeaderboard(res.leaderboard);
    } catch {
      // ignore
    }
  }, [matchId]);

  const fetchMyPredictions = useCallback(async (targetId = matchId) => {
    if (!token) {
      setMyPredictions([]);
      return;
    }
    try {
      const res = await apiRequest<{ predictions: MyPrediction[] }>(
        `/api/matches/${targetId}/predictions/me`,
        { token },
      );
      setMyPredictions(res.predictions);
    } catch {
      // ignore
    }
  }, [matchId, token]);

  const fetchChat = useCallback(async (targetId = matchId) => {
    try {
      const res = await apiRequest<{ messages: ChatMessage[] }>(
        `/api/matches/${targetId}/chat?limit=50`,
      );
      setChatMessages(res.messages);
    } catch {
      // ignore
    }
  }, [matchId]);

  // Initial load: load overview + default match snapshot first, THEN connect WS
  useEffect(() => {
    void fetchOverview();
    const timer = window.setInterval(() => {
      if (view === 'home') void fetchOverview();
    }, 6000);
    return () => window.clearInterval(timer);
  }, [fetchOverview, view]);

  useEffect(() => {
    setSnapshotLoaded(false);
    setBalls([]);
    setCatchup(null);
    setAskHistory([]);
    setPredictMsg(null);
    setChatError(null);
    refetchThrottleRef.current = createRefetchThrottle(REFETCH_MIN_INTERVAL_MS);

    const savedSeq = Number(localStorage.getItem(`${STORAGE_LAST_SEQ}_${matchId}`) ?? 0);

    void (async () => {
      const [found] = await Promise.all([
        fetchMatchAndScorecard(matchId),
        fetchLeaderboard(matchId),
        fetchChat(matchId),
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
        if (savedSeq > 0 && latestSeq > savedSeq && latestSeq - savedSeq < 200) {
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
  }, [matchId]);

  useEffect(() => {
    void fetchMyPredictions(matchId);
  }, [fetchMyPredictions, matchId]);

  const handleBall = useCallback(
    (ball: BallMessage) => {
      if (ball.matchId !== matchId) return;
      try {
        localStorage.setItem(`${STORAGE_LAST_SEQ}_${matchId}`, String(ball.seq));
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

      if (ball.wicket.isWicket) {
        setAnnouncement(
          `Wicket! ${ball.wicket.batter ?? ball.batter} out off ${ball.bowler}. Score ${ball.score.runs} for ${ball.score.wickets}.`,
        );
      } else if (ball.runs === 6 && !ball.extras.type) {
        setAnnouncement(`Six! ${ball.batter} hits a six. Score ${ball.score.runs} for ${ball.score.wickets}.`);
      } else if (ball.runs === 4 && !ball.extras.type) {
        setAnnouncement(`Four! ${ball.batter} hits a four. Score ${ball.score.runs} for ${ball.score.wickets}.`);
      } else if (ball.score.overs.endsWith('.0') && !ball.extras.type) {
        setAnnouncement(`End of over ${ball.over}. Score ${ball.score.runs} for ${ball.score.wickets}.`);
      }

      // Refetch match and scorecard at most once every 2 s, never for old replayed balls
      if (
        (ball.wicket.isWicket || ball.score.overs.endsWith('.0') || ball.ball === 1) &&
        refetchThrottleRef.current.shouldRefetch(ball.seq, snapshotSeqRef.current, Date.now())
      ) {
        void fetchMatchAndScorecard(matchId);
      }
    },
    [fetchMatchAndScorecard, matchId],
  );

  const handleWsEvent = useCallback(
    (evt: WsEvent) => {
      if (evt.matchId !== matchId) return;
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
        void fetchMyPredictions(matchId);
      } else if (evt.type === 'prediction_result') {
        void fetchMyPredictions(matchId);
        void fetchLeaderboard(matchId);
      } else if (evt.type === 'summary') {
        setLatestSummary(evt);
        void fetchMatchAndScorecard(matchId);
      } else if (evt.type === 'reaction') {
        setReactionBurst(`${evt.emoji} ${evt.count}`);
        window.setTimeout(() => setReactionBurst(null), 1600);
      }
    },
    [fetchLeaderboard, fetchMatchAndScorecard, fetchMyPredictions, matchId],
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

  const openMatch = (id: string) => {
    setMatchId(id);
    setActiveTab('live');
    setView('match');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openSeries = (compId: string) => {
    setSelectedCompId(compId);
    setView('series');
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
      await fetchMyPredictions(matchId);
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
      await fetchMatchAndScorecard(matchId);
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

    const teamAShort = srcMatch?.teamAShort ?? srcSc?.teamA?.shortName ?? 'Team A';
    const teamBShort = srcMatch?.teamBShort ?? srcSc?.teamB?.shortName ?? 'Team B';
    const teamAColor = srcMatch?.teamAChartColor ?? srcSc?.teamA?.chartColor ?? '#1264F5';
    const teamBColor = srcMatch?.teamBChartColor ?? srcSc?.teamB?.chartColor ?? '#EF4444';
    const teamAFlag = srcMatch?.teamAFlag ?? srcSc?.teamA?.flagCode ?? null;
    const teamBFlag = srcMatch?.teamBFlag ?? srcSc?.teamB?.flagCode ?? null;
    const venue = srcMatch?.venue ?? srcSc?.venue ?? 'Cricket Stadium';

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
      teamAShort,
      teamBShort,
      teamAColor,
      teamBColor,
      teamAFlag,
      teamBFlag,
      venue,
      battingTeam: srcMatch?.battingTeam ?? (isInn2 ? teamBShort : teamAShort),
      bowlingTeam: srcMatch?.bowlingTeam ?? (isInn2 ? teamAShort : teamBShort),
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
        ? { short: teamAShort, score: `${inn1.runs}/${inn1.wickets}`, overs: inn1.overs }
        : { short: teamAShort, score: `${runs}/${wickets}`, overs },
      inn2Score:
        inn2 && (inn2.legalBalls > 0 || inn2.runs > 0 || isInn2)
          ? {
              short: teamBShort,
              score: `${isInn2 ? runs : inn2.runs}/${isInn2 ? wickets : inn2.wickets}`,
              overs: isInn2 ? overs : inn2.overs,
            }
          : null,
    };
  }, [match, scorecard, scorecardOfflineAt]);

  return (
    <div className="min-h-screen bg-[#081426] text-white">
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {view === 'match' ? (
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
          onBackHome={() => setView('home')}
        />
      ) : (
        <header className="sticky top-0 z-30 border-b border-[#244270] bg-[#081426]/95 backdrop-blur">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-3">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#1264F5] text-xs font-extrabold text-white">
                KB
              </span>
              <div>
                <h1 className="text-base font-extrabold leading-tight tracking-tight text-white">
                  Krikbuzz Live
                </h1>
                <p className="text-[10px] font-medium uppercase tracking-wider text-slate-300">
                  IPL 2027 &amp; IND vs SL · Simulated
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {user ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#244270] bg-[#0D1E38] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#122748]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="max-w-[72px] truncate">{user.name}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setAuthOpen(true)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#1264F5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0E52CC]"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  Sign in
                </button>
              )}
            </div>
          </div>
        </header>
      )}

      <main className="mx-auto max-w-5xl px-3 py-4 sm:px-4">
        {scorecardOfflineAt && view !== 'match' && (
          <div className="mb-3 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-xs text-amber-100">
            Offline — last updated at {new Date(scorecardOfflineAt).toLocaleTimeString()}
            {headerScore ? ` · ${headerScore.teamAShort} ${headerScore.runs}/${headerScore.wickets}` : ''}
          </div>
        )}

        {loadError && (
          <div
            role="alert"
            className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 p-3 text-xs text-rose-100"
          >
            <span>{loadError}</span>
            <button
              type="button"
              onClick={() => void fetchOverview()}
              className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 font-medium text-white"
            >
              <RefreshCw className="h-3 w-3" /> Retry
            </button>
          </div>
        )}

        {view === 'home' && (
          <HomeView
            matches={allMatches}
            competitions={competitions}
            iplFixtures={iplFixtures}
            seriesFixtures={seriesFixtures}
            loading={loading}
            onOpenMatch={openMatch}
            onOpenSeries={openSeries}
          />
        )}

        {view === 'series' && (
          <SeriesView
            competitions={competitions}
            selectedCompId={selectedCompId}
            onSelectComp={setSelectedCompId}
            onOpenMatch={openMatch}
          />
        )}

        {view === 'stats' && (
          <StatsView
            competitions={competitions}
            selectedCompId={selectedCompId}
            onSelectComp={setSelectedCompId}
          />
        )}

        {view === 'match' && (
          <div className="grid gap-4 pb-24 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="min-w-0 space-y-3">
              {wsStatus === 'reconnecting' && (
                <div
                  role="status"
                  className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-xs text-amber-100"
                >
                  Reconnecting to live feed… missed balls will replay automatically in order.
                </div>
              )}

              {catchup && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#19C37D]/40 bg-[#19C37D]/15 px-3 py-2 text-xs text-white">
                  <span>
                    <strong>Since you left:</strong> {catchup.runs} runs, {catchup.wickets} wicket
                    {catchup.wickets === 1 ? '' : 's'} ({catchup.ballsCount} balls replayed).
                  </span>
                  <button
                    type="button"
                    onClick={() => setCatchup(null)}
                    className="rounded px-2 py-0.5 text-slate-100 hover:bg-white/10"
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
                  teamAShort={headerScore?.teamAShort}
                  teamBShort={headerScore?.teamBShort}
                  teamAColor={headerScore?.teamAColor}
                  teamBColor={headerScore?.teamBColor}
                  reactionBurst={reactionBurst}
                  onReaction={(em) => void sendReaction(em)}
                />
              )}

              {activeTab === 'scorecard' && (
                <ScorecardTab scorecard={scorecard} scorecardOfflineAt={scorecardOfflineAt} />
              )}

              {activeTab === 'analytics' && <AnalyticsTab scorecard={scorecard} />}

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

            <aside className="hidden space-y-3 lg:block">
              <WinProbChart
                points={winProbHistory}
                teamAShort={headerScore?.teamAShort}
                teamBShort={headerScore?.teamBShort}
                teamAColor={headerScore?.teamAColor}
                teamBColor={headerScore?.teamBColor}
              />
            </aside>
          </div>
        )}
      </main>

      {/* Floating Bottom Navigation Bar: Home, Series, Stats */}
      <nav
        aria-label="Primary navigation"
        className="fixed inset-x-0 bottom-3 z-40 mx-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-[#244270] bg-[#0D1E38]/95 p-1.5 shadow-2xl backdrop-blur"
      >
        <div className="grid grid-cols-3 gap-1">
          {[
            { id: 'home' as const, label: 'Home', icon: Home },
            { id: 'series' as const, label: 'Series', icon: Trophy },
            { id: 'stats' as const, label: 'Stats', icon: BarChart3 },
          ].map((item) => {
            const Icon = item.icon;
            const active = view === item.id || (view === 'match' && item.id === 'home');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setView(item.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-2 text-[11px] font-bold transition ${
                  active
                    ? 'bg-[#1264F5] text-white'
                    : 'text-slate-200 hover:bg-[#122748]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onSuccess={handleAuthSuccess}
      />
    </div>
  );
}
