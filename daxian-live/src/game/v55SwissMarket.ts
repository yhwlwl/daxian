import { sceneReady } from './sceneReady';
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
  MARKET_LAYOUT,
  V55_ASSETS,
  loadImageSafe,
  loadV55Frames,
} from './v55AssetManifest';
import {
  V55TalismanAssets,
  drawV55Talisman,
  hasBalloonMark,
  hasKetchupMark,
} from './v55TalismanRenderer';
import { BroadcastChronicle, BroadcastStats, V4StoryProgress } from '../types';

export type MarketPhase =
  | 'arrive'
  | 'order'
  | 'reject'
  | 'translate'
  | 'guess'
  | 'wrong_a'
  | 'wrong_b'
  | 'correct'
  | 'handoff'
  | 'board_walk';

export type GuessCandidate = 'sausage' | 'scarf' | 'nutcracker';

export interface SwissMarketCallbacks {
  onSound?: (
    sfx:
      | 'boing'
      | 'glint'
      | 'magic'
      | 'coin'
      | 'paper_slap'
      | 'cup_clink'
      | 'pop'
      | 'wood'
  ) => void;
  onAmbience?: (mode: 'none' | 'market' | 'train' | 'train_tunnel') => void;
  onProgressChange: (patch: Partial<V4StoryProgress>) => void;
  onChroniclePatch?: (patch: Partial<BroadcastChronicle>) => void;
  onMoment: (moment: string) => void;
  onComplete: () => void;
}

interface SnowParticle {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
}

interface SteamPuff {
  x: number;
  y: number;
  vy: number;
  r: number;
  age: number;
  maxAge: number;
}

interface Passerby {
  x: number;
  dir: 1 | -1;
  speed: number;
  scale: number;
  tint: string;
}

const V55_MARKET_SPRITES: Record<string, number> = {
  vendor_a: 8,
  vendor_b: 8,
  npc_sausage: 4,
  npc_scarf: 4,
  npc_nutcracker: 4,
  rabbit_market_a: 8,
  rabbit_market_b: 8,
  penguin_market_a: 8,
  penguin_market_b: 8,
};

const V54_FALLBACK_FOLDERS = [
  'rabbit_landing',
  'rabbit_walk',
  'rabbit_act',
  'penguin_landing',
  'penguin_walk',
  'penguin_act',
] as const;

export class V55SwissMarket {
  private host: HTMLElement;
  private stageEl: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private hotspotsEl: HTMLElement;
  private uiEl: HTMLElement;
  private progress: V4StoryProgress;
  private stats: BroadcastStats;
  private chronicle: BroadcastChronicle;
  private cb: SwissMarketCallbacks;

  private phase: MarketPhase;
  private phaseAge = 0;
  private totalAge = 0;
  private stepIdx = 0;
  private stepAge = 0;
  private lastTs = 0;
  private rafId = 0;
  private destroyed = false;
  private loader = new AbortController();

  // Responsive viewport
  private w = 390;
  private h = 844;
  private dpr = 1;

  // Continuous single-stage camera pan (-1 = sausage, 0 = scarf/center, +1 = nutcracker)
  private cameraPan = 0;
  private targetPan = 0;
  private pointerDrag: { id: number; startX: number; lastX: number; moved: boolean } | null = null;

  // Observation & idle tracking
  private activeObserveTarget: GuessCandidate | null = null;
  private observePulseAge = 0;
  private hasInteractedInGuess = false;
  private guessIdleSeconds = 0;
  private showIdleHint = false;
  private guessLocked = false;
  private boardClicked = false;
  private rewardCommitted = false;

  // Prop causality states (object permanence)
  private cashState: 'hidden' | 'penguin_hand' | 'counter' | 'vendor_hand' = 'hidden';
  private cakeInCase = true;
  private cakeOnCounter = false;
  private cakeInPenguinArms = false;
  private kettleState: 'stove' | 'vendor_jolt' | 'pouring' = 'stove';
  private cupsDeliveredCount = 0; // 0 -> 1 -> 2
  private cupsOnTrayForWalk = false;
  private talismanOnCounter = false;
  private wineDropProgress = -1; // -1 inactive, 0..1 falling from cup rim onto talisman
  private swissMarkProgress = 0; // 0..1 cinnamon ring & edge frost expansion

  // Audio-cue once flags per sub-beat
  private firedCues = new Set<string>();

  // 60 FPS character spring/stride states
  private animRabbit: ActorAnimState = createActorState(0.26, 0, 1, 0);
  private animPenguin: ActorAnimState = createActorState(0.66, 0, 1, 1.3);
  private animVendor: ActorAnimState = createActorState(0.54, 0, 1, 2.2);

  // Environment particles
  private snow: SnowParticle[] = [];
  private steamPuffs: SteamPuff[] = [];
  private passers: Passerby[] = [];

  // Visual assets
  private imgStreetBg: HTMLImageElement;
  private imgCounterFg: HTMLImageElement;
  private imgEavesFg: HTMLImageElement;
  private propCashFront: HTMLImageElement;
  private propCashBack: HTMLImageElement;
  private propKettle: HTMLImageElement;
  private propCup: HTMLImageElement;
  private propCakeBox: HTMLImageElement;
  private propCoaster: HTMLImageElement;
  private v55Frames: Record<string, HTMLImageElement[]>;
  private v54Fallback: Record<string, HTMLImageElement[]>;
  private talismanAssets: V55TalismanAssets;

  private lastUiHtml = '';
  private lastHotspotsKey = '';

  constructor(
    host: HTMLElement,
    progress: V4StoryProgress,
    stats: BroadcastStats,
    chronicle: BroadcastChronicle,
    cb: SwissMarketCallbacks
  ) {
    this.host = host;
    this.progress = progress;
    this.stats = stats;
    this.chronicle = chronicle;
    this.cb = cb;

    this.talismanAssets = new V55TalismanAssets(chronicle, stats);

    // Determine safe entry/restore checkpoint
    if (progress.swissV55MarketResolved && !progress.swissV55TrainBoarded) {
      this.phase = 'handoff';
      this.stepIdx = 2; // Ready to click "捧着热红酒上车" without re-committing reward
      this.rewardCommitted = true;
      this.cakeInCase = false;
      this.cakeOnCounter = false;
      this.cakeInPenguinArms = true;
      this.cupsDeliveredCount = 2;
      this.talismanOnCounter = false;
      this.swissMarkProgress = 1;
      this.animRabbit.x = 0.26;
      this.animPenguin.x = 0.66;
    } else if (progress.swissV55MarketPhase === 'guess') {
      this.phase = 'guess';
      this.talismanOnCounter = true;
      this.animRabbit.x = 0.26;
      this.animPenguin.x = 0.66;
    } else {
      this.phase = 'arrive';
      this.animRabbit.x = 0.18;
      this.animPenguin.x = 0.30;
    }

    host.innerHTML = `
      <div class="v55-stage v55-market-stage">
        <canvas class="v55-canvas" tabindex="0" aria-label="瑞士圣诞市集连续舞台"></canvas>
        <div class="v55-top-status">
          <span class="v55-live-pill"><span class="v55-live-dot"></span>户外直播 · 瑞士圣诞市集</span>
        </div>
        <div class="v55-hotspots-layer" id="v55MarketHotspots"></div>
        <div class="v55-ui-layer" id="v55MarketUi"></div>
      </div>
    `;

    this.stageEl = host.querySelector('.v55-market-stage')!;
    this.canvas = host.querySelector('.v55-canvas')!;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('V5.5 Market 2D context unavailable');
    this.ctx = ctx;
    this.hotspotsEl = host.querySelector('#v55MarketHotspots')!;
    this.uiEl = host.querySelector('#v55MarketUi')!;

    this.imgStreetBg = loadImageSafe(V55_ASSETS.market.streetBg, V55_ASSETS.fallback.marketBg);
    this.imgCounterFg = loadImageSafe(V55_ASSETS.market.counterFg);
    this.imgEavesFg = loadImageSafe(V55_ASSETS.market.eavesFg);

    this.propCashFront = loadImageSafe(V55_ASSETS.props.cashFront);
    this.propCashBack = loadImageSafe(V55_ASSETS.props.cashBack);
    this.propKettle = loadImageSafe(V55_ASSETS.props.wineKettle);
    this.propCup = loadImageSafe(V55_ASSETS.props.mulledWineCup);
    this.propCakeBox = loadImageSafe(V55_ASSETS.props.cakeBox, V55_ASSETS.fallback.cakeWhole);
    this.propCoaster = loadImageSafe(V55_ASSETS.props.cupCoaster);

    this.v55Frames = loadV55Frames(V55_MARKET_SPRITES);
    this.v54Fallback = loadV54Frames(V54_FALLBACK_FOLDERS);

    this.initParticles();
    this.resize();

    if (!this.progress.swissLanded) {
      this.progress.swissLanded = true;
      this.cb.onProgressChange({
        swissLanded: true,
        swissV55Stage: 'market',
        swissV55MarketPhase: this.phase === 'guess' ? 'guess' : 'arrive',
      });
    }

    const required = [
      this.imgStreetBg, this.imgCounterFg, this.imgEavesFg, this.propKettle, this.propCakeBox,
      ...this.v55Frames.vendor_a, ...this.v55Frames.rabbit_market_a, ...this.v55Frames.penguin_market_a,
      this.v55Frames.npc_scarf[0], this.v55Frames.npc_sausage[0], this.v55Frames.npc_nutcracker[0],
    ];
    void sceneReady(this.stageEl, required, '瑞士的圣诞市集正在亮灯……', this.loader.signal, () => {
      this.bindEvents();
      this.resize();
      this.cb.onAmbience?.('market');
      this.renderHotspots();
      this.renderUi();
      this.lastTs = performance.now();
      this.rafId = requestAnimationFrame(this.loop);
    });
  }

