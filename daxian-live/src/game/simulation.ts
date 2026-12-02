import {
  ActiveCallerState,
  ActivePiggyState,
  BroadcastChronicle,
  BroadcastPhase,
  BroadcastStats,
  CallerId,
  CallerRequest,
  CallerRevealResult,
  ChatMessage,
  ChronicleSouvenir,
  CueCard,
  DaxianMood,
  DirectorMilestoneFlags,
  EmptyRevealPromptData,
  FortuneStick,
  GiftBanner,
  GiftType,
  JourneyState,
  JourneyStopId,
  PersistedLiveSave,
  PropChainEventId,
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
  ParsedUtterance,
  extractUnscriptedItemGuess,
  parsePlayerUtterance,
} from './nlp';
import {
  LLMStructuredAssist,
  tryOptionalStructuredAssist,
  tryOptionalVirtualCallerReply,
} from './aiAdapter';
import { TanDaoyouEngine } from './tanEngine';

const SAVE_KEY = 'daxian_2026_live_save_v4';

export function loadSavedBroadcast(): PersistedLiveSave | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedLiveSave;
    if (parsed?.version !== 4 || !parsed.stats || !parsed.tan || !parsed.chronicle) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearSavedBroadcast(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
    localStorage.removeItem('daxian_2026_live_save_v3');
    localStorage.removeItem('daxian_2026_live_save_v2');
  } catch {}
}

export function createInitialJourneyState(): JourneyState {
  return {
    active: false,
    route: ['la', 'london', 'swiss_town', 'alps'],
    stepIndex: 0,
    interactedStops: [],
    postcards: [],
    completed: false,
  };
}

export function createInitialChronicle(): BroadcastChronicle {
  return {
    drawnTalismans: [],
    callerRecords: [],
    piggyRecords: [],
    rulesCreated: [],
    tanActions: [],
    propChainEvents: [],
    journeySouvenirs: [],
    classicMoments: [],
    easter0617Found: false,
    treeFixedCount: 0,
    cakeSlicesShared: 0,
  };
}

export function createInitialFlags(): DirectorMilestoneFlags {
  return {
    act1ShookStick: false,
    act2FirstCallDone: false,
    act3SkepticDone: false,
    act4TanExposed: false,
    act5PiggyDone: false,
    act6BickerDone: false,
    act6RuleStormDone: false,
    act7TalismanDone: false,
    act7SnowDone: false,
    act8FinaleUnlocked: false,
    rocketHitTreeFired: false,
    piggyDumplingFired: false,
    feeStormFired: false,
    talismanDoubtFired: false,
    snowPromptFired: false,
    tanBlindQueued: false,
    tanPiggyQueued: false,
    tanFinaleQueued: false,
  };
}

export interface SimCallbacks {
  onChat: (msg: ChatMessage) => void;
  onJoinNotice: (text: string) => void;
  onGift: (banner: GiftBanner) => void;
  onStatsChange: (stats: BroadcastStats) => void;
  onTanStateChange: (tan: TanState) => void;
  onWindowChange: (scene: WindowScene, instant?: boolean) => void;
  onFinaleCakeChange: (active: boolean, cut?: boolean) => void;
  onTreeTiltedChange: (tilted: boolean) => void;
  onPiggyDumplingHeist: () => void;
  onHighlightProp: (prop: PropId | null) => void;
  onDaxianReact: (mood: DaxianMood, caption?: string, duration?: number) => void;
  onLikesBurst: (count: number) => void;
  onCallerQueueChange: (queue: CallerRequest[], latestToast: CallerRequest | null) => void;
  onActiveCallerChange: (caller: ActiveCallerState | null) => void;
  onCallerReveal: (caller: ActiveCallerState, result: CallerRevealResult) => void;
  onEmptyRevealPrompt: (prompt: EmptyRevealPromptData) => void;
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
  public cb: SimCallbacks;
  public tan: TanDaoyouEngine;
  public chronicle: BroadcastChronicle = createInitialChronicle();
  public flags: DirectorMilestoneFlags = createInitialFlags();
  public journey: JourneyState = createInitialJourneyState();

