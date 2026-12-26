import React from 'react';
import { RotateCcw, Bell, BellOff } from 'lucide-react';
import type { BallMessage, CommentaryLang, MatchPublicDTO, ScoreSnapshot } from '../shared/types';
import { UI_STRINGS } from '../shared/i18n';
import type { ConnectionState } from '../hooks/useMatchSocket';
import { MatchStatusCorner } from './MatchStatusCorner';

interface Props {
  match: MatchPublicDTO;
  liveScore: ScoreSnapshot;
  timeTravelBall: BallMessage | null;
  onExitTimeTravel: () => void;
  connStatus: ConnectionState;
  viewers: number;
  lastUpdatedText: string;
  wicketAlerts: boolean;
  onToggleWicketAlerts: () => void;
  flashTone?: 'none' | 'wicket' | 'six' | 'four';
  lang?: CommentaryLang;
  paceSec?: number;
  feedHeld?: boolean;
  queuedCount?: number;
  onToggleHold?: () => void;
}

export function ballToneClass(label: string): string {
  if (label === 'W') return 'bg-rose-600 text-white border-rose-500';
  if (label === '6') return 'bg-amber-500 text-slate-950 border-amber-400';
  if (label === '4') return 'bg-blue-600 text-white border-blue-500';
  if (label.includes('wd') || label.includes('nb')) return 'bg-slate-600 text-white border-slate-500';
  if (label === '•' || label === '0') return 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700';
  return 'bg-emerald-700/90 text-white border-emerald-600';
}

