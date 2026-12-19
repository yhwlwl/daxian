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
  LockedGiftBoxSecret,
  NaturalSchedulerState,
  PendingCallbackEvent,
  PersistedLiveSave,
  PropChainEventId,
  PropId,
  RevealBreakdownRow,
  SchedulerBeatId,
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
  areAllMainlinePrereqsResolved,
  createInitialSchedulerState,
  derivePhaseFromScheduler,
  evaluateIdleNudge,
  getNextMainlineBeat,
  setBeatStatus,
  syncSchedulerFromTruth,
} from './scheduler';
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
  rollChoiceDivineSecret,
  rollFishSecret,
  rollGiftBoxSecret,
  rollReverseQuizSecret,
  rollSkepticSecret,
  rollTanBlindSecret,
  rollWorkerSecret,
} from './content';
import {
  ACTIVITY_LABELS,
  COLOR_LABELS,
  CULPRIT_LABELS,
  FACING_LABELS,
  GIFT_ITEM_LABELS,
  ITEM_LABELS,
  POSTURE_LABELS,
  ParsedUtterance,
  extractUnscriptedItemGuess,
  isOrdinaryChitchat,
  parsePlayerUtterance,
} from './nlp';
import {
  LLMStructuredAssist,
  isRuntimeAIEnabled,
  tryOptionalStructuredAssist,
} from './aiAdapter';
import { TanDaoyouEngine } from './tanEngine';

const SAVE_KEY = new URLSearchParams(location.search).get('debug')==='1'?'daxian_test_v58':'daxian_2026_live_save_v4';

export function loadSavedBroadcast(): PersistedLiveSave | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedLiveSave;
    if (parsed?.version !== 4 || !parsed.stats || !parsed.tan || !parsed.chronicle) return null;
    // Silent migration: drop legacy studioPaused toggle from pre-VNext saves
    if ('studioPaused' in parsed) {
      delete parsed.studioPaused;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearSavedBroadcast(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
    if(SAVE_KEY==='daxian_test_v58')return;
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
    reversePiggyRecords: [],
    piggySealedCount: 0,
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
    act5RedPiggyDone: false,
    act5LemonPiggyDone: false,
    reversePiggyDone: false,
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
      | 'burp'
      | 'pop'
      | 'sneeze'
      | 'paper_slap'
      | 'cup_clink'
      | 'train_whistle'
      | 'window_slap'
      | 'switch_click'
      | 'ticket_slap'
      | 'door_creak'
      | 'fire_ignite'
      | 'fire_poke'
      | 'talisman_hum'
      | 'levitate_whoosh'
      | 'float_settle'
      | 'star_chime'
  ) => void;
  onTalismanFly?: (target: 'tan' | 'piggy' | 'caller', dataUrl: string) => void;
  onSealDeskPiggy?: (dataUrl: string) => void;
}

export class BroadcastSimulation {
  public cb: SimCallbacks;
  public tan: TanDaoyouEngine;
  public chronicle: BroadcastChronicle = createInitialChronicle();
  public flags: DirectorMilestoneFlags = createInitialFlags();
  public journey: JourneyState = createInitialJourneyState();
  public v4Progress: V4StoryProgress = createInitialV4Progress();
  public scheduler: NaturalSchedulerState = createInitialSchedulerState();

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
  private userTypingUntil = 0;
  private overlayBusy = false;
  private callerAISequence = 0;
  private callerHistory = new WeakMap<ActiveCallerState, string[]>();
  private lastGuideIssuedAt = Date.now();
  private currentGuideId: string | null = null;
  private lastInputSig = '';
  private lastInputAt = 0;
  private msgSeq = 0;
  private recentChats: ChatMessage[] = [];
  private recentAmbientTexts: string[] = [];
  private recentViewerUsed: number[] = [];
  private pendingCallbacks: PendingCallbackEvent[] = [];
  private firedCallbackIds = new Set<string>();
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

  public isSideCallerId(id: CallerId): boolean {
    return (
      id === 'worker' ||
      id === 'traveler' ||
      id === 'veteran' ||
      id === 'gift_box' ||
      id === 'choice_divine' ||
      id === 'reverse_quiz'
    );
  }

  private touchActivity(): number {
    const now = Date.now();
    this.lastPlayerActivity = now;
    this.scheduler.lastPlayerActionAt = now;
    return now;
  }

  private callerToBeatId(id: CallerId): SchedulerBeatId | null {
    switch (id) {
      case 'fish':
        return 'fish_call';
      case 'skeptic':
        return 'skeptic_call';
      case 'tan_blind_test':
        return 'tan_blind_test';
      case 'tan_piggy_duel':
        return 'piggy_daily';
      case 'bicker':
        return 'bicker_case';
      case 'tandaoyou':
        return 'self_divination';
      default:
        return null;
    }
  }

  public notifyUserTyping(): void {
    const now = this.touchActivity();
    this.userTypingUntil = now + 8500;
  }

  public setOverlayBusy(busy: boolean): void {
    this.overlayBusy = busy;
    if (!busy) {
      this.touchActivity();
    }
  }

  public isBusy(): boolean {
    return (
      this.journey.active ||
      Boolean(this.activeCaller) ||
      Boolean(this.activePiggy?.active) ||
      this.overlayBusy ||
      Date.now() < this.userTypingUntil
    );
  }

  public getNextBeatId(): SchedulerBeatId | null {
    return getNextMainlineBeat(this.scheduler);
  }

  public deferCurrentGuide(): void {
    const now = this.touchActivity();
    const beat = getNextMainlineBeat(this.scheduler);
    if (beat) {
      setBeatStatus(this.scheduler, beat, 'deferred', now);
      this.scheduler.beats[beat].guidedAt = now;
    }
    this.setPersistentGuide(null);
    this.saveSnapshot();
  }

  public getPausedPiggy(): ActivePiggyState | null {
    return this.pausedPiggy ? structuredClone(this.pausedPiggy) : null;
  }

