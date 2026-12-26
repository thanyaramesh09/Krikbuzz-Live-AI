import React from 'react';
import { Wifi, WifiOff, Users, Pause, Play, Radio } from 'lucide-react';
import type { ConnectionState } from '../hooks/useMatchSocket';
import type { CommentaryLang } from '../shared/types';
import { UI_STRINGS, translatePhase } from '../shared/i18n';

interface Props {
  connStatus: ConnectionState;
  lastSeq: number;
  oversCompleted: number;
  viewers: number;
  paceSec: number;
  feedHeld: boolean;
  queuedCount: number;
  onToggleHold: () => void;
  lang: CommentaryLang;
  lastUpdatedText?: string;
}

/**
 * Elevated 3D glass-beveled broadcast status corner showing connection signal bars,
 * exact monotonic sequence number, active T20 phase, ball cadence, viewers, and
 * one-click Feed Pause / Go Live control so fans can read comfortably at their own pace.
 */
export const MatchStatusCorner: React.FC<Props> = ({
  connStatus,
  lastSeq,
  oversCompleted,
  viewers,
  paceSec,
  feedHeld,
  queuedCount,
  onToggleHold,
  lang,
  lastUpdatedText,
}) => {
  const t = UI_STRINGS[lang];
  const phase = translatePhase(oversCompleted, lang);

  const isLive = connStatus === 'live' && !feedHeld;
  const statusLabel = feedHeld
    ? `${t.held}${queuedCount > 0 ? ` (+${queuedCount})` : ''}`
    : connStatus === 'live'
    ? t.live
    : connStatus === 'offline'
    ? `${t.offline}${lastUpdatedText ? ` · ${lastUpdatedText}` : ''}`
    : t.reconnecting;

  const badgeTone = feedHeld
    ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
    : connStatus === 'live'
    ? 'border-emerald-400/45 bg-emerald-500/12 text-emerald-200'
    : 'border-amber-400/45 bg-amber-500/12 text-amber-200';

  return (
    <div
      className="flex flex-wrap items-center gap-2 rounded-xl border border-white/15 bg-gradient-to-b from-[#162235]/95 to-[#0B1320]/95 px-2.5 py-1.5 shadow-[0_6px_18px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.14)]"
      aria-label="Match broadcast status"
    >
      {/* Status + 3-bar signal indicator */}
      <div className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-semibold whitespace-nowrap ${badgeTone}`}>
        {connStatus === 'offline' ? (
          <WifiOff className="w-3 h-3 shrink-0" aria-hidden="true" />
        ) : isLive ? (
          <span className="flex items-end gap-[2px] h-3" aria-hidden="true">
            <span className="w-[2.5px] h-1.5 rounded-sm bg-emerald-400" />
            <span className="w-[2.5px] h-2.5 rounded-sm bg-emerald-400" />
            <span className="w-[2.5px] h-3 rounded-sm bg-emerald-300" />
          </span>
        ) : (
          <Wifi className="w-3 h-3 shrink-0" aria-hidden="true" />
        )}
        <span>{statusLabel}</span>
      </div>

      {/* Phase + Seq + Pace telemetry */}
      <div className="hidden sm:flex items-center gap-2 text-[10px] font-mono tabular-nums text-slate-300 px-1">
        <span className="px-1.5 py-0.5 rounded bg-white/8 text-slate-100 font-semibold uppercase tracking-wide">
          {phase}
        </span>
        <span className="text-slate-400">#{lastSeq}</span>
        <span className="text-slate-500">·</span>
        <span className="text-sky-300" title="Delivery cadence">{paceSec.toFixed(1)}s/b</span>
      </div>

      {/* Viewers */}
      <span
        className="flex items-center gap-1 text-[11px] font-mono tabular-nums text-slate-200 px-1"
        title="Connected live viewers"
      >
        <Users className="w-3 h-3 text-slate-300" aria-hidden="true" />
        {viewers}
      </span>

      {/* One-click Hold / Resume Live */}
      <button
        type="button"
        onClick={onToggleHold}
        aria-pressed={feedHeld}
        className={`min-h-[28px] px-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] ${
          feedHeld
            ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
            : 'bg-white/10 hover:bg-white/20 text-white border border-white/15'
        }`}
        title={feedHeld ? 'Catch up to live updates' : 'Pause screen updates to read comfortably'}
      >
        {feedHeld ? (
          <>
            <Play className="w-3 h-3" />
            {t.resumeLiveBtn}
          </>
        ) : (
          <>
            <Pause className="w-3 h-3" />
            {t.holdBtn}
          </>
        )}
      </button>
      {queuedCount > 0 && !feedHeld && (
        <Radio className="w-3 h-3 text-emerald-400" aria-hidden="true" />
      )}
    </div>
  );
};