  private initParticles(): void {
    for (let i = 0; i < 44; i++) {
      this.snow.push({
        x: Math.random(),
        y: Math.random(),
        r: 1.0 + Math.random() * 1.9,
        vx: -0.015 - Math.random() * 0.025,
        vy: 0.035 + Math.random() * 0.045,
      });
    }
    this.passers = [];
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.resize);

    this.stageEl.addEventListener('pointerdown', (e) => {
      if (this.phase !== 'guess' || this.guessLocked) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('.v55-dialogue-dock') || target?.closest('.v55-mute-btn')) return;
      this.pointerDrag = { id: e.pointerId, startX: e.clientX, lastX: e.clientX, moved: false };
    });

    this.stageEl.addEventListener('pointermove', (e) => {
      if (!this.pointerDrag || this.pointerDrag.id !== e.pointerId) return;
      if (this.phase !== 'guess' || this.guessLocked) return;
      const dxTotal = e.clientX - this.pointerDrag.startX;
      const dxStep = e.clientX - this.pointerDrag.lastX;
      this.pointerDrag.lastX = e.clientX;
      if (Math.abs(dxTotal) > 10) {
        this.pointerDrag.moved = true;
        this.registerGuessInteraction();
        this.targetPan = Math.max(-1, Math.min(1, this.targetPan - (dxStep / Math.max(200, this.w)) * 2.1));
      }
    });

    const handleUp = (e: PointerEvent) => {
      if (!this.pointerDrag || this.pointerDrag.id !== e.pointerId) return;
      const wasClick = !this.pointerDrag.moved;
      this.pointerDrag = null;
      if (wasClick && this.phase === 'guess' && !this.guessLocked) {
        const target = e.target as HTMLElement | null;
        if (target?.closest('[data-obs]')) return;
        const rect = this.canvas.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / Math.max(1, rect.width);
        const ny = (e.clientY - rect.top) / Math.max(1, rect.height);
        this.handleCanvasTapInGuess(nx, ny);
      }
    };

    this.stageEl.addEventListener('pointerup', handleUp);
    this.stageEl.addEventListener('pointercancel', handleUp);

    this.canvas.addEventListener('keydown', (e) => {
      if (this.phase !== 'guess' || this.guessLocked) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this.focusStall(this.targetPan > 0.35 ? 'scarf' : 'sausage');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        this.focusStall(this.targetPan < -0.35 ? 'scarf' : 'nutcracker');
      }
    });
  }

  private resize = (): void => {
    const rect = this.canvas.getBoundingClientRect();
    this.w = Math.max(1, Math.round(rect.width));
    this.h = Math.max(1, Math.round(rect.height));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
  };

  private registerGuessInteraction(): void {
    this.hasInteractedInGuess = true;
    if (this.showIdleHint) {
      this.showIdleHint = false;
      this.renderUi();
    }
  }

  private handleCanvasTapInGuess(nx: number, ny: number): void {
    // Allow tapping any of the 3 across-street stalls in upper-mid street region
    if (ny < 0.14 || ny > 0.62) return;
    const hit = this.resolveHitStallAtScreenX(nx);
    if (hit) {
      this.focusStall(hit);
    }
  }

  private resolveHitStallAtScreenX(screenNormX: number): GuessCandidate | null {
    const bgSpan = this.getStreetLayout().bgWidth;
    const panShift = this.cameraPan * Math.max(0, (bgSpan - this.w) * 0.5);
    const worldX = (screenNormX * this.w - (this.w - bgSpan) * 0.5 + panShift) / Math.max(1, bgSpan);
    const stalls: Array<{ id: GuessCandidate; x: number }> = [
      { id: 'sausage', x: MARKET_LAYOUT.stalls.sausage.xNorm },
      { id: 'scarf', x: MARKET_LAYOUT.stalls.scarf.xNorm },
      { id: 'nutcracker', x: MARKET_LAYOUT.stalls.nutcracker.xNorm },
    ];
    let best: { id: GuessCandidate; dist: number } | null = null;
    for (const s of stalls) {
      const d = Math.abs(worldX - s.x);
      if (d < 0.18 && (!best || d < best.dist)) {
        best = { id: s.id, dist: d };
      }
    }
    return best ? best.id : null;
  }

  public focusStall(target: GuessCandidate): void {
    if (this.phase !== 'guess' || this.guessLocked) return;
    this.registerGuessInteraction();
    this.targetPan = MARKET_LAYOUT.stalls[target].pan;
    this.activeObserveTarget = target;
    this.observePulseAge = 0;
    this.cb.onSound?.('wood');
  }

  private setPhase(next: MarketPhase, stepIdx = 0): void {
    this.phase = next;
    this.phaseAge = 0;
    this.stepIdx = stepIdx;
    this.stepAge = 0;
    this.firedCues.clear();

    if (next === 'guess') {
      this.guessLocked = false;
      this.talismanOnCounter = true;
      this.kettleState = 'stove';
      this.cashState = 'hidden';
      this.cb.onProgressChange({ swissV55MarketPhase: 'guess' });
    } else if (next === 'order') {
      this.cb.onProgressChange({ swissV55MarketPhase: 'order' });
    } else if (next === 'reject') {
      this.cb.onProgressChange({ swissV55MarketPhase: 'reject' });
    } else if (next === 'translate') {
      this.cb.onProgressChange({ swissV55MarketPhase: 'translate' });
    } else if (next === 'handoff') {
      this.cb.onProgressChange({ swissV55MarketPhase: 'handoff' });
    } else if (next === 'board_walk') {
      this.cb.onProgressChange({ swissV55MarketPhase: 'board_walk' });
    }
    this.renderHotspots();
    this.renderUi();
  }

  private fireCueOnce(key: string, fn: () => void): void {
    if (this.firedCues.has(key)) return;
    this.firedCues.add(key);
    fn();
  }

  private loop = (now: number): void => {
    if (this.destroyed) return;
    const elapsedDt = document.hidden ? 0 : Math.min(0.25, Math.max(0, (now - this.lastTs) / 1000));
    this.lastTs = now;

    this.update(elapsedDt);
    this.draw();
    this.renderHotspots();
    this.renderUi();

    this.rafId = requestAnimationFrame(this.loop);
  };

  private guessLift = 0;
  private update(dt: number): void {
    this.guessLift += ((this.phase === 'guess' ? 1 : 0) - this.guessLift) * Math.min(1, dt * 9);
    const springDt = Math.min(0.05, dt);
    this.totalAge += dt;
    this.phaseAge += dt;
    this.stepAge += dt;

    // Smooth camera pan
    this.cameraPan += (this.targetPan - this.cameraPan) * Math.min(1, dt * 6.5);

    // Snow & steam ambience particles
    for (const f of this.snow) {
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      if (f.y > 0.96) {
        f.y = -0.02;
        f.x = Math.random() * 1.15;
      }
      if (f.x < -0.05) f.x = 1.05;
    }

    if (Math.random() < dt * 7.5) {
      this.steamPuffs.push({
        x: 0.41 + (Math.random() - 0.5) * 0.03,
        y: MARKET_LAYOUT.counterLineYRatio - 0.035,
        vy: -0.035 - Math.random() * 0.02,
        r: 4 + Math.random() * 5,
        age: 0,
        maxAge: 1.4 + Math.random() * 0.7,
      });
    }
    for (let i = this.steamPuffs.length - 1; i >= 0; i--) {
      const p = this.steamPuffs[i];
      p.age += dt;
      p.y += p.vy * dt;
      p.x += Math.sin(this.totalAge * 2 + i) * 0.006 * dt;
      if (p.age >= p.maxAge) this.steamPuffs.splice(i, 1);
    }

    for (const pb of this.passers) {
      pb.x += pb.dir * pb.speed * dt;
      if (pb.x > 0.88) pb.dir = -1;
      if (pb.x < 0.12) pb.dir = 1;
    }

    stepActorSpring(this.animRabbit, springDt, 1, 0);
    stepActorSpring(this.animPenguin, springDt, 1, 0);
    stepActorSpring(this.animVendor, springDt, 1, 0);

    // Phase choreography state machine (animation-driven transitions)
    if (this.phase === 'arrive') {
      this.updateArrive(dt);
    } else if (this.phase === 'order') {
      this.updateOrder(dt);
    } else if (this.phase === 'reject') {
      this.updateReject(dt);
    } else if (this.phase === 'translate') {
      this.updateTranslate(dt);
    } else if (this.phase === 'guess') {
      this.updateGuess(dt);
    } else if (this.phase === 'wrong_a') {
      this.updateWrongA(dt);
    } else if (this.phase === 'wrong_b') {
      this.updateWrongB(dt);
    } else if (this.phase === 'correct') {
      this.updateCorrect(dt);
    } else if (this.phase === 'handoff') {
      this.updateHandoff(dt);
    } else if (this.phase === 'board_walk') {
      this.updateBoardWalk(dt);
    }
  }

  private updateArrive(dt: number): void {
    const t = this.phaseAge;
    this.targetPan = 0;
    this.fireCueOnce('arrive_magic', () => this.cb.onSound?.('magic'));

    if (t < 1.35) {
      // Emerging out of portal onto open snowy cobblestones in front of counter
      const u = Math.max(0, Math.min(1, (t - 0.25) / 1.0));
      this.animRabbit.x = 0.18 + u * 0.08;
      this.animPenguin.x = 0.30 + u * 0.14;
      advanceStride(this.animRabbit, 110, dt);
      advanceStride(this.animPenguin, 140, dt);
      if (t > 1.1) {
        this.fireCueOnce('land_squash', () => {
          impulseSquash(this.animRabbit, -0.15);
          impulseSquash(this.animPenguin, -0.15);
        });
      }
    } else if (t < 3.0) {
      // Shiver / shake off snow -> Daxian adjusts glasses -> eyes light up at hot wine steam
      this.animRabbit.x = 0.26;
      this.animPenguin.x = 0.44;
      if (t >= 2.0) {
        this.fireCueOnce('arrive_glint', () => this.cb.onSound?.('glint'));
      }
    } else {
      // Penguin puffs belly and walks up right side of counter while Daxian says first line
      const u = Math.min(1, (t - 3.0) / 1.15);
      this.animPenguin.x = 0.44 + u * 0.22;
      if (u < 1) advanceStride(this.animPenguin, 140, dt);
      if (t >= 6.6) {
        this.setPhase('order', 0);
      }
    }
  }

  private updateOrder(dt: number): void {
    this.animRabbit.x = 0.26;
    this.animPenguin.x = 0.66;
    const t = this.phaseAge;

    if (t < 1.6) {
      this.cashState = 'hidden';
    } else if (t < 2.5) {
      // Penguin reaches inside scarf pocket (no cash visible yet)
      this.cashState = 'hidden';
    } else if (t < 3.3) {
      // Penguin pulls out novelty cash stack
      this.cashState = 'penguin_hand';
    } else if (t < 4.6) {
      // Slap cash onto wooden counter!
      this.cashState = 'counter';
      this.fireCueOnce('cash_slap', () => {
        this.cb.onSound?.('paper_slap');
        impulseSquash(this.animPenguin, -0.12);
      });
    } else {
      void dt;
      this.setPhase('reject', 0);
    }
  }

  private updateReject(_dt: number): void {
    const t = this.phaseAge;
    if (t < 1.5) {
      // Vendor picks up cash and inspects front & back
      this.cashState = 'vendor_hand';
    } else if (t < 3.5) {
      // 2.0s SILENT awkward air: cash back on counter, puzzled vendor, blinking penguin, squinting Daxian
      this.cashState = 'counter';
      if (!this.progress.swissV55PaymentRejected) {
        this.progress.swissV55PaymentRejected = true;
        this.cb.onProgressChange({ swissV55PaymentRejected: true });
      }
    } else if (t < 6.9) {
      // Step 1: Daxian whispers: "……你拿咱直播间的道具钞在瑞士买单？"
      this.stepIdx = 1;
    } else if (t < 10.1) {
      // Step 2: Penguin steps half-step forward taking command: "别慌，钱不行还能靠手艺——看我操作。"
      this.stepIdx = 2;
      const u = Math.min(1, (t - 6.9) / 0.8);
      this.animPenguin.x = 0.66 + u * 0.03;
    } else {
      this.setPhase('translate', 0);
    }
  }

  private updateTranslate(_dt: number): void {
    const t = this.phaseAge;
    this.animPenguin.x = 0.69;
    if (t < 4.0) {
      // Step 0: Penguin pitches divination for cake
      this.stepIdx = 0;
      this.cashState = 'counter';
    } else if (t < 8.2) {
      // Step 1: Swiss vendor explicitly sets the challenge question!
      this.stepIdx = 1;
      this.cashState = 'counter';
    } else if (t < 12.2) {
      // Step 2: Penguin turns & translates the rule cleanly + reclaims cash back into scarf
      this.stepIdx = 2;
      this.cashState = t < 10.6 ? 'penguin_hand' : 'hidden';
    } else {
      // Step 3: Daxian strikes Master pose & accepts challenge -> CTA stays until clicked
      this.stepIdx = 3;
      this.cashState = 'hidden';
      this.fireCueOnce('master_glint', () => this.cb.onSound?.('glint'));
    }
  }

  private updateGuess(dt: number): void {
    this.animRabbit.x = 0.26;
    this.animPenguin.x = 0.66;
    this.talismanOnCounter = true;

    if (this.activeObserveTarget) {
      this.observePulseAge += dt;
      if (this.observePulseAge > 3.2) {
        this.activeObserveTarget = null;
      }
    }

    if (!this.hasInteractedInGuess && !this.showIdleHint) {
      this.guessIdleSeconds += dt;
      if (this.guessIdleSeconds >= 10.0) {
        this.showIdleHint = true;
      }
    }
  }

  private updateWrongA(_dt: number): void {
    const t = this.phaseAge;
    this.targetPan = MARKET_LAYOUT.stalls.sausage.pan;
    if (t < 1.4) {
      this.kettleState = 'vendor_jolt';
      this.fireCueOnce('kettle_jolt', () => this.cb.onSound?.('cup_clink'));
    } else if (t < 5.2) {
      this.kettleState = 'stove';
      this.stepIdx = 1;
    } else if (t < 9.0) {
      this.kettleState = 'stove';
      this.stepIdx = 2;
    } else {
      this.targetPan = 0;
      this.setPhase('guess');
    }
  }

  private updateWrongB(_dt: number): void {
    const t = this.phaseAge;
    this.targetPan = MARKET_LAYOUT.stalls.nutcracker.pan;
    if (t < 1.4) {
      this.stepIdx = 0; // Vendor looks -> Grandpa deadpan polishes -> Vendor wry chuckle
    } else if (t < 5.2) {
      this.stepIdx = 1;
      this.fireCueOnce('wrongb_glint', () => this.cb.onSound?.('glint'));
    } else if (t < 8.8) {
      this.stepIdx = 2;
    } else {
      this.targetPan = 0;
      this.setPhase('guess');
    }
  }

  private updateCorrect(_dt: number): void {
    const t = this.phaseAge;
    this.targetPan = 0;
    if (t < 3.6) {
      // Beat 0: freeze -> wave deny -> glance at scarf girl -> bright red blush -> shhh!
      this.stepIdx = 0;
      if (t > 2.4) this.fireCueOnce('correct_pop', () => this.cb.onSound?.('pop'));
    } else if (t < 7.4) {
      // Beat 1: Daxian "看吧，卦象从不骗人。祝你早日把围巾买下来。"
      this.stepIdx = 1;
      // Vendor begins taking cake box out of glass case -> onto counter
      if (t > 5.0) {
        this.cakeInCase = false;
        this.cakeOnCounter = true;
      }
    } else if (t < 11.4) {
      // Beat 2: Vendor pours two hot cups -> Penguin hugs cake box for summit cabin
      this.stepIdx = 2;
      this.kettleState = t < 8.8 ? 'pouring' : 'stove';
      if (t > 8.3 && this.cupsDeliveredCount < 1) {
        this.cupsDeliveredCount = 1;
        this.cb.onSound?.('cup_clink');
      }
      if (t > 9.1 && this.cupsDeliveredCount < 2) {
        this.cupsDeliveredCount = 2;
        this.cb.onSound?.('cup_clink');
      }
      if (t > 9.4) {
        this.cakeOnCounter = false;
        this.cakeInPenguinArms = true;
      }
    } else {
      this.kettleState = 'stove';
      this.setPhase('handoff', 0);
    }
  }

  private updateHandoff(_dt: number): void {
    const t = this.phaseAge;
    this.cakeInCase = false;
    this.cakeOnCounter = false;
    this.cakeInPenguinArms = true;
    this.cupsDeliveredCount = 2;

    if (this.stepIdx >= 2) {
      // Restored at post-market checkpoint
      this.talismanOnCounter = false;
      this.wineDropProgress = -1;
      this.swissMarkProgress = 1;
      return;
    }

    if (t < 1.1) {
      // Wine droplet arcs off cup rim right onto talisman on counter
      this.talismanOnCounter = true;
      this.wineDropProgress = Math.min(1, t / 0.8);
      if (t >= 0.8) {
        this.fireCueOnce('drop_mark', () => this.cb.onSound?.('glint'));
        this.swissMarkProgress = Math.min(1, (t - 0.8) / 0.7);
      }
    } else if (t < 2.2) {
      this.wineDropProgress = -1;
      this.swissMarkProgress = 1;
      // Daxian picks up talisman, inspects it, tucks into robe, cups warm drink
      this.talismanOnCounter = t < 1.7;
    } else if (t < 5.6) {
      this.talismanOnCounter = false;
      this.swissMarkProgress = 1;
      this.stepIdx = 1; // Daxian: "这趟买卖划算。不过这次怎么过去？"
    } else {
      this.stepIdx = 2; // Penguin: "坐火车，前面就是雪国列车。放心，这次不用我认路。" -> show CTA
      this.commitMarketRewardsOnce();
    }
  }

  private commitMarketRewardsOnce(): void {
    if (this.rewardCommitted) return;
    this.rewardCommitted = true;

    this.progress.swissV55MarketResolved = true;
    this.progress.swissV55CakeBoxAcquired = true;
    this.progress.swissV55HotDrinksCount = 2;
    this.progress.swissV55TalismanMarked = true;
    this.progress.swissV55PigPresent = false;
    this.progress.swissBargainDone = true;
    this.progress.swissSnowglobeDone = true;

    this.cb.onProgressChange({
      swissV55MarketResolved: true,
      swissV55CakeBoxAcquired: true,
      swissV55HotDrinksCount: 2,
      swissV55TalismanMarked: true,
      swissV55PigPresent: false,
      swissBargainDone: true,
      swissSnowglobeDone: true,
    });
    this.cb.onChroniclePatch?.({
      swissCakeBoxUnopened: true,
      swissHotDrinksCount: 2,
      swissTalismanMarked: true,
      swissPigReunited: false,
    });
    this.cb.onMoment('瑞士圣诞市集猜中摊主心事，换到两杯热红酒和未开封草莓蛋糕');
  }

  private updateBoardWalk(dt: number): void {
    const t = this.phaseAge;
    this.targetPan = Math.min(1, t * 0.65);
    this.cupsOnTrayForWalk = true;
    this.animRabbit.x = 0.26 + t * 0.22;
    this.animPenguin.x = 0.66 + t * 0.16;
    advanceStride(this.animRabbit, 155, dt);
    advanceStride(this.animPenguin, 155, dt);

    if (t >= 2.5) {
      this.cb.onProgressChange({
        swissV55Stage: 'train',
        swissV55TrainBoarded: true,
        swissV55TrainPhase: 'board',
        swissTrackPhase: 'departed',
      });
      this.cb.onComplete();
    }
  }

  private selectGuess(candidate: GuessCandidate): void {
    if (this.phase !== 'guess' || this.guessLocked) return;
    this.guessLocked = true;
    this.registerGuessInteraction();

    const history = [...(this.progress.swissV55GuessHistory || []), candidate];
    this.progress.swissV55GuessHistory = history;
    this.cb.onProgressChange({ swissV55GuessHistory: history });

    if (candidate === 'sausage') {
      this.cb.onSound?.('boing');
      this.setPhase('wrong_a', 0);
    } else if (candidate === 'nutcracker') {
      this.cb.onSound?.('boing');
      this.setPhase('wrong_b', 0);
    } else {
      this.cb.onSound?.('magic');
      this.setPhase('correct', 0);
    }
  }

  private getStreetLayout(): { bgWidth: number; bgHeight: number; bgLeft: number; bgTop: number } {
    const imgW = this.imgStreetBg.naturalWidth || 1600;
    const imgH = this.imgStreetBg.naturalHeight || 900;
    const scale = Math.max((this.w * 1.48) / imgW, this.h / imgH);
    const bgWidth = imgW * scale;
    const bgHeight = imgH * scale;
    const maxPanPx = Math.max(0, (bgWidth - this.w) * 0.5);
    const bgLeft = (this.w - bgWidth) * 0.5 - this.cameraPan * maxPanPx;
    const bgTop = (this.h - bgHeight) * 0.42;
    return { bgWidth, bgHeight, bgLeft, bgTop };
  }

  private pickMarketFrame(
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

    const layout = this.getStreetLayout();
    const unit = Math.min(w / 390, h / 760, 1.55);

    // Layer 0: Continuous single-stage Swiss market street backdrop
    if (this.imgStreetBg.complete && this.imgStreetBg.naturalWidth > 0) {
      c.drawImage(this.imgStreetBg, layout.bgLeft, layout.bgTop, layout.bgWidth, layout.bgHeight);
    } else {
      const grad = c.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#0f203b');
      grad.addColorStop(0.55, '#1d3659');
      grad.addColorStop(1, '#31445d');
      c.fillStyle = grad;
      c.fillRect(0, 0, w, h);
    }

    // Cold blue alpine winter ambient wash vs warm stall glow
    c.fillStyle = 'rgba(15, 29, 54, 0.14)';
    c.fillRect(0, 0, w, h);

    // Layer 1: Subtle background pedestrians (non-interactive)
    const streetY = layout.bgTop + layout.bgHeight * 0.56;
    for (const pb of this.passers) {
      const px = layout.bgLeft + pb.x * layout.bgWidth;
      const py = streetY + 4 * unit;
      c.save();
      c.fillStyle = pb.tint;
      c.beginPath();
      c.ellipse(px, py - 24 * unit * pb.scale, 6.5 * unit * pb.scale, 13 * unit * pb.scale, 0, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.arc(px, py - 41 * unit * pb.scale, 5.2 * unit * pb.scale, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    // Layer 2: Three across-street fixed-location NPCs & independent ambient stall actions
    this.drawAcrossStreetNpcs(layout, unit);

    // During board_walk the foreground dessert stall stays anchored in world space and exits left cleanly as camera pans to the station
    const maxPanPx = Math.max(0, (layout.bgWidth - w) * 0.5);
    const isWalkingAway = this.phase === 'board_walk';
    const fgPanShift = isWalkingAway
      ? -this.cameraPan * Math.max(w * 1.18, maxPanPx * 1.15)
      : -this.cameraPan * Math.min(48, w * 0.08);
    const heroPanShift = isWalkingAway ? 0 : fgPanShift;
    const counterY = h * MARKET_LAYOUT.counterLineYRatio;
    const wide = w > h * 1.2;
    const heroBaseY = h * MARKET_LAYOUT.heroBaselineRatio -
      (wide ? 0 : this.guessLift * Math.max(38, 134 - h * .09));

    const hasCounterImg = this.imgCounterFg.complete && this.imgCounterFg.naturalWidth > 0;
    const cw = hasCounterImg
      ? Math.min(h * 1.06, w * 1.06, Math.max(w * 0.96, h * 0.90))
      : w * 0.88;
    const ch = hasCounterImg
      ? (cw * this.imgCounterFg.naturalHeight) / this.imgCounterFg.naturalWidth
      : 92 * unit;
    const counterLeft = (w - cw) * 0.5 + fgPanShift;
    const counterTop = hasCounterImg ? counterY - ch * 0.625 : counterY;

    // Layer 3: Swiss Vendor behind counter
    const vendorX = hasCounterImg ? counterLeft + cw * 0.415 : w * 0.54 + fgPanShift;
    const vendorY = hasCounterImg ? counterY + 12 * unit : counterY + 28 * unit;
    const vendorSize = hasCounterImg ? Math.min(200 * unit, ch * 0.88) : 196 * unit;
    this.drawVendor(vendorX, vendorY, vendorSize);

    // Layer 3.8: Unopened cake box resting INSIDE real transparent glass display case
    if (hasCounterImg && this.cakeInCase && this.propCakeBox.complete && this.propCakeBox.naturalWidth > 0) {
      const bw = cw * 0.21;
      const bh = (bw * this.propCakeBox.naturalHeight) / this.propCakeBox.naturalWidth;
      c.drawImage(this.propCakeBox, counterLeft + cw * 0.70 - bw * 0.5, counterTop + ch * 0.48 - bh * 0.5, bw, bh);
    }

    // Layer 4: Foreground counter + glass display case + real object-permanence props
    if (hasCounterImg) {
      c.drawImage(this.imgCounterFg, counterLeft, counterTop, cw, ch);
    } else {
      // Clean warm wood counter fallback if counter image still loading
      c.fillStyle = '#5a341c';
      c.fillRect(counterLeft, counterTop, cw, ch);
      c.fillStyle = '#8b542f';
      c.fillRect(w * 0.04 + fgPanShift, counterY - 8 * unit, w * 0.92, 16 * unit);
    }

    // Rising steam from mulled-wine pot on counter
    for (const st of this.steamPuffs) {
      const p = st.age / st.maxAge;
      const sx = hasCounterImg
        ? counterLeft + cw * 0.175 + (st.x - 0.41) * cw * 1.4
        : w * st.x + fgPanShift;
      const sy = hasCounterImg
        ? counterTop + ch * 0.28 + (st.y - (MARKET_LAYOUT.counterLineYRatio - 0.035)) * h
        : h * st.y;
      c.save();
      c.globalAlpha = (1 - p) * 0.34;
      c.fillStyle = '#fff3dc';
      c.beginPath();
      c.arc(sx, sy, st.r * (1 + p * 0.9) * unit, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    // Props resting on tabletop / fallback display case
    this.drawCounterProps(counterLeft, counterTop, cw, ch, counterY, hasCounterImg, unit);

    // Layer 4.5: Golden portal iris during S4-01 arrival only
    if (this.phase === 'arrive' && this.phaseAge < 1.65) {
      const pop =
        this.phaseAge < 0.45
          ? this.phaseAge / 0.45
          : this.phaseAge > 1.15
            ? Math.max(0, 1 - (this.phaseAge - 1.15) / 0.5)
            : 1;
      if (pop > 0.01) {
        c.save();
        const px = w * 0.23;
        const py = heroBaseY - 72 * unit;
        c.shadowColor = '#ffd889';
        c.shadowBlur = 22 * pop;
        c.fillStyle = 'rgba(255, 198, 95, 0.42)';
        c.beginPath();
        c.ellipse(px, py, 34 * unit * pop, 78 * unit * pop, 0, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = '#ffefbe';
        c.lineWidth = 3.2 * unit;
        c.stroke();
        c.restore();
      }
    }

    // Layer 5: Daxian & Tan Penguin in front of counter (strictly NO Red Piggy!)
    this.drawHeroes(heroPanShift, counterY, heroBaseY, unit);

    // Layer 6: Foreground chalet eaves & fine winter snow (avoid covering text/faces)
    if (this.imgEavesFg.complete && this.imgEavesFg.naturalWidth > 0) {
      const ew = Math.max(w * 1.05, 520);
      const eh = (ew * this.imgEavesFg.naturalHeight) / this.imgEavesFg.naturalWidth;
      c.drawImage(this.imgEavesFg, (w - ew) * 0.5 + fgPanShift * 1.12, -4, ew, eh);
    }

    c.save();
    c.fillStyle = 'rgba(235, 245, 255, 0.72)';
    for (const f of this.snow) {
      c.beginPath();
      c.arc(f.x * w, f.y * h, f.r * unit, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  private drawAcrossStreetNpcs(
    layout: { bgWidth: number; bgHeight: number; bgLeft: number; bgTop: number },
    unit: number
  ): void {
    const c = this.ctx;
    const npcSize = Math.min(this.h * .16, Math.max(76, Math.min(132, layout.bgWidth * 0.083)));
    const shelf = (x: number, y: number) => {
      c.save();
      c.translate(x, y - npcSize * .13);
      c.scale(npcSize, npcSize);
      const oak = c.createLinearGradient(0, 0, 0, .125);
      oak.addColorStop(0, '#f7c18c');
      oak.addColorStop(.12, '#9c5635');
      oak.addColorStop(.35, '#44251b');
      oak.addColorStop(.52, '#8c4e2f');
      oak.addColorStop(1, '#502a1a');
      c.fillStyle = oak;
      c.beginPath();
      c.roundRect(-.55, 0, 1.1, .14, .024);
      c.fill();
      c.fillStyle = '#e0a568';
      for (const k of [-.46,.46]) {
        c.beginPath();
        c.arc(k,.082,.012,0,2*Math.PI);
        c.fill();
      }
      c.restore();
    };

    // 1. Sausage Uncle (left)
    const sx = layout.bgLeft + layout.bgWidth * MARKET_LAYOUT.stalls.sausage.xNorm;
    const sy = layout.bgTop + layout.bgHeight * MARKET_LAYOUT.stalls.sausage.yNorm;
    // Ambient sausage grill steam
    c.save();
    for (let i = 0; i < 3; i++) {
      const p = ((this.totalAge * 0.45 + i * 0.33) % 1);
      c.globalAlpha = (1 - p) * 0.25;
      c.fillStyle = '#f2f4f8';
      c.beginPath();
      c.arc(sx + (i - 1) * 10 * unit, sy - npcSize * 0.35 - p * 30 * unit, (5 + p * 6) * unit, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
    let sFrame = (this.totalAge * 1.1) % 2;
    if (this.phase === 'wrong_a') sFrame = this.phaseAge > 1.2 ? 3 : 2;
    else if (this.activeObserveTarget === 'sausage' && this.observePulseAge < 2.8) {
      sFrame = this.observePulseAge < 1.3 ? 1 : 2;
    }
    drawSmoothSprite(c, this.v55Frames.npc_sausage, sFrame, sx, sy, npcSize, 0.96, { loop: false });

    // 2. Scarf Girl (center)
    const gx = layout.bgLeft + layout.bgWidth * MARKET_LAYOUT.stalls.scarf.xNorm;
    const gy = layout.bgTop + layout.bgHeight * MARKET_LAYOUT.stalls.scarf.yNorm;
    let gFrame = (this.totalAge * 1.4) % 2;
    if (this.phase === 'correct') {
      gFrame = this.phaseAge < 1.6 ? 2 : 3;
    } else if (this.activeObserveTarget === 'scarf' && this.observePulseAge < 2.8) {
      gFrame = this.observePulseAge < 1.0 ? 1 : this.observePulseAge < 2.2 ? 2 : 3;
    }
    drawSmoothSprite(c, this.v55Frames.npc_scarf, gFrame, gx, gy, npcSize, 0.96, { loop: false });

    shelf(gx, gy);

    // 3. Nutcracker Grandpa (right)
    const nx = layout.bgLeft + layout.bgWidth * MARKET_LAYOUT.stalls.nutcracker.xNorm;
    const ny = layout.bgTop + layout.bgHeight * MARKET_LAYOUT.stalls.nutcracker.yNorm;
    // Gentle cabinet glass glint
    const glintX = nx + Math.sin(this.totalAge * 1.2) * 14 * unit;
    c.save();
    c.globalAlpha = 0.22 + 0.14 * Math.sin(this.totalAge * 2.4);
    c.strokeStyle = '#d8f0ff';
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(glintX - 8 * unit, ny - 22 * unit);
    c.lineTo(glintX + 4 * unit, ny - 44 * unit);
    c.stroke();
    c.restore();

    let nFrame = (this.totalAge * 1.0) % 2;
    if (this.phase === 'wrong_b') nFrame = 3;
    else if (this.activeObserveTarget === 'nutcracker' && this.observePulseAge < 2.8) {
      nFrame = this.observePulseAge < 1.1 ? 1 : 2;
    }
    drawSmoothSprite(c, this.v55Frames.npc_nutcracker, nFrame, nx, ny, npcSize, 0.96, { loop: false });
    shelf(nx, ny);
  }

  private drawVendor(vx: number, vy: number, size: number): void {
    let sheet = 'vendor_a';
    let idx = 0;

    if (this.phase === 'reject') {
      idx = this.phaseAge < 1.5 ? 1 : 1;
    } else if (this.phase === 'translate') {
      idx = this.phaseAge < 4.0 ? 1 : 2;
    } else if (this.phase === 'guess') {
      if (this.activeObserveTarget === 'sausage' && this.observePulseAge < 2.8) {
        idx = 3; // slight frown waving smoke
      } else if (this.activeObserveTarget === 'scarf' && this.observePulseAge < 3.0) {
        idx = this.observePulseAge < 1.7 ? 4 : 5; // half-beat linger + pause, then look down
      } else if (this.activeObserveTarget === 'nutcracker' && this.observePulseAge < 2.8) {
        idx = 6; // polite nod + clock glance
      } else {
        idx = 0;
      }
    } else if (this.phase === 'wrong_a') {
      if (this.phaseAge < 1.2) {
        sheet = 'vendor_a';
        idx = 7; // kettle jolt!
      } else {
        sheet = 'vendor_b';
        idx = 0; // arms crossed strong X refusal
      }
    } else if (this.phase === 'wrong_b') {
      sheet = 'vendor_b';
      idx = 1; // wry helpless chuckle waving hand
    } else if (this.phase === 'correct') {
      sheet = 'vendor_b';
      const t = this.phaseAge;
      if (t < 0.7) idx = 2; // freeze
      else if (t < 1.4) idx = 3; // hasty wave denial
      else if (t < 2.15) idx = 4; // involuntary glance across street
      else if (t < 3.0) idx = 5; // bright rosy cheeks & ears!
      else if (t < 4.2) idx = 6; // shhh! secret grin
      else idx = 7; // happily handing over cake & pouring cups
    } else if (this.phase === 'handoff' || this.phase === 'board_walk') {
      sheet = 'vendor_b';
      idx = 7;
    }

    drawSmoothSprite(this.ctx, this.v55Frames[sheet], idx, vx, vy, size, 0.98, {
      breathPhase: this.animVendor.breathPhase,
      drawShadow: false,
      loop: false,
    });
  }

  private drawCounterProps(
    counterLeft: number,
    _counterTop: number,
    cw: number,
    ch: number,
    counterY: number,
    hasCounterImg: boolean,
    unit: number
  ): void {
    const c = this.ctx;
    const drawProp = (im: HTMLImageElement, x: number, y: number, wPx: number, rot = 0, alpha = 1) => {
      if (!im.complete || im.naturalWidth === 0) return;
      const hPx = (wPx * im.naturalHeight) / im.naturalWidth;
      c.save();
      c.globalAlpha = alpha;
      c.translate(x, y);
      if (rot !== 0) c.rotate(rot);
      c.drawImage(im, -wPx * 0.5, -hPx * 0.5, wPx, hPx);
      c.restore();
    };

    // 1. Strawberry cake box: fallback glass showcase when imgCounterFg missing -> counter tabletop when removed
    if (!hasCounterImg && this.cakeInCase) {
      drawProp(this.propCakeBox, counterLeft + cw * 0.72, counterY - 26 * unit, 54 * unit);
      c.save();
      c.strokeStyle = 'rgba(216, 240, 255, 0.45)';
      c.fillStyle = 'rgba(204, 232, 255, 0.14)';
      c.lineWidth = 1.4;
      c.beginPath();
      c.roundRect(counterLeft + cw * 0.72 - 38 * unit, counterY - 58 * unit, 76 * unit, 56 * unit, 8 * unit);
      c.fill();
      c.stroke();
      c.restore();
    } else if (this.cakeOnCounter) {
      drawProp(this.propCakeBox, counterLeft + cw * 0.56, counterY - ch * 0.05, Math.max(54 * unit, cw * 0.18));
    }

    // 2. Kettle pouring or resting beside pot
    if (this.kettleState === 'pouring') {
      drawProp(this.propKettle, counterLeft + cw * 0.35, counterY - ch * 0.14, Math.max(46 * unit, cw * 0.14), 0.35);
    } else if (this.kettleState === 'stove') {
      drawProp(this.propKettle, counterLeft + cw * 0.28, counterY - ch * 0.05, Math.max(42 * unit, cw * 0.12));
    }

    // 3. Two independent mulled wine cups on counter
    const cupX1 = counterLeft + cw * 0.34;
    const cupX2 = counterLeft + cw * 0.44;
    if (this.cupsDeliveredCount >= 1 && !this.cupsOnTrayForWalk) {
      drawProp(this.propCoaster, cupX1, counterY + 2 * unit, 34 * unit);
      drawProp(this.propCup, cupX1, counterY - 9 * unit, 28 * unit);
    }
    if (this.cupsDeliveredCount >= 2 && !this.cupsOnTrayForWalk) {
      drawProp(this.propCoaster, cupX2, counterY + 2 * unit, 34 * unit);
      drawProp(this.propCup, cupX2, counterY - 9 * unit, 28 * unit);
    }

    // 4. Vulgar cash stack on counter or flipped by vendor
    if (this.cashState === 'counter') {
      drawProp(this.propCashFront, counterLeft + cw * 0.46, counterY - 2 * unit, 40 * unit, -0.08);
    } else if (this.cashState === 'vendor_hand') {
      const flipBack = Math.floor(this.phaseAge * 3) % 2 === 1;
      drawProp(flipBack ? this.propCashBack : this.propCashFront, counterLeft + cw * 0.48, counterY - 46 * unit, 38 * unit, 0.12);
    }

    // 5. Daxian's talisman placed cleanly on her side of the counter
    if (this.talismanOnCounter) {
      const tx = counterLeft + cw * 0.24;
      const ty = counterY - 4 * unit;
      drawV55Talisman(
        c,
        this.talismanAssets,
        {
          customUrl: this.talismanAssets.customUrl,
          hasKetchup: hasKetchupMark(this.progress, this.chronicle),
          hasBalloon: hasBalloonMark(this.progress, this.chronicle),
          hasWindCrease:
            (this.chronicle.laTalismanOutcome || this.progress.laTalismanOutcome) === 'caught_clean',
          hasLondonDamp: true,
          swissMarkProgress: this.swissMarkProgress,
        },
        tx,
        ty,
        26 * unit,
        38 * unit,
        -0.06
      );

      // Visible amber wine droplet falling from cup rim onto talisman in S4-06!
      if (this.wineDropProgress >= 0 && this.wineDropProgress < 1) {
        const startX = counterLeft + cw * 0.33;
        const startY = counterY - 20 * unit;
        const u = this.wineDropProgress;
        const dx = startX + (tx + 4 * unit - startX) * u;
        const dy = startY + (ty + 5 * unit - startY) * (u * u) - Math.sin(u * Math.PI) * 14 * unit;
        c.save();
        c.fillStyle = 'rgba(182, 56, 30, 0.92)';
        c.beginPath();
        c.arc(dx, dy, 3.4 * unit, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
    }
  }

  private drawHeroes(fgPanShift: number, _counterY: number, heroBaseY: number, unit: number): void {
    const c = this.ctx;
    const rx = this.w * this.animRabbit.x + fgPanShift * 0.7;
    const px = this.w * this.animPenguin.x + fgPanShift * 0.7;
    const rSize = 152 * unit;
    const pSize = 114 * unit;

    // Pick Daxian frame
    let rPicked = this.pickMarketFrame('rabbit_market_a', 2, 'rabbit_act', 0);
    if (this.phase === 'arrive') {
      const t = this.phaseAge;
      if (t < 1.3) rPicked = this.pickMarketFrame('rabbit_market_a', 0, 'rabbit_landing', 1);
      else if (t < 2.2) rPicked = this.pickMarketFrame('rabbit_market_a', 1, 'rabbit_landing', 4);
      else if (t < 3.0) rPicked = this.pickMarketFrame('rabbit_market_a', 2, 'rabbit_act', 3);
      else rPicked = this.pickMarketFrame('rabbit_market_a', 3, 'rabbit_act', 6);
    } else if (this.phase === 'order') {
      rPicked = this.pickMarketFrame('rabbit_market_a', 3, 'rabbit_act', 7);
    } else if (this.phase === 'reject') {
      rPicked =
        this.phaseAge < 3.5
          ? this.pickMarketFrame('rabbit_market_a', 4, 'rabbit_act', 4)
          : this.pickMarketFrame('rabbit_market_a', 5, 'rabbit_act', 5);
    } else if (this.phase === 'translate') {
      rPicked =
        this.phaseAge < 12.2
          ? this.pickMarketFrame('rabbit_market_a', 4, 'rabbit_act', 4)
          : this.pickMarketFrame('rabbit_market_a', 6, 'rabbit_act', 1);
    } else if (this.phase === 'guess') {
      rPicked = this.pickMarketFrame('rabbit_market_a', 7, 'rabbit_act', 0);
    } else if (this.phase === 'wrong_a') {
      rPicked = this.pickMarketFrame('rabbit_market_b', 0, 'rabbit_act', 5);
    } else if (this.phase === 'wrong_b') {
      rPicked = this.pickMarketFrame('rabbit_market_b', 1, 'rabbit_act', 3);
    } else if (this.phase === 'correct') {
      rPicked =
        this.phaseAge < 7.2
          ? this.pickMarketFrame('rabbit_market_b', 2, 'rabbit_act', 6)
          : this.pickMarketFrame('rabbit_market_b', 3, 'rabbit_act', 7);
    } else if (this.phase === 'handoff') {
      rPicked =
        this.phaseAge < 2.2 && this.stepIdx < 2
          ? this.pickMarketFrame('rabbit_market_b', 4, 'rabbit_act', 3)
          : this.pickMarketFrame('rabbit_market_b', 5, 'rabbit_act', 6);
    } else if (this.phase === 'board_walk') {
      rPicked = this.pickMarketFrame('rabbit_market_b', 6 + Math.floor((this.phaseAge * 5) % 2), 'rabbit_walk', (this.phaseAge * 7) % 8);
    }

    drawSmoothSprite(c, rPicked.frames, rPicked.idx, rx, heroBaseY, rSize, 0.96, {
      breathPhase: this.animRabbit.breathPhase,
      squash: this.animRabbit.squash,
      loop: false,
    });

    // When Daxian examines talisman closely in S4-06 before pocketing
    if (this.phase === 'handoff' && this.stepIdx < 2 && this.phaseAge >= 1.7 && this.phaseAge < 2.35) {
      drawV55Talisman(
        c,
        this.talismanAssets,
        {
          customUrl: this.talismanAssets.customUrl,
          hasKetchup: hasKetchupMark(this.progress, this.chronicle),
          hasBalloon: hasBalloonMark(this.progress, this.chronicle),
          hasWindCrease:
            (this.chronicle.laTalismanOutcome || this.progress.laTalismanOutcome) === 'caught_clean',
          hasLondonDamp: true,
          swissMarkProgress: 1,
        },
        rx + 28 * unit,
        heroBaseY - 68 * unit,
        24 * unit,
        34 * unit,
        0.08
      );
    }

    // When walking to board train, Daxian carries the two warm cups cleanly on tray (unless V5.5 sprite already depicts tray)
    const rHasTrayInSprite =
      rPicked.frames === this.v55Frames.rabbit_market_b &&
      (Math.floor(rPicked.idx) === 6 || Math.floor(rPicked.idx) === 7);
    if (this.cupsOnTrayForWalk && !rHasTrayInSprite && this.propCup.complete && this.propCup.naturalWidth > 0) {
      const cw = 26 * unit;
      const ch = (cw * this.propCup.naturalHeight) / this.propCup.naturalWidth;
      c.drawImage(this.propCup, rx + 18 * unit, heroBaseY - 72 * unit, cw, ch);
      c.drawImage(this.propCup, rx + 32 * unit, heroBaseY - 70 * unit, cw, ch);
    }

    // Pick Penguin frame
    let pPicked = this.pickMarketFrame('penguin_market_a', 0, 'penguin_act', 0);
    if (this.phase === 'arrive') {
      const t = this.phaseAge;
      if (t < 1.3) pPicked = this.pickMarketFrame('penguin_market_a', 0, 'penguin_landing', 1);
      else if (t < 3.0) pPicked = this.pickMarketFrame('penguin_market_a', 0, 'penguin_act', 0);
      else pPicked = this.pickMarketFrame('penguin_market_a', 1, 'penguin_walk', (this.phaseAge * 6) % 8);
    } else if (this.phase === 'order') {
      const t = this.phaseAge;
      if (t < 1.6) pPicked = this.pickMarketFrame('penguin_market_a', 1, 'penguin_act', 6);
      else if (t < 2.5) pPicked = this.pickMarketFrame('penguin_market_a', 2, 'penguin_act', 1);
      else if (t < 3.3) pPicked = this.pickMarketFrame('penguin_market_a', 3, 'penguin_act', 2);
      else pPicked = this.pickMarketFrame('penguin_market_a', 4, 'penguin_act', 7);
    } else if (this.phase === 'reject') {
      const t = this.phaseAge;
      if (t < 3.0) pPicked = this.pickMarketFrame('penguin_market_a', 5, 'penguin_act', 5);
      else if (t < 6.9) pPicked = this.pickMarketFrame('penguin_market_a', 6, 'penguin_act', 6);
      else pPicked = this.pickMarketFrame('penguin_market_a', 7, 'penguin_act', 0);
    } else if (this.phase === 'translate') {
      const t = this.phaseAge;
      if (t < 1.3) pPicked = this.pickMarketFrame('penguin_market_b', 0, 'penguin_act', 6);
      else if (t < 2.6) pPicked = this.pickMarketFrame('penguin_market_b', 1, 'penguin_act', 1);
      else if (t < 4.0) pPicked = this.pickMarketFrame('penguin_market_b', 2, 'penguin_act', 7);
      else if (t < 8.2) pPicked = this.pickMarketFrame('penguin_market_a', 7, 'penguin_act', 0);
      else pPicked = this.pickMarketFrame('penguin_market_b', 4, 'penguin_act', 6);
    } else if (this.phase === 'guess') {
      pPicked = this.pickMarketFrame('penguin_market_a', 7, 'penguin_act', 5);
    } else if (this.phase === 'wrong_a') {
      pPicked = this.pickMarketFrame('penguin_market_b', 5, 'penguin_act', 3);
    } else if (this.phase === 'wrong_b') {
      pPicked = this.pickMarketFrame('penguin_market_b', 4, 'penguin_act', 5);
    } else if (this.phase === 'correct') {
      pPicked =
        this.phaseAge > 9.4
          ? this.pickMarketFrame('penguin_market_b', 6, 'penguin_act', 7)
          : this.pickMarketFrame('penguin_market_b', 4, 'penguin_act', 6);
    } else if (this.phase === 'handoff') {
      pPicked =
        this.stepIdx >= 2
          ? this.pickMarketFrame('penguin_market_b', 7, 'penguin_act', 7)
          : this.pickMarketFrame('penguin_market_b', 6, 'penguin_act', 7);
    } else if (this.phase === 'board_walk') {
      pPicked = this.pickMarketFrame('penguin_market_b', 6, 'penguin_walk', (this.phaseAge * 7) % 8);
    }

    drawSmoothSprite(c, pPicked.frames, pPicked.idx, px, heroBaseY, pSize, 0.96, {
      breathPhase: this.animPenguin.breathPhase,
      squash: this.animPenguin.squash,
      loop: false,
    });

    // Strawberry cake box hugged cleanly by Penguin (skip if penguin_market_b frame 7 already depicts boxed cake)
    const pHasCakeInSprite =
      pPicked.frames === this.v55Frames.penguin_market_b && Math.floor(pPicked.idx) === 7;
    if (this.cakeInPenguinArms && !pHasCakeInSprite && this.propCakeBox.complete && this.propCakeBox.naturalWidth > 0) {
      const bw = 48 * unit;
      const bh = (bw * this.propCakeBox.naturalHeight) / this.propCakeBox.naturalWidth;
      c.drawImage(this.propCakeBox, px - bw * 0.42, heroBaseY - 62 * unit, bw, bh);
    }

    // Small cash stack shown in Penguin's flipper right before slapping counter (skip if frame 3 already depicts cash)
    const pHasCashInSprite =
      pPicked.frames === this.v55Frames.penguin_market_a && Math.floor(pPicked.idx) === 3;
    if (
      this.cashState === 'penguin_hand' &&
      !pHasCashInSprite &&
      this.propCashFront.complete &&
      this.propCashFront.naturalWidth > 0
    ) {
      const cw = 36 * unit;
      const ch = (cw * this.propCashFront.naturalHeight) / this.propCashFront.naturalWidth;
      c.drawImage(this.propCashFront, px + 14 * unit, heroBaseY - 76 * unit, cw, ch);
    }
  }

  private renderUi(): void {
    let html = '';

    if (this.phase === 'arrive' && this.phaseAge >= 3.0) {
      html = `
        <div class="v55-dialogue-dock">
          <p class="v55-line"><strong>大仙：</strong>总算传对地方了……好香，是热红酒和蛋糕？</p>
        </div>
      `;
    } else if (this.phase === 'order') {
      html = `
        <div class="v55-dialogue-dock">
          <p class="v55-line"><strong>谭企鹅：</strong>老板，两杯热红酒，再加那盒草莓蛋糕！这顿我请客！</p>
        </div>
      `;
    } else if (this.phase === 'reject') {
      if (this.stepIdx === 1) {
        html = `
          <div class="v55-dialogue-dock">
            <p class="v55-line"><strong>大仙：</strong>……你拿咱直播间的道具钞在瑞士买单？</p>
          </div>
        `;
      } else if (this.stepIdx === 2) {
        html = `
          <div class="v55-dialogue-dock">
            <p class="v55-line"><strong>谭企鹅：</strong>别慌，钱不行还能靠手艺——看我操作。</p>
          </div>
        `;
      }
    } else if (this.phase === 'translate') {
      if (this.stepIdx === 0) {
        html = `
          <div class="v55-dialogue-dock">
            <p class="v55-line"><strong>谭企鹅：</strong>老板！东方神秘大师，算得准得很！算一卦换块蛋糕，怎么样？</p>
          </div>
        `;
      } else if (this.stepIdx === 1) {
        html = `
          <div class="v55-dialogue-dock">
            <p class="v55-line"><strong>瑞士摊主：</strong>Really? Then guess who I've been thinking about.</p>
          </div>
        `;
      } else if (this.stepIdx === 2) {
        html = `
          <div class="v55-dialogue-dock">
            <p class="v55-line"><strong>谭企鹅：</strong>他说，你要是能猜中他喜欢谁，这顿就免单。</p>
          </div>
        `;
      } else {
        html = `
          <div class="v55-dialogue-dock has-cta">
            <p class="v55-line"><strong>大仙：</strong>这还不简单？容本仙看看。</p>
            <div class="v55-actions-row">
              <button type="button" class="v55-cta-btn" id="v55StartGuessBtn">开摆，露一手</button>
            </div>
          </div>
        `;
      }
    } else if (this.phase === 'guess') {
      const idleHintHtml = this.showIdleHint
        ? `<div class="v55-soft-hint" id="v55MarketIdleHint">左右滑动看看对面街，再留意摊主的小动作。</div>`
        : '';
      html = `
        ${idleHintHtml}
        <div class="v55-dialogue-dock has-cta">
          <p class="v55-line"><strong>大仙：</strong>行，本仙看清楚了——你卖蛋糕心不在焉，眼睛老往对面飘。你心里惦记的是……</p>
          <div class="v55-choice-col">
            <button type="button" class="v55-choice-btn" data-guess="sausage">隔壁卖烤肠的壮汉大叔</button>
            <button type="button" class="v55-choice-btn" data-guess="scarf">斜对面织围巾的女生</button>
            <button type="button" class="v55-choice-btn" data-guess="nutcracker">街角卖胡桃夹子的酷大爷</button>
          </div>
        </div>
      `;
    } else if (this.phase === 'wrong_a') {
      if (this.stepIdx === 1) {
        html = `
          <div class="v55-dialogue-dock">
            <p class="v55-line"><strong>大仙：</strong>别急，我话没说完——那是你上辈子的债主，这辈子别借他钱。</p>
          </div>
        `;
      } else if (this.stepIdx >= 2) {
        html = `
          <div class="v55-dialogue-dock">
            <p class="v55-line"><strong>谭企鹅：</strong>老板别误会！大师是说你们只适合合伙做生意，不是那种喜欢！</p>
          </div>
        `;
      }
    } else if (this.phase === 'wrong_b') {
      if (this.stepIdx === 1) {
        html = `
          <div class="v55-dialogue-dock">
            <p class="v55-line"><strong>大仙：</strong>咳，这位是你今年最大的同行对手，我先帮你提个醒。</p>
          </div>
        `;
      } else if (this.stepIdx >= 2) {
        html = `
          <div class="v55-dialogue-dock">
            <p class="v55-line"><strong>谭企鹅：</strong>大师，咱别硬圆了，再仔细瞅瞅他刚才眼神往哪飘？</p>
          </div>
        `;
      }
    } else if (this.phase === 'correct') {
      if (this.stepIdx === 1) {
        html = `
          <div class="v55-dialogue-dock">
            <p class="v55-line"><strong>大仙：</strong>看吧，卦象从不骗人。祝你早日把围巾买下来。</p>
          </div>
        `;
      } else if (this.stepIdx >= 2) {
        html = `
          <div class="v55-dialogue-dock">
            <p class="v55-line"><strong>谭企鹅：</strong>成了！蛋糕先别拆，咱们带到雪山上的木屋吃。</p>
          </div>
        `;
      }
    } else if (this.phase === 'handoff') {
      if (this.stepIdx === 1) {
        html = `
          <div class="v55-dialogue-dock">
            <p class="v55-line"><strong>大仙：</strong>这趟买卖划算。不过这次怎么过去？</p>
          </div>
        `;
      } else if (this.stepIdx >= 2) {
        html = `
          <div class="v55-dialogue-dock has-cta">
            <p class="v55-line"><strong>大仙：</strong>这趟买卖划算。不过这次怎么过去？</p>
            <p class="v55-line"><strong>谭企鹅：</strong>坐火车，前面就是雪国列车。放心，这次不用我认路。</p>
            <div class="v55-actions-row">
              <button type="button" class="v55-cta-btn" id="v55BoardTrainBtn">捧着热红酒上车</button>
            </div>
          </div>
        `;
      }
    }

    if (html === this.lastUiHtml) return;
    this.lastUiHtml = html;
    this.uiEl.innerHTML = html;

    this.uiEl.querySelector('#v55StartGuessBtn')?.addEventListener('click', () => {
      this.cb.onSound?.('pop');
      this.setPhase('guess', 0);
    });

    this.uiEl.querySelectorAll<HTMLButtonElement>('[data-guess]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const g = btn.dataset.guess as GuessCandidate | undefined;
        if (g) this.selectGuess(g);
      });
    });

    this.uiEl.querySelector('#v55BoardTrainBtn')?.addEventListener('click', () => {
      if (this.boardClicked) return;
      this.boardClicked = true;
      this.cb.onSound?.('cup_clink');
      this.setPhase('board_walk', 0);
    });
  }

  private renderHotspots(): void {
    const active = this.phase === 'guess' && !this.guessLocked;
    const bucketPan = Math.round(this.cameraPan * 4);
    const key = active ? `1_${bucketPan}_${this.w}_${this.h}` : '0';
    if (key === this.lastHotspotsKey) return;
    this.lastHotspotsKey = key;

    if (!active) {
      this.hotspotsEl.innerHTML = '';
      return;
    }

    const layout = this.getStreetLayout();
    const stalls: Array<{ id: GuessCandidate; label: string; xNorm: number; yNorm: number }> = [
      { id: 'sausage', label: '观察左侧烤肠摊', xNorm: MARKET_LAYOUT.stalls.sausage.xNorm, yNorm: MARKET_LAYOUT.stalls.sausage.yNorm },
      { id: 'scarf', label: '观察对面织围巾摊', xNorm: MARKET_LAYOUT.stalls.scarf.xNorm, yNorm: MARKET_LAYOUT.stalls.scarf.yNorm },
      { id: 'nutcracker', label: '观察街角胡桃夹子摊', xNorm: MARKET_LAYOUT.stalls.nutcracker.xNorm, yNorm: MARKET_LAYOUT.stalls.nutcracker.yNorm },
    ];

    this.hotspotsEl.innerHTML = stalls
      .map((s) => {
        const sx = layout.bgLeft + layout.bgWidth * s.xNorm;
        const sy = layout.bgTop + layout.bgHeight * s.yNorm;
        const leftPct = Math.max(0, Math.min(84, (sx / Math.max(1, this.w)) * 100 - 11));
        const topPct = Math.max(12, Math.min(54, (sy / Math.max(1, this.h)) * 100 - 14));
        return `<button type="button" class="v55-hotspot" data-obs="${s.id}" aria-label="${s.label}" style="left:${leftPct.toFixed(1)}%;top:${topPct.toFixed(1)}%;width:22%;height:18%;"></button>`;
      })
      .join('');

    this.hotspotsEl.querySelectorAll<HTMLButtonElement>('[data-obs]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.pointerDrag?.moved) return;
        const t = btn.dataset.obs as GuessCandidate | undefined;
        if (t) this.focusStall(t);
      });
    });
  }

  public destroy(): void {
    this.destroyed = true;
    this.loader.abort();
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.resize);
  }
}
