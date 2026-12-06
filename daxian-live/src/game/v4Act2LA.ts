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
type ChaseLane = 'high' | 'mid' | 'low';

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

interface PassingProp {
  id: number;
  lane: ChaseLane;
  kind: 'balloons' | 'tailwind' | 'sauce' | 'hotdog';
  x: number;
  y: number;
  speed: number;
  hit: boolean;
  seed: number;
}

const WIND_FRAME_FOLDERS = [
  'rabbit_walk',
  'penguin_walk',
  'pig_run',
  'rabbit_act',
  'penguin_act',
  'penguin_wipe',
  'rabbit_catch',
  'penguin_slide_v2',
  'pig_sniff',
  'pig_confetti',
  'pig_ribbon',
] as const;

/**
 * V5.4 Act 2: 洛杉矶海滨
 * Hosts:
 *  - Continuous 2.5D Boardwalk (`V54CoastWorld`)
 *  - Interactive 14s+4.2s Wind Chase Minigame (passing lane toys, tailwind rings, lunge-whiff comedy, 3 choreographed endings)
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

  // Wind rescue physics state
  private wCanvas: HTMLCanvasElement | null = null;
  private wCtx: CanvasRenderingContext2D | null = null;
  private wWidth = 390;
  private wHeight = 520;
  private dpr = 2;

  private imgBg = new Image();
  private actionFrames: Record<string, HTMLImageElement[]> = {};
  private windAssetsLoaded = false;
  private imgTalisman = new Image();
  private imgSauce = new Image();
  private imgHotdog = new Image();
  private imgBalloons = new Image();
  private imgTissue = new Image();
  private hasCustomTalisman = false;

  private talX = 0.66;
  private talY = 0.48;
  private talVx = 0.08;
  private talVy = -0.04;
  private talAngle = 0;
  private talAngVel = 1.6;
  private talSpinAge = 0;
  private rescueElapsed = 0;
  private hasPlayerSwiped = false;
  private rescueResolved = false;
  private rescueOutcome: LaTalismanOutcome | null = null;
  private rescueDecision: LaTalismanOutcome | null = null;
  private rescueHeightSamples: number[] = [];
  private lastLaneBadge: ChaseLane | '' = '';

  // Alive runner animations & passing boardwalk toys
  private animRabbit: ActorAnimState = createActorState(0.22, 0.84, 1, 0);
  private animPenguin: ActorAnimState = createActorState(0.43, 0.84, 1, 1.3);
  private animPig: ActorAnimState = createActorState(0.62, 0.84, 1, 2.5);
  private runnerSurge = 0;
  private pigSurge = 0;
  private lungeTimer = 0;
  private lungeCooldown = 1.8;
  private nextPropId = 1;
  private propSpawnTimer = 0.7;
  private passingProps: PassingProp[] = [];
  private dustParticles: ConfettiDot[] = [];
  private sparkles: ConfettiDot[] = [];
  private headSpecks: Array<{ dx: number; dy: number; col: string }> = [];

  private endingActive = false;
  private endingElapsed = 0;
  private lastEndingSave = -1;
  private popStepFired = 0;
  private highFiveFired = false;
  private endingConfettiStarted = false;
  private windTrails: WindTrailPoint[] = [];
  private confetti: ConfettiDot[] = [];
  private swiping = false;
  private lastSwipeX = 0;
  private lastSwipeY = 0;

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

    if (progress.laV54WindEnding && !progress.laFerrisDone) {
      const saved = progress.laV54WindEnding;
      this.phase = 'wind_rescue';
      this.rescueOutcome = saved.outcome;
      this.rescueDecision = saved.outcome;
      this.rescueResolved = true;
      this.endingActive = true;
      this.endingElapsed = saved.elapsed;
      this.rescueElapsed = 14;
      this.talX = saved.x;
      this.talY = saved.y;
      this.talAngle = saved.angle;
      if (saved.elapsed > 1.5) this.popStepFired = 3;
    } else if (progress.laLondonCameoDone) {
      this.phase = 'london_cameo';
    } else if (progress.laV54WheelReached && !progress.laFerrisDone) {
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
      this.phase = progress.laFerrisDone ? 'london_cameo' : progress.laV54RecallComplete ? 'explore' : 'ferris';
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
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    container.appendChild(this.root);

    this.root.innerHTML = `<div class="v4-act2-shell" id="act2StageHost"></div>`;
    this.stageHost = this.root.querySelector('#act2StageHost')!;
    window.addEventListener('resize', this.resizeWind);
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
    this.imgSauce.src = './assets/v54/prop_sauce.webp';
    this.imgHotdog.src = './assets/v54/prop_hotdog.webp';
    this.imgBalloons.src = './assets/v54/prop_balloons.webp';
    this.imgTissue.src = './assets/v54/prop_tissue.webp';
    const latestUrl = this.chronicle.drawnTalismans[this.chronicle.drawnTalismans.length - 1]?.dataUrl;
    if (latestUrl) {
      this.hasCustomTalisman = true;
      this.imgTalisman.src = latestUrl;
    }
  }

  private loadWindAssets(): void {
    if (this.windAssetsLoaded) return;
    this.windAssetsLoaded = true;
    this.actionFrames = loadV54Frames(WIND_FRAME_FOLDERS);
  }

  private renderCurrentPhase(): void {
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
  // INTERACTIVE WIND-CHASE MINIGAME (14s active + 4.2s choreographed finale)
  // =========================================================================

  private renderWindRescue(): void {
    this.loadWindAssets();
    const outcome = this.endingActive ? null : this.rescueOutcome;
    const outcomeCopy: Record<
      LaTalismanOutcome,
      { badge: string; trace: string; title: string; daxian: string; penguin: string }
    > = {
      caught_clean: {
        badge: '稳稳接住',
        trace: '金色海风折痕',
        title: '谭企鹅挡风助攻，灵符完好落回手里',
        daxian: '可以啊，关键时刻真靠得住。',
        penguin: '那是，金牌导游兼职接符专员。',
      },
      hotdog_sauce: {
        badge: '热狗摊限定款',
        trace: '番茄酱渍',
        title: '灵符一头扎进酱碟，角上盖了个番茄酱印',
        daxian: '……这下成辣味开光符了。',
        penguin: '行，这叫洛杉矶热狗联名限定符，也算隐藏景点了。',
      },
      balloon_chaos: {
        badge: '气球大乱斗',
        trace: '彩色碎屑',
        title: '灵符撞爆一串彩球，三只顶了满头彩屑',
        daxian: '好歹把符抢回来了，还白捡一截红绳。',
        penguin: '气氛组直接拉满，不亏。',
      },
    };

    const noteHtml =
      this.endingActive || !outcome
        ? ''
        : `
        <div class="v4-outcome-card">
          <div class="v4-outcome-head">
            <div class="v4-outcome-badge">${outcomeCopy[outcome].badge}</div>
            <div class="v4-outcome-trace">符纸新痕迹：${outcomeCopy[outcome].trace}</div>
          </div>
          <div class="v4-outcome-title">${outcomeCopy[outcome].title}</div>
          <div class="v4-outcome-sub"><b>大仙：</b>${outcomeCopy[outcome].daxian}</div>
          <div class="v4-outcome-sub"><b>谭企鹅：</b>${outcomeCopy[outcome].penguin}</div>
          <button type="button" class="btn-gold v4-main-cta" id="act2ToSunsetBtn">继续逛去摩天轮</button>
        </div>
      `;

    this.lastLaneBadge = '';
    const danmakuCls = this.rescueResolved && !this.endingActive ? 'v4-mini-danmaku v4-mini-danmaku-done' : 'v4-mini-danmaku';
    this.stageHost.innerHTML = `
      <div class="v4-scene-top-pill v4-wind-top-bar">
        <div class="v4-wind-top-row">
          <span class="v4-act-badge">洛杉矶海滨 · 海风救符</span>
          <div class="v4-wind-lanes" aria-hidden="true">
            <span class="v4-wind-lane-pill" data-lane="high">高空·气球</span>
            <span class="v4-wind-lane-pill" data-lane="mid">中空·接符</span>
            <span class="v4-wind-lane-pill" data-lane="low">低空·酱碟</span>
          </div>
        </div>
        <div class="v4-wind-progress"><div class="v4-wind-progress-fill" id="v4WindProgressFill"></div></div>
      </div>
      <div class="v4-wind-stage-wrap">
        <canvas class="v4-wind-canvas" id="act2WindCanvas" tabindex="0" aria-label="划动屏幕改变风向；键盘可使用方向键"></canvas>
      </div>
      <div class="v4-scene-bottom-dock">
        <div class="${danmakuCls}" id="act2Danmaku">
          <div><b>两点还不睡：</b>大仙刚逛一半，符被加州海风吹走了哈哈</div>
          <div><b>爱吃香菜的雪人：</b>小红猪怎么跑得比企鹅还快！</div>
        </div>
        ${noteHtml}
      </div>
    `;

    this.wCanvas = this.stageHost.querySelector('#act2WindCanvas');
    if (this.wCanvas) {
      const ctx = this.wCanvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        this.wCtx = ctx;
        this.sizeWindCanvas();
        if (!this.rescueResolved) this.bindWindCanvasEvents(this.wCanvas);
        this.lastTime = performance.now();
        this.updateWindTopHud();
        this.loopWindPhysics();
      }
    }

    this.stageHost.querySelector('#act2ToSunsetBtn')?.addEventListener('click', () => {
      this.progress.laV54WorldX = Math.max(3220, this.progress.laV54WorldX || 0);
      this.cb.onProgressChange({ laV54WorldX: this.progress.laV54WorldX });
      this.phase = 'explore';
      this.renderCurrentPhase();
    });
  }

  private sizeWindCanvas(): void {
    if (!this.wCanvas) return;
    const rect = this.wCanvas.getBoundingClientRect();
    this.wWidth = Math.max(300, Math.round(rect.width || 390));
    this.wHeight = Math.max(260, Math.round(rect.height || 440));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.wCanvas.width = Math.round(this.wWidth * this.dpr);
    this.wCanvas.height = Math.round(this.wHeight * this.dpr);
  }

  private resizeWind = (): void => {
    if (this.phase !== 'wind_rescue' || !this.wCanvas) return;
    this.sizeWindCanvas();
    this.drawWindFrame(0);
  };

  private resetWindClock = (): void => {
    this.lastTime = performance.now();
  };

  private bindWindCanvasEvents(canvas: HTMLCanvasElement): void {
    const getRel = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - r.left) / Math.max(1, r.width),
        y: (e.clientY - r.top) / Math.max(1, r.height),
      };
    };

    canvas.addEventListener('pointerdown', (e) => {
      if (this.rescueResolved) return;
      this.swiping = true;
      this.hasPlayerSwiped = true;
      const p = getRel(e);
      this.lastSwipeX = p.x;
      this.lastSwipeY = p.y;
      canvas.setPointerCapture(e.pointerId);
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!this.swiping || this.rescueResolved) return;
      const p = getRel(e);
      const dx = p.x - this.lastSwipeX;
      const dy = p.y - this.lastSwipeY;
      this.lastSwipeX = p.x;
      this.lastSwipeY = p.y;

      const dist = Math.hypot(dx, dy);
      if (dist > 0.002) {
        this.hasPlayerSwiped = true;
        this.windTrails.push({ x: p.x, y: p.y, vx: dx * 2.5, vy: dy * 2.5, life: 1 });
        if (this.windTrails.length > 52) this.windTrails.shift();

        const dToTal = Math.hypot(p.x - this.talX, p.y - this.talY);
        const coupling = dToTal < 0.36 ? 1.65 : 0.85;
        this.talVx = Math.max(-0.92, Math.min(0.92, this.talVx + dx * 4.2 * coupling));
        this.talVy = Math.max(-0.98, Math.min(0.98, this.talVy + dy * 4.8 * coupling));
        this.talAngVel += (dx - dy) * 3.8;
      }
    });

    const endSwipe = () => {
      this.swiping = false;
    };
    canvas.addEventListener('pointerup', endSwipe);
    canvas.addEventListener('pointercancel', endSwipe);
    canvas.addEventListener('keydown', (event) => {
      if (this.rescueResolved) return;
      const delta: Record<string, [number, number]> = {
        ArrowUp: [0, -0.34],
        ArrowDown: [0, 0.34],
        ArrowLeft: [-0.26, 0],
        ArrowRight: [0.26, 0],
      };
      const impulse = delta[event.key];
      if (!impulse) return;
      event.preventDefault();
      this.hasPlayerSwiped = true;
      this.talVx = Math.max(-0.92, Math.min(0.92, this.talVx + impulse[0]));
      this.talVy = Math.max(-0.98, Math.min(0.98, this.talVy + impulse[1]));
    });
  }

  private updateWindTopHud(): void {
    const fill = this.stageHost.querySelector('#v4WindProgressFill') as HTMLElement | null;
    if (fill) {
      const pct = this.rescueResolved && !this.endingActive
        ? 100
        : Math.min(100, (this.rescueElapsed / 18.2) * 100);
      fill.style.width = `${pct.toFixed(1)}%`;
    }
    const lane: ChaseLane = this.rescueOutcome
      ? this.rescueOutcome === 'balloon_chaos'
        ? 'high'
        : this.rescueOutcome === 'hotdog_sauce'
          ? 'low'
          : 'mid'
      : this.talY < 0.36
        ? 'high'
        : this.talY > 0.64
          ? 'low'
          : 'mid';
    if (lane !== this.lastLaneBadge) {
      this.lastLaneBadge = lane;
      this.stageHost.querySelectorAll<HTMLElement>('.v4-wind-lane-pill').forEach((el) => {
        el.classList.toggle('active', el.dataset.lane === lane);
      });
    }
  }

  private loopWindPhysics = (now = performance.now()): void => {
    if (this.destroyed || this.phase !== 'wind_rescue') return;
    if (document.hidden) {
      this.lastTime = now;
      this.rafId = requestAnimationFrame(this.loopWindPhysics);
      return;
    }
    const elapsedDt = Math.min(0.25, Math.max(0, (now - this.lastTime) / 1000));
    const dt = Math.min(0.045, elapsedDt);
    this.lastTime = now;

    if (!this.rescueResolved) {
      this.rescueElapsed += elapsedDt;
      this.stepWindPhysics(dt);
    } else {
      this.stepParticles(dt);
      if (this.endingActive) {
        this.endingElapsed += elapsedDt;
        this.rescueElapsed = Math.min(18.2, 14 + this.endingElapsed);

        if (this.rescueOutcome === 'balloon_chaos') {
          if (this.endingElapsed >= 0.45 && this.popStepFired < 1) {
            this.popStepFired = 1;
            this.cb.onSound?.('pop');
            this.spawnConfetti(this.wWidth * 0.66, this.wHeight * 0.25, 16);
          }
          if (this.endingElapsed >= 0.85 && this.popStepFired < 2) {
            this.popStepFired = 2;
            this.cb.onSound?.('pop');
            this.spawnConfetti(this.wWidth * 0.72, this.wHeight * 0.21, 18);
          }
          if (this.endingElapsed >= 1.25 && this.popStepFired < 3) {
            this.popStepFired = 3;
            this.endingConfettiStarted = true;
            this.cb.onSound?.('pop');
            this.spawnConfetti(this.wWidth * 0.76, this.wHeight * 0.27, 26);
            this.headSpecks = Array.from({ length: 12 }, (_, k) => ({
              dx: (Math.random() - 0.5) * 32,
              dy: (Math.random() - 0.5) * 10,
              col: ['#ff5c6c', '#ffd166', '#6ce5e8', '#ffffff'][k % 4],
            }));
          }
          if (this.endingElapsed >= 2.2 && !this.highFiveFired) {
            this.highFiveFired = true;
            impulseSquash(this.animRabbit, -0.14);
          }
        } else if (this.rescueOutcome === 'caught_clean') {
          if (this.endingElapsed >= 2.75 && !this.highFiveFired) {
            this.highFiveFired = true;
            this.cb.onSound?.('glint');
            impulseSquash(this.animRabbit, 0.16);
            impulseSquash(this.animPenguin, 0.16);
            this.spawnSparkles(this.wWidth * 0.42, this.wHeight * 0.62, 16);
          }
        } else if (this.rescueOutcome === 'hotdog_sauce') {
          if (this.endingElapsed >= 1.15 && !this.highFiveFired) {
            this.highFiveFired = true;
            this.cb.onSound?.('boing');
            this.spawnSauceSplats(this.wWidth * 0.61, this.wHeight * 0.78);
            impulseSquash(this.animPig, 0.15);
          }
        }

        const second = Math.floor(this.endingElapsed);
        if (second !== this.lastEndingSave && this.rescueOutcome) {
          this.lastEndingSave = second;
          this.cb.onProgressChange({
            laV54WindEnding: {
              outcome: this.rescueOutcome,
              elapsed: this.endingElapsed,
              x: this.talX,
              y: this.talY,
              angle: this.talAngle,
            },
          });
        }
        if (this.endingElapsed >= 4.2) {
          this.endingActive = false;
          this.progress.laV54WindEnding = undefined;
          this.cb.onProgressChange({ laV54WindEnding: undefined });
          this.talX = 0.28;
          this.talY = 0.72;
          this.talAngle = 0;
          this.renderWindRescue();
          return;
        }
      }
    }

    // Continuous 60 FPS runner springs & strides during active chase & finale
    const chaseSpeed = this.rescueResolved ? (this.endingActive && this.endingElapsed < 2.2 ? 220 : 0) : 290 + this.runnerSurge * 480;
    this.animRabbit.stridePhase = (this.animRabbit.stridePhase + (chaseSpeed * dt) / 180 * 8) % 8;
    this.animPenguin.stridePhase = (this.animPenguin.stridePhase + (chaseSpeed * dt) / 160 * 8) % 8;
    this.animPig.stridePhase = (this.animPig.stridePhase + ((chaseSpeed + this.pigSurge * 420) * dt) / 145 * 8) % 8;
    stepActorSpring(this.animRabbit, dt, 1, chaseSpeed * 0.12);
    stepActorSpring(this.animPenguin, dt, 1, chaseSpeed * 0.12);
    stepActorSpring(this.animPig, dt, 1, chaseSpeed * 0.15);

    this.updateWindTopHud();
    this.drawWindFrame(dt);
    this.rafId = requestAnimationFrame(this.loopWindPhysics);
  };

  private stepWindPhysics(dt: number): void {
    this.talSpinAge += dt;
    this.runnerSurge = Math.max(0, this.runnerSurge - dt * 0.65);
    this.pigSurge = Math.max(0, this.pigSurge - dt * 0.65);
    this.lungeCooldown = Math.max(0, this.lungeCooldown - dt);
    if (this.lungeTimer > 0) this.lungeTimer = Math.max(0, this.lungeTimer - dt);

    // Gentle ocean breeze + horizontal attraction keeping talisman cleanly in front of runners (never pasted on faces!)
    const targetLeadX = 0.68 + Math.sin(this.talSpinAge * 1.4) * 0.08;
    this.talVx += ((targetLeadX - this.talX) * 0.45 + Math.sin(this.talSpinAge * 2.1) * 0.07) * dt;
    this.talVy += Math.cos(this.talSpinAge * 2.3) * 0.08 * dt;
    this.talVx *= Math.pow(0.84, dt * 6);
    this.talVy *= Math.pow(0.84, dt * 6);

    this.talX += this.talVx * dt;
    this.talY += this.talVy * dt;
    this.talAngle += this.talAngVel * dt;
    this.talAngVel *= Math.pow(0.86, dt * 6);

    if (this.talX < 0.45) {
      this.talX = 0.45;
      this.talVx = Math.abs(this.talVx) * 0.72 + 0.08;
    } else if (this.talX > 0.90) {
      this.talX = 0.90;
      this.talVx = -Math.abs(this.talVx) * 0.72;
    }
    if (this.talY < 0.16) {
      this.talY = 0.16;
      this.talVy = 0;
    } else if (this.talY > 0.80) {
      this.talY = 0.80;
      this.talVy = 0;
    }

    // Comic near-catch lunge & whiff beat when talisman dips close within reach
    if (this.rescueElapsed < 12.2 && this.lungeCooldown <= 0 && this.talX < 0.58 && this.talY > 0.34 && this.talY < 0.67) {
      this.lungeTimer = 0.95;
      this.lungeCooldown = 3.8;
      this.talVx += 0.36;
      this.talVy -= 0.14;
      impulseSquash(this.animRabbit, 0.16);
      impulseSquash(this.animPenguin, -0.14);
      this.spawnDust(this.wWidth * 0.25, this.wHeight * 0.83);
    }

    // Passing interactive boardwalk lane props (0s..12.6s)
    this.propSpawnTimer -= dt;
    if (this.rescueElapsed < 12.2 && this.propSpawnTimer <= 0) {
      this.propSpawnTimer = 2.05;
      const laneIdx = this.nextPropId % 3;
      const lane: ChaseLane = laneIdx === 0 ? 'mid' : laneIdx === 1 ? 'high' : 'low';
      const kind: PassingProp['kind'] =
        lane === 'high' ? 'balloons' : lane === 'mid' ? 'tailwind' : this.nextPropId % 2 === 0 ? 'sauce' : 'hotdog';
      const y = lane === 'high' ? 0.24 : lane === 'mid' ? 0.49 : 0.73;
      this.passingProps.push({
        id: this.nextPropId++,
        lane,
        kind,
        x: 1.08,
        y,
        speed: 0.24,
        hit: false,
        seed: Math.random() * 6.28,
      });
    }

    for (let i = this.passingProps.length - 1; i >= 0; i--) {
      const p = this.passingProps[i];
      p.x -= p.speed * dt;
      if (!p.hit && Math.hypot(p.x - this.talX, p.y - this.talY) < 0.088) {
        p.hit = true;
        if (p.kind === 'balloons') {
          this.cb.onSound?.('pop');
          this.spawnConfetti(this.wWidth * p.x, this.wHeight * p.y, 14);
          impulseSquash(this.animPig, 0.16);
        } else if (p.kind === 'tailwind') {
          this.cb.onSound?.('glint');
          this.runnerSurge = Math.min(1, this.runnerSurge + 0.6);
          this.spawnSparkles(this.wWidth * p.x, this.wHeight * p.y, 12);
        } else {
          this.cb.onSound?.('boing');
          this.pigSurge = Math.min(1, this.pigSurge + 0.7);
          this.spawnSauceSplats(this.wWidth * p.x, this.wHeight * p.y);
        }
      }
      if (p.x < -0.15) this.passingProps.splice(i, 1);
    }

    // Frequent playful boardwalk dust behind runners
    if (Math.random() < dt * 10) {
      this.spawnDust(this.wWidth * (0.20 + Math.random() * 0.42), this.wHeight * 0.84, 1);
    }

    // Fade trails & active particles
    for (let i = this.windTrails.length - 1; i >= 0; i--) {
      this.windTrails[i].life -= dt * 1.85;
      if (this.windTrails[i].life <= 0) this.windTrails.splice(i, 1);
    }
    this.stepParticles(dt);

    // Sample final trajectory window (12.5s..14s) for deterministic outcome branching
    if (this.rescueElapsed >= 12.5 && this.rescueElapsed < 14) {
      this.rescueHeightSamples.push(this.talY);
    }
    if (this.rescueElapsed >= 14 && !this.rescueDecision) {
      const samples = this.rescueHeightSamples;
      const avgY = samples.length ? samples.reduce((a, b) => a + b, 0) / samples.length : this.talY;
      this.rescueDecision = avgY < 0.36 ? 'balloon_chaos' : avgY > 0.64 ? 'hotdog_sauce' : 'caught_clean';
      this.resolveWindRescue(this.rescueDecision);
    }
  }

  private resolveWindRescue(outcome: LaTalismanOutcome): void {
    if (this.rescueResolved) return;
    this.rescueResolved = true;
    this.rescueOutcome = outcome;
    this.endingActive = true;
    this.endingElapsed = 0;
    this.windTrails = [];

    this.progress.laLanded = true;
    this.progress.laTalismanOutcome = outcome;
    this.progress.laV54WindEnding = {
      outcome,
      elapsed: 0,
      x: this.talX,
      y: this.talY,
      angle: this.talAngle,
    };
    this.chronicle.laTalismanOutcome = outcome;
    this.cb.onProgressChange({
      laLanded: true,
      laTalismanOutcome: outcome,
      laV54WindEnding: this.progress.laV54WindEnding,
    });

    if (outcome === 'caught_clean') {
      this.cb.onSound?.('glint');
      this.cb.onMoment('洛杉矶海滨乘风稳稳接回亲笔符');
    } else if (outcome === 'hotdog_sauce') {
      this.cb.onSound?.('boing');
      this.cb.onMoment('洛杉矶热狗摊：亲笔符角上沾了番茄酱');
      this.cb.onSouvenir({
        stopId: 'la',
        item: '热狗酱角亲笔符',
        note: '海滨热狗摊隐藏联名纪念，谭企鹅称之为「洛杉矶隐藏景点」。',
      });
    } else {
      this.cb.onSound?.('christmas');
      this.cb.onMoment('洛杉矶气球大乱斗：小红猪追着气球跑偏');
    }
  }

  private spawnConfetti(x: number, y: number, count = 24): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 75 + Math.random() * 145;
      this.confetti.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        color: ['#ff5c6c', '#ffd166', '#6ce5e8', '#ffffff'][i % 4],
        size: 4 + Math.random() * 4,
        life: 1.5,
      });
    }
  }

  private spawnSparkles(x: number, y: number, count = 12): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 90;
      this.sparkles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 18,
        color: i % 2 === 0 ? '#ffe68a' : '#ffffff',
        size: 3 + Math.random() * 3.5,
        life: 0.75,
      });
    }
  }

  private spawnSauceSplats(x: number, y: number): void {
    for (let i = 0; i < 12; i++) {
      const ang = -Math.PI * 0.9 + Math.random() * Math.PI * 0.8;
      const spd = 55 + Math.random() * 110;
      this.confetti.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        color: i % 3 === 0 ? '#facc15' : '#d62828',
        size: 4 + Math.random() * 4,
        life: 0.9,
      });
    }
  }

  private spawnDust(x: number, y: number, count = 3): void {
    for (let i = 0; i < count; i++) {
      this.dustParticles.push({
        x,
        y,
        vx: -40 - Math.random() * 55,
        vy: -14 - Math.random() * 18,
        color: 'rgba(255, 240, 212, 0.72)',
        size: 4 + Math.random() * 4,
        life: 0.55,
      });
    }
  }

  private stepParticles(dt: number): void {
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i];
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy += 200 * dt;
      c.life -= dt;
      if (c.life <= 0) this.confetti.splice(i, 1);
    }
    for (let i = this.sparkles.length - 1; i >= 0; i--) {
      const s = this.sparkles[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      if (s.life <= 0) this.sparkles.splice(i, 1);
    }
    for (let i = this.dustParticles.length - 1; i >= 0; i--) {
      const d = this.dustParticles[i];
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.life -= dt;
      if (d.life <= 0) this.dustParticles.splice(i, 1);
    }
  }

  private drawWindFrame(_dt: number): void {
    const ctx = this.wCtx;
    if (!ctx) return;
    const w = this.wWidth;
    const h = this.wHeight;
    const scale = Math.min(w / 390, h / 590, 1.65);

    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.clearRect(0, 0, w, h);

    // 1. Scrolling Boardwalk Camera
    if (this.imgBg.complete && this.imgBg.naturalWidth > 0) {
      const s = Math.max(w / this.imgBg.naturalWidth, h / this.imgBg.naturalHeight);
      const dw = this.imgBg.naturalWidth * s;
      const dh = this.imgBg.naturalHeight * s;
      const travel = Math.min(1, this.rescueElapsed / 18.2);
      const offset = Math.max(0, dw - w) * (0.24 + 0.58 * travel);
      ctx.drawImage(this.imgBg, -offset, (h - dh) * 0.5, dw, dh);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#3a6898');
      g.addColorStop(1, '#d79e6b');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.fillStyle = 'rgba(10, 14, 24, 0.14)';
    ctx.fillRect(0, 0, w, h);

    // 2. Subtle Altitude Lane Guides + Passing Boardwalk Toys during active chase
    if (!this.rescueResolved) {
      // Soft mid-band golden breeze zone tint
      ctx.save();
      ctx.fillStyle = 'rgba(255, 224, 150, 0.06)';
      ctx.fillRect(0, h * 0.36, w, h * 0.28);
      ctx.restore();

      for (const p of this.passingProps) {
        const px = w * p.x;
        const py = h * p.y + Math.sin(this.talSpinAge * 3 + p.seed) * 6 * scale;
        if (p.kind === 'balloons' && !p.hit && this.imgBalloons.complete && this.imgBalloons.naturalWidth) {
          const bw = 44 * scale;
          const bh = (bw * this.imgBalloons.naturalHeight) / this.imgBalloons.naturalWidth;
          ctx.drawImage(this.imgBalloons, px - bw * 0.5, py - bh * 0.5, bw, bh);
        } else if (p.kind === 'tailwind' && !p.hit) {
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 232, 160, 0.72)';
          ctx.lineWidth = 2.5 * scale;
          ctx.beginPath();
          ctx.ellipse(px, py, 16 * scale, 24 * scale, 0.15, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(255, 250, 224, 0.45)';
          ctx.lineWidth = 1.5 * scale;
          ctx.beginPath();
          ctx.ellipse(px, py, 10 * scale, 16 * scale, 0.15, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        } else if (p.kind === 'sauce' && this.imgSauce.complete && this.imgSauce.naturalWidth) {
          const sw = 48 * scale;
          const sh = (sw * this.imgSauce.naturalHeight) / this.imgSauce.naturalWidth;
          ctx.drawImage(this.imgSauce, px - sw * 0.5, py - sh * 0.5, sw, sh);
        } else if (p.kind === 'hotdog' && this.imgHotdog.complete && this.imgHotdog.naturalWidth) {
          const hw = 46 * scale;
          const hh = (hw * this.imgHotdog.naturalHeight) / this.imgHotdog.naturalWidth;
          ctx.drawImage(this.imgHotdog, px - hw * 0.5, py - hh * 0.5, hw, hh);
        }
      }
    }

    // 3. First 3.5s Canvas Gesture Hint Arc (fades cleanly once player swipes or t > 3.5s)
    const hintAlpha = this.rescueResolved || this.hasPlayerSwiped ? 0 : Math.max(0, 1 - Math.max(0, this.rescueElapsed - 2.6) / 0.9);
    if (hintAlpha > 0.02) {
      ctx.save();
      ctx.globalAlpha = hintAlpha;
      const sweep = (this.talSpinAge * 1.1) % 1;
      const ax0 = w * 0.36;
      const ay0 = h * 0.55;
      const ax1 = w * 0.72;
      const ay1 = h * 0.32;
      ctx.strokeStyle = 'rgba(255, 232, 165, 0.72)';
      ctx.lineWidth = 3 * scale;
      ctx.setLineDash([7 * scale, 6 * scale]);
      ctx.beginPath();
      ctx.moveTo(ax0, ay0);
      ctx.quadraticCurveTo(w * 0.54, h * 0.36, ax1, ay1);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving fingertip orb along arc
      const mt = sweep * sweep * (3 - 2 * sweep);
      const bx = (1 - mt) * (1 - mt) * ax0 + 2 * (1 - mt) * mt * (w * 0.54) + mt * mt * ax1;
      const by = (1 - mt) * (1 - mt) * ay0 + 2 * (1 - mt) * mt * (h * 0.36) + mt * mt * ay1;
      ctx.fillStyle = 'rgba(255, 244, 210, 0.92)';
      ctx.beginPath();
      ctx.arc(bx, by, 7 * scale, 0, Math.PI * 2);
      ctx.fill();

      // Readable pill caption inside canvas (below top bar in landscape!)
      const tipText = '划动屏幕引导海风，把黄符带回大仙手里。';
      const tipY = w > h * 1.2 ? Math.max(82, h * 0.27) : h * 0.14;
      ctx.font = `600 ${Math.round(12.5 * scale)}px "PingFang SC", sans-serif`;
      const tw = ctx.measureText(tipText).width + 26;
      ctx.fillStyle = 'rgba(18, 12, 14, 0.72)';
      ctx.beginPath();
      ctx.roundRect(w * 0.5 - tw * 0.5, tipY - 16, tw, 32, 999);
      ctx.fill();
      ctx.fillStyle = '#fff3da';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tipText, w * 0.5, tipY);
      ctx.restore();
    }

    // 4. Runners & 4.2s Choreographed Endings using SmoothActorDrawer
    const groundY = h * 0.84;
    const endFrame = Math.min(7, this.endingElapsed * 1.9);

    if (this.endingActive && this.rescueOutcome) {
      const elapsed = this.endingElapsed;
      if (this.rescueOutcome === 'caught_clean') {
        const slideP = Math.min(1, elapsed / 1.45);
        const rabbitLeapP = Math.max(0, Math.min(1, (elapsed - 1.4) / 1.3));
        const converge = Math.max(0, Math.min(1, (elapsed - 2.6) / 0.6));
        const rJump =
          rabbitLeapP > 0 && rabbitLeapP < 1
            ? Math.sin(rabbitLeapP * Math.PI) * 48 * scale
            : this.highFiveFired
              ? Math.max(0, Math.sin(Math.min(1, (elapsed - 2.75) / 0.55) * Math.PI)) * 22 * scale
              : 0;
        const pJump = this.highFiveFired
          ? Math.max(0, Math.sin(Math.min(1, (elapsed - 2.75) / 0.55) * Math.PI)) * 22 * scale
          : 0;

        const rX = w * (0.22 + 0.15 * rabbitLeapP + 0.01 * converge);
        const pX = w * (0.56 - 0.13 * slideP + 0.04 * converge);

        drawSmoothSprite(
          ctx,
          this.actionFrames.penguin_slide_v2,
          elapsed < 2.2 ? Math.min(7, elapsed * 3.4) : 7,
          pX,
          groundY,
          116 * scale,
          0.95,
          {
            breathPhase: this.animPenguin.breathPhase,
            squash: this.animPenguin.squash,
            jumpY: pJump,
          },
          this.actionFrames.penguin_walk
        );
        drawSmoothSprite(
          ctx,
          this.actionFrames.rabbit_catch,
          elapsed < 1.35 ? this.animRabbit.stridePhase : Math.min(7, (elapsed - 1.35) * 3.0),
          rX,
          groundY,
          154 * scale,
          0.97,
          {
            breathPhase: this.animRabbit.breathPhase,
            squash: this.animRabbit.squash,
            jumpY: rJump,
          },
          this.actionFrames.rabbit_walk
        );
        drawSmoothSprite(
          ctx,
          this.actionFrames.pig_run,
          this.animPig.stridePhase,
          w * 0.68,
          groundY,
          102 * scale,
          0.84,
          { breathPhase: this.animPig.breathPhase }
        );
      } else if (this.rescueOutcome === 'hotdog_sauce') {
        const dishX = w * 0.62;
        if (this.imgSauce.complete && this.imgSauce.naturalWidth) {
          ctx.drawImage(this.imgSauce, dishX - 44 * scale, groundY - 26 * scale, 88 * scale, 48 * scale);
        }
        drawSmoothSprite(
          ctx,
          this.actionFrames.penguin_wipe,
          elapsed < 2.1 ? 0 : Math.min(7, (elapsed - 2.1) * 3.4),
          w * (elapsed < 2.0 ? 0.36 : 0.43),
          groundY,
          116 * scale,
          0.95,
          { breathPhase: this.animPenguin.breathPhase },
          this.actionFrames.penguin_walk
        );
        drawSmoothSprite(
          ctx,
          this.actionFrames.rabbit_act,
          elapsed < 1.5 ? 0 : 1,
          w * 0.20,
          groundY,
          154 * scale,
          0.97,
          { breathPhase: this.animRabbit.breathPhase }
        );
        drawSmoothSprite(
          ctx,
          this.actionFrames.pig_sniff,
          endFrame,
          w * 0.72,
          groundY,
          102 * scale,
          0.84,
          { breathPhase: this.animPig.breathPhase, squash: this.animPig.squash },
          this.actionFrames.pig_run
        );
      } else {
        if (elapsed < 1.28 && this.imgBalloons.complete && this.imgBalloons.naturalWidth) {
          const popShake = elapsed > 0.4 ? Math.sin(elapsed * 42) * 3 : 0;
          ctx.drawImage(
            this.imgBalloons,
            w * 0.66 + popShake,
            h * 0.12,
            92 * scale,
            150 * scale
          );
        }
        const shakeOffset = elapsed >= 2.2 && elapsed < 3.0 ? Math.sin((elapsed - 2.2) * 36) * 4 * scale : 0;
        drawSmoothSprite(
          ctx,
          this.actionFrames.rabbit_act,
          elapsed < 1.4 ? 4 : elapsed < 2.2 ? 5 : 6,
          w * 0.22 + shakeOffset,
          groundY,
          154 * scale,
          0.97,
          { breathPhase: this.animRabbit.breathPhase, squash: this.animRabbit.squash }
        );
        drawSmoothSprite(
          ctx,
          this.actionFrames.penguin_act,
          elapsed < 1.4 ? 1 : elapsed < 2.2 ? 6 : 3,
          w * 0.43,
          groundY,
          116 * scale,
          0.95,
          { scaleX: elapsed > 1.4 && elapsed < 2.4 ? -1 : 1, breathPhase: this.animPenguin.breathPhase }
        );
        drawSmoothSprite(
          ctx,
          elapsed < 2.1 ? this.actionFrames.pig_confetti : this.actionFrames.pig_ribbon,
          endFrame,
          w * 0.66,
          groundY,
          102 * scale,
          0.84,
          { breathPhase: this.animPig.breathPhase },
          this.actionFrames.pig_run
        );

        // Settle cute confetti flecks onto heads after 1.3s until Daxian shakes them off
        if (this.headSpecks.length > 0 && elapsed >= 1.3 && elapsed < 2.6) {
          this.headSpecks.forEach((sp, idx) => {
            const targetX = idx < 4 ? w * 0.22 + sp.dx : idx < 8 ? w * 0.43 + sp.dx * 0.8 : w * 0.66 + sp.dx * 0.8;
            const targetY = idx < 4 ? groundY - 122 * scale + sp.dy : idx < 8 ? groundY - 96 * scale + sp.dy : groundY - 68 * scale + sp.dy;
            ctx.fillStyle = sp.col;
            ctx.fillRect(targetX + shakeOffset, targetY, 4 * scale, 4 * scale);
          });
        }
        if (elapsed >= 2.1) {
          ctx.save();
          ctx.strokeStyle = '#d92a31';
          ctx.lineWidth = 2.6 * scale;
          ctx.beginPath();
          ctx.moveTo(w * 0.69, groundY - 34 * scale);
          ctx.bezierCurveTo(
            w * 0.75 + Math.sin(elapsed * 8) * 10,
            groundY - 46 * scale,
            w * 0.77,
            groundY - 6 * scale,
            w * 0.71,
            groundY + 5 * scale
          );
          ctx.stroke();
          ctx.restore();
        }
      }
    } else {
      const surgePx = this.runnerSurge * 0.06 * w;
      const pigBoostPx = this.pigSurge * 0.07 * w;
      const lungePx = this.lungeTimer > 0 ? Math.sin((this.lungeTimer / 0.95) * Math.PI) * 0.085 * w : 0;
      const lungeJump = this.lungeTimer > 0 ? Math.sin((this.lungeTimer / 0.95) * Math.PI) * 32 * scale : 0;
      const brakeBob = this.lungeTimer > 0.25 && this.lungeTimer < 0.75 ? -0.025 : 0;

      const rSet = this.lungeTimer > 0 ? this.actionFrames.rabbit_catch : this.actionFrames.rabbit_walk;
      const rIdx = this.lungeTimer > 0 ? (1 - this.lungeTimer / 0.95) * 6 : this.animRabbit.stridePhase;

      drawSmoothSprite(
        ctx,
        rSet,
        rIdx,
        w * 0.21 + surgePx + lungePx,
        groundY,
        154 * scale,
        0.97,
        {
          lean: this.animRabbit.lean + (this.lungeTimer > 0 ? 0.09 : 0),
          breathPhase: this.animRabbit.breathPhase,
          squash: this.animRabbit.squash,
          jumpY: lungeJump,
          stepBounceAmp: this.lungeTimer > 0 ? 0 : 4.5 * scale,
          stridePhase: this.animRabbit.stridePhase,
        },
        this.actionFrames.rabbit_walk
      );
      drawSmoothSprite(
        ctx,
        this.actionFrames.penguin_walk,
        this.animPenguin.stridePhase,
        w * 0.41 + surgePx + (this.lungeTimer > 0 ? -12 * scale : 0),
        groundY,
        116 * scale,
        0.95,
        {
          lean: this.animPenguin.lean + brakeBob,
          breathPhase: this.animPenguin.breathPhase,
          squash: this.animPenguin.squash,
          stepBounceAmp: this.rescueResolved ? 0 : 4.5 * scale,
          stridePhase: this.animPenguin.stridePhase,
        },
        this.actionFrames.penguin_act
      );
      drawSmoothSprite(
        ctx,
        this.actionFrames.pig_run,
        this.animPig.stridePhase,
        w * 0.57 + surgePx + pigBoostPx,
        groundY,
        102 * scale,
        0.84,
        {
          lean: this.animPig.lean,
          breathPhase: this.animPig.breathPhase,
          squash: this.animPig.squash,
          stepBounceAmp: this.rescueResolved ? 0 : 5.5 * scale,
          stridePhase: this.animPig.stridePhase,
        },
        this.actionFrames.pig_sniff
      );
    }

    // 5. Dust & Wind Ribbons
    for (const d of this.dustParticles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, d.life * 1.1);
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (this.windTrails.length > 1) {
      for (let i = 1; i < this.windTrails.length; i++) {
        const a = this.windTrails[i - 1];
        const b = this.windTrails[i];
        ctx.strokeStyle = `rgba(255, 224, 152, ${Math.max(0, b.life * 0.85)})`;
        ctx.lineWidth = (5.5 * b.life + 1.5) * scale;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x * w, a.y * h);
        ctx.lineTo(b.x * w, b.y * h);
        ctx.stroke();
      }
    }

    // 6. Airborne / Finale Talisman (NEVER occludes Daxian's face!)
    let tx = w * this.talX;
    let ty = h * this.talY;
    let tw = 34 * scale;
    let th = 52 * scale;
    let tRot = this.talAngle;

    if (this.endingActive && this.rescueOutcome) {
      const e = this.endingElapsed;
      if (this.rescueOutcome === 'caught_clean') {
        const bounceP = Math.min(1, e / 1.4);
        const catchP = Math.max(0, Math.min(1, (e - 1.4) / 1.25));
        if (e < 1.4) {
          tx += (w * 0.56 - tx) * bounceP;
          ty += (groundY - 45 * scale - ty) * bounceP;
        } else if (e < 2.65) {
          const arcY = Math.sin(catchP * Math.PI) * 90 * scale;
          tx = w * (0.56 - 0.17 * catchP);
          ty = groundY - 52 * scale - arcY;
        } else {
          tx = w * 0.37;
          ty = groundY - 76 * scale;
          tRot = 0.14;
        }
        tw = 28 * scale;
        th = 42 * scale;
      } else if (this.rescueOutcome === 'hotdog_sauce') {
        const dropP = Math.min(1, e / 1.25);
        const holdP = Math.max(0, Math.min(1, (e - 2.1) / 0.6));
        tx = w * (this.talX + (0.61 - this.talX) * dropP - holdP * 0.10);
        ty = h * (this.talY + (0.80 - this.talY) * dropP - holdP * 0.14);
        tw = 28 * scale;
        th = 44 * scale;
        tRot = e < 2.1 ? this.talAngle : -0.1;
      } else {
        const popP = Math.min(1, e / 1.1);
        const settleP = Math.max(0, Math.min(1, (e - 1.6) / 1.4));
        tx = w * (this.talX + (0.71 - this.talX) * popP - settleP * 0.44);
        ty = h * (this.talY + (0.24 - this.talY) * popP + settleP * 0.44);
        tw = 28 * scale;
        th = 44 * scale;
        tRot = e < 2.2 ? this.talAngle : 0.1;
      }
    } else if (this.rescueResolved) {
      // Settled quietly beside Daxian's paw (never over her mouth/eyes!)
      tx = w * 0.28;
      ty = h * 0.72;
      tw = 26 * scale;
      th = 40 * scale;
      tRot = 0.08;
    }

    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(tRot);
    ctx.shadowColor = 'rgba(255, 214, 110, 0.75)';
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
    }
    ctx.shadowBlur = 0;

    if (this.rescueOutcome === 'hotdog_sauce' && (!this.endingActive || this.endingElapsed >= 1.25)) {
      ctx.fillStyle = 'rgba(220, 38, 38, 0.92)';
      ctx.beginPath();
      ctx.ellipse(tw * 0.25, th * 0.28, 7 * scale, 5.5 * scale, -0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    if (this.endingActive && this.rescueOutcome === 'hotdog_sauce' && this.endingElapsed >= 2.3 && this.imgTissue.complete && this.imgTissue.naturalWidth) {
      const wipe = Math.sin(this.endingElapsed * 11) * 7 * scale;
      ctx.drawImage(this.imgTissue, w * 0.49 + wipe, h * 0.65, 34 * scale, 28 * scale);
    }

    // 7. Confetti & Sparkles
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
    this.coastWorld?.destroy();
    this.coastWorld = null;
    this.ferris?.destroy();
    this.ferris = null;
    this.london?.destroy();
    this.london = null;
    window.removeEventListener('resize', this.resizeWind);
    document.removeEventListener('visibilitychange', this.resetWindClock);
    cancelAnimationFrame(this.rafId);
    this.root.remove();
  }
}
