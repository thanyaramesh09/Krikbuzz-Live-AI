import React from 'react';
import { Sparkles } from 'lucide-react';

export interface BoundaryCelebration {
  seq: number;
  runs: 4 | 6;
  batter: string;
}

interface Props {
  celebration: BoundaryCelebration | null;
  lowData?: boolean;
}

const SPARKS = Array.from({ length: 12 }, (_, i) => ({
  angle: `${i * 30}deg`,
  dist: `${i % 2 === 0 ? 48 : 34}px`,
  delay: `${(i % 3) * 35}ms`,
}));

export const BoundaryCracker: React.FC<Props> = ({ celebration, lowData = false }) => {
  if (!celebration) return null;

  const isSix = celebration.runs === 6;
  const accentText = isSix ? 'text-amber-300' : 'text-sky-300';
  const badgeBg = isSix
    ? 'bg-gradient-to-br from-amber-500 to-orange-600 text-slate-950'
    : 'bg-gradient-to-br from-sky-400 to-blue-600 text-white';
  const sparkColor = isSix ? 'bg-amber-300' : 'bg-sky-300';
  const ringBorder = isSix ? 'border-amber-400/70' : 'border-sky-400/70';

  return (
    <div
      key={celebration.seq}
      aria-live="off"
      className="pointer-events-none fixed bottom-20 right-4 md:bottom-6 md:right-6 z-40 select-none"
    >
      <div className="relative animate-cracker-pop">
        {/* Radial cracker burst (skipped in low-data mode) */}
        {!lowData && (
          <div className="absolute -top-2 -left-2 w-14 h-14 pointer-events-none" aria-hidden="true">
            <span
              className={`absolute left-1/2 top-1/2 w-11 h-11 rounded-full border-2 ${ringBorder} animate-cracker-ring`}
            />
            {SPARKS.map((s, idx) => (
              <span
                key={idx}
                style={
                  {
                    '--angle': s.angle,
                    '--dist': s.dist,
                    animationDelay: s.delay,
                  } as React.CSSProperties
                }
                className={`absolute left-1/2 top-1/2 w-1.5 h-3.5 rounded-full ${sparkColor} animate-cracker-spark`}
              />
            ))}
          </div>
        )}

        {/* Compact corner badge telling the user it is a 4 or 6 */}
        <div
          className={`relative flex items-center gap-3 pl-2.5 pr-4 py-2 rounded-2xl bg-[#0B1422]/95 text-white border shadow-2xl ${
            isSix ? 'border-amber-400/50 shadow-amber-500/20' : 'border-sky-400/50 shadow-sky-500/20'
          }`}
        >
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-display text-2xl font-extrabold leading-none shrink-0 ${badgeBg}`}>
            {celebration.runs}
          </div>
          <div className="min-w-0">
            <div className={`flex items-center gap-1 font-display text-base font-bold tracking-wide leading-tight ${accentText}`}>
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              {isSix ? 'IT’S A SIX!' : 'IT’S A FOUR!'}
            </div>
            <p className="text-[11px] text-slate-300 truncate max-w-[140px]">
              {celebration.batter} · +{celebration.runs} runs
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
