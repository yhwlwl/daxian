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
import { loadV55Frames } from './v55AssetManifest';
import {
  V55TalismanAssets,
  drawV55Talisman,
  getCustomTalismanUrl,
  hasBalloonMark,
  hasKetchupMark,
} from './v55TalismanRenderer';
import {
  CABIN_LAYOUT,
  V56A_ASSETS,
  V56A_SPRITE_COUNTS,
  loadImageSafe,
  loadV56AFrames,
} from './v56aCabinAssetManifest';
import { BroadcastChronicle, BroadcastStats, V4StoryProgress } from '../types';

export type CabinStage =
  | 'cabin_arrival'
  | 'cabin_fire'
  | 'cabin_explore'
  | 'talisman_anomaly'
  | 'draw_spell'
  | 'stabilize_talisman'
  | 'rescue_penguin'
  | 'guide_starlight'
  | 'balcony_door'
  | 'balcony_talisman'
  | 'talisman_dissolve';

export type CabinSfx =
  | 'christmas'
  | 'magic'
  | 'boing'
  | 'stamp'
  | 'coin'
  | 'glint'
  | 'rocket'
  | 'wood'
  | 'pop'
  | 'burp'
  | 'paper_slap'
  | 'cup_clink'
  | 'door_creak'
  | 'fire_ignite'
  | 'fire_poke'
  | 'talisman_hum'
  | 'levitate_whoosh'
  | 'float_settle'
  | 'star_chime';

export type CabinAmbience = 'none' | 'cabin_cold' | 'cabin_warm' | 'balcony_night';

export interface V56ACabinCallbacks {
  onSound?: (sfx: CabinSfx) => void;
  onAmbience?: (mode: CabinAmbience) => void;
  onProgressChange: (patch: Partial<V4StoryProgress>) => void;
  onChroniclePatch?: (patch: Partial<BroadcastChronicle>) => void;
  onMoment: (moment: string) => void;
  onComplete: () => void;
}

interface FloatingProp {
  id: string;
  img: HTMLImageElement;
  restX: number;
  restY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  targetFloatY: number;
  sizeRatio: number;
  weight: number; // lighter floats higher/faster
  phase: number;
  floating: boolean;
  rattleAmp: number;
  isPiggyCushion?: boolean;
}

interface EnergyStream {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  progress: number; // 0..1
  duration: number;
  color: string;
  width: number;
  alive: boolean;
}

interface SparkMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  screenSpace?: boolean;
}

interface RoomGeom {
  drawW: number;
  drawH: number;
  ox: number;
  oy: number;
  topY: number;
  bottomY: number;
  scale: number;
  isPortrait: boolean;
}

const V54_FALLBACK_FOLDERS = [
  'rabbit_walk',
  'rabbit_walk_left',
  'rabbit_sit',
  'penguin_walk',
  'pig_run',
  'pig_sit',
] as const;

