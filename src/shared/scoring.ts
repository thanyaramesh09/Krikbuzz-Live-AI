import {
  BUCKET_ORDER,
  type BatterStats,
  type BowlerStats,
  type Bucket,
  type ExtraType,
  type MatchStateInternal,
  type ScoreSnapshot,
  type WicketEvent,
} from './types.js';

export const MAX_OVERS_T20 = 20;
export const MAX_LEGAL_BALLS = MAX_OVERS_T20 * 6;

export interface RawDelivery {
  runsBat: number;
  extra: ExtraType;
  extraRuns: number;
  wicket: WicketEvent | null;
}

export function formatOvers(legalBalls: number): string {
  const safe = Math.max(0, Math.floor(legalBalls));
  return `${Math.floor(safe / 6)}.${safe % 6}`;
}

export function calcRunRate(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Number(((runs * 6) / legalBalls).toFixed(2));
}

export function bucketOf(runs: number): Bucket {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function scorePredictionPoints(pick: Bucket, actualRuns: number): number {
  const actual = bucketOf(actualRuns);
  const gap = Math.abs(BUCKET_ORDER.indexOf(pick) - BUCKET_ORDER.indexOf(actual));
  if (gap === 0) return 10;
  if (gap === 1) return 3;
  return 0;
}

/**
 * Simple deterministic win probability model for the UI (NOT an AI call or betting line).
 * Uses runs needed, balls left, and wickets in hand in 2nd innings; run rate & wickets in 1st innings.
 */
export function computeWinProbabilityBatting(
  innings: 1 | 2,
  runs: number,
  wickets: number,
  legalBalls: number,
  target: number | null
): number {
  const wicketsInHand = Math.max(0, 10 - wickets);
  if (innings === 1) {
    const parRate = 8.4;
    const expected = (legalBalls / 6) * parRate;
    const diff = runs - expected;
    const wicketAdj = (wicketsInHand - (10 - (legalBalls / 120) * 5.2)) * 4.5;
    const raw = 50 + diff * 0.75 + wicketAdj;
    return Math.round(Math.max(15, Math.min(88, raw)));
  }

  if (target === null) return 50;
  if (runs >= target) return 100;
  const ballsLeft = Math.max(0, MAX_LEGAL_BALLS - legalBalls);
  if (ballsLeft === 0 || wicketsInHand === 0) return 0;

  const runsNeeded = target - runs;
  const rrr = (runsNeeded * 6) / ballsLeft;
  const wicketFactor = wicketsInHand / 10;
  // Center around par chase rate adjusted for wickets in hand
  const comfortableRate = 5.5 + wicketFactor * 5.2;
  const z = (comfortableRate - rrr) * 0.62 + (wicketsInHand - 4.5) * 0.14;
  const logistic = 1 / (1 + Math.exp(-z));
  return Math.round(Math.max(2, Math.min(98, logistic * 100)));
}

export function deliveryLabel(d: RawDelivery): string {
  if (d.wicket) return 'W';
  if (d.extra === 'wide') return d.extraRuns > 1 ? `${d.extraRuns}wd` : 'wd';
  if (d.extra === 'noball') return d.runsBat > 0 ? `${d.runsBat + d.extraRuns}nb` : 'nb';
  if (d.extra === 'bye') return `${d.extraRuns}b`;
  if (d.extra === 'legbye') return `${d.extraRuns}lb`;
  if (d.runsBat === 0) return '•';
  return String(d.runsBat);
}

export function getOpenOver(state: MatchStateInternal): { innings: 1 | 2; over: number } {
  const completedOvers = Math.floor(state.legalBalls / 6);
  // If we're at the start of an innings break, open over 1 of innings 2
  if (state.status === 'innings_break') {
    return { innings: 2, over: 1 };
  }
  // Current ball is inside over (completedOvers + 1). Only the NEXT unstarted over is open.
  const nextOver = completedOvers + 2;
  if (nextOver <= state.maxOvers) {
    return { innings: state.innings, over: nextOver };
  }
  // If in final over of innings 1, over 1 of innings 2 is open
  if (state.innings === 1) {
    return { innings: 2, over: 1 };
  }
  // If in final over of innings 2, next cycle innings 1 over 1
  return { innings: 1, over: 1 };
}

export function buildScoreSnapshot(state: MatchStateInternal): ScoreSnapshot {
  const battingTeam = state.innings === 1 ? state.teamA.short : state.teamB.short;
  const bowlingTeam = state.innings === 1 ? state.teamB.short : state.teamA.short;
  const striker = state.batters[state.strikerIdx] ?? state.batters[0];
  const nonStriker = state.batters[state.nonStrikerIdx] ?? state.batters[1];
  const bowler = state.bowlers[state.bowlerIdx] ?? state.bowlers[0];
  const ballsLeft = Math.max(0, MAX_LEGAL_BALLS - state.legalBalls);
  const requiredRunRate =
    state.innings === 2 && state.target !== null && ballsLeft > 0
      ? Number((((state.target - state.runs) * 6) / ballsLeft).toFixed(2))
      : null;

  return {
    runs: state.runs,
    wickets: state.wickets,
    legalBalls: state.legalBalls,
    overs: formatOvers(state.legalBalls),
    runRate: calcRunRate(state.runs, state.legalBalls),
    requiredRunRate: requiredRunRate !== null && requiredRunRate < 0 ? 0 : requiredRunRate,
    target: state.target,
    innings: state.innings,
    battingTeam,
    bowlingTeam,
    striker: striker.name,
    nonStriker: nonStriker.name,
    bowler: bowler.name,
    partnershipRuns: state.partnershipRuns,
    partnershipBalls: state.partnershipBalls,
    fours: state.fours,
    sixes: state.sixes,
    extrasTotal: state.wides + state.noBalls + state.byes + state.legByes,
    wides: state.wides,
    noBalls: state.noBalls,
    byes: state.byes,
    legByes: state.legByes,
    winProbBatting: computeWinProbabilityBatting(
      state.innings,
      state.runs,
      state.wickets,
      state.legalBalls,
      state.target
    ),
    statusText: state.statusText,
    recentBalls: [...state.recentBallLabels],
    strikerStats: {
      name: striker.name,
      runs: striker.runs,
      balls: striker.balls,
      fours: striker.fours,
      sixes: striker.sixes,
    },
    nonStrikerStats: {
      name: nonStriker.name,
      runs: nonStriker.runs,
      balls: nonStriker.balls,
      fours: nonStriker.fours,
      sixes: nonStriker.sixes,
    },
    bowlerStats: {
      name: bowler.name,
      overs: formatOvers(bowler.legalBalls),
      runs: bowler.runsConceded,
      wickets: bowler.wickets,
      econ: calcRunRate(bowler.runsConceded, bowler.legalBalls),
    },
  };
}

export interface AppliedBallResult {
  nextState: MatchStateInternal;
  inningsEnded: boolean;
  endedInningsNumber: 1 | 2 | null;
  cycleEnded: boolean;
  overCompleted: boolean;
  completedOverNo: number | null;
  completedOverRuns: number;
  completedOverWickets: number;
  ballOverNo: number; // 1-based over this delivery belongs to
  ballInOver: number; // legal balls completed in this over after this ball
  isLegal: boolean;
  totalRuns: number;
  batterName: string;
  bowlerName: string;
  label: string;
}

/**
 * Pure cricket scoring engine. Given current state and a raw delivery, computes
 * the exact next state following T20 cricket rules for wides, no-balls, byes,
 * leg-byes, wickets, strike rotation, overs, and innings transitions.
 */
export function applyDelivery(prev: MatchStateInternal, delivery: RawDelivery): AppliedBallResult {
  const s: MatchStateInternal = {
    ...prev,
    batters: prev.batters.map((b) => ({ ...b })),
    bowlers: prev.bowlers.map((bw) => ({ ...bw })),
    currentOverBalls: [...prev.currentOverBalls],
    recentBallLabels: [...prev.recentBallLabels],
    overHistory: [...prev.overHistory],
  };

  const batter = s.batters[s.strikerIdx];
  const bowler = s.bowlers[s.bowlerIdx];
  const batterName = batter.name;
  const bowlerName = bowler.name;

  const isWide = delivery.extra === 'wide';
  const isNoBall = delivery.extra === 'noball';
  const isBye = delivery.extra === 'bye';
  const isLegBye = delivery.extra === 'legbye';
  const isLegal = !isWide && !isNoBall;

  // Enforce free-hit rule: only run-out allowed off a free hit
  let effectiveWicket = delivery.wicket;
  if (s.freeHitNext && effectiveWicket && effectiveWicket.kind !== 'runout') {
    effectiveWicket = null;
  }
  if (isWide && effectiveWicket && effectiveWicket.kind !== 'runout' && effectiveWicket.kind !== 'stumped') {
    effectiveWicket = null;
  }

  const runsBat = isWide || isBye || isLegBye ? 0 : delivery.runsBat;
  const extraRuns = delivery.extra ? Math.max(1, delivery.extraRuns) : 0;
  const totalRuns = runsBat + extraRuns;
  const effectiveDelivery: RawDelivery = {
    runsBat,
    extra: delivery.extra,
    extraRuns,
    wicket: effectiveWicket,
  };

  const ballOverNo = Math.floor(s.legalBalls / 6) + 1;

  // Update team totals
  s.runs += totalRuns;
  s.partnershipRuns += totalRuns;
  if (isLegal) {
    s.legalBalls += 1;
    s.partnershipBalls += 1;
    bowler.legalBalls += 1;
    bowler.currentOverLegal += 1;
  }

  // Extras bookkeeping
  if (isWide) {
    s.wides += extraRuns;
    bowler.wides += 1;
  } else if (isNoBall) {
    s.noBalls += extraRuns;
    bowler.noBalls += 1;
  } else if (isBye) {
    s.byes += extraRuns;
  } else if (isLegBye) {
    s.legByes += extraRuns;
  }

  // Charged to bowler (byes & leg-byes are NOT charged to bowler)
  const chargedToBowler = isBye || isLegBye ? 0 : totalRuns;
  bowler.runsConceded += chargedToBowler;
  bowler.currentOverRuns += chargedToBowler;

  // Batter stats (wides are NOT faced by batter)
  if (!isWide) {
    batter.balls += 1;
  }
  if (runsBat > 0) {
    batter.runs += runsBat;
    if (runsBat === 4) {
      batter.fours += 1;
      s.fours += 1;
    } else if (runsBat === 6) {
      batter.sixes += 1;
      s.sixes += 1;
    }
  }
  if (isLegal && runsBat === 0 && extraRuns === 0 && !effectiveWicket) {
    bowler.dots += 1;
  }

  // Free hit flag update
  s.freeHitNext = isNoBall;

  // Wicket handling
  if (effectiveWicket) {
    s.wickets += 1;
    s.currentOverWickets += 1;
    batter.out = true;
    if (effectiveWicket.kind === 'bowled') {
      batter.dismissal = `b ${bowler.name}`;
      bowler.wickets += 1;
    } else if (effectiveWicket.kind === 'lbw') {
      batter.dismissal = `lbw b ${bowler.name}`;
      bowler.wickets += 1;
    } else if (effectiveWicket.kind === 'stumped') {
      batter.dismissal = `st ${effectiveWicket.fielder || 'wk'} b ${bowler.name}`;
      bowler.wickets += 1;
    } else if (effectiveWicket.kind === 'caught') {
      batter.dismissal = `c ${effectiveWicket.fielder || 'sub'} b ${bowler.name}`;
      bowler.wickets += 1;
    } else {
      batter.dismissal = `run out (${effectiveWicket.fielder || 'sub'})`;
    }

    s.partnershipRuns = 0;
    s.partnershipBalls = 0;

    if (s.nextBatterIdx < s.batters.length && s.wickets < 10) {
      s.strikerIdx = s.nextBatterIdx;
      s.nextBatterIdx += 1;
    }
  }

  // Strike rotation on odd runs (runs taken by running between wickets)
  const runningRuns = isWide ? Math.max(0, extraRuns - 1) : isNoBall ? runsBat : isBye || isLegBye ? extraRuns : runsBat;
  if (runningRuns % 2 === 1 && !effectiveWicket) {
    const tmp = s.strikerIdx;
    s.strikerIdx = s.nonStrikerIdx;
    s.nonStrikerIdx = tmp;
  }

  const label = deliveryLabel(effectiveDelivery);
  s.currentOverRuns += totalRuns;
  s.currentOverBalls.push(label);
  s.recentBallLabels.push(label);
  if (s.recentBallLabels.length > 12) {
    s.recentBallLabels = s.recentBallLabels.slice(-12);
  }

  const ballInOver = isLegal ? (s.legalBalls % 6 === 0 ? 6 : s.legalBalls % 6) : s.legalBalls % 6;
  const overCompleted = isLegal && s.legalBalls > 0 && s.legalBalls % 6 === 0;

  let completedOverNo: number | null = null;
  let completedOverRuns = 0;
  let completedOverWickets = 0;

  if (overCompleted) {
    completedOverNo = ballOverNo;
    completedOverRuns = s.currentOverRuns;
    completedOverWickets = s.currentOverWickets;
    if (bowler.currentOverRuns === 0 && bowler.currentOverLegal === 6) {
      bowler.maidens += 1;
    }
    s.overHistory.push({
      cycle: s.cycle,
      innings: s.innings,
      over: ballOverNo,
      runs: completedOverRuns,
      wickets: completedOverWickets,
      cumulativeRuns: s.runs,
      cumulativeWickets: s.wickets,
      bowler: bowler.name,
      balls: [...s.currentOverBalls],
    });
    if (s.overHistory.length > 40) {
      s.overHistory = s.overHistory.slice(-40);
    }

    // Rotate strike and switch bowler at end of over
    const tmp = s.strikerIdx;
    s.strikerIdx = s.nonStrikerIdx;
    s.nonStrikerIdx = tmp;

    bowler.currentOverRuns = 0;
    bowler.currentOverLegal = 0;
    s.lastBowlerIdx = s.bowlerIdx;
    s.bowlerIdx = pickNextBowlerIdx(s.bowlers, s.lastBowlerIdx, Math.floor(s.legalBalls / 6));
    s.currentOverBalls = [];
    s.currentOverRuns = 0;
    s.currentOverWickets = 0;
  }

  // Status text
  let inningsEnded = false;
  let endedInningsNumber: 1 | 2 | null = null;
  let cycleEnded = false;

  if (s.innings === 1) {
    if (s.legalBalls >= MAX_LEGAL_BALLS || s.wickets >= 10) {
      inningsEnded = true;
      endedInningsNumber = 1;
      s.firstInningsScore = {
        runs: s.runs,
        wickets: s.wickets,
        overs: formatOvers(s.legalBalls),
        team: s.teamA.short,
      };
      s.status = 'innings_break';
      s.inningsBreakTicks = 3;
      s.statusText = `Innings break · ${s.teamA.short} ${s.runs}/${s.wickets} (${formatOvers(s.legalBalls)}) · Target ${s.runs + 1}`;
    } else {
      s.statusText = `${s.teamA.short} batting · ${s.runs}/${s.wickets} (${formatOvers(s.legalBalls)} ov)`;
    }
  } else {
    const target = s.target ?? 180;
    if (s.runs >= target) {
      inningsEnded = true;
      endedInningsNumber = 2;
      cycleEnded = true;
      s.statusText = `${s.teamB.short} won by ${Math.max(1, 10 - s.wickets)} wickets`;
    } else if (s.legalBalls >= MAX_LEGAL_BALLS || s.wickets >= 10) {
      inningsEnded = true;
      endedInningsNumber = 2;
      cycleEnded = true;
      const margin = target - 1 - s.runs;
      s.statusText = margin === 0 ? 'Match tied!' : `${s.teamA.short} won by ${margin} runs`;
    } else {
      const need = target - s.runs;
      const rem = MAX_LEGAL_BALLS - s.legalBalls;
      s.statusText = `${s.teamB.short} need ${need} runs in ${rem} balls`;
    }
  }

  return {
    nextState: s,
    inningsEnded,
    endedInningsNumber,
    cycleEnded,
    overCompleted,
    completedOverNo,
    completedOverRuns,
    completedOverWickets,
    ballOverNo,
    ballInOver,
    isLegal,
    totalRuns,
    batterName,
    bowlerName,
    label,
  };
}

function pickNextBowlerIdx(bowlers: BowlerStats[], lastIdx: number, completedOvers: number): number {
  const candidates = bowlers
    .map((bw, idx) => ({ bw, idx }))
    .filter(({ bw, idx }) => idx !== lastIdx && bw.legalBalls < 24);
  if (candidates.length === 0) return (lastIdx + 1) % bowlers.length;
  // Rotate naturally using completed over number
  return candidates[completedOvers % candidates.length].idx;
}

/** Deterministic Mulberry32 PRNG step */
export function nextRand(seedState: number): { value: number; nextSeed: number } {
  let t = (seedState + 0x6d2b79f5) | 0;
  const nextSeed = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, nextSeed };
}

