import { BroadcastChronicle, LaPostcardData, SunsetKind, V4StoryProgress } from '../types';
import { ASSETS } from './assets';

type RidePhase = 'boarding' | 'ascent' | 'summit' | 'departure';
interface RideCallbacks {
  onProgressChange: (patch: Partial<V4StoryProgress>) => void;
  onPostcardSaved: (photo: LaPostcardData) => void;
  onComplete: () => void;
}

/** A locally rendered ride: the saved photograph is made from this very canvas. */
export class V54Ferris {
  private host: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private ui: HTMLElement;
  private progress: V4StoryProgress;
  private chronicle: BroadcastChronicle;
  private cb: RideCallbacks;
  private phase: RidePhase;
  private phaseAge = 0;
  private ascentSecondLine = false;
  private age = 0;
  private last = 0;
  private raf = 0;
  private width = 390;
  private height = 844;
  private dpr = 1;
  private pan = 0;
  private pointerX: number | null = null;
  private photo: LaPostcardData | null = null;
  private photoOpen = false;
  private photoStored = true;
  private destroyed = false;
  private coast = new Image();
  private entry = new Image();
  private startView = new Image();
  private portraitView = new Image();
  private overlay = new Image();
  private sunset = new Image();
  private talisman = new Image();
  private frames: Record<string, HTMLImageElement[]> = {};

  constructor(host: HTMLElement, progress: V4StoryProgress, chronicle: BroadcastChronicle, cb: RideCallbacks) {
    this.host = host; this.progress = progress; this.chronicle = chronicle; this.cb = cb;
    this.phase = progress.laV54WheelReached ? 'summit' : 'boarding';
    this.photo = chronicle.laPostcard || null;
    host.innerHTML = `<div class="v54-ride"><canvas class="v54-ride-canvas" tabindex="0" aria-label="摩天轮座舱。到达最高点后可左右轻拖看风景。"></canvas><div class="v54-ride-ui"></div></div>`;
    this.canvas = host.querySelector('.v54-ride-canvas')!;
    const ctx = this.canvas.getContext('2d', { willReadFrequently: true }); if (!ctx) throw new Error('Ferris canvas unavailable');
    this.ctx = ctx; this.ui = host.querySelector('.v54-ride-ui')!;
    this.coast.src = './assets/v54/coast.webp';
    this.entry.src = './assets/v54/wheel_entry.webp';
    this.startView.src = './assets/v54/coast_aerial.webp';
    this.portraitView.src = './assets/v54/coast_aerial_portrait.webp';
    this.overlay.src = './assets/v54/wheel_overlay.webp';
    this.sunset.src = progress.laSunsetActual === 'peach' ? './assets/v54/sunset_red.webp' : ASSETS.world.laSunsets[progress.laSunsetActual || 'gold'];
    const last = chronicle.drawnTalismans[chronicle.drawnTalismans.length - 1]?.dataUrl;
    if (last) this.talisman.src = last;
    for (const name of ['rabbit_walk', 'penguin_walk', 'pig_run', 'rabbit_sit', 'rabbit_unfold', 'penguin_sit', 'penguin_point', 'pig_sit', 'pig_window', 'rabbit_stretch', 'penguin_stretch']) {
      this.frames[name] = Array.from({ length: 8 }, (_, i) => { const im = new Image(); im.src = `./assets/v54/${name}/${String(i + 1).padStart(2, '0')}.webp`; return im; });
    }
    this.bind(); this.resize(); this.renderUi();
    this.last = performance.now(); this.raf = requestAnimationFrame(this.loop);
  }

