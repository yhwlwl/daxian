/** Focused regression for the real simulation; no browser or network required. */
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
  let reveals = 0;
  let lastChat = '';
  const callbacks = new Proxy({
    onCallerReveal: () => { reveals++; },
    onChat: (msg: { text: string }) => { lastChat = msg.text; },
  }, { get: (target, key) => (target as any)[key] ?? (() => {}) }) as SimCallbacks;
  const sim = new BroadcastSimulation(callbacks);
  (sim as any).running = true;
  return { sim, revealCount: () => reveals, chat: () => lastChat };
}

const guesses: Record<string, string[]> = {
  fish: ['我猜你穿的是红色', '我猜你穿的是绿色'],
  skeptic: ['我猜保温杯里是热红酒', '我猜保温杯里是空的'],
  bicker: ['我猜是室友偷吃的', '我猜是窗台野猫偷吃的'],
};
for (const id of ['fish', 'skeptic', 'bicker'] as CallerId[]) {
  for (const guess of guesses[id]) {
    const { sim, revealCount, chat } = makeSim();
    sim.acceptCaller(id);
    sim.handlePlayerMessage(guess);
    const result = sim.getActiveCaller();
    assert(result?.resolved && result.revealResult, `${id}: first guess should reveal immediately: ${guess}`);
    assert.equal(revealCount(), 1, `${id}: must reveal exactly once`);
    const records = JSON.stringify(sim.chronicle.callerRecords);
    sim.handlePlayerMessage('好吧，是我看错了');
    assert.equal(JSON.stringify(sim.chronicle.callerRecords), records, `${id}: banter must not change result`);
    assert.match(chat(), /认错/, `${id}: acknowledgement must receive a response`);
    sim.destroy();
  }
  const { sim } = makeSim();
  sim.acceptCaller(id);
  sim.triggerCallerReveal();
  assert.equal(sim.chronicle.callerRecords.at(-1)?.outcome, 'open', `${id}: direct reveal is not a miss`);
  sim.destroy();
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
console.log('caller regression: first guess reveals; banter preserves results; skip is not a miss');
