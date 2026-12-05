import {
  ActorAnimState,
  advanceStride,
  createActorState,
  drawSmoothSprite,
  impulseSquash,
  loadV54Frames,
  stepActorSpring,
} from './v54Animator';
import { V4StoryProgress } from '../types';

type Inspectable = 'beach_chair' | 'beach_gull' | 'beach_castle' | 'fake_charm';
type WorldEvent =
  | 'landing'
  | 'walk'
  | 'shop_intro'
  | 'shop'
  | 'glasses'
  | 'approach'
  | 'call'
  | 'shout'
  | 'returning'
  | 'after_return'
  | 'pig_cue'
  | 'walk_to_wheel'
  | Inspectable;

interface Footprint {
  x: number;
  y: number;
  kind: 'rabbit' | 'penguin' | 'pig';
  age: number;
  washed: boolean;
}

interface DustPuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
}

interface CoastCallbacks {
  onProgressChange: (patch: Partial<V4StoryProgress>) => void;
  onStartChase: () => void;
  onReachWheel: () => void;
  onSound?: (sfx: 'glint' | 'boing' | 'magic') => void;
}

const FRAME_FOLDERS = [
  'rabbit_walk',
  'rabbit_walk_left',
  'penguin_walk',
  'pig_run',
  'rabbit_act',
  'penguin_act',
  'rabbit_glasses_empty',
  'penguin_glasses_empty',
  'penguin_recall',
  'penguin_food',
  'rabbit_pickup',
  'pig_food',
  'rabbit_beach',
  'penguin_sit',
  'pig_sand',
  'rabbit_landing',
  'penguin_landing',
  'pig_landing',
] as const;

/**
 * V5.4 Continuous 2.5D Los Angeles Boardwalk (`worldX: 0..4800`).
 * Uses 60 FPS SmoothActorDrawer strides/crossfades, wave-washed beach footprints,
 * rack-mounted sunglasses swap (zero floor rack / zero blue chin artifact),
 * authentic Penguin run-up to the red-striped hotdog counter (`y = 0.655`) + recall dash,
 * and perspective walk down the pier archway path into the Ferris wheel.
 */
export class V54CoastWorld {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private hud: HTMLElement;
  private note: HTMLElement;
  private signal: HTMLElement;
  private progress: V4StoryProgress;
  private cb: CoastCallbacks;

  private width = 390;
  private height = 844;
  private worldPx = 2532;
  private dpr = 1;
  private zoom = 1;
  private camera = 0;

  private event: WorldEvent;
  private eventAge = 0;
  private age = 0;
  private idleAge = 0;
  private stepAge = 0;
  private last = 0;
  private raf = 0;
  private destroyed = false;

  // World logical coordinates (0..4800 X, 0.64..0.86 Y)
  private x: number;
  private y: number;
  private targetX: number;
  private targetY: number;
  private hotdogAnchorX: number;
  private tanX: number;
  private tanY = 0.80;
  private pigX: number;
  private pigY = 0.815;
  private shopSeen: boolean;
  private recallDone: boolean;

  private animRabbit: ActorAnimState;
  private animPenguin: ActorAnimState;
  private animPig: ActorAnimState;
  private prevRabbitX: number;
  private prevTanX: number;
  private prevPigX: number;

  private pendingCheckpoint = false;
  private pendingInspect: Inspectable | null = null;
  private holdTimer = 0;
  private holdFillPct = 0;
  private isHoldingRecall = false;
  private lastBeatSave = -1;
  private displayedText = '';
  private pointer: { id: number; x: number; y: number } | null = null;
  private footprints: Footprint[] = [];
  private dustPuffs: DustPuff[] = [];

  private bg = new Image();
  private hotdog = new Image();
  private penguinGlasses = new Image();
  private rabbitGlasses = new Image();
  private glassesRack = new Image();
  private talisman = new Image();
  private props: Record<Inspectable, HTMLImageElement> = {
    beach_chair: new Image(),
    beach_gull: new Image(),
    beach_castle: new Image(),
    fake_charm: new Image(),
  };
  private readonly propPositions: Record<Inspectable, { x: number; y: number }> = {
    beach_chair: { x: 740, y: 0.855 },
    beach_gull: { x: 890, y: 0.76 },
    beach_castle: { x: 990, y: 0.875 },
    fake_charm: { x: 1865, y: 0.655 },
  };
  private frames: Record<string, HTMLImageElement[]> = {};