  private bind(): void {
    window.addEventListener('resize', this.resize);
    this.canvas.addEventListener('pointerdown', (e) => { if (this.phase !== 'summit') return; this.pointerX = e.clientX; this.canvas.setPointerCapture(e.pointerId); });
    this.canvas.addEventListener('pointermove', (e) => {
      if (this.pointerX === null || this.phase !== 'summit') return;
      this.pan = Math.max(-.15, Math.min(.15, this.pan + (e.clientX - this.pointerX) / Math.max(1, this.width) * .12));
      this.pointerX = e.clientX;
    });
    this.canvas.addEventListener('pointerup', () => { this.pointerX = null; });
    this.canvas.addEventListener('pointercancel', () => { this.pointerX = null; });
    this.canvas.addEventListener('keydown', (e) => {
      if (this.phase !== 'summit' || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
      e.preventDefault(); this.pan = Math.max(-.15, Math.min(.15, this.pan + (e.key === 'ArrowRight' ? .03 : -.03)));
    });
  }
  private resize = (): void => {
    const rect = this.canvas.getBoundingClientRect(); this.width = Math.max(1, Math.round(rect.width)); this.height = Math.max(1, Math.round(rect.height));
    this.dpr = Math.min(2, window.devicePixelRatio || 1); this.canvas.width = Math.round(this.width * this.dpr); this.canvas.height = Math.round(this.height * this.dpr);
  };
  private setPhase(phase: RidePhase): void { this.phase = phase; this.phaseAge = 0; this.renderUi(); }
  private loop = (now: number): void => {
    if (this.destroyed) return;
    const dt = document.hidden ? 0 : Math.min(.05, Math.max(0, (now - this.last) / 1000)); this.last = now; this.age += dt; this.phaseAge += dt;
    if (this.phase === 'boarding' && this.phaseAge >= 3) this.setPhase('ascent');
    else if (this.phase === 'ascent' && this.phaseAge >= 4.5 && this.phaseAge < 9 && !this.ascentSecondLine) {
      this.ascentSecondLine = true; this.renderUi();
    }
    else if (this.phase === 'ascent' && this.phaseAge >= 9) {
      this.progress.laV54WheelReached = true; this.cb.onProgressChange({ laV54WheelReached: true }); this.setPhase('summit');
    } else if (this.phase === 'departure' && this.phaseAge >= 3) {
      this.progress.laFerrisDone = true; this.progress.laV54DepartureReady = true;
      const unit = Math.min(this.width / 390, this.height / 650, 1.7);
      const center = this.width > this.height * 1.2 ? this.width * .30 : this.width * .52;
      const pose = { rabbitX: (center - 100 * unit) / this.width, penguinX: (center + 18 * unit) / this.width,
        pigX: (center + 100 * unit) / this.width, baselineY: .82, cameraOffset: this.pan, sunset: this.progress.laSunsetActual || 'gold' };
      this.progress.laV54PoseSnapshot = pose;
      this.cb.onProgressChange({ laFerrisDone: true, laV54DepartureReady: true, laV54PoseSnapshot: pose }); this.cb.onComplete(); return;
    }
    this.draw(); this.raf = requestAnimationFrame(this.loop);
  };
  private cover(img: HTMLImageElement, x: number, y: number, w: number, h: number, zoom = 1, pan = 0): void {
    if (!img.complete || !img.naturalWidth) return;
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight) * zoom;
    const dw = img.naturalWidth * scale, dh = img.naturalHeight * scale;
    this.ctx.drawImage(img, x + (w - dw) / 2 + pan * w, y + (h - dh) / 2, dw, dh);
  }
  private actor(name: string, fallback: string, frame: number, x: number, groundY: number, size: number, foot: number): void {
    let img = this.frames[name]?.[frame]; if (!img?.complete || !img.naturalWidth) img = this.frames[fallback]?.[0];
    if (img?.complete && img.naturalWidth) this.ctx.drawImage(img, x - size / 2, groundY - size * foot, size, size);
  }
  private draw(): void {
    const c = this.ctx, w = this.width, h = this.height; c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.clearRect(0, 0, w, h);
    c.fillStyle = '#a85f4c'; c.fillRect(0, 0, w, h);
    const unit = Math.min(w / 390, h / 650, 1.7);
    if (this.phase === 'boarding') {
      if (this.entry.complete && this.entry.naturalWidth) this.cover(this.entry, 0, 0, w, h, 1, w < h ? -.65 : 0);
      else if (this.coast.complete && this.coast.naturalWidth) {
        const s = Math.max(w / this.coast.naturalWidth, h / this.coast.naturalHeight);
        const dw = this.coast.naturalWidth * s, dh = this.coast.naturalHeight * s;
        c.drawImage(this.coast, w - dw, (h - dh) / 2, dw, dh);
      }
      const move = Math.min(1, this.phaseAge / 3) * w * .18, frame = Math.floor(this.age * 8) % 8;
      this.actor('rabbit_walk', 'rabbit_walk', frame, w * .23 + move, h * .84, 145 * unit, .97);
      this.actor('penguin_walk', 'penguin_walk', frame, w * .42 + move, h * .85, 108 * unit, .95);
      this.actor('pig_run', 'pig_run', frame, w * .57 + move, h * .86, 94 * unit, .84);
      return;
    }
    const t = this.phase === 'ascent' ? Math.min(1, this.phaseAge / 9) : 1;
    // The view outside recedes while the foreground cabin stays fixed to the rider.
    const view = w < h && this.portraitView.complete && this.portraitView.naturalWidth ? this.portraitView : this.startView;
    if (view.complete && view.naturalWidth) {
      const altitude = (1 - Math.cos(Math.PI * t)) / 2;
      const zoom = 1.65 - .65 * altitude;
      const s = Math.max(w / view.naturalWidth, h / view.naturalHeight) * zoom;
      const dw = view.naturalWidth * s, dh = view.naturalHeight * s;
      c.drawImage(view, (w - dw) / 2 + (this.pan + Math.sin(Math.PI * t) * .03) * w,
        (h - dh) * (1 - altitude * .5), dw, dh);
    }
    if (this.progress.laV54GuessRevealed && this.sunset.complete && this.sunset.naturalWidth) this.cover(this.sunset, 0, 0, w, h, 1.03, this.pan);
    this.cover(this.overlay, 0, 0, w, h);
    const guessed = this.progress.laSunsetGuess;
    const hit = guessed !== undefined && guessed === this.progress.laSunsetActual;
    const rabbitFrame = this.phase === 'departure' ? Math.min(7, Math.floor(this.phaseAge * 2.2)) : this.phase === 'ascent' ? Math.min(7, Math.floor(this.phaseAge * .9)) : guessed ? (hit ? 6 : 7) : 7;
    const penguinFrame = this.phase === 'departure' ? Math.min(7, Math.floor(this.phaseAge * 2.2)) : this.phase === 'ascent' ? Math.min(7, Math.floor(this.phaseAge * .9)) : guessed && !hit ? 5 : Math.floor(this.age / 2.1) % 3;
    const pigFrame = this.phase === 'ascent' ? Math.min(7, Math.floor(this.phaseAge * .9)) : 4 + Math.floor(this.age / 1.7) % 4;
    const baseline = h * .82;
    const groupCenter = w > h * 1.2 ? w * .30 : w * .52;
    const rabbitX = groupCenter - 100 * unit;
    this.actor(this.phase === 'departure' ? 'rabbit_stretch' : this.phase === 'ascent' || !guessed ? 'rabbit_unfold' : 'rabbit_sit', 'rabbit_walk', rabbitFrame, rabbitX, baseline, 155 * unit, .90);
    this.actor(this.phase === 'departure' ? 'penguin_stretch' : this.phase === 'ascent' ? 'penguin_point' : 'penguin_sit', 'penguin_walk', penguinFrame, groupCenter + 18 * unit, baseline, 118 * unit, .88);
    this.actor(this.phase === 'departure' ? 'pig_sit' : 'pig_window', 'pig_run', this.phase === 'departure' ? 0 : pigFrame, groupCenter + 100 * unit, this.phase === 'departure' ? baseline : h * .67, 94 * unit, .82);
    const unfold = this.phase === 'ascent' ? Math.max(0, Math.min(1, (this.phaseAge - 1.5) / 2.5)) : 1;
    const tx = rabbitX + (16 + 12 * unfold) * unit, ty = baseline - (67 - 37 * unfold) * unit, tw = 22 * unit, th = 35 * unit;
    c.save(); c.translate(tx, ty); c.rotate(.18);
    if (this.talisman.complete && this.talisman.naturalWidth) c.drawImage(this.talisman, -tw / 2, -th / 2, tw, th);
    else { c.fillStyle = '#f3d481'; c.fillRect(-tw / 2, -th / 2, tw, th); }
    if (this.progress.laTalismanOutcome === 'hotdog_sauce') { c.fillStyle = '#c93121'; c.beginPath(); c.ellipse(tw * .25, th * .27, 4 * unit, 3 * unit, .3, 0, Math.PI * 2); c.fill(); }
    if (this.progress.laTalismanOutcome === 'balloon_chaos') { for (let i = 0; i < 4; i++) { c.fillStyle = ['#ffce4a', '#e95e77', '#75caca', '#f2f2ed'][i]; c.fillRect(-tw * .35 + i * 4 * unit, th * .25, 2 * unit, 3 * unit); } }
    if (this.progress.laTalismanOutcome === 'caught_clean') { c.strokeStyle = '#c99f48'; c.lineWidth = unit; c.beginPath(); c.moveTo(tw * .12, -th * .5); c.lineTo(tw * .48, -th * .3); c.stroke(); }
    c.restore();
  }

