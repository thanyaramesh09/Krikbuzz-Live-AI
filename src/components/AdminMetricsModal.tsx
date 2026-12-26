import React, { useEffect, useState } from 'react';
import { X, Play, Pause, RotateCcw, Zap, Activity, ShieldAlert, Users, Search } from 'lucide-react';
import type { AuthUser } from '../shared/types';

interface Props {
  open: boolean;
  onClose: () => void;
  matchId: string;
  token: string | null;
  user: AuthUser | null;
  matchStatus: string;
  onRequireAuth: () => void;
}

interface MetricsPayload {
  uptimeSec: number;
  ballIntervalMs?: number;
  realtime: {
    connectedFans: number;
    ballsBroadcast: number;
    avgFanoutMs: number;
    p99FanoutMs: number;
    maxFanoutMs: number;
  };
  ai: {
    configured: boolean;
    dailyBudget: number;
    callsToday: number;
    remainingToday: number;
    successCount: number;
    fallbackCount: number;
    cacheHitCount: number;
    moderationBlockedCount: number;
  };
  database: {
    lastDbQueryMs: number;
    avgDbQueryMs: number;
    registeredUsers?: number;
  };
}

export const AdminMetricsModal: React.FC<Props> = ({
  open,
  onClose,
  matchId,
  token,
  user,
  matchStatus,
  onRequireAuth,
}) => {
  const [metrics, setMetrics] = useState<MetricsPayload | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [usersList, setUsersList] = useState<AuthUser[]>([]);
  const [usersTotal, setUsersTotal] = useState<number>(0);
  const [userSearch, setUserSearch] = useState('');
  const [usersLoading, setUsersLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const load = () => {
      fetch('/api/metrics')
        .then((r) => r.json())
        .then((d) => {
          if (!cancelled) setMetrics(d);
        })
        .catch(() => {});
    };
    load();
    const id = window.setInterval(load, 4000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [open]);

  useEffect(() => {
    if (!open || user?.role !== 'admin' || !token) return;
    let cancelled = false;
    setUsersLoading(true);
    const timer = window.setTimeout(() => {
      const qs = new URLSearchParams({ limit: '50' });
      if (userSearch.trim()) qs.set('search', userSearch.trim());
      fetch(`/api/admin/users?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!cancelled && d) {
            setUsersList(d.users || []);
            setUsersTotal(Number(d.total || 0));
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setUsersLoading(false);
        });
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, user?.role, token, userSearch]);

  if (!open) return null;

  const triggerAction = async (action: string) => {
    setFeedback(null);
    setBusy(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`/api/matches/${encodeURIComponent(matchId)}/simulate`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ kind: 'err', text: `${res.status}: ${data.error || 'Action denied'}` });
        return;
      }
      setFeedback({
        kind: 'ok',
        text: data.ball ? `Bowled ${data.ball.label} (seq #${data.ball.seq})` : `Match status: ${data.status}`,
      });
    } catch {
      setFeedback({ kind: 'err', text: 'Request failed. Check connection.' });
    } finally {
      setBusy(false);
    }
  };

  const triggerPace = async (paceMs: number) => {
    setFeedback(null);
    setBusy(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`/api/matches/${encodeURIComponent(matchId)}/simulate`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'set_pace', paceMs }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ kind: 'err', text: `${res.status}: ${data.error || 'Action denied'}` });
        return;
      }
      setMetrics((prev) => (prev ? { ...prev, ballIntervalMs: data.ballIntervalMs } : prev));
      setFeedback({ kind: 'ok', text: `Ball pace updated to ${(data.ballIntervalMs / 1000).toFixed(1)}s per delivery.` });
    } catch {
      setFeedback({ kind: 'err', text: 'Request failed. Check connection.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Control Room and Live Metrics"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl max-h-[88vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131C2A] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 shadow-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-lg font-semibold tracking-tight">Control Room &amp; Metrics</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close control room"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Live Metrics */}
        <section className="mb-6">
          <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">Live Delivery Telemetry</h3>
          {metrics ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <MetricBox label="Connected Fans" value={String(metrics.realtime.connectedFans)} />
              <MetricBox label="Avg Delay" value={`${metrics.realtime.avgFanoutMs} ms`} />
              <MetricBox label="p99 Delay" value={`${metrics.realtime.p99FanoutMs} ms`} />
              <MetricBox label="DB Avg" value={`${metrics.database.avgDbQueryMs} ms`} />
              <MetricBox label="Registered" value={String(metrics.database.registeredUsers ?? 0)} />
              <MetricBox label="Balls Sent" value={String(metrics.realtime.ballsBroadcast)} />
              <MetricBox label="AI Calls" value={`${metrics.ai.callsToday}/${metrics.ai.dailyBudget}`} />
              <MetricBox label="Chat Blocked" value={String(metrics.ai.moderationBlockedCount)} />
            </div>
          ) : (
            <p className="text-sm text-slate-500">Loading metrics...</p>
          )}
        </section>

        {/* Admin Controls */}
        <section className="pt-5 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">Simulator Controls (Admin Only)</h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {user ? `${user.role}` : 'signed out'}
            </span>
          </div>

          {user?.role !== 'admin' && (
            <div className="mb-4 flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 text-xs text-amber-800 dark:text-amber-200">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <p>Server enforces admin role on POST /api/matches/{matchId}/simulate. Fans receive HTTP 403.</p>
                {!user && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onRequireAuth();
                    }}
                    className="font-semibold underline cursor-pointer"
                  >
                    Sign in or claim admin
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2">
            <SimBtn disabled={busy} onClick={() => triggerAction('ball')}>
              <Zap className="w-3.5 h-3.5" /> Bowl Ball
            </SimBtn>
            <SimBtn disabled={busy} onClick={() => triggerAction('four')} tone="blue">
              Force 4
            </SimBtn>
            <SimBtn disabled={busy} onClick={() => triggerAction('six')} tone="amber">
              Force 6
            </SimBtn>
            <SimBtn disabled={busy} onClick={() => triggerAction('wicket')} tone="red">
              Force Wicket
            </SimBtn>
            <SimBtn disabled={busy} onClick={() => triggerAction('wide')}>
              Force Wide
            </SimBtn>
            <SimBtn disabled={busy} onClick={() => triggerAction('noball')}>
              Force No-Ball
            </SimBtn>
            <SimBtn
              disabled={busy}
              onClick={() => triggerAction(matchStatus === 'paused' ? 'resume' : 'pause')}
            >
              {matchStatus === 'paused' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              {matchStatus === 'paused' ? 'Resume' : 'Pause'}
            </SimBtn>
            <SimBtn disabled={busy} onClick={() => triggerAction('end_innings')}>
              End Innings
            </SimBtn>
            <SimBtn disabled={busy} onClick={() => triggerAction('reset_cycle')}>
              <RotateCcw className="w-3.5 h-3.5" /> New Cycle
            </SimBtn>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-200/80 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Match Pace ({metrics?.ballIntervalMs ? `${(metrics.ballIntervalMs / 1000).toFixed(1)}s` : '3.0s'} / ball)
            </span>
            <div className="flex items-center gap-1.5">
              {[
                { label: '3s Live', ms: 3000 },
                { label: '5s Relaxed', ms: 5000 },
                { label: '8s Slow', ms: 8000 },
              ].map((opt) => {
                const active = metrics?.ballIntervalMs === opt.ms;
                return (
                  <button
                    key={opt.ms}
                    type="button"
                    disabled={busy}
                    onClick={() => triggerPace(opt.ms)}
                    className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                      active
                        ? 'bg-[#0E7C53] border-[#0E7C53] text-white'
                        : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {feedback && (
            <p
              role="status"
              className={`mt-4 text-xs font-medium rounded-xl px-3 py-2.5 border ${
                feedback.kind === 'ok'
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50 text-emerald-800 dark:text-emerald-200'
                  : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/50 text-rose-800 dark:text-rose-200'
              }`}
            >
              {feedback.text}
            </p>
          )}
        </section>

        {/* Registered Users Directory (Admin Only) */}
        {user?.role === 'admin' && (
          <section className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-1.5">
                <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Registered Users ({usersTotal})
                </h3>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search email or name"
                  className="min-h-[34px] pl-8 pr-2.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            {usersLoading ? (
              <p className="text-xs text-slate-500 py-3">Loading registered accounts…</p>
            ) : usersList.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">No matching users found in database.</p>
            ) : (
              <div className="max-h-52 overflow-y-auto thin-scroll rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80">
                {usersList.map((u) => (
                  <div key={u.id} className="px-3 py-2 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold truncate text-slate-900 dark:text-slate-100">{u.name}</p>
                      <p className="text-slate-500 dark:text-slate-400 truncate">{u.email}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wide ${
                          u.role === 'admin'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {u.role}
                      </span>
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        {u.createdAt ? new Date(u.createdAt).toLocaleDateString() : ''}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
};

const MetricBox: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{label}</p>
    <p className="font-mono text-base font-semibold tabular-nums mt-0.5">{value}</p>
  </div>
);

const SimBtn: React.FC<{
  children: React.ReactNode;
  disabled?: boolean;
  onClick: () => void;
  tone?: 'default' | 'blue' | 'amber' | 'red';
}> = ({ children, disabled, onClick, tone = 'default' }) => {
  const toneClass =
    tone === 'red'
      ? 'bg-rose-50 hover:bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:hover:bg-rose-950/60 dark:text-rose-200 dark:border-rose-900/60'
      : tone === 'amber'
      ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:hover:bg-amber-950/60 dark:text-amber-200 dark:border-amber-900/60'
      : tone === 'blue'
      ? 'bg-blue-50 hover:bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/40 dark:hover:bg-blue-950/60 dark:text-blue-200 dark:border-blue-900/60'
      : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-100 dark:border-slate-700';

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`min-h-[44px] px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer ${toneClass}`}
    >
      {children}
    </button>
  );
};
