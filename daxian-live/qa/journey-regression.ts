/** Exercise the actual travel interaction logic with small isolated state fixtures. */
import assert from 'node:assert/strict';
import { V4Act2LAOverlay } from '../src/game/v4Act2LA';
import { V4Act4CabinOverlay } from '../src/game/v4Act4Cabin';

for (const [x, y, expected] of [
  [0.20, 0.56, 'caught_clean'],
  [0.76, 0.72, 'hotdog_sauce'],
  [0.80, 0.24, 'balloon_chaos'],
] as const) {
  const scene = Object.create(V4Act2LAOverlay.prototype) as any;
  Object.assign(scene, {
    talX: 0.52, talY: 0.34, talVx: 0.14, talVy: -0.05, talAngle: 0,
    talAngVel: 1.6, talSpinAge: 0, rescueElapsed: 0, rescueResolved: false,
    windTrails: [], piggyX: 0.72, piggyY: 0.56, pigBounce: 0,
  });
  let outcome = '';
  scene.resolveWindRescue = (value: string) => { outcome = value; scene.rescueResolved = true; };
  scene.pushImpulseTo(x, y, 0.9);
  for (let i = 0; i < 1200 && !outcome; i++) scene.stepWindPhysics(1 / 60);
  assert.equal(outcome, expected, `wind control should reach ${expected}`);
}

for (const [outcome, expectedSlices] of [
  ['fed_piggy_first', 0], ['dodged_piggy', 0], ['piggy_snatched', 2],
] as const) {
  const scene = Object.create(V4Act4CabinOverlay.prototype) as any;
  let slices = 0;
  Object.assign(scene, {
    cakeOutcome: null, progress: {}, chronicle: {}, renderCakeComedy: () => {},
    cb: { onProgressChange: () => {}, onCakeShared: (count: number) => { slices = count; }, onMoment: () => {} },
  });
  scene.resolveCakeComedy(outcome);
  assert.equal(scene.chronicle.cabinCakeOutcome, outcome);
  assert.equal(slices, expectedSlices, `${outcome} should record only real slices`);
}
console.log('journey regression: three wind outcomes and accurate cake records');
