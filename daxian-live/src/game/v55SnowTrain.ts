import {
  ActorAnimState,
  advanceStride,
  createActorState,
  drawSmoothSprite,
  impulseSquash,
  loadV54Frames,
  stepActorSpring,
} from './v54Animator';
import {
  TRAIN_LAYOUT,
  TRAIN_WINDOW_RECT,
  V55_ASSETS,
  loadImageSafe,
  loadV55Frames,
} from './v55AssetManifest';
import { hasKetchupMark } from './v55TalismanRenderer';
import { BroadcastChronicle, V4StoryProgress } from '../types';

export type TrainPhase =
  | 'board'
  | 'depart'
  | 'free_view'
  | 'approach'
  | 'tunnel'
  | 'pig_reveal'
  | 'pig_rescue'
  | 'cabin_handoff';

// The last shot holds until the player accepts the duel in the story.
const HANDOFF = { arrive: 1.6, platform: 3.05, yard: 5.85, invite: 7.05, fade: 0.48 } as const;
const easeShot = (value: number) => {
  const p = Math.max(0, Math.min(1, value));
  return p * p * (3 - 2 * p);
};

type ActiveTrack = null | 'i1' | 'i2' | 'i3' | 'i4' | 'i5' | 'chat';

export interface SnowTrainCallbacks {
  onSound?: (
    sfx:
      | 'boing'
      | 'glint'
      | 'magic'
      | 'wood'
      | 'burp'
      | 'pop'
      | 'cup_clink'
      | 'train_whistle'
      | 'window_slap'
      | 'switch_click'
      | 'ticket_slap'
  ) => void;
  onAmbience?: (mode: 'none' | 'market' | 'train' | 'train_tunnel') => void;
  onProgressChange: (patch: Partial<V4StoryProgress>) => void;
  onChroniclePatch?: (patch: Partial<BroadcastChronicle>) => void;
  onMoment: (moment: string) => void;
  onComplete: () => void;
}

interface TrainDroplet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

const V55_TRAIN_SPRITES: Record<string, number> = {
  rabbit_market_b: 8,
  penguin_market_b: 8,
  rabbit_train_a: 8,
  rabbit_train_b: 8,
  penguin_train_a: 8,
  penguin_train_b: 8,
  pig_return_a: 8,
  pig_return_b: 8,
};

const V54_FALLBACK_FOLDERS = [
  'rabbit_walk',
  'rabbit_sit',
  'rabbit_act',
  'penguin_walk',
  'penguin_sit',
  'penguin_act',
  'pig_window',
  'pig_sit',
  'pig_run',
] as const;

export class V55SnowTrain {
  private host: HTMLElement;
  private stageEl: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private hotspotsEl: HTMLElement;
  private uiEl: HTMLElement;
  private progress: V4StoryProgress;
  private chronicle: BroadcastChronicle;
  private cb: SnowTrainCallbacks;

  private phase: TrainPhase;
  private phaseAge = 0;
  private totalAge = 0;
  private lastTs = 0;
  private rafId = 0;
  private destroyed = false;

  private w = 390;
  private h = 844;
  private dpr = 1;

  // Train physics & continuous window view
  private trainSpeed = 0; // 0..1
  private routeDist = 0; // continuously advances: 0..1.1 town, 1.1..2.3 viaduct, 2.3+ alps
  private lookYaw = 0; // -1..+1 observation pan inside fixed cabin
  private targetLookYaw = 0;
  private pointerDrag: { id: number; startX: number; lastX: number; moved: boolean } | null = null;
  private lastWindowPanAt = 0;

  // Lighting & narrative states
  private lampOn: boolean;
  private lampGlow = 1;
  private trainChatDone: boolean;
  private quietForeshadowDone: boolean;
  private tunnelApproachRequested: boolean;
  private postNarrativeHoldAge = 0;
  private antiStuckHintShown = false;

  // 5 optional light interactions on single active track
  private activeTrack: ActiveTrack = null;
  private trackAge = 0;
  private i1Seen = false;
  private i2Seen = false;
  private i3Count = 0;
  private i4Seen = false;
  private chatStep = 0;
  private chatStepAge = 0;

  // Tunnel & Piggy return states
  private firedCues = new Set<string>();
  private rescueStarted = false;
  private rescueAge = 0;
  private rescueCommitted = false;
  private pigPresent: boolean;
  private ticketState: 'none' | 'pig_mouth' | 'table' | 'rabbit_hand' | 'collected' = 'none';
  private sashOpenAmt = 0; // 0 closed .. 1 slid open
  private droplets: TrainDroplet[] = [];
  private snowExterior: Array<{ x: number; y: number; r: number; spd: number }> = [];

  private animRabbit: ActorAnimState = createActorState(0.24, 0, 1, 0);
  private animPenguin: ActorAnimState = createActorState(0.76, 0, -1, 1.4);
  private animPig: ActorAnimState = createActorState(0.5, 0, 1, 0.7);

  // Assets
  private imgPlatform: HTMLImageElement;
  private imgCabinLit: HTMLImageElement;
  private imgCabinDark: HTMLImageElement;
  private imgTableFg: HTMLImageElement;
  private imgWindowSash: HTMLImageElement;
  private imgFarPeaks: HTMLImageElement;
  private imgMidTown: HTMLImageElement;
  private imgMidViaduct: HTMLImageElement;
  private imgMidAlps: HTMLImageElement;
  private imgTunnelMouth: HTMLImageElement;
  private imgFgTrees: HTMLImageElement;
  private imgExteriorNight: HTMLImageElement;
  private imgCabinYard: HTMLImageElement;
  private handoffCommitted = false;
  private handoffLabel = '';
  private reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  private propCup: HTMLImageElement;
  private propCakeBox: HTMLImageElement;
  private propTicket: HTMLImageElement;

  private v55Frames: Record<string, HTMLImageElement[]>;
  private v54Fallback: Record<string, HTMLImageElement[]>;
  private lastUiHtml = '';
  private lastHotspotsKey = '';

  constructor(
    host: HTMLElement,
    progress: V4StoryProgress,
    chronicle: BroadcastChronicle,
    cb: SnowTrainCallbacks
  ) {
    this.host = host;
    this.progress = progress;
    this.chronicle = chronicle;
    this.cb = cb;

    this.lampOn = progress.swissV55LampOn ?? true;
    this.lampGlow = this.lampOn ? 1 : 0;
    this.trainChatDone = Boolean(progress.swissV55TrainChatDone);
    this.quietForeshadowDone = Boolean(progress.swissV55QuietForeshadowDone);
    this.tunnelApproachRequested = Boolean(progress.swissV55TunnelApproachRequested);
    this.pigPresent = Boolean(progress.swissV55PigPresent);

    // Determine safe checkpoint restore
    if (progress.swissV55PigPresent) {
      this.phase = 'cabin_handoff';
      this.routeDist = 2.6;
      this.trainSpeed = 1;
      this.ticketState = 'collected';
    } else if (
      progress.swissV55TrainPhase === 'free_view' ||
      progress.swissV55TrainPhase === 'approach' ||
      progress.swissV55TrainPhase === 'tunnel'
    ) {
      this.phase = 'free_view';
      this.routeDist = this.trainChatDone ? 2.4 : 1.0;
      this.trainSpeed = 1;
    } else if (
      progress.swissV55TrainPhase === 'pig_reveal' ||
      progress.swissV55TrainPhase === 'pig_rescue'
    ) {
      this.phase = progress.swissV55TrainPhase;
      this.routeDist = 3.0;
      this.trainSpeed = 1;
      this.ticketState = 'pig_mouth';
    } else {
      this.phase = 'board';
      this.routeDist = 0;
      this.trainSpeed = 0;
    }

    host.innerHTML = `
      <div class="v55-stage v55-train-stage">
        <canvas class="v55-canvas" tabindex="0" aria-label="雪国列车车厢"></canvas>
        <div class="v55-top-status">
          <span class="v55-live-pill"><span class="v55-live-dot"></span>户外直播 · 雪国列车</span>
        </div>
        <div class="v55-hotspots-layer" id="v55TrainHotspots"></div>
        <div class="v55-ui-layer" id="v55TrainUi"></div>
      </div>
    `;

    this.stageEl = host.querySelector('.v55-train-stage')!;
    this.canvas = host.querySelector('.v55-canvas')!;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('V5.5 Train 2D context unavailable');
    this.ctx = ctx;
    this.hotspotsEl = host.querySelector('#v55TrainHotspots')!;
    this.uiEl = host.querySelector('#v55TrainUi')!;

    this.imgPlatform = loadImageSafe(V55_ASSETS.train.platformBoard, V55_ASSETS.fallback.marketBg);
    this.imgCabinLit = loadImageSafe(V55_ASSETS.train.cabinLit);
    this.imgCabinDark = loadImageSafe(V55_ASSETS.train.cabinDark);
    this.imgTableFg = loadImageSafe(V55_ASSETS.train.tableFg);
    this.imgWindowSash = loadImageSafe(V55_ASSETS.train.windowSash);
    this.imgFarPeaks = loadImageSafe(V55_ASSETS.train.bgFarPeaks, V55_ASSETS.fallback.trainBg);
    this.imgMidTown = loadImageSafe(V55_ASSETS.train.midTown, V55_ASSETS.fallback.trainBg);
    this.imgMidViaduct = loadImageSafe(V55_ASSETS.train.midViaduct, V55_ASSETS.fallback.trainBg);
    this.imgMidAlps = loadImageSafe(V55_ASSETS.train.midAlps, V55_ASSETS.fallback.trainBg);
    this.imgTunnelMouth = loadImageSafe(V55_ASSETS.train.tunnelMouth, V55_ASSETS.fallback.alpsNight);
    this.imgFgTrees = loadImageSafe(V55_ASSETS.train.fgTrees);
    this.imgExteriorNight = loadImageSafe(V55_ASSETS.train.exteriorNight, V55_ASSETS.fallback.alpsNight);
    this.imgCabinYard = loadImageSafe('./assets/v56b/arena.webp', './assets/v56a/cabin/cabin_door_ext.webp');

    this.propCup = loadImageSafe(V55_ASSETS.props.mulledWineCup);
    this.propCakeBox = loadImageSafe(V55_ASSETS.props.cakeBox, V55_ASSETS.fallback.cakeWhole);
    this.propTicket = loadImageSafe(V55_ASSETS.props.londonTicket);

    this.v55Frames = loadV55Frames(V55_TRAIN_SPRITES);
    this.v54Fallback = loadV54Frames(V54_FALLBACK_FOLDERS);

    for (let i = 0; i < 36; i++) {
      this.snowExterior.push({
        x: Math.random(),
        y: Math.random(),
        r: 1.0 + Math.random() * 1.8,
        spd: 0.7 + Math.random() * 0.6,
      });
    }

    this.bindEvents();
    this.resize();
    this.cb.onProgressChange({
      swissV55Stage: 'train',
      swissV55TrainBoarded: true,
      swissV55TrainPhase: this.phase,
    });
    if (this.phase !== 'board') {
      this.cb.onAmbience?.('train');
    }

    this.renderHotspots();
    this.renderUi();
    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.resize);

