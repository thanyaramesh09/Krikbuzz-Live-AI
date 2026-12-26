import React, { useState } from 'react';
import { TrendingUp, Flame, Gauge, PieChart } from 'lucide-react';
import type { CommentaryLang, MatchPublicDTO } from '../shared/types';
import { UI_STRINGS } from '../shared/i18n';
import { ballToneClass } from './ScoreboardHero';

interface Props {
  match: MatchPublicDTO;
  lang?: CommentaryLang;
}

/**
 * Broadcast-grade 3D-extruded analytics suite computed strictly from stored
 * match state (zero AI math). Includes interactive hover tooltips, beveled 3D
 * Manhattan bars, glowing Worm curve with par-pace guide, 3D Momentum wave,
 * Run Composition donut gauge, Projected 20-over totals, and Over Matrix.
 */
export const MomentumPanel: React.FC<Props> = ({ match, lang = 'en' }) => {
  const t = UI_STRINGS[lang];
  const { score, overHistory, cycle, innings } = match;
  const currentOvers = overHistory.filter((o) => o.cycle === cycle && o.innings === innings);

  const [hoverMan, setHoverMan] = useState<number | null>(null);
  const [hoverMom, setHoverMom] = useState<number | null>(null);
  const [hoverWorm, setHoverWorm] = useState<number | null>(null);

  const manSlice = currentOvers.slice(-14);
  const maxOverRuns = Math.max(12, ...manSlice.map((o) => o.runs));
  const wormSlice = currentOvers.slice(-20);
  const maxCumRuns = Math.max(40, ...wormSlice.map((o) => o.cumulativeRuns));

  // Rolling momentum index per completed over: (runs - 8.2) - (wickets * 5.5)
  const momentumSeries = currentOvers.slice(-12).map((ov) => ({
    over: ov.over,
    runs: ov.runs,
    wickets: ov.wickets,
    bowler: ov.bowler,
    delta: Number((ov.runs - 8.2 - ov.wickets * 5.5).toFixed(1)),
  }));
  const maxAbs = Math.max(10, ...momentumSeries.map((m) => Math.abs(m.delta)));

  // Phase splits
  const pp = currentOvers.filter((o) => o.over <= 6);
  const mid = currentOvers.filter((o) => o.over >= 7 && o.over <= 15);
  const death = currentOvers.filter((o) => o.over >= 16);
  const sumPhase = (list: typeof currentOvers) => ({
    overs: list.length,
    runs: list.reduce((s, o) => s + o.runs, 0),
    wickets: list.reduce((s, o) => s + o.wickets, 0),
  });
  const phases = [
    { label: `${t.powerplay} (1–6)`, accent: 'from-sky-500 to-blue-600', ...sumPhase(pp) },
    { label: `${t.middleOvers} (7–15)`, accent: 'from-emerald-500 to-teal-600', ...sumPhase(mid) },
    { label: `${t.deathOvers} (16–20)`, accent: 'from-amber-400 to-orange-600', ...sumPhase(death) },
  ];

  // Run Composition donut (pure deterministic totals)
  const fourRuns = score.fours * 4;
  const sixRuns = score.sixes * 6;
  const extraRuns = score.extrasTotal;
  const runningRuns = Math.max(0, score.runs - fourRuns - sixRuns - extraRuns);
  const totalComp = Math.max(1, fourRuns + sixRuns + extraRuns + runningRuns);
  const segments = [
    { label: '1s–3s', value: runningRuns, color: '#10b981' },
    { label: '4s', value: fourRuns, color: '#38bdf8' },
    { label: '6s', value: sixRuns, color: '#f59e0b' },
    { label: t.extras, value: extraRuns, color: '#a855f7' },
  ];
  const radius = 38;
  const circ = 2 * Math.PI * radius;
  let runningOffset = 0;

  // Run-rate projections
  const ballsLeft = Math.max(0, 120 - score.legalBalls);
  const oversLeft = ballsLeft / 6;
  const projections = [
    { label: t.crr, rate: score.runRate || 0, highlight: true },
    { label: '8.0 / ov', rate: 8, highlight: false },
    { label: '10.0 / ov', rate: 10, highlight: false },
    { label: '12.0 / ov', rate: 12, highlight: false },
  ].map((p) => ({
    ...p,
    total: Math.round(score.runs + oversLeft * p.rate),
  }));

  // Partnership split
  const sRuns = score.strikerStats.runs;
  const nsRuns = score.nonStrikerStats.runs;
  const pDenom = Math.max(1, sRuns + nsRuns);
  const sPct = Math.round((sRuns / pDenom) * 100);

  const activeMan = hoverMan !== null ? manSlice[hoverMan] : manSlice[manSlice.length - 1];
  const activeMom = hoverMom !== null ? momentumSeries[hoverMom] : momentumSeries[momentumSeries.length - 1];
  const activeWorm = hoverWorm !== null ? wormSlice[hoverWorm] : wormSlice[wormSlice.length - 1];

  return (
    <div className="space-y-4">
      {/* Row 1: 3D Extruded Manhattan + Glowing Worm Curve */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* 3D Extruded Manhattan Chart */}
        <section className="relative overflow-hidden p-4 rounded-2xl bg-gradient-to-br from-[#0F1B2B] via-[#101C2C] to-[#0A1320] text-white border border-white/10 shadow-[0_12px_32px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.08)]">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-amber-400" />
              {t.manhattanTitle}
            </h3>
            {activeMan && (
              <span className="text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-md bg-white/10 text-amber-300 border border-white/10">
                Ov {activeMan.over}: {activeMan.runs}r{activeMan.wickets ? ` · ${activeMan.wickets}W` : ''}
              </span>
            )}
          </div>

          {manSlice.length === 0 ? (
            <p className="text-xs text-slate-400 py-12 text-center">Completing first over…</p>
          ) : (
            <svg viewBox="0 0 340 156" className="w-full h-40 overflow-visible" role="img" aria-label="3D runs per over bar chart">
              <defs>
                <linearGradient id="manFrontBig" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fbbf24" />
                  <stop offset="100%" stopColor="#b45309" />
                </linearGradient>
                <linearGradient id="manFrontMid" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#34d399" />
                  <stop offset="100%" stopColor="#047857" />
                </linearGradient>
                <linearGradient id="manFrontLow" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#38bdf8" />
                  <stop offset="100%" stopColor="#1d4ed8" />
                </linearGradient>
              </defs>

              {/* Perspective grid floor lines */}
              {[0.25, 0.5, 0.75, 1].map((g) => {
                const y = 128 - g * 92;
                return (
                  <g key={g}>
                    <line x1="20" y1={y} x2="324" y2={y} stroke="rgba(148,163,184,0.14)" strokeDasharray="3 4" />
                    <text x="15" y={y + 3} textAnchor="end" className="fill-slate-500 text-[8px] font-mono">
                      {Math.round(g * maxOverRuns)}
                    </text>
                  </g>
                );
              })}
              {/* Ground stage shelf */}
              <polygon points="18,128 326,128 318,136 26,136" fill="rgba(15,23,42,0.75)" stroke="rgba(255,255,255,0.08)" />

              {manSlice.map((ov, i, arr) => {
                const slot = 294 / arr.length;
                const bw = Math.min(18, Math.max(8, slot - 7));
                const depth = 5;
                const x = 24 + i * slot + (slot - bw - depth) / 2;
                const h = Math.max(6, (ov.runs / maxOverRuns) * 90);
                const y = 128 - h;
                const isActive = hoverMan === i;
                const frontFill =
                  ov.runs >= 11 ? 'url(#manFrontBig)' : ov.runs >= 6 ? 'url(#manFrontMid)' : 'url(#manFrontLow)';
                const topFill = ov.runs >= 11 ? '#fde68a' : ov.runs >= 6 ? '#6ee7b7' : '#7dd3fc';
                const sideFill = ov.runs >= 11 ? '#92400e' : ov.runs >= 6 ? '#065f46' : '#1e3a8a';

                return (
                  <g
                    key={`${ov.innings}-${ov.over}`}
                    onMouseEnter={() => setHoverMan(i)}
                    onMouseLeave={() => setHoverMan(null)}
                    className="cursor-pointer"
                    style={{ opacity: hoverMan === null || isActive ? 1 : 0.62, transition: 'opacity 160ms ease' }}
                  >
                    {/* Right extruded side face */}
                    <polygon
                      points={`${x + bw},${y} ${x + bw + depth},${y - depth} ${x + bw + depth},${128 - depth} ${x + bw},128`}
                      fill={sideFill}
                    />
                    {/* Top beveled face */}
                    <polygon
                      points={`${x},${y} ${x + depth},${y - depth} ${x + bw + depth},${y - depth} ${x + bw},${y}`}
                      fill={topFill}
                    />
                    {/* Front face */}
                    <rect x={x} y={y} width={bw} height={h} fill={frontFill} rx={1} />
                    {/* Wicket beacon */}
                    {ov.wickets > 0 && (
                      <g>
                        <circle cx={x + bw / 2 + 2} cy={Math.max(12, y - 13)} r={4.5} fill="#ef4444" stroke="#fecaca" strokeWidth="1" />
                        <text x={x + bw / 2 + 2} y={Math.max(15, y - 10)} textAnchor="middle" className="fill-white text-[6.5px] font-bold">
                          W
                        </text>
                      </g>
                    )}
                    <text x={x + bw / 2 + 1} y={147} textAnchor="middle" className="fill-slate-400 text-[8.5px] font-mono">
                      {ov.over}
                    </text>
                  </g>
                );
              })}
            </svg>
          )}
        </section>

        {/* Glowing Cumulative Worm & Par Pace Curve */}
        <section className="relative overflow-hidden p-4 rounded-2xl bg-gradient-to-br from-[#0F1B2B] via-[#101C2C] to-[#0A1320] text-white border border-white/10 shadow-[0_12px_32px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.08)]">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <Gauge className="w-3.5 h-3.5 text-sky-400" />
              {t.wormTitle}
            </h3>
            {activeWorm && (
              <span className="text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-md bg-white/10 text-emerald-300 border border-white/10">
                Ov {activeWorm.over}: {activeWorm.cumulativeRuns} runs
              </span>
            )}
          </div>

          {wormSlice.length === 0 ? (
            <p className="text-xs text-slate-400 py-12 text-center">Completing first over…</p>
          ) : (
            <svg viewBox="0 0 340 156" className="w-full h-40 overflow-visible" role="img" aria-label="Cumulative runs curve">
              <defs>
                <linearGradient id="wormStroke" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#38bdf8" />
                  <stop offset="60%" stopColor="#10b981" />
                  <stop offset="100%" stopColor="#fbbf24" />
                </linearGradient>
                <linearGradient id="wormArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="rgba(16,185,129,0.42)" />
                  <stop offset="100%" stopColor="rgba(16,185,129,0.0)" />
                </linearGradient>
                <filter id="wormGlow" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="2.5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {[0.25, 0.5, 0.75, 1].map((g) => {
                const y = 128 - g * 98;
                return (
                  <g key={g}>
                    <line x1="28" y1={y} x2="322" y2={y} stroke="rgba(148,163,184,0.14)" strokeDasharray="3 4" />
                    <text x="22" y={y + 3} textAnchor="end" className="fill-slate-500 text-[8px] font-mono">
                      {Math.round(g * maxCumRuns)}
                    </text>
                  </g>
                );
              })}

              {(() => {
                const pts = wormSlice.map((ov, i) => {
                  const x = wormSlice.length === 1 ? 175 : 28 + (i / (wormSlice.length - 1)) * 294;
                  const y = 128 - (ov.cumulativeRuns / maxCumRuns) * 96;
                  return { x, y, ov };
                });
                const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
                const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} 128 L ${pts[0].x.toFixed(1)} 128 Z`;
                // Par pace reference line (8.5 rpo)
                const parEndY = Math.max(24, 128 - ((wormSlice[wormSlice.length - 1].over * 8.5) / maxCumRuns) * 96);

                return (
                  <>
                    <line x1="28" y1="128" x2="322" y2={parEndY} stroke="rgba(251,191,36,0.38)" strokeWidth="1.2" strokeDasharray="4 4" />
                    <text x="320" y={Math.max(18, parEndY - 4)} textAnchor="end" className="fill-amber-300/75 text-[7.5px] font-mono">
                      Par 8.5/ov
                    </text>

                    <path d={areaPath} fill="url(#wormArea)" />
                    <path
                      d={linePath}
                      fill="none"
                      stroke="url(#wormStroke)"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      filter="url(#wormGlow)"
                    />

                    {pts.map((p, i) => (
                      <g
                        key={p.ov.over}
                        onMouseEnter={() => setHoverWorm(i)}
                        onMouseLeave={() => setHoverWorm(null)}
                        className="cursor-pointer"
                      >
                        <circle cx={p.x} cy={p.y} r="10" fill="transparent" />
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r={p.ov.wickets > 0 ? 4.8 : hoverWorm === i ? 4.8 : 3}
                          fill={p.ov.wickets > 0 ? '#ef4444' : '#34d399'}
                          stroke="#0F1B2B"
                          strokeWidth="1.5"
                        />
                        {(i === 0 || i === pts.length - 1 || i % Math.max(1, Math.ceil(pts.length / 5)) === 0) && (
                          <text x={p.x} y="146" textAnchor="middle" className="fill-slate-400 text-[8.5px] font-mono">
                            {p.ov.over}
                          </text>
                        )}
                      </g>
                    ))}
                  </>
                );
              })()}
            </svg>
          )}
        </section>
      </div>

      {/* Row 2: 3D Momentum Wave + Run Composition Donut Gauge */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="relative overflow-hidden p-4 rounded-2xl bg-gradient-to-br from-[#0F1B2B] via-[#101C2C] to-[#0A1320] text-white border border-white/10 shadow-[0_12px_32px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.08)]">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
              {t.momentumTitle}
            </h3>
            <span className="text-[10px] font-mono text-slate-300">
              {activeMom ? `Ov ${activeMom.over} (${activeMom.delta >= 0 ? '+' : ''}${activeMom.delta})` : `${score.battingTeam} ↑ · ${score.bowlingTeam} ↓`}
            </span>
          </div>

          {momentumSeries.length === 0 ? (
            <p className="text-xs text-slate-400 py-10 text-center">Completing first over…</p>
          ) : (
            <svg viewBox="0 0 320 132" className="w-full h-36" role="img" aria-label="Over-by-over 3D momentum wave">
              <defs>
                <linearGradient id="momUp" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#34d399" />
                  <stop offset="100%" stopColor="#047857" />
                </linearGradient>
                <linearGradient id="momDn" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#be123c" />
                  <stop offset="100%" stopColor="#fb7185" />
                </linearGradient>
              </defs>
              <line x1="16" y1="64" x2="304" y2="64" stroke="rgba(226,232,240,0.32)" strokeWidth="1" strokeDasharray="3 3" />
              {momentumSeries.map((m, i, arr) => {
                const slot = 288 / arr.length;
                const bw = Math.min(18, Math.max(8, slot - 7));
                const d = 4;
                const x = 16 + i * slot + (slot - bw - d) / 2;
                const h = Math.max(5, (Math.abs(m.delta) / maxAbs) * 46);
                const y = m.delta >= 0 ? 64 - h : 64;
                const up = m.delta >= 0;
                return (
                  <g
                    key={m.over}
                    onMouseEnter={() => setHoverMom(i)}
                    onMouseLeave={() => setHoverMom(null)}
                    className="cursor-pointer"
                    style={{ opacity: hoverMom === null || hoverMom === i ? 1 : 0.6 }}
                  >
                    <polygon
                      points={`${x + bw},${y} ${x + bw + d},${y - d} ${x + bw + d},${y + h - d} ${x + bw},${y + h}`}
                      fill={up ? '#065f46' : '#881337'}
                    />
                    <polygon
                      points={`${x},${y} ${x + d},${y - d} ${x + bw + d},${y - d} ${x + bw},${y}`}
                      fill={up ? '#6ee7b7' : '#fda4af'}
                    />
                    <rect x={x} y={y} width={bw} height={h} fill={up ? 'url(#momUp)' : 'url(#momDn)'} rx={1} />
                    <text x={x + bw / 2 + 1} y={124} textAnchor="middle" className="fill-slate-400 text-[8.5px] font-mono">
                      {m.over}
                    </text>
                  </g>
                );
              })}
            </svg>
          )}
        </section>

        {/* Run Composition 3D Ring Donut + Projections + Partnership */}
        <section className="p-4 rounded-2xl bg-gradient-to-br from-[#0F1B2B] via-[#101C2C] to-[#0A1320] text-white border border-white/10 shadow-[0_12px_32px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.08)] space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <PieChart className="w-3.5 h-3.5 text-sky-400" />
              {t.runComposition}
            </h3>
            <span className="text-[11px] font-mono tabular-nums text-slate-300">
              {score.runs} runs · {score.fours}×4 · {score.sixes}×6
            </span>
          </div>

          <div className="flex items-center gap-4">
            <div className="relative w-24 h-24 shrink-0">
              <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90 drop-shadow-[0_6px_14px_rgba(0,0,0,0.45)]">
                <circle cx="50" cy="50" r={radius} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="11" />
                {segments.map((seg) => {
                  const len = (seg.value / totalComp) * circ;
                  const dashArray = `${len} ${circ - len}`;
                  const el = (
                    <circle
                      key={seg.label}
                      cx="50"
                      cy="50"
                      r={radius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="11"
                      strokeDasharray={dashArray}
                      strokeDashoffset={-runningOffset}
                      strokeLinecap="butt"
                    />
                  );
                  runningOffset += len;
                  return el;
                })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="font-mono text-base font-bold tabular-nums leading-none">{score.runs}</span>
                <span className="text-[9px] text-slate-400 mt-0.5">{t.overLabel} {score.overs}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-x-4 gap-y-2 flex-1 text-xs">
              {segments.map((seg) => (
                <div key={seg.label} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-slate-300">
                    <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: seg.color }} />
                    {seg.label}
                  </span>
                  <span className="font-mono font-bold tabular-nums text-white">{seg.value}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Current Pair Ribbon */}
          <div>
            <div className="flex items-center justify-between text-[11px] mb-1.5">
              <span className="font-semibold text-slate-100">
                {t.currentPair} · {score.partnershipRuns} ({score.partnershipBalls}b)
              </span>
              <span className="text-slate-300 font-mono tabular-nums truncate ml-2">
                {score.strikerStats.name.split(' ')[0]} {sRuns} · {score.nonStrikerStats.name.split(' ')[0]} {nsRuns}
              </span>
            </div>
            <div className="h-2.5 rounded-full overflow-hidden bg-white/10 flex shadow-inner">
              <div className="h-full bg-gradient-to-r from-emerald-400 to-teal-500 transition-all duration-500" style={{ width: `${sPct}%` }} />
              <div className="h-full bg-gradient-to-r from-sky-400 to-blue-600 transition-all duration-500" style={{ width: `${100 - sPct}%` }} />
            </div>
          </div>
        </section>
      </div>

      {/* Row 3: Elevated Projected Totals Deck + Phase Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="p-4 rounded-2xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800 shadow-sm">
          <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-3">
            {t.projectedTitle}
          </h3>
          <div className="grid grid-cols-4 gap-2">
            {projections.map((p) => (
              <div
                key={p.label}
                className={`p-2.5 rounded-xl border text-center transition-transform hover:-translate-y-0.5 ${
                  p.highlight
                    ? 'bg-gradient-to-b from-emerald-500/15 to-emerald-600/5 border-emerald-500/40'
                    : 'bg-slate-50 dark:bg-slate-900/70 border-slate-200/80 dark:border-slate-800'
                }`}
              >
                <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{p.label}</p>
                <p className={`font-mono text-lg font-bold tabular-nums mt-0.5 ${p.highlight ? 'text-emerald-700 dark:text-emerald-300' : ''}`}>
                  {p.total}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="p-4 rounded-2xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800 shadow-sm">
          <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-3">
            {t.phaseBreakdown}
          </h3>
          <div className="grid grid-cols-3 gap-2">
            {phases.map((ph) => (
              <div
                key={ph.label}
                className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800"
              >
                <div className={`h-1 w-8 rounded-full bg-gradient-to-r ${ph.accent} mb-2`} />
                <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{ph.label}</p>
                <p className="font-mono text-xs font-bold tabular-nums mt-0.5">
                  {ph.overs > 0 ? `${ph.runs}/${ph.wickets} (${ph.overs})` : '—'}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Over-by-Over Ball Matrix */}
      {currentOvers.length > 0 && (
        <section className="p-4 rounded-2xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800 shadow-sm">
          <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-3">
            {t.overMatrix} (Innings {innings})
          </h3>
          <div className="space-y-2 max-h-60 overflow-y-auto thin-scroll pr-1">
            {[...currentOvers].reverse().map((ov) => (
              <div
                key={`${ov.innings}-${ov.over}`}
                className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 py-2 border-b last:border-b-0 border-slate-100 dark:border-slate-800/80"
              >
                <div className="flex items-center gap-2.5 min-w-[140px]">
                  <span className="font-mono text-xs font-bold tabular-nums w-11 text-slate-500 dark:text-slate-400">
                    Ov {ov.over}
                  </span>
                  <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                    {ov.bowler}
                  </span>
                </div>
                <div className="flex items-center gap-1 flex-wrap flex-1">
                  {ov.balls.map((lbl, idx) => (
                    <span
                      key={idx}
                      className={`min-w-[24px] h-6 px-1 rounded border text-[10px] font-mono font-semibold flex items-center justify-center tabular-nums ${ballToneClass(
                        lbl
                      )}`}
                    >
                      {lbl}
                    </span>
                  ))}
                </div>
                <span className="font-mono text-xs font-bold tabular-nums text-right min-w-[60px]">
                  {ov.runs}r{ov.wickets > 0 ? ` · ${ov.wickets}W` : ''}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
