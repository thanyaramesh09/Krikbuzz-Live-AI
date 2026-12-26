import assert from 'node:assert/strict';
import {
  applyDelivery,
  bucketOf,
  calcRunRate,
  computeWinProbabilityBatting,
  createInningsState,
  formatOvers,
  getOpenOver,
  scorePredictionPoints,
} from '../src/shared/scoring.js';

// 1. Overs formatting & run rate
assert.equal(formatOvers(0), '0.0');
assert.equal(formatOvers(6), '1.0');
assert.equal(formatOvers(20), '3.2');
assert.equal(calcRunRate(30, 20), 9);
assert.equal(calcRunRate(0, 0), 0);

// 2. Prediction bucket & scoring (10 exact, 3 adjacent, 0 far)
assert.equal(bucketOf(0), '0-5');
assert.equal(bucketOf(5), '0-5');
assert.equal(bucketOf(6), '6-10');
assert.equal(bucketOf(10), '6-10');
assert.equal(bucketOf(11), '11+');
assert.equal(scorePredictionPoints('6-10', 8), 10);
assert.equal(scorePredictionPoints('0-5', 8), 3);
assert.equal(scorePredictionPoints('11+', 8), 3);
assert.equal(scorePredictionPoints('0-5', 14), 0);
assert.equal(scorePredictionPoints('11+', 2), 0);

// 3. Wides & no-balls do not consume legal balls
let s = createInningsState('demo', 1, 1, 42);
const wideRes = applyDelivery(s, { runsBat: 0, extra: 'wide', extraRuns: 1, wicket: null });
assert.equal(wideRes.nextState.runs, 1);
assert.equal(wideRes.nextState.legalBalls, 0);
assert.equal(wideRes.nextState.wides, 1);
assert.equal(wideRes.isLegal, false);

const nbRes = applyDelivery(wideRes.nextState, { runsBat: 4, extra: 'noball', extraRuns: 1, wicket: null });
assert.equal(nbRes.nextState.runs, 6);
assert.equal(nbRes.nextState.legalBalls, 0);
assert.equal(nbRes.nextState.freeHitNext, true);

// 4. Free-hit blocks non-runout wickets
const fhRes = applyDelivery(nbRes.nextState, {
  runsBat: 0,
  extra: null,
  extraRuns: 0,
  wicket: { kind: 'bowled', playerOut: 'R. Sharma' },
});
assert.equal(fhRes.nextState.wickets, 0);
assert.equal(fhRes.nextState.legalBalls, 1);

// 5. Strike rotates on odd runs
const oneRes = applyDelivery(fhRes.nextState, { runsBat: 1, extra: null, extraRuns: 0, wicket: null });
assert.equal(oneRes.nextState.strikerIdx, 1);
assert.equal(oneRes.nextState.legalBalls, 2);

// 6. Bye does not charge bowler
const byeRes = applyDelivery(oneRes.nextState, { runsBat: 0, extra: 'bye', extraRuns: 2, wicket: null });
assert.equal(byeRes.nextState.byes, 2);
assert.equal(byeRes.nextState.bowlers[0].runsConceded, 7); // 1wd + 5nb + 1 = 7 charged (2 byes excluded)

// 7. Complete over rotates strike, opens next over, and triggers overCompleted
let overState = createInningsState('demo', 1, 1, 99);
assert.deepEqual(getOpenOver(overState), { innings: 1, over: 2 });
for (let i = 0; i < 6; i++) {
  const r = applyDelivery(overState, { runsBat: 2, extra: null, extraRuns: 0, wicket: null });
  overState = r.nextState;
  if (i === 5) {
    assert.equal(r.overCompleted, true);
    assert.equal(r.completedOverNo, 1);
    assert.equal(r.completedOverRuns, 12);
  }
}
assert.equal(overState.legalBalls, 6);
assert.equal(overState.strikerIdx, 1); // rotated at end of over
assert.deepEqual(getOpenOver(overState), { innings: 1, over: 3 });

// 8. Win probability bounds
assert.equal(computeWinProbabilityBatting(2, 180, 3, 100, 180), 100);
assert.equal(computeWinProbabilityBatting(2, 150, 10, 100, 180), 0);

console.log('ALL SCORING UNIT TESTS PASSED');