export const ScoreboardHero: React.FC<Props> = ({
  match,
  liveScore,
  timeTravelBall,
  onExitTimeTravel,
  connStatus,
  viewers,
  lastUpdatedText,
  wicketAlerts,
  onToggleWicketAlerts,
  flashTone = 'none',
  lang = 'en',
  paceSec = 3.0,
  feedHeld = false,
  queuedCount = 0,
  onToggleHold,
}) => {
  const t = UI_STRINGS[lang];
  const [tilt, setTilt] = React.useState({ rx: 0, ry: 0 });
  const displayScore = timeTravelBall ? timeTravelBall.score : liveScore;
  const isTimeTravel = Boolean(timeTravelBall);
  const battingTeamObj = displayScore.battingTeam === match.teamA.short ? match.teamA : match.teamB;
  const bowlingTeamObj = displayScore.bowlingTeam === match.teamA.short ? match.teamA : match.teamB;

  const probBat = displayScore.winProbBatting;
  const probBowl = Math.max(0, 100 - probBat);

  const flashClass =
    flashTone === 'wicket'
      ? 'ring-2 ring-rose-500 border-rose-500/70'
      : flashTone === 'six'
      ? 'ring-2 ring-amber-400 border-amber-400/70'
      : flashTone === 'four'
      ? 'ring-2 ring-blue-500 border-blue-500/70'
      : 'border-slate-200 dark:border-slate-800';

  const onMove = (e: React.MouseEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    setTilt({ rx: -py * 3.2, ry: px * 4.2 });
  };

  return (
    <section
      aria-label="Live match scoreboard"
      onMouseMove={onMove}
      onMouseLeave={() => setTilt({ rx: 0, ry: 0 })}
      style={{
        transform: `perspective(1200px) rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)`,
      }}
      className={`hero-3d-tilt relative overflow-hidden rounded-2xl border bg-[#0F1B29] text-white shadow-lg ${flashClass}`}
    >
      {/* Stadium photography with CSS fallback gradient + contrast scrim */}
      <div className="absolute inset-0 bg-gradient-to-br from-[#0F2724] via-[#0F1B29] to-[#1A1628]" />
      <img
        src="/src/assets/images/cricket_stadium_twilight_1798183630323.jpg"
        alt="Floodlit cricket stadium at twilight"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-35"
        onError={(e) => {
          (e.currentTarget as HTMLImageElement).style.display = 'none';
        }}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#0B111A]/95 via-[#0B111A]/75 to-[#0B111A]/65" />

      <div className="relative p-4 sm:p-6">
        {/* Top info row with elevated 3D MatchStatusCorner */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-200/90 mb-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-semibold text-white whitespace-nowrap">{match.venue}</span>
            <span aria-hidden="true" className="text-slate-400">·</span>
            <span className="whitespace-nowrap">T20</span>
            <span aria-hidden="true" className="text-slate-400">·</span>
            <span className="whitespace-nowrap">Cycle #{match.cycle}</span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <MatchStatusCorner
              connStatus={connStatus}
              lastSeq={match.lastSeq}
              oversCompleted={Math.floor(displayScore.legalBalls / 6)}
              viewers={viewers}
              paceSec={paceSec}
              feedHeld={feedHeld}
              queuedCount={queuedCount}
              onToggleHold={onToggleHold || (() => {})}
              lang={lang}
              lastUpdatedText={lastUpdatedText}
            />
            <button
              type="button"
              onClick={onToggleWicketAlerts}
              aria-pressed={wicketAlerts}
              aria-label={wicketAlerts ? 'Disable wicket alerts' : 'Enable wicket alerts'}
              title={wicketAlerts ? 'Wicket alerts on' : 'Notify me of wickets'}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-white/15 bg-gradient-to-b from-[#162235]/95 to-[#0B1320]/95 hover:from-[#1F314C] text-white transition-colors cursor-pointer shadow-[0_6px_16px_rgba(0,0,0,0.4)]"
            >
              {wicketAlerts ? <Bell className="w-4 h-4 text-amber-300" /> : <BellOff className="w-4 h-4 text-slate-300" />}
            </button>
          </div>
        </div>

        {/* Time-travel alert banner */}
        {isTimeTravel && timeTravelBall && (
          <div className="mb-4 flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-100 text-xs">
            <span>
              Viewing historical snapshot after <strong>Seq #{timeTravelBall.seq}</strong> (Innings {timeTravelBall.innings}, Over {timeTravelBall.over}.{timeTravelBall.ball})
            </span>
            <button
              type="button"
              onClick={onExitTimeTravel}
              className="shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-400 text-slate-950 font-semibold hover:bg-amber-300 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {t.backToLive}
            </button>
          </div>
        )}

        {/* Main Score Row */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 mb-1">
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: battingTeamObj.color }}
                aria-hidden="true"
              />
              <span className="text-sm font-semibold tracking-wide text-slate-100">
                {battingTeamObj.name} ({battingTeamObj.short})
              </span>
              <span className="text-xs text-slate-300">vs {bowlingTeamObj.short}</span>
            </div>

            <div className="flex items-baseline gap-3">
              <div
                aria-hidden="true"
                className="hidden sm:flex w-10 h-10 rounded-full items-center justify-center shrink-0 animate-seam-spin self-center shadow-inner"
                style={{
                  background: 'radial-gradient(circle at 32% 30%, #ef4444 0%, #b91c1c 58%, #450a0a 100%)',
                }}
              >
                <div className="w-8 h-[2px] border-t border-b border-dashed border-white/85 rotate-45" />
              </div>
              <span className="font-display text-5xl sm:text-6xl font-bold tracking-tight tabular-nums leading-none text-white">
                {displayScore.runs}/{displayScore.wickets}
              </span>
              <span className="font-mono text-lg sm:text-xl font-medium text-slate-200 tabular-nums">
                ({displayScore.overs} {t.overLabel})
              </span>
            </div>

            <p className="text-xs sm:text-sm text-slate-200 mt-2 font-medium">{displayScore.statusText}</p>
          </div>

          <div className="grid grid-cols-3 sm:flex sm:items-center gap-4 sm:gap-6 border-t sm:border-t-0 border-white/15 pt-3 sm:pt-0 text-left sm:text-right">
            <div>
              <p className="text-[11px] text-slate-300">{t.crr}</p>
              <p className="font-mono text-lg font-semibold tabular-nums text-white">{displayScore.runRate.toFixed(2)}</p>
            </div>
            {displayScore.requiredRunRate !== null ? (
              <div>
                <p className="text-[11px] text-slate-300">{t.rrr}</p>
                <p className="font-mono text-lg font-semibold tabular-nums text-amber-300">{displayScore.requiredRunRate.toFixed(2)}</p>
              </div>
            ) : (
              <div>
                <p className="text-[11px] text-slate-300">{t.foursSixes}</p>
                <p className="font-mono text-lg font-semibold tabular-nums text-white">
                  {displayScore.fours}/{displayScore.sixes}
                </p>
              </div>
            )}
            <div>
              <p className="text-[11px] text-slate-300">
                {displayScore.target ? t.target : t.extras}
              </p>
              <p className="font-mono text-lg font-semibold tabular-nums text-white">
                {displayScore.target ?? displayScore.extrasTotal}
              </p>
            </div>
          </div>
        </div>

        {/* Crease strip (Striker, Non-Striker, Bowler) */}
        <div className="mt-5 pt-4 border-t border-white/15 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="flex items-center justify-between md:justify-start md:gap-4">
            <div>
              <span className="text-slate-300">{t.onStrike}</span>
              <p className="font-semibold text-white mt-0.5">{displayScore.strikerStats.name}*</p>
            </div>
            <p className="font-mono tabular-nums text-sm font-semibold text-white">
              {displayScore.strikerStats.runs} <span className="text-slate-300 font-normal">({displayScore.strikerStats.balls})</span>
            </p>
          </div>
          <div className="flex items-center justify-between md:justify-start md:gap-4">
            <div>
              <span className="text-slate-300">{t.nonStriker}</span>
              <p className="font-semibold text-slate-100 mt-0.5">{displayScore.nonStrikerStats.name}</p>
            </div>
            <p className="font-mono tabular-nums text-sm font-semibold text-slate-100">
              {displayScore.nonStrikerStats.runs} <span className="text-slate-300 font-normal">({displayScore.nonStrikerStats.balls})</span>
            </p>
          </div>
          <div className="flex items-center justify-between md:justify-end md:gap-4">
            <div className="md:text-right">
              <span className="text-slate-300">{t.bowling}</span>
              <p className="font-semibold text-white mt-0.5">{displayScore.bowlerStats.name}</p>
            </div>
            <p className="font-mono tabular-nums text-sm font-semibold text-white">
              {displayScore.bowlerStats.wickets}/{displayScore.bowlerStats.runs}{' '}
              <span className="text-slate-300 font-normal">({displayScore.bowlerStats.overs})</span>
            </p>
          </div>
        </div>

        {/* Win probability meter (simple deterministic formula) + Recent balls */}
        <div className="mt-4 pt-3 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex-1 max-w-sm">
            <div className="flex items-center justify-between text-[11px] text-slate-200 mb-1.5">
              <span>{t.winEstimate} · {battingTeamObj.short} {probBat}%</span>
              <span>{bowlingTeamObj.short} {probBowl}%</span>
            </div>
            <div className="h-2 w-full rounded-full overflow-hidden bg-white/15 flex" role="progressbar" aria-valuenow={probBat} aria-valuemin={0} aria-valuemax={100} aria-label={`${battingTeamObj.short} win estimate ${probBat} percent`}>
              <div
                className="h-full transition-all duration-500"
                style={{ width: `${probBat}%`, backgroundColor: battingTeamObj.color }}
              />
              <div
                className="h-full transition-all duration-500"
                style={{ width: `${probBowl}%`, backgroundColor: bowlingTeamObj.color }}
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5" aria-label="Recent deliveries">
            <span className="text-[11px] text-slate-300 mr-1 shrink-0">{t.recent}</span>
            {displayScore.recentBalls.slice(-8).map((lbl, idx) => (
              <span
                key={`${lbl}-${idx}`}
                className={`min-w-[28px] h-7 px-1.5 rounded-md border text-[11px] font-mono font-semibold flex items-center justify-center shrink-0 tabular-nums ${ballToneClass(lbl)}`}
              >
                {lbl}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
