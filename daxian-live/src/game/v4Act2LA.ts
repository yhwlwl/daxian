import { sceneReady } from './sceneReady';
import { ASSETS } from './assets';
import {
  ActorAnimState,
  createActorState,
  drawSmoothSprite,
  impulseSquash,
  loadV54Frames,
  stepActorSpring,
} from './v54Animator';
import { V54CoastWorld } from './v54CoastWorld';
import { V54Ferris } from './v54Ferris';
import { V54London } from './v54London';
import {
  BroadcastChronicle,
  ChronicleSouvenir,
  LaPostcardData,
  LaTalismanOutcome,
  SunsetKind,
  TanState,
  V4StoryProgress,
} from '../types';

export interface V4Act2Callbacks {
  onSound?: (
    sfx: 'magic' | 'boing' | 'pig_win' | 'pig_miss' | 'coin' | 'stamp' | 'glint' | 'christmas' | 'pop' | 'sneeze'
  ) => void;
  onProgressChange: (patch: Partial<V4StoryProgress>) => void;
  onAddCoins: (delta: number, reason: string) => void;
  onPostcardSaved: (card: LaPostcardData) => void;
  onSouvenir: (souvenir: ChronicleSouvenir) => void;
  onMoment: (moment: string) => void;
  onComplete: () => void;
}

type Act2Phase = 'explore' | 'wind_rescue' | 'ferris' | 'london_cameo';
type FlightPhase = 'takeoff' | 'ready' | 'flying' | 'ending' | 'settled';
type ObstacleKind = 'ketchup' | 'balloons';
type RabbitReaction = 'none' | 'look_up' | 'shock' | 'speechless' | 'cheer';

interface WindTrailPoint {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

interface ConfettiDot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
}

interface FlightObstacle {
  id: number;
  kind: ObstacleKind;
  phase: 'telegraph' | 'active' | 'done';
  age: number;
  sourceX: number;
  sourceY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseY: number;
  triggered: boolean;
  fade: number;
  seed: number;
}

interface CaptureSnapshot {
  penX: number;
  penY: number;
  penVx: number;
  penVy: number;
  talX: number;
  talY: number;
  rabbitX: number;
  pigX: number;
  hitKetchup: boolean;
  hitBalloon: boolean;
  scrollPx: number;
}

const WIND_FRAME_FOLDERS = [
  'penguin_takeoff',
  'penguin_fly',
  'penguin_catch_dive',
  'rabbit_walk',
  'penguin_walk',
  'pig_run',
  'rabbit_act',
  'rabbit_landing',
  'penguin_act',
  'penguin_wipe',
  'rabbit_catch',
  'penguin_slide_v2',
  'pig_sniff',
  'pig_confetti',
  'pig_ribbon',
] as const;

const OBSTACLE_SCHEDULE: Array<{ time: number; kind: ObstacleKind; yHint: number }> = [
  { time: 1.3, kind: 'ketchup', yHint: 0.58 },
  { time: 3.1, kind: 'balloons', yHint: 0.29 },
  { time: 4.9, kind: 'ketchup', yHint: 0.56 },
  { time: 6.7, kind: 'balloons', yHint: 0.28 },
  { time: 8.5, kind: 'ketchup', yHint: 0.58 },
];

/**
 * V5.4 Act 2: 洛杉矶海滨
 * Hosts:
 *  - Continuous 2.5D Boardwalk (`V54CoastWorld`)
 *  - 海风救符 2.0 · 企鹅飞行大作战 (Takeoff, direct flight control, scene-sourced ketchup/balloon obstacles, 4 comedy endings)
 *  - Calibrated Ferris Wheel (`V54Ferris`)
 *  - London 20s Rain Cameo (`V54London`)
 */
export class V4Act2LAOverlay {
  private root: HTMLElement;
  private stageHost!: HTMLElement;

  private progress: V4StoryProgress;
  private tan: TanState;
  private chronicle: BroadcastChronicle;
  private cb: V4Act2Callbacks;
  private phase: Act2Phase = 'wind_rescue';
  private coastWorld: V54CoastWorld | null = null;
  private ferris: V54Ferris | null = null;
  private london: V54London | null = null;

  private rafId = 0;
  private lastTime = 0;
  private destroyed = false;

  // Flight 2.0 stage & assets
  private wCanvas: HTMLCanvasElement | null = null;
  private wCtx: CanvasRenderingContext2D | null = null;
  private wWidth = 390;
  private wHeight = 520;
  private dpr = 2;

  private imgBg = new Image();
  private actionFrames: Record<string, HTMLImageElement[]> = {};
  private windAssetsLoaded = false;
  private imgTalisman = new Image();
  private imgHotdog = new Image();
  private imgBalloons = new Image();
  private imgBalloonHat = new Image();
  private imgKetchupBottle = new Image();
  private imgKetchupJet = new Image();
  private imgKetchupSplat = new Image();
  private imgTissue = new Image();
  private hasCustomTalisman = false;

  // Flight state machine
  private flightPhase: FlightPhase = 'takeoff';
  private takeoffElapsed = 0;
  private chaseElapsed = 0;
  private globalClock = 0;
  private worldScrollPx = 0;
  private hasInteracted = false;

  // Penguin airborne state (normalized stage [0..1])
  private penX = 0.28;
  private penY = 0.50;
  private targetPenX = 0.28;
  private targetPenY = 0.50;
  private penVx = 0;
  private penVy = 0;
  private flyFlapPhase = 0;
  private recoilTimer = 0;
  private hitShield = 0;
  private hitKetchup = false;
  private hitBalloon = false;
  private talismanKetchupStamped = false;

  // Talisman state
  private talX = 0.72;
  private talY = 0.42;
  private talAngle = 0;
  private talSpinAge = 0;

  // Companion ground runners & reactions
  private animRabbit: ActorAnimState = createActorState(0.22, 0.80, 1, 0);
  private animPenguin: ActorAnimState = createActorState(0.35, 0.80, 1, 1.3);
  private animPig: ActorAnimState = createActorState(0.46, 0.80, 1, 2.5);
  private rabbitReaction: RabbitReaction = 'none';
  private rabbitReactionTimer = 0;
  private pigSurge = 0;
  private runnerSurge = 0;

  // Obstacles & effects
  private nextObstacleIdx = 0;
  private nextObstacleId = 1;
  private obstacles: FlightObstacle[] = [];
  private dustParticles: ConfettiDot[] = [];
  private sparkles: ConfettiDot[] = [];
  private headSpecks: Array<{ dx: number; dy: number; col: string }> = [];
  private windTrails: WindTrailPoint[] = [];
  private confetti: ConfettiDot[] = [];

  // Outcome & S04-S06 continuous landing state
  private rescueResolved = false;
  private rescueOutcome: LaTalismanOutcome | null = null;
  private captureSnap: CaptureSnapshot | null = null;
  private endingElapsed = 0;
  private lastFlightSave = -1;
  private lastEndingSave = -1;
  private popStepFired = 0;
  private highFiveFired = false;
  private wipeSfxFired = false;
  private endingConfettiStarted = false;

  // Controls
  private activePointerId: number | null = null;
  private dragLastX = 0;
  private dragLastY = 0;
  private dragTravelPx = 0;
  private keysHeld = new Set<string>();
  private lastUiStateKey = '';

  constructor(
    container: HTMLElement,
    progress: V4StoryProgress,
    tan: TanState,
    chronicle: BroadcastChronicle,
    cb: V4Act2Callbacks
  ) {
    this.progress = progress;
    this.tan = tan;
    this.chronicle = chronicle;
    this.cb = cb;

    const saved = progress.laV54WindEnding;
    if (
      saved &&
      !progress.laFerrisDone &&
      !progress.laV54WheelReached &&
      (progress.laV54WorldX || 0) < 3220
    ) {
      this.phase = 'wind_rescue';
      this.hitKetchup = Boolean(saved.hitKetchup ?? progress.laV54FlightAccidents?.ketchup);
      this.hitBalloon = Boolean(saved.hitBalloon ?? progress.laV54FlightAccidents?.balloon);
      if (saved.phase === 'flying') {
        this.flightPhase = 'flying';
        this.hasInteracted = true;
        this.penX = saved.penX ?? 0.28;
        this.penY = saved.penY ?? 0.48;
        this.targetPenX = this.penX;
        this.targetPenY = this.penY;
        this.penVx = saved.penVx ?? 0;
        this.penVy = saved.penVy ?? 0;
        this.talX = saved.x ?? 0.72;
        this.talY = saved.y ?? 0.42;
        this.talAngle = saved.angle ?? 0;
        this.animRabbit.x = saved.rabbitX ?? 0.24;
        this.animPig.x = saved.pigX ?? 0.56;
        this.worldScrollPx = saved.cameraOffset ?? 0;
        this.chaseElapsed = saved.chaseTime ?? 3.0;
        this.takeoffElapsed = 2.2;
        this.nextObstacleIdx = OBSTACLE_SCHEDULE.filter((o) => o.time <= this.chaseElapsed + 0.15).length;
      } else {
        this.rescueOutcome = saved.outcome;
        this.rescueResolved = true;
        this.endingElapsed = Math.max(0, saved.elapsed || 0);
        this.chaseElapsed = saved.chaseTime ?? 12.0;
        this.takeoffElapsed = 2.2;
        this.hasInteracted = true;
        this.penX = saved.penX ?? 0.50;
        this.penY = saved.penY ?? 0.40;
        this.targetPenX = this.penX;
        this.targetPenY = this.penY;
        this.talX = saved.x ?? 0.62;
        this.talY = saved.y ?? 0.38;
        this.talAngle = saved.angle ?? 0;
        this.worldScrollPx = saved.cameraOffset ?? 1600;
        this.captureSnap = {
          penX: this.penX,
          penY: this.penY,
          penVx: saved.penVx ?? 0,
          penVy: saved.penVy ?? 0,
          talX: this.talX,
          talY: this.talY,
          rabbitX: saved.rabbitX ?? 0.34,
          pigX: saved.pigX ?? 0.62,
          hitKetchup: this.hitKetchup,
          hitBalloon: this.hitBalloon,
          scrollPx: this.worldScrollPx,
        };
        if (this.hitKetchup && this.endingElapsed >= 0.3) this.talismanKetchupStamped = true;
        if (this.hitBalloon && this.endingElapsed >= 2.8) {
          this.popStepFired = 3;
          this.endingConfettiStarted = true;
          this.ensureHeadSpecks();
        }
        if (!this.hitKetchup && !this.hitBalloon && this.endingElapsed >= 3.0) {
          this.highFiveFired = true;
        }
        if (this.hitKetchup && this.endingElapsed >= 3.6) {
          this.wipeSfxFired = true;
        }
        const settleAt = this.getSettleDuration();
        this.flightPhase = this.endingElapsed >= settleAt ? 'settled' : 'ending';
      }
    } else if (progress.laLondonCameoDone || progress.laFerrisDone) {
      this.phase = 'london_cameo';
    } else if (progress.laV54WheelReached) {
      this.phase = 'ferris';
    } else if (progress.laTalismanOutcome) {
      this.rescueOutcome = progress.laTalismanOutcome;
      if (!progress.laFerrisDone && !progress.laV54RecallComplete) {
        progress.laV54WheelReached = true;
        progress.laV54GuessRevealed = Boolean(progress.laSunsetGuess);
        this.cb.onProgressChange({
          laV54WheelReached: true,
          laV54GuessRevealed: progress.laV54GuessRevealed,
        });
      }
      this.phase = progress.laV54RecallComplete ? 'explore' : 'ferris';
    } else if (progress.laV54HotdogBeat && progress.laV54HotdogBeat !== 'chase') {
      this.phase = 'explore';
    } else if (progress.laV54RecallComplete || progress.laV54HotdogBeat === 'chase') {
      this.phase = 'wind_rescue';
    } else {
      this.phase = 'explore';
    }

    const kinds: SunsetKind[] = ['peach', 'gold', 'violet'];
    const sunsetActual = progress.laSunsetActual || kinds[Math.floor(Math.random() * kinds.length)];
    if (!progress.laSunsetActual) {
      this.progress.laSunsetActual = sunsetActual;
      this.cb.onProgressChange({ laSunsetActual: sunsetActual });
    }

    this.root = document.createElement('div');
    this.root.className = 'v4-overlay v4-scene-overlay';
    this.root.style.animation = 'none';
    this.root.style.background = "center / cover no-repeat url('./assets/v54/coast.webp'), #172b47";
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    container.appendChild(this.root);

    this.root.innerHTML = `<div class="v4-act2-shell" id="act2StageHost"></div>`;
    this.stageHost = this.root.querySelector('#act2StageHost')!;
    window.addEventListener('resize', this.resizeWind);
    window.addEventListener('keydown', this.handleWindowKeyDown);
    window.addEventListener('keyup', this.handleWindowKeyUp);
    document.addEventListener('visibilitychange', this.resetWindClock);

    this.preloadAssets();
    this.renderCurrentPhase();
  }

