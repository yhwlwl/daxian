import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = await mkdtemp(join(tmpdir(), 'daxian-vnext-regression-'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const store = new Map();
globalThis.location = { search: '' };
globalThis.localStorage = {
  getItem: (k) => store.get(k) || null,
  setItem: (k, v) => store.set(k, v),
  removeItem: (k) => store.delete(k),
};
globalThis.window = globalThis;

const bundle = async (entry, name) => {
  const outfile = join(dir, name + '.mjs');
  await build({
    entryPoints: [entry],
    outfile,
    bundle: true,
    platform: 'node',
    format: 'esm',
    logLevel: 'silent',
    loader: { '.html': 'text', '.css': 'empty' },
  });
  return import(pathToFileURL(outfile).href);
};

let sim, restored, legacySim;
try {
  const { BroadcastSimulation, loadSavedBroadcast } = await bundle('src/game/simulation.ts', 'simulation');
  const { parsePlayerUtterance } = await bundle('src/game/nlp.ts', 'nlp');
  const { isRuntimeAIEnabled } = await bundle('src/game/aiAdapter.ts', 'aiAdapter');
  const { onRequestPost } = await bundle('functions/api/chat.ts', 'proxy');

  assert.equal(isRuntimeAIEnabled(), false, 'Runtime external AI must default to disabled (zero /api/chat)');

  let events = [];
  let lastCaller = null;
  let journeyStarts = 0;
  let talismanFlies = [];
  let deskPiggySeals = 0;
  let windowChanges = [];
  const cb = new Proxy(
    {},
    {
      get: (_, p) => (...args) => {
        if (p === 'onChat') events.push(args[0]);
        if (p === 'onActiveCallerChange') lastCaller = args[0];
        if (p === 'onStartV4Journey') journeyStarts++;
        if (p === 'onTalismanFly') talismanFlies.push(args[0]);
        if (p === 'onSealDeskPiggy') deskPiggySeals++;
        if (p === 'onWindowChange') windowChanges.push(args[0]);
      },
    }
  );

  // Intercept fetch to guarantee ZERO /api/chat network requests during default local play
  const requests = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    if (String(url).includes('/api/chat')) {
      requests.push(JSON.parse(opts.body));
      return Response.json({ ok: true, data: { intent: 'chitchat', reply: 'unexpected', mood: 'happy' } });
    }
    throw Error(`unexpected network call: ${url}`);
  };

  // --- 1. NLP Precision Guards (T04 / T08) ---
  const choiceQ = parsePlayerUtterance('你今天穿红色还是蓝色？');
  assert.equal(choiceQ.isChoiceQuestion, true);
  assert.equal(choiceQ.guesses.color, undefined, 'Choice question must not register a color guess');

  const attrQ = parsePlayerUtterance('铁盒重不重？');
  assert.equal(attrQ.guesses.item, undefined, 'Attribute question about 铁盒 must not falsely match candy_tin');
  assert.equal(attrQ.probes.weight, true);

  const bickerQ = parsePlayerUtterance('室友几点回宿舍的？');
  assert.equal(bickerQ.guesses.culprit, undefined, 'Timeline question must not falsely accuse roommate');
  assert.equal(bickerQ.probes.timeline, true);

  const bickerCat = parsePlayerUtterance('肯定是猫偷吃的');
  assert.equal(bickerCat.guesses.culprit, 'cat');

  const tanParse = parsePlayerUtterance('你端端正正坐着正对显示器捧着热咖啡');
  assert.equal(tanParse.guesses.posture, 'upright');
  assert.equal(tanParse.guesses.facing, 'monitor');
  assert.equal(tanParse.guesses.activity, 'coffee_mug');
  console.log('PASS nlp: choice/attribute question guards, bare cat culprit, Tan upright/monitor/coffee_mug');

  // --- 2. Natural Live Opening (No studioPaused mode, always free from second 1) ---
  sim = new BroadcastSimulation(cb);
  sim.startBroadcast();
  assert.equal('setStudioPaused' in sim, false, 'studioPaused toggle API must be removed');
  assert.equal(sim.stats.phase, 'act1_opening');

  // Premature V4 start & Act 8 invite MUST be strictly blocked!
  sim.startV4Adventure();
  assert.equal(journeyStarts, 0, 'Cannot start V4 before all 8 mainline prereqs');
  sim.acceptCaller('tandaoyou');
  assert.equal(sim.getActiveCaller(), null, 'Cannot accept Act 8 tandaoyou before prereqs');

  // Freeplay props + side caller works immediately from second 1
  sim.handleFlipSign();
  sim.handleShakeCup(true);
  assert.equal(sim.flags.act1ShookStick, true);

  // Side quests: ordinary chitchat must NOT auto-resolve; negation on worker must work; callbacks persist!
  sim.acceptCaller('worker');
  assert.equal(sim.getActiveCaller()?.id, 'worker');
  sim.handlePlayerMessage('你好呀');
  await wait(600);
  assert.equal(sim.getActiveCaller().resolved, false, 'Ordinary chitchat must not auto-resolve worker');
  const workerTier = sim.getActiveCaller().workerSecret.tier;
  sim.handlePlayerMessage('不太可能中大奖，估计是安慰奖');
  await wait(650);
  assert.equal(sim.getActiveCaller().resolved, true);
  assert.equal(sim.getActiveCaller().workerSecret.playerPrediction, '不太可能中大奖，估计是安慰奖');
  sim.hangUpCaller(false, true);
  const savedAfterWorker = loadSavedBroadcast();
  assert.equal(savedAfterWorker.pendingCallbacks.length, 1, 'Worker completion must persist pending callback');
  assert.equal(
    savedAfterWorker.pendingCallbacks[0].recordPrediction.hit,
    workerTier === 'gag',
    'Negated worker prediction must evaluate as predictedGood=false (hit iff tier===gag)'
  );

  // New Side Quest 1: gift_box (probe -> anti-skip -> guess -> reveal)
  sim.acceptCaller('gift_box');
  assert.equal(sim.getActiveCaller()?.id, 'gift_box');
  sim.triggerCallerReveal();
  assert.equal(sim.getActiveCaller().resolved, false, 'gift_box must block 0-guess reveal');
  sim.handlePlayerMessage('晃一晃听听啥声音？');
  await wait(550);
  assert.ok(sim.getActiveCaller().discoveredClues.length >= 1, 'gift_box probe records clue');
  sim.handlePlayerMessage('我猜是热水袋');
  await wait(600);
  if (!sim.getActiveCaller().resolved) {
    sim.triggerCallerReveal();
  }
  assert.equal(sim.getActiveCaller().resolved, true);
  sim.hangUpCaller(false, true);
  assert.equal(loadSavedBroadcast().pendingCallbacks.length, 2, 'gift_box completion persists callback');

  // New Side Quest 2: choice_divine
  sim.acceptCaller('choice_divine');
  sim.handlePlayerMessage('你好哈哈');
  await wait(550);
  assert.equal(sim.getActiveCaller().resolved, false, 'choice_divine ignores ordinary chitchat');
  sim.handlePlayerMessage('选第一个');
  await wait(600);
  assert.equal(sim.getActiveCaller().resolved, true);
  sim.hangUpCaller(false, true);
  assert.equal(loadSavedBroadcast().pendingCallbacks.length, 3, 'choice_divine completion persists callback');

  // New Side Quest 3: reverse_quiz (Daxian hides prop, caller guesses fairly in <=2 turns)
  sim.acceptCaller('reverse_quiz');
  sim.handlePlayerMessage('我藏的是小红猪摆件');
  await wait(600);
  assert.equal(sim.getActiveCaller().reverseHiddenItem, 'red_piggy');
  sim.handlePlayerMessage('提示：桌面摆件，不能吃');
  await wait(600);
  if (!sim.getActiveCaller().resolved) {
    sim.handlePlayerMessage('你直接猜吧');
    await wait(600);
  }
  assert.equal(sim.getActiveCaller().resolved, true, 'reverse_quiz resolves cleanly within 2 guesses');
  sim.hangUpCaller(false, true);
  console.log('PASS side quests: worker negation, chitchat guard, gift_box, choice_divine, reverse_quiz, persistent callbacks');

  // --- 3. Anti-Skip, Deferral & Valid Misses on Mainline Callers (T04 / T05) ---
  const missesBeforeFish = sim.tan.state.memory.daxianMisses;
  sim.acceptCaller('fish');
  assert.equal(sim.getActiveCaller()?.id, 'fish');
  // 0-guess reveal blocked
  sim.triggerCallerReveal();
  assert.equal(sim.getActiveCaller().resolved, false, 'Fish blocks 0-guess reveal');
  assert.equal(sim.tan.state.memory.daxianMisses, missesBeforeFish, 'Blocked reveal must not fabricate a miss');
  // Explicit skip defers cleanly without completing act2FirstCallDone
  sim.skipCurrentCaller();
  await wait(1300);
  assert.equal(sim.getActiveCaller(), null);
  assert.equal(sim.flags.act2FirstCallDone, false, 'Skipping fish must NOT advance act2FirstCallDone');
  assert.equal(sim.tan.state.memory.daxianMisses, missesBeforeFish, 'Skipping fish must NOT fabricate a miss');

  // Re-accept fish, ask probe clue, intentionally guess wrong color, then reveal -> valid miss completes!
  sim.acceptCaller('fish');
  const fishCanon = sim.getActiveCaller().fishSecret.colorCanon;
  sim.handlePlayerMessage('你衣服什么材质呀？');
  await wait(550);
  assert.ok(sim.getActiveCaller().discoveredClues.length >= 1, 'Fish probe records clue');
  const wrongColorText = fishCanon === 'red' ? '我猜你穿的是绿色' : '我猜你穿的是红色';
  sim.handlePlayerMessage(wrongColorText);
  await wait(550);
  assert.equal(sim.getActiveCaller().hasAttempted, true);
  sim.triggerCallerReveal();
  assert.equal(sim.getActiveCaller().resolved, true, 'Wrong guess + reveal validly resolves Fish');
  sim.hangUpCaller(false, true);
  assert.equal(sim.flags.act2FirstCallDone, true);

  // Act 3: Skeptic (probe + guess + reveal)
  sim.acceptCaller('skeptic');
  sim.handlePlayerMessage('摇一摇保温杯啥声音？');
  await wait(550);
  assert.ok(sim.getActiveCaller().discoveredClues.length >= 1, 'Skeptic probe records clue');
  sim.handlePlayerMessage('我猜里面是热红酒');
  await wait(550);
  if (!sim.getActiveCaller().resolved) sim.triggerCallerReveal();
  assert.equal(sim.getActiveCaller().resolved, true);
  sim.hangUpCaller(false, true);
  assert.equal(sim.flags.act3SkepticDone, true);

  // Act 4 (Restored!): Tan Blind Test — test while muted for mute-safe non-deadlock!
  sim.punishTan('mute');
  assert.equal(sim.tan.isMuted(), true);
  sim.acceptCaller('tan_blind_test');
  assert.equal(sim.getActiveCaller()?.id, 'tan_blind_test', 'Restored Act 4 Tan Blind Test must be enterable');
  sim.triggerCallerReveal();
  assert.equal(sim.getActiveCaller().resolved, false, 'Tan Blind Test blocks 0-guess reveal even when muted');
  const tanSec = sim.getActiveCaller().tanBlindSecret;
  const guessMap = {
    sweet_potato: '你盘腿侧对台灯在吃烤红薯',
    spin_pen: '你趴桌上靠窗边在转笔',
    milk_tea: '你翘二郎腿对着书架喝珍珠奶茶',
    coffee_mug: '你端端正正对着显示器喝热咖啡',
  };
  sim.handlePlayerMessage(guessMap[tanSec.photoKey]);
  await wait(600);
  sim.triggerCallerReveal();
  assert.equal(sim.getActiveCaller().resolved, true);
  assert.equal(sim.getActiveCaller().revealResult.hitCount, 3, `Tan Blind Test 3/3 match failed for ${tanSec.photoKey}`);
  sim.hangUpCaller(false, true);
  assert.equal(sim.flags.act4TanExposed, true);
  sim.punishTan('unmute');
  assert.equal(sim.tan.isMuted(), false);
  console.log('PASS mainline acts 1-4: anti-skip, deferral, valid miss, restored Act 4 Tan Blind Test (mute-safe 3/3)');

  // --- 4. Act 5 Piggy (Red + Lemon BOTH required) + Reverse Piggy (T07) ---
  sim.handlePiggyBoxEvent({
    boxIndex: 0,
    hit: true,
    targetName: '小红猪',
    misses: 0,
    decoyName: '',
    avoidedFive: false,
  });
  assert.equal(sim.flags.act5RedPiggyDone, true);
  assert.equal(sim.flags.act5PiggyDone, false, 'Red piggy alone must NOT satisfy act5PiggyDone');
  sim.handlePiggyBoxEvent({
    boxIndex: 1,
    hit: true,
    targetName: '柠檬猪',
    misses: 1,
    decoyName: '',
    avoidedFive: false,
  });
  assert.equal(sim.flags.act5LemonPiggyDone, true);
  assert.equal(sim.flags.act5PiggyDone, true, 'Both Red and Lemon piggy must satisfy act5PiggyDone');

  sim.handleReversePiggyComplete({ target: '小红猪', hiddenIndex: 2, tanTries: 3, tanWon: false });
  assert.equal(sim.flags.reversePiggyDone, true);
  assert.equal(sim.chronicle.reversePiggyRecords.length, 1);

  // --- 5. Act 6 Bicker + Rules/Talisman + Desk Piggy Seal + Tan Honest Custom Rule (T06 / T09) ---
  sim.acceptCaller('bicker');
  sim.handlePlayerMessage('垃圾桶里有什么？');
  await wait(550);
  assert.ok(sim.getActiveCaller().discoveredClues.length >= 1, 'Bicker probe records clue');
  sim.handlePlayerMessage('让室友说两句');
  await wait(550);
  assert.ok((sim.getActiveCaller().roommateSpeakingUntil || 0) > Date.now(), 'Roommate speaking badge activates');
  sim.handlePlayerMessage('我猜是窗台野猫偷吃的');
  await wait(550);
  if (!sim.getActiveCaller().resolved) sim.triggerCallerReveal();
  assert.equal(sim.getActiveCaller().resolved, true);
  sim.hangUpCaller(false, true);
  assert.equal(sim.flags.act6BickerDone, true);

  // Custom unknown rule -> Tan records honestly without hallucinating comprehension
  const beforeChatLen = events.length;
  sim.punishTan('new_rule', '每周三不许穿紫袜子');
  await wait(2400);
  const tanRuleReplies = events.slice(beforeChatLen).filter((e) => e.isTan);
  assert.ok(
    tanRuleReplies.some((e) => e.text.includes('原封不动记进直播间行规本') && !e.text.includes('小动物')),
    'Tan must respond honestly to unrecognized arbitrary rules'
  );
  assert.equal(sim.flags.act6RuleStormDone, true);

  // Talisman draw + seal desk piggy
  sim.handleTalismanCreated('data:image/png;base64,iVBORw0KGgo=', '镇猪灵符', 'normal');
  assert.equal(sim.flags.act7TalismanDone, true);
  const sealedOk = sim.sealDeskPiggyWithTalisman();
  assert.equal(sealedOk, true);
  assert.equal(deskPiggySeals, 1);
  assert.ok(talismanFlies.includes('piggy'));

  // Still blocked from V4 until rain -> snow!
  sim.startV4Adventure();
  assert.equal(journeyStarts, 0, 'V4 still blocked before rain-to-snow');

  // --- 6. Act 7 Rain to Snow (Clearing -> Snow smooth transition) ---
  sim.triggerRainStopMagic(false);
  assert.equal(windowChanges[windowChanges.length - 1], 'clearing');
  await wait(2500);
  assert.equal(windowChanges[windowChanges.length - 1], 'snow');
  assert.equal(sim.flags.act7SnowDone, true);

  // Now ALL 8 studio prereqs are complete -> Act 8 Finale unlocks & accepting tandaoyou launches V4 Act 1!
  assert.equal(sim.stats.finaleChapter.unlocked, true, 'All 8 prereqs complete must unlock Act 8 finale');
  sim.acceptCaller('tandaoyou');
  assert.equal(journeyStarts, 1, 'Accepting tandaoyou after all 8 prereqs must launch V4 Act 1');
  assert.equal(sim.journey.active, true, 'V4 journey must be active after accepting tandaoyou');
  console.log('PASS mainline acts 5-8: piggy+reverse, bicker dual-speaker, honest rules, talisman seal, snow, V4 unlock');

  // --- 7. Reload, Legacy studioPaused Migration, Idempotent Callbacks & Return to Studio (T10 / T12) ---
  const saved = loadSavedBroadcast();
  sim.destroy();
  sim = null;

  // Test legacy studioPaused: true save silent migration + callback deferral during active V4 journey
  const legacySave = structuredClone(saved);
  legacySave.studioPaused = true;
  delete legacySave.scheduler;
  // Make all 3 callbacks immediately due
  legacySave.pendingCallbacks = (legacySave.pendingCallbacks || []).map((cbItem) => ({
    ...cbItem,
    dueAt: Date.now() - 1000,
  }));
  legacySave.activeCaller = null;

  legacySim = new BroadcastSimulation(cb);
  legacySim.startBroadcast(legacySave);
  // While V4 journey is active, callbacks MUST stay deferred (never interrupt teleport/journey!)
  legacySim.processPendingCallbacks();
  assert.equal(loadSavedBroadcast().pendingCallbacks.length, 3, 'Callbacks must defer while journey.active is true');

  // Return to studio after V4 -> endless freeplay without redoing mainline, and deferred callbacks flush idempotently!
  legacySim.returnToStudioAfterV4();
  assert.equal(legacySim.stats.phase, 'endless');
  assert.equal(legacySim.journey.active, false);
  assert.equal(legacySim.stats.finaleChapter.signedOff, true);

  // Flush the 3 due callbacks (1 per calm tick) + verify 4th call is a no-op & re-enqueue is idempotent
  const sampleCb = structuredClone(legacySave.pendingCallbacks[0]);
  legacySim.processPendingCallbacks();
  legacySim.processPendingCallbacks();
  legacySim.processPendingCallbacks();
  legacySim.processPendingCallbacks();
  legacySim.enqueueCallback(sampleCb);
  const reloadedSave = loadSavedBroadcast();
  assert.equal(reloadedSave.pendingCallbacks.length, 0, 'Due persistent callbacks must flush after return to studio');
  assert.ok((reloadedSave.firedCallbackIds || []).length >= 3, 'All 3 side-quest callbacks recorded as fired');
  assert.equal(
    reloadedSave.firedCallbackIds.filter((id) => id === sampleCb.id).length,
    1,
    'Re-enqueuing an already-fired callback must remain idempotent'
  );

  legacySim.acceptCaller('traveler');
  assert.equal(legacySim.getActiveCaller()?.id, 'traveler');
  legacySim.destroy();
  legacySim = null;

  // Assert ZERO /api/chat network requests during entire default simulation playthrough!
  assert.equal(requests.length, 0, `Expected 0 /api/chat calls by default, got ${requests.length}`);
  console.log('PASS persistence & zero-AI: legacy studioPaused migration, idempotent callbacks, endless return, 0 /api/chat calls');

  // --- 8. Preserved Cloudflare Proxy (/api/chat) Reserve Unit Tests ---
  const env = { LLM_API_KEY: 'mock-only-not-a-real-key', LLM_MODEL: 'deepseek-v4.1-flash' };
  const request = (body) =>
    new Request('https://preview.example/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  let upstream, upstreamHeaders, upstreamRedirect;
  globalThis.fetch = async (_, opts) => {
    upstream = JSON.parse(opts.body);
    upstreamHeaders = new Headers(opts.headers);
    upstreamRedirect = opts.redirect;
    return Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({
              intent: 'chitchat',
              reply: '测试回复',
              lines: ['测试弹幕', '测试弹幕'],
            }),
          },
        },
      ],
    });
  };
  let response = await onRequestPost({
    env,
    request: request({
      mode: 'ambient_danmaku',
      playerMessage: '测试',
      history: ['主播：刚才那支签'],
      sessionId: '12345678-1234-4234-8234-123456789abc',
    }),
  });
  let data = await response.json();
  assert.deepEqual(data.data.lines, ['测试弹幕']);
  assert.equal(upstream.thinking.type, 'disabled');
  assert(upstream.messages[1].content.includes('刚才那支签'));
  assert.equal(upstreamHeaders.get('User-Agent'), 'Daxian-Live/1.0');
  assert.equal(upstreamRedirect, 'error');
  const firstSession = upstreamHeaders.get('x-opencode-session');
  assert.match(firstSession, /^ses_[a-f0-9]{64}$/);
  await onRequestPost({
    env,
    request: request({
      mode: 'ambient_danmaku',
      playerMessage: '下一句',
      sessionId: '12345678-1234-4234-8234-123456789abc',
    }),
  });
  assert.equal(upstreamHeaders.get('x-opencode-session'), firstSession);
  await onRequestPost({
    env,
    request: request({
      mode: 'parse_and_reply',
      callerId: 'worker',
      playerMessage: '你好',
      sessionId: '12345678-1234-4234-8234-123456789abc',
    }),
  });
  assert.notEqual(upstreamHeaders.get('x-opencode-session'), firstSession);

  response = await onRequestPost({
    env,
    request: request({ mode: 'parse_and_reply', callerId: 'tandaoyou', playerMessage: '测试' }),
  });
  data = await response.json();
  assert.equal(data.data.reply, null);

  globalThis.fetch = async () => new Response('', { status: 403 });
  response = await onRequestPost({
    env,
    request: request({ mode: 'ambient_danmaku', playerMessage: '测试' }),
  });
  assert.equal((await response.json()).reason, 'upstream_403');

  response = await onRequestPost({
    env: {},
    request: request({ mode: 'ambient_danmaku', playerMessage: '测试' }),
  });
  assert.equal((await response.json()).reason, 'unconfigured');
  globalThis.fetch = previousFetch;
  console.log('PASS proxy mock: history, thinking disabled, dedup, Tan reply protection, upstream 403 and no-key fallback');
} finally {
  sim?.destroy();
  restored?.destroy();
  legacySim?.destroy();
  await rm(dir, { recursive: true, force: true });
}
