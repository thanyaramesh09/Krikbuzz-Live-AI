import {
  applyDelivery,
  buildScoreSnapshot,
  createInningsState,
  generateRealisticDelivery,
  getOpenOver,
  type RawDelivery,
} from '../src/shared/scoring.js';
import type { BallMessage, MatchStateInternal } from '../src/shared/types.js';
import { generateBallCommentary, generateInningsSummary } from './ai.js';
import {
  db,
  getLeaderboard,
  getMatchRow,
  insertBallRow,
  saveInningsSummary,
  saveMatchState,
  scoreOverPredictions,
  updateBallCommentary,
} from './db.js';
import { broadcastBall, broadcastEvent, getViewerCount } from './hub.js';

let simIntervalMs = Math.max(1500, Math.min(15000, Number(process.env.BALL_INTERVAL_MS || 3000)));

export function getSimIntervalMs(): number {
  return simIntervalMs;
}

export function setSimIntervalMs(ms: number): number {
  simIntervalMs = Math.max(1500, Math.min(15000, Math.round(ms)));
  if (loopTimer) {
    clearTimeout(loopTimer);
    loopTimer = null;
    startSimulatorLoop();
  }
  return simIntervalMs;
}

let loopTimer: ReturnType<typeof setTimeout> | null = null;
let ticking = false;

export type ForcedSimAction =
  | 'ball'
  | 'six'
  | 'four'
  | 'wicket'
  | 'wide'
  | 'noball'
  | 'end_innings'
  | 'pause'
  | 'resume'
  | 'reset_cycle';

function instantFallbackLine(ball: BallMessage): string {
  if (ball.wicket) return `WICKET! ${ball.bowler} dismisses ${ball.batter} (${ball.wicket.kind}).`;
  if (ball.extra === 'wide') return `Wide from ${ball.bowler}, ${ball.extraRuns} extra.`;
  if (ball.extra === 'noball') return `No-ball from ${ball.bowler}, Free Hit coming up.`;
  if (ball.runsBat === 6) return `SIX! ${ball.batter} sends ${ball.bowler} over the ropes.`;
  if (ball.runsBat === 4) return `FOUR! ${ball.batter} drives ${ball.bowler} to the boundary.`;
  if (ball.runsBat === 0) return `Dot ball from ${ball.bowler} to ${ball.batter}.`;
  return `${ball.batter} takes ${ball.runsBat} off ${ball.bowler}.`;
}

function makeForcedDelivery(action: ForcedSimAction, state: MatchStateInternal): { delivery: RawDelivery; nextSeed: number } {
  const batter = state.batters[state.strikerIdx]?.name || 'Batter';
  const fielder = state.bowlers[0]?.name || 'Fielder';
  switch (action) {
    case 'six':
      return { delivery: { runsBat: 6, extra: null, extraRuns: 0, wicket: null }, nextSeed: state.seedState };
    case 'four':
      return { delivery: { runsBat: 4, extra: null, extraRuns: 0, wicket: null }, nextSeed: state.seedState };
    case 'wicket':
      return {
        delivery: { runsBat: 0, extra: null, extraRuns: 0, wicket: { kind: 'caught', playerOut: batter, fielder } },
        nextSeed: state.seedState,
      };
    case 'wide':
      return { delivery: { runsBat: 0, extra: 'wide', extraRuns: 1, wicket: null }, nextSeed: state.seedState };
    case 'noball':
      return { delivery: { runsBat: 1, extra: 'noball', extraRuns: 1, wicket: null }, nextSeed: state.seedState };
    default:
      return generateRealisticDelivery(state);
  }
}