export const TEAM_A_INFO = { name: 'Mumbai Mavericks', short: 'MMV', color: '#1D4ED8' };
export const TEAM_B_INFO = { name: 'Bengaluru Strikers', short: 'BST', color: '#C82838' };

export const TEAM_A_BATTERS: Array<{ name: string; role: BatterStats['role'] }> = [
  { name: 'R. Sharma', role: 'opener' },
  { name: 'A. Rao', role: 'opener' },
  { name: 'S. Yadav', role: 'top' },
  { name: 'T. Varma', role: 'top' },
  { name: 'H. Pandya', role: 'middle' },
  { name: 'N. Wadhera', role: 'middle' },
  { name: 'T. David', role: 'finisher' },
  { name: 'R. Khan', role: 'finisher' },
  { name: 'J. Bumrah', role: 'bowler' },
  { name: 'A. Singh', role: 'bowler' },
  { name: 'P. Chawla', role: 'bowler' },
];

export const TEAM_B_BATTERS: Array<{ name: string; role: BatterStats['role'] }> = [
  { name: 'V. Kohli', role: 'opener' },
  { name: 'F. du Plessis', role: 'opener' },
  { name: 'R. Patidar', role: 'top' },
  { name: 'G. Maxwell', role: 'top' },
  { name: 'D. Karthik', role: 'middle' },
  { name: 'S. Dube', role: 'middle' },
  { name: 'M. Lomror', role: 'finisher' },
  { name: 'W. Hasaranga', role: 'finisher' },
  { name: 'M. Siraj', role: 'bowler' },
  { name: 'Y. Dayal', role: 'bowler' },
  { name: 'V. Kumar', role: 'bowler' },
];

