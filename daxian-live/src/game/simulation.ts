import {
  ActiveCallerState,
  BroadcastPhase,
  BroadcastStats,
  CallerId,
  CallerRequest,
  ChatMessage,
  CueCard,
  DaxianMood,
  FortuneStick,
  GiftBanner,
  GiftType,
  PersistedLiveSave,
  SignMode,
  TanPunishmentType,
  TanState,
  WindowScene,
} from '../types';
import {
  AMBIENT_LINES_FINALE,
  AMBIENT_LINES_RAIN,
  AMBIENT_LINES_SNOW,
  BANTER_CHAINS,
  FORTUNE_STICKS,
  JOIN_NOTICES,
  REGULAR_CALLERS,
  TAN_BLIND_REQUEST,
  TAN_FINALE_REQUEST,
  TAN_PIGGY_REQUEST,
  VIEWERS,
  WISH_DESTINATIONS,
  rollBickerSecret,
  rollFishSecret,
  rollSkepticSecret,
  rollTanBlindSecret,
  rollWorkerSecret,
} from './content';
import { parsePlayerUtterance } from './nlp';
import { tryOptionalVirtualCallerReply } from './aiAdapter';
import { TanDaoyouEngine } from './tanEngine';

const SAVE_KEY = 'daxian_2026_live_save_v2';

export function loadSavedBroadcast(): PersistedLiveSave | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedLiveSave;
    if (parsed?.version !== 2 || !parsed.stats || !parsed.tan) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearSavedBroadcast(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {}
}

export interface SimCallbacks {
  onChat: (msg: ChatMessage) => void;
  onJoinNotice: (text: string) => void;
  onGift: (banner: GiftBanner) => void;
  onStatsChange: (stats: BroadcastStats) => void;
  onTanStateChange: (tan: TanState) => void;
  onWindowChange: (scene: WindowScene) => void;
  onDaxianReact: (mood: DaxianMood, caption?: string, duration?: number) => void;
  onLikesBurst: (count: number) => void;
  onCallerQueueChange: (queue: CallerRequest[], latestToast: CallerRequest | null) => void;
  onActiveCallerChange: (caller: ActiveCallerState | null) => void;
  onCueCard: (card: CueCard | null) => void;
  onRequestPiggyGame: () => void;
  onRequestTalismanDraw: (purpose?: 'normal' | 'seal_tan') => void;
  onFinaleReady: () => void;
  onShowSouvenir: () => void;
  onSignModeChange: (mode: SignMode) => void;
  onSound: (
    sfx:
      | 'live'
      | 'speak'
      | 'boing'
      | 'glint'
      | 'shaker'
      | 'crystal'
      | 'wood'
      | 'stamp'
      | 'mic'
      | 'rocket'
      | 'coin'
      | 'magic'
      | 'like'
      | 'pig_win'
      | 'pig_miss'
      | 'christmas'
  ) => void;
}

export class BroadcastSimulation {
  private cb: SimCallbacks;
  public tan: TanDaoyouEngine;
  private running = false;
  private timers: number[] = [];
  private banterIdx = 0;
  private regularPool: CallerRequest[] = [];
  private waitingQueue: CallerRequest[] = [];
  private completedCallers = new Set<CallerId>();
  private activeCaller: ActiveCallerState | null = null;
  private windowScene: WindowScene = 'rain';
  private signMode: SignMode = 0;
  private lastPlayerActivity = Date.now();
  private msgSeq = 0;
  private tanBlindQueued = false;
  private tanPiggyQueued = false;
  private tanFinaleQueued = false;
  private talismanDoubtFired = false;
  private feeDisputeFired = false;

  public stats: BroadcastStats = {
    startedAt: 0,
    phase: 'prelive',
    heat: 18,
    viewers: 617,
    peakViewers: 617,
    likes: 1224,
    rocketsReceived: 0,
    talismansDrawn: 0,
    sticksShaken: 0,
    callersHandled: 0,
    redPiggyAvoidedFiveTimes: false,
    lemonPiggyHit: false,
    rainStopped: false,
    ruleEnforced: false,
    titles: [],
    latestTalismanUrl: null,
    chosenWishCity: null,
    finaleChapter: {
      unlocked: false,
      selfDivinationDone: false,
      selectedDestination: null,
      selectedScene: null,
      readyForFutureChapters: true,
    },
  };

  constructor(callbacks: SimCallbacks) {
    this.cb = callbacks;
    this.regularPool = [...REGULAR_CALLERS];
    this.tan = this.buildTanEngine();
  }

  private buildTanEngine(restoredTan?: TanState): TanDaoyouEngine {
    return new TanDaoyouEngine(
      {
        pushChat: (m) => this.pushChat(m),
        pushViewer: (idx, text) => this.pushViewerChat(idx, text),
        sendGift: (s, t, n, note, boost) => this.sendVirtualGift(s, t, n, note, boost),
        reactDaxian: (mood, cap, dur) => this.cb.onDaxianReact(mood, cap, dur),
        bumpHeat: (dh, dv = 0, dl = 0) => this.bumpHeatAndAudience(dh, dv, dl),
        addTitle: (title) => this.addTitle(title),
        schedule: (ms, fn) => this.schedule(ms, fn),
        sound: (sfx) => this.cb.onSound(sfx),
        onTanStateChange: (tanState) => {
          this.cb.onTanStateChange(tanState);
          if (this.activeCaller && this.isTanCallerId(this.activeCaller.id)) {
            this.cb.onActiveCallerChange({ ...this.activeCaller });
          }
          this.evaluatePhaseProgression();
          this.saveSnapshot();
        },
        onKickTanFromMic: () => {
          if (this.activeCaller && this.isTanCallerId(this.activeCaller.id)) {
            this.hangUpCaller(true);
            return true;
          }
          return false;
        },
        isTanOnMic: () => !!this.activeCaller && this.isTanCallerId(this.activeCaller.id),
        getLatestTalismanUrl: () => this.stats.latestTalismanUrl,
        onOpenTalismanToSealTan: () => this.cb.onRequestTalismanDraw('seal_tan'),
        onApplySealToActiveTanPiP: (url) => {
          if (this.activeCaller && this.isTanCallerId(this.activeCaller.id)) {
            this.activeCaller.talismanSlappedUrl = url;
            this.cb.onActiveCallerChange({ ...this.activeCaller });
          }
        },
      },
      restoredTan
    );
  }

  public isTanCallerId(id: CallerId): boolean {
    return id === 'tan_blind_test' || id === 'tan_piggy_duel' || id === 'tandaoyou';
  }

  public startBroadcast(restored?: PersistedLiveSave | null): void {
    if (this.running) return;
    this.running = true;
    this.lastPlayerActivity = Date.now();

    if (restored) {
      this.stats = structuredClone(restored.stats);
      this.windowScene = restored.windowScene;
      this.signMode = restored.signMode;
      this.completedCallers = new Set(restored.completedCallers);
      this.tan.destroy();
      this.tan = this.buildTanEngine(restored.tan);
      this.tanBlindQueued = this.completedCallers.has('tan_blind_test');
      this.tanPiggyQueued = this.completedCallers.has('tan_piggy_duel');
      this.tanFinaleQueued = this.stats.finaleChapter.unlocked;

      this.cb.onWindowChange(this.windowScene);
      this.cb.onSignModeChange(this.signMode);
      this.cb.onStatsChange({ ...this.stats });
      this.cb.onTanStateChange(structuredClone(this.tan.state));
      this.cb.onSound('live');

      this.tan.say(
        `信号重新接回来了！${this.tan.callDaxian()}，刚才的战绩、行规和黑历史我都完整留着呢，继续开播！`
      );
      this.cb.onDaxianReact('celebrate', '笑死了大仙信号满血回归！刚才那场继续嗨！', 3.4);
      this.schedule(4500, () => this.enqueueNextSmartCaller());
    } else {
      clearSavedBroadcast();
      this.stats.startedAt = Date.now();
      this.stats.phase = 'warmup';
      this.cb.onSound('live');
      this.cb.onStatsChange({ ...this.stats });
      this.cb.onTanStateChange(structuredClone(this.tan.state));

      // Opening beat: Tan Daoyou immediately reveals his mischievous producer personality!
      this.tan.say(
        '大仙开播啦！机位灯效我全调好了——顺便帮您把上次“六选五精准避开小红猪”的录像先锁柜子里了，今天好好表现啊😏'
      );
      this.cb.onDaxianReact('celebrate', '各位有缘人圣诞快乐！谭道友你少揭老底，今晚笑死了大仙认真营业！', 3.8);
      this.cb.onSound('speak');
      this.cb.onLikesBurst(8);

      this.schedule(1800, () => {
        this.emitRandomJoin();
        this.pushViewerChat(0, '前排打卡！圣诞夜来看疯狂兔子大仙和榜一相爱相杀哈哈哈哈');
      });
      this.schedule(3600, () => {
        this.pushViewerChat(10, '窗外怎么还在下雨啊🌧️ 大仙快揉揉水晶球看风水，这雨今晚停不停呀？');
        this.cb.onLikesBurst(4);
      });
      this.schedule(6500, () => {
        if (!this.stats.rainStopped) {
          this.cb.onCueCard({
            id: 'cue-rain',
            from: '谭道友递来纸条',
            text: '大仙，公屏都在问窗外的雨停不停！揉揉桌上的【水晶球】或直接喊停雨，露一手？',
            actionLabel: '揉水晶球看风水',
            onAction: () => this.handleCrystalCharged(),
          });
        }
      });
      this.schedule(10500, () => {
        this.enqueueNextSmartCaller();
      });
    }

    this.tan.startWatchers();

    // Heartbeat intervals
    const chatInterval = window.setInterval(() => {
      if (!this.running) return;
      this.autonomousChatTick();
    }, 3400);

    const pulseInterval = window.setInterval(() => {
      if (!this.running) return;
      this.autonomousMetricsTick();
    }, 2400);

    const directorInterval = window.setInterval(() => {
      if (!this.running) return;
      this.directorBeatTick();
    }, 14500);

    this.timers.push(chatInterval, pulseInterval, directorInterval);
    this.saveSnapshot();
  }

  public destroy(): void {
    this.running = false;
    this.tan.destroy();
    this.timers.forEach((id) => {
      clearInterval(id);
      clearTimeout(id);
    });
    this.timers = [];
  }

  public getWaitingQueue(): CallerRequest[] {
    return [...this.waitingQueue];
  }

  public getActiveCaller(): ActiveCallerState | null {
    return this.activeCaller ? { ...this.activeCaller } : null;
  }

  public getTanState(): TanState {
    return structuredClone(this.tan.state);
  }