const V55_EXTRA_FOLDERS: Record<string, number> = {
  rabbit_market_b: 8,
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Resolve initial V5.6A stage safely from either a V5.6A checkpoint or a pre-V5.6A legacy save.
 * Legacy cake-era saves are migrated cleanly to a playable mainline checkpoint without losing progress.
 */
export function resolveInitialCabinStage(progress: V4StoryProgress): CabinStage {
  const saved = progress.cabinV56aStage;
  if (saved) {
    if (saved === 'talisman_dissolve') return 'balcony_talisman';
    if (saved === 'talisman_anomaly') return 'cabin_explore';
    return saved;
  }
  // Legacy save compatibility (cake chapter removed in V5.6A)
  if (progress.cabinCakeDone) {
    return 'balcony_door';
  }
  if (progress.cabinFireplaceLit || progress.cabinCallbacksDone) {
    return 'cabin_explore';
  }
  return 'cabin_arrival';
}

export class V56ACabinWorld {
  private loading=new AbortController();
  private quiet=matchMedia('(prefers-reduced-motion:reduce)').matches;
  private host: HTMLElement;
  private stageEl: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private uiEl: HTMLElement;

  // Offscreen frost mask for interactive window wiping in Stage B
  private frostCanvas: HTMLCanvasElement;
  private frostCtx: CanvasRenderingContext2D;
  private frostInitDone = false;

  private progress: V4StoryProgress;
  private stats: BroadcastStats;
  private chronicle: BroadcastChronicle;
  private cb: V56ACabinCallbacks;

  private w = 390;
  private h = 844;
  private dpr = 1;
  private rafId = 0;
  private lastTs = 0;
  private totalAge = 0;
  private destroyed = false;

  // State machine
  private stage: CabinStage;
  private stageAge = 0;
  private subBeatAge = 0;
  private firedCues = new Set<string>();

  // Camera (normalized room focal X 0..1, focal Y 0..1, zoom)
  private camX = 0.56;
  private camY = 0.54;
  private camZoom = 1.0;
  private targetCamX = 0.56;
  private targetCamY = 0.54;
  private targetCamZoom = 1.0;
  private userExplorePan = 0; // manual gentle pan offset during cabin_explore

  // Room lighting & weather
  private fireLight = 0; // 0 = cold blue-grey unlit, 1 = warm hearth lit
  private targetFireLight = 0;
  private fireGoldBoost = 0; // brief gold shimmer during D1 cast
  private firePokeBoost = 0;
  private windowFog = 0; // 0..0.72 condensation after fireplace lit
  private lastWindowWipeAt = -99;
  private doorOpenAmt = 0; // 0 closed .. 1 open
  private balconyFade = 0; // 0 interior .. 1 moonlit balcony
  private starSyncStrength = 0; // 0..1 pulsing stars synced with talisman
  private dissolveProgress = 0; // 0..1 edge-first stardust dissolve
  private handoffTriggered = false;

  // Actors (positions in normalized room space 0..1)
  private daxianPos = { x: 0.90, y: 0.82 };
  private daxianTarget = { x: 0.90, y: 0.82 };
  private daxianPose: 'walk' | 'brush' | 'ignite' | 'press' | 'cast' | 'glasses' | 'laugh' | 'stunned' | 'guide' | 'sit' | 'inspect' = 'walk';
  private animDaxian: ActorAnimState = createActorState(0.9, 0.82, -1, 0);

  private penguinPos = { x: 0.91, y: 0.81 };
  private penguinTarget = { x: 0.91, y: 0.81 };
  private penguinPose: 'walk' | 'warm' | 'peek' | 'liftoff' | 'float_l' | 'float_r' | 'reach' | 'relief' | 'point' = 'walk';
  private penguinAir = false;
  private penguinVel = { x: 0, y: 0 };
  private penguinTilt = 0;
  private penguinSpinVel = 0;
  private penguinGroundShadowY = 0.845;
  private animPenguin: ActorAnimState = createActorState(0.91, 0.81, -1, 1.3);

  private piggyPos = { x: 0.92, y: 0.85 };
  private piggyTarget = { x: 0.92, y: 0.85 };
  private piggyPose: 'walk' | 'shake_l' | 'shake_r' | 'sleep' | 'roll' | 'glance' | 'float_sleep' | 'yawn' | 'trot' = 'walk';
  private piggyGlanceTimer = 0;
  private piggyRollTimer = 0;
  private animPiggy: ActorAnimState = createActorState(0.92, 0.85, -1, 2.1);

  // Talisman state (room-space coordinates)
  private talVisible = false;
  private talPos = { x: 0.44, y: 0.67 };
  private talTarget = { x: 0.44, y: 0.67 };
  private talRot = 0;
  private talSpinSpeed = 0;
  private talScale = 1;
  private talCurl = 0;
  private talGlow = 0;
  private talDried = false;
  private talMarksLit = 0; // 0..1 on balcony close-up

  // D1..D4 interactive mechanics state
  private drawPoints: Array<{ x: number; y: number; life: number }> = [];
  private d1CastTriggered = false;
  private d1PostAge = 0;

  private d2HoldCharge = 0; // 0..1
  private d2Stabilized = false;
  private d2PostAge = 0;

  private d3BounceUsed = false;
  private d3Rescued = false;
  private d3PostAge = 0;
  private d3SelectedTalForTap = false;
  private d3ShortLine = '';
  private d3ShortLineUntil = 0;
  private d3InvalidAttempts = 0;

  private d4Guided = false;
  private d4GuideProgress = 0; // 0..1
  private d4PostAge = 0;

  private e1DoorOpened = false;
  private e1OpenAge = 0;
  private e4BalconyArrived = false;
  private e4TouchArmed = false;

  // Pointer drag state (strictly locks camera while active!)
  private activePointerId: number | null = null;
  private dragKind:
    | 'none'
    | 'pan'
    | 'window_wipe'
    | 'talisman_dry'
    | 'd1_draw'
    | 'd2_stabilize'
    | 'd3_penguin'
    | 'd3_talisman'
    | 'd4_guide'
    | 'e1_door' = 'none';
  private dragStartScreen = { x: 0, y: 0 };
  private dragLastScreen = { x: 0, y: 0 };
  private dragMoved = false;

  // L0..L3 Anti-Confusion Guidance (only ticks during mandatory interactive stages when not dragging)
  private guidanceIdleSec = 0;
  private guidanceLevel: 0 | 1 | 2 | 3 = 0;
  private guidanceAttempts = 0;

  // Casual dialogue bubble / dock state (minimal, non-blocking, silenceable)
  private customLine: { speaker: string; text: string; until: number } | null = null;
  private lastUiKey = '';

  // Floating props & VFX
  private props: FloatingProp[] = [];
  private energyStreams: EnergyStream[] = [];
  private sparks: SparkMote[] = [];
  private snowFlakes: Array<{ x: number; y: number; r: number; vx: number; vy: number }> = [];
  private roomSnowBurst: Array<{ x: number; y: number; vx: number; vy: number; r: number; life: number }> = [];

  // Assets
  private imgCold: HTMLImageElement;
  private imgWarm: HTMLImageElement;
  private imgDoorExt: HTMLImageElement;
  private imgBalcony: HTMLImageElement;
  private v56Frames: Record<string, HTMLImageElement[]>;
  private v54Frames: Record<string, HTMLImageElement[]>;
  private v55Frames: Record<string, HTMLImageElement[]>;
  private talAssets: V55TalismanAssets;

  constructor(
    host: HTMLElement,
    progress: V4StoryProgress,
    stats: BroadcastStats,
    chronicle: BroadcastChronicle,
    cb: V56ACabinCallbacks
  ) {
    this.host = host;
    this.progress = progress;
    this.stats = stats;
    this.chronicle = chronicle;
    this.cb = cb;

    this.stage = resolveInitialCabinStage(progress);
    this.talDried = Boolean(progress.cabinV56aTalismanDried);

    host.innerHTML = `
      <div class="v56a-stage" id="v56aCabinStage">
        <canvas class="v56a-canvas" id="v56aCabinCanvas" tabindex="0" aria-label="阿尔卑斯雪夜木屋"></canvas>
        <div class="v55-top-status">
          <span class="v55-live-pill"><span class="v55-live-dot"></span><span id="v56aTopLabel">阿尔卑斯雪夜木屋</span></span>
        </div>
        <div class="v56a-ui-layer" id="v56aCabinUi"></div>
      </div>
    `;

    this.stageEl = host.querySelector('#v56aCabinStage')!;
    this.canvas = host.querySelector('#v56aCabinCanvas') as HTMLCanvasElement;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('V5.6A Cabin 2D context unavailable');
    this.ctx = ctx;
    this.uiEl = host.querySelector('#v56aCabinUi')!;

    this.frostCanvas = document.createElement('canvas');
    this.frostCanvas.width = 256;
    this.frostCanvas.height = 192;
    this.frostCtx = this.frostCanvas.getContext('2d')!;

    // Load images with safe fallbacks
    this.imgCold = loadImageSafe(V56A_ASSETS.cabin.bgCold, V56A_ASSETS.cabin.fallbackCold);
    this.imgWarm = loadImageSafe(V56A_ASSETS.cabin.bgWarm, V56A_ASSETS.cabin.fallbackWarm);
    this.imgDoorExt = loadImageSafe(V56A_ASSETS.cabin.doorExt, V56A_ASSETS.cabin.fallbackDoorExt);
    this.imgBalcony = loadImageSafe(V56A_ASSETS.cabin.balconyNight);
    this.v56Frames = loadV56AFrames(V56A_SPRITE_COUNTS);
    this.v54Frames = loadV54Frames(V54_FALLBACK_FOLDERS);
    this.v55Frames = loadV55Frames(V55_EXTRA_FOLDERS);
    this.talAssets = new V55TalismanAssets(chronicle, stats);

    this.initProps();
    this.initSnow();
    this.hydrateStateForStage(this.stage);

    this.resize();
    window.addEventListener('resize', this.resize);
    const art=[this.winterRange,this.imgCold,this.imgWarm,this.imgDoorExt,this.imgBalcony,...Object.values(this.v56Frames).flat(),...Object.values(this.v54Frames).flat(),...this.props.map(p=>p.img)];
    art.push(this.talAssets.swissOverlayImg);
    void this.talAssets.customImg?.decode().catch(()=>{});
    void sceneReady(this.stageEl,art,'抖掉身上的雪……',this.loading.signal,()=>{
      this.bindPointerEvents();
      if(this.stageEl.closest<HTMLElement>('[data-preview]')?.dataset.preview==='talisman_anomaly')this.beginTalismanAnomaly();
      this.lastTs=performance.now();
      this.rafId=requestAnimationFrame(this.loop);
    });
  }

  private initProps(): void {
    const imgCushion = loadImageSafe(V56A_ASSETS.props.cushion);
    const imgCup = loadImageSafe(V56A_ASSETS.props.teacup, V56A_ASSETS.props.fallbackTeacup);
    const imgKettle = loadImageSafe(V56A_ASSETS.props.kettle);
    const imgCoaster = loadImageSafe(V56A_ASSETS.props.coaster);
    const imgGlobe = loadImageSafe(V56A_ASSETS.props.snowglobe);
    const imgTicket = loadImageSafe(V56A_ASSETS.props.ticket);

    this.props = [
      {
        id: 'cushion',
        img: imgCushion,
        restX: CABIN_LAYOUT.piggyCushion.x,
        restY: CABIN_LAYOUT.piggyCushion.y,
        x: CABIN_LAYOUT.piggyCushion.x,
        y: CABIN_LAYOUT.piggyCushion.y,
        vx: 0,
        vy: 0,
        rot: 0,
        vrot: 0,
        targetFloatY: 0.44,
        sizeRatio: 0.105,
        weight: 0.72,
        phase: 0.4,
        floating: false,
        rattleAmp: 0,
        isPiggyCushion: true,
      },
      {
        id: 'teacup',
        img: imgCup,
        restX: 0.507,
        restY: 0.52,
        x: 0.507,
        y: 0.52,
        vx: 0,
        vy: 0,
        rot: 0,
        vrot: 0,
        targetFloatY: 0.27,
        sizeRatio: 0.041,
        weight: 1.0,
        phase: 1.1,
        floating: false,
        rattleAmp: 0,
      },
      {
        id: 'kettle',
        img: imgKettle,
        restX: 0.565,
        restY: 0.522,
        x: 0.565,
        y: 0.522,
        vx: 0,
        vy: 0,
        rot: 0,
        vrot: 0,
        targetFloatY: 0.33,
        sizeRatio: 0.050,
        weight: 0.85,
        phase: 2.3,
        floating: false,
        rattleAmp: 0,
      },
      {
        id: 'snowglobe',
        img: imgGlobe,
        restX: 0.205,
        restY: 0.345,
        x: 0.205,
        y: 0.345,
        vx: 0,
        vy: 0,
        rot: 0,
        vrot: 0,
        targetFloatY: 0.21,
        sizeRatio: 0.046,
        weight: 0.92,
        phase: 3.6,
        floating: false,
        rattleAmp: 0,
      },
      {
        id: 'coaster',
        img: imgCoaster,
        restX: 0.468,
        restY: 0.556,
        x: 0.468,
        y: 0.556,
        vx: 0,
        vy: 0,
        rot: 0,
        vrot: 0,
        targetFloatY: 0.39,
        sizeRatio: 0.032,
        weight: 1.18,
        phase: 4.8,
        floating: false,
        rattleAmp: 0,
      },
      {
        id: 'ticket',
        img: imgTicket,
        restX: 0.535,
        restY: 0.552,
        x: 0.535,
        y: 0.552,
        vx: 0,
        vy: 0,
        rot: -0.14,
        vrot: 0,
        targetFloatY: 0.29,
        sizeRatio: 0.033,
        weight: 1.32,
        phase: 5.5,
        floating: false,
        rattleAmp: 0,
      },
    ];
  }

  private initSnow(): void {
    this.snowFlakes = Array.from({ length: 42 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 1.2 + Math.random() * 2.2,
      vx: -0.025 - Math.random() * 0.03,
      vy: 0.05 + Math.random() * 0.07,
    }));
  }

  private resetFrostMask(): void {
    const fc = this.frostCtx;
    fc.clearRect(0, 0, 256, 192);
    const grad = fc.createRadialGradient(128, 96, 26, 128, 96, 148);
    grad.addColorStop(0, 'rgba(220, 236, 252, 0.22)');
    grad.addColorStop(0.6, 'rgba(218, 236, 255, 0.58)');
    grad.addColorStop(1, 'rgba(228, 242, 255, 0.85)');
    fc.fillStyle = grad;
    fc.fillRect(0,0,256,192);
    fc.globalCompositeOperation='destination-in';
    const feather=fc.createRadialGradient(128,121,35,128,121,124);
    feather.addColorStop(0,'#fff');feather.addColorStop(1,'#fff0');fc.fillStyle=feather;fc.fillRect(0,0,256,192);
    fc.globalCompositeOperation='source-over';
    for(let i=0;i<420;i++){
      const x=Math.random()*256,y=Math.random()*192;
      fc.fillStyle='rgba(220,242,255,.32)';fc.beginPath();fc.ellipse(x,y,.3+Math.random(),.6+Math.random()*2,0,0,7);fc.fill();
    }
    this.frostInitDone = true;
  }

  private hydrateStateForStage(stage: CabinStage): void {
    this.stage = stage;
    this.stageAge = 0;
    this.subBeatAge = 0;
    this.firedCues.clear();
    this.guidanceIdleSec = 0;
    this.guidanceLevel = 0;
    this.guidanceAttempts = 0;

    if (stage === 'cabin_arrival') {
      this.fireLight = 0;
      this.targetFireLight = 0;
      this.windowFog = 0;
      this.daxianPos = { x: 0.90, y: 0.83 };
      this.daxianTarget = { x: 0.402, y: 0.80 };
      this.penguinPos = { x: 0.91, y: 0.81 };
      this.penguinTarget = { x: 0.215, y: 0.79 };
      this.piggyPos = { x: 0.93, y: 0.855 };
      this.piggyTarget = { x: 0.39, y: 0.86 };
      this.talVisible = false;
      this.targetCamX = 0.58;
      this.camX = 0.58;
      this.targetCamZoom = 1.0;
      this.camZoom = 1.0;
      this.cb.onAmbience?.('cabin_cold');
    } else if (stage === 'cabin_fire') {
      this.fireLight = 0;
      this.targetFireLight = 0;
      this.windowFog = 0;
      this.daxianPos = { x: 0.402, y: 0.80 };
      this.daxianTarget = { ...this.daxianPos };
      this.daxianPose = 'brush';
      this.animDaxian.facing = -1;
      this.penguinPos = { x: 0.215, y: 0.79 };
      this.penguinTarget = { ...this.penguinPos };
      this.penguinPose = 'peek';
      this.animPenguin.facing = 1;
      this.piggyPos = { x: CABIN_LAYOUT.piggyCushion.x, y: 0.878 };
      this.piggyTarget = { ...this.piggyPos };
      this.piggyPose = 'sleep';
      this.talVisible = false;
      this.targetCamX = 0.29;
      this.camX = 0.29;
      this.targetCamZoom = 1.0;
      this.cb.onAmbience?.('cabin_cold');
    } else if (stage === 'cabin_explore') {
      this.fireLight = 1;
      this.targetFireLight = 1;
      this.windowFog = 0.68;
      this.resetFrostMask();
      this.daxianPos = { x: 0.45, y: 0.80 };
      this.daxianTarget = { ...this.daxianPos };
      this.daxianPose = 'brush';
      this.animDaxian.facing = -1;
      this.penguinPos = { x: 0.255, y: 0.805 };
      this.penguinTarget = { ...this.penguinPos };
      this.penguinPose = 'warm';
      this.animPenguin.facing = -1;
      this.piggyPos = { x: CABIN_LAYOUT.piggyCushion.x, y: CABIN_LAYOUT.piggyCushion.y };
      this.piggyTarget = { ...this.piggyPos };
      this.piggyPose = 'sleep';
      this.talVisible = true;
      this.talPos = { x: 0.355, y: 0.665 };
      this.talTarget = { ...this.talPos };
      this.talGlow = 0.32;
      this.targetCamX = 0.313;
      this.targetCamZoom = 1.0;
      this.cb.onAmbience?.('cabin_warm');
    } else if (stage === 'draw_spell') {
      this.setupSpellCenterBase();
      this.talPos = { x: CABIN_LAYOUT.castCenter.x, y: CABIN_LAYOUT.castCenter.y };
      this.talTarget = { ...this.talPos };
      this.talGlow = 0.68;
      this.talSpinSpeed = 0.6;
      this.daxianPose = 'cast';
      this.penguinPose = 'peek';
    } else if (stage === 'stabilize_talisman') {
      this.setupSpellCenterBase();
      this.talPos = { x: CABIN_LAYOUT.castCenter.x, y: CABIN_LAYOUT.castCenter.y };
      this.talTarget = { ...this.talPos };
      this.talGlow = 0.88;
      this.talSpinSpeed = 7.8;
      this.daxianPose = 'glasses';
      this.penguinPose = 'peek';
    } else if (stage === 'rescue_penguin') {
      this.setupSpellCenterBase();
      this.talPos = { x: 0.47, y: 0.49 };
      this.talTarget = { ...this.talPos };
      this.talGlow = 0.85;
      this.talSpinSpeed = 0.4;
      this.penguinAir = true;
      this.penguinPos = { x: CABIN_LAYOUT.penguinFloatPos.x, y: CABIN_LAYOUT.penguinFloatPos.y };
      this.penguinPose = 'float_l';
      this.daxianPose = 'laugh';
    } else if (stage === 'guide_starlight') {
      this.setupSpellCenterBase();
      this.talPos = { x: 0.56, y: 0.45 };
      this.talTarget = { ...this.talPos };
      this.talGlow = 0.92;
      this.starSyncStrength = 1;
      this.penguinAir = false;
      this.penguinPos = { x: CABIN_LAYOUT.windowObservePos.x, y: CABIN_LAYOUT.windowObservePos.y };
      this.penguinTarget = { x: CABIN_LAYOUT.balconyStandPenguin.x, y: CABIN_LAYOUT.balconyStandPenguin.y };
      this.penguinPose = 'point';
      this.daxianPos = { x: 0.52, y: 0.84 };
      this.daxianTarget = { x: CABIN_LAYOUT.balconyStandDaxian.x, y: CABIN_LAYOUT.balconyStandDaxian.y };
      this.daxianPose = 'guide';
      this.activateAllPropsFloating();
      this.targetCamX = 0.72;
      this.targetCamZoom = 1.0;
    } else if (stage === 'balcony_door') {
      this.setupSpellCenterBase();
      this.talPos = { x: 0.845, y: 0.47 };
      this.talTarget = { ...this.talPos };
      this.talGlow = 0.95;
      this.starSyncStrength = 1;
      this.penguinPos = { x: CABIN_LAYOUT.balconyStandPenguin.x, y: CABIN_LAYOUT.balconyStandPenguin.y };
      this.penguinTarget = { ...this.penguinPos };
      this.penguinPose = 'point';
      this.animPenguin.facing = 1;
      this.daxianPos = { x: CABIN_LAYOUT.balconyStandDaxian.x, y: CABIN_LAYOUT.balconyStandDaxian.y };
      this.daxianTarget = { ...this.daxianPos };
      this.daxianPose = 'guide';
      this.animDaxian.facing = 1;
      this.piggyPos = { x: .749, y: 0.86 };
      this.piggyTarget = { x: 0.749, y: 0.88 };
      this.piggyPose = 'yawn';
      this.targetCamX = 0.788;
      this.camX = 0.80;
      this.targetCamZoom = 1.0;
    } else if (stage === 'balcony_talisman') {
      this.fireLight = 1;
      this.targetFireLight = 1;
      this.balconyFade = 1;
      this.starSyncStrength = 1;
      this.talVisible = true;
      this.talDried = true;
      this.talGlow = 1;
      this.daxianPos = { x: 0.14, y: 0.84 };
      this.daxianTarget = { x: 0.29, y: 0.825 };
      this.daxianPose = 'walk';
      this.penguinPos = { x: 0.34, y: 0.835 };
      this.penguinTarget = { x: 0.72, y: 0.825 };
      this.penguinPose = 'walk';
      this.piggyPos = { x: 0.18, y: 0.885 };
      this.piggyTarget = { x: 0.50, y: 0.88 };
      this.piggyPose = 'trot';
      this.e4BalconyArrived = false;
      this.e4TouchArmed = false;
      this.cb.onAmbience?.('balcony_night');
    }
  }

  private setupSpellCenterBase(): void {
    this.fireLight = 1;
    this.targetFireLight = 1;
    this.windowFog = 0.38;
    if (!this.frostInitDone) this.resetFrostMask();
    this.talVisible = true;
    this.talDried = true;
    this.daxianPos = { x: CABIN_LAYOUT.daxianCastPos.x, y: CABIN_LAYOUT.daxianCastPos.y };
    this.daxianTarget = { ...this.daxianPos };
    this.animDaxian.facing = 1;
    this.penguinPos = { x: CABIN_LAYOUT.penguinCastPos.x, y: CABIN_LAYOUT.penguinCastPos.y };
    this.penguinTarget = { ...this.penguinPos };
    this.animPenguin.facing = -1;
    this.piggyPos = { x: CABIN_LAYOUT.piggyCushion.x, y: CABIN_LAYOUT.piggyCushion.y };
    this.piggyTarget = { ...this.piggyPos };
    this.piggyPose = 'sleep';
    this.targetCamX = 0.50;
    this.camX = 0.50;
    this.targetCamZoom = 1.0;
    this.cb.onAmbience?.('cabin_warm');
  }

  private setStage(next: CabinStage, persistCheckpoint = true): void {
    if (this.stage === next) return;
    this.stage = next;
    this.stageAge = 0;
    this.subBeatAge = 0;
    this.firedCues.clear();
    this.guidanceIdleSec = 0;
    this.guidanceLevel = 0;
    this.guidanceAttempts = 0;
    this.activePointerId = null;
    this.dragKind = 'none';
    this.d3SelectedTalForTap = false;

    if (persistCheckpoint) {
      const patch: Partial<V4StoryProgress> = {
        cabinV56aStage: next,
        cabinDoorOpened: this.progress.cabinDoorOpened || next !== 'cabin_arrival',
        cabinFireplaceLit: this.progress.cabinFireplaceLit || (next !== 'cabin_arrival' && next !== 'cabin_fire'),
        cabinV56aTalismanDried: this.talDried,
        cabinV56aSpellDone: next === 'balcony_door' || next === 'balcony_talisman' || next === 'talisman_dissolve',
      };
      Object.assign(this.progress, patch);
      this.cb.onProgressChange(patch);
    }

    const labelEl = this.stageEl.querySelector('#v56aTopLabel');
    if (labelEl) {
      labelEl.textContent =
        next === 'balcony_talisman' || next === 'talisman_dissolve'
          ? '阿尔卑斯木屋 · 雪夜阳台'
          : next === 'draw_spell' || next === 'stabilize_talisman' || next === 'rescue_penguin' || next === 'guide_starlight'
            ? '阿尔卑斯木屋 · 符纸异动'
            : '阿尔卑斯雪夜木屋';
    }
    this.renderUi();
  }

  private fireCueOnce(key: string, fn: () => void): void {
    if (this.firedCues.has(key)) return;
    this.firedCues.add(key);
    fn();
  }

  private sayBriefly(speaker: string, text: string, duration = 2.6): void {
    this.customLine = { speaker, text, until: this.totalAge + duration };
    this.renderUi();
  }

  private emitEnergyStream(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    duration = 0.72,
    color = '#ffd978',
    width = 4.2
  ): void {
    this.energyStreams.push({
      fromX,
      fromY,
      toX,
      toY,
      progress: 0,
      duration,
      color,
      width,
      alive: true,
    });
  }

  private emitSparks(rx: number, ry: number, count: number, color = '#ffe082', speed = 0.08, screenSpace = false): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.3 + Math.random() * 0.9) * speed;
      this.sparks.push({
        x: rx,
        y: ry,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - speed * 0.35,
        size: 1.8 + Math.random() * 3.0,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.65,
        color,
        screenSpace,
      });
    }
  }

  private activateAllPropsFloating(): void {
    for (const p of this.props) {
      p.floating = true;
      p.vy = -0.14 * p.weight;
      p.vrot = (Math.random() - 0.5) * 0.9;
    }
    this.piggyPose = 'float_sleep';
  }

  private settleAllProps(): void {
    for (const p of this.props) {
      p.floating = false;
      this.emitEnergyStream(p.x, p.y, CABIN_LAYOUT.balconyDoorHandle.x, CABIN_LAYOUT.balconyDoorHandle.y, 0.85, '#ffe28a', 3.0);
    }
    this.cb.onSound?.('float_settle');
  }

  // ==================== GEOMETRY & COORDINATE CONVERSION ====================

  private resize = (): void => {
    this.activePointerId=null;this.dragKind='none';
    const rect = this.stageEl.getBoundingClientRect();
    this.w = Math.max(300, Math.round(rect.width || window.innerWidth || 390));
    this.h = Math.max(320, Math.round(rect.height || window.innerHeight || 844));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
  };

  private computeRoomGeom(): RoomGeom {
    const natW = 1440;
    const natH = 810;
    const aspect = natW / natH;
    const isPortrait = this.h > this.w * 1.05;

    // One contiguous plate. Compose portrait shots around the action, not a repeated ceiling.
    const zoom=this.quiet?1:Math.max(1,this.camZoom);
    const baseH=this.h*zoom;
    const baseW=isPortrait?Math.max(this.w,Math.min(this.w*2.65,baseH*1.42)):Math.max(this.w,baseH*aspect)*zoom;
    const focus=this.camX+(this.stage==='cabin_explore'?this.userExplorePan:0);
    const ox=clamp(this.w*.5-focus*baseW,this.w-baseW,0);
    const oy=(this.h-baseH)*.65;
    return {
      drawW: baseW,
      drawH: baseH,
      ox,
      oy,
      topY: oy,
      bottomY: oy + baseH,
      scale: baseH / natH,
      isPortrait,
    };
  }

  private roomToScreen(rx: number, ry: number): { x: number; y: number } {
    const g = this.computeRoomGeom();
    return {
      x: g.ox + rx * g.drawW,
      y: g.oy + ry * g.drawH,
    };
  }

  private screenToRoom(sx: number, sy: number): { x: number; y: number } {
    const g = this.computeRoomGeom();
    return {
      x: (sx - g.ox) / Math.max(1, g.drawW),
      y: (sy - g.oy) / Math.max(1, g.drawH),
    };
  }

  // ==================== POINTER & TOUCH HANDLING ====================

  private isMandatoryInteractiveStage(): boolean {
    if (this.stage === 'cabin_fire') return this.targetFireLight < 0.5;
    if (this.stage === 'draw_spell') return !this.d1CastTriggered;
    if (this.stage === 'stabilize_talisman') return !this.d2Stabilized;
    if (this.stage === 'rescue_penguin') return !this.d3Rescued;
    if (this.stage === 'guide_starlight') return !this.d4Guided && this.stageAge > 1.8;
    if (this.stage === 'balcony_door') return !this.e1DoorOpened;
    if (this.stage === 'balcony_talisman') return this.e4TouchArmed;
    return false;
  }

  private resetGuidance(): void {
    this.guidanceIdleSec = 0;
    this.guidanceLevel = 0;
  }

  private bindPointerEvents(): void {
    const getPos = (e: PointerEvent) => {
      const r = this.canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };

    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.destroyed || this.activePointerId !== null) return;
      const sp = getPos(e);
      const rp = this.screenToRoom(sp.x, sp.y);
      this.activePointerId = e.pointerId;
      this.dragStartScreen = sp;
      this.dragLastScreen = sp;
      this.dragMoved = false;

      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {}

      // Stage-specific hit tests
      if (this.stage === 'cabin_fire' && this.targetFireLight < 0.5) {
        const fp = this.roomToScreen(CABIN_LAYOUT.fireplace.x, CABIN_LAYOUT.fireplace.y);
        if (Math.hypot(sp.x - fp.x, sp.y - fp.y) < Math.max(84, this.w * 0.24)) {
          this.igniteFireplace();
          return;
        }
        // Tapping near Daxian also hints/pan towards fireplace
        this.targetCamX = 0.30;
        this.guidanceAttempts++;
        return;
      }

      if (this.stage === 'cabin_explore') {
        // 1. Talisman hit -> dry or drag to fireplace
        const tp = this.roomToScreen(this.talPos.x, this.talPos.y);
        if (this.talVisible && Math.hypot(sp.x - tp.x, sp.y - tp.y) < 58) {
          this.dragKind = 'talisman_dry';
          return;
        }
        // 2. Arched frosted window wipe!
        const win = CABIN_LAYOUT.windowRect;
        if (
          rp.x >= win.x &&
          rp.x <= win.x + win.w &&
          rp.y >= win.y &&
          rp.y <= win.y + win.h
        ) {
          this.dragKind = 'window_wipe';
          this.wipeWindowAt(rp.x, rp.y);
          return;
        }
        // 3. Otherwise pan gently or tap optional cozy spots on pointerup
        this.dragKind = 'pan';
        return;
      }

      if (this.stage === 'draw_spell' && !this.d1CastTriggered) {
        this.dragKind = 'd1_draw';
        this.drawPoints = [{ x: sp.x, y: sp.y, life: 1 }];
        this.resetGuidance();
        return;
      }

      if (this.stage === 'stabilize_talisman' && !this.d2Stabilized) {
        const tp = this.roomToScreen(this.talPos.x, this.talPos.y);
        if (Math.hypot(sp.x - tp.x, sp.y - tp.y) < Math.max(118, this.w * 0.32)) {
          this.dragKind = 'd2_stabilize';
          this.resetGuidance();
          this.cb.onSound?.('talisman_hum');
        } else {
          this.guidanceAttempts++;
        }
        return;
      }

      if (this.stage === 'rescue_penguin' && !this.d3Rescued) {
        const tp = this.roomToScreen(this.talPos.x, this.talPos.y);
        const pp = this.roomToScreen(this.penguinPos.x, this.penguinPos.y - 0.04);
        const pgp = this.roomToScreen(this.piggyPos.x, this.piggyPos.y - 0.02);

        if (Math.hypot(sp.x - tp.x, sp.y - tp.y) < 62) {
          this.dragKind = 'd3_talisman';
          this.d3SelectedTalForTap = true;
          this.resetGuidance();
          this.cb.onSound?.('talisman_hum');
          return;
        }
        if (Math.hypot(sp.x - pp.x, sp.y - pp.y) < 68) {
          // Equivalent tap-to-rescue: if player already tapped talisman, tapping penguin guides it over!
          if (this.d3SelectedTalForTap) {
            this.triggerD3RescueSuccess();
            return;
          }
          this.dragKind = 'd3_penguin';
          this.resetGuidance();
          return;
        }
        if (Math.hypot(sp.x - pgp.x, sp.y - pgp.y) < 58) {
          // Optional comedy gag: poking sleeping Piggy!
          this.piggyGlanceTimer = 1.1;
          this.piggyPose = 'glance';
          this.cb.onSound?.('burp');
          this.emitSparks(this.piggyPos.x, this.piggyPos.y - 0.06, 5, '#ffd8b8', 0.05);
          this.d3ShortLine = '谭企鹅：别睡了，我快飘到天花板了！';
          this.d3ShortLineUntil = this.totalAge + 2.0;
          this.renderUi();
          return;
        }
        return;
      }

      // Allow playful nudging of floating props after D3 rescue or during early D4!
      if ((this.stage === 'rescue_penguin' && this.d3Rescued) || (this.stage === 'guide_starlight' && !this.d4Guided)) {
        if (this.stage === 'guide_starlight' && this.stageAge > 1.0) {
          const tp = this.roomToScreen(this.talPos.x, this.talPos.y);
          const dp = this.roomToScreen(CABIN_LAYOUT.balconyDoorHandle.x, CABIN_LAYOUT.balconyDoorHandle.y);
          if (Math.hypot(sp.x - tp.x, sp.y - tp.y) < 84 || Math.hypot(sp.x - dp.x, sp.y - dp.y) < 92) {
            this.dragKind = 'd4_guide';
            this.resetGuidance();
            this.cb.onSound?.('star_chime');
            return;
          }
          // Swiping anywhere along the stardust path toward the balcony also guides it!
          this.dragKind = 'd4_guide';
          this.resetGuidance();
          return;
        }
        this.tryNudgeFloatingProp(sp.x, sp.y);
        return;
      }

      if (this.stage === 'balcony_door' && !this.e1DoorOpened) {
        const dp = this.roomToScreen(CABIN_LAYOUT.balconyDoor.x, CABIN_LAYOUT.balconyDoor.y);
        if (Math.hypot(sp.x - dp.x, sp.y - dp.y) < Math.max(96, this.w * 0.28)) {
          this.dragKind = 'e1_door';
          this.resetGuidance();
          return;
        }
        this.targetCamX = 0.76;
        this.guidanceAttempts++;
        return;
      }

      if (this.stage === 'balcony_talisman' && this.e4TouchArmed) {
        const btx = this.w * 0.5;
        const bty = this.h * 0.42;
        if (Math.hypot(sp.x - btx, sp.y - bty) < Math.max(96, this.w * 0.28)) {
          this.triggerBalconyDissolve();
        }
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (this.destroyed || e.pointerId !== this.activePointerId) return;
      const sp = getPos(e);
      const dx = sp.x - this.dragLastScreen.x;
      const dy = sp.y - this.dragLastScreen.y;
      if (Math.hypot(sp.x - this.dragStartScreen.x, sp.y - this.dragStartScreen.y) > 8) {
        this.dragMoved = true;
      }
      this.dragLastScreen = sp;
      const rp = this.screenToRoom(sp.x, sp.y);

      if (this.dragKind === 'pan' && this.stage === 'cabin_explore') {
        const g = this.computeRoomGeom();
        if (g.isPortrait) {
          this.userExplorePan = clamp(this.userExplorePan - dx / Math.max(1, g.drawW), -0.24, 0.28);
        }
      } else if (this.dragKind === 'window_wipe' && this.stage === 'cabin_explore') {
        this.wipeWindowAt(rp.x, rp.y);
      } else if (this.dragKind === 'talisman_dry' && this.stage === 'cabin_explore') {
        this.talPos.x = clamp(rp.x, 0.14, 0.78);
        this.talPos.y = clamp(rp.y, 0.36, 0.80);
        this.talTarget = { ...this.talPos };
        if (Math.hypot(this.talPos.x - CABIN_LAYOUT.fireplace.x, this.talPos.y - CABIN_LAYOUT.fireplace.y) < 0.18) {
          this.beginTalismanAnomaly();
        }
      } else if (this.dragKind === 'd1_draw' && this.stage === 'draw_spell' && !this.d1CastTriggered) {
        this.drawPoints.push({ x: sp.x, y: sp.y, life: 1 });
        if (this.drawPoints.length > 48) this.drawPoints.shift();
        if (Math.random() < 0.45) {
          this.emitSparks(sp.x, sp.y, 1, '#ffe48a', 26, true);
        }
      } else if (this.dragKind === 'd2_stabilize' && this.stage === 'stabilize_talisman' && !this.d2Stabilized) {
        this.talPos.x = clamp(rp.x, 0.24, 0.76);
        this.talPos.y = clamp(rp.y, 0.24, 0.68);
        this.talTarget = { ...this.talPos };
        this.d2HoldCharge = Math.min(1, this.d2HoldCharge + 0.032);
        if (this.d2HoldCharge >= 1) {
          this.completeD2Stabilize();
        }
      } else if (this.dragKind === 'd3_penguin' && this.stage === 'rescue_penguin' && !this.d3Rescued) {
        // Direct physical manipulation of floating Penguin! Clamped safely in visible room
        this.penguinPos.x = clamp(rp.x, 0.30, 0.78);
        this.penguinPos.y = clamp(rp.y + 0.04, 0.28, 0.80);
        this.penguinVel.x = clamp(dx * 0.008, -0.4, 0.4);
        this.penguinVel.y = clamp(dy * 0.008, -0.4, 0.4);
        this.penguinSpinVel = clamp(dx * 0.06, -3.2, 3.2);
        this.penguinPose = this.penguinPos.y > 0.62 ? 'reach' : dx < 0 ? 'float_l' : 'float_r';
      } else if (this.dragKind === 'd3_talisman' && this.stage === 'rescue_penguin' && !this.d3Rescued) {
        this.talPos.x = clamp(rp.x, 0.22, 0.82);
        this.talPos.y = clamp(rp.y, 0.22, 0.74);
        this.talTarget = { ...this.talPos };
        if (Math.hypot(this.talPos.x - this.penguinPos.x, this.talPos.y - (this.penguinPos.y - 0.04)) < 0.14) {
          this.triggerD3RescueSuccess();
        }
      } else if (this.dragKind === 'd4_guide' && this.stage === 'guide_starlight' && !this.d4Guided) {
        // Guide talisman rightward along stardust flow toward balcony door!
        this.drawPoints.push({ x: sp.x, y: sp.y, life: 1 });
        if (this.drawPoints.length > 36) this.drawPoints.shift();
        if (dx > 1.2) {
          this.d4GuideProgress = clamp(this.d4GuideProgress + dx / Math.max(120, this.w * 0.44), 0, 1);
          this.talPos.x = lerp(0.635, CABIN_LAYOUT.balconyDoorHandle.x - 0.04, this.d4GuideProgress);
          this.talPos.y = lerp(0.44, CABIN_LAYOUT.balconyDoorHandle.y, this.d4GuideProgress);
          this.talTarget = { ...this.talPos };
          if (Math.random() < 0.5) {
            this.emitSparks(this.talPos.x, this.talPos.y, 2, '#d8f0ff', 0.09);
          }
          if (this.d4GuideProgress >= 0.88) {
            this.completeD4GuideStarlight();
          }
        }
      } else if (this.dragKind === 'e1_door' && this.stage === 'balcony_door' && !this.e1DoorOpened) {
        if (dx > 2) {
          this.doorOpenAmt = clamp(this.doorOpenAmt + dx / 90, 0, 1);
          if (this.doorOpenAmt >= 0.45) {
            this.openBalconyDoor();
          }
        }
      }
    });

    const onUp = (e: PointerEvent) => {
      if (e.pointerId !== this.activePointerId) return;
      const sp = getPos(e);
      const kind = this.dragKind;
      const moved = this.dragMoved;
      const totalDx = sp.x - this.dragStartScreen.x;
      const totalDy = sp.y - this.dragStartScreen.y;
      const totalDist = Math.hypot(totalDx, totalDy);

      this.activePointerId = null;
      this.dragKind = 'none';

      if (kind === 'talisman_dry' && this.stage === 'cabin_explore') {
        // Clicking talisman directly OR dragging near fire smoothly starts drying!
        if (!moved || Math.hypot(this.talPos.x - CABIN_LAYOUT.fireplace.x, this.talPos.y - CABIN_LAYOUT.fireplace.y) < 0.24) {
          this.beginTalismanAnomaly();
        } else {
          this.talTarget = { x: 0.435, y: 0.68 };
        }
      } else if (kind === 'pan' && !moved && this.stage === 'cabin_explore') {
        this.handleExploreTap(sp.x, sp.y);
      } else if (kind === 'd1_draw' && this.stage === 'draw_spell' && !this.d1CastTriggered) {
        if (totalDist >= 22 || this.drawPoints.length >= 6) {
          this.triggerD1SpellCast();
        } else {
          this.drawPoints = [];
          this.guidanceAttempts++;
        }
      } else if (kind === 'd2_stabilize' && this.stage === 'stabilize_talisman' && !this.d2Stabilized) {
        if (this.d2HoldCharge >= 0.45 || (!moved && this.guidanceLevel >= 2)) {
          this.completeD2Stabilize();
        }
      } else if (kind === 'd3_penguin' && this.stage === 'rescue_penguin' && !this.d3Rescued) {
        if (totalDy > 34 || this.penguinPos.y > 0.58) {
          // Downward drag attempt -> playful 1-time comedy bounce!
          this.cb.onSound?.('boing');
          this.d3InvalidAttempts++;
          if (!this.d3BounceUsed) {
            this.d3BounceUsed = true;
            this.penguinVel.y = -0.52;
            this.penguinSpinVel = 2.4;
            this.d3ShortLine = '谭企鹅：拉不动——松手又浮回去了！符纸在吸我！';
            this.d3ShortLineUntil = this.totalAge + 3.0;
          } else {
            this.penguinVel.y = -0.28;
            this.d3ShortLine = '大仙：得拿符纸过去。';
            this.d3ShortLineUntil = this.totalAge + 2.0;
          }
          // Immediately show bright causal energy thread between talisman & penguin!
          this.emitEnergyStream(this.talPos.x, this.talPos.y, this.penguinPos.x, this.penguinPos.y - 0.04, 0.9, '#ffe280', 3.6);
          this.guidanceAttempts++;
          this.renderUi();
        } else {
          // Sideways nudge / tap -> playful inertial tumble!
          this.cb.onSound?.('boing');
          this.penguinSpinVel = totalDx >= 0 ? 3.2 : -3.2;
          this.penguinVel.x = clamp(totalDx * 0.005, -0.22, 0.22);
          this.d3ShortLine = '谭企鹅：别转我别转我，晕了！';
          this.d3ShortLineUntil = this.totalAge + 1.8;
          this.guidanceAttempts++;
          this.renderUi();
        }
      } else if (kind === 'd3_talisman' && this.stage === 'rescue_penguin' && !this.d3Rescued) {
        if (Math.hypot(this.talPos.x - this.penguinPos.x, this.talPos.y - (this.penguinPos.y - 0.04)) < 0.18) {
          this.triggerD3RescueSuccess();
        } else if (!moved) {
          // Player tapped talisman: select it cleanly for tap-talisman -> tap-penguin equivalent input!
          this.d3SelectedTalForTap = true;
          this.emitEnergyStream(this.talPos.x, this.talPos.y, this.penguinPos.x, this.penguinPos.y - 0.04, 0.75, '#ffe280', 3.2);
          this.renderUi();
        } else {
          this.talTarget = { x: 0.47, y: 0.49 };
        }
      } else if (kind === 'd4_guide' && this.stage === 'guide_starlight' && !this.d4Guided) {
        const dp = this.roomToScreen(CABIN_LAYOUT.balconyDoorHandle.x, CABIN_LAYOUT.balconyDoorHandle.y);
        if (this.d4GuideProgress >= 0.48 || totalDx > 48 || (!moved && Math.hypot(sp.x - dp.x, sp.y - dp.y) < 92)) {
          this.completeD4GuideStarlight();
        } else {
          this.tryNudgeFloatingProp(sp.x, sp.y);
        }
      } else if (kind === 'e1_door' && this.stage === 'balcony_door' && !this.e1DoorOpened) {
        this.openBalconyDoor();
      }
    };

    this.canvas.addEventListener('pointerup', onUp);
    this.canvas.addEventListener('pointercancel',()=>{this.dragKind='none';this.activePointerId=null;this.d2HoldCharge=0;});
  }

  private wipeWindowAt(rx: number, ry: number): void {
    const win = CABIN_LAYOUT.windowRect;
    const u = clamp((rx - win.x) / win.w, 0, 1);
    const v = clamp((ry - win.y) / win.h, 0, 1);
    const fc = this.frostCtx;
    fc.save();
    fc.globalCompositeOperation = 'destination-out';
    const g = fc.createRadialGradient(u * 256, v * 192, 4, u * 256, v * 192, 26);
    g.addColorStop(0, 'rgba(0,0,0,0.92)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    fc.fillStyle = g;
    fc.beginPath();
    fc.arc(u * 256, v * 192, 26, 0, Math.PI * 2);
    fc.fill();
    fc.restore();
    this.lastWindowWipeAt = this.totalAge;
  }

  private handleExploreTap(sx: number, sy: number): void {
    const fp = this.roomToScreen(CABIN_LAYOUT.fireplace.x, CABIN_LAYOUT.fireplace.y);
    if (Math.hypot(sx - fp.x, sy - fp.y) < 76) {
      this.firePokeBoost = 1.0;
      this.cb.onSound?.('fire_poke');
      this.emitSparks(CABIN_LAYOUT.fireplace.x, CABIN_LAYOUT.fireplace.y, 12, '#ffae42', 0.11);
      return;
    }

    const pp = this.roomToScreen(this.penguinPos.x, this.penguinPos.y - 0.05);
    if (Math.hypot(sx - pp.x, sy - pp.y) < 62) {
      impulseSquash(this.animPenguin, 0.16);
      this.animPenguin.facing = this.animPenguin.facing === -1 ? 1 : -1;
      this.cb.onSound?.('pop');
      this.sayBriefly('谭企鹅', '烤完背面烤肚皮，这才是冬天嘛。', 2.2);
      return;
    }

    const pgp = this.roomToScreen(this.piggyPos.x, this.piggyPos.y - 0.02);
    if (Math.hypot(sx - pgp.x, sy - pgp.y) < 56) {
      this.piggyRollTimer = 1.8;
      this.piggyPose = 'roll';
      impulseSquash(this.animPiggy, -0.14);
      this.cb.onSound?.('burp');
      return;
    }

    const ch = this.roomToScreen(CABIN_LAYOUT.chairSpot.x, CABIN_LAYOUT.chairSpot.y);
    if (Math.hypot(sx - ch.x, sy - ch.y) < 62) {
      this.daxianTarget = { x: CABIN_LAYOUT.chairSpot.x, y: CABIN_LAYOUT.chairSpot.y };
      this.daxianPose = 'sit';
      this.cb.onSound?.('wood');
      return;
    }

    const dp = this.roomToScreen(this.daxianPos.x, this.daxianPos.y - 0.07);
    if (Math.hypot(sx - dp.x, sy - dp.y) < 62 && this.talVisible) {
      this.beginTalismanAnomaly();
    }
  }

  private tryNudgeFloatingProp(sx: number, sy: number): void {
    for (const p of this.props) {
      if (!p.floating) continue;
      const ps = this.roomToScreen(p.x, p.y);
      if (Math.hypot(sx - ps.x, sy - ps.y) < 54) {
        p.vx += (Math.random() - 0.5) * 0.22;
        p.vy -= 0.08;
        p.vrot += (Math.random() > 0.5 ? 1 : -1) * 2.2;
        this.cb.onSound?.(p.id === 'teacup' ? 'cup_clink' : 'pop');
        this.emitSparks(p.x, p.y, 5, '#ffe89c', 0.06);
        return;
      }
    }
  }

  // ==================== STAGE ACTION TRIGGERS (IDEMPOTENT) ====================

  private igniteFireplace(): void {
    if (this.stage !== 'cabin_fire' || this.targetFireLight > 0.5) return;
    this.daxianPose = 'ignite';
    this.animDaxian.facing = -1;
    impulseSquash(this.animDaxian, 0.14);
    this.cb.onSound?.('fire_ignite');
    this.emitEnergyStream(this.daxianPos.x - 0.05, this.daxianPos.y - 0.11, CABIN_LAYOUT.fireplace.x, CABIN_LAYOUT.fireplace.y, 0.45, '#ff9f38', 4.5);
    this.emitSparks(CABIN_LAYOUT.fireplace.x, CABIN_LAYOUT.fireplace.y, 18, '#ffb648', 0.12);
    this.targetFireLight = 1.0;
    this.resetFrostMask();
    this.cb.onAmbience?.('cabin_warm');
    this.cb.onMoment('点亮阿尔卑斯木屋壁炉，整间屋子从冷蓝化作暖金');

    this.progress.cabinDoorOpened = true;
    this.progress.cabinFireplaceLit = true;
    this.cb.onProgressChange({ cabinDoorOpened: true, cabinFireplaceLit: true });
    this.subBeatAge = 0.001; // triggers transition to cabin_explore after warm spread
    this.renderUi();
  }

  private beginTalismanAnomaly(): void {
    if (this.stage !== 'cabin_explore') return;
    this.talDried = true;
    this.daxianPose = 'press';
    this.daxianTarget = { x: 0.395, y: 0.835 };
    this.animDaxian.facing = -1;
    this.talTarget = { x: 0.325, y: 0.62 };
    this.targetCamX = 0.313;
    this.targetCamZoom = 1.14;
    this.cb.onSound?.('talisman_hum');
    this.setStage('talisman_anomaly', false);
  }

  private triggerD1SpellCast(): void {
    if (this.stage !== 'draw_spell' || this.d1CastTriggered) return;
    this.d1CastTriggered = true;
    this.d1PostAge = 0;
    this.daxianPose = 'cast';
    impulseSquash(this.animDaxian, 0.15);
    this.cb.onSound?.('magic');
    this.fireGoldBoost = 1.0;
    this.talSpinSpeed = 9.5;
    this.talGlow = 0.95;

    // Causal energy ripples from talisman to nearby props -> props rattle!
    for (const p of this.props) {
      if (!p.isPiggyCushion) {
        p.rattleAmp = 1.0;
        this.emitEnergyStream(this.talPos.x, this.talPos.y, p.x, p.y, 0.52, '#ffd872', 2.4);
      }
    }
    this.emitSparks(this.talPos.x, this.talPos.y, 20, '#ffe48a', 0.14);
    this.renderUi();
  }

  private completeD2Stabilize(): void {
    if (this.stage !== 'stabilize_talisman' || this.d2Stabilized) return;
    this.d2Stabilized = true;
    this.d2HoldCharge = 1;
    this.d2PostAge = 0;
    this.talSpinSpeed = 0.25;
    this.talTarget = { x: 0.47, y: 0.49 };
    this.cb.onSound?.('glint');
    this.emitSparks(this.talPos.x, this.talPos.y, 14, '#fff0b2', 0.09);
    this.renderUi();
  }

  private triggerD3RescueSuccess(): void {
    if (this.stage !== 'rescue_penguin' || this.d3Rescued) return;
    this.d3Rescued = true;
    this.d3PostAge = 0;
    this.d3ShortLine = '';
    this.talTarget = { x: 0.52, y: 0.44 };
    this.daxianPose = 'guide';
    this.cb.onSound?.('magic');

    // CAUSAL ENERGY TRANSFER: Penguin -> Talisman -> shoots out to every loose prop & Piggy's cushion!
    this.emitEnergyStream(this.penguinPos.x, this.penguinPos.y - 0.04, this.talPos.x, this.talPos.y, 0.42, '#ffe484', 4.6);
    this.emitSparks(this.penguinPos.x, this.penguinPos.y - 0.04, 16, '#ffe484', 0.11);
    this.cb.onMoment('用亲笔符接回飘在半空的谭企鹅，结果整间木屋小物件跟着失重飘了起来');
    this.renderUi();
  }

  private completeD4GuideStarlight(): void {
    if (this.stage !== 'guide_starlight' || this.d4Guided) return;
    this.d4Guided = true;
    this.d4GuideProgress = 1;
    this.d4PostAge = 0;
    this.talTarget = { x: 0.845, y: 0.47 };
    this.daxianPose = 'guide';
    this.cb.onSound?.('star_chime');
    this.settleAllProps();
    this.emitEnergyStream(this.talPos.x, this.talPos.y, CABIN_LAYOUT.balconyDoorHandle.x, CABIN_LAYOUT.balconyDoorHandle.y, 0.78, '#d4eeff', 4.0);
    this.emitSparks(CABIN_LAYOUT.balconyDoorHandle.x, CABIN_LAYOUT.balconyDoorHandle.y, 20, '#d8f0ff', 0.12);
    this.renderUi();
  }

  private openBalconyDoor(): void {
    if (this.stage !== 'balcony_door' || this.e1DoorOpened) return;
    this.e1DoorOpened = true;
    this.e1OpenAge = 0;
    this.cb.onSound?.('door_creak');
    this.cb.onAmbience?.('balcony_night');
    this.penguinPose = 'point';
    impulseSquash(this.animPenguin, 0.12);
    this.emitSparks(CABIN_LAYOUT.balconyDoor.x, CABIN_LAYOUT.balconyDoor.y, 18, '#d8eeff', 0.11);
    this.renderUi();
  }

  private triggerBalconyDissolve(): void {
    if (this.stage !== 'balcony_talisman' || !this.e4TouchArmed) return;
    this.e4TouchArmed = false;
    this.cb.onSound?.('star_chime');
    this.cb.onSound?.('magic');
    this.cb.onMoment('阳台触碰亲笔符，化作漫天星尘汇入阿尔卑斯银河');
    this.setStage('talisman_dissolve', false);
  }

  // ==================== UPDATE LOOP ====================

  private loop = (now: number): void => {
    if (this.destroyed) return;
    const dt = Math.min(0.05, Math.max(0.004, (now - this.lastTs) / 1000));
    this.lastTs = now;
    this.totalAge += dt;
    this.stageAge += dt;

    this.update(dt);
    this.draw();
    if(!this.destroyed)this.rafId = requestAnimationFrame(this.loop);
  };

  private update(dt: number): void {
    // Smooth lighting & camera
    this.fireLight += (this.targetFireLight - this.fireLight) * Math.min(1, dt * 2.4);
    this.fireGoldBoost = Math.max(0, this.fireGoldBoost - dt * 0.9);
    this.firePokeBoost = Math.max(0, this.firePokeBoost - dt * 1.4);

    // Strictly lock camera while user is actively holding/drawing/dragging!
    if (this.activePointerId === null) {
      this.camX += (this.targetCamX - this.camX) * Math.min(1, dt * 3.4);
      this.camY += (this.targetCamY - this.camY) * Math.min(1, dt * 3.4);
      this.camZoom += (this.targetCamZoom - this.camZoom) * Math.min(1, dt * 3.2);
    }

    // Window condensation gently recovers 8s after wiping
    if (this.stage === 'cabin_explore' && this.fireLight > 0.8 && this.totalAge - this.lastWindowWipeAt > 8.0) {
      const fc = this.frostCtx;
      fc.fillStyle = `rgba(220, 238, 255, ${dt * 0.045})`;
      fc.fillRect(0,0,256,192);
    fc.globalCompositeOperation='destination-in';
    const feather=fc.createRadialGradient(128,121,35,128,121,124);
    feather.addColorStop(0,'#fff');feather.addColorStop(1,'#fff0');fc.fillStyle=feather;fc.fillRect(0,0,256,192);
    fc.globalCompositeOperation='source-over';
    for(let i=0;i<420;i++){
      const x=Math.random()*256,y=Math.random()*192;
      fc.fillStyle='rgba(220,242,255,.32)';fc.beginPath();fc.ellipse(x,y,.3+Math.random(),.6+Math.random()*2,0,0,7);fc.fill();
    }
    }

    // Smooth snow exterior
    for (const s of this.snowFlakes) {
      s.x = (s.x + s.vx * dt + 1) % 1;
      s.y = (s.y + s.vy * dt) % 1;
    }
    for (let i = this.roomSnowBurst.length - 1; i >= 0; i--) {
      const b = this.roomSnowBurst[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vy += 0.14 * dt;
      b.life -= dt;
      if (b.life <= 0) this.roomSnowBurst.splice(i, 1);
    }

    // Fade drawing trail
    for (let i = this.drawPoints.length - 1; i >= 0; i--) {
      this.drawPoints[i].life -= dt * (this.dragKind === 'd1_draw' || this.dragKind === 'd4_guide' ? 0.55 : 1.8);
      if (this.drawPoints[i].life <= 0) this.drawPoints.splice(i, 1);
    }

    // Step energy streams
    for (let i = this.energyStreams.length - 1; i >= 0; i--) {
      const st = this.energyStreams[i];
      st.progress += dt / Math.max(0.1, st.duration);
      if (st.progress >= 1.35) {
        this.energyStreams.splice(i, 1);
      }
    }

    // Step spark motes
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.life += dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      if (sp.life >= sp.maxLife) this.sparks.splice(i, 1);
    }

    // Step L0..L3 guidance timer (only during mandatory stages when idle)
    if (this.isMandatoryInteractiveStage() && this.activePointerId === null) {
      this.guidanceIdleSec += dt;
      const effectiveSec = this.guidanceIdleSec + this.guidanceAttempts * 4.5;
      const nextLvl: 0 | 1 | 2 | 3 =
        effectiveSec >= 18 ? 3 : effectiveSec >= 11 ? 2 : effectiveSec >= 5.5 ? 1 : 0;
      if (nextLvl !== this.guidanceLevel) {
        this.guidanceLevel = nextLvl;
        this.renderUi();
      }
    }

    // Step stage choreography
    this.updateStageLogic(dt);
    this.updateProps(dt);
    this.updateActors(dt);

    // Expire brief casual line
    if (this.customLine && this.totalAge >= this.customLine.until) {
      this.customLine = null;
      this.renderUi();
    }
    if (this.d3ShortLine && this.totalAge >= this.d3ShortLineUntil) {
      this.d3ShortLine = '';
      this.renderUi();
    }
  }

  private updateStageLogic(dt: number): void {
    const t = this.stageAge;

    if (this.stage === 'cabin_arrival') {
      // 0..1.9s: Exterior snowy door approach -> 1.9s door creaks open -> 1.9..7.4s enter cold cabin!
      if (t >= 1.85) {
        this.fireCueOnce('arrival_door', () => {
          this.cb.onSound?.('door_creak');
          for (let i = 0; i < 24; i++) {
            this.roomSnowBurst.push({
              x: 0.88 + (Math.random() - 0.5) * 0.08,
              y: 0.35 + Math.random() * 0.42,
              vx: -0.09 - Math.random() * 0.14,
              vy: -0.02 + Math.random() * 0.08,
              r: 1.8 + Math.random() * 2.6,
              life: 1.2 + Math.random() * 0.9,
            });
          }
        });
      }
      if (t >= 2.0) {
        this.targetCamX = 0.29;
        // Penguin scurries eagerly to cold fireplace
        this.penguinTarget = { x: 0.215, y: 0.79 };
        // Piggy enters and shakes snow onto Penguin at t=3.8..4.8
        this.piggyTarget = { x: CABIN_LAYOUT.piggyCushion.x, y: 0.878 };
        // Daxian strolls in leisurely
        this.daxianTarget = { x: 0.402, y: 0.80 };

        if (t > 3.7 && t < 4.9) {
          this.piggyPose = Math.floor(t * 7) % 2 === 0 ? 'shake_l' : 'shake_r';
          this.fireCueOnce('pig_snow_shake', () => {
            this.cb.onSound?.('pop');
            for (let i = 0; i < 16; i++) {
              this.roomSnowBurst.push({
                x: this.piggyPos.x,
                y: this.piggyPos.y - 0.05,
                vx: -0.11 - Math.random() * 0.08,
                vy: -0.07 - Math.random() * 0.06,
                r: 2.0 + Math.random() * 2.0,
                life: 0.75,
              });
            }
          });
        } else if (t >= 4.9) {
          this.piggyPose = 'sleep';
        }
        if (t > 4.2) {
          this.daxianPose = 'brush';
        }
        if (t > 4.4 && t < 5.6) {
          this.penguinPose = 'peek';
          this.animPenguin.facing = 1;
        }
        if (t >= 4.5 && t < 6.0) {
          this.fireCueOnce('arrival_line1', () => this.renderUi());
        }
        if (t >= 6.0 && t < 7.4) {
          this.fireCueOnce('arrival_line2', () => this.renderUi());
        }
        if (t >= 7.8) {
          this.setStage('cabin_fire');
        }
      }
      return;
    }

    if (this.stage === 'cabin_fire') {
      if (this.subBeatAge > 0) {
        this.subBeatAge += dt;
        this.windowFog = Math.min(0.68, this.subBeatAge * 0.45);
        if (this.subBeatAge >= 0.7) {
          this.penguinPose = 'warm';
          this.animPenguin.facing = -1;
          this.penguinTarget = { x: CABIN_LAYOUT.hearthSpot.x, y: CABIN_LAYOUT.hearthSpot.y };
          this.piggyTarget = { x: CABIN_LAYOUT.piggyCushion.x, y: CABIN_LAYOUT.piggyCushion.y };
          this.piggyPose = 'sleep';
        }
        if (this.subBeatAge >= 1.85) {
          this.daxianPose = 'brush';
          this.daxianTarget = { x: 0.45, y: 0.80 };
          this.talVisible = true;
          this.talPos = { x: 0.355, y: 0.665 };
          this.talTarget = { x: 0.355, y: 0.665 };
          this.talGlow = 0.34;
          this.targetCamX = 0.313;
          this.setStage('cabin_explore');
          if (this.progress.swissV55CakeBoxAcquired) {
            this.sayBriefly('谭企鹅', '草莓蛋糕我搁窗边了。大仙，最大的那颗给你留着。', 3.6);
          }
        }
      }
      return;
    }

    if (this.stage === 'cabin_explore') {
      // Gently reveal Daxian inspecting the talisman after a cozy breath (never blocks or nags)
      if (t >= 2.2) {
        this.talVisible = true;
        this.talGlow = 0.36 + Math.sin(this.totalAge * 2.8) * 0.12;
      }
      if (this.piggyRollTimer > 0) {
        this.piggyRollTimer -= dt;
        if (this.piggyRollTimer <= 0) this.piggyPose = 'sleep';
      }
      return;
    }

    if (this.stage === 'talisman_anomaly') {
      this.windowFog = Math.max(0.10, this.windowFog - dt * 0.35);
      // C: drying -> corner curls -> Daxian presses -> lifts off & hovers!
      if (t < 1.2) {
        // Warm steam drying off talisman without removing real marks!
        this.talPos.x = lerp(this.talPos.x, 0.34, dt * 4);
        this.talPos.y = lerp(this.talPos.y, 0.59, dt * 4);
        this.talGlow = 0.52;
        if (Math.random() < dt * 7) {
          this.emitSparks(this.talPos.x + (Math.random() - 0.5) * 0.05, this.talPos.y - 0.03, 1, 'rgba(255,244,220,0.8)', 0.04);
        }
      } else if (t < 2.2) {
        // Corner 1 curls up -> Daxian leans to press it flat!
        this.talCurl = Math.sin(((t - 1.2) / 1.0) * Math.PI) * 0.9;
        this.daxianPose = 'press';
        this.fireCueOnce('c_press1', () => this.cb.onSound?.('paper_slap'));
      } else if (t < 3.1) {
        // Opposite corner pops up -> slips free and floats to center!
        this.talCurl = -0.85;
        this.talPos.x = lerp(this.talPos.x, CABIN_LAYOUT.castCenter.x, dt * 3.2);
        this.talPos.y = lerp(this.talPos.y, CABIN_LAYOUT.castCenter.y, dt * 3.2);
        this.talGlow = 0.8;
        this.fireCueOnce('c_float', () => {
          this.cb.onSound?.('levitate_whoosh');
          this.daxianTarget = { x: CABIN_LAYOUT.daxianCastPos.x, y: CABIN_LAYOUT.daxianCastPos.y };
          this.penguinTarget = { x: CABIN_LAYOUT.penguinCastPos.x, y: CABIN_LAYOUT.penguinCastPos.y };
          this.targetCamX = 0.50;
          this.targetCamZoom = 1.0;
        });
      } else if (t < 5.4) {
        this.talCurl = 0;
        this.talPos.x = lerp(this.talPos.x, CABIN_LAYOUT.castCenter.x, dt * 5);
        this.talPos.y = lerp(this.talPos.y, CABIN_LAYOUT.castCenter.y + Math.sin(this.totalAge * 3.2) * 0.015, dt * 5);
        this.daxianPose = 'glasses';
        this.animDaxian.facing = 1;
        this.penguinPose = 'peek';
        this.animPenguin.facing = -1;
        this.fireCueOnce('c_dialog', () => this.renderUi());
      } else {
        this.daxianPose = 'cast';
        this.setStage('draw_spell');
      }
      return;
    }

    if (this.stage === 'draw_spell') {
      if (!this.d1CastTriggered) {
        this.talPos.y = CABIN_LAYOUT.castCenter.y + Math.sin(this.totalAge * 3.6) * 0.014;
        this.talRot = Math.sin(this.totalAge * 2.4) * 0.08;
      } else {
        this.d1PostAge += dt;
        this.talRot += this.talSpinSpeed * dt;
        if (this.d1PostAge >= 0.75) {
          this.daxianPose = 'glasses';
          this.fireCueOnce('d1_deadpan', () => this.renderUi());
        }
        if (this.d1PostAge >= 2.55) {
          this.setStage('stabilize_talisman');
        }
      }
      return;
    }

    if (this.stage === 'stabilize_talisman') {
      if (!this.d2Stabilized) {
        if (this.dragKind === 'd2_stabilize') {
          this.d2HoldCharge = Math.min(1, this.d2HoldCharge + dt * 1.45);
          this.talSpinSpeed = lerp(7.8, 0.4, this.d2HoldCharge);
          if (Math.random() < dt * 14) {
            this.emitSparks(this.talPos.x, this.talPos.y, 1, '#fff0b2', 0.07);
          }
          if (this.d2HoldCharge >= 1) {
            this.completeD2Stabilize();
          }
        } else {
          this.d2HoldCharge = Math.max(0, this.d2HoldCharge - dt * 0.4);
          this.talSpinSpeed = lerp(7.8, 1.5, this.d2HoldCharge);
        }
        this.talRot += this.talSpinSpeed * dt;
      } else {
        this.d2PostAge += dt;
        this.talRot *= Math.pow(0.15, dt);
        this.targetCamZoom=1.065;this.talPos.x = lerp(this.talPos.x, 0.47, dt * 4);
        this.talPos.y = lerp(this.talPos.y, 0.49 + Math.sin(this.totalAge * 3) * 0.01, dt * 4);

        // 0.35s calm -> CAUSAL GOLDEN STREAM transfers from Talisman -> Penguin!
        if (this.d2PostAge >= 0.32) {
          this.fireCueOnce('d2_transfer', () => {
            this.emitEnergyStream(this.talPos.x, this.talPos.y, this.penguinPos.x, this.penguinPos.y - 0.05, 0.58, '#ffd974', 4.8);
            this.cb.onSound?.('talisman_hum');
          });
        }
        if (this.d2PostAge >= 0.65) {
          this.fireCueOnce('d2_liftoff', () => {
            this.penguinAir = true;
            this.penguinPose = 'liftoff';
            this.cb.onSound?.('levitate_whoosh');
            this.cb.onSound?.('boing');
            this.emitSparks(this.penguinPos.x, this.penguinPos.y, 14, '#ffe280', 0.09);
            this.renderUi();
          });
          this.penguinPos.y = lerp(this.penguinPos.y,CABIN_LAYOUT.penguinFloatPos.y-.08*Math.sin(Math.min(Math.PI,(this.d2PostAge-.65)*3)),dt*3.3);
          this.penguinTilt = Math.sin(this.totalAge * 4.5) * 0.24;
          if (this.d2PostAge >= 1.15) {
            this.penguinPose = Math.sin(this.totalAge * 4.5) > 0 ? 'float_l' : 'float_r';
            this.piggyPose = 'glance';
            this.daxianPose = 'laugh';
          }
          if (this.d2PostAge >= 1.95) {
            this.piggyPose = 'sleep';
            this.fireCueOnce('d2_laugh_line', () => this.renderUi());
          }
        }
        if (this.d2PostAge >= 3.2) {
          this.setStage('rescue_penguin');
        }
      }
      return;
    }

    if (this.stage === 'rescue_penguin') {
      if (this.piggyGlanceTimer > 0) {
        this.piggyGlanceTimer -= dt;
        if (this.piggyGlanceTimer <= 0 && !this.d3Rescued) this.piggyPose = 'sleep';
      }

      if (!this.d3Rescued) {
        // Gentle buoyant floating spring for Penguin when not dragged
        if (this.dragKind !== 'd3_penguin') {
          const restY = CABIN_LAYOUT.penguinFloatPos.y + Math.sin(this.totalAge * 2.7) * 0.022;
          const restX = CABIN_LAYOUT.penguinFloatPos.x + Math.cos(this.totalAge * 1.6) * 0.025;
          this.penguinVel.x += (restX - this.penguinPos.x) * 4.2 * dt;
          this.penguinVel.y += (restY - this.penguinPos.y) * 4.6 * dt;
          this.penguinVel.x *= Math.pow(0.18, dt);
          this.penguinVel.y *= Math.pow(0.18, dt);
          this.penguinPos.x = clamp(this.penguinPos.x + this.penguinVel.x * dt, 0.30, 0.78);
          this.penguinPos.y = clamp(this.penguinPos.y + this.penguinVel.y * dt, 0.26, 0.78);
          this.penguinSpinVel *= Math.pow(0.12, dt);
          this.penguinTilt = Math.sin(this.totalAge * 3.8) * 0.22 + this.penguinSpinVel * 0.14;
          this.penguinPose = this.guidanceLevel >= 1 ? 'reach' : Math.sin(this.totalAge * 3.8) > 0 ? 'float_l' : 'float_r';
        }
        if (this.dragKind !== 'd3_talisman') {
          this.talPos.x = lerp(this.talPos.x, this.talTarget.x, dt * 5);
          this.talPos.y = lerp(this.talPos.y, this.talTarget.y + Math.sin(this.totalAge * 3.2) * 0.012, dt * 5);
        }
      } else {
        this.d3PostAge += dt;
        this.talPos.x = lerp(this.talPos.x, this.talTarget.x, dt * 4);
        this.talPos.y = lerp(this.talPos.y, this.talTarget.y, dt * 4);

        // Penguin descends smoothly and plants feet!
        this.penguinPos.y = lerp(this.penguinPos.y, CABIN_LAYOUT.penguinCastPos.y, dt * 4.2);
        this.penguinTilt *= Math.pow(0.05, dt);
        if (this.d3PostAge >= 0.45) {
          this.fireCueOnce('d3_landed', () => {
            this.penguinAir = false;
            this.penguinPos.y = CABIN_LAYOUT.penguinCastPos.y;
            this.penguinPose = 'relief';
            impulseSquash(this.animPenguin, -0.2);
            this.cb.onSound?.('float_settle');
            this.renderUi();
          });
        }
        // NEXT INSTANT (0.85s): energy bursts from talisman to every loose prop & Piggy's cushion!
        if (this.d3PostAge >= 0.85) {
          this.fireCueOnce('d3_room_float', () => {
            this.cb.onSound?.('levitate_whoosh');
            for (const p of this.props) {
              this.emitEnergyStream(this.talPos.x, this.talPos.y, p.x, p.y, 0.56, '#ffd872', 3.4);
            }
            this.activateAllPropsFloating();
            this.daxianPose = 'stunned';
            // Camera pulls slightly wider AFTER gesture is done so whole room weightlessness reads cleanly!
            this.targetCamX = 0.50;
            this.targetCamZoom = 1;
            this.renderUi();
          });
        }
        // Penguin proactively looks at window & starts walking toward it!
        if (this.d3PostAge >= 2.8) {
          this.fireCueOnce('d3_to_d4', () => {
            this.starSyncStrength = 0.45;
            this.setStage('guide_starlight');
          });
        }
      }
      return;
    }

    if (this.stage === 'guide_starlight') {
      this.starSyncStrength = Math.min(1, this.starSyncStrength + dt * 0.9);
      // Synced distant starlight + outward drifting stardust stream!
      if (!this.d4Guided) {
        if (t < 1.7) {
          this.penguinTarget = { x: CABIN_LAYOUT.windowObservePos.x, y: CABIN_LAYOUT.windowObservePos.y };
          this.penguinPose = 'point';
          this.animPenguin.facing = 1;
          this.targetCamX = 0.56;
          this.fireCueOnce('d4_notice_star', () => {
            this.cb.onSound?.('star_chime');
            this.renderUi();
          });
        } else {
          // Penguin clears path & walks to balcony door handle to help!
          this.penguinTarget = { x: CABIN_LAYOUT.balconyStandPenguin.x, y: CABIN_LAYOUT.balconyStandPenguin.y };
          this.daxianTarget = { x: CABIN_LAYOUT.balconyStandDaxian.x, y: CABIN_LAYOUT.balconyStandDaxian.y };
          this.daxianPose = 'guide';
          this.animDaxian.facing = 1;
          this.targetCamX = 0.717;
          if(this.activePointerId===null)this.talPos.x=lerp(this.talPos.x,.635,dt*4);
          this.targetCamZoom = 1.0;
          this.fireCueOnce('d4_ready_guide', () => this.renderUi());
        }
        // Outward stardust drift particles from talisman -> balcony door
        if (Math.random() < dt * 11) {
          this.sparks.push({
            x: this.talPos.x + (Math.random() - 0.5) * 0.04,
            y: this.talPos.y + (Math.random() - 0.5) * 0.04,
            vx: 0.14 + Math.random() * 0.09,
            vy: (CABIN_LAYOUT.balconyDoorHandle.y - this.talPos.y) * 0.35 + (Math.random() - 0.5) * 0.04,
            size: 1.8 + Math.random() * 2.2,
            life: 0,
            maxLife: 1.1 + Math.random() * 0.6,
            color: Math.random() > 0.4 ? '#ffe48e' : '#cfeaff',
          });
        }
      } else {
        this.d4PostAge += dt;
        this.talPos.x = lerp(this.talPos.x, 0.845, dt * 4);
        this.talPos.y = lerp(this.talPos.y, 0.47 + Math.sin(this.totalAge * 2.5) * 0.01, dt * 4);
        this.piggyPose = 'walk';this.piggyTarget={x:.749,y:.88};
        this.targetCamX = 0.788;
        if (this.d4PostAge >= 1.55) {
          this.setStage('balcony_door');
        }
      }
      return;
    }

    if (this.stage === 'balcony_door') {
      this.talPos.x = 0.845 + Math.sin(this.totalAge * 2.2) * 0.008;
      this.talPos.y = 0.47 + Math.cos(this.totalAge * 2.6) * 0.012;
      if (Math.random() < dt * 10) {
        this.sparks.push({
          x: this.talPos.x,
          y: this.talPos.y,
          vx: 0.07 + Math.random() * 0.05,
          vy: (Math.random() - 0.5) * 0.04,
          size: 1.6 + Math.random() * 2.0,
          life: 0,
          maxLife: 0.75,
          color: '#e0f2ff',
        });
      }
      if (this.e1DoorOpened) {
        this.e1OpenAge += dt;
        this.doorOpenAmt = Math.min(1, this.doorOpenAmt + dt * 2.2);
        if (this.e1OpenAge >= 0.45) {
          this.balconyFade = Math.min(1, (this.e1OpenAge - 0.45) / 0.85);
        }
        if (this.e1OpenAge >= 1.38) {
          this.hydrateStateForStage('balcony_talisman');
          this.setStage('balcony_talisman');
        }
      }
      return;
    }

    if (this.stage === 'balcony_talisman') {
      this.balconyFade = 1;
      // Smoothly walk all three characters out onto the balcony!
      if(t>=3.4)this.fireCueOnce('hint',()=>this.renderUi());
      const walkDone = t >= 1.8;
      if (walkDone && !this.e4BalconyArrived) {
        this.e4BalconyArrived = true;
        this.daxianPose = 'guide';
        this.penguinPose = 'point';
        this.piggyPose = 'yawn';
        this.e4TouchArmed = true;
        if(this.stageEl.closest<HTMLElement>('[data-preview]')?.dataset.preview==='talisman_dissolve')this.triggerBalconyDissolve();
        this.cb.onSound?.('star_chime');
        this.renderUi();
      }
      this.talMarksLit = clamp((t - 0.8) / 1.4, 0, 1);
      if (Math.random() < dt * 9) {
        this.emitSparks(this.w * 0.5 + (Math.random() - 0.5) * 70, this.h * 0.42 + (Math.random() - 0.5) * 90, 1, '#ffe69c', 22, true);
      }
      return;
    }

    if (this.stage === 'talisman_dissolve') {
      this.balconyFade = 1;
      this.dissolveProgress = clamp(t / 5.4, 0, 1);
      // Edge-first dissolving stardust peeling off the talisman rim into a rising diagonal river!
      if (this.dissolveProgress < 0.94 && this.sparks.length < 110) {
        const count = Math.min(4, Math.max(1, Math.round(dt * 64)));
        const shrink = clamp(1 - this.dissolveProgress * 0.78, 0.15, 1);
        const tw = Math.min(112, this.w * 0.128,this.h*.105) * shrink;
        const th = tw * 1.54;
        const tx = this.w * 0.5;
        const ty = this.h * 0.42 - this.dissolveProgress * this.h * 0.035;
        for (let i = 0; i < count; i++) {
          const side = Math.floor(Math.random() * 4);
          let sx = tx;
          let sy = ty;
          if (side === 0) {
            sx = tx + (Math.random() - 0.5) * tw;
            sy = ty - th * 0.5;
          } else if (side === 1) {
            sx = tx + (Math.random() - 0.5) * tw;
            sy = ty + th * 0.5;
          } else if (side === 2) {
            sx = tx - tw * 0.5;
            sy = ty + (Math.random() - 0.5) * th;
          } else {
            sx = tx + tw * 0.5;
            sy = ty + (Math.random() - 0.5) * th;
          }
          this.sparks.push({
            x: sx + (Math.random() - 0.5) * 6,
            y: sy + (Math.random() - 0.5) * 6,
            vx: (Math.random() - 0.28) * 155,
            vy: -115 - Math.random() * 210,
            size: 1.8 + Math.random() * 3.4,
            life: 0,
            maxLife: 0.95 + Math.random() * 0.75,
            color: Math.random() > 0.32 ? '#ffe9a4' : '#bce8ff',
            screenSpace: true,
          });
        }
      }
      if (t >= 5.4 && !this.handoffTriggered) {
        this.handoffTriggered = true;
        this.cb.onAmbience?.('none');
        this.cb.onProgressChange({
          cabinV56aStage: 'talisman_dissolve',
          cabinV56aSpellDone: true,
          cabinCallbacksDone: true,
          cabinPlacementsDone: true,
          cabinAwardsDone: true,
          cabinCakeDone: true,
        });
        this.cb.onComplete();
      }
    }
  }

  private updateProps(dt: number): void {
    for (const p of this.props) {
      if (p.rattleAmp > 0) {
        p.rattleAmp = Math.max(0, p.rattleAmp - dt * 1.1);
      }
      if (p.floating) {
        const ty = p.targetFloatY + Math.sin(this.totalAge * (1.8 + p.weight * 0.5) + p.phase) * 0.025;
        p.vy += (ty - p.y) * 2.8 * dt;
        const lane:Record<string,number>={cushion:.5,teacup:.38,kettle:.59,snowglobe:.48,coaster:.42,ticket:.64};
        p.vx+=((lane[p.id]??p.restX)-p.x)*3*dt;
        p.vx *= Math.pow(0.09, dt);
        p.vy *= Math.pow(0.28, dt);
        p.x = clamp(p.x + p.vx * dt, 0.14, 0.84);
        p.y = clamp(p.y + p.vy * dt, 0.16, 0.91);
        if(p.isPiggyCushion)p.rot=.05*Math.sin(this.totalAge);else p.rot += (p.vrot + Math.sin(this.totalAge * 1.4 + p.phase) * 0.25) * dt;
        p.vrot *= Math.pow(0.35, dt);
      } else {
        p.x = lerp(p.x, p.restX, Math.min(1, dt * 4.5));
        p.y = lerp(p.y, p.restY, Math.min(1, dt * 4.5));
        p.rot = lerp(p.rot, p.id === 'ticket' ? -0.14 : 0, Math.min(1, dt * 4.5));
      }
    }
  }

  private updateActors(dt: number): void {
    // Daxian walk toward target
    const ddx = this.daxianTarget.x - this.daxianPos.x;
    const ddy = this.daxianTarget.y - this.daxianPos.y;
    const ddist = Math.hypot(ddx, ddy);
    if (ddist > 0.006) {
      const spd = this.stage === 'balcony_talisman' ? 0.16 : 0.22;
      const step = Math.min(ddist, spd * dt);
      this.daxianPos.x += (ddx / ddist) * step;
      this.daxianPos.y += (ddy / ddist) * step;
      this.animDaxian.facing = ddx >= 0 ? 1 : -1;
      advanceStride(this.animDaxian, 180, dt);
      if (this.stage === 'cabin_arrival' || this.stage === 'balcony_talisman') {
        this.daxianPose = 'walk';
      }
    }
    stepActorSpring(this.animDaxian, dt, this.animDaxian.facing, ddx * 80);

    // Penguin walk toward target (when grounded)
    if (!this.penguinAir) {
      const pdx = this.penguinTarget.x - this.penguinPos.x;
      const pdy = this.penguinTarget.y - this.penguinPos.y;
      const pdist = Math.hypot(pdx, pdy);
      if (pdist > 0.006) {
        const spd = this.stage === 'cabin_arrival' ? 0.30 : 0.22;
        const step = Math.min(pdist, spd * dt);
        this.penguinPos.x += (pdx / pdist) * step;
        this.penguinPos.y += (pdy / pdist) * step;
        this.animPenguin.facing = pdx >= 0 ? 1 : -1;
        advanceStride(this.animPenguin, 210, dt);
        if (this.stage === 'cabin_arrival' || this.stage === 'balcony_talisman') {
          this.penguinPose = 'walk';
        }
      }
    }
    stepActorSpring(this.animPenguin, dt, this.animPenguin.facing, 0);

    // Piggy follows cushion when floating asleep, else walks smoothly to target
    const cushion = this.props.find((p) => p.isPiggyCushion);
    if (cushion && cushion.floating) {
      this.piggyPos.x = cushion.x;
      this.piggyPos.y = cushion.y - 0.022;
    } else {
      const gdx = this.piggyTarget.x - this.piggyPos.x;
      const gdy = this.piggyTarget.y - this.piggyPos.y;
      const gdist = Math.hypot(gdx, gdy);
      if (gdist > 0.006) {
        const spd = this.stage === 'balcony_talisman' ? 0.26 : 0.24;
        const step = Math.min(gdist, spd * dt);
        this.piggyPos.x += (gdx / gdist) * step;
        this.piggyPos.y += (gdy / gdist) * step;
        this.animPiggy.facing = gdx >= 0 ? 1 : -1;
        advanceStride(this.animPiggy, 190, dt);
      }
    }
    stepActorSpring(this.animPiggy, dt, this.animPiggy.facing, 0);
  }

  // ==================== RENDERING ====================

  private draw(): void {
    const c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, this.w, this.h);

    // Arrival exterior match-cut (first 1.95s of cabin_arrival)
    if (this.stage === 'cabin_arrival' && this.stageAge < 1.95) {
      this.drawArrivalExterior(this.stageAge);
      return;
    }

    if (this.balconyFade < 0.99) {
      this.drawCabinInterior();
    }

    if (this.balconyFade > 0.01) {
      this.drawBalconyScene(this.balconyFade);
    }

    // Screen-space sparks & draw strokes
    this.drawScreenOverlayFx();
  }

  private drawArrivalExterior(t: number): void {
    const c = this.ctx;
    const w = this.w;
    const h = this.h;
    const p = clamp(t / 1.95, 0, 1);
    const hasDedicatedDoor =
      this.imgDoorExt.complete &&
      this.imgDoorExt.naturalWidth > 0 &&
      !this.imgDoorExt.src.includes('train_exterior_night');

    // Smooth cinematic push-in toward the snow-covered Alpine chalet doorway
    const zoom = (hasDedicatedDoor ? 1.04 : 1.32) + p * 0.18;
    c.save();
    c.translate(w * 0.5, h * 0.5);
    c.scale(zoom, zoom);
    c.translate(-w * 0.5, -h * 0.5);
    if (this.imgDoorExt.complete && this.imgDoorExt.naturalWidth > 0) {
      const s = Math.max(w / this.imgDoorExt.naturalWidth, h / this.imgDoorExt.naturalHeight);
      const dw = this.imgDoorExt.naturalWidth * s;
      const dh = this.imgDoorExt.naturalHeight * s;
      // Frame the warm snow-dusted chalet nestled in the Alpine pines on upper-right of train_exterior_night
      const shiftX = hasDedicatedDoor ? 0 : -dw * 0.31;
      const shiftY = hasDedicatedDoor ? 0 : dh * 0.08;
      c.drawImage(this.imgDoorExt, (w - dw) * 0.5 + shiftX, (h - dh) * 0.5 + shiftY, dw, dh);
    } else {
      c.fillStyle = '#0e192f';
      c.fillRect(0, 0, w, h);
    }
    c.restore();

    c.fillStyle = 'rgba(10, 27, 68, 0.31)';
    c.fillRect(0, 0, w, h);
    // Falling snow outside
    c.fillStyle = 'rgba(235, 245, 255, 0.78)';
    for (const sf of this.snowFlakes) {
      c.beginPath();
      c.arc(sf.x * w, sf.y * h, sf.r, 0, Math.PI * 2);
      c.fill();
    }

    // Draw exterior characters walking onto porch when dedicated door exterior asset is active
    if (hasDedicatedDoor) {
      const unit = Math.min(w / 390, h / 760, 1.45);
      const groundY = h * 0.80;
      const walkU = clamp(t / 1.6, 0, 1);
      const dx = lerp(w * 0.24, w * 0.52, walkU);
      const px = lerp(w * 0.42, w * 0.68, walkU);
      const gx = lerp(w * 0.14, w * 0.38, walkU);

      drawSmoothSprite(c, this.v54Frames.pig_run, (t * 8) % 8, gx, groundY + 12 * unit, 76 * unit, 0.94, { scaleX: 1 });
      drawSmoothSprite(c, this.v54Frames.rabbit_walk, (t * 7) % 8, dx, groundY, 134 * unit, 0.95, { scaleX: 1 });
      drawSmoothSprite(c, this.v54Frames.penguin_walk, (t * 8.5) % 8, px, groundY - 4 * unit, 102 * unit, 0.95, { scaleX: 1 });
    }

    // Smooth match-cut dissolve into cabin interior at end of beat
    if (t > 1.55) {
      const f = clamp((t - 1.55) / 0.4, 0, 1);
      c.fillStyle = `rgba(18, 28, 46, ${f * 0.88})`;
      c.fillRect(0, 0, w, h);
    }
  }

  private drawCabinInterior(): void {
    const c = this.ctx;
    const w = this.w;
    const h = this.h;
    const g = this.computeRoomGeom();

    // 1. Seamless wood ceiling & oak floor backdrop for portrait vertical margins (zero harsh black bars)
    const bgGrad = c.createLinearGradient(0, 0, 0, h);
    const coldTop = `rgb(${Math.round(lerp(18, 38, this.fireLight))}, ${Math.round(lerp(26, 22, this.fireLight))}, ${Math.round(lerp(42, 14, this.fireLight))})`;
    const coldBot = `rgb(${Math.round(lerp(20, 44, this.fireLight))}, ${Math.round(lerp(24, 24, this.fireLight))}, ${Math.round(lerp(36, 14, this.fireLight))})`;
    bgGrad.addColorStop(0, coldTop);
    bgGrad.addColorStop(1, coldBot);
    c.fillStyle = bgGrad;
    c.fillRect(0, 0, w, h);

    // 2. Pixel-locked cold -> warm cabin background blend
    if (this.imgCold.complete && this.imgCold.naturalWidth > 0) {
      this.drawCabinImageWithTrim(this.imgCold, g, 1);
    }
    if (this.fireLight > 0.01 && this.imgWarm.complete && this.imgWarm.naturalWidth > 0) {
      this.drawCabinImageWithTrim(this.imgWarm, g, this.fireLight);
    }

    // 3. Expanding warm hearth light wave & live animated fireplace flames
    const fp = this.roomToScreen(CABIN_LAYOUT.fireplace.x, CABIN_LAYOUT.fireplace.y);
    if (this.fireLight > 0.02) {
      const flicker = 0.92 + Math.sin(this.totalAge * 13.7) * 0.05 + Math.cos(this.totalAge * 23.1) * 0.03;
      const rad = g.drawW * (0.34 + this.fireLight * 0.28 + this.firePokeBoost * 0.08);
      const fireGrad = c.createRadialGradient(fp.x, fp.y, 6, fp.x, fp.y, rad);
      const goldMix = this.fireGoldBoost;
      fireGrad.addColorStop(0, `rgba(255, ${Math.round(190 + goldMix * 50)}, ${Math.round(84 + goldMix * 70)}, ${0.34 * this.fireLight * flicker})`);
      fireGrad.addColorStop(0.45, `rgba(255, 146, 56, ${0.14 * this.fireLight * flicker})`);
      fireGrad.addColorStop(1, 'rgba(255, 120, 40, 0)');
      c.save();
      c.globalCompositeOperation = 'screen';
      c.fillStyle = fireGrad;
      c.fillRect(0, 0, w, h);
      c.restore();

      // Animated live flame tongues inside stone hearth
      this.drawHearthFlames(fp.x, fp.y + 24 * g.scale, g.scale, flicker);
    } else if (this.stage === 'cabin_fire') {
      // Subtle local hearth focus cue (no loud UI)
      const pulse = 0.35 + 0.3 * Math.sin(this.totalAge * 3.4);
      c.save();
      c.strokeStyle = `rgba(255, 212, 134, ${pulse})`;
      c.lineWidth = 2.4;
      c.beginPath();
      c.arc(fp.x, fp.y + 8 * g.scale, 34 * g.scale + pulse * 8, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }

    // 4. Synced Alpine stars pulsing outside the arched window (D4 discovery!)
    if (this.starSyncStrength > 0.02) {
      const starPulse = 0.5 + 0.5 * Math.sin(this.totalAge * 4.2);
      const stPts = [
        { x: 0.42, y: 0.22, r: 5.5 },
        { x: CABIN_LAYOUT.windowStar.x, y: CABIN_LAYOUT.windowStar.y, r: 9.5 },
        { x: 0.61, y: 0.19, r: 6.0 },
        { x: 0.48, y: 0.16, r: 4.8 },
      ];
      c.save();
      c.globalCompositeOperation = 'screen';
      for (const sp of stPts) {
        const sc = this.roomToScreen(sp.x, sp.y);
        const rad = sp.r * (0.7 + starPulse * 0.9) * (0.6 + this.starSyncStrength * 0.6);
        const sg = c.createRadialGradient(sc.x, sc.y, 1, sc.x, sc.y, rad * 3.2);
        sg.addColorStop(0, `rgba(255, 250, 216, ${0.95 * this.starSyncStrength})`);
        sg.addColorStop(0.35, `rgba(176, 224, 255, ${0.52 * this.starSyncStrength})`);
        sg.addColorStop(1, 'rgba(140, 200, 255, 0)');
        c.fillStyle = sg;
        c.beginPath();
        c.arc(sc.x, sc.y, rad * 3.2, 0, Math.PI * 2);
        c.fill();
        // Crisp 4-point star flare
        c.strokeStyle = `rgba(255, 252, 224, ${0.85 * this.starSyncStrength * (0.5 + 0.5 * starPulse)})`;
        c.lineWidth = 1.6;
        c.beginPath();
        c.moveTo(sc.x - rad * 1.4, sc.y);
        c.lineTo(sc.x + rad * 1.4, sc.y);
        c.moveTo(sc.x, sc.y - rad * 1.4);
        c.lineTo(sc.x, sc.y + rad * 1.4);
        c.stroke();
      }
      c.restore();
    }

    // 5. Interactive frosted window condensation layer (Stage B)
    if (this.windowFog > 0.02 && this.frostInitDone) {
      const win = CABIN_LAYOUT.windowRect;
      const tl = this.roomToScreen(win.x, win.y);
      const br = this.roomToScreen(win.x + win.w, win.y + win.h);
      c.save();
      c.globalAlpha = this.windowFog*.58;
      // Clip to arched window silhouette
      c.beginPath();
      c.ellipse(
        (tl.x + br.x) * 0.5,
        br.y - (br.y - tl.y) * 0.04,
        (br.x - tl.x) * 0.442,
        (br.y - tl.y) * 0.90,
        0,
        Math.PI,
        Math.PI * 2
      );

      c.closePath();
      c.clip();
      // Keep the wooden mullions clear when the window fogs over.
      const ww = br.x - tl.x, wh = br.y - tl.y;
      c.beginPath();
      c.rect(tl.x, tl.y, ww, wh);
      for (const x of [0.25, 0.5, 0.75]) c.rect(tl.x + ww*(x - .014), tl.y, ww*.028, wh);
      c.clip('evenodd');
      c.drawImage(this.frostCanvas, tl.x, tl.y, br.x - tl.x, br.y - tl.y);
      c.restore();
    }

    // 6. Balcony door moonlight opening contrast (E1-E2)
    if (this.doorOpenAmt > 0.01) {
      const dTop = this.roomToScreen(CABIN_LAYOUT.balconyDoor.x - 0.055, CABIN_LAYOUT.balconyDoor.y - 0.28);
      const dBot = this.roomToScreen(CABIN_LAYOUT.balconyDoor.x + 0.06, CABIN_LAYOUT.balconyDoor.y + 0.28);
      const dw = (dBot.x - dTop.x);
      const dh = dBot.y - dTop.y;
      const moonGrad = c.createLinearGradient(dTop.x, dTop.y, dTop.x + dw, dBot.y);
      moonGrad.addColorStop(0, `rgba(176, 218, 255, ${0.88 * this.doorOpenAmt})`);
      moonGrad.addColorStop(0.5, `rgba(116, 174, 242, ${0.72 * this.doorOpenAmt})`);
      moonGrad.addColorStop(1, `rgba(220, 240, 255, ${0.95 * this.doorOpenAmt})`);
      c.save();
      c.fillStyle = moonGrad;
      c.fillRect(dTop.x,dTop.y,dw,dh);
      const panel=(dBot.x-dTop.x);
      if(this.imgBalcony.naturalWidth){
        c.save();c.beginPath();c.rect(dTop.x,dTop.y,dw,dh);c.clip();
        c.drawImage(this.imgBalcony,dTop.x-panel*.34,dTop.y,panel*1.78,dh*1.06);c.restore();
      }
      // Project a hinged leaf, sampling the original wood from hinge to latch.
      const angle=this.doorOpenAmt*1.47,tex=this.imgWarm;
      for(let j=0;j<52;j++){
        const u=j/52, z=1+u*.24*Math.sin(angle);
        c.drawImage(tex,(.985-(j+1)*.115/52)*tex.naturalWidth,.18*tex.naturalHeight,.115/52*tex.naturalWidth,.56*tex.naturalHeight,dBot.x-(u+.0193)*panel*Math.cos(angle)*z,dTop.y-dh*(z-1)*.5,panel*Math.cos(angle)*z/52+1,dh*z);
      }
      // Cool moonlit shaft spilling onto warm wooden floor!
      const shaft = c.createLinearGradient(dTop.x, dBot.y, dTop.x - 140 * g.scale, dBot.y + 80 * g.scale);
      shaft.addColorStop(0, `rgba(194, 228, 255, ${0.42 * this.doorOpenAmt})`);
      shaft.addColorStop(1, 'rgba(194, 228, 255, 0)');
      c.fillStyle = shaft;
      c.beginPath();
      c.moveTo(dTop.x, dBot.y - 14);
      c.lineTo(dTop.x + dw, dBot.y);
      c.lineTo(dTop.x - 120 * g.scale, dBot.y + 90 * g.scale);
      c.lineTo(dTop.x - 160 * g.scale, dBot.y + 30 * g.scale);
      c.closePath();
      c.fill();
      c.restore();
    }

    // 7. Grounded & floating independent 3D props (drawn behind actors if resting on table, or depth-sorted)
    for (const p of this.props) {
      if (!p.floating && !p.isPiggyCushion) {
        this.drawProp(p, g);
      }
    }

    // 8. Piggy's plush cushion (drawn right under Piggy whether resting or floating!)
    const cushion = this.props.find((p) => p.isPiggyCushion);
    if (cushion) this.drawProp(cushion, g);

    // 9. Depth-sorted actors (by ground Y)
    const actorDrawList: Array<{ y: number; fn: () => void }> = [
      { y: this.piggyPos.y, fn: () => this.drawPiggy(g) },
      { y: this.daxianPos.y, fn: () => this.drawDaxian(g) },
      { y: this.penguinAir ? 0.96 : this.penguinPos.y, fn: () => this.drawPenguin(g) },
    ];
    actorDrawList.sort((a, b) => a.y - b.y);
    for (const item of actorDrawList) item.fn();

    // 10. Floating props (in front so weightless objects pop cleanly)
    for (const p of this.props) {
      if (p.floating && !p.isPiggyCushion) {
        this.drawProp(p, g);
      }
    }

    // 11. Causal energy ribbons (unmistakable directional golden light transfer!)
    this.drawEnergyStreams();

    // 12. Hand-drawn Talisman (preserving all real journey marks!)
    if (this.talVisible) {
      this.drawRoomTalisman(g);
    }

    // 13. Room-space snow gust & spark motes
    c.save();
    c.fillStyle = 'rgba(242, 248, 255, 0.85)';
    for (const b of this.roomSnowBurst) {
      const bs = this.roomToScreen(b.x, b.y);
      c.globalAlpha = clamp(b.life, 0, 1);
      c.beginPath();
      c.arc(bs.x, bs.y, b.r, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();

    for (const sp of this.sparks) {
      if (sp.screenSpace) continue;
      const ss = this.roomToScreen(sp.x, sp.y);
      const a = 1 - sp.life / sp.maxLife;
      c.save();
      c.globalAlpha = clamp(a, 0, 1);
      c.fillStyle = sp.color;
      c.beginPath();
      c.arc(ss.x, ss.y, sp.size, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    // 14. In-scene L1/L2 visual gesture guidance cues (local, non-intrusive)
    const cast=c.createLinearGradient(0,h,0,h*.28);
    cast.addColorStop(0,'rgba(12,7,18,.64)');cast.addColorStop(.32,'rgba(27,25,56,'+(.23-.17*this.fireLight)+')');cast.addColorStop(1,'#19213d00');
    c.fillStyle=cast;c.fillRect(0,0,w,h);
    if(this.fireLight>.02){
      c.save();c.globalCompositeOperation='screen';
      const heat=c.createRadialGradient(fp.x,fp.y,0,fp.x,fp.y,h*.55);
      heat.addColorStop(0,'rgba(255,128,23,'+this.fireLight*(.28+.04*Math.sin(this.totalAge*12))+')');heat.addColorStop(1,'#ff803000');c.fillStyle=heat;c.fillRect(0,0,w,h);c.restore();
    }
    if(!this.stageEl.closest('.is-silent-qa'))this.drawInSceneGuidance(g);
  }

  private drawCabinImageWithTrim(img: HTMLImageElement, g: RoomGeom, alpha: number): void {
    const c = this.ctx;
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    c.save();
    c.globalAlpha = alpha;
    c.drawImage(img,g.ox,g.oy,g.drawW,g.drawH);
    c.restore();
  }

  private drawHearthFlames(fx: number, fy: number, scale: number, flicker: number): void {
    const c = this.ctx;
    const boost = 1 + this.firePokeBoost * 0.45 + this.fireGoldBoost * 0.35;
    c.save();
    c.globalCompositeOperation = 'screen';
    for (let i = 0; i < 4; i++) {
      const sway = Math.sin(this.totalAge * (7.5 + i * 2.1) + i * 1.4) * 6 * scale;
      const fh = (34 + i * 7) * scale * boost * flicker;
      const fw = (14 + i * 3) * scale;
      const ox = (i - 1.5) * 11 * scale + sway * 0.4;
      const fg = c.createRadialGradient(fx + ox, fy - fh * 0.3, 2, fx + ox, fy - fh * 0.4, fh);
      fg.addColorStop(0, this.fireGoldBoost > 0.2 ? 'rgba(255, 250, 198, 0.85)' : 'rgba(255, 232, 148, 0.78)');
      fg.addColorStop(0.45, 'rgba(255, 148, 42, 0.52)');
      fg.addColorStop(1, 'rgba(255, 92, 18, 0)');
      c.fillStyle = fg;
      c.beginPath();
      c.ellipse(fx + ox, fy - fh * 0.42, fw, fh * 0.65, sway * 0.015, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  private drawProp(p: FloatingProp, g: RoomGeom): void {
    const c = this.ctx;
    const rattleX = p.rattleAmp > 0 ? Math.sin(this.totalAge * 52 + p.phase) * 4.5 * p.rattleAmp : 0;
    const rattleY = p.rattleAmp > 0 ? Math.abs(Math.cos(this.totalAge * 44 + p.phase)) * -3.5 * p.rattleAmp : 0;
    const sc = this.roomToScreen(p.x, p.y);
    const sz = g.drawW * p.sizeRatio;

    // Ground shadow when resting or soft attenuated shadow when floating
    if (p.floating) {
      const restSc = this.roomToScreen(p.x, p.restY);
      const distRatio = clamp(1 - (p.restY - p.y) * 1.6, 0.25, 0.85);
      c.save();
      c.fillStyle = `rgba(18, 10, 6, ${0.22 * distRatio})`;
      c.beginPath();
      c.ellipse(restSc.x, restSc.y + sz * 0.24, sz * 0.4 * distRatio, sz * 0.1 * distRatio, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    c.save();
    c.translate(sc.x + rattleX, sc.y + rattleY);
    c.rotate(p.rot);
    if (p.id === 'kettle' && this.fireLight < 0.99) {
      c.filter = `brightness(${0.53 + 0.47 * this.fireLight}) saturate(${0.32 + 0.68 * this.fireLight})`;
    }
    if (p.floating) {
      // Subtle golden weightless halo around floating prop
      const hg = c.createRadialGradient(0, 0, sz * 0.12, 0, 0, sz * 0.72);
      hg.addColorStop(0, 'rgba(255, 224, 134, 0.26)');
      hg.addColorStop(1, 'rgba(255, 224, 134, 0)');
      c.fillStyle = hg;
      c.beginPath();
      c.arc(0, 0, sz * 0.72, 0, Math.PI * 2);
      c.fill();
    }
    if (p.img.complete && p.img.naturalWidth > 0) {
      const aspect = p.img.naturalWidth / p.img.naturalHeight;
      const dw = aspect >= 1 ? sz : sz * aspect;
      const dh = aspect >= 1 ? sz / aspect : sz;
      c.drawImage(p.img, -dw * 0.5, -dh * 0.5, dw, dh);
    }
    c.restore();
  }

  private drawDaxian(g: RoomGeom): void {
    const sc = this.roomToScreen(this.daxianPos.x, this.daxianPos.y);
    const size = Math.min(g.drawH*.342,g.drawW*.213);
    const rc = this.v56Frames.rabbit_cabin;
    let frames = rc;
    let idx = 0;
    let flipX = 1;

    switch (this.daxianPose) {
      case 'walk':
        frames = this.animDaxian.facing < 0 ? this.v54Frames.rabbit_walk_left : this.v54Frames.rabbit_walk;
        idx = this.animDaxian.stridePhase;
        break;
      case 'sit':
        frames = this.v54Frames.rabbit_sit;
        idx = (this.totalAge * 2.2) % 4;
        break;
      case 'inspect':
        frames = this.v55Frames.rabbit_market_b;
        idx = 4; // inspecting talisman gently!
        break;
      case 'brush': idx = 0; break;
      case 'ignite': idx = 1; break;
      case 'press': idx = 2; break;
      case 'cast': idx = 3; break;
      case 'glasses': idx = 4; break;
      case 'laugh': idx = 5; break;
      case 'stunned': idx = 6; break;
      case 'guide': idx = 7; break;
    }

    drawSmoothSprite(this.ctx, frames, idx, sc.x, sc.y, size, 0.955, {
      scaleX: flipX,
      squash: this.animDaxian.squash,
      breathPhase: this.animDaxian.breathPhase,
      breathAmp: 0.014,
      loop: this.daxianPose === 'walk' || this.daxianPose === 'sit',
    });
  }

  private drawPenguin(g: RoomGeom): void {
    const sc = this.roomToScreen(this.penguinPos.x, this.penguinPos.y);
    const groundSc = this.roomToScreen(this.penguinPos.x, this.penguinGroundShadowY);
    const size = Math.min(g.drawH*.261,g.drawW*.172);
    const pc = this.v56Frames.penguin_cabin;
    let frames = pc;
    let idx = 0;
    let flipX = 1;

    switch (this.penguinPose) {
      case 'walk':
        frames = this.v54Frames.penguin_walk;
        idx = this.animPenguin.stridePhase;
        flipX = this.animPenguin.facing;
        break;
      case 'warm': idx = this.totalAge%11>9.7?1:0;flipX=this.animPenguin.facing; break;
      case 'peek': idx = 1; flipX = this.animPenguin.facing; break;
      case 'liftoff': idx = 2; break;
      case 'float_l': idx = 3; break;
      case 'float_r': idx = 4; break;
      case 'reach': idx = 5; break;
      case 'relief': idx = 6; break;
      case 'point': idx = 7; break;
    }

    if (this.penguinAir) {
      // Dynamic floor contact shadow that shrinks and softens with height!
      const alt = Math.max(0, groundSc.y - sc.y);
      const atten = clamp(1 - alt / (g.drawH * 0.55), 0.22, 0.9);
      const c = this.ctx;
      c.save();
      c.fillStyle = `rgba(22, 12, 8, ${0.3 * atten})`;
      c.beginPath();
      c.ellipse(groundSc.x, groundSc.y + 4, size * 0.28 * atten, size * 0.055 * atten, 0, 0, Math.PI * 2);
      c.fill();
      // Subtle golden levitation aura beneath struggling Penguin
      const ag = c.createRadialGradient(sc.x, sc.y - size * 0.35, 8, sc.x, sc.y - size * 0.35, size * 0.62);
      ag.addColorStop(0, 'rgba(255, 224, 130, 0.34)');
      ag.addColorStop(1, 'rgba(255, 224, 130, 0)');
      c.fillStyle = ag;
      c.beginPath();
      c.arc(sc.x, sc.y - size * 0.35, size * 0.62, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    drawSmoothSprite(this.ctx, frames, idx, sc.x, sc.y, size, 0.955 - .34*clamp((.845-this.penguinPos.y)*3.4,0,1), {
      scaleX: flipX,
      tilt: this.penguinAir ? this.penguinTilt : 0,
      squash: this.animPenguin.squash,
      breathPhase: this.animPenguin.breathPhase,
      breathAmp: 0.016,
      drawShadow: !this.penguinAir,
      loop: this.penguinPose === 'walk',
    });
  }

  private drawPiggy(g: RoomGeom): void {
    const sc = this.roomToScreen(this.piggyPos.x, this.piggyPos.y);
    const size = Math.min(g.drawH*.157,g.drawW*.132);
    const pg = this.v56Frames.piggy_cabin;
    let frames = pg;
    let idx = 2;
    let flipX = 1;
    let tilt = 0;

    switch (this.piggyPose) {
      case 'walk':
        frames = this.v54Frames.pig_run;
        idx = this.animPiggy.stridePhase;
        flipX = this.animPiggy.facing;
        break;
      case 'shake_l': idx = 0; break;
      case 'shake_r': idx = 1; break;
      case 'sleep': idx = 2; break;
      case 'roll': idx = 3; break;
      case 'glance': idx = 4; break;
      case 'float_sleep':
        idx = 5;
        tilt = Math.sin(this.totalAge * 1.9) * 0.12;
        break;
      case 'yawn': idx = 6; break;
      case 'trot': idx = 7; break;
    }

    const isAir = this.piggyPose === 'float_sleep';
    drawSmoothSprite(this.ctx, frames, idx, sc.x, sc.y, size, isAir ? 0.64 : 0.95, {
      scaleX: flipX,
      tilt,
      squash: this.animPiggy.squash,
      breathPhase: this.animPiggy.breathPhase * 0.7,
      breathAmp: 0.022,
      drawShadow: !isAir,
      loop: this.piggyPose === 'walk',
    });
  }

  // Perspective deck. The camera is at (0,1,0), looking along +Z.
  private winterRange=loadImageSafe('./assets/v56b/wideSnow.webp');
  private deck(c:CanvasRenderingContext2D,w:number,h:number,rise:number,lift:number){
    c.save();
    c.translate(w/2,lift);c.scale(1+rise*.25,1+rise*.25);
    const span=Math.max(w,h*1.78);
    c.drawImage(this.winterRange,-span/2,-.025*h,span,span*.5625);
    c.fillStyle='#09144250';c.fillRect(-w/2,0,w,h);
    const proj=(x:number,y:number,z:number)=>[h*x/z,h*(.34+(1-y)/z)] as const;
    const quad=(x:number,X:number,z:number,Z:number,y:number,Y:number,color:string)=>{
      c.beginPath();c.moveTo(...proj(x,y,z));c.lineTo(...proj(X,y,z));c.lineTo(...proj(X,Y,Z));c.lineTo(...proj(x,Y,Z));c.closePath();c.fillStyle=color;c.fill();
    };
    quad(-8,8,3,1.4,0,0,'#180f1b');
    for(let i=-26;i<26;i++)quad(i*.24,i*.24+.233,3,1.4,0,0,['#42262b','#38232a','#432c31','#4a2e2a'][Math.abs(i)%4]);
    for(let i=-20;i<=20;i++){
      const x=i*.26;
      quad(x-.031,x+.031,3,3,0,.53,'#261826');
      quad(x-.031,x-.016,3,3,0,.53,'#9f6650');
    }
    quad(-8,8,3,3,.5,.57,'#532d24');
    quad(-8,8,3,3,.57,.61,'#e1e5ff');
    c.globalCompositeOperation='lighter';
    for(let i=-48;i<=48;i++){
      const [x,y]=proj(i*.11,.46+.051*Math.cos(i*.63),3);
      const rad=h*.052;
      const glow=c.createRadialGradient(x,y,0,x,y,rad);
      glow.addColorStop(0,'#ffda8a');glow.addColorStop(.16,'#fa85205f');glow.addColorStop(1,'#d3701700');
      c.fillStyle=glow;c.fillRect(x-rad,y-rad,rad*2,rad*2);
      c.fillStyle='#ffedbb';c.beginPath();c.arc(x,y,h*.0045,0,Math.PI*2);c.fill();
    }
    c.restore();
  }

  private paper=document.createElement('canvas');
  private ribbon(...args:Parameters<typeof drawV55Talisman>){
    const [c,assets,state,x,y,w,h,rot=0]=args;
    if(this.paper.width!==180){this.paper.width=180;this.paper.height=288}
    const b=this.paper.getContext('2d')!;
    b.clearRect(0,0,180,288);
    drawV55Talisman(b,assets,state,90,144,174,282,0);
    c.save();c.translate(x,y);c.rotate(rot);
    const wave=this.totalAge*2;
    for(let i=0;i<32;i++){
      const t=i/32, bend=w*(.033*Math.sin(t*5+wave)+.09*t*t);
      c.drawImage(this.paper,0,i*9,180,9,bend-w/2,(t-.5)*h,w,h/32+.48);
    }
    c.restore();
  }

  private drawRoomTalisman(g: RoomGeom): void {
    const c = this.ctx;
    const sc = this.roomToScreen(this.talPos.x, this.talPos.y);
    const tw = Math.max(38, g.drawH * 0.088 * this.talScale);
    const th = tw * 1.54;

    // Luminous aura & D2 damping ring
    const syncPulse = this.starSyncStrength > 0.05 ? 0.65 + 0.35 * Math.sin(this.totalAge * 4.2) : 0.85;
    const auraR = tw * (1.2 + this.talGlow * 0.7) * syncPulse;
    const ag = c.createRadialGradient(sc.x, sc.y, 4, sc.x, sc.y, auraR);
    ag.addColorStop(0, `rgba(255, 232, 148, ${0.58 * this.talGlow})`);
    ag.addColorStop(0.55, `rgba(255, 198, 86, ${0.22 * this.talGlow})`);
    ag.addColorStop(1, 'rgba(255, 198, 86, 0)');
    c.save();
    c.fillStyle = ag;
    c.beginPath();
    c.arc(sc.x, sc.y, auraR, 0, Math.PI * 2);
    c.fill();

    // D2 hold/stabilize progress halo around spinning talisman
    if (this.stage === 'stabilize_talisman' && !this.d2Stabilized) {
      c.strokeStyle = 'rgba(255, 236, 174, 0.32)';
      c.lineWidth = 3;
      c.beginPath();
      c.arc(sc.x, sc.y, tw * 0.96, 0, Math.PI * 2);
      c.stroke();
      if (this.d2HoldCharge > 0.02) {
        c.strokeStyle = '#ffe27c';
        c.lineWidth = 4.2;
        c.beginPath();
        c.arc(sc.x, sc.y, tw * 0.96, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * this.d2HoldCharge);
        c.stroke();
      }
    }

    // D3 selected highlight ring
    if (this.stage === 'rescue_penguin' && this.d3SelectedTalForTap && !this.d3Rescued) {
      c.strokeStyle = '#ffe588';
      c.lineWidth = 3;
      c.setLineDash([6, 4]);
      c.beginPath();
      c.arc(sc.x, sc.y, tw * 0.92, 0, Math.PI * 2);
      c.stroke();
      c.setLineDash([]);
    }

    // Slight curl skew during talisman_anomaly
    c.translate(sc.x, sc.y);
    if (Math.abs(this.talCurl) > 0.02) {
      c.transform(1, this.talCurl * 0.14, -this.talCurl * 0.08, 1 - Math.abs(this.talCurl) * 0.08, 0, 0);
    }

    this.ribbon(
      c,
      this.talAssets,
      {
        customUrl: getCustomTalismanUrl(this.chronicle, this.stats),
        hasKetchup: hasKetchupMark(this.progress, this.chronicle),
        hasBalloon: hasBalloonMark(this.progress, this.chronicle),
        hasWindCrease: Boolean(this.progress.laLanded),
        hasLondonDamp: Boolean(this.progress.laLondonCameoDone) && !this.talDried,
        swissMarkProgress: this.chronicle.swissTalismanMarked || this.progress.swissV55TalismanMarked ? 1 : 0,
      },
      0,
      0,
      tw,
      th,
      this.talRot
    );

    // Subtle flowing gold veins inside talisman during runaway spell
    if (this.talGlow > 0.55) {
      c.strokeStyle = `rgba(255, 246, 190, ${0.42 * this.talGlow * syncPulse})`;
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(-tw * 0.25, -th * 0.34);
      c.quadraticCurveTo(Math.sin(this.totalAge * 5) * tw * 0.22, 0, tw * 0.2, th * 0.34);
      c.stroke();
    }
    c.restore();
  }

  private drawEnergyStreams(): void {
    const c = this.ctx;
    for (const st of this.energyStreams) {
      const p0 = this.roomToScreen(st.fromX, st.fromY);
      const p2 = this.roomToScreen(st.toX, st.toY);
      const midX = (p0.x + p2.x) * 0.5;
      const midY = Math.min(p0.y, p2.y) - 48;

      const head = clamp(st.progress, 0, 1);
      const tail = clamp(st.progress - 0.38, 0, 1);
      if (head <= tail) continue;

      c.save();
      c.globalCompositeOperation = 'screen';
      c.strokeStyle = st.color;
      c.lineWidth = st.width;
      c.lineCap = 'round';
      c.shadowColor = st.color;
      c.shadowBlur = 14;
      c.beginPath();
      const steps = 18;
      for (let i = 0; i <= steps; i++) {
        const u = lerp(tail, head, i / steps);
        const inv = 1 - u;
        const x = inv * inv * p0.x + 2 * inv * u * midX + u * u * p2.x;
        const y = inv * inv * p0.y + 2 * inv * u * midY + u * u * p2.y;
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();

      // Bright traveling energy head orb
      if (head < 0.99) {
        const inv = 1 - head;
        const hx = inv * inv * p0.x + 2 * inv * head * midX + head * head * p2.x;
        const hy = inv * inv * p0.y + 2 * inv * head * midY + head * head * p2.y;
        c.fillStyle = '#fffce4';
        c.beginPath();
        c.arc(hx, hy, st.width * 1.45, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }
  }

  private drawInSceneGuidance(g: RoomGeom): void {
    const c = this.ctx;
    const t = this.totalAge;

    // Gentle dotted arc hint in D1 (L0 subtle, stronger at L2)
    if (this.stage === 'draw_spell' && !this.d1CastTriggered) {
      const sc = this.roomToScreen(this.talPos.x, this.talPos.y);
      const alpha = this.guidanceLevel >= 2 ? 0.72 : 0.34;
      const r = 56 * Math.max(0.75, g.scale);
      c.save();
      c.strokeStyle = `rgba(255, 232, 152, ${alpha})`;
      c.lineWidth = this.guidanceLevel >= 2 ? 2.6 : 1.8;
      c.setLineDash([6, 6]);
      c.beginPath();
      c.arc(sc.x, sc.y, r, -Math.PI * 0.85, Math.PI * 0.15);
      c.stroke();
      c.setLineDash([]);
      // Animated guide dot gliding along the arc
      const u = (t * 0.65) % 1;
      const ang = lerp(-Math.PI * 0.85, Math.PI * 0.15, u);
      c.fillStyle = `rgba(255, 248, 208, ${alpha + 0.2})`;
      c.beginPath();
      c.arc(sc.x + Math.cos(ang) * r, sc.y + Math.sin(ang) * r, 4.5, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    // D3 L2 visual flow showing Talisman -> Penguin connection clearly
    if (this.stage === 'rescue_penguin' && !this.d3Rescued && (this.d3BounceUsed || this.guidanceLevel >= 2)) {
      const p0 = this.roomToScreen(this.talPos.x, this.talPos.y);
      const p1 = this.roomToScreen(this.penguinPos.x, this.penguinPos.y - 0.04);
      const u = (t * 0.8) % 1;
      const gx = lerp(p0.x, p1.x, u);
      const gy = lerp(p0.y, p1.y, u) - Math.sin(u * Math.PI) * 26;
      c.save();
      c.strokeStyle = 'rgba(255, 228, 142, 0.36)';
      c.lineWidth = 2;
      c.setLineDash([5, 6]);
      c.beginPath();
      c.moveTo(p0.x, p0.y);
      c.quadraticCurveTo((p0.x + p1.x) * 0.5, Math.min(p0.y, p1.y) - 34, p1.x, p1.y);
      c.stroke();
      c.setLineDash([]);
      c.fillStyle = '#fff2be';
      c.beginPath();
      c.arc(gx, gy, 5.2, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    // D4 guiding stream arrows from Talisman -> Balcony door
    if (this.stage === 'guide_starlight' && !this.d4Guided && this.stageAge > 1.7) {
      const p0 = this.roomToScreen(this.talPos.x, this.talPos.y);
      const p1 = this.roomToScreen(CABIN_LAYOUT.balconyDoorHandle.x, CABIN_LAYOUT.balconyDoorHandle.y);
      const u = (t * 0.7) % 1;
      const gx = lerp(p0.x, p1.x, u);
      const gy = lerp(p0.y, p1.y, u) - Math.sin(u * Math.PI) * 18;
      c.save();
      c.strokeStyle = `rgba(214, 240, 255, ${this.guidanceLevel >= 2 ? 0.65 : 0.36})`;
      c.lineWidth = 2.4;
      c.setLineDash([6, 7]);
      c.beginPath();
      c.moveTo(p0.x, p0.y);
      c.quadraticCurveTo((p0.x + p1.x) * 0.5, (p0.y + p1.y) * 0.5 - 24, p1.x, p1.y);
      c.stroke();
      c.setLineDash([]);
      c.fillStyle = '#e8f7ff';
      c.beginPath();
      c.arc(gx, gy, 5.5, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    // E1 subtle pulse at balcony door handle
    if (this.stage === 'balcony_door' && !this.e1DoorOpened) {
      const dp = this.roomToScreen(CABIN_LAYOUT.balconyDoorHandle.x, CABIN_LAYOUT.balconyDoorHandle.y);
      const pulse = 0.4 + 0.35 * Math.sin(t * 3.4);
      c.save();
      c.strokeStyle = `rgba(216, 240, 255, ${pulse})`;
      c.lineWidth = 2.6;
      c.beginPath();
      c.arc(dp.x, dp.y, 5 + pulse * 6, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }
  }

  private drawBalconyScene(alpha: number): void {
    const c = this.ctx;
    const w = this.w;
    const h = this.h;
    const unit = Math.min(w / 390, h / 760, 1.45);
    // Camera smoothly tilts upward over balcony eaves during talisman_dissolve -> seamlessly matches Act 5 Galaxy!
    const rise=clamp((this.dissolveProgress-.22)/.78,0,1);
    const liftPx = rise*rise*(3-2*rise)*h*.44;
    const portrait=w<h;
    const approach=this.stage==='balcony_talisman'?clamp(this.stageAge/1.8,0,1):this.stage==='talisman_dissolve'?1:0;

    c.save();
    c.globalAlpha = alpha;

    // 1. Snow-lit Alpine balcony backdrop (exact continuity with Act 5 `journey_alps.jpg`!)
    if (this.imgBalcony.complete && this.imgBalcony.naturalWidth > 0) {
      const tex=this.imgBalcony;
      const dw=Math.max(w,h*.5625),dh=portrait?h:w/.5625;
      const zoom=1+rise*.45;
      const y=portrait?liftPx:liftPx-h*.08;
      c.fillStyle='#050e24';c.fillRect(0,0,w,h);
      if(y>0){
        const sky=c.createLinearGradient(0,0,0,y);
        sky.addColorStop(0,'#02061b');sky.addColorStop(1,'#081733');
        c.fillStyle=sky;c.fillRect(0,0,w,y+1);
      }
      if(portrait){
        c.drawImage(tex,(w-dw*zoom)/2,y,dw*zoom,h*zoom);
        if(y>0){
          const edge=c.createLinearGradient(0,y,0,y+h*.22);
          edge.addColorStop(0,'#081733');edge.addColorStop(1,'#08173300');
          c.fillStyle=edge;c.fillRect(0,y-1,w,h*.23);
        }
      }
      else this.deck(c,w,h,rise,liftPx);
      const night=c.createLinearGradient(0,0,0,h);
      night.addColorStop(0,'rgba(4,13,40,'+rise+')');night.addColorStop(.75,'#08143600');night.addColorStop(1,'#0c09289c');
      c.fillStyle=night;c.fillRect(0,0,w,h);
    }

    // Subtle darkened dim at very end of dissolve to match Act 5's dimmed alpine backdrop (`0x4c5d80`)
    if (this.dissolveProgress > 0.35) {
      const dim = clamp((this.dissolveProgress - 0.35) / 0.65, 0, 1) * 0.42;
      c.fillStyle = `rgba(8, 16, 34, ${dim})`;
      c.fillRect(0, 0, w, h);
    }

    // 2. Three characters standing on the balcony (smoothly fade down as camera lifts to sky)
    const charAlpha=alpha*(1-clamp((rise-.48)*4,0,1));
    if(charAlpha>.001){
      const scale=portrait?Math.min(w*.325,h*.18):h*.30;
      const walk=approach<.98,step=this.totalAge*11%8;
      const ground=h*(portrait?.932:.899)+liftPx+rise*h*.22;
      const center=w*.517;
      const place=(frames:HTMLImageElement[],idx:number,x:number,y:number,size:number,dir:number)=>{
        const dx=center+x*scale-(1-approach)*scale*.35;
        const dy=ground+y*scale+(1-approach)*scale*.12;
        drawSmoothSprite(c,frames,idx,dx,dy,size*scale,.94,{alpha:charAlpha,scaleX:dir,breathPhase:this.totalAge*2+x,loop:walk});
      };
      place(walk?this.v54Frames.rabbit_walk:this.v56Frames.rabbit_cabin,walk?step:7,-.42,-.018,1,1);
      place(walk?this.v54Frames.penguin_walk:this.v56Frames.penguin_cabin,walk?step:7,.31,-.045,.78,walk?1:-1);
      place(walk?this.v54Frames.pig_run:this.v56Frames.piggy_cabin,walk?step:6,-.04,.235,.43,1);
    }

    // 3. Hero glowing Talisman hovering before Daxian -> edge-first stardust dissolve!
    const tx = w * 0.5;
    const ty = h * 0.42 + Math.sin(this.totalAge * 2.4) * 6 - liftPx * 0.25;
    const tw = Math.min(74,w*.128,h*.105);
    const th = tw * 1.54;
    const talAlpha = clamp(1 - Math.max(0, (this.dissolveProgress - 0.12) / 0.72), 0, 1);

    if (talAlpha > 0.01) {
      // Soft radiant moon-gold halo
      const hg = c.createRadialGradient(tx, ty, 12, tx, ty, tw * 1.65);
      hg.addColorStop(0, `rgba(255, 236, 162, ${0.65 * talAlpha})`);
      hg.addColorStop(0.55, `rgba(174, 218, 255, ${0.28 * talAlpha})`);
      hg.addColorStop(1, 'rgba(174, 218, 255, 0)');
      c.fillStyle = hg;
      c.beginPath();
      c.arc(tx, ty, tw * 1.65, 0, Math.PI * 2);
      c.fill();

      c.save();
      c.globalAlpha = talAlpha*alpha;
      // Edge-first shrinking inner core clip as edges turn into stardust
      if (this.dissolveProgress > 0.02) {
        const shrink = clamp(1 - this.dissolveProgress * 0.78, 0.15, 1);
        c.beginPath();
        for(let j=0;j<84;j++){
          const a=j*Math.PI/42;
          const r=(.5+.072*Math.sin(17*a+rise*15)+.041*Math.sin(25*a))*shrink/Math.max(Math.abs(Math.sin(a)),Math.abs(Math.cos(a)));
          c.lineTo(tx+tw*r*Math.cos(a),ty+th*r*Math.sin(a));
        }
        c.clip();
      }
      this.ribbon(
        c,
        this.talAssets,
        {
          customUrl: getCustomTalismanUrl(this.chronicle, this.stats),
          hasKetchup: hasKetchupMark(this.progress, this.chronicle),
          hasBalloon: hasBalloonMark(this.progress, this.chronicle),
          hasWindCrease: Boolean(this.progress.laLanded),
          hasLondonDamp: false,
          swissMarkProgress: this.chronicle.swissTalismanMarked || this.progress.swissV55TalismanMarked ? 1 : 0,
        },
        tx,
        ty,
        tw,
        th,
        0
      );

      // Journey marks softly glimmering one by one on balcony close-up
      if (this.talMarksLit > 0.05 && this.dissolveProgress < 0.2) {
        const mg = c.createRadialGradient(tx, ty, 4, tx, ty, tw * 0.68);
        mg.addColorStop(0, `rgba(255, 248, 206, ${0.38 * this.talMarksLit})`);
        mg.addColorStop(1, 'rgba(255, 232, 150, 0)');
        c.fillStyle = mg;
        c.fillRect(tx - tw * 0.5, ty - th * 0.5, tw, th);
      }
      c.restore();

    }
    if(this.dissolveProgress>.15){
      const k=clamp((this.dissolveProgress-.15)/.8,0,1);
      c.save();c.globalCompositeOperation='lighter';
      const hash=(i:number)=>{const f=Math.sin(i*127.1+7)*43758.545;return f-Math.floor(f)};
      for(let i=0;i<1900*k;i++){
        const u=hash(i)-.5;
        const v=(hash(i+2100)+hash(i+4100)+hash(i+6100)-1.5);
        const x=w*(.5+u*(.1+k*1.1));
        const y=h*(.43+.08*k+.48*u*k+v*(.025+.16*k)+.045*Math.sin(u*8+k*3));
        if(i%13===0){
          const r=(.04+hash(i+8200)*.11)*w;
          const g=c.createRadialGradient(x,y,0,x,y,r);
          g.addColorStop(0,i%2?'#8ebeff15':'#f4b6f513');g.addColorStop(1,'#927fc000');
          c.globalAlpha=k;c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
        }else{
          const r=(.32+hash(i+8100)**6*2.5)*Math.min(1.7,w/390);
          c.globalAlpha=k*(.62+.33*Math.sin(i+this.totalAge*3));
          c.fillStyle=i%3?'#d4e3ff':'#ffe6b5';c.fillRect(x,y,r,r);
        }
      }
      c.restore();
    }

    c.restore();
  }

  private drawScreenOverlayFx(): void {
    const c = this.ctx;
    // Active golden finger calligraphy ribbon (D1 free spell drawing / D4 stardust guide)
    if (this.drawPoints.length > 1) {
      c.save();
      c.globalCompositeOperation = 'screen';
      c.lineCap = 'round';
      c.lineJoin = 'round';
      for (let i = 1; i < this.drawPoints.length; i++) {
        const a = this.drawPoints[i - 1];
        const b = this.drawPoints[i];
        c.strokeStyle =
          this.stage === 'guide_starlight'
            ? `rgba(210, 238, 255, ${clamp(b.life, 0, 1) * 0.9})`
            : `rgba(255, 224, 128, ${clamp(b.life, 0, 1) * 0.95})`;
        c.lineWidth = 3 + b.life * 4.5;
        c.shadowColor = '#ffd872';
        c.shadowBlur = 12;
        c.beginPath();
        c.moveTo(a.x, a.y);
        c.lineTo(b.x, b.y);
        c.stroke();
      }
      c.restore();
    }

    // Screen-space stardust sparks (single batched composite pass for mobile & WebGL2 handoff smoothness)
    let hasScreenSparks = false;
    for (const sp of this.sparks) {
      if (sp.screenSpace) {
        hasScreenSparks = true;
        break;
      }
    }
    if (hasScreenSparks) {
      c.save();
      c.globalCompositeOperation = 'screen';
      for (const sp of this.sparks) {
        if (!sp.screenSpace) continue;
        const a = clamp(1 - sp.life / sp.maxLife, 0, 1);
        c.globalAlpha = a;
        c.fillStyle = sp.color;
        c.beginPath();
        c.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }
  }

  // ==================== MINIMAL DIEGETIC UI & L3 EQUIVALENT FALLBACKS ====================

  private renderUi(): void {
    let speaker = '';
    let line = '';
    let tip = '';
    let fallbackBtn: { id: string; label: string } | null = null;

    if (this.customLine && this.totalAge < this.customLine.until) {
      speaker = this.customLine.speaker;
      line = this.customLine.text;
    } else if (this.stage === 'cabin_arrival') {
      if (this.stageAge >= 4.5 && this.stageAge < 6.0) {
        speaker = '谭企鹅';
        const score = this.progress.snowScore;
        line = score?.[0] === 2 ? '大仙，领子里全是你打的雪，好冷。'
          : score?.[1] === 2 ? '赢是赢了，冻死我了。' : '大仙，冷死了。';
      } else if (this.stageAge >= 6.0 && this.stageAge < 7.4) {
        speaker = '大仙';
        line = '你不是企鹅吗？';
      }
    } else if (this.stage === 'cabin_fire') {
      if (this.targetFireLight < 0.5) {
        if (this.guidanceLevel >= 3) {
          tip = '轻点左侧壁炉，帮大家生把火。';
          fallbackBtn = { id: 'v56aFallbackFire', label: '点燃壁炉' };
        } else if (this.guidanceLevel >= 1) {
          tip = '点一下左侧壁炉生火';
        }
      }
    } else if (this.stage === 'cabin_explore') {
      // Zero nagging! Only gentle signposting once talisman is out
      if (this.talVisible) {
        tip = '可以自由逛逛壁炉与雪窗，或把亲笔符拿去壁炉边烘干';
      }
    } else if (this.stage === 'talisman_anomaly') {
      if (this.stageAge >= 3.3 && this.stageAge < 4.5) {
        speaker = '谭企鹅';
        line = '它咋不听你的。';
      } else if (this.stageAge >= 4.5) {
        speaker = '大仙';
        line = '？';
      }
    } else if (this.stage === 'draw_spell') {
      if (this.d1CastTriggered) {
        if (this.d1PostAge >= 0.75) {
          speaker = '大仙';
          line = '正常现象。';
        }
      } else if (this.guidanceLevel >= 3) {
        tip = '在符纸附近任意划一道弧线，试着稳住它。';
        fallbackBtn = { id: 'v56aFallbackDraw', label: '施法稳住符纸' };
      } else {
        tip = '在符纸附近随手划一道符光';
      }
    } else if (this.stage === 'stabilize_talisman') {
      if (!this.d2Stabilized) {
        if (this.guidanceLevel >= 3) {
          tip = '按住旋转的符纸不松手，让它慢下来。';
          fallbackBtn = { id: 'v56aFallbackStabilize', label: '按稳符纸' };
        } else {
          tip = '按住或拖动旋转的符纸，让它停稳';
        }
      } else if (this.d2PostAge >= 0.65 && this.d2PostAge < 1.95) {
        speaker = '谭企鹅';
        line = '诶诶诶诶？？？';
      } else if (this.d2PostAge >= 1.95) {
        speaker = '大仙';
        line = '在加州还会拐弯，怎么这回直奔天花板了？';
      }
    } else if (this.stage === 'rescue_penguin') {
      if (!this.d3Rescued) {
        if (this.d3ShortLine) {
          const parts = this.d3ShortLine.split('：');
          speaker = parts[0] || '';
          line = parts.slice(1).join('：');
        }
        if (this.d3SelectedTalForTap) {
          tip = '再点一下半空的谭企鹅，把符纸引过去';
        } else if (this.guidanceLevel >= 3) {
          tip = '把符纸拖到谭企鹅身边（或依次点符纸与企鹅）。';
          fallbackBtn = { id: 'v56aFallbackRescue', label: '引符救企鹅' };
        } else if (this.d3BounceUsed) {
          tip = '试试把悬浮的符纸拖到谭企鹅身边';
        } else {
          tip = '试着救下飘在半空的谭企鹅';
        }
      } else if (this.d3PostAge >= 0.45 && this.d3PostAge < 1.35) {
        speaker = '谭企鹅';
        line = '差点飞升了。';
      } else if (this.d3PostAge >= 1.35) {
        speaker = '大仙';
        line = '……';
      }
    } else if (this.stage === 'guide_starlight') {
      if (this.stageAge < 2.2) {
        speaker = '谭企鹅';
        line = '诶，你看外面。';
      } else if (!this.d4Guided) {
        if (this.guidanceLevel >= 3) {
          tip = '顺着星尘流向，把符纸向右引往阳台门。';
          fallbackBtn = { id: 'v56aFallbackGuide', label: '引导星尘去阳台' };
        } else {
          tip = '顺着微光把符纸引向右侧阳台门';
        }
      }
    } else if (this.stage === 'balcony_door') {
      if (!this.e1DoorOpened) {
        if (this.guidanceLevel >= 3) {
          tip = '轻点或推开右侧阳台门，雪已经停了。';
          fallbackBtn = { id: 'v56aFallbackDoor', label: '推开阳台门' };
        } else {
          tip = '推开右侧阳台门';
        }
      }
    } else if (this.stage === 'balcony_talisman') {
      if (this.e4TouchArmed) {
        if (this.guidanceLevel >= 3) {
          tip = '轻触面前发亮的亲笔符。';
          fallbackBtn = { id: 'v56aFallbackTouchTal', label: '触碰亲笔符' };
        } else {
          tip = '轻触面前的亲笔符';
        }
      }
    }

    if(this.stage==='balcony_talisman'&&this.stageAge<3.4)tip='';
    this.stageEl.dataset.outside=String(this.stage==='balcony_talisman');
    const uiKey = `${this.stage}|${speaker}|${line}|${tip}|${fallbackBtn?.id ?? ''}`;
    if (uiKey === this.lastUiKey) return;
    this.lastUiKey = uiKey;

    if (!line && !tip && !fallbackBtn) {
      this.uiEl.innerHTML = '';
      this.uiEl.dataset.stage = this.stage;
      return;
    }

    this.uiEl.dataset.stage = this.stage;
    this.uiEl.innerHTML = `
      <div class="v55-dialogue-dock ${fallbackBtn ? 'has-cta' : ''}">
        ${line ? `<p class="v55-line">${speaker ? `<strong>${speaker}：</strong>` : ''}${line}</p>` : ''}
        ${tip ? `<div class="v55-inline-tip">${tip}</div>` : ''}
        ${
          fallbackBtn
            ? `<div class="v55-actions-row"><button type="button" class="v55-cta-btn" id="${fallbackBtn.id}">${fallbackBtn.label}</button></div>`
            : ''
        }
      </div>
    `;

    this.uiEl.querySelector('#v56aFallbackFire')?.addEventListener('click', () => this.igniteFireplace());
    this.uiEl.querySelector('#v56aFallbackDraw')?.addEventListener('click', () => {
      // Synthesize a graceful golden arc so fallback executes identical visual performance!
      const sc = this.roomToScreen(this.talPos.x, this.talPos.y);
      this.drawPoints = Array.from({ length: 14 }, (_, i) => {
        const a = -Math.PI * 0.8 + (i / 13) * Math.PI * 1.1;
        return { x: sc.x + Math.cos(a) * 48, y: sc.y + Math.sin(a) * 48, life: 1 };
      });
      this.triggerD1SpellCast();
    });
    this.uiEl.querySelector('#v56aFallbackStabilize')?.addEventListener('click', () => this.completeD2Stabilize());
    this.uiEl.querySelector('#v56aFallbackRescue')?.addEventListener('click', () => this.triggerD3RescueSuccess());
    this.uiEl.querySelector('#v56aFallbackGuide')?.addEventListener('click', () => this.completeD4GuideStarlight());
    this.uiEl.querySelector('#v56aFallbackDoor')?.addEventListener('click', () => this.openBalconyDoor());
    this.uiEl.querySelector('#v56aFallbackTouchTal')?.addEventListener('click', () => this.triggerBalconyDissolve());
  }

  /** Expose read-only debug telemetry & screen coordinates for automated Playwright verification */
  public getDebugState(): Record<string, unknown> {
    return {
      stage: this.stage,
      stageAge: Number(this.stageAge.toFixed(2)),
      fireLight: Number(this.fireLight.toFixed(2)),
      penguinAir: this.penguinAir,
      penguinY: Number(this.penguinPos.y.toFixed(3)),
      d3BounceUsed: this.d3BounceUsed,
      d3Rescued: this.d3Rescued,
      d3SelectedTalForTap: this.d3SelectedTalForTap,
      d4Guided: this.d4Guided,
      e1DoorOpened: this.e1DoorOpened,
      e4TouchArmed: this.e4TouchArmed,
      floatingCount: this.props.filter((p) => p.floating).length,
      guidanceLevel: this.guidanceLevel,
      balconyFade: Number(this.balconyFade.toFixed(2)),
      dissolveProgress: Number(this.dissolveProgress.toFixed(2)),
    };
  }

  public getInteractionCoords(): Record<string, { x: number; y: number }> {
    return {
      fireplace: this.roomToScreen(CABIN_LAYOUT.fireplace.x, CABIN_LAYOUT.fireplace.y),
      chair:this.roomToScreen(CABIN_LAYOUT.chairSpot.x,CABIN_LAYOUT.chairSpot.y),
      window: this.roomToScreen(
        CABIN_LAYOUT.windowRect.x + CABIN_LAYOUT.windowRect.w * 0.5,
        CABIN_LAYOUT.windowRect.y + CABIN_LAYOUT.windowRect.h * 0.5
      ),
      talisman: this.roomToScreen(this.talPos.x, this.talPos.y),
      penguin: this.roomToScreen(this.penguinPos.x, this.penguinPos.y - 0.04),
      piggy: this.roomToScreen(this.piggyPos.x, this.piggyPos.y - 0.02),
      balconyDoor: this.roomToScreen(CABIN_LAYOUT.balconyDoorHandle.x, CABIN_LAYOUT.balconyDoorHandle.y),
      balconyTalisman: { x: this.w * 0.5, y: this.h * 0.42 },
    };
  }

  public destroy(): void {
    this.destroyed = true;this.loading.abort();
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.resize);
  }
}
