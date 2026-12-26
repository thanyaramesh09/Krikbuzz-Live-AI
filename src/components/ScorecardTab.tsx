import React from 'react';
import { History, Share2, RotateCcw } from 'lucide-react';
import { formatOvers, calcRunRate } from '../shared/scoring';
import type { BallMessage, CommentaryLang, MatchPublicDTO } from '../shared/types';
import { UI_STRINGS } from '../shared/i18n';
import { MomentumPanel } from './MomentumPanel';

interface Props {
  match: MatchPublicDTO;
  timeTravelBall: BallMessage | null;
  onScrubSeq: (seq: number) => void;
  onExitTimeTravel: () => void;
  minSeq: number;
  lang?: CommentaryLang;
}

export const ScorecardTab: React.FC<Props> = ({
  match,
  timeTravelBall,
  onScrubSeq,
  onExitTimeTravel,
  minSeq,
  lang = 'en',
}) => {
  const t = UI_STRINGS[lang];
  const sliderValue = timeTravelBall ? timeTravelBall.seq : match.lastSeq;
  const maxSeq = Math.max(minSeq + 1, match.lastSeq);

  // Shareable PNG Score Card rendered in browser via Canvas (zero server cost)
  const shareScorecard = async () => {
    const score = timeTravelBall ? timeTravelBall.score : match.score;
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 900, 480);
    grad.addColorStop(0, '#0B111A');
    grad.addColorStop(1, '#12322A');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 900, 480);

    ctx.fillStyle = '#34D399';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('KRIKBUZZ LIVE', 56, 68);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '20px sans-serif';
    ctx.fillText(`${match.title} · ${match.venue}`, 56, 108);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 112px sans-serif';
    ctx.fillText(`${score.battingTeam} ${score.runs}/${score.wickets}`, 56, 250);

    ctx.fillStyle = '#E2E8F0';
    ctx.font = 'bold 34px monospace';
    ctx.fillText(`${score.overs} ov   CRR ${score.runRate.toFixed(2)}`, 56, 308);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '22px sans-serif';
    ctx.fillText(score.statusText, 56, 360);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '20px monospace';
    ctx.fillText(
      `Batting: ${score.strikerStats.name}* ${score.strikerStats.runs}(${score.strikerStats.balls})  ·  Bowling: ${score.bowlerStats.name} ${score.bowlerStats.wickets}/${score.bowlerStats.runs}`,
      56,
      422
    );

    canvas.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], 'krikbuzz-score.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: 'Krikbuzz Live Score' });
          return;
        } catch {
          // User cancelled or unsupported — fall back to download
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `krikbuzz-${score.battingTeam}-${score.runs}-${score.wickets}.png`;
      a.click();
      URL.revokeObjectURL(url);
    }, 'image/png');
  };

  return (
    <div className="space-y-5">
      {/* Time-Travel Scorecard Slider + Share Image */}
      <section className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-sm font-semibold">{t.timeTravel}</h3>
          </div>
          <div className="flex items-center gap-2">
            {timeTravelBall && (
              <button
                type="button"
                onClick={onExitTimeTravel}
                className="min-h-[36px] px-2.5 rounded-lg bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> {t.backToLive}
              </button>
            )}
            <button
              type="button"
              onClick={shareScorecard}
              className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" /> {t.shareCard}
            </button>
          </div>
        </div>

        <div>
          <input
            type="range"
            min={minSeq}
            max={maxSeq}
            value={sliderValue}
            onChange={(e) => onScrubSeq(Number(e.target.value))}
            aria-label="Scrub match ball sequence"
            className="w-full accent-emerald-600 cursor-pointer"
          />
          <div className="flex justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums mt-1">
            <span>Seq #{minSeq}</span>
            <span>
              {timeTravelBall
                ? `Snapshot #${timeTravelBall.seq} (${timeTravelBall.score.runs}/${timeTravelBall.score.wickets})`
                : `Live #${match.lastSeq}`}
            </span>
          </div>
        </div>
      </section>

      {/* Upgraded 3D Manhattan, Worm, Momentum, Donut, Phase Splits & Over Matrix */}
      <MomentumPanel match={match} lang={lang} />

      {/* Batting Table */}
      <section className="rounded-2xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold">Batting · {match.score.battingTeam}</h3>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            Extras {match.score.extrasTotal} (wd {match.score.wides}, nb {match.score.noBalls}, b {match.score.byes}, lb {match.score.legByes})
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-4 text-left font-medium">Batter</th>
                <th className="py-2.5 px-3 text-right font-medium">R</th>
                <th className="py-2.5 px-3 text-right font-medium">B</th>
                <th className="py-2.5 px-3 text-right font-medium">4s</th>
                <th className="py-2.5 px-3 text-right font-medium">6s</th>
                <th className="py-2.5 px-4 text-right font-medium">SR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {match.batters
                .filter((b) => b.balls > 0 || b.out || b.name === match.score.striker || b.name === match.score.nonStriker)
                .map((b) => {
                  const isStriker = b.name === match.score.striker && !b.out;
                  const sr = b.balls > 0 ? ((b.runs * 100) / b.balls).toFixed(1) : '0.0';
                  return (
                    <tr key={b.name}>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {b.name}
                          {isStriker ? '*' : ''}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {b.out ? b.dismissal : 'not out'}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold tabular-nums">{b.runs}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-500">{b.balls}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-500">{b.fours}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-500">{b.sixes}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">{sr}</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bowling Table */}
      <section className="rounded-2xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold">Bowling · {match.score.bowlingTeam}</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-4 text-left font-medium">Bowler</th>
                <th className="py-2.5 px-3 text-right font-medium">O</th>
                <th className="py-2.5 px-3 text-right font-medium">M</th>
                <th className="py-2.5 px-3 text-right font-medium">R</th>
                <th className="py-2.5 px-3 text-right font-medium">W</th>
                <th className="py-2.5 px-4 text-right font-medium">Econ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {match.bowlers.map((bw) => (
                <tr key={bw.name}>
                  <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100">
                    {bw.name}
                    {bw.name === match.score.bowler ? ' *' : ''}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-500">
                    {formatOvers(bw.legalBalls)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-500">{bw.maidens}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-500">{bw.runsConceded}</td>
                  <td className="py-3 px-3 text-right font-mono font-bold tabular-nums">{bw.wickets}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {calcRunRate(bw.runsConceded, bw.legalBalls).toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
