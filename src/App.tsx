/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Radio,
  Trophy,
  MessageSquare,
  HelpCircle,
  BarChart3,
  Sun,
  Moon,
  Activity,
  Download,
  User,
  Gauge,
  Box,
} from 'lucide-react';
import type {
  AuthUser,
  BallMessage,
  ChatMessageDTO,
  CommentaryLang,
  HighlightItem,
  InningsSummary,
  LeaderboardEntry,
  MatchPublicDTO,
  ServerWsEvent,
} from './shared/types';
import { UI_STRINGS } from './shared/i18n';
import { useMatchSocket } from './hooks/useMatchSocket';
import { usePWAInstall } from './hooks/usePWAInstall';
import { ScoreboardHero } from './components/ScoreboardHero';
import { BallFeedTab } from './components/BallFeedTab';
import { PredictTab } from './components/PredictTab';
import { ChatTab } from './components/ChatTab';
import { AskTab } from './components/AskTab';
import { ScorecardTab } from './components/ScorecardTab';
import { AuthModal } from './components/AuthModal';
import { AdminMetricsModal } from './components/AdminMetricsModal';
import { BoundaryCracker, type BoundaryCelebration } from './components/BoundaryCracker';

const Stadium3D = React.lazy(() =>
  import('./components/Stadium3D').then((m) => ({ default: m.Stadium3D }))
);

type TabId = 'feed' | 'stadium' | 'predict' | 'chat' | 'ask' | 'table';

const MATCH_ID = 'demo';
const OFFLINE_CACHE_KEY = 'krikbuzz_offline_snapshot_v1';