  private running = false;
  private timers: number[] = [];
  private banterIdx = 0;
  private regularPool: CallerRequest[] = [];
  private waitingQueue: CallerRequest[] = [];
  private completedCallers = new Set<CallerId>();
  private activeCaller: ActiveCallerState | null = null;
  private activePiggy: ActivePiggyState | null = null;
  private pausedPiggy: ActivePiggyState | null = null;
  private windowScene: WindowScene = 'rain';
  private signMode: SignMode = 0;
  private finaleCakeActive = false;
  private cakeCut = false;
  private treeTilted = false;
  private lastPlayerActivity = Date.now();
  private lastGuideIssuedAt = Date.now();
  private currentGuideId: string | null = null;
  private lastInputSig = '';
  private lastInputAt = 0;
  private msgSeq = 0;
  private recentChats: ChatMessage[] = [];
  private recentAmbientTexts: string[] = [];
  private pendingBridgeTimer: number | null = null;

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
      permanentWorldUnlocked: false,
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
        onTanActionRecorded: (action, summary) => {
          this.chronicle.tanActions.push({ action, summary, timestamp: Date.now() });
          this.recordChronicleMoment(summary);
          if (action === 'new_rule') {
            const latest = this.tan.state.customRules[this.tan.state.customRules.length - 1];
            if (latest && !this.chronicle.rulesCreated.includes(latest)) {
              this.chronicle.rulesCreated.push(latest);
            }
          }
          if (action === 'talisman_seal' && this.chronicle.drawnTalismans.length > 0) {
            this.chronicle.drawnTalismans[this.chronicle.drawnTalismans.length - 1].slappedOnTan = true;
          }
          // Resolving Tan's mischief completes Act 6 rule storm if we're in Act 6!
          if (
            this.flags.act6BickerDone &&
            !this.flags.act6RuleStormDone &&
            action !== 'unmute' &&
            action !== 'restore_mod'
          ) {
            this.flags.act6RuleStormDone = true;
            this.stats.ruleEnforced = true;
          }
          this.evaluatePhaseProgression();
          if (!this.activeCaller && !this.tan.state.activeViolation) {
            this.scheduleBridge(1600, () => {
              if (!this.activeCaller && !this.tan.state.activeViolation) {
                this.syncDirectorGuide(true);
              }
            });
          }
          this.saveSnapshot();
        },
        onDumplingFine: () => {
          this.triggerPiggyDumplingChain();
        },
      },
      restoredTan
    );
  }

  public isTanCallerId(id: CallerId): boolean {
    return id === 'tan_blind_test' || id === 'tan_piggy_duel' || id === 'tandaoyou';
  }

  public getPausedPiggy(): ActivePiggyState | null {
    return this.pausedPiggy ? structuredClone(this.pausedPiggy) : null;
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
      this.cakeCut = !!restored.cakeCut;
      this.treeTilted = !!restored.treeTilted;
      this.completedCallers = new Set(restored.completedCallers || []);
      this.chronicle = restored.chronicle
        ? structuredClone(restored.chronicle)
        : createInitialChronicle();
      this.flags = restored.flags ? { ...createInitialFlags(), ...restored.flags } : createInitialFlags();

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
      this.pausedPiggy = restored.pausedPiggy ? structuredClone(restored.pausedPiggy) : null;
      this.journey = restored.journey
        ? structuredClone(restored.journey)
        : createInitialJourneyState();

      this.tan.destroy();
      this.tan = this.buildTanEngine(restored.tan);

      this.cb.onWindowChange(this.windowScene, true);
      this.cb.onSignModeChange(this.signMode);
      this.cb.onFinaleCakeChange(this.finaleCakeActive, this.cakeCut);
      this.cb.onTreeTiltedChange(this.treeTilted);
      this.cb.onStatsChange({ ...this.stats });
      this.cb.onTanStateChange(structuredClone(this.tan.state));
      this.cb.onSound('live');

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
      } else if (this.stats.phase === 'act10_finale' && !this.stats.finaleChapter.signedOff) {
        this.showSignOffCue();
      } else {
        this.syncDirectorGuide(true);
      }

      this.tan.say(
        `信号秒级接回来了！${this.tan.callDaxian()}，刚才的线索、进度、符纸和黑历史全都原样保住了，咱们接着播！`
      );
      this.cb.onDaxianReact('celebrate', '笑死了大仙信号满血回归！刚才那场接着播！', 3.0);
    } else {
      clearSavedBroadcast();
      this.chronicle = createInitialChronicle();
      this.flags = createInitialFlags();
      this.stats.startedAt = Date.now();
      this.stats.phase = 'act1_opening';
      this.cb.onSound('live');
      this.cb.onWindowChange('rain', true);
      this.cb.onFinaleCakeChange(false, false);
      this.cb.onTreeTiltedChange(false);
      this.cb.onStatsChange({ ...this.stats });
      this.cb.onTanStateChange(structuredClone(this.tan.state));

      // Act 1 Opening Beat: Immediate <30s interactive invitation from Tan Daoyou!
      this.tan.say(
        '大仙晚上好！今晚可是圣诞特别场，我给您准备了几位有意思的观众。先摇支签试试法力，第一位观众马上进场！'
      );
      this.cb.onDaxianReact('celebrate', '各位有缘人圣诞快乐！笑死了大仙今晚正式营业！', 3.4);
      this.cb.onSound('speak');
      this.cb.onLikesBurst(8);

      // Persistent stage-manager cue immediately tells a zero-context player what to do first!
      this.setPersistentGuide({
        id: 'guide-act1-shake',
        from: '谭道友 · 场控',
        text: '先摇支签试试今晚法力吧！第一位观众已经在门外候着了。',
        escalatedText: '点桌面左下角发光的【摇签筒】（或直接点右侧按钮）摇一签热场！',
        actionLabel: '🎋 摇签热场',
        propHint: 'shaker',
        persistent: true,
        onAction: () => {
          this.handleShakeCup(true);
        },
      });

      this.schedule(1800, () => {
        this.emitRandomJoin();
        this.pushViewerChat(0, '前排打卡！圣诞夜来看疯狂兔子大仙算命啦哈哈哈哈');
      });
      this.schedule(4600, () => {
        if (!this.flags.act1ShookStick) {
          this.pushViewerChat(6, '大仙快摇一下签筒！我今晚宵夜吃啥全看这一签了！');
          this.cb.onLikesBurst(4);
        }
      });
    }

    this.tan.startWatchers();

    const chatInterval = window.setInterval(() => {
      if (!this.running || this.journey.active) return;
      this.autonomousChatTick();
    }, 4200);

    const pulseInterval = window.setInterval(() => {
      if (!this.running || this.journey.active) return;
      this.autonomousMetricsTick();
    }, 2600);

    const directorInterval = window.setInterval(() => {
      if (!this.running || this.journey.active) return;
      this.directorBeatTick();
    }, 10000);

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
    if (state && state.active) {
      this.activePiggy = structuredClone(state);
      this.pausedPiggy = structuredClone(state);
    } else if (state && !state.active) {
      // Paused cleanly via ✕ — preserve progress for resuming!
      this.activePiggy = null;
      this.pausedPiggy = structuredClone(state);
    } else {
      this.activePiggy = null;
      this.pausedPiggy = null;
    }
    this.saveSnapshot();
  }

  public handlePiggyOverlayClosed(): void {
    this.lastPlayerActivity = Date.now();
    if (this.chronicle.piggyRecords.length > 0) {
      this.flags.act5PiggyDone = true;
      if (this.activeCaller?.id === 'tan_piggy_duel') {
        this.activeCaller.resolved = true;
        this.cb.onActiveCallerChange({ ...this.activeCaller });
        this.schedule(800, () => {
          if (this.activeCaller?.id === 'tan_piggy_duel') {
            this.hangUpCaller(false, true);
          }
        });
      } else {
        this.evaluatePhaseProgression();
        this.scheduleBridge(950, () => {
          if (!this.activeCaller) this.syncDirectorGuide(true);
        });
      }
    } else if (this.stats.phase === 'act5_piggy_chaos') {
      // Player paused mid-round — update cue to reflect preserved progress!
      this.syncDirectorGuide(false);
    }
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
        version: 4,
        savedAt: Date.now(),
        windowScene: this.windowScene,
        signMode: this.signMode,
        finaleCakeActive: this.finaleCakeActive,
        cakeCut: this.cakeCut,
        treeTilted: this.treeTilted,
        completedCallers: Array.from(this.completedCallers),
        regularPoolIds: this.regularPool.map((c) => c.id),
        waitingQueue: structuredClone(this.waitingQueue),
        activeCaller: this.activeCaller ? structuredClone(this.activeCaller) : null,
        activePiggy: this.activePiggy ? structuredClone(this.activePiggy) : null,
        pausedPiggy: this.pausedPiggy ? structuredClone(this.pausedPiggy) : null,
        journey: structuredClone(this.journey),
        stats: structuredClone(this.stats),
        tan: structuredClone(this.tan.state),
        chronicle: structuredClone(this.chronicle),
        recentChats: this.recentChats.slice(-18),
        flags: { ...this.flags },
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }

  private schedule(ms: number, fn: () => void): number {
    const id = window.setTimeout(() => {
      if (this.running) fn();
    }, ms);
    this.timers.push(id);
    return id;
  }

  private scheduleBridge(ms: number, fn: () => void): void {
    if (this.pendingBridgeTimer !== null) {
      clearTimeout(this.pendingBridgeTimer);
    }
    this.pendingBridgeTimer = this.schedule(ms, () => {
      this.pendingBridgeTimer = null;
      fn();
    });
  }

  private recordPropChainEvent(ev: PropChainEventId): void {
    if (!this.chronicle.propChainEvents.includes(ev)) {
      this.chronicle.propChainEvents.push(ev);
    }
  }

  private recordChronicleMoment(moment: string): void {
    if (!this.chronicle.classicMoments.includes(moment)) {
      this.chronicle.classicMoments.push(moment);
      if (this.chronicle.classicMoments.length > 12) {
        this.chronicle.classicMoments.shift();
      }
    }
  }

  private addTitle(title: string): void {
    if (!this.stats.titles.includes(title)) {
      this.stats.titles.push(title);
      this.cb.onStatsChange({ ...this.stats });
      this.saveSnapshot();
    }
  }

  private bumpHeatAndAudience(heatDelta: number, viewerDelta = 0, likeDelta = 0): void {
    const preFinaleCap =
      this.stats.phase === 'act9_journey' ||
      this.stats.phase === 'act10_finale' ||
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

  // --- Canvas Prop Chain Reactions ---

  public handleRocketHitTree(): void {
    this.treeTilted = true;
    this.recordPropChainEvent('rocket_hit_tree');
    if (!this.flags.rocketHitTreeFired) {
      this.flags.rocketHitTreeFired = true;
      this.recordChronicleMoment('直播间火箭把角落圣诞树撞歪了');
      this.tan.recordMoment('超级火箭一发把圣诞树撞歪了');
      this.schedule(450, () => {
        this.pushViewerChat(14, '卧槽！！刚才那发火箭顺手把大仙身后的圣诞树撞歪了哈哈哈哈🎄💥');
        if (!this.activeCaller && !this.tan.isMuted()) {
          this.tan.say('哎哟！！火箭后坐力太大把圣诞树撞歪啦！大仙点一下右边圣诞树就能把它扶正～');
        }
      });
    }
    this.saveSnapshot();
  }

  public handleStraightenTree(): void {
    this.lastPlayerActivity = Date.now();
    this.treeTilted = false;
    this.chronicle.treeFixedCount++;
    this.recordPropChainEvent('tree_fixed');
    this.cb.onSound('boing');
    this.cb.onDaxianReact('smug', '小场面！本大仙单手扶正圣诞树，风水稳如泰山！', 2.8);
    this.pushViewerChat(0, '哈哈哈哈大仙随手一扶圣诞树弹回来了，节目效果拉满！');
    this.bumpHeatAndAudience(4, 180, 75);
    this.saveSnapshot();
  }

  public triggerPiggyDumplingChain(): void {
    if (this.finaleCakeActive) return;
    this.cb.onPiggyDumplingHeist();
    this.cb.onSound('pig_win');
    this.recordPropChainEvent('piggy_stole_dumpling');
    if (!this.flags.piggyDumplingFired) {
      this.flags.piggyDumplingFired = true;
      this.recordChronicleMoment('桌角小红猪趁机偷叼走了一只热饺子');
      this.tan.recordMoment('小红猪趁乱在供桌上偷叼热饺子');
    }
    this.schedule(550, () => {
      this.cb.onDaxianReact('shock', '喂！！桌角那只小红猪刚跳出来把我的圣诞热饺子偷叼走一只！！', 3.4);
      this.pushViewerChat(5, '哈哈哈哈哈哈供桌小猪成精啦！当着全直播间面偷饺子🥟🐷');
    });
    this.saveSnapshot();
  }

  public handleCakeClick(): void {
    this.lastPlayerActivity = Date.now();
    if (!this.finaleCakeActive) return;
    this.cakeCut = true;
    this.chronicle.cakeSlicesShared++;
    this.recordPropChainEvent('cake_shared');
    this.cb.onSound('christmas');
    this.addTitle('免费一对一吃蛋糕');
    this.recordChronicleMoment('圣诞收官在直播间免费一对一吃蛋糕');

    if (this.chronicle.cakeSlicesShared === 1) {
      this.cb.onDaxianReact(
        'celebrate',
        '圣诞蛋糕切开啦！！第一块免费一对一请屏幕前的你，2026 圣诞快乐！🎂✨',
        4.2
      );
      this.tan.say('哈哈哈哈“免费一对一吃蛋糕”终极福利正式兑现！大仙先吃第一口，准备好随时点上方【正式下播】生成专属纪念海报！');
      this.pushViewerChat(12, '切蛋糕啦！！🎂 祝大仙和屏幕前的你 2026 圣诞快乐！！');
    } else {
      this.cb.onDaxianReact(
        'laugh',
        `再切第 ${this.chronicle.cakeSlicesShared} 块蛋糕！大仙也要吃饭，今天热量全免单！🎂`,
        3.2
      );
      this.pushViewerChat(14, '哈哈哈哈大仙炫蛋糕停不下来了！圣诞夜就是要吃甜的！');
    }
    this.bumpHeatAndAudience(5, 0, 260);
    // Keep sign-off CTA rock-solid and visible!
    if (this.stats.phase === 'act10_finale' && !this.stats.finaleChapter.signedOff) {
      this.showSignOffCue();
    }
    this.saveSnapshot();
  }

  // --- Persistent Stage-Manager Guidance (Tan Daoyou) ---

  private setPersistentGuide(card: CueCard | null): void {
    if (!card) {
      this.currentGuideId = null;
      this.cb.onCueCard(null);
      this.cb.onHighlightProp(null);
      return;
    }
    this.currentGuideId = card.id;
    this.lastGuideIssuedAt = Date.now();
    this.cb.onCueCard({ ...card, createdAt: this.lastGuideIssuedAt });
    this.cb.onHighlightProp(card.propHint ?? null);
  }

  /**
   * Synchronizes the 10-Act Director state and guarantees the player ALWAYS knows
   * what is happening & what can be done next — via Tan Daoyou, never a task panel!
   */
  public evaluatePhaseProgression(): void {
    const f = this.flags;
    // Sync milestones from real chronicle (respects early free exploration!)
    if (this.stats.sticksShaken > 0) f.act1ShookStick = true;
    if (this.chronicle.piggyRecords.length > 0) f.act5PiggyDone = true;
    if (this.chronicle.drawnTalismans.length > 0) f.act7TalismanDone = true;
    if (this.stats.rainStopped) f.act7SnowDone = true;
    if (this.chronicle.rulesCreated.length > 0 || this.chronicle.tanActions.length > 0) {
      if (f.act6BickerDone) f.act6RuleStormDone = true;
    }

    let nextPhase: BroadcastPhase = this.stats.phase;

    if (this.stats.finaleChapter.signedOff) {
      nextPhase = 'endless';
    } else if (this.stats.finaleChapter.journeyCompleted) {
      nextPhase = 'act10_finale';
    } else if (this.journey.active) {
      nextPhase = 'act9_journey';
    } else if (f.act7TalismanDone && f.act7SnowDone && f.act6RuleStormDone) {
      nextPhase = 'act8_self_divine';
      if (!f.act8FinaleUnlocked) {
        f.act8FinaleUnlocked = true;
        this.stats.finaleChapter.unlocked = true;
        this.cb.onFinaleReady();
      }
    } else if (f.act6RuleStormDone) {
      nextPhase = 'act7_talisman_snow';
    } else if (f.act5PiggyDone) {
      nextPhase = 'act6_case_and_rules';
    } else if (f.act4TanExposed) {
      nextPhase = 'act5_piggy_chaos';
    } else if (f.act3SkepticDone) {
      nextPhase = 'act4_tan_expose';
    } else if (f.act2FirstCallDone) {
      nextPhase = 'act3_challenge';
    } else if (f.act1ShookStick || this.activeCaller?.id === 'fish') {
      nextPhase = 'act2_first_call';
    } else {
      nextPhase = 'act1_opening';
    }

    this.stats.phase = nextPhase;
    this.cb.onStatsChange({ ...this.stats });
  }

  /**
   * Ensures EVERY idle gap or completed beat has a crisp, natural Tan Daoyou bridge
   * (zero dead ends, zero aimless idle studio!).
   */
  public syncDirectorGuide(announce = false): void {
    if (!this.running || this.journey.active) return;
    this.evaluatePhaseProgression();

    // Act 10 Sign-Off: NEVER overwrite with other guides/callers/violations!
    if (this.stats.phase === 'act10_finale' && !this.stats.finaleChapter.signedOff) {
      this.showSignOffCue();
      return;
    }
    if (this.stats.phase === 'endless') {
      this.cb.onHighlightProp(null);
      return;
    }

    // Active caller guidance (First Call seamless tutorial!)
    if (this.activeCaller) {
      this.cb.onHighlightProp(null);
      if (this.activeCaller.id === 'fish' && !this.activeCaller.resolved) {
        const hasGuess = this.hasAnyWorkingGuess(this.activeCaller);
        if (!hasGuess && this.activeCaller.discoveredClues.length === 0) {
          this.setPersistentGuide({
            id: 'guide-fish-step1',
            from: '谭道友 · 场控',
            text: '大仙不先打探一下情况？点下方线索问题，或直接打字提问/盲猜都行！',
            escalatedText: '比如问“靠着什么家具”，或直接打字“我猜穿红色毛衣”试试看～',
            persistent: true,
          });
        } else if (!hasGuess) {
          this.setPersistentGuide({
            id: 'guide-fish-step2',
            from: '谭道友 · 场控',
            text: '套到线索啦！直接打字说出你的猜测（姿势/朝向/颜色猜哪项都行），随时还能改口！',
            escalatedText: '实在拿不准就凭直觉蒙一个，比如“我猜盘腿、穿浅色”～',
            persistent: true,
          });
        } else {
          this.setPersistentGuide({
            id: 'guide-fish-step3',
            from: '谭道友 · 场控',
            text: '系统帮你把猜测记在下面啦！想改口直接说，觉得稳了就点右上角【揭晓】关磨砂！',
            persistent: true,
          });
        }
      } else {
        this.setPersistentGuide(null);
      }
      return;
    }

    const p = this.stats.phase;
    const f = this.flags;

    if (p === 'act1_opening') {
      this.setPersistentGuide({
        id: 'guide-act1-shake',
        from: '谭道友 · 场控',
        text: '先摇支签试试今晚法力吧！第一位观众已经在门外候着了。',
        escalatedText: '点桌面左下角发光的【摇签筒】或直接点右侧按钮摇签热场！',
        actionLabel: '🎋 摇签热场',
        propHint: 'shaker',
        persistent: true,
        onAction: () => this.handleShakeCup(true),
      });
      return;
    }

    if (p === 'act2_first_call') {
      this.ensureCallerQueued('fish', announce);
      this.setPersistentGuide({
        id: 'guide-act2-fish',
        from: '谭道友 · 场控',
        text: '来生意了！小鱼干开着磨砂镜头来考大仙法力，接麦露一手？',
        escalatedText: '点右侧【接麦小鱼干】开启今晚第一场隔屏盲猜！',
        actionLabel: '🎙️ 接麦小鱼干',
        persistent: true,
        onAction: () => this.acceptCaller('fish'),
      });
      return;
    }

    if (p === 'act3_challenge') {
      this.ensureCallerQueued('skeptic', announce);
      this.setPersistentGuide({
        id: 'guide-act3-skeptic',
        from: '谭道友 · 场控',
        text: '理科生【量子算命学】举着不锈钢暗盒来踢馆啦，严格只给 3 次追问，接不接？',
        escalatedText: '点【接麦踢馆】跟理科生过两招，猜对直接爆超级火箭！',
        actionLabel: '🎙️ 接麦踢馆',
        persistent: true,
        onAction: () => this.acceptCaller('skeptic'),
      });
      return;
    }

    if (p === 'act4_tan_expose') {
      if (!this.completedCallers.has('tan_blind_test')) {
        this.ensureCallerQueued('tan_blind_test', announce);
        if (announce && !this.tan.isMuted()) {
          const roast =
            this.tan.state.memory.daxianMisses > 0
              ? `哈哈刚才几场我都记小本本啦！光给路人算不算真本事，大仙敢不敢接我的麦考考我？`
              : `哟大仙手气这么旺？别忘了上次“六选五精准避开小红猪”的传奇战绩！我亲自上麦摸底考！`;
          this.tan.say(roast);
        }
        this.setPersistentGuide({
          id: 'guide-act4-tan',
          from: '谭道友 · 场控',
          text: '光给路人算不算本事！本首席测试员亲自申请上麦，大仙敢接吗？',
          escalatedText: '点【接谭道友麦】来一场正面交锋，顺便算算旧账！',
          actionLabel: '🎙️ 接谭道友麦',
          persistent: true,
          onAction: () => this.acceptCaller('tan_blind_test'),
        });
      } else {
        f.act4TanExposed = true;
        this.evaluatePhaseProgression();
        this.syncDirectorGuide(announce);
      }
      return;
    }

    if (p === 'act5_piggy_chaos') {
      const hasPaused = !!this.pausedPiggy;
      if (announce && !hasPaused && !this.tan.isMuted()) {
        this.tan.say(
          '既然聊到历史名场面了——六个红金盲盒我已经亲手锁死！大仙点桌角【猜猪猪】来战《每日猜猪》小红猪和柠檬猪吧！'
        );
      }
      this.setPersistentGuide({
        id: 'guide-act5-piggy',
        from: '谭道友 · 场控',
        text: hasPaused
          ? '刚才那局《每日猜猪》进度还替您留着呢，要不要接着把小红猪揪出来？'
          : '经典黑历史重现时刻！六个红金盲盒已锁死，来战《每日猜猪》？',
        escalatedText: '点桌角发光的【猜猪猪】或直接点右侧按钮开盒！',
        actionLabel: hasPaused ? '🐷 继续猜猪' : '🐷 开启每日猜猪',
        propHint: 'piggy',
        persistent: true,
        onAction: () => this.cb.onRequestPiggyGame(this.pausedPiggy),
      });
      return;
    }

    if (p === 'act6_case_and_rules') {
      if (!f.act6BickerDone) {
        this.ensureCallerQueued('bicker', announce);
        this.setPersistentGuide({
          id: 'guide-act6-bicker',
          from: '谭道友 · 场控',
          text: '公屏吵起来了！小王的圣诞橘子神秘失踪，室友在弹幕疯狂狡辩，快接麦断案！',
          escalatedText: '点【接麦断案】帮小王查出偷橘真凶（小心有干扰线索哦）！',
          actionLabel: '🍊 接麦断案',
          persistent: true,
          onAction: () => this.acceptCaller('bicker'),
        });
        return;
      }
      if (!f.act6RuleStormDone) {
        if (!this.tan.state.activeViolation) {
          if (this.tan.isMuted()) {
            // Unmute briefly or mark resolved if player already muted Tan
            f.act6RuleStormDone = true;
            this.evaluatePhaseProgression();
            this.syncDirectorGuide(announce);
            return;
          }
          const kind = this.chronicle.rulesCreated.length > 0 ? 'rule_loophole' : 'split_daoyou';
          this.tan.triggerMischief(kind);
        }
        this.setPersistentGuide({
          id: 'guide-act6-rules',
          from: '直播间突发 · 行规风波',
          text: '谭道友又在卡漏洞拆台！快在上方处置他，或定一条新行规治治他！',
          persistent: true,
        });
        return;
      }
    }

    if (p === 'act7_talisman_snow') {
      if (!f.act7TalismanDone) {
        if (announce && !this.tan.isMuted()) {
          this.tan.say('行行行大仙威武！不过听说您亲笔写的符特别帅，公屏全想看您现场挥毫一张镇场符！');
        }
        this.setPersistentGuide({
          id: 'guide-act7-brush',
          from: '谭道友 · 场控',
          text: '公屏都在刷求赐墨宝！点桌上【写符】亲自执笔写一张，画完还能顺手贴我脑门😏',
          escalatedText: '点桌上发光的【写符】画一张专属灵符吧，待会还有大用处！',
          actionLabel: '🖌️ 亲自写符',
          propHint: 'brush',
          persistent: true,
          onAction: () => this.cb.onRequestTalismanDraw('normal'),
        });
        return;
      }
      if (!f.act7SnowDone) {
        if (!f.snowPromptFired) {
          f.snowPromptFired = true;
          this.pushViewerChat(10, '等等大仙！窗外圣诞夜的雨怎么越下越大了🌧️ 您快算算这雨停不停，揉揉水晶球看风水呗！');
        }
        this.setPersistentGuide({
          id: 'guide-act7-snow',
          from: '谭道友 · 场控',
          text: '等等，你看看窗外雨是不是不太对劲？说一句预测雨停，或揉揉【水晶球】试试仙术！',
          escalatedText: '揉一揉桌上发光的【水晶球】或直接发话“这雨现在就停下雪”！',
          actionLabel: '🔮 揉水晶球唤初雪',
          propHint: 'crystal',
          persistent: true,
          onAction: () => this.handleCrystalCharged(),
        });
        return;
      }
    }

    if (p === 'act8_self_divine') {
      this.ensureCallerQueued('tandaoyou', announce);
      if (announce && !this.tan.isMuted() && !f.tanFinaleQueued) {
        f.tanFinaleQueued = true;
        this.tan.say(
          `初雪落下来了，今晚这气氛绝了！${this.tan.callDaxian()}，替别人算了一整晚，压轴这一卦——接我的麦，给自己算一趟圣诞远行吧？`
        );
      }
      this.setPersistentGuide({
        id: 'guide-act8-finale',
        from: '谭道友 · 圣诞压轴',
        text: '大仙，替大家算了一整晚，压轴这一卦给自己算一趟圣诞远行、试试传送术？',
        escalatedText: '点右侧【开启压轴自算】接谭道友上麦，选好目的地咱们立刻出发！',
        actionLabel: '🎄 压轴自算远行',
        persistent: true,
        onAction: () => this.acceptCaller('tandaoyou'),
      });
    }
  }

  private ensureCallerQueued(id: CallerId, announce: boolean): void {
    if (this.waitingQueue.some((c) => c.id === id)) return;
    const req =
      id === 'tan_blind_test'
        ? TAN_BLIND_REQUEST
        : id === 'tan_piggy_duel'
        ? TAN_PIGGY_REQUEST
        : id === 'tandaoyou'
        ? TAN_FINALE_REQUEST
        : REGULAR_CALLERS.find((c) => c.id === id);
    if (!req) return;

    this.waitingQueue.unshift(req);
    this.cb.onSound('mic');
    this.cb.onCallerQueueChange([...this.waitingQueue], req);
    if (announce && !this.isTanCallerId(id)) {
      this.pushChat({
        sender: req.name,
        badge: '求连麦',
        badgeType: 'caller',
        text: `大仙看看我！${req.teaser}`,
      });
    }
    this.saveSnapshot();
  }

  private autonomousMetricsTick(): void {
    const idleSec = (Date.now() - this.lastPlayerActivity) / 1000;
    const isClimax =
      this.stats.phase === 'endless' ||
      this.stats.phase === 'act10_finale' ||
      this.stats.finaleChapter.journeyCompleted;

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
    if (this.activeCaller) {
      if (Math.random() < 0.72) return;
      const line = this.pickNonRepeatingAmbient(AMBIENT_LINES_CALLER_REACTION);
      this.pushViewerChat(Math.floor(Math.random() * VIEWERS.length), line);
      return;
    }

    const roll = Math.random();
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
              if (chain.weather === 'rain' && this.windowScene !== 'rain') return;
              this.pushViewerChat(step.who, step.text);
            }
          });
        });
        return;
      }
    }

    if (roll < 0.29 && this.stats.phase !== 'act10_finale') {
      const v = VIEWERS[Math.floor(Math.random() * VIEWERS.length)];
      if (this.signMode === 1) {
        this.sendVirtualGift(v.name, 'koi', '清高转运锦鲤', '大仙莫着俗钱，那我送条清高锦鲤！', 180);
      } else if (this.signMode === 2) {
        this.sendVirtualGift(v.name, 'ingot', '干饭加鸡腿元宝', '大仙也要吃饭，今天加个大鸡腿！', 220);
      } else {
        this.sendVirtualGift(v.name, 'piggy_balloon', '小红猪热气球', '祝大仙今晚百猜百中！', 200);
      }
      return;
    }

    let pool: string[];
    if (this.tan.isMuted() && Math.random() < 0.45) {
      pool = AMBIENT_LINES_TAN_MUTED;
    } else if (this.tan.isSealed() && Math.random() < 0.45) {
      pool = AMBIENT_LINES_TAN_SEALED;
    } else if (
      this.windowScene === 'alps_finale' ||
      this.stats.phase === 'act10_finale' ||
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

  private directorBeatTick(): void {
    this.evaluatePhaseProgression();

    // CRITICAL FIX: Never disrupt Act 10 Sign-Off with extra callers, violations, or idle nudges!
    if (this.stats.phase === 'act10_finale' && !this.stats.finaleChapter.signedOff) {
      this.showSignOffCue();
      return;
    }

    // Progressive clarity: if player stays silent for 22s on a persistent guide, escalate gently!
    const idleSec = (Date.now() - this.lastPlayerActivity) / 1000;
    if (idleSec >= 22 && this.currentGuideId && !this.activeCaller) {
      this.syncDirectorGuide(false);
    }

    // In endless post-game mode, keep optional bonus callers (worker/traveler/veteran) available
    if (this.stats.phase === 'endless' && !this.activeCaller && this.waitingQueue.length < 2) {
      this.enqueueEndlessBonusCaller();
    }
  }

  private enqueueEndlessBonusCaller(): void {
    const optionalOrder: CallerId[] = ['worker', 'traveler', 'veteran', 'fish', 'skeptic', 'bicker'];
    const nextId = optionalOrder.find(
      (id) => !this.completedCallers.has(id) && !this.waitingQueue.some((w) => w.id === id)
    );
    const pick =
      (nextId && REGULAR_CALLERS.find((c) => c.id === nextId)) ||
      REGULAR_CALLERS[Math.floor(Math.random() * REGULAR_CALLERS.length)];
    if (pick && !this.waitingQueue.some((w) => w.id === pick.id)) {
      this.waitingQueue.push({
        ...pick,
        teaser: this.completedCallers.has(pick.id) ? `【自由加场新题】${pick.teaser}` : pick.teaser,
      });
      this.cb.onCallerQueueChange([...this.waitingQueue], this.waitingQueue[0]);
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
        this.tan.say('诶？？连我谭道友的麦都先晾着？行，我先在公屏候着，随时点上方或【候麦】唤我！😂');
      });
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
    this.setPersistentGuide(null);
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
          '大仙晚上好！我开着防偷看磨砂镜呢！您可以随便打听线索，也可以直接凭直觉猜我的【姿势】【朝向】和【衣服颜色】，猜哪项都行！',
        turns: 0,
        probesUsed: 0,
        resolved: false,
        workingGuess: {},
        eliminated: [],
        discoveredClues: [],
        askedTopics: [],
        bucketDepth: {},
        fishSecret: secret,
      };
    } else if (id === 'tan_blind_test') {
      const secret = rollTanBlindSecret();
      this.tan.state.memory.tanChallengesIssued++;
      state = {
        id,
        name: '谭道友',
        tag: '首席测试 · 真盲猜考',
        mood: 'smug',
        blurred: true,
        sealedSecretLabel: '🔒 姿势/方向/动作已锁',
        secretRevealed: false,
        talismanSlappedUrl: this.tan.isSealed()
          ? this.tan.state.sealedTalismanUrl || undefined
          : undefined,
        speakingUntil: Date.now() + 3600,
        lastLine: `${this.tan.callDaxian()}！刚才路人不算难，我拉上磨砂镜考真本事：我现在【啥姿势】、【朝东南西北哪边】、【手里在干嘛】已锁死！我可不会轻易漏口风，凭大仙直觉猜吧！`,
        turns: 0,
        probesUsed: 0,
        resolved: false,
        workingGuess: {},
        eliminated: [],
        discoveredClues: [],
        askedTopics: [],
        bucketDepth: {},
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
        lastLine: `${this.tan.callDaxian()}！今晚《每日猜猪》我亲自坐庄！六个红金盲盒已锁死——请大仙凭直觉开翻吧！`,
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
          '哼，我是理科生！我手里这只不锈钢暗盒藏着一样东西（不一定能吃喝）。严格只给大仙 3 次追问机会，猜啥都行，猜中立刻刷超级火箭！',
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
        tag: '推理断案 · 橘子失踪案',
        mood: 'curious',
        blurred: false,
        sealedSecretLabel: '🔒 偷橘真凶已锁定',
        secretRevealed: false,
        speakingUntil: Date.now() + 3600,
        lastLine:
          '大仙给我做主！！我留着过圣诞的最后一颗大橘子神秘失踪了！室友【物理课代表路过】就在公屏狡辩！您可以交叉盘问位置、时间线、窗户、垃圾桶和气味，断一断到底是室友、我自己梦游，还是窗台野猫？',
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
          ? '听说大仙今晚牌子写着“莫着俗钱”，但我实在心慌，还是塞个元宝求安心！'
          : this.signMode === 2
          ? '看到大仙牌子写着“大仙要吃饭”太真实了，先奉上加鸡腿俗钱！'
          : '牌子写着不准不要钱，那我先交个诚意俗钱押金！';
      state = {
        id,
        name: req.name,
        tag: '未来预测 · 延时开奖',
        mood: 'happy',
        blurred: false,
        sealedSecretLabel: '🔒 抽奖结果后台已锁',
        secretRevealed: false,
        speakingUntil: Date.now() + 3500,
        lastLine: `大仙救命！公司圣诞抽奖马上开奖！${feeComment} 您可以先问我有哪些奖品，再帮我断个吉凶！`,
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
          '大仙晚上好！我攒了一趟难得的假期，纠结飞【洛杉矶】吹晚风、去【伦敦】逛雪夜书店、还是去【瑞士】看雪山星空……没有标准答案，全听您直觉！',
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
        lastLine: `大仙好！${highlight}！我明年打算养一只圆滚滚小猫，请大仙赐一个威震全小区的霸气道号！您随便起，起啥我就叫啥！`,
        turns: 0,
        probesUsed: 0,
        resolved: false,
        workingGuess: {},
        eliminated: [],
        discoveredClues: [],
        askedTopics: [],
      };
    } else {
      const recapLine = this.tan.buildSessionRecapLine();
      state = {
        id: 'tandaoyou',
        name: '谭道友',
        tag: '圣诞压轴 · 大仙自算远行',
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
        ? '哟！谭道友敢亲自上麦考本大仙？放马过来！'
        : id === 'tan_piggy_duel'
        ? '行啊谭道友亲自坐庄猜猪，看本仙破不破你局！'
        : id === 'tandaoyou'
        ? '压轴这一卦给自己算！说说你想带本仙去哪浪！'
        : `连麦接通！${state.name}，把心放平，让笑死了大仙瞧瞧气场！`,
      3.0
    );
    this.cb.onSound('speak');
    this.evaluatePhaseProgression();
    this.syncDirectorGuide(false);
    this.saveSnapshot();

    if (id === 'tan_piggy_duel') {
      this.schedule(1100, () => {
        if (this.activeCaller?.id === 'tan_piggy_duel' && !this.activePiggy?.active) {
          this.cb.onRequestPiggyGame(this.pausedPiggy);
        }
      });
    }
  }

  /**
   * Explicitly skip/forfeit current challenge WITHOUT fabricating a fake miss record!
   */
  public skipCurrentCaller(): void {
    const c = this.activeCaller;
    if (!c || c.resolved) return;
    this.lastPlayerActivity = Date.now();
    c.resolved = true;
    c.skipped = true;
    c.blurred = false;
    c.secretRevealed = false;
    this.chronicle.callerRecords.push({
      callerId: c.id,
      name: c.name,
      outcome: 'skipped',
      summary: `大仙霸气封卦，跳过「${c.name}」本题`,
      timestamp: Date.now(),
    });
    this.cb.onDaxianReact('smug', '本大仙今日随心而算，这题天机太淡，封卦跳过！', 3.0);
    this.callerSpeak('哈哈哈行吧大仙真有个性！那我不耽误下一位有缘人啦，先下麦吃瓜！', 'laughing');
    this.pushViewerChat(14, '哈哈哈哈不算就不算，大仙主打一个随性自由！');
    this.saveSnapshot();
    this.schedule(1400, () => {
      if (this.activeCaller?.id === c.id) {
        this.hangUpCaller(false, true);
      }
    });
  }

  public hangUpCaller(wasKicked = false, autoBridgeNext = false): void {
    if (!this.activeCaller) return;
    this.lastPlayerActivity = Date.now();
    const ended = this.activeCaller;
    this.activeCaller = null;
    this.cb.onActiveCallerChange(null);

    // STRICT: Only advance story milestones & callersHandled if the challenge was actually resolved/skipped!
    const actuallyFinished = ended.resolved || wasKicked;
    if (actuallyFinished && !this.completedCallers.has(ended.id)) {
      this.completedCallers.add(ended.id);
      this.stats.callersHandled++;
    }

    if (actuallyFinished) {
      if (ended.id === 'fish') this.flags.act2FirstCallDone = true;
      if (ended.id === 'skeptic') this.flags.act3SkepticDone = true;
      if (ended.id === 'tan_blind_test') this.flags.act4TanExposed = true;
      if (ended.id === 'bicker') this.flags.act6BickerDone = true;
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
      if (!actuallyFinished) {
        // Player hung up mid-challenge without resolving — put them gently back or invite again
        this.cb.onDaxianReact('idle', '先歇口气！想继续随时点上方提示接着来！', 2.4);
      }
    }

    // Interleaved live comedy & delayed callbacks!
    if (ended.id === 'fish' && actuallyFinished) {
      // Interleave a physical studio comedy moment between Act 2 & Act 3!
      if (!this.flags.feeStormFired && !this.flags.rocketHitTreeFired) {
        this.flags.feeStormFired = true;
        this.recordPropChainEvent('fee_storm');
        this.schedule(900, () => {
          if (this.activeCaller) return;
          this.pushViewerChat(
            2,
            '刚那波太好笑了！不过大仙桌子上写着“不准不要钱”，收了元宝算不算破戒啊？快翻一下牌子看看背面！'
          );
          if (!this.tan.isMuted()) {
            this.tan.say('可以啊大仙，开场第一场就有节目效果！顺便提醒——下位踢馆的理科生已经举手等着了，也可以先翻翻桌上【收费牌】逗逗公屏！');
          }
        });
      }
    } else if (ended.id === 'skeptic' && actuallyFinished) {
      // Brief cameo from optional callers so the room feels alive without forcing extra calls!
      this.schedule(1100, () => {
        if (this.activeCaller) return;
        this.pushChat({
          sender: '钱包在哭',
          badge: '弹幕起哄',
          badgeType: 'vip',
          text: '大仙太绝了！我公司圣诞抽奖快开了，回头在候麦席排着队求大仙开光！',
        });
      });
    } else if (ended.id === 'traveler') {
      const dest = ended.chosenDestination || '瑞士 · 阿尔卑斯山';
      this.schedule(24000, () => {
        if (this.journey.active) return;
        this.pushChat({
          sender: '想逃去过冬',
          badge: '返场回访',
          badgeType: 'callback',
          text: `【明信片返场】大仙！！我听您的话敲定去【${dest}】啦！抬头刚好看见好圆的月亮🌙，谢谢大仙吉言！`,
        });
        this.sendVirtualGift('想逃去过冬', 'snowglobe', '星月雪景球', `从${dest}提前寄来的好运！`, 480);
      });
    } else if (ended.id === 'worker' && ended.workerSecret && ended.resolved) {
      const sec = ended.workerSecret;
      this.schedule(22000, () => {
        if (this.journey.active) return;
        const predictedGood =
          sec.playerPrediction && /中|特等|大奖|稳|休假|发财|必中/.test(sec.playerPrediction);
        const actuallyGood = sec.tier === 'jackpot' || sec.tier === 'mid';
        const hit = (actuallyGood && !!predictedGood) || (!actuallyGood && !predictedGood);
        this.tan.recordPredictionResult(hit, '圣诞抽奖延时开奖');
        this.chronicle.callerRecords.push({
          callerId: 'worker',
          name: '钱包在哭',
          outcome: hit ? 'hit' : 'miss',
          summary: `圣诞抽奖延时开奖：${sec.prize}（${hit ? '神预测' : '搞笑反转'}）`,
          timestamp: Date.now(),
        });

        let reaction = '';
        if (actuallyGood && predictedGood) {
          reaction = `【开奖返场】大仙神了！！刚开奖我真中了【${sec.prize}】！！您嘴开过光吧！！`;
          this.sendVirtualGift('钱包在哭', 'rocket', '超级火箭', '大仙名不虚传！', 720);
          this.addTitle('名不虚传');
        } else if (!actuallyGood && !predictedGood) {
          reaction = `【开奖返场】大仙神预言……我真抽到了【${sec.prize}】😂 还好提前有心理准备！`;
          this.sendVirtualGift('钱包在哭', 'koi', '转运锦鲤', '虽然奖离谱，但大仙算得太准了！', 380);
        } else {
          reaction = `【开奖返场】哈哈哈哈大仙翻车啦！刚刚开奖结果是【${sec.prize}】！按牌子不准不要钱，但我自愿打赏节目效果元宝！`;
          this.sendVirtualGift('钱包在哭', 'ingot', '节目效果元宝', '大仙也要吃饭哈哈哈哈！', 340);
        }
        this.pushChat({
          sender: '钱包在哭',
          badge: '开奖回访',
          badgeType: 'callback',
          text: reaction,
        });
        this.cb.onDaxianReact(hit ? 'celebrate' : 'laugh', '开奖返场啦！公屏快看这波未来预测验证！', 3.4);
      });
    } else if (ended.id === 'veteran' && ended.namedCat) {
      const catName = ended.namedCat;
      this.schedule(22000, () => {
        if (this.journey.active) return;
        this.pushChat({
          sender: '锦鲤转发专业户',
          badge: '返场回访',
          badgeType: 'callback',
          text: `【起名返场】大仙！我把【${catName}】写进备忘录啦，明年领猫回家第一个给您报喜！🐱`,
        });
        this.sendVirtualGift('锦鲤转发专业户', 'koi', '猫神护体锦鲤', `提前代【${catName}】给大仙请安！`, 420);
      });
    }

    // Immediate narrative bridge — NEVER drop player into a silent void!
    const bridgeDelay = autoBridgeNext ? 1400 : 2200;
    this.scheduleBridge(bridgeDelay, () => {
      if (!this.activeCaller && !this.journey.active) {
        this.syncDirectorGuide(true);
      }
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

  public handleShakeCup(fromGuideButton = false): FortuneStick {
    this.lastPlayerActivity = Date.now();
    const wasFirstShake = !this.flags.act1ShookStick;
    this.stats.sticksShaken++;
    this.flags.act1ShookStick = true;
    this.cb.onSound('shaker');
    const stick = FORTUNE_STICKS[Math.floor(Math.random() * FORTUNE_STICKS.length)];

    this.cb.onDaxianReact('divine', `出签！【${stick.rank} · ${stick.title}】——${stick.verse}`, 3.8);
    this.pushChat({
      sender: '笑死了大仙',
      badge: '主播摇签',
      badgeType: 'host',
      isHost: true,
      text: `摇出一支【${stick.rank} · ${stick.title}】：${stick.verse}`,
    });
    this.bumpHeatAndAudience(4, 160, 75);

    if (wasFirstShake && !this.activeCaller) {
      // Seamless <30s -> <90s transition from Act 1 shake to Act 2 first caller!
      this.setPersistentGuide(null);
      this.evaluatePhaseProgression();
      this.schedule(1100, () => {
        this.pushViewerChat(12, `接【${stick.rank}】好运！！${stick.title}必须安排上！`);
      });
      this.scheduleBridge(2100, () => {
        if (!this.activeCaller) {
          this.syncDirectorGuide(true);
        }
      });
    } else if (this.activeCaller && !this.activeCaller.resolved) {
      this.schedule(1100, () => {
        if (!this.activeCaller) return;
        const c = this.activeCaller;
        if (c.id === 'tan_blind_test') {
          this.callerSpeak(`摇出【${stick.title}】？哈哈竹签可不会告诉你我手里正干嘛，继续猜吧！`, 'smug');
        } else if (c.id === 'fish') {
          this.callerSpeak(`哇摇出了【${stick.title}】！那大仙感觉来了没，先猜哪一项呀？`, 'curious');
        } else if (c.id === 'skeptic') {
          this.callerSpeak(`摇签筒没用大仙，直接问我声音气味温度重量或者报答案吧😏`, 'smug');
        } else if (c.id === 'bicker') {
          this.callerSpeak(`【${stick.title}】？！大仙这签是在暗示真凶另有其人还是室友啊！`, 'curious');
        } else if (c.id === 'traveler') {
          this.callerSpeak(`【${stick.title}】听着好治愈！那大仙帮我拍板去哪座城吧？`, 'happy');
        } else if (c.id === 'worker') {
          this.callerSpeak(`【${stick.rank}】！！大仙这签是暗示我抽奖稳了吗？！`, 'happy');
        }
      });
    } else {
      this.schedule(1000, () => {
        this.pushViewerChat(12, `接【${stick.rank}】好运！！${stick.title}必须安排上！`);
      });
    }
    if (fromGuideButton) {
      // Signal studio animation via callback if triggered from cue CTA
      this.cb.onDaxianReact('divine', `摇签出卦：【${stick.rank} · ${stick.title}】！`, 3.4);
    }
    this.saveSnapshot();
    return stick;
  }

  public handleCrystalCharged(): void {
    this.lastPlayerActivity = Date.now();
    this.cb.onSound('crystal');

    if (!this.stats.rainStopped && this.windowScene === 'rain') {
      this.triggerRainStopMagic(this.stats.weatherPrediction === 'chaos_thunder');
      return;
    }

    if (this.activeCaller && !this.activeCaller.resolved) {
      const c = this.activeCaller;
      if (c.crystalUsedOnCaller) {
        this.cb.onDaxianReact('divine', '水晶球刚刚泄过一缕天机啦，剩下的靠本仙直觉！', 2.8);
        return;
      }
      c.crystalUsedOnCaller = true;

      if (c.id === 'fish' && c.fishSecret) {
        const s = c.fishSecret;
        const hint = `水晶球微光闪现：周围偏「${
          s.facingCanon === 'lamp' || s.facingCanon === 'south'
            ? '暖光柔和氛围'
            : s.facingCanon === 'front'
            ? '屏幕微光正照脸'
            : '窗边微凉夜气'
        }」，穿搭气场偏「${
          s.colorCanon === 'red' || s.colorCanon === 'green' ? '醒目鲜明' : '素净沉稳'
        }」！`;
        this.recordClue(c, '水晶球感应', hint);
        this.cb.onDaxianReact('divine', hint, 4.0);
        this.callerSpeak('咦……大仙这水晶球真有点东西啊，居然感应到我屋里的氛围了👀', 'shocked');
      } else if (c.id === 'tan_blind_test' && c.tanBlindSecret) {
        const s = c.tanBlindSecret;
        const hint = `水晶球轻颤：似乎是个「${
          s.facingCanon === 'north' || s.facingCanon === 'south' ? '南北向' : '东西向'
        }」格局，手边隐约有「${
          s.activityCanon === 'sweet_potato' || s.activityCanon === 'milk_tea'
            ? '暖呼呼的小确幸'
            : '细碎小动作'
        }」气场！`;
        this.recordClue(c, '水晶球感应', hint);
        this.cb.onDaxianReact('divine', hint, 4.0);
        this.callerSpeak('喂！水晶球还能隔空扫描的吗？！不过范围还挺广，请继续猜！', 'shocked');
      } else if (c.id === 'skeptic' && c.skepticSecret) {
        const hint = `水晶球共鸣（不占追问次数！）：${c.skepticSecret.clues.weight}`;
        this.recordClue(c, '水晶球分量感应', c.skepticSecret.clues.weight);
        this.cb.onDaxianReact('divine', hint, 4.0);
        this.callerSpeak('咦你居然靠水晶球白嫖到分量感觉？行，不算追问次数，继续猜！', 'curious');
      } else if (c.id === 'bicker' && c.bickerSecret) {
        const clue =
          '水晶球映出一丝雾气：这案子里有干扰信息，建议把【垃圾桶、窗户和室友口供】交叉比对一下！';
        this.recordClue(c, '水晶球破案提示', clue);
        this.cb.onDaxianReact('divine', clue, 4.0);
        this.callerSpeak('有干扰信息？！大仙您仔细盘问，别被我室友带偏了！', 'shocked');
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
    this.flags.act7SnowDone = true;
    this.recordPropChainEvent('rain_stopped');
    const pred = this.stats.weatherPrediction;
    this.setPersistentGuide(null);
    this.addTitle('唤雪宗师');
    this.tan.recordMoment('隔空看风水把圣诞夜雨喊停转雪');
    this.recordChronicleMoment('预测雨停成功，把圣诞夜雨喊停转初雪');

    this.windowScene = 'clearing';
    this.cb.onWindowChange('clearing', false);
    this.cb.onDaxianReact(
      'divine',
      reverseChaos
        ? '算卦讲究风水！先借雷声震三震——然后雨停！下雪！！'
        : '等感觉来了……算卦讲究风水，本大仙宣布：窗外这雨，现在就停！',
      4.0
    );
    this.cb.onSound('magic');

    this.schedule(2300, () => {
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
        '行行行，这波圣诞初雪算您名不虚传！先送个初雪礼赞表敬意！'
      );
      this.sendVirtualGift('谭道友', 'snowglobe', '圣诞初雪礼赞', '喊停雨的名场面我录屏留档了！', 480);
      this.evaluatePhaseProgression();
      this.saveSnapshot();
      // Immediately bridge to Act 8 Finale Self-Divination if ready!
      this.scheduleBridge(2400, () => {
        if (!this.activeCaller) this.syncDirectorGuide(true);
      });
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
      this.cb.onDaxianReact('smug', '拿走拿走！本仙清高得很，莫着俗钱！', 3.0);
      if (this.activeCaller?.id === 'worker' && this.activeCaller.workerSecret) {
        this.activeCaller.workerSecret.bribeAccepted = false;
        this.callerSpeak('哇大仙好清高！莫着俗钱，这卦肯定准得离谱！', 'happy');
      }
    } else {
      this.addTitle('大仙也要吃饭');
      this.cb.onDaxianReact('greedy', '开玩笑的！！大仙也要吃饭的呀，热奶茶管够！', 3.0);
      this.pushViewerChat(14, '哈哈哈哈终于露出真面目了！“大仙也要吃饭”太真实了！');
      this.bumpHeatAndAudience(4, 180, 100);
      if (this.activeCaller?.id === 'worker' && this.activeCaller.workerSecret) {
        this.activeCaller.workerSecret.bribeAccepted = true;
        this.callerSpeak('哈哈哈哈我就喜欢大仙这份坦诚！吃饭重要，快帮我算今晚抽奖吧！', 'laughing');
      }
    }

    if (
      this.tan.state.memory.signFlips >= 2 &&
      !this.flags.feeStormFired &&
      !this.activeCaller &&
      this.stats.phase !== 'act10_finale'
    ) {
      this.flags.feeStormFired = true;
      this.recordPropChainEvent('fee_storm');
      this.schedule(1200, () => {
        if (!this.activeCaller && !this.tan.state.activeViolation) {
          this.tan.triggerMischief('fee_heckle');
        }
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
    this.flags.act7TalismanDone = true;
    this.chronicle.drawnTalismans.push({
      dataUrl,
      label,
      createdAt: Date.now(),
      slappedOnTan: purpose === 'seal_tan',
    });
    this.recordChronicleMoment(`亲手执笔画出【${label}】灵符`);
    this.addTitle('亲笔符法宗师');
    this.cb.onSound('stamp');
    this.cb.onStatsChange({ ...this.stats });

    if (purpose === 'seal_tan') {
      this.tan.sealTanWithTalisman(dataUrl);
      this.evaluatePhaseProgression();
      this.saveSnapshot();
      this.scheduleBridge(2400, () => {
        if (!this.activeCaller) this.syncDirectorGuide(true);
      });
      return;
    }

    this.cb.onDaxianReact('smug', `大仙亲笔【${label}】盖印完成！字体帅炸，赶紧留好！`, 3.8);
    this.bumpHeatAndAudience(6, 520, 240);
    this.pushViewerChat(12, '这笔锋太狂野太帅了！！求大仙赐我一张当壁纸！！');

    if (this.activeCaller && !this.activeCaller.resolved) {
      if (this.isTanCallerId(this.activeCaller.id)) {
        this.callerSpeak(
          '哇字体确实帅到离谱！不过大仙你别拿着黄符往我镜头这边凑啊，你要贴我脸上吗😂',
          'happy'
        );
      } else {
        this.callerSpeak('卧槽大仙现场画符！！这字体好帅，能不能顺手贴我镜头上沾沾仙气！', 'happy');
      }
    } else if (!this.flags.talismanDoubtFired && this.stats.phase !== 'act10_finale') {
      this.flags.talismanDoubtFired = true;
      this.schedule(1400, () => {
        if (!this.activeCaller && !this.tan.state.activeViolation) {
          this.tan.triggerMischief('talisman_doubt');
        }
      });
    }
    this.evaluatePhaseProgression();
    this.saveSnapshot();
    this.scheduleBridge(2800, () => {
      if (!this.activeCaller && !this.tan.state.activeViolation) {
        this.syncDirectorGuide(true);
      }
    });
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
      this.flags.act5PiggyDone = true;
      this.addTitle('精准避开小红猪·反向明灯');
      this.tan.recordPiggyResult('小红猪', 5, true);
      this.tan.recordPredictionResult(false, '六选五精准避开小红猪');
      this.chronicle.piggyRecords.push({
        target: '小红猪',
        misses: 5,
        avoidedFive: true,
        timestamp: Date.now(),
      });
      this.recordChronicleMoment('六选一精准避开小红猪五连绝世！');
      this.cb.onDaxianReact(
        'shock',
        `不可能！！${boxNo}号盒翻出【${info.decoyName}】，六选一连错五次精准避开小红猪？！这也是一种绝世神力吧！！`,
        4.6
      );
      if (isTanHosting) {
        this.callerSpeak(
          '哈哈哈哈哈名场面再临！！六选一精准避开小红猪五连绝世！快开加赛【柠檬猪】找回场子！',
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
      this.flags.act5PiggyDone = true;
      this.tan.recordPiggyResult(info.targetName, info.misses, false);
      this.tan.recordPredictionResult(true, `每日猜猪·${info.targetName}`);
      this.chronicle.piggyRecords.push({
        target: info.targetName,
        misses: info.misses,
        avoidedFive: false,
        timestamp: Date.now(),
      });
      if (info.targetName === '柠檬猪') {
        this.stats.lemonPiggyHit = true;
        this.addTitle('柠檬猪捕手');
        this.recordChronicleMoment(`在柠檬猪加赛中第 ${info.misses + 1} 盒揪出柠檬猪`);
      } else if (info.misses === 0) {
        this.addTitle('一发入魂猪神');
        this.recordChronicleMoment('一发入魂直接揪出小红猪');
      } else {
        this.recordChronicleMoment(`第 ${info.misses + 1} 盒成功揪出小红猪`);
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

      // Trigger cheeky "猪猪偷饺子" chain reaction after hitting Red Piggy if not yet seen!
      if (info.targetName === '小红猪' && !this.flags.piggyDumplingFired) {
        this.schedule(1400, () => {
          if (!this.activePiggy?.active) {
            this.triggerPiggyDumplingChain();
          }
        });
      }

      if (isTanHosting) {
        if (info.targetName === '柠檬猪') {
          this.activeCaller!.resolved = true;
          this.tan.state.memory.tanOutsmartedCount++;
          this.cb.onActiveCallerChange({ ...this.activeCaller! });
          this.callerSpeak('服了服了！！连加赛【柠檬猪】都让您抓到了！大仙真乃猪界宗师，送上锦鲤！', 'shocked');
          this.sendVirtualGift('谭道友', 'koi', '猪神服气锦鲤', '这波我认输，大仙猜猪名不虚传！', 480);
        } else {
          this.callerSpeak(
            info.misses === 0
              ? '卧槽一发入魂小红猪？！你是不是偷看我后台了大仙！敢不敢接第二轮【柠檬猪】加赛？'
              : '居然真把小红猪揪出来了！别得意，再来一局【柠檬猪】加赛敢不敢接？',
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
        `咦？${boxNo}号盒蹦出一只【${info.decoyName}】！不是${info.targetName}，继续翻！`,
        2.4
      );
      // FIXED: Strict targetName branching so Lemon Piggy NEVER reuses Red Piggy lines!
      if (info.targetName === '小红猪' && info.misses >= 3) {
        if (isTanHosting) {
          this.callerSpeak(
            `已经精准避开小红猪 ${info.misses} 次了哈哈哈！全直播间屏住呼吸！`,
            'laughing'
          );
        } else {
          this.pushViewerChat(4, `已经连避小红猪 ${info.misses} 次了哈哈哈，气氛突然紧张起来了！`);
        }
      } else if (info.targetName === '柠檬猪' && info.misses >= 2) {
        if (isTanHosting) {
          this.callerSpeak(
            `柠檬猪躲得可真深！四选一已经避开 ${info.misses} 盒了，大仙稳住🍋！`,
            'laughing'
          );
        } else {
          this.pushViewerChat(4, `柠檬猪怎么这么能藏啊🍋 已经连避 ${info.misses} 盒啦！`);
        }
      }
    }
  }

  public punishTan(action: TanPunishmentType, customRuleText?: string): void {
    this.lastPlayerActivity = Date.now();
    this.tan.applyPunishment(action, customRuleText);
  }

  // --- V3.0 Natural-Language Input Engine (Upgraded Local NLU + Optional /api/chat LLM Assist) ---

  public handlePlayerMessage(rawText: string): void {
    const text = rawText.trim();
    if (!text) return;

    const now = Date.now();
    if (text === this.lastInputSig && now - this.lastInputAt < 1200) {
      return;
    }
    this.lastInputSig = text;
    this.lastInputAt = now;
    this.lastPlayerActivity = now;

    const parsed = parsePlayerUtterance(text);

    // Player IS Daxian: whatever she types becomes Daxian's actual chat line & speech bubble!
    this.pushChat({
      sender: '笑死了大仙',
      badge: '主播',
      badgeType: 'host',
      isHost: true,
      text,
    });
    this.cb.onSound('speak');

    // 0. 0617 Hidden Anniversary Easter Egg!
    if (parsed.globalIntents.easter0617) {
      this.chronicle.easter0617Found = true;
      this.recordPropChainEvent('easter_0617');
      this.addTitle('0617秘密暗号');
      this.recordChronicleMoment('在直播间触发了 0617 隐藏暗号彩蛋');
      this.cb.onSound('christmas');
      this.cb.onDaxianReact('celebrate', text, 3.6);
      this.pushViewerChat(12, '咦？？公屏怎么突然闪过一阵金色星光✨ 0617 是什么神秘仙家暗号呀！');
      if (!this.tan.isMuted()) {
        this.schedule(750, () => {
          this.tan.say('哟！居然把【0617】隐藏暗号给念出来了！小本本悄悄打一颗金星⭐，从夏天的 06·17 到圣诞夜 12·24，今晚绝对大吉！');
        });
      }
      this.bumpHeatAndAudience(8, 617, 167);
      this.saveSnapshot();
      if (!this.activeCaller) return;
    }

    // 1. Negated punishment -> NEVER punishes!
    if (parsed.intent === 'cancel_punishment' && parsed.cancelledAction) {
      this.tan.handleCancelledPunishment(parsed.cancelledAction);
      return;
    }

    // 2. Affirmative punishment / house rule routing
    if (parsed.intent === 'punish_tan' && parsed.tanCommand) {
      const cmd = parsed.tanCommand;
      const nonTanActive = !!this.activeCaller && !this.isTanCallerId(this.activeCaller.id);

      if (cmd.action === 'talisman_seal' && nonTanActive && !cmd.mentionsTan) {
        if (this.stats.latestTalismanUrl) {
          this.slapTalismanOnCaller();
        } else {
          this.cb.onDaxianReact('divine', '还没画符呢！本仙现场挥毫一张，画完就贴你镜头上！', 2.8);
          this.cb.onRequestTalismanDraw('normal');
        }
        return;
      }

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

    // 3. Global Easter Eggs, Weather, Cake & Tree Interactions
    if (parsed.globalIntents.treeMention && this.treeTilted && !this.activeCaller) {
      this.cb.onTreeTiltedChange(false);
      this.handleStraightenTree();
      return;
    }

    if (parsed.globalIntents.cakeMention && this.finaleCakeActive && !this.activeCaller) {
      this.handleCakeClick();
      return;
    }

    if (parsed.globalIntents.namingRule) {
      this.stats.ruleEnforced = true;
      this.addTitle('行规制定者');
      this.cb.onDaxianReact('smug', text, 3.6);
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
      this.pushViewerChat(14, '哈哈哈哈这标准感谢大哥腔太有内味儿了！点赞点冒烟！');
      this.bumpHeatAndAudience(5, 280, 180);
      if (Math.random() < 0.55) {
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
      this.cb.onDaxianReact('divine', text, 3.2);
      this.pushViewerChat(7, '大仙立天气 Flag 啦！快揉水晶球验证这雨停不停！');
      this.saveSnapshot();
      return;
    }

    if (parsed.globalIntents.feeBanter && !this.activeCaller) {
      this.handleFlipSign();
      return;
    }

    // 4. Route to Active Caller Dialogue Engine (with optional Cloudflare LLM semantic assist)
    if (this.activeCaller) {
      void this.handleCallerDialogueWithAssist(parsed);
      return;
    }

    // 5. Open Broadcast Free-Text Reactions (player's exact words shown as Daxian's caption!)
    this.cb.onDaxianReact(
      /哈哈|笑死|离谱/.test(text) ? 'laugh' : /算|卦|掐指|天机/.test(text) ? 'divine' : 'idle',
      text,
      3.2
    );
    this.bumpHeatAndAudience(2, 75, 36);

    if (parsed.globalIntents.askSurrender) {
      if (this.tan.isMuted()) {
        this.pushViewerChat(14, '哈哈哈哈谭道友还在小黑屋禁言呢，想认服都打不出字！');
      } else {
        this.tan.say(
          this.tan.state.memory.daxianHits >= this.tan.state.memory.daxianMisses
            ? `服了服了！${this.tan.callDaxian()}今晚气场两米八，我嘴上倔两句，心里早服了！`
            : `嘴上说服了，小本本还留着翻车截图呢😏 有本事下一场继续赢我！`
        );
      }
    } else if (parsed.guesses.destinationScene) {
      this.windowScene = parsed.guesses.destinationScene;
      this.cb.onWindowChange(parsed.guesses.destinationScene, false);
      this.pushViewerChat(8, `哇！！窗外居然跟着切到【${parsed.guesses.destination}】了！！好浪漫！`);
    } else if (parsed.globalIntents.piggyMention) {
      this.pushViewerChat(5, '大仙提到猪猪了！点桌角墨镜小猪随时开一局【每日猜猪】！');
    } else if (parsed.globalIntents.tanMention) {
      if (this.tan.isMuted()) {
        this.pushViewerChat(14, '哈哈哈哈别喊啦，谭道友还在小黑屋被禁言着呢，只能默默发礼物抗议！');
      } else {
        this.tan.say(`喊我干嘛${this.tan.callDaxian()}？本场控随时候命！点我名字就能处置或立新行规！`);
      }
    } else {
      const replies = [
        '哈哈哈大仙一本正经胡说八道的样子太好笑了！',
        '听君一席话，如听一席话，但我居然觉得很有道理😂',
        '已截图！今晚大仙金句密度太高了！',
        '大仙说得对！小红心先点上！',
      ];
      this.schedule(800, () => {
        this.pushViewerChat(
          Math.floor(Math.random() * VIEWERS.length),
          replies[Math.floor(Math.random() * replies.length)]
        );
      });
    }
    this.saveSnapshot();
  }

  private mergeAssistIntoParsed(
    parsed: ParsedUtterance,
    assist: LLMStructuredAssist | null
  ): { parsed: ParsedUtterance; llmReply: string | null; llmMood?: ActiveCallerState['mood'] } {
    if (!assist) return { parsed, llmReply: null };
    const next: ParsedUtterance = {
      ...parsed,
      guesses: { ...parsed.guesses },
    };
    const ag = assist.guesses || {};
    if (!next.guesses.posture && ag.posture) {
      next.guesses.posture = ag.posture;
      next.guesses.postureLabel = POSTURE_LABELS[ag.posture];
    }
    if (!next.guesses.facing && ag.facing) {
      next.guesses.facing = ag.facing;
      next.guesses.facingLabel = FACING_LABELS[ag.facing];
    }
    if (!next.guesses.color && ag.color) {
      next.guesses.color = ag.color;
      next.guesses.colorLabel = COLOR_LABELS[ag.color];
    }
    if (!next.guesses.activity && ag.activity) {
      next.guesses.activity = ag.activity;
      next.guesses.activityLabel = ACTIVITY_LABELS[ag.activity];
    }
    if (!next.guesses.item && ag.item) {
      next.guesses.item = ag.item;
      next.guesses.itemLabel = ITEM_LABELS[ag.item];
    }
    if (!next.guesses.freeItemText && ag.freeItemText && typeof ag.freeItemText === 'string') {
      next.guesses.freeItemText = ag.freeItemText.trim().slice(0, 12);
    }
    if (!next.guesses.culprit && ag.culprit) {
      next.guesses.culprit = ag.culprit;
      next.guesses.culpritLabel = CULPRIT_LABELS[ag.culprit];
    }

    // Only upgrade chitchat or ambiguous intent using LLM semantic assist
    if (next.intent === 'chitchat' && assist.intent && assist.intent !== 'chitchat') {
      next.intent = assist.intent;
      if (assist.intent === 'revise_guess') next.isRevision = true;
      if (assist.intent === 'explicit_skip') next.isExplicitSkip = true;
      if (assist.intent === 'probe_question') next.isQuestion = true;
    }

    return {
      parsed: next,
      llmReply: typeof assist.reply === 'string' && assist.reply.trim() ? assist.reply.trim() : null,
      llmMood: assist.mood,
    };
  }

  private async handleCallerDialogueWithAssist(parsed: ParsedUtterance): Promise<void> {
    const c = this.activeCaller;
    if (!c) return;

    // For clear local commands (skip/hangup/rematch/reveal/probe), run instantaneously;
    // for ambiguous chitchat or free guesses, optionally enrich via /api/chat (cached 0ms when offline!).
    let enriched = parsed;
    let llmReply: string | null = null;
    let llmMood: ActiveCallerState['mood'] | undefined;

    const shouldConsultLLM =
      parsed.intent === 'chitchat' ||
      (c.id === 'skeptic' && !parsed.guesses.item && !parsed.isQuestion) ||
      (!this.isTanCallerId(c.id) && parsed.intent === 'absurd_joke');

    if (shouldConsultLLM) {
      const assist = await tryOptionalStructuredAssist({
        mode: this.isTanCallerId(c.id) ? 'parse_only' : 'parse_and_reply',
        callerId: c.id,
        callerName: c.name,
        playerMessage: parsed.raw,
        turnCount: c.turns,
        lockedSummaryHint: c.tag,
        workingGuessSummary: JSON.stringify(c.workingGuess),
        discoveredClues: c.discoveredClues.map((x) => `${x.tag}: ${x.text}`),
        probesLeft: c.maxProbeTurns ? Math.max(0, c.maxProbeTurns - c.probesUsed) : undefined,
        resolved: c.resolved,
      });
      if (this.activeCaller?.id !== c.id) return;
      const merged = this.mergeAssistIntoParsed(parsed, assist);
      enriched = merged.parsed;
      llmReply = merged.llmReply;
      llmMood = merged.llmMood;
    }

    this.handleCallerDialogue(enriched, llmReply, llmMood);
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

  public hasAnyWorkingGuess(c: ActiveCallerState): boolean {
    const g = c.workingGuess;
    if (c.id === 'fish') return Boolean(g.posture || g.facing || g.color);
    if (c.id === 'tan_blind_test') return Boolean(g.posture || g.facing || g.activity);
    if (c.id === 'skeptic') return Boolean(g.item || g.freeItemText || g.itemLabel);
    if (c.id === 'bicker') return Boolean(g.culprit);
    return true;
  }

  private buildEmptyRevealPrompt(c: ActiveCallerState): EmptyRevealPromptData {
    if (c.id === 'fish') {
      return {
        callerId: c.id,
        callerName: c.name,
        tanQuip: '大仙，你这卦还没算呢，就准备偷看答案了？',
        hint: '随便猜一项也行（姿势/朝向/颜色），反正不准不要钱……',
        blindOptions: [
          { label: '蒙：盘腿窝沙发、穿大红毛衣', say: '我盲猜你盘腿窝沙发，穿大红毛衣！' },
          { label: '蒙：窝床上躺着、穿浅色睡衣', say: '我盲猜你窝床上躺着，穿奶白色睡衣！' },
          { label: '蒙：趴桌前、面朝正前方', say: '我盲猜你趴在书桌前，面朝正前方！' },
        ],
      };
    }
    if (c.id === 'tan_blind_test') {
      return {
        callerId: c.id,
        callerName: c.name,
        tanQuip: '喂大仙！一个字还没猜就想掀我磨砂镜偷看答案？',
        hint: '好歹凭直觉蒙我一个姿势、方向或手里干嘛呗！',
        blindOptions: [
          { label: '蒙：跷二郎腿、手里偷吃烤红薯', say: '我盲猜你跷着二郎腿，偷偷吃烤红薯！' },
          { label: '蒙：盘腿坐椅子、手里疯狂转笔', say: '我盲猜你盘腿坐椅子，手里在转笔！' },
          { label: '蒙：站窗边朝北、偷偷截我黑图', say: '我盲猜你站着朝北，在偷偷截黑图！' },
        ],
      };
    }
    if (c.id === 'skeptic') {
      return {
        callerId: c.id,
        callerName: c.name,
        tanQuip: '大仙还没猜不锈钢暗盒里是啥呢，理科生可不让白嫖开盖！',
        hint: '随便打字猜一样东西（哪怕猜果茶、奶茶、空的都行）！',
        blindOptions: [
          { label: '蒙：热红酒', say: '我盲猜里面是热红酒！' },
          { label: '蒙：橘猫手办', say: '我盲猜里面是橘猫手办！' },
          { label: '蒙：里面是空的！', say: '我盲猜里面根本是空的！' },
        ],
      };
    }
    return {
      callerId: c.id,
      callerName: c.name,
      tanQuip: '大仙还没点名偷橘真凶是谁呢，这就想宣判啦？',
      hint: '选一个嫌疑人直接开庭断案，或者先多问两条线索！',
      blindOptions: [
        { label: '断：室友物理课代表偷吃', say: '我断定是室友偷吃的！' },
        { label: '断：小王自己半夜迷糊吃的', say: '我断定是你自己梦游吃掉的！' },
        { label: '断：窗台路过胖橘猫顺走', say: '我断定是窗台野猫顺走的！' },
      ],
    };
  }

  public triggerCallerReveal(): void {
    if (!this.activeCaller) return;
    const c = this.activeCaller;

    // NEVER let an empty guess silently settle & fabricate a fake miss!
    if (
      !c.resolved &&
      (c.id === 'fish' || c.id === 'tan_blind_test' || c.id === 'skeptic' || c.id === 'bicker') &&
      !this.hasAnyWorkingGuess(c)
    ) {
      this.cb.onSound('boing');
      this.cb.onEmptyRevealPrompt(this.buildEmptyRevealPrompt(c));
      return;
    }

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

  private handleCallerDialogue(
    parsed: ParsedUtterance,
    llmReply: string | null = null,
    llmMood?: ActiveCallerState['mood']
  ): void {
    const c = this.activeCaller;
    if (!c) return;

    // 1. Explicit Skip (does NOT fabricate a miss!)
    if (parsed.intent === 'explicit_skip' && !c.resolved && c.id !== 'tandaoyou') {
      this.skipCurrentCaller();
      return;
    }

    // 2. Refusal or Hangup
    if (parsed.intent === 'refusal_or_hangup') {
      this.cb.onDaxianReact('smug', parsed.raw, 2.8);
      this.callerSpeak('啊这……大仙脾气好有个性，行吧我先下麦吃瓜去啦哈哈！', 'shocked');
      this.schedule(1200, () => this.hangUpCaller(false, true));
      return;
    }

    // 3. Rematch after resolved challenge
    if (c.resolved && parsed.intent === 'rematch') {
      if (c.id === 'fish') {
        c.fishSecret = rollFishSecret();
        c.blurred = true;
        c.secretRevealed = false;
        c.resolved = false;
        c.skipped = false;
        c.turns = 0;
        c.probesUsed = 0;
        c.workingGuess = {};
        c.eliminated = [];
        c.discoveredClues = [];
        c.askedTopics = [];
        c.bucketDepth = {};
        c.crystalUsedOnCaller = false;
        c.revealResult = undefined;
        this.cb.onActiveCallerChange({ ...c });
        this.callerSpeak('行啊加赛！我已经换了新姿势、新朝向、新衣服锁好答案啦，请大仙重新起卦！', 'happy');
        return;
      }
      if (c.id === 'tan_blind_test') {
        c.tanBlindSecret = rollTanBlindSecret();
        c.blurred = true;
        c.secretRevealed = false;
        c.resolved = false;
        c.skipped = false;
        c.turns = 0;
        c.probesUsed = 0;
        c.workingGuess = {};
        c.eliminated = [];
        c.discoveredClues = [];
        c.askedTopics = [];
        c.bucketDepth = {};
        c.crystalUsedOnCaller = false;
        c.revealResult = undefined;
        this.cb.onActiveCallerChange({ ...c });
        this.callerSpeak('不服加赛？正合我意！新姿势和新小动作已锁死，来战！', 'smug');
        return;
      }
      if (c.id === 'skeptic') {
        c.skepticSecret = rollSkepticSecret();
        c.secretRevealed = false;
        c.resolved = false;
        c.skipped = false;
        c.turns = 0;
        c.probesUsed = 0;
        c.workingGuess = {};
        c.eliminated = [];
        c.discoveredClues = [];
        c.askedTopics = [];
        c.crystalUsedOnCaller = false;
        c.revealResult = undefined;
        this.cb.onActiveCallerChange({ ...c });
        this.callerSpeak('加赛可以！不锈钢暗盒换了新东西，照样严格给您 3 次追问机会！', 'smug');
        return;
      }
      if (c.id === 'tan_piggy_duel') {
        this.cb.onRequestPiggyGame(null);
        return;
      }
    }

    c.turns++;
    // Player's exact words appear in Daxian's speech bubble!
    this.cb.onDaxianReact('divine', parsed.raw, 3.0);

    // 4. Absurd Improv Joke (never settles or fails!)
    if (
      parsed.intent === 'absurd_joke' &&
      !c.resolved &&
      c.id !== 'traveler' &&
      c.id !== 'veteran'
    ) {
      this.schedule(650, () => {
        this.callerSpeak(
          llmReply ||
            '哈哈哈哈大仙您脑洞也太抽象了吧！！我真没在火星修仙那么离谱😂 笑得我差点破功，继续套话或大胆蒙一个呗！',
          'laughing'
        );
        this.pushViewerChat(14, '哈哈哈哈大仙张嘴就是抽象玄学，节目效果直接拉满！');
        this.bumpHeatAndAudience(4, 150, 65);
      });
      return;
    }

    if (c.id === 'fish' && c.fishSecret) {
      this.handleFishTurn(c, parsed, llmReply, llmMood);
      return;
    }
    if (c.id === 'tan_blind_test' && c.tanBlindSecret) {
      this.handleTanBlindTurn(c, parsed);
      return;
    }
    if (c.id === 'skeptic' && c.skepticSecret) {
      this.handleSkepticTurn(c, parsed, llmReply, llmMood);
      return;
    }
    if (c.id === 'bicker' && c.bickerSecret) {
      this.handleBickerTurn(c, parsed, llmReply, llmMood);
      return;
    }
    if (c.id === 'tan_piggy_duel') {
      if (/开始|玩|猜|盲盒|打开|开盒/.test(parsed.raw)) {
        this.cb.onRequestPiggyGame(this.pausedPiggy);
        this.callerSpeak('六个礼盒已经端上桌啦！大仙直接戳盒开翻，我在旁边现场解说！', 'happy');
      } else {
        this.schedule(650, () =>
          this.callerSpeak('嘴上放狠话没用大仙，点【开盒】或桌角小红猪，实战见真章！', 'laughing')
        );
      }
      return;
    }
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
        this.chronicle.callerRecords.push({
          callerId: 'traveler',
          name: c.name,
          outcome: 'open',
          summary: `指路远行目的地：${picked}`,
          timestamp: Date.now(),
        });
        this.schedule(700, () => {
          this.callerSpeak(
            `哇！！听大仙一拍板我瞬间通透了！就冲【${picked}】！等我订完票立刻返场给您寄明信片！`,
            'happy'
          );
          this.bumpHeatAndAudience(6, 360, 180);
        });
      } else {
        this.schedule(650, () =>
          this.callerSpeak('大仙给个痛快话吧！洛杉矶、伦敦、瑞士，或者您随便给我指个好去处！', 'curious')
        );
      }
      return;
    }

    // === CALLER 7: 钱包在哭 (FIXED: Questions about prize pool NEVER resolve early!) ===
    if (c.id === 'worker' && c.workerSecret) {
      if (parsed.probes.prizePool || parsed.isQuestion) {
        this.schedule(650, () =>
          this.callerSpeak(
            '咱们公司奖池可刺激了：特等奖是【带薪休假一周】，二等奖豪华火锅双人券，三等奖暖手宝，保底是大蒜味护手霜或者老板画的超级大饼😂 大仙觉得我今晚能不能中大奖？',
            'curious'
          )
        );
        return;
      }
      if (/俗钱|拿走|退散|不要|莫着/.test(parsed.raw)) {
        c.workerSecret.bribeAccepted = false;
        this.schedule(650, () =>
          this.callerSpeak('哇大仙果然清高，莫着俗钱！那您大胆断一下：我今晚到底能不能中大奖呀？', 'happy')
        );
        return;
      }
      c.workerSecret.playerPrediction = parsed.raw;
      c.resolved = true;
      const boldGood = /特等|中|稳|发财|大奖|休假|一定|必|火锅|暖手/.test(parsed.raw);
      this.schedule(700, () => {
        this.callerSpeak(
          boldGood
            ? '借大仙吉言！！我心跳加速了！马上开奖，我先下麦盯大屏幕，待会儿回来尖叫汇报！'
            : '哈哈哈大仙您这预言好扎心但好真实！行，不管是大饼还是特等奖，开奖立刻回公屏报喜！',
          boldGood ? 'happy' : 'laughing'
        );
      });
      return;
    }

    if (c.id === 'veteran') {
      if (c.resolved) {
        this.callerSpeak(`【${c.namedCat}】这名字太绝了，我先下麦去给猫买项圈刻字啦！`, 'laughing');
        return;
      }
      if (parsed.isQuestion) {
        this.schedule(650, () =>
          this.callerSpeak('是只圆滚滚的橘白小胖猫，爱吃小鱼干又高冷！大仙随便赐个霸气道号就行！', 'happy')
        );
        return;
      }
      const cleaned = parsed.raw.replace(/^(就叫|叫它|赐名|起名|道号)[：:\s]*/, '').slice(0, 14);
      if (cleaned.length >= 1) {
        c.namedCat = cleaned;
        c.resolved = true;
        this.tan.recordMoment(`给熟客的猫赐霸气道号「${cleaned}」`);
        this.recordChronicleMoment(`给熟客的小猫赐道号「${cleaned}」`);
        this.chronicle.callerRecords.push({
          callerId: 'veteran',
          name: c.name,
          outcome: 'open',
          summary: `给小猫赐霸气道号「${cleaned}」`,
          timestamp: Date.now(),
        });
        this.schedule(700, () => {
          this.callerSpeak(
            `卧槽！！【${cleaned}】！！这名字威震全小区，连隔壁狗听见都得让路！我当场采用，送上锦鲤！`,
            'laughing'
          );
          this.pushViewerChat(14, `哈哈哈哈【${cleaned}】！猫听了连夜买站票逃跑！`);
          this.sendVirtualGift('锦鲤转发专业户', 'koi', '赐名谢礼锦鲤', `猫主子【${cleaned}】给大仙请安！`, 420);
        });
      }
      return;
    }

    // === CALLER 9: Act 8 谭道友压轴复盘与自算 → 启动 Act 9 圣诞环游！ ===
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
            '来！大仙给自己算一趟 2026 圣诞远行——选【瑞士】雪夜小镇与阿尔卑斯、【洛杉矶】落日晚风、【伦敦】星夜书店，或者直接说出您想去的地方，咱们马上施法传送出发！✈️',
            'happy'
          )
        );
      } else {
        const startCity: JourneyStopId =
          parsed.guesses.destinationScene === 'la_sunset'
            ? 'la'
            : parsed.guesses.destinationScene === 'london_lights'
            ? 'london'
            : 'swiss_town';
        this.launchChristmasJourney(destName || '瑞士 · 阿尔卑斯雪夜', startCity);
      }
    }
  }

  private handleFishTurn(
    c: ActiveCallerState,
    parsed: ParsedUtterance,
    llmReply: string | null,
    llmMood?: ActiveCallerState['mood']
  ): void {
    const s = c.fishSecret!;
    if (c.resolved) {
      if (parsed.globalIntents.askSurrender) {
        this.callerSpeak('服气服气！大仙今晚状态太在线了，想加赛随时喊“再来一局”，不然我先下去腾麦啦！', 'laughing');
      } else {
        this.callerSpeak('哈哈哈哈今天太开心了！大仙想加赛随时喊“再来一局”，或者点【挂麦】继续下一位！', 'laughing');
      }
      return;
    }

    if (parsed.intent === 'final_confirm') {
      this.recordFishGuesses(c, parsed);
      if (!this.hasAnyWorkingGuess(c)) {
        this.triggerCallerReveal();
        return;
      }
      this.schedule(600, () => this.revealFishCaller());
      return;
    }

    if (parsed.intent === 'negate_candidate' && parsed.negatedGuesses.label) {
      const lbl = parsed.negatedGuesses.label;
      if (!c.eliminated.includes(lbl)) c.eliminated.push(lbl);
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(600, () =>
        this.callerSpeak(`好嘞，帮你把「${lbl}」先划掉排除！还要继续打听，还是直接报个猜测？`, 'curious')
      );
      return;
    }

    // Multi-layer INDIRECT clues (never directly spoiling exact answer words & never repeating identically!)
    if (parsed.intent === 'probe_question') {
      const depth = (c.bucketDepth = c.bucketDepth || {});
      const answers: string[] = [];

      if (parsed.probes.furniture || parsed.probes.posture || parsed.probes.legMotion || parsed.probes.sound) {
        const d = depth.posture || 0;
        depth.posture = d + 1;
        const layers: Record<typeof s.postureCanon, string[]> = {
          lounging: [
            '整个人挺放松的，身下软乎乎的，周围有点织物摩擦的轻响。',
            '再细说一点——我背后靠着挺软的支撑物，重心很低，双脚完全不用沾地。',
          ],
          crossleg: [
            '窝在客厅软座里挺自在的，双脚缩在一块没怎么落地。',
            '细听的话，我没躺平，上身还直着呢，腿收拢盘在一起。',
          ],
          crossed_knee: [
            '坐着呢，不过我可没老实坐正，有一条腿搭得比较高。',
            '哈哈被你追问到了——悬空那只脚还隐约在跟着节奏微微晃呢！',
          ],
          leaning: [
            '离镜头挺近的，手肘下面垫着个偏硬的平面。',
            '上身微微往前倾着，下巴差不多懒懒地靠在手边，脚乖乖放下面。',
          ],
          standing: [
            '周围听不到床垫或沙发陷下去的动静，我重心还挺高的。',
            '双脚稳稳踩在地板上呢，整个人立得挺直，手揣着挺潇洒。',
          ],
        };
        const list = layers[s.postureCanon];
        const pClue = list[Math.min(d, list.length - 1)];
        answers.push(pClue);
        this.recordClue(c, d === 0 ? '姿势/环境' : '姿势补充', pClue);
      }

      if (parsed.probes.light || parsed.probes.direction || parsed.probes.window) {
        const d = depth.facing || 0;
        depth.facing = d + 1;
        const layers: Record<typeof s.facingCanon, string[]> = {
          window: [
            '雪夜微光从我身后透过来，后背略有一点点凉意。',
            '也就是说我并没有面朝玻璃那边，反而背对着屋外夜景。',
          ],
          lamp: [
            '脸前面暖烘烘的，有束柔和暖黄的光正照在眼前。',
            '那盏小暖灯就摆在我正对面，看屏幕都带层柔光滤镜。',
          ],
          front: [
            '屏幕的光正正好照在我脸上，视野挺端正的。',
            '我头也没偏、也没背光，就是端端正正对着正前方看直播！',
          ],
          north: [
            '正面偶尔拂过一丝凉爽的风气，屋里这侧偏清冷。',
            '如果按屋里方位算，我正朝着偏冷、偏北的那一侧坐着。',
          ],
          south: [
            '面前的空气特别暖和，好像正冲着采光和暖气那侧。',
            '按屋里朝向算，我正对着暖融融的偏南方向！',
          ],
        };
        const list = layers[s.facingCanon];
        const dClue = list[Math.min(d, list.length - 1)];
        answers.push(dClue);
        this.recordClue(c, d === 0 ? '光线/朝向' : '朝向补充', dClue);
      }

      if (parsed.probes.temp || parsed.probes.clothes || parsed.probes.colorTone) {
        const d = depth.clothes || 0;
        depth.clothes = d + 1;
        const layers: Record<typeof s.colorCanon, string[]> = {
          red: [
            '穿得挺有冬日节日感，属于一眼看过去很有精神的暖色调。',
            '布料偏厚实针织，跟圣诞挂饰和灯笼还挺搭的！',
          ],
          green: [
            '穿得宽松轻便像在家随便套的居家服，不过色调特别跳脱醒目！',
            '不是暖色也不是素白，反而是冷调里非常亮眼的那种颜色～',
          ],
          white: [
            '穿得软软糯糯很舒服，颜色特别温柔素净，一点不刺眼。',
            '属于特别浅淡柔和的色系，跟窗外初雪有点像居家款！',
          ],
          blue: [
            '穿得挺厚实挡风，颜色偏深沉低调，看着很稳重。',
            '不是红也不是浅色，属于偏冷、偏深的冬日外套调子。',
          ],
        };
        const list = layers[s.colorCanon];
        const cClue = list[Math.min(d, list.length - 1)];
        answers.push(cClue);
        this.recordClue(c, d === 0 ? '穿着/色调' : '穿着补充', cClue);
      }

      if (answers.length === 0 && parsed.probes.environmentExtra) {
        const envHint = '屋里挺安静的，桌边摆着一杯喝了一半的温水，主要还是得靠大仙听听姿势、光线和穿搭气场！';
        answers.push(envHint);
        this.recordClue(c, '屋里细节', envHint);
      }

      if (answers.length > 0) {
        this.cb.onActiveCallerChange({ ...c });
        this.syncDirectorGuide(false);
        this.schedule(600, () =>
          this.callerSpeak(
            `只能悄悄透露这些：${answers.join('；')}。心里有谱就可以直接打字猜啦，随时能改口！`,
            'curious'
          )
        );
        return;
      }

      this.schedule(600, () =>
        this.callerSpeak(
          llmReply ||
            '哈哈这题我可不直接报答案😏 可以打听“靠着啥家具/光线哪边来/衣服深色浅色”，或者直接凭直觉蒙一个！',
          llmMood || 'curious'
        )
      );
      return;
    }

    // Tentative Guess / Revision ("还是改回奶白色吧"!) / Direct Guess
    const updated = this.recordFishGuesses(c, parsed);
    if (updated.length > 0) {
      this.cb.onActiveCallerChange({ ...c });
      this.syncDirectorGuide(false);
      const summary = this.formatFishWorkingGuess(c);
      const count = [c.workingGuess.posture, c.workingGuess.facing, c.workingGuess.color].filter(Boolean).length;

      const prefix = parsed.intent === 'revise_guess' ? '好嘞，已经按你最新改口更新啦' : '收到！已经帮你记下猜测';
      const missing: string[] = [];
      if (!c.workingGuess.posture) missing.push('姿势');
      if (!c.workingGuess.facing) missing.push('朝向');
      if (!c.workingGuess.color) missing.push('衣服颜色');
      const tail =
        count === 3
          ? '三项全都齐啦！还要微调改口，还是点【揭晓】关磨砂见真章？'
          : `还可以补猜【${missing.join('、')}】，或者直接点【揭晓】现在就开镜头！`;
      this.schedule(600, () => this.callerSpeak(`${prefix}（${summary}）！${tail}`, 'happy'));
      return;
    }

    if (llmReply) {
      this.schedule(600, () => this.callerSpeak(llmReply, llmMood || 'curious'));
    } else {
      this.replyWithOptionalAI(
        c,
        parsed.raw,
        '哈哈大仙别光卖关子！可以直接打字猜我的姿势、朝向或衣服颜色，或者先问点线索！'
      );
    }
  }

  private recordFishGuesses(c: ActiveCallerState, parsed: ParsedUtterance): string[] {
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

  // Strictly 100% locally scripted Tan Daoyou — NEVER uses AI to simulate Tan!
  private handleTanBlindTurn(c: ActiveCallerState, parsed: ParsedUtterance): void {
    const s = c.tanBlindSecret!;
    if (c.resolved) {
      if (parsed.globalIntents.askSurrender) {
        const hits = c.revealResult?.hitCount || 0;
        const reply =
          hits >= 2
            ? `服了服了！${this.tan.callDaxian()}连我书房小动作都看得透透的，今晚彻底甘拜下风！不过下一关《每日猜猪》您可别大意😏`
            : hits === 1
            ? `勉强半服吧！中了一项算您厉害，剩下两项我保留笑一整晚的权利哈哈！点【挂麦】进入重头戏《每日猜猪》？`
            : `哈哈哈哈三项全避开还问我服不服？！大仙这嘴硬气场我是真服气😂 挂麦来把《每日猜猪》找场子吧！`;
        this.schedule(550, () => this.callerSpeak(reply, hits >= 2 ? 'shocked' : 'laughing'));
        return;
      }
      this.schedule(550, () =>
        this.callerSpeak('这波摸底考过瘾吧！想加赛喊“再来一局”，不然点【挂麦】进入重头戏《每日猜猪》！', 'laughing')
      );
      return;
    }

    if (parsed.intent === 'final_confirm') {
      this.recordTanBlindGuesses(c, parsed);
      if (!this.hasAnyWorkingGuess(c)) {
        this.triggerCallerReveal();
        return;
      }
      this.schedule(600, () => this.revealTanBlindCaller());
      return;
    }

    if (parsed.intent === 'negate_candidate' && parsed.negatedGuesses.label) {
      const lbl = parsed.negatedGuesses.label;
      if (!c.eliminated.includes(lbl)) c.eliminated.push(lbl);
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(600, () =>
        this.callerSpeak(`排除了「${lbl}」？哟挺谨慎啊，请${this.tan.callDaxian()}继续盲猜！`, 'smug')
      );
      return;
    }

    // De-spoilered, playful low-hint blind test (no longer leaks "指南针偏西" or "趴桌托腮"!)
    if (parsed.intent === 'probe_question') {
      const clues: string[] = [];
      if (parsed.probes.sound || parsed.probes.activity) {
        const aClue =
          s.activityCanon === 'spin_pen'
            ? '手边偶尔有点轻微的“哒哒”脆响，反正不是在干饭'
            : s.activityCanon === 'screenshot'
            ? '除了鼠标和手机偶尔响一声，我发誓绝没干坏事😏'
            : s.activityCanon === 'sweet_potato'
            ? '屋里有点拆热乎袋子的窸窣声，冬天嘛总得暖暖胃'
            : '手掌暖呼呼的，偶尔有点杯子轻碰桌面的动静';
        clues.push(aClue);
        this.recordClue(c, '手里动静', aClue);
      }
      if (parsed.probes.smell || parsed.probes.temp) {
        const sClue =
          s.activityCanon === 'sweet_potato'
            ? '空气里隐约飘着冬日街头最勾人的香甜烤味'
            : s.activityCanon === 'milk_tea'
            ? '有一股淡淡奶香茶香，还挺暖手'
            : '屋里没啥吃的味儿，纯书房空气';
        clues.push(sClue);
        this.recordClue(c, '气味/温度', sClue);
      }
      if (parsed.probes.light || parsed.probes.direction || parsed.probes.window) {
        const dClue =
          s.facingCanon === 'north' || s.facingCanon === 'south'
            ? '我是按“南北轴”摆的机位，至于是朝北吹风还是朝南晒暖，大仙靠直觉猜！'
            : '我是按“东西轴”摆的机位，对着书架还是房门就不剧透啦！';
        clues.push(dClue);
        this.recordClue(c, '方位线索', dClue);
      }
      if (parsed.probes.posture || parsed.probes.furniture || parsed.probes.legMotion) {
        const pClue =
          s.postureCanon === 'standing'
            ? '我可没窝在椅子里偷懒，整个人气势挺拔着呢！'
            : s.postureCanon === 'leaning'
            ? '离电脑屏幕凑得挺近，上身稍微有点前倾看弹幕呢'
            : '舒舒服服待在电竞椅上，腿怎么放就全看大仙法眼啦！';
        clues.push(pClue);
        this.recordClue(c, '姿势线索', pClue);
      }

      if (clues.length > 0) {
        this.cb.onActiveCallerChange({ ...c });
        this.schedule(600, () =>
          this.callerSpeak(`想套我话？最多透露这么点：${clues.join('；')}。剩下的靠${this.tan.callDaxian()}直觉！`, 'curious')
        );
        return;
      }
      this.schedule(600, () =>
        this.callerSpeak(
          `真盲猜考验的是大仙直觉！可以随便问声音/气味/大致朝向，或者直接报你猜的答案！`,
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
          ? '三项全齐！确定不改就点【揭晓】看我关磨砂！'
          : '还可以补齐其他项，或者直接点【揭晓】现在开镜！';
      this.schedule(600, () => this.callerSpeak(`${prefix}（${p} · ${f} · ${a}）！${tail}`, 'smug'));
      return;
    }

    this.schedule(600, () =>
      this.callerSpeak(
        `哈哈别光卖关子呀${this.tan.callDaxian()}！直接盲猜我啥姿势、朝哪边、手里在干嘛，或者点【揭晓】！`,
        'smug'
      )
    );
  }

  private recordTanBlindGuesses(c: ActiveCallerState, parsed: ParsedUtterance): string[] {
    const updated: string[] = [];
    if (parsed.guesses.posture && parsed.guesses.posture !== 'lounging') {
      c.workingGuess.posture = parsed.guesses.posture;
      c.workingGuess.postureLabel = parsed.guesses.postureLabel || POSTURE_LABELS[parsed.guesses.posture];
      updated.push(c.workingGuess.postureLabel);
    } else if (parsed.guesses.posture === 'lounging') {
      c.workingGuess.posture = 'crossleg';
      c.workingGuess.postureLabel = '盘坐椅子';
      updated.push('盘坐椅子');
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

  private handleSkepticTurn(
    c: ActiveCallerState,
    parsed: ParsedUtterance,
    llmReply: string | null,
    llmMood?: ActiveCallerState['mood']
  ): void {
    const s = c.skepticSecret!;
    if (c.resolved) {
      if (parsed.globalIntents.askSurrender) {
        const hit = (c.revealResult?.hitCount || 0) > 0;
        this.callerSpeak(
          hit
            ? '服了服了！牛顿按不住了，我现在彻底是大仙铁粉！'
            : '哈哈这局算我守擂成功，不过大仙嘴硬功力我是服的！',
          hit ? 'shocked' : 'laughing'
        );
        return;
      }
      this.callerSpeak('想再挑战一次不锈钢暗盒就喊“再来一局”，不然点【挂麦】继续下一位！', 'laughing');
      return;
    }

    const maxProbes = c.maxProbeTurns || 3;
    const probesLeft = Math.max(0, maxProbes - c.probesUsed);

    if (parsed.intent === 'final_confirm') {
      if (parsed.guesses.item) {
        c.workingGuess.item = parsed.guesses.item;
        c.workingGuess.itemLabel = parsed.guesses.itemLabel || ITEM_LABELS[parsed.guesses.item];
        c.workingGuess.freeItemText = undefined;
      } else if (parsed.guesses.freeItemText) {
        c.workingGuess.item = undefined;
        c.workingGuess.freeItemText = parsed.guesses.freeItemText;
        c.workingGuess.itemLabel = parsed.guesses.freeItemText;
      }
      if (!this.hasAnyWorkingGuess(c)) {
        this.triggerCallerReveal();
        return;
      }
      this.schedule(600, () => this.revealSkepticCaller());
      return;
    }

    if (parsed.intent === 'negate_candidate' && parsed.negatedGuesses.label) {
      const lbl = parsed.negatedGuesses.label;
      if (!c.eliminated.includes(lbl)) c.eliminated.push(lbl);
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(600, () =>
        this.callerSpeak(`排除「${lbl}」不算消耗追问次数！还剩 ${probesLeft} 次追问机会。`, 'curious')
      );
      return;
    }

    // Strict 3-probe limit
    if (parsed.intent === 'probe_question') {
      if (c.probesUsed >= maxProbes) {
        this.schedule(550, () =>
          this.callerSpeak(
            '停！3 次追问机会已用完，休想白嫖第 4 条线索😏 直接说出你猜暗盒里是啥，或者点【揭晓】开盖！',
            'smug'
          )
        );
        return;
      }

      if (
        (parsed.guesses.item || parsed.guesses.freeItemText) &&
        !parsed.probes.sound &&
        !parsed.probes.smell &&
        !parsed.probes.temp &&
        !parsed.probes.weight &&
        !parsed.probes.edible
      ) {
        const guessName = parsed.guesses.itemLabel || parsed.guesses.freeItemText;
        this.schedule(600, () =>
          this.callerSpeak(
            `哟，你是打算直接猜【${guessName}】开盖，还是继续问声音/气味/温度/重量？直接猜请说“我猜是${guessName}”！`,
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
                .join(' ')}（不扣追问次数，还剩 ${probesLeft}/${maxProbes} 次，换个没问过的角度试试！）`,
              'smug'
            )
          );
          return;
        }
        cluePieces = freshPieces;
      } else {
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

      c.probesUsed++;
      cluePieces.forEach((p) => this.recordClue(c, p.tag, p.text));
      if (!c.redHerringDropped && c.probesUsed === 2) {
        c.redHerringDropped = true;
        this.recordClue(c, '理科生干扰提示', s.clues.redHerring);
        cluePieces.push({ tag: '补充', text: s.clues.redHerring });
      }

      const remaining = Math.max(0, maxProbes - c.probesUsed);
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(600, () =>
        this.callerSpeak(
          `${cluePieces.map((x) => x.text).join(' ')}${
            remaining > 0
              ? `（剩余 ${remaining}/${maxProbes} 次追问机会）`
              : '（3 次追问已全部用完！现在直接报你猜的物品，或点【揭晓】开盖！）'
          }`,
          'curious'
        )
      );
      return;
    }

    // Canonical guess
    if (parsed.guesses.item) {
      c.workingGuess.item = parsed.guesses.item;
      c.workingGuess.freeItemText = undefined;
      c.workingGuess.itemLabel = parsed.guesses.itemLabel || ITEM_LABELS[parsed.guesses.item];
      this.cb.onActiveCallerChange({ ...c });

      if ((parsed.intent === 'tentative_guess' || parsed.intent === 'revise_guess') && probesLeft > 0) {
        this.schedule(600, () =>
          this.callerSpeak(
            `记下你暂定猜【${c.workingGuess.itemLabel}】！你还有 ${probesLeft} 次追问机会，要继续问，还是点【揭晓】/喊“开盖”见真章？`,
            'smug'
          )
        );
        return;
      }
      this.schedule(650, () => this.revealSkepticCaller());
      return;
    }

    // FIXED: Unscripted arbitrary item guesses ("果茶", "抹茶拿铁", "暖宝宝", etc.) ALWAYS accepted!
    const freeItem = extractUnscriptedItemGuess(parsed.raw, parsed);
    if (freeItem) {
      c.workingGuess.item = undefined;
      c.workingGuess.freeItemText = freeItem;
      c.workingGuess.itemLabel = freeItem;
      c.workingGuess.rawText = parsed.raw;
      this.cb.onActiveCallerChange({ ...c });

      if (probesLeft > 0 && (parsed.isTentative || parsed.isRevision)) {
        this.schedule(600, () =>
          this.callerSpeak(
            `哦？你暂定猜「${freeItem}」？已经记下啦！还有 ${probesLeft} 次追问机会，确定就喊“开盖”或点【揭晓】！`,
            'smug'
          )
        );
        return;
      }
      this.schedule(650, () => this.revealSkepticCaller());
      return;
    }

    this.schedule(600, () =>
      this.callerSpeak(
        llmReply ||
          (probesLeft > 0
            ? `大仙别糊弄我！还有 ${probesLeft} 次追问机会，问我声音、气味、温度、重量，或者直接猜盒子里是什么！`
            : '3 次追问早就用完啦！直接说出盒子里装的啥，或者点【揭晓】开盖！'),
        llmMood || 'smug'
      )
    );
  }

  private handleBickerTurn(
    c: ActiveCallerState,
    parsed: ParsedUtterance,
    llmReply: string | null,
    llmMood?: ActiveCallerState['mood']
  ): void {
    const s = c.bickerSecret!;
    if (c.resolved) {
      this.callerSpeak('太解气了大仙！下次宿舍丢东西还找您玄学断案，点【挂麦】继续直播吧！', 'laughing');
      return;
    }

    if (parsed.intent === 'final_confirm') {
      if (parsed.guesses.culprit) {
        c.workingGuess.culprit = parsed.guesses.culprit;
        c.workingGuess.culpritLabel = parsed.guesses.culpritLabel || CULPRIT_LABELS[parsed.guesses.culprit];
      }
      if (!c.workingGuess.culprit) {
        this.triggerCallerReveal();
        return;
      }
      this.schedule(600, () => this.revealBickerCaller());
      return;
    }

    if (parsed.intent === 'negate_candidate' && parsed.negatedGuesses.culprit) {
      const lbl = CULPRIT_LABELS[parsed.negatedGuesses.culprit];
      if (!c.eliminated.includes(lbl)) c.eliminated.push(lbl);
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(600, () => {
        if (parsed.negatedGuesses.culprit === 'roommate') {
          this.pushViewerChat(15, '@笑死了大仙 大仙明察秋毫！！总算有人替我洗清冤屈了！');
          this.callerSpeak('啊？不是室友？！那难道是我自己梦游吃的，还是窗台野猫？大仙再帮我查查垃圾桶或窗户！', 'shocked');
        } else {
          this.callerSpeak(`先排除了【${lbl}】！那剩下两位嫌疑人，大仙还要查哪条线索？`, 'curious');
        }
      });
      return;
    }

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
        this.schedule(600, () => {
          this.callerSpeak(replies.join(' 另外，'), 'curious');
        });
        if (triggerRoommateSlip) {
          this.schedule(1400, () => {
            if (this.activeCaller?.id === 'bicker' && !this.activeCaller.resolved) {
              this.pushViewerChat(15, s.clues.roommateSlip);
              this.recordClue(this.activeCaller, '室友公屏插嘴', s.clues.roommateSlip);
              this.cb.onActiveCallerChange({ ...this.activeCaller });
            }
          });
        }
        return;
      }

      this.schedule(600, () =>
        this.callerSpeak(
          llmReply ||
            '大仙可以查问：橘子放哪、室友昨晚几点回、窗户有没有开、垃圾桶里有啥、或者屋里气味！',
          llmMood || 'curious'
        )
      );
      return;
    }

    if (parsed.guesses.culprit) {
      c.workingGuess.culprit = parsed.guesses.culprit;
      c.workingGuess.culpritLabel = parsed.guesses.culpritLabel || CULPRIT_LABELS[parsed.guesses.culprit];
      this.cb.onActiveCallerChange({ ...c });

      if (parsed.intent === 'tentative_guess' || parsed.intent === 'revise_guess') {
        this.schedule(600, () =>
          this.callerSpeak(
            `大仙您暂定怀疑【${c.workingGuess.culpritLabel}】！还要再查线索，还是直接说“定案”或点【揭晓】当场抓现行？`,
            'curious'
          )
        );
        return;
      }
      this.schedule(650, () => this.revealBickerCaller());
      return;
    }

    this.schedule(600, () => {
      this.callerSpeak(
        llmReply ||
          '大仙别光吃瓜呀！您想先查窗户/垃圾桶/室友时间线，还是直接拍板断谁偷吃了我的圣诞橘子？',
        llmMood || 'curious'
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
    this.schedule(550, () => {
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
    this.setPersistentGuide(null);

    const rows: RevealBreakdownRow[] = [
      { label: '姿势', guessed: g.postureLabel || '未猜', actual: s.posture, hit: hitP },
      { label: '朝向', guessed: g.facingLabel || '未猜', actual: s.facing, hit: hitF },
      { label: '穿着', guessed: g.colorLabel || '未猜', actual: s.color, hit: hitC },
    ];
    const truth = `【${s.posture}】+【${s.facing}】+【${s.color}】`;
    this.tan.recordPredictionResult(hits >= 1, '隔屏多维盲猜');
    this.chronicle.callerRecords.push({
      callerId: 'fish',
      name: c.name,
      outcome: hits >= 2 ? 'hit' : hits === 1 ? 'partial' : 'miss',
      summary: `隔屏盲猜小鱼干命中 ${hits}/3 项`,
      timestamp: Date.now(),
    });
    this.recordChronicleMoment(`首场隔屏盲猜命中 ${hits}/3 项`);

    let reaction = '';
    let rewardNote = '';
    if (hits >= 2) {
      this.addTitle('名不虚传');
      reaction = `啊啊啊磨砂关了！！您居然连中 ${hits} 项！！我真的是${truth}！！大仙名不虚传，火箭奉上！！`;
      rewardNote = '🚀 小鱼干不加辣 送出超级火箭';
      this.cb.onDaxianReact('smug', '推一下眼镜——笑死了大仙名不虚传！', 3.8);
      this.sendVirtualGift('小鱼干不加辣', 'rocket', '超级火箭', '监控撤了吧大仙！！', 850);
      this.tan.say(`嘶……真让您猜中 ${hits} 项？！不过刚才火箭差点把圣诞树都撞歪了哈哈！`);
    } else if (hits === 1) {
      reaction = `哇关磨砂啦！居然猜中了一项！！我其实是${truth}，大仙这直觉真有点东西！`;
      rewardNote = '🎏 小鱼干不加辣 送出转运锦鲤';
      this.cb.onDaxianReact('celebrate', '中一项也是神算！其余两项是网络信号折射！', 3.6);
      this.sendVirtualGift('小鱼干不加辣', 'koi', '转运锦鲤', '猜中一项也很绝啦，谢谢大仙！', 460);
    } else {
      reaction = `哈哈哈哈哈开镜头揭晓！其实我是${truth}！大仙您信号串到隔壁楼了吧😂 笑死我了！`;
      rewardNote = '💰 小鱼干不加辣 送出节目效果元宝';
      this.cb.onDaxianReact('shock', '不可能！绝对是你刚偷偷换了衣服和姿势！！不准不要钱！', 3.6);
      this.sendVirtualGift('小鱼干不加辣', 'ingot', '节目效果元宝', '不准不要钱，但这笑点值十个元宝！', 360);
      this.schedule(1400, () => {
        if (!this.tan.isMuted()) {
          this.tan.say('咳咳，小本本记一笔：大仙今晚精准绕开真相 +1！😂');
        }
      });
    }

    const revealResult: CallerRevealResult = {
      title:
        hits === 3
          ? '🎯 三项全中 · 神算封神！'
          : hits >= 2
          ? `🔥 连中 ${hits}/3 项！`
          : hits === 1
          ? '✨ 猜中 1/3 项！'
          : '😂 完美避开全部真相！',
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
    this.chronicle.callerRecords.push({
      callerId: 'tan_blind_test',
      name: '谭道友',
      outcome: hits >= 2 ? 'hit' : hits === 1 ? 'partial' : 'miss',
      summary: `正面盲猜谭道友命中 ${hits}/3 项`,
      timestamp: Date.now(),
    });

    let reaction = '';
    let rewardNote = '';
    if (hits >= 2) {
      this.tan.state.memory.tanOutsmartedCount++;
      this.addTitle('识破谭道友');
      this.tan.recordMoment(`隔屏盲猜谭道友连中${hits}项`);
      this.recordChronicleMoment(`隔屏盲猜谭道友连中 ${hits} 项`);
      reaction = `卧槽！！关磨砂了我愿赌服输！！您居然连中 ${hits} 项！我真的是${truth}！${this.tan.callDaxian()}名不虚传，我立刻刷火箭认服！！`;
      rewardNote = '🚀 谭道友 送出服气超级火箭';
      this.cb.onDaxianReact('smug', '谭道友服不服？！在笑死了大仙面前还想藏小动作？', 4.0);
      this.sendVirtualGift('谭道友', 'rocket', '服气超级火箭', '大仙法力无边，我彻底服气了！', 950);
    } else if (hits === 1) {
      reaction = `开镜头揭晓——其实是${truth}！居然让您猜中了其中一项，勉强算${this.tan.callDaxian()}及格！送上元宝！`;
      rewardNote = '💰 谭道友 送出及格鼓励元宝';
      this.cb.onDaxianReact('celebrate', '中一项也足以证明本仙法眼如炬！', 3.4);
      this.sendVirtualGift('谭道友', 'ingot', '及格鼓励元宝', '算您过关，待会儿猜猪见真章！', 460);
    } else {
      reaction = `哈哈哈哈哈关磨砂打脸现场！！其实是${truth}！三项全错！不愧是反向明灯😂 待会儿再来把《每日猜猪》一决高下！`;
      rewardNote = '💰 谭道友 送出翻车纪念元宝';
      this.cb.onDaxianReact('shock', '胡说！你肯定是刚才听见我答案临时换姿势的！！', 4.0);
      this.sendVirtualGift('谭道友', 'ingot', '翻车纪念元宝', '笑死我了，这期节目效果拉满！', 420);
      this.pushViewerChat(14, '哈哈哈哈榜一考倒大仙正在得意呢，大仙快点他画面处置他！');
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
    const guessedLabel = c.workingGuess.itemLabel || c.workingGuess.freeItemText || '未作答';

    c.secretRevealed = true;
    c.resolved = true;
    this.tan.recordPredictionResult(hit, '理科生暗盒踢馆');
    this.chronicle.callerRecords.push({
      callerId: 'skeptic',
      name: c.name,
      outcome: hit ? 'hit' : 'miss',
      summary: hit ? `暗盒盲猜一发破防理科生（${s.item}）` : `暗盒猜「${guessedLabel}」，开盖是「${s.item}」`,
      timestamp: Date.now(),
    });

    let reaction = '';
    let rewardNote = '';
    if (hit) {
      this.addTitle('玄学破防大师');
      this.recordChronicleMoment(`暗盒踢馆猜中【${s.item}】让理科生破防`);
      reaction = `不、不可能！！我拧开盖子了——里面真的是【${s.item}】${s.emoji}！！我唯物主义世界观碎了一地！愿赌服输，超级火箭奉上！！`;
      rewardNote = '🚀 量子算命学 破防刷出超级火箭';
      this.cb.onDaxianReact('smug', '科学的尽头是笑死了大仙！感谢大哥的超级火箭！', 4.0);
      this.sendVirtualGift('量子算命学', 'rocket', '超级火箭', '牛顿对不起，我信大仙了！！', 900);
    } else {
      this.recordChronicleMoment(`暗盒猜「${guessedLabel}」遭遇不锈钢屏蔽 Wi-Fi`);
      reaction = `哈哈哈哈开盖揭晓：你猜「${guessedLabel}」，其实里面是【${s.item}】${s.emoji}！大仙翻车啦！不过笑得我肚子痛，锦鲤照送！`;
      rewardNote = '🎏 量子算命学 送出踢馆纪念锦鲤';
      this.cb.onDaxianReact('laugh', '哼，那是因为不锈钢杯屏蔽了本仙的太极 Wi-Fi！不准不要钱！', 3.8);
      this.sendVirtualGift('量子算命学', 'koi', '踢馆纪念锦鲤', '没猜中但笑到肚子痛，关注了！', 440);
    }

    const revealResult: CallerRevealResult = {
      title: hit ? '🎯 理科生当场破防！' : '😂 不锈钢屏蔽了太极 Wi-Fi！',
      subtitle: '暗盒开盖真相揭晓',
      hitCount: hit ? 1 : 0,
      totalCount: 1,
      rows: [
        {
          label: '暗盒物品',
          guessed: guessedLabel,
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
    this.chronicle.callerRecords.push({
      callerId: 'bicker',
      name: c.name,
      outcome: hit ? 'hit' : 'miss',
      summary: hit ? `橘子失踪案神断真凶（${s.culpritLabel}）` : `橘子失踪案强行和解（真相：${s.culpritLabel}）`,
      timestamp: Date.now(),
    });

    let reaction = '';
    let rewardNote = '';
    if (hit) {
      this.addTitle('玄学包青天');
      this.recordChronicleMoment('橘子失踪案识破干扰项神断真凶');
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

  // --- Act 8 -> Act 9: Launch Interactive 4-Stop Christmas Journey (RESPECTS CHOSEN START!) ---

  public launchChristmasJourney(destinationName: string, preferredStart: JourneyStopId = 'swiss_town'): void {
    if (this.activeCaller?.id === 'tandaoyou') {
      this.activeCaller.finaleStep = 'done';
      this.activeCaller.resolved = true;
    }

    // FIXED: Player's chosen destination genuinely becomes Stop #1, always culminating in Alps!
    const route: JourneyStopId[] =
      preferredStart === 'la'
        ? ['la', 'london', 'swiss_town', 'alps']
        : preferredStart === 'london'
        ? ['london', 'la', 'swiss_town', 'alps']
        : ['swiss_town', 'la', 'london', 'alps'];

    this.stats.chosenWishCity = destinationName;
    this.stats.finaleChapter = {
      unlocked: true,
      selfDivinationDone: true,
      journeyCompleted: false,
      signedOff: false,
      selectedDestination: destinationName,
      selectedScene: 'alps_finale',
      readyForFutureChapters: true,
      permanentWorldUnlocked: false,
    };
    this.stats.phase = 'act9_journey';
    this.addTitle('2026圣诞封神大仙');

    this.stats.heat = 100;
    this.stats.viewers = Math.max(this.stats.viewers, 888000);
    this.stats.peakViewers = Math.max(this.stats.peakViewers, 888000);
    this.stats.likes += 6666;
    this.cb.onStatsChange({ ...this.stats });

    const customWish =
      !['瑞士 · 阿尔卑斯雪夜', '瑞士 · 阿尔卑斯山', '洛杉矶 · 落日晚风', '伦敦 · 星夜灯火'].includes(
        destinationName
      )
        ? destinationName
        : undefined;
    this.chronicle.customWishText = customWish;

    this.journey = {
      active: true,
      route,
      stepIndex: 0,
      interactedStops: [],
      postcards: [],
      completed: false,
      preferredStart,
      customWishText: customWish,
    };

    if (this.activeCaller) {
      if (!this.completedCallers.has(this.activeCaller.id)) {
        this.completedCallers.add(this.activeCaller.id);
        this.stats.callersHandled++;
      }
      this.activeCaller = null;
      this.cb.onActiveCallerChange(null);
    }

    this.setPersistentGuide(null);
    this.cb.onSound('christmas');
    this.cb.onDaxianReact(
      'celebrate',
      `大仙自算大吉！！目的地【${destinationName}】传送术启动——出发！！✈️🎄`,
      3.4
    );
    this.saveSnapshot();

    this.schedule(850, () => {
      this.cb.onStartJourney(structuredClone(this.journey), structuredClone(this.tan.state));
    });
  }

  // --- Act 10: Return to Studio, Interactive Cake & Bulletproof Sign-Off! ---

  public completeChristmasJourney(finalJourney: JourneyState): void {
    this.journey = { ...structuredClone(finalJourney), active: false, completed: true };
    this.stats.finaleChapter.journeyCompleted = true;
    this.stats.phase = 'act10_finale';
    this.finaleCakeActive = true;
    this.windowScene = 'alps_finale';
    this.stats.heat = 100;
    this.stats.viewers = Math.max(this.stats.viewers, 888000);
    this.stats.peakViewers = Math.max(this.stats.peakViewers, 888000);
    this.stats.likes += 3333;

    // Clear any stale violations or callers so Sign-Off is 100% unobstructed!
    this.tan.state.activeViolation = null;
    this.waitingQueue = [];
    this.cb.onCallerQueueChange([], null);
    this.cb.onTanStateChange(structuredClone(this.tan.state));

    this.cb.onWindowChange('alps_finale', true);
    this.cb.onFinaleCakeChange(true, this.cakeCut);
    this.cb.onStatsChange({ ...this.stats });
    this.cb.onSound('christmas');

    this.cb.onDaxianReact(
      'celebrate',
      '回到直播间啦！桌上摆好了圣诞蛋糕——点桌角【切圣诞蛋糕】免费一对一先吃第一口！🎂🎄',
      5.0
    );

    this.sendVirtualGift('谭道友', 'cake', '一对一圣诞蛋糕', '2026圣诞快乐！大仙先吃第一口！', 0);
    this.schedule(1100, () => {
      this.sendVirtualGift('谭道友', 'rocket', '圣诞收官超级火箭', '感谢大仙一整晚的神算、行规与笑点！', 0);
    });

    // ONLY return callers that the player ACTUALLY interacted with!
    let delay = 1900;
    const returned = new Set<CallerId>();
    for (const rec of this.chronicle.callerRecords) {
      if (returned.has(rec.callerId)) continue;
      returned.add(rec.callerId);
      if (rec.callerId === 'fish') {
        this.schedule(delay, () => {
          this.pushChat({
            sender: '小鱼干不加辣',
            badge: '返场',
            badgeType: 'callback',
            text: '圣诞快乐大仙！！从磨砂盲猜笑到雪山极光，2026 最上头的直播间没有之一！🎄❤️',
          });
        });
        delay += 800;
      } else if (rec.callerId === 'skeptic') {
        this.schedule(delay, () => {
          this.pushChat({
            sender: '量子算命学',
            badge: '返场',
            badgeType: 'callback',
            text: '我代表物理学宣布：今晚笑死了大仙赢麻了！2027 继续来踢馆！🔬🎄',
          });
        });
        delay += 800;
      } else if (rec.callerId === 'bicker') {
        this.schedule(delay, () => {
          this.pushChat({
            sender: '熬夜冠军小王',
            badge: '返场',
            badgeType: 'callback',
            text: '我跟室友买了一箱砂糖橘和好啦！祝大仙圣诞快乐！🍊✨',
          });
        });
        delay += 800;
      }
    }

    // Immediately show persistent Sign-Off cue (and highlight cake gently)
    this.showSignOffCue();
    this.saveSnapshot();
  }

  private showSignOffCue(): void {
    this.setPersistentGuide({
      id: 'cue-act10-signoff',
      from: '圣诞收官 · 正式下播',
      text: this.cakeCut
        ? '蛋糕也切好啦！点击【正式下播】生成你的 2026 圣诞纪念海报！'
        : '点桌角切【圣诞蛋糕】免费一对一尝第一口，随时点【正式下播】领纪念海报！',
      actionLabel: '🎄 正式下播',
      persistent: true,
      propHint: this.cakeCut ? null : 'piggy',
      onAction: () => this.performFormalSignOff(),
    });
  }

  public recordJourneySouvenir(souvenir: ChronicleSouvenir): void {
    const idx = this.chronicle.journeySouvenirs.findIndex((s) => s.stopId === souvenir.stopId);
    if (idx >= 0) {
      this.chronicle.journeySouvenirs[idx] = souvenir;
    } else {
      this.chronicle.journeySouvenirs.push(souvenir);
    }
    this.recordChronicleMoment(`在圣诞旅途中收下纪念品【${souvenir.item}】`);
    this.saveSnapshot();
  }

  public recordExternalMoment(moment: string): void {
    this.recordChronicleMoment(moment);
    this.tan.recordMoment(moment);
    this.saveSnapshot();
  }

  public performFormalSignOff(): void {
    this.stats.finaleChapter.signedOff = true;
    this.stats.finaleChapter.permanentWorldUnlocked = true;
    this.stats.phase = 'endless';
    this.setPersistentGuide(null);
    this.cb.onSound('christmas');
    this.cb.onDaxianReact(
      'celebrate',
      '笑死了大仙 2026 圣诞特别场正式下播留念！愿你 2027 平安顺遂、自由开心、天天发大财！🎄✨',
      4.8
    );
    // Final cheeky Tan Daoyou house-rule easter egg!
    this.tan.say(
      '趁大仙切蛋糕的空档，我偷偷补最后一条圣诞行规——“明年圣诞大仙还得继续开播”！……对了，圣诞快乐，道友！！（说完光速拔网线跑路💨）'
    );
    this.saveSnapshot();
    this.cb.onShowSouvenir();
  }
}
