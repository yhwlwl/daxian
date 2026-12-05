import { V4StoryProgress } from '../types';

type WorldEvent = 'landing' | 'walk' | 'shop_intro' | 'shop' | 'glasses' | 'approach' | 'call' | 'shout' | 'returning' | 'after_return' | 'pig_cue' | 'beach_chair' | 'beach_gull' | 'beach_castle' | 'fake_charm';
type Inspectable = 'beach_chair' | 'beach_gull' | 'beach_castle' | 'fake_charm';
interface CoastCallbacks {
  onProgressChange: (patch: Partial<V4StoryProgress>) => void;
  onStartChase: () => void;
  onReachWheel: () => void;
}
interface Footprint { x: number; y: number; kind: 'rabbit' | 'penguin' | 'pig'; age: number }

/** The coast is measured in logical coordinates; camera movement never moves the terrain. */
export class V54CoastWorld {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private hud: HTMLElement;
  private note: HTMLElement;
  private signal: HTMLElement;
  private bg = new Image();
  private hotdog = new Image();
  private talisman = new Image();
  private penguinGlasses = new Image();
  private rabbitGlasses = new Image();
  private glassesRack = new Image();
  private props: Record<Inspectable, HTMLImageElement> = { beach_chair: new Image(), beach_gull: new Image(), beach_castle: new Image(), fake_charm: new Image() };
  private propPositions: Record<Inspectable, number> = { beach_chair: 600, beach_gull: 270, beach_castle: 960, fake_charm: 1490 };
  private pendingInspect: Inspectable | null = null;
  private frames: Record<string, HTMLImageElement[]> = {};
  private progress: V4StoryProgress;
  private cb: CoastCallbacks;
  private x: number;
  private targetX: number;
  private y: number;
  private targetY: number;
  private tanX: number;
  private pigX: number;
  private speed = 0;
  private camera = 0;
  private worldPx = 0;
  private zoom = 1;
  private width = 390;
  private height = 620;
  private dpr = 1;
  private event: WorldEvent = 'walk';
  private eventAge = 0;
  private age = 0;
  private idleAge = 0;
  private stepAge = 0;
  private footprints: Footprint[] = [];
  private pointer: { id: number; x: number; y: number } | null = null;
  private holdTimer = 0;
  private raf = 0;
  private last = 0;
  private destroyed = false;
  private shopSeen: boolean;
  private recallDone: boolean;
  private pendingCheckpoint = false;
  private hotdogAnchorX = 0;
  private lastBeatSave = -1;
  private displayedText = '';