const NAV_ITEMS: Array<{
  id: TabId;
  labelKey: 'navFeed' | 'navStadium' | 'navPredict' | 'navChat' | 'navAsk' | 'navStats';
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'feed', labelKey: 'navFeed', icon: Radio },
  { id: 'stadium', labelKey: 'navStadium', icon: Box },
  { id: 'predict', labelKey: 'navPredict', icon: Trophy },
  { id: 'chat', labelKey: 'navChat', icon: MessageSquare },
  { id: 'ask', labelKey: 'navAsk', icon: HelpCircle },
  { id: 'table', labelKey: 'navStats', icon: BarChart3 },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('feed');
  const [match, setMatch] = useState<MatchPublicDTO | null>(null);
  const [balls, setBalls] = useState<BallMessage[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessageDTO[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [highlights, setHighlights] = useState<HighlightItem[]>([]);
  const [summaries, setSummaries] = useState<InningsSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [startSeq, setStartSeq] = useState<number | null>(null);
  const [viewers, setViewers] = useState(1);

  // Auth held strictly in React memory (never written to localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [controlOpen, setControlOpen] = useState(false);

  // Preferences & UI features
  const [dark, setDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const saved = window.localStorage.getItem('krikbuzz_theme');
    return saved ? saved === 'dark' : true;
  });
  const [lang, setLang] = useState<CommentaryLang>('en');
  const [lowData, setLowData] = useState(false);
  const [speakEnabled, setSpeakEnabled] = useState(false);
  const [wicketAlerts, setWicketAlerts] = useState(false);
  const [timeTravelBall, setTimeTravelBall] = useState<BallMessage | null>(null);
  const [liveAnnounce, setLiveAnnounce] = useState('');
  const [lastUpdatedText, setLastUpdatedText] = useState('');
  const [reactionCounts, setReactionCounts] = useState<Record<string, number>>({});
  const [floatingReactions, setFloatingReactions] = useState<Array<{ id: string; emoji: string; left: number }>>([]);
  const [showIOSInstall, setShowIOSInstall] = useState(false);
  const [flashTone, setFlashTone] = useState<'none' | 'wicket' | 'six' | 'four'>('none');
  const [boundaryBurst, setBoundaryBurst] = useState<BoundaryCelebration | null>(null);
  const [showInline3D, setShowInline3D] = useState(true);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [paceSec, setPaceSec] = useState<number>(3.0);
  const [feedHeld, setFeedHeld] = useState(false);
  const [queuedCount, setQueuedCount] = useState(0);

  const speakRef = useRef(speakEnabled);
  speakRef.current = speakEnabled;
  const langRef = useRef(lang);
  langRef.current = lang;
  const wicketAlertRef = useRef(wicketAlerts);
  wicketAlertRef.current = wicketAlerts;
  const feedHeldRef = useRef(feedHeld);
  feedHeldRef.current = feedHeld;
  const queuedBallsRef = useRef<BallMessage[]>([]);
  const flashTimerRef = useRef<number | null>(null);
  const burstTimerRef = useRef<number | null>(null);
  const refreshTimerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const t = UI_STRINGS[lang];

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  // Sync Tailwind v4 dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (dark) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      window.localStorage.setItem('krikbuzz_theme', dark ? 'dark' : 'light');
    } catch {
      // ignore storage quota
    }
  }, [dark]);

  // Sync HTML document language for accessibility and proper Devanagari rendering
  useEffect(() => {
    document.documentElement.lang = lang === 'hi' ? 'hi' : 'en';
  }, [lang]);

  // Fetch live simulator pace (ballIntervalMs) on mount and whenever Control room closes
  useEffect(() => {
    let active = true;
    fetch('/api/metrics')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d && typeof d.ballIntervalMs === 'number' && d.ballIntervalMs > 0) {
          setPaceSec(d.ballIntervalMs / 1000);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [controlOpen]);

  // Keyboard shortcuts (1-6 tabs, T theme, M metrics, L language)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === '1') setActiveTab('feed');
      else if (e.key === '2') setActiveTab('stadium');
      else if (e.key === '3') setActiveTab('predict');
      else if (e.key === '4') setActiveTab('chat');
      else if (e.key === '5') setActiveTab('ask');
      else if (e.key === '6') setActiveTab('table');
      else if (e.key.toLowerCase() === 't') setDark((d) => !d);
      else if (e.key.toLowerCase() === 'm') setControlOpen((o) => !o);
      else if (e.key.toLowerCase() === 'l') {
        setLang((cur) => (cur === 'en' ? 'hinglish' : cur === 'hinglish' ? 'hi' : 'en'));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Cache non-sensitive scorecard snapshot for offline PWA viewing
  const cacheSnapshot = useCallback((m: MatchPublicDTO) => {
    const ts = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setLastUpdatedText(ts);
    try {
      window.localStorage.setItem(OFFLINE_CACHE_KEY, JSON.stringify({ match: m, savedAt: ts }));
    } catch {
      // ignore
    }
  }, []);

  // Refresh full match details (batters, bowlers, overHistory) periodically on over change
  const refreshMatchDetails = useCallback(async () => {
    try {
      const [mRes, hRes, lRes] = await Promise.all([
        fetch(`/api/matches/${MATCH_ID}`),
        fetch(`/api/matches/${MATCH_ID}/highlights`),
        fetch(`/api/matches/${MATCH_ID}/leaderboard`),
      ]);
      if (mRes.ok) {
        const md = await mRes.json();
        setMatch(md.match);
        setViewers(md.match.viewers ?? 1);
        setSummaries(md.match.summaries || []);
        cacheSnapshot(md.match);
      }
      if (hRes.ok) {
        const hd = await hRes.json();
        setHighlights(hd.highlights || []);
      }
      if (lRes.ok) {
        const ld = await lRes.json();
        setLeaderboard(ld.leaderboard || []);
      }
    } catch {
      // offline fallback handled silently
    }
  }, [cacheSnapshot]);

  // Coalesced refresh for full tables (prevents duplicate bursts when wicket falls on ball 6)
  const scheduleRefreshMatchDetails = useCallback(() => {
    if (refreshTimerRef.current !== null) return;
    refreshTimerRef.current = window.setTimeout(() => {
      refreshTimerRef.current = null;
      void refreshMatchDetails();
    }, 180);
  }, [refreshMatchDetails]);

  // Initial load with instant stale-while-revalidate snapshot hydration
  useEffect(() => {
    let cancelled = false;
    try {
      const raw = window.localStorage.getItem(OFFLINE_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.match) {
          setMatch(parsed.match);
          setLastUpdatedText(parsed.savedAt || 'cached');
          setLoading(false);
        }
      }
    } catch {
      // ignore invalid cache
    }

    async function load() {
      setLoadError(null);
      try {
        const [mRes, cRes, lRes, hRes] = await Promise.all([
          fetch(`/api/matches/${MATCH_ID}`),
          fetch(`/api/matches/${MATCH_ID}/chat?limit=50`),
          fetch(`/api/matches/${MATCH_ID}/leaderboard`),
          fetch(`/api/matches/${MATCH_ID}/highlights`),
        ]);
        if (!mRes.ok) throw new Error('Unable to load match data');
        const mData = await mRes.json();
        const loadedMatch: MatchPublicDTO = mData.match;

        const since = Math.max(0, loadedMatch.lastSeq - 30);
        const bRes = await fetch(`/api/matches/${MATCH_ID}/balls?since=${since}`);
        const bData = bRes.ok ? await bRes.json() : { balls: [] };

        if (cancelled) return;
        setMatch(loadedMatch);
        setViewers(loadedMatch.viewers ?? 1);
        setSummaries(loadedMatch.summaries || []);
        setBalls(bData.balls || []);
        setStartSeq(loadedMatch.lastSeq);
        cacheSnapshot(loadedMatch);

        if (cRes.ok) {
          const cData = await cRes.json();
          setChatMessages(cData.messages || []);
        }
        if (lRes.ok) {
          const lData = await lRes.json();
          setLeaderboard(lData.leaderboard || []);
        }
        if (hRes.ok) {
          const hData = await hRes.json();
          setHighlights(hData.highlights || []);
        }
      } catch {
        // Offline PWA fallback: show last cached match snapshot
        try {
          const raw = window.localStorage.getItem(OFFLINE_CACHE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (!cancelled && parsed.match) {
              setMatch(parsed.match);
              setLastUpdatedText(parsed.savedAt || 'cached');
              setLoadError(null);
              setStartSeq(parsed.match.lastSeq ?? 0);
              return;
            }
          }
        } catch {
          // ignore
        }
        if (!cancelled) setLoadError('Could not connect to the live match server.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [cacheSnapshot]);

  // Handle real-time WebSocket events
  const handleWsEvent = useCallback(
    (event: ServerWsEvent) => {
      if (event.type === 'ball') {
        if (feedHeldRef.current) {
          if (!queuedBallsRef.current.some((b) => b.seq === event.seq)) {
            queuedBallsRef.current.push(event);
            setQueuedCount(queuedBallsRef.current.length);
          }
          return;
        }
        setBalls((prev) => {
          if (prev.some((b) => b.seq === event.seq)) return prev;
          const next = [...prev, event];
          return next.length > 100 ? next.slice(-100) : next;
        });

        setMatch((prev) => {
          if (!prev) return prev;
          const updated: MatchPublicDTO = {
            ...prev,
            lastSeq: Math.max(prev.lastSeq, event.seq),
            cycle: event.cycle,
            innings: event.innings,
            over: event.over,
            score: event.score,
          };
          cacheSnapshot(updated);
          return updated;
        });

        // Screen-reader polite announcement + brief visual glow + corner cracker burst on 4/6
        if (event.wicket || event.runsBat === 4 || event.runsBat === 6) {
          setFlashTone(event.wicket ? 'wicket' : event.runsBat === 6 ? 'six' : 'four');
          if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
          flashTimerRef.current = window.setTimeout(() => setFlashTone('none'), 950);

          if (!event.wicket && (event.runsBat === 4 || event.runsBat === 6)) {
            setBoundaryBurst({ seq: event.seq, runs: event.runsBat, batter: event.batter });
            if (burstTimerRef.current !== null) window.clearTimeout(burstTimerRef.current);
            burstTimerRef.current = window.setTimeout(() => setBoundaryBurst(null), 2450);
          }

          const msg = event.wicket
            ? `Wicket! ${event.wicket.playerOut} out ${event.wicket.kind}. Score ${event.score.runs} for ${event.score.wickets}.`
            : event.runsBat === 6
            ? `Six by ${event.batter}! Score ${event.score.runs} for ${event.score.wickets}.`
            : `Four by ${event.batter}. Score ${event.score.runs} for ${event.score.wickets}.`;
          setLiveAnnounce(msg);

          if (event.wicket && wicketAlertRef.current && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            try {
              new Notification('Krikbuzz Live · WICKET!', {
                body: `${event.wicket.playerOut} (${event.wicket.kind}) · ${event.score.battingTeam} ${event.score.runs}/${event.score.wickets}`,
                icon: '/pwa-192x192.png',
              });
            } catch {
              // ignore in restricted environments
            }
          }
        }

        // Coalesced refresh when over finishes, wicket falls, or six is hit
        if (event.ball === 6 || event.wicket || event.runsBat === 6) {
          scheduleRefreshMatchDetails();
        }
      } else if (event.type === 'commentary') {
        setBalls((prev) =>
          prev.map((b) =>
            b.seq === event.seq
              ? { ...b, commentary: event.text, commentaryLang: event.lang }
              : b
          )
        );
        if (speakRef.current && 'speechSynthesis' in window) {
          const text = event.lang[langRef.current] || event.text;
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(text);
          u.lang = langRef.current === 'hi' ? 'hi-IN' : 'en-IN';
          window.speechSynthesis.speak(u);
        }
      } else if (event.type === 'chat') {
        setChatMessages((prev) => {
          if (prev.some((m) => m.id === event.message.id)) return prev;
          const next = [...prev, event.message];
          return next.length > 100 ? next.slice(-100) : next;
        });
      } else if (event.type === 'leaderboard') {
        setLeaderboard(event.leaderboard);
      } else if (event.type === 'innings_summary') {
        setSummaries((prev) => [event.summary, ...prev].slice(0, 4));
      } else if (event.type === 'viewers') {
        setViewers(event.count);
      } else if (event.type === 'match_status') {
        setMatch((prev) =>
          prev
            ? {
                ...prev,
                status: event.status,
                openOver: event.openOver,
                cycle: event.cycle,
                score: { ...prev.score, statusText: event.statusText },
              }
            : prev
        );
      } else if (event.type === 'reaction_burst') {
        setReactionCounts((prev) => {
          const next = { ...prev };
          for (const [emoji, cnt] of Object.entries(event.counts)) {
            next[emoji] = (next[emoji] || 0) + cnt;
          }
          return next;
        });
        const newFloats = Object.entries(event.counts).flatMap(([emoji, cnt]) =>
          Array.from({ length: Math.min(3, cnt) }, (_, i) => ({
            id: `${Date.now()}-${emoji}-${i}-${Math.random()}`,
            emoji,
            left: 10 + Math.random() * 78,
          }))
        );
        setFloatingReactions((prev) => [...prev, ...newFloats].slice(-18));
        window.setTimeout(() => {
          setFloatingReactions((prev) => prev.filter((item) => !newFloats.some((f) => f.id === item.id)));
        }, 1900);
      }
    },
    [cacheSnapshot, scheduleRefreshMatchDetails]
  );

  // Clean up transient timers on unmount
  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
      if (burstTimerRef.current !== null) window.clearTimeout(burstTimerRef.current);
      if (refreshTimerRef.current !== null) window.clearTimeout(refreshTimerRef.current);
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const { status: connStatus } = useMatchSocket({
    matchId: MATCH_ID,
    startSeq,
    lowData,
    onEvent: handleWsEvent,
  });

  const handleToggleHold = useCallback(() => {
    if (feedHeldRef.current) {
      feedHeldRef.current = false;
      setFeedHeld(false);
      const pending = queuedBallsRef.current;
      queuedBallsRef.current = [];
      setQueuedCount(0);
      if (pending.length > 0) {
        setBalls((prev) => {
          const map = new Map<number, BallMessage>();
          for (const b of prev) map.set(b.seq, b);
          for (const b of pending) map.set(b.seq, b);
          return Array.from(map.values())
            .sort((a, b) => a.seq - b.seq)
            .slice(-100);
        });
        const latest = pending[pending.length - 1];
        setMatch((prev) => {
          if (!prev) return prev;
          const updated: MatchPublicDTO = {
            ...prev,
            lastSeq: Math.max(prev.lastSeq, latest.seq),
            cycle: latest.cycle,
            innings: latest.innings,
            over: latest.over,
            score: latest.score,
          };
          cacheSnapshot(updated);
          return updated;
        });
        scheduleRefreshMatchDetails();
      }
    } else {
      feedHeldRef.current = true;
      setFeedHeld(true);
    }
  }, [cacheSnapshot, scheduleRefreshMatchDetails]);

  const handleToggleWicketAlerts = async () => {
    if (!wicketAlerts) {
      if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
        await Notification.requestPermission().catch(() => {});
      }
      setWicketAlerts(true);
    } else {
      setWicketAlerts(false);
    }
  };

  const handleScrubSeq = async (seq: number) => {
    if (match && seq >= match.lastSeq) {
      setTimeTravelBall(null);
      return;
    }
    const local = balls.find((b) => b.seq === seq);
    if (local) {
      setTimeTravelBall(local);
      return;
    }
    try {
      const res = await fetch(`/api/matches/${MATCH_ID}/scorecard?seq=${seq}`);
      if (res.ok) {
        const d = await res.json();
        setTimeTravelBall(d.ball);
      }
    } catch {
      // ignore
    }
  };

  const handleJumpToSeq = async (seq: number) => {
    await handleScrubSeq(seq);
    setActiveTab('table');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSendReaction = async (emoji: string) => {
    try {
      await fetch(`/api/matches/${MATCH_ID}/reactions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emoji }),
      });
    } catch {
      // ignore
    }
  };

  const minBallSeq = match ? Math.max(1, balls[0]?.seq ? Math.min(1, balls[0].seq) : 1) : 1;

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6F9] text-slate-900 dark:bg-[#0B111A] dark:text-slate-100">
      {/* Screen-reader polite announcer (only wickets & boundaries) */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnounce}
      </div>

      {/* Strict 3-zone sticky top bar */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 dark:bg-[#0F1725]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800/90">
        <div className="max-w-7xl mx-auto h-full px-4 lg:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('feed');
            }}
            className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            Krikbuzz Live
          </a>

          {/* Zone 2: Clean single-line desktop nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'border-[#0E7C53] text-slate-900 dark:text-white'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {t[item.labelKey]}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single primary action button */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="min-h-[38px] px-4 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 transition-opacity flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <User className="w-3.5 h-3.5" />
              {user ? user.name.split(' ')[0] : t.signIn}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="top" className="flex-1 max-w-7xl w-full mx-auto px-4 lg:px-6 pt-4 pb-24 lg:pb-10">
        {loadError && !match ? (
          <div className="my-12 p-8 rounded-2xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800 text-center max-w-md mx-auto space-y-3">
            <p className="text-base font-semibold">Connection unavailable</p>
            <p className="text-sm text-slate-500 dark:text-slate-400">{loadError}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-5 rounded-xl bg-[#0E7C53] text-white text-sm font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : !match ? (
          <div className="space-y-4 animate-pulse">
            <div className="h-56 rounded-2xl bg-slate-200 dark:bg-slate-800/70" />
            <div className="h-80 rounded-2xl bg-slate-200 dark:bg-slate-800/70" />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left / Primary Column */}
            <div className="lg:col-span-8 space-y-4 min-w-0">
              <ScoreboardHero
                match={match}
                liveScore={match.score}
                timeTravelBall={timeTravelBall}
                onExitTimeTravel={() => setTimeTravelBall(null)}
                connStatus={connStatus}
                viewers={viewers}
                lastUpdatedText={lastUpdatedText}
                wicketAlerts={wicketAlerts}
                onToggleWicketAlerts={handleToggleWicketAlerts}
                flashTone={flashTone}
                lang={lang}
                paceSec={paceSec}
                feedHeld={feedHeld}
                queuedCount={queuedCount}
                onToggleHold={handleToggleHold}
              />

              {/* Reconnecting / Offline Banner */}
              {(connStatus === 'reconnecting' || connStatus === 'offline') && (
                <div
                  role="status"
                  className="px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-amber-900 dark:text-amber-200 text-xs font-medium"
                >
                  {connStatus === 'offline'
                    ? `Offline mode — showing cached scorecard saved at ${lastUpdatedText || 'earlier'}. Live updates resume when reconnected.`
                    : 'Reconnecting to live feed… missed balls will fill in automatically in order.'}
                </div>
              )}

              {/* Workspace Utility Bar (language, theme, low-data, control room, PWA install) */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  {/* Global EN / Hinglish / हिन्दी switcher */}
                  <div
                    className="flex items-center p-0.5 rounded-lg bg-slate-200/80 dark:bg-slate-800/90 border border-slate-300/60 dark:border-slate-700/70"
                    role="group"
                    aria-label="Language"
                  >
                    {([
                      { id: 'en', label: 'EN' },
                      { id: 'hinglish', label: 'Hinglish' },
                      { id: 'hi', label: 'हिन्दी' },
                    ] as Array<{ id: CommentaryLang; label: string }>).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setLang(opt.id)}
                        className={`min-h-[30px] px-2.5 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          lang === opt.id
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setDark((d) => !d)}
                    aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
                    className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C2A] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    {dark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                    {dark ? t.light : t.dark}
                  </button>

                  <button
                    type="button"
                    onClick={() => setLowData((v) => !v)}
                    aria-pressed={lowData}
                    className={`min-h-[36px] px-3 rounded-lg border flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                      lowData
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C2A] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Gauge className="w-3.5 h-3.5" />
                    {t.lowData} {lowData ? t.on : t.off}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {!isInstalled && isInstallable && (
                    <button
                      type="button"
                      onClick={() => void install()}
                      className="min-h-[36px] px-3 rounded-lg bg-[#0E7C53] text-white font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> Install App
                    </button>
                  )}
                  {!isInstalled && !isInstallable && isIOS && (
                    <button
                      type="button"
                      onClick={() => setShowIOSInstall(true)}
                      className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C2A] text-slate-700 dark:text-slate-200 font-medium whitespace-nowrap cursor-pointer"
                    >
                      Add to Home
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setControlOpen(true)}
                    className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C2A] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Activity className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    {t.controlMetrics}
                  </button>
                </div>
              </div>

              {/* Active View */}
              {activeTab === 'feed' && (
                <div className="space-y-4">
                  {showInline3D && (
                    <React.Suspense
                      fallback={
                        <div className="h-[290px] sm:h-[340px] rounded-2xl bg-gradient-to-b from-[#07111F] via-[#0B1B2E] to-[#0A2622] border border-slate-700/70 flex flex-col items-center justify-center gap-2 text-xs text-slate-200 shadow-xl">
                          <Box className="w-6 h-6 text-emerald-400 animate-pulse" />
                          <span>{lang === 'hi' ? '3D स्टेडियम लोड हो रहा है…' : lang === 'hinglish' ? '3D Stadium load ho raha hai…' : 'Loading interactive 3D stadium…'}</span>
                        </div>
                      }
                    >
                      <Stadium3D
                        match={match}
                        latestBall={balls[balls.length - 1] || null}
                        recentBalls={balls}
                        compact
                        onExpandFull={() => setActiveTab('stadium')}
                        lang={lang}
                      />
                    </React.Suspense>
                  )}
                  <div className="flex justify-end -mt-1">
                    <button
                      type="button"
                      onClick={() => setShowInline3D((v) => !v)}
                      className="text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
                    >
                      {showInline3D ? t.hide3D : t.show3D}
                    </button>
                  </div>
                  <BallFeedTab
                    matchId={MATCH_ID}
                    balls={balls}
                    highlights={highlights}
                    summaries={summaries}
                    lang={lang}
                    speakEnabled={speakEnabled}
                    onToggleSpeak={() => setSpeakEnabled((v) => !v)}
                    onJumpToSeq={handleJumpToSeq}
                    reactionCounts={reactionCounts}
                    floatingReactions={floatingReactions}
                    onSendReaction={handleSendReaction}
                    loading={loading}
                  />
                </div>
              )}
              {activeTab === 'stadium' && (
                <React.Suspense
                  fallback={
                    <div className="h-[460px] rounded-2xl bg-gradient-to-b from-[#07111F] via-[#0B1B2E] to-[#0A2622] border border-slate-700/70 flex flex-col items-center justify-center gap-2 text-sm text-slate-200 shadow-xl">
                      <Box className="w-7 h-7 text-emerald-400 animate-pulse" />
                      <span>{lang === 'hi' ? 'पूरा 3D स्टेडियम लोड हो रहा है…' : lang === 'hinglish' ? 'Poora 3D Stadium load ho raha hai…' : 'Loading interactive 3D stadium…'}</span>
                    </div>
                  }
                >
                  <Stadium3D
                    match={match}
                    latestBall={balls[balls.length - 1] || null}
                    recentBalls={balls}
                    lang={lang}
                  />
                </React.Suspense>
              )}
              {activeTab === 'predict' && (
                <PredictTab
                  match={match}
                  token={token}
                  user={user}
                  leaderboard={leaderboard}
                  onRequireAuth={() => setAuthModalOpen(true)}
                />
              )}
              {activeTab === 'chat' && (
                <ChatTab
                  matchId={MATCH_ID}
                  messages={chatMessages}
                  token={token}
                  user={user}
                  onRequireAuth={() => setAuthModalOpen(true)}
                />
              )}
              {activeTab === 'ask' && <AskTab matchId={MATCH_ID} onJumpToSeq={handleJumpToSeq} />}
              {activeTab === 'table' && (
                <ScorecardTab
                  match={match}
                  timeTravelBall={timeTravelBall}
                  onScrubSeq={handleScrubSeq}
                  onExitTimeTravel={() => setTimeTravelBall(null)}
                  minSeq={minBallSeq}
                  lang={lang}
                />
              )}
            </div>

            {/* Right Broadcast Rail on Desktop */}
            <aside className="hidden lg:block lg:col-span-4 space-y-4 sticky top-[72px]">
              <ChatTab
                matchId={MATCH_ID}
                messages={chatMessages}
                token={token}
                user={user}
                onRequireAuth={() => setAuthModalOpen(true)}
                compact
              />
              {activeTab !== 'ask' && <AskTab matchId={MATCH_ID} onJumpToSeq={handleJumpToSeq} compact />}
            </aside>
          </div>
        )}
      </main>

      {/* Mobile Thumb-Zone Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0F1725]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
      >
        <div className="grid grid-cols-6 items-center h-14">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                aria-current={active ? 'page' : undefined}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  active ? 'text-[#0E7C53] dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium leading-none">{t[item.labelKey]}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals */}
      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        user={user}
        onAuthSuccess={(tok, usr) => {
          setToken(tok);
          setUser(usr);
          setAuthNotice(`Signed in as ${usr.name} (${usr.email})`);
          if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
          noticeTimerRef.current = window.setTimeout(() => setAuthNotice(null), 3200);
        }}
        onLogout={() => {
          setToken(null);
          setUser(null);
          setAuthNotice('Signed out');
          if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
          noticeTimerRef.current = window.setTimeout(() => setAuthNotice(null), 2200);
        }}
      />

      <AdminMetricsModal
        open={controlOpen}
        onClose={() => setControlOpen(false)}
        matchId={MATCH_ID}
        token={token}
        user={user}
        matchStatus={match?.status || 'live'}
        onRequireAuth={() => setAuthModalOpen(true)}
      />

      {/* Corner Cracker Burst Gesture for 4s & 6s */}
      <BoundaryCracker celebration={boundaryBurst} lowData={lowData} />

      {/* Brief Account Confirmation Toast */}
      {authNotice && (
        <div
          role="status"
          className="fixed bottom-20 left-4 md:bottom-6 md:left-6 z-40 px-4 py-2.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-semibold shadow-lg pointer-events-none"
        >
          {authNotice}
        </div>
      )}

      {showIOSInstall && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          onClick={() => setShowIOSInstall(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800 p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold mb-2">Install Krikbuzz Live on iOS</h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              1. Tap the <strong>Share</strong> button in Safari.<br />
              2. Scroll down and tap <strong>Add to Home Screen</strong>.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSInstall(false)}
              className="mt-4 w-full min-h-[44px] rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
