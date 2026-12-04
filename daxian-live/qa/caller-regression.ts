/** Regression for retries and honest outcomes in the real caller simulation. */
import assert from 'node:assert/strict';
import { BroadcastSimulation } from '../src/game/simulation';
import type { SimCallbacks } from '../src/game/simulation';
import type { CallerId } from '../src/types';

(globalThis as any).window = globalThis;
const storage = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
  removeItem: (key: string) => storage.delete(key),
};

function makeSim() {
  storage.clear();
  let reveals = 0;
  const callbacks = new Proxy({
    onCallerReveal: () => { reveals++; },
  }, { get: (target, key) => (target as any)[key] ?? (() => {}) }) as SimCallbacks;
  const sim = new BroadcastSimulation(callbacks);
  (sim as any).running = true;
  return { sim, revealCount: () => reveals };
}

const examples: Record<string, { secret: string; field: string; wrong: string; correct: string }> = {
  fish: { secret: 'fishSecret', field: 'colorCanon', wrong: '我猜你穿的是红色', correct: '我猜你穿的是奶白色' },
  skeptic: { secret: 'skepticSecret', field: 'canon', wrong: '我猜保温杯里是热红酒', correct: '我猜保温杯里是空的' },
  bicker: { secret: 'bickerSecret', field: 'culprit', wrong: '我猜是室友偷吃的', correct: '我猜是自己偷吃的' },
};
const truths: Record<string, string> = { fish: 'white', skeptic: 'empty', bicker: 'self' };
for (const id of ['fish', 'skeptic', 'bicker'] as CallerId[]) {
  const sample = examples[id];
  const { sim, revealCount } = makeSim();
  sim.acceptCaller(id);
  const caller = (sim as any).activeCaller;
  caller[sample.secret][sample.field] = truths[id];
  sim.handlePlayerMessage(sample.wrong);
  assert.equal(sim.getActiveCaller()?.resolved, false, `${id}: a wrong guess must not open the answer`);
  assert.equal(revealCount(), 0, `${id}: wrong guess must not reveal`);
  assert.equal(caller[sample.secret][sample.field], truths[id], `${id}: retry must retain locked answer`);
  sim.handlePlayerMessage(sample.correct);
  assert(sim.getActiveCaller()?.resolved, `${id}: a correct revision should reveal`);
  assert.equal(revealCount(), 1, `${id}: reveal exactly once`);
  const record = sim.chronicle.callerRecords.at(-1);
  assert.equal(record?.outcome, 'hit', `${id}: final correct answer should be a hit`);
  assert.equal(record?.revisedToHit, true, `${id}: retry must not be presented as first-try success`);
  assert(record?.firstGuess && record.finalGuess && record.firstGuess !== record.finalGuess, `${id}: retain guesses`);
  const records = JSON.stringify(sim.chronicle.callerRecords);
  sim.handlePlayerMessage('好吧，是我看错了');
  assert.equal(JSON.stringify(sim.chronicle.callerRecords), records, `${id}: banter cannot change result`);
  if (id === 'fish' || id === 'skeptic') {
    sim.handlePlayerMessage('再来一局');
    assert.equal(sim.getActiveCaller()?.resolved, false, `${id}: rematch should begin a new challenge`);
    assert.equal(sim.getActiveCaller()?.guessHistory?.length, 0, `${id}: rematch must not inherit earlier guesses`);
  }
  sim.destroy();

  const direct = makeSim();
  direct.sim.acceptCaller(id);
  direct.sim.triggerCallerReveal();
  assert.equal(direct.sim.chronicle.callerRecords.at(-1)?.outcome, 'open', `${id}: direct reveal is not a miss`);
  direct.sim.destroy();

  const revealWrong = makeSim();
  revealWrong.sim.acceptCaller(id);
  const anotherCaller = (revealWrong.sim as any).activeCaller;
  anotherCaller[sample.secret][sample.field] = truths[id];
  revealWrong.sim.handlePlayerMessage(sample.wrong);
  revealWrong.sim.triggerCallerReveal();
  assert.equal(revealWrong.sim.chronicle.callerRecords.at(-1)?.outcome, 'miss', `${id}: wrong guess then reveal is a miss`);
  revealWrong.sim.destroy();
}
{
  const { sim } = makeSim();
  sim.acceptCaller('fish');
  const caller = (sim as any).activeCaller;
  caller.fishSecret.colorCanon = 'white';
  sim.handlePlayerMessage('我猜你坐着，穿奶白色');
  const result = sim.chronicle.callerRecords.at(-1);
  assert.equal(result?.outcome, 'hit');
  assert.equal(result?.revisedToHit, false, 'several fields in one guess are not a revision');
  sim.destroy();
}
console.log('caller regression: retry keeps the answer locked, revised hits are recorded honestly, direct reveal works');