  private renderUi(): void {
    if (this.phase === 'boarding' || this.phase === 'ascent') {
      const line = this.phase === 'boarding' ? '大仙：呼，追完符正好歇会儿。' : this.ascentSecondLine ? '大仙：刚那阵风刮得还挺值，视野真好。' : '谭企鹅：你看，刚卖热狗那个摊就剩这么一丁点了。';
      this.ui.innerHTML = `<div class="v54-ride-note">${line}</div>`; return;
    }
    if (this.phase === 'departure') { this.ui.innerHTML = '<div class="v54-ride-note">大仙：落日看够了，下一站去瑞士雪山。</div>'; return; }
    if (this.photoOpen && this.photo) {
      this.ui.innerHTML = `<div class="v54-photo-preview"><img src="${this.photo.dataUrl}" alt="刚刚拍下的洛杉矶合照"/><div>${this.photoStored ? '' : '<span class="v54-photo-warning">本机存储空间不足，建议先点「保存照片」下载到本地。</span>'}<button type="button" id="v54PhotoAgain">重拍</button><a href="${this.photo.dataUrl}" download="daxian-los-angeles.jpg">保存照片</a><button type="button" id="v54PhotoClose">继续赏景</button></div></div>`;
      this.ui.querySelector('#v54PhotoClose')?.addEventListener('click', () => { this.photoOpen = false; this.renderUi(); });
      this.ui.querySelector('#v54PhotoAgain')?.addEventListener('click', () => { this.photoOpen = false; this.capturePhoto(); });
      return;
    }
    const actions = `<div class="v54-ride-actions"><button type="button" id="v54Photo">${this.photo ? '再拍一张' : '拍张合照'}</button><button type="button" id="v54Depart">准备出发去瑞士</button></div>`;
    if (!this.progress.laV54GuessRevealed) {
      this.ui.innerHTML = `<div class="v54-ride-panel"><div>大仙：太阳再落一点，你猜今晚这晚霞最后会烧成什么颜色？</div><div class="v54-ride-actions"><button type="button" data-guess="gold">暖橘金</button><button type="button" data-guess="violet">粉紫霞</button><button type="button" data-guess="peach">火烧红</button></div><button type="button" class="v54-ride-text" id="v54NoGuess">不猜了，先看会儿晚霞</button>${actions}</div>`;
      this.ui.querySelectorAll<HTMLElement>('[data-guess]').forEach((button) => button.addEventListener('click', () => this.reveal(button.dataset.guess as SunsetKind)));
      this.ui.querySelector('#v54NoGuess')?.addEventListener('click', () => this.reveal());
    } else {
      const guess = this.progress.laSunsetGuess; const hit = guess !== undefined && guess === this.progress.laSunsetActual;
      const line = guess === undefined ? '想坐多久都可以。' : hit ? '大仙：这还用算？本仙看天吃饭的。<br>谭企鹅：行行行，算你蒙得准。' : '大仙：太平洋有时差，卦象延迟了。<br>谭企鹅：行，你说延迟就延迟。';
      this.ui.innerHTML = `<div class="v54-ride-panel"><div>${line}</div>${actions}</div>`;
    }
    this.ui.querySelector('#v54Photo')?.addEventListener('click', () => this.capturePhoto());
    this.ui.querySelector('#v54Depart')?.addEventListener('click', () => {
      if (!this.progress.laV54GuessRevealed) this.reveal();
      this.setPhase('departure');
    });
  }
  private reveal(guess?: SunsetKind): void {
    this.progress.laV54GuessRevealed = true; this.progress.laSunsetGuess = guess;
    this.cb.onProgressChange({ laV54GuessRevealed: true, laSunsetGuess: guess }); this.renderUi();
  }
  private capturePhoto(): void {
    if (!this.progress.laV54GuessRevealed) this.reveal();
    this.draw();
    // Preserve the entire rendered view in either orientation, including feet and talisman.
    const scale = Math.min(664 / this.canvas.width, 1000 / this.canvas.height);
    const photoW = Math.round(this.canvas.width * scale), photoH = Math.round(this.canvas.height * scale);
    const paper = document.createElement('canvas'); paper.width = photoW + 56; paper.height = photoH + 100;
    const c = paper.getContext('2d', { willReadFrequently: true }); if (!c) return;
    c.fillStyle = '#fffaf0'; c.fillRect(0, 0, paper.width, paper.height);
    c.drawImage(this.canvas, 0, 0, this.canvas.width, this.canvas.height, 28, 28, photoW, photoH);
    c.fillStyle = '#60483c'; c.font = '600 18px sans-serif'; c.fillText('LOS ANGELES · 2026', 30, photoH + 68);
    const actual = this.progress.laSunsetActual || 'gold', guessed = this.progress.laSunsetGuess;
    const dataUrl = paper.toDataURL('image/jpeg', .86);
    const photo: LaPostcardData = { dataUrl, sunsetActual: actual, sunsetGuessed: guessed,
      hit: guessed === undefined ? undefined : guessed === actual, caption: '洛杉矶 · 摩天轮', createdAt: Date.now(),
      talismanOutcome: this.progress.laTalismanOutcome, expression: guessed === undefined ? 'relaxed' : guessed === actual ? 'pleased' : 'excuse',
      pigPose: 4 + Math.floor(this.age / 1.7) % 4, cameraOffset: this.pan };
    this.photo = photo; this.chronicle.laPostcard = photo; this.cb.onPostcardSaved(photo);
    try {
      const saved = JSON.parse(localStorage.getItem('daxian_2026_live_save_v4') || 'null');
      this.photoStored = saved?.chronicle?.laPostcard?.createdAt === photo.createdAt;
    } catch { this.photoStored = false; }
    this.photoOpen = true; this.renderUi();
  }
  public destroy(): void { this.destroyed = true; cancelAnimationFrame(this.raf); window.removeEventListener('resize', this.resize); this.host.querySelector('.v54-ride')?.remove(); }
}