  constructor(host: HTMLElement, progress: V4StoryProgress, cb: CoastCallbacks, talismanUrl?: string) {
    this.progress = progress;
    this.cb = cb;
    this.shopSeen = Boolean(progress.laV54ShopSeen || progress.laTalismanOutcome);
    this.recallDone = Boolean(progress.laV54RecallComplete || progress.laTalismanOutcome);
    // Only the first arrival plays the landing; legacy and returning saves resume in place.
    this.event = !progress.laLanded && progress.laV54WorldX === undefined && !this.shopSeen && !this.recallDone ? 'landing' : 'walk';
    if (progress.laV54ShopBeat && !this.shopSeen) {
      this.event = progress.laV54ShopBeat === 'intro' ? 'shop_intro' : progress.laV54ShopBeat === 'try' ? 'glasses' : 'shop';
      this.eventAge = Math.max(0, progress.laV54ShopAge || 0);
    }
    const savedBeat = progress.laV54HotdogBeat;
    if (savedBeat && savedBeat !== 'chase' && !progress.laTalismanOutcome) {
      this.event = savedBeat;
      this.eventAge = Math.max(0, progress.laV54HotdogAge || 0);
    }
    this.x = Math.max(160, Math.min(4500, progress.laV54WorldX ?? (progress.laTalismanOutcome ? 3220 : 380)));
    this.y = Math.max(.72, Math.min(.86, progress.laV54WorldY ?? .80));
    this.targetX = this.x;
    this.targetY = this.y;
    this.hotdogAnchorX = progress.laV54HotdogAnchorX ?? this.x;
    this.tanX = progress.laV54PenguinX ?? Math.max(80, this.x - 155);
    this.pigX = progress.laV54PigX ?? Math.max(40, this.x - 270);
    host.innerHTML = `<div class="v54-coast"><canvas class="v54-coast-canvas" tabindex="0" aria-label="海滨。点地面移动，或使用方向键。"></canvas><div class="v54-coast-signal" aria-live="polite"></div><div class="v54-coast-chats" aria-live="polite"></div><div class="v54-coast-note" aria-live="polite"></div><div class="v54-coast-hud"></div></div>`;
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
    const frameSets = ['rabbit_walk', 'penguin_walk', 'pig_run', 'rabbit_act', 'penguin_act', 'rabbit_glasses_empty', 'penguin_glasses_empty', 'penguin_recall', 'penguin_food', 'rabbit_pickup', 'pig_food', 'rabbit_beach', 'penguin_sit', 'pig_sand'];
    if (this.event === 'landing') frameSets.push('rabbit_landing', 'penguin_landing', 'pig_landing');
    for (const name of frameSets) {
      this.frames[name] = Array.from({ length: 8 }, (_, i) => {
        const image = new Image();
        image.src = `./assets/v54/${name}/${String(i + 1).padStart(2, '0')}.webp`;
        return image;
      });
    }
    this.bind();
    this.resize();
    this.updateHud();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  private bind(): void {
    window.addEventListener('resize', this.resize);
    this.canvas.addEventListener('pointerdown', (e) => {
      // The try-on is optional: leaving the stall should be as natural as walking.
      if (this.event === 'shop') this.finishShop();
      if (this.event === 'beach_chair' || this.event === 'beach_gull' || this.event === 'beach_castle' || this.event === 'fake_charm') this.setEvent('walk');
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
        const px = this.propPositions[name] / 4800 * this.worldPx * this.zoom - this.camera;
        const py = this.height * (name === 'fake_charm' ? .79 : .80);
        return Math.abs(sx - px) < 45 && Math.abs(sy - py + 30) < 55;
      });
      this.pendingInspect = clicked || null;
      if (clicked) {
        this.targetX = this.propPositions[clicked] + (clicked === 'beach_gull' || clicked === 'beach_castle' || clicked === 'fake_charm' ? 100 : 0); this.targetY = .80;
        this.idleAge = 0; this.pointer = null; this.updateHud(); return;
      }
      this.targetX = Math.max(80, Math.min(4650, ((sx + this.camera) / (this.worldPx * this.zoom)) * 4800));
      if (this.x < 1100 && sy > this.height * .59) {
        this.targetY = Math.max(.72, Math.min(.86, sy / this.height));
      }
      this.idleAge = 0;
      this.pointer = null;
      this.updateHud();
    });
    this.canvas.addEventListener('pointercancel', () => { this.pointer = null; });
    this.canvas.addEventListener('keydown', (e) => {
      if (this.event === 'shop' && e.key.startsWith('Arrow')) this.finishShop();
      if (this.event !== 'walk') return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        this.targetX = Math.max(80, Math.min(4650, this.x + (e.key === 'ArrowRight' ? 450 : -450)));
        this.idleAge = 0;
      } else if (this.x < 1100 && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault();
        this.targetY = Math.max(.72, Math.min(.86, this.y + (e.key === 'ArrowUp' ? -.035 : .035)));
        this.idleAge = 0;
      }
    });
  }

  private resize = (): void => {
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(1, Math.round(rect.width));
    this.height = Math.max(1, Math.round(rect.height));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.worldPx = Math.max(this.width, this.height * 3);
    this.camera = Math.max(0, Math.min(this.worldPx - this.width, this.x / 4800 * this.worldPx - this.width * .52));
  };

  private checkpoint(patch: Partial<V4StoryProgress> = {}): void {
    this.cb.onProgressChange({ laV54WorldX: this.x, laV54WorldY: this.y, ...patch });
    this.pendingCheckpoint = false;
  }

  private setEvent(event: WorldEvent): void {
    this.event = event;
    this.eventAge = 0;
    this.lastBeatSave = -1;
    this.speed = 0;
    this.targetX = this.x;
    if (event === 'approach' || event === 'call' || event === 'shout' || event === 'returning' || event === 'after_return' || event === 'pig_cue') {
      this.checkpoint({ laV54HotdogBeat: event, laV54HotdogAge: 0, laV54HotdogAnchorX: this.hotdogAnchorX, laV54PenguinX: this.tanX, laV54PigX: this.pigX });
    }
    if (event === 'shop_intro' || event === 'shop' || event === 'glasses') {
      const beat = event === 'shop_intro' ? 'intro' : event === 'shop' ? 'offer' : 'try';
      this.checkpoint({ laV54ShopBeat: beat, laV54ShopAge: 0, laV54PenguinX: this.tanX, laV54PigX: this.pigX });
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
    this.setEvent('returning');
  }

  private updateHud(): void {
    const offline = this.event === 'call' || this.event === 'shout' || this.event === 'returning';
    this.signal.textContent = offline ? '● 户外直播 · 信号中断' : '● 户外直播 · 信号满格';
    this.signal.classList.toggle('offline', offline);
    this.hud.innerHTML = '';
    if (this.event === 'shop') {
      this.hud.innerHTML = '<button type="button" class="v54-world-button" id="v54TryGlasses">我也试一副</button>';
      this.hud.querySelector('#v54TryGlasses')?.addEventListener('click', () => this.setEvent('glasses'));
    } else if (this.event === 'call') {
      this.hud.innerHTML = '<button type="button" class="v54-world-button" id="v54CallTan">喂，导游！</button>';
      this.hud.querySelector('#v54CallTan')?.addEventListener('click', () => this.setEvent('shout'));
    } else if (this.event === 'shout') {
      this.hud.innerHTML = '<button type="button" class="v54-world-button" id="v54RecallHold">按住大喊：谭企鹅吃饱了撑的！</button><button type="button" class="v54-world-alt" id="v54RecallTap">点一下直接喊</button>';
      const hold = this.hud.querySelector('#v54RecallHold') as HTMLButtonElement;
      hold.addEventListener('pointerdown', () => { this.holdTimer = window.setTimeout(() => this.recall(), 900); });
      const cancel = () => window.clearTimeout(this.holdTimer);
      hold.addEventListener('pointerup', cancel);
      hold.addEventListener('pointercancel', cancel);
      hold.addEventListener('pointerleave', cancel);
      hold.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.recall(); } });
      this.hud.querySelector('#v54RecallTap')?.addEventListener('click', () => this.recall());
    }
    this.updateSceneText();
  }

  private updateSceneText(): void {
    const t = this.eventAge;
    let line = '';
    if (this.event === 'landing') line = t < 3.1
      ? '大仙：诶，真传到海边了？而且在国外手机信号居然满格。'
      : '谭企鹅：废话，本企鹅自带移动热点。跟紧点啊，小红猪别啃沙子！';
    else if (this.event === 'walk' && this.idleAge >= 4) line = this.progress.laTalismanOutcome
      ? '摩天轮就在前面，走过去坐一圈吧。' : '点沙滩四处走走，或者向右走上木栈道。';
    else if (this.event === 'beach_chair') line = '大仙：难得不用算卦，吹会儿海风挺舒服。';
    else if (this.event === 'beach_gull') line = '大仙：别跟它对视，它好像在盘算你手里有没有吃的。';
    else if (this.event === 'beach_castle') line = '大仙：此堡坐北朝南，可惜涨潮大凶。';
    else if (this.event === 'fake_charm') line = '大仙：这画得也不行啊，朱砂都没匀，一看就没开过光。';
    else if (this.event === 'shop_intro') line = t < 2.5 ? '' : t < 5.6
      ? '谭企鹅：怎么样，是不是有点加州巨星那味儿了？'
      : t < 8.6 ? '大仙：不认识，先走了。' : '';
    else if (this.event === 'glasses') line = t < 3.3
      ? '大仙：咳，主要是测试一下加州的遮光效果。'
      : t < 6.4 ? '谭企鹅：行吧，咱俩半斤八两。' : '大仙：走了走了，别耽误逛街。';
    else if (this.event === 'call') line = '大仙：……我热点呢？';
    else if (this.event === 'shout') line = '大仙：哦对，这家伙一见吃的就失聪，得喊那句才管用。';
    else if (this.event === 'after_return') line = '谭企鹅：咳，我只是去帮你侦察一下晚饭。';
    else if (this.event === 'pig_cue') line = t < 3.2
      ? '大仙：祖宗，走了！这烤肠比你脸都长——'
      : t < 5.4 ? '大仙：诶我符！！' : '谭企鹅：别慌！猪也追上去了！快顺着风捞回来！';
    if (line !== this.displayedText) { this.displayedText = line; this.note.textContent = line; }

    const chats = this.canvas.parentElement?.querySelector('.v54-coast-chats') as HTMLElement | null;
    let chat = '';
    if (this.event === 'landing' && t >= 1.1) chat = t < 3.5
      ? '两点还不睡：这海风画质怎么突然高清了'
      : '爱吃香菜的雪人：旁边那只小红猪也要跟着逛街吗';
    else if (this.event === 'call') chat = t < 1.8
      ? '两点还不睡：卡了？大仙你怎么不动了？' : '爱吃香菜的雪人：信号断了？';
    else if (this.event === 'after_return') chat = '两点还不睡：笑死，原来热点长脚跑了';
    if (chats && chats.textContent !== chat) chats.textContent = chat;
    const ordinary = this.hud.querySelector('#v54CallTan') as HTMLButtonElement | null;
    if (ordinary) ordinary.disabled = t < 2.6;
    this.hud.querySelectorAll<HTMLButtonElement>('#v54RecallHold, #v54RecallTap').forEach((button) => { button.disabled = t < 2.6; });
  }

  private loop = (now: number): void => {
    if (this.destroyed) return;
    const elapsedDt = document.hidden ? 0 : Math.min(.25, Math.max(0, (now - this.last) / 1000));
    const dt = Math.min(.05, elapsedDt);
    this.last = now;
    this.age += elapsedDt;
    const waitingForLandingFrames = this.event === 'landing' && this.age < 8 &&
      ['rabbit_landing', 'penguin_landing', 'pig_landing'].some((name) => this.frames[name].some((image) => !image.complete));
    if (!waitingForLandingFrames) this.eventAge += elapsedDt;
    if (this.event === 'landing' && this.eventAge >= 6.4) {
      this.progress.laLanded = true;
      this.checkpoint({ laLanded: true });
      this.setEvent('walk');
    }
    if (this.event === 'walk') {
      const dx = this.targetX - this.x;
      if (this.pendingInspect && Math.abs(dx) < 14) {
        const inspect = this.pendingInspect; this.pendingInspect = null; this.setEvent(inspect);
      }
      const moving = Math.abs(dx) > 2;
      const wanted = moving ? Math.sign(dx) * Math.min(430, Math.max(70, Math.abs(dx) * 3)) : 0;
      this.speed += (wanted - this.speed) * Math.min(1, dt * 7);
      if (moving) {
        const move = Math.sign(dx) * Math.min(Math.abs(dx), Math.abs(this.speed * dt));
        this.x += move;
        this.y += (this.targetY - this.y) * Math.min(1, dt * 4);
        this.idleAge = 0;
        this.pendingCheckpoint = true;
        this.stepAge += dt;
        if (this.x < 1100 && this.stepAge > .28) {
          this.stepAge = 0;
          this.footprints.push({ x: this.x, y: this.y, kind: 'rabbit', age: 0 }, { x: this.tanX, y: this.y + .018, kind: 'penguin', age: 0 }, { x: this.pigX, y: this.y + .03, kind: 'pig', age: 0 });
          if (this.footprints.length > 42) this.footprints.splice(0, 3);
        }
      } else {
        this.idleAge += dt;
        if (this.pendingCheckpoint) this.checkpoint();
      }
      if (this.event !== 'walk') { /* optional inspection has taken control */ }
      else if (!this.shopSeen && this.x >= 1300) this.setEvent('shop_intro');
      else if (!this.recallDone && this.x >= 2370) {
        this.hotdogAnchorX = this.x;
        this.setEvent('approach');
      } else if (this.progress.laTalismanOutcome && this.x >= 4210) {
        this.checkpoint(); this.cb.onReachWheel(); return;
      }
    } else if (this.event === 'beach_chair' || this.event === 'beach_gull' || this.event === 'beach_castle' || this.event === 'fake_charm') {
      if (this.eventAge >= 8) this.setEvent('walk');
    } else if (this.event === 'shop_intro') {
      if (this.eventAge >= 7.5 && this.eventAge < 10.3) {
        this.x += 42 * dt;
        this.targetX = this.x;
      }
      if (this.eventAge >= 10.6) this.setEvent('shop');
    } else if (this.event === 'glasses' && this.eventAge >= 9) {
      this.finishShop();
    } else if (this.event === 'approach') {
      if (this.eventAge > 1.4 && this.eventAge < 4.6) {
        this.x += Math.min(112 * dt, Math.max(0, this.hotdogAnchorX + 300 - this.x));
        this.targetX = this.x;
      }
      if (this.eventAge >= 6.2) this.setEvent('call');
    } else if (this.event === 'returning' && this.eventAge >= 3.5 && Math.abs(this.tanX - (this.x - 155)) < 35) {
      this.recallDone = true;
      this.progress.laV54RecallComplete = true;
      this.checkpoint({ laV54RecallComplete: true });
      this.setEvent('after_return');
    } else if (this.event === 'after_return' && this.eventAge >= 3.8) {
      this.setEvent('pig_cue');
    } else if (this.event === 'pig_cue' && this.eventAge >= 8.8) {
      this.checkpoint({ laV54RecallComplete: true, laV54HotdogBeat: 'chase', laV54HotdogAge: 0 });
      this.cb.onStartChase(); return;
    }
    const follow = Math.min(1, dt * (this.event === 'returning' ? 4.5 : 3.5));
    const atStall = this.event === 'approach' || this.event === 'call' || this.event === 'shout' || (this.event === 'returning' && this.eventAge < 1.4);
    const tanTarget = this.event === 'beach_gull' ? this.x + 150 : atStall ? this.hotdogAnchorX + (this.event === 'approach' && this.eventAge < 1.4 ? -155 : 30)
      : (this.event === 'shop_intro' && this.eventAge < 8.6) || this.event === 'glasses' ? this.x + 155 : this.x - 155;
    this.tanX += (tanTarget - this.tanX) * follow;
    const pigTarget = this.event === 'beach_gull' ? this.x + 65 : this.event === 'pig_cue' ? this.x + 65
      : this.event === 'approach' || this.event === 'call' || this.event === 'shout' || this.event === 'returning' || this.event === 'after_return' ? this.x - 90
      : this.event === 'shop_intro' || this.event === 'shop' || this.event === 'glasses' ? this.x - 160 : this.tanX - 120;
    this.pigX += (pigTarget - this.pigX) * follow;
    for (const mark of this.footprints) mark.age += dt;
    this.footprints = this.footprints.filter((mark) => mark.age < (mark.y < .76 ? 3.2 : 8));
    const zoomTarget = this.event === 'shop_intro' || this.event === 'shop' || this.event === 'glasses' ? 1.4 : 1;
    this.zoom += (zoomTarget - this.zoom) * Math.min(1, dt * 3);
    const screenWorld = this.worldPx * this.zoom;
    const cameraTarget = Math.max(0, Math.min(screenWorld - this.width, this.x / 4800 * screenWorld - this.width * .52));
    this.camera += (cameraTarget - this.camera) * Math.min(1, dt * 3.5);
    if (this.event === 'approach' || this.event === 'returning' || this.event === 'after_return' || this.event === 'pig_cue') {
      const second = Math.floor(this.eventAge);
      if (second !== this.lastBeatSave) {
        this.lastBeatSave = second;
        this.checkpoint({ laV54HotdogBeat: this.event, laV54HotdogAge: this.eventAge,
          laV54HotdogAnchorX: this.hotdogAnchorX, laV54PenguinX: this.tanX, laV54PigX: this.pigX });
      }
    }
    if (this.event === 'shop_intro' || this.event === 'glasses') {
      const second = Math.floor(this.eventAge);
      if (second !== this.lastBeatSave) {
        this.lastBeatSave = second;
        this.checkpoint({ laV54ShopBeat: this.event === 'shop_intro' ? 'intro' : 'try', laV54ShopAge: this.eventAge,
          laV54PenguinX: this.tanX, laV54PigX: this.pigX });
      }
    }
    this.updateSceneText();
    this.draw();
    this.raf = requestAnimationFrame(this.loop);
  };

  private draw(): void {
    const c = this.ctx, w = this.width, h = this.height;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    if (this.bg.complete && this.bg.naturalWidth) c.drawImage(this.bg, -this.camera, -h * (this.zoom - 1) * .8, this.worldPx * this.zoom, h * this.zoom);
    else { c.fillStyle = '#c48967'; c.fillRect(0, 0, w, h); }
    const toScreen = (x: number) => x / 4800 * this.worldPx * this.zoom - this.camera;
    const scale = Math.min(w / 390, h / 620, 1.5) * this.zoom;
    for (const name of Object.keys(this.props) as Inspectable[]) {
      if (name === 'fake_charm' && !this.shopSeen) continue;
      const img = this.props[name]; if (!img.complete || !img.naturalWidth) continue;
      const sx = toScreen(this.propPositions[name]);
      const size = (name === 'beach_chair' ? 105 : name === 'beach_gull' ? 47 : name === 'beach_castle' ? 70 : 53) * scale;
      const ih = size * img.naturalHeight / img.naturalWidth, sy = h * .80;
      if (sx > -size && sx < w + size) c.drawImage(img, sx - size / 2, sy - ih * .92, size, ih);
    }
    for (const mark of this.footprints) {
      const sx = toScreen(mark.x), sy = h * mark.y + 4;
      c.save(); c.globalAlpha = Math.max(0, .35 * (1 - mark.age / (mark.y < .76 ? 3.2 : 8))); c.fillStyle = '#805341';
      c.beginPath();
      if (mark.kind === 'rabbit') { c.ellipse(sx - 2, sy, 2, 5, -.3, 0, Math.PI * 2); c.ellipse(sx + 3, sy, 2, 5, -.3, 0, Math.PI * 2); }
      else if (mark.kind === 'pig') { c.ellipse(sx - 2, sy, 2, 3, -.2, 0, Math.PI * 2); c.ellipse(sx + 2, sy, 2, 3, .2, 0, Math.PI * 2); }
      else { c.moveTo(sx - 5, sy - 3); c.lineTo(sx, sy + 4); c.lineTo(sx + 5, sy - 3); c.lineTo(sx, sy - 1); c.closePath(); }
      c.fill(); c.restore();
    }
    if (this.event === 'landing' && this.eventAge < 1.8) {
      const open = Math.min(1, this.eventAge / .35) * (1 - Math.max(0, Math.min(1, (this.eventAge - 1.1) / .7)));
      const px = toScreen(this.x), py = h * .66, rx = 80 * scale * open, ry = 130 * scale * open;
      c.save(); c.translate(px, py); c.scale(Math.max(.001, rx), Math.max(.001, ry));
      const glow = c.createRadialGradient(0, 0, .12, 0, 0, 1); glow.addColorStop(0, 'rgba(255,251,218,.55)'); glow.addColorStop(.7, 'rgba(255,201,100,.45)'); glow.addColorStop(1, 'rgba(255,226,162,0)');
      c.fillStyle = glow; c.beginPath(); c.arc(0, 0, 1, 0, Math.PI * 2); c.fill(); c.strokeStyle = 'rgba(255,237,185,.9)'; c.lineWidth = .025; c.stroke(); c.restore();
    }
    const moving = this.event === 'walk' && Math.abs(this.targetX - this.x) > 2;
    const walkFrame = Math.floor(this.age * 8) % 8;
    let rabbitSet = moving ? 'rabbit_walk' : 'rabbit_act';
    let penguinSet = moving ? 'penguin_walk' : 'penguin_act';
    let rFrame = moving ? walkFrame : 0, tFrame = moving ? walkFrame : 0;
    let pigSet = 'pig_run', pigFrame = moving ? walkFrame : 0;
    if (this.event === 'walk' && !moving && this.x < 1100 && this.idleAge > 3) {
      rFrame = Math.floor(this.age / 1.7) % 3; tFrame = Math.floor(this.age / 2.1) % 3;
      pigSet = 'pig_sand'; pigFrame = Math.floor(this.age * 1.7) % 8;
    }
    if (this.event === 'beach_chair') {
      rabbitSet = 'rabbit_beach'; rFrame = Math.min(7, Math.floor(this.eventAge * 1.4));
      penguinSet = 'penguin_sit'; tFrame = Math.floor(this.age * 1.1) % 8;
      pigSet = 'pig_sand'; pigFrame = Math.floor(this.age * 1.7) % 8;
    }
    if (this.event === 'landing') {
      const landingFrame = Math.min(7, Math.floor(this.eventAge * 1.75));
      rabbitSet = 'rabbit_landing'; penguinSet = 'penguin_landing'; pigSet = 'pig_landing';
      rFrame = landingFrame; tFrame = landingFrame; pigFrame = landingFrame;
    }
    if (this.event === 'shop_intro') {
      if (this.eventAge < 1.4 || this.eventAge >= 8.8) { penguinSet = 'penguin_walk'; tFrame = walkFrame; }
      else {
        penguinSet = 'penguin_glasses_empty';
        tFrame = this.eventAge < 2.2 ? 1 : this.eventAge < 3.2 ? 2 : this.eventAge < 6 ? 3 : this.eventAge < 7.5 ? 4 : this.eventAge < 8.2 ? 5 : 6;
      }
      rabbitSet = this.eventAge >= 7.5 ? 'rabbit_walk' : 'rabbit_glasses_empty';
      rFrame = this.eventAge >= 7.5 ? walkFrame : this.eventAge < 5.6 ? 0 : 1;
    }
    if (this.event === 'glasses') {
      rabbitSet = 'rabbit_glasses_empty'; penguinSet = 'penguin_glasses_empty';
      rFrame = this.eventAge < 1 ? 2 : this.eventAge < 2 ? 3 : this.eventAge < 4.5 ? 4 : this.eventAge < 6.4 ? 5 : this.eventAge < 7.3 ? 6 : 7;
      tFrame = this.eventAge < 1.3 ? 1 : this.eventAge < 2.5 ? 2 : this.eventAge < 4.5 ? 3 : 7;
      if (this.eventAge >= 7.3) { penguinSet = 'penguin_act'; tFrame = 3; }
    }
    if (this.event === 'approach') {
      if (this.eventAge < 1.4) { penguinSet = 'penguin_food'; tFrame = Math.min(2, Math.floor(this.eventAge * 2)); }
      else if (this.eventAge < 3.0) { penguinSet = 'penguin_walk'; tFrame = walkFrame; }
      else { penguinSet = 'penguin_food'; tFrame = Math.min(5, 3 + Math.floor((this.eventAge - 3) / .9)); }
      rFrame = this.eventAge > 1.4 && this.eventAge < 4.6 ? walkFrame : 0;
      if (this.eventAge > 1.4 && this.eventAge < 4.6) rabbitSet = 'rabbit_walk';
    }
    if (this.event === 'call' || this.event === 'shout') {
      penguinSet = 'penguin_food'; tFrame = Math.floor(this.eventAge / 1.7) % 2 ? 4 : 5; rFrame = 4;
    }
    if (this.event === 'returning') {
      if (this.eventAge < 1.4) { penguinSet = 'penguin_food'; tFrame = this.eventAge < .7 ? 6 : 7; }
      else { penguinSet = 'penguin_walk'; tFrame = walkFrame; }
      rFrame = 4;
    }
    if (this.event === 'after_return') { penguinSet = 'penguin_act'; tFrame = 5; rFrame = 4; }
    if (this.event === 'pig_cue') {
      rabbitSet = 'rabbit_pickup'; rFrame = Math.min(7, Math.floor(this.eventAge * 1.55));
      pigSet = 'pig_food'; pigFrame = this.eventAge < 3.6 ? Math.min(5, 3 + Math.floor(this.eventAge / 1.3)) : this.eventAge < 5.4 ? 6 : 7;
      penguinSet = this.eventAge > 5.4 ? 'penguin_walk' : 'penguin_act'; tFrame = this.eventAge > 5.4 ? walkFrame : 0;
    }
    if ((this.event === 'shop_intro' || this.event === 'shop' || this.event === 'glasses') && this.glassesRack.complete && this.glassesRack.naturalWidth) {
      const rw = 94 * scale, rh = rw * this.glassesRack.naturalHeight / this.glassesRack.naturalWidth;
      const rackX = toScreen(1530);
      c.drawImage(this.glassesRack, rackX - rw / 2, h * (this.y + .018) - rh * .93, rw, rh);
    }
    const actor = (name: string, fallback: string, frame: number, x: number, y: number, size: number, foot: number, flip = false) => {
      let image = this.frames[name]?.[frame];
      if (!image || !image.complete || !image.naturalWidth) image = this.frames[fallback]?.[0];
      if (!image?.complete || !image.naturalWidth) return;
      const sx = toScreen(x), sy = h * y;
      if (sx < -size || sx > w + size) return;
      c.save(); c.fillStyle = 'rgba(57,34,26,.24)'; c.beginPath(); c.ellipse(sx, sy + 2, size * .22, size * .04, 0, 0, Math.PI * 2); c.fill();
      if (flip) { c.translate(sx, 0); c.scale(-1, 1); c.drawImage(image, -size * .5, sy - size * foot, size, size); }
      else c.drawImage(image, sx - size * .5, sy - size * foot, size, size);
      c.restore();
    };
    const fall = this.event === 'landing' ? Math.max(0, 1 - this.eventAge / .7) * .12 : 0;
    const rabbitSize = 160 * scale, penguinSize = 118 * scale;
    actor(rabbitSet, 'rabbit_act', rFrame, this.x, this.y - fall, rabbitSize, .97);
    actor(penguinSet, 'penguin_act', tFrame, this.tanX, this.y + .018 - fall, penguinSize, .95);
    const pigLift = this.event === 'pig_cue' && this.eventAge > 2.4 && this.eventAge < 4.6
      ? Math.sin((this.eventAge - 2.4) / 2.2 * Math.PI) * .045 : 0;
    actor(pigSet, 'pig_run', pigFrame, this.pigX, this.y + .03 - fall - pigLift, 100 * scale, .84);

    // Sunglasses are separate transparent objects. Their position follows the
    // wing during pick-up/return and the face while worn; the character art has none baked in.
    const drawProp = (img: HTMLImageElement, x: number, y: number, width: number, rotation = 0) => {
      if (!img.complete || !img.naturalWidth) return;
      const height = width * img.naturalHeight / img.naturalWidth;
      c.save(); c.translate(x, y); c.rotate(rotation); c.drawImage(img, -width / 2, -height / 2, width, height); c.restore();
    };
    if (this.event === 'shop_intro' && this.eventAge >= 1.4 && this.eventAge < 8.8) {
      const sx = toScreen(this.tanX), sy = h * (this.y + .018);
      const wear = this.eventAge < 2.1 ? 0 : this.eventAge < 3.2 ? (this.eventAge - 2.1) / 1.1
        : this.eventAge < 7.4 ? 1 : Math.max(0, 1 - (this.eventAge - 7.4) / 1.4);
      drawProp(this.penguinGlasses, sx + penguinSize * (.29 * (1 - wear) + .02 * wear),
        sy - penguinSize * (.58 * (1 - wear) + .73 * wear), penguinSize * .50, -.06 * (1 - wear));
    }
    if (this.event === 'glasses') {
      const sx = toScreen(this.x), sy = h * this.y;
      const wear = this.eventAge < 1.7 ? Math.max(0, (this.eventAge - .4) / 1.3)
        : this.eventAge < 7.6 ? 1 : Math.max(0, 1 - (this.eventAge - 7.6) / 1.4);
      drawProp(this.rabbitGlasses, sx + rabbitSize * (.26 * (1 - wear) + .04 * wear),
        sy - rabbitSize * (.45 * (1 - wear) + .59 * wear), rabbitSize * .39, .1 * (1 - wear));
      if (this.eventAge < 7.4) {
        const px = toScreen(this.tanX), py = h * (this.y + .018);
        const pw = Math.min(1, this.eventAge / 2);
        drawProp(this.penguinGlasses, px + penguinSize * (.29 * (1 - pw) + .02 * pw),
          py - penguinSize * (.58 * (1 - pw) + .73 * pw), penguinSize * .50);
      }
    }

    // A separate prop follows the visible wing, then returns to the stand before the penguin runs back.
    const hasFood = (this.event === 'approach' && this.eventAge >= 3.05) || this.event === 'call' || this.event === 'shout' || (this.event === 'returning' && this.eventAge < 1.4);
    if (hasFood && this.hotdog.complete && this.hotdog.naturalWidth) {
      const sx = toScreen(this.tanX), sy = h * (this.y + .018);
      const armExtended = (this.event === 'approach' && this.eventAge < 3.9) || (this.event === 'returning' && this.eventAge >= .7);
      const nearMouth = !armExtended && (tFrame === 5);
      const returningToStand = this.event === 'returning' && this.eventAge >= .7 ? Math.min(1, (this.eventAge - .7) / .7) : 0;
      const x = sx + penguinSize * (armExtended ? .30 : .09) + returningToStand * penguinSize * .25;
      const y = sy - penguinSize * (nearMouth ? .69 : armExtended ? .62 : .48) + returningToStand * penguinSize * .18;
      const pw = penguinSize * .38, ph = pw * this.hotdog.naturalHeight / this.hotdog.naturalWidth;
      c.save(); c.translate(x, y); c.rotate(-.25); c.drawImage(this.hotdog, -pw / 2, -ph / 2, pw, ph); c.restore();
    }

    // Keep the player's real drawing on the rabbit, then let it travel with the wind.
    if (this.event === 'pig_cue' && this.eventAge >= 2.3) {
      const rx = toScreen(this.x), ry = h * this.y;
      let tx = rx + rabbitSize * .10, ty = ry - rabbitSize * .34;
      if (this.eventAge >= 3.2) {
        const flight = Math.min(1, (this.eventAge - 3.2) / 3.5);
        tx += w * .43 * flight; ty -= h * .35 * Math.sin(flight * Math.PI / 2);
      }
      const tw = rabbitSize * .12, th = rabbitSize * .19;
      c.save(); c.translate(tx, ty); c.rotate(this.eventAge * .65);
      if (this.talisman.complete && this.talisman.naturalWidth) c.drawImage(this.talisman, -tw / 2, -th / 2, tw, th);
      else { c.fillStyle = '#f2ce70'; c.fillRect(-tw / 2, -th / 2, tw, th); }
      c.restore();
    }
    if (this.event === 'returning' && this.eventAge < 1.2) {
      const sx = toScreen(this.x), sy = h * (this.y - .1);
      c.save(); c.strokeStyle = `rgba(255, 220, 150, ${Math.max(0, 1 - this.eventAge / 1.2)})`; c.lineWidth = 2;
      for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(sx, sy, 12 + i * 15 + this.eventAge * 35, -.5, .5); c.stroke(); } c.restore();
    }
  }

  public destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    window.clearTimeout(this.holdTimer);
    window.removeEventListener('resize', this.resize);
    this.canvas.parentElement?.remove();
  }
}