export const TEAM_A_BOWLERS: Array<{ name: string; style: 'pace' | 'spin' }> = [
  { name: 'J. Bumrah', style: 'pace' },
  { name: 'A. Singh', style: 'pace' },
  { name: 'H. Pandya', style: 'pace' },
  { name: 'R. Khan', style: 'spin' },
  { name: 'P. Chawla', style: 'spin' },
];

export const TEAM_B_BOWLERS: Array<{ name: string; style: 'pace' | 'spin' }> = [
  { name: 'M. Siraj', style: 'pace' },
  { name: 'Y. Dayal', style: 'pace' },
  { name: 'V. Kumar', style: 'pace' },
  { name: 'G. Maxwell', style: 'spin' },
  { name: 'W. Hasaranga', style: 'spin' },
];

export function createInningsState(
  matchId: string,
  cycle: number,
  innings: 1 | 2,
  seedState: number,
  firstInningsScore: MatchStateInternal['firstInningsScore'] = null,
  prevOverHistory: MatchStateInternal['overHistory'] = []
): MatchStateInternal {
  const battingSquad = innings === 1 ? TEAM_A_BATTERS : TEAM_B_BATTERS;
  const bowlingSquad = innings === 1 ? TEAM_B_BOWLERS : TEAM_A_BOWLERS;
  const battingTeam = innings === 1 ? TEAM_A_INFO.short : TEAM_B_INFO.short;
  const bowlingTeam = innings === 1 ? TEAM_B_INFO.short : TEAM_A_INFO.short;
  const target = innings === 2 && firstInningsScore ? firstInningsScore.runs + 1 : null;

  return {
    matchId,
    title: 'Mumbai Mavericks vs Bengaluru Strikers',
    venue: 'Wankhede Stadium, Mumbai',
    format: 'T20',
    maxOvers: MAX_OVERS_T20,
    teamA: TEAM_A_INFO,
    teamB: TEAM_B_INFO,
    cycle,
    innings,
    status: 'live',
    inningsBreakTicks: 0,
    firstInningsScore,
    target,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    fours: 0,
    sixes: 0,
    wides: 0,
    noBalls: 0,
    byes: 0,
    legByes: 0,
    partnershipRuns: 0,
    partnershipBalls: 0,
    batters: battingSquad.map((p, idx) => ({
      name: p.name,
      role: p.role,
      team: battingTeam,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      out: false,
      order: idx + 1,
    })),
    bowlers: bowlingSquad.map((bw) => ({
      name: bw.name,
      team: bowlingTeam,
      style: bw.style,
      legalBalls: 0,
      runsConceded: 0,
      wickets: 0,
      dots: 0,
      wides: 0,
      noBalls: 0,
      currentOverRuns: 0,
      currentOverLegal: 0,
      maidens: 0,
    })),
    strikerIdx: 0,
    nonStrikerIdx: 1,
    nextBatterIdx: 2,
    bowlerIdx: 0,
    lastBowlerIdx: -1,
    currentOverBalls: [],
    currentOverRuns: 0,
    currentOverWickets: 0,
    recentBallLabels: [],
    overHistory: innings === 2 ? prevOverHistory : [],
    freeHitNext: false,
    statusText:
      innings === 2 && target
        ? `${TEAM_B_INFO.short} need ${target} runs in ${MAX_LEGAL_BALLS} balls`
        : `${TEAM_A_INFO.short} elected to bat first`,
    seedState,
  };
}