  public saveSnapshot(): void {
    if (!this.running) return;
    try {
      const payload: PersistedLiveSave = {
        version: 2,
        savedAt: Date.now(),
        windowScene: this.windowScene,
        signMode: this.signMode,
        completedCallers: Array.from(this.completedCallers),
        stats: this.stats,
        tan: this.tan.state,
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors on private browsing
    }
  }

  private schedule(ms: number, fn: () => void): void {
    const id = window.setTimeout(() => {
      if (this.running) fn();
    }, ms);
    this.timers.push(id);
  }

  private addTitle(title: string): void {
    if (!this.stats.titles.includes(title)) {
      this.stats.titles.push(title);
      this.cb.onStatsChange({ ...this.stats });
      this.saveSnapshot();
    }
  }

  /** Organic heat-driven viewer & like calculation (not mechanical time growth!) */
  private bumpHeatAndAudience(heatDelta: number, viewerDelta = 0, likeDelta = 0): void {
    this.stats.heat = Math.max(10, Math.min(100, this.stats.heat + heatDelta));
    const heatMult = 0.65 + this.stats.heat / 55;
    const actualViewerDelta = Math.round(viewerDelta * heatMult);
    this.stats.viewers = Math.max(210, this.stats.viewers + actualViewerDelta);
    if (this.stats.viewers > this.stats.peakViewers) {
      this.stats.peakViewers = this.stats.viewers;
    }
    if (likeDelta > 0) {
      this.stats.likes += likeDelta;
      this.cb.onLikesBurst(Math.min(10, Math.max(1, Math.ceil(likeDelta / 30))));
    }
    this.cb.onStatsChange({ ...this.stats });
  }

  private pushChat(partial: Omit<ChatMessage, 'id' | 'timestamp'>): void {
    this.cb.onChat({
      id: `m-${++this.msgSeq}`,
      timestamp: Date.now(),
      ...partial,
    });
  }

  private pushViewerChat(viewerIdx: number, text: string): void {
    const v = VIEWERS[viewerIdx % VIEWERS.length];
    let finalText = text;
    // Causal effect: if Daxian established a custom praise rule, viewers playfully obey it!
    if (
      this.tan.state.customRules.some((r) => /夸大仙|大仙英明/.test(r)) &&
      Math.random() < 0.35 &&
      !text.includes('大仙英明')
    ) {
      finalText = `大仙英明！${text}`;
    }
    this.pushChat({
      sender: v.name,
      badge: v.badge,
      badgeType: v.badgeType,
      text: finalText,
    });
  }

  private emitRandomJoin(): void {
    const v = VIEWERS[Math.floor(Math.random() * VIEWERS.length)];
    const action = JOIN_NOTICES[Math.floor(Math.random() * JOIN_NOTICES.length)];
    this.cb.onJoinNotice(`${v.name} ${action}`);
  }

  private sendVirtualGift(
    sender: string,
    giftType: GiftType,
    giftName: string,
    note?: string,
    viewerBoost = 320
  ): void {
    if (giftType === 'rocket') {
      this.stats.rocketsReceived++;
      this.cb.onSound('rocket');
      this.bumpHeatAndAudience(16, viewerBoost * 3, 520);
    } else if (giftType === 'ingot') {
      this.cb.onSound('coin');
      this.bumpHeatAndAudience(6, viewerBoost, 160);
    } else {
      this.cb.onSound('magic');
      this.bumpHeatAndAudience(10, viewerBoost * 2, 260);
    }

    this.cb.onGift({
      id: `g-${Date.now()}-${Math.random()}`,
      sender,
      giftType,
      giftName,
      count: 1,
      note,
    });

    this.pushChat({
      sender,
      badge: '送礼',
      badgeType: 'gift',
      isGift: true,
      text: `送出了【${giftName}】${note ? ` · “${note}”` : ''}`,
    });
  }

  private autonomousMetricsTick(): void {
    // Organic gentle drift scaled by current live heat (decays slightly if silent, surges when hyped!)
    const targetBaseline =
      this.stats.phase === 'endless' || this.stats.finaleChapter.selfDivinationDone
        ? 888000
        : Math.round(600 + Math.pow(this.stats.heat, 2.15) * 9.5);
    const pull = Math.round((targetBaseline - this.stats.viewers) * 0.08);
    const jitter = Math.round((Math.random() - 0.44) * Math.max(40, this.stats.viewers * 0.015));
    this.stats.viewers = Math.max(220, this.stats.viewers + pull + jitter);
    if (this.stats.viewers > this.stats.peakViewers) {
      this.stats.peakViewers = this.stats.viewers;
    }
    this.stats.heat = Math.max(15, this.stats.heat - 0.35);

    if (Math.random() < 0.58) {
      this.stats.likes += Math.floor(6 + (this.stats.heat / 100) * 44);
      this.cb.onLikesBurst(this.stats.heat > 60 ? 3 : 1);
    }
    this.cb.onStatsChange({ ...this.stats });

    if (Math.random() < 0.34) {
      this.emitRandomJoin();
    }
  }

  private autonomousChatTick(): void {
    if (this.activeCaller && Math.random() < 0.45) return;

    const roll = Math.random();
    if (roll < 0.28 && !this.activeCaller) {
      const chain = BANTER_CHAINS[this.banterIdx % BANTER_CHAINS.length];
      this.banterIdx++;
      chain.forEach((step, idx) => {
        this.schedule(idx * 2200, () => {
          this.pushViewerChat(step.who, step.text);
        });
      });
      return;
    }

    if (roll < 0.36) {
      // Viewers adapt gift choice based on your wooden sign stance!
      const v = VIEWERS[Math.floor(Math.random() * VIEWERS.length)];
      if (this.signMode === 1) {
        this.sendVirtualGift(v.name, 'koi', '清高转运锦鲤', '大仙不收俗钱，那我送条清高锦鲤！', 220);
      } else if (this.signMode === 2) {
        this.sendVirtualGift(v.name, 'ingot', '干饭加鸡腿元宝', '大仙也要吃饭，今天加个大鸡腿！', 260);
      } else {
        this.sendVirtualGift(v.name, 'piggy_balloon', '小红猪热气球', '祝大仙今晚百猜百中！', 240);
      }
      return;
    }

    const pool =
      this.windowScene === 'alps_finale'
        ? AMBIENT_LINES_FINALE
        : this.windowScene === 'rain'
        ? AMBIENT_LINES_RAIN
        : AMBIENT_LINES_SNOW;
    const text = pool[Math.floor(Math.random() * pool.length)];
    this.pushViewerChat(Math.floor(Math.random() * VIEWERS.length), text);
  }

  /**
   * 6-Phase Organic Broadcast Director:
   * Drives callers, Tan Daoyou's mischief & tests, and earned Finale unlock naturally without quest panels!
   */
  private evaluatePhaseProgression(): void {
    const handled = this.stats.callersHandled;
    const tanMemory = this.tan.state.memory;
    const worldHighlights =
      (this.stats.rainStopped ? 1 : 0) +
      (this.stats.talismansDrawn > 0 ? 1 : 0) +
      (tanMemory.piggyHistory.length > 0 ? 1 : 0) +
      (this.tan.state.violations > 0 ? 1 : 0) +
      (this.tan.state.customRules.length > 0 ? 1 : 0);

    if (this.stats.finaleChapter.selfDivinationDone) {
      this.stats.phase = 'endless';
    } else if (
      handled >= 3 &&
      (this.completedCallers.has('tan_blind_test') ||
        this.completedCallers.has('tan_piggy_duel') ||
        this.tan.state.violations >= 1) &&
      worldHighlights >= 2
    ) {
      this.stats.phase = 'finale_ready';
      if (!this.stats.finaleChapter.unlocked) {
        this.stats.finaleChapter.unlocked = true;
        this.cb.onFinaleReady();
      }
    } else if (handled >= 2 && this.tan.state.violations >= 1) {
      this.stats.phase = 'rule_storm';
    } else if (handled >= 2 || this.completedCallers.has('tan_blind_test')) {
      this.stats.phase = 'heating_up';
    } else if (handled >= 1) {
      this.stats.phase = 'tan_test';
    } else {
      this.stats.phase = 'warmup';
    }
    this.cb.onStatsChange({ ...this.stats });
  }

  private directorBeatTick(): void {
    this.evaluatePhaseProgression();

    // 1. Trigger Tan Daoyou mischief organically during warmup/heating_up/rule_storm!
    if (
      !this.activeCaller &&
      !this.tan.isMuted() &&
      !this.tan.state.activeViolation &&
      (this.stats.phase === 'heating_up' ||
        this.stats.phase === 'rule_storm' ||
        (this.stats.phase === 'tan_test' && Math.random() < 0.45)) &&
      Math.random() < 0.55
    ) {
      this.tan.triggerMischief();
    }

    // 2. Keep a lively queue without spamming!
    if (!this.activeCaller && this.waitingQueue.length < 2) {
      this.enqueueNextSmartCaller();
    }

    // 3. Gentle idle producer nudge if silent for 26s
    if (Date.now() - this.lastPlayerActivity > 26000 && !this.activeCaller) {
      this.sendIdleNudge();
      this.lastPlayerActivity = Date.now() - 8000;
    }
  }

  private sendIdleNudge(): void {
    if (this.tan.isMuted()) return;
    if (!this.stats.rainStopped) {
      this.cb.onCueCard({
        id: 'nudge-rain',
        from: '谭道友递来纸条',
        text: '大仙，窗外雨还在哗啦啦下呢！揉揉【水晶球】或直接发话喊停雨试试？',
        actionLabel: '揉水晶球',
        onAction: () => this.handleCrystalCharged(),
      });
    } else if (this.waitingQueue.length > 0) {
      const next = this.waitingQueue[0];
      this.cb.onCueCard({
        id: 'nudge-mic',
        from: '谭道友递来纸条',
        text: `${this.tan.callDaxian()}，【${next.name}】在候麦席举手半天了，要不要接麦整点活？`,
        actionLabel: `接麦 ${next.name}`,
        onAction: () => this.acceptCaller(next.id),
      });
    } else if (this.stats.talismansDrawn === 0) {
      this.cb.onCueCard({
        id: 'nudge-brush',
        from: '谭道友递来纸条',
        text: '公屏都在求看您亲笔写符！点桌上【写符】挥毫一张，我倒要看看能有多帅😏',
        actionLabel: '亲自写符',
        onAction: () => this.cb.onRequestTalismanDraw('normal'),
      });
    }
  }

  private enqueueNextSmartCaller(): void {
    // Phase-aligned smart caller selection!
    // 1. Finale unlocked & not yet queued
    if (
      this.stats.phase === 'finale_ready' &&
      !this.tanFinaleQueued &&
      !this.waitingQueue.some((c) => c.id === 'tandaoyou')
    ) {
      this.tanFinaleQueued = true;
      this.waitingQueue.unshift(TAN_FINALE_REQUEST);
      this.cb.onSound('mic');
      this.cb.onCallerQueueChange([...this.waitingQueue], TAN_FINALE_REQUEST);
      this.tan.say(
        `报告${this.tan.callDaxian()}！今晚名场面够剪十集精华了，我申请压轴上麦，有个关于您自己的终极一卦想请教！`
      );
      return;
    }

    // 2. Phase 3: Tan's First Power Test (Blind Pose/Direction/Activity Challenge!)
    if (
      this.stats.phase === 'tan_test' &&
      !this.tanBlindQueued &&
      !this.waitingQueue.some((c) => c.id === 'tan_blind_test')
    ) {
      this.tanBlindQueued = true;
      this.waitingQueue.unshift(TAN_BLIND_REQUEST);
      this.cb.onSound('mic');
      this.cb.onCallerQueueChange([...this.waitingQueue], TAN_BLIND_REQUEST);
      this.tan.say(
        `光给路人算不算真本事！本首席法力测试员申请上麦——${this.tan.callDaxian()}敢不敢盲猜我现在啥姿势、面朝哪、手里在干嘛？`
      );
      return;
    }

    // 3. Phase 4+: Tan's Personal Daily Piggy Challenge!
    if (
      (this.stats.phase === 'heating_up' || this.stats.phase === 'rule_storm') &&
      !this.tanPiggyQueued &&
      this.tan.state.memory.piggyHistory.length === 0 &&
      !this.waitingQueue.some((c) => c.id === 'tan_piggy_duel')
    ) {
      this.tanPiggyQueued = true;
      this.waitingQueue.push(TAN_PIGGY_REQUEST);
      this.cb.onSound('mic');
      this.cb.onCallerQueueChange([...this.waitingQueue], TAN_PIGGY_REQUEST);
      this.tan.say(
        `重头戏来啦！六个红金礼盒我亲手封好位置了，${this.tan.callDaxian()}敢不敢接麦挑战《每日猜猪》找小红猪？`
      );
      return;
    }

    // 4. Diverse regular callers
    const next = this.regularPool.find(
      (c) =>
        !this.completedCallers.has(c.id) &&
        !this.waitingQueue.some((w) => w.id === c.id) &&
        // Hold veteran callback until at least 2 calls done so they have rich things to reference!
        (c.id !== 'veteran' || this.stats.callersHandled >= 2)
    );

    if (next) {
      this.waitingQueue.push(next);
      this.cb.onSound('mic');
      this.cb.onCallerQueueChange([...this.waitingQueue], next);
      this.pushChat({
        sender: next.name,
        badge: '求连麦',
        badgeType: 'caller',
        text: `大仙看看我！${next.teaser}`,
      });
      return;
    }

    // 5. Endless replay with freshly rolled locked secrets!
    if (this.waitingQueue.length === 0) {
      const pool = [...REGULAR_CALLERS, TAN_BLIND_REQUEST, TAN_PIGGY_REQUEST].filter(
        (c) => c.id !== this.activeCaller?.id
      );
      const pick = pool[Math.floor(Math.random() * pool.length)];
      const replayReq: CallerRequest = { ...pick, teaser: `【加场新题】${pick.teaser}` };
      this.waitingQueue.push(replayReq);
      this.cb.onSound('mic');
      this.cb.onCallerQueueChange([...this.waitingQueue], replayReq);
    }
  }

  public dismissCaller(id: CallerId): void {
    this.lastPlayerActivity = Date.now();
    this.waitingQueue = this.waitingQueue.filter((c) => c.id !== id);
    this.cb.onCallerQueueChange([...this.waitingQueue], null);
    this.cb.onDaxianReact('smug', '先排会儿队，本大仙喝口茶慢慢挑有缘人！', 2.4);
    this.cb.onSound('speak');

    if (this.isTanCallerId(id)) {
      this.schedule(900, () => {
        this.tan.say(`诶？？连我谭道友的麦都直接晾着？行，我先在公屏蓄力等下一轮！😂`);
      });
    } else {
      const idx = this.regularPool.findIndex((c) => c.id === id);
      if (idx >= 0) {
        const [item] = this.regularPool.splice(idx, 1);
        this.regularPool.push(item);
      }
    }
  }

  public acceptCaller(id: CallerId): void {
    this.lastPlayerActivity = Date.now();
    const allKnown = [...this.waitingQueue, ...REGULAR_CALLERS, TAN_BLIND_REQUEST, TAN_PIGGY_REQUEST, TAN_FINALE_REQUEST];
    const req = allKnown.find((c) => c.id === id);
    if (!req) return;

    this.waitingQueue = this.waitingQueue.filter((c) => c.id !== id);
    this.cb.onCallerQueueChange([...this.waitingQueue], null);
    this.cb.onCueCard(null);
    this.cb.onSound('mic');

    let state: ActiveCallerState;

    if (id === 'fish') {
      const secret = rollFishSecret();
      state = {
        id,
        name: req.name,
        tag: '隔屏多维盲猜',
        mood: 'curious',
        blurred: true,
        sealedSecretLabel: '🔒 姿势/朝向/衣服已锁',
        secretRevealed: false,
        speakingUntil: Date.now() + 3400,
        lastLine:
          '大仙晚上好！我开着防偷看磨砂镜头呢！您可以先自由问我问题套话（比如屋里冷不冷、光线在哪边），也可以随时猜或改口——猜我的坐姿、朝向和衣服颜色！',
        turns: 0,
        resolved: false,
        workingGuess: {},
        fishSecret: secret,
      };
    } else if (id === 'tan_blind_test') {
      const secret = rollTanBlindSecret();
      this.tan.state.memory.tanChallengesIssued++;
      state = {
        id,
        name: '谭道友',
        tag: '首席法力测试 · 盲猜',
        mood: 'smug',
        blurred: true,
        sealedSecretLabel: '🔒 姿势/方向/动作已锁',
        secretRevealed: false,
        talismanSlappedUrl: this.tan.isSealed() ? this.tan.state.sealedTalismanUrl || undefined : undefined,
        speakingUntil: Date.now() + 3600,
        lastLine: `${this.tan.callDaxian()}！总说您名不虚传，我特意拉了磨砂镜来摸底考试！我现在【什么姿势】、【面朝东南西北哪个方向】、【手里正在干嘛】，全在后台锁死了！欢迎套话、揉水晶球或者直接蒙！`,
        turns: 0,
        resolved: false,
        workingGuess: {},
        tanBlindSecret: secret,
      };
    } else if (id === 'tan_piggy_duel') {
      this.tan.state.memory.tanChallengesIssued++;
      state = {
        id,
        name: '谭道友',
        tag: '谭道友坐庄 · 每日猜猪',
        mood: 'happy',
        blurred: false,
        sealedSecretLabel: '🔒 六盒小红猪位置已锁',
        secretRevealed: false,
        talismanSlappedUrl: this.tan.isSealed() ? this.tan.state.sealedTalismanUrl || undefined : undefined,
        speakingUntil: Date.now() + 3500,
        lastLine: `${this.tan.callDaxian()}！今晚《每日猜猪》我亲自坐庄！六个红金盲盒已经锁好位置，小红猪藏在其中一个——来吧，看您今天是一发入魂，还是精准避开小红猪五连绝世！😂`,
        turns: 0,
        resolved: false,
        workingGuess: {},
      };
    } else if (id === 'skeptic') {
      const secret = rollSkepticSecret();
      state = {
        id,
        name: req.name,
        tag: '三轮追问 · 暗盒踢馆',
        mood: 'smug',
        blurred: false,
        sealedSecretLabel: '🔒 暗盒真相已封存',
        secretRevealed: false,
        speakingUntil: Date.now() + 3500,
        lastLine:
          '哼，我是理科生！我手里这只不锈钢保温暗盒里藏着一样东西（不一定能喝哦）。我给大仙 3 次自由提问机会（可以同时问声音、气味、温度、重量），猜中立刻刷超级火箭！',
        turns: 0,
        maxProbeTurns: 3,
        resolved: false,
        workingGuess: {},
        skepticSecret: secret,
      };
    } else if (id === 'bicker') {
      const secret = rollBickerSecret();
      state = {
        id,
        name: req.name,
        tag: '公屏互掐 · 玄学断案',
        mood: 'curious',
        blurred: false,
        sealedSecretLabel: '🔒 偷橘真凶已锁定',
        secretRevealed: false,
        speakingUntil: Date.now() + 3600,
        lastLine:
          '大仙给我做主！！我留着过圣诞的最后一颗大橘子神秘失踪了！我严重怀疑是我室友【物理课代表路过】偷吃了，他人就在公屏狡辩！大仙快帮我断案——到底是室友、我自己梦游吃的，还是窗台野猫顺走的？',
        turns: 0,
        resolved: false,
        workingGuess: {},
        bickerSecret: secret,
      };
      // Roommate immediately fires live defense right in public chat!
      this.schedule(1800, () => {
        if (this.activeCaller?.id === 'bicker') {
          this.pushViewerChat(15, secret.roommateDefense);
        }
      });
    } else if (id === 'worker') {
      const secret = rollWorkerSecret();
      const feeComment =
        this.signMode === 1
          ? '听说大仙今晚牌子写着“莫拿俗钱”，但我实在心慌，还是硬塞个元宝试试！'
          : this.signMode === 2
          ? '看到大仙牌子写着“仙家也要吃饭”太接地气了，先奉上加鸡腿俗钱！'
          : '牌子写着不准不要钱，那我先交个诚意俗钱押金！';
      state = {
        id,
        name: req.name,
        tag: '俗钱大考 · 延时开奖',
        mood: 'happy',
        blurred: false,
        sealedSecretLabel: '🔒 抽奖结果后台已锁',
        secretRevealed: false,
        speakingUntil: Date.now() + 3500,
        lastLine: `大仙救命！公司圣诞抽奖一分钟后开奖！${feeComment} 您给断一下，我今晚是拿特等奖带薪休假，还是喜提老板大饼？`,
        turns: 0,
        resolved: false,
        workingGuess: {},
        workerSecret: secret,
      };
      this.schedule(1300, () => {
        this.sendVirtualGift(req.name, 'ingot', '诚意俗钱元宝', '大仙笑纳！求保佑中特等奖！', 340);
      });
    } else if (id === 'traveler') {
      state = {
        id,
        name: req.name,
        tag: '远行问卦 · 无标准答案',
        mood: 'curious',
        blurred: false,
        secretRevealed: false,
        speakingUntil: Date.now() + 3400,
        lastLine:
          '大仙晚上好！我攒了一趟难得的假期，纠结飞【洛杉矶】吹落日晚风、去【伦敦】逛雨夜书店、还是去【瑞士阿尔卑斯山】看雪山星空月亮……或者大仙觉得我该去哪？没有标准答案，全听您直觉！',
        turns: 0,
        resolved: false,
        workingGuess: {},
      };
    } else if (id === 'veteran') {
      // Returning veteran explicitly references YOUR REAL TONIGHT EVENTS!
      const highlight =
        this.tan.state.muteCount > 0
          ? `刚才看您把榜一谭道友当众禁言我都笑喷了`
          : this.stats.talismansDrawn > 0
          ? `您刚才亲笔写的那张符字迹帅得我直接存图了`
          : this.stats.rainStopped
          ? `刚才您隔空把窗外雨喊停转雪简直封神`
          : `蹲了一晚上您的直播间实在太上头了`;
      state = {
        id,
        name: req.name,
        tag: '熟客返场 · 荒诞起名',
        mood: 'happy',
        blurred: false,
        secretRevealed: false,
        speakingUntil: Date.now() + 3600,
        lastLine: `大仙好！${highlight}！我今晚不问正经的——我明年打算养一只圆滚滚的小猫，怕它高冷不理我，请大仙赐一个威震全小区的霸气道号！您随便起，起啥我就叫啥！`,
        turns: 0,
        resolved: false,
        workingGuess: {},
      };
    } else {
      // Act 6: Tan Daoyou Finale Recap & Self-Divination ("大仙自算")
      const recapLine = this.tan.buildSessionRecapLine();
      state = {
        id: 'tandaoyou',
        name: '谭道友',
        tag: '圣诞压轴 · 复盘与大仙自算',
        mood: 'happy',
        blurred: false,
        secretRevealed: false,
        talismanSlappedUrl: this.tan.isSealed() ? this.tan.state.sealedTalismanUrl || undefined : undefined,
        speakingUntil: Date.now() + 4200,
        lastLine: recapLine,
        turns: 0,
        resolved: false,
        workingGuess: {},
        finaleStep: 'recap',
      };
    }

    this.activeCaller = state;
    this.cb.onActiveCallerChange({ ...state });
    const badge = this.isTanCallerId(id) ? this.tan.getBadge() : { label: '连麦中', type: 'caller' as const };
    this.pushChat({
      sender: state.name,
      badge: badge.label,
      badgeType: badge.type,
      isTan: this.isTanCallerId(id),
      text: state.lastLine,
    });
    this.cb.onDaxianReact(
      id === 'skeptic' || id === 'tan_blind_test' ? 'smug' : 'divine',
      id === 'tan_blind_test'
        ? '哟！谭道友敢主动来找本大仙摸底考？放马过来！'
        : id === 'tan_piggy_duel'
        ? '行啊谭道友亲自坐庄猜猪，看本仙今天破不破你局！'
        : id === 'tandaoyou'
        ? '行规背熟了就好！压轴这一卦，听听你想整什么活！'
        : `连麦接通！${state.name}，把心放平，让笑死了大仙先瞧瞧气场！`,
      3.4
    );
    this.cb.onSound('speak');

    if (id === 'tan_piggy_duel') {
      this.schedule(1400, () => {
        if (this.activeCaller?.id === 'tan_piggy_duel') {
          this.cb.onRequestPiggyGame();
        }
      });
    }
  }

  public hangUpCaller(wasKicked = false): void {
    if (!this.activeCaller) return;
    this.lastPlayerActivity = Date.now();
    const ended = this.activeCaller;
    this.activeCaller = null;
    this.cb.onActiveCallerChange(null);

    if (!this.completedCallers.has(ended.id)) {
      this.completedCallers.add(ended.id);
      this.stats.callersHandled++;
    }
    this.evaluatePhaseProgression();
    this.saveSnapshot();

    if (!wasKicked) {
      this.pushChat({
        sender: '直播间提示',
        badge: '下麦',
        badgeType: 'system',
        text: `${ended.name} 已离开连麦席，感谢捧场！`,
      });
      this.cb.onDaxianReact('idle', '下麦啦！公屏的朋友继续刷起来，有事随时举手！', 2.6);
    }

    // Delayed callbacks that keep the broadcast causally alive AFTER hangup!
    if (ended.id === 'traveler') {
      const dest = ended.chosenDestination || '瑞士 · 阿尔卑斯山';
      this.schedule(30000, () => {
        this.pushChat({
          sender: '想逃去过冬',
          badge: '返场回访',
          badgeType: 'callback',
          text: `【明信片返场】大仙！！我听您的话把去【${dest}】的行程敲定啦！抬头刚好看见好圆的月亮🌙，谢谢大仙吉言！`,
        });
        this.sendVirtualGift('想逃去过冬', 'snowglobe', '星月雪景球', `从${dest}提前寄来的好运！`, 620);
        this.cb.onDaxianReact('celebrate', `漂亮！去${dest}记得给本仙带口新鲜晚风回来！`, 3.4);
      });
    } else if (ended.id === 'worker' && ended.workerSecret) {
      const sec = ended.workerSecret;
      this.schedule(26000, () => {
        const predictedGood =
          sec.playerPrediction && /中|特等|大奖|稳|休假|发财|必中/.test(sec.playerPrediction);
        const actuallyGood = sec.tier === 'jackpot' || sec.tier === 'mid';
        const hit = (actuallyGood && !!predictedGood) || (!actuallyGood && !predictedGood);
        this.tan.recordPredictionResult(hit, '圣诞抽奖延时开奖');

        let reaction = '';
        if (actuallyGood && predictedGood) {
          reaction = `【开奖返场】大仙神了！！刚开奖我真中了【${sec.prize}】！！您嘴开过光吧！！`;
          this.sendVirtualGift('钱包在哭', 'rocket', '超级火箭', '大仙名不虚传！这哪是俗钱这是功德！', 950);
          this.addTitle('名不虚传');
        } else if (!actuallyGood && !predictedGood) {
          reaction = `【开奖返场】大仙神预言……我真抽到了【${sec.prize}】😂 还好提前有心理准备！`;
          this.sendVirtualGift('钱包在哭', 'koi', '转运锦鲤', '虽然奖离谱，但大仙算得太准了！', 480);
        } else {
          reaction = `【开奖返场】哈哈哈哈大仙翻车啦！刚刚开奖结果是【${sec.prize}】！按牌子不准不要钱，但我自愿打赏节目效果元宝！`;
          this.sendVirtualGift('钱包在哭', 'ingot', '节目效果元宝', '大仙也要吃饭哈哈哈哈！', 420);
          this.schedule(1800, () => this.tan.triggerMischief('miss_roast'));
        }
        this.pushChat({
          sender: '钱包在哭',
          badge: '开奖回访',
          badgeType: 'callback',
          text: reaction,
        });
        this.cb.onDaxianReact(hit ? 'celebrate' : 'laugh', '开奖返场啦！公屏快看这波玄学验证！', 3.4);
      });
    } else if (ended.id === 'veteran' && ended.namedCat) {
      const catName = ended.namedCat;
      this.schedule(24000, () => {
        this.pushChat({
          sender: '锦鲤转发专业户',
          badge: '返场回访',
          badgeType: 'callback',
          text: `【起名返场】大仙！我把【${catName}】写进备忘录啦，刚给朋友看全笑晕了，明年领猫回家第一个给您报喜！🐱`,
        });
        this.sendVirtualGift('锦鲤转发专业户', 'koi', '猫神护体锦鲤', `提前代【${catName}】给大仙请安！`, 520);
      });
    }

    this.schedule(5200, () => {
      if (!this.activeCaller) this.enqueueNextSmartCaller();
    });
  }

  // --- Direct World & Prop Interactions (Real Causal Chains!) ---

  public handleDaxianPoke(part: 'daxian_ear' | 'daxian_glasses' | 'daxian_hat' | 'daxian_face'): void {
    this.lastPlayerActivity = Date.now();
    if (part === 'daxian_glasses') {
      this.cb.onSound('glint');
      this.cb.onDaxianReact('smug', '推一下眼镜——天机正在加载，勿扰！', 2.4);
      this.pushViewerChat(16, '来了来了！经典推眼镜反光装高人动作！！✨');
      this.bumpHeatAndAudience(3, 80, 28);
    } else if (part === 'daxian_ear') {
      this.cb.onSound('boing');
      this.cb.onDaxianReact('shock', '哎哟别拽本仙的信号接收器！！', 2.2);
      this.pushViewerChat(0, '哈哈哈哈兔耳朵弹成弹簧了！原来那是玄学天线！');
    } else if (part === 'daxian_hat') {
      this.cb.onSound('boing');
      this.cb.onDaxianReact('laugh', '帽歪人不歪，大仙招牌绝不倒！', 2.2);
      if (!this.tan.isMuted()) {
        this.tan.say('帽子歪了两毫米，但上面的圣诞冬青叶还稳着呢！');
      }
    } else {
      this.cb.onSound('speak');
      this.cb.onDaxianReact('laugh', '哈哈哈哈别戳了，再戳舌头要打结啦！', 2.2);
      this.bumpHeatAndAudience(2, 40, 36);
    }
  }

  public handleShakeCup(): FortuneStick {
    this.lastPlayerActivity = Date.now();
    this.stats.sticksShaken++;
    this.cb.onSound('shaker');
    const stick = FORTUNE_STICKS[Math.floor(Math.random() * FORTUNE_STICKS.length)];

    this.cb.onDaxianReact('divine', `出签！【${stick.rank} · ${stick.title}】——${stick.verse}`, 4.0);
    this.pushChat({
      sender: '笑死了大仙',
      badge: '主播摇签',
      badgeType: 'host',
      isHost: true,
      text: `摇出一支【${stick.rank} · ${stick.title}】：${stick.verse}`,
    });
    this.bumpHeatAndAudience(6, 220, 95);

    if (this.activeCaller && !this.activeCaller.resolved) {
      this.schedule(1300, () => {
        if (!this.activeCaller) return;
        const c = this.activeCaller;
        if (c.id === 'tan_blind_test') {
          this.callerSpeak(`摇出【${stick.title}】？哈哈竹签可不会告诉你我手里正干嘛，继续猜吧！`, 'smug');
        } else if (c.id === 'fish') {
          this.callerSpeak(`哇摇出了【${stick.title}】！那大仙感觉来了没，先猜哪一项呀？`, 'curious');
        } else if (c.id === 'skeptic') {
          this.callerSpeak(`摇签筒没用大仙，直接问我声音气味温度或者报名字吧😏`, 'smug');
        } else if (c.id === 'bicker') {
          this.callerSpeak(`【${stick.title}】？！大仙这签是在暗示偷橘子的另有其人还是就是我室友啊！`, 'curious');
        } else if (c.id === 'traveler') {
          this.callerSpeak(`【${stick.title}】听着好治愈！那大仙帮我拍板去哪座城吧？`, 'happy');
        } else if (c.id === 'worker') {
          this.callerSpeak(`【${stick.rank}】！！大仙这签是暗示我抽奖稳了吗？！`, 'happy');
        }
      });
    } else {
      this.schedule(1200, () => {
        this.pushViewerChat(12, `接【${stick.rank}】好运！！${stick.title}必须安排上！`);
      });
    }
    this.saveSnapshot();
    return stick;
  }

  public handleCrystalCharged(): void {
    this.lastPlayerActivity = Date.now();
    this.cb.onSound('crystal');
    this.cb.onCueCard(null);

    if (!this.stats.rainStopped && this.windowScene === 'rain') {
      this.triggerRainStopMagic(false);
      return;
    }

    // Cryptic non-spoiling intuition during active callers!
    if (this.activeCaller && !this.activeCaller.resolved) {
      const c = this.activeCaller;
      if (c.id === 'fish' && c.fishSecret) {
        const s = c.fishSecret;
        const hint =
          Math.random() < 0.5
            ? `水晶球浮起一层微光：对方周围似乎偏「${s.facingCanon === 'lamp' || s.facingCanon === 'south' ? '暖光/南向' : '靠窗/偏北'}」气场……`
            : `水晶球泛出一抹「${s.colorCanon === 'red' ? '热烈喜庆' : s.colorCanon === 'green' ? '醒目清爽' : s.colorCanon === 'blue' ? '沉稳冷调' : '柔和浅色'}」的雾气，供本仙参考！`;
        this.cb.onDaxianReact('divine', hint, 4.2);
        this.callerSpeak('咦……大仙这水晶球真有点神秘感啊，但我可不剧透哦👀', 'shocked');
      } else if (c.id === 'tan_blind_test' && c.tanBlindSecret) {
        const s = c.tanBlindSecret;
        const hint =
          Math.random() < 0.5
            ? `水晶球指针微颤……像是「${s.facingCanon === 'north' || s.facingCanon === 'south' ? '南北向' : '东西向'}」的风水格局！`
            : `水晶球里闪过一点「${s.activityCanon === 'sweet_potato' || s.activityCanon === 'milk_tea' ? '热乎乎能吃喝的' : '手里小动作不断'}」的模糊影像！`;
        this.cb.onDaxianReact('divine', hint, 4.2);
        this.callerSpeak('喂！水晶球还能隔空扫描我书房的吗？！不过范围还挺广，继续猜！', 'shocked');
      } else if (c.id === 'skeptic' && c.skepticSecret) {
        this.cb.onDaxianReact('divine', `水晶球传来微弱共鸣：${c.skepticSecret.clues.weight}`, 4.0);
        this.callerSpeak('咦你居然蒙对了分量感觉？行，算你有点门道，猜里面是啥吧！', 'curious');
      } else if (c.id === 'bicker' && c.bickerSecret) {
        const clue =
          c.bickerSecret.culprit === 'cat'
            ? '水晶球里隐约闪过一条毛茸茸晃来晃去的尾巴……'
            : c.bickerSecret.culprit === 'self'
            ? '水晶球照出一副半夜睡眼惺忪自己剥东西的画面……'
            : '水晶球映出公屏里某位理科生眼神躲闪的瞬间……';
        this.cb.onDaxianReact('divine', clue, 4.2);
        this.callerSpeak('卧槽大仙看出端倪了？！快宣布您断的真凶是谁！！', 'shocked');
      } else {
        this.cb.onDaxianReact('divine', '水晶球金光大盛！感觉来了，风水极佳！', 3.2);
      }
      return;
    }

    const vibes = [
      '水晶球告诉我：屏幕前这位今晚会笑出声！',
      '感觉来了！今晚风水偏旺，宜吃好喝好发大财！',
      '水晶球里映出一轮好圆的月亮🌙，好运正在路上！',
    ];
    this.cb.onDaxianReact('divine', vibes[Math.floor(Math.random() * vibes.length)], 3.2);
    this.bumpHeatAndAudience(4, 150, 88);
  }

  public triggerRainStopMagic(reverseChaos: boolean): void {
    if (this.stats.rainStopped) return;
    this.stats.rainStopped = true;
    this.cb.onCueCard(null);
    this.addTitle('唤雪宗师');
    this.tan.recordMoment('隔空看风水把圣诞夜雨喊停转雪');

    this.windowScene = 'clearing';
    this.cb.onWindowChange('clearing');
    this.cb.onDaxianReact(
      'divine',
      reverseChaos
        ? '算卦讲究风水！先借雷声震三震——然后雨停！下雪！！'
        : '等感觉来了……算卦讲究风水，本大仙宣布：窗外这雨，现在就停！',
      4.2
    );
    this.cb.onSound('magic');

    this.schedule(2400, () => {
      this.windowScene = 'snow';
      this.cb.onWindowChange('snow');
      this.cb.onSound('christmas');
      this.bumpHeatAndAudience(16, 1800, 520);
      this.pushViewerChat(7, '卧槽！！真停了！！云散开月亮出来了，居然还下雪了！！❄️🌙');
      this.pushViewerChat(15, '我物理书合上了，大仙您收徒吗？？');
      this.tan.say(
        '行行行，这波天气预测算您名不虚传！但我怀疑窗外是我后台调的特效……先送个初雪礼赞表敬意！'
      );
      this.sendVirtualGift('谭道友', 'snowglobe', '圣诞初雪礼赞', '喊停雨的名场面我录屏留档了！', 640);
      this.evaluatePhaseProgression();
      this.saveSnapshot();
    });
  }

  public handleFlipSign(): SignMode {
    this.lastPlayerActivity = Date.now();
    this.signMode = ((this.signMode + 1) % 3) as SignMode;
    this.tan.state.memory.signFlips++;
    this.tan.state.memory.lastSignMode = this.signMode;
    this.cb.onSound('wood');
    this.cb.onSignModeChange(this.signMode);

    if (this.signMode === 0) {
      this.cb.onDaxianReact('smug', '心诚则灵，不准不要钱！（听听就好）', 2.8);
      this.pushViewerChat(2, '大仙又翻回“不准不要钱”了，我信你个鬼哈哈哈哈');
    } else if (this.signMode === 1) {
      this.cb.onDaxianReact('smug', '拿走拿走！本仙清高得很，莫拿俗钱玷污道袍！', 3.0);
      if (this.activeCaller?.id === 'worker' && this.activeCaller.workerSecret) {
        this.activeCaller.workerSecret.bribeAccepted = false;
        this.callerSpeak('哇大仙好清高！连俗钱都不要，这卦肯定准得离谱！', 'happy');
      }
    } else {
      this.addTitle('仙家也要吃饭');
      this.cb.onDaxianReact('greedy', '开玩笑的！！仙家也要吃饭的呀，热奶茶管够！', 3.0);
      this.pushViewerChat(14, '哈哈哈哈终于露出真面目了！“仙家也要吃饭”太真实了！');
      this.bumpHeatAndAudience(6, 220, 140);
      if (this.activeCaller?.id === 'worker' && this.activeCaller.workerSecret) {
        this.activeCaller.workerSecret.bribeAccepted = true;
        this.callerSpeak('哈哈哈哈我就喜欢大仙这份坦诚！吃饭重要，快帮我算今晚抽奖吧！', 'laughing');
      }
    }

    // Causal Chain #1: Flipping fee sign twice sparks Tan Daoyou's fee dispute violation!
    if (this.tan.state.memory.signFlips >= 2 && !this.feeDisputeFired && !this.activeCaller) {
      this.feeDisputeFired = true;
      this.schedule(1400, () => {
        this.tan.triggerMischief('fee_heckle');
      });
    }
    this.saveSnapshot();
    return this.signMode;
  }

  public handleTalismanCreated(dataUrl: string, label: string, purpose: 'normal' | 'seal_tan' = 'normal'): void {
    this.lastPlayerActivity = Date.now();
    this.stats.talismansDrawn++;
    this.stats.latestTalismanUrl = dataUrl;
    this.addTitle('亲笔符法宗师');
    this.cb.onSound('stamp');
    this.cb.onStatsChange({ ...this.stats });

    if (purpose === 'seal_tan') {
      this.tan.sealTanWithTalisman(dataUrl);
      this.saveSnapshot();
      return;
    }

    this.cb.onDaxianReact('smug', `大仙亲笔【${label}】盖印完成！字体帅炸，赶紧截屏留好！`, 4.0);
    this.bumpHeatAndAudience(10, 680, 320);

    this.pushViewerChat(12, '这笔锋太狂野太帅了！！求大仙赐我一张当手机壁纸！！');

    if (this.activeCaller && !this.activeCaller.resolved) {
      if (this.isTanCallerId(this.activeCaller.id)) {
        this.callerSpeak(
          '哇字体确实帅到离谱！不过大仙你别拿着黄符往我镜头这边凑啊，你要贴我脸上吗😂',
          'happy'
        );
      } else {
        this.callerSpeak('卧槽大仙现场画符！！这字体好帅，能不能顺手贴我镜头上沾沾仙气！', 'happy');
      }
    } else if (!this.talismanDoubtFired) {
      // Causal Chain #2: Drawing a talisman sparks Tan's hilarious "looks like Wi-Fi password" dare!
      this.talismanDoubtFired = true;
      this.schedule(1800, () => {
        this.tan.triggerMischief('talisman_doubt');
      });
    }
    this.evaluatePhaseProgression();
    this.saveSnapshot();
  }

  public slapTalismanOnCaller(): boolean {
    if (!this.activeCaller || !this.stats.latestTalismanUrl) return false;
    this.lastPlayerActivity = Date.now();

    if (this.isTanCallerId(this.activeCaller.id)) {
      this.tan.sealTanWithTalisman(this.stats.latestTalismanUrl);
      return true;
    }

    this.activeCaller.talismanSlappedUrl = this.stats.latestTalismanUrl;
    this.cb.onSound('stamp');
    this.cb.onActiveCallerChange({ ...this.activeCaller });
    this.cb.onDaxianReact('laugh', '看招！！大仙亲笔灵符物理贴屏，好运封顶！', 3.0);

    if (this.activeCaller.id === 'skeptic') {
      this.callerSpeak('喂喂喂大仙你挡我摄像头干嘛！！哈哈哈哈算你狠，这符字还真挺帅…', 'laughing');
      this.pushViewerChat(14, '哈哈哈哈物理封嘴符！杠精直接被大仙封印在镜头里了😂');
    } else {
      this.callerSpeak('哇收到大仙亲手贴的符啦！！感觉整个人都在发光，一定留好！', 'happy');
      this.pushViewerChat(3, '羡慕哭了，直播间一对一物理贴符排面拉满！');
    }
    this.bumpHeatAndAudience(8, 320, 210);
    return true;
  }

  public handlePiggyBoxEvent(info: {
    hit: boolean;
    decoyName?: string;
    misses: number;
    targetName: '小红猪' | '柠檬猪';
    avoidedFive: boolean;
  }): void {
    this.lastPlayerActivity = Date.now();
    const isTanHosting = this.activeCaller?.id === 'tan_piggy_duel';

    if (info.avoidedFive) {
      this.cb.onSound('rocket');
      this.stats.redPiggyAvoidedFiveTimes = true;
      this.addTitle('精准避开小红猪·反向明灯');
      this.tan.recordPiggyResult('小红猪', 5, true);
      this.tan.recordPredictionResult(false, '六选五精准避开小红猪');
      this.cb.onDaxianReact('shock', '不可能！！六选一连错五次精准避开小红猪？！这也是一种绝世神力吧！！', 4.8);
      if (isTanHosting) {
        this.callerSpeak(
          '哈哈哈哈哈历史重演了！！六选一精准避开小红猪五连绝世！我直接截屏做明年的宣传海报！快开加赛【柠檬猪】找回场子！',
          'laughing'
        );
      } else {
        this.tan.say(
          '哈哈哈哈哈载入史册！！大仙六选一精准避开小红猪五连绝世！反向明灯称号实至名归！'
        );
      }
      this.pushViewerChat(14, '哈哈哈哈哈哈六选一全避开比一次猜中还难！！大仙神了！！');
      this.sendVirtualGift('谭道友', 'piggy_balloon', '小红猪致敬热气球', '六选五全错的含金量谁懂啊！', 1100);
      this.evaluatePhaseProgression();
      this.saveSnapshot();
      return;
    }

    if (info.hit) {
      this.cb.onSound('pig_win');
      this.tan.recordPiggyResult(info.targetName, info.misses, false);
      this.tan.recordPredictionResult(true, `每日猜猪·${info.targetName}`);
      if (info.targetName === '柠檬猪') {
        this.stats.lemonPiggyHit = true;
        this.addTitle('柠檬猪捕手');
      } else if (info.misses === 0) {
        this.addTitle('一发入魂猪神');
      }
      this.cb.onDaxianReact(
        'celebrate',
        info.misses === 0
          ? `一发入魂拿下【${info.targetName}】！！谭道友你还有啥话说？！`
          : `拿下【${info.targetName}】！前面只是本大仙故意制造悬念！`,
        3.6
      );
      this.bumpHeatAndAudience(12, 760, 320);
      this.pushViewerChat(12, `卧槽猜中【${info.targetName}】了！！大仙名不虚传！！🐷✨`);
      if (isTanHosting) {
        if (info.targetName === '柠檬猪') {
          this.activeCaller!.resolved = true;
          this.tan.state.memory.tanOutsmartedCount++;
          this.cb.onActiveCallerChange({ ...this.activeCaller! });
          this.callerSpeak('服了服了！！连隐藏加赛【柠檬猪】都让您抓到了！大仙真乃猪界宗师，送上锦鲤！', 'shocked');
          this.sendVirtualGift('谭道友', 'koi', '猪神服气锦鲤', '这波我认输，大仙猜猪名不虚传！', 620);
        } else {
          this.callerSpeak(
            info.misses === 0
              ? '卧槽一发入魂小红猪？！你是不是偷看我代码了大仙！敢不敢接第二轮【柠檬猪】加赛？'
              : '居然真把小红猪揪出来了！别得意，再来一局隐藏加赛【柠檬猪】敢不敢接？',
            'shocked'
          );
        }
      }
      this.evaluatePhaseProgression();
      this.saveSnapshot();
    } else {
      this.cb.onSound('pig_miss');
      this.cb.onDaxianReact(
        'laugh',
        `咦？蹦出来一只【${info.decoyName}】！不是${info.targetName}，继续翻！`,
        2.4
      );
      if (info.misses >= 3) {
        if (isTanHosting) {
          this.callerSpeak(`已经精准避开 ${info.misses} 次了哈哈哈！全直播间屏住呼吸，看大仙冲击五连绝世！`, 'laughing');
        } else {
          this.pushViewerChat(4, `已经连错${info.misses}次了哈哈哈，大仙不会真要复刻精准避开小红猪吧？`);
        }
      }
    }
  }

  public punishTan(action: TanPunishmentType, customRuleText?: string): void {
    this.lastPlayerActivity = Date.now();
    this.tan.applyPunishment(action, customRuleText);
  }

  // --- Rich Natural-Language Input Engine ---

  public handlePlayerMessage(rawText: string): void {
    const text = rawText.trim();
    if (!text) return;
    this.lastPlayerActivity = Date.now();

    const parsed = parsePlayerUtterance(text);

    this.pushChat({
      sender: '笑死了大仙',
      badge: '主播',
      badgeType: 'host',
      isHost: true,
      text,
    });
    this.cb.onSound('speak');

    // 1. Direct free-text punishment / new house rule commands against Tan Daoyou!
    if (parsed.tanCommand) {
      this.tan.applyPunishment(parsed.tanCommand.action, parsed.tanCommand.customRuleText);
      return;
    }

    // 2. Global Easter Eggs
    if (parsed.globalIntents.namingRule) {
      this.stats.ruleEnforced = true;
      this.addTitle('行规制定者');
      this.cb.onDaxianReact('smug', '听好了！行规是本大仙亲手定的：只能我叫你道友，你不许反过来叫我道友！', 4.0);
      this.cb.onSound('glint');
      if (!this.tan.isMuted()) {
        this.schedule(1000, () => {
          this.tan.triggerMischief('split_daoyou');
        });
      }
      if (!this.activeCaller) return;
    }

    if (parsed.globalIntents.thankRocket) {
      this.cb.onDaxianReact('celebrate', text, 3.2);
      this.pushViewerChat(14, '哈哈哈哈这标准主播感谢腔太有内味儿了！点赞点冒烟！');
      this.bumpHeatAndAudience(8, 360, 260);
      if (Math.random() < 0.55) {
        this.sendVirtualGift('谭道友', 'rocket', '超级火箭', '大仙这么客气，那我再刷一发！', 850);
      }
      if (!this.activeCaller) return;
    }

    if (!this.stats.rainStopped && (parsed.globalIntents.rainStop || parsed.globalIntents.rainChaos)) {
      this.triggerRainStopMagic(parsed.globalIntents.rainChaos);
      if (!this.activeCaller) return;
    }

    if (parsed.globalIntents.feeBanter && !this.activeCaller) {
      this.handleFlipSign();
      return;
    }

    // 3. Route to active caller session (with full multi-question, revision, refusal, improv support!)
    if (this.activeCaller) {
      this.handleCallerDialogue(parsed);
      return;
    }

    // 4. Open broadcast free-text reactions
    this.cb.onDaxianReact(
      /哈哈|笑死|离谱/.test(text) ? 'laugh' : /算|卦|掐指|天机/.test(text) ? 'divine' : 'idle',
      text,
      3.4
    );
    this.bumpHeatAndAudience(3, 95, 45);

    if (parsed.guesses.destinationScene) {
      this.windowScene = parsed.guesses.destinationScene;
      this.cb.onWindowChange(parsed.guesses.destinationScene);
      this.pushViewerChat(8, `哇！！窗外居然跟着切到【${parsed.guesses.destination}】了！！好浪漫！`);
    } else if (parsed.globalIntents.piggyMention) {
      this.pushViewerChat(5, '大仙提到猪猪了！点桌角墨镜小猪随时开一局【每日猜猪】！');
    } else if (parsed.globalIntents.tanMention) {
      if (this.tan.isMuted()) {
        this.pushViewerChat(14, '哈哈哈哈别喊啦，谭道友还在小黑屋被禁言着呢，只能默默发礼物抗议！');
      } else {
        this.tan.say(`喊我干嘛${this.tan.callDaxian()}？本场控随时准备给您出难题！点我名字也能直接拉我上麦！`);
      }
    } else {
      const replies = [
        '哈哈哈大仙一本正经胡说八道的样子太好笑了！',
        '听君一席话，如听一席话，但我居然觉得很有道理😂',
        '已截图！今晚大仙金句太多了！',
        '大仙说得对！点赞先送上！',
      ];
      this.schedule(850, () => {
        this.pushViewerChat(
          Math.floor(Math.random() * VIEWERS.length),
          replies[Math.floor(Math.random() * replies.length)]
        );
      });
    }
  }

  // --- Deep Multi-Turn Caller Interaction Engine ---

  private callerSpeak(line: string, mood: ActiveCallerState['mood']): void {
    if (!this.activeCaller) return;
    if (this.isTanCallerId(this.activeCaller.id) && this.tan.isMuted()) {
      this.cb.onDaxianReact('laugh', '谭道友现在还被禁言呢，在麦上只能干瞪眼比划手势！', 2.8);
      return;
    }
    this.activeCaller.lastLine = line;
    this.activeCaller.mood = mood;
    this.activeCaller.speakingUntil = Date.now() + Math.min(4500, Math.max(1800, line.length * 90));
    this.cb.onActiveCallerChange({ ...this.activeCaller });
    const badge = this.isTanCallerId(this.activeCaller.id)
      ? this.tan.getBadge()
      : { label: '连麦中', type: 'caller' as const };
    this.pushChat({
      sender: this.activeCaller.name,
      badge: badge.label,
      badgeType: badge.type,
      isTan: this.isTanCallerId(this.activeCaller.id),
      text: line,
    });
  }

  public triggerCallerReveal(): void {
    if (!this.activeCaller) return;
    const c = this.activeCaller;
    if (c.id === 'fish') this.revealFishCaller();
    else if (c.id === 'tan_blind_test') this.revealTanBlindCaller();
    else if (c.id === 'skeptic') this.revealSkepticCaller();
    else if (c.id === 'bicker') this.revealBickerCaller();
    else if (c.id === 'worker') {
      c.resolved = true;
      this.callerSpeak('好嘞大仙！我已经记下您的卦，这就去盯公司抽奖屏幕，开奖立刻回来回报！', 'happy');
    } else if (c.id === 'traveler') {
      c.chosenDestination = c.chosenDestination || '瑞士 · 阿尔卑斯山';
      c.resolved = true;
      this.callerSpeak(`决定了！听大仙的去【${c.chosenDestination}】！订完票马上回来返场！`, 'happy');
    }
  }

  private handleCallerDialogue(parsed: ReturnType<typeof parsePlayerUtterance>): void {
    const c = this.activeCaller;
    if (!c) return;

    // Player refuses reading or asks to hang up via free text!
    if (parsed.isRefusalOrHangup) {
      this.cb.onDaxianReact('smug', '本仙今日封卦，此题不给算！下一位有缘人请！', 2.8);
      this.callerSpeak('啊这……大仙脾气好大好有个性，行吧我先灰溜溜下麦了哈哈！', 'shocked');
      this.schedule(1400, () => this.hangUpCaller());
      return;
    }

    // Player demands a rematch after a resolved locked challenge!
    if (c.resolved && parsed.isRematchRequest) {
      if (c.id === 'fish') {
        c.fishSecret = rollFishSecret();
        c.blurred = true;
        c.secretRevealed = false;
        c.resolved = false;
        c.turns = 0;
        c.workingGuess = {};
        this.cb.onActiveCallerChange({ ...c });
        this.callerSpeak('行啊加赛！我已经重新换了个新姿势新朝向锁好答案啦，大仙请重新起卦！', 'happy');
        return;
      }
      if (c.id === 'tan_blind_test') {
        c.tanBlindSecret = rollTanBlindSecret();
        c.blurred = true;
        c.secretRevealed = false;
        c.resolved = false;
        c.turns = 0;
        c.workingGuess = {};
        this.cb.onActiveCallerChange({ ...c });
        this.callerSpeak('不服加赛？正合我意！我已经换完新姿势和新小动作重新锁定答案，来战！', 'smug');
        return;
      }
      if (c.id === 'skeptic') {
        c.skepticSecret = rollSkepticSecret();
        c.secretRevealed = false;
        c.resolved = false;
        c.turns = 0;
        c.workingGuess = {};
        this.cb.onActiveCallerChange({ ...c });
        this.callerSpeak('加赛可以！我往保温暗盒里换了新东西，照样给您 3 次追问机会！', 'smug');
        return;
      }
      if (c.id === 'tan_piggy_duel') {
        this.cb.onRequestPiggyGame();
        return;
      }
    }

    c.turns++;
    this.cb.onDaxianReact('divine', parsed.raw, 3.0);

    // Fun absurd improv riffing (doesn't auto-fail or ruin the call!)
    if (parsed.isAbsurdJoke && !parsed.isRevealIntent && !c.resolved && c.id !== 'traveler' && c.id !== 'veteran') {
      this.schedule(700, () => {
        this.callerSpeak(
          `哈哈哈哈大仙您脑洞也太抽象了吧！！我真没在干那么离谱的事😂 笑得我差点破功，正经追问或猜一个呗！`,
          'laughing'
        );
        this.pushViewerChat(14, '哈哈哈哈大仙张嘴就是离谱玄学，节目效果直接拉满！');
        this.bumpHeatAndAudience(5, 180, 75);
      });
      return;
    }

    // === 1. 小鱼干不加辣 (Multi-Axis Blind Guess with Multi-Question & Revision!) ===
    if (c.id === 'fish' && c.fishSecret) {
      if (c.resolved) {
        this.callerSpeak('哈哈哈哈今天太开心了！大仙想加赛随时说“再来一局”，或者点挂麦接下一位！', 'laughing');
        return;
      }
      const s = c.fishSecret;
      // Record any extracted guesses into workingGuess (supports revising across turns!)
      let updatedAny = false;
      if (parsed.guesses.posture) {
        c.workingGuess.posture = parsed.guesses.posture;
        updatedAny = true;
      }
      if (parsed.guesses.facing) {
        c.workingGuess.facing = parsed.guesses.facing;
        updatedAny = true;
      }
      if (parsed.guesses.color) {
        c.workingGuess.color = parsed.guesses.color;
        updatedAny = true;
      }
      c.workingGuess.rawText = `${c.workingGuess.rawText || ''} ${parsed.raw}`;

      const guessCount = [c.workingGuess.posture, c.workingGuess.facing, c.workingGuess.color].filter(Boolean).length;
      const isTentative = /先猜|猜猜看|试试|暂定/.test(parsed.raw);

      // Explicit reveal or complete 3-axis non-tentative call
      if (parsed.isRevealIntent || (updatedAny && guessCount === 3 && !parsed.isQuestion && !parsed.isRevision && !isTentative)) {
        this.schedule(750, () => this.revealFishCaller());
        return;
      }

      // Multi-question probing response (answers ALL asked dimensions cleanly without spoiling!)
      const answers: string[] = [];
      if (parsed.probes.temp || parsed.probes.clothes) {
        answers.push(
          s.colorCanon === 'red' || s.colorCanon === 'blue'
            ? '穿得挺厚实保暖的，色彩饱和度不算淡'
            : '穿得很舒服轻便，属于居家或浅亮派'
        );
      }
      if (parsed.probes.light || parsed.probes.direction) {
        answers.push(
          s.facingCanon === 'window' || s.facingCanon === 'north'
            ? '感觉附近有一点凉飕飕的夜风和窗外反光'
            : '正前方暖暖的，光线挺柔和'
        );
      }
      if (parsed.probes.sound || parsed.probes.posture) {
        answers.push(
          s.postureCanon === 'standing'
            ? '听不到沙发陷下去的动静，重心比较高'
            : '有软软的布料摩擦声，整个人窝着挺放松的'
        );
      }

      if (parsed.isRevision && updatedAny) {
        this.schedule(700, () =>
          this.callerSpeak(
            `行！帮你改口记下啦！还要继续追问、再改，还是直接说“拍板揭晓”关磨砂？`,
            'happy'
          )
        );
        return;
      }

      if (answers.length > 0) {
        this.schedule(700, () =>
          this.callerSpeak(
            `哟大仙问得好细！只能透露：${answers.join('；')}。感觉来了就直接猜，或者点【揭晓】开镜头！`,
            'curious'
          )
        );
        return;
      }

      if (updatedAny) {
        this.schedule(700, () =>
          this.callerSpeak(
            `收到你的猜测啦！还可以顺手猜猜其他维度（姿势/朝向/衣服颜色），或者直接点【揭晓】看真相！`,
            'happy'
          )
        );
        return;
      }

      // Fallback optional AI or witty local prompt
      this.replyWithOptionalAI(
        c,
        parsed.raw,
        '哈哈大仙别光卖关子！可以问我“屋里亮不亮、冷不冷、有声音吗”，或者直接猜我姿势、朝向和衣服颜色！'
      );
      return;
    }

    // === 2. 谭道友专属：法力摸底考盲猜 (Posture + Compass N/S/E/W + Secret Activity!) ===
    if (c.id === 'tan_blind_test' && c.tanBlindSecret) {
      if (c.resolved) {
        this.callerSpeak('这波摸底考过瘾吧！大仙想加赛随时喊“再来一局”，或者挂麦继续嗨！', 'laughing');
        return;
      }
      const s = c.tanBlindSecret;
      let updatedAny = false;
      if (parsed.guesses.posture) {
        c.workingGuess.posture = parsed.guesses.posture;
        updatedAny = true;
      }
      if (parsed.guesses.facing && ['north', 'south', 'east', 'west'].includes(parsed.guesses.facing)) {
        c.workingGuess.facing = parsed.guesses.facing;
        updatedAny = true;
      }
      if (parsed.guesses.activity) {
        c.workingGuess.activity = parsed.guesses.activity;
        updatedAny = true;
      }

      const guessCount = [c.workingGuess.posture, c.workingGuess.facing, c.workingGuess.activity].filter(Boolean).length;
      const isTentative = /先猜|猜猜看|试试|暂定/.test(parsed.raw);
      if (parsed.isRevealIntent || (updatedAny && guessCount === 3 && !parsed.isQuestion && !parsed.isRevision && !isTentative)) {
        this.schedule(750, () => this.revealTanBlindCaller());
        return;
      }

      const clues: string[] = [];
      if (parsed.probes.sound || parsed.probes.activity) {
        clues.push(
          s.activityCanon === 'spin_pen'
            ? '手里确实有细微的“哒哒”塑料轻敲声'
            : s.activityCanon === 'screenshot'
            ? '只有鼠标和键盘咔哒响了两下，绝对没干坏事😏'
            : '手里暖呼呼的，偶尔有点小口吃喝的动静'
        );
      }
      if (parsed.probes.smell || parsed.probes.temp) {
        clues.push(
          s.activityCanon === 'sweet_potato'
            ? '空气里有一股冬天街边最馋人的焦香甜味'
            : s.activityCanon === 'milk_tea'
            ? '飘着淡淡茶香和奶香，很暖手'
            : '没啥吃的味道，纯粹是书房空气'
        );
      }
      if (parsed.probes.light || parsed.probes.direction) {
        clues.push(
          s.facingCanon === 'north' || s.facingCanon === 'west'
            ? '指南针稍微偏西北半区，别问我怎么知道的'
            : '我面前偏东南方向，风水不错'
        );
      }
      if (parsed.probes.posture) {
        clues.push(
          s.postureCanon === 'standing' ? '反正我现在腿是直的！' : '肯定坐着或趴着呢，圣诞夜谁爱罚站啊'
        );
      }

      if (parsed.isRevision && updatedAny) {
        this.schedule(700, () =>
          this.callerSpeak('哟临时改口了？行，按你最新答案算！确定了就说“揭晓”或者点按钮开镜头！', 'smug')
        );
        return;
      }

      if (clues.length > 0) {
        this.schedule(700, () =>
          this.callerSpeak(`还挺会套话！只给这么多线索：${clues.join('；')}。请${this.tan.callDaxian()}作答！`, 'curious')
        );
        return;
      }

      if (updatedAny) {
        this.schedule(700, () =>
          this.callerSpeak('记下这一项啦！要不要连姿势、朝向（东南西北）和手里干嘛一起猜完，再点【揭晓】？', 'smug')
        );
        return;
      }

      this.schedule(700, () =>
        this.callerSpeak(
          `别绕弯子啦${this.tan.callDaxian()}！可以问我“手里有声音吗/有味道吗/朝哪边”，或者直接报我的姿势、朝向和正在干嘛！`,
          'smug'
        )
      );
      return;
    }

    // === 3. 量子算命学 (3-Probe Limited Interrogation + Fair Red Herring!) ===
    if (c.id === 'skeptic' && c.skepticSecret) {
      if (c.resolved) {
        this.callerSpeak('想再挑战一次暗盒就喊“再来一局”，不然我先下去服气了！', 'laughing');
        return;
      }
      const s = c.skepticSecret;
      if (parsed.guesses.item) {
        c.workingGuess.item = parsed.guesses.item;
        if (!parsed.isQuestion && !parsed.isRevision) {
          this.schedule(750, () => this.revealSkepticCaller());
          return;
        }
      }
      if (parsed.isRevealIntent) {
        this.schedule(750, () => this.revealSkepticCaller());
        return;
      }

      const probesLeft = Math.max(0, (c.maxProbeTurns || 3) - c.turns);
      const cluePieces: string[] = [];
      if (parsed.probes.sound) cluePieces.push(s.clues.sound);
      if (parsed.probes.smell) cluePieces.push(s.clues.smell);
      if (parsed.probes.temp) cluePieces.push(s.clues.temp);
      if (parsed.probes.weight) cluePieces.push(s.clues.weight);
      if (cluePieces.length === 0 && (parsed.isQuestion || parsed.probes.clueRequest)) {
        // Give one fair clue + occasional cheeky red herring!
        cluePieces.push(c.turns === 1 ? s.clues.sound : s.clues.smell);
        if (!c.redHerringDropped && c.turns === 2) {
          c.redHerringDropped = true;
          cluePieces.push(s.clues.redHerring);
        }
      }

      if (cluePieces.length > 0 && probesLeft >= 0) {
        this.schedule(700, () =>
          this.callerSpeak(
            `${cluePieces.join(' ')}${probesLeft > 0 ? `（还剩 ${probesLeft} 次追问机会）` : '（三次追问用完啦！直接猜吧大仙！）'}`,
            'curious'
          )
        );
        return;
      }

      // Direct guess attempt or out of probes
      c.workingGuess.rawText = parsed.raw;
      this.schedule(750, () => this.revealSkepticCaller());
      return;
    }

    // === 4. 熬夜冠军小王 (Roommate Live Chat Bicker Drama!) ===
    if (c.id === 'bicker' && c.bickerSecret) {
      if (c.resolved) {
        this.callerSpeak('太解气了大仙！下次宿舍丢东西还找您玄学断案！', 'laughing');
        return;
      }
      if (parsed.guesses.culprit) {
        c.workingGuess.culprit = parsed.guesses.culprit;
        this.schedule(750, () => this.revealBickerCaller());
        return;
      }
      if (parsed.isRevealIntent) {
        this.schedule(750, () => this.revealBickerCaller());
        return;
      }
      // Roommate chimes back into live chat during interrogation!
      this.schedule(650, () => {
        this.callerSpeak('我昨晚明明把橘子放在靠窗桌角了！大仙您断一下：到底是室友偷的、我自己梦游吃的，还是窗外野猫叼的？', 'curious');
      });
      this.schedule(1400, () => {
        if (this.activeCaller?.id === 'bicker') {
          this.pushViewerChat(15, '@笑死了大仙 大仙明察秋毫啊！别听他一面之词，真跟我没关系！');
        }
      });
      return;
    }

    // === 5. 谭道友坐庄猜猪 ===
    if (c.id === 'tan_piggy_duel') {
      if (/开始|玩|猜|盲盒|打开|开盒/.test(parsed.raw)) {
        this.cb.onRequestPiggyGame();
        this.callerSpeak('六个礼盒已经端上桌啦！大仙直接戳盒开翻，我在旁边现场解说！', 'happy');
      } else {
        this.schedule(700, () =>
          this.callerSpeak('嘴上放狠话没用大仙，点【开盒】或桌角小猪，实战见真章！', 'laughing')
        );
      }
      return;
    }

    // === 6. 想逃去过冬 (Open-Ended Travel Reading + Delayed Postcard) ===
    if (c.id === 'traveler') {
      let picked = parsed.guesses.destination || '';
      if (parsed.guesses.destinationScene) {
        this.windowScene = parsed.guesses.destinationScene;
        this.cb.onWindowChange(parsed.guesses.destinationScene);
      } else if (!picked && parsed.raw.length >= 2 && !parsed.isQuestion) {
        picked = parsed.raw.slice(0, 16);
      }
      if (picked) {
        c.chosenDestination = picked;
        c.resolved = true;
        this.schedule(800, () => {
          this.callerSpeak(
            `哇！！听大仙一拍板我瞬间通透了！就冲【${picked}】！等我订完票立刻返场给您寄明信片！`,
            'happy'
          );
          this.cb.onDaxianReact('smug', `去吧！记得看月亮、吹晚风，顺便帮本仙拍两张壁纸！`, 3.4);
          this.bumpHeatAndAudience(9, 420, 220);
        });
      } else {
        this.schedule(700, () =>
          this.callerSpeak('大仙给个痛快话吧！洛杉矶、伦敦、瑞士阿尔卑斯山，或者您随便给我指个奇葩好去处！', 'curious')
        );
      }
      return;
    }

    // === 7. 钱包在哭 (Locked Raffle + Fee Rule Causality + Delayed Callback) ===
    if (c.id === 'worker' && c.workerSecret) {
      c.workerSecret.playerPrediction = parsed.raw;
      if (/俗钱|拿走|退散|不要/.test(parsed.raw)) {
        c.workerSecret.bribeAccepted = false;
        this.schedule(700, () =>
          this.callerSpeak('哇大仙果然清高，不收俗钱！那您大胆断一下：我今晚到底能不能中大奖呀？', 'happy')
        );
        return;
      }
      c.resolved = true;
      const boldGood = /特等|中|稳|发财|大奖|休假|一定|必/.test(parsed.raw);
      this.schedule(800, () => {
        this.callerSpeak(
          boldGood
            ? '借大仙吉言！！我心跳加速了！马上开奖，我先下麦盯大屏幕，三十秒后回来尖叫汇报！'
            : '哈哈哈大仙您这预言好扎心但好真实！行，不管是大饼还是特等奖，马上返场公屏开奖！',
          boldGood ? 'happy' : 'laughing'
        );
        this.cb.onDaxianReact('smug', '卦已起完！去吧，开奖记得回公屏向本仙汇报！', 3.4);
      });
      return;
    }

    // === 8. 锦鲤转发专业户 (Zero-Answer Returning Veteran Cat Naming!) ===
    if (c.id === 'veteran') {
      if (c.resolved) {
        this.callerSpeak(`【${c.namedCat}】这名字太绝了，我先下麦去给猫买项圈刻字啦！`, 'laughing');
        return;
      }
      const cleaned = parsed.raw.replace(/^(就叫|叫它|赐名|起名|道号)[：:\s]*/, '').slice(0, 14);
      if (cleaned.length >= 1) {
        c.namedCat = cleaned;
        c.resolved = true;
        this.tan.recordMoment(`给熟客的猫赐霸气道号「${cleaned}」`);
        this.schedule(750, () => {
          this.callerSpeak(
            `卧槽！！【${cleaned}】！！这名字威震全小区，连隔壁狗听见都得让路！我当场采用，送上锦鲤！`,
            'laughing'
          );
          this.pushViewerChat(14, `哈哈哈哈【${cleaned}】！猫听了连夜买站票逃跑！`);
          this.sendVirtualGift('锦鲤转发专业户', 'koi', '赐名谢礼锦鲤', `猫主子【${cleaned}】给大仙请安！`, 520);
          this.cb.onDaxianReact('smug', `赐名【${cleaned}】！此名大吉，保它吃嘛嘛香不抓沙发！`, 3.4);
        });
      }
      return;
    }

    // === 9. 谭道友圣诞压轴：复盘与大仙自算 ===
    if (c.id === 'tandaoyou') {
      const destName =
        parsed.guesses.destination ||
        (parsed.raw.length >= 2 && !/^(你好|在吗|哈哈|嗯|好)$/.test(parsed.raw) ? parsed.raw.slice(0, 18) : '');
      if (c.finaleStep === 'recap' && !destName) {
        c.finaleStep = 'wish';
        this.cb.onActiveCallerChange({ ...c });
        this.schedule(700, () =>
          this.callerSpeak(
            `来！给大仙自己算个 2027 年远行风向签——【瑞士·阿尔卑斯山】、【洛杉矶】、【伦敦】，或者您心里想去哪直接说！（这也是未来圣诞旅行特别篇的伏笔哦✈️）`,
            'happy'
          )
        );
      } else {
        this.triggerGrandFinale(
          destName || '瑞士 · 阿尔卑斯山',
          parsed.guesses.destinationScene || 'alps_finale'
        );
      }
    }
  }

  private async replyWithOptionalAI(c: ActiveCallerState, playerMsg: string, fallback: string): Promise<void> {
    const aiReply = await tryOptionalVirtualCallerReply({
      callerId: c.id,
      callerName: c.name,
      playerMessage: playerMsg,
      turnCount: c.turns,
      lockedSummaryHint: c.tag,
    });
    this.schedule(650, () => {
      if (this.activeCaller?.id === c.id) {
        this.callerSpeak(aiReply || fallback, 'curious');
      }
    });
  }

  // --- Locked-Truth Reveal Handlers (ZERO retroactive answer tampering!) ---

  private revealFishCaller(): void {
    const c = this.activeCaller;
    if (!c || !c.fishSecret || c.resolved) return;
    const s = c.fishSecret;
    const g = c.workingGuess;
    const hitP = g.posture === s.postureCanon;
    const hitF = g.facing === s.facingCanon;
    const hitC = g.color === s.colorCanon;
    const hits = [hitP, hitF, hitC].filter(Boolean).length;

    c.blurred = false;
    c.secretRevealed = true;
    c.resolved = true;
    const truth = `【${s.posture}】+【${s.facing}】+【${s.color}】`;
    this.tan.recordPredictionResult(hits >= 1, '隔屏多维盲猜');

    if (hits >= 2) {
      this.addTitle('名不虚传');
      this.callerSpeak(
        `啊啊啊磨砂关了！！您居然连中 ${hits} 项！！我真的是${truth}！！大仙名不虚传，火箭奉上！！`,
        'shocked'
      );
      this.cb.onDaxianReact('smug', '推一下眼镜——笑死了大仙名不虚传！', 3.8);
      this.sendVirtualGift('小鱼干不加辣', 'rocket', '超级火箭', '监控撤了吧大仙！！', 1200);
      this.tan.say(`嘶……真让您蒙中 ${hits} 项？！行，待会儿我自己上麦出更难的考考您！`);
    } else if (hits === 1) {
      this.callerSpeak(`哇关磨砂啦！居然蒙中了一项！！我其实是${truth}，大仙这直觉真有点东西！`, 'happy');
      this.cb.onDaxianReact('celebrate', '中一项也是神算！其余两项是网络信号折射！', 3.6);
      this.sendVirtualGift('小鱼干不加辣', 'koi', '转运锦鲤', '蒙中一项也很绝啦，谢谢大仙！', 640);
    } else {
      this.callerSpeak(`哈哈哈哈哈开镜头揭晓！其实我是${truth}！大仙您信号串到隔壁楼了吧😂 笑死我了！`, 'laughing');
      this.cb.onDaxianReact('shock', '不可能！绝对是你刚偷偷换了衣服和姿势！！', 3.6);
      this.sendVirtualGift('小鱼干不加辣', 'ingot', '节目效果元宝', '不准不要钱，但这笑点值十个元宝！', 480);
      this.schedule(1600, () => {
        if (this.tan.state.memory.daxianMisses >= 1 && !this.tan.isMuted()) {
          this.tan.say(`咳咳，小本本记一笔：大仙今日精准绕开真相 +1！😂`);
        }
      });
    }
    this.saveSnapshot();
  }

  private revealTanBlindCaller(): void {
    const c = this.activeCaller;
    if (!c || !c.tanBlindSecret || c.resolved) return;
    const s = c.tanBlindSecret;
    const g = c.workingGuess;
    const hitP = g.posture === s.postureCanon;
    const hitF = g.facing === s.facingCanon;
    const hitA = g.activity === s.activityCanon;
    const hits = [hitP, hitF, hitA].filter(Boolean).length;

    c.blurred = false;
    c.secretRevealed = true;
    c.resolved = true;
    const truth = `【${s.posture}】+【${s.facing}】+【${s.activity} ${s.activityEmoji}】`;
    this.tan.recordPredictionResult(hits >= 1, '谭道友摸底盲猜');

    if (hits >= 2) {
      this.tan.state.memory.tanOutsmartedCount++;
      this.addTitle('识破谭道友');
      this.tan.recordMoment(`隔屏盲猜谭道友连中${hits}项`);
      this.callerSpeak(
        `卧槽！！关磨砂了我愿赌服输！！您居然连中 ${hits} 项！我真的是${truth}！${this.tan.callDaxian()}名不虚传，我立刻刷火箭认服！！`,
        'shocked'
      );
      this.cb.onDaxianReact('smug', '谭道友服不服？！在笑死了大仙面前还想藏小动作？', 4.0);
      this.sendVirtualGift('谭道友', 'rocket', '服气超级火箭', '大仙法力无边，我彻底服气了！', 1400);
    } else if (hits === 1) {
      this.callerSpeak(
        `开镜头揭晓——其实是${truth}！居然让您猜中了其中一项，勉强算${this.tan.callDaxian()}及格！送上元宝，待会每日猜猪再分高下！`,
        'happy'
      );
      this.cb.onDaxianReact('celebrate', '中一项也足以证明本仙法眼如炬！', 3.4);
      this.sendVirtualGift('谭道友', 'ingot', '及格鼓励元宝', '算您过关，但加赛不会手软！', 640);
    } else {
      this.callerSpeak(
        `哈哈哈哈哈关磨砂打脸现场！！其实是${truth}！三项全错！不愧是精准避开小红猪的传说级选手😂 要不要喊“再来一局”找回场子？`,
        'laughing'
      );
      this.cb.onDaxianReact('shock', '胡说！你肯定是刚才听见我答案临时换姿势的！！（点他名字禁言！）', 4.2);
      this.sendVirtualGift('谭道友', 'ingot', '翻车纪念元宝', '笑死我了，这期节目效果拉满！', 560);
      this.pushViewerChat(14, '哈哈哈哈榜一考倒大仙正在得意呢，大仙快点他画面把他踢下麦或禁言！');
    }
    this.saveSnapshot();
  }

  private revealSkepticCaller(): void {
    const c = this.activeCaller;
    if (!c || !c.skepticSecret || c.resolved) return;
    const s = c.skepticSecret;
    const hit = c.workingGuess.item === s.canon;

    c.secretRevealed = true;
    c.resolved = true;
    this.tan.recordPredictionResult(hit, '理科生暗盒踢馆');

    if (hit) {
      this.addTitle('玄学破防大师');
      this.callerSpeak(
        `不、不可能！！我拧开盖子了——里面真的是【${s.item}】${s.emoji}！！我唯物主义世界观碎了一地！愿赌服输，超级火箭奉上！！`,
        'shocked'
      );
      this.cb.onDaxianReact('smug', '科学的尽头是笑死了大仙！感谢老铁的超级火箭！', 4.0);
      this.sendVirtualGift('量子算命学', 'rocket', '超级火箭', '牛顿对不起，我信大仙了！！', 1350);
    } else {
      this.callerSpeak(
        `哈哈哈哈开盖揭晓：里面装的是【${s.item}】${s.emoji}！大仙翻车啦！不过看您这么嘴硬又好笑，锦鲤照送！`,
        'laughing'
      );
      this.cb.onDaxianReact('laugh', '哼，那是因为不锈钢杯屏蔽了本仙的太极 Wi-Fi！不准不要钱！', 3.8);
      this.sendVirtualGift('量子算命学', 'koi', '踢馆纪念锦鲤', '没猜中但笑到肚子痛，关注了！', 580);
      if (this.tan.state.memory.consecutiveMisses >= 2) {
        this.schedule(1800, () => this.tan.triggerMischief('miss_roast'));
      }
    }
    this.saveSnapshot();
  }

  private revealBickerCaller(): void {
    const c = this.activeCaller;
    if (!c || !c.bickerSecret || c.resolved) return;
    const s = c.bickerSecret;
    const hit = c.workingGuess.culprit === s.culprit;

    c.secretRevealed = true;
    c.resolved = true;
    this.tan.recordPredictionResult(hit, '宿舍橘子玄学断案');

    if (hit) {
      this.addTitle('玄学包青天');
      this.callerSpeak(`卧槽大仙神断！！真相真的是【${s.culpritLabel}】——${s.truthLine}`, 'shocked');
      this.cb.onDaxianReact('smug', '真相只有一个！在笑死了大仙面前，一颗橘子也别想失踪！', 3.8);
      this.sendVirtualGift('熬夜冠军小王', 'koi', '青天锦鲤', '太神了！我马上去抓现行！', 680);
    } else {
      this.callerSpeak(`哈哈哈哈刚查明真相了！其实是【${s.culpritLabel}】——${s.truthLine} 大仙差点帮错人啦😂`, 'laughing');
      this.cb.onDaxianReact('laugh', '咳，卦象讲究大度，圣诞夜别为了一颗橘子伤和气，全员各吃半个！', 3.8);
      this.sendVirtualGift('熬夜冠军小王', 'ingot', '和解橘子元宝', '哈哈哈行，听大仙的笑一笑算了！', 480);
    }
    this.pushViewerChat(
      15,
      s.culprit === 'roommate'
        ? '完了暴露了！！我这就去超市赔你一箱砂糖橘！！🏃'
        : '看吧！！我就说是冤枉我了！！谢谢大仙还我清白！'
    );
    this.saveSnapshot();
  }

  public triggerGrandFinale(destinationName: string, scene: WindowScene = 'alps_finale'): void {
    if (!this.activeCaller || this.activeCaller.id !== 'tandaoyou') return;
    this.stats.chosenWishCity = destinationName;
    this.stats.finaleChapter = {
      unlocked: true,
      selfDivinationDone: true,
      selectedDestination: destinationName,
      selectedScene: scene,
      readyForFutureChapters: true,
    };
    this.stats.phase = 'endless';
    this.activeCaller.finaleStep = 'done';
    this.activeCaller.resolved = true;
    this.addTitle('2026圣诞封神大仙');
    this.tan.recordMoment(`大仙自算2027远行签：${destinationName}`);

    // Earned crescendo peak to iconic 88.8w!
    this.stats.heat = 100;
    this.stats.viewers = Math.max(this.stats.viewers, 888000);
    this.stats.peakViewers = Math.max(this.stats.peakViewers, 888000);
    this.stats.likes += 9999;
    this.cb.onStatsChange({ ...this.stats });

    this.windowScene = scene;
    this.cb.onWindowChange(scene);
    this.cb.onSound('christmas');

    this.callerSpeak(
      `大仙自算大吉！！2027 远行风向标锁定【${destinationName}】！从夏天一路互怼整活到 2026 圣诞夜，88.8w 人一起见证——送上圣诞蛋糕和压轴超级火箭！（等下一章咱们再把这些远方目的地做成真正能玩的特别旅程✈️）`,
      'happy'
    );
    this.cb.onDaxianReact(
      'celebrate',
      `感谢谭道友和 88.8w 老铁的超级火箭！！祝咱们 2027 有雪山明月、花开晚风，平安发大财！🎄✨`,
      5.2
    );

    this.sendVirtualGift('谭道友', 'cake', '一对一圣诞蛋糕', '2026圣诞快乐！大仙先吃第一口！', 0);
    this.schedule(1300, () => {
      this.sendVirtualGift('谭道友', 'rocket', '圣诞压轴超级火箭', '感谢大仙一整晚的神算、行规与笑点！', 0);
    });
    this.schedule(2400, () => {
      this.pushChat({
        sender: '小鱼干不加辣',
        badge: '返场',
        badgeType: 'callback',
        text: '圣诞快乐大仙！！2026最搞笑最上头的直播间没有之一！！🎄❤️',
      });
    });
    this.schedule(3200, () => {
      this.pushChat({
        sender: '熬夜冠军小王',
        badge: '返场',
        badgeType: 'callback',
        text: '我跟室友买了一箱砂糖橘和好啦！祝大仙和谭道友圣诞快乐！🍊✨',
      });
    });
    this.schedule(4600, () => {
      this.saveSnapshot();
      this.cb.onShowSouvenir();
    });
  }
}