    this.stageEl.addEventListener('pointerdown', (e) => {
      if (this.phase === 'tunnel' || this.phase === 'board' || this.phase === 'cabin_handoff') return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('.v55-mute-btn') || target?.closest('.v55-look-arrow')) return;
      this.pointerDrag = { id: e.pointerId, startX: e.clientX, lastX: e.clientX, moved: false };
    });

    this.stageEl.addEventListener('pointermove', (e) => {
      if (!this.pointerDrag || this.pointerDrag.id !== e.pointerId) return;
      const dxTotal = e.clientX - this.pointerDrag.startX;
      const dxStep = e.clientX - this.pointerDrag.lastX;
      this.pointerDrag.lastX = e.clientX;

      if (Math.abs(dxTotal) > 10) {
        this.pointerDrag.moved = true;
        if (this.phase === 'depart' || this.phase === 'free_view') {
          this.adjustLookYaw((-dxStep / Math.max(220, this.w)) * 2.2);
        } else if (this.phase === 'pig_rescue' && !this.rescueStarted && Math.abs(dxTotal) > 22) {
          // Gentle push/nudge on window also opens it for Piggy!
          this.triggerPigRescue();
        }
      }
    });

    const onUp = (e: PointerEvent) => {
      if (!this.pointerDrag || this.pointerDrag.id !== e.pointerId) return;
      const wasClick = !this.pointerDrag.moved;
      this.pointerDrag = null;
      if (!wasClick) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('.v55-hotspot')) return;

      const rect = this.canvas.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / Math.max(1, rect.width);
      const ny = (e.clientY - rect.top) / Math.max(1, rect.height);

      if (this.phase === 'pig_rescue' && !this.rescueStarted) {
        const px = nx * this.w;
        const py = ny * this.h;
        const win = this.getWindowScreenRect();
        if (px >= win.wx - 16 && px <= win.wx + win.ww + 16 && py >= win.wy - 16 && py <= win.wy + win.wh + 28) {
          this.triggerPigRescue();
        }
        return;
      }

      if (this.phase === 'free_view' || this.phase === 'depart') {
        this.handleCanvasTapInFreeView(nx, ny);
      }
    };

    this.stageEl.addEventListener('pointerup', onUp);
    this.stageEl.addEventListener('pointercancel', onUp);
    this.imgCabinLit.addEventListener('load', () => {
      this.lastHotspotsKey = '';
    });

    this.canvas.addEventListener('keydown', (e) => {
      if (this.phase === 'depart' || this.phase === 'free_view') {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          this.adjustLookYaw(-0.35);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          this.adjustLookYaw(0.35);
        }
      } else if (this.phase === 'pig_rescue' && !this.rescueStarted && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        this.triggerPigRescue();
      }
    });
  }

  private computeCabinGeometry(): {
    mode: 'cover' | 'strips';
    natW: number;
    natH: number;
    ox: number;
    oy: number;
    cabW: number;
    cabH: number;
    topY: number;
    h1: number;
    bottomY: number;
    h3: number;
    gapH: number;
  } {
    const natW = this.imgCabinLit.naturalWidth || 1600;
    const natH = this.imgCabinLit.naturalHeight || 900;
    if (this.w / Math.max(1, this.h) >= 1.1) {
      const s = Math.max(this.w / natW, this.h / natH);
      const cabW = natW * s;
      const cabH = natH * s;
      const ox = (this.w - cabW) * 0.5;
      const oy = (this.h - cabH) * 0.65;
      return { mode: 'cover', natW, natH, ox, oy, cabW, cabH, topY: oy, h1: 0, bottomY: oy + cabH, h3: cabH, gapH: 0 };
    }
    const cabW = this.w * 1.18;
    const ox = (this.w - cabW) * 0.5;
    const s = cabW / natW;
    const fullNatH = natH * s;
    const h1 = 0.21 * fullNatH;
    const h3 = 0.74 * fullNatH;
    const topY = this.h * 0.05;
    const bottomY = Math.min(this.h * 0.91, topY + h1 + this.h * 0.58 + h3);
    const gapH = Math.max(4, bottomY - topY - h1 - h3);
    return { mode: 'strips', natW, natH, ox, oy: topY, cabW, cabH: bottomY - topY, topY, h1, bottomY, h3, gapH };
  }

  private cabToScreen(nx: number, ny: number): { x: number; y: number } {
    const g = this.computeCabinGeometry();
    const x = g.ox + nx * g.cabW;
    if (g.mode === 'cover') {
      return { x, y: g.oy + ny * g.cabH };
    }
    if (ny <= 0.21) {
      return { x, y: g.topY + (ny / 0.21) * g.h1 };
    }
    if (ny >= 0.26) {
      const strip3Top = g.bottomY - g.h3;
      return { x, y: strip3Top + ((ny - 0.26) / 0.74) * g.h3 };
    }
    const u = (ny - 0.21) / 0.05;
    return { x, y: g.topY + g.h1 + u * g.gapH };
  }

  private getWindowScreenRect(): { wx: number; wy: number; ww: number; wh: number } {
    const wr = TRAIN_WINDOW_RECT;
    const p0 = this.cabToScreen(wr.x - 0.015, wr.y - 0.015);
    const p1 = this.cabToScreen(wr.x + wr.w + 0.015, wr.y + wr.h + 0.015);
    return {
      wx: p0.x,
      wy: p0.y,
      ww: Math.max(20, p1.x - p0.x),
      wh: Math.max(20, p1.y - p0.y),
    };
  }

  private adjustLookYaw(delta: number): void {
    this.targetLookYaw = Math.max(-1, Math.min(1, this.targetLookYaw + delta));
    this.lastWindowPanAt = this.totalAge;
    if (this.antiStuckHintShown) {
      this.antiStuckHintShown = false;
    }
    if (this.targetLookYaw >= 0.52 && !this.tunnelApproachRequested) {
      this.tunnelApproachRequested = true;
      this.progress.swissV55TunnelApproachRequested = true;
      this.cb.onProgressChange({ swissV55TunnelApproachRequested: true });
    }
  }

  private handleCanvasTapInFreeView(nx: number, ny: number): void {
    const px = nx * this.w;
    const py = ny * this.h;
    const g = this.computeCabinGeometry();
    const hitR = Math.max(28, g.cabW * 0.075);

    const cupPos = this.cabToScreen(TRAIN_LAYOUT.cupDaxian.x, TRAIN_LAYOUT.cupDaxian.y);
    const cakePos = this.cabToScreen(TRAIN_LAYOUT.cakeBox.x, TRAIN_LAYOUT.cakeBox.y);
    const penPos = this.cabToScreen(TRAIN_LAYOUT.penguinSeat.x, TRAIN_LAYOUT.penguinSeat.y - 0.14);
    const swPos = this.cabToScreen(TRAIN_LAYOUT.lightSwitch.x, TRAIN_LAYOUT.lightSwitch.y);
    const win = this.getWindowScreenRect();

    if (this.dist(px, py, cupPos.x, cupPos.y) < hitR) {
      this.triggerInteraction('i1');
    } else if (this.dist(px, py, cakePos.x, cakePos.y) < hitR * 1.1) {
      this.triggerInteraction('i2');
    } else if (this.dist(px, py, penPos.x, penPos.y) < hitR * 1.55) {
      this.triggerInteraction('i3');
    } else if (this.dist(px, py, swPos.x, swPos.y) < hitR * 0.95) {
      this.triggerInteraction('i4');
    } else if (
      px >= win.wx + win.ww * 0.1 &&
      px <= win.wx + win.ww * 0.9 &&
      Math.abs(py - (win.wy + win.wh)) < Math.max(24, hitR * 0.75)
    ) {
      this.triggerInteraction('i5');
    } else if (py >= win.wy && py <= win.wy + win.wh) {
      // Clicking left or right window half smoothly shifts look direction
      this.adjustLookYaw(nx > 0.5 ? 0.35 : -0.35);
    }
  }

  private dist(ax: number, ay: number, bx: number, by: number): number {
    return Math.hypot(ax - bx, ay - by);
  }

  private resize = (): void => {
    const rect = this.canvas.getBoundingClientRect();
    this.w = Math.max(1, Math.round(rect.width));
    this.h = Math.max(1, Math.round(rect.height));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.lastHotspotsKey = '';
  };

  private setPhase(next: TrainPhase): void {
    this.phase = next;
    this.phaseAge = 0;
    this.firedCues.clear();
    this.cb.onProgressChange({ swissV55TrainPhase: next });

    if (next === 'tunnel') {
      this.cb.onAmbience?.('train_tunnel');
    } else if (next === 'depart' || next === 'free_view' || next === 'pig_reveal') {
      this.cb.onAmbience?.('train');
    }
    this.renderHotspots();
    this.renderUi();
  }

  private fireCueOnce(key: string, fn: () => void): void {
    if (this.firedCues.has(key)) return;
    this.firedCues.add(key);
    fn();
  }

  public triggerInteraction(id: 'i1' | 'i2' | 'i3' | 'i4' | 'i5'): void {
    if (this.phase !== 'free_view' && this.phase !== 'depart') return;
    // Only one active character/dialogue track at a time (plus immediate light toggle responsiveness)
    if (this.activeTrack !== null) {
      if (id === 'i4') {
        // Immediate switch click feedback even if dialogue is busy
        this.lampOn = !this.lampOn;
        this.cb.onSound?.('switch_click');
        this.progress.swissV55LampOn = this.lampOn;
        this.cb.onProgressChange({ swissV55LampOn: this.lampOn });
      }
      return;
    }

    if (id === 'i5' && this.quietForeshadowDone) {
      // Quiet foreshadow is strictly once per playthrough
      return;
    }

    this.activeTrack = id;
    this.trackAge = 0;

    if (id === 'i1') {
      this.cb.onSound?.('cup_clink');
    } else if (id === 'i2') {
      this.cb.onSound?.('wood');
    } else if (id === 'i3') {
      this.i3Count += 1;
      if (this.i3Count === 1) this.cb.onSound?.('burp');
      else this.cb.onSound?.('pop');
    } else if (id === 'i4') {
      this.lampOn = !this.lampOn;
      this.cb.onSound?.('switch_click');
      this.progress.swissV55LampOn = this.lampOn;
      this.cb.onProgressChange({ swissV55LampOn: this.lampOn });
    } else if (id === 'i5') {
      this.quietForeshadowDone = true;
      this.progress.swissV55QuietForeshadowDone = true;
      this.cb.onProgressChange({ swissV55QuietForeshadowDone: true });
    }
    this.renderUi();
  }

  public triggerPigRescue(): void {
    if (this.phase !== 'pig_rescue' || this.rescueStarted) return;
    this.rescueStarted = true;
    this.rescueAge = 0;
    this.cb.onSound?.('wood');
    this.renderHotspots();
    this.renderUi();
  }

  private loop = (now: number): void => {
    if (this.destroyed) return;
    const elapsedDt = document.hidden ? 0 : Math.min(0.6, Math.max(0, (now - this.lastTs) / 1000));
    this.lastTs = now;

    this.update(elapsedDt);
    this.draw();
    this.renderHotspots();
    this.renderUi();

    this.rafId = requestAnimationFrame(this.loop);
  };

  private update(dt: number): void {
    const springDt = Math.min(0.05, dt);
    this.totalAge += dt;
    this.phaseAge += dt;

    // Smooth look pan & lighting crossfade
    this.lookYaw += (this.targetLookYaw - this.lookYaw) * Math.min(1, dt * 6.0);
    const targetLamp = this.lampOn ? 1 : 0;
    this.lampGlow += (targetLamp - this.lampGlow) * Math.min(1, dt * 7.5);

    // Continuous train route progression (NEVER stopped by pointer drag!)
    if (this.phase !== 'board') {
      this.routeDist += this.trainSpeed * dt * 0.145;
    }

    for (const s of this.snowExterior) {
      s.x -= dt * (0.28 + this.trainSpeed * 0.85) * s.spd;
      s.y += dt * 0.22 * s.spd;
      if (s.x < -0.05) {
        s.x = 1.05;
        s.y = Math.random();
      }
      if (s.y > 1.05) s.y = -0.04;
    }

    for (let i = this.droplets.length - 1; i >= 0; i--) {
      const d = this.droplets[i];
      d.life -= dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vy += 120 * dt;
      if (d.life <= 0) this.droplets.splice(i, 1);
    }

    stepActorSpring(this.animRabbit, springDt, 1, 0);
    stepActorSpring(this.animPenguin, springDt, -1, 0);
    stepActorSpring(this.animPig, springDt, 1, 0);

    if (this.phase === 'board') {
      this.updateBoard(dt);
    } else if (this.phase === 'depart') {
      this.updateDepart(dt);
    } else if (this.phase === 'free_view') {
      this.updateFreeView(dt);
    } else if (this.phase === 'approach') {
      this.updateApproach(dt);
    } else if (this.phase === 'tunnel') {
      this.updateTunnel(dt);
    } else if (this.phase === 'pig_reveal') {
      this.updatePigReveal(dt);
    } else if (this.phase === 'pig_rescue') {
      this.updatePigRescue(dt);
    } else if (this.phase === 'cabin_handoff') {
      this.updateCabinHandoff(dt);
    }
  }

  private updateBoard(dt: number): void {
    const t = this.phaseAge;
    this.trainSpeed = 0;
    if (t < 3.4) {
      // Exterior platform: Penguin checks direction sign -> steps in door -> waits -> Daxian enters
      advanceStride(this.animRabbit, 120, dt);
      advanceStride(this.animPenguin, 120, dt);
    } else if (t < 5.0) {
      // Interior cut: set cups & cake box on wooden table -> sit on left/right seats
      this.fireCueOnce('board_set', () => this.cb.onSound?.('cup_clink'));
    } else {
      this.cb.onAmbience?.('train');
      this.setPhase('depart');
    }
  }

  private updateDepart(dt: number): void {
    const t = this.phaseAge;
    this.trainSpeed = Math.min(1, t / 3.0);
    void dt;
    if (t >= 3.0) {
      this.trainSpeed = 1;
      this.setPhase('free_view');
    }
  }

  private updateFreeView(dt: number): void {
    this.trainSpeed = 1;

    // Advance active light interaction or chat track
    if (this.activeTrack === 'i1') {
      this.trackAge += dt;
      if (this.trackAge >= 5.2) {
        this.i1Seen = true;
        this.activeTrack = null;
      }
    } else if (this.activeTrack === 'i2') {
      this.trackAge += dt;
      if (this.trackAge >= 1.1) {
        this.fireCueOnce('i2_pat', () => this.cb.onSound?.('boing'));
      }
      if (this.trackAge >= 6.8) {
        this.i2Seen = true;
        this.activeTrack = null;
      }
    } else if (this.activeTrack === 'i3') {
      this.trackAge += dt;
      if (this.trackAge >= 4.2) {
        this.activeTrack = null;
      }
    } else if (this.activeTrack === 'i4') {
      this.trackAge += dt;
      const limit = !this.i4Seen && !this.lampOn ? 6.8 : 2.2;
      if (this.trackAge >= limit) {
        if (!this.lampOn) this.i4Seen = true;
        this.activeTrack = null;
      }
    } else if (this.activeTrack === 'i5') {
      this.trackAge += dt;
      if (this.trackAge >= 4.8) {
        this.activeTrack = null;
      }
    } else if (this.activeTrack === 'chat') {
      this.trackAge += dt;
      this.chatStepAge += dt;
      // 0: Penguin line (3.4s) -> 1: Daxian line (3.2s) -> 2: Penguin "..." (1.8s)
      // -> 3: 2.0s SILENT beat -> 4: Daxian spring flower line (4.4s) -> 5: Penguin longitude line (4.2s)
      const durations = [3.4, 3.2, 1.8, 2.0, 4.4, 4.2];
      if (this.chatStepAge >= (durations[this.chatStep] ?? 2.0)) {
        this.chatStep += 1;
        this.chatStepAge = 0;
        if (this.chatStep >= durations.length) {
          this.trainChatDone = true;
          this.activeTrack = null;
          this.progress.swissV55TrainChatDone = true;
          this.cb.onProgressChange({ swissV55TrainChatDone: true });
          // Auto-chain quiet foreshadow if not yet triggered via window sill!
          if (!this.quietForeshadowDone) {
            this.triggerInteraction('i5');
          }
        }
      }
    }

    // Start one-time Natural Chat automatically in a clean gap once viaduct/Alps scenery begins
    if (this.activeTrack === null && !this.trainChatDone && this.routeDist >= 1.50) {
      this.activeTrack = 'chat';
      this.chatStep = 0;
      this.chatStepAge = 0;
      this.lastWindowPanAt = this.totalAge;
    }

    // Post-narrative checks: anti-stuck timer OR honor saved early tunnelApproachRequested!
    if (this.activeTrack === null && this.trainChatDone && this.quietForeshadowDone) {
      this.postNarrativeHoldAge += dt;
      if (this.tunnelApproachRequested) {
        // Leave ~2.0s peaceful window-watching breath before entering approach
        if (this.postNarrativeHoldAge >= 2.0 && this.routeDist >= 2.1) {
          this.setPhase('approach');
        }
      } else {
        // Show 12s anti-stuck arrow ONLY if player hasn't panned right after narrative finishes
        if (this.totalAge - this.lastWindowPanAt >= 12.0 && this.postNarrativeHoldAge >= 12.0) {
          this.antiStuckHintShown = true;
        }
      }
    }
  }

  private updateApproach(_dt: number): void {
    const t = this.phaseAge;
    this.trainSpeed = 1;
    this.targetLookYaw = 0.88;
    this.antiStuckHintShown = false;

    if (t >= 0.85) {
      this.fireCueOnce('whistle', () => this.cb.onSound?.('train_whistle'));
    }
    if (t >= 2.2) {
      this.setPhase('tunnel');
    }
  }

  private updateTunnel(_dt: number): void {
    const t = this.phaseAge;
    this.trainSpeed = 1;
    if (t >= 2.05) {
      this.setPhase('pig_reveal');
    }
  }

  private updatePigReveal(_dt: number): void {
    const t = this.phaseAge;
    this.trainSpeed = 1;
    this.targetLookYaw = 0.0;

    // 0.8s: Piggy slaps onto exterior glass pane ("啪!") with soggy London ticket in mouth!
    if (t >= 0.8) {
      this.ticketState = 'pig_mouth';
      this.fireCueOnce('pig_slap', () => {
        this.cb.onSound?.('window_slap');
        impulseSquash(this.animPig, -0.2);
      });
    }
    if (t >= 2.2) {
      this.fireCueOnce('heroes_shock', () => this.cb.onSound?.('pop'));
    }
    if (t >= 6.0) {
      this.setPhase('pig_rescue');
    }
  }

  private updatePigRescue(dt: number): void {
    this.trainSpeed = 1;
    if (!this.rescueStarted) {
      this.ticketState = 'pig_mouth';
      return;
    }

    this.rescueAge += dt;
    const t = this.rescueAge;

    // 0.0..0.55s: window sash glides open
    if (t < 0.55) {
      this.sashOpenAmt = Math.min(1, t / 0.45);
      this.ticketState = 'pig_mouth';
    } else if (t < 1.2) {
      // 0.55..1.2s: Piggy tumbles through open window from exterior -> interior!
      this.sashOpenAmt = 1;
      this.ticketState = 'pig_mouth';
    } else if (t < 1.85) {
      // Sash slides shut, Piggy sits on seat/table edge & slaps ticket onto wooden table!
      this.sashOpenAmt = Math.max(0, 1 - (t - 1.2) / 0.4);
      if (t >= 1.55) {
        this.ticketState = 'table';
        this.fireCueOnce('ticket_slap', () => this.cb.onSound?.('ticket_slap'));
      }
    } else if (t < 3.25) {
      // Piggy trots to brass radiator vent & shakes off water droplets -> curls up warm
      this.sashOpenAmt = 0;
      if (t >= 2.25 && t < 2.8 && Math.random() < dt * 16) {
        const hv = this.cabToScreen(TRAIN_LAYOUT.heaterVent.x, TRAIN_LAYOUT.heaterVent.y);
        this.droplets.push({
          x: hv.x + (Math.random() - 0.5) * 18,
          y: hv.y - 28,
          vx: (Math.random() - 0.5) * 95,
          vy: -40 - Math.random() * 65,
          life: 0.45,
        });
      }
      if (t >= 2.65) {
        this.ticketState = 'rabbit_hand';
        this.fireCueOnce('ticket_pick', () => this.cb.onSound?.('glint'));
      }
    } else {
      // 3.25s+: Daxian tucks ticket away, Piggy sleeps cozy by radiator, commit ONCE!
      this.sashOpenAmt = 0;
      this.ticketState = 'collected';
      this.commitPigRescueOnce();
      if (t >= 5.8) {
        this.setPhase('cabin_handoff');
      }
    }
  }

  private commitPigRescueOnce(): void {
    if (this.rescueCommitted) return;
    this.rescueCommitted = true;
    this.pigPresent = true;

    this.progress.swissV55PigPresent = true;
    this.progress.swissV55LondonTicketAcquired = true;
    this.cb.onProgressChange({
      swissV55PigPresent: true,
      swissV55LondonTicketAcquired: true,
    });
    this.cb.onChroniclePatch?.({
      swissPigReunited: true,
      swissLondonTicketAcquired: true,
      swissCakeBoxUnopened: true,
      swissHotDrinksCount: 2,
      swissTalismanMarked: true,
    });
    this.cb.onMoment('出隧道后小红猪叼着伦敦地铁票扒车窗归队');
  }

  private updateCabinHandoff(_dt: number): void {
    this.pigPresent = true;
    this.ticketState = 'collected';
    this.trainSpeed = Math.max(0, 1 - this.phaseAge / HANDOFF.arrive);
    if (this.phaseAge >= HANDOFF.arrive) {
      this.fireCueOnce('handoff_arrive', () => {
        this.cb.onSound?.('train_whistle');
        this.cb.onAmbience?.('none');
      });
    }
  }

  private acceptDuel = (): void => {
    if (this.destroyed || this.handoffCommitted || this.phase !== 'cabin_handoff' || this.phaseAge < HANDOFF.invite) return;
    this.handoffCommitted = true;
    this.cb.onProgressChange({ swissTrainDone: true, swissV55TrainPhase: 'cabin_handoff' });
    this.cb.onComplete();
  };

  private pickTrainFrame(
    v55Key: string,
    v55Idx: number,
    fallbackKey: string,
    fallbackIdx: number
  ): { frames: HTMLImageElement[]; idx: number } {
    const seq = this.v55Frames[v55Key];
    const im = seq?.[Math.floor(v55Idx)];
    if (im && im.complete && im.naturalWidth > 0) {
      return { frames: seq, idx: v55Idx };
    }
    const fb = this.v54Fallback[fallbackKey];
    if (fb) return { frames: fb, idx: fallbackIdx };
    return { frames: seq || [], idx: v55Idx };
  }

  private draw(): void {
    const c = this.ctx;
    const w = this.w;
    const h = this.h;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, w, h);

    const unit = Math.min(w / 390, h / 760, 1.55);

    if (this.phase === 'board' && this.phaseAge < 3.4) {
      this.drawBoardingExterior(unit);
      return;
    }

    if (this.phase === 'cabin_handoff' && this.phaseAge >= HANDOFF.arrive) {
      this.drawArrivalSequence(unit);
      return;
    }

    this.drawCabinInterior(unit);
  }

  private drawBoardingExterior(unit: number): void {
    const c = this.ctx;
    const w = this.w;
    const h = this.h;
    const t = this.phaseAge;

    if (this.imgPlatform.complete && this.imgPlatform.naturalWidth > 0) {
      const s = Math.max(w / this.imgPlatform.naturalWidth, h / this.imgPlatform.naturalHeight);
      const dw = this.imgPlatform.naturalWidth * s;
      const dh = this.imgPlatform.naturalHeight * s;
      c.drawImage(this.imgPlatform, (w - dw) * 0.5, (h - dh) * 0.5, dw, dh);
    } else {
      c.fillStyle = '#182844';
      c.fillRect(0, 0, w, h);
    }

    // Walk left -> check signboard -> board open train door on right
    const walkU = Math.min(1, t / 2.2);
    const doorX = w * 0.72;
    const baseY = h * 0.81;
    const px = w * 0.28 + (doorX - w * 0.28) * walkU;
    const rx = w * 0.16 + (doorX - 38 * unit - w * 0.16) * Math.min(1, Math.max(0, (t - 0.35) / 2.35));

    const rAlpha = t > 2.65 ? Math.max(0, 1 - (t - 2.65) / 0.65) : 1;
    const pAlpha = t > 2.25 ? Math.max(0, 1 - (t - 2.25) / 0.65) : 1;

    const rWalk = this.pickTrainFrame('rabbit_market_b', 6 + Math.floor((t * 5) % 2), 'rabbit_walk', (t * 7) % 8);
    const pWalk = this.pickTrainFrame('penguin_market_b', t < 1.3 ? 7 : 6, 'penguin_walk', (t * 7) % 8);

    drawSmoothSprite(c, rWalk.frames, rWalk.idx, rx, baseY, 136 * unit * (1 - (1 - rAlpha) * 0.25), 0.96, {
      alpha: rAlpha,
      loop: false,
    });
    drawSmoothSprite(c, pWalk.frames, pWalk.idx, px, baseY, 102 * unit * (1 - (1 - pAlpha) * 0.25), 0.96, {
      alpha: pAlpha,
      loop: false,
    });

    const pHasCakeInSprite =
      pWalk.frames === this.v55Frames.penguin_market_b && Math.floor(pWalk.idx) === 7;
    if (pAlpha > 0.1 && !pHasCakeInSprite && this.propCakeBox.complete && this.propCakeBox.naturalWidth > 0) {
      const bw = 42 * unit;
      const bh = (bw * this.propCakeBox.naturalHeight) / this.propCakeBox.naturalWidth;
      c.save();
      c.globalAlpha = pAlpha;
      c.drawImage(this.propCakeBox, px - bw * 0.45, baseY - 56 * unit, bw, bh);
      c.restore();
    }

    // Gentle snow over boarding platform
    c.save();
    c.fillStyle = 'rgba(236, 245, 255, 0.72)';
    for (const s of this.snowExterior) {
      c.beginPath();
      c.arc(((s.x + 1) % 1) * w, s.y * h, s.r * unit, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  private drawCabinLayer(img: HTMLImageElement, g: ReturnType<V55SnowTrain['computeCabinGeometry']>, offsetY = 0, isTable = false, isSash = false): void {
    if (!img.complete || img.naturalWidth === 0) return;
    const c = this.ctx;
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    if (g.mode === 'cover') {
      c.drawImage(img, g.ox, g.oy + offsetY, g.cabW, g.cabH);
      return;
    }
    if (isTable) {
      c.drawImage(img, 0, ih * 0.26, iw, ih * 0.74, g.ox, g.bottomY - g.h3 + offsetY, g.cabW, g.h3);
      return;
    }
    // 3-strip vertical expansion preserving lamp, seat, table, switch & radiator geometry
    if (!isSash) {
      // Extend warm carriage ceiling & floor planks cleanly to fill top/bottom portrait margins
      if (g.topY + offsetY > 0) {
        c.drawImage(img, 0, 0, iw, ih * 0.04, g.ox, 0, g.cabW, g.topY + offsetY + 2);
      }
      const floorEdgeY = g.bottomY + offsetY;
      if (floorEdgeY < this.h) {
        const extH = this.h - floorEdgeY + 6;
        c.save();
        c.translate(0, floorEdgeY - 1);
        c.scale(1, -1);
        c.drawImage(img, 0, ih * 0.93, iw, ih * 0.07, g.ox, -extH, g.cabW, extH);
        c.restore();
        const floorFade = c.createLinearGradient(0, floorEdgeY - 10, 0, this.h);
        floorFade.addColorStop(0, 'rgba(18, 9, 4, 0)');
        floorFade.addColorStop(0.45, 'rgba(14, 7, 3, 0.55)');
        floorFade.addColorStop(1, 'rgba(10, 5, 2, 0.92)');
        c.fillStyle = floorFade;
        c.fillRect(0, floorEdgeY - 10, this.w, this.h - floorEdgeY + 12);
      }
    }
    const midSrcStart = isSash ? 0.26 : 0.21;
    const midSrcSpan = isSash ? 0.08 : 0.05;
    c.drawImage(img, 0, 0, iw, ih * 0.21, g.ox, g.topY + offsetY, g.cabW, g.h1);
    c.drawImage(img, 0, ih * midSrcStart, iw, ih * midSrcSpan, g.ox, g.topY + g.h1 - 1 + offsetY, g.cabW, g.gapH + 2);
    c.drawImage(img, 0, ih * 0.26, iw, ih * 0.74, g.ox, g.bottomY - g.h3 + offsetY, g.cabW, g.h3);
  }

  private drawCabinInterior(unit: number): void {
    const c = this.ctx;
    const w = this.w;
    const h = this.h;
    const g = this.computeCabinGeometry();

    // Rich mahogany carriage backdrop behind extended vertical trim
    const bgGrad = c.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, '#1f1009');
    bgGrad.addColorStop(1, '#120804');
    c.fillStyle = bgGrad;
    c.fillRect(0, 0, w, h);

    // Subtle train vibration harmonic (zero nausea or UI shake!)
    const vibY = this.trainSpeed > 0.05 ? Math.sin(this.totalAge * 17) * 0.6 * this.trainSpeed : 0;

    c.save();
    c.translate(0, vibY);

    // 1. Exterior 3-Layer Parallax Window World clipped to real window cutout
    const { wx, wy, ww, wh } = this.getWindowScreenRect();

    c.save();
    c.beginPath();
    c.rect(wx, wy, ww, wh);
    c.clip();

    this.drawExteriorWindowLayers(wx, wy, ww, wh, unit);

    // Exterior Piggy (MUST be behind cabin glass/frame, outside window!)
    if (this.phase === 'pig_reveal' || (this.phase === 'pig_rescue' && (!this.rescueStarted || this.rescueAge < 0.85))) {
      this.drawExteriorPiggy(wx, wy, ww, wh, unit);
    }

    // Subtle glass reflection synced to interior cabin lamp brightness
    const reflectAlpha = 0.04 + this.lampGlow * 0.14;
    const glassGrad = c.createLinearGradient(wx, wy, wx + ww, wy + wh);
    glassGrad.addColorStop(0, `rgba(255, 224, 174, ${reflectAlpha})`);
    glassGrad.addColorStop(0.5, `rgba(210, 232, 255, ${reflectAlpha * 0.45})`);
    glassGrad.addColorStop(1, `rgba(255, 210, 150, ${reflectAlpha * 0.8})`);
    c.fillStyle = glassGrad;
    c.fillRect(wx, wy, ww, wh);

    // Sliding window sash (physically slides open in S5-06)
    this.drawCabinLayer(this.imgWindowSash, g, -this.sashOpenAmt * wh * 0.46, false, true);

    c.restore();

    // 2. Cabin Interior Frame (lit vs dark crossfade)
    if (this.imgCabinLit.complete && this.imgCabinLit.naturalWidth > 0) {
      this.drawCabinLayer(this.imgCabinLit, g);
      if (this.lampGlow < 0.99 && this.imgCabinDark.complete && this.imgCabinDark.naturalWidth > 0) {
        c.save();
        c.globalAlpha = 1 - this.lampGlow;
        this.drawCabinLayer(this.imgCabinDark, g);
        c.restore();
      }
    } else {
      c.strokeStyle = '#3f2213';
      c.lineWidth = 28 * unit;
      c.strokeRect(wx * 0.5, wy * 0.5, w - wx, h * 0.56);
    }

    // Tunnel soft interior darkness (independent from lampOn!)
    let tunnelAlpha = 0;
    if (this.phase === 'approach' && this.phaseAge > 1.7) {
      tunnelAlpha = Math.min(0.68, ((this.phaseAge - 1.7) / 0.5) * 0.68);
    } else if (this.phase === 'tunnel') {
      tunnelAlpha = 0.72;
    } else if (this.phase === 'pig_reveal' && this.phaseAge < 0.45) {
      tunnelAlpha = Math.max(0, (1 - this.phaseAge / 0.45) * 0.65);
    }

    // 3. Seated Heroes inside cabin seats
    this.drawSeatedHeroes(unit);

    // 4. Foreground Wooden Table + Two Independent Cups + Unopened Cake Box + Wet Ticket
    if (this.imgTableFg.complete && this.imgTableFg.naturalWidth > 0) {
      this.drawCabinLayer(this.imgTableFg, g, 0, true, false);
    } else {
      const tb = this.cabToScreen(TRAIN_LAYOUT.tableCenter.x, TRAIN_LAYOUT.tableCenter.y);
      c.fillStyle = '#5e341c';
      c.beginPath();
      c.roundRect(tb.x - w * 0.16, tb.y - 12 * unit, w * 0.32, 54 * unit, 8);
      c.fill();
    }

    this.drawCabinProps(unit);

    // Interior Piggy (tumbling in S5-06 -> slapping ticket -> shaking droplets -> sleeping by radiator)
    if ((this.phase === 'pig_rescue' && this.rescueStarted && this.rescueAge >= 0.85) || this.phase === 'cabin_handoff') {
      this.drawInteriorPiggy(unit);
    }

    // Soft tunnel shadow layer over cabin interior (retains readable silhouettes, zero blinding strobe)
    if (tunnelAlpha > 0.01) {
      c.fillStyle = `rgba(6, 10, 20, ${tunnelAlpha})`;
      c.fillRect(0, 0, w, h);
    } else if (this.lampGlow < 0.85 && (this.phase === 'pig_reveal' || this.phase === 'pig_rescue')) {
      const starFill = c.createRadialGradient(w * 0.5, wy + wh * 0.5, 10, w * 0.5, wy + wh * 0.5, w * 0.65);
      starFill.addColorStop(0, 'rgba(182, 214, 255, 0.22)');
      starFill.addColorStop(1, 'rgba(120, 165, 225, 0)');
      c.fillStyle = starFill;
      c.fillRect(0, 0, w, h);
    }

    // Subtle breathing glow on interactive targets during FREE_VIEW
    if (this.phase === 'free_view' && this.activeTrack === null) {
      const pulse = 0.22 + 0.16 * Math.sin(this.totalAge * 3.1);
      c.save();
      c.strokeStyle = `rgba(255, 224, 152, ${pulse})`;
      c.lineWidth = 1.6;
      const pCup = this.cabToScreen(TRAIN_LAYOUT.cupDaxian.x, TRAIN_LAYOUT.cupDaxian.y);
      const pCake = this.cabToScreen(TRAIN_LAYOUT.cakeBox.x, TRAIN_LAYOUT.cakeBox.y);
      const pSw = this.cabToScreen(TRAIN_LAYOUT.lightSwitch.x, TRAIN_LAYOUT.lightSwitch.y);
      const pts: Array<[number, number, number]> = [
        [pCup.x, pCup.y, 18 * unit],
        [pCake.x, pCake.y, 24 * unit],
        [pSw.x, pSw.y, 14 * unit],
      ];
      for (const [px, py, rad] of pts) {
        c.beginPath();
        c.arc(px, py, rad, 0, Math.PI * 2);
        c.stroke();
      }
      c.restore();
    }

    c.restore();
  }

  private drawExteriorWindowLayers(
    wx: number,
    wy: number,
    ww: number,
    wh: number,
    unit: number
  ): void {
    const c = this.ctx;
    if (this.phase === 'tunnel') {
      c.fillStyle = '#04060d';
      c.fillRect(wx, wy, ww, wh);
      return;
    }

    const yawPx = this.lookYaw * ww * 0.28;

    // Far Layer (0.12x): Snowy peaks & starry night sky
    this.drawTilingLayer(this.imgFarPeaks, wx, wy, ww, wh, this.routeDist * 0.12 * ww + yawPx * 0.35);

    // Mid Layer (0.42x): Seamless progression Town -> Stone Viaduct -> Snowy Alps
    const midScroll = this.routeDist * 0.42 * ww + yawPx * 0.85;
    if (this.routeDist < 1.15) {
      this.drawTilingLayer(this.imgMidTown, wx, wy, ww, wh, midScroll);
    } else if (this.routeDist < 2.25) {
      this.drawTilingLayer(this.imgMidViaduct, wx, wy, ww, wh, midScroll);
    } else {
      this.drawTilingLayer(this.imgMidAlps, wx, wy, ww, wh, midScroll);
    }

    // Tunnel mouth physically visible ahead on right curve during S5-04!
    if (this.phase === 'approach') {
      const ap = Math.min(1, this.phaseAge / 2.2);
      const scale = 0.72 + ap * 0.65;
      if (this.imgTunnelMouth.complete && this.imgTunnelMouth.naturalWidth > 0) {
        const dw = ww * 1.25 * scale;
        const dh = wh * 1.25 * scale;
        const dx = wx + ww * (0.28 - ap * 0.42) - yawPx * 0.3;
        const dy = wy + (wh - dh) * 0.5;
        c.save();
        c.globalAlpha = Math.min(1, ap * 1.6);
        c.drawImage(this.imgTunnelMouth, dx, dy, dw, dh);
        c.restore();
      }
    }

    // Near Layer (1.25x): Fast passing snow-laden pines & rail fence silhouettes
    if (this.imgFgTrees.complete && this.imgFgTrees.naturalWidth > 0) {
      this.drawTilingLayer(this.imgFgTrees, wx, wy, ww, wh, this.routeDist * 1.25 * ww + yawPx * 1.2);
    }

    // Crisp winter stars / drifting snowflakes outside window
    c.save();
    c.fillStyle = 'rgba(235, 245, 255, 0.65)';
    for (const s of this.snowExterior) {
      c.beginPath();
      c.arc(wx + ((s.x + 1) % 1) * ww, wy + s.y * wh, s.r * unit, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  private seamlessTileCache = new Map<string, HTMLCanvasElement>();

  private getSeamlessTile(img: HTMLImageElement): HTMLCanvasElement | HTMLImageElement {
    const key = img.currentSrc || img.src;
    const cached = this.seamlessTileCache.get(key);
    if (cached && cached.width > 0) return cached;
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    const overlap = Math.min(72, Math.floor(iw * 0.05));
    const tw = iw - overlap;
    if (tw <= 0 || overlap <= 0) return img;
    const oc = document.createElement('canvas');
    oc.width = tw;
    oc.height = ih;
    const octx = oc.getContext('2d');
    if (!octx) return img;
    octx.drawImage(img, 0, 0, tw, ih, 0, 0, tw, ih);
    const patch = document.createElement('canvas');
    patch.width = overlap;
    patch.height = ih;
    const pctx = patch.getContext('2d');
    if (pctx) {
      pctx.drawImage(img, tw, 0, overlap, ih, 0, 0, overlap, ih);
      pctx.globalCompositeOperation = 'destination-out';
      const grad = pctx.createLinearGradient(0, 0, overlap, 0);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(0,0,0,1)');
      pctx.fillStyle = grad;
      pctx.fillRect(0, 0, overlap, ih);
      octx.drawImage(patch, 0, 0);
    }
    this.seamlessTileCache.set(key, oc);
    return oc;
  }

  private drawTilingLayer(
    img: HTMLImageElement,
    wx: number,
    wy: number,
    ww: number,
    wh: number,
    scrollPx: number,
    mirror = false
  ): void {
    if (!img.complete || img.naturalWidth === 0) return;
    const src = mirror ? img : this.getSeamlessTile(img);
    const srcW = src instanceof HTMLCanvasElement ? src.width : img.naturalWidth;
    const srcH = src instanceof HTMLCanvasElement ? src.height : img.naturalHeight;
    const scale = Math.max((ww * 1.35) / srcW, wh / srcH);
    const tileW = srcW * scale;
    const tileH = srcH * scale;
    const y = wy + (wh - tileH) * 0.5;
    const baseIdx = Math.floor(scrollPx / tileW);
    const offset = scrollPx - baseIdx * tileW;
    for (let k = 0; k < 3; k++) {
      const xLeft = wx - offset + k * tileW;
      if (xLeft >= wx + ww) break;
      const idx = baseIdx + k;
      if (mirror && ((idx % 2) + 2) % 2 === 1) {
        this.ctx.save();
        this.ctx.translate(xLeft + tileW, 0);
        this.ctx.scale(-1, 1);
        this.ctx.drawImage(src, 0, y, tileW + 1, tileH);
        this.ctx.restore();
      } else {
        this.ctx.drawImage(src, xLeft, y, tileW + 1, tileH);
      }
    }
  }

  private drawSeatedHeroes(unit: number): void {
    const c = this.ctx;
    const g = this.computeCabinGeometry();
    const rPos = this.cabToScreen(TRAIN_LAYOUT.daxianSeat.x, TRAIN_LAYOUT.daxianSeat.y);
    const pPos = this.cabToScreen(TRAIN_LAYOUT.penguinSeat.x, TRAIN_LAYOUT.penguinSeat.y);
    const rx = rPos.x;
    const ry = rPos.y + 0.013 * g.cabH;
    const px = pPos.x;
    const py = pPos.y;
    const rSize = Math.min(180, g.cabW * 0.34);
    const pSize = Math.min(138, g.cabW * 0.255);

    // Determine Daxian pose
    let rPicked = this.pickTrainFrame('rabbit_train_a', 0, 'rabbit_sit', 0);
    let rFogOpacity = 0;

    if (this.phase === 'board') {
      rPicked = this.pickTrainFrame('rabbit_train_a', 0, 'rabbit_sit', 0);
    } else if (this.activeTrack === 'i1') {
      const t = this.trackAge;
      if (t < 0.75) rPicked = this.pickTrainFrame('rabbit_train_a', 1, 'rabbit_act', 6); // sip cup
      else if (t < 1.5) {
        rPicked = this.pickTrainFrame('rabbit_train_a', 2, 'rabbit_act', 4); // fogged lenses!
        rFogOpacity = 0.85;
      } else if (t < 2.25) rPicked = this.pickTrainFrame('rabbit_train_a', 3, 'rabbit_act', 3); // glasses OFF
      else if (t < 3.35) rPicked = this.pickTrainFrame('rabbit_train_a', 4, 'rabbit_act', 3); // wipe with sleeve
      else rPicked = this.pickTrainFrame('rabbit_train_a', 5, 'rabbit_act', 6); // put glasses back on
    } else if (this.activeTrack === 'i2') {
      rPicked =
        this.trackAge >= 0.8 && this.trackAge < 2.2
          ? this.pickTrainFrame('rabbit_train_a', 6, 'rabbit_act', 4) // reaches & taps penguin wing
          : this.pickTrainFrame('rabbit_train_a', 0, 'rabbit_sit', 0);
    } else if (this.activeTrack === 'i3') {
      rPicked = this.pickTrainFrame('rabbit_train_b', 0, 'rabbit_act', 4); // cat side-eye
    } else if (this.activeTrack === 'i4') {
      rPicked =
        this.trackAge < 0.75
          ? this.pickTrainFrame('rabbit_train_a', 7, 'rabbit_act', 5) // reach toggle switch smirk
          : this.pickTrainFrame('rabbit_train_b', 0, 'rabbit_act', 5);
    } else if (this.activeTrack === 'i5') {
      rPicked = this.pickTrainFrame('rabbit_train_b', 1, 'rabbit_sit', 2); // lean near window gazing quietly
    } else if (this.activeTrack === 'chat') {
      if (this.chatStep === 1) rPicked = this.pickTrainFrame('rabbit_train_b', 0, 'rabbit_act', 4);
      else if (this.chatStep >= 3) rPicked = this.pickTrainFrame('rabbit_train_b', 2, 'rabbit_act', 6);
    } else if (this.phase === 'pig_reveal') {
      const t = this.phaseAge;
      if (t >= 0.8 && t < 2.0) rPicked = this.pickTrainFrame('rabbit_train_b', 3, 'rabbit_act', 4); // stunned freeze!
      else if (t >= 2.0 && t < 2.45) rPicked = this.pickTrainFrame('rabbit_train_b', 4, 'rabbit_act', 6);
      else if (t >= 2.45) rPicked = this.pickTrainFrame('rabbit_train_b', 5, 'rabbit_act', 6); // rabbit laugh!
    } else if (this.phase === 'pig_rescue') {
      if (this.rescueStarted && this.rescueAge >= 2.65 && this.rescueAge < 3.6) {
        rPicked = this.pickTrainFrame('rabbit_train_b', 6, 'rabbit_act', 3); // picking up ticket
      } else if (this.rescueStarted && this.rescueAge >= 3.6) {
        rPicked = this.pickTrainFrame('rabbit_train_b', 7, 'rabbit_act', 6); // warm reunion smile
      } else {
        rPicked = this.pickTrainFrame('rabbit_train_b', 5, 'rabbit_act', 6);
      }
    } else if (this.phase === 'cabin_handoff') {
      rPicked = this.pickTrainFrame('rabbit_train_b', 7, 'rabbit_act', 6);
    }

    drawSmoothSprite(c, rPicked.frames, rPicked.idx, rx, ry, rSize, 0.94, {
      breathPhase: this.animRabbit.breathPhase,
      drawShadow: false,
      loop: false,
    });

    if (rFogOpacity > 0.05) {
      c.save();
      c.fillStyle = `rgba(248, 252, 255, ${rFogOpacity * 0.28})`;
      for (let i = 0; i < 3; i++) {
        const lift = ((this.trackAge * 1.4 + i * 0.3) % 1) * 18 * unit;
        c.beginPath();
        c.arc(rx + (14 + i * 6) * unit, ry - rSize * 0.42 - lift, (4 + i * 1.5) * unit, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }

    // Determine Penguin pose
    let pPicked = this.pickTrainFrame('penguin_train_a', 0, 'penguin_sit', 0);
    let pDropY = 0;

    if (this.activeTrack === 'i2') {
      const t = this.trackAge;
      if (t < 1.0) pPicked = this.pickTrainFrame('penguin_train_a', 1, 'penguin_act', 5); // sneaky wing reach toward cake
      else pPicked = this.pickTrainFrame('penguin_train_a', 2, 'penguin_act', 0); // pull wing back innocent
    } else if (this.activeTrack === 'i3') {
      if (this.i3Count === 1) {
        pPicked =
          this.trackAge < 0.55
            ? this.pickTrainFrame('penguin_train_a', 3, 'penguin_sit', 1)
            : this.pickTrainFrame('penguin_train_a', 4, 'penguin_act', 3); // curled hiccup
      } else {
        pPicked = this.pickTrainFrame('penguin_train_a', 5, 'penguin_sit', 2); // turn & tug scarf over beak
      }
    } else if (this.activeTrack === 'i4' && !this.lampOn) {
      pPicked =
        this.trackAge < 1.35
          ? this.pickTrainFrame('penguin_train_a', 6, 'penguin_act', 2) // startled bolt upright
          : this.pickTrainFrame('penguin_train_a', 7, 'penguin_act', 4); // roll eyes leaning back
    } else if (this.activeTrack === 'chat') {
      if (this.chatStep === 0) pPicked = this.pickTrainFrame('penguin_train_b', 0, 'penguin_act', 0);
      else if (this.chatStep === 2 || this.chatStep === 3) pPicked = this.pickTrainFrame('penguin_train_b', 1, 'penguin_sit', 1); // shoulders sag
      else if (this.chatStep >= 5) pPicked = this.pickTrainFrame('penguin_train_b', 2, 'penguin_act', 7);
    } else if (this.phase === 'pig_reveal') {
      const t = this.phaseAge;
      if (t >= 0.85 && t < 2.0) {
        pPicked = this.pickTrainFrame('penguin_train_b', 3, 'penguin_act', 2); // startled awake!
      } else if (t >= 2.0 && t < 2.8) {
        pPicked = this.pickTrainFrame('penguin_train_b', 4, 'penguin_act', 3); // slide slightly & grab table edge!
        pDropY = -10 * unit;
      } else if (t >= 2.8) {
        pPicked = this.pickTrainFrame('penguin_train_b', 5, 'penguin_act', 6); // point unbelieving at window!
      }
    } else if (this.phase === 'pig_rescue') {
      pPicked =
        this.rescueStarted && this.rescueAge >= 2.0
          ? this.pickTrainFrame('penguin_train_b', 6, 'penguin_act', 6)
          : this.pickTrainFrame('penguin_train_b', 5, 'penguin_act', 6);
    } else if (this.phase === 'cabin_handoff') {
      pPicked = this.pickTrainFrame('penguin_train_b', 7, 'penguin_act', 7);
    }

    drawSmoothSprite(c, pPicked.frames, pPicked.idx, px, py - pDropY, pSize, 0.94, {
      breathPhase: this.animPenguin.breathPhase,
      drawShadow: false,
      loop: false,
    });
  }

  private drawCabinProps(unit: number): void {
    const c = this.ctx;
    const g = this.computeCabinGeometry();
    const drawProp = (im: HTMLImageElement, nx: number, ny: number, widthPx: number, rot = 0) => {
      if (!im.complete || im.naturalWidth === 0) return;
      const pos = this.cabToScreen(nx, ny);
      const heightPx = (widthPx * im.naturalHeight) / im.naturalWidth;
      c.save();
      c.translate(pos.x, pos.y);
      if (rot !== 0) c.rotate(rot);
      c.drawImage(im, -widthPx * 0.5, -heightPx * 0.5, widthPx, heightPx);
      c.restore();
    };

    const cakeW = Math.min(72, Math.max(48 * unit, g.cabW * 0.135));
    const cupW = Math.min(36, Math.max(24 * unit, g.cabW * 0.068));

    // Unopened strawberry cake box sits on center wooden table throughout entire train ride!
    drawProp(this.propCakeBox, TRAIN_LAYOUT.cakeBox.x, TRAIN_LAYOUT.cakeBox.y, cakeW);

    // Two independent mulled wine cups (hide Daxian's table cup cleanly while sipping in rabbit_train_a[1]!)
    const daxianDrinking = this.activeTrack === 'i1' && this.trackAge < 0.78;
    if (!daxianDrinking) {
      drawProp(this.propCup, TRAIN_LAYOUT.cupDaxian.x, TRAIN_LAYOUT.cupDaxian.y, cupW);
    }
    drawProp(this.propCup, TRAIN_LAYOUT.cupPenguin.x, TRAIN_LAYOUT.cupPenguin.y, cupW);

    // London subway ticket visible on table or rising into Daxian's hand in S5-06
    if (this.ticketState === 'table' || this.ticketState === 'rabbit_hand') {
      const u =
        this.ticketState === 'rabbit_hand'
          ? Math.min(1, Math.max(0, (this.rescueAge - 2.65) / 0.65))
          : 0;
      const tx = TRAIN_LAYOUT.ticketTable.x + (TRAIN_LAYOUT.daxianSeat.x + 0.06 - TRAIN_LAYOUT.ticketTable.x) * u;
      const ty = TRAIN_LAYOUT.ticketTable.y + (TRAIN_LAYOUT.daxianSeat.y - 0.13 - TRAIN_LAYOUT.ticketTable.y) * u;
      if (this.propTicket.complete && this.propTicket.naturalWidth > 0) {
        drawProp(this.propTicket, tx, ty, cupW * 1.05, -0.15 + u * 0.2);
      } else {
        const tp = this.cabToScreen(tx, ty);
        c.save();
        c.translate(tp.x, tp.y);
        c.fillStyle = '#f38c38';
        c.fillRect(-14 * unit, -8 * unit, 28 * unit, 16 * unit);
        c.fillStyle = '#fff';
        c.fillRect(-14 * unit, -3 * unit, 28 * unit, 6 * unit);
        c.restore();
      }
    }
  }

  private drawExteriorPiggy(wx: number, wy: number, ww: number, wh: number, unit: number): void {
    const c = this.ctx;
    const t = this.phaseAge;
    let pFrame = 1; // splat pressed against glass holding ticket!
    let px = wx + ww * 0.50;
    let py = wy + wh * 0.56;

    if (this.phase === 'pig_reveal') {
      if (t < 0.8) return;
      const e = t - 0.8;
      if (e < 0.18) {
        // Lunge in from edge!
        const u = e / 0.18;
        px = wx + ww * (0.08 + u * 0.42);
        pFrame = 0;
      } else if (hasKetchupMark(this.progress, this.chronicle) && e >= 0.45 && e < 1.35) {
        // Conditional LA ketchup sniff callback (2 clear sniffs toward Daxian without dropping ticket!)
        pFrame = ((e - 0.45) * 4.5) % 2 < 1 ? 4 : 5;
      } else {
        pFrame = 1 + (Math.floor(e * 4) % 3); // cling wobble
      }
    } else if (this.phase === 'pig_rescue') {
      if (!this.rescueStarted) {
        pFrame = 1 + (Math.floor(this.totalAge * 3.5) % 3);
      } else if (this.rescueAge < 0.55) {
        pFrame = 6; // releasing hooves as sash slides open
      } else {
        // Tumbling inward!
        const u = (this.rescueAge - 0.55) / 0.30;
        pFrame = 7;
        py += u * 34 * unit;
      }
    }

    const pSeq = this.v55Frames.pig_return_a;
    const pigSize = Math.min(165, ww * 0.46, wh * 0.62);
    if (pSeq?.[pFrame]?.complete && pSeq[pFrame].naturalWidth > 0) {
      drawSmoothSprite(c, pSeq, pFrame, px, py, pigSize, 0.52, { drawShadow: false, loop: false });
    } else {
      const fb = this.v54Fallback.pig_window;
      drawSmoothSprite(c, fb, pFrame % 8, px, py, pigSize, 0.52, { drawShadow: false, loop: false });
      // Ensure ticket stays visibly gripped in mouth even in fallback
      if (this.propTicket.complete && this.propTicket.naturalWidth > 0) {
        c.drawImage(this.propTicket, px - 14 * unit, py - 2 * unit, 28 * unit, 18 * unit);
      }
    }
  }

  private drawInteriorPiggy(unit: number): void {
    const c = this.ctx;
    const g = this.computeCabinGeometry();
    const pigSize = Math.min(94, g.cabW * 0.177);
    let pFrame = 7;
    let normX: number = TRAIN_LAYOUT.heaterVent.x;
    let normY: number = TRAIN_LAYOUT.heaterVent.y;

    if (this.phase === 'pig_rescue') {
      const t = this.rescueAge;
      if (t < 1.2) {
        const u = Math.min(1, (t - 0.85) / 0.35);
        normX = 0.50 + u * 0.04;
        normY = 0.48 + u * 0.26;
        pFrame = 0; // mid-tumble landing
      } else if (t < 1.85) {
        normX = 0.52;
        normY = 0.74;
        pFrame = t < 1.55 ? 1 : 2; // sits -> slaps ticket onto table!
      } else if (t < 2.25) {
        const u = (t - 1.85) / 0.4;
        normX = 0.52 + (TRAIN_LAYOUT.heaterVent.x - 0.52) * u;
        normY = 0.74 + (TRAIN_LAYOUT.heaterVent.y - 0.74) * u;
        pFrame = 3; // trots to heater vent without ticket!
      } else if (t < 2.85) {
        pFrame = Math.floor((t - 2.25) * 8) % 2 === 0 ? 4 : 5; // vigorous water shake!
      } else {
        pFrame = t < 3.4 ? 6 : 7; // curls up & sleeps by radiator
      }
    }

    const pos = this.cabToScreen(normX, normY);
    const picked = this.pickTrainFrame('pig_return_b', pFrame, pFrame < 4 ? 'pig_run' : 'pig_sit', pFrame % 8);
    drawSmoothSprite(c, picked.frames, picked.idx, pos.x, pos.y, pigSize, 0.94, {
      breathPhase: this.animPig.breathPhase,
      loop: false,
    });

    // Water shake droplets near heater vent
    c.save();
    c.fillStyle = 'rgba(202, 232, 255, 0.88)';
    for (const d of this.droplets) {
      c.beginPath();
      c.arc(d.x, d.y, 2.2 * unit, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  private drawArrivalSequence(unit: number): void {
    const t = this.phaseAge;
    const reduce = this.reducedMotion.matches;
    const blend = (start: number) => reduce ? 1 : easeShot((t - start) / HANDOFF.fade);
    const c = this.ctx;
    const w = this.w;
    const h = this.h;
    const cover = (img: HTMLImageElement, pinX: number, pinY = 0.5, zoom = 1) => {
      // Always paint a full frame, even on a slow network or a failed asset.
      if (!img.complete || !img.naturalWidth) {
        const gradient = c.createLinearGradient(0, 0, 0, h);
        gradient.addColorStop(0, '#132340');
        gradient.addColorStop(1, '#566d8b');
        c.fillStyle = gradient;
        c.fillRect(0, 0, w, h);
        return null;
      }
      const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight) * zoom;
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      const x = (w - dw) * pinX;
      const y = (h - dh) * pinY;
      c.drawImage(img, x, y, dw, dh);
      return { x, y, dw, dh };
    };
    const layer = (opacity: number, shot: () => void) => {
      if (opacity <= 0) return;
      c.save();
      if (opacity < 1) {
        c.fillStyle = `rgba(15,25,47,${(1 - opacity) * 0.63})`;
        c.fillRect(0, 0, w, h);
      }
      c.globalAlpha = opacity;
      shot();
      c.restore();
    };

    if (t < HANDOFF.platform + HANDOFF.fade) {
      const opacity = blend(HANDOFF.arrive);
      if (opacity < 1) this.drawCabinInterior(unit);
      layer(opacity, () => cover(this.imgExteriorNight, 0.63, 0.55, reduce ? 1 : 1 + Math.min(0.035, (t - HANDOFF.arrive) * 0.02)));
    }

    if (t >= HANDOFF.platform && t < HANDOFF.yard + HANDOFF.fade) {
      layer(blend(HANDOFF.platform), () => {
        const shotAge = t - HANDOFF.platform;
        const g = cover(this.imgPlatform, 0.68);
        const doorX = g ? g.x + g.dw * 0.71 : w * 0.68;
        const doorY = g ? g.y + g.dh * 0.69 : h * 0.67;
        const frontY = Math.min(h * 0.81, doorY + 66 * unit);
        const actors = [
          { name: 'rabbit_walk', delay: 0.22, endX: 0.23, size: 112, face: -1 },
          { name: 'penguin_walk', delay: 0.53, endX: 0.47, size: 96, face: -1 },
          { name: 'pig_run', delay: 0.85, endX: 0.63, size: 63, face: -1 },
        ];
        for (const a of actors) {
          const age = shotAge - a.delay;
          if (age < 0 && !reduce) continue;
          const walk = reduce ? 1 : easeShot(age / 1.48);
          const x = doorX + (w * a.endX - doorX) * walk;
          const y = doorY + (frontY - doorY) * walk;
          const size = a.size * unit * (0.69 + 0.31 * walk);
          const bounce = reduce ? 0 : Math.abs(Math.sin(age * 14)) * 3 * unit * (1 - walk);
          drawSmoothSprite(c, this.v54Fallback[a.name], reduce || walk >= 1 ? 0 : Math.max(0, age) * 13,
            x, y, size, a.name === 'pig_run' ? 0.80 : 0.92, { scaleX: a.face, jumpY: bounce });
          if (a.name === 'penguin_walk' && this.propCakeBox.complete && this.propCakeBox.naturalWidth) {
            const bw = size * 0.32;
            const bh = bw * this.propCakeBox.naturalHeight / this.propCakeBox.naturalWidth;
            c.drawImage(this.propCakeBox, x - bw * 0.63, y - size * 0.33 - bh * 0.5 - bounce, bw, bh);
          }
        }
      });
    }

    if (t >= HANDOFF.yard) {
      layer(blend(HANDOFF.yard), () => {
        const wide = w > h;
        const age = t - HANDOFF.yard;
        cover(this.imgCabinYard, 0.5, wide ? 0 : 0.48, reduce ? 1 : 1.025 - Math.min(0.025, age * 0.018));
        const ground = h * (wide ? 0.65 : 0.62);
        const penX = w * 0.64;
        const setDown = reduce ? 1 : easeShot((age - 0.45) / 0.59);
        drawSmoothSprite(c, this.v54Fallback.rabbit_walk, 0, w * 0.33, ground, 124 * unit, 0.92);
        drawSmoothSprite(c, this.v54Fallback.penguin_act, setDown >= 1 ? 6 : 0, penX, ground - 8 * unit, 108 * unit, 0.92, { scaleX: -1 });
        drawSmoothSprite(c, this.v54Fallback.pig_run, 0, w * 0.49, ground + 16 * unit, 64 * unit, 0.80);
        if (this.propCakeBox.complete && this.propCakeBox.naturalWidth) {
          const bw = 31 * unit;
          const bh = bw * this.propCakeBox.naturalHeight / this.propCakeBox.naturalWidth;
          const x = penX + (-19 + 53 * setDown) * unit;
          const y = ground + (-49 + 52 * setDown) * unit;
          c.drawImage(this.propCakeBox, x - bw / 2, y - bh, bw, bh);
        }
      });
    }

    c.fillStyle = 'rgba(235, 246, 255, 0.58)';
    for (const s of this.snowExterior) {
      c.beginPath();
      c.arc(((s.x + 1) % 1) * w, (reduce ? (s.r * 7.123) % 1 : s.y) * h, s.r * unit, 0, Math.PI * 2);
      c.fill();
    }
  }

  private renderHotspots(): void {
    const mode =
      this.phase === 'free_view'
        ? 'free'
        : this.phase === 'pig_rescue' && !this.rescueStarted
          ? 'rescue'
          : 'none';
    const natW = this.imgCabinLit.naturalWidth || 0;
    const key = `${mode}_${this.antiStuckHintShown ? 1 : 0}_${this.quietForeshadowDone ? 1 : 0}_${this.w}x${this.h}_${natW}`;
    if (key === this.lastHotspotsKey) return;
    this.lastHotspotsKey = key;

    if (mode === 'none') {
      this.hotspotsEl.innerHTML = '';
      return;
    }

    const win = this.getWindowScreenRect();
    const toPctX = (x: number) => ((x / Math.max(1, this.w)) * 100);
    const toPctY = (y: number) => ((y / Math.max(1, this.h)) * 100);

    if (mode === 'rescue') {
      this.hotspotsEl.innerHTML = `
        <button
          type="button"
          class="v55-hotspot v55-hotspot-window"
          id="v55RescueWindowBtn"
          aria-label="轻点车窗，把小红猪放进来"
          style="left:${toPctX(win.wx).toFixed(1)}%;top:${toPctY(win.wy).toFixed(1)}%;width:${toPctX(win.ww).toFixed(1)}%;height:${toPctY(win.wh).toFixed(1)}%;"
        ></button>
      `;
      this.hotspotsEl.querySelector('#v55RescueWindowBtn')?.addEventListener('click', () => this.triggerPigRescue());
      return;
    }

    const cup = this.cabToScreen(TRAIN_LAYOUT.cupDaxian.x, TRAIN_LAYOUT.cupDaxian.y);
    const cake = this.cabToScreen(TRAIN_LAYOUT.cakeBox.x, TRAIN_LAYOUT.cakeBox.y);
    const pen = this.cabToScreen(TRAIN_LAYOUT.penguinSeat.x, TRAIN_LAYOUT.penguinSeat.y - 0.14);
    const sw = this.cabToScreen(TRAIN_LAYOUT.lightSwitch.x, TRAIN_LAYOUT.lightSwitch.y);

    const cupL = toPctX(cup.x) - 6;
    const cupT = toPctY(cup.y) - 6;
    const cakeL = toPctX(cake.x) - 7;
    const cakeT = toPctY(cake.y) - 6;
    const penL = Math.max(0, Math.min(78, toPctX(pen.x) - 11));
    const penT = Math.max(8, Math.min(76, toPctY(pen.y) - 12));
    const swL = Math.max(0, Math.min(89, toPctX(sw.x) - 5.5));
    const swT = Math.max(6, Math.min(85, toPctY(sw.y) - 5.5));
    const sillL = toPctX(win.wx + win.ww * 0.08);
    const sillW = toPctX(win.ww * 0.84);
    const sillT = toPctY(win.wy + win.wh) - 4.5;

    this.hotspotsEl.innerHTML = `
      <button type="button" class="v55-hotspot" data-act="i1" aria-label="大仙的热红酒杯" style="left:${cupL.toFixed(1)}%;top:${cupT.toFixed(1)}%;width:12%;height:12%;"></button>
      <button type="button" class="v55-hotspot" data-act="i2" aria-label="未开封的草莓蛋糕盒" style="left:${cakeL.toFixed(1)}%;top:${cakeT.toFixed(1)}%;width:14%;height:12%;"></button>
      <button type="button" class="v55-hotspot" data-act="i3" aria-label="打瞌睡的谭企鹅" style="left:${penL.toFixed(1)}%;top:${penT.toFixed(1)}%;width:22%;height:24%;"></button>
      <button type="button" class="v55-hotspot" data-act="i4" aria-label="车厢顶灯开关" style="left:${swL.toFixed(1)}%;top:${swT.toFixed(1)}%;width:11%;height:11%;"></button>
      ${
        !this.quietForeshadowDone
          ? `<button type="button" class="v55-hotspot" data-act="i5" aria-label="车厢窗台" style="left:${sillL.toFixed(1)}%;top:${sillT.toFixed(1)}%;width:${sillW.toFixed(1)}%;height:9%;"></button>`
          : ''
      }
      <button type="button" class="v55-look-arrow is-left" id="v55LookLeftBtn" aria-label="向左看窗外">‹</button>
      <button type="button" class="v55-look-arrow is-right ${this.antiStuckHintShown ? 'is-guiding' : ''}" id="v55LookRightBtn" aria-label="向右看前方雪山">›</button>
    `;

    this.hotspotsEl.querySelectorAll<HTMLButtonElement>('[data-act]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const act = btn.dataset.act as 'i1' | 'i2' | 'i3' | 'i4' | 'i5' | undefined;
        if (act) this.triggerInteraction(act);
      });
    });

    this.hotspotsEl.querySelector('#v55LookLeftBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.adjustLookYaw(-0.45);
    });
    this.hotspotsEl.querySelector('#v55LookRightBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.adjustLookYaw(0.85);
    });
  }

  private renderUi(): void {
    let html = '';

    if (this.phase === 'free_view') {
      if (this.activeTrack === 'i1' && !this.i1Seen) {
        html = `<div class="v55-dialogue-dock"><p class="v55-line"><strong>大仙：</strong>热乎。就是喝一口，眼镜直接起雾。</p></div>`;
      } else if (this.activeTrack === 'i2' && !this.i2Seen) {
        if (this.trackAge < 3.4) {
          html = `<div class="v55-dialogue-dock"><p class="v55-line"><strong>大仙：</strong>别惦记了，刚不是说好留到山顶木屋再开盒？</p></div>`;
        } else {
          html = `<div class="v55-dialogue-dock"><p class="v55-line"><strong>谭企鹅：</strong>我就闻闻香味，真不偷吃。</p></div>`;
        }
      } else if (this.activeTrack === 'i3') {
        if (this.i3Count === 1) {
          html = `<div class="v55-dialogue-dock"><p class="v55-line"><strong>谭企鹅：</strong>嗝……手机热点还开着呢……直播没断……</p></div>`;
        } else if (this.i3Count === 2) {
          html = `<div class="v55-dialogue-dock"><p class="v55-line"><strong>谭企鹅：</strong>到山顶叫我一声，别把我落车上……</p></div>`;
        }
      } else if (this.activeTrack === 'i4' && !this.i4Seen && !this.lampOn) {
        if (this.trackAge < 3.4) {
          html = `<div class="v55-dialogue-dock"><p class="v55-line"><strong>谭企鹅：</strong>哎，进隧道了？……大仙你关灯干嘛。</p></div>`;
        } else {
          html = `<div class="v55-dialogue-dock"><p class="v55-line"><strong>大仙：</strong>关灯看窗外雪山更清楚嘛。</p></div>`;
        }
      } else if (this.activeTrack === 'i5') {
        html = `<div class="v55-dialogue-dock"><p class="v55-line"><strong>大仙：</strong>奇怪，蛋糕放这儿半天了，居然没人偷吃。</p></div>`;
      } else if (this.activeTrack === 'chat') {
        if (this.chatStep === 0) {
          html = `<div class="v55-dialogue-dock"><p class="v55-line"><strong>谭企鹅：</strong>怎么样，坐火车是不是比传送稳多了，这次没走错吧？</p></div>`;
        } else if (this.chatStep === 1) {
          html = `<div class="v55-dialogue-dock"><p class="v55-line"><strong>大仙：</strong>废话，火车又不是你开的。</p></div>`;
        } else if (this.chatStep === 2) {
          html = `<div class="v55-dialogue-dock"><p class="v55-line"><strong>谭企鹅：</strong>……</p></div>`;
        } else if (this.chatStep === 3) {
          // 2.0s pure silent snow-mountain viewing beat!
          html = '';
        } else if (this.chatStep === 4) {
          html = `<div class="v55-dialogue-dock"><p class="v55-line"><strong>大仙：</strong>冬天雪山也挺好看，不过还是有点想看这里春天开花的样子。</p></div>`;
        } else if (this.chatStep >= 5) {
          html = `<div class="v55-dialogue-dock"><p class="v55-line"><strong>谭企鹅：</strong>花开的时候啊……行，我记住了。</p></div>`;
        }
      } else if (this.antiStuckHintShown) {
        html = `<div class="v55-soft-hint" id="v55TrainSwipeHint">向右划动车窗，看看前方雪山。</div>`;
      }
    } else if (this.phase === 'pig_reveal') {
      // Strictly NO dialogue between 0.0 and 2.2s so Piggy + London ticket register cleanly!
      if (this.phaseAge >= 2.2 && this.phaseAge < 4.0) {
        html = `<div class="v55-dialogue-dock"><p class="v55-line"><strong>大仙：</strong>哇去！窗外那是小红猪？！</p></div>`;
      } else if (this.phaseAge >= 4.0) {
        html = `<div class="v55-dialogue-dock"><p class="v55-line"><strong>谭企鹅：</strong>坏了！咱俩把它落在伦敦了！</p></div>`;
      }
    } else if (this.phase === 'pig_rescue') {
      if (!this.rescueStarted) {
        html = `
          <div class="v55-dialogue-dock">
            <p class="v55-line"><strong>大仙：</strong>先开窗！它还叼着张车票呢！</p>
            <div class="v55-inline-tip">轻点车窗，把小红猪放进来</div>
          </div>
        `;
      } else if (this.rescueAge >= 2.65) {
        html = `
          <div class="v55-dialogue-dock">
            <p class="v55-line"><strong>大仙：</strong>还真是伦敦的车票……辛苦了，第一口蛋糕给你。</p>
          </div>
        `;
      }
    } else if (this.phase === 'cabin_handoff') {
      const t = this.phaseAge;
      const label = t < HANDOFF.platform ? '雪国列车' : t < HANDOFF.yard ? '阿尔卑斯 · 终点站' : '阿尔卑斯 · 木屋前';
      if (label !== this.handoffLabel) {
        this.handoffLabel = label;
        const pill = this.stageEl.querySelector('.v55-live-pill');
        if (pill?.lastChild) pill.lastChild.textContent = `户外直播 · ${label}`;
        this.canvas.setAttribute('aria-label', label);
      }
      if (t < HANDOFF.arrive) {
        html = `<div class="v55-dialogue-dock"><p class="v55-line"><strong>谭企鹅：</strong>到站了！我数数，一、二、三。这回齐了。</p></div>`;
      } else if (t >= HANDOFF.platform && t < HANDOFF.yard) {
        html = `<div class="v55-dialogue-dock"><p class="v55-line"><strong>大仙：</strong>顺着灯走，前面那间就是木屋。</p></div>`;
      } else if (t >= HANDOFF.invite) {
        html = `<div class="v55-dialogue-dock has-cta">
          <p class="v55-line"><strong>谭企鹅：</strong>蛋糕先放这儿。进屋烤火前，敢不敢先来场雪仗？</p>
          <div class="v55-actions-row"><button type="button" id="v55AcceptDuel" class="v55-cta-btn">接下雪仗挑战</button></div>
        </div>`;
      }
    }

    this.uiEl.dataset.track = this.activeTrack ?? '';
    this.uiEl.dataset.phase = this.phase;

    if (html === this.lastUiHtml) return;
    this.lastUiHtml = html;
    this.uiEl.innerHTML = html;
    this.uiEl.querySelector('#v55AcceptDuel')?.addEventListener('click', this.acceptDuel);
  }

  public destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.resize);
  }
}
