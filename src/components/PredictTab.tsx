import React, { useEffect, useState } from 'react';
import { Trophy, Lock, CheckCircle2, Flame, Sparkles } from 'lucide-react';
import type { AuthUser, Bucket, LeaderboardEntry, MatchPublicDTO, PredictionRecord } from '../shared/types';
import { BUCKET_ORDER } from '../shared/types';

interface Props {
  match: MatchPublicDTO;
  token: string | null;
  user: AuthUser | null;
  leaderboard: LeaderboardEntry[];
  onRequireAuth: () => void;
}

export const PredictTab: React.FC<Props> = ({ match, token, user, leaderboard, onRequireAuth }) => {
  const [myPredictions, setMyPredictions] = useState<PredictionRecord[]>([]);
  const [myStats, setMyStats] = useState<LeaderboardEntry | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [coachNote, setCoachNote] = useState<string | null>(null);
  const [coachBusy, setCoachBusy] = useState(false);

  const openOver = match.openOver;

  useEffect(() => {
    if (!token) {
      setMyPredictions([]);
      setMyStats(null);
      return;
    }
    fetch(`/api/matches/${encodeURIComponent(match.id)}/predictions/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          setMyPredictions(d.predictions || []);
          setMyStats(d.stats || null);
        }
      })
      .catch(() => {});
  }, [token, match.id, match.lastSeq, leaderboard]);

  const currentPick = myPredictions.find(
    (p) =>
      p.innings === openOver.innings &&
      p.overNo === openOver.over &&
      (p.cycle === match.cycle || (match.innings === 2 && openOver.innings === 1 && p.cycle === match.cycle + 1))
  );

  const submitPick = async (bucket: Bucket) => {
    if (!token) {
      onRequireAuth();
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/matches/${encodeURIComponent(match.id)}/predictions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          innings: openOver.innings,
          over: openOver.over,
          bucket,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ kind: 'err', text: data.error || 'Could not submit prediction.' });
        return;
      }
      setMyPredictions((prev) => [data.prediction, ...prev]);
      setFeedback({
        kind: 'ok',
        text: `Locked in ${bucket} runs for Innings ${openOver.innings}, Over ${openOver.over}.`,
      });
    } catch {
      setFeedback({ kind: 'err', text: 'Network error submitting prediction.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Active Over Prediction Card */}
      <section className="p-5 rounded-2xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
          <div>
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              Open for prediction · Innings {openOver.innings}, Over {openOver.over}
            </p>
            <h2 className="text-lg font-semibold mt-0.5">How many runs in the next over?</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              10 pts exact bucket · 3 pts adjacent bucket · Locks automatically on ball {openOver.over}.1
            </p>
          </div>

          {myStats && (
            <div className="text-right">
              <p className="text-xs text-slate-500 dark:text-slate-400">Your score</p>
              <p className="font-display text-3xl font-bold tabular-nums leading-none mt-0.5">{myStats.points} pts</p>
              {myStats.currentStreak > 0 && (
                <p className="text-xs font-medium text-amber-600 dark:text-amber-400 flex items-center justify-end gap-1 mt-1">
                  <Flame className="w-3.5 h-3.5" /> {myStats.currentStreak} streak
                </p>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 gap-3">
          {BUCKET_ORDER.map((bucket) => {
            const isPicked = currentPick?.bucket === bucket;
            const locked = Boolean(currentPick);
            return (
              <button
                key={bucket}
                type="button"
                disabled={submitting || locked}
                onClick={() => submitPick(bucket)}
                className={`min-h-[68px] p-3 rounded-xl border text-center transition-all cursor-pointer disabled:cursor-not-allowed ${
                  isPicked
                    ? 'bg-[#0E7C53] border-[#0E7C53] text-white shadow-sm'
                    : locked
                    ? 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 text-slate-400'
                    : 'bg-slate-50 dark:bg-slate-900 border-slate-300 dark:border-slate-700 hover:border-emerald-600 hover:bg-emerald-50/60 dark:hover:bg-emerald-950/30 text-slate-900 dark:text-white'
                }`}
              >
                <span className="font-display text-2xl font-bold tracking-tight block">{bucket}</span>
                <span className="text-[11px] opacity-80">
                  {isPicked ? 'Locked in' : bucket === '0-5' ? 'Tight over' : bucket === '6-10' ? 'Par over' : 'Big over'}
                </span>
              </button>
            );
          })}
        </div>

        {!user && (
          <p className="mt-4 text-xs text-slate-600 dark:text-slate-400">
            <button type="button" onClick={onRequireAuth} className="font-semibold text-emerald-700 dark:text-emerald-400 underline cursor-pointer">
              Sign in or create a fan account
            </button>{' '}
            to lock in predictions and climb the live leaderboard.
          </p>
        )}

        {currentPick && (
          <p className="mt-4 flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            Picked <strong>{currentPick.bucket}</strong> for Innings {currentPick.innings}, Over {currentPick.overNo}. Points drop right after ball {currentPick.overNo}.6.
          </p>
        )}

        {feedback && (
          <p
            role="status"
            className={`mt-3 text-xs font-medium rounded-xl px-3 py-2 border ${
              feedback.kind === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50 text-emerald-800 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/50 text-rose-800 dark:text-rose-200'
            }`}
          >
            {feedback.text}
          </p>
        )}

        {/* Current user badges & recent picks */}
        {myPredictions.length > 0 && (
          <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">Your Recent Predictions</h3>
              {myStats && myStats.badges.length > 0 && (
                <span className="text-xs font-medium text-amber-700 dark:text-amber-300">
                  Badges: {myStats.badges.join(' · ')}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {myPredictions.slice(0, 6).map((p) => (
                <div
                  key={`${p.cycle}-${p.innings}-${p.overNo}`}
                  className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-xs"
                >
                  <span className="font-mono text-slate-500 dark:text-slate-400">
                    I{p.innings}·Ov{p.overNo}
                  </span>{' '}
                  <strong className="font-semibold">{p.bucket}</strong>
                  <span className="mx-1 text-slate-400">→</span>
                  {p.points === null ? (
                    <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400">
                      <Lock className="w-3 h-3" /> Live
                    </span>
                  ) : (
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        p.points === 10
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : p.points === 3
                          ? 'text-blue-700 dark:text-blue-400'
                          : 'text-slate-500'
                      }`}
                    >
                      +{p.points} ({p.actualRuns}r)
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* AI Prediction Coach (objective pattern analysis, no betting advice) */}
        {user && (
          <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Prediction Pattern Coach
              </span>
              <button
                type="button"
                disabled={coachBusy}
                onClick={async () => {
                  if (!token) return;
                  setCoachBusy(true);
                  try {
                    const res = await fetch(`/api/matches/${encodeURIComponent(match.id)}/coach`, {
                      headers: { Authorization: `Bearer ${token}` },
                    });
                    const d = await res.json();
                    setCoachNote(d.note || 'Not enough predictions yet.');
                  } catch {
                    setCoachNote('Could not load pattern summary right now.');
                  } finally {
                    setCoachBusy(false);
                  }
                }}
                className="min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                {coachBusy ? 'Analyzing…' : 'Analyze my picks'}
              </button>
            </div>
            {coachNote && (
              <p className="text-xs text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-xl p-3 leading-relaxed">
                {coachNote}
              </p>
            )}
          </div>
        )}
      </section>

      {/* Live Leaderboard */}
      <section className="rounded-2xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-500" />
            <h3 className="text-sm font-semibold">Live Leaderboard</h3>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">Updates every over</span>
        </div>

        {leaderboard.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No predictions yet this match. Be the first to call Over {openOver.over}!
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-4 text-left font-medium">#</th>
                  <th className="py-2.5 px-4 text-left font-medium">Fan</th>
                  <th className="py-2.5 px-4 text-right font-medium">Exact</th>
                  <th className="py-2.5 px-4 text-right font-medium">Near</th>
                  <th className="py-2.5 px-4 text-right font-medium">Pts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {leaderboard.map((row) => (
                  <tr
                    key={row.userId}
                    className={
                      user?.id === row.userId ? 'bg-emerald-50/70 dark:bg-emerald-950/25' : ''
                    }
                  >
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-500">{row.rank}</td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">{row.name}</p>
                      {row.badges.length > 0 && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{row.badges.join(' · ')}</p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {row.exactHits}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {row.nearHits}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                      {row.points}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
