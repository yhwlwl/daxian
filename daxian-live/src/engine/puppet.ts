import { DaxianMood, GiftType, PropId, SignMode, WindowScene } from '../types';

export interface PuppetInteractionHit {
  type:
    | 'daxian_ear'
    | 'daxian_glasses'
    | 'daxian_hat'
    | 'daxian_face'
    | 'prop'
    | 'cake'
    | 'christmas_tree';
  propId?: PropId;
  x: number;
  y: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: string;
  kind: 'heart' | 'sparkle' | 'tear' | 'coin' | 'confetti' | 'snow' | 'smoke' | 'ripple';
  rot: number;
  vrot: number;
  text?: string;
}

interface GiftEffect {
  id: string;
  type: GiftType;
  t: number;
  duration: number;
  sender: string;
  treeHitFired?: boolean;
}

interface RainDrop {
  x: number;
  y: number;
  len: number;
  speed: number;
}

interface WindowFlake {
  x: number;
  y: number;
  r: number;
  speed: number;
  phase: number;
}

export const STAGE_W = 768;
export const STAGE_H = 1376;

const SIGN_LABELS: Record<SignMode, [string, string]> = {
  0: ['心诚则灵', '不准不要钱'],
  1: ['拿走拿走', '莫着俗钱'],
  2: ['开玩笑的', '大仙要吃饭'],
};

// Desk prop hitboxes seated physically ON the wooden altar desk (y=1016..1028) inside mobile-safe horizontal band!
const PROP_LAYOUT: Record<PropId, { x: number; y: number; r: number; label: string }> = {
  shaker: { x: 138, y: 1018, r: 52, label: '摇签筒' },
  brush: { x: 260, y: 1026, r: 50, label: '写符' },
  sign: { x: 384, y: 1028, r: 58, label: '翻牌' },
  crystal: { x: 508, y: 1024, r: 52, label: '水晶球' },
  piggy: { x: 630, y: 1018, r: 54, label: '猜猪猪' },
};

interface FlyingTalismanAnim {
  img: HTMLImageElement;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  t: number;
  duration: number;
  target: 'tan' | 'piggy' | 'caller';
}