  public startBroadcast(restored?: PersistedLiveSave | null): void {
    if (this.running) return;
    this.running = true;
    const now = Date.now();
    this.lastPlayerActivity = now;

    if (restored) {
      this.stats = structuredClone(restored.stats);
      this.windowScene = restored.windowScene;
      this.signMode = restored.signMode;
      this.finaleCakeActive = !!restored.finaleCakeActive;
      this.cakeCut = !!restored.cakeCut;
      this.treeTilted = !!restored.treeTilted;
      this.completedCallers = new Set(restored.completedCallers || []);
      this.chronicle = restored.chronicle
        ? { ...createInitialChronicle(), ...structuredClone(restored.chronicle) }
        : createInitialChronicle();
      this.flags = restored.flags ? { ...createInitialFlags(), ...restored.flags } : createInitialFlags();
      if (this.chronicle.piggyRecords.some((r) => r.target === '小红猪')) {
        this.flags.act5RedPiggyDone = true;
      }
      if (this.chronicle.piggyRecords.some((r) => r.target === '柠檬猪')) {
        this.flags.act5LemonPiggyDone = true;
      }
      this.pendingCallbacks = Array.isArray(restored.pendingCallbacks)
        ? structuredClone(restored.pendingCallbacks)
        : [];
      this.firedCallbackIds = new Set(restored.firedCallbackIds || []);
      this.scheduler = syncSchedulerFromTruth(
        restored.scheduler,
        this.flags,
        this.stats,
        this.chronicle,
        now
      );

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
        this.evaluatePhaseProgression();
        this.syncDirectorGuide(false);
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
      this.pendingCallbacks = [];
      this.firedCallbackIds.clear();
      this.scheduler = createInitialSchedulerState(now);
      setBeatStatus(this.scheduler, 'opening_shaker', 'offered', now);
      this.stats.startedAt = now;
      this.stats.phase = 'act1_opening';
      this.cb.onSound('live');
      this.cb.onWindowChange('rain', true);
      this.cb.onFinaleCakeChange(false, false);
      this.cb.onTreeTiltedChange(false);
      this.cb.onStatsChange({ ...this.stats });
      this.cb.onTanStateChange(structuredClone(this.tan.state));

      // Studio is immediately open & free from second 1 — NO blocking popup or mode banner!
      this.setPersistentGuide(null);
      this.cb.onHighlightProp('shaker');
      this.tan.say('大仙晚上好，今天圣诞场。桌上的签筒、毛笔、翻牌和小红猪都摆好了，想先摇支签热热身，还是直接跟弹幕聊会儿都行。');
      this.cb.onDaxianReact('celebrate', '晚上好，圣诞快乐，今晚正式开播。', 3.2);
      this.cb.onSound('speak');
      this.cb.onLikesBurst(8);

      this.schedule(1800, () => {
        this.emitRandomJoin();
        this.pushViewerChat(0, '前排打卡，大仙圣诞快乐');
      });
      this.schedule(5200, () => {
        if (!this.flags.act1ShookStick && !this.activeCaller) {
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
    }, 4000);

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
    const now = Date.now();
    this.lastPlayerActivity = now;
    this.scheduler.lastPlayerActionAt = now;
    this.overlayBusy = false;

    const redDone = Boolean(this.flags.act5RedPiggyDone);
    const lemonDone = Boolean(this.flags.act5LemonPiggyDone);

    if (redDone && lemonDone) {
      this.flags.act5PiggyDone = true;
      setBeatStatus(this.scheduler, 'piggy_daily', 'resolved', now);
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
        this.scheduleBridge(1100, () => {
          if (!this.isBusy()) this.syncDirectorGuide(true);
        });
      }
    } else if (this.stats.phase === 'act5_piggy_chaos') {
      setBeatStatus(this.scheduler, 'piggy_daily', 'deferred', now);
      if (redDone && !lemonDone && !this.tan.isMuted()) {
        this.tan.say('小红猪刚抓完，还有一轮柠檬猪留着呢，歇会儿随时点桌角小猪接着来。');
      }
    }
    this.saveSnapshot();
  }

  public setJourneyState(state: JourneyState): void {
    this.journey = structuredClone(state);
    this.saveSnapshot();
  }

  public startV4Adventure(bypassPrereqForDebug = false): void {
    if (this.stats.finaleChapter.signedOff || this.journey.active) return;
    this.evaluatePhaseProgression();
    if (!bypassPrereqForDebug && !areAllMainlinePrereqsResolved(this.scheduler)) {
      return;
    }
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
    setBeatStatus(this.scheduler, 'self_divination', 'resolved', Date.now());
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

  public canAcceptCaller(id: CallerId): boolean {
    if (this.journey.active || this.activeCaller) return false;
    // Side-quest callers are ALWAYS welcome anytime during free broadcast!
    if (this.isSideCallerId(id)) return true;
    if (this.stats.phase === 'endless') return !this.isTanCallerId(id) || id === 'tan_blind_test';
    if (id === 'tandaoyou') {
      // Strictly gate finale self-divination behind ALL studio mainline prerequisites!
      return areAllMainlinePrereqsResolved(this.scheduler);
    }
    if (id === 'tan_blind_test') {
      // Allowed once Act 3 completes, or summoned manually anytime after opening
      return this.flags.act3SkepticDone || this.flags.act1ShookStick;
    }
    const beatOrderCheck: Partial<Record<CallerId, boolean>> = {
      fish: this.flags.act1ShookStick || this.waitingQueue.some((c) => c.id === 'fish'),
      skeptic: this.flags.act2FirstCallDone || this.waitingQueue.some((c) => c.id === 'skeptic'),
      tan_piggy_duel: this.flags.act4TanExposed || this.waitingQueue.some((c) => c.id === 'tan_piggy_duel'),
      bicker: this.flags.act5PiggyDone || this.waitingQueue.some((c) => c.id === 'bicker'),
    };
    return beatOrderCheck[id] ?? true;
  }

  public returnToStudioAfterV4(): void {
    this.journey = { ...this.journey, active: false, completed: true };
    this.stats.finaleChapter = { ...this.stats.finaleChapter, unlocked: true, journeyCompleted: true, signedOff: true, permanentWorldUnlocked: true };
    this.stats.phase = 'endless';
    this.waitingQueue = this.waitingQueue.filter((c) => !this.isTanCallerId(c.id));
    this.activeCaller = null;
    this.cb.onActiveCallerChange(null);
    this.setPersistentGuide(null);
    this.cb.onStatsChange({ ...this.stats });
    this.cb.onCallerQueueChange([...this.waitingQueue], this.waitingQueue[0] ?? null);
    this.offerOptionalCaller();
    this.cb.onDaxianReact('celebrate', '又回来啦！今天不赶时间，想玩什么就玩什么。', 3.5);
    this.pushViewerChat(0, '诶大仙又开播了？刚好我还没走');
    this.saveSnapshot();
  }

  public offerOptionalCaller(): void {
    if (this.journey.active || this.activeCaller) return;
    const sideIds: CallerId[] = ['worker', 'traveler', 'veteran', 'gift_box', 'choice_divine', 'reverse_quiz'];
    const waitingSideCount = this.waitingQueue.filter((c) => this.isSideCallerId(c.id)).length;
    if (waitingSideCount >= 2 || this.waitingQueue.length >= 3) return;
    const unplayed = sideIds.find(
      (id) => !this.completedCallers.has(id) && !this.waitingQueue.some((c) => c.id === id)
    );
    const poolPick =
      unplayed ||
      (this.stats.phase === 'endless'
        ? sideIds.find((id) => !this.waitingQueue.some((c) => c.id === id))
        : undefined);
    if (!poolPick) return;
    const req = REGULAR_CALLERS.find((c) => c.id === poolPick);
    if (!req) return;
    this.waitingQueue.push({
      ...req,
      teaser: this.completedCallers.has(req.id) ? `【加场新题】${req.teaser}` : req.teaser,
    });
    this.scheduler.lastSideOfferAt = Date.now();
    this.cb.onCallerQueueChange([...this.waitingQueue], null);
    this.saveSnapshot();
  }

  public enqueueCallback(ev: PendingCallbackEvent): void {
    if (this.firedCallbackIds.has(ev.id)) return;
    if (this.pendingCallbacks.some((c) => c.id === ev.id)) return;
    this.pendingCallbacks.push(ev);
    this.saveSnapshot();
  }

  public processPendingCallbacks(): void {
    if (!this.running || this.journey.active || this.activeCaller) return;
    const now = Date.now();
    let changed = false;
    for (const ev of this.pendingCallbacks) {
      if (ev.fired || this.firedCallbackIds.has(ev.id)) continue;
      if (now < ev.dueAt) continue;
      ev.fired = true;
      this.firedCallbackIds.add(ev.id);
      changed = true;
      if (ev.recordPrediction) {
        this.tan.recordPredictionResult(ev.recordPrediction.hit, ev.recordPrediction.topic);
      }
      if (ev.chronicleRecord) {
        this.chronicle.callerRecords.push(ev.chronicleRecord);
      }
      if (ev.addTitle) {
        this.addTitle(ev.addTitle);
      }
      this.pushChat({
        sender: ev.sender,
        badge: ev.badge || '返场回访',
        badgeType: 'callback',
        text: ev.text,
      });
      if (ev.giftType && ev.giftName) {
        this.sendVirtualGift(ev.sender, ev.giftType, ev.giftName, ev.giftNote, ev.giftBoost ?? 420);
      }
      if (ev.daxianReact) {
        this.cb.onDaxianReact(ev.daxianReact.mood, ev.daxianReact.caption, ev.daxianReact.duration ?? 3.0);
      }
      // Fire at most 1 callback per tick so chat stays calm and readable
      break;
    }
    if (changed) {
      this.pendingCallbacks = this.pendingCallbacks.filter((c) => !c.fired);
      this.saveSnapshot();
    }
  }

  public setV4Progress(progress: V4StoryProgress): void {
    this.v4Progress = structuredClone(progress);
    if (progress.laTalismanOutcome) {
      this.chronicle.laTalismanOutcome = progress.laTalismanOutcome;
    }
    if (progress.cabinCakeOutcome) {
      this.chronicle.cabinCakeOutcome = progress.cabinCakeOutcome;
    }
    this.saveSnapshot();
  }

  public patchChronicle(patch: Partial<BroadcastChronicle>): void {
    Object.assign(this.chronicle, structuredClone(patch));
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
        blessing: card.hit === undefined ? '在海边看了很久晚霞。' : card.hit ? '晚霞猜中，顺风顺水。' : '晚霞挺好看，明天继续发财。',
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
        scheduler: structuredClone(this.scheduler),
        pendingCallbacks: structuredClone(this.pendingCallbacks),
        firedCallbackIds: Array.from(this.firedCallbackIds),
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
    if (this.currentGuideId === card.id) return;
    this.currentGuideId = card.id;
    this.lastGuideIssuedAt = Date.now();
    this.cb.onCueCard({ ...card, createdAt: this.lastGuideIssuedAt });
    this.cb.onHighlightProp(card.propHint ?? null);
  }

  public evaluatePhaseProgression(): void {
    const f = this.flags;
    if (this.stats.sticksShaken > 0) f.act1ShookStick = true;
    if (this.chronicle.piggyRecords.some((r) => r.target === '小红猪')) f.act5RedPiggyDone = true;
    if (this.chronicle.piggyRecords.some((r) => r.target === '柠檬猪')) f.act5LemonPiggyDone = true;
    if (f.act5RedPiggyDone && f.act5LemonPiggyDone) f.act5PiggyDone = true;
    if (this.chronicle.drawnTalismans.length > 0) f.act7TalismanDone = true;
    if (this.stats.rainStopped) f.act7SnowDone = true;
    if (this.chronicle.rulesCreated.length > 0 || this.chronicle.tanActions.length > 0) {
      if (f.act6BickerDone) f.act6RuleStormDone = true;
    }

    this.scheduler = syncSchedulerFromTruth(
      this.scheduler,
      f,
      this.stats,
      this.chronicle,
      Date.now()
    );

    const nextPhase = derivePhaseFromScheduler(this.scheduler, this.stats, this.journey.active);
    if (nextPhase === 'act8_self_divine' && areAllMainlinePrereqsResolved(this.scheduler)) {
      if (!f.act8FinaleUnlocked) {
        f.act8FinaleUnlocked = true;
        this.stats.finaleChapter.unlocked = true;
        this.cb.onFinaleReady();
      }
    }

    this.stats.phase = nextPhase;
    this.cb.onStatsChange({ ...this.stats });
  }

  public syncDirectorGuide(announce = false, forceLightGuide = false): void {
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
          text: '可以直接打字问线索、蒙颜色，至少猜一嘴再揭晓哦。',
          persistent: false,
        });
      } else {
        this.setPersistentGuide(null);
      }
      return;
    }

    // Never steal focus or pop cards while user is actively typing or in an overlay
    if (this.overlayBusy || Date.now() < this.userTypingUntil) return;

    const beat = getNextMainlineBeat(this.scheduler);
    if (!beat) return;
    const rec = this.scheduler.beats[beat];
    if (rec?.status === 'deferred' && !forceLightGuide) {
      // Respect player deferring this beat; keep it quietly in queue / desk prop glow!
      return;
    }

    const now = Date.now();
    const f = this.flags;

    if (beat === 'opening_shaker') {
      this.cb.onHighlightProp('shaker');
      if (forceLightGuide) {
        this.setPersistentGuide({
          id: 'guide-act1-shake',
          from: '谭道友',
          text: '想开个好头的话，可以摇一支今晚的开场签。',
          actionLabel: '🎋 摇一签',
          propHint: 'shaker',
          persistent: false,
          onAction: () => this.handleShakeCup(true),
        });
      }
      return;
    }

    if (beat === 'fish_call') {
      setBeatStatus(this.scheduler, 'fish_call', 'offered', now);
      this.ensureCallerQueued('fish', announce);
      this.setPersistentGuide({
        id: 'guide-act2-fish',
        from: '谭道友',
        text: '第一位是小鱼干，开着磨砂镜头想让你盲猜一嘴，接不接？',
        escalatedText: '点「接小鱼干」连麦，或者先点 ✕ 自己逛会儿直播间。',
        actionLabel: '🎙️ 接小鱼干',
        persistent: false,
        onAction: () => this.acceptCaller('fish'),
      });
      return;
    }

    if (beat === 'skeptic_call') {
      setBeatStatus(this.scheduler, 'skeptic_call', 'offered', now);
      this.ensureCallerQueued('skeptic', announce);
      this.setPersistentGuide({
        id: 'guide-act3-skeptic',
        from: '谭道友',
        text: '物理系阿哲举着不锈钢保温杯来踢馆了，猜中他说刷火箭。',
        escalatedText: '点「接阿哲连麦」试试探线索或盲猜，不想急着接也能先收起。',
        actionLabel: '🎙️ 接阿哲连麦',
        persistent: false,
        onAction: () => this.acceptCaller('skeptic'),
      });
      return;
    }

    if (beat === 'tan_blind_test') {
      // RESTORED Act 4: Tan Daoyou front-facing blind test (mute-safe, never deadlocks!)
      setBeatStatus(this.scheduler, 'tan_blind_test', 'offered', now);
      this.ensureCallerQueued('tan_blind_test', false);
      if (announce && !f.tanBlindQueued) {
        f.tanBlindQueued = true;
        if (!this.tan.isMuted()) {
          this.tan.say('光猜路人不算本事啊大仙，敢不敢拉我上麦？我开磨砂，猜猜我现在啥姿势、朝哪边、手里干嘛。');
        } else {
          this.pushViewerChat(14, '谭道友虽然在禁言，但已经悄悄举手申请连麦想考大仙了哈哈');
        }
      }
      this.setPersistentGuide({
        id: 'guide-act4-tan',
        from: '谭道友',
        text: this.tan.isMuted()
          ? '谭道友举手想上麦考你（点接麦可顺带放他出来对线）。'
          : '光猜观众不算数，敢不敢接我麦盲猜我在书房干嘛？',
        actionLabel: '🎙️ 接谭道友考题',
        persistent: false,
        onAction: () => {
          if (this.tan.isMuted()) this.tan.applyPunishment('unmute');
          this.acceptCaller('tan_blind_test');
        },
      });
      return;
    }

    if (beat === 'piggy_daily') {
      setBeatStatus(this.scheduler, 'piggy_daily', 'offered', now);
      const hasPaused = !!this.pausedPiggy;
      const needLemonOnly = Boolean(f.act5RedPiggyDone && !f.act5LemonPiggyDone);
      if (announce && !f.tanPiggyQueued && !this.tan.isMuted()) {
        f.tanPiggyQueued = true;
        this.tan.say('行了，六个盲盒我都摆好了，来把每日猜猪？小红猪和柠檬猪两轮，顺便还能反着让我猜一回。');
      }
      this.setPersistentGuide({
        id: 'guide-act5-piggy',
        from: '谭道友',
        text: needLemonOnly
          ? '小红猪刚抓完，还剩一轮柠檬猪呢，点桌角小猪接着来？'
          : hasPaused
          ? '刚才那局猜猪进度留着呢，接着翻？'
          : '六只盲盒藏好小红猪和柠檬猪了，点桌角小猪就能玩。',
        actionLabel: needLemonOnly ? '🍋 接着抓柠檬猪' : hasPaused ? '🐷 继续猜猪' : '🐷 每日猜猪',
        propHint: 'piggy',
        persistent: false,
        onAction: () => this.cb.onRequestPiggyGame(this.pausedPiggy),
      });
      return;
    }

    if (beat === 'bicker_case') {
      setBeatStatus(this.scheduler, 'bicker_case', 'offered', now);
      this.ensureCallerQueued('bicker', announce);
      this.setPersistentGuide({
        id: 'guide-act6-bicker',
        from: '谭道友',
        text: '熬夜冠军小王和室友为最后一颗橘子吵起来了，接麦帮他们断个案？',
        actionLabel: '🍊 接橘子案连麦',
        persistent: false,
        onAction: () => this.acceptCaller('bicker'),
      });
      return;
    }

    if (beat === 'rules_and_talisman') {
      setBeatStatus(this.scheduler, 'rules_and_talisman', 'offered', now);
      if (!f.act6RuleStormDone) {
        if (!this.tan.state.activeViolation) {
          if (this.tan.isMuted()) {
            f.act6RuleStormDone = true;
            this.evaluatePhaseProgression();
            this.syncDirectorGuide(announce, forceLightGuide);
            return;
          }
          this.tan.triggerMischief('split_daoyou');
        }
        this.setPersistentGuide({
          id: 'guide-act6-rules',
          from: '行规提醒',
          text: '谭道友又拆字喊错称呼了，点上面提醒他一句、禁言或饶他一回。',
          persistent: true,
        });
        return;
      }
      if (!f.act7TalismanDone) {
        if (announce && !this.tan.isMuted()) {
          const followLine =
            this.chronicle.tanRuleOutcome === 'forgiven'
              ? '谢大仙通融，刚才确实手滑了。对了，大伙老说你画符好看，今晚顺手画一张？'
              : this.chronicle.tanRuleOutcome === 'reminded'
              ? '好好好，行规记住了。对了，大伙老说你画符好看，今晚顺手画一张？'
              : '刚缓过神来——对了，大伙老说你画符好看，今晚顺手画一张？';
          this.tan.say(followLine);
        }
        this.setPersistentGuide({
          id: 'guide-act7-brush',
          from: '谭道友',
          text: '点桌上的毛笔亲手画张符吧，待会真能派上用场。',
          actionLabel: '🖌️ 亲自写符',
          propHint: 'brush',
          persistent: false,
          onAction: () => this.cb.onRequestTalismanDraw('normal'),
        });
        return;
      }
      // If player already drew a talisman earlier in freeplay, honor it gracefully!
      if (announce && this.chronicle.drawnTalismans.length > 0 && !this.tan.isMuted()) {
        this.tan.say('对了，你刚才画好的那张亲笔符我都帮你收着呢，待会准用得上。');
      }
      this.evaluatePhaseProgression();
      return;
    }

    if (beat === 'rain_to_snow') {
      setBeatStatus(this.scheduler, 'rain_to_snow', 'offered', now);
      if (!f.snowPromptFired) {
        f.snowPromptFired = true;
        this.pushViewerChat(10, '外面雨好像越下越大了，大仙揉揉水晶球看一眼？');
      }
      this.setPersistentGuide({
        id: 'guide-act7-snow',
        from: '谭道友',
        text: '外面这雨下得有点久，大仙揉揉水晶球或者喊一句让它停？',
        actionLabel: '🔮 揉水晶球',
        propHint: 'crystal',
        persistent: false,
        onAction: () => this.handleCrystalCharged(),
      });
      return;
    }

    if (beat === 'self_divination') {
      if (!areAllMainlinePrereqsResolved(this.scheduler)) return;
      // Leave peaceful snow-night breathing room (~6.5s) before Tan asks the finale question!
      if (this.scheduler.snowArrivedAt && now - this.scheduler.snowArrivedAt < 6500 && !forceLightGuide) {
        return;
      }
      setBeatStatus(this.scheduler, 'self_divination', 'offered', now);
      this.ensureCallerQueued('tandaoyou', false);
      if (!f.tanFinaleQueued) {
        f.tanFinaleQueued = true;
        if (!this.tan.isMuted()) {
          this.tan.say('大仙，今晚给别人算这么多，怎么不给自己算一卦？你那趟想去的旅行，打算什么时候动身啊？');
        } else {
          this.pushChat({
            sender: '谭道友',
            badge: '压轴邀请',
            badgeType: 'vip',
            isTan: true,
            text: '（递来一张小纸条）今晚给别人算这么多，该给自己算一卦了。',
          });
        }
      }
      this.setPersistentGuide({
        id: 'guide-act8-finale',
        from: '谭道友',
        text: '今晚给别人算这么多，轮到大仙给自己算一卦了。',
        actionLabel: '✨ 给自己算一卦',
        persistent: false,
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
    if (this.recentAmbientTexts.length > 22) this.recentAmbientTexts.shift();
    return picked;
  }

  private pickFreshViewerIdx(): number {
    const candidates: number[] = [];
    for (let i = 0; i < VIEWERS.length; i++) {
      if (!this.recentViewerUsed.includes(i)) candidates.push(i);
    }
    const pool = candidates.length > 0 ? candidates : VIEWERS.map((_, i) => i);
    const idx = pool[Math.floor(Math.random() * pool.length)];
    this.recentViewerUsed.push(idx);
    if (this.recentViewerUsed.length > 6) this.recentViewerUsed.shift();
    return idx;
  }

  private autonomousChatTick(): void {
    if (this.activeCaller) {
      // Keep bottom broadcast danmaku calm & unobtrusive during active calls
      if (Math.random() < 0.85) return;
      const line = this.pickNonRepeatingAmbient(AMBIENT_LINES_CALLER_REACTION);
      this.pushViewerChat(this.pickFreshViewerIdx(), line);
      return;
    }

    const roll = Math.random();
    if (roll < 0.24) {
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

    if (roll < 0.30 && this.stats.phase !== 'act10_finale') {
      const v = VIEWERS[this.pickFreshViewerIdx()];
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
    this.pushViewerChat(this.pickFreshViewerIdx(), text);
  }

  private emitGentleBeatNudge(beat: SchedulerBeatId): void {
    const now = Date.now();
    this.scheduler.lastNudgeAt = now;
    if (this.scheduler.beats[beat]) {
      this.scheduler.beats[beat].nudgedAt = now;
    }
    const nudges: Record<SchedulerBeatId, string> = {
      opening_shaker: '桌角签筒还在晃呢大仙，要不要顺手摇支开场签？',
      fish_call: '小鱼干还在候麦席举着手呢，磨砂镜头都拉好了。',
      skeptic_call: '物理系阿哲还捧着他那保温杯在候麦席等踢馆呢。',
      tan_blind_test: '我磨砂镜头都预热好了，大仙什么时候接我麦考一考？',
      piggy_daily: '桌角那只小红猪快把盒子拱开了，来把每日猜猪不？',
      bicker_case: '熬夜冠军小王在候麦席快急哭了，就等大仙帮他断橘子案呢。',
      rules_and_talisman: this.flags.act6RuleStormDone
        ? '毛笔和黄纸就摆桌上呢，大仙顺手画一张符留着呗？'
        : '上面那条行规提醒还在呢，大仙看着怎么处置我呗。',
      rain_to_snow: '窗外雨越下越密了，大仙揉揉水晶球或者喊一声停雨？',
      self_divination: '雪都飘起来了，大仙今晚真不打算给自己算最后一卦？',
    };
    if (!this.tan.isMuted()) {
      this.tan.say(nudges[beat]);
    } else {
      this.pushViewerChat(this.pickFreshViewerIdx(), nudges[beat]);
    }
  }

  private directorBeatTick(): void {
    this.evaluatePhaseProgression();
    this.processPendingCallbacks();

    // Never disrupt Act 10 Sign-Off with extra callers, violations, or idle nudges!
    if (this.stats.phase === 'act10_finale' && !this.stats.finaleChapter.signedOff) {
      this.showSignOffCue();
      return;
    }

    const now = Date.now();
    const busy = this.isBusy();

    // After snow settles (~6.5s breathing room), softly invite Act 8 self-divination if prereqs are all done
    if (
      !busy &&
      getNextMainlineBeat(this.scheduler) === 'self_divination' &&
      !this.flags.tanFinaleQueued &&
      areAllMainlinePrereqsResolved(this.scheduler) &&
      (!this.scheduler.snowArrivedAt || now - this.scheduler.snowArrivedAt >= 6500)
    ) {
      this.syncDirectorGuide(true, true);
    }

    // Gentle non-intrusive idle pacing (15s chat nudge -> 34s light clickable guide)
    const decision = evaluateIdleNudge(this.scheduler, busy, now);
    if (decision.kind === 'gentle_chat') {
      this.emitGentleBeatNudge(decision.beat);
    } else if (decision.kind === 'light_guide') {
      if (this.scheduler.beats[decision.beat]) {
        this.scheduler.beats[decision.beat].guidedAt = now;
      }
      this.syncDirectorGuide(false, true);
    }

    // Naturally weave repeatable side-quest callers into waiting queue when room is calm
    if (!busy && now - this.scheduler.lastSideOfferAt >= 20000 && this.waitingQueue.length < 3) {
      this.offerOptionalCaller();
    }

    // In endless post-game mode, keep fresh bonus callers available
    if (this.stats.phase === 'endless' && !busy && this.waitingQueue.length < 2) {
      this.enqueueEndlessBonusCaller();
    }
  }

  private enqueueEndlessBonusCaller(): void {
    const optionalOrder: CallerId[] = [
      'gift_box',
      'choice_divine',
      'reverse_quiz',
      'worker',
      'traveler',
      'veteran',
      'fish',
      'skeptic',
      'bicker',
    ];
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
    const now = this.touchActivity();
    const beat = this.callerToBeatId(id);
    if (beat && this.scheduler.beats[beat]?.status !== 'resolved') {
      // Keep mainline caller quietly in waitingQueue drawer, only dismiss top toast!
      setBeatStatus(this.scheduler, beat, 'deferred', now);
      this.scheduler.beats[beat].guidedAt = now;
    } else {
      this.waitingQueue = this.waitingQueue.filter((c) => c.id !== id);
    }
    this.cb.onCallerQueueChange([...this.waitingQueue], null);
    this.cb.onDaxianReact('smug', '先排会儿队，本大仙喝口茶慢慢挑有缘人！', 2.4);
    this.cb.onSound('speak');

    if (this.isTanCallerId(id)) {
      this.schedule(900, () => {
        if (!this.tan.isMuted()) {
          this.tan.say('行，那我先在候麦席歇着，大仙逛够了随时点【候麦】叫我。');
        }
      });
    }
    this.saveSnapshot();
  }

  public acceptCaller(id: CallerId): void {
    const now = this.touchActivity();
    if (!this.canAcceptCaller(id)) return;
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

    const beat = this.callerToBeatId(id);
    if (beat && this.scheduler.beats[beat]?.status !== 'resolved') {
      setBeatStatus(this.scheduler, beat, 'active', now);
    }

    let state: ActiveCallerState;

    if (id === 'fish') {
      const secret = rollFishSecret();
      state = {
        id,
        name: req.name,
        tag: '盲猜穿啥',
        mood: 'curious',
        blurred: true,
        sealedSecretLabel: '🔒 磨砂镜头',
        secretRevealed: false,
        speakingUntil: now + 3000,
        lastLine:
          secret.promptQuestion ||
          '大仙晚上好，我开了磨砂镜头。你可以先问屋里光线或姿势，也可以直接凭感觉猜我穿啥颜色！',
        turns: 0,
        probesUsed: 0,
        hasAttempted: false,
        resolved: false,
        workingGuess: {},
        guessHistory: [],
        singleQuestionAsked: true,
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
        speakingUntil: now + 3200,
        lastLine: `${this.tan.callDaxian()}，磨砂拉上了。我现在啥姿势、朝哪边、手里在干嘛——猜吧。`,
        turns: 0,
        probesUsed: 0,
        hasAttempted: false,
        resolved: false,
        workingGuess: {},
        guessHistory: [],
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
        sealedSecretLabel: '小红猪藏好了',
        secretRevealed: false,
        talismanSlappedUrl: this.tan.isSealed()
          ? this.tan.state.sealedTalismanUrl || undefined
          : undefined,
        speakingUntil: now + 3000,
        lastLine: `${this.tan.callDaxian()}，这回你先挑哪只？`,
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
        tag: '猜杯中物',
        mood: 'smug',
        blurred: false,
        sealedSecretLabel: '🔒 不锈钢保温杯',
        secretRevealed: false,
        speakingUntil: now + 3200,
        lastLine: '大仙好，我这不锈钢保温杯里藏了样东西。你可以问声音、气味、温度或分量，也可以直接蒙！',
        turns: 0,
        probesUsed: 0,
        hasAttempted: false,
        resolved: false,
        workingGuess: {},
        guessHistory: [],
        singleQuestionAsked: true,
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
        tag: '宿舍橘子案',
        mood: 'curious',
        blurred: false,
        sealedSecretLabel: '🔒 室友 / 自己 / 野猫',
        secretRevealed: false,
        speakingUntil: now + 3200,
        lastLine: '大仙帮我断个案！我留着过节的最后一颗大橘子没了，到底是室友偷吃、我自己忘了，还是窗台猫叼走了？',
        turns: 0,
        probesUsed: 0,
        hasAttempted: false,
        resolved: false,
        workingGuess: {},
        guessHistory: [],
        singleQuestionAsked: true,
        eliminated: [],
        discoveredClues: [],
        askedTopics: [],
        bickerSecret: secret,
      };
      this.schedule(1300, () => {
        if (this.activeCaller?.id === 'bicker') {
          this.activeCaller.roommateSpeakingUntil = Date.now() + 3400;
          this.cb.onActiveCallerChange({ ...this.activeCaller });
          this.pushViewerChat(15, secret.roommateDefense);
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
        speakingUntil: now + 3200,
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
        speakingUntil: now + 3000,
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
        speakingUntil: now + 3200,
        lastLine: `大仙好，${highlight}。明年准备养只胖小猫，帮我起个响亮点的名字吧？`,
        turns: 0,
        probesUsed: 0,
        resolved: false,
        workingGuess: {},
        eliminated: [],
        discoveredClues: [],
        askedTopics: [],
      };
    } else if (id === 'gift_box') {
      const secret = rollGiftBoxSecret();
      state = {
        id,
        name: req.name,
        tag: '奇怪礼物盲猜',
        mood: 'curious',
        blurred: false,
        sealedSecretLabel: '🎁 神秘圣诞礼盒',
        secretRevealed: false,
        speakingUntil: now + 3400,
        lastLine: `大仙救命！损友寄来个奇怪礼盒，${secret.wrapperDesc}。${secret.senderNote} 你可以问我晃着啥声音、多重、啥形状，或者直接蒙里面是啥！`,
        turns: 0,
        probesUsed: 0,
        hasAttempted: false,
        resolved: false,
        workingGuess: {},
        guessHistory: [],
        eliminated: [],
        discoveredClues: [],
        askedTopics: [],
        giftBoxSecret: secret,
      };
    } else if (id === 'choice_divine') {
      const secret = rollChoiceDivineSecret();
      state = {
        id,
        name: req.name,
        tag: '二选一占卜',
        mood: 'curious',
        blurred: false,
        sealedSecretLabel: '⚖️ 二选一纠结中',
        secretRevealed: false,
        speakingUntil: now + 3400,
        lastLine: `大仙救救选择困难症！${secret.dilemma} 你帮我占一卦选哪个？`,
        turns: 0,
        probesUsed: 0,
        resolved: false,
        workingGuess: {},
        eliminated: [],
        discoveredClues: [],
        askedTopics: [],
        choiceDivineSecret: secret,
      };
    } else if (id === 'reverse_quiz') {
      const secret = rollReverseQuizSecret();
      state = {
        id,
        name: req.name,
        tag: '反向猜大仙',
        mood: 'happy',
        blurred: false,
        sealedSecretLabel: '🎭 请大仙先藏宝',
        secretRevealed: false,
        speakingUntil: now + 3400,
        lastLine: secret.prompt,
        turns: 0,
        probesUsed: 0,
        resolved: false,
        workingGuess: {},
        eliminated: [],
        discoveredClues: [],
        askedTopics: [],
        reverseQuizSecret: secret,
        reverseCallerGuesses: [],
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
    this.touchActivity();
    // Anti-skip: abandoning without guessing NEVER marks resolved, NEVER fabricates a miss, and NEVER advances mainline!
    c.skipped = true;
    c.resolved = false;
    c.secretRevealed = false;
    this.cb.onDaxianReact('smug', '这题先放一放，待会手热了再来。', 2.6);
    this.callerSpeak('行呀，大仙先歇会儿，我在候麦席等你随时叫我。', 'laughing');
    this.pushViewerChat(14, '先搁一边改天再算，稳健');
    this.saveSnapshot();
    this.schedule(950, () => {
      if (this.activeCaller?.id === c.id) {
        this.hangUpCaller(false, false);
      }
    });
  }

  public hangUpCaller(wasKicked = false, autoBridgeNext = false): void {
    if (!this.activeCaller) return;
    const now = this.touchActivity();
    const ended = this.activeCaller;
    this.activeCaller = null;
    this.cb.onActiveCallerChange(null);

    // Anti-skip: ONLY a genuinely resolved call (guessed & revealed / decided) counts as completed!
    const actuallyFinished = Boolean(ended.resolved && !ended.skipped);
    if (actuallyFinished && !this.completedCallers.has(ended.id)) {
      this.completedCallers.add(ended.id);
      this.stats.callersHandled++;
    }

    const beat = this.callerToBeatId(ended.id);
    if (actuallyFinished) {
      if (ended.id === 'fish') this.flags.act2FirstCallDone = true;
      if (ended.id === 'skeptic') this.flags.act3SkepticDone = true;
      if (ended.id === 'tan_blind_test') this.flags.act4TanExposed = true;
      if (ended.id === 'bicker') this.flags.act6BickerDone = true;
      if (beat) setBeatStatus(this.scheduler, beat, 'resolved', now);
    } else if (beat && this.scheduler.beats[beat]?.status !== 'resolved') {
      // Unresolved exit defers the beat cleanly & keeps the caller quietly accessible in waitingQueue
      setBeatStatus(this.scheduler, beat, 'deferred', now);
      this.scheduler.beats[beat].guidedAt = now;
      if (!this.waitingQueue.some((c) => c.id === ended.id)) {
        const req =
          ended.id === 'tan_blind_test'
            ? TAN_BLIND_REQUEST
            : ended.id === 'tan_piggy_duel'
            ? TAN_PIGGY_REQUEST
            : REGULAR_CALLERS.find((c) => c.id === ended.id);
        if (req) {
          this.waitingQueue.unshift(req);
          this.cb.onCallerQueueChange([...this.waitingQueue], null);
        }
      }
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
        this.cb.onDaxianReact('idle', '先歇口气，随时去候麦席接着来。', 2.2);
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
    } else if (ended.id === 'traveler' && actuallyFinished && ended.chosenDestination) {
      const dest = ended.chosenDestination;
      this.enqueueCallback({
        id: `cb-traveler-${dest}-${ended.turns}`,
        callerId: 'traveler',
        sender: '想逃去过冬',
        badge: '返场回访',
        text: `【明信片返场】大仙！！我听您的话敲定去【${dest}】啦！抬头刚好看见好圆的月亮🌙，谢谢大仙吉言！`,
        giftType: 'snowglobe',
        giftName: '星月雪景球',
        giftNote: `从${dest}提前寄来的好运！`,
        giftBoost: 480,
        dueAt: now + 24000,
      });
    } else if (ended.id === 'worker' && actuallyFinished && ended.workerSecret) {
      const sec = ended.workerSecret;
      const pred = sec.playerPrediction || '';
      const hasNeg = /不中|不会中|中不了|别想|大饼|保底|凉了|没戏|悬|难中|陪跑|谢谢惠顾|不能|不太可能|不可能|安慰奖|没希望/.test(pred);
      const predictedGood = !hasNeg && /中|特等|大奖|稳|休假|发财|必中|火锅|暖手|有戏/.test(pred);
      const actuallyGood = sec.tier === 'jackpot' || sec.tier === 'mid';
      const hit = (actuallyGood && predictedGood) || (!actuallyGood && !predictedGood);

      let reaction = '';
      let giftType: GiftType = 'ingot';
      let giftName = '元宝';
      let giftNote = '圣诞图个开心。';
      let giftBoost = 340;
      let addTitle: string | undefined;

      if (actuallyGood && predictedGood) {
        reaction = `开奖了！我真中了【${sec.prize}】，大仙你这嘴真有点灵。`;
        giftType = 'rocket';
        giftName = '超级火箭';
        giftNote = '沾点好运！';
        giftBoost = 720;
        addTitle = '真算准了';
      } else if (!actuallyGood && !predictedGood) {
        reaction = `开奖了，果然是【${sec.prize}】😂 还好提前有心理准备。`;
        giftType = 'koi';
        giftName = '转运锦鲤';
        giftNote = '虽然奖离谱，但算得准。';
        giftBoost = 380;
      } else {
        reaction = `开奖啦，结果是【${sec.prize}】！不准不要钱，元宝算图一乐。`;
      }

      this.enqueueCallback({
        id: `cb-worker-${sec.prize}-${ended.turns}`,
        callerId: 'worker',
        sender: '钱包在哭',
        badge: '开奖回访',
        text: reaction,
        giftType,
        giftName,
        giftNote,
        giftBoost,
        addTitle,
        recordPrediction: { hit, topic: '圣诞抽奖延时开奖' },
        chronicleRecord: {
          callerId: 'worker',
          name: '钱包在哭',
          outcome: hit ? 'hit' : 'miss',
          summary: `圣诞抽奖延时开奖：${sec.prize}（${hit ? '神预测' : '搞笑反转'}）`,
          timestamp: now + 22000,
        },
        daxianReact: {
          mood: hit ? 'celebrate' : 'laugh',
          caption: hit ? '看吧，早就看出来了。' : '没事，不准不要钱。',
          duration: 3.0,
        },
        dueAt: now + 22000,
      });
    } else if (ended.id === 'veteran' && actuallyFinished && ended.namedCat) {
      const catName = ended.namedCat;
      this.enqueueCallback({
        id: `cb-veteran-${catName}`,
        callerId: 'veteran',
        sender: '锦鲤转发专业户',
        badge: '返场回访',
        text: `【起名返场】大仙！我把【${catName}】写进备忘录啦，明年领猫回家第一个给您报喜！🐱`,
        giftType: 'koi',
        giftName: '猫神护体锦鲤',
        giftNote: `提前代【${catName}】给大仙请安！`,
        giftBoost: 420,
        dueAt: now + 22000,
      });
    } else if (ended.id === 'gift_box' && actuallyFinished && ended.giftBoxSecret) {
      const sec = ended.giftBoxSecret;
      this.enqueueCallback({
        id: `cb-giftbox-${sec.canon}-${ended.turns}`,
        callerId: 'gift_box',
        sender: ended.name,
        badge: '拆箱回访',
        text: sec.callbackLine,
        giftType: 'koi',
        giftName: '暖冬拆箱锦鲤',
        giftNote: `带着【${sec.item}】来报喜！`,
        giftBoost: 400,
        dueAt: now + 22000,
      });
    } else if (ended.id === 'choice_divine' && actuallyFinished && ended.choiceDivineSecret && ended.chosenChoice) {
      const sec = ended.choiceDivineSecret;
      const pickedOpt = ended.chosenChoice === 'A' ? sec.optionA : sec.optionB;
      this.enqueueCallback({
        id: `cb-choice-${sec.variantId}-${ended.chosenChoice}`,
        callerId: 'choice_divine',
        sender: ended.name,
        badge: '占卜回访',
        text: pickedOpt.callback,
        giftType: 'snowglobe',
        giftName: '顺遂雪景球',
        giftNote: `听大仙选了「${pickedOpt.label}」！`,
        giftBoost: 440,
        dueAt: now + 23000,
      });
    }

    // Only gently bridge to the next beat if this call actually finished!
    if (actuallyFinished) {
      const bridgeDelay = autoBridgeNext ? 5500 : 4500;
      this.scheduleBridge(bridgeDelay, () => {
        if (!this.isBusy()) {
          this.syncDirectorGuide(true);
        }
      });
    }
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
    this.touchActivity();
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
    this.touchActivity();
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
        if (!this.isBusy()) {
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
    this.touchActivity();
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
        const facingHint =
          s.facingCanon === 'lamp'
            ? '侧边透着暖黄台灯光'
            : s.facingCanon === 'window'
            ? '靠窗边带着冷蓝雪光'
            : s.facingCanon === 'bookshelf'
            ? '身旁有一整排书脊'
            : '正脸映着屏幕微光';
        const actHint =
          s.activityCanon === 'sweet_potato' || s.activityCanon === 'milk_tea' || s.activityCanon === 'coffee_mug'
            ? '手里捧着热乎吃喝'
            : '手里在做细碎小动作';
        const hint = `感应到：${facingHint}，${actHint}。`;
        this.recordClue(c, '水晶球', hint);
        this.cb.onDaxianReact('divine', hint, 3.8);
        this.callerSpeak('行啊，水晶球还能扫个大概。不过范围还挺宽，继续猜。', 'shocked');
      } else if (c.id === 'skeptic' && c.skepticSecret) {
        const hint = `不占追问次数：${c.skepticSecret.clues.weight}`;
        this.recordClue(c, '水晶球分量', c.skepticSecret.clues.weight);
        this.cb.onDaxianReact('divine', hint, 3.8);
        this.callerSpeak('这都能靠水晶球探出来？行，不扣你次数。', 'curious');
      } else if (c.id === 'gift_box' && c.giftBoxSecret) {
        const hint = `水晶球扫过包装：${c.giftBoxSecret.clues.weight}`;
        this.recordClue(c, '水晶球分量', c.giftBoxSecret.clues.weight);
        this.cb.onDaxianReact('divine', hint, 3.8);
        this.callerSpeak('诶？！隔着快递箱都能感应到分量吗大仙！', 'shocked');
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
    this.touchActivity();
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
      const snowTime = Date.now();
      this.windowScene = 'snow';
      this.scheduler.snowArrivedAt = snowTime;
      setBeatStatus(this.scheduler, 'rain_to_snow', 'resolved', snowTime);
      this.cb.onWindowChange('snow', false);
      this.cb.onSound('christmas');
      this.bumpHeatAndAudience(10, 1400, 380);
      const verifyMsg =
        pred === 'heavier_rain'
          ? '刚说完雨不停，云散开直接下雪了，反向也算准哈哈'
          : '真停了，月亮出来还飘雪了';
      this.pushViewerChat(7, verifyMsg);
      this.pushViewerChat(15, '物理书先合上了，今晚听大仙的');
      if (!this.tan.isMuted()) {
        this.tan.say('等等，这雨还真停了。牛啊大仙，送个雪景球，先看会儿雪吧。');
      }
      this.sendVirtualGift('谭道友', 'snowglobe', '初雪雪景球', '真喊停了，服气。', 480);
      this.evaluatePhaseProgression();
      this.saveSnapshot();
      // Give the player ~6.5s of peaceful snow-night breathing room before offering Act 8 self-divination
      this.scheduleBridge(6800, () => {
        if (!this.isBusy()) this.syncDirectorGuide(true);
      });
    });
  }

  public handleFlipSign(): SignMode {
    this.touchActivity();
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
      this.schedule(1100, () => {
        if (!this.activeCaller && !this.tan.isMuted()) {
          this.tan.say('牌子翻这么勤啊大仙，这两个洗干净的元宝你收不收？');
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
    this.touchActivity();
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
      this.cb.onTalismanFly?.('tan', dataUrl);
      this.tan.sealTanWithTalisman(dataUrl);
      this.evaluatePhaseProgression();
      this.saveSnapshot();
      this.scheduleBridge(2400, () => {
        if (!this.isBusy()) this.syncDirectorGuide(true);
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
      this.schedule(1200, () => {
        if (!this.activeCaller && !this.tan.isMuted()) {
          // Ordinary banter — NOT a rule violation popup!
          this.tan.say('这符笔锋挺狂啊，看着有点像我家门禁密码。先收着，说不定待会出门真用得上。');
        }
      });
    }
    this.evaluatePhaseProgression();
    this.saveSnapshot();
    this.scheduleBridge(2800, () => {
      if (!this.isBusy() && !this.tan.state.activeViolation) {
        this.syncDirectorGuide(true);
      }
    });
  }

  public slapTalismanOnCaller(): boolean {
    if (!this.activeCaller || !this.stats.latestTalismanUrl) return false;
    this.touchActivity();

    if (this.isTanCallerId(this.activeCaller.id)) {
      this.cb.onTalismanFly?.('tan', this.stats.latestTalismanUrl);
      this.tan.sealTanWithTalisman(this.stats.latestTalismanUrl);
      return true;
    }

    this.cb.onTalismanFly?.('caller', this.stats.latestTalismanUrl);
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

  public sealDeskPiggyWithTalisman(): boolean {
    if (!this.stats.latestTalismanUrl) {
      this.cb.onDaxianReact('divine', '桌角小红猪又不安分了？本仙先画张镇猪符！', 2.6);
      this.cb.onRequestTalismanDraw('normal');
      return false;
    }
    this.touchActivity();
    const url = this.stats.latestTalismanUrl;
    this.cb.onSound('stamp');
    this.cb.onTalismanFly?.('piggy', url);
    this.cb.onSealDeskPiggy?.(url);
    this.chronicle.piggySealedCount = (this.chronicle.piggySealedCount || 0) + 1;
    this.recordPropChainEvent('piggy_sealed');
    this.recordChronicleMoment('给桌角小红猪贴上了亲笔镇猪符');
    this.cb.onDaxianReact('laugh', '镇猪符贴好了，这下看你还敢不敢偷饺子！', 3.0);
    this.pushViewerChat(5, '小红猪脑门贴符愣在原地了哈哈哈哈');
    if (!this.tan.isMuted()) {
      this.schedule(850, () => {
        this.tan.say('连桌角那只小红猪都没逃过你的亲笔符，行吧，至少饺子保住了。');
      });
    }
    this.bumpHeatAndAudience(4, 200, 95);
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
    this.touchActivity();
    const isTanHosting = this.activeCaller?.id === 'tan_piggy_duel';
    const boxNo = info.boxIndex + 1;

    if (info.avoidedFive) {
      this.cb.onSound('rocket');
      this.stats.redPiggyAvoidedFiveTimes = true;
      this.flags.act5RedPiggyDone = true;
      if (this.flags.act5LemonPiggyDone) this.flags.act5PiggyDone = true;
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
      } else if (!this.tan.isMuted()) {
        this.tan.say('牛啊大仙，又一次六选五完美避开小红猪，这运气挺难得的。接着来轮柠檬猪找场子？');
      }
      this.pushViewerChat(14, '六选一连避五个比一次猜中还难');
      this.sendVirtualGift('谭道友', 'piggy_balloon', '小红猪气球', '六选五全避开，值得纪念。', 720);
      this.evaluatePhaseProgression();
      this.saveSnapshot();
      return;
    }

    if (info.hit) {
      this.cb.onSound('pig_win');
      if (info.targetName === '小红猪') {
        this.flags.act5RedPiggyDone = true;
      } else {
        this.flags.act5LemonPiggyDone = true;
      }
      if (this.flags.act5RedPiggyDone && this.flags.act5LemonPiggyDone) {
        this.flags.act5PiggyDone = true;
      }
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

  public handleReversePiggyStep(info: {
    boxIndex: number;
    hit: boolean;
    tries: number;
    maxTries: number;
    target: '小红猪' | '柠檬猪';
    tanLine: string;
  }): void {
    this.touchActivity();
    if (info.hit) {
      this.cb.onSound('pig_win');
      this.cb.onDaxianReact('shock', `居然第 ${info.tries} 盒被你摸到${info.target}了？！`, 2.8);
    } else {
      this.cb.onSound('pig_miss');
      this.cb.onDaxianReact(
        'smug',
        info.tries < info.maxTries
          ? `空盒！${info.boxIndex + 1}号里可没藏猪，接着蒙吧道友～`
          : `哈哈哈哈全空！本仙藏的猪岂是那么好找的！`,
        2.6
      );
    }
  }

  public handleReversePiggyComplete(outcome: {
    target: '小红猪' | '柠檬猪';
    hiddenIndex: number;
    tanTries: number;
    tanWon: boolean;
  }): void {
    this.touchActivity();
    this.flags.reversePiggyDone = true;
    this.chronicle.reversePiggyRecords = this.chronicle.reversePiggyRecords || [];
    this.chronicle.reversePiggyRecords.push({
      target: outcome.target,
      hiddenIndex: outcome.hiddenIndex,
      tanTries: outcome.tanTries,
      tanWon: outcome.tanWon,
      timestamp: Date.now(),
    });
    if (outcome.tanWon) {
      this.recordChronicleMoment(`反向藏${outcome.target}：谭道友第 ${outcome.tanTries} 盒抓中`);
      if (!this.tan.isMuted()) {
        this.tan.say(`第 ${outcome.tanTries} 盒抓到${outcome.target}！行吧，今晚咱俩扯平一局～`);
      }
      this.pushViewerChat(14, `榜一真抓到了！${outcome.hiddenIndex + 1}号盒居然被他一发锁死`);
      this.sendVirtualGift('谭道友', 'ingot', '手气纪念元宝', '难得赢大仙一回！', 380);
    } else {
      this.addTitle('藏猪心理学大师');
      this.tan.state.memory.tanOutsmartedCount++;
      this.recordChronicleMoment(`反向藏${outcome.target}：骗过谭道友 ${outcome.tanTries} 轮全空`);
      if (!this.tan.isMuted()) {
        this.tan.say(`服气！藏在 ${outcome.hiddenIndex + 1} 号盒我都避开了，这波心理战大仙赢了。`);
      }
      this.pushViewerChat(12, '大仙微表情藏太稳了，谭道友全开空盒笑死');
      this.sendVirtualGift('谭道友', 'koi', '认服转运锦鲤', '这局藏得真绝！', 520);
    }
    this.bumpHeatAndAudience(6, 460, 190);
    this.saveSnapshot();
  }

  public punishTan(action: TanPunishmentType, customRuleText?: string): void {
    this.touchActivity();
    if (action === 'forgive') this.chronicle.tanRuleOutcome = 'forgiven';
    else if (action === 'mute') this.chronicle.tanRuleOutcome = 'muted';
    if (action === 'talisman_seal' && this.stats.latestTalismanUrl) {
      this.cb.onTalismanFly?.('tan', this.stats.latestTalismanUrl);
    }
    this.tan.applyPunishment(action, customRuleText);
  }

  public handleTanRuleResponse(choice: 'reminded' | 'muted' | 'forgiven'): void {
    this.touchActivity();
    this.chronicle.tanRuleOutcome = choice;
    if (choice === 'muted') {
      this.tan.applyPunishment('mute');
      this.evaluatePhaseProgression();
      this.saveSnapshot();
      this.scheduleBridge(1800, () => {
        if (!this.isBusy()) this.syncDirectorGuide(true);
      });
      return;
    }

    // Lightweight remind or forgive — clear violation gently without forced gift/penalty counters!
    this.tan.state.activeViolation = null;
    if (choice === 'reminded') {
      if (!this.chronicle.rulesCreated.includes('只能大仙叫别人道友')) {
        this.chronicle.rulesCreated.push('只能大仙叫别人道友');
      }
      this.flags.act6RuleStormDone = true;
      this.cb.onSound('wood');
      this.cb.onDaxianReact('smug', '下不为例啊，只能本仙叫别人道友。', 3.0);
      this.tan.say('收到收到，行规记住了，绝不再拆字喊错。');
    } else {
      this.tan.state.forgiveCount++;
      this.flags.act6RuleStormDone = true;
      this.cb.onSound('magic');
      this.cb.onDaxianReact('laugh', '算了，圣诞夜先饶你这回。', 2.8);
      this.tan.say('多谢大仙高抬贵手，下不为例。');
    }
    this.cb.onTanStateChange(structuredClone(this.tan.state));
    this.evaluatePhaseProgression();
    this.saveSnapshot();
    this.scheduleBridge(1400, () => {
      if (!this.isBusy()) this.syncDirectorGuide(true);
    });
  }

  public handlePlayerMessage(rawText: string): void {
    const text = rawText.trim();
    if (!text) return;

    const now = this.touchActivity();
    if (text === this.lastInputSig && now - this.lastInputAt < 1200) {
      return;
    }
    this.lastInputSig = text;
    this.lastInputAt = now;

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

    // 0. Seal desk Red Piggy with player's real drawn talisman
    if (/(小红猪|小猪|猪).*(贴符|封印|镇压)|(贴符|封印|镇压).*(小红猪|小猪|猪)/.test(text)) {
      this.sealDeskPiggyWithTalisman();
      return;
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
        if (cmd.action === 'talisman_seal' && this.stats.latestTalismanUrl) {
          this.cb.onTalismanFly?.('tan', this.stats.latestTalismanUrl);
        }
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

    // 4. Route to Active Caller Dialogue Engine (100% local by default; AI assist only when explicitly enabled)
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
      this.pushViewerChat(5, '想猜猪或者反着藏猪考谭道友，点桌角小猪就行。');
    } else if (parsed.globalIntents.tanMention) {
      if (this.tan.isMuted()) {
        this.pushViewerChat(14, '别喊了，谭道友还在禁言呢。');
      } else {
        this.tan.say(`喊我干嘛${this.tan.callDaxian()}，就在这呢。`);
      }
    } else {
      // 100% local context-aware audience chat reactions (zero network calls!)
      const localReplyPool = this.buildLocalAudienceReplies(text);
      const picked = this.pickNonRepeatingAmbient(localReplyPool);
      this.schedule(650, () => {
        if (!this.running || this.journey.active || this.activeCaller) return;
        this.pushViewerChat(this.pickFreshViewerIdx(), picked);
      });
    }
    this.saveSnapshot();
  }

  private buildLocalAudienceReplies(text: string): string[] {
    if (/圣诞|快乐|平安夜|下雪|雪/.test(text)) {
      return [
        '圣诞快乐大仙！今晚蹲到下播不走！',
        '这氛围太舒服了，边吃橘子边看大仙整活。',
        '接个圣诞好运，明年顺顺当当的！',
      ];
    }
    if (/签|算|卦|准|灵|玄学/.test(text)) {
      return [
        '大仙这气势一端起来，我差点真信了。',
        '先截图留证，待会连麦翻车好拿出来对账。',
        '桌角签筒还在闪呢，大仙手气今天旺不旺？',
      ];
    }
    if (/吃|饿|宵夜|饺子|奶茶|橘子|火锅/.test(text)) {
      return [
        '大晚上别聊吃的，听得我都想点份饺子了。',
        '三分糖热奶茶配大仙直播，绝配！',
        '注意桌角那只小红猪，它听见吃的耳朵都竖起来了。',
      ];
    }
    if (/哈哈|笑死|离谱|逗/.test(text)) {
      return [
        '哈哈哈哈大仙今天状态拉满了。',
        '还没开始连麦呢就先笑出声了。',
        '行，先点一排赞再继续看戏。',
      ];
    }
    return [
      '这话听着还有点道理。',
      '先截图了，待会翻车拿出来对比。',
      '大仙你这语气挺稳啊。',
      '行，先点个赞再说。',
      '桌上的小法器都能点，大仙今天准备先露哪一手？',
    ];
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
    if (next.intent === 'chitchat' && assist.intent && ['tentative_guess','direct_guess','revise_guess','probe_question','absurd_joke'].includes(assist.intent)) {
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
    const sequence = ++this.callerAISequence;
    const history = [...(this.callerHistory.get(c) || []), '观众：' + c.lastLine.slice(0, 100)];
    this.callerHistory.set(c, [...history, '主播：' + parsed.raw.slice(0, 100)].slice(-8));

    let enriched = parsed;
    let llmReply: string | null = null;
    let llmMood: ActiveCallerState['mood'] | undefined;

    // Runtime AI is disabled by default in VNext — zero /api/chat calls during normal gameplay!
    if (isRuntimeAIEnabled() && !c.resolved && !this.isTanCallerId(c.id)) {
      const sideSmallTalk =
        ['traveler', 'worker', 'veteran', 'gift_box', 'choice_divine', 'reverse_quiz'].includes(c.id) &&
        /^(你好|嗨|哈+|笑死|你是谁|吃饭了吗|圣诞快乐|晚上好|在吗|你怎么|你刚才)/.test(parsed.raw);
      const shouldConsultLLM =
        sideSmallTalk ||
        parsed.intent === 'chitchat' ||
        (c.id === 'skeptic' && !parsed.guesses.item && !parsed.isQuestion) ||
        parsed.intent === 'absurd_joke';

      if (shouldConsultLLM) {
        const assist = await tryOptionalStructuredAssist({
          mode: 'parse_and_reply',
          callerId: c.id,
          callerName: c.name,
          playerMessage: parsed.raw,
          turnCount: c.turns,
          lockedSummaryHint: c.tag,
          workingGuessSummary: JSON.stringify(c.workingGuess),
          discoveredClues: c.discoveredClues.map((x) => `${x.tag}: ${x.text}`),
          probesLeft: c.maxProbeTurns ? Math.max(0, c.maxProbeTurns - c.probesUsed) : undefined,
          resolved: c.resolved,
          history: history.slice(-6),
        });
        if (this.activeCaller !== c || this.journey.active || c.resolved || sequence !== this.callerAISequence) return;
        const merged = this.mergeAssistIntoParsed(parsed, assist);
        enriched = sideSmallTalk ? { ...parsed, intent: 'chitchat' } : merged.parsed;
        llmReply = merged.llmReply;
        llmMood = merged.llmMood;
      }
    }

    this.handleCallerDialogue(enriched, llmReply, llmMood);
  }

  // --- Deep Multi-Turn Caller Interaction Engine ---

  private callerSpeak(line: string, mood: ActiveCallerState['mood']): void {
    if (!this.activeCaller) return;
    if (this.isTanCallerId(this.activeCaller.id) && this.tan.isMuted()) {
      this.activeCaller.mood = mood;
      this.activeCaller.lastLine = this.activeCaller.resolved
        ? '（被禁言中，默默关掉磨砂举白板亮出了答案）'
        : '（被禁言中，在镜头后面比手势抗议）';
      this.cb.onDaxianReact('laugh', '他还在禁言呢，在麦上只能干瞪眼比划。', 2.6);
      this.cb.onActiveCallerChange({ ...this.activeCaller });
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
    if (c.id === 'fish') return Boolean(g.color || g.freeColorText || g.posture || g.facing || g.freeGuessText);
    if (c.id === 'tan_blind_test') return Boolean(g.posture || g.facing || g.activity || g.freeGuessText);
    if (c.id === 'skeptic') return Boolean(g.item || g.freeItemText || g.itemLabel || g.freeGuessText);
    if (c.id === 'bicker') return Boolean(g.culprit || g.freeGuessText);
    if (c.id === 'gift_box') return Boolean(g.giftItem || g.giftItemLabel || g.freeItemText || g.freeGuessText);
    return true;
  }

  public triggerCallerReveal(): void {
    if (!this.activeCaller) return;
    this.touchActivity();
    const c = this.activeCaller;
    if (c.resolved) return;

    // Anti-skip: guess challenges require at least 1 real guess attempt before revealing/completing!
    const isGuessCaller =
      c.id === 'fish' ||
      c.id === 'tan_blind_test' ||
      c.id === 'skeptic' ||
      c.id === 'bicker' ||
      c.id === 'gift_box';

    if (isGuessCaller && !c.hasAttempted && !this.hasAnyWorkingGuess(c)) {
      const nudgeByCaller: Record<string, string> = {
        fish: '别直接掀牌呀大仙！先凭直觉随便蒙一个颜色或姿势，猜错咱也照样图一乐～',
        tan_blind_test: '连一嘴都没猜就想关磨砂？不行啊大仙，姿势、朝向或手里动作，至少猜一样。',
        skeptic: '想白嫖开盖？先随便猜一样保温杯里的东西，哪怕胡猜一嘴咱再拧开。',
        bicker: '大仙你还没指认嫌疑人呢！室友、我自己梦游还是窗台野猫，先断一个呗？',
        gift_box: '还没猜礼盒里装的啥呢！大仙先随便蒙一个，哪怕猜歪了我再拆箱～',
      };
      if (c.id === 'tan_blind_test' && this.tan.isMuted()) {
        c.lastLine = '（被禁言中，举白板写着：至少先猜一样再关磨砂！）';
        this.cb.onDaxianReact('laugh', '他虽被禁言，咱还是先随便蒙一个姿势、朝向或动作再关磨砂！', 2.8);
        this.cb.onActiveCallerChange({ ...c });
        return;
      }
      this.cb.onDaxianReact('laugh', '急啥，容本仙先掐指蒙一嘴！', 2.4);
      this.callerSpeak(nudgeByCaller[c.id] || '先随便猜一嘴再揭晓呀～', 'curious');
      return;
    }

    if (c.id === 'fish') this.revealFishCaller();
    else if (c.id === 'tan_blind_test') this.revealTanBlindCaller();
    else if (c.id === 'skeptic') this.revealSkepticCaller();
    else if (c.id === 'bicker') this.revealBickerCaller();
    else if (c.id === 'gift_box') this.revealGiftBoxCaller();
    else if (c.id === 'worker') {
      if (!c.workerSecret?.playerPrediction) {
        this.callerSpeak('大仙还没断我今晚能不能中呢，给句准话我再去看开奖！', 'curious');
        return;
      }
      c.resolved = true;
      this.callerSpeak('行，记下了！我先去盯抽奖屏，开奖回来跟你说。', 'happy');
    } else if (c.id === 'traveler') {
      if (!c.chosenDestination) {
        this.callerSpeak('大仙还没帮我挑城呢，洛杉矶、伦敦还是瑞士，给指条明路呗？', 'curious');
        return;
      }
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

    // 1. Explicit Skip (defers cleanly, does NOT fabricate a miss or advance mainline!)
    if (parsed.intent === 'explicit_skip' && !c.resolved && c.id !== 'tandaoyou') {
      this.skipCurrentCaller();
      return;
    }

    // 2. Refusal or Hangup
    if (parsed.intent === 'refusal_or_hangup') {
      this.cb.onDaxianReact('smug', parsed.raw, 2.8);
      this.callerSpeak('行吧大仙，那我先下麦看热闹去啦。', 'shocked');
      this.schedule(1100, () => this.hangUpCaller(false, c.resolved));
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
        c.hasAttempted = false;
        c.turns = 0;
        c.probesUsed = 0;
        c.workingGuess = {};
        c.guessHistory = [];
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
        c.hasAttempted = false;
        c.turns = 0;
        c.probesUsed = 0;
        c.workingGuess = {};
        c.guessHistory = [];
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
        c.hasAttempted = false;
        c.turns = 0;
        c.probesUsed = 0;
        c.workingGuess = {};
        c.guessHistory = [];
        c.eliminated = [];
        c.discoveredClues = [];
        c.askedTopics = [];
        c.crystalUsedOnCaller = false;
        c.revealResult = undefined;
        this.cb.onActiveCallerChange({ ...c });
        this.callerSpeak('行，保温杯里换了新东西，想探线索或者直接蒙都行。', 'smug');
        return;
      }
      if (c.id === 'gift_box') {
        c.giftBoxSecret = rollGiftBoxSecret();
        c.secretRevealed = false;
        c.resolved = false;
        c.skipped = false;
        c.hasAttempted = false;
        c.turns = 0;
        c.probesUsed = 0;
        c.workingGuess = {};
        c.guessHistory = [];
        c.eliminated = [];
        c.discoveredClues = [];
        c.askedTopics = [];
        c.revealResult = undefined;
        this.cb.onActiveCallerChange({ ...c });
        this.callerSpeak(`拆完一个还有第二个！这盒${c.giftBoxSecret.wrapperDesc}，继续猜吧！`, 'happy');
        return;
      }
      if (c.id === 'reverse_quiz') {
        c.reverseQuizSecret = rollReverseQuizSecret();
        c.reverseHiddenItem = undefined;
        c.reverseCallerGuesses = [];
        c.reverseCallerWon = undefined;
        c.secretRevealed = false;
        c.resolved = false;
        c.turns = 0;
        this.cb.onActiveCallerChange({ ...c });
        this.callerSpeak('再来一局！大仙重新藏一样法宝，我闭眼啦！', 'happy');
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
    if (c.id === 'gift_box' && c.giftBoxSecret) {
      this.handleGiftBoxTurn(c, parsed);
      return;
    }
    if (c.id === 'choice_divine' && c.choiceDivineSecret) {
      this.handleChoiceDivineTurn(c, parsed);
      return;
    }
    if (c.id === 'reverse_quiz' && c.reverseQuizSecret) {
      this.handleReverseQuizTurn(c, parsed);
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

    // Ordinary chitchat NEVER prematurely settles side callers!
    if (['traveler', 'worker', 'veteran'].includes(c.id) && !c.resolved && isOrdinaryChitchat(parsed.raw)) {
      const chatReplyByCaller: Record<string, string> = {
        traveler: '哈哈不急不急，大仙慢慢想——洛杉矶看海、伦敦逛书店还是瑞士看雪？',
        worker: '大仙先喝口茶哈哈，等下一定帮我断一下今晚抽奖能不能中！',
        veteran: '不着急大仙，慢慢琢磨个又响亮又顺口的猫名就行～',
      };
      this.schedule(420, () => {
        if (this.activeCaller === c) {
          this.callerSpeak(llmReply || chatReplyByCaller[c.id] || '哈哈大仙晚上好，今天来蹭点好运。', llmMood || 'happy');
        }
      });
      return;
    }

    if (c.id === 'traveler') {
      if (c.resolved) {
        this.callerSpeak(`已经记下要去【${c.chosenDestination}】啦，订完票我回来给大仙寄明信片！`, 'happy');
        return;
      }
      let picked = parsed.guesses.destination || '';
      if (parsed.guesses.destinationScene) {
        this.windowScene = parsed.guesses.destinationScene;
        this.cb.onWindowChange(parsed.guesses.destinationScene, false);
      } else if (
        !picked &&
        !parsed.isQuestion &&
        !isOrdinaryChitchat(parsed.raw) &&
        /(?:去|选|挑|冲|飞|玩)/.test(parsed.raw)
      ) {
        picked = parsed.raw.replace(/^(?:就去|去|选|冲|飞去|推荐去?)[：:\s]*/, '').trim().slice(0, 14);
      }
      if (picked && picked.length >= 2) {
        c.chosenDestination = picked;
        c.resolved = true;
        this.chronicle.callerRecords.push({
          callerId: 'traveler',
          name: c.name,
          outcome: 'open',
          summary: `指路远行目的地：${picked}`,
          timestamp: Date.now(),
        });
        this.cb.onActiveCallerChange({ ...c });
        this.schedule(650, () => {
          this.callerSpeak(`行，就听大仙的去【${picked}】，不纠结了！`, 'happy');
          this.bumpHeatAndAudience(6, 360, 180);
        });
      } else {
        this.schedule(600, () =>
          this.callerSpeak('洛杉矶看海、伦敦逛雪夜书店，还是瑞士看雪山？大仙帮我挑一座城呗～', 'curious')
        );
      }
      return;
    }

    // === CALLER 7: 钱包在哭 (Questions & ordinary chitchat NEVER resolve early!) ===
    if (c.id === 'worker' && c.workerSecret) {
      if (c.resolved) {
        this.callerSpeak('吉言记好啦！我挂麦去盯大屏幕，开奖第一时间回来汇报！', 'happy');
        return;
      }
      if (parsed.probes.prizePool || parsed.isQuestion) {
        this.schedule(600, () =>
          this.callerSpeak(
            '特等奖带薪休假一周或温泉酒店券，二等奖火锅券，三等奖暖手宝，保底是大蒜护手霜或者老板画大饼。大仙觉得我能中吗？',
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
      const isLotteryVerdict =
        /中|特等|大奖|稳|休假|发财|必中|火锅|暖手|有戏|不中|不会中|中不了|大饼|保底|凉了|没戏|难|陪跑|谢谢惠顾|护手霜|悬|能|不能/.test(
          parsed.raw
        );
      if (!isLotteryVerdict) {
        this.schedule(500, () =>
          this.callerSpeak('大仙给句准话呗，我今晚到底能中大奖还是喜提大饼？', 'curious')
        );
        return;
      }
      c.workerSecret.playerPrediction = parsed.raw;
      c.resolved = true;
      const hasNeg = /不中|不会中|中不了|别想|大饼|保底|凉了|没戏|悬|难中|陪跑|谢谢惠顾|不能|不太可能|不可能|安慰奖|没希望/.test(parsed.raw);
      const boldGood = !hasNeg && /特等|中|稳|发财|大奖|休假|一定|必|火锅|暖手|有戏|能/.test(parsed.raw);
      this.cb.onActiveCallerChange({ ...c });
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
          this.callerSpeak('一只圆滚滚的橘白胖猫，平时挺高冷，大仙赐个响亮名字就行（比如「叫它橘大仙」）。', 'happy')
        );
        return;
      }
      const cleaned = parsed.raw
        .replace(/^(?:就叫|叫它|赐名|起名|道号|取名|名字叫)[：:\s]*/, '')
        .replace(/[！!。.~～]+$/, '')
        .trim()
        .slice(0, 14);
      const looksLikeName =
        /^(?:就叫|叫它|赐名|起名|道号|取名|名字叫)/.test(parsed.raw) ||
        (cleaned.length >= 1 && cleaned.length <= 8 && !isOrdinaryChitchat(parsed.raw));
      if (!looksLikeName) {
        this.schedule(500, () =>
          this.callerSpeak('哈哈大仙别卖关子了，直接说「叫它XX」我就给猫刻牌子！', 'happy')
        );
        return;
      }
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
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(650, () => {
        this.callerSpeak(`「${cleaned}」这名字绝了，我就这么叫它！谢大仙！`, 'laughing');
        this.pushViewerChat(14, `「${cleaned}」，猫听了都得愣三秒。`);
        this.sendVirtualGift('锦鲤转发专业户', 'koi', '锦鲤', `小猫「${cleaned}」谢过！`, 420);
      });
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

  private handleGiftBoxTurn(c: ActiveCallerState, parsed: ParsedUtterance): void {
    const s = c.giftBoxSecret!;
    if (c.resolved) {
      this.callerSpeak('哈哈谢大仙陪我拆盲盒！我先下麦找损友算账去啦，回头回来报喜！', 'laughing');
      return;
    }

    const hist = (c.guessHistory = c.guessHistory || []);
    const pushHist = (tag: string) => {
      if (tag && hist[hist.length - 1] !== tag) hist.push(tag);
    };

    const captureGiftGuess = (): string | null => {
      if (parsed.guesses.giftItem) {
        c.workingGuess.giftItem = parsed.guesses.giftItem;
        c.workingGuess.giftItemLabel = parsed.guesses.giftItemLabel || GIFT_ITEM_LABELS[parsed.guesses.giftItem];
        c.workingGuess.freeItemText = undefined;
        c.workingGuess.freeGuessText = undefined;
        pushHist(c.workingGuess.giftItemLabel);
        return c.workingGuess.giftItemLabel;
      }
      if (parsed.guesses.freeItemText) {
        c.workingGuess.giftItem = undefined;
        c.workingGuess.giftItemLabel = parsed.guesses.freeItemText;
        c.workingGuess.freeItemText = parsed.guesses.freeItemText;
        c.workingGuess.freeGuessText = undefined;
        pushHist(parsed.guesses.freeItemText);
        return parsed.guesses.freeItemText;
      }
      const unscripted = extractUnscriptedItemGuess(parsed.raw, parsed) || parsed.guesses.freeGuessText;
      if (unscripted) {
        c.workingGuess.giftItem = undefined;
        c.workingGuess.giftItemLabel = unscripted;
        c.workingGuess.freeItemText = unscripted;
        c.workingGuess.freeGuessText = undefined;
        pushHist(unscripted);
        return unscripted;
      }
      return null;
    };

    if (parsed.intent === 'final_confirm') {
      const added = captureGiftGuess();
      if (added) c.hasAttempted = true;
      this.schedule(320, () => this.triggerCallerReveal());
      return;
    }

    // Tiered clues: sound / weight / shape / smell
    if (parsed.intent === 'probe_question' || parsed.isQuestion) {
      const clues: string[] = [];
      if (parsed.probes.sound) {
        clues.push(s.clues.sound);
        this.recordClue(c, '晃盒声音', s.clues.sound);
      }
      if (parsed.probes.weight) {
        clues.push(s.clues.weight);
        this.recordClue(c, '手感分量', s.clues.weight);
      }
      if (parsed.probes.shape || parsed.probes.furniture) {
        clues.push(s.clues.shape);
        this.recordClue(c, '外盒轮廓', s.clues.shape);
      }
      if (parsed.probes.smell) {
        clues.push(s.clues.smell);
        this.recordClue(c, '盒子气味', s.clues.smell);
      }
      if (clues.length === 0) {
        const order: Array<{ key: keyof LockedGiftBoxSecret['clues']; tag: string }> = [
          { key: 'sound', tag: '晃盒声音' },
          { key: 'weight', tag: '手感分量' },
          { key: 'shape', tag: '外盒轮廓' },
          { key: 'smell', tag: '盒子气味' },
        ];
        const next = order.find((o) => !c.askedTopics.includes(o.tag)) || order[c.turns % order.length];
        clues.push(s.clues[next.key]);
        this.recordClue(c, next.tag, s.clues[next.key]);
      }
      c.probesUsed++;
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(460, () => this.callerSpeak(clues.join(' '), 'curious'));
      return;
    }

    const guessed = captureGiftGuess();
    if (guessed) {
      c.hasAttempted = true;
      this.cb.onActiveCallerChange({ ...c });
      if (c.workingGuess.giftItem && c.workingGuess.giftItem === s.canon) {
        this.schedule(460, () => {
          this.callerSpeak(`天哪真让你猜中了，里头就是【${s.item}】${s.emoji}！我这就拆箱给你看！`, 'shocked');
          this.schedule(680, () => this.revealGiftBoxCaller());
        });
      } else {
        this.schedule(460, () =>
          this.callerSpeak(
            `摸着不太像「${guessed}」呀哈哈～要再问条线索换个猜，还是直接点「拆箱揭晓」？`,
            'happy'
          )
        );
      }
      return;
    }

    this.schedule(460, () =>
      this.callerSpeak('大仙问问我晃盒声音、分量、形状，或者直接蒙里面是啥怪礼物吧！', 'curious')
    );
  }

  private handleChoiceDivineTurn(c: ActiveCallerState, parsed: ParsedUtterance): void {
    const s = c.choiceDivineSecret!;
    if (c.resolved) {
      const picked = c.chosenChoice === 'A' ? s.optionA.label : s.optionB.label;
      this.callerSpeak(`就听大仙的选「${picked}」啦！我这就去办，回头来给你反馈！`, 'happy');
      return;
    }
    if (isOrdinaryChitchat(parsed.raw) || parsed.isQuestion) {
      this.schedule(450, () =>
        this.callerSpeak(`一个是【${s.optionA.label}】，一个是【${s.optionB.label}】，大仙帮我选一个吧！`, 'curious')
      );
      return;
    }
    const matchA =
      parsed.guesses.choicePick === 'A' ||
      s.optionA.keywords.some((kw) => parsed.raw.includes(kw));
    const matchB =
      parsed.guesses.choicePick === 'B' ||
      s.optionB.keywords.some((kw) => parsed.raw.includes(kw));

    if (parsed.guesses.choicePick === 'both' || (matchA && matchB)) {
      const coinChoice: 'A' | 'B' = Math.random() < 0.5 ? 'A' : 'B';
      const chosen = coinChoice === 'A' ? s.optionA : s.optionB;
      c.chosenChoice = coinChoice;
      c.resolved = true;
      this.chronicle.callerRecords.push({
        callerId: 'choice_divine',
        name: c.name,
        outcome: 'open',
        summary: `二选一占卜：大仙全都要，顺势拍板「${chosen.label}」`,
        timestamp: Date.now(),
      });
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(520, () => {
        this.callerSpeak(`哈哈不愧是大仙，小孩子才做选择！那我先冲【${chosen.label}】，回头再来报喜！`, 'laughing');
        this.sendVirtualGift(c.name, 'koi', '果断锦鲤', '治好我的选择困难症！', 380);
      });
      return;
    }

    if (matchA || matchB) {
      const pick: 'A' | 'B' = matchA ? 'A' : 'B';
      const chosen = pick === 'A' ? s.optionA : s.optionB;
      c.chosenChoice = pick;
      c.resolved = true;
      this.chronicle.callerRecords.push({
        callerId: 'choice_divine',
        name: c.name,
        outcome: 'open',
        summary: `二选一占卜：拍板「${chosen.label}」`,
        timestamp: Date.now(),
      });
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(520, () => {
        this.callerSpeak(`就听大仙的，选【${chosen.label}】！不再纠结了，办完我回来反馈！`, 'happy');
        this.sendVirtualGift(c.name, 'ingot', '解惑元宝', `就选${chosen.label}！`, 360);
        this.bumpHeatAndAudience(5, 280, 140);
      });
      return;
    }

    this.schedule(480, () =>
      this.callerSpeak(`我还是没懂大仙偏哪边呀😂 直接说选「${s.optionA.label}」还是「${s.optionB.label}」？`, 'curious')
    );
  }

  private handleReverseQuizTurn(c: ActiveCallerState, parsed: ParsedUtterance): void {
    const s = c.reverseQuizSecret!;
    if (c.resolved) {
      this.callerSpeak('这把反向猜太好玩了！想再来一局就说「再来一局」，或者挂麦换下一位～', 'happy');
      return;
    }

    // Step 1: Daxian picks one of the 4 finite props to hide behind his back!
    if (!c.reverseHiddenItem) {
      const chosen = s.options.find(
        (opt) =>
          parsed.raw.includes(opt.label) ||
          (opt.id === 'dumpling' && /饺子/.test(parsed.raw)) ||
          (opt.id === 'red_piggy' && /小猪|红猪|猪/.test(parsed.raw)) ||
          (opt.id === 'lucky_stick' && /签|竹签|上上签/.test(parsed.raw)) ||
          (opt.id === 'sweet_potato' && /红薯|地瓜/.test(parsed.raw))
      );
      if (!chosen) {
        this.schedule(450, () =>
          this.callerSpeak(
            `大仙从下面挑一样藏背后吧：${s.options.map((o) => `${o.emoji}${o.label}`).join(' / ')}`,
            'curious'
          )
        );
        return;
      }
      c.reverseHiddenItem = chosen.id;
      c.sealedSecretLabel = `🎭 已藏好：${chosen.emoji} ${chosen.label}`;
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(520, () =>
        this.callerSpeak(
          '好！大仙已经藏好了！我先问第一句：你藏的这玩意儿，是热乎能吃的，还是桌面摆件/法器呀？（或者点「让他直接猜」）',
          'curious'
        )
      );
      return;
    }

    // Step 2: Caller guesses honestly from remaining candidates (can use Daxian's edible/non-edible hint fairly!)
    const targetOpt = s.options.find((o) => o.id === c.reverseHiddenItem)!;
    const guessedIds = (c.reverseCallerGuesses = c.reverseCallerGuesses || []);
    let candidates = s.options.filter((o) => !guessedIds.includes(o.id));

    // Narrow honestly if Daxian explicitly gave an edible/inedible hint!
    if (/不能吃|摆件|法器|硬的|木头|竹子|墨镜/.test(parsed.raw)) {
      const inedible = candidates.filter((o) => o.id === 'red_piggy' || o.id === 'lucky_stick');
      if (inedible.length > 0) candidates = inedible;
    } else if (/能吃|热乎|吃的|烫|香|食物/.test(parsed.raw)) {
      const edible = candidates.filter((o) => o.id === 'dumpling' || o.id === 'sweet_potato');
      if (edible.length > 0) candidates = edible;
    }

    const pick = candidates[Math.floor(Math.random() * candidates.length)] || s.options[0];
    guessedIds.push(pick.id);
    const hit = pick.id === targetOpt.id;

    if (hit) {
      c.resolved = true;
      c.secretRevealed = true;
      c.reverseCallerWon = true;
      this.chronicle.callerRecords.push({
        callerId: 'reverse_quiz',
        name: c.name,
        outcome: 'open',
        summary: `反向猜大仙：观众第 ${guessedIds.length} 次猜中「${targetOpt.label}」`,
        timestamp: Date.now(),
      });
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(520, () => {
        this.callerSpeak(`我猜是【${pick.emoji} ${pick.label}】！！诶嘿居然让我反猜中大仙了！火箭先省下，送条锦鲤庆祝！`, 'laughing');
        this.cb.onDaxianReact('shock', `还真让你把「${targetOpt.label}」猜出来了！`, 3.0);
        this.sendVirtualGift(c.name, 'koi', '反向猜中锦鲤', '我也当了回小大仙！', 440);
      });
      return;
    }

    if (guessedIds.length >= 2) {
      c.resolved = true;
      c.secretRevealed = true;
      c.reverseCallerWon = false;
      this.addTitle('藏宝大仙');
      this.chronicle.callerRecords.push({
        callerId: 'reverse_quiz',
        name: c.name,
        outcome: 'hit',
        summary: `反向猜大仙：观众两次全猜偏，大仙藏的「${targetOpt.label}」稳赢`,
        timestamp: Date.now(),
      });
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(520, () => {
        this.callerSpeak(`我猜是【${pick.emoji} ${pick.label}】……还是不对？！原来大仙藏的是【${targetOpt.emoji} ${targetOpt.label}】！服气，元宝送上！`, 'shocked');
        this.cb.onDaxianReact('smug', `猜了两回都没中，本仙藏的其实是「${targetOpt.label}」！`, 3.2);
        this.sendVirtualGift(c.name, 'ingot', '甘拜下风元宝', '大仙藏得太稳了！', 420);
      });
      return;
    }

    this.cb.onActiveCallerChange({ ...c });
    this.schedule(520, () =>
      this.callerSpeak(
        `我第一猜蒙一个【${pick.emoji} ${pick.label}】——看大仙憋笑表情，猜偏了！再给我个小提示（或者直接点「让他再猜」）？`,
        'curious'
      )
    );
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
        this.callerSpeak('服了服了，大仙今晚直觉还挺准。', 'laughing');
      } else {
        this.callerSpeak('哈哈哈哈谢谢大仙，我先撤啦，麦让给下一位！', 'laughing');
      }
      return;
    }

    if (parsed.intent === 'final_confirm') {
      const added = this.recordFishGuesses(c, parsed);
      if (added.length > 0) c.hasAttempted = true;
      this.schedule(320, () => this.triggerCallerReveal());
      return;
    }

    if (parsed.intent === 'negate_candidate' && parsed.negatedGuesses.label) {
      const lbl = parsed.negatedGuesses.label;
      if (!c.eliminated.includes(lbl)) c.eliminated.push(lbl);
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(450, () =>
        this.callerSpeak(`行，把「${lbl}」划掉，大仙随便再问条线索或蒙一个～`, 'curious')
      );
      return;
    }

    const fishClues = s.clues || {
      clothes: `是件挺舒服的居家冬衣，质感软软的。`,
      posture: `我现在正${s.posture}呢。`,
      light: `身后能看到${s.backdrop}。`,
      colorTone: `色调挺明显的，大仙可以凭感觉猜一个。`,
    };

    // Tiered non-leaking clue probes (handle explicit probe_question or choice questions BEFORE guessing!)
    if (parsed.intent === 'probe_question' || parsed.isChoiceQuestion) {
      const clues: string[] = [];
      if (parsed.probes.clothes) {
        clues.push(fishClues.clothes);
        this.recordClue(c, '衣服材质', fishClues.clothes);
      }
      if (parsed.probes.posture || parsed.probes.furniture || parsed.probes.legMotion) {
        clues.push(fishClues.posture);
        this.recordClue(c, '姿势家具', fishClues.posture);
      }
      if (parsed.probes.light || parsed.probes.window || parsed.probes.direction || parsed.probes.environmentExtra) {
        clues.push(fishClues.light);
        this.recordClue(c, '光线背景', fishClues.light);
      }
      if (parsed.probes.colorTone) {
        clues.push(fishClues.colorTone);
        this.recordClue(c, '色系提示', fishClues.colorTone);
      }
      if (clues.length === 0) {
        const order: Array<{ key: 'clothes' | 'posture' | 'light' | 'colorTone'; tag: string }> = [
          { key: 'clothes', tag: '衣服材质' },
          { key: 'posture', tag: '姿势家具' },
          { key: 'light', tag: '光线背景' },
          { key: 'colorTone', tag: '色系提示' },
        ];
        const next = order.find((o) => !c.askedTopics.includes(o.tag)) || order[c.turns % order.length];
        clues.push(fishClues[next.key]);
        this.recordClue(c, next.tag, fishClues[next.key]);
      }
      c.probesUsed++;
      this.cb.onActiveCallerChange({ ...c });
      const tail = parsed.isChoiceQuestion
        ? ' 颜色我可不直接替你二选一哈哈，大仙自己拍板蒙一个！'
        : '';
      this.schedule(460, () => this.callerSpeak(`${clues.join(' ')}${tail}`, 'curious'));
      return;
    }

    // Always capture any free/canonical guess BEFORE generic question fallback (fixes "坐着吗"/"是白色？")
    const updated = this.recordFishGuesses(c, parsed);
    if (updated.length > 0) {
      c.hasAttempted = true;
      this.cb.onActiveCallerChange({ ...c });
      this.syncDirectorGuide(false);
      const hist = c.guessHistory || [];

      if (parsed.guesses.color || parsed.guesses.freeColorText) {
        const isHit = parsed.guesses.color === s.colorCanon;
        if (isHit) {
          if (hist.length > 1) {
            this.pushViewerChat(10, '光速改口还真让他蒙对了？');
          }
          this.schedule(460, () => {
            this.callerSpeak(`诶？！真被你蒙中了是${s.color}，我关磨砂给你看！`, 'shocked');
            this.schedule(680, () => this.revealFishCaller());
          });
        } else {
          const wrongLbl = parsed.guesses.colorLabel || parsed.guesses.freeColorText || '这个颜色';
          const tease =
            parsed.guesses.color === 'red' && s.colorCanon !== 'red'
              ? '哈哈好多人都爱猜大红圣诞衫，可惜今天真不是哦～要不要问条线索改口，还是直接揭晓？'
              : `差一点点，不是「${wrongLbl}」哦～要不要问条线索改口换个，还是直接揭晓？`;
          this.schedule(460, () => {
            this.callerSpeak(tease, 'happy');
            if (c.turns % 2 === 1) {
              this.pushViewerChat(9, `差点意思不是「${wrongLbl}」，大仙赶紧改口还来得及！`);
            }
          });
        }
        return;
      }

      if (parsed.guesses.posture) {
        const postureLbl = parsed.guesses.postureLabel || POSTURE_LABELS[parsed.guesses.posture];
        const isSittingMatch =
          parsed.guesses.posture === s.postureCanon ||
          (postureLbl === '坐着' && ['crossleg', 'leaning', 'crossed_knee'].includes(s.postureCanon)) ||
          (['crossleg', 'leaning', 'lounging'].includes(parsed.guesses.posture) &&
            ['crossleg', 'leaning', 'crossed_knee'].includes(s.postureCanon));
        const reply = isSittingMatch
          ? `对，确实是「${postureLbl}」！不过重点是衣服颜色——大仙顺手再蒙一个颜色，或者直接揭晓？`
          : `姿势歪了一点，没「${postureLbl}」哈哈～要不直接蒙个衣服颜色，或者先问问光线/材质？`;
        this.schedule(460, () => this.callerSpeak(reply, 'happy'));
        return;
      }

      if (parsed.guesses.facing) {
        this.schedule(460, () =>
          this.callerSpeak(
            `朝向倒是记下了「${c.workingGuess.facingLabel}」，要不再蒙下我穿的啥颜色，还是直接揭晓？`,
            'happy'
          )
        );
        return;
      }

      if (c.workingGuess.freeGuessText) {
        this.schedule(460, () =>
          this.callerSpeak(
            `「${c.workingGuess.freeGuessText}」哈哈算你想象力丰富，再问条线索或蒙个衣服颜色？`,
            'curious'
          )
        );
        return;
      }
    }

    if (parsed.isQuestion) {
      const order: Array<{ key: 'clothes' | 'posture' | 'light' | 'colorTone'; tag: string }> = [
        { key: 'clothes', tag: '衣服材质' },
        { key: 'posture', tag: '姿势家具' },
        { key: 'light', tag: '光线背景' },
        { key: 'colorTone', tag: '色系提示' },
      ];
      const next = order.find((o) => !c.askedTopics.includes(o.tag)) || order[c.turns % order.length];
      this.recordClue(c, next.tag, fishClues[next.key]);
      c.probesUsed++;
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(460, () => this.callerSpeak(fishClues[next.key], 'curious'));
      return;
    }

    if (llmReply) {
      this.schedule(460, () => this.callerSpeak(llmReply, llmMood || 'curious'));
    } else {
      this.schedule(460, () => {
        if (this.activeCaller === c)
          this.callerSpeak('大仙可以问我衣服材质、姿势或者屋里光线，也可以直接蒙个颜色～', 'curious');
      });
    }
  }

  private recordFishGuesses(c: ActiveCallerState, parsed: ParsedUtterance): string[] {
    const updated: string[] = [];
    const hist = (c.guessHistory = c.guessHistory || []);
    const pushHist = (tag: string) => {
      if (tag && hist[hist.length - 1] !== tag) hist.push(tag);
    };

    if (parsed.guesses.posture) {
      c.workingGuess.posture = parsed.guesses.posture;
      c.workingGuess.postureLabel = parsed.guesses.postureLabel || POSTURE_LABELS[parsed.guesses.posture];
      c.workingGuess.freeGuessText = undefined;
      updated.push(c.workingGuess.postureLabel);
      pushHist(c.workingGuess.postureLabel);
    }
    if (parsed.guesses.facing && ['window', 'lamp', 'north', 'south', 'front'].includes(parsed.guesses.facing)) {
      c.workingGuess.facing = parsed.guesses.facing;
      c.workingGuess.facingLabel = parsed.guesses.facingLabel || FACING_LABELS[parsed.guesses.facing];
      updated.push(c.workingGuess.facingLabel);
      pushHist(c.workingGuess.facingLabel);
    }
    if (parsed.guesses.color) {
      c.workingGuess.color = parsed.guesses.color;
      c.workingGuess.colorLabel = parsed.guesses.colorLabel || COLOR_LABELS[parsed.guesses.color];
      c.workingGuess.freeColorText = undefined;
      c.workingGuess.freeGuessText = undefined;
      updated.push(c.workingGuess.colorLabel);
      pushHist(c.workingGuess.colorLabel);
    } else if (parsed.guesses.freeColorText) {
      c.workingGuess.color = undefined;
      c.workingGuess.freeColorText = parsed.guesses.freeColorText;
      c.workingGuess.colorLabel = parsed.guesses.freeColorText;
      c.workingGuess.freeGuessText = undefined;
      updated.push(parsed.guesses.freeColorText);
      pushHist(parsed.guesses.freeColorText);
    }
    if (parsed.guesses.freeGuessText && updated.length === 0) {
      c.workingGuess.freeGuessText = parsed.guesses.freeGuessText;
      updated.push(parsed.guesses.freeGuessText);
      pushHist(parsed.guesses.freeGuessText);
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
      const added = this.recordTanBlindGuesses(c, parsed);
      if (added.length > 0) c.hasAttempted = true;
      this.schedule(320, () => this.triggerCallerReveal());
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

    const tanClues = s.clues || {
      posture: '待在椅子里呢，腿怎么放自己猜。',
      facing: '光线方向我就不直说了，靠直觉蒙吧。',
      activity: '手里确实有点小动静，反正没闲着。',
      sound: '偶尔有点轻微声响，仔细听。',
    };

    // Playful single-source clues (never leaks exact canon answer directly)
    if (parsed.intent === 'probe_question' || parsed.isChoiceQuestion) {
      const clues: string[] = [];
      if (parsed.probes.posture || parsed.probes.furniture || parsed.probes.legMotion) {
        clues.push(tanClues.posture);
        this.recordClue(c, '姿势线索', tanClues.posture);
      }
      if (parsed.probes.light || parsed.probes.direction || parsed.probes.window || parsed.probes.location) {
        clues.push(tanClues.facing);
        this.recordClue(c, '朝向光线', tanClues.facing);
      }
      if (parsed.probes.activity) {
        clues.push(tanClues.activity);
        this.recordClue(c, '手里动静', tanClues.activity);
      }
      if (parsed.probes.sound || parsed.probes.smell || parsed.probes.temp) {
        clues.push(tanClues.sound);
        this.recordClue(c, '声音气味', tanClues.sound);
      }

      if (clues.length === 0) {
        const order: Array<{ key: 'posture' | 'facing' | 'activity' | 'sound'; tag: string }> = [
          { key: 'posture', tag: '姿势线索' },
          { key: 'facing', tag: '朝向光线' },
          { key: 'activity', tag: '手里动静' },
          { key: 'sound', tag: '声音气味' },
        ];
        const next = order.find((o) => !c.askedTopics.includes(o.tag)) || order[c.turns % order.length];
        clues.push(tanClues[next.key]);
        this.recordClue(c, next.tag, tanClues[next.key]);
      }

      c.probesUsed++;
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(520, () => this.callerSpeak(clues.join(' '), 'curious'));
      return;
    }

    const updated = this.recordTanBlindGuesses(c, parsed);
    if (updated.length > 0) {
      c.hasAttempted = true;
      this.cb.onActiveCallerChange({ ...c });
      const count = [c.workingGuess.posture, c.workingGuess.facing, c.workingGuess.activity].filter(Boolean).length;
      const line =
        parsed.intent === 'revise_guess'
          ? count === 3
            ? '改口了啊，按最新的算。关磨砂吗？'
            : '行，按你改口后的记下了。'
          : count === 3
          ? '三项齐了，确定不改就点揭晓。'
          : `记下了（${updated.join('、')}），还猜别的吗？或者直接关磨砂揭晓。`;
      this.schedule(520, () => this.callerSpeak(line, 'smug'));
      return;
    }

    if (parsed.isQuestion) {
      const order: Array<{ key: 'posture' | 'facing' | 'activity' | 'sound'; tag: string }> = [
        { key: 'posture', tag: '姿势线索' },
        { key: 'facing', tag: '朝向光线' },
        { key: 'activity', tag: '手里动静' },
        { key: 'sound', tag: '声音气味' },
      ];
      const next = order.find((o) => !c.askedTopics.includes(o.tag)) || order[c.turns % order.length];
      this.recordClue(c, next.tag, tanClues[next.key]);
      c.probesUsed++;
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(520, () => this.callerSpeak(tanClues[next.key], 'curious'));
      return;
    }

    this.schedule(520, () =>
      this.callerSpeak(`别光铺垫呀${this.tan.callDaxian()}，猜我姿势、朝向还是手里在干嘛？`, 'smug')
    );
  }

  private recordTanBlindGuesses(c: ActiveCallerState, parsed: ParsedUtterance): string[] {
    const updated: string[] = [];
    const hist = (c.guessHistory = c.guessHistory || []);
    const pushHist = (tag: string) => {
      if (tag && hist[hist.length - 1] !== tag) hist.push(tag);
    };

    if (parsed.guesses.posture && parsed.guesses.posture !== 'lounging') {
      c.workingGuess.posture = parsed.guesses.posture;
      c.workingGuess.postureLabel = parsed.guesses.postureLabel || POSTURE_LABELS[parsed.guesses.posture];
      updated.push(c.workingGuess.postureLabel);
      pushHist(c.workingGuess.postureLabel);
    } else if (parsed.guesses.posture === 'lounging') {
      c.workingGuess.posture = 'crossleg';
      c.workingGuess.postureLabel = '盘腿坐着';
      updated.push('盘腿坐着');
      pushHist('盘腿坐着');
    }
    if (parsed.guesses.facing) {
      const normalizedFacing = parsed.guesses.facing === 'front' ? 'monitor' : parsed.guesses.facing;
      if (['lamp', 'window', 'bookshelf', 'monitor', 'north', 'south', 'east', 'west'].includes(normalizedFacing)) {
        c.workingGuess.facing = normalizedFacing;
        c.workingGuess.facingLabel =
          parsed.guesses.facing === 'front'
            ? '正对显示器'
            : parsed.guesses.facingLabel || FACING_LABELS[normalizedFacing];
        updated.push(c.workingGuess.facingLabel);
        pushHist(c.workingGuess.facingLabel);
      }
    }
    if (parsed.guesses.activity) {
      c.workingGuess.activity = parsed.guesses.activity;
      c.workingGuess.activityLabel = parsed.guesses.activityLabel || ACTIVITY_LABELS[parsed.guesses.activity];
      updated.push(c.workingGuess.activityLabel);
      pushHist(c.workingGuess.activityLabel);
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
      this.callerSpeak('哈哈哈哈谢谢大仙，我先撤啦，麦让给下一位！', 'laughing');
      return;
    }

    const hist = (c.guessHistory = c.guessHistory || []);
    const pushHist = (tag: string) => {
      if (tag && hist[hist.length - 1] !== tag) hist.push(tag);
    };

    const recordGuessFromParsed = (): string | null => {
      if (parsed.guesses.item) {
        c.workingGuess.item = parsed.guesses.item;
        c.workingGuess.itemLabel = parsed.guesses.itemLabel || ITEM_LABELS[parsed.guesses.item];
        c.workingGuess.freeItemText = undefined;
        c.workingGuess.freeGuessText = undefined;
        pushHist(c.workingGuess.itemLabel);
        return c.workingGuess.itemLabel;
      }
      if (parsed.guesses.freeItemText) {
        c.workingGuess.item = undefined;
        c.workingGuess.freeItemText = parsed.guesses.freeItemText;
        c.workingGuess.itemLabel = parsed.guesses.freeItemText;
        c.workingGuess.freeGuessText = undefined;
        pushHist(parsed.guesses.freeItemText);
        return parsed.guesses.freeItemText;
      }
      const unscripted = extractUnscriptedItemGuess(parsed.raw, parsed) || parsed.guesses.freeGuessText;
      if (unscripted) {
        c.workingGuess.item = undefined;
        c.workingGuess.freeItemText = unscripted;
        c.workingGuess.itemLabel = unscripted;
        c.workingGuess.freeGuessText = undefined;
        pushHist(unscripted);
        return unscripted;
      }
      return null;
    };

    if (parsed.intent === 'final_confirm') {
      const added = recordGuessFromParsed();
      if (added) c.hasAttempted = true;
      this.schedule(320, () => this.triggerCallerReveal());
      return;
    }

    if (parsed.intent === 'negate_candidate' && parsed.negatedGuesses.label) {
      const lbl = parsed.negatedGuesses.label;
      if (!c.eliminated.includes(lbl)) c.eliminated.push(lbl);
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(450, () =>
        this.callerSpeak(`行，不考虑「${lbl}」了，大仙随便再探线索或蒙一个～`, 'curious')
      );
      return;
    }

    // Tiered physical probes on the insulated thermos (all 6 clues wired to single-source truth!)
    if (parsed.intent === 'probe_question' || parsed.isChoiceQuestion) {
      const clues: string[] = [];
      if (parsed.probes.sound) {
        clues.push(s.clues.sound);
        this.recordClue(c, '摇晃声音', s.clues.sound);
      }
      if (parsed.probes.smell) {
        clues.push(s.clues.smell);
        this.recordClue(c, '杯口味道', s.clues.smell);
      }
      if (parsed.probes.temp) {
        clues.push(s.clues.temp);
        this.recordClue(c, '冷热手感', s.clues.temp);
      }
      if (parsed.probes.weight) {
        clues.push(s.clues.weight);
        this.recordClue(c, '杯身分量', s.clues.weight);
      }
      if (parsed.probes.edible) {
        clues.push(s.clues.edible);
        this.recordClue(c, '能不能吃', s.clues.edible);
      }
      if (clues.length === 0) {
        const order: Array<{ key: keyof typeof s.clues; tag: string }> = [
          { key: 'sound', tag: '摇晃声音' },
          { key: 'weight', tag: '杯身分量' },
          { key: 'temp', tag: '冷热手感' },
          { key: 'smell', tag: '杯口味道' },
          { key: 'edible', tag: '能不能吃' },
          { key: 'redHerring', tag: '额外观察' },
        ];
        const next = order.find((o) => !c.askedTopics.includes(o.tag)) || order[c.turns % order.length];
        clues.push(s.clues[next.key]);
        this.recordClue(c, next.tag, s.clues[next.key]);
      } else if (c.probesUsed === 1 && !c.askedTopics.includes('额外观察')) {
        // Gently weave the non-contradictory redHerring once during deeper probing
        clues.push(s.clues.redHerring);
        this.recordClue(c, '额外观察', s.clues.redHerring);
      }
      c.probesUsed++;
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(460, () => this.callerSpeak(clues.join(' '), 'smug'));
      return;
    }

    // Direct blind guess (checks both canonical items & unscripted free text)
    const guessedLabel = recordGuessFromParsed();
    if (guessedLabel) {
      c.hasAttempted = true;
      this.cb.onActiveCallerChange({ ...c });
      this.syncDirectorGuide(false);
      if (c.workingGuess.item && c.workingGuess.item === s.canon) {
        if (hist.length > 1) {
          this.pushViewerChat(12, '可以啊大仙，光速改口还真让你蒙中了？');
        }
        this.schedule(480, () => {
          this.callerSpeak(`等等……真让你猜中是【${s.item}】${s.emoji}！我这就拧开杯盖给你看！`, 'shocked');
          this.schedule(680, () => this.revealSkepticCaller());
        });
      } else {
        const quips = [
          `还真不是「${guessedLabel}」哦～再问条线索换个猜，还是点「开盖揭晓」？`,
          `「${guessedLabel}」差得有点远哈哈哈，要听听摇晃声音再改口，还是直接开盖？`,
        ];
        this.schedule(480, () => {
          this.callerSpeak(quips[c.turns % quips.length], 'smug');
          if (c.turns % 2 === 1) {
            this.pushViewerChat(11, `哈哈不是「${guessedLabel}」，大仙抓紧再盘盘线索！`);
          }
        });
      }
      return;
    }

    if (parsed.isQuestion) {
      const order: Array<{ key: keyof typeof s.clues; tag: string }> = [
        { key: 'sound', tag: '摇晃声音' },
        { key: 'temp', tag: '冷热手感' },
        { key: 'weight', tag: '杯身分量' },
        { key: 'smell', tag: '杯口味道' },
        { key: 'edible', tag: '能不能吃' },
      ];
      const next = order.find((o) => !c.askedTopics.includes(o.tag)) || order[c.turns % order.length];
      this.recordClue(c, next.tag, s.clues[next.key]);
      c.probesUsed++;
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(460, () => this.callerSpeak(s.clues[next.key], 'smug'));
      return;
    }

    this.schedule(480, () =>
      this.callerSpeak(
        llmReply || '你可以让我摇一摇听声、摸冷热、闻气味，或者直接猜我保温杯里装的啥！',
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

    const hist = (c.guessHistory = c.guessHistory || []);
    const pushHist = (tag: string) => {
      if (tag && hist[hist.length - 1] !== tag) hist.push(tag);
    };

    const captureGuess = (): string | null => {
      if (parsed.guesses.culprit) {
        c.workingGuess.culprit = parsed.guesses.culprit;
        c.workingGuess.culpritLabel = parsed.guesses.culpritLabel || CULPRIT_LABELS[parsed.guesses.culprit];
        c.workingGuess.freeGuessText = undefined;
        pushHist(c.workingGuess.culpritLabel);
        return c.workingGuess.culpritLabel;
      }
      if (parsed.guesses.freeGuessText) {
        c.workingGuess.culprit = undefined;
        c.workingGuess.culpritLabel = undefined;
        c.workingGuess.freeGuessText = parsed.guesses.freeGuessText;
        pushHist(parsed.guesses.freeGuessText);
        return parsed.guesses.freeGuessText;
      }
      return null;
    };

    if (parsed.intent === 'final_confirm') {
      const added = captureGuess();
      if (added) c.hasAttempted = true;
      this.schedule(320, () => this.triggerCallerReveal());
      return;
    }

    if (parsed.intent === 'negate_candidate' && parsed.negatedGuesses.culprit) {
      const lbl = CULPRIT_LABELS[parsed.negatedGuesses.culprit];
      if (!c.eliminated.includes(lbl)) c.eliminated.push(lbl);
      if (parsed.negatedGuesses.culprit === 'roommate') {
        c.roommateSpeakingUntil = Date.now() + 3800;
      }
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(450, () => {
        if (parsed.negatedGuesses.culprit === 'roommate') {
          this.pushViewerChat(15, '我就说不是我吧！总算有人信了。');
          this.callerSpeak('不是室友？那大仙直觉更像我自己梦游，还是窗台野猫？', 'shocked');
        } else {
          this.callerSpeak(`先把「${lbl}」划掉，大仙再问线索还是直接定真凶？`, 'curious');
        }
      });
      return;
    }

    // Tiered forensic investigation probes (all 6 single-source clues + live roommate interjections!)
    if (parsed.intent === 'probe_question' || parsed.isChoiceQuestion) {
      const clues: string[] = [];
      let roommateSpoke = false;
      if (parsed.probes.trash) {
        clues.push(s.clues.trash);
        this.recordClue(c, '垃圾桶线索', s.clues.trash);
      }
      if (parsed.probes.window) {
        clues.push(s.clues.window);
        this.recordClue(c, '窗台线索', s.clues.window);
      }
      if (parsed.probes.timeline) {
        clues.push(s.clues.timeline);
        this.recordClue(c, '时间线', s.clues.timeline);
      }
      if (parsed.probes.location) {
        clues.push(s.clues.location);
        this.recordClue(c, '摆放位置', s.clues.location);
      }
      if (parsed.probes.smell) {
        clues.push(s.clues.smell);
        this.recordClue(c, '气味痕迹', s.clues.smell);
      }
      if (parsed.probes.roommateAsk) {
        clues.push(`室友抢麦辩解：「${s.clues.roommateSlip}」`);
        this.recordClue(c, '室友证词', s.clues.roommateSlip);
        roommateSpoke = true;
      }
      if (clues.length === 0) {
        const order: Array<{ key: keyof typeof s.clues; tag: string; isRoommate?: boolean }> = [
          { key: 'trash', tag: '垃圾桶线索' },
          { key: 'window', tag: '窗台线索' },
          { key: 'roommateSlip', tag: '室友证词', isRoommate: true },
          { key: 'timeline', tag: '时间线' },
          { key: 'smell', tag: '气味痕迹' },
          { key: 'location', tag: '摆放位置' },
        ];
        const next = order.find((o) => !c.askedTopics.includes(o.tag)) || order[c.turns % order.length];
        if (next.isRoommate) {
          clues.push(`室友插话：「${s.clues[next.key]}」`);
          roommateSpoke = true;
        } else {
          clues.push(s.clues[next.key]);
        }
        this.recordClue(c, next.tag, s.clues[next.key]);
      }

      c.probesUsed++;
      if (roommateSpoke) {
        c.roommateSpeakingUntil = Date.now() + 3800;
      }
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(460, () => {
        this.callerSpeak(clues.join(' '), 'curious');
        if (roommateSpoke) {
          this.pushViewerChat(15, s.clues.roommateSlip);
          this.schedule(900, () =>
            this.pushViewerChat(10, '弹幕分成两派了！支持小王派 vs 帮室友说话派 vs 猫猫无罪派')
          );
        }
      });
      return;
    }

    // Check direct culprit guess
    const guessedLabel = captureGuess();
    if (guessedLabel) {
      c.hasAttempted = true;
      if (c.workingGuess.culprit === 'roommate') {
        c.roommateSpeakingUntil = Date.now() + 3800;
      }
      this.cb.onActiveCallerChange({ ...c });
      this.syncDirectorGuide(false);
      if (c.workingGuess.culprit && c.workingGuess.culprit === s.culprit) {
        if (hist.length > 1) {
          this.pushViewerChat(15, '大仙这手改口直接把真凶抓现行了？！');
        }
        this.schedule(480, () => {
          this.callerSpeak(`等下……真让你说中了，就是【${s.culpritLabel}】！${s.truthLine}`, 'shocked');
          this.schedule(680, () => this.revealBickerCaller());
        });
      } else if (c.workingGuess.culprit === 'roommate') {
        this.schedule(480, () => {
          this.pushViewerChat(15, '真不是我偷吃的！昨晚我压根没碰那橘子，大仙你查查窗台和垃圾桶？');
          this.pushViewerChat(4, '帮室友说话！听着真不像他干的哈哈');
          this.callerSpeak('他当场急眼拍桌子说真不是他……要不再查条线索改口，还是直接揭晓？', 'curious');
        });
      } else if (c.workingGuess.culprit) {
        this.schedule(480, () => {
          if (c.workingGuess.culprit === 'cat') {
            this.pushViewerChat(3, '猫猫无罪！！别冤枉窗台大橘啊！');
          }
          this.callerSpeak(
            `刚顺着查了眼，好像真不是「${guessedLabel}」干的～要不要问条线索改口，还是直接揭晓真相？`,
            'curious'
          );
        });
      } else {
        this.schedule(480, () =>
          this.callerSpeak(
            `「${guessedLabel}」哈哈这脑洞可以！要再从室友/自己梦游/野猫里指认一个，还是直接揭晓？`,
            'curious'
          )
        );
      }
      return;
    }

    if (parsed.isQuestion) {
      const order: Array<{ key: keyof typeof s.clues; tag: string; isRoommate?: boolean }> = [
        { key: 'trash', tag: '垃圾桶线索' },
        { key: 'window', tag: '窗台线索' },
        { key: 'roommateSlip', tag: '室友证词', isRoommate: true },
        { key: 'timeline', tag: '时间线' },
        { key: 'smell', tag: '气味痕迹' },
      ];
      const next = order.find((o) => !c.askedTopics.includes(o.tag)) || order[c.turns % order.length];
      if (next.isRoommate) c.roommateSpeakingUntil = Date.now() + 3800;
      this.recordClue(c, next.tag, s.clues[next.key]);
      c.probesUsed++;
      this.cb.onActiveCallerChange({ ...c });
      this.schedule(460, () =>
        this.callerSpeak(
          next.isRoommate ? `室友插话：「${s.clues[next.key]}」` : s.clues[next.key],
          'curious'
        )
      );
      return;
    }

    this.schedule(480, () => {
      this.callerSpeak(
        llmReply || '大仙可以查垃圾桶、看窗台、听室友证词，或者直接指认谁偷吃了橘子！',
        llmMood || 'curious'
      );
    });
  }

  // --- Locked-Truth Dramatic Reveal Handlers ---

  private revealFishCaller(): void {
    const c = this.activeCaller;
    if (!c || !c.fishSecret || c.resolved) return;
    const s = c.fishSecret;
    const g = c.workingGuess;
    const hasPosture = Boolean(g.postureLabel);
    const hitP =
      hasPosture &&
      (g.posture === s.postureCanon ||
        (g.postureLabel === '坐着' && ['crossleg', 'leaning', 'crossed_knee'].includes(s.postureCanon)));
    const hasFacing = Boolean(g.facingLabel);
    const hitF = hasFacing && g.facing === s.facingCanon;
    const hasColor = Boolean(g.color || g.freeColorText);
    const hitC = Boolean(g.color && g.color === s.colorCanon);
    const hasPlayerGuess = Boolean(
      hasColor || hasPosture || hasFacing || g.freeGuessText || (c.guessHistory && c.guessHistory.length > 0)
    );

    const rows: RevealBreakdownRow[] = [
      {
        label: '穿着颜色',
        guessed: g.colorLabel || g.freeColorText || (g.freeGuessText ? g.freeGuessText : hasPlayerGuess ? '只猜了姿势' : '直接看镜头'),
        actual: s.color,
        hit: hitC,
      },
    ];
    if (g.postureLabel) {
      rows.push({
        label: '姿势',
        guessed: g.postureLabel,
        actual: s.posture,
        hit: hitP,
      });
    }
    if (g.facingLabel) {
      rows.push({
        label: '朝向',
        guessed: g.facingLabel,
        actual: s.facing,
        hit: hitF,
      });
    }

    const hits = rows.filter((r) => r.hit).length;
    const hist = c.guessHistory || [];
    const firstGuess = hist[0];
    const finalGuess =
      hist[hist.length - 1] ||
      (hasPlayerGuess ? g.colorLabel || g.freeColorText || g.postureLabel || g.freeGuessText : undefined);
    const revisedToHit = hist.length > 1 && hitC;

    c.blurred = false;
    c.secretRevealed = true;
    c.resolved = true;
    this.setPersistentGuide(null);

    const truth = `${s.color}，${s.posture}`;
    this.tan.recordPredictionResult(hits >= 1, '隔屏盲猜');
    this.chronicle.callerRecords.push({
      callerId: 'fish',
      name: c.name,
      outcome: !hasPlayerGuess ? 'open' : hitC || hits >= 2 ? 'hit' : hits === 1 ? 'partial' : 'miss',
      summary: !hasPlayerGuess
        ? `直接揭晓小鱼干：${s.color}`
        : `隔屏盲猜小鱼干命中 ${hits}/${rows.length} 项（真相：${s.color}）`,
      firstGuess,
      finalGuess,
      revisedToHit,
      timestamp: Date.now(),
    });
    if (hasPlayerGuess) {
      const highlights = (this.chronicle.callerHighlightLines = this.chronicle.callerHighlightLines || []);
      if (revisedToHit) {
        highlights.push(`小鱼干：从「${firstGuess}」改口「${finalGuess}」猜中${s.color}`);
      } else if (hitC) {
        highlights.push(`小鱼干：一发蒙中她穿了${s.color}`);
      } else if (hitP && g.postureLabel) {
        highlights.push(`小鱼干：猜中她「${g.postureLabel}」，衣服是${s.color}`);
      } else if (finalGuess) {
        highlights.push(`小鱼干：猜「${finalGuess}」没中，其实是${s.color}`);
      }
      this.recordChronicleMoment(`隔屏盲猜小鱼干（${s.color}）`);
    }

    let reaction = '';
    let rewardNote = '';
    if (!hasPlayerGuess) {
      reaction = `关磨砂给你看啦：我穿的是${s.color}，${s.posture}！这波图个乐，锦鲤刷一个。`;
      rewardNote = '🎏 小鱼干不加辣 送出转运锦鲤';
      this.cb.onDaxianReact('laugh', '直接看真容图个痛快！', 3.0);
      this.sendVirtualGift('小鱼干不加辣', 'koi', '转运锦鲤', '圣诞夜图一乐！', 420);
    } else if (hitC) {
      this.addTitle('真算准了');
      reaction = revisedToHit
        ? `关磨砂啦，光速改口还真让你蒙中是${s.color}！牛啊大仙，超级火箭送上！`
        : `关磨砂了，你一发就蒙中是${truth}！可以啊大仙，送你一发火箭！`;
      rewardNote = '🚀 小鱼干不加辣 送出超级火箭';
      this.cb.onDaxianReact('smug', '推一下眼镜，基本操作。', 3.4);
      this.sendVirtualGift('小鱼干不加辣', 'rocket', '超级火箭', '真让你猜对了！', 850);
      this.tan.say(`还真让你猜中了，刚那火箭差点把圣诞树撞歪了。`);
    } else if (hits >= 1) {
      reaction = `关磨砂啦！其实我衣服是${s.color}，刚才倒真让你猜中一项（${truth}）。`;
      rewardNote = '🎏 小鱼干不加辣 送出转运锦鲤';
      this.cb.onDaxianReact('celebrate', '中一项也算准，剩下是网络延迟。', 3.2);
      this.sendVirtualGift('小鱼干不加辣', 'koi', '转运锦鲤', '直觉不错！', 460);
    } else {
      reaction = `揭晓啦，其实我是${truth}！哈哈哈完全猜反了吧，全当圣诞图一乐！`;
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
      title: !hasPlayerGuess
        ? '👀 直接揭晓真容'
        : hitC
        ? revisedToHit
          ? '🎯 改口蒙中了'
          : '🔥 一发蒙中颜色'
        : hits >= 1
        ? '✨ 猜中一部分'
        : '😂 差点就蒙对了',
      subtitle: `${c.name} · 磨砂镜头已揭开`,
      hitCount: hits,
      totalCount: rows.length,
      rows,
      reactionLine: reaction,
      rewardNote,
      skipped: !hasPlayerGuess,
    };
    c.revealResult = revealResult;
    this.callerSpeak(reaction, hitC ? 'shocked' : hits >= 1 ? 'happy' : 'laughing');
    this.cb.onCallerReveal({ ...c }, revealResult);
    this.maybeEmitStreakDialogue(hits >= 1);
    this.saveSnapshot();
  }

  private revealTanBlindCaller(): void {
    const c = this.activeCaller;
    if (!c || !c.tanBlindSecret || c.resolved) return;
    const s = c.tanBlindSecret;
    const g = c.workingGuess;
    const hitP =
      g.posture === s.postureCanon ||
      (g.postureLabel === '坐着' && ['crossleg', 'leaning', 'crossed_knee', 'upright'].includes(s.postureCanon));
    const hitF =
      g.facing === s.facingCanon || (g.facing === 'front' && s.facingCanon === 'monitor');
    const hitA = g.activity === s.activityCanon;
    const hits = [hitP, hitF, hitA].filter(Boolean).length;

    c.blurred = false;
    c.secretRevealed = true;
    c.resolved = true;

    const rows: RevealBreakdownRow[] = [
      { label: '姿势', guessed: g.postureLabel || '未猜', actual: s.posture, hit: hitP },
      { label: '朝向', guessed: g.facingLabel || '未猜', actual: s.facing, hit: hitF },
      { label: '动作', guessed: g.activityLabel || '未猜', actual: `${s.activity} ${s.activityEmoji}`, hit: hitA },
    ];
    const truth = `${s.posture}、${s.facing}、${s.activity} ${s.activityEmoji}`;
    this.tan.recordPredictionResult(hits >= 1, '谭道友摸底盲猜');
    this.chronicle.callerRecords.push({
      callerId: 'tan_blind_test',
      name: '谭道友',
      outcome: hits >= 2 ? 'hit' : hits === 1 ? 'partial' : 'miss',
      summary: `盲猜谭道友命中 ${hits}/3 项（${s.activity}）`,
      timestamp: Date.now(),
    });
    const highlights = (this.chronicle.callerHighlightLines = this.chronicle.callerHighlightLines || []);
    highlights.push(
      hits >= 2
        ? `谭道友正面盲猜：命中 ${hits}/3 项（抓到他在${s.activity}）`
        : hits === 1
        ? `谭道友正面盲猜：命中 1/3 项（真相：${s.activity}）`
        : `谭道友正面盲猜：完美避开 3 项（原来他在${s.activity}）`
    );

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
    this.maybeEmitStreakDialogue(hits >= 1);
    this.saveSnapshot();
  }

  private revealSkepticCaller(): void {
    const c = this.activeCaller;
    if (!c || !c.skepticSecret || c.resolved) return;
    const s = c.skepticSecret;
    const hit = c.workingGuess.item === s.canon;
    const guessedLabel =
      c.workingGuess.itemLabel ||
      c.workingGuess.freeItemText ||
      c.workingGuess.freeGuessText ||
      '直接开盖没猜';
    const hasPlayerGuess = Boolean(
      c.workingGuess.item ||
        c.workingGuess.freeItemText ||
        c.workingGuess.freeGuessText ||
        (c.guessHistory && c.guessHistory.length > 0)
    );
    const hist = c.guessHistory || [];
    const firstGuess = hist[0];
    const finalGuess = hist[hist.length - 1] || (hasPlayerGuess ? guessedLabel : undefined);
    const revisedToHit = hist.length > 1 && hit;

    c.secretRevealed = true;
    c.resolved = true;
    this.setPersistentGuide(null);
    this.tan.recordPredictionResult(hit, '不锈钢保温杯盲猜');
    this.chronicle.callerRecords.push({
      callerId: 'skeptic',
      name: c.name,
      outcome: hit ? 'hit' : 'miss',
      summary: !hasPlayerGuess
        ? `保温杯直接开盖：${s.item}`
        : hit
        ? `保温杯猜中【${s.item}】`
        : `保温杯猜「${guessedLabel}」，开盖是「${s.item}」`,
      firstGuess,
      finalGuess,
      revisedToHit,
      timestamp: Date.now(),
    });
    if (hasPlayerGuess) {
      const highlights = (this.chronicle.callerHighlightLines = this.chronicle.callerHighlightLines || []);
      highlights.push(
        hit
          ? revisedToHit
            ? `物理哥保温杯：从「${firstGuess}」改口「${finalGuess}」猜中了${s.item}`
            : `物理哥保温杯：一发蒙中是${s.item}`
          : `物理哥保温杯：猜「${finalGuess}」，开盖是${s.item}`
      );
    }

    let reaction = '';
    let rewardNote = '';
    if (!hasPlayerGuess) {
      reaction = `直接拧开杯盖给你看：里面是【${s.item}】${s.emoji}。图个乐，锦鲤刷一个。`;
      rewardNote = '🎏 物理系阿哲 送出转运锦鲤';
      this.cb.onDaxianReact('laugh', '直接开盖图个痛快！', 3.0);
      this.sendVirtualGift('物理系阿哲', 'koi', '转运锦鲤', '圣诞夜图一乐。', 420);
    } else if (hit) {
      this.addTitle('暗盒猜中');
      this.recordChronicleMoment(`保温杯盲猜猜中【${s.item}】`);
      reaction = revisedToHit
        ? `拧开杯盖了……改口还真让你蒙中了【${s.item}】${s.emoji}！行，这把你赢了，火箭刷上。`
        : `拧开杯盖了……里面还真是【${s.item}】${s.emoji}。行，这把你是真猜中了，火箭刷上。`;
      rewardNote = '🚀 物理系阿哲 送出超级火箭';
      this.cb.onDaxianReact('smug', '谢大哥火箭，我就说直觉很准。', 3.4);
      this.sendVirtualGift('物理系阿哲', 'rocket', '超级火箭', '愿赌服输。', 900);
    } else {
      this.recordChronicleMoment(`保温杯猜「${guessedLabel}」，其实是「${s.item}」`);
      reaction = `你说是${guessedLabel}，我一开盖，里头躺了个${s.item}${s.emoji}。行，逗乐我了，锦鲤照送。`;
      rewardNote = '🎏 物理系阿哲 送出转运锦鲤';
      this.cb.onDaxianReact('laugh', '不锈钢杯壁挡信号了，不准不要钱。', 3.4);
      this.sendVirtualGift('物理系阿哲', 'koi', '转运锦鲤', '挺好玩的，关注了。', 440);
    }

    const revealResult: CallerRevealResult = {
      title: !hasPlayerGuess ? '👀 保温杯直接开盖' : hit ? '🎯 猜中杯中物' : '😂 不锈钢挡信号了',
      subtitle: '保温杯开盖真相',
      hitCount: hit ? 1 : 0,
      totalCount: 1,
      rows: [
        {
          label: '杯中物品',
          guessed: guessedLabel,
          actual: `${s.item} ${s.emoji}`,
          hit,
        },
      ],
      reactionLine: reaction,
      rewardNote,
      skipped: !hasPlayerGuess,
    };
    c.revealResult = revealResult;
    this.callerSpeak(reaction, hit ? 'shocked' : 'laughing');
    this.cb.onCallerReveal({ ...c }, revealResult);
    this.maybeEmitStreakDialogue(hit);
    this.saveSnapshot();
  }

  private revealBickerCaller(): void {
    const c = this.activeCaller;
    if (!c || !c.bickerSecret || c.resolved) return;
    const s = c.bickerSecret;
    const hit = c.workingGuess.culprit === s.culprit;
    const guessedLabel =
      c.workingGuess.culpritLabel || c.workingGuess.freeGuessText || '直接看真相';
    const hasPlayerGuess = Boolean(
      c.workingGuess.culprit ||
        c.workingGuess.freeGuessText ||
        (c.guessHistory && c.guessHistory.length > 0)
    );
    const hist = c.guessHistory || [];
    const firstGuess = hist[0];
    const finalGuess = hist[hist.length - 1] || (hasPlayerGuess ? guessedLabel : undefined);
    const revisedToHit = hist.length > 1 && hit;

    c.secretRevealed = true;
    c.resolved = true;
    c.roommateSpeakingUntil = Date.now() + 4000;
    this.setPersistentGuide(null);
    this.tan.recordPredictionResult(hit, '宿舍橘子断案');
    this.chronicle.callerRecords.push({
      callerId: 'bicker',
      name: c.name,
      outcome: hit ? 'hit' : 'miss',
      summary: !hasPlayerGuess
        ? `橘子案直接看真相（${s.culpritLabel}）`
        : hit
        ? `橘子失踪案断出真凶（${s.culpritLabel}）`
        : `橘子案猜「${guessedLabel}」，真相是${s.culpritLabel}`,
      firstGuess,
      finalGuess,
      revisedToHit,
      timestamp: Date.now(),
    });
    if (hasPlayerGuess) {
      const highlights = (this.chronicle.callerHighlightLines = this.chronicle.callerHighlightLines || []);
      highlights.push(
        hit
          ? `宿舍橘子案：${revisedToHit ? '改口' : ''}断出真凶是${s.culpritLabel}`
          : `宿舍橘子案：猜「${finalGuess}」，其实是${s.culpritLabel}`
      );
    }

    let reaction = '';
    let rewardNote = '';
    if (!hasPlayerGuess) {
      reaction = `刚翻出来真相：其实是【${s.culpritLabel}】——${s.truthLine} 图个开心！`;
      rewardNote = '💰 熬夜冠军小王 送出橘子元宝';
      this.cb.onDaxianReact('laugh', '圣诞夜别为一颗橘子闹别扭，一人一半算了。', 3.2);
      this.sendVirtualGift('熬夜冠军小王', 'ingot', '橘子元宝', '谢大仙劝架。', 360);
    } else if (hit) {
      this.addTitle('橘子侦探');
      this.recordChronicleMoment('宿舍橘子失踪案断出真凶');
      reaction = revisedToHit
        ? `大仙改口这手太神了，确实是【${s.culpritLabel}】——${s.truthLine}`
        : `大仙真断准了，确实是【${s.culpritLabel}】——${s.truthLine}`;
      rewardNote = '🎏 熬夜冠军小王 送出转运锦鲤';
      this.cb.onDaxianReact('smug', '案子破了，一颗橘子也跑不了。', 3.4);
      this.sendVirtualGift('熬夜冠军小王', 'koi', '转运锦鲤', '谢大仙断案！', 520);
    } else {
      const checkedAction =
        c.workingGuess.culprit === 'roommate'
          ? '拉着室友当面对质了一通'
          : c.workingGuess.culprit === 'self'
          ? '翻了自己床头和半夜手机记录'
          : c.workingGuess.culprit === 'cat'
          ? '扒着阳台和纱窗仔细查了一遍'
          : '顺着大仙说的方向查了一圈';
      reaction = `破案了！我刚${checkedAction}，结果真凶其实是【${s.culpritLabel}】！${s.truthLine}`;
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
      title: !hasPlayerGuess ? '🍊 橘子案揭晓' : hit ? '⚖️ 橘子案真相大白' : '🍊 误判现场 · 当场和解',
      subtitle: '圣诞橘子失踪案结案',
      hitCount: hit ? 1 : 0,
      totalCount: 1,
      rows: [
        {
          label: '偷橘真凶',
          guessed: guessedLabel,
          actual: s.culpritLabel,
          hit,
        },
      ],
      reactionLine: reaction,
      rewardNote,
      skipped: !hasPlayerGuess,
    };
    c.revealResult = revealResult;
    this.callerSpeak(reaction, hit ? 'shocked' : 'laughing');
    this.cb.onCallerReveal({ ...c }, revealResult);
    this.maybeEmitStreakDialogue(hit);
    this.saveSnapshot();
  }

  private revealGiftBoxCaller(): void {
    const c = this.activeCaller;
    if (!c || !c.giftBoxSecret || c.resolved) return;
    const s = c.giftBoxSecret;
    const hit = c.workingGuess.giftItem === s.canon;
    const guessedLabel =
      c.workingGuess.giftItemLabel ||
      c.workingGuess.freeItemText ||
      c.workingGuess.freeGuessText ||
      '直接拆箱没猜';
    const hist = c.guessHistory || [];
    const firstGuess = hist[0];
    const finalGuess = hist[hist.length - 1] || guessedLabel;
    const revisedToHit = hist.length > 1 && hit;

    c.secretRevealed = true;
    c.resolved = true;
    this.tan.recordPredictionResult(hit, '奇怪圣诞礼物盲猜');
    this.chronicle.callerRecords.push({
      callerId: 'gift_box',
      name: c.name,
      outcome: hit ? 'hit' : 'miss',
      summary: hit
        ? `奇怪礼盒盲猜命中【${s.item}】`
        : `奇怪礼盒猜「${guessedLabel}」，拆开是「${s.item}」`,
      firstGuess,
      finalGuess,
      revisedToHit,
      timestamp: Date.now(),
    });
    const highlights = (this.chronicle.callerHighlightLines = this.chronicle.callerHighlightLines || []);
    highlights.push(
      hit
        ? `奇怪圣诞礼盒：${revisedToHit ? '改口' : ''}盲猜命中【${s.item}】`
        : `奇怪圣诞礼盒：猜「${finalGuess}」，拆开是【${s.item}】`
    );

    let reaction = '';
    let rewardNote = '';
    if (hit) {
      this.addTitle('盲盒透视眼');
      this.recordChronicleMoment(`隔空拆箱猜中【${s.item}】`);
      reaction = `拆开啦！里头真就是【${s.item}】${s.emoji}！${s.senderNote} 大仙你是隔着泡泡纸开了透视眼吧，火箭送上！`;
      rewardNote = '🚀 拆礼物犹豫症·阿琳 送出超级火箭';
      this.cb.onDaxianReact('smug', `隔着快递箱也能摸准「${s.item}」，基本功！`, 3.4);
      this.sendVirtualGift(c.name, 'rocket', '超级火箭', '这都能猜中太神了！', 760);
    } else {
      reaction = `拆开啦哈哈哈！不是「${guessedLabel}」，损友居然寄了个【${s.item}】${s.emoji}！${s.senderNote}`;
      rewardNote = '🎏 拆礼物犹豫症·阿琳 送出转运锦鲤';
      this.cb.onDaxianReact('laugh', `损友这脑洞连本仙的雷达都给拐跑偏了，笑死！`, 3.2);
      this.sendVirtualGift(c.name, 'koi', '拆箱锦鲤', '大仙陪我拆盒太欢乐了！', 420);
    }

    const revealResult: CallerRevealResult = {
      title: hit ? '🎁 隔空盲猜拆中了' : '🎁 损友礼盒爆笑拆箱',
      subtitle: `${c.name} · 圣诞神秘礼盒已拆封`,
      hitCount: hit ? 1 : 0,
      totalCount: 1,
      rows: [
        {
          label: '神秘礼物',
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
    this.maybeEmitStreakDialogue(hit);
    this.saveSnapshot();
  }

  /**
   * Event-driven multi-viewer dialogue chains on prediction streaks (Phase 4 §4.3).
   * Responds honestly to real hit/miss streaks and blends Tan's deadpan teasing with supportive order-keeping.
   */
  private maybeEmitStreakDialogue(hit: boolean): void {
    const m = this.tan.state.memory;
    if (!hit && m.consecutiveMisses >= 2) {
      const missCount = m.consecutiveMisses;
      this.schedule(1350, () => {
        this.pushViewerChat(15, `连偏 ${missCount} 回了，我开始怀疑大仙的专业性了。`);
      });
      this.schedule(2450, () => {
        this.pushViewerChat(14, '懂啥，这叫高阶排除法！');
      });
      this.schedule(3550, () => {
        if (!this.tan.isMuted()) {
          if (missCount % 2 === 0) {
            this.tan.say('大仙别急，我先把「不准不要钱」的牌子摆好了。');
          } else {
            this.tan.keepOrder('miss');
          }
        }
      });
    } else if (hit && m.consecutiveHits >= 2) {
      const hitCount = m.consecutiveHits;
      this.schedule(1300, () => {
        this.pushViewerChat(16, `连中 ${hitCount} 回！大仙今晚真开天眼了？`);
      });
      this.schedule(2400, () => {
        this.pushViewerChat(15, '等下，我作为物理课代表再观察一局，万一是巧合呢。');
      });
      this.schedule(3400, () => {
        if (!this.tan.isMuted()) {
          this.tan.say(`行吧，连准 ${hitCount} 回我先记账上，这波算你稳。`);
        }
      });
    } else if (!hit && m.daxianMisses === 1) {
      this.schedule(2200, () => {
        if (!this.tan.isMuted() && !this.activeCaller?.id?.startsWith('tan')) {
          this.tan.keepOrder('miss');
        }
      });
    }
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