  private preloadAssets(): void {
    this.imgBg.onerror = () => {
      this.imgBg.onerror = null;
      this.imgBg.src = ASSETS.world.laBoardwalkPano;
    };
    this.imgBg.src = './assets/v54/coast.webp';
    this.imgHotdog.src = './assets/v54/prop_hotdog.webp';
    this.imgBalloons.src = './assets/v54/prop_balloons.webp';
    this.imgBalloonHat.src = './assets/v54/prop_balloon_hat.webp';
    this.imgKetchupBottle.src = './assets/v54/prop_ketchup_bottle.webp';
    this.imgKetchupJet.src = './assets/v54/prop_ketchup_jet.webp';
    this.imgKetchupSplat.src = './assets/v54/prop_ketchup_splat.webp';
    this.imgTissue.src = './assets/v54/prop_tissue.webp';
    const latestUrl = this.chronicle.drawnTalismans[this.chronicle.drawnTalismans.length - 1]?.dataUrl;
    if (latestUrl) {
      this.hasCustomTalisman = true;
      this.imgTalisman.src = latestUrl;
    }
  }

  private windLoader = new AbortController();

  private loadWindAssets(): void {
    if (this.windAssetsLoaded) return;
    this.windAssetsLoaded = true;
    this.actionFrames = loadV54Frames(WIND_FRAME_FOLDERS);
  }

  private renderCurrentPhase(): void {
    this.windLoader.abort();
    cancelAnimationFrame(this.rafId);
    this.coastWorld?.destroy();
    this.coastWorld = null;
    this.ferris?.destroy();
    this.ferris = null;
    this.london?.destroy();
    this.london = null;

    if (this.phase === 'explore') {
      this.renderCoastWorld();
    } else if (this.phase === 'wind_rescue') {
      this.renderWindRescue();
    } else if (this.phase === 'ferris') {
      this.renderFerris();
    } else {
      this.renderLondonCameo();
    }
  }

  private renderCoastWorld(): void {
    this.stageHost.innerHTML = '';
    const talisman = this.chronicle.drawnTalismans[this.chronicle.drawnTalismans.length - 1]?.dataUrl;
    this.coastWorld = new V54CoastWorld(
      this.stageHost,
      this.progress,
      {
        onProgressChange: (patch) => this.cb.onProgressChange(patch),
        onStartChase: () => {
          this.phase = 'wind_rescue';
          this.renderCurrentPhase();
        },
        onReachWheel: () => {
          this.phase = 'ferris';
          this.renderCurrentPhase();
        },
        onSound: (sfx) => this.cb.onSound?.(sfx),
      },
      talisman
    );
  }

  private renderFerris(): void {
    this.stageHost.innerHTML = '';
    this.ferris = new V54Ferris(this.stageHost, this.progress, this.chronicle, {
      onProgressChange: (patch) => this.cb.onProgressChange(patch),
      onPostcardSaved: (photo) => this.cb.onPostcardSaved(photo),
      onComplete: () => {
        this.phase = 'london_cameo';
        this.renderCurrentPhase();
      },
    });
  }

  // =========================================================================
  // 海风救符 2.0 · 企鹅飞行大作战
  // =========================================================================

  private getSettleDuration(): number {
    if (this.hitKetchup && this.hitBalloon) return 5.75;
    if (this.hitKetchup || this.hitBalloon) return 4.55;
    return 3.95;
  }

  private renderWindRescue(): void {
    this.loadWindAssets();
    this.lastUiStateKey = '';
    this.stageHost.innerHTML = `
      <div class="v54-flight-stage" id="v54FlightStage">
        <div class="v54-flight-title">洛杉矶海滨 · 海风救符</div>
        <div class="v54-flight-hint ${this.flightPhase === 'ready' ? '' : 'is-hidden'}" id="v54FlightHint">拖动谭企鹅追符，小心别撞到东西！</div>
        <canvas class="v54-flight-canvas" id="act2WindCanvas" tabindex="0" aria-label="拖动谭企鹅追符；桌面可用鼠标拖动或方向键"></canvas>
        <div class="v54-flight-dialogue is-empty" id="v54FlightDialogue"></div>
      </div>
    `;

    this.wCanvas = this.stageHost.querySelector('#act2WindCanvas');
    if (this.wCanvas) {
      const ctx = this.wCanvas.getContext('2d');
      if (ctx) {
        this.wCtx = ctx;
        this.sizeWindCanvas();
        this.windLoader = new AbortController();
        const required = [
          this.imgBg, this.imgBalloons, this.imgKetchupBottle, this.imgHotdog,
          ...this.actionFrames.penguin_takeoff, ...this.actionFrames.penguin_fly,
          ...this.actionFrames.penguin_catch_dive, ...this.actionFrames.rabbit_walk,
          ...this.actionFrames.pig_run, this.actionFrames.rabbit_landing[7], ...this.actionFrames.rabbit_catch.slice(0,2),
        ];
        void sceneReady(this.stageHost, required, '海风起了，谭企鹅正在热身……', this.windLoader.signal, () => {
          if (!this.wCanvas || this.destroyed) return;
          this.bindWindCanvasEvents(this.wCanvas);
          this.lastTime = performance.now();
          this.syncFlightUi(true);
          this.loopWindPhysics();
        });
      }
    }
  }

  private syncFlightUi(force = false): void {
    const hintEl = this.stageHost.querySelector('#v54FlightHint');
    const dlgEl = this.stageHost.querySelector('#v54FlightDialogue');
    if (!hintEl || !dlgEl) return;

    const uiKey = `${this.flightPhase}|${this.hitKetchup ? 1 : 0}|${this.hitBalloon ? 1 : 0}`;
    if (!force && uiKey === this.lastUiStateKey) return;
    this.lastUiStateKey = uiKey;

    hintEl.classList.toggle('is-hidden', this.flightPhase !== 'ready');

    if (this.flightPhase === 'takeoff') {
      dlgEl.className = 'v54-flight-dialogue';
      dlgEl.innerHTML = `<div class="v54-flight-lines"><p class="v54-flight-line"><strong>大仙：</strong>？？？你还会飞？</p></div>`;
      return;
    }

    if (this.flightPhase !== 'settled') {
      dlgEl.className = 'v54-flight-dialogue is-empty';
      dlgEl.innerHTML = '';
      return;
    }

    let daxianLine = '符没丢，你也没丢。可以啊！';
    let penguinLine = '那当然。';
    if (this.hitKetchup && this.hitBalloon) {
      daxianLine = '左边挂着气球，右边沾着番茄酱。你这一路挺忙啊。';
      penguinLine = '……';
    } else if (this.hitKetchup) {
      daxianLine = '你怎么还给自己加上酱了？';
      penguinLine = '……';
    } else if (this.hitBalloon) {
      daxianLine = '你个企鹅，还得靠气球降落啊？';
      penguinLine = '……';
    }

    dlgEl.className = 'v54-flight-dialogue has-cta';
    dlgEl.innerHTML = `
      <div class="v54-flight-lines">
        <p class="v54-flight-line"><strong>大仙：</strong>${daxianLine}</p>
        <p class="v54-flight-line"><strong>谭企鹅：</strong>${penguinLine}</p>
      </div>
      <div class="v54-flight-actions">
        <button type="button" class="v54-flight-cta" id="act2ToSunsetBtn">继续逛去摩天轮</button>
      </div>
    `;
    dlgEl.querySelector('#act2ToSunsetBtn')?.addEventListener('click', () => {
      this.progress.laV54WorldX = Math.max(3220, this.progress.laV54WorldX || 0);
      this.progress.laV54WindEnding = undefined;
      this.cb.onProgressChange({
        laV54WorldX: this.progress.laV54WorldX,
        laV54WindEnding: undefined,
      });
      this.phase = 'explore';
      this.renderCurrentPhase();
    });
  }