/** Generate a realistic T20 delivery weighted by batter role, bowler type, and phase of innings. */
export function generateRealisticDelivery(state: MatchStateInternal): { delivery: RawDelivery; nextSeed: number } {
  let seed = state.seedState;
  const roll = () => {
    const r = nextRand(seed);
    seed = r.nextSeed;
    return r.value;
  };

  const batter = state.batters[state.strikerIdx] ?? state.batters[0];
  const bowler = state.bowlers[state.bowlerIdx] ?? state.bowlers[0];
  const overNum = Math.floor(state.legalBalls / 6) + 1;
  const isPowerplay = overNum <= 6;
  const isDeath = overNum >= 16;

  // Extras ~5.5%
  const extraRoll = roll();
  if (extraRoll < 0.032) {
    const wRoll = roll();
    return {
      delivery: { runsBat: 0, extra: 'wide', extraRuns: wRoll < 0.85 ? 1 : 2, wicket: null },
      nextSeed: seed,
    };
  }
  if (extraRoll < 0.044) {
    const batHit = roll();
    return {
      delivery: { runsBat: batHit < 0.5 ? 0 : batHit < 0.8 ? 1 : 4, extra: 'noball', extraRuns: 1, wicket: null },
      nextSeed: seed,
    };
  }
  if (extraRoll < 0.056) {
    const lbRoll = roll();
    return {
      delivery: { runsBat: 0, extra: lbRoll < 0.5 ? 'legbye' : 'bye', extraRuns: lbRoll < 0.82 ? 1 : 2, wicket: null },
      nextSeed: seed,
    };
  }

  // Batter quality multiplier
  const roleBoost =
    batter.role === 'opener' || batter.role === 'top'
      ? 0.04
      : batter.role === 'finisher'
      ? 0.05
      : batter.role === 'bowler'
      ? -0.14
      : 0.02;

  const phaseAggression = isDeath ? 0.14 : isPowerplay ? 0.06 : 0;
  const wicketProb =
    (isDeath ? 0.075 : isPowerplay ? 0.048 : 0.045) +
    (batter.role === 'bowler' ? 0.08 : 0) -
    (bowler.name === 'J. Bumrah' || bowler.name === 'R. Khan' ? -0.02 : 0);

  const outcome = roll();

  if (outcome < wicketProb && !state.freeHitNext) {
    const kinds: WicketEvent['kind'][] = ['caught', 'caught', 'bowled', 'lbw', 'runout', 'stumped'];
    const kind = kinds[Math.floor(roll() * kinds.length)];
    const fielders = state.bowlers.map((b) => b.name);
    const fielder = fielders[Math.floor(roll() * fielders.length)];
    return {
      delivery: {
        runsBat: 0,
        extra: null,
        extraRuns: 0,
        wicket: { kind, playerOut: batter.name, fielder },
      },
      nextSeed: seed,
    };
  }

  // Runs distribution
  const pSix = Math.max(0.02, 0.065 + roleBoost * 0.55 + phaseAggression * 0.75);
  const pFour = Math.max(0.04, 0.125 + roleBoost * 0.65 + phaseAggression * 0.45);
  const pThree = 0.015;
  const pTwo = 0.095;
  const pOne = 0.34;
  // Remaining is dot ball

  const r = roll();
  let runsBat = 0;
  if (r < pSix) runsBat = 6;
  else if (r < pSix + pFour) runsBat = 4;
  else if (r < pSix + pFour + pThree) runsBat = 3;
  else if (r < pSix + pFour + pThree + pTwo) runsBat = 2;
  else if (r < pSix + pFour + pThree + pTwo + pOne) runsBat = 1;
  else runsBat = 0;

  return {
    delivery: { runsBat, extra: null, extraRuns: 0, wicket: null },
    nextSeed: seed,
  };
}
