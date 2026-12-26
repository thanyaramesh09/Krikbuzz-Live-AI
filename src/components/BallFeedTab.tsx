import React, { useMemo, useState } from 'react';
import { BookOpen, Sparkles, Volume2, VolumeX, PlayCircle, X } from 'lucide-react';
import {
  ALLOWED_REACTIONS,
  CRICKET_GLOSSARY,
  type BallMessage,
  type CommentaryLang,
  type HighlightItem,
  type InningsSummary,
} from '../shared/types';
import { UI_STRINGS, localizeBallCommentary } from '../shared/i18n';
import { ballToneClass } from './ScoreboardHero';

interface Props {
  matchId: string;
  balls: BallMessage[];
  highlights: HighlightItem[];
  summaries: InningsSummary[];
  lang: CommentaryLang;
  speakEnabled: boolean;
  onToggleSpeak: () => void;
  onJumpToSeq: (seq: number) => void;
  reactionCounts: Record<string, number>;
  floatingReactions: Array<{ id: string; emoji: string; left: number }>;
  onSendReaction: (emoji: string) => void;
  loading: boolean;
}

export const BallFeedTab: React.FC<Props> = React.memo(({
  matchId,
  balls,
  highlights,
  summaries,
  lang,
  speakEnabled,
  onToggleSpeak,
  onJumpToSeq,
  reactionCounts,
  floatingReactions,
  onSendReaction,
  loading,
}) => {
  const [recap, setRecap] = useState<string | null>(null);
  const [recapLoading, setRecapLoading] = useState(false);
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [selectedTerm, setSelectedTerm] = useState(CRICKET_GLOSSARY[0]);

  const t = UI_STRINGS[lang];

  const loadRecap = async () => {
    setRecapLoading(true);
    try {
      const res = await fetch(`/api/matches/${encodeURIComponent(matchId)}/recap`);
      const data = await res.json();
      setRecap(data.recap || (lang === 'hi' ? 'अभी कोई सारांश उपलब्ध नहीं है।' : lang === 'hinglish' ? 'Abhi recap available nahi hai.' : 'No recap available yet.'));
    } catch {
      setRecap(lang === 'hi' ? 'अभी सारांश लोड नहीं हो सका।' : lang === 'hinglish' ? 'Recap load nahi ho paaya.' : 'Could not load recap right now.');
    } finally {
      setRecapLoading(false);
    }
  };

  const getBallText = (b: BallMessage): string => localizeBallCommentary(b, lang);

  const reversed = useMemo(() => [...balls].reverse(), [balls]);

  return (
    <div className="space-y-4">
      {/* Toolbar: Localized heading, Catch me up, Voice commentary, Glossary */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
            {t.ballByBall}
          </h2>
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            ({reversed.length})
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadRecap}
            disabled={recapLoading}
            className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131C2A] text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            {recapLoading ? t.summarizing : t.catchMeUp}
          </button>

          <button
            type="button"
            onClick={() => setGlossaryOpen(true)}
            className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131C2A] text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            {t.terms}
          </button>

          <button
            type="button"
            onClick={onToggleSpeak}
            aria-pressed={speakEnabled}
            aria-label={speakEnabled ? 'Mute spoken commentary' : 'Read commentary aloud'}
            title={speakEnabled ? 'Mute spoken commentary' : 'Read commentary aloud'}
            className={`min-h-[40px] min-w-[40px] rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
              speakEnabled
                ? 'bg-emerald-600 border-emerald-600 text-white'
                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131C2A] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {speakEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Catch me up recap card */}
      {recap && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 text-sm text-emerald-950 dark:text-emerald-100 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 mb-1">
              {lang === 'hi' ? 'मैच का सारांश' : lang === 'hinglish' ? 'Match Recap' : 'Match Recap'}
            </p>
            <p className="leading-relaxed">{recap}</p>
          </div>
          <button
            type="button"
            onClick={() => setRecap(null)}
            aria-label="Dismiss recap"
            className="p-1 text-emerald-700 dark:text-emerald-300 hover:opacity-75 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* G2 Innings summary card when an innings finishes */}
      {summaries.length > 0 && (
        <div className="p-4 rounded-2xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold">
              {t.inningsSummary} ({summaries[0].innings}) · {summaries[0].battingTeam} {summaries[0].runs}/{summaries[0].wickets} ({summaries[0].overs})
            </h3>
          </div>
          <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
            {summaries[0].highlights.map((h, i) => (
              <li key={i} className="leading-relaxed">{h}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Fan Reactions Burst Bar */}
      <div className="relative flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {ALLOWED_REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => onSendReaction(emoji)}
              className="min-h-[40px] min-w-[44px] px-2 rounded-xl bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 transition-transform flex items-center justify-center gap-1 text-sm cursor-pointer"
            >
              <span>{emoji}</span>
              {(reactionCounts[emoji] ?? 0) > 0 && (
                <span className="font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                  {reactionCounts[emoji]}
                </span>
              )}
            </button>
          ))}
        </div>
        {/* Floating reaction layer */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {floatingReactions.map((r) => (
            <span
              key={r.id}
              className="animate-float-up absolute bottom-2 text-2xl select-none"
              style={{ left: `${r.left}%` }}
              aria-hidden="true"
            >
              {r.emoji}
            </span>
          ))}
        </div>
      </div>

      {/* Auto Highlights Reel */}
      {highlights.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
            {t.autoHighlights} {lang === 'hi' ? '(स्कोर देखने के लिए टैप करें)' : lang === 'hinglish' ? '(replay ke liye tap karein)' : '(tap to replay score)'}
          </h3>
          <div className="flex gap-2.5 overflow-x-auto pb-1.5 thin-scroll">
            {highlights.slice(0, 8).map((h) => (
              <button
                key={h.seq}
                type="button"
                onClick={() => onJumpToSeq(h.seq)}
                className="shrink-0 w-52 text-left p-3 rounded-xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800 hover:border-emerald-500/70 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span
                    className={`text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded border ${ballToneClass(
                      h.label
                    )}`}
                  >
                    {h.label}
                  </span>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    Ov {h.over}.{h.ball}
                  </span>
                </div>
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">{h.title}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">{h.detail}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Ball-by-Ball Commentary List */}
      <div className="rounded-2xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80">
        {loading && balls.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            {lang === 'hi' ? 'लाइव गेंदें लोड हो रही हैं…' : lang === 'hinglish' ? 'Live balls load ho rahi hain…' : 'Loading live deliveries…'}
          </div>
        ) : reversed.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            {lang === 'hi'
              ? 'अगली गेंद की प्रतीक्षा की जा रही है।'
              : lang === 'hinglish'
              ? 'Agli ball ka intezaar hai.'
              : 'Waiting for the next delivery from the stadium simulator.'}
          </div>
        ) : (
          reversed.map((b, idx) => (
            <article
              key={b.seq}
              className={`p-4 flex items-start gap-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors ${
                idx === 0 ? 'animate-ball-pop' : ''
              }`}
            >
              <div className="flex flex-col items-center shrink-0 w-12">
                <span
                  className={`w-10 h-10 rounded-xl border text-xs font-mono font-bold flex items-center justify-center tabular-nums ${ballToneClass(
                    b.label
                  )}`}
                >
                  {b.label}
                </span>
                <span className="mt-1 text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {b.over - 1}.{b.ball === 6 ? '6' : b.ball}
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1">
                  <span className="truncate">
                    <strong className="text-slate-900 dark:text-slate-100 font-semibold">{b.bowler}</strong> to{' '}
                    <strong className="text-slate-900 dark:text-slate-100 font-semibold">{b.batter}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => onJumpToSeq(b.seq)}
                    className="shrink-0 flex items-center gap-1 font-mono text-[11px] text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
                    title="Inspect exact scorecard after this ball"
                  >
                    <PlayCircle className="w-3 h-3" />
                    #{b.seq}
                  </button>
                </div>
                <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed">{getBallText(b)}</p>
                {(b.wicket || b.runsBat === 4 || b.runsBat === 6) && (
                  <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                    {b.wicket
                      ? `${lang === 'hi' ? 'विकेट' : 'Wicket'} · ${b.wicket.kind}`
                      : b.runsBat === 6
                      ? lang === 'hi'
                        ? 'छक्का!'
                        : lang === 'hinglish'
                        ? 'Chhakka (6)!'
                        : 'Boundary Six'
                      : lang === 'hi'
                      ? 'चौका!'
                      : lang === 'hinglish'
                      ? 'Chauka (4)!'
                      : 'Boundary Four'}
                    <span aria-hidden="true"> · </span>
                    {lang === 'hi' ? 'अब स्कोर' : lang === 'hinglish' ? 'Score ab' : 'Score now'} {b.score.runs}/{b.score.wickets}
                  </p>
                )}
              </div>
            </article>
          ))
        )}
      </div>

      {/* Cricket Beginner Glossary Modal */}
      {glossaryOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Cricket Terms Explainer"
          onClick={() => setGlossaryOpen(false)}
        >
          <div
            className="w-full sm:max-w-lg max-h-[82vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800 shadow-2xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">
                {lang === 'hi' ? 'क्रिकेट के नियम' : lang === 'hinglish' ? 'Cricket Terms (Aasaan Bhasha)' : 'Cricket Terms Explained'}
              </h3>
              <button
                type="button"
                onClick={() => setGlossaryOpen(false)}
                aria-label="Close glossary"
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5 mb-4">
              {CRICKET_GLOSSARY.map((item) => (
                <button
                  key={item.term}
                  type="button"
                  onClick={() => setSelectedTerm(item)}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    selectedTerm.term === item.term
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {item.term}
                </button>
              ))}
            </div>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
              <p className="font-semibold text-base mb-1">{selectedTerm.term}</p>
              <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400 mb-2">{selectedTerm.short}</p>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{selectedTerm.detail}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