  private sizeWindCanvas(): void {
    if (!this.wCanvas) return;
    const rect = this.wCanvas.getBoundingClientRect();
    this.wWidth = Math.max(280, Math.round(rect.width) || 390);
    this.wHeight = Math.max(240, Math.round(rect.height) || 520);
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.wCanvas.width = Math.round(this.wWidth * this.dpr);
    this.wCanvas.height = Math.round(this.wHeight * this.dpr);
  }

  private resizeWind = (): void => {
    if (this.phase === 'wind_rescue') {
      this.sizeWindCanvas();
    }
  };

  private resetWindClock = (): void => {
    this.lastTime = performance.now();
  };

  private beginActiveFlight(): void {
    if (this.hasInteracted && this.flightPhase !== 'ready') return;
    this.hasInteracted = true;
    if (this.flightPhase === 'ready') {
      this.flightPhase = 'flying';
      this.chaseElapsed = 0;
      this.syncFlightUi();
    }
  }

  private handleWindowKeyDown = (e: KeyboardEvent): void => {
    if (this.phase !== 'wind_rescue') return;
    if (this.flightPhase !== 'ready' && this.flightPhase !== 'flying') return;
    if (
      e.key === 'ArrowUp' ||
      e.key === 'ArrowDown' ||
      e.key === 'ArrowLeft' ||
      e.key === 'ArrowRight' ||
      e.key === 'w' ||
      e.key === 'W' ||
      e.key === 'a' ||
      e.key === 'A' ||
      e.key === 's' ||
      e.key === 'S' ||
      e.key === 'd' ||
      e.key === 'D'
    ) {
      e.preventDefault();
      this.keysHeld.add(e.key);
      this.beginActiveFlight();
    }
  };