export class LiveStudioRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private images: Record<string, HTMLImageElement> = {};
  private failedAssetKeys = new Set<string>();
  private pendingAssetFailures: string[] = [];
  private coreAssetsDone = false;
  private rafId = 0;
  private lastTime = 0;
  private elapsed = 0;

  // Viewport transform from screen CSS px -> virtual 768x1376 stage (cached in resize — zero 60fps reflow!)
  private viewportW = 390;
  private viewportH = 844;
  private reservedBottomPx = 200;
  private scale = 1;
  private offsetX = 0;
  private offsetY = 0;

  // Bound listeners for clean destroy()
  private onPointerMoveBound?: (e: PointerEvent) => void;
  private onPointerDownBound?: (e: PointerEvent) => void;
  private onPointerUpBound?: (e: PointerEvent) => void;
  private onPointerCancelBound?: () => void;

  // Broadcast & studio state
  private isLive = false;
  private liveZoom = 0; // 0 = pre-live close-up peeking into webcam; 1 = full studio host framing
  private windowScene: WindowScene = 'rain';
  private sceneBlend = 1;
  private prevWindowScene: WindowScene = 'rain';
  private snowLightBlend = 0; // 0 = warm rainy room; 1 = crisp moonlit snow-night contrast
  private signMode: SignMode = 0;
  private finaleCakeActive = false;
  private cakeCut = false;
  private cakeSliceAnim = 0;
  private callerPiPActive = false;

  // Canvas-native prop chain reactions (Rocket hits real 3D Christmas tree, Piggy steals dumpling!)
  private treeTilted = false;
  private treeTiltAngle = 0;
  private treeTiltVel = 0;
  private treeHover = false;
  private dumplingHeistTimer = 0; // 1 -> 0 animation progress
  private piggySealedImg: HTMLImageElement | null = null;
  private piggySealedUntil = 0;
  private flyingTalismans: FlyingTalismanAnim[] = [];

  // Living Daxian Puppet state
  private mood: DaxianMood = 'idle';
  private moodUntil = 0;
  private speakingUntil = 0;
  private hostCaption = '';
  private hostCaptionUntil = 0;

  // Spring physics & procedural facial animation
  private lookTargetX = 0; // -1..1
  private lookTargetY = 0; // -1..1
  private lookX = 0;
  private lookY = 0;
  private autoLookTimer = 0;

  private blinkL = 0; // 0 open, 1 closed
  private blinkR = 0;
  private nextBlinkAt = 2.4;
  private blinkTimer = 0;

  private earLVel = 0;
  private earLAng = 0;
  private earRVel = 0;
  private earRAng = 0;
  private hatBounce = 0;
  private hatVel = 0;
  private glassesCrook = 0;
  private glassesGlint = 0; // 0..1 sweep across glasses
  private bodyBounce = 0;
  private bodyBounceVel = 0;
  private pokeCount = 0;
  private lastPokeTime = 0;

  // Prop interactive states
  private propHover: PropId | null = null;
  private highlightedProp: PropId | null = null;
  private pendingTap: {
    propId?: PropId;
    isCake?: boolean;
    isTree?: boolean;
    bodyHit?: 'daxian_ear' | 'daxian_glasses' | 'daxian_hat' | 'daxian_face';
    startX: number;
    startY: number;
    stageX: number;
    stageY: number;
  } | null = null;
  private shakerShake = 0;
  private crystalCharge = 0;
  private crystalRubbing = false;
  private signFlipAnim = 0;
  private piggyBounce = 0;
  private heldTalismanImg: HTMLImageElement | null = null;
  private heldTalismanUntil = 0;
  private flyingStickText: { rank: string; title: string; timer: number } | null = null;

  // Weather & particles
  private rainDrops: RainDrop[] = [];
  private windowFlakes: WindowFlake[] = [];
  private particles: Particle[] = [];
  private giftEffects: GiftEffect[] = [];
  private lightningAlpha = 0;
  private screenShake = 0;

  // Callbacks
  public onInteraction?: (hit: PuppetInteractionHit) => void;
  public onCrystalCharged?: () => void;
  public onRocketHitTree?: () => void;
  public onAssetFailure?: (failedKeys: string[]) => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not acquire 2D context');
    this.ctx = ctx;

    // Seed rain & snow for arched window
    for (let i = 0; i < 58; i++) {
      this.rainDrops.push({
        x: 100 + Math.random() * 340,
        y: 115 + Math.random() * 550,
        len: 14 + Math.random() * 20,
        speed: 420 + Math.random() * 260,
      });
    }
    for (let i = 0; i < 48; i++) {
      this.windowFlakes.push({
        x: 100 + Math.random() * 340,
        y: 115 + Math.random() * 550,
        r: 1.5 + Math.random() * 3.4,
        speed: 24 + Math.random() * 38,
        phase: Math.random() * Math.PI * 2,
      });
    }

    this.bindPointerEvents();
    this.loadAssets();
  }

  private isImgReady(key: string): boolean {
    const img = this.images[key];
    return Boolean(img && img.complete && img.naturalWidth > 0);
  }

  private loadAssets(): void {
    const base = './assets/';
    const coreFiles: Record<string, string> = {
      studio_cutout: 'studio_bg_cutout.png',
      studio_notree: 'studio_bg_notree.png',
      studio_tree: 'studio_tree_cutout.png',
      studio_desk: 'studio_desk_fg.png',
      ear_l: 'daxian_ear_l.png',
      ear_r: 'daxian_ear_r.png',
      hat: 'daxian_hat.png',
      head: 'daxian_head.png',
      torso: 'daxian_torso.png',
      arm_l: 'daxian_arm_l.png',
      arm_r: 'daxian_arm_r.png',
      tongue: 'daxian_tongue.png',
      piggy_red: 'prop_piggy_red.png',
    };
    const optionalFiles: Record<string, string> = {
      shock: 'daxian_shock.png',
      piggy_lemon: 'prop_piggy_lemon.png',
      rocket_3d: 'prop_rocket_3d.png',
      cake_whole: 'alps/cake_whole.png',
      journey_la: 'journey_la.jpg',
      journey_london: 'journey_london.jpg',
      journey_alps: 'journey_alps.jpg',
      pig_run_0: 'v54/pig_run/01.webp',
      pig_run_1: 'v54/pig_run/03.webp',
      pig_run_2: 'v54/pig_run/05.webp',
      pig_run_3: 'v54/pig_run/07.webp',
      pig_food_0: 'v54/pig_food/01.webp',
      pig_food_1: 'v54/pig_food/03.webp',
      pig_food_2: 'v54/pig_food/05.webp',
      pig_food_3: 'v54/pig_food/07.webp',
    };

    let coreRemaining = Object.keys(coreFiles).length;
    const finishCoreCheck = () => {
      this.coreAssetsDone = true;
      const coreFails = Object.keys(coreFiles).filter((k) => this.failedAssetKeys.has(k));
      if (coreFails.length > 0) {
        this.pendingAssetFailures = coreFails;
        this.onAssetFailure?.(coreFails);
      }
    };
    const loadMap = (map: Record<string, string>, isCore: boolean) => {
      for (const [key, filename] of Object.entries(map)) {
        const img = new Image();
        img.onload = () => {
          if (isCore) {
            coreRemaining--;
            if (coreRemaining <= 0) finishCoreCheck();
          }
        };
        img.onerror = () => {
          this.failedAssetKeys.add(key);
          if (isCore) {
            coreRemaining--;
            if (coreRemaining <= 0) finishCoreCheck();
          }
        };
        img.src = base + filename;
        this.images[key] = img;
      }
    };

    loadMap(coreFiles, true);
    loadMap(optionalFiles, false);
  }

  public setOnAssetFailure(cb: (failedKeys: string[]) => void): void {
    this.onAssetFailure = cb;
    if (this.pendingAssetFailures.length > 0) {
      cb(this.pendingAssetFailures);
    }
  }

  public start(): void {
    this.resize();
    window.addEventListener('resize', this.resize);
    this.lastTime = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.resize);
    if (this.onPointerMoveBound) this.canvas.removeEventListener('pointermove', this.onPointerMoveBound);
    if (this.onPointerDownBound) this.canvas.removeEventListener('pointerdown', this.onPointerDownBound);
    if (this.onPointerUpBound) window.removeEventListener('pointerup', this.onPointerUpBound);
    if (this.onPointerCancelBound) window.removeEventListener('pointercancel', this.onPointerCancelBound);
  }

  public setReservedBottom(px: number): void {
    const clamped = Math.max(140, Math.min(420, Math.round(px)));
    if (Math.abs(clamped - this.reservedBottomPx) > 2) {
      this.reservedBottomPx = clamped;
      this.resize();
    }
  }

  public resize = (): void => {
    const rect = this.canvas.getBoundingClientRect();
    const cssW = Math.max(240, rect.width || window.innerWidth || 390);
    const cssH = Math.max(320, rect.height || window.innerHeight || 844);
    this.viewportW = cssW;
    this.viewportH = cssH;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.round(cssW * dpr));
    this.canvas.height = Math.max(1, Math.round(cssH * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Cover stage cleanly while guaranteeing BOTH:
    // 1. All 5 desk props (x = 84..684) stay inside horizontal bounds even on 360px phones
    // 2. Desk props + badges (y <= 1094) stay strictly ABOVE .chat-zone / caller dialogue / soft keyboard!
    const sx = cssW / STAGE_W;
    const sy = cssH / STAGE_H;
    // Slight width clamp on very tall narrow phones so left/right desk props never clip off screen
    const maxScaleForPropsX = cssW / 636;
    this.scale = Math.min(maxScaleForPropsX, Math.max(sx, sy));
    if (this.scale * STAGE_W < cssW) this.scale = sx;
    if (this.scale * STAGE_H < cssH) this.scale = sy;

    this.offsetX = (cssW - STAGE_W * this.scale) * 0.5;
    let rawOffsetY = (cssH - STAGE_H * this.scale) * 0.42;

    const desiredPropBottom = cssH - Math.max(this.reservedBottomPx, cssH * 0.235);
    const maxOffsetForProps = desiredPropBottom - 1094 * this.scale;
    // Keep Daxian's ears/hat cleanly below top HUD (or gracefully higher when soft keyboard is open)
    const topSafe = cssH < 560 ? 34 : 54;
    const minOffsetForHat = topSafe - 210 * this.scale;
    if (rawOffsetY > maxOffsetForProps) {
      rawOffsetY = Math.max(minOffsetForHat, maxOffsetForProps);
    }
    this.offsetY = rawOffsetY;
  };

  private screenToStage(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const cx = clientX - rect.left;
    const cy = clientY - rect.top;
    return {
      x: (cx - this.offsetX) / this.scale,
      y: (cy - this.offsetY) / this.scale,
    };
  }

  private bindPointerEvents(): void {
    const onMove = (e: PointerEvent) => {
      const pt = this.screenToStage(e.clientX, e.clientY);
      // Track eye gaze smoothly toward finger/cursor
      this.lookTargetX = Math.max(-1, Math.min(1, (pt.x - 384) / 280));
      this.lookTargetY = Math.max(-1, Math.min(1, (pt.y - 490) / 320));
      this.autoLookTimer = 2.6;

      // Hover detection for desk props & tilted Christmas tree
      this.propHover = this.hitTestProp(pt.x, pt.y);
      this.treeHover = this.treeTilted && this.hitTestTree(pt.x, pt.y);
      this.canvas.style.cursor =
        this.propHover || this.treeHover || this.hitTestDaxian(pt.x, pt.y) ? 'pointer' : 'default';

      // Rubbing crystal ball charges psychic energy!
      if (this.crystalRubbing && this.isLive) {
        const c = PROP_LAYOUT.crystal;
        if (Math.hypot(pt.x - c.x, pt.y - c.y) < c.r * 1.65) {
          this.crystalCharge = Math.min(1, this.crystalCharge + 0.045);
          this.spawnSparkles(pt.x, pt.y, '#c89bff', 2);
          if (this.crystalCharge >= 0.99) {
            this.crystalRubbing = false;
            this.crystalCharge = 0;
            this.triggerMood('divine', 3.4);
            this.spawnRipple(c.x, c.y, '#e3b8ff');
            this.onCrystalCharged?.();
          }
        }
      }
    };

    const onDown = (e: PointerEvent) => {
      const pt = this.screenToStage(e.clientX, e.clientY);
      this.lookTargetX = Math.max(-1, Math.min(1, (pt.x - 384) / 280));
      this.lookTargetY = Math.max(-1, Math.min(1, (pt.y - 490) / 320));

      if (!this.isLive) return;

      const propId = this.hitTestProp(pt.x, pt.y);
      if (propId) {
        // Prevent mobile browsers from synthesizing a delayed click that penetrates newly opened overlays!
        e.preventDefault();
        if (propId === 'piggy' && this.finaleCakeActive) {
          this.pendingTap = {
            isCake: true,
            startX: e.clientX,
            startY: e.clientY,
            stageX: pt.x,
            stageY: pt.y,
          };
          return;
        }
        if (propId === 'crystal') {
          this.crystalRubbing = true;
          this.crystalCharge = Math.min(1, this.crystalCharge + 0.36);
          this.spawnSparkles(pt.x, pt.y, '#d6b2ff', 6);
          if (this.crystalCharge >= 0.95) {
            this.crystalRubbing = false;
            this.crystalCharge = 0;
            this.triggerMood('divine', 3.2);
            this.spawnRipple(PROP_LAYOUT.crystal.x, PROP_LAYOUT.crystal.y, '#e6c2ff');
            this.onCrystalCharged?.();
            return;
          }
          this.onInteraction?.({ type: 'prop', propId, x: pt.x, y: pt.y });
          return;
        }
        // Defer modal-opening/discrete prop activation to pointerup so touch cannot click-through
        this.pendingTap = {
          propId,
          startX: e.clientX,
          startY: e.clientY,
          stageX: pt.x,
          stageY: pt.y,
        };
        return;
      }

      if (this.treeTilted && this.hitTestTree(pt.x, pt.y)) {
        e.preventDefault();
        this.pendingTap = {
          isTree: true,
          startX: e.clientX,
          startY: e.clientY,
          stageX: pt.x,
          stageY: pt.y,
        };
        return;
      }

      const bodyHit = this.hitTestDaxian(pt.x, pt.y);
      if (bodyHit) {
        this.pendingTap = {
          bodyHit,
          startX: e.clientX,
          startY: e.clientY,
          stageX: pt.x,
          stageY: pt.y,
        };
      }
    };

    const onUp = (e: PointerEvent) => {
      this.crystalRubbing = false;
      const tap = this.pendingTap;
      this.pendingTap = null;
      if (!tap || !this.isLive) return;

      const moveDist = Math.hypot(e.clientX - tap.startX, e.clientY - tap.startY);
      if (moveDist > 26) return;

      if (tap.isCake) {
        this.triggerCakeSlice();
        this.onInteraction?.({
          type: 'cake',
          x: tap.stageX,
          y: tap.stageY,
        });
      } else if (tap.isTree) {
        this.straightenTree();
        this.onInteraction?.({
          type: 'christmas_tree',
          x: tap.stageX,
          y: tap.stageY,
        });
      } else if (tap.propId) {
        this.onInteraction?.({
          type: 'prop',
          propId: tap.propId,
          x: tap.stageX,
          y: tap.stageY,
        });
      } else if (tap.bodyHit) {
        this.handleDirectDaxianTap(tap.bodyHit, tap.stageX, tap.stageY);
        this.onInteraction?.({
          type: tap.bodyHit,
          x: tap.stageX,
          y: tap.stageY,
        });
      }
    };

    const onCancel = () => {
      this.crystalRubbing = false;
      this.pendingTap = null;
    };

    this.onPointerMoveBound = onMove;
    this.onPointerDownBound = onDown;
    this.onPointerUpBound = onUp;
    this.onPointerCancelBound = onCancel;

    this.canvas.addEventListener('pointermove', onMove);
    this.canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  }

  private hitTestProp(x: number, y: number): PropId | null {
    for (const key of Object.keys(PROP_LAYOUT) as PropId[]) {
      const p = PROP_LAYOUT[key];
      if (Math.hypot(x - p.x, y - p.y) <= p.r) {
        return key;
      }
    }
    return null;
  }

  private hitTestTree(x: number, y: number): boolean {
    return x >= 585 && x <= 758 && y >= 435 && y <= 810;
  }

  private hitTestDaxian(
    x: number,
    y: number
  ): 'daxian_ear' | 'daxian_glasses' | 'daxian_hat' | 'daxian_face' | null {
    // Daxian sits roughly centered around x=390, head center ~(390, 505), ears y=210..390
    if (y >= 200 && y <= 375 && ((x >= 210 && x <= 345) || (x >= 440 && x <= 575))) {
      return 'daxian_ear';
    }
    if (x >= 325 && x <= 465 && y >= 295 && y <= 405) {
      return 'daxian_hat';
    }
    if (x >= 245 && x <= 540 && y >= 415 && y <= 555) {
      return 'daxian_glasses';
    }
    if (x >= 240 && x <= 550 && y >= 555 && y <= 845) {
      return 'daxian_face';
    }
    return null;
  }

  private handleDirectDaxianTap(
    part: 'daxian_ear' | 'daxian_glasses' | 'daxian_hat' | 'daxian_face',
    x: number,
    y: number
  ): void {
    const now = this.elapsed;
    if (now - this.lastPokeTime < 1.1) {
      this.pokeCount++;
    } else {
      this.pokeCount = 1;
    }
    this.lastPokeTime = now;

    if (this.pokeCount >= 5) {
      this.triggerMood('dizzy', 3.0);
      this.earLVel += 11;
      this.earRVel -= 11;
      this.bodyBounceVel = -16;
      this.spawnSparkles(x, y, '#ffd86b', 12);
      this.pokeCount = 0;
      return;
    }

    if (part === 'daxian_ear') {
      if (x < 390) this.earLVel -= 16;
      else this.earRVel += 16;
      this.bodyBounceVel = -10;
      this.spawnSparkles(x, y, '#fff1d0', 7);
    } else if (part === 'daxian_glasses') {
      this.glassesCrook = this.glassesCrook > 0.02 ? -0.14 : 0.14;
      this.glassesGlint = 1.0;
      this.triggerMood('smug', 2.4);
      this.spawnSparkles(x, y, '#ffffff', 9);
    } else if (part === 'daxian_hat') {
      this.hatVel = -22;
      this.earLVel += 8;
      this.earRVel -= 8;
      this.spawnSparkles(x, y, '#f5c451', 10);
    } else {
      this.bodyBounceVel = -15;
      this.earLVel += 10;
      this.earRVel -= 10;
      this.triggerMood('laugh', 2.1);
      this.spawnSparkles(x, y, '#ff9aa2', 8);
    }
  }

  // --- Public Director Controls ---

  public setLive(live: boolean): void {
    this.isLive = live;
    if (live) {
      this.bodyBounceVel = -18;
      this.earLVel = -10;
      this.earRVel = 10;
    }
  }

  public setWindowScene(scene: WindowScene, instant = false): void {
    if (instant) {
      this.prevWindowScene = scene;
      this.windowScene = scene;
      this.sceneBlend = 1;
      return;
    }
    if (scene === this.windowScene) return;
    this.prevWindowScene = this.windowScene;
    this.windowScene = scene;
    this.sceneBlend = 0;
  }

  public setHighlightedProp(prop: PropId | null): void {
    this.highlightedProp = prop;
  }

  public setSignMode(mode: SignMode): void {
    this.signMode = mode;
    this.signFlipAnim = 1.0;
    this.spawnSparkles(PROP_LAYOUT.sign.x, PROP_LAYOUT.sign.y, '#ffd166', 10);
  }

  public setFinaleCake(active: boolean): void {
    this.finaleCakeActive = active;
    if (!active) this.cakeCut = false;
    if (active) {
      this.piggyBounce = 1.0;
      this.spawnSparkles(PROP_LAYOUT.piggy.x, PROP_LAYOUT.piggy.y, '#ffe082', 18);
    }
  }

  public setCakeCut(cut: boolean): void {
    this.cakeCut = cut;
  }

  public triggerCakeSlice(): void {
    this.cakeCut = true;
    this.cakeSliceAnim = 1.0;
    this.piggyBounce = 0.85;
    this.triggerMood('celebrate', 3.4);
    this.spawnSparkles(PROP_LAYOUT.piggy.x, PROP_LAYOUT.piggy.y - 24, '#ffe082', 22);
    this.spawnConfetti(28);
    this.spawnLikeHeart(8);
  }

  public setTreeTilted(tilted: boolean): void {
    this.treeTilted = tilted;
    this.treeTiltAngle = tilted ? 0.25 : 0;
    this.treeTiltVel = 0;
  }

  public triggerRocketHitTree(): void {
    this.treeTilted = true;
    this.treeTiltAngle = 0.34;
    this.treeTiltVel = 2.4;
    this.screenShake = Math.max(this.screenShake, 0.55);
    this.spawnSparkles(678, 565, '#ffd166', 24);
    for (let i = 0; i < 18; i++) {
      this.particles.push({
        x: 640 + Math.random() * 90,
        y: 480 + Math.random() * 190,
        vx: -80 - Math.random() * 120,
        vy: -50 + Math.random() * 120,
        size: 5 + Math.random() * 6,
        alpha: 1,
        life: 0,
        maxLife: 1.6 + Math.random() * 0.8,
        color: i % 3 === 0 ? '#e63946' : i % 3 === 1 ? '#ffd166' : '#2d6a4f',
        kind: 'confetti',
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 12,
      });
    }
  }

  public straightenTree(): void {
    this.treeTilted = false;
    this.treeTiltVel = -4.2;
    this.triggerMood('smug', 2.4);
    this.spawnSparkles(678, 560, '#a8ff78', 18);
  }

  public triggerPiggyStealDumpling(): void {
    this.dumplingHeistTimer = 1.0;
    this.piggyBounce = 1.0;
    this.spawnSparkles(PROP_LAYOUT.piggy.x - 42, PROP_LAYOUT.piggy.y - 16, '#fff3b0', 14);
  }

  public setCallerPiPActive(active: boolean): void {
    this.callerPiPActive = active;
  }

  public triggerMood(mood: DaxianMood, duration = 2.6): void {
    this.mood = mood;
    this.moodUntil = this.elapsed + duration;
    if (mood === 'smug') {
      this.glassesGlint = 1.0;
      this.glassesCrook = 0;
    } else if (mood === 'shock') {
      this.screenShake = 0.35;
      this.earLVel = -18;
      this.earRVel = 18;
    } else if (mood === 'laugh' || mood === 'celebrate') {
      this.bodyBounceVel = -16;
      this.earLVel = 12;
      this.earRVel = -12;
    } else if (mood === 'divine') {
      this.glassesGlint = 0.85;
    }
  }

  public get captionPlaying() {
    return Boolean(this.hostCaption) && this.elapsed < this.hostCaptionUntil;
  }

  public speak(caption: string, duration = 3.2): void {
    this.hostCaption = caption;
    this.hostCaptionUntil = this.elapsed + duration;
    this.speakingUntil = this.elapsed + Math.min(duration, Math.max(1.1, caption.length * 0.095));
    this.bodyBounceVel = -8;
  }

  public lookAt(nx: number, ny: number, holdSeconds = 2.0): void {
    this.lookTargetX = nx;
    this.lookTargetY = ny;
    this.autoLookTimer = holdSeconds;
  }

  public triggerShaker(rank: string, title: string): void {
    this.shakerShake = 1.0;
    this.triggerMood('divine', 2.8);
    this.flyingStickText = { rank, title, timer: 4.2 };
    this.spawnSparkles(PROP_LAYOUT.shaker.x, PROP_LAYOUT.shaker.y - 30, '#ffd86b', 16);
  }

  public triggerPiggyBounce(): void {
    this.piggyBounce = 1.0;
    this.spawnSparkles(PROP_LAYOUT.piggy.x, PROP_LAYOUT.piggy.y - 20, '#ff8fab', 12);
  }

  public showHeldTalisman(dataUrl: string, duration = 8.5): void {
    const img = new Image();
    img.onload = () => {
      this.heldTalismanImg = img;
      this.heldTalismanUntil = this.elapsed + duration;
      this.triggerMood('smug', 3.2);
      this.spawnSparkles(210, 620, '#ffd86b', 20);
    };
    img.src = dataUrl;
  }

  public triggerTalismanFly(target: 'tan' | 'piggy' | 'caller', dataUrl: string): void {
    const img = new Image();
    img.onload = () => {
      const dest =
        target === 'piggy'
          ? { x: PROP_LAYOUT.piggy.x, y: PROP_LAYOUT.piggy.y - 12 }
          : target === 'caller'
          ? { x: 585, y: 295 }
          : { x: 590, y: 270 };
      this.flyingTalismans.push({
        img,
        fromX: 245,
        fromY: 700,
        toX: dest.x,
        toY: dest.y,
        t: 0,
        duration: 0.72,
        target,
      });
      this.triggerMood('divine', 2.4);
      this.spawnSparkles(250, 680, '#ffd86b', 14);
    };
    img.src = dataUrl;
  }

  public sealDeskPiggy(dataUrl: string, durationSec = 26): void {
    const img = new Image();
    img.onload = () => {
      this.piggySealedImg = img;
      this.piggySealedUntil = this.elapsed + durationSec;
      this.piggyBounce = 1.0;
      this.spawnSparkles(PROP_LAYOUT.piggy.x, PROP_LAYOUT.piggy.y - 16, '#ffd86b', 18);
    };
    img.src = dataUrl;
  }

  public spawnLikeHeart(count = 1): void {
    const colors = ['#ff5964', '#ff9f1c', '#ffd166', '#ff70a6', '#ff477e'];
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: STAGE_W - 58 + (Math.random() - 0.5) * 34,
        y: STAGE_H - 180 + (Math.random() - 0.5) * 20,
        vx: (Math.random() - 0.5) * 55,
        vy: -(110 + Math.random() * 115),
        size: 16 + Math.random() * 14,
        alpha: 1,
        life: 0,
        maxLife: 1.8 + Math.random() * 1.1,
        color: colors[Math.floor(Math.random() * colors.length)],
        kind: 'heart',
        rot: (Math.random() - 0.5) * 0.4,
        vrot: (Math.random() - 0.5) * 1.5,
      });
    }
  }

  public triggerGiftEffect(type: GiftType, sender: string): void {
    const duration = type === 'rocket' ? 3.8 : type === 'cake' ? 4.2 : 3.2;
    this.giftEffects.push({
      id: `${Date.now()}-${Math.random()}`,
      type,
      t: 0,
      duration,
      sender,
    });

    if (type === 'rocket') {
      this.screenShake = 0.5;
      this.triggerMood('celebrate', 3.6);
      this.spawnConfetti(32);
    } else if (type === 'ingot') {
      this.triggerMood('greedy', 2.8);
      for (let i = 0; i < 22; i++) {
        this.particles.push({
          x: 80 + Math.random() * (STAGE_W - 160),
          y: -40 - Math.random() * 260,
          vx: (Math.random() - 0.5) * 90,
          vy: 240 + Math.random() * 260,
          size: 20 + Math.random() * 12,
          alpha: 1,
          life: 0,
          maxLife: 2.6 + Math.random() * 0.8,
          color: '#ffd166',
          kind: 'coin',
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 8,
        });
      }
    } else if (type === 'snowglobe') {
      this.triggerMood('celebrate', 3.0);
      for (let i = 0; i < 45; i++) {
        this.particles.push({
          x: Math.random() * STAGE_W,
          y: -20 - Math.random() * 220,
          vx: (Math.random() - 0.5) * 70,
          vy: 90 + Math.random() * 120,
          size: 4 + Math.random() * 6,
          alpha: 0.95,
          life: 0,
          maxLife: 3.8 + Math.random() * 1.2,
          color: '#e8f6ff',
          kind: 'snow',
          rot: 0,
          vrot: 0,
        });
      }
    } else if (type === 'cake') {
      this.setFinaleCake(true);
      this.triggerMood('celebrate', 4.5);
      this.spawnConfetti(48);
    } else {
      this.triggerMood('laugh', 2.5);
      this.spawnSparkles(STAGE_W * 0.5, STAGE_H * 0.45, '#ffd86b', 18);
    }
  }

  public spawnConfetti(count = 30): void {
    const cols = ['#ff5964', '#ffd166', '#5ce1e6', '#a8ff78', '#ff99c8', '#ffffff'];
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: STAGE_W * 0.5 + (Math.random() - 0.5) * 460,
        y: -20 - Math.random() * 180,
        vx: (Math.random() - 0.5) * 180,
        vy: 140 + Math.random() * 240,
        size: 7 + Math.random() * 7,
        alpha: 1,
        life: 0,
        maxLife: 2.8 + Math.random() * 1.4,
        color: cols[Math.floor(Math.random() * cols.length)],
        kind: 'confetti',
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 10,
      });
    }
  }

  public spawnSparkles(x: number, y: number, color: string, count = 10): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 50 + Math.random() * 150;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 30,
        size: 4 + Math.random() * 6,
        alpha: 1,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.55,
        color,
        kind: 'sparkle',
        rot: Math.random() * Math.PI,
        vrot: 4,
      });
    }
  }

  private spawnRipple(x: number, y: number, color: string): void {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      size: 20,
      alpha: 0.9,
      life: 0,
      maxLife: 1.0,
      color,
      kind: 'ripple',
      rot: 0,
      vrot: 0,
    });
  }

  // --- Update Simulation ---

  private update(dt: number): void {
    this.elapsed += dt;

    // Smooth camera zoom-out on Go Live
    const targetZoom = this.isLive ? 1 : 0;
    this.liveZoom += (targetZoom - this.liveZoom) * Math.min(1, dt * 4.5);

    // Scene blend & smooth ambient room light transition (rainy warm -> moonlit snow contrast)
    if (this.sceneBlend < 1) {
      this.sceneBlend = Math.min(1, this.sceneBlend + dt * 0.55);
    }
    const targetSnowLight =
      this.windowScene === 'snow' || this.windowScene === 'alps_finale'
        ? 1
        : this.windowScene === 'clearing' || this.windowScene === 'london_lights'
        ? 0.45
        : 0;
    this.snowLightBlend += (targetSnowLight - this.snowLightBlend) * Math.min(1, dt * 1.4);

    // Update flying talismans
    for (let i = this.flyingTalismans.length - 1; i >= 0; i--) {
      const ft = this.flyingTalismans[i];
      ft.t += dt;
      if (ft.t >= ft.duration) {
        this.spawnSparkles(ft.toX, ft.toY, '#ffd86b', 18);
        this.spawnRipple(ft.toX, ft.toY, '#ffd166');
        if (ft.target === 'piggy') {
          this.piggyBounce = 1.0;
        }
        this.flyingTalismans.splice(i, 1);
      }
    }

    // Reset expired mood
    if (this.mood !== 'idle' && this.elapsed > this.moodUntil) {
      this.mood = 'idle';
    }

    // Autonomous organic eye wandering (reads chat, checks caller, glances around!)
    this.autoLookTimer -= dt;
    if (this.autoLookTimer <= 0) {
      this.autoLookTimer = 1.4 + Math.random() * 2.4;
      const roll = Math.random();
      if (roll < 0.35) {
        // Glance down at scrolling chat!
        this.lookTargetX = -0.35 + Math.random() * 0.5;
        this.lookTargetY = 0.65;
      } else if (roll < 0.55) {
        // Glance at viewer / camera center
        this.lookTargetX = (Math.random() - 0.5) * 0.25;
        this.lookTargetY = -0.05;
      } else {
        // Goofy side glance
        this.lookTargetX = (Math.random() - 0.5) * 1.4;
        this.lookTargetY = (Math.random() - 0.5) * 0.8;
      }
      // Subtle random ear twitch!
      if (Math.random() < 0.45) {
        if (Math.random() < 0.5) this.earLVel += (Math.random() - 0.5) * 9;
        else this.earRVel += (Math.random() - 0.5) * 9;
      }
    }

    this.lookX += (this.lookTargetX - this.lookX) * Math.min(1, dt * 7);
    this.lookY += (this.lookTargetY - this.lookY) * Math.min(1, dt * 7);

    // Asymmetrical natural rabbit blink!
    this.blinkTimer += dt;
    if (this.blinkTimer >= this.nextBlinkAt) {
      const p = (this.blinkTimer - this.nextBlinkAt) / 0.22;
      const pR = (this.blinkTimer - this.nextBlinkAt - 0.032) / 0.22; // Slight crazy delay on right eye!
      this.blinkL = p > 0 && p < 1 ? Math.sin(p * Math.PI) : 0;
      this.blinkR = pR > 0 && pR < 1 ? Math.sin(pR * Math.PI) : 0;
      if (pR >= 1) {
        this.blinkTimer = 0;
        this.nextBlinkAt = 1.9 + Math.random() * 3.1;
        this.blinkL = 0;
        this.blinkR = 0;
      }
    }

    // Spring physics for ears, hat, body bounce, glasses
    const spring = (pos: number, vel: number, k: number, d: number): [number, number] => {
      const acc = -k * pos - d * vel;
      const nv = vel + acc * dt;
      return [pos + nv * dt, nv];
    };
    [this.earLAng, this.earLVel] = spring(this.earLAng, this.earLVel, 110, 8.5);
    [this.earRAng, this.earRVel] = spring(this.earRAng, this.earRVel, 110, 8.5);
    [this.hatBounce, this.hatVel] = spring(this.hatBounce, this.hatVel, 160, 11);
    [this.bodyBounce, this.bodyBounceVel] = spring(this.bodyBounce, this.bodyBounceVel, 140, 10);

    this.glassesCrook *= Math.pow(0.28, dt);
    this.glassesGlint = Math.max(0, this.glassesGlint - dt * 1.45);
    this.shakerShake = Math.max(0, this.shakerShake - dt * 1.15);
    this.signFlipAnim = Math.max(0, this.signFlipAnim - dt * 2.4);
    this.piggyBounce = Math.max(0, this.piggyBounce - dt * 1.8);
    this.cakeSliceAnim = Math.max(0, this.cakeSliceAnim - dt * 0.75);
    this.dumplingHeistTimer = Math.max(0, this.dumplingHeistTimer - dt * 0.36);
    this.screenShake = Math.max(0, this.screenShake - dt * 1.5);
    if (!this.crystalRubbing) {
      this.crystalCharge = Math.max(0, this.crystalCharge - dt * 0.25);
    }

    // Spring tilt physics for studio Christmas tree (tilted to ~0.24 rad when hit by rocket!)
    const targetTreeTilt = this.treeTilted ? 0.24 : 0;
    const treeAcc = -58 * (this.treeTiltAngle - targetTreeTilt) - 6.8 * this.treeTiltVel;
    this.treeTiltVel += treeAcc * dt;
    this.treeTiltAngle += this.treeTiltVel * dt;

    // Subtle golden joyful glints when laughing (never opaque flat blue tear blobs!)
    if (this.mood === 'laugh' && Math.random() < dt * 7) {
      const side = Math.random() < 0.5 ? -1 : 1;
      this.particles.push({
        x: 388 + side * (135 + Math.random() * 28),
        y: 445 + (Math.random() - 0.5) * 35,
        vx: side * (45 + Math.random() * 45),
        vy: -42 - Math.random() * 35,
        size: 3.4 + Math.random() * 2.2,
        alpha: 0.72,
        life: 0,
        maxLife: 0.65,
        color: '#ffe9a8',
        kind: 'sparkle',
        rot: 0,
        vrot: 0,
      });
    }

    if (this.flyingStickText) {
      this.flyingStickText.timer -= dt;
      if (this.flyingStickText.timer <= 0) this.flyingStickText = null;
    }

    // Weather particles
    for (const r of this.rainDrops) {
      r.x -= r.speed * 0.22 * dt;
      r.y += r.speed * dt;
      if (r.y > 670 || r.x < 95) {
        r.x = 120 + Math.random() * 320;
        r.y = 110 - Math.random() * 40;
      }
    }
    if (this.windowScene === 'rain' && Math.random() < dt * 0.08) {
      this.lightningAlpha = 0.55;
    }
    this.lightningAlpha = Math.max(0, this.lightningAlpha - dt * 2.2);

    for (const f of this.windowFlakes) {
      f.y += f.speed * dt;
      f.x += Math.sin(this.elapsed * 1.6 + f.phase) * 18 * dt;
      if (f.y > 670) {
        f.y = 115;
        f.x = 105 + Math.random() * 315;
      }
    }

    // Update general VFX particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      const prog = p.life / p.maxLife;
      if (p.kind === 'ripple') {
        p.size += dt * 320;
        p.alpha = 1 - prog;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === 'heart') {
          p.x += Math.sin(this.elapsed * 5 + p.rot * 10) * 24 * dt;
          p.alpha = prog < 0.7 ? 1 : 1 - (prog - 0.7) / 0.3;
        } else if (p.kind === 'tear' || p.kind === 'coin' || p.kind === 'confetti') {
          p.vy += (p.kind === 'confetti' ? 110 : 380) * dt;
          p.alpha = prog < 0.75 ? 1 : 1 - (prog - 0.75) / 0.25;
        } else {
          p.alpha = 1 - prog;
        }
        p.rot += p.vrot * dt;
      }
    }

    // Update gift spectacles
    for (let i = this.giftEffects.length - 1; i >= 0; i--) {
      const g = this.giftEffects[i];
      g.t += dt;
      if (g.type === 'rocket') {
        const p = Math.min(1, g.t / (g.duration * 0.65));
        if (!g.treeHitFired && p >= 0.72) {
          g.treeHitFired = true;
          this.triggerRocketHitTree();
          this.onRocketHitTree?.();
        }
        if (g.t < g.duration * 0.75 && Math.random() < dt * 42) {
          const rx = -60 + p * (STAGE_W + 180);
          const ry = STAGE_H * 0.78 - p * STAGE_H * 0.52;
          this.particles.push({
            x: rx - 24,
            y: ry + 20,
            vx: -60 + (Math.random() - 0.5) * 80,
            vy: 40 + (Math.random() - 0.5) * 80,
            size: 10 + Math.random() * 14,
            alpha: 0.9,
            life: 0,
            maxLife: 0.55,
            color: Math.random() < 0.5 ? '#ff9f1c' : '#ffe66d',
            kind: 'sparkle',
            rot: 0,
            vrot: 4,
          });
        }
      }
      if (g.t >= g.duration) {
        this.giftEffects.splice(i, 1);
      }
    }
  }

  // --- Rendering ---

  private render(): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.viewportW, this.viewportH);

    ctx.save();
    // Subtle camera shake on shock/rocket
    const shakeX = this.screenShake > 0 ? (Math.random() - 0.5) * 18 * this.screenShake : 0;
    const shakeY = this.screenShake > 0 ? (Math.random() - 0.5) * 14 * this.screenShake : 0;
    ctx.translate(this.offsetX + shakeX, this.offsetY + shakeY);
    ctx.scale(this.scale, this.scale);

    // Pre-live webcam close-up zoom onto Daxian's face!
    const zScale = 1 + (1 - this.liveZoom) * 0.48;
    const focusX = 392;
    const focusY = 485;
    if (zScale > 1.001) {
      ctx.translate(focusX, focusY);
      ctx.scale(zScale, zScale);
      ctx.translate(-focusX, -focusY);
    }

    // 1. Dynamic Window Sky behind mullions
    this.renderWindowSky(ctx);

    // 2. Studio room cutout (switches cleanly to separable real 3D rotating Christmas tree when tilted!)
    const useDynamicTree =
      (Math.abs(this.treeTiltAngle) > 0.008 || this.treeTilted) &&
      this.isImgReady('studio_notree') &&
      this.isImgReady('studio_tree');
    if (useDynamicTree) {
      ctx.drawImage(this.images.studio_notree, 0, 0, STAGE_W, STAGE_H);
      ctx.save();
      const pivotX = 710;
      const pivotY = 910;
      ctx.translate(pivotX, pivotY);
      ctx.rotate(-this.treeTiltAngle);
      ctx.translate(-pivotX, -pivotY);
      ctx.drawImage(this.images.studio_tree, 0, 0, STAGE_W, STAGE_H);
      ctx.restore();
    } else if (this.isImgReady('studio_cutout')) {
      ctx.drawImage(this.images.studio_cutout, 0, 0, STAGE_W, STAGE_H);
    } else {
      const fb = ctx.createLinearGradient(0, 0, 0, STAGE_H);
      fb.addColorStop(0, '#2a160e');
      fb.addColorStop(0.55, '#1d0f0a');
      fb.addColorStop(1, '#120805');
      ctx.fillStyle = fb;
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    }

    // Subtle cool moonlit winter contrast wash when rain turns to snow!
    if (this.snowLightBlend > 0.02) {
      ctx.save();
      const moonWash = ctx.createRadialGradient(255, 360, 40, 320, 520, 620);
      moonWash.addColorStop(0, `rgba(175, 220, 255, ${0.15 * this.snowLightBlend})`);
      moonWash.addColorStop(0.55, `rgba(110, 165, 235, ${0.08 * this.snowLightBlend})`);
      moonWash.addColorStop(1, 'rgba(60, 95, 160, 0)');
      ctx.fillStyle = moonWash;
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);
      ctx.restore();
    }

    // 3. Ambient live studio lighting (flickering candles, twinkling Christmas tree, glowing lanterns)
    this.renderStudioAmbientFX(ctx);

    const oracleTop = Number(this.canvas.parentElement?.dataset.oracleTop)
    if (oracleTop && this.canvas.parentElement?.classList.contains('casting')) {
      const k = Math.max(.12, (oracleTop - 40) / (540 * this.scale))
      ctx.save()
      ctx.translate(384, (oracleTop - this.offsetY) / this.scale)
      ctx.scale(k,k)
      ctx.translate(-384,-805)
      this.renderDaxianPuppet(ctx)
      ctx.restore()
      ctx.restore()
      return
    }
    // 4. Soft volumetric aura behind Daxian when divining or celebrating
    if (this.mood === 'divine' || this.mood === 'celebrate' || this.mood === 'smug') {
      this.renderDaxianAura(ctx);
    }

    // 5. THE LIVING 2.5D ARTICULATED DAXIAN PUPPET!
    this.renderDaxianPuppet(ctx);

    // 6. Foreground wooden altar desk (Daxian sits organically BEHIND it!)
    if (this.isImgReady('studio_desk')) {
      ctx.drawImage(this.images.studio_desk, 0, 0, STAGE_W, STAGE_H);
    } else {
      const deskGrad = ctx.createLinearGradient(0, 985, 0, STAGE_H);
      deskGrad.addColorStop(0, '#5a321a');
      deskGrad.addColorStop(1, '#2a1409');
      ctx.fillStyle = deskGrad;
      ctx.fillRect(0, 988, STAGE_W, STAGE_H - 988);
    }

    // 7. Interactive Direct-Manipulation Altar Props seated physically on the wooden desk!
    if (this.liveZoom > 0.45) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, (this.liveZoom - 0.45) / 0.55);
      this.renderAltarProps(ctx);
      ctx.restore();
    }

    // 8. Daxian's held hand-drawn talisman & flying talisman choreography
    if (this.heldTalismanImg && this.elapsed < this.heldTalismanUntil) {
      this.renderHeldTalisman(ctx);
    }
    if (this.flyingTalismans.length > 0) {
      this.renderFlyingTalismans(ctx);
    }

    // 9. Drawn Fortune Stick reveal banner
    if (this.flyingStickText) {
      this.renderFortuneStickPop(ctx);
    }

    // 10. Host comic speech bubble
    if (this.hostCaption && this.elapsed < this.hostCaptionUntil && this.isLive) {
      this.renderHostBubble(ctx);
    }

    // 11. Full-screen Gift Showpieces & Particles
    this.renderGiftEffects(ctx);
    this.renderParticles(ctx);

    ctx.restore();
  }

  private renderFlyingTalismans(ctx: CanvasRenderingContext2D): void {
    for (const ft of this.flyingTalismans) {
      const p = Math.min(1, ft.t / ft.duration);
      const ease = 1 - Math.pow(1 - p, 3);
      const arcY = Math.sin(p * Math.PI) * -130;
      const x = ft.fromX + (ft.toX - ft.fromX) * ease;
      const y = ft.fromY + (ft.toY - ft.fromY) * ease + arcY;
      const sc = 0.86 - p * 0.28;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.35 + p * 6.5);
      ctx.scale(sc, sc);
      ctx.shadowColor = 'rgba(255, 208, 82, 0.85)';
      ctx.shadowBlur = 22;
      ctx.drawImage(ft.img, -56, -84, 112, 168);
      ctx.restore();
    }
  }

  private renderWindowSky(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.beginPath();
    ctx.rect(102, 118, 318, 548);
    ctx.clip();

    const drawScene = (scene: WindowScene, alpha: number) => {
      ctx.save();
      ctx.globalAlpha = alpha;

      // Use generated 3D holiday art inside the arched window for destination scenes!
      const artKey =
        scene === 'la_sunset'
          ? 'journey_la'
          : scene === 'london_lights'
          ? 'journey_london'
          : scene === 'alps_finale'
          ? 'journey_alps'
          : null;
      const artImg = artKey ? this.images[artKey] : null;
      if (artImg && artImg.complete && artImg.naturalWidth > 0) {
        ctx.drawImage(artImg, 102, 118, 318, 548);
        if (scene === 'alps_finale' || scene === 'london_lights') {
          for (const f of this.windowFlakes) {
            ctx.fillStyle =
              scene === 'alps_finale' ? 'rgba(255, 248, 225, 0.85)' : 'rgba(235, 247, 255, 0.82)';
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
        return;
      }

      const grad = ctx.createLinearGradient(0, 120, 0, 665);
      if (scene === 'rain') {
        grad.addColorStop(0, '#0a1226');
        grad.addColorStop(0.55, '#182942');
        grad.addColorStop(1, '#22354f');
      } else if (scene === 'clearing') {
        grad.addColorStop(0, '#0d1b3e');
        grad.addColorStop(0.6, '#1f3b6e');
        grad.addColorStop(1, '#31537c');
      } else if (scene === 'la_sunset') {
        grad.addColorStop(0, '#1e1b4b');
        grad.addColorStop(0.38, '#9d3c72');
        grad.addColorStop(0.72, '#f2785c');
        grad.addColorStop(1, '#ffcf75');
      } else if (scene === 'london_lights') {
        grad.addColorStop(0, '#0b1530');
        grad.addColorStop(0.55, '#1d3257');
        grad.addColorStop(1, '#444b6e');
      } else if (scene === 'alps_finale') {
        grad.addColorStop(0, '#061229');
        grad.addColorStop(0.42, '#0f2d52');
        grad.addColorStop(0.75, '#1b4965');
        grad.addColorStop(1, '#4f7ea3');
      } else {
        // snow
        grad.addColorStop(0, '#091533');
        grad.addColorStop(0.55, '#163160');
        grad.addColorStop(1, '#2b5280');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(102, 118, 318, 548);

      // Stars & Moon for clear / snow / alps / london / la
      if (scene !== 'rain') {
        for (let i = 0; i < 28; i++) {
          const sx = 115 + ((i * 73) % 290);
          const sy = 135 + ((i * 47) % 290);
          const tw = 0.4 + 0.6 * Math.sin(this.elapsed * (1.8 + (i % 4) * 0.6) + i);
          ctx.fillStyle = `rgba(255, 248, 220, ${tw * 0.9})`;
          ctx.beginPath();
          ctx.arc(sx, sy, i % 5 === 0 ? 2.4 : 1.3, 0, Math.PI * 2);
          ctx.fill();
        }
        // Luminous Crescent Moon!
        const mx = scene === 'alps_finale' ? 285 : 292;
        const my = scene === 'alps_finale' ? 235 : 225;
        const glow = ctx.createRadialGradient(mx, my, 8, mx, my, 76);
        glow.addColorStop(0, 'rgba(255, 243, 196, 0.72)');
        glow.addColorStop(0.5, 'rgba(255, 224, 150, 0.22)');
        glow.addColorStop(1, 'rgba(255, 224, 150, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(mx, my, 76, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fff5cc';
        ctx.beginPath();
        ctx.arc(mx, my, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = scene === 'la_sunset' ? '#632960' : '#0c1f42';
        ctx.beginPath();
        ctx.arc(mx - 10, my - 5, 21, 0, Math.PI * 2);
        ctx.fill();
      }

      // Shimmering Aurora Ribbon in Alps Finale!
      if (scene === 'alps_finale') {
        for (let band = 0; band < 2; band++) {
          ctx.beginPath();
          for (let x = 100; x <= 425; x += 12) {
            const y =
              275 +
              band * 42 +
              Math.sin(x * 0.022 + this.elapsed * (1.1 + band * 0.3)) * 26 +
              Math.cos(x * 0.012 - this.elapsed * 0.7) * 14;
            if (x === 100) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle =
            band === 0 ? 'rgba(110, 247, 212, 0.34)' : 'rgba(255, 214, 122, 0.28)';
          ctx.lineWidth = 34;
          ctx.lineCap = 'round';
          ctx.stroke();
        }
      }

      // Distant landscape silhouette
      if (scene === 'la_sunset') {
        // Warm California palm silhouettes
        ctx.fillStyle = '#261433';
        ctx.fillRect(102, 575, 318, 95);
        // Palm trunks
        ctx.lineWidth = 7;
        ctx.strokeStyle = '#1d0d29';
        ctx.beginPath();
        ctx.moveTo(155, 650);
        ctx.quadraticCurveTo(170, 560, 198, 490);
        ctx.moveTo(355, 655);
        ctx.quadraticCurveTo(335, 575, 318, 515);
        ctx.stroke();
        // Palm fronds
        const drawFronds = (px: number, py: number) => {
          for (let a = 0; a < 6; a++) {
            const ang = (a / 6) * Math.PI * 2 + Math.sin(this.elapsed * 1.4) * 0.07;
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.quadraticCurveTo(
              px + Math.cos(ang) * 28,
              py + Math.sin(ang) * 12 - 12,
              px + Math.cos(ang) * 48,
              py + Math.sin(ang) * 26 + 8
            );
            ctx.lineWidth = 4;
            ctx.stroke();
          }
        };
        drawFronds(198, 490);
        drawFronds(318, 515);
      } else if (scene === 'london_lights') {
        // London skyline + Big Ben glowing clock silhouette
        ctx.fillStyle = '#151c33';
        ctx.beginPath();
        ctx.moveTo(100, 665);
        ctx.lineTo(100, 560);
        ctx.lineTo(165, 560);
        ctx.lineTo(165, 520);
        ctx.lineTo(220, 520);
        ctx.lineTo(220, 560);
        ctx.lineTo(310, 560);
        ctx.lineTo(310, 440);
        ctx.lineTo(332, 395); // Big Ben spire
        ctx.lineTo(354, 440);
        ctx.lineTo(354, 560);
        ctx.lineTo(425, 560);
        ctx.lineTo(425, 665);
        ctx.fill();
        // Glowing clock face
        ctx.fillStyle = '#ffe58f';
        ctx.beginPath();
        ctx.arc(332, 466, 12, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Snow-capped Alpine mountains!
        ctx.fillStyle = scene === 'rain' ? '#132136' : '#1b3556';
        ctx.beginPath();
        ctx.moveTo(100, 665);
        ctx.lineTo(155, 505);
        ctx.lineTo(228, 585);
        ctx.lineTo(318, 468);
        ctx.lineTo(425, 575);
        ctx.lineTo(425, 665);
        ctx.closePath();
        ctx.fill();

        // Moonlit snowy ridge highlight
        ctx.fillStyle = scene === 'rain' ? 'rgba(130,165,205,0.22)' : 'rgba(225,242,255,0.58)';
        ctx.beginPath();
        ctx.moveTo(318, 468);
        ctx.lineTo(345, 515);
        ctx.lineTo(324, 512);
        ctx.lineTo(312, 528);
        ctx.lineTo(295, 505);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(155, 505);
        ctx.lineTo(176, 540);
        ctx.lineTo(156, 535);
        ctx.lineTo(140, 546);
        ctx.closePath();
        ctx.fill();
      }

      // Falling rain streaks or snow flakes!
      if (scene === 'rain' || scene === 'clearing') {
        const rainOp = scene === 'rain' ? 0.65 : 0.22;
        ctx.strokeStyle = `rgba(185, 220, 255, ${rainOp})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (const r of this.rainDrops) {
          ctx.moveTo(r.x, r.y);
          ctx.lineTo(r.x - r.len * 0.22, r.y + r.len);
        }
        ctx.stroke();
        if (this.lightningAlpha > 0.01 && scene === 'rain') {
          ctx.fillStyle = `rgba(215, 235, 255, ${this.lightningAlpha * 0.55})`;
          ctx.fillRect(102, 118, 318, 548);
        }
      } else if (scene === 'snow' || scene === 'alps_finale' || scene === 'london_lights') {
        for (const f of this.windowFlakes) {
          ctx.fillStyle =
            scene === 'alps_finale' ? 'rgba(255, 248, 225, 0.85)' : 'rgba(235, 247, 255, 0.82)';
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    };

    if (this.sceneBlend < 1) {
      drawScene(this.prevWindowScene, 1);
      drawScene(this.windowScene, this.sceneBlend);
    } else {
      drawScene(this.windowScene, 1);
    }
    ctx.restore();
  }

  private renderStudioAmbientFX(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Warm lantern soft glow breathing
    const lanternPulse = 0.14 + 0.04 * Math.sin(this.elapsed * 2.1);
    const drawGlow = (x: number, y: number, r: number, rgba: string) => {
      const g = ctx.createRadialGradient(x, y, 4, x, y, r);
      g.addColorStop(0, rgba);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    };

    drawGlow(72, 130, 140, `rgba(255, 115, 40, ${lanternPulse})`);
    drawGlow(698, 132, 140, `rgba(255, 115, 40, ${lanternPulse})`);

    // Flickering desk candle glow (bottom-left)
    const candleFlicker = 0.25 + 0.08 * Math.sin(this.elapsed * 13) + 0.05 * Math.cos(this.elapsed * 21);
    drawGlow(26, 912, 65, `rgba(255, 196, 86, ${candleFlicker})`);
    drawGlow(75, 938, 52, `rgba(255, 180, 72, ${candleFlicker * 0.9})`);

    // Ambient shelf & window fairy lights
    const roomLights = [
      [530, 320], [532, 460], [534, 600], [108, 360], [112, 510],
    ];
    for (let i = 0; i < roomLights.length; i++) {
      const [lx, ly] = roomLights[i];
      const tw = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(this.elapsed * (2.6 + (i % 4) * 0.5) + i * 1.5));
      drawGlow(lx, ly, 16, i % 2 === 0 ? `rgba(255, 224, 130, ${tw * 0.42})` : `rgba(255, 168, 92, ${tw * 0.34})`);
    }

    // Twinkling Christmas tree baubles & fairy lights (follows real 3D tree rotation when tilted!)
    const treeLights = [
      [718, 410], [670, 505], [730, 535], [648, 590], [705, 620],
      [625, 690], [685, 725], [740, 710], [610, 780], [665, 815],
    ];
    ctx.save();
    if (Math.abs(this.treeTiltAngle) > 0.008) {
      ctx.translate(710, 910);
      ctx.rotate(-this.treeTiltAngle);
      ctx.translate(-710, -910);
    }
    for (let i = 0; i < treeLights.length; i++) {
      const [lx, ly] = treeLights[i];
      const tw = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(this.elapsed * (2.6 + (i % 5) * 0.5) + i * 1.3));
      drawGlow(lx, ly, 16, i % 3 === 0 ? `rgba(255, 224, 130, ${tw * 0.45})` : `rgba(255, 168, 92, ${tw * 0.35})`);
    }
    ctx.restore();
    ctx.restore();

    // Crisp source-over prompt badge when the real 3D Christmas tree is tilted by a rocket!
    if (this.treeTilted && this.isLive) {
      ctx.save();
      const bx = 610;
      const by = 598 + Math.sin(this.elapsed * 3) * 4;
      ctx.font = '800 16px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
      const label = '树歪了·点扶正';
      const bw = ctx.measureText(label).width + 24;
      ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
      ctx.shadowBlur = 12;
      ctx.fillStyle = this.treeHover ? 'rgba(245, 196, 81, 0.98)' : 'rgba(150, 24, 30, 0.94)';
      ctx.strokeStyle = '#ffe082';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(bx - bw / 2, by - 16, bw, 32, 16);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = this.treeHover ? '#241008' : '#fff5d6';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, bx, by + 1);
      ctx.restore();
    }
  }

  private renderDaxianAura(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    const cx = 392;
    const cy = 540;
    ctx.translate(cx, cy);

    // Soft volumetric backlight behind Daxian (no sharp wireframe circles crossing his face!)
    const pulse = 1 + Math.sin(this.elapsed * 2.4) * 0.05;
    const grad = ctx.createRadialGradient(0, 0, 48, 0, 0, 285 * pulse);
    if (this.mood === 'divine') {
      grad.addColorStop(0, 'rgba(245, 196, 81, 0.30)');
      grad.addColorStop(0.55, 'rgba(176, 120, 255, 0.14)');
      grad.addColorStop(1, 'rgba(245, 196, 81, 0)');
    } else {
      grad.addColorStop(0, 'rgba(255, 220, 110, 0.36)');
      grad.addColorStop(0.6, 'rgba(255, 145, 66, 0.14)');
      grad.addColorStop(1, 'rgba(255, 145, 66, 0)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 285 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Gentle floating golden dust motes behind shoulder silhouette
    for (let k = 0; k < 7; k++) {
      const a = this.elapsed * (0.45 + (k % 3) * 0.12) + k * 0.92;
      const rr = 148 + (k % 3) * 38;
      const mx = Math.cos(a) * rr;
      const my = Math.sin(a * 0.9) * rr * 0.72;
      const alpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(this.elapsed * 3.1 + k));
      ctx.fillStyle = `rgba(255, 232, 168, ${alpha})`;
      ctx.beginPath();
      ctx.arc(mx, my, 2.4 + (k % 2) * 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private renderDaxianPuppet(ctx: CanvasRenderingContext2D): void {
    // Progressive safe rendering: draw parts as soon as each asset is ready (never all-or-nothing blank!)
    const hasCoreHead = this.isImgReady('head');
    if (!hasCoreHead && !this.isImgReady('torso')) {
      if (this.coreAssetsDone) {
        // Offline / broken-asset graceful fallback avatar so stage is never blank
        ctx.save();
        ctx.translate(392, 660);
        const bg = ctx.createRadialGradient(0, -40, 20, 0, -40, 180);
        bg.addColorStop(0, 'rgba(255, 220, 130, 0.35)');
        bg.addColorStop(1, 'rgba(255, 220, 130, 0)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(0, -40, 180, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2d1a10';
        ctx.strokeStyle = '#f5c451';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.roundRect(-118, -110, 236, 148, 28);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffe59c';
        ctx.font = '800 28px "PingFang SC", "Noto Sans CJK SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('笑死了大仙', 0, -56);
        ctx.fillStyle = '#f5d7b0';
        ctx.font = '600 18px "PingFang SC", "Noto Sans CJK SC", sans-serif';
        ctx.fillText('直播间画面加载降级中', 0, -14);
        ctx.restore();
      }
      return;
    }

    // Daxian source plates are 896x1200; frame cleanly above wooden desk props!
    const pScale = 0.62;
    const anchorX = 392;
    const anchorY = 1006;

    const breath = Math.sin(this.elapsed * 2.4);
    const sway = Math.sin(this.elapsed * 1.15) * 0.018;
    const isSpeaking = this.elapsed < this.speakingUntil;
    const speakBob = isSpeaking ? Math.abs(Math.sin(this.elapsed * 19)) * -10 : 0;
    const laughBob = this.mood === 'laugh' || this.mood === 'celebrate'
      ? Math.sin(this.elapsed * 22) * 11
      : 0;
    const shockJitterX = this.mood === 'shock' ? (Math.random() - 0.5) * 8 : 0;
    const shockJitterY = this.mood === 'shock' ? (Math.random() - 0.5) * 6 : 0;

    ctx.save();
    ctx.translate(
      anchorX + shockJitterX,
      anchorY + this.bodyBounce + breath * 5 + speakBob + laughBob + shockJitterY
    );
    ctx.scale(pScale, pScale);
    // Shift so drawing uses native 896x1200 coordinates centered at (448, 1200)
    ctx.translate(-448, -1185);

    // --- SHOCK MODE: Dedicated full 3D shocked plate with live frantic eyes! ---
    if (this.mood === 'shock' && this.isImgReady('shock')) {
      ctx.save();
      ctx.translate(448, 860);
      ctx.rotate(Math.sin(this.elapsed * 32) * 0.03);
      ctx.translate(-448, -860);
      ctx.drawImage(this.images.shock, 0, 0);
      this.renderLiveEyes(ctx, true);
      ctx.restore();
      ctx.restore();
      return;
    }

    // --- ARTICULATED 2.5D LIVE2D PUPPET ---

    // 1. Left & Right Arms (pivoted cleanly at shoulders behind robe lapels!)
    const leftArmLift =
      this.shakerShake > 0
        ? -0.58 + Math.sin(this.elapsed * 36) * 0.25
        : this.mood === 'celebrate' || this.mood === 'laugh'
        ? -0.45 + Math.sin(this.elapsed * 16) * 0.22
        : this.heldTalismanImg && this.elapsed < this.heldTalismanUntil
        ? -0.52
        : Math.sin(this.elapsed * 1.8) * 0.04;

    const rightArmLift =
      this.mood === 'smug' || this.mood === 'divine'
        ? 0.52 + Math.sin(this.elapsed * 6) * 0.08
        : this.mood === 'celebrate' || this.mood === 'laugh'
        ? 0.45 - Math.sin(this.elapsed * 16) * 0.22
        : -Math.sin(this.elapsed * 1.8) * 0.04;

    if (this.isImgReady('arm_l')) {
      ctx.save();
      ctx.translate(250, 895);
      ctx.rotate(leftArmLift);
      ctx.translate(-250, -895);
      ctx.drawImage(this.images.arm_l, 0, 0);
      ctx.restore();
    }

    if (this.isImgReady('arm_r')) {
      ctx.save();
      ctx.translate(648, 895);
      ctx.rotate(rightArmLift);
      ctx.translate(-648, -895);
      ctx.drawImage(this.images.arm_r, 0, 0);
      ctx.restore();
    }

    // 2. Torso (black-gold robe + prayer beads + taiji pendant)
    if (this.isImgReady('torso')) {
      ctx.save();
      ctx.translate(448, 1020);
      ctx.scale(1 + breath * 0.012, 1 - breath * 0.008);
      ctx.rotate(sway * 0.5);
      ctx.translate(-448, -1020);
      ctx.drawImage(this.images.torso, 0, 0);
      ctx.restore();
    }

    // 3. Head Group (Ears + Head + Live Eyes + Live Mouth/Tongue + Hat!)
    const headTilt =
      sway * 1.4 +
      this.lookX * 0.055 +
      (this.mood === 'divine' ? -0.055 : 0) +
      (this.mood === 'laugh' ? Math.sin(this.elapsed * 20) * 0.065 : 0) +
      (this.mood === 'dizzy' ? Math.sin(this.elapsed * 11) * 0.11 : 0);

    const headScale = this.mood === 'divine' ? 1.035 : 1.0;

    ctx.save();
    ctx.translate(454, 825); // Neck pivot!
    ctx.rotate(headTilt);
    ctx.scale(headScale, headScale);
    ctx.translate(-454, -825);

    // 3a. Left & Right Ears (independent spring physics behind forehead & hat!)
    const earIdleL = Math.sin(this.elapsed * 2.1) * 0.035 + (this.mood === 'divine' ? -0.1 : 0);
    const earIdleR = Math.sin(this.elapsed * 2.1 + 0.9) * 0.035 + (this.mood === 'divine' ? 0.1 : 0);

    if (this.isImgReady('ear_l')) {
      ctx.save();
      ctx.translate(348, 392);
      ctx.rotate(this.earLAng * 0.055 + earIdleL);
      ctx.translate(-348, -392);
      ctx.drawImage(this.images.ear_l, 0, 0);
      ctx.restore();
    }
    if (this.isImgReady('ear_r')) {
      ctx.save();
      ctx.translate(566, 396);
      ctx.rotate(this.earRAng * 0.055 + earIdleR);
      ctx.translate(-566, -396);
      ctx.drawImage(this.images.ear_r, 0, 0);
      ctx.restore();
    }

    // 3b. Head base (with clean white sclera & authentic tortoiseshell glasses!)
    ctx.save();
    if (Math.abs(this.glassesCrook) > 0.004) {
      ctx.translate(454, 535);
      ctx.rotate(this.glassesCrook * 0.25);
      ctx.translate(-454, -535);
    }
    if (hasCoreHead) {
      ctx.drawImage(this.images.head, 0, 0);
      // 3c. REAL-TIME LIVING 3D EYES & EYELIDS & GLASSES GLARE!
      this.renderLiveEyes(ctx, false);
      // 3d. REAL-TIME LIP-SYNC MOUTH & WIGGLING TONGUE!
      this.renderLiveMouth(ctx, isSpeaking);
    }
    ctx.restore();

    // 3e. Embroidered Taoist Hat (independent bounce!)
    if (this.isImgReady('hat')) {
      ctx.save();
      ctx.translate(456, 392 + this.hatBounce * 1.4);
      ctx.rotate(this.hatBounce * 0.008 - headTilt * 0.25);
      ctx.translate(-456, -392);
      ctx.drawImage(this.images.hat, 0, 0);
      ctx.restore();
    }

    ctx.restore(); // End head group
    ctx.restore(); // End puppet transform
  }

  private renderLiveEyes(ctx: CanvasRenderingContext2D, isShock: boolean): void {
    // Exact eyeball centers in native 896x1200 space
    const leftEye = { cx: 328, cy: 516, rx: 69, ry: 68, defX: -28, defY: -6 };
    const rightEye = { cx: 583, cy: 536, rx: 64, ry: 63, defX: 34, defY: -2 };

    const drawSingleEye = (
      eye: typeof leftEye,
      blinkAmt: number,
      isLeft: boolean
    ) => {
      ctx.save();
      // Clip tightly to the 3D eyeball dome so iris & eyelids never spill over the tortoiseshell glasses frame!
      ctx.beginPath();
      ctx.ellipse(eye.cx, eye.cy, eye.rx, eye.ry, 0, 0, Math.PI * 2);
      ctx.clip();

      if (this.mood === 'laugh') {
        // 3D spherical plush gradient eyelid closing upward + warm cheek blush + gentle curved smile crease!
        const furG = ctx.createRadialGradient(eye.cx - 8, eye.cy - 20, 6, eye.cx, eye.cy + 14, eye.rx * 1.18);
        furG.addColorStop(0, '#f7efe7');
        furG.addColorStop(0.62, '#e6d7ca');
        furG.addColorStop(1, '#bda290');
        ctx.fillStyle = furG;
        ctx.fillRect(eye.cx - eye.rx - 4, eye.cy - eye.ry - 4, eye.rx * 2 + 8, eye.ry * 2 + 8);

        // Soft warm lower cheek puff pushing upward
        const blushG = ctx.createRadialGradient(eye.cx, eye.cy + eye.ry * 0.52, 4, eye.cx, eye.cy + eye.ry * 0.52, eye.rx * 0.85);
        blushG.addColorStop(0, 'rgba(232, 162, 144, 0.30)');
        blushG.addColorStop(1, 'rgba(232, 162, 144, 0)');
        ctx.fillStyle = blushG;
        ctx.fillRect(eye.cx - eye.rx - 4, eye.cy - 10, eye.rx * 2 + 8, eye.ry + 16);

        // Soft cast shadow under joyful arc + tapered plush eye crease
        ctx.strokeStyle = 'rgba(58, 34, 24, 0.22)';
        ctx.lineWidth = 8.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(eye.cx - 33, eye.cy + 8);
        ctx.quadraticCurveTo(eye.cx, eye.cy - 16, eye.cx + 33, eye.cy + 8);
        ctx.stroke();

        ctx.strokeStyle = '#533527';
        ctx.lineWidth = 4.6;
        ctx.beginPath();
        ctx.moveTo(eye.cx - 34, eye.cy + 6);
        ctx.quadraticCurveTo(eye.cx, eye.cy - 18, eye.cx + 34, eye.cy + 6);
        ctx.stroke();

        ctx.restore();
        return;
      }

      // Subtle curved ambient sclera depth shadow inside upper glasses socket
      const scleraTopG = ctx.createLinearGradient(0, eye.cy - eye.ry, 0, eye.cy - eye.ry + 28);
      scleraTopG.addColorStop(0, 'rgba(52, 32, 22, 0.20)');
      scleraTopG.addColorStop(1, 'rgba(52, 32, 22, 0)');
      ctx.fillStyle = scleraTopG;
      ctx.fillRect(eye.cx - eye.rx - 4, eye.cy - eye.ry - 4, eye.rx * 2 + 8, 34);

      // Compute authentic slightly wall-eyed rabbit iris position + live tracking!
      const crazyBiasX = isLeft ? -16 : 18;
      const jitterX = isShock ? (Math.random() - 0.5) * 14 : 0;
      const jitterY = isShock ? (Math.random() - 0.5) * 14 : 0;
      const maxOffset = isShock ? 24 : 31;
      const ix = eye.cx + crazyBiasX * 0.48 + this.lookX * maxOffset + jitterX;
      const iy = eye.cy - 4 + this.lookY * (maxOffset * 0.8) + jitterY;

      if (this.mood === 'dizzy') {
        ctx.save();
        ctx.translate(eye.cx, eye.cy);
        ctx.rotate(this.elapsed * (isLeft ? 9 : -9));
        ctx.strokeStyle = '#1d7e91';
        ctx.lineWidth = 5;
        ctx.beginPath();
        for (let a = 0; a < Math.PI * 6; a += 0.25) {
          const r = a * 2.3;
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          if (a === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.restore();
      } else {
        // Always keep Daxian's iconic 3D cyan-teal glossy iris (including greedy mood!)
        const irisR = isShock ? 23 : 27;
        const pupilR = isShock ? 9 : 13;

        const ig = ctx.createRadialGradient(ix - 5, iy - 5, 3, ix, iy, irisR);
        ig.addColorStop(0, '#62d7eb');
        ig.addColorStop(0.58, '#289bb0');
        ig.addColorStop(0.88, '#176273');
        ig.addColorStop(1, '#0e3c47');
        ctx.fillStyle = ig;
        ctx.beginPath();
        ctx.arc(ix, iy, irisR, 0, Math.PI * 2);
        ctx.fill();

        // Subtle warm golden inner ring reflection only when scheming/greedy
        if (this.mood === 'greedy') {
          ctx.strokeStyle = 'rgba(255, 214, 110, 0.34)';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(ix, iy, irisR - 2, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Deep glossy pupil
        ctx.fillStyle = '#091114';
        ctx.beginPath();
        ctx.arc(ix, iy, pupilR, 0, Math.PI * 2);
        ctx.fill();

        // Primary & secondary studio ring-light catchlights!
        ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
        ctx.beginPath();
        ctx.ellipse(ix - 9, iy - 9, 6.5, 5, -0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.beginPath();
        ctx.arc(ix + 8, iy + 8, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Soft 3D contoured plush-fur eyelids (curved Bézier lid paths + cast eyeball shadows!)
      let topLid = blinkAmt;
      let botLid = blinkAmt * 0.22;
      if (this.mood === 'divine') {
        topLid = Math.max(topLid, 0.34);
        botLid = Math.max(botLid, 0.24);
      } else if (this.mood === 'smug') {
        topLid = Math.max(topLid, isLeft ? 0.30 : 0.42);
      }

      if (topLid > 0.01) {
        const lidY = eye.cy - eye.ry + topLid * (eye.ry * 1.88);
        const sag = 11 * Math.sin(Math.min(1, topLid) * Math.PI);

        // Cast soft shadow onto eyeball dome right under the upper eyelid margin
        const castG = ctx.createLinearGradient(0, lidY - 2, 0, lidY + 15);
        castG.addColorStop(0, 'rgba(42, 24, 16, 0.28)');
        castG.addColorStop(1, 'rgba(42, 24, 16, 0)');
        ctx.fillStyle = castG;
        ctx.beginPath();
        ctx.moveTo(eye.cx - eye.rx - 4, lidY - 3);
        ctx.quadraticCurveTo(eye.cx, lidY + sag, eye.cx + eye.rx + 4, lidY - 3);
        ctx.lineTo(eye.cx + eye.rx + 4, lidY + 16);
        ctx.quadraticCurveTo(eye.cx, lidY + sag + 16, eye.cx - eye.rx - 4, lidY + 16);
        ctx.closePath();
        ctx.fill();

        // Spherical plush-fur upper lid volume (linear gradient avoids radial cone degeneracy at full blink!)
        const lidGrad = ctx.createLinearGradient(0, eye.cy - eye.ry - 4, 0, lidY + sag + 6);
        lidGrad.addColorStop(0, '#f7eee5');
        lidGrad.addColorStop(0.65, '#e4d4c6');
        lidGrad.addColorStop(1, '#baa08e');
        ctx.fillStyle = lidGrad;
        ctx.beginPath();
        ctx.moveTo(eye.cx - eye.rx - 4, eye.cy - eye.ry - 4);
        ctx.lineTo(eye.cx + eye.rx + 4, eye.cy - eye.ry - 4);
        ctx.lineTo(eye.cx + eye.rx + 4, lidY - 3);
        ctx.quadraticCurveTo(eye.cx, lidY + sag, eye.cx - eye.rx - 4, lidY - 3);
        ctx.closePath();
        ctx.fill();

        // Refined soft upper lid crease (no heavy boxy comic bars)
        ctx.strokeStyle = 'rgba(84, 52, 38, 0.72)';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(eye.cx - eye.rx, lidY - 2);
        ctx.quadraticCurveTo(eye.cx, lidY + sag, eye.cx + eye.rx, lidY - 2);
        ctx.stroke();
      }

      if (botLid > 0.01) {
        const lidY = eye.cy + eye.ry - botLid * (eye.ry * 1.42);
        const rise = 8 * Math.sin(Math.min(1, botLid) * Math.PI);
        const botGrad = ctx.createLinearGradient(0, lidY - rise, 0, eye.cy + eye.ry + 4);
        botGrad.addColorStop(0, '#eaded3');
        botGrad.addColorStop(1, '#cbb5a5');
        ctx.fillStyle = botGrad;
        ctx.beginPath();
        ctx.moveTo(eye.cx - eye.rx - 4, lidY + 2);
        ctx.quadraticCurveTo(eye.cx, lidY - rise, eye.cx + eye.rx + 4, lidY + 2);
        ctx.lineTo(eye.cx + eye.rx + 4, eye.cy + eye.ry + 6);
        ctx.lineTo(eye.cx - eye.rx - 4, eye.cy + eye.ry + 6);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(104, 72, 56, 0.56)';
        ctx.lineWidth = 2.1;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(eye.cx - eye.rx, lidY + 2);
        ctx.quadraticCurveTo(eye.cx, lidY - rise, eye.cx + eye.rx, lidY + 2);
        ctx.stroke();
      }

      // Dramatic diagonal anime lens glare sweep (pushed glasses or greedy mood shimmer!)
      const activeGlint =
        this.glassesGlint > 0.01
          ? this.glassesGlint
          : this.mood === 'greedy'
          ? 0.45 + 0.2 * Math.sin(this.elapsed * 3.4)
          : 0;
      if (activeGlint > 0.01) {
        const sweepPhase = this.glassesGlint > 0.01 ? 1 - this.glassesGlint : (this.elapsed * 0.42) % 1;
        const sweepX = eye.cx - eye.rx * 1.55 + sweepPhase * (eye.rx * 3.1);
        ctx.save();
        ctx.translate(sweepX, eye.cy);
        ctx.rotate(0.45);
        ctx.fillStyle = `rgba(255, 255, 255, ${activeGlint * 0.58})`;
        ctx.fillRect(-13, -eye.ry * 1.5, 24, eye.ry * 3);
        ctx.fillRect(17, -eye.ry * 1.5, 7, eye.ry * 3);
        ctx.restore();
      }

      ctx.restore();
    };

    drawSingleEye(leftEye, this.blinkL, true);
    drawSingleEye(rightEye, this.blinkR, false);

    // Subtle floating gold coins OUTSIDE the tortoiseshell frames during greedy mood (never inside eyes!)
    if (this.mood === 'greedy') {
      const coins = [
        { x: 166, y: 406, r: 13, phase: 0 },
        { x: 742, y: 416, r: 12, phase: 1.9 },
        { x: 760, y: 492, r: 9.5, phase: 3.4 },
      ];
      for (const coin of coins) {
        const cy = coin.y + Math.sin(this.elapsed * 3.6 + coin.phase) * 7;
        ctx.save();
        ctx.translate(coin.x, cy);
        ctx.rotate(Math.sin(this.elapsed * 2.2 + coin.phase) * 0.16);
        const cg = ctx.createRadialGradient(-3, -3, 1, 0, 0, coin.r);
        cg.addColorStop(0, '#fff7c2');
        cg.addColorStop(0.55, '#f2ba36');
        cg.addColorStop(1, '#9d5e0d');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(0, 0, coin.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 244, 180, 0.85)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = 'rgba(92, 48, 4, 0.85)';
        ctx.fillRect(-coin.r * 0.25, -coin.r * 0.25, coin.r * 0.5, coin.r * 0.5);
        ctx.restore();
      }
    }
  }

  private renderLiveMouth(ctx: CanvasRenderingContext2D, isSpeaking: boolean): void {
    // Seamless 3D lip-sync: modulate inner cavity pulse & dynamic floppy tongue bounce!
    if (isSpeaking) {
      const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 24);
      ctx.save();
      // Subtle warm tongue-shadow vibration inside mouth cavity during syllables
      ctx.fillStyle = `rgba(38, 12, 10, ${(1 - pulse) * 0.42})`;
      ctx.beginPath();
      ctx.ellipse(455, 720, 74, 26 + pulse * 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Playful independent animated tongue overlay (bounces & wiggles vividly while talking or laughing!)
    if (this.isImgReady('tongue')) {
      const wiggle = isSpeaking
        ? Math.sin(this.elapsed * 26) * 0.13
        : this.mood === 'laugh'
        ? Math.sin(this.elapsed * 28) * 0.14
        : Math.sin(this.elapsed * 3.2) * 0.035;
      const scaleY = isSpeaking ? 0.9 + Math.abs(Math.sin(this.elapsed * 22)) * 0.18 : 1.0;
      const bounceY = isSpeaking ? Math.sin(this.elapsed * 24) * 8 : Math.sin(this.elapsed * 2.4) * 2.5;
      ctx.save();
      ctx.translate(485, 735);
      ctx.rotate(wiggle);
      ctx.scale(1, scaleY);
      ctx.translate(-485, -735 + bounceY);
      ctx.drawImage(this.images.tongue, 0, 0);
      ctx.restore();
    }
  }

  private drawSteamedDumpling(ctx: CanvasRenderingContext2D, x: number, y: number, scale = 1): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    // Warm shaded crescent dumpling body
    const dg = ctx.createRadialGradient(-3, -4, 1, 0, 1, 14);
    dg.addColorStop(0, '#fffdf5');
    dg.addColorStop(0.62, '#f5e6c8');
    dg.addColorStop(1, '#d7b98b');
    ctx.fillStyle = dg;
    ctx.strokeStyle = 'rgba(138, 98, 56, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-12, 4);
    ctx.quadraticCurveTo(0, -11, 12, 4);
    ctx.quadraticCurveTo(0, 9, -12, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Pleated top ridge
    ctx.strokeStyle = 'rgba(176, 134, 86, 0.55)';
    ctx.lineWidth = 1.1;
    for (let px = -7; px <= 7; px += 3.5) {
      ctx.beginPath();
      ctx.moveTo(px, -3.5 + Math.abs(px) * 0.22);
      ctx.lineTo(px * 0.72, 1.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderAltarProps(ctx: CanvasRenderingContext2D): void {
    const uiSans = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
    const uiBrush = '"STKaiti", "Kaiti SC", "KaiTi", "Noto Serif CJK SC", serif';

    // Organic zero-clutter story cue: calm, gentle golden breathing aura behind the relevant prop
    if (this.highlightedProp && this.isLive) {
      const hp = PROP_LAYOUT[this.highlightedProp];
      const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 2.1);
      ctx.save();
      const hg = ctx.createRadialGradient(hp.x, hp.y, 12, hp.x, hp.y, hp.r + 16 + pulse * 8);
      hg.addColorStop(0, `rgba(255, 224, 122, ${0.24 + pulse * 0.16})`);
      hg.addColorStop(0.65, `rgba(245, 180, 60, ${0.1 + pulse * 0.09})`);
      hg.addColorStop(1, 'rgba(245, 180, 60, 0)');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(hp.x, hp.y, hp.r + 20 + pulse * 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(255, 232, 146, ${0.32 + pulse * 0.28})`;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(hp.x, hp.y, hp.r - 3 + pulse * 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const drawPropBadge = (x: number, y: number, label: string, hovered: boolean) => {
      ctx.save();
      ctx.font = `700 17px ${uiSans}`;
      const w = ctx.measureText(label).width + 20;
      const bx = x - w / 2;
      const by = y + 39;
      ctx.fillStyle = hovered ? 'rgba(245, 196, 81, 0.96)' : 'rgba(20, 11, 8, 0.78)';
      ctx.strokeStyle = hovered ? '#fff3cc' : 'rgba(245, 196, 81, 0.52)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(bx, by, w, 27, 13.5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = hovered ? '#231108' : '#ffe8b0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x, by + 14);
      ctx.restore();
    };

    // 1. Bamboo Divination Cup (签筒)
    {
      const p = PROP_LAYOUT.shaker;
      const hov = this.propHover === 'shaker';
      ctx.save();
      ctx.translate(p.x, p.y);
      const shakeRot = this.shakerShake > 0 ? Math.sin(this.elapsed * 48) * 0.34 * this.shakerShake : 0;
      const lift = hov ? -6 : 0;
      ctx.translate(0, lift);
      ctx.rotate(shakeRot);

      // Soft contact shadow
      ctx.fillStyle = 'rgba(0,0,0,0.48)';
      ctx.beginPath();
      ctx.ellipse(0, 34, 34, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      // Fortune sticks poking out of bamboo cup!
      for (let i = -3; i <= 3; i++) {
        ctx.save();
        ctx.rotate(i * 0.085);
        ctx.fillStyle = i === 0 ? '#f7d060' : '#d6a46c';
        ctx.fillRect(-3.5, -52 - Math.abs(i % 2) * 8, 7, 46);
        ctx.fillStyle = '#c1292e';
        ctx.fillRect(-3.5, -52 - Math.abs(i % 2) * 8, 7, 10);
        ctx.restore();
      }
      // Bamboo cylinder
      const bg = ctx.createLinearGradient(-28, 0, 28, 0);
      bg.addColorStop(0, '#502a12');
      bg.addColorStop(0.32, '#a76a38');
      bg.addColorStop(0.68, '#75421f');
      bg.addColorStop(1, '#34190a');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(-27, -22, 54, 58, 8);
      ctx.fill();
      ctx.strokeStyle = hov ? '#ffe17d' : '#c98e4b';
      ctx.lineWidth = hov ? 2.5 : 1.5;
      ctx.stroke();

      // Specular vertical wood sheen
      ctx.fillStyle = 'rgba(255, 240, 200, 0.14)';
      ctx.fillRect(-13, -18, 7, 50);

      // Brass rims
      const rim = ctx.createLinearGradient(-27, 0, 27, 0);
      for (const [offset, tone] of [[0, '#613209'], [0.23, '#d99337'], [0.4, '#ffedb2'], [0.65, '#ce8831'], [0.94, '#80501e'], [1, '#ffcb71']] as const) {
        rim.addColorStop(offset, tone);
      }
      ctx.fillStyle = rim;
      for (const y of [-20, 27]) {
        ctx.beginPath();
        ctx.roundRect(-28, y, 56, 5, 2);
        ctx.fill();
      }
      // Crimson lacquer plaque + gold 签 character
      ctx.fillStyle = '#7e171b';
      ctx.beginPath();
      ctx.roundRect(-14, -7, 28, 28, 5);
      ctx.fill();
      ctx.strokeStyle = '#e2b254';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#f9d66b';
      ctx.font = `700 20px ${uiBrush}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('签', 0, 7.5);
      ctx.restore();
      drawPropBadge(p.x, p.y, p.label, hov);
    }

    // 2. Cinnabar Brush & Yellow Talisman Pad (写符)
    {
      const p = PROP_LAYOUT.brush;
      const hov = this.propHover === 'brush';
      ctx.save();
      ctx.translate(p.x, p.y + (hov ? -6 : 0));
      ctx.fillStyle = 'rgba(0,0,0,0.44)';
      ctx.beginPath();
      ctx.ellipse(0, 32, 42, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      // Underlying sheet for stack depth
      ctx.save();
      ctx.rotate(-0.16);
      ctx.fillStyle = '#d1983a';
      ctx.beginPath();
      ctx.roundRect(-28, -22, 54, 50, 5);
      ctx.fill();
      ctx.restore();

      // Top yellow talisman parchment
      ctx.save();
      ctx.rotate(-0.07);
      const paper = ctx.createLinearGradient(-24, -24, 28, 30);
      paper.addColorStop(0, '#fff3b8');
      paper.addColorStop(0.5, '#ffcf56');
      paper.addColorStop(1, '#b86c20');
      ctx.fillStyle = paper;
      ctx.strokeStyle = hov ? '#fff2b2' : '#9c6615';
      ctx.lineWidth = hov ? 2.5 : 1.8;
      ctx.beginPath();
      ctx.roundRect(-30, -24, 56, 52, 5);
      ctx.fill();
      ctx.stroke();
      // Red cinnabar brush strokes preview
      ctx.strokeStyle = '#c81d25';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-14, -12);
      ctx.lineTo(12, -12);
      ctx.moveTo(-1, -16);
      ctx.lineTo(-1, 16);
      ctx.moveTo(-12, 4);
      ctx.quadraticCurveTo(0, -4, 14, 10);
      ctx.stroke();
      ctx.restore();

      // Wooden brush resting diagonally across
      ctx.save();
      ctx.rotate(0.58);
      const handle = ctx.createLinearGradient(-4, 0, 4, 0);
      handle.addColorStop(0, '#321306');
      handle.addColorStop(0.33, '#cb8450');
      handle.addColorStop(0.8, '#612817');
      handle.addColorStop(1, '#26130a');
      ctx.fillStyle = handle;
      ctx.beginPath();
      ctx.roundRect(-4, -44, 8, 66, 3);
      ctx.fill();
      ctx.fillStyle = '#edb85d';
      ctx.fillRect(-4, 16, 8, 5);
      ctx.fillStyle = '#d62828';
      ctx.beginPath();
      ctx.moveTo(-4, 22);
      ctx.lineTo(4, 22);
      ctx.lineTo(0, 38);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.restore();
      drawPropBadge(p.x, p.y, p.label, hov);
    }

    // 3. Flippable Carved Wooden Sign (不准不要钱 / 俗钱退散 / 仙家也要吃饭)
    {
      const p = PROP_LAYOUT.sign;
      const hov = this.propHover === 'sign';
      ctx.save();
      ctx.translate(p.x, p.y + (hov ? -6 : 0));
      const scaleX = this.signFlipAnim > 0 ? Math.abs(Math.cos(this.signFlipAnim * Math.PI)) : 1;
      ctx.scale(Math.max(0.08, scaleX), 1);

      ctx.fillStyle = 'rgba(0,0,0,0.48)';
      ctx.beginPath();
      ctx.ellipse(0, 33, 50, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      // Small dark wood pedestal feet
      ctx.fillStyle = '#3b1c0b';
      ctx.fillRect(-34, 26, 12, 8);
      ctx.fillRect(22, 26, 12, 8);

      // Carved wooden board with bevel & brass corner studs
      const sg = ctx.createLinearGradient(-48, -28, 48, 28);
      sg.addColorStop(0, '#c89b62');
      sg.addColorStop(0.45, '#ecd09a');
      sg.addColorStop(1, '#9d6b36');
      ctx.fillStyle = sg;
      ctx.strokeStyle = hov ? '#fff0a8' : '#4a2811';
      ctx.lineWidth = hov ? 3.5 : 3;
      ctx.beginPath();
      ctx.roundRect(-51, -28, 102, 58, 7);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(92, 48, 16, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(-45, -22, 90, 46, 4);
      ctx.stroke();

      ctx.fillStyle = '#f4c85d';
      for (const [cx, cy] of [[-44, -21], [44, -21], [-44, 23], [44, 23]]) {
        ctx.beginPath();
        ctx.arc(cx, cy, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }

      const [line1, line2] = SIGN_LABELS[this.signMode];
      ctx.fillStyle = this.signMode === 2 ? '#b5171e' : '#2e1608';
      ctx.font = `900 16px ${uiSans}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(line1, 0, -9);
      ctx.font = `700 15px ${uiSans}`;
      ctx.fillText(line2, 0, 12);

      ctx.restore();
      drawPropBadge(p.x, p.y, p.label, hov);
    }

    // 4. Mystic Crystal Ball (水晶球 — tap or rub to charge!)
    {
      const p = PROP_LAYOUT.crystal;
      const hov = this.propHover === 'crystal';
      ctx.save();
      ctx.translate(p.x, p.y + (hov ? -6 : 0));
      ctx.fillStyle = 'rgba(0,0,0,0.46)';
      ctx.beginPath();
      ctx.ellipse(0, 33, 36, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      // Ornate bronze stand
      const standG = ctx.createLinearGradient(-24, 16, 24, 32);
      standG.addColorStop(0, '#3e2313');
      standG.addColorStop(0.5, '#7a4d28');
      standG.addColorStop(1, '#2b160b');
      ctx.fillStyle = standG;
      ctx.beginPath();
      ctx.roundRect(-24, 16, 48, 16, 6);
      ctx.fill();
      ctx.strokeStyle = '#e2b254';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Outer psychic glow
      const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 3.5) + this.crystalCharge * 0.9;
      const og = ctx.createRadialGradient(0, -8, 10, 0, -8, 50 + this.crystalCharge * 22);
      og.addColorStop(0, `rgba(196, 125, 255, ${0.35 + pulse * 0.2})`);
      og.addColorStop(1, 'rgba(130, 60, 220, 0)');
      ctx.fillStyle = og;
      ctx.beginPath();
      ctx.arc(0, -8, 52 + this.crystalCharge * 22, 0, Math.PI * 2);
      ctx.fill();

      // Crystal sphere
      const cg = ctx.createRadialGradient(-10, -20, 4, 0, -8, 32);
      cg.addColorStop(0, '#f3dcff');
      cg.addColorStop(0.35, '#9d4edd');
      cg.addColorStop(0.75, '#4c1d95');
      cg.addColorStop(1, '#1e0b42');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, -8, 31, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(250,226,255,.76)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, -8, 29, -0.5, 1.28);
      ctx.stroke();

      // Internal swirling golden nebula dots
      for (let i = 0; i < 6; i++) {
        const a = this.elapsed * (1.8 + this.crystalCharge * 5) + i * 1.05;
        const rr = 10 + (i % 3) * 6;
        ctx.fillStyle = 'rgba(255, 232, 160, 0.85)';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * rr, -8 + Math.sin(a * 1.2) * rr * 0.7, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
      // Specular glass highlight
      ctx.fillStyle = 'rgba(255,255,255,0.68)';
      ctx.beginPath();
      ctx.ellipse(-11, -21, 9, 5, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      drawPropBadge(p.x, p.y, this.crystalCharge > 0.1 ? '揉搓起卦中…' : p.label, hov);
    }

    // 5. Daily Piggy Mascot (小红猪 + 动画偷饺子 + 符箓封印) OR Real 3D Christmas Cake in Finale!
    {
      const p = PROP_LAYOUT.piggy;
      const hov = this.propHover === 'piggy';
      const hop = this.piggyBounce > 0 ? Math.sin(this.piggyBounce * Math.PI) * -22 : 0;

      // Chain Reaction #2: Piggy trots across desk to a porcelain plate & steals a steaming dumpling!
      let heistOffsetX = 0;
      let heistOffsetY = 0;
      let heistFacingLeft = false;
      const heistActive = !this.finaleCakeActive && this.dumplingHeistTimer > 0;
      const heistProg = heistActive ? 1 - this.dumplingHeistTimer : 0; // 0 -> 1
      if (heistActive) {
        const dash = Math.sin(heistProg * Math.PI);
        heistOffsetX = -dash * 84;
        heistOffsetY = -Math.abs(Math.sin(heistProg * Math.PI * 3.5)) * 12;
        heistFacingLeft = heistProg < 0.5;

        // Draw shaded 3D porcelain dumpling plate + gentle rising steam curls
        ctx.save();
        ctx.translate(p.x - 86, p.y + 10);
        ctx.fillStyle = 'rgba(0,0,0,0.36)';
        ctx.beginPath();
        ctx.ellipse(0, 15, 34, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        const plateG = ctx.createRadialGradient(-6, 6, 4, 0, 11, 34);
        plateG.addColorStop(0, '#fffdf7');
        plateG.addColorStop(0.75, '#f0e2c8');
        plateG.addColorStop(1, '#c5ae86');
        ctx.fillStyle = plateG;
        ctx.strokeStyle = '#d4a359';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(0, 11, 32, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Steamed dumplings on plate (one disappears once Piggy grabs it at prog >= 0.48!)
        if (heistProg < 0.48) {
          this.drawSteamedDumpling(ctx, -10, 4, 0.92);
          this.drawSteamedDumpling(ctx, 10, 5, 0.95);
        } else {
          this.drawSteamedDumpling(ctx, 10, 5, 0.95);
        }
        // Subtle rising steam wisps
        ctx.strokeStyle = 'rgba(255, 250, 240, 0.45)';
        ctx.lineWidth = 1.6;
        for (let s = -1; s <= 1; s += 2) {
          const sy = -6 - ((this.elapsed * 22 + (s > 0 ? 10 : 0)) % 18);
          ctx.beginPath();
          ctx.moveTo(s * 8, sy + 10);
          ctx.quadraticCurveTo(s * 8 + Math.sin(this.elapsed * 5 + s) * 4, sy + 4, s * 8, sy - 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.save();
      ctx.translate(p.x + heistOffsetX, p.y + (hov ? -6 : 0) + hop + heistOffsetY);

      ctx.fillStyle = 'rgba(0,0,0,0.46)';
      ctx.beginPath();
      ctx.ellipse(0, 32 - hop * 0.4, 42, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      if (this.finaleCakeActive) {
        if (this.isImgReady('cake_whole')) {
          const cw = 96;
          const ch = 88;
          ctx.drawImage(this.images.cake_whole, -cw / 2, -ch / 2 - 8, cw, ch);
          if (this.cakeCut) {
            const lift = Math.sin(this.cakeSliceAnim * Math.PI) * 12;
            ctx.save();
            ctx.translate(28, -14 - lift);
            ctx.rotate(0.16);
            ctx.fillStyle = '#fff5e4';
            ctx.strokeStyle = '#c83e4d';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.roundRect(-13, -8, 26, 20, 4);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#e63946';
            ctx.fillRect(-13, -10, 26, 5);
            ctx.restore();
          } else {
            // Warm glowing candle flame atop the 3D cake!
            const fSize = 7 + Math.sin(this.elapsed * 18) * 1.5;
            ctx.fillStyle = 'rgba(255, 205, 92, 0.35)';
            ctx.beginPath();
            ctx.arc(0, -46, 16, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ff9f1c';
            ctx.beginPath();
            ctx.ellipse(0, -46, fSize * 0.6, fSize, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#fff3b0';
            ctx.beginPath();
            ctx.arc(0, -44, 3, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          // Graceful vector fallback cake
          ctx.fillStyle = '#fff5e4';
          ctx.beginPath();
          ctx.roundRect(-36, -10, 72, 40, 10);
          ctx.fill();
          ctx.fillStyle = '#e63946';
          ctx.beginPath();
          ctx.roundRect(-38, -14, 76, 15, 8);
          ctx.fill();
        }
      } else {
        // Choose animated pig_run / pig_food sprite during dumpling heist, or crisp upgraded prop_piggy_red
        const frameIdx = Math.floor(this.elapsed * 10) % 4;
        const heistKey =
          heistActive && heistProg >= 0.45
            ? `pig_food_${frameIdx}`
            : heistActive
            ? `pig_run_${frameIdx}`
            : 'piggy_red';
        const drawKey = this.isImgReady(heistKey) ? heistKey : 'piggy_red';
        if (this.isImgReady(drawKey)) {
          ctx.save();
          if (heistFacingLeft) ctx.scale(-1, 1);
          const w = 96;
          const h = 92;
          ctx.drawImage(this.images[drawKey], -w / 2, -h / 2 - 6, w, h);
          ctx.restore();
          // Hand-drawn dumpling in Piggy's mouth on the dash back!
          if (heistActive && heistProg >= 0.48) {
            this.drawSteamedDumpling(ctx, 26, 2, 0.78);
          }
        }

        // Miniature player-drawn talisman slapped onto desk Red Piggy when sealed!
        if (this.piggySealedImg && this.elapsed < this.piggySealedUntil) {
          ctx.save();
          ctx.translate(4, -8);
          ctx.rotate(0.18 + Math.sin(this.elapsed * 5) * 0.04);
          ctx.shadowColor = 'rgba(255, 208, 82, 0.75)';
          ctx.shadowBlur = 10;
          ctx.drawImage(this.piggySealedImg, -17, -25, 34, 50);
          ctx.restore();
        }
      }
      ctx.restore();
      const badgeLabel = this.finaleCakeActive
        ? this.cakeCut
          ? '再切一口蛋糕'
          : '切圣诞蛋糕'
        : this.piggySealedImg && this.elapsed < this.piggySealedUntil
        ? '已贴符·小红猪'
        : p.label;
      drawPropBadge(p.x, p.y, badgeLabel, hov);
    }
  }

  private renderHeldTalisman(ctx: CanvasRenderingContext2D): void {
    if (!this.heldTalismanImg) return;
    const rem = this.heldTalismanUntil - this.elapsed;
    const alpha = Math.min(1, rem * 1.5);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(182, 650 + Math.sin(this.elapsed * 3.5) * 8);
    ctx.rotate(-0.14 + Math.sin(this.elapsed * 2.4) * 0.04);

    // Golden shadow glow
    ctx.shadowColor = 'rgba(255, 208, 82, 0.72)';
    ctx.shadowBlur = 24;
    ctx.drawImage(this.heldTalismanImg, -82, -124, 164, 248);
    ctx.restore();
  }

  private renderFortuneStickPop(ctx: CanvasRenderingContext2D): void {
    const st = this.flyingStickText;
    if (!st) return;
    const alpha = Math.min(1, st.timer * 1.4);
    ctx.save();
    ctx.globalAlpha = alpha;
    const cx = 195;
    const cy = 620 + Math.sin(this.elapsed * 4) * 5;
    ctx.translate(cx, cy);
    ctx.rotate(-0.08);

    // Bamboo fortune stick plaque
    const grad = ctx.createLinearGradient(-58, -110, 58, 110);
    grad.addColorStop(0, '#f5d284');
    grad.addColorStop(1, '#c98b3e');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#6b2d0c';
    ctx.lineWidth = 3.5;
    ctx.shadowColor = 'rgba(255, 206, 92, 0.65)';
    ctx.shadowBlur = 20;
    ctx.beginPath();
    ctx.roundRect(-64, -95, 128, 188, 14);
    ctx.fill();
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.fillStyle = '#b5171e';
    ctx.font = '900 26px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(st.rank, 0, -48);

    ctx.fillStyle = '#2d1407';
    ctx.font = '700 20px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
    const chars = st.title;
    // Wrap into two lines if needed
    if (chars.length > 5) {
      ctx.fillText(chars.slice(0, 5), 0, 2);
      ctx.fillText(chars.slice(5, 10), 0, 32);
    } else {
      ctx.fillText(chars, 0, 12);
    }
    ctx.restore();
  }

  private renderHostBubble(ctx: CanvasRenderingContext2D): void {
    const rem = this.hostCaptionUntil - this.elapsed;
    const alpha = Math.min(1, rem * 2.2);
    ctx.save();
    ctx.globalAlpha = alpha;

    ctx.font = '700 20px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
    const maxW = this.callerPiPActive ? 355 : 410;
    const noLineStart = /^[，。！？、；：）》】”’…~—.,!?;:]/;
    const words = Array.from(this.hostCaption);
    const lines: string[] = [];
    let cur = '';
    for (const ch of words) {
      if (ctx.measureText(cur + ch).width > maxW - 32 && cur.length > 0) {
        if (noLineStart.test(ch) && cur.length > 1) {
          // Pull punctuation onto current line if barely over, or pull last char down with it
          if (ctx.measureText(cur + ch).width <= maxW - 14) {
            lines.push(cur + ch);
            cur = '';
          } else {
            const prevArr = Array.from(cur);
            const carry = prevArr.pop() || '';
            lines.push(prevArr.join(''));
            cur = carry + ch;
          }
        } else {
          lines.push(cur);
          cur = ch;
        }
      } else {
        cur += ch;
      }
    }
    if (cur) lines.push(cur);
    const shown = lines.slice(0, 3);
    if (lines.length > 3 && shown[2]) {
      shown[2] = shown[2].slice(0, -1) + '…';
    }

    const bw = Math.min(
      maxW + 10,
      Math.max(...shown.map((l) => ctx.measureText(l).width)) + 34
    );
    const bh = shown.length * 28 + 20;
    // Stay strictly inside mobile visible horizontal frame (x >= 88) AND left of Caller PiP (x <= 462)!
    const bx = this.callerPiPActive
      ? Math.max(88, Math.min(458 - bw, 92))
      : Math.max(88, Math.min(680 - bw, 155));
    const by = Math.max(198, 298 - bh);

    ctx.fillStyle = 'rgba(255, 249, 235, 0.94)';
    ctx.strokeStyle = '#d49a3a';
    ctx.lineWidth = 2.5;
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 18);
    ctx.fill();
    ctx.stroke();

    // Tail pointing toward Daxian
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.moveTo(bx + bw * 0.65, by + bh - 2);
    ctx.lineTo(bx + bw * 0.78, by + bh + 15);
    ctx.lineTo(bx + bw * 0.82, by + bh - 2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#2b1509';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    shown.forEach((line, idx) => {
      ctx.fillText(line, bx + 17, by + 12 + idx * 29);
    });
    ctx.restore();
  }

  private renderGiftEffects(ctx: CanvasRenderingContext2D): void {
    for (const g of this.giftEffects) {
      const p = g.t / g.duration;
      if (g.type === 'rocket') {
        // Giant 3D Golden Rocket blazing diagonally across screen toward the studio tree!
        const fp = Math.min(1, p / 0.68);
        const rx = -80 + fp * (STAGE_W + 220);
        const ry = STAGE_H * 0.78 - fp * STAGE_H * 0.52;
        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate(0.76);
        // Thruster flame plume
        const fl = 48 + Math.sin(this.elapsed * 45) * 14;
        ctx.fillStyle = '#ff9f1c';
        ctx.beginPath();
        ctx.moveTo(-20, 46);
        ctx.lineTo(20, 46);
        ctx.lineTo(0, 46 + fl);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fff3b0';
        ctx.beginPath();
        ctx.moveTo(-10, 46);
        ctx.lineTo(10, 46);
        ctx.lineTo(0, 46 + fl * 0.62);
        ctx.closePath();
        ctx.fill();

        if (this.isImgReady('rocket_3d')) {
          ctx.shadowColor = 'rgba(255, 200, 90, 0.55)';
          ctx.shadowBlur = 18;
          ctx.drawImage(this.images.rocket_3d, -60, -76, 120, 146);
        } else {
          // Vector fallback rocket
          const rg = ctx.createLinearGradient(-28, 0, 28, 0);
          rg.addColorStop(0, '#c1121f');
          rg.addColorStop(0.5, '#ffd166');
          rg.addColorStop(1, '#c1121f');
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.moveTo(0, -68);
          ctx.quadraticCurveTo(32, -20, 26, 36);
          ctx.lineTo(-26, 36);
          ctx.quadraticCurveTo(-32, -20, 0, -68);
          ctx.fill();
        }
        ctx.restore();
      } else if (g.type === 'koi') {
        // Shimmering Lucky Koi leaping in a golden arc across the studio!
        const x = -80 + p * (STAGE_W + 160);
        const y = 780 - Math.sin(p * Math.PI) * 380;
        const slope = -Math.cos(p * Math.PI) * 0.85;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(slope);
        ctx.shadowColor = '#ffbe0b';
        ctx.shadowBlur = 22;
        ctx.fillStyle = '#ff595e';
        ctx.beginPath();
        ctx.ellipse(0, 0, 56, 22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.moveTo(-48, 0);
        ctx.lineTo(-86, -24 + Math.sin(this.elapsed * 22) * 8);
        ctx.lineTo(-82, 24 + Math.sin(this.elapsed * 22) * 8);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(34, -5, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#111';
        ctx.beginPath();
        ctx.arc(35, -5, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (g.type === 'piggy_balloon' && this.isImgReady('piggy_red')) {
        const x = STAGE_W * 0.25 + Math.sin(p * Math.PI * 2) * 120;
        const y = STAGE_H * 0.85 - p * (STAGE_H * 0.9);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.sin(this.elapsed * 4) * 0.08);
        ctx.drawImage(this.images.piggy_red, -72, -68, 144, 136);
        ctx.restore();
      }
    }
  }

  private renderParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);

      if (p.kind === 'heart') {
        const s = p.size * 0.55;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, s * 0.65);
        ctx.bezierCurveTo(-s * 1.3, -s * 0.3, -s * 0.7, -s * 1.25, 0, -s * 0.4);
        ctx.bezierCurveTo(s * 0.7, -s * 1.25, s * 1.3, -s * 0.3, 0, s * 0.65);
        ctx.fill();
      } else if (p.kind === 'sparkle') {
        ctx.fillStyle = p.color;
        const s = p.size;
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.quadraticCurveTo(0, 0, s, 0);
        ctx.quadraticCurveTo(0, 0, 0, s);
        ctx.quadraticCurveTo(0, 0, -s, 0);
        ctx.quadraticCurveTo(0, 0, 0, -s);
        ctx.fill();
      } else if (p.kind === 'coin') {
        // Spinning 3D Gold Ingot (元宝)
        ctx.fillStyle = '#f5b82e';
        ctx.strokeStyle = '#9c5a00';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 3, p.size * 0.75, p.size * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffe985';
        ctx.beginPath();
        ctx.arc(0, -2, p.size * 0.34, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'tear') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'confetti') {
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size * 0.6, -p.size * 0.35, p.size * 1.2, p.size * 0.7);
      } else if (p.kind === 'snow') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'ripple') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}
