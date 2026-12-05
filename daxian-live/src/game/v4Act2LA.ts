import { ASSETS } from './assets';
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
  onSound?: (sfx: 'magic' | 'boing' | 'pig_win' | 'pig_miss' | 'coin' | 'stamp' | 'glint' | 'christmas') => void;
  onProgressChange: (patch: Partial<V4StoryProgress>) => void;
  onAddCoins: (delta: number, reason: string) => void;
  onPostcardSaved: (card: LaPostcardData) => void;
  onSouvenir: (souvenir: ChronicleSouvenir) => void;
  onMoment: (moment: string) => void;
  onComplete: () => void;
}

type Act2Phase = 'explore' | 'wind_rescue' | 'ferris' | 'london_cameo';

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

/**
 * V4.5 Act 2: 洛杉矶海滨 · 乘风救符 & 晚霞迷路彩蛋
 *
 * Replaces static checklist hotspots & reverse-piggy chores with direct physics play:
 * 1. 风咒救符 (wind_rescue): Talisman tumbles in sea breeze chased by Red Piggy.
 *    Swipe anywhere to blow wind ribbons and steer toward Daxian (caught_clean),
 *    Hotdog stand (hotdog_sauce — paints persistent sauce stain!), or Balloons (balloon_chaos).
 * 2. 晚霞闲猜 + 可选拍立得 (sunset): Guess sunset tint, watch reveal, optional quick photo.
 * 3. 伦敦 5 秒迷路彩蛋 (london_cameo): "等一下，是瑞士，不是英国。" -> Act 3.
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

  // Wind rescue canvas physics state
  private wCanvas: HTMLCanvasElement | null = null;
  private wCtx: CanvasRenderingContext2D | null = null;
  private wWidth = 390;
  private wHeight = 520;
  private dpr = 2;

  private imgBg = new Image();
  private rabbitWalk: HTMLImageElement[] = [];
  private penguinWalk: HTMLImageElement[] = [];
  private pigRun: HTMLImageElement[] = [];
  private actionFrames: Record<string, HTMLImageElement[]> = {};
  private windAssetsLoaded = false;
  private imgTalisman = new Image();
  private imgSauce = new Image();
  private imgBalloons = new Image();
  private imgTissue = new Image();
  private hasCustomTalisman = false;

  private talX = 0.52;
  private talY = 0.50;
  private talVx = 0.14;
  private talVy = -0.05;
  private talAngle = 0;
  private talAngVel = 1.6;
  private talSpinAge = 0;
  private rescueElapsed = 0;
  private rescueResolved = false;
  private rescueOutcome: LaTalismanOutcome | null = null;
  private rescueDecision: LaTalismanOutcome | null = null;
  private rescueHeightSamples: number[] = [];
  private endingActive = false;
  private endingElapsed = 0;
  private lastEndingSave = -1;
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
      this.talX = saved.x; this.talY = saved.y; this.talAngle = saved.angle;
    } else if (progress.laLondonCameoDone) {
      this.phase = 'london_cameo';
    } else if (progress.laV54WheelReached && !progress.laFerrisDone) {
      this.phase = 'ferris';
    } else if (progress.laTalismanOutcome) {
      this.rescueOutcome = progress.laTalismanOutcome;
      if (!progress.laFerrisDone && !progress.laV54RecallComplete) {
        // A pre-V5.4 save at the former sunset screen resumes at the wheel.
        // Preserve its actual guess/photo and never repeat the already completed chase.
        progress.laV54WheelReached = true;
        progress.laV54GuessRevealed = Boolean(progress.laSunsetGuess);
        this.cb.onProgressChange({ laV54WheelReached: true, laV54GuessRevealed: progress.laV54GuessRevealed });
      }
      this.phase = progress.laFerrisDone ? 'london_cameo' : progress.laV54RecallComplete ? 'explore' : 'ferris';
    } else if (progress.laV54HotdogBeat && progress.laV54HotdogBeat !== 'chase') {
      // Resume a precise new-story beat rather than skipping the pig/scroll setup.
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
    this.imgBg.onerror = () => { this.imgBg.onerror = null; this.imgBg.src = ASSETS.world.laBoardwalkPano; };
    this.imgBg.src = './assets/v54/coast.webp';
    this.imgSauce.src = './assets/v54/prop_sauce.webp';
    this.imgBalloons.src = './assets/v54/prop_balloons.webp';
    this.imgTissue.src = './assets/v54/prop_tissue.webp';
    const latestUrl =
      this.chronicle.drawnTalismans[this.chronicle.drawnTalismans.length - 1]?.dataUrl;
    if (latestUrl) {
      this.hasCustomTalisman = true;
      this.imgTalisman.src = latestUrl;
    }
  }

  private loadWindAssets(): void {
    if (this.windAssetsLoaded) return;
    this.windAssetsLoaded = true;
    const loadFrames = (folder: string): HTMLImageElement[] => Array.from({ length: 8 }, (_, i) => {
      const img = new Image(); img.src = `./assets/v54/${folder}/${String(i + 1).padStart(2, '0')}.webp`; return img;
    });
    this.rabbitWalk = loadFrames('rabbit_walk');
    this.penguinWalk = loadFrames('penguin_walk');
    this.pigRun = loadFrames('pig_run');
    for (const name of ['rabbit_act', 'penguin_act', 'penguin_wipe', 'rabbit_catch', 'penguin_slide_v2', 'pig_sniff', 'pig_confetti', 'pig_ribbon']) this.actionFrames[name] = loadFrames(name);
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
    this.coastWorld = new V54CoastWorld(this.stageHost, this.progress, {
      onProgressChange: (patch) => this.cb.onProgressChange(patch),
      onStartChase: () => {
        this.phase = 'wind_rescue';
        this.renderCurrentPhase();
      },
      onReachWheel: () => {
        this.phase = 'ferris';
        this.renderCurrentPhase();
      },
    }, talisman);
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
  // 1. WIND-SPELL RESCUE CANVAS
  // =========================================================================

  private renderWindRescue(): void {
    this.loadWindAssets();
    const outcome = this.endingActive ? null : this.rescueOutcome;
    const outcomeCopy: Record<LaTalismanOutcome, { badge: string; title: string; daxian: string; penguin: string }> = {
      caught_clean: {
        badge: '稳稳接住',
        title: '谭企鹅挡风助攻，灵符完好落回手里',
        daxian: '可以啊，关键时刻真靠得住。',
        penguin: '那是，金牌导游兼职接符专员。',
      },
      hotdog_sauce: {
        badge: '热狗摊限定款',
        title: '灵符一头扎进酱碟，角上盖了个番茄酱印',
        daxian: '……这下成辣味开光符了。',
        penguin: '行，这叫洛杉矶热狗联名限定符，也算隐藏景点了。',
      },
      balloon_chaos: {
        badge: '气球大乱斗',
        title: '灵符撞爆一串彩球，三只顶了满头彩屑',
        daxian: '好歹把符抢回来了，还白捡一截红绳。',
        penguin: '气氛组直接拉满，不亏。',
      },
    };

    const noteHtml = this.endingActive ? '' : outcome
      ? `
        <div class="v4-outcome-card">
          <div class="v4-outcome-badge">${outcomeCopy[outcome].badge}</div>
          <div class="v4-outcome-title">${outcomeCopy[outcome].title}</div>
          <div class="v4-outcome-sub"><b>大仙：</b>${outcomeCopy[outcome].daxian}</div>
          <div class="v4-outcome-sub"><b>谭企鹅：</b>${outcomeCopy[outcome].penguin}</div>
          <button type="button" class="btn-gold v4-main-cta" id="act2ToSunsetBtn">继续逛去摩天轮</button>
        </div>
      `
      : `
        <div class="v4-wind-hud-bottom">
          <div class="v4-wind-tip">划动屏幕引导海风，把黄符带回大仙手里。</div>
        </div>
      `;

    this.stageHost.innerHTML = `
      <div class="v4-scene-top-pill">
        <span class="v4-act-badge">洛杉矶海滨 · 海风救符</span>
      </div>
      <div class="v4-wind-stage-wrap">
        <canvas class="v4-wind-canvas" id="act2WindCanvas" tabindex="0" aria-label="划动屏幕改变风向；键盘可使用方向键"></canvas>
      </div>
      <div class="v4-scene-bottom-dock">
        <div class="v4-mini-danmaku" id="act2Danmaku">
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
        if (!this.rescueResolved || this.endingActive) {
          if (!this.rescueResolved) this.bindWindCanvasEvents(this.wCanvas);
          this.lastTime = performance.now();
          this.loopWindPhysics();
        } else {
          this.drawWindFrame(0.016);
        }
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

  private resetWindClock = (): void => { this.lastTime = performance.now(); };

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
        this.windTrails.push({
          x: p.x,
          y: p.y,
          vx: dx * 2.2,
          vy: dy * 2.2,
          life: 1,
        });
        if (this.windTrails.length > 48) this.windTrails.shift();

        // Direct wind force pushes talisman along swipe direction (weighted by proximity or global breeze)
        const dToTal = Math.hypot(p.x - this.talX, p.y - this.talY);
        const coupling = dToTal < 0.34 ? 1.55 : 0.72;
        this.talVx = Math.max(-0.95, Math.min(0.95, this.talVx + dx * 4.4 * coupling));
        this.talVy = Math.max(-0.95, Math.min(0.95, this.talVy + dy * 4.4 * coupling));
        this.talAngVel += (dx - dy) * 3.5;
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
        ArrowUp: [0, -0.28], ArrowDown: [0, 0.28],
        ArrowLeft: [-0.28, 0], ArrowRight: [0.28, 0],
      };
      const impulse = delta[event.key];
      if (!impulse) return;
      event.preventDefault();
      this.talVx = Math.max(-0.95, Math.min(0.95, this.talVx + impulse[0]));
      this.talVy = Math.max(-0.95, Math.min(0.95, this.talVy + impulse[1]));
    });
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
      this.stepConfetti(dt);
      if (this.endingActive) {
        this.endingElapsed += elapsedDt;
        this.rescueElapsed = Math.min(18, 14 + this.endingElapsed);
        const second = Math.floor(this.endingElapsed);
        if (second !== this.lastEndingSave && this.rescueOutcome) {
          this.lastEndingSave = second;
          this.cb.onProgressChange({ laV54WindEnding: { outcome: this.rescueOutcome, elapsed: this.endingElapsed, x: this.talX, y: this.talY, angle: this.talAngle } });
        }
        if (this.rescueOutcome === 'balloon_chaos' && this.endingElapsed >= 1.7 && !this.endingConfettiStarted) {
          this.endingConfettiStarted = true;
          this.spawnConfetti(this.wWidth * .82, this.wHeight * .23);
        }
        if (this.endingElapsed >= 4) {
          this.endingActive = false;
          this.progress.laV54WindEnding = undefined;
          this.cb.onProgressChange({ laV54WindEnding: undefined });
          // The recovered paper belongs near the rabbit's hand, not in front of its face
          // (or still suspended over the balloons) when the result card appears.
          const settled = [.30, .76];
          [this.talX, this.talY] = settled;
          this.talAngle = 0;
          this.renderWindRescue();
        }
      }
    }

    const hint = this.stageHost.querySelector('.v4-wind-tip') as HTMLElement | null;
    if (hint) hint.style.opacity = this.rescueElapsed < 3 ? '1' : '0';
    this.drawWindFrame(dt);
    if (!this.rescueResolved || this.endingActive || this.confetti.length > 0) {
      this.rafId = requestAnimationFrame(this.loopWindPhysics);
    }
  };

  private stepWindPhysics(dt: number): void {
    this.talSpinAge += dt;

    // Gentle ocean breeze rightward + playful turbulence
    this.talVx += (Math.sin(this.talSpinAge * 1.9) * 0.08 + 0.025) * dt;
    this.talVy += Math.cos(this.talSpinAge * 2.4) * 0.09 * dt;
    this.talVx *= Math.pow(0.84, dt * 6);
    this.talVy *= Math.pow(0.84, dt * 6);

    this.talX += this.talVx * dt;
    this.talY += this.talVy * dt;
    this.talAngle += this.talAngVel * dt;
    this.talAngVel *= Math.pow(0.86, dt * 6);

    // Keep inside playable pier bounds
    if (this.talX < 0.09) {
      this.talX = 0.09;
      this.talVx = Math.abs(this.talVx) * 0.7;
    } else if (this.talX > 0.91) {
      this.talX = 0.91;
      this.talVx = -Math.abs(this.talVx) * 0.7;
    }
    if (this.talY < 0.14) {
      this.talY = 0.14;
      this.talVy = 0;
    } else if (this.talY > 0.84) {
      this.talY = 0.84;
      this.talVy = 0;
    }

    // Fade wind trails
    for (let i = this.windTrails.length - 1; i >= 0; i--) {
      this.windTrails[i].life -= dt * 1.7;
      if (this.windTrails[i].life <= 0) this.windTrails.splice(i, 1);
    }

    // Sample the recent trajectory, rather than ending the chase on an early
    // collision. The final four seconds are reserved for the chosen ending.
    if (this.rescueElapsed >= 13 && this.rescueElapsed < 14) {
      this.rescueHeightSamples.push(this.talY);
    }
    if (this.rescueElapsed >= 14 && !this.rescueDecision) {
      const samples = this.rescueHeightSamples;
      const y = samples.length ? samples.reduce((a, b) => a + b, 0) / samples.length : this.talY;
      this.rescueDecision = y < 0.36 ? 'balloon_chaos' : y > 0.64 ? 'hotdog_sauce' : 'caught_clean';
      this.resolveWindRescue(this.rescueDecision);
    }
  }

  private resolveWindRescue(outcome: LaTalismanOutcome): void {
    if (this.rescueResolved) return;
    this.rescueResolved = true;
    this.rescueOutcome = outcome;
    this.endingActive = true;
    this.endingElapsed = 0;

    this.progress.laLanded = true;
    this.progress.laTalismanOutcome = outcome;
    this.progress.laV54WindEnding = { outcome, elapsed: 0, x: this.talX, y: this.talY, angle: this.talAngle };
    this.chronicle.laTalismanOutcome = outcome;
    this.cb.onProgressChange({ laLanded: true, laTalismanOutcome: outcome, laV54WindEnding: this.progress.laV54WindEnding });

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

  private spawnConfetti(x: number, y: number): void {
    for (let i = 0; i < 28; i++) {
      const ang = Math.random() * Math.PI * 2, spd = 80 + Math.random() * 140;
      this.confetti.push({ x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 40,
        color: ['#ff5c6c', '#ffd166', '#6ce5e8', '#ffffff'][i % 4], size: 4 + Math.random() * 4, life: 1.4 });
    }
  }

  private stepConfetti(dt: number): void {
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i];
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy += 190 * dt;
      c.life -= dt;
      if (c.life <= 0) this.confetti.splice(i, 1);
    }
  }

  private drawWindFrame(_dt: number): void {
    const ctx = this.wCtx;
    if (!ctx) return;
    const w = this.wWidth;
    const h = this.wHeight;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.clearRect(0, 0, w, h);

    // 1. Cover boardwalk background
    if (this.imgBg.complete && this.imgBg.naturalWidth > 0) {
      const scale = Math.max(w / this.imgBg.naturalWidth, h / this.imgBg.naturalHeight);
      const dw = this.imgBg.naturalWidth * scale;
      const dh = this.imgBg.naturalHeight * scale;
      // Camera follows the chase across the continuous coast image.
      const travel = Math.min(1, this.rescueElapsed / 18);
      const offset = Math.max(0, dw - w) * (0.22 + 0.60 * travel);
      ctx.drawImage(this.imgBg, -offset, (h - dh) * 0.5, dw, dh);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#3a6898');
      g.addColorStop(1, '#d79e6b');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    // Soft coastal vignette for legibility
    ctx.fillStyle = 'rgba(10, 14, 24, 0.18)';
    ctx.fillRect(0, 0, w, h);

    // Individual animation frames preserve real alternating steps. The camera,
    // rather than a sliding still portrait, supplies the scrolling background.
    const groundY = h * 0.84;
    const step = Math.floor(this.talSpinAge * 9) % 8;
    const drawWalker = (frames: HTMLImageElement[], x: number, size: number, foot: number, index = step, fallback = frames) => {
      let frame = frames[index] || frames[0];
      if (!frame?.complete || !frame.naturalWidth) frame = fallback[0];
      if (!frame || !frame.complete || frame.naturalWidth === 0) return;
      ctx.save();
      ctx.fillStyle = 'rgba(61, 34, 29, 0.26)';
      ctx.beginPath();
      ctx.ellipse(x, groundY + 2, size * 0.23, size * 0.045, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.drawImage(frame, x - size * 0.5, groundY - size * foot, size, size);
      ctx.restore();
    };
    const scale = Math.min(w / 390, h / 590, 1.65);
    const endFrame = Math.min(7, Math.floor(this.endingElapsed * 2));
    if (this.endingActive && this.rescueOutcome) {
      const elapsed = this.endingElapsed;
      if (this.rescueOutcome === 'caught_clean') {
        const slide = Math.min(1, elapsed / 1.6), catchStep = Math.min(7, Math.floor(Math.max(0, elapsed - .6) * 2.4));
        drawWalker(this.actionFrames.rabbit_catch, w * (.22 + .07 * Math.min(1, elapsed / 2)), 154 * scale, .97, catchStep, this.rabbitWalk);
        drawWalker(this.actionFrames.penguin_slide_v2, w * (.53 - .16 * slide), 116 * scale, .95, endFrame, this.penguinWalk);
        drawWalker(this.pigRun, w * .63, 102 * scale, .84, Math.min(7, endFrame), this.pigRun);
      } else if (this.rescueOutcome === 'hotdog_sauce') {
        if (this.imgSauce.complete && this.imgSauce.naturalWidth) ctx.drawImage(this.imgSauce, w * .57, groundY - 12 * scale, 86 * scale, 47 * scale);
        drawWalker(this.actionFrames.rabbit_act, w * .22, 154 * scale, .97, endFrame, this.rabbitWalk);
        drawWalker(this.actionFrames.penguin_wipe, w * .43, 116 * scale, .95, endFrame, this.penguinWalk);
        drawWalker(this.actionFrames.pig_sniff, w * .67, 102 * scale, .84, endFrame, this.pigRun);
      } else {
        if (elapsed < 1.8 && this.imgBalloons.complete && this.imgBalloons.naturalWidth) ctx.drawImage(this.imgBalloons, w * .71, h * .07, 92 * scale, 150 * scale);
        drawWalker(this.actionFrames.rabbit_act, w * .22, 154 * scale, .97, endFrame, this.rabbitWalk);
        drawWalker(this.actionFrames.penguin_act, w * .43, 116 * scale, .95, endFrame, this.penguinWalk);
        drawWalker(this.actionFrames.pig_ribbon, w * .65, 102 * scale, .84, endFrame, this.pigRun);
        if (elapsed > 2) {
          ctx.save(); ctx.strokeStyle = '#d92a31'; ctx.lineWidth = 2.5 * scale; ctx.beginPath();
          ctx.moveTo(w * .68, groundY - 34 * scale); ctx.bezierCurveTo(w * .72, groundY - 45 * scale, w * .75, groundY - 5 * scale, w * .72, groundY + 4 * scale); ctx.stroke(); ctx.restore();
        }
      }
    } else {
      drawWalker(this.rabbitWalk, w * 0.22, 154 * scale, 0.97);
      drawWalker(this.penguinWalk, w * 0.43, 116 * scale, 0.95);
      drawWalker(this.pigRun, w * 0.62, 102 * scale, 0.84);
    }

    // 6. Glowing Wind Trails drawn by player
    if (this.windTrails.length > 1) {
      for (let i = 1; i < this.windTrails.length; i++) {
        const a = this.windTrails[i - 1];
        const b = this.windTrails[i];
        ctx.strokeStyle = `rgba(255, 221, 156, ${Math.max(0, b.life * 0.78)})`;
        ctx.lineWidth = 5 * b.life + 1.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x * w, a.y * h);
        ctx.lineTo(b.x * w, b.y * h);
        ctx.stroke();
      }
    }

    // 7. Airborne Drawn Talisman (with hotdog ketchup+mustard corner stain if resolved 'hotdog_sauce'!)
    let tx = w * this.talX;
    const settleLiftY = this.rescueResolved && this.rescueOutcome === 'hotdog_sauce' ? -24 : 0;
    let ty = h * this.talY + settleLiftY;
    if (this.endingActive && this.rescueOutcome) {
      const t = Math.min(1, this.endingElapsed / 2), ease = t * t * (3 - 2 * t);
      const dest = this.rescueOutcome === 'caught_clean' ? (this.endingElapsed < 1.5 ? [.42, .72] : [.31, .60]) : this.rescueOutcome === 'hotdog_sauce' ? (this.endingElapsed < 2.4 ? [.67, .80] : [.50, .67]) : [.82, .23];
      tx += (w * dest[0] - tx) * ease;
      ty += (h * dest[1] - ty) * ease;
    }
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(this.talAngle);
    ctx.shadowColor = 'rgba(255, 214, 110, 0.75)';
    ctx.shadowBlur = 14;
    const tw = this.rescueResolved && !this.endingActive ? 28 : 46;
    const th = this.rescueResolved && !this.endingActive ? 44 : 72;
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

    if (this.rescueOutcome === 'hotdog_sauce' && (!this.endingActive || this.endingElapsed >= 1.7)) {
      // Comic ketchup + yellow mustard sauce splash at corner
      ctx.fillStyle = 'rgba(220, 38, 38, 0.9)';
      ctx.beginPath();
      ctx.ellipse(tw * 0.24, th * 0.26, 11, 8, -0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    if (this.endingActive && this.rescueOutcome === 'hotdog_sauce' && this.endingElapsed >= 2.4 && this.imgTissue.complete && this.imgTissue.naturalWidth) {
      const wipe = Math.sin(this.endingElapsed * 9) * 7 * scale;
      ctx.drawImage(this.imgTissue, w * .49 + wipe, h * .66, 34 * scale, 28 * scale);
    }

    // 8. Balloon Confetti
    for (const c of this.confetti) {
      ctx.fillStyle = c.color;
      ctx.globalAlpha = Math.max(0, Math.min(1, c.life));
      ctx.fillRect(c.x, c.y, c.size, c.size * 0.7);
    }
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  private renderLondonCameo(): void {
    this.stageHost.innerHTML = '';
    this.london = new V54London(this.stageHost, this.progress, {
      onProgressChange: (patch) => this.cb.onProgressChange(patch),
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
