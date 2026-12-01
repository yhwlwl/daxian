import {
  ActiveCallerState,
  ActivePiggyState,
  BroadcastPhase,
  BroadcastStats,
  CallerId,
  CallerRequest,
  CallerRevealResult,
  ChatMessage,
  CueCard,
  DaxianMood,
  FortuneStick,
  GiftBanner,
  GiftType,
  JourneyState,
  JourneyStopId,
  PersistedLiveSave,
  PropId,
  RevealBreakdownRow,
  SignMode,
  TanPunishmentType,
  TanState,
  WeatherPredictionKind,
  WindowScene,
} from '../types';
import {
  AMBIENT_LINES_CALLER_REACTION,
  AMBIENT_LINES_FINALE,
  AMBIENT_LINES_RAIN,
  AMBIENT_LINES_SNOW,
  AMBIENT_LINES_TAN_MUTED,
  AMBIENT_LINES_TAN_SEALED,
  BANTER_CHAINS,
  FORTUNE_STICKS,
  JOIN_NOTICES,
  REGULAR_CALLERS,
  TAN_BLIND_REQUEST,
  TAN_FINALE_REQUEST,
  TAN_PIGGY_REQUEST,
  VIEWERS,
  rollBickerSecret,
  rollFishSecret,
  rollSkepticSecret,
  rollTanBlindSecret,
  rollWorkerSecret,
} from './content';
import {
  ACTIVITY_LABELS,
  COLOR_LABELS,
  CULPRIT_LABELS,
  FACING_LABELS,
  ITEM_LABELS,
  POSTURE_LABELS,
  parsePlayerUtterance,
} from './nlp';
import { tryOptionalVirtualCallerReply } from './aiAdapter';
import { TanDaoyouEngine } from './tanEngine';

const SAVE_KEY = 'daxian_2026_live_save_v3';

export function loadSavedBroadcast(): PersistedLiveSave | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedLiveSave;
    if (parsed?.version !== 3 || !parsed.stats || !parsed.tan) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearSavedBroadcast(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
    localStorage.removeItem('daxian_2026_live_save_v2');
  } catch {}
}

export function createInitialJourneyState(): JourneyState {
  return {
    active: false,
    route: ['la', 'london', 'alps'],
    stepIndex: 0,
    interactedStops: [],
    postcards: [],
    completed: false,
  };
}

export interface SimCallbacks {
  onChat: (msg: ChatMessage) => void;
  onJoinNotice: (text: string) => void;
  onGift: (banner: GiftBanner) => void;
  onStatsChange: (stats: BroadcastStats) => void;
  onTanStateChange: (tan: TanState) => void;
  onWindowChange: (scene: WindowScene, instant?: boolean) => void;
  onFinaleCakeChange: (active: boolean) => void;
  onHighlightProp: (prop: PropId | null) => void;
  onDaxianReact: (mood: DaxianMood, caption?: string, duration?: number) => void;
  onLikesBurst: (count: number) => void;
  onCallerQueueChange: (queue: CallerRequest[], latestToast: CallerRequest | null) => void;
  onActiveCallerChange: (caller: ActiveCallerState | null) => void;
  onCallerReveal: (caller: ActiveCallerState, result: CallerRevealResult) => void;
  onCueCard: (card: CueCard | null) => void;
  onRequestPiggyGame: (restored?: ActivePiggyState | null) => void;
  onRequestTalismanDraw: (purpose?: 'normal' | 'seal_tan') => void;
  onStartJourney: (journey: JourneyState, tan: TanState) => void;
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
  private activePiggy: ActivePiggyState | null = null;
  public journey: JourneyState = createInitialJourneyState();
  private windowScene: WindowScene = 'rain';
  private signMode: SignMode = 0;
  private finaleCakeActive = false;
  private lastPlayerActivity = Date.now();
  private lastInputSig = '';
  private lastInputAt = 0;
  private msgSeq = 0;
  private recentChats: ChatMessage[] = [];
  private recentAmbientTexts: string[] = [];

  private tanBlindQueued = false;
  private tanPiggyQueued = false;
  private tanFinaleQueued = false;
  private talismanDoubtFired = false;
  private feeDisputeFired = false;
  private snowPromptFired = false;