  private handleWindowKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.key);
  };

  private bindWindCanvasEvents(canvas: HTMLCanvasElement): void {
    const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

    canvas.addEventListener('pointerdown', (e) => {
      if (this.flightPhase !== 'ready' && this.flightPhase !== 'flying') return;
      if (this.activePointerId !== null) return;
      e.preventDefault();
      this.activePointerId = e.pointerId;
      this.dragLastX = e.clientX;
      this.dragLastY = e.clientY;
      this.dragTravelPx = 0;
      canvas.classList.add('is-dragging');
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure on synthetic browsers
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.activePointerId) return;
      if (this.flightPhase !== 'ready' && this.flightPhase !== 'flying') return;
      e.preventDefault();
      const dxPx = e.clientX - this.dragLastX;
      const dyPx = e.clientY - this.dragLastY;
      this.dragLastX = e.clientX;
      this.dragLastY = e.clientY;
      this.dragTravelPx += Math.hypot(dxPx, dyPx);

      const dxNorm = dxPx / Math.max(240, this.wWidth);
      const dyNorm = dyPx / Math.max(240, this.wHeight);
      this.targetPenX = clamp(this.targetPenX + dxNorm * 1.15, 0.10, 0.87);
      this.targetPenY = clamp(this.targetPenY + dyNorm * 1.15, 0.16, 0.70);

      if (!this.hasInteracted && this.dragTravelPx >= 5) {
        this.beginActiveFlight();
      }
    });

    const releasePointer = (e: PointerEvent): void => {
      if (e.pointerId !== this.activePointerId) return;
      this.activePointerId = null;
      canvas.classList.remove('is-dragging');
    };
    canvas.addEventListener('pointerup', releasePointer);
    canvas.addEventListener('pointercancel', releasePointer);
  }

  private loopWindPhysics = (now = performance.now()): void => {
    if (this.destroyed || this.phase !== 'wind_rescue') return;
    const rawDt = Math.max(0.001, Math.min(0.11, (now - this.lastTime) / 1000));
    this.lastTime = now;

    const steps = rawDt > 0.045 ? 2 : 1;
    const subDt = rawDt / steps;
    for (let i = 0; i < steps; i++) {
      this.stepWindPhysics(subDt);
    }
    this.drawWindFrame(rawDt);

    this.rafId = requestAnimationFrame(this.loopWindPhysics);
  };

  private getStageMetrics(): { w: number; h: number; scale: number; groundY: number; isLandscape: boolean } {
    const w = this.wWidth;
    const h = this.wHeight;
    const isLandscape = w > h * 1.35;
    const scale = Math.max(0.68, Math.min(w / 390, h / 560, 1.45));
    const groundY = isLandscape ? h * 0.785 : h * 0.805;
    return { w, h, scale, groundY, isLandscape };
  }

  private stepWindPhysics(dt: number): void {
    const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
    this.globalClock += dt;
    this.talSpinAge += dt;

    if (this.rabbitReactionTimer > 0) {
      this.rabbitReactionTimer = Math.max(0, this.rabbitReactionTimer - dt);
      if (this.rabbitReactionTimer <= 0) this.rabbitReaction = 'none';
    }

    const streakRate = this.flightPhase === 'flying' ? 0.28 : 0.14;
    if (Math.random() < streakRate) {
      this.windTrails.push({
        x: this.wWidth * (0.65 + Math.random() * 0.35),
        y: this.wHeight * (0.14 + Math.random() * 0.48),
        vx: -240 - Math.random() * 140,
        vy: -14 + Math.random() * 28,
        life: 0.75,
      });
    }
    for (let i = this.windTrails.length - 1; i >= 0; i--) {
      const p = this.windTrails[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt * 1.45;
      if (p.life <= 0) this.windTrails.splice(i, 1);
    }

    const { w, h, scale, groundY } = this.getStageMetrics();

    if (this.flightPhase === 'takeoff') {
      this.takeoffElapsed += dt;
      const t = this.takeoffElapsed;
      const u = clamp(t / 2.15, 0, 1);
      const pSize = 114 * scale;
      const liftStartNorm = (groundY - 0.43 * pSize) / h;

      const blowP = clamp(t / 1.15, 0, 1);
      const easeBlow = 1 - Math.pow(1 - blowP, 2.5);
      this.talX = 0.45 + 0.25 * easeBlow;
      this.talY = 0.64 - 0.22 * easeBlow + Math.sin(t * 5.2) * 0.025;
      this.talAngle = -0.35 + Math.sin(t * 6.0) * 0.25;

      if (t > 0.75) {
        const panRamp = clamp((t - 0.75) / 1.4, 0, 1);
        this.worldScrollPx += 165 * panRamp * dt;
      }

      if (t < 0.75) {
        this.animRabbit.x = 0.22;
        this.animPig.x = 0.43 + 0.14 * (t / 0.75);
        this.animPig.stridePhase = (this.animPig.stridePhase + dt * 13) % 8;
      } else {
        const runP = (t - 0.75) / 1.4;
        this.animRabbit.x = 0.22 + 0.03 * runP;
        this.animRabbit.stridePhase = (this.animRabbit.stridePhase + dt * 10.5) % 8;
        this.animPig.x = 0.57 + 0.05 * Math.sin(runP * Math.PI * 0.5);
        this.animPig.stridePhase = (this.animPig.stridePhase + dt * 14) % 8;
      }

      if (t >= 0.70 && t - dt < 0.70) {
        impulseSquash(this.animPenguin, 0.28);
        this.spawnDust(w * 0.35, groundY, 8);
        this.cb.onSound?.('boing');
      }

      const takeFrameFloat = clamp(u * 7.6, 0, 7);
      if (takeFrameFloat >= 4.0) {
        const flyP = clamp((takeFrameFloat - 4.0) / 3.6, 0, 1);
        const easeOut = 1 - Math.pow(1 - flyP, 2.2);
        this.penX = 0.35 - 0.07 * easeOut;
        this.penY = liftStartNorm + (0.45 - liftStartNorm) * easeOut;
      } else {
        this.penX = 0.35;
        this.penY = liftStartNorm;
      }
      this.targetPenX = this.penX;
      this.targetPenY = this.penY;

      stepActorSpring(this.animRabbit, dt, 1, 0);
      stepActorSpring(this.animPenguin, dt, 1, 0);
      stepActorSpring(this.animPig, dt, 1, 0);
      this.stepParticles(dt);

      if (t >= 2.15) {
        this.flightPhase = 'ready';
        this.penX = 0.28;
        this.penY = 0.45;
        this.targetPenX = this.penX;
        this.targetPenY = this.penY;
        this.penVx = 0;
        this.penVy = 0;
        this.syncFlightUi();
      }
      return;
    }

    if (this.flightPhase === 'ready') {
      this.worldScrollPx += 130 * dt;
      this.flyFlapPhase = (this.flyFlapPhase + dt * 9.0) % 8;
      this.penX = 0.28 + Math.sin(this.globalClock * 1.4) * 0.012;
      this.penY = 0.45 + Math.sin(this.globalClock * 2.5) * 0.020;
      this.targetPenX = this.penX;
      this.targetPenY = this.penY;

      this.talX = 0.70 + Math.cos(this.globalClock * 1.8) * 0.025;
      this.talY = 0.41 + Math.sin(this.globalClock * 2.4) * 0.055;
      this.talAngle = Math.sin(this.globalClock * 3.1) * 0.22;

      this.animRabbit.x = 0.24;
      this.animPig.x = 0.52;
      this.animRabbit.stridePhase = (this.animRabbit.stridePhase + dt * 10) % 8;
      this.animPig.stridePhase = (this.animPig.stridePhase + dt * 12) % 8;
      stepActorSpring(this.animRabbit, dt, 1, 0);
      stepActorSpring(this.animPenguin, dt, 1, 0);
      stepActorSpring(this.animPig, dt, 1, 0);
      this.stepParticles(dt);
      return;
    }

    if (this.flightPhase === 'flying') {
      this.chaseElapsed += dt;
      this.worldScrollPx += 205 * dt;
      if (this.recoilTimer > 0) this.recoilTimer = Math.max(0, this.recoilTimer - dt);
      if (this.hitShield > 0) this.hitShield = Math.max(0, this.hitShield - dt);
      this.runnerSurge = Math.max(0, this.runnerSurge - dt * 1.8);
      this.pigSurge = Math.max(0, this.pigSurge - dt * 1.8);

      let kx = 0;
      let ky = 0;
      if (this.keysHeld.has('ArrowLeft') || this.keysHeld.has('a') || this.keysHeld.has('A')) kx -= 1;
      if (this.keysHeld.has('ArrowRight') || this.keysHeld.has('d') || this.keysHeld.has('D')) kx += 1;
      if (this.keysHeld.has('ArrowUp') || this.keysHeld.has('w') || this.keysHeld.has('W')) ky -= 1;
      if (this.keysHeld.has('ArrowDown') || this.keysHeld.has('s') || this.keysHeld.has('S')) ky += 1;
      if (kx !== 0 || ky !== 0) {
        const kLen = Math.hypot(kx, ky);
        this.targetPenX = clamp(this.targetPenX + (kx / kLen) * 0.56 * dt, 0.10, 0.87);
        this.targetPenY = clamp(this.targetPenY + (ky / kLen) * 0.58 * dt, 0.16, 0.70);
      }

      const assist = clamp((this.chaseElapsed - 8.8) / 3.5, 0, 1);
      if (assist > 0.10 && this.activePointerId === null && kx === 0 && ky === 0) {
        this.targetPenX = clamp(this.targetPenX + (this.talX - this.targetPenX) * assist * 1.65 * dt, 0.10, 0.87);
        this.targetPenY = clamp(this.targetPenY + (this.talY - this.targetPenY) * assist * 1.65 * dt, 0.16, 0.70);
      }

      const springK = 16.5;
      const damp = 7.8;
      this.penVx += ((this.targetPenX - this.penX) * springK - this.penVx * damp) * dt;
      this.penVy += ((this.targetPenY - this.penY) * springK - this.penVy * damp) * dt;
      const floatBob = this.hitBalloon ? Math.sin(this.globalClock * 4.5) * 0.008 : 0;
      this.penX = clamp(this.penX + this.penVx * dt, 0.10, 0.87);
      this.penY = clamp(this.penY + this.penVy * dt + floatBob * dt, 0.15, 0.71);

      const flapSpeed = this.penVy < -0.06 ? 12.5 : this.penVy > 0.08 ? 7.5 : 9.8;
      this.flyFlapPhase = (this.flyFlapPhase + dt * flapSpeed) % 8;

      const leadDrop = clamp((this.chaseElapsed - 4.0) / 7.0, 0, 1);
      let aimTalX = 0.78 - 0.22 * leadDrop + Math.sin(this.chaseElapsed * 1.2) * 0.04;
      let aimTalY = 0.40 + Math.sin(this.chaseElapsed * 1.75) * 0.15 + Math.cos(this.chaseElapsed * 2.9) * 0.045;
      if (this.chaseElapsed < 6.4 && this.penX > aimTalX - 0.14) {
        aimTalX = Math.max(aimTalX, Math.min(0.84, this.penX + 0.18));
      }
      if (assist > 0) {
        aimTalX = aimTalX * (1 - assist * 0.80) + Math.min(0.68, this.penX + 0.02) * (assist * 0.80);
        aimTalY = aimTalY * (1 - assist * 0.80) + this.penY * (assist * 0.80);
      }
      this.talX += (aimTalX - this.talX) * Math.min(1, dt * 2.6);
      this.talY += (clamp(aimTalY, 0.20, 0.56) - this.talY) * Math.min(1, dt * 3.0);
      this.talAngle = Math.sin(this.chaseElapsed * 3.6) * 0.28 + Math.cos(this.chaseElapsed * 1.9) * 0.12;

      while (
        this.nextObstacleIdx < OBSTACLE_SCHEDULE.length &&
        this.chaseElapsed >= OBSTACLE_SCHEDULE[this.nextObstacleIdx].time
      ) {
        const spec = OBSTACLE_SCHEDULE[this.nextObstacleIdx++];
        if (this.chaseElapsed < 11.4) {
          this.obstacles.push({
            id: this.nextObstacleId++,
            kind: spec.kind,
            phase: 'telegraph',
            age: 0,
            sourceX: 0.96,
            sourceY: 0.76,
            x: spec.kind === 'ketchup' ? 0.94 : 0.96,
            y: spec.kind === 'ketchup' ? 0.72 : 0.74,
            vx: spec.kind === 'ketchup' ? -0.34 : -0.25,
            vy: spec.kind === 'ketchup' ? -0.28 : -0.34,
            baseY: spec.yHint,
            triggered: false,
            fade: 1,
            seed: Math.random() * Math.PI * 2,
          });
        }
      }

      for (let i = this.obstacles.length - 1; i >= 0; i--) {
        const obs = this.obstacles[i];
        obs.age += dt;
        if (obs.kind === 'ketchup') {
          if (obs.phase === 'telegraph') {
            obs.sourceX -= 0.14 * dt;
            obs.x = obs.sourceX - 0.03;
            obs.y = 0.70;
            if (obs.age >= 0.72) {
              obs.phase = 'active';
              obs.x = obs.sourceX - 0.04;
              obs.y = 0.70;
              obs.vx = -0.35;
              obs.vy = -0.18 - (0.60 - obs.baseY) * 0.45;
            }
          } else {
            obs.sourceX -= 0.14 * dt;
            obs.x += obs.vx * dt;
            obs.y += obs.vy * dt;
            obs.vy += 0.24 * dt;
            if (obs.triggered) obs.fade = Math.max(0, obs.fade - dt * 3.0);
          }
        } else {
          if (obs.phase === 'telegraph') {
            obs.sourceX -= 0.14 * dt;
            obs.x = obs.sourceX;
            obs.y = 0.76 - 0.30 * Math.min(1, obs.age / 0.72);
            if (obs.age >= 0.72) {
              obs.phase = 'active';
              obs.vx = -0.26;
              obs.y = 0.44;
            }
          } else {
            obs.sourceX -= 0.14 * dt;
            obs.x += obs.vx * dt;
            const sway = Math.sin(obs.age * 3.2 + obs.seed) * 0.045;
            obs.y += (obs.baseY + sway - obs.y) * Math.min(1, dt * 2.4);
            if (obs.triggered) obs.fade = Math.max(0, obs.fade - dt * 2.8);
          }
        }

        if (obs.phase === 'active' && !obs.triggered && this.hitShield <= 0) {
          const hitDistPx = Math.hypot((this.penX - obs.x) * w, (this.penY - obs.y) * h);
          const hitRadius = (obs.kind === 'ketchup' ? 38 : 42) * scale;
          if (hitDistPx <= hitRadius) {
            obs.triggered = true;
            obs.phase = 'done';
            this.hitShield = 1.15;
            this.recoilTimer = 0.42;
            impulseSquash(this.animPenguin, 0.26);

            if (obs.kind === 'ketchup') {
              this.hitKetchup = true;
              this.rabbitReaction = 'shock';
              this.rabbitReactionTimer = 1.4;
              this.spawnSauceSplats(w * this.penX, h * this.penY);
              this.cb.onSound?.('boing');
            } else {
              this.hitBalloon = true;
              this.rabbitReaction = 'speechless';
              this.rabbitReactionTimer = 1.5;
              this.spawnSparkles(w * this.penX, h * this.penY, 16);
              this.cb.onSound?.('pop');
            }
            this.saveFlightProgress(true);
          }
        }

        if (obs.x < -0.18 || obs.y > 0.92 || obs.fade <= 0) {
          this.obstacles.splice(i, 1);
        }
      }

      const distToTalPx = Math.hypot((this.penX - this.talX) * w, (this.penY - this.talY) * h);
      if (distToTalPx < 115 * scale && this.chaseElapsed >= 5.5) {
        this.runnerSurge = Math.min(1, this.runnerSurge + dt * 3.5);
      }
      if (this.penVy > 0.14) {
        this.pigSurge = Math.min(1, this.pigSurge + dt * 4.0);
      }
      if (this.rabbitReaction === 'none' && this.penY < 0.29) {
        this.rabbitReaction = 'look_up';
        this.rabbitReactionTimer = 0.25;
      }

      const targetRabbitX = clamp(0.18 + this.runnerSurge * 0.14, 0.16, 0.42);
      const targetPigX = clamp(0.48 + this.pigSurge * 0.12 + this.runnerSurge * 0.08, 0.42, 0.72);
      this.animRabbit.x += (targetRabbitX - this.animRabbit.x) * Math.min(1, dt * 3.0);
      this.animPig.x += (targetPigX - this.animPig.x) * Math.min(1, dt * 3.6);
      this.animRabbit.stridePhase = (this.animRabbit.stridePhase + dt * (11.5 + this.runnerSurge * 3.5)) % 8;
      this.animPig.stridePhase = (this.animPig.stridePhase + dt * (13.0 + this.pigSurge * 4.5 + this.runnerSurge * 3.0)) % 8;

      if (Math.random() < 0.22) {
        this.spawnDust(w * this.animRabbit.x, groundY, 1);
        this.spawnDust(w * this.animPig.x, groundY, 1);
      }

      stepActorSpring(this.animRabbit, dt, 1, 0);
      stepActorSpring(this.animPenguin, dt, 1, 0);
      stepActorSpring(this.animPig, dt, 1, 0);
      this.stepParticles(dt);
      this.saveFlightProgress(false);

      const captureRadiusPx = (56 + assist * 14) * scale;
      if (this.chaseElapsed >= 6.5 && distToTalPx <= captureRadiusPx) {
        this.beginCaptureEnding();
      }
      return;
    }

    if (this.flightPhase === 'ending' || this.flightPhase === 'settled') {
      this.endingElapsed += dt;
      const e = this.endingElapsed;

      if (this.hitKetchup && !this.talismanKetchupStamped && e >= 0.30) {
        this.talismanKetchupStamped = true;
        this.spawnSauceSplats(w * this.talX, h * this.talY);
      }

      if (!this.hitKetchup && !this.hitBalloon && !this.highFiveFired && e >= 3.05) {
        this.highFiveFired = true;
        impulseSquash(this.animRabbit, 0.24);
        impulseSquash(this.animPenguin, 0.24);
        this.spawnSparkles(w * 0.45, groundY - 64 * scale, 18);
        this.cb.onSound?.('glint');
      }

      if (this.hitKetchup && !this.wipeSfxFired) {
        const wipeStart = this.hitBalloon ? 4.40 : 3.62;
        if (e >= wipeStart) {
          this.wipeSfxFired = true;
          this.cb.onSound?.('sneeze');
        }
      }

      if (this.hitBalloon) {
        const popTimes = [2.32, 2.56, 2.80];
        for (let idx = 0; idx < popTimes.length; idx++) {
          if (this.popStepFired <= idx && e >= popTimes[idx]) {
            this.popStepFired = idx + 1;
            this.cb.onSound?.('pop');
            this.spawnConfetti(w * 0.38, groundY - 82 * scale, idx === 2 ? 28 : 14);
            if (idx === 2) {
              this.endingConfettiStarted = true;
              this.ensureHeadSpecks();
            }
          }
        }
      }

      if (e < 2.25) {
        const decel = Math.max(0, 1 - e / 2.25);
        this.worldScrollPx += 185 * decel * dt;
      }

      const settleDuration = this.getSettleDuration();
      if (this.flightPhase === 'ending' && e >= settleDuration) {
        this.flightPhase = 'settled';
        this.syncFlightUi();
      }

      stepActorSpring(this.animRabbit, dt, 1, 0);
      stepActorSpring(this.animPenguin, dt, 1, 0);
      stepActorSpring(this.animPig, dt, 1, 0);
      this.stepParticles(dt);

      if (e - this.lastEndingSave >= 0.45 && this.rescueOutcome) {
        this.lastEndingSave = e;
        this.cb.onProgressChange({
          laV54WindEnding: {
            outcome: this.rescueOutcome,
            elapsed: e,
            x: this.talX,
            y: this.talY,
            angle: this.talAngle,
            phase: 'ending',
            hitKetchup: this.hitKetchup,
            hitBalloon: this.hitBalloon,
            penX: this.captureSnap?.penX ?? this.penX,
            penY: this.captureSnap?.penY ?? this.penY,
            penVx: this.penVx,
            penVy: this.penVy,
            rabbitX: this.captureSnap?.rabbitX ?? this.animRabbit.x,
            pigX: this.captureSnap?.pigX ?? this.animPig.x,
            cameraOffset: this.worldScrollPx,
            chaseTime: this.chaseElapsed,
          },
        });
      }
    }
  }

  private saveFlightProgress(force: boolean): void {
    if (!force && this.chaseElapsed - this.lastFlightSave < 0.75) return;
    this.lastFlightSave = this.chaseElapsed;
    const tentativeOutcome: LaTalismanOutcome = this.hitKetchup
      ? 'hotdog_sauce'
      : this.hitBalloon
        ? 'balloon_chaos'
        : 'caught_clean';
    const accidents = { ketchup: this.hitKetchup, balloon: this.hitBalloon };
    this.progress.laV54FlightAccidents = accidents;
    this.cb.onProgressChange({
      laV54FlightAccidents: accidents,
      laV54WindEnding: {
        outcome: tentativeOutcome,
        elapsed: 0,
        x: this.talX,
        y: this.talY,
        angle: this.talAngle,
        phase: 'flying',
        hitKetchup: this.hitKetchup,
        hitBalloon: this.hitBalloon,
        penX: this.penX,
        penY: this.penY,
        penVx: this.penVx,
        penVy: this.penVy,
        rabbitX: this.animRabbit.x,
        pigX: this.animPig.x,
        cameraOffset: this.worldScrollPx,
        chaseTime: this.chaseElapsed,
      },
    });
  }

  private ensureHeadSpecks(): void {
    if (this.headSpecks.length > 0) return;
    this.headSpecks = [
      { dx: -10, dy: -4, col: '#ff6f91' },
      { dx: 12, dy: -7, col: '#ffd966' },
      { dx: 2, dy: -11, col: '#5be0b6' },
    ];
  }

  private beginCaptureEnding(): void {
    if (this.rescueResolved) return;
    this.rescueResolved = true;
    this.flightPhase = 'ending';
    this.endingElapsed = 0;
    this.lastEndingSave = 0;
    this.obstacles = [];
    this.activePointerId = null;
    this.keysHeld.clear();

    this.captureSnap = {
      penX: this.penX,
      penY: this.penY,
      penVx: this.penVx,
      penVy: this.penVy,
      talX: this.talX,
      talY: this.talY,
      rabbitX: this.animRabbit.x,
      pigX: this.animPig.x,
      hitKetchup: this.hitKetchup,
      hitBalloon: this.hitBalloon,
      scrollPx: this.worldScrollPx,
    };

    const outcome: LaTalismanOutcome = this.hitKetchup
      ? 'hotdog_sauce'
      : this.hitBalloon
        ? 'balloon_chaos'
        : 'caught_clean';
    this.rescueOutcome = outcome;

    const accidents = { ketchup: this.hitKetchup, balloon: this.hitBalloon };
    this.progress.laLanded = true;
    this.progress.laTalismanOutcome = outcome;
    this.progress.laV54FlightAccidents = accidents;
    this.progress.laV54WindEnding = {
      outcome,
      elapsed: 0,
      x: this.talX,
      y: this.talY,
      angle: this.talAngle,
      phase: 'ending',
      hitKetchup: this.hitKetchup,
      hitBalloon: this.hitBalloon,
      penX: this.penX,
      penY: this.penY,
      penVx: this.penVx,
      penVy: this.penVy,
      rabbitX: this.animRabbit.x,
      pigX: this.animPig.x,
      cameraOffset: this.worldScrollPx,
      chaseTime: this.chaseElapsed,
    };
    this.chronicle.laTalismanOutcome = outcome;
    this.cb.onProgressChange({
      laLanded: true,
      laTalismanOutcome: outcome,
      laV54FlightAccidents: accidents,
      laV54WindEnding: this.progress.laV54WindEnding,
    });

    const { w, h } = this.getStageMetrics();
    this.spawnSparkles(w * this.talX, h * this.talY, 16);
    this.syncFlightUi();

    if (this.hitKetchup && this.hitBalloon) {
      this.cb.onSound?.('boing');
      this.cb.onMoment('洛杉矶海滨空中截符：顶着气球沾满番茄酱迫降');
      this.cb.onSouvenir({
        stopId: 'la',
        item: '热狗酱角亲笔符',
        note: '海滨热狗摊与气球手推车双重事故纪念，谭企鹅表示这是飞行特技。',
      });
    } else if (outcome === 'caught_clean') {
      this.cb.onSound?.('glint');
      this.cb.onMoment('洛杉矶海滨空中截符：企鹅亲手截回并拨给大仙');
    } else if (outcome === 'hotdog_sauce') {
      this.cb.onSound?.('boing');
      this.cb.onMoment('洛杉矶热狗摊：沾满番茄酱把符拨给大仙');
      this.cb.onSouvenir({
        stopId: 'la',
        item: '热狗酱角亲笔符',
        note: '海滨热狗摊隐藏联名纪念，谭企鹅称之为「洛杉矶隐藏景点」。',
      });
    } else {
      this.cb.onSound?.('christmas');
      this.cb.onMoment('洛杉矶气球大乱斗：企鹅顶着气球缓缓飘回木栈道');
    }
  }

  private spawnConfetti(x: number, y: number, count = 24): void {
    const colors = ['#ff6f91', '#ffd966', '#6ec1ff', '#5be0b6', '#ff9b54'];
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI + Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 190;
      this.confetti.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 90,
        color: colors[i % colors.length],
        size: 4 + Math.random() * 5,
        life: 1.5,
      });
    }
  }

  private spawnSparkles(x: number, y: number, count = 12): void {
    const colors = ['#fff5cc', '#ffd86b', '#ffffff', '#ffeb99'];
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 120;
      this.sparkles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 30,
        color: colors[i % colors.length],
        size: 3 + Math.random() * 4,
        life: 0.75,
      });
    }
  }

  private spawnSauceSplats(x: number, y: number): void {
    for (let i = 0; i < 16; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 150;
      this.confetti.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 50,
        color: i % 3 === 0 ? '#ff4d42' : '#d6231a',
        size: 4 + Math.random() * 5,
        life: 0.85,
      });
    }
  }

  private spawnDust(x: number, y: number, count = 3): void {
    for (let i = 0; i < count; i++) {
      this.dustParticles.push({
        x: x - 8 + Math.random() * 16,
        y: y - 4 + Math.random() * 6,
        vx: -45 - Math.random() * 55,
        vy: -14 - Math.random() * 24,
        color: 'rgba(255, 240, 214, 0.72)',
        size: 3 + Math.random() * 4,
        life: 0.52,
      });
    }
  }

  private stepParticles(dt: number): void {
    const updateList = (arr: ConfettiDot[], gravity: number, decay: number): void => {
      for (let i = arr.length - 1; i >= 0; i--) {
        const c = arr[i];
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.vy += gravity * dt;
        c.life -= dt * decay;
        if (c.life <= 0) arr.splice(i, 1);
      }
    };
    updateList(this.confetti, 270, 0.75);
    updateList(this.dustParticles, -15, 1.5);
    updateList(this.sparkles, 40, 1.45);
  }

  private drawScrollingCoast(ctx: CanvasRenderingContext2D, w: number, h: number, groundY: number): void {
    if (this.imgBg.complete && this.imgBg.naturalWidth > 0) {
      const bgW = this.imgBg.naturalWidth;
      const bgH = this.imgBg.naturalHeight;
      const scale = Math.max(h / bgH, (w * 2.15) / bgW);
      const dw = bgW * scale;
      const dh = bgH * scale;
      const dy = (h - dh) * 0.56;
      const panRange = Math.max(0, dw - w);
      const rawFrac = Math.min(1, Math.max(0, this.worldScrollPx / 2550));
      const panoFrac = this.flightPhase === 'ready' ? Math.min(0.22, rawFrac) : rawFrac;
      const offset = panRange * panoFrac;
      ctx.drawImage(this.imgBg, -offset, dy, dw, dh);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#4c94cc');
      g.addColorStop(0.65, '#89c4ea');
      g.addColorStop(1, '#e1b481');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.fillStyle = 'rgba(18, 28, 46, 0.06)';
    ctx.fillRect(0, 0, w, h);

    // Subtle scrolling boardwalk plank seam highlights & edge bollards aligned with painted boardwalk curb
    const plankSpacing = 54;
    const fgScroll = (this.worldScrollPx * 1.18) % plankSpacing;
    ctx.strokeStyle = 'rgba(72, 36, 14, 0.22)';
    ctx.lineWidth = 1.5;
    for (let px = -fgScroll; px < w + plankSpacing; px += plankSpacing) {
      ctx.beginPath();
      ctx.moveTo(px + 8, groundY - 22);
      ctx.lineTo(px - 6, groundY + 4);
      ctx.stroke();
    }
  }

  private drawPenguinShadowOnGround(
    ctx: CanvasRenderingContext2D,
    x: number,
    groundY: number,
    yNorm: number,
    scale: number
  ): void {
    const heightRatio = Math.max(0.1, (0.76 - yNorm) / 0.62);
    const atten = Math.max(0.28, 1 - heightRatio * 0.55);
    ctx.save();
    ctx.globalAlpha = 0.25 * atten;
    ctx.fillStyle = '#2d180c';
    ctx.beginPath();
    ctx.ellipse(x, groundY + 3, 28 * scale * atten, 5.5 * scale * atten, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawAttachedBalloonHat(
    ctx: CanvasRenderingContext2D,
    anchorX: number,
    anchorY: number,
    footRatio: number,
    size: number,
    tilt: number,
    scaleX: number,
    pulseScale = 1,
    pose: 'fly' | 'dangle' | 'stand' = 'fly'
  ): void {
    if (!this.imgBalloonHat.complete || !this.imgBalloonHat.naturalWidth) return;
    ctx.save();
    ctx.translate(anchorX, anchorY);
    ctx.rotate(tilt);
    ctx.scale(scaleX, 1);

    const localCenterY = (0.5 - footRatio) * size;
    let hx = 0.01 * size;
    let hy = localCenterY - 0.30 * size;
    if (pose === 'fly') {
      hx = 0.14 * size;
      hy = localCenterY - 0.14 * size;
    } else if (pose === 'dangle') {
      hx = 0.0;
      hy = localCenterY - 0.24 * size;
    }
    const bw = size * 0.48 * pulseScale;
    const bh = (bw * this.imgBalloonHat.naturalHeight) / this.imgBalloonHat.naturalWidth;
    const sway = Math.sin(this.globalClock * 4.5) * 0.09;

    ctx.translate(hx, hy);
    ctx.rotate(sway);
    ctx.drawImage(this.imgBalloonHat, -bw * 0.5, -bh * 0.85, bw, bh);
    ctx.restore();
  }

  private drawAttachedKetchupSplat(
    ctx: CanvasRenderingContext2D,
    anchorX: number,
    anchorY: number,
    footRatio: number,
    size: number,
    tilt: number,
    scaleX: number,
    alpha: number,
    pose: 'fly' | 'slide' | 'stand'
  ): void {
    if (alpha <= 0.01) return;
    if (!this.imgKetchupSplat.complete || !this.imgKetchupSplat.naturalWidth) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(anchorX, anchorY);
    ctx.rotate(tilt);
    ctx.scale(scaleX, 1);

    const localCenterY = (0.5 - footRatio) * size;
    let sx = 0.04 * size;
    let sy = localCenterY + 0.04 * size;
    let sw = 0.34 * size;
    if (pose === 'slide') {
      sx = 0.08 * size;
      sy = localCenterY + 0.22 * size;
      sw = 0.32 * size;
    } else if (pose === 'stand') {
      sx = 0.02 * size;
      sy = localCenterY + 0.06 * size;
      sw = 0.34 * size;
    }
    const sh = (sw * this.imgKetchupSplat.naturalHeight) / this.imgKetchupSplat.naturalWidth;
    ctx.drawImage(this.imgKetchupSplat, sx - sw * 0.5, sy - sh * 0.5, sw, sh);
    ctx.restore();
  }

  private drawHeadConfettiSpecks(ctx: CanvasRenderingContext2D, headX: number, headY: number, scale: number): void {
    if (!this.endingConfettiStarted) return;
    this.ensureHeadSpecks();
    for (const sp of this.headSpecks) {
      ctx.fillStyle = sp.col;
      ctx.beginPath();
      ctx.arc(headX + sp.dx * scale, headY + sp.dy * scale, 3.2 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawTalismanSprite(
    ctx: CanvasRenderingContext2D,
    tx: number,
    ty: number,
    tw: number,
    th: number,
    tRot: number,
    scale: number,
    showKetchupStamp: boolean,
    showConfetti = false
  ): void {
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(tRot);
    ctx.shadowColor = 'rgba(255, 214, 110, 0.78)';
    ctx.shadowBlur = 12;

    if (this.hasCustomTalisman && this.imgTalisman.complete && this.imgTalisman.naturalWidth > 0) {
      ctx.drawImage(this.imgTalisman, -tw * 0.5, -th * 0.5, tw, th);
    } else {
      ctx.fillStyle = '#f8d264';
      ctx.strokeStyle = '#9c5414';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-tw * 0.5, -th * 0.5, tw, th, 4);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#b42d25';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -th * 0.30);
      ctx.lineTo(0, th * 0.28);
      ctx.moveTo(-tw * 0.22, -th * 0.12);
      ctx.lineTo(tw * 0.22, -th * 0.12);
      ctx.moveTo(-tw * 0.18, th * 0.08);
      ctx.lineTo(tw * 0.18, th * 0.08);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;

    if (showKetchupStamp) {
      ctx.fillStyle = 'rgba(218, 34, 28, 0.92)';
      ctx.beginPath();
      ctx.ellipse(tw * 0.22, th * 0.25, 6.5 * scale, 5.0 * scale, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(tw * 0.34, th * 0.12, 2.3 * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    if (showConfetti) {
      ctx.fillStyle = '#ff6f91';
      ctx.fillRect(-tw * 0.25, -th * 0.34, 4.5 * scale, 3.2 * scale);
      ctx.fillStyle = '#5be0b6';
      ctx.fillRect(tw * 0.12, th * 0.16, 4.2 * scale, 3.0 * scale);
    }

    ctx.restore();
  }

  private drawObstacles(ctx: CanvasRenderingContext2D, w: number, h: number, groundY: number, scale: number): void {
    for (const obs of this.obstacles) {
      if (obs.kind === 'ketchup') {
        const bx = w * obs.sourceX;
        const by = groundY - 2 * scale;
        ctx.save();
        ctx.globalAlpha = obs.phase === 'done' ? obs.fade : 1;

        // Sleek low curved wooden boardwalk platter resting cleanly on planks (zero boxy crate)
        ctx.fillStyle = 'rgba(42, 20, 10, 0.28)';
        ctx.beginPath();
        ctx.ellipse(bx, by + 2 * scale, 29 * scale, 6 * scale, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#8b4d2b';
        ctx.beginPath();
        ctx.ellipse(bx, by - 4 * scale, 26 * scale, 6.5 * scale, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#dda063';
        ctx.beginPath();
        ctx.ellipse(bx, by - 7 * scale, 25 * scale, 5.5 * scale, 0, 0, Math.PI * 2);
        ctx.fill();
        if (this.imgHotdog.complete && this.imgHotdog.naturalWidth) {
          const hw = 36 * scale;
          const hh = (hw * this.imgHotdog.naturalHeight) / this.imgHotdog.naturalWidth;
          ctx.drawImage(this.imgHotdog, bx - 4 * scale, by - 8 * scale - hh * 0.62, hw, hh);
        }

        if (this.imgKetchupBottle.complete && this.imgKetchupBottle.naturalWidth) {
          const bw = 44 * scale;
          const bh = (bw * this.imgKetchupBottle.naturalHeight) / this.imgKetchupBottle.naturalWidth;
          const squeezeSquash =
            obs.phase === 'telegraph' ? 1 - 0.14 * Math.max(0, Math.sin(obs.age * 8)) : 0.9;
          ctx.save();
          ctx.translate(bx - 12 * scale, by - 19 * scale);
          ctx.rotate(-0.62);
          ctx.scale(squeezeSquash, 2 - squeezeSquash);
          ctx.drawImage(this.imgKetchupBottle, -bw * 0.5, -bh * 0.5, bw, bh);
          ctx.restore();
        }

        if (obs.phase === 'active' || (obs.phase === 'done' && obs.fade > 0.05)) {
          const jx = w * obs.x;
          const jy = h * obs.y;
          if (this.imgKetchupJet.complete && this.imgKetchupJet.naturalWidth) {
            const jw = 64 * scale;
            const jh = (jw * this.imgKetchupJet.naturalHeight) / this.imgKetchupJet.naturalWidth;
            const ang = Math.atan2(obs.vy * h, obs.vx * w) + Math.PI;
            ctx.save();
            ctx.translate(jx, jy);
            ctx.rotate(ang);
            ctx.drawImage(this.imgKetchupJet, -jw * 0.5, -jh * 0.5, jw, jh);
            ctx.restore();
          }
        }
        ctx.restore();
      } else {
        const cx = w * obs.sourceX;
        const cy = groundY - 2 * scale;
        // Slender rounded boardwalk hitching post (replaces boxy tan square)
        ctx.save();
        ctx.fillStyle = 'rgba(42, 20, 10, 0.24)';
        ctx.beginPath();
        ctx.ellipse(cx, cy + 2 * scale, 12 * scale, 4 * scale, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#754629';
        ctx.beginPath();
        ctx.roundRect(cx - 5 * scale, cy - 30 * scale, 10 * scale, 31 * scale, 4 * scale);
        ctx.fill();
        ctx.fillStyle = '#e8b468';
        ctx.beginPath();
        ctx.arc(cx, cy - 31 * scale, 5.5 * scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        if (!obs.triggered || obs.fade > 0.05) {
          const bx = w * obs.x;
          const by = h * obs.y;
          if (obs.phase === 'telegraph') {
            ctx.save();
            ctx.strokeStyle = 'rgba(245, 72, 66, 0.72)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(cx, cy - 32 * scale);
            ctx.quadraticCurveTo((cx + bx) * 0.5 - 8 * scale, (cy + by) * 0.5, bx, by + 18 * scale);
            ctx.stroke();
            ctx.restore();
          }
          if (this.imgBalloons.complete && this.imgBalloons.naturalWidth) {
            const bw = 64 * scale;
            const bh = (bw * this.imgBalloons.naturalHeight) / this.imgBalloons.naturalWidth;
            ctx.save();
            ctx.globalAlpha = obs.fade;
            ctx.translate(bx, by);
            ctx.rotate(Math.sin(obs.age * 3.0 + obs.seed) * 0.12);
            ctx.drawImage(this.imgBalloons, -bw * 0.5, -bh * 0.5, bw, bh);
            ctx.restore();
          }
        }
      }
    }
  }

  private drawWindFrame(_dt: number): void {
    const ctx = this.wCtx;
    if (!ctx) return;
    const { w, h, scale, groundY } = this.getStageMetrics();

    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.clearRect(0, 0, w, h);

    this.drawScrollingCoast(ctx, w, h, groundY);

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 249, 232, 0.56)';
    ctx.lineCap = 'round';
    for (const p of this.windTrails) {
      ctx.globalAlpha = Math.max(0, Math.min(0.62, p.life));
      ctx.lineWidth = 2.1 * scale;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + 28 * scale, p.y - 2 * scale);
      ctx.stroke();
    }
    ctx.restore();

    for (const d of this.dustParticles) {
      ctx.fillStyle = d.color;
      ctx.globalAlpha = Math.max(0, Math.min(0.7, d.life));
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.size * scale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    const rSize = 150 * scale;
    const pSize = 114 * scale;
    const pigSize = 100 * scale;
    const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

    if (this.flightPhase === 'takeoff') {
      const t = this.takeoffElapsed;
      const u = clamp(t / 2.15, 0, 1);

      if (t < 0.72) {
        const useCatchReach = t < 0.34;
        drawSmoothSprite(
          ctx,
          useCatchReach ? this.actionFrames.rabbit_catch : this.actionFrames.rabbit_landing,
          useCatchReach ? (t < 0.16 ? 0 : 1) : 7,
          w * this.animRabbit.x,
          groundY,
          rSize,
          0.97,
          { breathPhase: this.animRabbit.breathPhase }
        );
      } else {
        drawSmoothSprite(
          ctx,
          this.actionFrames.rabbit_walk,
          this.animRabbit.stridePhase,
          w * this.animRabbit.x,
          groundY,
          rSize,
          0.97,
          { breathPhase: this.animRabbit.breathPhase }
        );
      }

      drawSmoothSprite(
        ctx,
        this.actionFrames.pig_run,
        this.animPig.stridePhase,
        w * this.animPig.x,
        groundY,
        pigSize,
        0.90,
        { breathPhase: this.animPig.breathPhase }
      );

      const takeFrameFloat = clamp(u * 7.6, 0, 7);
      const isAirFrame = takeFrameFloat >= 4.0;
      if (isAirFrame) {
        this.drawPenguinShadowOnGround(ctx, w * this.penX, groundY, this.penY, scale);
      }
      const pDrawY = isAirFrame ? h * this.penY : groundY;
      const pFoot = isAirFrame ? 0.51 : 0.943;
      drawSmoothSprite(
        ctx,
        this.actionFrames.penguin_takeoff,
        takeFrameFloat,
        w * this.penX,
        pDrawY,
        pSize,
        pFoot,
        {
          squash: this.animPenguin.squash,
          tilt: isAirFrame ? -0.14 : 0,
          drawShadow: !isAirFrame,
          loop: false,
        },
        this.actionFrames.penguin_fly
      );

      this.drawTalismanSprite(ctx, w * this.talX, h * this.talY, 32 * scale, 48 * scale, this.talAngle, scale, false);
    } else if (this.flightPhase === 'ready' || this.flightPhase === 'flying') {
      this.drawObstacles(ctx, w, h, groundY, scale);

      let rFrames = this.actionFrames.rabbit_walk;
      let rFrameIdx = this.animRabbit.stridePhase;
      let rTilt = 0;
      if (this.rabbitReaction === 'shock') {
        rFrames = this.actionFrames.rabbit_act;
        rFrameIdx = 3;
        rTilt = -0.08;
      } else if (this.rabbitReaction === 'speechless') {
        rFrames = this.actionFrames.rabbit_act;
        rFrameIdx = 4;
      } else if (this.rabbitReaction === 'look_up') {
        rFrames = this.actionFrames.rabbit_catch;
        rFrameIdx = 0;
        rTilt = -0.12;
      }
      drawSmoothSprite(
        ctx,
        rFrames,
        rFrameIdx,
        w * this.animRabbit.x,
        groundY,
        rSize,
        0.97,
        {
          breathPhase: this.animRabbit.breathPhase,
          tilt: rTilt,
          stepBounceAmp: 2.2 * scale,
          stridePhase: this.animRabbit.stridePhase,
        },
        this.actionFrames.rabbit_walk
      );

      drawSmoothSprite(
        ctx,
        this.actionFrames.pig_run,
        this.animPig.stridePhase,
        w * this.animPig.x,
        groundY,
        pigSize,
        0.90,
        {
          breathPhase: this.animPig.breathPhase,
          stepBounceAmp: 2.5 * scale,
          stridePhase: this.animPig.stridePhase,
        }
      );

      const px = w * this.penX;
      const py = h * this.penY;
      this.drawPenguinShadowOnGround(ctx, px, groundY, this.penY, scale);

      const recoilActive = this.recoilTimer > 0;
      const pitchTilt = clamp(
        this.penVy * 0.85 + (recoilActive ? Math.sin(this.recoilTimer * 28) * 0.26 : 0),
        -0.30,
        0.34
      );
      const penFrames = recoilActive ? this.actionFrames.penguin_catch_dive : this.actionFrames.penguin_fly;
      const penFrameIdx = recoilActive ? 2 : this.flyFlapPhase;

      drawSmoothSprite(
        ctx,
        penFrames,
        penFrameIdx,
        px,
        py,
        pSize,
        0.51,
        {
          tilt: pitchTilt,
          squash: this.animPenguin.squash,
          drawShadow: false,
          loop: !recoilActive,
        },
        this.actionFrames.penguin_fly
      );

      if (this.hitKetchup) {
        this.drawAttachedKetchupSplat(ctx, px, py, 0.51, pSize, pitchTilt, 1, 1.0, 'fly');
      }
      if (this.hitBalloon) {
        this.drawAttachedBalloonHat(ctx, px, py, 0.51, pSize, pitchTilt, 1, 1.0);
      }

      this.drawTalismanSprite(ctx, w * this.talX, h * this.talY, 32 * scale, 48 * scale, this.talAngle, scale, false);
    } else {
      const e = this.endingElapsed;
      const snap = this.captureSnap ?? {
        penX: 0.48,
        penY: 0.40,
        penVx: 0,
        penVy: 0,
        talX: 0.60,
        talY: 0.38,
        rabbitX: 0.30,
        pigX: 0.62,
        hitKetchup: this.hitKetchup,
        hitBalloon: this.hitBalloon,
        scrollPx: this.worldScrollPx,
      };
      const hasK = this.hitKetchup;
      const hasB = this.hitBalloon;

      const catchSpotX = 0.58;
      const catchPawY = groundY - 62 * scale;
      const talVisibleInFlight = e < 1.72;
      let tx = w * snap.talX;
      let ty = h * snap.talY;
      let tRot = this.talAngle;
      if (e < 0.30) {
        const p = e / 0.30;
        tx = w * (snap.talX + (snap.penX + 0.05 - snap.talX) * p * 0.45);
        ty = h * (snap.talY + (snap.penY - snap.talY) * p * 0.35);
      } else if (e < 1.68) {
        const u = (e - 0.30) / 1.38;
        const ease = 1 - Math.pow(1 - u, 1.45);
        const startX = w * (snap.talX + (snap.penX + 0.05 - snap.talX) * 0.45);
        const startY = h * (snap.talY + (snap.penY - snap.talY) * 0.35);
        tx = startX + (w * catchSpotX - startX) * ease;
        ty = startY + (catchPawY - startY) * ease - Math.sin(u * Math.PI) * 52 * scale;
        tRot = -0.3 + u * 3.1;
      }

      let rX = snap.rabbitX;
      let rJump = 0;
      let rScaleX: 1 | -1 = 1;
      let rFrames = this.actionFrames.rabbit_walk;
      let rFrame = (e * 11) % 8;
      if (e < 1.15) {
        const u = e / 1.15;
        rX = snap.rabbitX + (catchSpotX - 0.06 - snap.rabbitX) * u;
        rFrames = this.actionFrames.rabbit_walk;
        rFrame = (e * 12.5) % 8;
      } else if (e < 2.02) {
        const u = (e - 1.15) / 0.87;
        rX = catchSpotX - 0.06 + 0.06 * u;
        rJump = Math.sin(clamp(u * 1.1, 0, 1) * Math.PI) * 48 * scale;
        rFrames = this.actionFrames.rabbit_catch;
        rFrame = clamp(u * 5.6, 0, 5);
      } else {
        rScaleX = -1;
        if (!hasK && !hasB) {
          const stepU = clamp((e - 2.25) / 0.70, 0, 1);
          rX = catchSpotX - 0.04 * stepU;
          if (e >= 2.85 && e <= 3.55) {
            const hf = clamp((e - 2.90) / 0.50, 0, 1);
            rJump = Math.sin(hf * Math.PI) * 20 * scale;
            rFrames = this.actionFrames.rabbit_catch;
            rFrame = 6 + clamp((e - 2.90) * 2.5, 0, 1);
          } else {
            rFrames = this.actionFrames.rabbit_catch;
            rFrame = 7;
          }
        } else if (hasK && !hasB) {
          const stepU = clamp((e - 2.25) / 0.60, 0, 1);
          rX = catchSpotX + 0.16 * stepU;
          rFrames = this.actionFrames.rabbit_act;
          rFrame = e < 3.6 ? 0 : 4;
        } else if (!hasK && hasB) {
          const stepU = clamp((e - 2.25) / 0.60, 0, 1);
          rX = catchSpotX - 0.04 * stepU;
          rFrames = this.actionFrames.rabbit_act;
          rFrame = e < 2.8 ? 0 : 6;
        } else {
          const stepU = clamp((e - 2.25) / 0.60, 0, 1);
          rX = catchSpotX + 0.17 * stepU;
          rFrames = this.actionFrames.rabbit_act;
          rFrame = e < 2.8 ? 0 : 6;
        }
      }

      let pigX = snap.pigX;
      let pigScaleX: 1 | -1 = 1;
      let pigFrames = this.actionFrames.pig_run;
      let pigFrame = (e * 13) % 8;
      if (e < 1.85) {
        const u = clamp(e / 1.85, 0, 1);
        pigX = snap.pigX + (0.79 - snap.pigX) * (1 - Math.pow(1 - u, 2));
        pigFrames = this.actionFrames.pig_run;
        pigFrame = u < 0.85 ? (e * 14) % 8 : 0;
      } else if (!hasK && !hasB) {
        pigX = 0.79;
        pigScaleX = -1;
        pigFrames = this.actionFrames.pig_confetti;
        pigFrame = Math.min(7, Math.max(0, (e - 2.6) * 3.8));
      } else if (hasK && !hasB) {
        pigScaleX = -1;
        const approach = clamp((e - 2.55) / 0.50, 0, 1);
        pigX = 0.79 - 0.32 * approach;
        pigFrames = approach < 1 ? this.actionFrames.pig_run : this.actionFrames.pig_sniff;
        pigFrame = approach < 1 ? (e * 13) % 8 : ((e - 3.05) * 5.2) % 8;
      } else if (!hasK && hasB) {
        pigScaleX = -1;
        pigX = 0.79 - 0.03 * clamp((e - 2.90) / 0.45, 0, 1);
        pigFrames = e < 2.90 ? this.actionFrames.pig_run : this.actionFrames.pig_ribbon;
        pigFrame = e < 2.90 ? 0 : Math.min(7, (e - 2.90) * 4.4);
      } else {
        pigScaleX = -1;
        if (e < 3.55) {
          pigX = 0.79 - 0.16 * clamp((e - 2.90) / 0.45, 0, 1);
          pigFrames = e < 2.90 ? this.actionFrames.pig_run : this.actionFrames.pig_ribbon;
          pigFrame = e < 2.90 ? 0 : Math.min(7, (e - 2.90) * 5.0);
        } else {
          const sniffU = clamp((e - 3.55) / 0.35, 0, 1);
          pigX = 0.63 - 0.16 * sniffU;
          pigFrames = sniffU < 1 ? this.actionFrames.pig_run : this.actionFrames.pig_sniff;
          pigFrame = sniffU < 1 ? (e * 12) % 8 : ((e - 3.9) * 5.2) % 8;
        }
      }

      let pX = w * snap.penX;
      let pY = h * snap.penY;
      let pFoot = 0.51;
      let pTilt = 0;
      let pJump = 0;
      let pFrames = this.actionFrames.penguin_catch_dive;
      let pFrame = 0;
      let pPose: 'fly' | 'slide' | 'stand' = 'fly';
      let drawAirShadow = false;
      const slideStartX = clamp(snap.penX, 0.16, 0.30);
      const restPenX = hasK ? 0.24 : 0.28;

      if (e < 0.65) {
        pX = w * snap.penX;
        pY = h * snap.penY;
        pFoot = 0.51;
        pFrames = this.actionFrames.penguin_catch_dive;
        pFrame = e < 0.28 ? 0 : 1;
        pTilt = e < 0.28 ? -0.10 : 0.12;
        pPose = 'fly';
        drawAirShadow = true;
      } else if (!hasB) {
        if (e < 1.25) {
          const u = (e - 0.65) / 0.60;
          const ease = u * u;
          pX = w * (snap.penX + (slideStartX - snap.penX) * u);
          const startCenterY = h * snap.penY;
          const targetTouchY = groundY - 0.24 * pSize;
          pY = startCenterY + (targetTouchY - startCenterY) * ease;
          pFoot = 0.51;
          pFrames = this.actionFrames.penguin_catch_dive;
          pFrame = 3 + clamp(u * 2.8, 0, 2.5);
          pTilt = 0.32 * Math.sin(u * Math.PI * 0.75);
          pPose = 'fly';
          drawAirShadow = true;
        } else if (e < 2.25) {
          const u = (e - 1.25) / 1.0;
          const easeSlide = 1 - Math.pow(1 - u, 2.2);
          pX = w * (slideStartX + (restPenX - slideStartX) * easeSlide);
          pY = groundY;
          pFoot = 0.95;
          pFrames = this.actionFrames.penguin_slide_v2;
          pFrame = Math.min(7, u * 7.8);
          pPose = 'slide';
          if (Math.random() < 0.35 && u < 0.7) this.spawnDust(pX - 18 * scale, groundY, 1);
        } else if (!hasK) {
          pX = w * restPenX;
          pY = groundY;
          pFoot = 0.95;
          pPose = 'stand';
          if (e < 2.85) {
            pFrames = this.actionFrames.penguin_act;
            pFrame = clamp((e - 2.25) * 4.0, 0, 2);
          } else if (e < 3.55) {
            const hf = clamp((e - 2.90) / 0.50, 0, 1);
            pJump = Math.sin(hf * Math.PI) * 20 * scale;
            pFrames = this.actionFrames.penguin_act;
            pFrame = 6 + clamp((e - 2.90) * 2.5, 0, 1);
          } else {
            pFrames = this.actionFrames.penguin_act;
            pFrame = 1;
          }
        } else {
          pX = w * restPenX;
          pY = groundY;
          pFoot = 0.95;
          pPose = 'stand';
          if (e < 3.60) {
            pFrames = this.actionFrames.penguin_act;
            pFrame = clamp((e - 2.25) * 2.2, 0, 2);
          } else {
            pFrames = this.actionFrames.penguin_wipe;
            pFrame = Math.min(7, (e - 3.60) * 5.2);
          }
        }
      } else {
        if (e < 2.20) {
          const u = (e - 0.65) / 1.55;
          const ease = 1 - Math.pow(1 - u, 1.8);
          pX = w * (snap.penX + (restPenX - snap.penX) * ease) + Math.sin(e * 4.0) * 9 * scale * (1 - u * 0.5);
          const startCenterY = h * snap.penY;
          const endCenterY = groundY - 0.44 * pSize;
          pY = startCenterY + (endCenterY - startCenterY) * ease;
          pFoot = 0.51;
          pTilt = Math.sin(e * 3.8) * 0.08;
          pFrames = this.actionFrames.penguin_catch_dive;
          pFrame = 6 + Math.floor((e * 4) % 2);
          pPose = 'fly';
          drawAirShadow = true;
        } else if (!hasK) {
          pX = w * restPenX;
          pY = groundY;
          pFoot = 0.95;
          pPose = 'stand';
          pFrames = this.actionFrames.penguin_act;
          if (e < 3.15) {
            pFrame = 3 + clamp((e - 2.20) * 2.0, 0, 1);
          } else {
            pFrame = Math.max(0, 4 - (e - 3.15) * 4.5);
          }
        } else {
          pX = w * restPenX;
          pY = groundY;
          pFoot = 0.95;
          pPose = 'stand';
          if (e < 4.35) {
            pFrames = this.actionFrames.penguin_act;
            pFrame = e < 3.2 ? 3.5 : 4.2;
          } else {
            pFrames = this.actionFrames.penguin_wipe;
            pFrame = Math.min(7, (e - 4.35) * 4.8);
          }
        }
      }

      drawSmoothSprite(
        ctx,
        rFrames,
        rFrame,
        w * rX,
        groundY,
        rSize,
        0.97,
        {
          breathPhase: this.animRabbit.breathPhase,
          squash: this.animRabbit.squash,
          jumpY: rJump,
          scaleX: rScaleX,
          loop: false,
        },
        this.actionFrames.rabbit_walk
      );

      if (!talVisibleInFlight) {
        const heldX = w * rX + rScaleX * 26 * scale;
        const heldY = groundY - 62 * scale - rJump;
        this.drawTalismanSprite(
          ctx,
          heldX,
          heldY,
          25 * scale,
          38 * scale,
          0.1,
          scale,
          this.talismanKetchupStamped || hasK,
          this.endingConfettiStarted
        );
      }

      drawSmoothSprite(
        ctx,
        pigFrames,
        pigFrame,
        w * pigX,
        groundY,
        pigSize,
        0.90,
        {
          breathPhase: this.animPig.breathPhase,
          scaleX: pigScaleX,
          loop: false,
        },
        this.actionFrames.pig_run
      );

      if (drawAirShadow) {
        this.drawPenguinShadowOnGround(ctx, pX, groundY, pY / h, scale);
      }
      drawSmoothSprite(
        ctx,
        pFrames,
        pFrame,
        pX,
        pY,
        pSize,
        pFoot,
        {
          breathPhase: this.animPenguin.breathPhase,
          squash: this.animPenguin.squash,
          jumpY: pJump,
          tilt: pTilt,
          drawShadow: !drawAirShadow,
          loop: false,
        },
        this.actionFrames.penguin_walk
      );

      if (hasK) {
        const wipeStart = hasB ? 4.35 : 3.60;
        const wipeFade = e >= wipeStart ? clamp(1 - (e - wipeStart) / 0.95, 0.14, 1) : 1.0;
        this.drawAttachedKetchupSplat(ctx, pX, pY, pFoot, pSize, pTilt, 1, wipeFade, pPose);
      }

      if (hasB && e < 2.82) {
        const popPulse = e >= 2.20 ? 1 + Math.abs(Math.sin((e - 2.20) * 26)) * 0.14 : 1;
        this.drawAttachedBalloonHat(
          ctx,
          pX,
          pY,
          pFoot,
          pSize,
          pTilt,
          1,
          popPulse,
          pPose === 'stand' ? 'stand' : 'dangle'
        );
      }

      if (this.endingConfettiStarted) {
        this.drawHeadConfettiSpecks(ctx, pX, groundY - 0.85 * pSize, scale);
        this.drawHeadConfettiSpecks(ctx, w * rX, groundY - 0.90 * rSize, scale);
        this.drawHeadConfettiSpecks(ctx, w * pigX, groundY - 0.78 * pigSize, scale);
      }

      if (talVisibleInFlight) {
        this.drawTalismanSprite(
          ctx,
          tx,
          ty,
          29 * scale,
          44 * scale,
          tRot,
          scale,
          this.talismanKetchupStamped,
          false
        );
      }
    }

    for (const c of this.confetti) {
      ctx.fillStyle = c.color;
      ctx.globalAlpha = Math.max(0, Math.min(1, c.life));
      ctx.fillRect(c.x, c.y, c.size, c.size * 0.72);
    }
    for (const s of this.sparkles) {
      ctx.fillStyle = s.color;
      ctx.globalAlpha = Math.max(0, Math.min(1, s.life * 1.4));
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  private renderLondonCameo(): void {
    this.stageHost.innerHTML = '';
    this.london = new V54London(this.stageHost, this.progress, {
      onProgressChange: (patch) => this.cb.onProgressChange(patch),
      onSound: (sfx) => this.cb.onSound?.(sfx),
      onComplete: () => this.cb.onComplete(),
    });
  }

  public destroy(): void {
    this.destroyed = true;
    this.windLoader.abort();
    this.coastWorld?.destroy();
    this.coastWorld = null;
    this.ferris?.destroy();
    this.ferris = null;
    this.london?.destroy();
    this.london = null;
    window.removeEventListener('resize', this.resizeWind);
    window.removeEventListener('keydown', this.handleWindowKeyDown);
    window.removeEventListener('keyup', this.handleWindowKeyUp);
    document.removeEventListener('visibilitychange', this.resetWindClock);
    cancelAnimationFrame(this.rafId);
    this.root.remove();
  }
}