  constructor(
    host: HTMLElement,
    progress: V4StoryProgress,
    cb: CoastCallbacks,
    talismanUrl?: string
  ) {
    this.progress = progress;
    this.cb = cb;
    this.shopSeen = Boolean(progress.laV54ShopSeen);
    this.recallDone = Boolean(progress.laV54RecallComplete);

    if (progress.laTalismanOutcome) {
      this.event = 'walk';
    } else if (progress.laLanded) {
      this.event = 'walk';
    } else {
      this.event = 'landing';
    }

    if (progress.laV54ShopBeat && !this.shopSeen) {
      this.event =
        progress.laV54ShopBeat === 'intro'
          ? 'shop_intro'
          : progress.laV54ShopBeat === 'try'
            ? 'glasses'
            : 'shop';
      this.eventAge = Math.max(0, progress.laV54ShopAge || 0);
    }

    const savedBeat = progress.laV54HotdogBeat;
    if (savedBeat && savedBeat !== 'chase' && !progress.laTalismanOutcome) {
      this.event = savedBeat;
      this.eventAge = Math.max(0, progress.laV54HotdogAge || 0);
    }

    this.x = Math.max(160, Math.min(4500, progress.laV54WorldX ?? (progress.laTalismanOutcome ? 3220 : 420)));
    this.y = Math.max(0.71, Math.min(0.88, progress.laV54WorldY ?? 0.79));
    this.targetX = this.x;
    this.targetY = this.y;
    this.hotdogAnchorX = progress.laV54HotdogAnchorX ?? 2310;
    this.tanX = progress.laV54PenguinX ?? Math.max(80, this.x - 155);
    this.pigX = progress.laV54PigX ?? Math.max(40, this.x - 270);

    // Restore stall depth position if reloading during hotdog beats
    if (this.event === 'call' || this.event === 'shout' || (this.event === 'returning' && this.eventAge < 1.2)) {
      this.tanY = 0.658;
    }

    this.animRabbit = createActorState(this.x, this.y, 1, 0);
    this.animPenguin = createActorState(this.tanX, this.tanY, 1, 1.4);
    this.animPig = createActorState(this.pigX, this.pigY, 1, 2.8);
    this.prevRabbitX = this.x;
    this.prevTanX = this.tanX;
    this.prevPigX = this.pigX;

    host.innerHTML = `
      <div class="v54-coast">
        <canvas class="v54-coast-canvas" tabindex="0" aria-label="海滨。点地面移动，或使用方向键。"></canvas>
        <div class="v54-coast-signal" aria-live="polite"></div>
        <div class="v54-coast-chats" aria-live="polite"></div>
        <div class="v54-coast-note" aria-live="polite"></div>
        <div class="v54-coast-hud"></div>
      </div>
    `;
    this.canvas = host.querySelector('.v54-coast-canvas')!;
    const context = this.canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Coast canvas unavailable');
    this.ctx = context;
    this.hud = host.querySelector('.v54-coast-hud')!;
    this.note = host.querySelector('.v54-coast-note')!;
    this.signal = host.querySelector('.v54-coast-signal')!;

    this.bg.src = './assets/v54/coast.webp';
    this.hotdog.src = './assets/v54/prop_hotdog.webp';
    this.penguinGlasses.src = './assets/v54/prop_glasses_penguin.webp';
    this.rabbitGlasses.src = './assets/v54/prop_glasses_rabbit.webp';
    this.glassesRack.src = './assets/v54/prop_glasses_rack.webp';
    this.props.beach_chair.src = './assets/v54/prop_beach_chair.webp';
    this.props.beach_gull.src = './assets/v54/prop_seagull.webp';
    this.props.beach_castle.src = './assets/v54/prop_sandcastle.webp';
    this.props.fake_charm.src = './assets/v54/prop_fake_talisman.webp';
    if (talismanUrl) this.talisman.src = talismanUrl;
    this.frames = loadV54Frames(FRAME_FOLDERS);

    this.bind();
    this.resize();
    this.updateHud();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  private bind(): void {
    window.addEventListener('resize', this.resize);
    window.addEventListener('keydown', this.onKeyDown);
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.event === 'shop') this.finishShop();
      if (
        this.event === 'beach_chair' ||
        this.event === 'beach_gull' ||
        this.event === 'beach_castle' ||
        this.event === 'fake_charm'
      ) {
        this.setEvent('walk');
      }
      if (this.event !== 'walk') return;
      this.pointer = { id: e.pointerId, x: e.clientX, y: e.clientY };
      this.canvas.setPointerCapture(e.pointerId);
    });

    this.canvas.addEventListener('pointerup', (e) => {
      if (!this.pointer || this.pointer.id !== e.pointerId || this.event !== 'walk') return;
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;

      const clicked = (Object.keys(this.propPositions) as Inspectable[]).find((name) => {
        if (name === 'fake_charm' && !this.shopSeen) return false;
        const pos = this.propPositions[name];
        const px = (pos.x / 4800) * this.worldPx * this.zoom - this.camera;
        const py = this.height * (pos.y * this.zoom - (this.zoom - 1) * 0.72);
        return Math.abs(sx - px) < 46 && Math.abs(sy - py + 28) < 58;
      });

      this.pendingInspect = clicked || null;
      if (clicked) {
        const pos = this.propPositions[clicked];
        this.targetX = pos.x + (clicked === 'beach_chair' ? 0 : 90);
        this.targetY = clicked === 'fake_charm' ? 0.74 : pos.y;
        this.idleAge = 0;
        this.pointer = null;
        this.updateHud();
        return;
      }

      this.targetX = Math.max(120, Math.min(4600, ((sx + this.camera) / (this.worldPx * this.zoom)) * 4800));
      if (this.x < 1120 && sy > this.height * 0.59) {
        this.targetY = Math.max(0.71, Math.min(0.88, sy / this.height));
      } else if (this.x >= 1120) {
        this.targetY = 0.79;
      }
      this.idleAge = 0;
      this.pointer = null;
      this.updateHud();
    });

    this.canvas.addEventListener('pointercancel', () => {
      this.pointer = null;
    });
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.canvas.isConnected) return;
    const tag = (document.activeElement as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (this.event === 'shop' && e.key.startsWith('Arrow')) this.finishShop();
    if (this.event !== 'walk') return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      this.targetX = Math.max(120, Math.min(4600, this.x + (e.key === 'ArrowRight' ? 450 : -450)));
      this.idleAge = 0;
    } else if (this.x < 1120 && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      this.targetY = Math.max(0.71, Math.min(0.88, this.y + (e.key === 'ArrowUp' ? -0.035 : 0.035)));
      this.idleAge = 0;
    }
  };

  private resize = (): void => {
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(1, Math.round(rect.width));
    this.height = Math.max(1, Math.round(rect.height));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.worldPx = Math.max(this.width, this.height * 3);
    this.camera = Math.max(
      0,
      Math.min(this.worldPx - this.width, (this.x / 4800) * this.worldPx - this.width * 0.5)
    );
  };

  private checkpoint(patch: Partial<V4StoryProgress> = {}): void {
    this.cb.onProgressChange({ laV54WorldX: this.x, laV54WorldY: this.y, ...patch });
    this.pendingCheckpoint = false;
  }

  private setEvent(event: WorldEvent): void {
    this.event = event;
    this.eventAge = 0;
    this.lastBeatSave = -1;
    this.targetX = this.x;

    if (event === 'returning' || event === 'pig_cue') {
      impulseSquash(this.animPenguin, -0.18);
    }
    if (event === 'landing') {
      impulseSquash(this.animRabbit, -0.16);
      impulseSquash(this.animPenguin, -0.14);
      impulseSquash(this.animPig, -0.15);
    }

    if (
      event === 'approach' ||
      event === 'call' ||
      event === 'shout' ||
      event === 'returning' ||
      event === 'after_return' ||
      event === 'pig_cue'
    ) {
      this.checkpoint({
        laV54HotdogBeat: event,
        laV54HotdogAge: 0,
        laV54HotdogAnchorX: this.hotdogAnchorX,
        laV54PenguinX: this.tanX,
        laV54PigX: this.pigX,
      });
    }

    if (event === 'shop_intro' || event === 'shop' || event === 'glasses') {
      const beat = event === 'shop_intro' ? 'intro' : event === 'shop' ? 'offer' : 'try';
      this.checkpoint({
        laV54ShopBeat: beat,
        laV54ShopAge: 0,
        laV54PenguinX: this.tanX,
        laV54PigX: this.pigX,
      });
    }

    this.updateHud();
  }

  private finishShop(): void {
    this.shopSeen = true;
    this.checkpoint({ laV54ShopSeen: true, laLanded: true, laV54ShopBeat: undefined, laV54ShopAge: undefined });
    this.setEvent('walk');
  }

  private recall(): void {
    if (this.event !== 'shout') return;
    window.clearTimeout(this.holdTimer);
    this.isHoldingRecall = false;
    this.holdFillPct = 0;
    this.cb.onSound?.('glint');
    impulseSquash(this.animPenguin, 0.19);
    this.setEvent('returning');
  }

  private updateHud(): void {
    const offline = this.event === 'call' || this.event === 'shout' || this.event === 'returning';
    this.signal.textContent = offline ? '● 户外直播 · 信号中断' : '● 户外直播 · 信号满格';
    this.signal.classList.toggle('offline', offline);
    this.hud.innerHTML = '';

    if (this.event === 'shop') {
      this.hud.innerHTML = '<button type="button" class="v54-world-button" id="v54TryGlasses">我也试一副</button>';
      this.hud.querySelector('#v54TryGlasses')?.addEventListener('click', () => {
        this.cb.onSound?.('boing');
        this.setEvent('glasses');
      });
    } else if (this.event === 'call') {
      this.hud.innerHTML = '<button type="button" class="v54-world-button" id="v54CallTan">喂，导游！</button>';
      this.hud.querySelector('#v54CallTan')?.addEventListener('click', () => this.setEvent('shout'));
    } else if (this.event === 'shout') {
      this.hud.innerHTML =
        '<button type="button" class="v54-world-button v54-hold-btn" id="v54RecallHold"><span class="v54-hold-fill" id="v54HoldFill"></span><span class="v54-hold-label">按住大喊：谭企鹅吃饱了撑的！</span></button>' +
        '<button type="button" class="v54-world-alt" id="v54RecallTap">点一下直接喊</button>';
      const hold = this.hud.querySelector('#v54RecallHold') as HTMLButtonElement;
      hold.addEventListener('pointerdown', () => {
        this.isHoldingRecall = true;
        this.holdFillPct = 0;
        this.holdTimer = window.setTimeout(() => this.recall(), 880);
      });
      const cancel = () => {
        window.clearTimeout(this.holdTimer);
        this.isHoldingRecall = false;
        this.holdFillPct = 0;
        const fill = this.hud.querySelector('#v54HoldFill') as HTMLElement | null;
        if (fill) fill.style.width = '0%';
      };
      hold.addEventListener('pointerup', cancel);
      hold.addEventListener('pointercancel', cancel);
      hold.addEventListener('pointerleave', cancel);
      hold.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          this.recall();
        }
      });
      this.hud.querySelector('#v54RecallTap')?.addEventListener('click', () => this.recall());
    }
    this.updateSceneText();
  }

  private updateSceneText(): void {
    const t = this.eventAge;
    let line = '';
    if (this.event === 'landing') {
      line =
        t < 3.1
          ? '大仙：诶，真传到海边了？而且在国外手机信号居然满格。'
          : '谭企鹅：废话，本企鹅自带移动热点。跟紧点啊，小红猪别啃沙子！';
    } else if (this.event === 'walk' && this.idleAge >= 4) {
      line = this.progress.laTalismanOutcome
        ? '摩天轮就在前面，走过去坐一圈吧。'
        : '点沙滩四处走走，或者向右走上木栈道。';
    } else if (this.event === 'beach_chair') {
      line = '大仙：难得不用算卦，吹会儿海风挺舒服。';
    } else if (this.event === 'beach_gull') {
      line = '大仙：别跟它对视，它好像在盘算你手里有没有吃的。';
    } else if (this.event === 'beach_castle') {
      line = '大仙：此堡坐北朝南，可惜涨潮大凶。';
    } else if (this.event === 'fake_charm') {
      line = '大仙：这画得也不行啊，朱砂都没匀，一看就没开过光。';
    } else if (this.event === 'shop_intro') {
      line =
        t < 2.3
          ? ''
          : t < 5.3
            ? '谭企鹅：怎么样，是不是有点加州巨星那味儿了？'
            : t < 7.9
              ? '大仙：不认识，先走了。'
              : '';
    } else if (this.event === 'glasses') {
      line =
        t < 3.2
          ? '大仙：咳，主要是测试一下加州的遮光效果。'
          : t < 6.4
            ? '谭企鹅：行吧，咱俩半斤八两。'
            : '大仙：走了走了，别耽误逛街。';
    } else if (this.event === 'call') {
      line = '大仙：……我热点呢？';
    } else if (this.event === 'shout') {
      line = '大仙：哦对，这家伙一见吃的就失聪，得喊那句才管用。';
    } else if (this.event === 'after_return') {
      line = '谭企鹅：咳，我只是去帮你侦察一下晚饭。';
    } else if (this.event === 'pig_cue') {
      line =
        t < 2.9
          ? '大仙：祖宗，走了！这烤肠比你脸都长——'
          : t < 5.2
            ? '大仙：诶我符！！'
            : '谭企鹅：别慌！猪也追上去了！快顺着风捞回来！';
    }

    if (line !== this.displayedText) {
      this.displayedText = line;
      this.note.textContent = line;
    }

    const chats = this.canvas.parentElement?.querySelector('.v54-coast-chats') as HTMLElement | null;
    let chat = '';
    if (this.event === 'landing' && t >= 1.1) {
      chat =
        t < 3.5
          ? '两点还不睡：这海风画质怎么突然高清了'
          : '爱吃香菜的雪人：旁边那只小红猪也要跟着逛街吗';
    } else if (this.event === 'call') {
      chat = t < 1.8 ? '两点还不睡：卡了？大仙你怎么不动了？' : '爱吃香菜的雪人：信号断了？';
    } else if (this.event === 'after_return') {
      chat = '两点还不睡：笑死，原来热点长脚跑了';
    }
    if (chats && chats.textContent !== chat) chats.textContent = chat;

    const ordinary = this.hud.querySelector('#v54CallTan') as HTMLButtonElement | null;
    if (ordinary) ordinary.disabled = t < 1.8;
    this.hud.querySelectorAll<HTMLButtonElement>('#v54RecallHold, #v54RecallTap').forEach((btn) => {
      btn.disabled = t < 0.8;
    });
  }

  private spawnDust(worldX: number, worldY: number, count = 2): void {
    for (let i = 0; i < count; i++) {
      this.dustPuffs.push({
        x: worldX + (Math.random() - 0.5) * 18,
        y: worldY,
        vx: (Math.random() - 0.5) * 28,
        vy: -12 - Math.random() * 14,
        size: 3 + Math.random() * 3,
        life: 0.48,
      });
    }
  }

  private loop = (now: number): void => {
    if (this.destroyed) return;
    const elapsedDt = document.hidden ? 0 : Math.min(0.25, Math.max(0, (now - this.last) / 1000));
    const dt = Math.min(0.045, elapsedDt);
    this.last = now;
    this.age += elapsedDt;

    if (this.isHoldingRecall) {
      this.holdFillPct = Math.min(100, this.holdFillPct + (elapsedDt / 0.88) * 100);
      const fill = this.hud.querySelector('#v54HoldFill') as HTMLElement | null;
      if (fill) fill.style.width = `${this.holdFillPct.toFixed(1)}%`;
    }

    const waitingForLandingFrames =
      this.event === 'landing' &&
      this.age < 8 &&
      ['rabbit_landing', 'penguin_landing', 'pig_landing'].some((name) =>
        this.frames[name]?.some((image) => !image.complete)
      );
    if (!waitingForLandingFrames) this.eventAge += elapsedDt;

    if (this.event === 'landing' && this.eventAge >= 6.4) {
      this.progress.laLanded = true;
      this.checkpoint({ laLanded: true });
      this.setEvent('walk');
    }

    // Active shoreline wave crest at t (periodic gentle tide wash on ocean wet-sand shore)
    const waveCycle = (Math.sin(this.age * ((Math.PI * 2) / 5.5)) + 1) * 0.5;
    const currentWaveY = 0.595 + waveCycle * 0.025;

    if (this.event === 'walk') {
      const dx = this.targetX - this.x;
      if (this.pendingInspect && Math.abs(dx) < 16) {
        const inspect = this.pendingInspect;
        this.pendingInspect = null;
        this.setEvent(inspect);
      }
      const moving = Math.abs(dx) > 2;
      if (moving) {
        const speed = Math.min(410, Math.max(105, Math.abs(dx) * 3.1));
        const move = Math.sign(dx) * Math.min(Math.abs(dx), speed * dt);
        this.x += move;
        this.y += (this.targetY - this.y) * Math.min(1, dt * 4.5);
        this.idleAge = 0;
        this.pendingCheckpoint = true;
        this.stepAge += dt;
        if (this.x < 1080 && this.stepAge > 0.28) {
          this.stepAge = 0;
          this.footprints.push(
            { x: this.x, y: this.y, kind: 'rabbit', age: 0, washed: false },
            { x: this.tanX, y: this.tanY, kind: 'penguin', age: 0, washed: false },
            { x: this.pigX, y: this.pigY, kind: 'pig', age: 0, washed: false }
          );
          if (this.footprints.length > 48) this.footprints.splice(0, 3);
        }
      } else {
        this.idleAge += dt;
        if (this.pendingCheckpoint) this.checkpoint();
      }

      if (this.event !== 'walk') {
        /* inspection triggered */
      } else if (!this.shopSeen && this.x >= 1340) {
        this.setEvent('shop_intro');
      } else if (!this.recallDone && this.x >= 2420) {
        this.hotdogAnchorX = 2310;
        this.setEvent('approach');
      } else if (this.progress.laTalismanOutcome && this.x >= 3840) {
        this.setEvent('walk_to_wheel');
      }
    } else if (
      this.event === 'beach_chair' ||
      this.event === 'beach_gull' ||
      this.event === 'beach_castle' ||
      this.event === 'fake_charm'
    ) {
      if (this.eventAge >= 8) this.setEvent('walk');
    } else if (this.event === 'shop_intro') {
      if (this.eventAge >= 7.2 && this.eventAge < 10.0) {
        this.x += 58 * dt;
        this.targetX = this.x;
      }
      if (this.eventAge >= 10.2) this.setEvent('shop');
    } else if (this.event === 'glasses' && this.eventAge >= 8.6) {
      this.finishShop();
    } else if (this.event === 'approach') {
      // Daxian strolls right to x = 2780 while Penguin secretly trots UP to the red hotdog counter (2295, 0.665)
      if (this.eventAge > 0.8 && this.eventAge < 4.5 && this.x < 2780) {
        this.x = Math.min(2780, this.x + 118 * dt);
        this.targetX = this.x;
      }
      if (this.eventAge >= 5.2) this.setEvent('call');
    } else if (this.event === 'returning' && this.eventAge >= 3.0 && Math.abs(this.tanX - (this.x - 145)) < 28) {
      this.recallDone = true;
      this.tanY = this.y + 0.015;
      this.progress.laV54RecallComplete = true;
      this.checkpoint({ laV54RecallComplete: true });
      this.setEvent('after_return');
    } else if (this.event === 'after_return' && this.eventAge >= 3.2) {
      this.setEvent('pig_cue');
    } else if (this.event === 'pig_cue') {
      if (this.eventAge < 2.2 && this.x > 2525) {
        this.x = Math.max(2525, this.x - 165 * dt);
      }
      if (this.eventAge >= 8.2) {
        this.checkpoint({ laV54RecallComplete: true, laV54HotdogBeat: 'chase', laV54HotdogAge: 0 });
        this.cb.onStartChase();
        return;
      }
    } else if (this.event === 'walk_to_wheel') {
      // Smoothly converge onto pier archway entrance (4065, 0.76) then walk straight into perspective path -> (4075, 0.56)
      if (this.eventAge < 0.85) {
        this.x += (4065 - this.x) * Math.min(1, dt * 5.4);
        this.y += (0.76 - this.y) * Math.min(1, dt * 5.4);
      } else {
        const p = Math.min(1, (this.eventAge - 0.85) / 1.85);
        this.x = 4065 + p * 10;
        this.y = 0.76 - p * 0.20;
      }
      if (this.eventAge >= 2.85) {
        this.checkpoint();
        this.cb.onReachWheel();
        return;
      }
    }

    // Companion targets & vertical depth interpolation
    let tanTargetX = this.x - 155;
    let tanTargetY = this.y + 0.014;
    if (this.event === 'beach_gull') {
      tanTargetX = this.x + 145;
    } else if (this.event === 'shop_intro') {
      tanTargetX = this.eventAge < 8.3 ? 1560 : this.x - 140;
      tanTargetY = this.eventAge < 8.3 ? 0.765 : this.y + 0.014;
    } else if (this.event === 'glasses') {
      tanTargetX = 1580;
      tanTargetY = 0.775;
    } else if (this.event === 'approach') {
      if (this.eventAge < 0.85) {
        tanTargetX = 2245;
        tanTargetY = this.y + 0.01;
      } else {
        tanTargetX = 2295;
        tanTargetY = 0.665;
      }
    } else if (this.event === 'call' || this.event === 'shout') {
      tanTargetX = 2295;
      tanTargetY = 0.665;
    } else if (this.event === 'returning') {
      if (this.eventAge < 1.15) {
        tanTargetX = 2295;
        tanTargetY = 0.665;
      } else {
        tanTargetX = this.x - 145;
        tanTargetY = this.y + 0.014;
      }
    } else if (this.event === 'pig_cue') {
      tanTargetX = this.eventAge > 5.4 ? this.x + 190 : this.x - 150;
      tanTargetY = this.y + 0.012;
    } else if (this.event === 'walk_to_wheel') {
      const p = Math.max(0, Math.min(1, (this.eventAge - 0.85) / 1.85));
      tanTargetX = this.x - 62 * (1 - p * 0.74);
      tanTargetY = Math.min(0.79, this.y + 0.024 * (1 - p * 0.55));
    }

    const tanSpeedFactor = this.event === 'returning' ? 4.8 : this.event === 'approach' ? 3.2 : 4.2;
    this.tanX += (tanTargetX - this.tanX) * Math.min(1, dt * tanSpeedFactor);
    this.tanY += (tanTargetY - this.tanY) * Math.min(1, dt * tanSpeedFactor);

    let pigTargetX = this.tanX - 115;
    let pigTargetY = this.y + 0.028;
    if (this.event === 'beach_gull') {
      pigTargetX = this.x + 65;
    } else if (this.event === 'beach_chair') {
      pigTargetX = this.x - 160;
    } else if (this.event === 'shop_intro' || this.event === 'shop' || this.event === 'glasses') {
      pigTargetX = this.x - 130;
    } else if (this.event === 'approach' || this.event === 'call' || this.event === 'shout' || this.event === 'returning' || this.event === 'after_return') {
      pigTargetX = this.x - 110;
    } else if (this.event === 'pig_cue') {
      pigTargetX = this.eventAge > 5.2 ? this.x + 340 : 2445;
      pigTargetY = this.eventAge > 5.2 ? 0.79 : 0.725;
    } else if (this.event === 'walk_to_wheel') {
      const p = Math.max(0, Math.min(1, (this.eventAge - 0.85) / 1.85));
      pigTargetX = this.x + 70 * (1 - p * 0.72);
      pigTargetY = Math.min(0.80, this.y + 0.03 * (1 - p * 0.5));
    }
    const pigSpeedFactor = this.event === 'pig_cue' && this.eventAge > 5.2 ? 5.0 : 4.0;
    this.pigX += (pigTargetX - this.pigX) * Math.min(1, dt * pigSpeedFactor);
    this.pigY += (pigTargetY - this.pigY) * Math.min(1, dt * pigSpeedFactor);

    // Compute actual ground velocities & advance smooth 60 FPS stride accumulators
    const vxRabbit = dt > 0 ? (this.x - this.prevRabbitX) / dt : 0;
    const vxTan = dt > 0 ? (this.tanX - this.prevTanX) / dt : 0;
    const vxPig = dt > 0 ? (this.pigX - this.prevPigX) / dt : 0;
    this.prevRabbitX = this.x;
    this.prevTanX = this.tanX;
    this.prevPigX = this.pigX;

    this.animRabbit.vx = vxRabbit;
    this.animPenguin.vx = vxTan;
    this.animPig.vx = vxPig;

    advanceStride(this.animRabbit, vxRabbit, dt, 185);
    advanceStride(this.animPenguin, Math.hypot(vxTan, (tanTargetY - this.tanY) * 900), dt, 155);
    advanceStride(this.animPig, vxPig, dt, 150);

    // Occasional boardwalk dust puffs when Penguin dashes back from stall
    if (this.event === 'returning' && Math.abs(vxTan) > 65 && Math.random() < dt * 16) {
      this.spawnDust(this.tanX, this.tanY, 1);
    }

    // Update facing directions smoothly (-1 left / +1 right)
    let rFace: 1 | -1 = Math.abs(vxRabbit) > 12 ? (vxRabbit > 0 ? 1 : -1) : 1;
    if (this.event === 'call' || this.event === 'shout' || this.event === 'returning' || this.event === 'after_return') {
      rFace = -1; // Look left toward hotdog stall / returning penguin
    } else if (this.event === 'shop_intro' && this.eventAge >= 3.2 && this.eventAge < 7.2) {
      rFace = 1; // Facing slightly toward right/outward while side-eyeing penguin
    }
    let tFace: 1 | -1 = Math.abs(vxTan) > 12 ? (vxTan > 0 ? 1 : -1) : 1;
    if (this.event === 'glasses' && this.eventAge >= 2.6) {
      tFace = -1; // Penguin turns left toward Daxian for the synchronized stare-down
    } else if (this.event === 'approach' && this.eventAge < 2.8) {
      tFace = vxTan < -5 ? -1 : 1;
    }
    const pFace: 1 | -1 = Math.abs(vxPig) > 12 ? (vxPig > 0 ? 1 : -1) : 1;

    stepActorSpring(this.animRabbit, dt, rFace, vxRabbit);
    stepActorSpring(this.animPenguin, dt, tFace, vxTan);
    stepActorSpring(this.animPig, dt, pFace, vxPig);

    // Near-shore wave washing footprints actively
    for (const mark of this.footprints) {
      if (mark.x < 1080 && (mark.y >= 0.81 || mark.age > 3.5)) {
        mark.washed = true;
      }
      mark.age += dt * (mark.washed ? 2.6 : 1.0);
    }
    this.footprints = this.footprints.filter((m) => m.age < (m.washed ? 2.8 : 8.5));

    // Step dust puffs
    for (let i = this.dustPuffs.length - 1; i >= 0; i--) {
      const p = this.dustPuffs[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt * 0.002;
      p.life -= dt;
      if (p.life <= 0) this.dustPuffs.splice(i, 1);
    }

    // Smooth camera framing (zoom on souvenir stall & pier walk; wide frame during recall)
    let zoomTarget = 1;
    let camFocusX = this.x;
    if (this.event === 'shop_intro' || this.event === 'shop' || this.event === 'glasses') {
      zoomTarget = 1.24;
      camFocusX = 1485;
    } else if (this.event === 'call' || this.event === 'shout' || (this.event === 'returning' && this.eventAge < 2.2)) {
      zoomTarget = 1;
      camFocusX = (this.x + this.tanX) * 0.5;
    } else if (this.event === 'walk_to_wheel') {
      const p = Math.max(0, Math.min(1, (this.eventAge - 0.85) / 1.85));
      zoomTarget = 1 + p * 0.42;
      camFocusX = 4070;
    }

    this.zoom += (zoomTarget - this.zoom) * Math.min(1, dt * 3.2);
    const screenWorld = this.worldPx * this.zoom;
    const cameraTarget = Math.max(
      0,
      Math.min(screenWorld - this.width, (camFocusX / 4800) * screenWorld - this.width * 0.5)
    );
    this.camera += (cameraTarget - this.camera) * Math.min(1, dt * 3.6);

    if (
      this.event === 'approach' ||
      this.event === 'returning' ||
      this.event === 'after_return' ||
      this.event === 'pig_cue'
    ) {
      const second = Math.floor(this.eventAge);
      if (second !== this.lastBeatSave) {
        this.lastBeatSave = second;
        this.checkpoint({
          laV54HotdogBeat: this.event,
          laV54HotdogAge: this.eventAge,
          laV54HotdogAnchorX: this.hotdogAnchorX,
          laV54PenguinX: this.tanX,
          laV54PigX: this.pigX,
        });
      }
    }
    if (this.event === 'shop_intro' || this.event === 'glasses') {
      const second = Math.floor(this.eventAge);
      if (second !== this.lastBeatSave) {
        this.lastBeatSave = second;
        this.checkpoint({
          laV54ShopBeat: this.event === 'shop_intro' ? 'intro' : 'try',
          laV54ShopAge: this.eventAge,
          laV54PenguinX: this.tanX,
          laV54PigX: this.pigX,
        });
      }
    }

    this.updateSceneText();
    this.draw(currentWaveY, waveCycle);
    this.raf = requestAnimationFrame(this.loop);
  };

  private draw(currentWaveY: number, waveCycle: number): void {
    const c = this.ctx;
    const w = this.width;
    const h = this.height;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, w, h);

    // 1. Panorama background + brief 0.5s signal-drop glitch when Penguin disconnects hotspot
    const glitching = this.event === 'approach' && this.eventAge > 4.45 && this.eventAge < 4.95;
    const glitchDx = glitching ? (Math.random() - 0.5) * 9 : 0;

    if (this.bg.complete && this.bg.naturalWidth) {
      c.drawImage(this.bg, -this.camera + glitchDx, -h * (this.zoom - 1) * 0.72, this.worldPx * this.zoom, h * this.zoom);
    } else {
      c.fillStyle = '#c48967';
      c.fillRect(0, 0, w, h);
    }

    const toScreen = (worldX: number) => (worldX / 4800) * this.worldPx * this.zoom - this.camera;
    const toScreenY = (worldY: number) => h * (worldY * this.zoom - (this.zoom - 1) * 0.72);
    const scale = Math.min(w / 390, h / 620, 1.5) * this.zoom;

    // 2. Gentle Pacific Surf Foam Wave lapping the wet-sand ocean shore (x=0..560)
    const shoreRightX = toScreen(560);
    if (shoreRightX > 0) {
      const waveY = toScreenY(currentWaveY);
      const lx = Math.max(0, toScreen(0));
      const rx = Math.min(w, shoreRightX);
      if (rx > lx + 4) {
        c.save();
        const hGrad = c.createLinearGradient(lx, 0, rx, 0);
        hGrad.addColorStop(0, `rgba(255, 252, 244, ${0.42 + waveCycle * 0.2})`);
        hGrad.addColorStop(0.68, `rgba(210, 236, 245, ${0.22 + waveCycle * 0.14})`);
        hGrad.addColorStop(1, 'rgba(210, 236, 245, 0)');
        c.fillStyle = hGrad;
        c.beginPath();
        const segments = 6;
        for (let i = 0; i <= segments; i++) {
          const t = i / segments;
          const px = lx + (rx - lx) * t;
          const py = waveY - t * 18 * scale + Math.sin(this.age * 2.1 + i * 1.1) * 2.5 * scale;
          if (i === 0) c.moveTo(px, py);
          else c.lineTo(px, py);
        }
        for (let i = segments; i >= 0; i--) {
          const t = i / segments;
          const px = lx + (rx - lx) * t;
          const topY = waveY - 14 * scale - t * 20 * scale + Math.sin(this.age * 1.9 + i) * 1.5 * scale;
          c.lineTo(px, topY);
        }
        c.closePath();
        c.fill();
        c.restore();
      }
    }

    // 3. Hotdog counter warm steam wisps + resting hotdog on counter tray (x=2280, y=0.562)
    const hotdogCounterX = toScreen(2285);
    if (hotdogCounterX > -120 && hotdogCounterX < w + 120) {
      const steamY = toScreenY(0.555);
      c.save();
      for (let s = 0; s < 3; s++) {
        const ph = (this.age * 0.7 + s * 0.33) % 1;
        const sx = toScreen(2220 + s * 42) + Math.sin(ph * Math.PI * 2) * 5 * scale;
        const sy = steamY - ph * 26 * scale;
        c.globalAlpha = Math.sin(ph * Math.PI) * 0.32;
        c.fillStyle = '#fff3de';
        c.beginPath();
        c.arc(sx, sy, (4 + ph * 5) * scale, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();

      const atHotdogCounter = Math.abs(this.tanY - 0.665) < 0.035 && Math.abs(this.tanX - 2295) < 42;
      const penguinHoldingHotdog =
        atHotdogCounter &&
        ((this.event === 'approach' && this.eventAge >= 3.2) ||
          this.event === 'call' ||
          this.event === 'shout' ||
          (this.event === 'returning' && this.eventAge < 0.7));
      if (!penguinHoldingHotdog && this.hotdog.complete && this.hotdog.naturalWidth) {
        const hx = toScreen(2295);
        const hy = toScreenY(0.562);
        const hw = 34 * scale;
        const hh = (hw * this.hotdog.naturalHeight) / this.hotdog.naturalWidth;
        c.drawImage(this.hotdog, hx - hw * 0.5, hy - hh * 0.5, hw, hh);
      }
    }

    // 4. Beach Props & Souvenir Props (rack is ON shopfront behind walkway, NEVER under feet!)
    if (this.glassesRack.complete && this.glassesRack.naturalWidth) {
      const rackX = toScreen(1485);
      if (rackX > -120 && rackX < w + 120) {
        const rw = 74 * scale;
        const rh = (rw * this.glassesRack.naturalHeight) / this.glassesRack.naturalWidth;
        c.drawImage(this.glassesRack, rackX - rw * 0.5, toScreenY(0.658) - rh * 0.92, rw, rh);
      }
    }

    for (const name of Object.keys(this.props) as Inspectable[]) {
      if (name === 'fake_charm' && !this.shopSeen) continue;
      const img = this.props[name];
      if (!img.complete || !img.naturalWidth) continue;
      const pos = this.propPositions[name];
      const sx = toScreen(pos.x);
      const sy = toScreenY(pos.y);
      const size = (name === 'beach_chair' ? 105 : name === 'beach_gull' ? 46 : name === 'beach_castle' ? 68 : 48) * scale;
      const ih = (size * img.naturalHeight) / img.naturalWidth;
      if (sx > -size && sx < w + size) {
        c.save();
        if (name === 'beach_gull') {
          const headTilt = Math.sin(this.age * 2.2) * (this.event === 'beach_gull' ? 0.14 : 0.04);
          c.translate(sx, sy);
          c.rotate(headTilt);
          c.drawImage(img, -size * 0.5, -ih * 0.92, size, ih);
        } else {
          c.drawImage(img, sx - size * 0.5, sy - ih * 0.92, size, ih);
        }
        c.restore();
      }
    }

    // 5. Sand Footprints (fade rapidly when touched by shoreline wave!)
    for (const mark of this.footprints) {
      const sx = toScreen(mark.x);
      const sy = toScreenY(mark.y) + 4;
      const maxLife = mark.washed ? 2.8 : 8.5;
      c.save();
      c.globalAlpha = Math.max(0, 0.36 * (1 - mark.age / maxLife));
      c.fillStyle = mark.washed ? '#6d4a3a' : '#805341';
      c.beginPath();
      if (mark.kind === 'rabbit') {
        c.ellipse(sx - 2, sy, 2.2, 5, -0.25, 0, Math.PI * 2);
        c.ellipse(sx + 3, sy, 2.2, 5, -0.25, 0, Math.PI * 2);
      } else if (mark.kind === 'pig') {
        c.ellipse(sx - 2, sy, 2, 3, -0.2, 0, Math.PI * 2);
        c.ellipse(sx + 2, sy, 2, 3, 0.2, 0, Math.PI * 2);
      } else {
        c.moveTo(sx - 5, sy - 3);
        c.lineTo(sx, sy + 4);
        c.lineTo(sx + 5, sy - 3);
        c.lineTo(sx, sy - 1);
        c.closePath();
      }
      c.fill();
      c.restore();
    }

    // 6. Arrival Portal Glow (landing only)
    if (this.event === 'landing' && this.eventAge < 1.8) {
      const open = Math.min(1, this.eventAge / 0.35) * (1 - Math.max(0, Math.min(1, (this.eventAge - 1.1) / 0.7)));
      const px = toScreen(this.x);
      const py = toScreenY(0.65);
      const rx = 80 * scale * open;
      const ry = 130 * scale * open;
      c.save();
      c.translate(px, py);
      c.scale(Math.max(0.001, rx), Math.max(0.001, ry));
      const glow = c.createRadialGradient(0, 0, 0.12, 0, 0, 1);
      glow.addColorStop(0, 'rgba(255,251,218,.55)');
      glow.addColorStop(0.7, 'rgba(255,201,100,.45)');
      glow.addColorStop(1, 'rgba(255,226,162,0)');
      c.fillStyle = glow;
      c.beginPath();
      c.arc(0, 0, 1, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = 'rgba(255,237,185,.9)';
      c.lineWidth = 0.025;
      c.stroke();
      c.restore();
    }

    // 7. Determine Smooth Character Sequences & Continuous Floats
    const rMoving = Math.abs(this.animRabbit.vx) > 12;
    const tMoving = Math.abs(this.animPenguin.vx) > 12 || (this.event === 'approach' && this.eventAge > 0.85 && this.eventAge < 2.65);
    const pMoving = Math.abs(this.animPig.vx) > 12;

    let rabbitSet: string = rMoving ? (this.animRabbit.facing < 0 ? 'rabbit_walk_left' : 'rabbit_walk') : 'rabbit_act';
    let penguinSet: string = tMoving ? 'penguin_walk' : 'penguin_act';
    let pigSet: string = 'pig_run';

    let rFloat: number = rMoving ? this.animRabbit.stridePhase : 0;
    let tFloat: number = tMoving ? this.animPenguin.stridePhase : 0;
    let pigFloat: number = pMoving ? this.animPig.stridePhase : 0;

    let rFlip = false;
    let tFlip = this.animPenguin.facingScale < 0;
    let pFlip = this.animPig.facingScale < 0;

    if (this.event === 'walk' && !rMoving && this.x < 1100 && this.idleAge > 3) {
      rFloat = (this.age * 0.7) % 3;
      tFloat = (this.age * 0.6) % 3;
      pigSet = 'pig_sand';
      pigFloat = (this.age * 3.8) % 8;
    } else if (this.event === 'beach_chair') {
      rabbitSet = 'rabbit_beach';
      rFloat = this.eventAge < 1.5 ? this.eventAge * 1.4 : 2 + ((this.eventAge - 1.5) * 2.5) % 6;
      penguinSet = 'penguin_sit';
      tFloat = (this.eventAge * 2.6) % 8;
      pigSet = 'pig_sand';
      pigFloat = (this.eventAge * 3.8) % 8;
    } else if (this.event === 'landing') {
      const f = Math.min(7, this.eventAge * 1.75);
      rabbitSet = 'rabbit_landing';
      penguinSet = 'penguin_landing';
      pigSet = 'pig_landing';
      rFloat = f;
      tFloat = f;
      pigFloat = f;
    } else if (this.event === 'shop_intro') {
      if (this.eventAge < 1.3 || this.eventAge >= 8.3) {
        penguinSet = 'penguin_walk';
        tFloat = this.animPenguin.stridePhase;
      } else {
        penguinSet = 'penguin_glasses_empty';
        tFloat = Math.min(6.4, ((this.eventAge - 1.3) / 7.0) * 6.4);
      }
      if (this.eventAge >= 7.2) {
        rabbitSet = 'rabbit_walk';
        rFloat = this.animRabbit.stridePhase;
      } else {
        rabbitSet = 'rabbit_glasses_empty';
        rFloat = this.eventAge < 5.3 ? 0 : 1;
      }
    } else if (this.event === 'glasses') {
      rabbitSet = 'rabbit_glasses_empty';
      penguinSet = 'penguin_glasses_empty';
      rFloat =
        this.eventAge < 1.2
          ? 2 + (this.eventAge / 1.2)
          : this.eventAge < 4.5
            ? 4
            : this.eventAge < 6.4
              ? 5
              : 6 + Math.min(1, this.eventAge - 6.4);
      tFloat =
        this.eventAge < 1.3
          ? 1
          : this.eventAge < 2.8
            ? 2
            : this.eventAge < 5.8
              ? 3
              : 7;
      if (this.eventAge >= 6.4) {
        penguinSet = 'penguin_act';
        tFloat = 3 + ((this.eventAge - 6.4) * 3) % 1;
      }
      // Face each other cleanly during stare & synchronized laugh!
      if (this.eventAge >= 2.6) {
        tFlip = true;
      }
    } else if (this.event === 'approach') {
      if (this.eventAge < 0.85) {
        penguinSet = 'penguin_food';
        tFloat = Math.min(2, this.eventAge * 2.3);
      } else if (this.eventAge < 2.65) {
        penguinSet = 'penguin_walk';
        tFloat = this.animPenguin.stridePhase;
      } else {
        penguinSet = 'penguin_food';
        tFloat = 3 + ((this.eventAge - 2.65) * 1.4) % 2.4;
      }
      rabbitSet = rMoving ? 'rabbit_walk' : 'rabbit_glasses_empty';
      rFloat = rMoving ? this.animRabbit.stridePhase : 0;
    } else if (this.event === 'call' || this.event === 'shout') {
      penguinSet = 'penguin_food';
      tFloat = 4 + ((Math.sin(this.eventAge * 2.6) + 1) * 0.5);
      rabbitSet = 'rabbit_glasses_empty';
      rFloat = 1;
      rFlip = true;
    } else if (this.event === 'returning') {
      if (this.eventAge < 1.15) {
        penguinSet = 'penguin_food';
        tFloat = this.eventAge < 0.6 ? 6 : 7;
      } else {
        penguinSet = 'penguin_walk';
        tFloat = this.animPenguin.stridePhase;
        tFlip = false;
      }
      rabbitSet = 'rabbit_glasses_empty';
      rFloat = 1;
      rFlip = true;
    } else if (this.event === 'after_return') {
      penguinSet = 'penguin_act';
      tFloat = 5;
      tFlip = false;
      rabbitSet = 'rabbit_act';
      rFloat = 0;
    } else if (this.event === 'pig_cue') {
      rabbitSet = 'rabbit_pickup';
      rFloat = Math.min(7, this.eventAge * 1.6);
      pigSet = 'pig_food';
      pigFloat = this.eventAge < 3.4 ? Math.min(5, 3 + (this.eventAge / 3.4) * 2) : this.eventAge < 5.2 ? 6 : 7;
      penguinSet = this.eventAge > 5.2 ? 'penguin_walk' : 'penguin_act';
      tFloat = this.eventAge > 5.2 ? this.animPenguin.stridePhase : 0;
    } else if (this.event === 'walk_to_wheel') {
      rabbitSet = 'rabbit_walk';
      penguinSet = 'penguin_walk';
      pigSet = 'pig_run';
      rFloat = (this.age * 8.5) % 8;
      tFloat = (this.age * 8.5) % 8;
      pigFloat = (this.age * 9) % 8;
    }

    // 8. Perspective depth scaling based on character Y (so walking to counter or into pier archway shrinks organically!)
    const depthScaleForY = (charY: number) => {
      if (this.event === 'walk_to_wheel' && charY < 0.77) {
        return Math.max(0.44, 1 - (0.77 - charY) * 2.75);
      }
      return Math.max(0.68, Math.min(1.06, 1 - (0.79 - charY) * 1.4));
    };

    const fall = this.event === 'landing' ? Math.max(0, 1 - this.eventAge / 0.65) * 0.12 : 0;
    const wheelFade =
      this.event === 'walk_to_wheel' && this.eventAge > 2.35
        ? Math.max(0.15, 1 - (this.eventAge - 2.35) / 0.5)
        : 1;

    const rDepth = depthScaleForY(this.y);
    const tDepth = depthScaleForY(this.tanY);
    const pDepth = depthScaleForY(this.pigY);

    const rabbitSize = 158 * scale * rDepth;
    const penguinSize = 116 * scale * tDepth;
    const pigSize = 98 * scale * pDepth;

    // Wet shore subtle ring + playful upward hop near left ocean water
    const inWetSand = this.x < 880 && this.y < 0.755 && this.event === 'walk';
    const wetBob = inWetSand ? Math.abs(Math.sin(this.age * 5.2)) * 5 * scale : 0;
    const pigLift =
      this.event === 'pig_cue' && this.eventAge > 2.2 && this.eventAge < 4.5
        ? Math.sin(((this.eventAge - 2.2) / 2.3) * Math.PI) * 0.045 * h
        : 0;
    const penguinStartle =
      this.event === 'returning' && this.eventAge < 0.5
        ? Math.sin((this.eventAge / 0.5) * Math.PI) * 18 * scale
        : 0;

    // Paint characters sorted back-to-front by Y depth!
    const drawList = [
      {
        y: this.tanY,
        run: () => {
          drawSmoothSprite(
            c,
            this.frames[penguinSet],
            tFloat,
            toScreen(this.tanX),
            toScreenY(this.tanY - fall),
            penguinSize,
            0.95,
            {
              scaleX: tFlip ? -1 : 1,
              breathPhase: this.animPenguin.breathPhase,
              squash: this.animPenguin.squash,
              lean: this.animPenguin.lean,
              jumpY: penguinStartle,
              stepBounceAmp: tMoving ? 4.5 * scale * tDepth : 0,
              stridePhase: this.animPenguin.stridePhase,
              alpha: wheelFade,
            },
            this.frames.penguin_act
          );
        },
      },
      {
        y: this.pigY,
        run: () => {
          drawSmoothSprite(
            c,
            this.frames[pigSet],
            pigFloat,
            toScreen(this.pigX),
            toScreenY(this.pigY - fall),
            pigSize,
            0.84,
            {
              scaleX: pFlip ? -1 : 1,
              breathPhase: this.animPig.breathPhase,
              squash: this.animPig.squash,
              lean: this.animPig.lean,
              jumpY: pigLift,
              stepBounceAmp: pMoving ? 4 * scale * pDepth : 0,
              stridePhase: this.animPig.stridePhase,
              alpha: wheelFade,
            },
            this.frames.pig_run
          );
        },
      },
      {
        y: this.y,
        run: () => {
          drawSmoothSprite(
            c,
            this.frames[rabbitSet],
            rFloat,
            toScreen(this.x),
            toScreenY(this.y - fall),
            rabbitSize,
            0.97,
            {
              // `rabbit_walk_left` already points left with forward '大仙' text! Only flip non-walk poses if facing left.
              scaleX: rFlip && rabbitSet !== 'rabbit_walk_left' ? -1 : 1,
              breathPhase: this.animRabbit.breathPhase,
              squash: this.animRabbit.squash,
              lean: this.animRabbit.lean,
              jumpY: wetBob,
              stepBounceAmp: rMoving ? 4.5 * scale * rDepth : 0,
              stridePhase: this.animRabbit.stridePhase,
              alpha: wheelFade,
            },
            this.frames.rabbit_act
          );
        },
      },
    ];
    drawList.sort((a, b) => a.y - b.y);
    drawList.forEach((d) => d.run());

    // Dust puffs behind sprinting penguin
    for (const puff of this.dustPuffs) {
      c.save();
      c.globalAlpha = Math.max(0, puff.life * 1.1);
      c.fillStyle = 'rgba(255, 240, 214, 0.72)';
      c.beginPath();
      c.arc(toScreen(puff.x), toScreenY(puff.y), puff.size * scale, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    // 9. Calibrated Prop Attachments (cleaned sunglasses, counter-picked hotdog, lapel talisman!)
    const drawProp = (img: HTMLImageElement, x: number, y: number, width: number, rotation = 0) => {
      if (!img.complete || !img.naturalWidth) return;
      const height = (width * img.naturalHeight) / img.naturalWidth;
      c.save();
      c.translate(x, y);
      c.rotate(rotation);
      c.drawImage(img, -width / 2, -height / 2, width, height);
      c.restore();
    };

    if (this.event === 'shop_intro' && this.eventAge >= 1.3 && this.eventAge < 8.4) {
      const rackPx = toScreen(1485);
      const rackPy = toScreenY(0.658) - 28 * scale;
      const sx = toScreen(this.tanX);
      const sy = toScreenY(this.tanY);
      const faceX = sx + penguinSize * 0.02;
      const faceY = sy - penguinSize * 0.72;
      let gx = faceX;
      let gy = faceY;
      let gRot = 0;
      if (this.eventAge < 2.5) {
        const p = Math.min(1, (this.eventAge - 1.3) / 1.2);
        const ep = p * p * (3 - 2 * p);
        gx = rackPx + (faceX - rackPx) * ep;
        gy = rackPy + (faceY - rackPy) * ep;
        gRot = -0.15 * (1 - ep);
      } else if (this.eventAge >= 7.0) {
        const p = Math.min(1, (this.eventAge - 7.0) / 1.4);
        const ep = p * p * (3 - 2 * p);
        gx = faceX + (rackPx - faceX) * ep;
        gy = faceY + (rackPy - faceY) * ep;
        gRot = 0.14 * ep;
      }
      drawProp(this.penguinGlasses, gx, gy, penguinSize * 0.44, gRot);
    }

    if (this.event === 'glasses') {
      const rackPx = toScreen(1485);
      const rackPy = toScreenY(0.658) - 28 * scale;
      const rx = toScreen(this.x);
      const ry = toScreenY(this.y);
      const rFaceX = rx + rabbitSize * 0.03;
      const rFaceY = ry - rabbitSize * 0.59;
      let gx = rFaceX;
      let gy = rFaceY;
      let gRot = 0;
      if (this.eventAge < 1.4) {
        const p = Math.min(1, this.eventAge / 1.4);
        const ep = p * p * (3 - 2 * p);
        gx = rackPx + (rFaceX - rackPx) * ep;
        gy = rackPy + (rFaceY - rackPy) * ep;
        gRot = 0.14 * (1 - ep);
      } else if (this.eventAge >= 7.4) {
        const p = Math.min(1, (this.eventAge - 7.4) / 1.1);
        const ep = p * p * (3 - 2 * p);
        gx = rFaceX + (rackPx - rFaceX) * ep;
        gy = rFaceY + (rackPy - rFaceY) * ep;
        gRot = -0.14 * ep;
      }
      drawProp(this.rabbitGlasses, gx, gy, rabbitSize * 0.34, gRot);

      if (this.eventAge < 7.2) {
        const px = toScreen(this.tanX);
        const py = toScreenY(this.tanY);
        drawProp(this.penguinGlasses, px - penguinSize * 0.02, py - penguinSize * 0.72, penguinSize * 0.44);
      }
    }

    // Hotdog smoothly lifted from actual stall counter (2295, 0.562) -> eaten -> placed back before running!
    const atHotdogCounter = Math.abs(this.tanY - 0.665) < 0.035 && Math.abs(this.tanX - 2295) < 42;
    const penguinHoldingHotdog =
      atHotdogCounter &&
      ((this.event === 'approach' && this.eventAge >= 3.2) ||
        this.event === 'call' ||
        this.event === 'shout' ||
        (this.event === 'returning' && this.eventAge < 0.7));
    if (penguinHoldingHotdog && this.hotdog.complete && this.hotdog.naturalWidth) {
      const sx = toScreen(this.tanX);
      const sy = toScreenY(this.tanY);
      const counterX = toScreen(2295);
      const counterY = toScreenY(0.562);
      const beakX = sx + penguinSize * 0.07;
      const beakY = sy - penguinSize * 0.65;
      let hx = beakX;
      let hy = beakY;
      if (this.event === 'approach' && this.eventAge < 3.9) {
        const p = Math.min(1, (this.eventAge - 3.2) / 0.7);
        hx = counterX + (beakX - counterX) * p;
        hy = counterY + (beakY - counterY) * p;
      } else if (this.event === 'returning' && this.eventAge < 0.7) {
        const p = Math.min(1, this.eventAge / 0.7);
        hx = beakX + (counterX - beakX) * p;
        hy = beakY + (counterY - beakY) * p;
      }
      drawProp(this.hotdog, hx, hy, penguinSize * 0.36, -0.22);
    }

    // Drawn talisman pulled cleanly from Daxian's lapel by sea breeze ribbons
    if (this.event === 'pig_cue' && this.eventAge >= 2.2) {
      const rx = toScreen(this.x);
      const ry = toScreenY(this.y);
      let tx = rx + rabbitSize * 0.08;
      let ty = ry - rabbitSize * 0.35;
      if (this.eventAge >= 3.0) {
        const flight = Math.min(1, (this.eventAge - 3.0) / 3.2);
        const fe = flight * flight * (3 - 2 * flight);
        tx += w * 0.45 * fe;
        ty -= h * 0.34 * this.zoom * Math.sin(fe * Math.PI * 0.55);

        // Wind ribbon sweeping talisman out
        c.save();
        c.strokeStyle = `rgba(255, 224, 152, ${Math.max(0, (1 - flight) * 0.65)})`;
        c.lineWidth = 3 * scale;
        c.beginPath();
        c.moveTo(rx - 40 * scale, ry - rabbitSize * 0.3);
        c.quadraticCurveTo(tx - 30 * scale, ty + 20 * scale, tx, ty);
        c.stroke();
        c.restore();
      }
      const tw = rabbitSize * 0.14;
      const th = rabbitSize * 0.21;
      c.save();
      c.translate(tx, ty);
      c.rotate(this.eventAge * 0.75);
      if (this.talisman.complete && this.talisman.naturalWidth) {
        c.drawImage(this.talisman, -tw / 2, -th / 2, tw, th);
      } else {
        c.fillStyle = '#f2ce70';
        c.fillRect(-tw / 2, -th / 2, tw, th);
      }
      c.restore();
    }

    // Recall shout golden soundwaves propagating leftward from Daxian to Penguin at stall!
    if ((this.event === 'returning' && this.eventAge < 1.3) || this.isHoldingRecall) {
      const rx = toScreen(this.x);
      const ry = toScreenY(this.y - 0.11);
      const tWave = this.isHoldingRecall ? (this.age * 1.4) % 1 : this.eventAge / 1.3;
      c.save();
      for (let i = 0; i < 3; i++) {
        const p = (tWave + i * 0.28) % 1;
        c.strokeStyle = `rgba(255, 220, 145, ${Math.max(0, (1 - p) * 0.85)})`;
        c.lineWidth = 2.4 * scale;
        c.beginPath();
        c.arc(rx, ry, (18 + p * 120) * scale, Math.PI * 0.72, Math.PI * 1.28);
        c.stroke();
      }
      c.restore();
    }

    // Glitch static scanline flash on hotspot disconnect
    if (glitching) {
      c.save();
      c.fillStyle = 'rgba(255, 65, 85, 0.18)';
      c.fillRect(0, h * (0.2 + Math.random() * 0.5), w, 12);
      c.fillStyle = 'rgba(110, 235, 255, 0.16)';
      c.fillRect(0, h * (0.35 + Math.random() * 0.4), w, 6);
      c.restore();
    }

    // Soft golden dissolve at end of walk_to_wheel before entering boarding
    if (this.event === 'walk_to_wheel' && this.eventAge > 2.35) {
      const fadeOut = Math.min(1, (this.eventAge - 2.35) / 0.5);
      c.save();
      c.fillStyle = `rgba(255, 212, 145, ${fadeOut * 0.62})`;
      c.fillRect(0, 0, w, h);
      c.restore();
    }
  }

  public destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    window.clearTimeout(this.holdTimer);
    window.removeEventListener('resize', this.resize);
    window.removeEventListener('keydown', this.onKeyDown);
    this.canvas.parentElement?.remove();
  }
}