export async function tickMatch(
  matchId: string,
  action: ForcedSimAction = 'ball',
  manual = false
): Promise<{ ball?: BallMessage; status: string; openOver?: { innings: 1 | 2; over: number }; cycle?: number }> {
  const row = getMatchRow(matchId);
  if (!row) throw new Error('Match not found');
  let state = row.state;

  // Handle state-only control actions
  if (action === 'pause') {
    state.status = 'paused';
    state.statusText = 'Match paused by admin';
    saveMatchState(matchId, state, row.lastSeq);
    broadcastEvent(matchId, {
      type: 'match_status',
      matchId,
      status: state.status,
      statusText: state.statusText,
      openOver: getOpenOver(state),
      cycle: state.cycle,
    });
    return { status: state.status, openOver: getOpenOver(state), cycle: state.cycle };
  }
  if (action === 'resume') {
    state.status = 'live';
    state.statusText =
      state.innings === 1
        ? `${state.teamA.short} batting · ${state.runs}/${state.wickets}`
        : `${state.teamB.short} chasing ${state.target}`;
    saveMatchState(matchId, state, row.lastSeq);
    broadcastEvent(matchId, {
      type: 'match_status',
      matchId,
      status: state.status,
      statusText: state.statusText,
      openOver: getOpenOver(state),
      cycle: state.cycle,
    });
    return { status: state.status, openOver: getOpenOver(state), cycle: state.cycle };
  }
  if (action === 'reset_cycle') {
    const nextCycle = state.cycle + 1;
    const nextState = createInningsState(matchId, nextCycle, 1, (state.seedState + 7919) | 0);
    saveMatchState(matchId, nextState, row.lastSeq);
    broadcastEvent(matchId, {
      type: 'match_status',
      matchId,
      status: nextState.status,
      statusText: `New match cycle #${nextCycle} started`,
      openOver: getOpenOver(nextState),
      cycle: nextCycle,
    });
    return { status: nextState.status, openOver: getOpenOver(nextState), cycle: nextCycle };
  }

  // Respect pause for automatic ticks (manual admin triggers can still force a ball)
  if (!manual && state.status === 'paused') {
    return { status: 'paused' };
  }

  // Handle brief innings break before automatically starting innings 2
  if (!manual && state.status === 'innings_break') {
    if (state.inningsBreakTicks > 1) {
      state.inningsBreakTicks -= 1;
      saveMatchState(matchId, state, row.lastSeq);
      return { status: 'innings_break', openOver: getOpenOver(state), cycle: state.cycle };
    }
    const nextState = createInningsState(
      matchId,
      state.cycle,
      2,
      (state.seedState + 3571) | 0,
      state.firstInningsScore,
      state.overHistory
    );
    saveMatchState(matchId, nextState, row.lastSeq);
    broadcastEvent(matchId, {
      type: 'match_status',
      matchId,
      status: 'live',
      statusText: nextState.statusText,
      openOver: getOpenOver(nextState),
      cycle: nextState.cycle,
    });
    return { status: 'live', openOver: getOpenOver(nextState), cycle: nextState.cycle };
  }

  // Force ending current innings
  if (action === 'end_innings') {
    const endedInnings = state.innings;
    const summaryState = { ...state };
    void generateInningsSummary(summaryState, endedInnings).then((summary) => {
      saveInningsSummary(matchId, summary);
      broadcastEvent(matchId, { type: 'innings_summary', matchId, summary });
    });

    if (endedInnings === 1) {
      const firstScore = {
        runs: state.runs,
        wickets: state.wickets,
        overs: `${Math.floor(state.legalBalls / 6)}.${state.legalBalls % 6}`,
        team: state.teamA.short,
      };
      const nextState = createInningsState(
        matchId,
        state.cycle,
        2,
        (state.seedState + 3571) | 0,
        firstScore,
        state.overHistory
      );
      saveMatchState(matchId, nextState, row.lastSeq);
      broadcastEvent(matchId, {
        type: 'match_status',
        matchId,
        status: 'live',
        statusText: nextState.statusText,
        openOver: getOpenOver(nextState),
        cycle: nextState.cycle,
      });
      return { status: 'live', openOver: getOpenOver(nextState), cycle: nextState.cycle };
    } else {
      const nextCycle = state.cycle + 1;
      const nextState = createInningsState(matchId, nextCycle, 1, (state.seedState + 9973) | 0);
      saveMatchState(matchId, nextState, row.lastSeq);
      broadcastEvent(matchId, {
        type: 'match_status',
        matchId,
        status: 'live',
        statusText: `Cycle #${nextCycle} started`,
        openOver: getOpenOver(nextState),
        cycle: nextCycle,
      });
      return { status: 'live', openOver: getOpenOver(nextState), cycle: nextCycle };
    }
  }

  // Normal or forced delivery inside a single atomic SQLite transaction
  let savedBall!: BallMessage;
  let resultMeta!: ReturnType<typeof applyDelivery>;
  let summaryStateSnapshot: MatchStateInternal | null = null;
  let cycleEnded = false;

  const tx = db.transaction(() => {
    const freshRow = getMatchRow(matchId)!;
    let curState = freshRow.state;
    const { delivery, nextSeed } = makeForcedDelivery(action, curState);
    curState.seedState = nextSeed;

    const applied = applyDelivery(curState, delivery);
    resultMeta = applied;
    curState = applied.nextState;

    const nextSeq = freshRow.lastSeq + 1;
    const nowMs = Date.now();
    const score = buildScoreSnapshot(curState);

    const ballMsg: BallMessage = {
      type: 'ball',
      seq: nextSeq,
      matchId,
      cycle: curState.cycle,
      innings: curState.innings,
      over: applied.ballOverNo,
      ball: applied.ballInOver,
      isLegal: applied.isLegal,
      batter: applied.batterName,
      bowler: applied.bowlerName,
      runsBat: delivery.runsBat,
      extra: delivery.extra,
      extraRuns: delivery.extraRuns,
      totalRuns: applied.totalRuns,
      wicket: delivery.wicket,
      label: applied.label,
      score,
      commentary: null,
      sentAt: nowMs,
      createdAt: new Date(nowMs).toISOString(),
    };

    ballMsg.commentary = instantFallbackLine(ballMsg);
    insertBallRow(ballMsg);
    savedBall = ballMsg;

    if (applied.inningsEnded && applied.endedInningsNumber) {
      summaryStateSnapshot = JSON.parse(JSON.stringify(curState));
    }

    if (applied.cycleEnded) {
      cycleEnded = true;
      const nextCycle = curState.cycle + 1;
      const restarted = createInningsState(matchId, nextCycle, 1, (curState.seedState + 9973) | 0);
      saveMatchState(matchId, restarted, nextSeq);
      state = restarted;
    } else {
      saveMatchState(matchId, curState, nextSeq);
      state = curState;
    }

    if (applied.overCompleted && applied.completedOverNo !== null) {
      scoreOverPredictions(matchId, savedBall.cycle, savedBall.innings, applied.completedOverNo, applied.completedOverRuns);
    }
  });

  tx();

  // 1. Broadcast ball IMMEDIATELY after commit — never wait on AI!
  broadcastBall(matchId, savedBall);

  // 2. If over ended, broadcast updated leaderboard
  if (resultMeta.overCompleted) {
    broadcastEvent(matchId, {
      type: 'leaderboard',
      matchId,
      leaderboard: getLeaderboard(matchId),
    });
  }

  if (cycleEnded) {
    broadcastEvent(matchId, {
      type: 'match_status',
      matchId,
      status: 'live',
      statusText: `Previous match completed · Cycle #${state.cycle} now live`,
      openOver: getOpenOver(state),
      cycle: state.cycle,
    });
  }

  // 3. Fire-and-forget async AI commentary (arrives right after the score)
  const viewers = getViewerCount(matchId);
  void generateBallCommentary(savedBall, viewers)
    .then((pack) => {
      updateBallCommentary(matchId, savedBall.seq, pack.en, {
        en: pack.en,
        hi: pack.hi,
        hinglish: pack.hinglish,
      });
      broadcastEvent(matchId, {
        type: 'commentary',
        matchId,
        seq: savedBall.seq,
        text: pack.en,
        lang: { en: pack.en, hi: pack.hi, hinglish: pack.hinglish },
        source: pack.source,
      });
    })
    .catch(() => {
      // Never crash simulator loop on AI error
    });

  // 4. Fire-and-forget async G2 innings summary on innings completion
  if (summaryStateSnapshot && resultMeta.endedInningsNumber) {
    const snap = summaryStateSnapshot;
    const endedInn = resultMeta.endedInningsNumber;
    void generateInningsSummary(snap, endedInn)
      .then((summary) => {
        saveInningsSummary(matchId, summary);
        broadcastEvent(matchId, { type: 'innings_summary', matchId, summary });
      })
      .catch(() => {});
  }

  return { ball: savedBall, status: state.status, openOver: getOpenOver(state), cycle: state.cycle };
}

export function startSimulatorLoop() {
  if (loopTimer) return;
  const schedule = () => {
    loopTimer = setTimeout(async () => {
      loopTimer = null;
      if (!ticking) {
        ticking = true;
        try {
          await tickMatch('demo', 'ball', false);
        } catch (err) {
          console.error('[sim] tick error:', err instanceof Error ? err.message : err);
        } finally {
          ticking = false;
        }
      }
      schedule();
    }, simIntervalMs);
    loopTimer.unref?.();
  };
  schedule();
}
