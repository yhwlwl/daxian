import {
  ActiveCallerState,
  ActivePiggyState,
  BroadcastChronicle,
  BroadcastPhase,
  BroadcastStats,
  CabinPlacement,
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
  LaPostcardData,
  PersistedLiveSave,
  PropChainEventId,
  PropId,
  RevealBreakdownRow,
  SignMode,
  SnowglobeDesign,
  TanPunishmentType,
  TanState,
  V4StoryProgress,
  WeatherPredictionKind,
  WindowScene,
} from '../types';
import { createInitialV4Progress } from './v4Director';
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
  onStartV4Journey: (progress: V4StoryProgress) => void;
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
  public v4Progress: V4StoryProgress = createInitialV4Progress();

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
      this.v4Progress = restored.v4Progress
        ? { ...createInitialV4Progress(), ...structuredClone(restored.v4Progress) }
        : createInitialV4Progress();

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
      if (this.v4Progress.act !== 'studio' && !this.stats.finaleChapter.signedOff) {
        this.journey.active = true;
        this.cb.onStartV4Journey(structuredClone(this.v4Progress));
      } else if (this.journey.active && !this.journey.completed) {
        this.cb.onStartJourney(structuredClone(this.journey), structuredClone(this.tan.state));
      } else if (this.stats.phase === 'act10_finale' && !this.stats.finaleChapter.signedOff) {
        this.showSignOffCue();
      } else {
        this.syncDirectorGuide(true);
      }

      this.tan.say(
        `回来了${this.tan.callDaxian()}，刚才的进度和符纸都在，接着播吧。`
      );
      this.cb.onDaxianReact('celebrate', '信号接回来了，接着播。', 2.8);
    } else {
      clearSavedBroadcast();
      this.chronicle = createInitialChronicle();
      this.v4Progress = createInitialV4Progress();
      this.flags = createInitialFlags();
      this.stats.startedAt = Date.now();
      this.stats.phase = 'act1_opening';
      this.cb.onSound('live');
      this.cb.onWindowChange('rain', true);
      this.cb.onFinaleCakeChange(false, false);
      this.cb.onTreeTiltedChange(false);
      this.cb.onStatsChange({ ...this.stats });
      this.cb.onTanStateChange(structuredClone(this.tan.state));

      this.tan.say('大仙晚上好，今天圣诞场。先摇支签热热身？第一位观众已经在排队了。');
      this.cb.onDaxianReact('celebrate', '晚上好，圣诞快乐，今晚正式开播。', 3.2);
      this.cb.onSound('speak');
      this.cb.onLikesBurst(8);

      this.setPersistentGuide({
        id: 'guide-act1-shake',
        from: '谭道友',
        text: '先摇支签热热身，第一位观众快到了。',
        escalatedText: '点左下角发光的签筒，或者直接点右边按钮摇签。',
        actionLabel: '🎋 摇一签',
        propHint: 'shaker',
        persistent: true,
        onAction: () => {
          this.handleShakeCup(true);
        },
      });

      this.schedule(1800, () => {
        this.emitRandomJoin();
        this.pushViewerChat(0, '前排打卡，大仙圣诞快乐');
      });
      this.schedule(4600, () => {
        if (!this.flags.act1ShookStick) {
          this.pushViewerChat(6, '大仙摇一签呗，我今晚宵夜吃啥全看这支签');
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

  public startV4Adventure(): void {
    if (this.activeCaller) {
      if (!this.completedCallers.has(this.activeCaller.id)) {
        this.completedCallers.add(this.activeCaller.id);
        this.stats.callersHandled++;
      }
      this.activeCaller = null;
      this.cb.onActiveCallerChange(null);
    }

    // Carry studio confiscated/earned coins cleanly into V4 adventure (only seed once!)
    if (this.chronicle.vulgarCoins === undefined) {
      this.chronicle.vulgarCoins = Math.max(0, this.tan.state.confiscatedCoins);
    }

    if (this.v4Progress.act === 'studio') {
      this.v4Progress.act = 'act1_teleport';
    }
    this.stats.phase = 'act9_journey';
    this.stats.finaleChapter = {
      ...this.stats.finaleChapter,
      unlocked: true,
      selfDivinationDone: true,
      selectedDestination: '洛杉矶 → 瑞士 → 阿尔卑斯',
      selectedScene: 'alps_finale',
      readyForFutureChapters: true,
    };
    this.journey = {
      ...this.journey,
      active: true,
      route: ['la', 'london', 'swiss_town', 'alps'],
      stepIndex: 0,
      completed: false,
    };
    this.setPersistentGuide(null);
    this.saveSnapshot();
    this.cb.onStartV4Journey(structuredClone(this.v4Progress));
  }

  public setV4Progress(progress: V4StoryProgress): void {
    this.v4Progress = structuredClone(progress);
    this.saveSnapshot();
  }

  public addVulgarCoins(delta: number, note?: string): void {
    const cur = this.chronicle.vulgarCoins ?? 0;
    this.chronicle.vulgarCoins = Math.max(0, cur + delta);
    if (note) this.recordChronicleMoment(note);
    this.saveSnapshot();
  }

  public recordLaPostcard(card: LaPostcardData): void {
    this.chronicle.laPostcard = structuredClone(card);
    this.journey.postcards = [
      ...this.journey.postcards.filter((p) => p.stopId !== 'la'),
      {
        stopId: 'la',
        city: '洛杉矶 · 圣莫尼卡',
        caption: card.caption,
        blessing: card.hit ? '晚霞猜中，顺风顺水。' : '晚霞挺好看，明天继续发财。',
      },
    ];
    this.saveSnapshot();
  }

  public recordSnowglobe(sg: SnowglobeDesign): void {
    this.chronicle.snowglobe = structuredClone(sg);
    this.recordJourneySouvenir({
      stopId: 'swiss_town',
      item: '定制雪山水晶球',
      note: '在瑞士圣诞市集亲手搭配的雪山水晶球。',
    });
    this.saveSnapshot();
  }

  public recordTrainPhoto(dataUrl: string): void {
    this.chronicle.trainPhotoUrl = dataUrl;
    this.saveSnapshot();
  }

  public recordTreePhoto(dataUrl: string): void {
    this.chronicle.treePhotoUrl = dataUrl;
    this.saveSnapshot();
  }

  public recordBloomPhoto(dataUrl: string): void {
    this.chronicle.bloomPhotoUrl = dataUrl;
    this.saveSnapshot();
  }

  public recordCabinPlacements(placements: CabinPlacement[]): void {
    this.chronicle.cabinPlacements = structuredClone(placements);
    this.saveSnapshot();
  }

  public recordAnnualAwards(awards: Array<{ title: string; reason: string }>): void {
    this.chronicle.annualAwards = structuredClone(awards);
    awards.forEach((a) => this.addTitle(a.title.replace(/^[^\u4e00-\u9fa5A-Za-z0-9]+/, '').trim()));
    this.saveSnapshot();
  }

  public recordCabinCakeShared(slices: number): void {
    this.chronicle.cakeSlicesShared = Math.max(this.chronicle.cakeSlicesShared, slices);
    this.cakeCut = true;
    this.addTitle('免费一对一吃蛋糕');
    this.saveSnapshot();
  }

  public recordTalismanDirect(dataUrl: string, label: string): void {
    this.stats.talismansDrawn++;
    this.stats.latestTalismanUrl = dataUrl;
    this.chronicle.drawnTalismans.push({
      dataUrl,
      label,
      createdAt: Date.now(),
      slappedOnTan: false,
    });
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
        v4Progress: structuredClone(this.v4Progress),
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
      this.recordChronicleMoment('火箭把角落圣诞树撞歪了');
      this.tan.recordMoment('火箭把圣诞树撞歪了');
      this.schedule(450, () => {
        this.pushViewerChat(14, '刚才那发火箭把后面的圣诞树撞歪了哈哈');
        if (!this.activeCaller && !this.tan.isMuted()) {
          this.tan.say('树被火箭撞歪了，大仙点一下右边圣诞树能扶正。');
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
    this.cb.onDaxianReact('smug', '小事，单手扶正。', 2.6);
    this.pushViewerChat(0, '随手一扶弹回来了，顺手');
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
      this.recordChronicleMoment('桌角小红猪偷叼走了一只热饺子');
      this.tan.recordMoment('小红猪偷叼了热饺子');
    }
    this.schedule(550, () => {
      this.cb.onDaxianReact('shock', '喂，桌角那只小红猪刚把我热饺子叼走一只。', 3.2);
      this.pushViewerChat(5, '桌角小猪当面偷饺子，胆子太大了');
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
    this.recordChronicleMoment('在直播间切了免费一对一圣诞蛋糕');

    if (this.chronicle.cakeSlicesShared === 1) {
      this.cb.onDaxianReact('celebrate', '蛋糕切开了，第一块免费一对一请你吃，圣诞快乐。', 4.0);
      this.tan.say('说好的免费一对一吃蛋糕兑现了。吃差不多了点上面正式下播。');
      this.pushViewerChat(12, '切蛋糕啦，圣诞快乐');
    } else {
      this.cb.onDaxianReact('laugh', `第 ${this.chronicle.cakeSlicesShared} 块了，过节多吃一口。`, 3.0);
      this.pushViewerChat(14, '大仙自己也多吃点');
    }
    this.bumpHeatAndAudience(5, 0, 260);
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

  public evaluatePhaseProgression(): void {
    const f = this.flags;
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

  public syncDirectorGuide(announce = false): void {
    if (!this.running || this.journey.active) return;
    this.evaluatePhaseProgression();

    if (this.stats.phase === 'act10_finale' && !this.stats.finaleChapter.signedOff) {
      this.showSignOffCue();
      return;
    }
    if (this.stats.phase === 'endless') {
      this.cb.onHighlightProp(null);
      return;
    }

    // Active caller: keep screen clean! Only show a brief 1-line hint on Fish's very first turn.
    if (this.activeCaller) {
      this.cb.onHighlightProp(null);
      if (this.activeCaller.id === 'fish' && !this.activeCaller.resolved && this.activeCaller.turns === 0) {
        this.setPersistentGuide({
          id: 'guide-fish-step1',
          from: '提示',
          text: '可直接打字提问或猜答案，觉得稳了点右上角「揭晓」。',
          persistent: false,
        });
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
        from: '谭道友',
        text: '先摇支签热热身，第一位观众快到了。',
        escalatedText: '点左下角发光的签筒，或点右边按钮摇签。',
        actionLabel: '🎋 摇一签',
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
        from: '谭道友',
        text: '来活了，小鱼干开着磨砂镜头想考考你，接不接？',
        escalatedText: '点右侧「接麦」开启第一场连麦盲猜。',
        actionLabel: '🎙️ 接小鱼干',
        persistent: true,
        onAction: () => this.acceptCaller('fish'),
      });
      return;
    }

    if (p === 'act3_challenge') {
      this.ensureCallerQueued('skeptic', announce);
      this.setPersistentGuide({
        id: 'guide-act3-skeptic',
        from: '谭道友',
        text: '物理系阿哲举着保温杯来踢馆，只给问 3 句，接不接？',
        escalatedText: '点「接麦」跟阿哲过两招，猜中送火箭。',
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
              ? '光猜路人不算数，大仙敢不敢接我的麦试试？'
              : '刚才手气不错啊，换我上麦考你一回？';
          this.tan.say(roast);
        }
        this.setPersistentGuide({
          id: 'guide-act4-tan',
          from: '谭道友',
          text: '光给路人算不算数，换我上麦让你猜一回？',
          escalatedText: '点「接谭道友」正面盲猜交锋。',
          actionLabel: '🎙️ 接谭道友',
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
        this.tan.say('对了，六个盲盒我都锁好了，来把每日猜猪？看看今天能不能躲过小红猪。');
      }
      this.setPersistentGuide({
        id: 'guide-act5-piggy',
        from: '谭道友',
        text: hasPaused
          ? '刚才那局猜猪进度留着呢，接着翻？'
          : '六个盲盒准备好了，来把《每日猜猪》？',
        escalatedText: '点桌角发光的小红猪或右侧按钮开盒。',
        actionLabel: hasPaused ? '🐷 继续猜猪' : '🐷 每日猜猪',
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
          from: '谭道友',
          text: '小王和室友在评论区吵起来了，橘子丢了找你断案。',
          escalatedText: '点「接麦断案」帮小王查出偷橘真凶。',
          actionLabel: '🍊 接麦断案',
          persistent: true,
          onAction: () => this.acceptCaller('bicker'),
        });
        return;
      }
      if (!f.act6RuleStormDone) {
        if (!this.tan.state.activeViolation) {
          if (this.tan.isMuted()) {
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
          from: '行规风波',
          text: '谭道友又开始钻空子了，点上方直接治他，或者立条新行规。',
          persistent: true,
        });
        return;
      }
    }

    if (p === 'act7_talisman_snow') {
      if (!f.act7TalismanDone) {
        if (announce && !this.tan.isMuted()) {
          this.tan.say('行，我认罚。不过大家老说你写符字帅，今晚顺手画一张？');
        }
        this.setPersistentGuide({
          id: 'guide-act7-brush',
          from: '谭道友',
          text: '点桌上的毛笔亲手画张符吧，后面真能派上用场。',
          escalatedText: '点桌上发光的「写符」画一张灵符。',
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
          this.pushViewerChat(10, '外面雨好像越下越大了，大仙揉揉水晶球看一眼？');
        }
        this.setPersistentGuide({
          id: 'guide-act7-snow',
          from: '谭道友',
          text: '外面这雨下得有点久，大仙揉揉水晶球或者喊一句让它停？',
          escalatedText: '揉一下发光的「水晶球」，或发一句“雨停下雪”。',
          actionLabel: '🔮 揉水晶球',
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
        this.tan.say(`雪下起来了。${this.tan.callDaxian()}，替别人算了一晚上，接个麦给自己算一卦吧？`);
      }
      this.setPersistentGuide({
        id: 'guide-act8-finale',
        from: '谭道友',
        text: '替大家算了一晚上，压轴这一卦给自己算吧——咱们飞过去看看。',
        escalatedText: '点右侧「压轴自算」接谭道友上麦。',
        actionLabel: '🎄 压轴自算',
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
        text: `大仙看看我，${req.teaser}`,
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

    const actBonus = Math.min(5, this.stats.callersHandled) * 2400;
    const targetBaseline = isClimax
      ? 28600
      : Math.round(620 + Math.pow(this.stats.heat, 1.75) * 6 + actBonus);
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
      // Keep bottom broadcast danmaku calm & unobtrusive during active calls
      if (Math.random() < 0.85) return;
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
        tag: '隔屏盲猜',
        mood: 'curious',
        blurred: true,
        sealedSecretLabel: '🔒 姿势/朝向/衣服已锁',
        secretRevealed: false,
        speakingUntil: Date.now() + 3000,
        lastLine: '大仙晚上好，我开了磨砂镜头。你猜猜我现在啥姿势、朝哪边、穿什么颜色？',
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
        tag: '正面盲猜考',
        mood: 'smug',
        blurred: true,
        sealedSecretLabel: '🔒 姿势/方位/动作已锁',
        secretRevealed: false,
        talismanSlappedUrl: this.tan.isSealed()
          ? this.tan.state.sealedTalismanUrl || undefined
          : undefined,
        speakingUntil: Date.now() + 3200,
        lastLine: `${this.tan.callDaxian()}，磨砂拉上了。我现在啥姿势、朝哪边、手里在干嘛——猜吧。`,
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
        tag: '每日猜猪',
        mood: 'happy',
        blurred: false,
        sealedSecretLabel: '🔒 六盒位置已锁',
        secretRevealed: false,
        talismanSlappedUrl: this.tan.isSealed()
          ? this.tan.state.sealedTalismanUrl || undefined
          : undefined,
        speakingUntil: Date.now() + 3000,
        lastLine: `${this.tan.callDaxian()}，六个盲盒我都锁好了，开翻吧。`,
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
        tag: '限3问·暗盒',
        mood: 'smug',
        blurred: false,
        sealedSecretLabel: '🔒 保温杯暗盒',
        secretRevealed: false,
        speakingUntil: Date.now() + 3200,
        lastLine: '大仙好，我这保温杯里装了样东西，不一定能吃喝。最多问 3 句，猜中我刷火箭。',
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
        tag: '橘子失踪案',
        mood: 'curious',
        blurred: false,
        sealedSecretLabel: '🔒 嫌疑人：室友/自己/野猫',
        secretRevealed: false,
        speakingUntil: Date.now() + 3200,
        lastLine: '大仙帮我评评理，我留着过节的最后一颗大橘子没了，室友在评论区死不承认。',
        turns: 0,
        probesUsed: 0,
        resolved: false,
        workingGuess: {},
        eliminated: [],
        discoveredClues: [],
        askedTopics: [],
        bickerSecret: secret,
      };
      this.schedule(1400, () => {
        if (this.activeCaller?.id === 'bicker') {
          this.pushViewerChat(15, secret.roommateDefense);
          this.recordClue(this.activeCaller, '室友辩解', secret.roommateDefense);
          this.cb.onActiveCallerChange({ ...this.activeCaller });
        }
      });
    } else if (id === 'worker') {
      const secret = rollWorkerSecret();
      const feeComment =
        this.signMode === 1
          ? '知道你牌子写着莫着俗钱，但还是先塞个元宝求安心。'
          : this.signMode === 2
          ? '看到大仙要吃饭了，先打赏个鸡腿钱。'
          : '先交个诚意押金。';
      state = {
        id,
        name: req.name,
        tag: '公司抽奖',
        mood: 'happy',
        blurred: false,
        sealedSecretLabel: '🔒 即将开奖',
        secretRevealed: false,
        speakingUntil: Date.now() + 3200,
        lastLine: `大仙救命，公司抽奖马上开了。${feeComment}帮我算算今晚能不能中？`,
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
        this.sendVirtualGift(req.name, 'ingot', '诚意元宝', '求保佑中个大奖。', 280);
      });
    } else if (id === 'traveler') {
      state = {
        id,
        name: req.name,
        tag: '远行指路',
        mood: 'curious',
        blurred: false,
        secretRevealed: false,
        speakingUntil: Date.now() + 3000,
        lastLine: '大仙好，攒了趟年假，纠结去洛杉矶、伦敦还是瑞士，你凭直觉帮我拍板吧。',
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
          ? '刚才把谭道友禁言笑死我了'
          : this.stats.talismansDrawn > 0
          ? '刚才那张符写得挺帅的'
          : this.stats.rainStopped
          ? '刚才喊停雨那一下真绝'
          : '蹲了一晚上没舍得走';
      state = {
        id,
        name: req.name,
        tag: '给猫起名',
        mood: 'happy',
        blurred: false,
        secretRevealed: false,
        speakingUntil: Date.now() + 3200,
        lastLine: `大仙好，${highlight}。明年准备养只胖小猫，帮我起个响亮点的名字吧？`,
        turns: 0,
        probesUsed: 0,
        resolved: false,
        workingGuess: {},
        eliminated: [],
        discoveredClues: [],
        askedTopics: [],
      };
    } else {
      // Unified V4.0 Mainline Act 1: 直播间压轴（大仙自算 → 谭道友连麦与行规回顾 → 亲笔符空间扭曲传送）
      this.startV4Adventure();
      return;
    }

    this.activeCaller = state;
    this.cb.onHighlightProp(null);
    this.cb.onActiveCallerChange({ ...state });
    // Only post a brief system connect notice in broadcast danmaku; actual caller speech lives in the dedicated caller card!
    this.pushChat({
      sender: '连麦',
      badge: '接通',
      badgeType: 'caller',
      text: `${state.name} 上麦了（${state.tag}）`,
    });
    this.cb.onDaxianReact(
      id === 'skeptic' || id === 'tan_blind_test' ? 'smug' : 'divine',
      id === 'tan_blind_test'
        ? '行啊，换你考我，来吧。'
        : id === 'tan_piggy_duel'
        ? '六个盒子而已，看我怎么翻。'
        : `连上了，${state.name}，慢慢说。`,
      2.6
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
      summary: `跳过「${c.name}」这题`,
      timestamp: Date.now(),
    });
    this.cb.onDaxianReact('smug', '这题不算了，下一位。', 2.6);
    this.callerSpeak('行，大仙真随性，那我先下去吃瓜了。', 'laughing');
    this.pushViewerChat(14, '不想算就不算，够干脆');
    this.saveSnapshot();
    this.schedule(1300, () => {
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
        sender: '连麦',
        badge: '下麦',
        badgeType: 'system',
        text: `${ended.name} 下麦了`,
      });
      if (!actuallyFinished) {
        this.cb.onDaxianReact('idle', '先歇口气，随时接着来。', 2.2);
      }
    }

    if (ended.id === 'fish' && actuallyFinished) {
      if (!this.flags.feeStormFired && !this.flags.rocketHitTreeFired) {
        this.flags.feeStormFired = true;
        this.recordPropChainEvent('fee_storm');
        this.schedule(900, () => {
          if (this.activeCaller) return;
          this.pushViewerChat(2, '大仙桌上写着不准不要钱，翻一下牌子看看背面写啥呗');
          if (!this.tan.isMuted()) {
            this.tan.say('开局不错。下一位物理系阿哲在排队了，也可以先翻翻桌上那块牌子。');
          }
        });
      }
    } else if (ended.id === 'skeptic' && actuallyFinished) {
      this.schedule(1100, () => {
        if (this.activeCaller) return;
        this.pushChat({
          sender: '钱包在哭',
          badge: '弹幕',
          badgeType: 'vip',
          text: '刚那把看傻了，我公司抽奖快开了，等会儿去候麦席排队。',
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
          reaction = `开奖了！我真中了【${sec.prize}】，大仙你这嘴真有点灵。`;
          this.sendVirtualGift('钱包在哭', 'rocket', '超级火箭', '沾点好运！', 720);
          this.addTitle('真算准了');
        } else if (!actuallyGood && !predictedGood) {
          reaction = `开奖了，果然是【${sec.prize}】😂 还好提前有心理准备。`;
          this.sendVirtualGift('钱包在哭', 'koi', '转运锦鲤', '虽然奖离谱，但算得准。', 380);
        } else {
          reaction = `开奖啦，结果是【${sec.prize}】！不准不要钱，元宝算图一乐。`;
          this.sendVirtualGift('钱包在哭', 'ingot', '元宝', '圣诞图个开心。', 340);
        }
        this.pushChat({
          sender: '钱包在哭',
          badge: '开奖回访',
          badgeType: 'callback',
          text: reaction,
        });
        this.cb.onDaxianReact(hit ? 'celebrate' : 'laugh', hit ? '看吧，早就看出来了。' : '没事，不准不要钱。', 3.0);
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
      this.cb.onDaxianReact('smug', '推一下眼镜，安静点。', 2.2);
      this.pushViewerChat(16, '又推眼镜装高人了');
      this.bumpHeatAndAudience(2, 60, 22);
    } else if (part === 'daxian_ear') {
      this.cb.onSound('boing');
      this.cb.onDaxianReact('shock', '别拽耳朵，歪了。', 2.0);
      this.pushViewerChat(0, '兔耳朵居然会回弹哈哈');
    } else if (part === 'daxian_hat') {
      this.cb.onSound('boing');
      this.cb.onDaxianReact('laugh', '帽子歪了，人没歪。', 2.0);
      if (!this.tan.isMuted()) {
        this.tan.say('帽子歪了一点，上面冬青叶还稳着。');
      }
    } else {
      this.cb.onSound('speak');
      this.cb.onDaxianReact('laugh', '别戳了，脸都要戳扁了。', 2.0);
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

    this.cb.onDaxianReact('divine', `${stick.rank}「${stick.title}」：${stick.verse}`, 3.6);
    this.pushChat({
      sender: '笑死了大仙',
      badge: '摇签',
      badgeType: 'host',
      isHost: true,
      text: `摇出${stick.rank}「${stick.title}」——${stick.verse}`,
    });
    this.bumpHeatAndAudience(4, 160, 75);

    if (wasFirstShake && !this.activeCaller) {
      this.setPersistentGuide(null);
      this.evaluatePhaseProgression();
      this.schedule(1100, () => {
        this.pushViewerChat(12, `接个${stick.rank}，${stick.title}挺好`);
      });
      this.scheduleBridge(2000, () => {
        if (!this.activeCaller) {
          this.syncDirectorGuide(true);
        }
      });
    } else if (this.activeCaller && !this.activeCaller.resolved) {
      this.schedule(1100, () => {
        if (!this.activeCaller) return;
        const c = this.activeCaller;
        if (c.id === 'tan_blind_test') {
          this.callerSpeak(`摇出「${stick.title}」？签筒可看不出我手里干嘛，接着猜吧。`, 'smug');
        } else if (c.id === 'fish') {
          this.callerSpeak(`「${stick.title}」？那大仙有感觉了没？`, 'curious');
        } else if (c.id === 'skeptic') {
          this.callerSpeak('摇签筒不算数啊，要问什么赶紧问，或者直接猜。', 'smug');
        } else if (c.id === 'bicker') {
          this.callerSpeak(`「${stick.title}」……这签算是在暗示谁偷的啊？`, 'curious');
        } else if (c.id === 'traveler') {
          this.callerSpeak(`「${stick.title}」听着不错，那大仙帮我挑一座城吧。`, 'happy');
        } else if (c.id === 'worker') {
          this.callerSpeak(`${stick.rank}？是不是说明我今晚抽奖稳了？`, 'happy');
        }
      });
    } else {
      this.schedule(1000, () => {
        this.pushViewerChat(12, `接个${stick.rank}好运`);
      });
    }
    if (fromGuideButton) {
      this.cb.onDaxianReact('divine', `出签：${stick.rank}「${stick.title}」。`, 3.2);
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
        this.cb.onDaxianReact('divine', '刚看过水晶球了，剩下的凭直觉。', 2.4);
        return;
      }
      c.crystalUsedOnCaller = true;

      if (c.id === 'fish' && c.fishSecret) {
        const s = c.fishSecret;
        const hint = `周围偏${
          s.facingCanon === 'lamp' || s.facingCanon === 'south'
            ? '暖光'
            : s.facingCanon === 'front'
            ? '屏幕正前方微光'
            : '窗边微凉'
        }，衣服色调偏${s.colorCanon === 'red' || s.colorCanon === 'green' ? '鲜明跳脱' : '素净沉稳'}。`;
        this.recordClue(c, '水晶球', hint);
        this.cb.onDaxianReact('divine', hint, 3.8);
        this.callerSpeak('诶？这水晶球还真感应到屋里大概感觉了。', 'shocked');
      } else if (c.id === 'tan_blind_test' && c.tanBlindSecret) {
        const s = c.tanBlindSecret;
        const hint = `朝向在${
          s.facingCanon === 'north' || s.facingCanon === 'south' ? '南北方向' : '东西方向'
        }，手边像是${
          s.activityCanon === 'sweet_potato' || s.activityCanon === 'milk_tea'
            ? '热乎的吃喝'
            : '细碎小动作'
        }。`;
        this.recordClue(c, '水晶球', hint);
        this.cb.onDaxianReact('divine', hint, 3.8);
        this.callerSpeak('行啊，水晶球还能扫个大概。不过范围还挺宽，继续猜。', 'shocked');
      } else if (c.id === 'skeptic' && c.skepticSecret) {
        const hint = `不占追问次数：${c.skepticSecret.clues.weight}`;
        this.recordClue(c, '水晶球分量', c.skepticSecret.clues.weight);
        this.cb.onDaxianReact('divine', hint, 3.8);
        this.callerSpeak('这都能靠水晶球探出来？行，不扣你次数。', 'curious');
      } else if (c.id === 'bicker' && c.bickerSecret) {
        const clue = '这案子里有误导信息，把垃圾桶、窗户和室友的话对照着看。';
        this.recordClue(c, '水晶球', clue);
        this.cb.onDaxianReact('divine', clue, 3.8);
        this.callerSpeak('有误导？那我得仔细听你盘问了。', 'shocked');
      } else {
        this.cb.onDaxianReact('divine', '感觉来了，今晚风水不错。', 2.8);
      }
      this.cb.onActiveCallerChange({ ...c });
      this.saveSnapshot();
      return;
    }

    const vibes = [
      '水晶球说，屏幕前这位今晚会笑出声。',
      '今晚风水偏旺，适合吃顿好的。',
      '水晶球里映出挺圆的月亮，好运快到了。',
    ];
    this.cb.onDaxianReact('divine', vibes[Math.floor(Math.random() * vibes.length)], 3.0);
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
    this.tan.recordMoment('把圣诞夜的雨喊停转雪了');
    this.recordChronicleMoment('把窗外圣诞夜的雨喊停转雪');

    this.windowScene = 'clearing';
    this.cb.onWindowChange('clearing', false);
    this.cb.onDaxianReact(
      'divine',
      reverseChaos ? '先震两声雷——然后，雨停，下雪。' : '等感觉来……好，窗外这雨，现在停。',
      3.8
    );
    this.cb.onSound('magic');

    this.schedule(2300, () => {
      this.windowScene = 'snow';
      this.cb.onWindowChange('snow', false);
      this.cb.onSound('christmas');
      this.bumpHeatAndAudience(10, 1400, 380);
      const verifyMsg =
        pred === 'heavier_rain'
          ? '刚说完雨不停，云散开直接下雪了，反向也算准哈哈'
          : '真停了，月亮出来还飘雪了';
      this.pushViewerChat(7, verifyMsg);
      this.pushViewerChat(15, '物理书先合上了，今晚听大仙的');
      this.tan.say('等等，这雨还真停了。牛啊大仙，送个雪景球。');
      this.sendVirtualGift('谭道友', 'snowglobe', '初雪雪景球', '真喊停了，服气。', 480);
      this.evaluatePhaseProgression();
      this.saveSnapshot();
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
      this.cb.onDaxianReact('smug', '心诚则灵，不准不要钱。', 2.6);
      this.pushViewerChat(2, '又翻回不准不要钱了，听听就好');
    } else if (this.signMode === 1) {
      this.cb.onDaxianReact('smug', '拿走拿走，莫着俗钱。', 2.8);
      if (this.activeCaller?.id === 'worker' && this.activeCaller.workerSecret) {
        this.activeCaller.workerSecret.bribeAccepted = false;
        this.callerSpeak('这么清高，那这卦估计挺准的。', 'happy');
      }
    } else {
      this.addTitle('大仙也要吃饭');
      this.cb.onDaxianReact('greedy', '开玩笑的，大仙也要吃饭的。', 2.8);
      this.pushViewerChat(14, '终于翻到实话了，大仙也要吃饭');
      this.bumpHeatAndAudience(4, 180, 100);
      if (this.activeCaller?.id === 'worker' && this.activeCaller.workerSecret) {
        this.activeCaller.workerSecret.bribeAccepted = true;
        this.callerSpeak('够坦诚，快帮我算今晚抽奖吧。', 'laughing');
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
    this.recordChronicleMoment(`亲手画了「${label}」灵符`);
    this.addTitle('亲笔写符');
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

    this.cb.onDaxianReact('smug', `「${label}」盖好印了，收好。`, 3.4);
    this.bumpHeatAndAudience(6, 520, 240);
    this.pushViewerChat(12, '这笔锋真挺帅的，求存图');

    if (this.activeCaller && !this.activeCaller.resolved) {
      if (this.isTanCallerId(this.activeCaller.id)) {
        this.callerSpeak('字确实挺帅，但你别往我镜头这边凑啊，要贴我脸上？', 'happy');
      } else {
        this.callerSpeak('现场画的符好帅，能顺手贴我镜头上沾点运气吗？', 'happy');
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
    this.cb.onDaxianReact('laugh', '送你一张，贴镜头上了。', 2.8);

    if (this.activeCaller.id === 'skeptic') {
      this.callerSpeak('别挡我摄像头啊喂，不过字写得还行。', 'laughing');
      this.pushViewerChat(14, '直接贴镜头上了哈哈哈');
    } else {
      this.callerSpeak('收到了，这张符我留着当好运壁纸。', 'happy');
      this.pushViewerChat(3, '实名羡慕，一对一贴符');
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
      this.addTitle('完美避开');
      this.tan.recordPiggyResult('小红猪', 5, true);
      this.tan.recordPredictionResult(false, '六选五避开小红猪');
      this.chronicle.piggyRecords.push({
        target: '小红猪',
        misses: 5,
        avoidedFive: true,
        timestamp: Date.now(),
      });
      this.recordChronicleMoment('六选五完美避开小红猪');
      this.cb.onDaxianReact(
        'shock',
        `真假？${boxNo}号又是${info.decoyName}，六选五全避开了……`,
        4.2
      );
      if (isTanHosting) {
        this.callerSpeak('哈哈居然又复刻了六选五避开小红猪。来把柠檬猪找找场子？', 'laughing');
      } else {
        this.tan.say('牛啊大仙，又一次六选五完美避开小红猪，这运气挺难得的。');
      }
      this.pushViewerChat(14, '六选一连避五个比一次猜中还难');
      this.sendVirtualGift('谭道友', 'piggy_balloon', '小红猪气球', '六选五全避开，值得纪念。', 720);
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
        this.recordChronicleMoment(`第 ${info.misses + 1} 盒抓出柠檬猪`);
      } else if (info.misses === 0) {
        this.addTitle('一发抓猪');
        this.recordChronicleMoment('第一盒直接抓出小红猪');
      } else {
        this.recordChronicleMoment(`第 ${info.misses + 1} 盒抓出小红猪`);
      }
      this.cb.onDaxianReact(
        'celebrate',
        info.misses === 0
          ? `${boxNo}号盒，第一下就抓到了${info.targetName}。`
          : `${boxNo}号盒，抓到${info.targetName}了，前面纯属热身。`,
        3.2
      );
      this.bumpHeatAndAudience(7, 580, 240);
      this.pushViewerChat(12, `${boxNo}号盒真中了${info.targetName}`);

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
          this.callerSpeak('行，连柠檬猪都抓到了，服气。送条锦鲤。', 'shocked');
          this.sendVirtualGift('谭道友', 'koi', '服气锦鲤', '这波认输。', 480);
        } else {
          this.callerSpeak(
            info.misses === 0
              ? '第一盒就抓到了？你偷看没。再来一局柠檬猪？'
              : '抓到了啊，再来把柠檬猪试试？',
            'shocked'
          );
        }
      }
      this.evaluatePhaseProgression();
      this.saveSnapshot();
    } else {
      this.cb.onSound('pig_miss');
      this.cb.onDaxianReact('laugh', `${boxNo}号盒是${info.decoyName}，继续翻。`, 2.2);
      if (info.targetName === '小红猪' && info.misses >= 3) {
        if (isTanHosting) {
          this.callerSpeak(`已经避开小红猪 ${info.misses} 回了，稳住啊大仙。`, 'laughing');
        } else {
          this.pushViewerChat(4, `已经连避小红猪 ${info.misses} 次了，有点紧张`);
        }
      } else if (info.targetName === '柠檬猪' && info.misses >= 2) {
        if (isTanHosting) {
          this.callerSpeak(`柠檬猪藏挺深，已经避开 ${info.misses} 盒了。`, 'laughing');
        } else {
          this.pushViewerChat(4, `柠檬猪真能藏，已经空了 ${info.misses} 盒`);
        }
      }
    }
  }

  public punishTan(action: TanPunishmentType, customRuleText?: string): void {
    this.lastPlayerActivity = Date.now();
    this.tan.applyPunishment(action, customRuleText);
  }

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

    this.pushChat({
      sender: '笑死了大仙',
      badge: '主播',
      badgeType: 'host',
      isHost: true,
      text,
    });
    this.cb.onSound('speak');

    // 0617 Hidden Anniversary Easter Egg
    if (parsed.globalIntents.easter0617) {
      this.chronicle.easter0617Found = true;
      this.recordPropChainEvent('easter_0617');
      this.addTitle('0617暗号');
      this.recordChronicleMoment('触发了 0617 暗号彩蛋');
      this.cb.onSound('christmas');
      this.cb.onDaxianReact('celebrate', text, 3.4);
      this.pushViewerChat(12, '0617 是什么暗号，怎么突然亮了一下');
      if (!this.tan.isMuted()) {
        this.schedule(750, () => {
          this.tan.say('哟，0617 都念出来了。从夏天走到圣诞夜，今晚挺吉利。');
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
      this.cb.onDaxianReact('celebrate', text, 3.0);
      this.pushViewerChat(14, '这感谢大哥的架势挺熟练啊。');
      this.bumpHeatAndAudience(5, 280, 180);
      if (Math.random() < 0.55) {
        this.sendVirtualGift('谭道友', 'rocket', '超级火箭', '客气了，再补一发。', 640);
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
      this.cb.onDaxianReact('divine', text, 3.0);
      this.pushViewerChat(7, '立完 flag 了，揉揉水晶球看灵不灵。');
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
      3.0
    );
    this.bumpHeatAndAudience(2, 75, 36);

    if (parsed.globalIntents.askSurrender) {
      if (this.tan.isMuted()) {
        this.pushViewerChat(14, '谭道友还在禁言呢，想认服都打不出字。');
      } else {
        this.tan.say(
          this.tan.state.memory.daxianHits >= this.tan.state.memory.daxianMisses
            ? `行吧，${this.tan.callDaxian()}今晚是挺准，我先服一半。`
            : `嘴上说服，翻车截图我还留着呢。`
        );
      }
    } else if (parsed.guesses.destinationScene) {
      this.windowScene = parsed.guesses.destinationScene;
      this.cb.onWindowChange(parsed.guesses.destinationScene, false);
      this.pushViewerChat(8, `窗外切到【${parsed.guesses.destination}】了，还挺好看。`);
    } else if (parsed.globalIntents.piggyMention) {
      this.pushViewerChat(5, '想猜猪点桌角小猪就行。');
    } else if (parsed.globalIntents.tanMention) {
      if (this.tan.isMuted()) {
        this.pushViewerChat(14, '别喊了，谭道友还在禁言呢。');
      } else {
        this.tan.say(`喊我干嘛${this.tan.callDaxian()}，就在这呢。`);
      }
    } else {
      const replies = [
        '这话听着还有点道理。',
        '先截图了，待会翻车拿出来对比。',
        '大仙你这语气挺稳啊。',
        '行，先点个赞再说。',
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
      this.cb.onDaxianReact('laugh', '他还在禁言呢，在麦上只能干瞪眼。', 2.6);
      return;
    }
    this.activeCaller.lastLine = line;
    this.activeCaller.mood = mood;
    this.activeCaller.speakingUntil = Date.now() + Math.min(4500, Math.max(1800, line.length * 85));
    // Caller dialogue & clues are rendered exclusively in #callerDialogueCard (NEVER mixed into #chatList danmaku!)
    this.cb.onActiveCallerChange({ ...this.activeCaller });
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
        tanQuip: '大仙，你一个字还没猜呢，就想看答案了？',
        hint: '随便猜一项也行，姿势、朝向或者衣服颜色。',
        blindOptions: [
          { label: '蒙：盘腿窝沙发、穿大红毛衣', say: '我猜你盘腿窝沙发，穿大红毛衣。' },
          { label: '蒙：躺床上、穿浅色睡衣', say: '我猜你躺床上，穿奶白色睡衣。' },
          { label: '蒙：趴桌前、面朝正前方', say: '我猜你趴在桌前，面朝正前方。' },
        ],
      };
    }
    if (c.id === 'tan_blind_test') {
      return {
        callerId: c.id,
        callerName: c.name,
        tanQuip: '一个字还没猜呢，这就想让我关磨砂？',
        hint: '好歹随便蒙一个姿势、朝向或者手里在干嘛。',
        blindOptions: [
          { label: '蒙：跷二郎腿、吃烤红薯', say: '我猜你跷着二郎腿，在吃烤红薯。' },
          { label: '蒙：盘腿坐椅子、手里转笔', say: '我猜你盘腿坐椅子，手里在转笔。' },
          { label: '蒙：站窗边朝北、偷偷截图', say: '我猜你站着朝北，在偷偷截图。' },
        ],
      };
    }
    if (c.id === 'skeptic') {
      return {
        callerId: c.id,
        callerName: c.name,
        tanQuip: '盒子里啥还没猜呢，阿哲可不让白看。',
        hint: '随便打字猜一样东西，或者猜空的也行。',
        blindOptions: [
          { label: '蒙：热红酒', say: '我猜里面是热红酒。' },
          { label: '蒙：橘猫手办', say: '我猜里面是橘猫手办。' },
          { label: '蒙：空的', say: '我猜里面是空的。' },
        ],
      };
    }
    return {
      callerId: c.id,
      callerName: c.name,
      tanQuip: '还没点名谁偷吃的呢，这就准备结案了？',
      hint: '挑一个嫌疑人定案，或者再问两条线索。',
      blindOptions: [
        { label: '断：室友偷吃的', say: '我断定是室友偷吃的。' },
        { label: '断：小王自己半夜吃的', say: '我断定是你自己半夜吃的。' },
        { label: '断：窗台路过的猫叼走的', say: '我断定是窗台路过的猫叼走的。' },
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
      this.callerSpeak('行，记下了！我先去盯抽奖屏，开奖回来跟你说。', 'happy');
    } else if (c.id === 'traveler') {
      c.chosenDestination = c.chosenDestination || '瑞士 · 阿尔卑斯山';
      c.resolved = true;
      this.callerSpeak(`决定了，就去【${c.chosenDestination}】！订完票回来冒泡。`, 'happy');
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
      this.callerSpeak('行吧大仙，那我先下麦看热闹去啦。', 'shocked');
      this.schedule(1100, () => this.hangUpCaller(false, true));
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
        this.callerSpeak('行，再来一局！我换完姿势和衣服了，开猜吧。', 'happy');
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
        this.callerSpeak('再来一局？行啊，我换好动作了，猜吧。', 'smug');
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
        this.callerSpeak('行，换了新东西放进盒子里，照样 3 次提问。', 'smug');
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
      this.schedule(600, () => {
        this.callerSpeak(
          llmReply || '哈哈这也太离谱了，我真没在火星修仙😂 来点正经的吧。',
          'laughing'
        );
        this.pushViewerChat(14, '大仙这脑洞越扯越远了。');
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
        this.callerSpeak('六个盲盒都摆好了，直接点开就行。', 'happy');
      } else {
        this.schedule(600, () =>
          this.callerSpeak('光嘴上说不算啊，点开盒直接翻。', 'laughing')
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
        this.schedule(650, () => {
          this.callerSpeak(`行，就听大仙的去【${picked}】，不纠结了！`, 'happy');
          this.bumpHeatAndAudience(6, 360, 180);
        });
      } else {
        this.schedule(600, () =>
          this.callerSpeak('洛杉矶、伦敦、瑞士，或者大仙随便帮我挑个地方？', 'curious')
        );
      }
      return;
    }

    // === CALLER 7: 钱包在哭 (Questions about prize pool NEVER resolve early!) ===
    if (c.id === 'worker' && c.workerSecret) {
      if (parsed.probes.prizePool || parsed.isQuestion) {
        this.schedule(600, () =>
          this.callerSpeak(
            '特等奖带薪休假一周，二等奖火锅双人券，三等奖暖手宝，保底是护手霜或者老板画大饼。大仙觉得我能中啥？',
            'curious'
          )
        );
        return;
      }
      if (/俗钱|拿走|退散|不要|莫着/.test(parsed.raw)) {
        c.workerSecret.bribeAccepted = false;
        this.schedule(600, () =>
          this.callerSpeak('行，不提红包了。大仙直接帮我看看今晚能不能中奖？', 'happy')
        );
        return;
      }
      c.workerSecret.playerPrediction = parsed.raw;
      c.resolved = true;
      const boldGood = /特等|中|稳|发财|大奖|休假|一定|必|火锅|暖手/.test(parsed.raw);
      this.schedule(650, () => {
        this.callerSpeak(
          boldGood
            ? '借大仙吉言！我先去盯抽奖屏，开奖回来汇报。'
            : '好扎心但挺真实😂 行，开奖了我回来报结果。',
          boldGood ? 'happy' : 'laughing'
        );
      });
      return;
    }

    if (c.id === 'veteran') {
      if (c.resolved) {
        this.callerSpeak(`「${c.namedCat}」这名字挺好听，我先下麦去刻猫牌啦。`, 'laughing');
        return;
      }
      if (parsed.isQuestion) {
        this.schedule(600, () =>
          this.callerSpeak('一只橘白胖猫，平时挺高冷的，大仙随便给起个名字就行。', 'happy')
        );
        return;
      }
      const cleaned = parsed.raw.replace(/^(就叫|叫它|赐名|起名|道号)[：:\s]*/, '').slice(0, 14);
      if (cleaned.length >= 1) {
        c.namedCat = cleaned;
        c.resolved = true;
        this.tan.recordMoment(`给熟客的小猫起名「${cleaned}」`);
        this.recordChronicleMoment(`给熟客的小猫起名「${cleaned}」`);
        this.chronicle.callerRecords.push({
          callerId: 'veteran',
          name: c.name,
          outcome: 'open',
          summary: `给小猫起名「${cleaned}」`,
          timestamp: Date.now(),
        });
        this.schedule(650, () => {
          this.callerSpeak(`「${cleaned}」这名字绝了，我就这么叫它！谢大仙！`, 'laughing');
          this.pushViewerChat(14, `「${cleaned}」，猫听了都得愣三秒。`);
          this.sendVirtualGift('锦鲤转发专业户', 'koi', '锦鲤', `小猫「${cleaned}」谢过！`, 420);
        });
      }
      return;
    }

    // === CALLER 9: 谭道友压轴 → 启动「咱们飞过去吧」 ===
    if (c.id === 'tandaoyou') {
      const destName =
        parsed.guesses.destination ||
        (parsed.raw.length >= 2 && !/^(你好|在吗|哈哈|嗯|好|开始)$/.test(parsed.raw)
          ? parsed.raw.slice(0, 18)
          : '');
      if (c.finaleStep === 'recap' && !destName) {
        c.finaleStep = 'wish';
        this.cb.onActiveCallerChange({ ...c });
        this.schedule(600, () =>
          this.callerSpeak(
            '来吧，给自己算一卦——洛杉矶看海、瑞士看雪，还是别的地方？选完咱们直接飞过去。',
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
        this.callerSpeak('服了服了，大仙今晚挺准的。', 'laughing');
      } else {
        this.callerSpeak('今天挺好玩的，想再来一局随时喊我，不然我先下麦啦。', 'laughing');
      }
      return;
    }

    if (parsed.intent === 'final_confirm') {
      this.recordFishGuesses(c, parsed);
      if (!this.hasAnyWorkingGuess(c)) {
        this.triggerCallerReveal();
        return;
      }
      this.schedule(550, () => this.revealFishCaller());
      return;
    }

    if (parsed.intent === 'negate_candidate' && parsed.negatedGuesses.label) {
      const lbl = parsed.negatedGuesses.label;
      if (!c.eliminated.includes(lbl)) c.eliminated.push(lbl);
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(550, () =>
        this.callerSpeak(`行，把「${lbl}」先划掉。`, 'curious')
      );
      return;
    }

    // Multi-layer INDIRECT clues (natural human answers, no repetitive manual suffixes!)
    if (parsed.intent === 'probe_question') {
      const depth = (c.bucketDepth = c.bucketDepth || {});
      const answers: string[] = [];

      if (parsed.probes.furniture || parsed.probes.posture || parsed.probes.legMotion || parsed.probes.sound) {
        const d = depth.posture || 0;
        depth.posture = d + 1;
        const layers: Record<typeof s.postureCanon, string[]> = {
          lounging: [
            '挺放松的，身下软乎乎的，周围有点布料摩擦声。',
            '背后靠着挺软的东西，重心很低，脚完全没沾地。',
          ],
          crossleg: [
            '窝在软座里看直播呢，脚缩在一块没沾地。',
            '没躺平，上身还直着，两条腿盘在一块。',
          ],
          crossed_knee: [
            '坐着呢，不过没老实坐正，有一条腿搭得挺高。',
            '悬空那只脚还跟着节奏在微微晃呢。',
          ],
          leaning: [
            '离屏幕挺近的，手肘下面垫着硬平面。',
            '上身微微往前倾着，下巴差不多撑在手边。',
          ],
          standing: [
            '听不到床垫或沙发响，我重心还挺高的。',
            '双脚踩在地板上呢，整个人立得挺直。',
          ],
        };
        const list = layers[s.postureCanon];
        const pClue = list[Math.min(d, list.length - 1)];
        answers.push(pClue);
        this.recordClue(c, d === 0 ? '姿势' : '姿势补充', pClue);
      }

      if (parsed.probes.light || parsed.probes.direction || parsed.probes.window) {
        const d = depth.facing || 0;
        depth.facing = d + 1;
        const layers: Record<typeof s.facingCanon, string[]> = {
          window: [
            '外头的雪光从我身后透过来，后背稍微有点凉。',
            '所以我没冲着窗户那边，背对着玻璃坐的。',
          ],
          lamp: [
            '脸前面暖烘烘的，有束暖黄的光正照在眼前。',
            '那盏小台灯就在我正对面。',
          ],
          front: [
            '屏幕的光正好照在脸上，视野挺正的。',
            '头没偏也没背光，就是正对着前面看直播。',
          ],
          north: [
            '正面偶尔吹过一点凉风，屋里这侧偏冷。',
            '按方向算，我正冲着偏北那头坐着。',
          ],
          south: [
            '面前空气挺暖和，正冲着暖气和采光那侧。',
            '按方向算，我正冲着偏南那边。',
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
            '穿得挺有节日感的，偏暖色，看着很精神。',
            '厚实针织的，跟圣诞挂饰挺搭。',
          ],
          green: [
            '穿得挺宽松像居家服，不过颜色还挺跳脱的。',
            '不是暖色也不是纯白，冷调里偏亮眼的那种。',
          ],
          white: [
            '穿得软软的挺舒服，颜色很素净，一点不刺眼。',
            '特别浅淡的那种色系，跟雪颜色差不多。',
          ],
          blue: [
            '穿得挺厚实，颜色偏深偏低调。',
            '不是红也不是浅色，偏冷偏深的冬日外套调。',
          ],
        };
        const list = layers[s.colorCanon];
        const cClue = list[Math.min(d, list.length - 1)];
        answers.push(cClue);
        this.recordClue(c, d === 0 ? '穿着' : '穿着补充', cClue);
      }

      if (answers.length === 0 && parsed.probes.environmentExtra) {
        const envHint = '屋里挺安静的，桌上就放了杯温水。';
        answers.push(envHint);
        this.recordClue(c, '屋里细节', envHint);
      }

      if (answers.length > 0) {
        this.cb.onActiveCallerChange({ ...c });
        this.syncDirectorGuide(false);
        this.schedule(550, () =>
          this.callerSpeak(answers.join(' '), 'curious')
        );
        return;
      }

      this.schedule(550, () =>
        this.callerSpeak(
          llmReply || '这个不能直接说呀，问问家具、光线或者衣服深浅还行。',
          llmMood || 'curious'
        )
      );
      return;
    }

    // Tentative Guess / Revision / Direct Guess — short human reaction (UI bar shows 已记下!)
    const updated = this.recordFishGuesses(c, parsed);
    if (updated.length > 0) {
      this.cb.onActiveCallerChange({ ...c });
      this.syncDirectorGuide(false);
      const count = [c.workingGuess.posture, c.workingGuess.facing, c.workingGuess.color].filter(Boolean).length;

      let reply = '';
      if (parsed.intent === 'revise_guess') {
        reply = count === 3 ? '改口了啊，行，按你最新说的算。要关磨砂了吗？' : '行，按你改口后的记下了。';
      } else if (count === 3) {
        reply = '三项都说齐了，大仙确定不改就点揭晓？';
      } else {
        const shortAcks = ['行，记下了。还要继续猜别的吗？', '记下了，感觉挺接近了？', '听着还挺像那么回事，要补猜还是直接开镜头？'];
        reply = shortAcks[c.turns % shortAcks.length];
      }
      this.schedule(550, () => this.callerSpeak(reply, 'happy'));
      return;
    }

    if (llmReply) {
      this.schedule(550, () => this.callerSpeak(llmReply, llmMood || 'curious'));
    } else {
      this.replyWithOptionalAI(
        c,
        parsed.raw,
        '别卖关子了大仙，问点线索或者直接猜呗。'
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

  // Strictly 100% locally scripted Tan Daoyou — NEVER uses AI to simulate Tan!
  private handleTanBlindTurn(c: ActiveCallerState, parsed: ParsedUtterance): void {
    const s = c.tanBlindSecret!;
    if (c.resolved) {
      if (parsed.globalIntents.askSurrender) {
        const hits = c.revealResult?.hitCount || 0;
        const reply =
          hits >= 2
            ? `行吧，算${this.tan.callDaxian()}厉害，这局我认输。下一把猜猪再见。`
            : hits === 1
            ? `勉强算你过关，中了一项。挂麦去猜猪？`
            : `三项全避开还问我服不服？行，嘴硬这块我服。`;
        this.schedule(550, () => this.callerSpeak(reply, hits >= 2 ? 'shocked' : 'laughing'));
        return;
      }
      this.schedule(550, () =>
        this.callerSpeak('想再来一局就说一声，不然挂麦准备猜猪。', 'laughing')
      );
      return;
    }

    if (parsed.intent === 'final_confirm') {
      this.recordTanBlindGuesses(c, parsed);
      if (!this.hasAnyWorkingGuess(c)) {
        this.triggerCallerReveal();
        return;
      }
      this.schedule(550, () => this.revealTanBlindCaller());
      return;
    }

    if (parsed.intent === 'negate_candidate' && parsed.negatedGuesses.label) {
      const lbl = parsed.negatedGuesses.label;
      if (!c.eliminated.includes(lbl)) c.eliminated.push(lbl);
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(550, () =>
        this.callerSpeak(`排除了「${lbl}」？行，继续。`, 'smug')
      );
      return;
    }

    // Playful low-hint blind test
    if (parsed.intent === 'probe_question') {
      const clues: string[] = [];
      if (parsed.probes.sound || parsed.probes.activity) {
        const aClue =
          s.activityCanon === 'spin_pen'
            ? '手边偶尔有点哒哒的轻响，反正不是在吃东西。'
            : s.activityCanon === 'screenshot'
            ? '除了鼠标和手机响一声，我啥也没干。'
            : s.activityCanon === 'sweet_potato'
            ? '有点拆纸袋的声音，冬天总得垫垫肚子。'
            : '手挺暖和的，偶尔有杯子碰桌面的声音。';
        clues.push(aClue);
        this.recordClue(c, '手里动静', aClue);
      }
      if (parsed.probes.smell || parsed.probes.temp) {
        const sClue =
          s.activityCanon === 'sweet_potato'
            ? '屋里有点香甜的烤味。'
            : s.activityCanon === 'milk_tea'
            ? '有一点奶香茶味，挺暖手。'
            : '没啥吃的味儿，纯书房。';
        clues.push(sClue);
        this.recordClue(c, '气味/温度', sClue);
      }
      if (parsed.probes.light || parsed.probes.direction || parsed.probes.window) {
        const dClue =
          s.facingCanon === 'north' || s.facingCanon === 'south'
            ? '机位是南北朝向的，朝哪边你自己猜。'
            : '机位是东西朝向的，对着哪边不剧透。';
        clues.push(dClue);
        this.recordClue(c, '方位线索', dClue);
      }
      if (parsed.probes.posture || parsed.probes.furniture || parsed.probes.legMotion) {
        const pClue =
          s.postureCanon === 'standing'
            ? '没坐着，人站得挺直的。'
            : s.postureCanon === 'leaning'
            ? '离屏幕挺近，上身有点前倾。'
            : '待在椅子里呢，腿怎么放自己猜。';
        clues.push(pClue);
        this.recordClue(c, '姿势线索', pClue);
      }

      if (clues.length > 0) {
        this.cb.onActiveCallerChange({ ...c });
        this.schedule(550, () =>
          this.callerSpeak(clues.join(' '), 'curious')
        );
        return;
      }
      this.schedule(550, () =>
        this.callerSpeak(`这题纯靠直觉，问声音、气味或方位还行。`, 'smug')
      );
      return;
    }

    const updated = this.recordTanBlindGuesses(c, parsed);
    if (updated.length > 0) {
      this.cb.onActiveCallerChange({ ...c });
      const count = [c.workingGuess.posture, c.workingGuess.facing, c.workingGuess.activity].filter(Boolean).length;
      const line =
        parsed.intent === 'revise_guess'
          ? count === 3
            ? '改口了啊，按最新的算。关磨砂吗？'
            : '行，按你改口后的记下了。'
          : count === 3
          ? '三项齐了，确定不改就点揭晓。'
          : '记下了，还猜别的吗？';
      this.schedule(550, () => this.callerSpeak(line, 'smug'));
      return;
    }

    this.schedule(550, () =>
      this.callerSpeak(`别光铺垫呀${this.tan.callDaxian()}，猜我姿势、朝向还是手里在干嘛？`, 'smug')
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
          hit ? '服了服了，这把你是真猜中了。' : '这局算我赢，不过你嘴硬这块挺稳。',
          hit ? 'shocked' : 'laughing'
        );
        return;
      }
      this.callerSpeak('想再猜一次就喊再来一局，不然先挂麦啦。', 'laughing');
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
      this.schedule(550, () => this.revealSkepticCaller());
      return;
    }

    if (parsed.intent === 'negate_candidate' && parsed.negatedGuesses.label) {
      const lbl = parsed.negatedGuesses.label;
      if (!c.eliminated.includes(lbl)) c.eliminated.push(lbl);
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(550, () =>
        this.callerSpeak(`排除「${lbl}」不算提问次数，还剩 ${probesLeft} 次。`, 'curious')
      );
      return;
    }

    // Strict 3-probe limit
    if (parsed.intent === 'probe_question') {
      if (c.probesUsed >= maxProbes) {
        this.schedule(550, () =>
          this.callerSpeak('3 次提问用完啦，直接猜里面是啥吧。', 'smug')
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
        this.schedule(550, () =>
          this.callerSpeak(
            `你是打算直接猜「${guessName}」开盖吗？确定的话直接说“我猜是${guessName}”。`,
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
              `刚才问过啦：${explicitPieces.map((x) => x.text).join(' ')} 不扣次数，换个角度问。`,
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
        this.recordClue(c, '补充提示', s.clues.redHerring);
        cluePieces.push({ tag: '补充', text: s.clues.redHerring });
      }

      const remaining = Math.max(0, maxProbes - c.probesUsed);
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(550, () =>
        this.callerSpeak(
          `${cluePieces.map((x) => x.text).join(' ')}${
            remaining > 0 ? '' : ' 3 次提问用完咯，开猜吧。'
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
        this.schedule(550, () =>
          this.callerSpeak(`暂定「${c.workingGuess.itemLabel}」对吧？还要继续问，还是直接开盖？`, 'smug')
        );
        return;
      }
      this.schedule(600, () => this.revealSkepticCaller());
      return;
    }

    // Unscripted arbitrary item guesses always accepted
    const freeItem = extractUnscriptedItemGuess(parsed.raw, parsed);
    if (freeItem) {
      c.workingGuess.item = undefined;
      c.workingGuess.freeItemText = freeItem;
      c.workingGuess.itemLabel = freeItem;
      c.workingGuess.rawText = parsed.raw;
      this.cb.onActiveCallerChange({ ...c });

      if (probesLeft > 0 && (parsed.isTentative || parsed.isRevision)) {
        this.schedule(550, () =>
          this.callerSpeak(`先记下「${freeItem}」，还要再问吗？`, 'smug')
        );
        return;
      }
      this.schedule(600, () => this.revealSkepticCaller());
      return;
    }

    this.schedule(550, () =>
      this.callerSpeak(
        llmReply ||
          (probesLeft > 0
            ? `还有 ${probesLeft} 次提问，问声音、气味、温度或者直接猜就行。`
            : '提问用完啦，直接报答案开盖吧。'),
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
      this.callerSpeak('谢大仙，下次宿舍丢东西还来找你。', 'laughing');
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
      this.schedule(550, () => this.revealBickerCaller());
      return;
    }

    if (parsed.intent === 'negate_candidate' && parsed.negatedGuesses.culprit) {
      const lbl = CULPRIT_LABELS[parsed.negatedGuesses.culprit];
      if (!c.eliminated.includes(lbl)) c.eliminated.push(lbl);
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(550, () => {
        if (parsed.negatedGuesses.culprit === 'roommate') {
          this.pushViewerChat(15, '我就说不是我吧！总算有人信了。');
          this.callerSpeak('不是室友？那难道是我自己半夜吃的，还是窗外猫进来了？', 'shocked');
        } else {
          this.callerSpeak(`先把「${lbl}」排除掉。大仙还想问啥？`, 'curious');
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
        this.recordClue(c, '垃圾桶', s.clues.trash);
      }
      if (parsed.probes.smell) {
        replies.push(s.clues.smell);
        this.recordClue(c, '气味', s.clues.smell);
        triggerRoommateSlip = true;
      }

      if (replies.length > 0) {
        this.cb.onActiveCallerChange({ ...c });
        this.schedule(550, () => {
          this.callerSpeak(replies.join(' '), 'curious');
        });
        if (triggerRoommateSlip) {
          this.schedule(1400, () => {
            if (this.activeCaller?.id === 'bicker' && !this.activeCaller.resolved) {
              this.pushViewerChat(15, s.clues.roommateSlip);
              this.recordClue(this.activeCaller, '室友弹幕', s.clues.roommateSlip);
              this.cb.onActiveCallerChange({ ...this.activeCaller });
            }
          });
        }
        return;
      }

      this.schedule(550, () =>
        this.callerSpeak(
          llmReply || '可以问橘子放哪、窗户开了没、垃圾桶有啥，或者室友昨晚几点回的。',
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
        this.schedule(550, () =>
          this.callerSpeak(`先怀疑「${c.workingGuess.culpritLabel}」对吧？还要再问还是直接结案？`, 'curious')
        );
        return;
      }
      this.schedule(600, () => this.revealBickerCaller());
      return;
    }

    this.schedule(550, () => {
      this.callerSpeak(
        llmReply || '大仙别光看热闹呀，要查窗户垃圾桶，还是直接说谁偷吃了？',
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
    const truth = `${s.posture}、${s.facing}、${s.color}`;
    this.tan.recordPredictionResult(hits >= 1, '隔屏盲猜');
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
      this.addTitle('真算准了');
      reaction = `关磨砂了，你居然猜中 ${hits} 项！我真是${truth}，牛啊大仙，送你一发火箭！`;
      rewardNote = '🚀 小鱼干不加辣 送出超级火箭';
      this.cb.onDaxianReact('smug', '推一下眼镜，基本操作。', 3.4);
      this.sendVirtualGift('小鱼干不加辣', 'rocket', '超级火箭', '有点东西！', 850);
      this.tan.say(`还真让你猜中 ${hits} 项，刚那火箭差点把圣诞树撞歪了。`);
    } else if (hits === 1) {
      reaction = `关磨砂啦，中了一项！其实我是${truth}，直觉还可以。`;
      rewardNote = '🎏 小鱼干不加辣 送出转运锦鲤';
      this.cb.onDaxianReact('celebrate', '中一项也算准，剩下是网络延迟。', 3.4);
      this.sendVirtualGift('小鱼干不加辣', 'koi', '转运锦鲤', '猜中一项也不错了！', 460);
    } else {
      reaction = `揭晓啦，其实我是${truth}！全错哈哈，信号串隔壁屋去了吧？`;
      rewardNote = '💰 小鱼干不加辣 送出元宝';
      this.cb.onDaxianReact('shock', '不对，肯定是你刚才偷偷换衣服了。不准不要钱！', 3.4);
      this.sendVirtualGift('小鱼干不加辣', 'ingot', '元宝', '不准不要钱，图一乐。', 360);
      this.schedule(1400, () => {
        if (!this.tan.isMuted()) {
          this.tan.say('记一下：精准避开正确答案 +1。');
        }
      });
    }

    const revealResult: CallerRevealResult = {
      title:
        hits === 3
          ? '🎯 三项全中'
          : hits >= 2
          ? `🔥 猜中 ${hits}/3 项`
          : hits === 1
          ? '✨ 猜中 1/3 项'
          : '😂 完美避开全部答案',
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
    const truth = `${s.posture}、${s.facing}、${s.activity} ${s.activityEmoji}`;
    this.tan.recordPredictionResult(hits >= 1, '谭道友摸底盲猜');
    this.chronicle.callerRecords.push({
      callerId: 'tan_blind_test',
      name: '谭道友',
      outcome: hits >= 2 ? 'hit' : hits === 1 ? 'partial' : 'miss',
      summary: `盲猜谭道友命中 ${hits}/3 项`,
      timestamp: Date.now(),
    });

    let reaction = '';
    let rewardNote = '';
    if (hits >= 2) {
      this.tan.state.memory.tanOutsmartedCount++;
      this.addTitle('识破谭道友');
      this.tan.recordMoment(`隔屏盲猜谭道友中了${hits}项`);
      this.recordChronicleMoment(`隔屏盲猜谭道友中了 ${hits} 项`);
      reaction = `关磨砂了，我认输。你还真猜中 ${hits} 项，我确实在${truth}。火箭刷上了。`;
      rewardNote = '🚀 谭道友 送出超级火箭';
      this.cb.onDaxianReact('smug', '服不服？小动作藏不住的。', 3.4);
      this.sendVirtualGift('谭道友', 'rocket', '超级火箭', '这局算你厉害。', 950);
    } else if (hits === 1) {
      reaction = `揭晓了，其实是${truth}。中了一项，勉强算${this.tan.callDaxian()}过关。`;
      rewardNote = '💰 谭道友 送出元宝';
      this.cb.onDaxianReact('celebrate', '中一项也是准。', 3.0);
      this.sendVirtualGift('谭道友', 'ingot', '元宝', '算你及格，待会猜猪见。', 460);
    } else {
      reaction = `关磨砂了，其实是${truth}，三项全避开。待会猜猪别手抖啊。`;
      rewardNote = '💰 谭道友 送出元宝';
      this.cb.onDaxianReact('shock', '你肯定是刚才听见我答案临时换姿势的。', 3.4);
      this.sendVirtualGift('谭道友', 'ingot', '元宝', '图一乐。', 420);
      this.pushViewerChat(14, '榜一考倒大仙正在得意呢，大仙点他画面治治他。');
    }

    const revealResult: CallerRevealResult = {
      title: hits >= 2 ? `🔥 识破谭道友 (${hits}/3)` : hits === 1 ? '✨ 勉强过关 (1/3)' : '😂 三项全避开',
      subtitle: '谭道友镜头磨砂已揭开',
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
    this.tan.recordPredictionResult(hit, '不锈钢暗盒盲猜');
    this.chronicle.callerRecords.push({
      callerId: 'skeptic',
      name: c.name,
      outcome: hit ? 'hit' : 'miss',
      summary: hit ? `暗盒猜中【${s.item}】` : `暗盒猜「${guessedLabel}」，开盖是「${s.item}」`,
      timestamp: Date.now(),
    });

    let reaction = '';
    let rewardNote = '';
    if (hit) {
      this.addTitle('暗盒猜中');
      this.recordChronicleMoment(`暗盒盲猜一发猜中【${s.item}】`);
      reaction = `拧开盖子了……里面还真是【${s.item}】${s.emoji}。行，这把你真猜中了，火箭刷上。`;
      rewardNote = '🚀 物理系阿哲 送出超级火箭';
      this.cb.onDaxianReact('smug', '谢大哥火箭，我就说直觉很准。', 3.4);
      this.sendVirtualGift('物理系阿哲', 'rocket', '超级火箭', '愿赌服输。', 900);
    } else {
      this.recordChronicleMoment(`暗盒猜「${guessedLabel}」，其实是「${s.item}」`);
      reaction = `开盖了：你猜「${guessedLabel}」，其实是【${s.item}】${s.emoji}。不过挺好玩的，锦鲤照送。`;
      rewardNote = '🎏 物理系阿哲 送出转运锦鲤';
      this.cb.onDaxianReact('laugh', '铁盒子挡信号了，不准不要钱。', 3.4);
      this.sendVirtualGift('物理系阿哲', 'koi', '转运锦鲤', '挺好玩的，关注了。', 440);
    }

    const revealResult: CallerRevealResult = {
      title: hit ? '🎯 一发猜中暗盒' : '😂 铁盒挡信号了',
      subtitle: '暗盒开盖真相',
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
    this.tan.recordPredictionResult(hit, '宿舍橘子断案');
    this.chronicle.callerRecords.push({
      callerId: 'bicker',
      name: c.name,
      outcome: hit ? 'hit' : 'miss',
      summary: hit ? `橘子失踪案断出真凶（${s.culpritLabel}）` : `橘子失踪案调解（真相：${s.culpritLabel}）`,
      timestamp: Date.now(),
    });

    let reaction = '';
    let rewardNote = '';
    if (hit) {
      this.addTitle('橘子侦探');
      this.recordChronicleMoment('宿舍橘子失踪案断出真凶');
      reaction = `大仙真断准了，确实是【${s.culpritLabel}】——${s.truthLine}`;
      rewardNote = '🎏 熬夜冠军小王 送出转运锦鲤';
      this.cb.onDaxianReact('smug', '案子破了，一颗橘子也跑不了。', 3.4);
      this.sendVirtualGift('熬夜冠军小王', 'koi', '转运锦鲤', '谢大仙断案！', 520);
    } else {
      reaction = `刚查明白了，其实是【${s.culpritLabel}】——${s.truthLine} 差点冤枉错人啦。`;
      rewardNote = '💰 熬夜冠军小王 送出橘子元宝';
      this.cb.onDaxianReact('laugh', '圣诞夜别为一颗橘子闹别扭，一人一半算了。', 3.4);
      this.sendVirtualGift('熬夜冠军小王', 'ingot', '橘子元宝', '行，听大仙的。', 380);
    }
    this.pushViewerChat(
      15,
      s.culprit === 'roommate'
        ? '行吧被发现了，明天给你买一箱砂糖橘赔罪。'
        : '看吧我就说不是我！谢大仙还我清白。'
    );

    const revealResult: CallerRevealResult = {
      title: hit ? '⚖️ 橘子案真相大白' : '🍊 误判现场 · 当场和解',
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

  // --- Launch Interactive Christmas Journey ---

  public launchChristmasJourney(_destinationName: string, _preferredStart: JourneyStopId = 'swiss_town'): void {
    this.startV4Adventure();
  }

  // --- Return to Studio, Interactive Cake & Formal Sign-Off ---

  public completeChristmasJourney(finalJourney: JourneyState): void {
    this.journey = { ...structuredClone(finalJourney), active: false, completed: true };
    this.stats.finaleChapter.journeyCompleted = true;
    this.stats.phase = 'act10_finale';
    this.finaleCakeActive = true;
    this.windowScene = 'alps_finale';
    this.stats.heat = 100;
    this.stats.viewers = Math.max(this.stats.viewers, 28600);
    this.stats.peakViewers = Math.max(this.stats.peakViewers, 28600);
    this.stats.likes += 1224;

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
      '回来啦。桌上摆了圣诞蛋糕，点一下先切第一块。🎂',
      4.5
    );

    this.sendVirtualGift('谭道友', 'cake', '一对一圣诞蛋糕', '圣诞快乐，你先吃第一口。', 0);
    this.schedule(1100, () => {
      this.sendVirtualGift('谭道友', 'rocket', '圣诞收官火箭', '今晚辛苦了。', 0);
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
            text: '圣诞快乐大仙，今晚从头笑到尾，明年见。🎄',
          });
        });
        delay += 800;
      } else if (rec.callerId === 'skeptic') {
        this.schedule(delay, () => {
          this.pushChat({
            sender: '物理系阿哲',
            badge: '返场',
            badgeType: 'callback',
            text: '圣诞快乐，明年继续来踢馆。',
          });
        });
        delay += 800;
      } else if (rec.callerId === 'bicker') {
        this.schedule(delay, () => {
          this.pushChat({
            sender: '熬夜冠军小王',
            badge: '返场',
            badgeType: 'callback',
            text: '我跟室友买了一箱砂糖橘和好啦，圣诞快乐！🍊',
          });
        });
        delay += 800;
      }
    }

    this.showSignOffCue();
    this.saveSnapshot();
  }

  private showSignOffCue(): void {
    this.setPersistentGuide({
      id: 'cue-act10-signoff',
      from: '圣诞收官 · 正式下播',
      text: this.cakeCut
        ? '蛋糕切好了，点【正式下播】领 2026 圣诞留念海报。'
        : '点桌角切一下圣诞蛋糕，切完点【正式下播】领留念海报。',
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
    this.recordChronicleMoment(`旅途收下纪念品【${souvenir.item}】`);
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
      '2026 圣诞特别场就到这啦，圣诞快乐，明年也平安顺遂。🎄',
      4.5
    );
    this.tan.say(
      '顺便补最后一条行规：明年圣诞还得继续开播。好了，圣诞快乐，道友。'
    );
    this.saveSnapshot();
    this.cb.onShowSouvenir();
  }
}