  public stats: BroadcastStats = {
    startedAt: 0,
    phase: 'prelive',
    heat: 16,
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
    weatherPrediction: null,
    ruleEnforced: false,
    titles: [],
    latestTalismanUrl: null,
    chosenWishCity: null,
    finaleChapter: {
      unlocked: false,
      selfDivinationDone: false,
      journeyCompleted: false,
      signedOff: false,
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
        bumpHeat: (dh, dv = 0, dl = 0) => this.bumpHeatAndAudience(dh * 0.55, dv * 0.7, dl),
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
      this.finaleCakeActive = !!restored.finaleCakeActive;
      this.completedCallers = new Set(restored.completedCallers || []);

      if (restored.regularPoolIds?.length) {
        const ordered: CallerRequest[] = [];
        for (const rid of restored.regularPoolIds) {
          const found = REGULAR_CALLERS.find((c) => c.id === rid);
          if (found) ordered.push(found);
        }
        for (const c of REGULAR_CALLERS) {
          if (!ordered.some((o) => o.id === c.id)) ordered.push(c);
        }
        this.regularPool = ordered;
      }

      this.waitingQueue = structuredClone(restored.waitingQueue || []);
      this.activeCaller = restored.activeCaller ? structuredClone(restored.activeCaller) : null;
      this.activePiggy = restored.activePiggy ? structuredClone(restored.activePiggy) : null;
      this.journey = restored.journey
        ? structuredClone(restored.journey)
        : createInitialJourneyState();

      this.tan.destroy();
      this.tan = this.buildTanEngine(restored.tan);

      this.tanBlindQueued = restored.flags?.tanBlindQueued ?? this.completedCallers.has('tan_blind_test');
      this.tanPiggyQueued = restored.flags?.tanPiggyQueued ?? this.completedCallers.has('tan_piggy_duel');
      this.tanFinaleQueued = restored.flags?.tanFinaleQueued ?? this.stats.finaleChapter.unlocked;
      this.talismanDoubtFired = !!restored.flags?.talismanDoubtFired;
      this.feeDisputeFired = !!restored.flags?.feeDisputeFired;
      this.snowPromptFired = !!restored.flags?.snowPromptFired;

      // Instant visual restore — zero rain flash!
      this.cb.onWindowChange(this.windowScene, true);
      this.cb.onSignModeChange(this.signMode);
      this.cb.onFinaleCakeChange(this.finaleCakeActive);
      this.cb.onStatsChange({ ...this.stats });
      this.cb.onTanStateChange(structuredClone(this.tan.state));
      this.cb.onSound('live');

      // Replay saved recent chat history so context is immediately visible!
      this.recentChats = [];
      for (const oldMsg of (restored.recentChats || []).slice(-16)) {
        this.recentChats.push(oldMsg);
        this.cb.onChat(oldMsg);
      }

      this.cb.onCallerQueueChange(
        [...this.waitingQueue],
        !this.activeCaller && this.waitingQueue.length > 0 ? this.waitingQueue[0] : null
      );

      if (this.activeCaller) {
        this.cb.onActiveCallerChange({ ...this.activeCaller });
      }
      if (this.activePiggy?.active) {
        this.cb.onRequestPiggyGame(this.activePiggy);
      }
      if (this.journey.active && !this.journey.completed) {
        this.cb.onStartJourney(structuredClone(this.journey), structuredClone(this.tan.state));
      } else if (this.stats.phase === 'act9_signoff' && !this.stats.finaleChapter.signedOff) {
        this.showSignOffCue();
      }

      this.tan.say(
        `信号秒级接回来了！${this.tan.callDaxian()}，刚才的连麦线索、候麦队列、行规和黑历史全都原样留着，继续嗨！`
      );
      this.cb.onDaxianReact('celebrate', '笑死了大仙信号满血回归！刚才那场接着播！', 3.2);
      this.updateHighlightedProp();

      if (!this.activeCaller && this.waitingQueue.length === 0 && !this.journey.active) {
        this.schedule(4200, () => this.enqueueNextSmartCaller());
      }
    } else {
      clearSavedBroadcast();
      this.stats.startedAt = Date.now();
      this.stats.phase = 'act1_opening';
      this.cb.onSound('live');
      this.cb.onWindowChange('rain', true);
      this.cb.onFinaleCakeChange(false);
      this.cb.onStatsChange({ ...this.stats });
      this.cb.onTanStateChange(structuredClone(this.tan.state));

      // Act 1 Opening Beat
      this.tan.say(
        '大仙开播啦！机位灯效全调好了——顺便帮您把上次“六选五精准避开小红猪”的录像先锁柜子里了，今晚好好发挥啊😏'
      );
      this.cb.onDaxianReact('celebrate', '各位有缘人圣诞快乐！谭道友少揭老底，今晚笑死了大仙认真营业！', 3.8);
      this.cb.onSound('speak');
      this.cb.onLikesBurst(8);
      this.cb.onHighlightProp('shaker');

      this.schedule(1800, () => {
        this.emitRandomJoin();
        this.pushViewerChat(0, '前排打卡！圣诞夜来看疯狂兔子大仙和榜一相爱相杀哈哈哈哈');
      });
      this.schedule(4200, () => {
        this.pushViewerChat(10, '窗外怎么还在下雨啊🌧️ 大仙先摇支签热热身，再看看今晚风水呗！');
        this.cb.onLikesBurst(4);
      });
      this.schedule(8500, () => {
        if (!this.activeCaller && this.waitingQueue.length === 0) {
          this.enqueueNextSmartCaller();
        }
      });
    }

    this.tan.startWatchers();

    // Heartbeat intervals
    const chatInterval = window.setInterval(() => {
      if (!this.running || this.journey.active) return;
      this.autonomousChatTick();
    }, 4000);

    const pulseInterval = window.setInterval(() => {
      if (!this.running || this.journey.active) return;
      this.autonomousMetricsTick();
    }, 2600);

    const directorInterval = window.setInterval(() => {
      if (!this.running || this.journey.active) return;
      this.directorBeatTick();
    }, 15000);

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

  public setActivePiggyState(state: ActivePiggyState | null): void {
    this.activePiggy = state ? structuredClone(state) : null;
    this.saveSnapshot();
  }

  public setJourneyState(state: JourneyState): void {
    this.journey = structuredClone(state);
    this.saveSnapshot();
  }

  public saveSnapshot(): void {
    if (!this.running) return;
    try {
      const payload: PersistedLiveSave = {
        version: 3,
        savedAt: Date.now(),
        windowScene: this.windowScene,
        signMode: this.signMode,
        finaleCakeActive: this.finaleCakeActive,
        completedCallers: Array.from(this.completedCallers),
        regularPoolIds: this.regularPool.map((c) => c.id),
        waitingQueue: structuredClone(this.waitingQueue),
        activeCaller: this.activeCaller ? structuredClone(this.activeCaller) : null,
        activePiggy: this.activePiggy ? structuredClone(this.activePiggy) : null,
        journey: structuredClone(this.journey),
        stats: structuredClone(this.stats),
        tan: structuredClone(this.tan.state),
        recentChats: this.recentChats.slice(-18),
        flags: {
          tanBlindQueued: this.tanBlindQueued,
          tanPiggyQueued: this.tanPiggyQueued,
          tanFinaleQueued: this.tanFinaleQueued,
          talismanDoubtFired: this.talismanDoubtFired,
          feeDisputeFired: this.feeDisputeFired,
          snowPromptFired: this.snowPromptFired,
        },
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

  /** Balanced causal heat & audience curve (reserves 88.8w strictly for Act 8/9 climax!) */
  private bumpHeatAndAudience(heatDelta: number, viewerDelta = 0, likeDelta = 0): void {
    const preFinaleCap =
      this.stats.phase === 'act8_journey' ||
      this.stats.phase === 'act9_signoff' ||
      this.stats.phase === 'endless'
        ? 100
        : 92;
    this.stats.heat = Math.max(12, Math.min(preFinaleCap, this.stats.heat + heatDelta));

    const heatMult = 0.65 + this.stats.heat / 65;
    const actualViewerDelta = Math.round(viewerDelta * heatMult);
    const maxPreFinaleViewers = 260000;
    const nextViewers = Math.max(220, this.stats.viewers + actualViewerDelta);
    this.stats.viewers =
      preFinaleCap < 100 ? Math.min(maxPreFinaleViewers, nextViewers) : nextViewers;
    if (this.stats.viewers > this.stats.peakViewers) {
      this.stats.peakViewers = this.stats.viewers;
    }
    if (likeDelta > 0) {
      this.stats.likes += likeDelta;
      this.cb.onLikesBurst(Math.min(8, Math.max(1, Math.ceil(likeDelta / 35))));
    }
    this.cb.onStatsChange({ ...this.stats });
  }

  private pushChat(partial: Omit<ChatMessage, 'id' | 'timestamp'>): void {
    const msg: ChatMessage = {
      id: `m-${++this.msgSeq}`,
      timestamp: Date.now(),
      ...partial,
    };
    this.recentChats.push(msg);
    if (this.recentChats.length > 24) this.recentChats.shift();
    this.cb.onChat(msg);
  }

  public pushExternalChat(sender: string, text: string, isTan = false): void {
    this.pushChat({
      sender,
      badge: isTan ? this.tan.getBadge().label : '外景',
      badgeType: isTan ? this.tan.getBadge().type : 'callback',
      isTan,
      text,
    });
  }

  private pushViewerChat(viewerIdx: number, text: string): void {
    const v = VIEWERS[viewerIdx % VIEWERS.length];
    let finalText = text;
    if (
      this.tan.state.customRules.some((r) => /夸大仙|大仙英明/.test(r)) &&
      Math.random() < 0.3 &&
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
    viewerBoost = 240
  ): void {
    if (giftType === 'rocket') {
      this.stats.rocketsReceived++;
      this.cb.onSound('rocket');
      this.bumpHeatAndAudience(9, viewerBoost * 2.4, 420);
    } else if (giftType === 'ingot') {
      this.cb.onSound('coin');
      this.bumpHeatAndAudience(3.5, viewerBoost, 120);
    } else {
      this.cb.onSound('magic');
      this.bumpHeatAndAudience(5.5, viewerBoost * 1.5, 200);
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
    const idleSec = (Date.now() - this.lastPlayerActivity) / 1000;
    const isClimax =
      this.stats.phase === 'endless' ||
      this.stats.phase === 'act9_signoff' ||
      this.stats.finaleChapter.journeyCompleted;

    // Act-scaled organic baseline so viewers climb meaningfully from 617 -> 20w -> 88.8w!
    const actBonus = Math.min(5, this.stats.callersHandled) * 9500;
    const targetBaseline = isClimax
      ? 888000
      : Math.round(620 + Math.pow(this.stats.heat, 1.95) * 14 + actBonus);
    const pull = Math.round((targetBaseline - this.stats.viewers) * 0.06);
    const jitter = Math.round((Math.random() - 0.45) * Math.max(30, this.stats.viewers * 0.012));
    this.stats.viewers = Math.max(220, this.stats.viewers + pull + jitter);
    if (this.stats.viewers > this.stats.peakViewers) {
      this.stats.peakViewers = this.stats.viewers;
    }

    // Gentle heat decay if quiet
    const decay = idleSec > 18 ? 0.9 : 0.4;
    this.stats.heat = Math.max(14, this.stats.heat - decay);

    if (Math.random() < 0.52) {
      this.stats.likes += Math.floor(5 + (this.stats.heat / 100) * 32);
      this.cb.onLikesBurst(this.stats.heat > 65 ? 2 : 1);
    }
    this.cb.onStatsChange({ ...this.stats });

    if (Math.random() < 0.28) {
      this.emitRandomJoin();
    }
  }

  private pickNonRepeatingAmbient(pool: string[]): string {
    const fresh = pool.filter((line) => !this.recentAmbientTexts.includes(line));
    const chosenPool = fresh.length > 0 ? fresh : pool;
    const picked = chosenPool[Math.floor(Math.random() * chosenPool.length)];
    this.recentAmbientTexts.push(picked);
    if (this.recentAmbientTexts.length > 18) this.recentAmbientTexts.shift();
    return picked;
  }

  private autonomousChatTick(): void {
    // During active callers, keep ambient chat quiet so clues stay readable!
    if (this.activeCaller) {
      if (Math.random() < 0.72) return;
      const line = this.pickNonRepeatingAmbient(AMBIENT_LINES_CALLER_REACTION);
      this.pushViewerChat(Math.floor(Math.random() * VIEWERS.length), line);
      return;
    }

    const roll = Math.random();
    // 1. Context-aware banter chain filtered strictly by current weather!
    if (roll < 0.22) {
      const currentWeather = this.windowScene === 'rain' ? 'rain' : 'snow';
      const validChains = BANTER_CHAINS.filter(
        (c) => !c.weather || c.weather === 'any' || c.weather === currentWeather
      );
      if (validChains.length > 0) {
        const chain = validChains[this.banterIdx % validChains.length];
        this.banterIdx++;
        chain.lines.forEach((step, idx) => {
          this.schedule(idx * 2300, () => {
            if (!this.activeCaller && !this.journey.active) {
              // Double-check weather hasn't shifted before firing delayed rain lines
              if (chain.weather === 'rain' && this.windowScene !== 'rain') return;
              this.pushViewerChat(step.who, step.text);
            }
          });
        });
        return;
      }
    }

    // 2. Occasional viewer gift aligned to wooden sign stance
    if (roll < 0.3) {
      const v = VIEWERS[Math.floor(Math.random() * VIEWERS.length)];
      if (this.signMode === 1) {
        this.sendVirtualGift(v.name, 'koi', '清高转运锦鲤', '大仙不收俗钱，那我送条清高锦鲤！', 180);
      } else if (this.signMode === 2) {
        this.sendVirtualGift(v.name, 'ingot', '干饭加鸡腿元宝', '大仙也要吃饭，今天加个大鸡腿！', 220);
      } else {
        this.sendVirtualGift(v.name, 'piggy_balloon', '小红猪热气球', '祝大仙今晚百猜百中！', 200);
      }
      return;
    }

    // 3. Context-aware ambient line (Tan muted/sealed > Finale > Snow > Rain)
    let pool: string[];
    if (this.tan.isMuted() && Math.random() < 0.45) {
      pool = AMBIENT_LINES_TAN_MUTED;
    } else if (this.tan.isSealed() && Math.random() < 0.45) {
      pool = AMBIENT_LINES_TAN_SEALED;
    } else if (
      this.windowScene === 'alps_finale' ||
      this.stats.phase === 'act9_signoff' ||
      this.stats.phase === 'endless'
    ) {
      pool = AMBIENT_LINES_FINALE;
    } else if (this.windowScene === 'rain') {
      pool = AMBIENT_LINES_RAIN;
    } else {
      pool = AMBIENT_LINES_SNOW;
    }

    const text = this.pickNonRepeatingAmbient(pool);
    this.pushViewerChat(Math.floor(Math.random() * VIEWERS.length), text);
  }

  /**
   * 9-Act Organic Linear + Locally Free Broadcast Director!
   */
  private evaluatePhaseProgression(): void {
    const handled = this.stats.callersHandled;
    const tanMem = this.tan.state.memory;
    const didPiggy = tanMem.piggyHistory.length > 0 || this.completedCallers.has('tan_piggy_duel');
    const didRuleOrTan =
      this.tan.state.violations >= 1 ||
      this.tan.state.customRules.length > 0 ||
      this.completedCallers.has('tan_blind_test');

    let nextPhase: BroadcastPhase = this.stats.phase;

    if (this.stats.finaleChapter.signedOff) {
      nextPhase = 'endless';
    } else if (this.stats.finaleChapter.journeyCompleted) {
      nextPhase = 'act9_signoff';
    } else if (this.journey.active) {
      nextPhase = 'act8_journey';
    } else if (
      handled >= 4 &&
      (didPiggy || didRuleOrTan) &&
      (this.stats.rainStopped || this.stats.talismansDrawn > 0 || handled >= 5)
    ) {
      nextPhase = 'act7_finale_ready';
      if (!this.stats.finaleChapter.unlocked) {
        this.stats.finaleChapter.unlocked = true;
        this.cb.onFinaleReady();
      }
    } else if (handled >= 3 && !this.stats.rainStopped && (didPiggy || didRuleOrTan)) {
      nextPhase = 'act6_snow_miracle';
    } else if (handled >= 3 || (didPiggy && this.tan.state.violations >= 1)) {
      nextPhase = 'act5_rule_storm';
    } else if (handled >= 2) {
      nextPhase = 'act4_piggy_chaos';
    } else if (handled >= 1) {
      nextPhase = 'act3_challenge';
    } else if (this.waitingQueue.length > 0 || this.activeCaller) {
      nextPhase = 'act2_first_call';
    } else {
      nextPhase = 'act1_opening';
    }

    this.stats.phase = nextPhase;
    this.cb.onStatsChange({ ...this.stats });
    this.updateHighlightedProp();
  }

  private updateHighlightedProp(): void {
    if (this.activeCaller || this.journey.active) {
      this.cb.onHighlightProp(null);
      return;
    }
    const p = this.stats.phase;
    if (p === 'act6_snow_miracle' && !this.stats.rainStopped) {
      this.cb.onHighlightProp('crystal');
    } else if (p === 'act4_piggy_chaos' && this.tan.state.memory.piggyHistory.length === 0) {
      this.cb.onHighlightProp('piggy');
    } else if (p === 'act5_rule_storm' && this.stats.talismansDrawn === 0) {
      this.cb.onHighlightProp('brush');
    } else if (p === 'act1_opening' && this.stats.sticksShaken === 0) {
      this.cb.onHighlightProp('shaker');
    } else {
      this.cb.onHighlightProp(null);
    }
  }

  private directorBeatTick(): void {
    this.evaluatePhaseProgression();

    // Act 6 Snow Miracle organic prompt (if player hasn't stopped rain yet!)
    if (
      this.stats.phase === 'act6_snow_miracle' &&
      !this.stats.rainStopped &&
      !this.snowPromptFired &&
      !this.activeCaller &&
      !this.tan.isMuted()
    ) {
      this.snowPromptFired = true;
      this.pushViewerChat(10, '大仙！外面雨下了一整晚啦🌧️ 您先预测一下今晚雨停不停，再揉揉水晶球露一手呼风唤雨呗！');
      this.cb.onCueCard({
        id: 'cue-act6-snow',
        from: '谭道友递来纸条',
        text: '大仙！公屏全在等您预测天气、揉【水晶球】喊停雨转初雪！来一波高光名场面？',
        actionLabel: '揉水晶球喊停雨转雪',
        onAction: () => this.handleCrystalCharged(),
      });
    }

    // Trigger Tan Daoyou mischief organically during Acts 3–6!
    if (
      !this.activeCaller &&
      !this.tan.isMuted() &&
      !this.tan.state.activeViolation &&
      (this.stats.phase === 'act4_piggy_chaos' ||
        this.stats.phase === 'act5_rule_storm' ||
        this.stats.phase === 'act6_snow_miracle' ||
        (this.stats.phase === 'act3_challenge' && Math.random() < 0.4)) &&
      Math.random() < 0.52
    ) {
      this.tan.triggerMischief();
    }

    // Keep queue lively without flooding
    if (!this.activeCaller && this.waitingQueue.length < 2) {
      this.enqueueNextSmartCaller();
    }

    // Gentle idle nudge if silent for 28s
    if (Date.now() - this.lastPlayerActivity > 28000 && !this.activeCaller) {
      this.sendIdleNudge();
      this.lastPlayerActivity = Date.now() - 8000;
    }
  }

  private sendIdleNudge(): void {
    if (this.tan.isMuted()) return;
    if (this.waitingQueue.length > 0) {
      const next = this.waitingQueue[0];
      this.cb.onCueCard({
        id: 'nudge-mic',
        from: '谭道友递来纸条',
        text: `${this.tan.callDaxian()}，【${next.name}】在候麦席举手半天了，要不要接麦整点活？`,
        actionLabel: `接麦 ${next.name}`,
        onAction: () => this.acceptCaller(next.id),
      });
    } else if (!this.stats.rainStopped) {
      this.cb.onCueCard({
        id: 'nudge-rain',
        from: '谭道友递来纸条',
        text: '窗外雨还在下呢！发话预测一下或揉揉【水晶球】喊停雨转雪？',
        actionLabel: '揉水晶球看风水',
        onAction: () => this.handleCrystalCharged(),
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
    // 1. Act 7 Finale unlocked: add gently to queue & announce without deleting regular callers!
    if (
      this.stats.phase === 'act7_finale_ready' &&
      !this.tanFinaleQueued &&
      !this.waitingQueue.some((c) => c.id === 'tandaoyou')
    ) {
      this.tanFinaleQueued = true;
      this.waitingQueue.unshift(TAN_FINALE_REQUEST);
      this.cb.onSound('mic');
      this.cb.onCallerQueueChange([...this.waitingQueue], TAN_FINALE_REQUEST);
      this.tan.say(
        `报告${this.tan.callDaxian()}！今晚名场面够剪十集精华了！我申请压轴上麦，带您自算一卦、真飞去圣诞特别旅程！您想先接完其他观众再唤我也完全行！`
      );
      this.saveSnapshot();
      return;
    }

    // 2. Act 4: Tan Piggy Duel & Blind Test (signature comedy acts!)
    if (
      (this.stats.phase === 'act4_piggy_chaos' || this.stats.phase === 'act5_rule_storm') &&
      !this.tanPiggyQueued &&
      this.tan.state.memory.piggyHistory.length === 0 &&
      !this.waitingQueue.some((c) => c.id === 'tan_piggy_duel')
    ) {
      this.tanPiggyQueued = true;
      this.waitingQueue.unshift(TAN_PIGGY_REQUEST);
      this.cb.onSound('mic');
      this.cb.onCallerQueueChange([...this.waitingQueue], TAN_PIGGY_REQUEST);
      this.tan.say(
        `重头戏来啦！六个红金礼盒我亲手封好位置了，${this.tan.callDaxian()}敢不敢接麦挑战《每日猜猪》找小红猪？`
      );
      this.saveSnapshot();
      return;
    }

    if (
      (this.stats.phase === 'act4_piggy_chaos' ||
        this.stats.phase === 'act5_rule_storm' ||
        this.stats.phase === 'act6_snow_miracle') &&
      !this.tanBlindQueued &&
      !this.waitingQueue.some((c) => c.id === 'tan_blind_test')
    ) {
      this.tanBlindQueued = true;
      this.waitingQueue.push(TAN_BLIND_REQUEST);
      this.cb.onSound('mic');
      this.cb.onCallerQueueChange([...this.waitingQueue], TAN_BLIND_REQUEST);
      this.tan.say(
        `光给路人算不算真本事！本首席法力测试员申请上麦——${this.tan.callDaxian()}敢不敢盲猜我现在啥姿势、朝哪、手里干嘛？`
      );
      this.saveSnapshot();
      return;
    }

    // 3. Diverse regular callers (Act 2: fish, Act 3: skeptic/bicker, Act 5+: worker/traveler/veteran)
    const next = this.regularPool.find(
      (c) =>
        !this.completedCallers.has(c.id) &&
        !this.waitingQueue.some((w) => w.id === c.id) &&
        (c.id !== 'veteran' || this.stats.callersHandled >= 3)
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
      this.evaluatePhaseProgression();
      this.saveSnapshot();
      return;
    }

    // 4. Endless replay with freshly locked secrets
    if (this.waitingQueue.length === 0) {
      const pool = [...REGULAR_CALLERS, TAN_BLIND_REQUEST, TAN_PIGGY_REQUEST].filter(
        (c) => c.id !== this.activeCaller?.id
      );
      const pick = pool[Math.floor(Math.random() * pool.length)];
      const replayReq: CallerRequest = { ...pick, teaser: `【加场新题】${pick.teaser}` };
      this.waitingQueue.push(replayReq);
      this.cb.onSound('mic');
      this.cb.onCallerQueueChange([...this.waitingQueue], replayReq);
      this.saveSnapshot();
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
        this.tan.say('诶？？连我谭道友的麦都先晾着？行，我先在公屏候着，随时点【候麦】唤我！😂');
      });
    } else {
      const idx = this.regularPool.findIndex((c) => c.id === id);
      if (idx >= 0) {
        const [item] = this.regularPool.splice(idx, 1);
        this.regularPool.push(item);
      }
    }
    this.saveSnapshot();
  }

  public acceptCaller(id: CallerId): void {
    this.lastPlayerActivity = Date.now();
    const allKnown = [
      ...this.waitingQueue,
      ...REGULAR_CALLERS,
      TAN_BLIND_REQUEST,
      TAN_PIGGY_REQUEST,
      TAN_FINALE_REQUEST,
    ];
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
        sealedSecretLabel: '🔒 姿势/朝向/穿着已锁',
        secretRevealed: false,
        speakingUntil: Date.now() + 3400,
        lastLine:
          '大仙晚上好！我开着防偷看磨砂镜头呢！您可以自由问我环境光线、冷暖、家具动静，也可以随时分项猜或改口——猜我的【姿势】【朝向】和【衣服颜色】！',
        turns: 0,
        probesUsed: 0,
        resolved: false,
        workingGuess: {},
        eliminated: [],
        discoveredClues: [],
        askedTopics: [],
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
        talismanSlappedUrl: this.tan.isSealed()
          ? this.tan.state.sealedTalismanUrl || undefined
          : undefined,
        speakingUntil: Date.now() + 3600,
        lastLine: `${this.tan.callDaxian()}！我特意拉了磨砂镜来摸底考！我现在【什么姿势】、【面朝东南西北哪边】、【手里正在干嘛】已全部锁死！随便套话、改口，或者直接拍板揭晓！`,
        turns: 0,
        probesUsed: 0,
        resolved: false,
        workingGuess: {},
        eliminated: [],
        discoveredClues: [],
        askedTopics: [],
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
        talismanSlappedUrl: this.tan.isSealed()
          ? this.tan.state.sealedTalismanUrl || undefined
          : undefined,
        speakingUntil: Date.now() + 3500,
        lastLine: `${this.tan.callDaxian()}！今晚《每日猜猪》我亲自坐庄！六个红金盲盒已全部锁死——看您是一发入魂揪出小红猪，还是复刻六选五反向明灯！😂`,
        turns: 0,
        probesUsed: 0,
        resolved: false,
        workingGuess: {},
        eliminated: [],
        discoveredClues: [],
        askedTopics: [],
      };
    } else if (id === 'skeptic') {
      const secret = rollSkepticSecret();
      state = {
        id,
        name: req.name,
        tag: '限3问 · 暗盒踢馆',
        mood: 'smug',
        blurred: false,
        sealedSecretLabel: '🔒 暗盒真相已封存',
        secretRevealed: false,
        speakingUntil: Date.now() + 3500,
        lastLine:
          '哼，我是理科生！我手里这只不锈钢暗盒藏着一样东西（不一定能吃喝哦）。严格只给大仙 3 次追问机会（可问声音、气味、温度、重量、能不能吃），猜中立刻刷超级火箭！',
        turns: 0,
        probesUsed: 0,
        maxProbeTurns: 3,
        resolved: false,
        workingGuess: {},
        eliminated: [],
        discoveredClues: [],
        askedTopics: [],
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
          '大仙给我做主！！我留着过圣诞的最后一颗大橘子神秘失踪了！室友【物理课代表路过】就在公屏狡辩！您可以先盘问橘子放哪、时间线、窗户、垃圾桶和气味，再拍板断案——到底是室友、我自己梦游，还是窗台野猫？',
        turns: 0,
        probesUsed: 0,
        resolved: false,
        workingGuess: {},
        eliminated: [],
        discoveredClues: [],
        askedTopics: [],
        bickerSecret: secret,
      };
      this.schedule(1600, () => {
        if (this.activeCaller?.id === 'bicker') {
          this.pushViewerChat(15, secret.roommateDefense);
          this.recordClue(this.activeCaller, '室友辩解', secret.roommateDefense);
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
        lastLine: `大仙救命！公司圣诞抽奖马上开奖！${feeComment} 您给断一下，我今晚是拿特等奖带薪休假，还是喜提老板大饼？`,
        turns: 0,
        probesUsed: 0,
        resolved: false,
        workingGuess: {},
        eliminated: [],
        discoveredClues: [],
        askedTopics: [],
        workerSecret: secret,
      };
      this.schedule(1200, () => {
        this.sendVirtualGift(req.name, 'ingot', '诚意俗钱元宝', '大仙笑纳！求保佑中特等奖！', 280);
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
          '大仙晚上好！我攒了一趟难得的假期，纠结飞【洛杉矶】吹落日晚风、去【伦敦】逛雪夜书店、还是去【瑞士阿尔卑斯山】看雪山星空……或者大仙觉得我该去哪？没有标准答案，全听您直觉！',
        turns: 0,
        probesUsed: 0,
        resolved: false,
        workingGuess: {},
        eliminated: [],
        discoveredClues: [],
        askedTopics: [],
      };
    } else if (id === 'veteran') {
      const highlight =
        this.tan.state.muteCount > 0
          ? '刚才看您把榜一谭道友当众禁言我都笑喷了'
          : this.stats.talismansDrawn > 0
          ? '您刚才亲笔写的那张符字迹帅得我直接存图了'
          : this.stats.rainStopped
          ? '刚才您隔空把窗外雨喊停转雪简直封神'
          : '蹲了一晚上您的直播间实在太上头了';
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
        probesUsed: 0,
        resolved: false,
        workingGuess: {},
        eliminated: [],
        discoveredClues: [],
        askedTopics: [],
      };
    } else {
      // Act 7: Tan Daoyou Finale Recap & Self-Divination -> leads directly to Act 8 Journey!
      const recapLine = this.tan.buildSessionRecapLine();
      state = {
        id: 'tandaoyou',
        name: '谭道友',
        tag: '圣诞压轴 · 复盘与自算远行',
        mood: 'happy',
        blurred: false,
        secretRevealed: false,
        talismanSlappedUrl: this.tan.isSealed()
          ? this.tan.state.sealedTalismanUrl || undefined
          : undefined,
        speakingUntil: Date.now() + 4200,
        lastLine: recapLine,
        turns: 0,
        probesUsed: 0,
        resolved: false,
        workingGuess: {},
        eliminated: [],
        discoveredClues: [],
        askedTopics: [],
        finaleStep: 'recap',
      };
    }

    this.activeCaller = state;
    this.cb.onHighlightProp(null);
    this.cb.onActiveCallerChange({ ...state });
    const badge = this.isTanCallerId(id)
      ? this.tan.getBadge()
      : { label: '连麦中', type: 'caller' as const };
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
        ? '行规背熟了就好！压轴这一卦，听听你想带我去哪浪！'
        : `连麦接通！${state.name}，把心放平，让笑死了大仙先瞧瞧气场！`,
      3.4
    );
    this.cb.onSound('speak');
    this.saveSnapshot();

    if (id === 'tan_piggy_duel') {
      this.schedule(1300, () => {
        if (this.activeCaller?.id === 'tan_piggy_duel' && !this.activePiggy?.active) {
          this.cb.onRequestPiggyGame(null);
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
      this.cb.onDaxianReact('idle', '下麦啦！公屏的朋友继续刷起来，有事随时举手！', 2.4);
    }

    // Causal delayed callbacks ONLY for callers actually played!
    if (ended.id === 'traveler') {
      const dest = ended.chosenDestination || '瑞士 · 阿尔卑斯山';
      this.schedule(28000, () => {
        if (this.journey.active) return;
        this.pushChat({
          sender: '想逃去过冬',
          badge: '返场回访',
          badgeType: 'callback',
          text: `【明信片返场】大仙！！我听您的话把去【${dest}】的行程敲定啦！抬头刚好看见好圆的月亮🌙，谢谢大仙吉言！`,
        });
        this.sendVirtualGift('想逃去过冬', 'snowglobe', '星月雪景球', `从${dest}提前寄来的好运！`, 480);
        this.cb.onDaxianReact('celebrate', `漂亮！去${dest}记得给本仙带口新鲜晚风回来！`, 3.2);
      });
    } else if (ended.id === 'worker' && ended.workerSecret) {
      const sec = ended.workerSecret;
      this.schedule(25000, () => {
        if (this.journey.active) return;
        const predictedGood =
          sec.playerPrediction && /中|特等|大奖|稳|休假|发财|必中/.test(sec.playerPrediction);
        const actuallyGood = sec.tier === 'jackpot' || sec.tier === 'mid';
        const hit = (actuallyGood && !!predictedGood) || (!actuallyGood && !predictedGood);
        this.tan.recordPredictionResult(hit, '圣诞抽奖延时开奖');

        let reaction = '';
        if (actuallyGood && predictedGood) {
          reaction = `【开奖返场】大仙神了！！刚开奖我真中了【${sec.prize}】！！您嘴开过光吧！！`;
          this.sendVirtualGift('钱包在哭', 'rocket', '超级火箭', '大仙名不虚传！这哪是俗钱这是功德！', 720);
          this.addTitle('名不虚传');
        } else if (!actuallyGood && !predictedGood) {
          reaction = `【开奖返场】大仙神预言……我真抽到了【${sec.prize}】😂 还好提前有心理准备！`;
          this.sendVirtualGift('钱包在哭', 'koi', '转运锦鲤', '虽然奖离谱，但大仙算得太准了！', 380);
        } else {
          reaction = `【开奖返场】哈哈哈哈大仙翻车啦！刚刚开奖结果是【${sec.prize}】！按牌子不准不要钱，但我自愿打赏节目效果元宝！`;
          this.sendVirtualGift('钱包在哭', 'ingot', '节目效果元宝', '大仙也要吃饭哈哈哈哈！', 340);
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
        if (this.journey.active) return;
        this.pushChat({
          sender: '锦鲤转发专业户',
          badge: '返场回访',
          badgeType: 'callback',
          text: `【起名返场】大仙！我把【${catName}】写进备忘录啦，刚给朋友看全笑晕了，明年领猫回家第一个给您报喜！🐱`,
        });
        this.sendVirtualGift('锦鲤转发专业户', 'koi', '猫神护体锦鲤', `提前代【${catName}】给大仙请安！`, 420);
      });
    }

    this.schedule(4800, () => {
      if (!this.activeCaller && !this.journey.active) this.enqueueNextSmartCaller();
    });
  }

  private recordClue(c: ActiveCallerState, tag: string, text: string): void {
    if (!c.discoveredClues.some((x) => x.tag === tag && x.text === text)) {
      c.discoveredClues.push({ id: `clue-${Date.now()}-${Math.random()}`, tag, text });
    }
    if (!c.askedTopics.includes(tag)) {
      c.askedTopics.push(tag);
    }
  }

  // --- Direct World & Prop Interactions ---

  public handleDaxianPoke(part: 'daxian_ear' | 'daxian_glasses' | 'daxian_hat' | 'daxian_face'): void {
    this.lastPlayerActivity = Date.now();
    if (part === 'daxian_glasses') {
      this.cb.onSound('glint');
      this.cb.onDaxianReact('smug', '推一下眼镜——天机正在加载，勿扰！', 2.4);
      this.pushViewerChat(16, '来了来了！经典推眼镜反光装高人动作！！✨');
      this.bumpHeatAndAudience(2, 60, 22);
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
      this.bumpHeatAndAudience(1.5, 40, 28);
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
    this.bumpHeatAndAudience(4, 160, 75);

    if (this.activeCaller && !this.activeCaller.resolved) {
      this.schedule(1200, () => {
        if (!this.activeCaller) return;
        const c = this.activeCaller;
        if (c.id === 'tan_blind_test') {
          this.callerSpeak(`摇出【${stick.title}】？哈哈竹签可不会告诉你我手里正干嘛，继续猜吧！`, 'smug');
        } else if (c.id === 'fish') {
          this.callerSpeak(`哇摇出了【${stick.title}】！那大仙感觉来了没，先猜哪一项呀？`, 'curious');
        } else if (c.id === 'skeptic') {
          this.callerSpeak(`摇签筒没用大仙，直接问我声音气味温度重量或者报答案吧😏`, 'smug');
        } else if (c.id === 'bicker') {
          this.callerSpeak(`【${stick.title}】？！大仙这签是在暗示偷橘子的另有其人还是就是我室友啊！`, 'curious');
        } else if (c.id === 'traveler') {
          this.callerSpeak(`【${stick.title}】听着好治愈！那大仙帮我拍板去哪座城吧？`, 'happy');
        } else if (c.id === 'worker') {
          this.callerSpeak(`【${stick.rank}】！！大仙这签是暗示我抽奖稳了吗？！`, 'happy');
        }
      });
    } else {
      this.schedule(1100, () => {
        this.pushViewerChat(12, `接【${stick.rank}】好运！！${stick.title}必须安排上！`);
      });
    }
    this.updateHighlightedProp();
    this.saveSnapshot();
    return stick;
  }

  public handleCrystalCharged(): void {
    this.lastPlayerActivity = Date.now();
    this.cb.onSound('crystal');
    this.cb.onCueCard(null);

    if (!this.stats.rainStopped && this.windowScene === 'rain') {
      this.triggerRainStopMagic(this.stats.weatherPrediction === 'chaos_thunder');
      return;
    }

    // Cryptic non-spoiling intuition during active callers (once per caller to keep mystery fair!)
    if (this.activeCaller && !this.activeCaller.resolved) {
      const c = this.activeCaller;
      if (c.crystalUsedOnCaller) {
        this.cb.onDaxianReact('divine', '水晶球刚刚泄过一缕天机啦，剩下的靠本仙嘴皮子套出来！', 2.8);
        return;
      }
      c.crystalUsedOnCaller = true;

      if (c.id === 'fish' && c.fishSecret) {
        const s = c.fishSecret;
        const hint = `水晶球微光闪现：周围偏「${
          s.facingCanon === 'lamp' || s.facingCanon === 'south'
            ? '暖光/南向'
            : s.facingCanon === 'front'
            ? '屏幕微光正照脸'
            : '靠窗/微凉夜风'
        }」，衣服带一抹「${
          s.colorCanon === 'red'
            ? '喜庆热烈'
            : s.colorCanon === 'green'
            ? '亮眼醒目'
            : s.colorCanon === 'blue'
            ? '深沉厚实'
            : '柔和浅淡'
        }」的气场！`;
        this.recordClue(c, '水晶球感应', hint);
        this.cb.onDaxianReact('divine', hint, 4.2);
        this.callerSpeak('咦……大仙这水晶球真有点东西啊，居然感应到我屋里光线和色调了👀', 'shocked');
      } else if (c.id === 'tan_blind_test' && c.tanBlindSecret) {
        const s = c.tanBlindSecret;
        const hint = `水晶球指南针轻颤：像是「${
          s.facingCanon === 'north' || s.facingCanon === 'south' ? '南北向' : '东西向'
        }」格局，手里似乎有「${
          s.activityCanon === 'sweet_potato' || s.activityCanon === 'milk_tea'
            ? '热乎乎能吃喝的'
            : '小动作不断、没吃的味儿'
        }」动静！`;
        this.recordClue(c, '水晶球感应', hint);
        this.cb.onDaxianReact('divine', hint, 4.2);
        this.callerSpeak('喂！水晶球还能隔空扫描我书房的吗？！不过范围还挺广，继续猜！', 'shocked');
      } else if (c.id === 'skeptic' && c.skepticSecret) {
        const hint = `水晶球共鸣（不占追问次数！）：${c.skepticSecret.clues.weight}`;
        this.recordClue(c, '水晶球分量感应', c.skepticSecret.clues.weight);
        this.cb.onDaxianReact('divine', hint, 4.0);
        this.callerSpeak('咦你居然靠水晶球白嫖到了分量感觉？行，不算你追问次数，继续猜！', 'curious');
      } else if (c.id === 'bicker' && c.bickerSecret) {
        // Non-spoiling directional hint pointing WHICH spot to investigate!
        const clue =
          c.bickerSecret.culprit === 'cat'
            ? '水晶球泛起一阵穿堂风——大仙快问问他们【窗户和阳台】有什么异常！'
            : c.bickerSecret.culprit === 'self'
            ? '水晶球照出一堆揉皱的废纸——大仙快让小王查查自己床边【垃圾桶】！'
            : '水晶球映出公屏有人说话闪躲——大仙快逼问【室友时间线和气味】！';
        this.recordClue(c, '水晶球破案方向', clue);
        this.cb.onDaxianReact('divine', clue, 4.2);
        this.callerSpeak('卧槽大仙看出重点调查方向了？！快问我，我马上去查！', 'shocked');
      } else {
        this.cb.onDaxianReact('divine', '水晶球金光大盛！感觉来了，风水极佳！', 3.0);
      }
      this.cb.onActiveCallerChange({ ...c });
      this.saveSnapshot();
      return;
    }

    const vibes = [
      '水晶球告诉我：屏幕前这位今晚一定会笑出声！',
      '感觉来了！今晚风水偏旺，宜吃好喝好发大财！',
      '水晶球里映出一轮好圆的月亮🌙，好运正在路上！',
    ];
    this.cb.onDaxianReact('divine', vibes[Math.floor(Math.random() * vibes.length)], 3.2);
    this.bumpHeatAndAudience(3, 120, 68);
  }

  public triggerRainStopMagic(reverseChaos: boolean): void {
    if (this.stats.rainStopped) return;
    this.stats.rainStopped = true;
    const pred = this.stats.weatherPrediction;
    this.cb.onCueCard(null);
    this.addTitle('唤雪宗师');
    this.tan.recordMoment('隔空看风水把圣诞夜雨喊停转雪');

    this.windowScene = 'clearing';
    this.cb.onWindowChange('clearing', false);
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
      this.cb.onWindowChange('snow', false);
      this.cb.onSound('christmas');
      this.bumpHeatAndAudience(10, 1400, 380);
      const verifyMsg =
        pred === 'heavier_rain'
          ? '哈哈哈哈大仙刚才预言雨不停，结果云散开直接下雪啦！反向预言也是神！❄️🌙'
          : '卧槽！！真停了！！云散开月亮出来了，居然还飘雪了！！大仙神了！！❄️🌙';
      this.pushViewerChat(7, verifyMsg);
      this.pushViewerChat(15, '我物理书合上了，大仙您收徒吗？？');
      this.tan.say(
        '行行行，这波圣诞初雪算您名不虚传！虽然我怀疑是我后台忘关特效……先送个初雪礼赞表敬意！'
      );
      this.sendVirtualGift('谭道友', 'snowglobe', '圣诞初雪礼赞', '喊停雨的名场面我录屏留档了！', 480);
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
      this.bumpHeatAndAudience(4, 180, 100);
      if (this.activeCaller?.id === 'worker' && this.activeCaller.workerSecret) {
        this.activeCaller.workerSecret.bribeAccepted = true;
        this.callerSpeak('哈哈哈哈我就喜欢大仙这份坦诚！吃饭重要，快帮我算今晚抽奖吧！', 'laughing');
      }
    }

    if (this.tan.state.memory.signFlips >= 2 && !this.feeDisputeFired && !this.activeCaller) {
      this.feeDisputeFired = true;
      this.schedule(1400, () => {
        this.tan.triggerMischief('fee_heckle');
      });
    }
    this.saveSnapshot();
    return this.signMode;
  }

  public handleTalismanCreated(
    dataUrl: string,
    label: string,
    purpose: 'normal' | 'seal_tan' = 'normal'
  ): void {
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
    this.bumpHeatAndAudience(6, 520, 240);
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
      this.pushViewerChat(14, '哈哈哈哈物理封嘴符！理科生直接被大仙封印在镜头里了😂');
    } else {
      this.callerSpeak('哇收到大仙亲手贴的符啦！！感觉整个人都在发光，一定留好！', 'happy');
      this.pushViewerChat(3, '羡慕哭了，直播间一对一物理贴符排面拉满！');
    }
    this.bumpHeatAndAudience(5, 240, 160);
    this.saveSnapshot();
    return true;
  }

  public handlePiggyBoxEvent(info: {
    boxIndex: number;
    hit: boolean;
    decoyName?: string;
    decoyIcon?: string;
    decoyLine?: string;
    misses: number;
    targetName: '小红猪' | '柠檬猪';
    avoidedFive: boolean;
  }): void {
    this.lastPlayerActivity = Date.now();
    const isTanHosting = this.activeCaller?.id === 'tan_piggy_duel';
    const boxNo = info.boxIndex + 1;

    if (info.avoidedFive) {
      this.cb.onSound('rocket');
      this.stats.redPiggyAvoidedFiveTimes = true;
      this.addTitle('精准避开小红猪·反向明灯');
      this.tan.recordPiggyResult('小红猪', 5, true);
      this.tan.recordPredictionResult(false, '六选五精准避开小红猪');
      this.cb.onDaxianReact(
        'shock',
        `不可能！！${boxNo}号盒翻出【${info.decoyName}】，六选一连错五次精准避开小红猪？！这也是一种绝世神力吧！！`,
        4.8
      );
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
      this.sendVirtualGift('谭道友', 'piggy_balloon', '小红猪致敬热气球', '六选五全错的含金量谁懂啊！', 720);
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
          ? `${boxNo}号盒一发入魂拿下【${info.targetName}】！！谭道友你还有啥话说？！`
          : `${boxNo}号盒拿下【${info.targetName}】！前面只是本大仙故意制造悬念！`,
        3.6
      );
      this.bumpHeatAndAudience(7, 580, 240);
      this.pushViewerChat(12, `卧槽 ${boxNo} 号盒猜中【${info.targetName}】了！！大仙名不虚传！！🐷✨`);
      if (isTanHosting) {
        if (info.targetName === '柠檬猪') {
          this.activeCaller!.resolved = true;
          this.tan.state.memory.tanOutsmartedCount++;
          this.cb.onActiveCallerChange({ ...this.activeCaller! });
          this.callerSpeak('服了服了！！连隐藏加赛【柠檬猪】都让您抓到了！大仙真乃猪界宗师，送上锦鲤！', 'shocked');
          this.sendVirtualGift('谭道友', 'koi', '猪神服气锦鲤', '这波我认输，大仙猜猪名不虚传！', 480);
        } else {
          this.callerSpeak(
            info.misses === 0
              ? '卧槽一发入魂小红猪？！你是不是偷看我后台了大仙！敢不敢接第二轮【柠檬猪】加赛？'
              : '居然真把小红猪揪出来了！别得意，再来一局隐藏加赛【柠檬猪】敢不敢接？',
            'shocked'
          );
        }
      }
      this.evaluatePhaseProgression();
      this.saveSnapshot();
    } else {
      this.cb.onSound('pig_miss');
      // Uses the EXACT locked decoyName from PiggyBoxSlot — 100% consistent (Fixes P0-2!)
      this.cb.onDaxianReact(
        'laugh',
        `咦？${boxNo}号盒蹦出一只【${info.decoyName}】！不是${info.targetName}，继续翻！`,
        2.4
      );
      if (info.misses >= 3) {
        if (isTanHosting) {
          this.callerSpeak(
            `已经精准避开 ${info.misses} 次了哈哈哈！全直播间屏住呼吸，看大仙冲击五连绝世！`,
            'laughing'
          );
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

  // --- V2.0 Natural-Language Input Engine ---

  public handlePlayerMessage(rawText: string): void {
    const text = rawText.trim();
    if (!text) return;

    // Anti-double-submit guard (prevents rapid double-tap from burning 2 probes!)
    const now = Date.now();
    if (text === this.lastInputSig && now - this.lastInputAt < 1200) {
      return;
    }
    this.lastInputSig = text;
    this.lastInputAt = now;
    this.lastPlayerActivity = now;

    const parsed = parsePlayerUtterance(text);

    this.pushChat({
      sender: '笑死了大仙',
      badge: '主播',
      badgeType: 'host',
      isHost: true,
      text,
    });
    this.cb.onSound('speak');

    // 1. Negated punishment ("不要禁言谭道友，先听听他说什么") -> NEVER punishes! (Fixes P0-4!)
    if (parsed.intent === 'cancel_punishment' && parsed.cancelledAction) {
      this.tan.handleCancelledPunishment(parsed.cancelledAction);
      return;
    }

    // 2. Affirmative punishment / house rule routing (respects non-Tan active callers!)
    if (parsed.intent === 'punish_tan' && parsed.tanCommand) {
      const cmd = parsed.tanCommand;
      const nonTanActive = !!this.activeCaller && !this.isTanCallerId(this.activeCaller.id);

      // Slapping talisman on a non-Tan caller when player doesn't mention Tan!
      if (cmd.action === 'talisman_seal' && nonTanActive && !cmd.mentionsTan) {
        if (this.stats.latestTalismanUrl) {
          this.slapTalismanOnCaller();
        } else {
          this.cb.onDaxianReact('divine', '还没画符呢！本仙现场挥毫一张，画完就贴你镜头上！', 2.8);
          this.cb.onRequestTalismanDraw('normal');
        }
        return;
      }

      // Only route to Tan when explicitly mentioning Tan, OR Tan is on mic / violating, OR no other caller active
      if (
        cmd.mentionsTan ||
        !nonTanActive ||
        !!this.tan.state.activeViolation ||
        cmd.action === 'new_rule'
      ) {
        this.tan.applyPunishment(cmd.action, cmd.customRuleText);
        return;
      }
    }

    // 3. Global Easter Eggs & Weather Predictions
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
      if (!this.activeCaller) {
        this.saveSnapshot();
        return;
      }
    }

    if (parsed.globalIntents.thankRocket) {
      this.cb.onDaxianReact('celebrate', text, 3.2);
      this.pushViewerChat(14, '哈哈哈哈这标准主播感谢腔太有内味儿了！点赞点冒烟！');
      this.bumpHeatAndAudience(5, 280, 180);
      if (Math.random() < 0.45) {
        this.sendVirtualGift('谭道友', 'rocket', '超级火箭', '大仙这么客气，那我再刷一发！', 640);
      }
      if (!this.activeCaller) {
        this.saveSnapshot();
        return;
      }
    }

    if (!this.stats.rainStopped && parsed.globalIntents.weatherPredict && !this.activeCaller) {
      this.stats.weatherPrediction = parsed.globalIntents.weatherPredict;
      if (parsed.globalIntents.rainStop || parsed.globalIntents.rainChaos) {
        this.triggerRainStopMagic(parsed.globalIntents.rainChaos);
        return;
      }
      this.cb.onDaxianReact('divine', '本大仙立下天气预测！揉揉水晶球马上见分晓！', 3.2);
      this.pushViewerChat(7, '大仙立天气 Flag 啦！快揉水晶球验证这雨停不停！');
      this.saveSnapshot();
      return;
    }

    if (parsed.globalIntents.feeBanter && !this.activeCaller) {
      this.handleFlipSign();
      return;
    }

    // 4. Route to Active Caller Dialogue Engine
    if (this.activeCaller) {
      this.handleCallerDialogue(parsed);
      return;
    }

    // 5. Open Broadcast Free-Text Reactions
    this.cb.onDaxianReact(
      /哈哈|笑死|离谱/.test(text) ? 'laugh' : /算|卦|掐指|天机/.test(text) ? 'divine' : 'idle',
      text,
      3.2
    );
    this.bumpHeatAndAudience(2, 75, 36);

    if (parsed.guesses.destinationScene) {
      this.windowScene = parsed.guesses.destinationScene;
      this.cb.onWindowChange(parsed.guesses.destinationScene, false);
      this.pushViewerChat(8, `哇！！窗外居然跟着切到【${parsed.guesses.destination}】了！！好浪漫！`);
    } else if (parsed.globalIntents.piggyMention) {
      this.pushViewerChat(5, '大仙提到猪猪了！点桌角墨镜小猪随时开一局【每日猜猪】！');
    } else if (parsed.globalIntents.tanMention) {
      if (this.tan.isMuted()) {
        this.pushViewerChat(14, '哈哈哈哈别喊啦，谭道友还在小黑屋被禁言着呢，只能默默发礼物抗议！');
      } else {
        this.tan.say(`喊我干嘛${this.tan.callDaxian()}？本场控随时候命！点我名字就能处罚或拉我上麦！`);
      }
    } else {
      const replies = [
        '哈哈哈大仙一本正经胡说八道的样子太好笑了！',
        '听君一席话，如听一席话，但我居然觉得很有道理😂',
        '已截图！今晚大仙金句密度太高了！',
        '大仙说得对！小红心先点上！',
      ];
      this.schedule(850, () => {
        this.pushViewerChat(
          Math.floor(Math.random() * VIEWERS.length),
          replies[Math.floor(Math.random() * replies.length)]
        );
      });
    }
    this.saveSnapshot();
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
    this.activeCaller.speakingUntil = Date.now() + Math.min(4500, Math.max(1800, line.length * 85));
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
    this.saveSnapshot();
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

    // 1. Refusal or Hangup
    if (parsed.intent === 'refusal_or_hangup') {
      this.cb.onDaxianReact('smug', '本仙今日封卦，此题不给算！下一位有缘人请！', 2.8);
      this.callerSpeak('啊这……大仙脾气好大好有个性，行吧我先灰溜溜下麦了哈哈！', 'shocked');
      this.schedule(1400, () => this.hangUpCaller());
      return;
    }

    // 2. Rematch after resolved challenge
    if (c.resolved && parsed.intent === 'rematch') {
      if (c.id === 'fish') {
        c.fishSecret = rollFishSecret();
        c.blurred = true;
        c.secretRevealed = false;
        c.resolved = false;
        c.turns = 0;
        c.probesUsed = 0;
        c.workingGuess = {};
        c.eliminated = [];
        c.discoveredClues = [];
        c.askedTopics = [];
        c.crystalUsedOnCaller = false;
        c.revealResult = undefined;
        this.cb.onActiveCallerChange({ ...c });
        this.callerSpeak('行啊加赛！我已经重新换了个新姿势、新朝向、新衣服锁好答案啦，请大仙重新起卦！', 'happy');
        return;
      }
      if (c.id === 'tan_blind_test') {
        c.tanBlindSecret = rollTanBlindSecret();
        c.blurred = true;
        c.secretRevealed = false;
        c.resolved = false;
        c.turns = 0;
        c.probesUsed = 0;
        c.workingGuess = {};
        c.eliminated = [];
        c.discoveredClues = [];
        c.askedTopics = [];
        c.crystalUsedOnCaller = false;
        c.revealResult = undefined;
        this.cb.onActiveCallerChange({ ...c });
        this.callerSpeak('不服加赛？正合我意！我已经换完新姿势和新小动作重新锁定答案，来战！', 'smug');
        return;
      }
      if (c.id === 'skeptic') {
        c.skepticSecret = rollSkepticSecret();
        c.secretRevealed = false;
        c.resolved = false;
        c.turns = 0;
        c.probesUsed = 0;
        c.workingGuess = {};
        c.eliminated = [];
        c.discoveredClues = [];
        c.askedTopics = [];
        c.crystalUsedOnCaller = false;
        c.revealResult = undefined;
        this.cb.onActiveCallerChange({ ...c });
        this.callerSpeak('加赛可以！我往不锈钢暗盒换了新东西，照样严格给您 3 次追问机会！', 'smug');
        return;
      }
      if (c.id === 'tan_piggy_duel') {
        this.cb.onRequestPiggyGame(null);
        return;
      }
    }

    c.turns++;
    this.cb.onDaxianReact('divine', parsed.raw, 3.0);

    // 3. Absurd Improv Joke (never settles or fails!)
    if (
      parsed.intent === 'absurd_joke' &&
      !c.resolved &&
      c.id !== 'traveler' &&
      c.id !== 'veteran'
    ) {
      this.schedule(650, () => {
        this.callerSpeak(
          '哈哈哈哈大仙您脑洞也太抽象了吧！！我真没在火星修仙那么离谱😂 笑得我差点破功，正经套话或猜一个呗！',
          'laughing'
        );
        this.pushViewerChat(14, '哈哈哈哈大仙张嘴就是抽象玄学，节目效果直接拉满！');
        this.bumpHeatAndAudience(4, 150, 65);
      });
      return;
    }

    // === CALLER 1: 小鱼干不加辣 (Multi-Axis Blind Guess) ===
    if (c.id === 'fish' && c.fishSecret) {
      this.handleFishTurn(c, parsed);
      return;
    }

    // === CALLER 2: 谭道友法力摸底盲猜 ===
    if (c.id === 'tan_blind_test' && c.tanBlindSecret) {
      this.handleTanBlindTurn(c, parsed);
      return;
    }

    // === CALLER 3: 量子算命学 (Strict 3-Probe Dark Box) ===
    if (c.id === 'skeptic' && c.skepticSecret) {
      this.handleSkepticTurn(c, parsed);
      return;
    }

    // === CALLER 4: 熬夜冠军小王 (Live Chat Roommate Interrogation) ===
    if (c.id === 'bicker' && c.bickerSecret) {
      this.handleBickerTurn(c, parsed);
      return;
    }

    // === CALLER 5: 谭道友坐庄猜猪 ===
    if (c.id === 'tan_piggy_duel') {
      if (/开始|玩|猜|盲盒|打开|开盒/.test(parsed.raw)) {
        this.cb.onRequestPiggyGame(this.activePiggy);
        this.callerSpeak('六个礼盒已经端上桌啦！大仙直接戳盒开翻，我在旁边现场解说！', 'happy');
      } else {
        this.schedule(650, () =>
          this.callerSpeak('嘴上放狠话没用大仙，点【开盒】或桌角小红猪，实战见真章！', 'laughing')
        );
      }
      return;
    }

    // === CALLER 6: 想逃去过冬 (Open-Ended Travel Reading) ===
    if (c.id === 'traveler') {
      let picked = parsed.guesses.destination || '';
      if (parsed.guesses.destinationScene) {
        this.windowScene = parsed.guesses.destinationScene;
        this.cb.onWindowChange(parsed.guesses.destinationScene, false);
      } else if (!picked && parsed.raw.length >= 2 && !parsed.isQuestion) {
        picked = parsed.raw.slice(0, 16);
      }
      if (picked) {
        c.chosenDestination = picked;
        c.resolved = true;
        this.schedule(750, () => {
          this.callerSpeak(
            `哇！！听大仙一拍板我瞬间通透了！就冲【${picked}】！等我订完票立刻返场给您寄明信片！`,
            'happy'
          );
          this.cb.onDaxianReact('smug', '去吧！记得看月亮、吹晚风，顺便帮本仙拍两张壁纸！', 3.4);
          this.bumpHeatAndAudience(6, 360, 180);
        });
      } else {
        this.schedule(650, () =>
          this.callerSpeak('大仙给个痛快话吧！洛杉矶、伦敦、瑞士阿尔卑斯山，或者您随便给我指个好去处！', 'curious')
        );
      }
      return;
    }

    // === CALLER 7: 钱包在哭 (Locked Raffle + Delayed Callback) ===
    if (c.id === 'worker' && c.workerSecret) {
      c.workerSecret.playerPrediction = parsed.raw;
      if (/俗钱|拿走|退散|不要/.test(parsed.raw)) {
        c.workerSecret.bribeAccepted = false;
        this.schedule(650, () =>
          this.callerSpeak('哇大仙果然清高，不收俗钱！那您大胆断一下：我今晚到底能不能中大奖呀？', 'happy')
        );
        return;
      }
      c.resolved = true;
      const boldGood = /特等|中|稳|发财|大奖|休假|一定|必/.test(parsed.raw);
      this.schedule(750, () => {
        this.callerSpeak(
          boldGood
            ? '借大仙吉言！！我心跳加速了！马上开奖，我先下麦盯大屏幕，待会儿回来尖叫汇报！'
            : '哈哈哈大仙您这预言好扎心但好真实！行，不管是大饼还是特等奖，开奖立刻回公屏报喜！',
          boldGood ? 'happy' : 'laughing'
        );
        this.cb.onDaxianReact('smug', '卦已起完！去吧，开奖记得回公屏向本仙汇报！', 3.4);
      });
      return;
    }

    // === CALLER 8: 锦鲤转发专业户 (Zero-Answer Cat Naming) ===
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
        this.schedule(700, () => {
          this.callerSpeak(
            `卧槽！！【${cleaned}】！！这名字威震全小区，连隔壁狗听见都得让路！我当场采用，送上锦鲤！`,
            'laughing'
          );
          this.pushViewerChat(14, `哈哈哈哈【${cleaned}】！猫听了连夜买站票逃跑！`);
          this.sendVirtualGift('锦鲤转发专业户', 'koi', '赐名谢礼锦鲤', `猫主子【${cleaned}】给大仙请安！`, 420);
          this.cb.onDaxianReact('smug', `赐名【${cleaned}】！此名大吉，保它吃嘛嘛香不抓沙发！`, 3.4);
        });
      }
      return;
    }

    // === CALLER 9: Act 7 谭道友压轴复盘与自算 → 启动 Act 8 圣诞特别旅程！ ===
    if (c.id === 'tandaoyou') {
      const destName =
        parsed.guesses.destination ||
        (parsed.raw.length >= 2 && !/^(你好|在吗|哈哈|嗯|好|开始)$/.test(parsed.raw)
          ? parsed.raw.slice(0, 18)
          : '');
      if (c.finaleStep === 'recap' && !destName) {
        c.finaleStep = 'wish';
        this.cb.onActiveCallerChange({ ...c });
        this.schedule(650, () =>
          this.callerSpeak(
            '来！给大仙自己算一趟 2026 圣诞远行——【洛杉矶】落日晚风、【伦敦】星夜书店、【瑞士·阿尔卑斯山】雪山极光，或者说出您想去的地方，咱们马上切外景出发！✈️',
            'happy'
          )
        );
      } else {
        const startCity: JourneyStopId =
          parsed.guesses.destinationScene === 'la_sunset'
            ? 'la'
            : parsed.guesses.destinationScene === 'london_lights'
            ? 'london'
            : 'alps';
        this.launchChristmasJourney(destName || '瑞士 · 阿尔卑斯山', startCity);
      }
    }
  }

  private handleFishTurn(c: ActiveCallerState, parsed: ReturnType<typeof parsePlayerUtterance>): void {
    const s = c.fishSecret!;
    if (c.resolved) {
      this.callerSpeak('哈哈哈哈今天太开心了！大仙想加赛随时喊“再来一局”，或者点【挂麦】接下一位！', 'laughing');
      return;
    }

    // 1. Explicit Reveal / Final Confirmation
    if (parsed.intent === 'final_confirm') {
      this.recordFishGuesses(c, parsed);
      this.schedule(650, () => this.revealFishCaller());
      return;
    }

    // 2. Negated candidate ("我觉得不是站着" / "不是红色")
    if (parsed.intent === 'negate_candidate' && parsed.negatedGuesses.label) {
      const lbl = parsed.negatedGuesses.label;
      if (!c.eliminated.includes(lbl)) c.eliminated.push(lbl);
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(650, () =>
        this.callerSpeak(`好嘞，帮你把「${lbl}」先划掉排除！还想继续套话，还是先报一版暂定猜测？`, 'curious')
      );
      return;
    }

    // 3. Question / Multi-Question Probing (NEVER auto-settles!)
    if (parsed.intent === 'probe_question') {
      const answers: string[] = [];
      if (parsed.probes.furniture || parsed.probes.posture || parsed.probes.legMotion || parsed.probes.sound) {
        let pClue = '';
        if (parsed.probes.furniture) {
          pClue =
            s.postureCanon === 'lounging'
              ? '身下特别软乎，背后靠着大抱枕和床头'
              : s.postureCanon === 'crossleg'
              ? '窝在软绵绵的客厅沙发垫里，双脚离地'
              : s.postureCanon === 'crossed_knee'
              ? '坐在带扶手的椅子上，有一条腿搭在另一条上'
              : s.postureCanon === 'leaning'
              ? '前面是硬邦邦的木头书桌，胳膊肘正压着桌面'
              : '周围没靠椅子也没沾沙发，整个人立得挺直';
        } else if (parsed.probes.legMotion) {
          pClue =
            s.postureCanon === 'crossed_knee'
              ? '哈哈被你问到点子上了——我有一只脚确实在有节奏地轻轻抖动！'
              : s.postureCanon === 'crossleg'
              ? '脚没抖，双腿盘在一块收得好好的'
              : s.postureCanon === 'lounging'
              ? '双腿舒舒服服伸在被子下面，完全放松'
              : s.postureCanon === 'standing'
              ? '双脚稳稳踩在地板上，手插在兜里'
              : '脚乖乖垂在桌底下，重心全压在上半身桌面上';
        } else {
          pClue =
            s.postureCanon === 'standing'
              ? '听不到床或沙发陷下去的声音，重心比较高'
              : s.postureCanon === 'lounging'
              ? '有软软的被子和抱枕摩擦声，整个人半斜着窝得很松弛'
              : s.postureCanon === 'leaning'
              ? '偶尔有手肘碰桌面的轻响，上身微微前倾'
              : '窝在软座椅里，腿收着或交叠着挺自在的';
        }
        answers.push(pClue);
        this.recordClue(c, '姿势/环境', pClue);
      }

      if (parsed.probes.light || parsed.probes.direction || parsed.probes.window) {
        const dClue =
          s.facingCanon === 'window'
            ? '后背靠着玻璃窗有点凉飕飕，雪夜微光从我背后照进来'
            : s.facingCanon === 'lamp'
            ? '正前方有一盏暖黄台灯照着脸，暖烘烘很舒服'
            : s.facingCanon === 'front'
            ? '我正对着屏幕正前方直视镜头呢，脸被屏幕光照得微亮'
            : s.facingCanon === 'north'
            ? '面向屋里偏北那侧，隐约带点北边来的冷空气'
            : '面向屋里正南暖气片方向，正面暖洋洋的';
        answers.push(dClue);
        this.recordClue(c, '光线/朝向', dClue);
      }

      if (parsed.probes.temp || parsed.probes.clothes || parsed.probes.colorTone) {
        const cClue =
          s.colorCanon === 'red'
            ? '穿得挺厚实喜庆，是过圣诞节最有氛围感的那种鲜明暖色针织'
            : s.colorCanon === 'green'
            ? '穿得很轻便宽松像居家睡衣，颜色亮眼得像荧光棒一样醒目'
            : s.colorCanon === 'white'
            ? '穿得很软糯轻便，属于温柔浅淡、素净奶油调的居家款式'
            : '穿得厚实保暖像外套，色调偏深沉冷静';
        answers.push(cClue);
        this.recordClue(c, '穿着/色调', cClue);
      }

      if (answers.length > 0) {
        this.cb.onActiveCallerChange({ ...c });
        this.schedule(650, () =>
          this.callerSpeak(
            `哟大仙问得好细！只能透露：${answers.join('；')}。心里有谱就可以先报个猜测，随时能改口！`,
            'curious'
          )
        );
        return;
      }

      // Generic question fallback
      this.schedule(650, () =>
        this.callerSpeak(
          '这题我不直接剧透答案哦😏 你可以问我“靠着什么家具/脚在动吗/光线哪边来/衣服厚不厚、深色浅色”来套线索！',
          'curious'
        )
      );
      return;
    }

    // 4. Tentative Guess / Revision / Direct Guess -> Record into workingGuess & show live pill!
    const updated = this.recordFishGuesses(c, parsed);
    if (updated.length > 0) {
      this.cb.onActiveCallerChange({ ...c });
      const summary = this.formatFishWorkingGuess(c);
      const count = [c.workingGuess.posture, c.workingGuess.facing, c.workingGuess.color].filter(Boolean).length;

      // Only auto-reveal on explicit non-tentative direct guess if ALL 3 were just affirmed without hedging AND not revision
      if (parsed.intent === 'direct_guess' && count === 3 && !parsed.isTentative && !parsed.isRevision) {
        this.schedule(700, () =>
          this.callerSpeak(
            `收到你的完整猜测（${summary}）！确定就拍板这套答案吗？点【揭晓】或回“就这个揭晓”我就立刻关磨砂！`,
            'happy'
          )
        );
        return;
      }

      const prefix = parsed.intent === 'revise_guess' ? '好嘞，已经按你最新改口更新啦' : '收到！已经帮你记下猜测';
      const missing: string[] = [];
      if (!c.workingGuess.posture) missing.push('姿势');
      if (!c.workingGuess.facing) missing.push('朝向');
      if (!c.workingGuess.color) missing.push('衣服颜色');
      const tail =
        missing.length > 0
          ? `还差【${missing.join('、')}】没定，可以继续追问或补全，也可以直接点【揭晓】！`
          : '三项全都齐啦！要不要再微调改口，还是直接说“揭晓”或点【揭晓】关磨砂？';
      this.schedule(650, () => this.callerSpeak(`${prefix}（${summary}）！${tail}`, 'happy'));
      return;
    }

    // 5. Natural Chitchat fallback
    this.replyWithOptionalAI(
      c,
      parsed.raw,
      '哈哈大仙别光卖关子！可以问我“躺着还是坐着/光线在哪边/穿深色还是浅色”，或者直接说“我猜是…”！'
    );
  }

  private recordFishGuesses(c: ActiveCallerState, parsed: ReturnType<typeof parsePlayerUtterance>): string[] {
    const updated: string[] = [];
    if (parsed.guesses.posture) {
      c.workingGuess.posture = parsed.guesses.posture;
      c.workingGuess.postureLabel = parsed.guesses.postureLabel || POSTURE_LABELS[parsed.guesses.posture];
      updated.push(c.workingGuess.postureLabel);
    }
    if (parsed.guesses.facing && ['window', 'lamp', 'north', 'south', 'front'].includes(parsed.guesses.facing)) {
      c.workingGuess.facing = parsed.guesses.facing;
      c.workingGuess.facingLabel = parsed.guesses.facingLabel || FACING_LABELS[parsed.guesses.facing];
      updated.push(c.workingGuess.facingLabel);
    }
    if (parsed.guesses.color) {
      c.workingGuess.color = parsed.guesses.color;
      c.workingGuess.colorLabel = parsed.guesses.colorLabel || COLOR_LABELS[parsed.guesses.color];
      updated.push(c.workingGuess.colorLabel);
    }
    if (parsed.guesses.outfitHint) {
      c.workingGuess.outfitHint = parsed.guesses.outfitHint;
    }
    c.workingGuess.rawText = `${c.workingGuess.rawText || ''} ${parsed.raw}`.trim();
    return updated;
  }

  private formatFishWorkingGuess(c: ActiveCallerState): string {
    const p = c.workingGuess.postureLabel || '姿势待定';
    const f = c.workingGuess.facingLabel || '朝向待定';
    const col = c.workingGuess.colorLabel
      ? `${c.workingGuess.colorLabel}${c.workingGuess.outfitHint ? c.workingGuess.outfitHint : ''}`
      : '衣服待定';
    return `${p} · ${f} · ${col}`;
  }

  private handleTanBlindTurn(c: ActiveCallerState, parsed: ReturnType<typeof parsePlayerUtterance>): void {
    const s = c.tanBlindSecret!;
    if (c.resolved) {
      this.callerSpeak('这波摸底考过瘾吧！大仙想加赛随时喊“再来一局”，或者点【挂麦】继续嗨！', 'laughing');
      return;
    }

    if (parsed.intent === 'final_confirm') {
      this.recordTanBlindGuesses(c, parsed);
      this.schedule(650, () => this.revealTanBlindCaller());
      return;
    }

    if (parsed.intent === 'negate_candidate' && parsed.negatedGuesses.label) {
      const lbl = parsed.negatedGuesses.label;
      if (!c.eliminated.includes(lbl)) c.eliminated.push(lbl);
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(650, () =>
        this.callerSpeak(`排除了「${lbl}」？哟挺谨慎啊，请${this.tan.callDaxian()}继续套话或作答！`, 'smug')
      );
      return;
    }

    if (parsed.intent === 'probe_question') {
      const clues: string[] = [];
      if (parsed.probes.sound || parsed.probes.activity) {
        const aClue =
          s.activityCanon === 'spin_pen'
            ? '手里有细微的“哒哒”塑料轻敲声，挺顺手'
            : s.activityCanon === 'screenshot'
            ? '只有手机和鼠标咔哒轻响了两下，我发誓绝没偷拍黑图😏'
            : s.activityCanon === 'sweet_potato'
            ? '偶尔有剥纸袋和小口吹热气的动静'
            : '偶尔能听到轻轻吸管碰冰或捧杯暖手的声音';
        clues.push(aClue);
        this.recordClue(c, '手里动静', aClue);
      }
      if (parsed.probes.smell || parsed.probes.temp) {
        const sClue =
          s.activityCanon === 'sweet_potato'
            ? '书房里飘着冬天街边最馋人的焦香甜味，还有点烫手'
            : s.activityCanon === 'milk_tea'
            ? '飘着淡淡茶香和奶香，暖手得很'
            : '没啥吃的味道，纯粹是书房空气';
        clues.push(sClue);
        this.recordClue(c, '气味/温度', sClue);
      }
      if (parsed.probes.light || parsed.probes.direction || parsed.probes.window) {
        const dClue =
          s.facingCanon === 'north'
            ? '正前方就是窗外夜色，指南针稳稳指着正北'
            : s.facingCanon === 'south'
            ? '暖黄台灯在我正前面，指南针偏向正南'
            : s.facingCanon === 'east'
            ? '面向书架那面墙，指南针偏东方向'
            : '对着房门方向，指南针偏西';
        clues.push(dClue);
        this.recordClue(c, '方位线索', dClue);
      }
      if (parsed.probes.posture || parsed.probes.furniture || parsed.probes.legMotion) {
        const pClue =
          s.postureCanon === 'standing'
            ? '双腿笔直着呢，背着手在窗边装深沉！'
            : s.postureCanon === 'crossed_knee'
            ? '坐着呢，而且有一条腿架起来抖得停不下来'
            : s.postureCanon === 'crossleg'
            ? '双腿盘在电竞椅垫子上，瘫得可舒服了'
            : '趴在书桌上托着腮帮子盯大仙屏幕呢';
        clues.push(pClue);
        this.recordClue(c, '姿势线索', pClue);
      }

      if (clues.length > 0) {
        this.cb.onActiveCallerChange({ ...c });
        this.schedule(650, () =>
          this.callerSpeak(`还挺会套话！只给这么多线索：${clues.join('；')}。请${this.tan.callDaxian()}作答！`, 'curious')
        );
        return;
      }
      this.schedule(650, () =>
        this.callerSpeak(
          `别绕弯子啦${this.tan.callDaxian()}！可以问我“手里有声音/气味吗、坐姿如何、指南针朝哪”，或者直接猜！`,
          'smug'
        )
      );
      return;
    }

    const updated = this.recordTanBlindGuesses(c, parsed);
    if (updated.length > 0) {
      this.cb.onActiveCallerChange({ ...c });
      const p = c.workingGuess.postureLabel || '姿势待定';
      const f = c.workingGuess.facingLabel || '朝向待定';
      const a = c.workingGuess.activityLabel || '动作待定';
      const prefix = parsed.intent === 'revise_guess' ? '哟改口了？按最新记下' : '记下你的猜测啦';
      const count = [c.workingGuess.posture, c.workingGuess.facing, c.workingGuess.activity].filter(Boolean).length;
      const tail =
        count === 3
          ? '三项全齐！确定不改就点【揭晓】或说“揭晓”看我关磨砂！'
          : '还可以补齐其他项（姿势/东南西北/手里干嘛），或直接点【揭晓】！';
      this.schedule(650, () => this.callerSpeak(`${prefix}（${p} · ${f} · ${a}）！${tail}`, 'smug'));
      return;
    }

    this.schedule(650, () =>
      this.callerSpeak(
        `哈哈别光聊天呀${this.tan.callDaxian()}！问我声音、味道、方向或姿势，或者直接报你猜的答案！`,
        'smug'
      )
    );
  }

  private recordTanBlindGuesses(c: ActiveCallerState, parsed: ReturnType<typeof parsePlayerUtterance>): string[] {
    const updated: string[] = [];
    if (parsed.guesses.posture && parsed.guesses.posture !== 'lounging') {
      c.workingGuess.posture = parsed.guesses.posture;
      c.workingGuess.postureLabel = parsed.guesses.postureLabel || POSTURE_LABELS[parsed.guesses.posture];
      updated.push(c.workingGuess.postureLabel);
    } else if (parsed.guesses.posture === 'lounging') {
      c.workingGuess.posture = 'crossleg';
      c.workingGuess.postureLabel = '瘫坐椅子';
      updated.push('瘫坐椅子');
    }
    if (parsed.guesses.facing && ['north', 'south', 'east', 'west'].includes(parsed.guesses.facing)) {
      c.workingGuess.facing = parsed.guesses.facing;
      c.workingGuess.facingLabel = parsed.guesses.facingLabel || FACING_LABELS[parsed.guesses.facing];
      updated.push(c.workingGuess.facingLabel);
    }
    if (parsed.guesses.activity) {
      c.workingGuess.activity = parsed.guesses.activity;
      c.workingGuess.activityLabel = parsed.guesses.activityLabel || ACTIVITY_LABELS[parsed.guesses.activity];
      updated.push(c.workingGuess.activityLabel);
    }
    return updated;
  }

  private handleSkepticTurn(c: ActiveCallerState, parsed: ReturnType<typeof parsePlayerUtterance>): void {
    const s = c.skepticSecret!;
    if (c.resolved) {
      this.callerSpeak('想再挑战一次不锈钢暗盒就喊“再来一局”，不然我先下去服气了！', 'laughing');
      return;
    }

    const maxProbes = c.maxProbeTurns || 3;
    const probesLeft = Math.max(0, maxProbes - c.probesUsed);

    // 1. Explicit Final Confirmation / Reveal
    if (parsed.intent === 'final_confirm') {
      if (parsed.guesses.item) {
        c.workingGuess.item = parsed.guesses.item;
        c.workingGuess.itemLabel = parsed.guesses.itemLabel || ITEM_LABELS[parsed.guesses.item];
      }
      this.schedule(650, () => this.revealSkepticCaller());
      return;
    }

    // 2. Negated candidate
    if (parsed.intent === 'negate_candidate' && parsed.negatedGuesses.label) {
      const lbl = parsed.negatedGuesses.label;
      if (!c.eliminated.includes(lbl)) c.eliminated.push(lbl);
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(650, () =>
        this.callerSpeak(`排除「${lbl}」不算消耗追问次数！还剩 ${probesLeft} 次追问机会。`, 'curious')
      );
      return;
    }

    // 3. Question / Probe — STRICTLY ENFORCED 3-PROBE LIMIT (Fixes P1-1!)
    if (parsed.intent === 'probe_question') {
      if (c.probesUsed >= maxProbes) {
        this.schedule(600, () =>
          this.callerSpeak(
            '停！3 次追问机会已经全部用完，休想白嫖第 4 条线索😏 现在必须直接猜暗盒里是什么，或者点【揭晓】开盖！',
            'smug'
          )
        );
        return;
      }

      // If player asked "是不是螺蛳粉？" while probes remain, warn instead of burning/revealing accidentally
      if (
        parsed.guesses.item &&
        !parsed.probes.sound &&
        !parsed.probes.smell &&
        !parsed.probes.temp &&
        !parsed.probes.weight &&
        !parsed.probes.edible
      ) {
        this.schedule(650, () =>
          this.callerSpeak(
            `哟，你是打算直接猜【${parsed.guesses.itemLabel}】开盖，还是继续问声音/气味/温度/重量？直接猜请说“我猜是${parsed.guesses.itemLabel}”或点【揭晓】！`,
            'smug'
          )
        );
        return;
      }

      const explicitPieces: Array<{ tag: string; text: string }> = [];
      if (parsed.probes.sound) explicitPieces.push({ tag: '声音', text: s.clues.sound });
      if (parsed.probes.smell) explicitPieces.push({ tag: '气味', text: s.clues.smell });
      if (parsed.probes.temp) explicitPieces.push({ tag: '温度', text: s.clues.temp });
      if (parsed.probes.weight) explicitPieces.push({ tag: '重量', text: s.clues.weight });
      if (parsed.probes.edible) explicitPieces.push({ tag: '性质', text: s.clues.edible });

      let cluePieces: Array<{ tag: string; text: string }> = [];
      if (explicitPieces.length > 0) {
        const freshPieces = explicitPieces.filter((item) => !c.askedTopics.includes(item.tag));
        if (freshPieces.length === 0) {
          this.schedule(550, () =>
            this.callerSpeak(
              `刚才已经问过「${explicitPieces.map((x) => x.tag).join('/')}」啦：${explicitPieces
                .map((x) => x.text)
                .join(' ')}（不扣你的追问次数，还剩 ${probesLeft}/${maxProbes} 次，换个没问过的方向试试！）`,
              'smug'
            )
          );
          return;
        }
        cluePieces = freshPieces;
      } else {
        // Give one unasked core clue cleanly
        const fallbackOrder: Array<{ tag: string; text: string }> = [
          { tag: '声音', text: s.clues.sound },
          { tag: '气味', text: s.clues.smell },
          { tag: '温度', text: s.clues.temp },
          { tag: '重量', text: s.clues.weight },
        ];
        const nextClue =
          fallbackOrder.find((item) => !c.askedTopics.includes(item.tag)) || fallbackOrder[0];
        cluePieces.push(nextClue);
      }

      // Strictly consume 1 probe turn!
      c.probesUsed++;
      cluePieces.forEach((p) => this.recordClue(c, p.tag, p.text));
      if (!c.redHerringDropped && c.probesUsed === 2) {
        c.redHerringDropped = true;
        this.recordClue(c, '理科生干扰提示', s.clues.redHerring);
        cluePieces.push({ tag: '补充', text: s.clues.redHerring });
      }

      const remaining = Math.max(0, maxProbes - c.probesUsed);
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(650, () =>
        this.callerSpeak(
          `${cluePieces.map((x) => x.text).join(' ')}${
            remaining > 0
              ? `（剩余 ${remaining}/${maxProbes} 次追问机会）`
              : '（3 次追问已全部用完！现在直接报答案或点【揭晓】开盖！）'
          }`,
          'curious'
        )
      );
      return;
    }

    // 4. Tentative / Revision / Direct Guess
    if (parsed.guesses.item) {
      c.workingGuess.item = parsed.guesses.item;
      c.workingGuess.itemLabel = parsed.guesses.itemLabel || ITEM_LABELS[parsed.guesses.item];
      this.cb.onActiveCallerChange({ ...c });

      if ((parsed.intent === 'tentative_guess' || parsed.intent === 'revise_guess') && probesLeft > 0) {
        this.schedule(650, () =>
          this.callerSpeak(
            `记下你暂定猜【${c.workingGuess.itemLabel}】！你还有 ${probesLeft} 次追问机会，要继续问，还是点【揭晓】/喊“开盖”见真章？`,
            'smug'
          )
        );
        return;
      }
      // Direct guess or 0 probes remaining -> reveal!
      this.schedule(700, () => this.revealSkepticCaller());
      return;
    }

    // Player guessed an item outside the 6 canonical items explicitly ("我猜是可乐")
    if (parsed.intent === 'tentative_guess' || parsed.intent === 'direct_guess') {
      c.workingGuess.rawText = parsed.raw;
      c.workingGuess.item = undefined;
      c.workingGuess.itemLabel = parsed.raw.replace(/^(我猜是|猜是|先猜|里面是)/, '').slice(0, 10);
      this.cb.onActiveCallerChange({ ...c });
      if (probesLeft > 0 && parsed.isTentative) {
        this.schedule(650, () =>
          this.callerSpeak(
            `哦？你暂定猜「${c.workingGuess.itemLabel}」？还有 ${probesLeft} 次追问机会，确定就喊“开盖”或点【揭晓】！`,
            'smug'
          )
        );
        return;
      }
      this.schedule(700, () => this.revealSkepticCaller());
      return;
    }

    this.schedule(650, () =>
      this.callerSpeak(
        probesLeft > 0
          ? `大仙别糊弄我！还有 ${probesLeft} 次追问机会，问我声音、气味、温度、重量，或者直接猜盒子里是什么！`
          : '3 次追问早就用完啦！直接猜盒子里装的啥，或者点【揭晓】开盖认输！',
        'smug'
      )
    );
  }

  private handleBickerTurn(c: ActiveCallerState, parsed: ReturnType<typeof parsePlayerUtterance>): void {
    const s = c.bickerSecret!;
    if (c.resolved) {
      this.callerSpeak('太解气了大仙！下次宿舍丢东西还找您玄学断案！', 'laughing');
      return;
    }

    // 1. Explicit final confirmation / verdict!
    if (parsed.intent === 'final_confirm') {
      if (parsed.guesses.culprit) {
        c.workingGuess.culprit = parsed.guesses.culprit;
        c.workingGuess.culpritLabel = parsed.guesses.culpritLabel || CULPRIT_LABELS[parsed.guesses.culprit];
      }
      if (!c.workingGuess.culprit) {
        this.schedule(600, () =>
          this.callerSpeak('大仙您还没点名真凶是谁呢！说“断室友”、“断我自己梦游”还是“断窗台野猫”？', 'curious')
        );
        return;
      }
      this.schedule(650, () => this.revealBickerCaller());
      return;
    }

    // 2. Negated suspect ("我觉得不是室友") -> NEVER settles!
    if (parsed.intent === 'negate_candidate' && parsed.negatedGuesses.culprit) {
      const lbl = CULPRIT_LABELS[parsed.negatedGuesses.culprit];
      if (!c.eliminated.includes(lbl)) c.eliminated.push(lbl);
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(650, () => {
        if (parsed.negatedGuesses.culprit === 'roommate') {
          this.pushViewerChat(15, '@笑死了大仙 大仙明察秋毫！！总算有人替我洗清冤屈了！');
          this.callerSpeak('啊？不是室友？！那难道是我自己梦游吃的，还是窗台野猫？大仙快帮我查查垃圾桶或窗户！', 'shocked');
        } else {
          this.callerSpeak(`先排除了【${lbl}】！那剩下两位嫌疑人，大仙还要盘问哪条线索？`, 'curious');
        }
      });
      return;
    }

    // 3. Real Multi-Angle Interrogation Questions (Fixes P0-4 completely!)
    if (parsed.intent === 'probe_question') {
      const replies: string[] = [];
      let triggerRoommateSlip = false;

      if (parsed.probes.location) {
        replies.push(s.clues.location);
        this.recordClue(c, '橘子位置', s.clues.location);
      }
      if (parsed.probes.timeline || parsed.probes.roommateAsk) {
        replies.push(s.clues.timeline);
        this.recordClue(c, '时间线', s.clues.timeline);
        triggerRoommateSlip = true;
      }
      if (parsed.probes.window) {
        replies.push(s.clues.window);
        this.recordClue(c, '窗户/阳台', s.clues.window);
      }
      if (parsed.probes.trash) {
        replies.push(s.clues.trash);
        this.recordClue(c, '垃圾桶检查', s.clues.trash);
      }
      if (parsed.probes.smell) {
        replies.push(s.clues.smell);
        this.recordClue(c, '气味线索', s.clues.smell);
        triggerRoommateSlip = true;
      }

      if (replies.length > 0) {
        this.cb.onActiveCallerChange({ ...c });
        this.schedule(650, () => {
          this.callerSpeak(replies.join(' 另外，'), 'curious');
        });
        if (triggerRoommateSlip) {
          this.schedule(1450, () => {
            if (this.activeCaller?.id === 'bicker' && !this.activeCaller.resolved) {
              this.pushViewerChat(15, s.clues.roommateSlip);
              this.recordClue(this.activeCaller, '室友公屏插嘴', s.clues.roommateSlip);
              this.cb.onActiveCallerChange({ ...this.activeCaller });
            }
          });
        }
        return;
      }

      this.schedule(650, () =>
        this.callerSpeak(
          '大仙可以具体查问：橘子原来放哪、室友昨晚几点回、窗户有没有开、垃圾桶里有啥、或者屋里谁手上有橘子味！',
          'curious'
        )
      );
      return;
    }

    // 4. Tentative / Revision / Direct Suspicion
    if (parsed.guesses.culprit) {
      c.workingGuess.culprit = parsed.guesses.culprit;
      c.workingGuess.culpritLabel = parsed.guesses.culpritLabel || CULPRIT_LABELS[parsed.guesses.culprit];
      this.cb.onActiveCallerChange({ ...c });

      if (parsed.intent === 'tentative_guess' || parsed.intent === 'revise_guess') {
        this.schedule(650, () =>
          this.callerSpeak(
            `大仙您暂定怀疑【${c.workingGuess.culpritLabel}】！还要再盘问线索，还是直接说“定案”或点【揭晓】当场抓现行？`,
            'curious'
          )
        );
        return;
      }

      // Direct non-question accusation -> settle!
      this.schedule(700, () => this.revealBickerCaller());
      return;
    }

    // Fallback chitchat
    this.schedule(650, () => {
      this.callerSpeak(
        '大仙别光吃瓜呀！您想先查窗户/垃圾桶/室友时间线，还是直接拍板断谁偷吃了我的圣诞橘子？',
        'curious'
      );
    });
  }

  private async replyWithOptionalAI(c: ActiveCallerState, playerMsg: string, fallback: string): Promise<void> {
    const aiReply = await tryOptionalVirtualCallerReply({
      callerId: c.id,
      callerName: c.name,
      playerMessage: playerMsg,
      turnCount: c.turns,
      lockedSummaryHint: c.tag,
      discoveredClues: c.discoveredClues.map((x) => `${x.tag}: ${x.text}`),
    });
    this.schedule(600, () => {
      if (this.activeCaller?.id === c.id) {
        this.callerSpeak(aiReply || fallback, 'curious');
      }
    });
  }

  // --- Locked-Truth Dramatic Reveal Handlers ---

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

    const rows: RevealBreakdownRow[] = [
      { label: '姿势', guessed: g.postureLabel || '未猜', actual: s.posture, hit: hitP },
      { label: '朝向', guessed: g.facingLabel || '未猜', actual: s.facing, hit: hitF },
      { label: '穿着', guessed: g.colorLabel || '未猜', actual: s.color, hit: hitC },
    ];
    const truth = `【${s.posture}】+【${s.facing}】+【${s.color}】`;
    this.tan.recordPredictionResult(hits >= 1, '隔屏多维盲猜');

    let reaction = '';
    let rewardNote = '';
    if (hits >= 2) {
      this.addTitle('名不虚传');
      reaction = `啊啊啊磨砂关了！！您居然连中 ${hits} 项！！我真的是${truth}！！大仙名不虚传，火箭奉上！！`;
      rewardNote = '🚀 小鱼干不加辣 送出超级火箭';
      this.cb.onDaxianReact('smug', '推一下眼镜——笑死了大仙名不虚传！', 3.8);
      this.sendVirtualGift('小鱼干不加辣', 'rocket', '超级火箭', '监控撤了吧大仙！！', 850);
      this.tan.say(`嘶……真让您蒙中 ${hits} 项？！行，待会儿我自己上麦出更难的考考您！`);
    } else if (hits === 1) {
      reaction = `哇关磨砂啦！居然猜中了一项！！我其实是${truth}，大仙这直觉真有点东西！`;
      rewardNote = '🎏 小鱼干不加辣 送出转运锦鲤';
      this.cb.onDaxianReact('celebrate', '中一项也是神算！其余两项是网络信号折射！', 3.6);
      this.sendVirtualGift('小鱼干不加辣', 'koi', '转运锦鲤', '猜中一项也很绝啦，谢谢大仙！', 460);
    } else {
      reaction = `哈哈哈哈哈开镜头揭晓！其实我是${truth}！大仙您信号串到隔壁楼了吧😂 笑死我了！`;
      rewardNote = '💰 小鱼干不加辣 送出节目效果元宝';
      this.cb.onDaxianReact('shock', '不可能！绝对是你刚偷偷换了衣服和姿势！！', 3.6);
      this.sendVirtualGift('小鱼干不加辣', 'ingot', '节目效果元宝', '不准不要钱，但这笑点值十个元宝！', 360);
      this.schedule(1500, () => {
        if (!this.tan.isMuted()) {
          this.tan.say('咳咳，小本本记一笔：大仙今日精准绕开真相 +1！😂');
        }
      });
    }

    const revealResult: CallerRevealResult = {
      title: hits === 3 ? '🎯 三项全中 · 神算封神！' : hits >= 2 ? `🔥 连中 ${hits}/3 项！` : hits === 1 ? '✨ 猜中 1/3 项！' : '😂 完美避开全部真相！',
      subtitle: `${c.name} · 磨砂镜头已揭开`,
      hitCount: hits,
      totalCount: 3,
      rows,
      reactionLine: reaction,
      rewardNote,
    };
    c.revealResult = revealResult;
    this.callerSpeak(reaction, hits >= 2 ? 'shocked' : hits === 1 ? 'happy' : 'laughing');
    this.cb.onCallerReveal({ ...c }, revealResult);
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

    const rows: RevealBreakdownRow[] = [
      { label: '姿势', guessed: g.postureLabel || '未猜', actual: s.posture, hit: hitP },
      { label: '方位', guessed: g.facingLabel || '未猜', actual: s.facing, hit: hitF },
      { label: '动作', guessed: g.activityLabel || '未猜', actual: `${s.activity} ${s.activityEmoji}`, hit: hitA },
    ];
    const truth = `【${s.posture}】+【${s.facing}】+【${s.activity} ${s.activityEmoji}】`;
    this.tan.recordPredictionResult(hits >= 1, '谭道友摸底盲猜');

    let reaction = '';
    let rewardNote = '';
    if (hits >= 2) {
      this.tan.state.memory.tanOutsmartedCount++;
      this.addTitle('识破谭道友');
      this.tan.recordMoment(`隔屏盲猜谭道友连中${hits}项`);
      reaction = `卧槽！！关磨砂了我愿赌服输！！您居然连中 ${hits} 项！我真的是${truth}！${this.tan.callDaxian()}名不虚传，我立刻刷火箭认服！！`;
      rewardNote = '🚀 谭道友 送出服气超级火箭';
      this.cb.onDaxianReact('smug', '谭道友服不服？！在笑死了大仙面前还想藏小动作？', 4.0);
      this.sendVirtualGift('谭道友', 'rocket', '服气超级火箭', '大仙法力无边，我彻底服气了！', 950);
    } else if (hits === 1) {
      reaction = `开镜头揭晓——其实是${truth}！居然让您猜中了其中一项，勉强算${this.tan.callDaxian()}及格！送上元宝！`;
      rewardNote = '💰 谭道友 送出及格鼓励元宝';
      this.cb.onDaxianReact('celebrate', '中一项也足以证明本仙法眼如炬！', 3.4);
      this.sendVirtualGift('谭道友', 'ingot', '及格鼓励元宝', '算您过关，但下回不会手软！', 460);
    } else {
      reaction = `哈哈哈哈哈关磨砂打脸现场！！其实是${truth}！三项全错！不愧是反向明灯😂 要不要喊“再来一局”找回场子？`;
      rewardNote = '💰 谭道友 送出翻车纪念元宝';
      this.cb.onDaxianReact('shock', '胡说！你肯定是刚才听见我答案临时换姿势的！！（点他名字禁言！）', 4.2);
      this.sendVirtualGift('谭道友', 'ingot', '翻车纪念元宝', '笑死我了，这期节目效果拉满！', 420);
      this.pushViewerChat(14, '哈哈哈哈榜一考倒大仙正在得意呢，大仙快点他画面把他踢下麦或禁言！');
    }

    const revealResult: CallerRevealResult = {
      title: hits >= 2 ? `🔥 识破谭道友 (${hits}/3)！` : hits === 1 ? '✨ 勉强过关 (1/3)！' : '😂 被榜一考翻车啦！',
      subtitle: '谭道友书房磨砂已揭开',
      hitCount: hits,
      totalCount: 3,
      rows,
      reactionLine: reaction,
      rewardNote,
    };
    c.revealResult = revealResult;
    this.callerSpeak(reaction, hits >= 2 ? 'shocked' : hits === 1 ? 'happy' : 'laughing');
    this.cb.onCallerReveal({ ...c }, revealResult);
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

    let reaction = '';
    let rewardNote = '';
    if (hit) {
      this.addTitle('玄学破防大师');
      reaction = `不、不可能！！我拧开盖子了——里面真的是【${s.item}】${s.emoji}！！我唯物主义世界观碎了一地！愿赌服输，超级火箭奉上！！`;
      rewardNote = '🚀 量子算命学 破防刷出超级火箭';
      this.cb.onDaxianReact('smug', '科学的尽头是笑死了大仙！感谢老铁的超级火箭！', 4.0);
      this.sendVirtualGift('量子算命学', 'rocket', '超级火箭', '牛顿对不起，我信大仙了！！', 900);
    } else {
      reaction = `哈哈哈哈开盖揭晓：里面装的是【${s.item}】${s.emoji}！大仙翻车啦！不过看您嘴硬又好笑，锦鲤照送！`;
      rewardNote = '🎏 量子算命学 送出踢馆纪念锦鲤';
      this.cb.onDaxianReact('laugh', '哼，那是因为不锈钢杯屏蔽了本仙的太极 Wi-Fi！不准不要钱！', 3.8);
      this.sendVirtualGift('量子算命学', 'koi', '踢馆纪念锦鲤', '没猜中但笑到肚子痛，关注了！', 440);
      if (this.tan.state.memory.consecutiveMisses >= 2) {
        this.schedule(1800, () => this.tan.triggerMischief('miss_roast'));
      }
    }

    const revealResult: CallerRevealResult = {
      title: hit ? '🎯 理科生当场破防！' : '😂 不锈钢屏蔽了太极 Wi-Fi！',
      subtitle: '暗盒开盖真相揭晓',
      hitCount: hit ? 1 : 0,
      totalCount: 1,
      rows: [
        {
          label: '暗盒物品',
          guessed: c.workingGuess.itemLabel || '未作答',
          actual: `${s.item} ${s.emoji}`,
          hit,
        },
      ],
      reactionLine: reaction,
      rewardNote,
    };
    c.revealResult = revealResult;
    this.callerSpeak(reaction, hit ? 'shocked' : 'laughing');
    this.cb.onCallerReveal({ ...c }, revealResult);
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

    let reaction = '';
    let rewardNote = '';
    if (hit) {
      this.addTitle('玄学包青天');
      reaction = `卧槽大仙神断！！真相真的是【${s.culpritLabel}】——${s.truthLine}`;
      rewardNote = '🎏 熬夜冠军小王 送出青天锦鲤';
      this.cb.onDaxianReact('smug', '真相只有一个！在笑死了大仙面前，一颗橘子也别想失踪！', 3.8);
      this.sendVirtualGift('熬夜冠军小王', 'koi', '青天锦鲤', '太神了！这就去抓现行！', 520);
    } else {
      reaction = `哈哈哈哈刚查明真相了！其实是【${s.culpritLabel}】——${s.truthLine} 大仙差点帮错人啦😂`;
      rewardNote = '💰 熬夜冠军小王 送出和解橘子元宝';
      this.cb.onDaxianReact('laugh', '咳，卦象讲究大度，圣诞夜别为了一颗橘子伤和气，全员各吃半个！', 3.8);
      this.sendVirtualGift('熬夜冠军小王', 'ingot', '和解橘子元宝', '哈哈哈行，听大仙的笑一笑算了！', 380);
    }
    this.pushViewerChat(
      15,
      s.culprit === 'roommate'
        ? '完了暴露了！！我这就去超市赔你一箱砂糖橘！！🏃'
        : '看吧！！我就说是冤枉我了！！谢谢大仙还我清白！'
    );

    const revealResult: CallerRevealResult = {
      title: hit ? '⚖️ 玄学包青天 · 真相大白！' : '🍊 误判现场 · 强行和解！',
      subtitle: '圣诞橘子失踪案结案',
      hitCount: hit ? 1 : 0,
      totalCount: 1,
      rows: [
        {
          label: '偷橘真凶',
          guessed: c.workingGuess.culpritLabel || '未指认',
          actual: s.culpritLabel,
          hit,
        },
      ],
      reactionLine: reaction,
      rewardNote,
    };
    c.revealResult = revealResult;
    this.callerSpeak(reaction, hit ? 'shocked' : 'laughing');
    this.cb.onCallerReveal({ ...c }, revealResult);
    this.saveSnapshot();
  }

  // --- Act 7 -> Act 8: Launch Interactive Christmas Journey! ---

  public launchChristmasJourney(destinationName: string, preferredStart: JourneyStopId = 'alps'): void {
    if (this.activeCaller?.id === 'tandaoyou') {
      this.activeCaller.finaleStep = 'done';
      this.activeCaller.resolved = true;
    }

    // Build 3-stop route ALWAYS culminating in Swiss Alps Aurora climax!
    const route: JourneyStopId[] =
      preferredStart === 'london'
        ? ['london', 'la', 'alps']
        : ['la', 'london', 'alps'];

    this.stats.chosenWishCity = destinationName;
    this.stats.finaleChapter = {
      unlocked: true,
      selfDivinationDone: true,
      journeyCompleted: false,
      signedOff: false,
      selectedDestination: destinationName,
      selectedScene: 'alps_finale',
      readyForFutureChapters: true,
    };
    this.stats.phase = 'act8_journey';
    this.addTitle('2026圣诞封神大仙');

    // Surge to iconic 88.8w as we embark on the Christmas Special Journey!
    this.stats.heat = 100;
    this.stats.viewers = Math.max(this.stats.viewers, 888000);
    this.stats.peakViewers = Math.max(this.stats.peakViewers, 888000);
    this.stats.likes += 6666;
    this.cb.onStatsChange({ ...this.stats });

    this.journey = {
      active: true,
      route,
      stepIndex: 0,
      interactedStops: [],
      postcards: [],
      completed: false,
      customWishText:
        !['瑞士 · 阿尔卑斯山', '洛杉矶 · 落日晚风', '伦敦 · 星夜灯火'].includes(destinationName)
          ? destinationName
          : undefined,
    };

    // Hang up caller PiP cleanly before full-screen journey transition
    if (this.activeCaller) {
      if (!this.completedCallers.has(this.activeCaller.id)) {
        this.completedCallers.add(this.activeCaller.id);
        this.stats.callersHandled++;
      }
      this.activeCaller = null;
      this.cb.onActiveCallerChange(null);
    }

    this.cb.onSound('christmas');
    this.cb.onDaxianReact(
      'celebrate',
      `大仙自算大吉！！${destinationName} 远行签已生效——移动玄学外景信号车，出发！！✈️🎄`,
      3.4
    );
    this.saveSnapshot();

    this.schedule(850, () => {
      this.cb.onStartJourney(structuredClone(this.journey), structuredClone(this.tan.state));
    });
  }

  // --- Act 9: Return to Studio & Formal Sign-Off! ---

  public completeChristmasJourney(finalJourney: JourneyState): void {
    this.journey = { ...structuredClone(finalJourney), active: false, completed: true };
    this.stats.finaleChapter.journeyCompleted = true;
    this.stats.phase = 'act9_signoff';
    this.finaleCakeActive = true;
    this.windowScene = 'alps_finale';
    this.stats.heat = 100;
    this.stats.viewers = Math.max(this.stats.viewers, 888000);
    this.stats.peakViewers = Math.max(this.stats.peakViewers, 888000);
    this.stats.likes += 3333;

    this.cb.onWindowChange('alps_finale', true);
    this.cb.onFinaleCakeChange(true);
    this.cb.onStatsChange({ ...this.stats });
    this.cb.onSound('christmas');

    this.cb.onDaxianReact(
      'celebrate',
      '回到直播间啦！窗外还留着阿尔卑斯极光，桌上热腾腾的圣诞蛋糕也摆好了！88.8w 老铁圣诞快乐！🎂🎄',
      5.0
    );

    this.sendVirtualGift('谭道友', 'cake', '一对一圣诞蛋糕', '2026圣诞快乐！大仙先吃第一口！', 0);
    this.schedule(1100, () => {
      this.sendVirtualGift('谭道友', 'rocket', '圣诞收官超级火箭', '感谢大仙一整晚的神算、行规与笑点！', 0);
    });

    // ONLY return callers that the player ACTUALLY interacted with (zero continuity bugs!)
    let delay = 2000;
    if (this.completedCallers.has('fish')) {
      this.schedule(delay, () => {
        this.pushChat({
          sender: '小鱼干不加辣',
          badge: '返场',
          badgeType: 'callback',
          text: '圣诞快乐大仙！！从磨砂盲猜笑到雪山极光，2026 最上头的直播间没有之一！🎄❤️',
        });
      });
      delay += 850;
    }
    if (this.completedCallers.has('bicker')) {
      this.schedule(delay, () => {
        this.pushChat({
          sender: '熬夜冠军小王',
          badge: '返场',
          badgeType: 'callback',
          text: '我跟室友买了一箱砂糖橘和好啦！祝大仙和谭道友圣诞快乐！🍊✨',
        });
      });
      delay += 850;
    }
    if (this.completedCallers.has('skeptic')) {
      this.schedule(delay, () => {
        this.pushChat({
          sender: '量子算命学',
          badge: '返场',
          badgeType: 'callback',
          text: '我代表物理学宣布：今晚笑死了大仙赢麻了！2027 继续来踢馆！🔬🎄',
        });
      });
    }

    this.schedule(2600, () => {
      this.showSignOffCue();
      this.saveSnapshot();
    });
  }

  private showSignOffCue(): void {
    this.cb.onCueCard({
      id: 'cue-act9-signoff',
      from: '圣诞收官 · 正式下播',
      text: '外景旅程已圆满收官！点击正式下播生成你的 2026 圣诞纪念海报！',
      actionLabel: '🎄 正式下播',
      onAction: () => this.performFormalSignOff(),
    });
  }

  public performFormalSignOff(): void {
    this.stats.finaleChapter.signedOff = true;
    this.stats.phase = 'endless';
    this.cb.onCueCard(null);
    this.cb.onSound('christmas');
    this.cb.onDaxianReact(
      'celebrate',
      '笑死了大仙 2026 圣诞特别场正式下播留念！愿你 2027 平安顺遂、自由开心、天天发大财！🎄✨',
      4.5
    );
    this.tan.say('直播归档完成！纪念海报、今晚名场面和三站圣诞邮戳全帮您打包好了，随时也能切回自由加场继续嗨！');
    this.saveSnapshot();
    this.cb.onShowSouvenir();
  }
}
