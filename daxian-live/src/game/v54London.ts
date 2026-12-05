import { V4StoryProgress } from '../types';

type LondonBeat = 'arrival' | 'portal';
interface LondonCallbacks {
  onProgressChange: (patch: Partial<V4StoryProgress>) => void;
  onComplete: () => void;
}

/** Match cut, timed character acting, then a dialogue-free pig hold. */
export class V54London {
  private host: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private ui: HTMLElement;
  private progress: V4StoryProgress;
  private cb: LondonCallbacks;
  private beat: LondonBeat;
  private beatAge: number;
  private last = 0;
  private raf = 0;
  private destroyed = false;
  private lastUi = '';
  private savedSecond = -1;
  private images: Record<string, HTMLImageElement> = {};
  private frames: Record<string, HTMLImageElement[]> = {};
  private w = 390;
  private h = 844;
  private dpr = 1;

  constructor(host: HTMLElement, progress: V4StoryProgress, cb: LondonCallbacks) {
    this.host = host; this.progress = progress; this.cb = cb;
    this.beat = progress.laV54LondonBeat || 'arrival';
    this.beatAge = progress.laV54LondonAge ?? (progress.laLondonCameoDone ? 14 : 0);
    host.innerHTML = `<div class="v54-london"><canvas class="v54-london-canvas" aria-label="伦敦雨街"></canvas><div class="v54-london-rain"></div><div class="v54-london-ui"></div></div>`;
    this.canvas = host.querySelector('.v54-london-canvas')!;
    const ctx = this.canvas.getContext('2d'); if (!ctx) throw new Error('London canvas unavailable');
    this.ctx = ctx; this.ui = host.querySelector('.v54-london-ui')!;
    for (const [key, path] of Object.entries({ bg: 'london_rain.webp', umbrella: 'prop_umbrella.webp', food: 'prop_fish_chips.webp' })) {
      const image = new Image(); image.src = `./assets/v54/${path}`; this.images[key] = image;
    }
    for (const key of ['rabbit_rain','penguin_rain','penguin_rain_hand','pig_london','rabbit_walk','penguin_walk','rabbit_stretch','penguin_stretch','pig_sit']) {
      this.frames[key] = Array.from({ length: 8 }, (_, i) => { const im = new Image(); im.src = `./assets/v54/${key}/${String(i + 1).padStart(2, '0')}.webp`; return im; });
    }
    this.resize(); window.addEventListener('resize', this.resize);
    this.last = performance.now(); this.renderUi(); this.raf = requestAnimationFrame(this.loop);
  }
  private resize = (): void => {
    const rect = this.canvas.getBoundingClientRect(); this.w = Math.max(1, rect.width); this.h = Math.max(1, rect.height);
    this.dpr = Math.min(2, devicePixelRatio || 1); this.canvas.width = Math.round(this.w * this.dpr); this.canvas.height = Math.round(this.h * this.dpr);
  };
  private loop = (now: number): void => {
    if (this.destroyed) return;
    const dt = document.hidden ? 0 : Math.min(.1, Math.max(0, (now - this.last) / 1000)); this.last = now; this.beatAge += dt;
    const second = Math.floor(this.beatAge);
    if (second !== this.savedSecond) {
      this.savedSecond = second;
      this.cb.onProgressChange({ laV54LondonBeat: this.beat, laV54LondonAge: this.beatAge });
    }
    this.renderUi(); this.draw();
    if (this.beat === 'portal' && this.beatAge >= 6.8) {
      this.cb.onProgressChange({ laLondonCameoDone: true, laV54LondonBeat: undefined, laV54LondonAge: undefined });
      this.cb.onComplete(); return;
    }
    this.raf = requestAnimationFrame(this.loop);
  };
  private renderUi(): void {
    let content = '';
    if (this.beat === 'arrival' && this.beatAge >= 8.3 && this.beatAge < 11.5) content = '大仙：……这雨看着不太像瑞士啊。';
    else if (this.beat === 'arrival' && this.beatAge >= 11.5) content = '谭企鹅：咳，出发前不是说了不能保证准嘛……重切重切！';
    const button = this.beat === 'arrival' && this.beatAge >= 14 ? '<button id="v54LondonPortal" type="button">重开传送门，去瑞士</button>' : '';
    const html = content || button ? `<div class="v54-london-note"><div>${content}</div>${button}</div>` : '';
    if (html === this.lastUi) return;
    this.lastUi = html; this.ui.innerHTML = html;
    this.ui.querySelector('#v54LondonPortal')?.addEventListener('click', () => {
      this.beat = 'portal'; this.beatAge = 0; this.savedSecond = -1; this.renderUi();
      this.cb.onProgressChange({ laV54LondonBeat: 'portal', laV54LondonAge: 0 });
    });
  }
  private draw(): void {
    const c = this.ctx, w = this.w, h = this.h;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.clearRect(0, 0, w, h);
    const bg = this.images.bg;
    if (bg.complete && bg.naturalWidth) {
      const s = Math.max(w / bg.naturalWidth, h / bg.naturalHeight), dw = bg.naturalWidth * s, dh = bg.naturalHeight * s;
      c.drawImage(bg, (w - dw) * .50, (h - dh) * .5, dw, dh);
    } else { c.fillStyle = '#273749'; c.fillRect(0, 0, w, h); }
    const unit = Math.min(w / 390, h / 650, 1.7);
    const fallback = { rabbitX: .26, penguinX: .56, pigX: .76, baselineY: .82 };
    const pose = this.progress.laV54PoseSnapshot || fallback;
    const base = h * pose.baselineY;
    const image = (name: string, i: number, x: number, size: number, foot: number, alpha = 1): void => {
      const im = this.frames[name]?.[i]; if (!im?.complete || !im.naturalWidth) return;
      const z = size * unit; c.save(); c.globalAlpha = alpha; c.drawImage(im, x - z / 2, base - z * foot, z, z); c.restore();
    };
    const prop = (name: string, x: number, y: number, width: number): void => {
      const im = this.images[name]; if (!im?.complete || !im.naturalWidth) return;
      const height = width * im.naturalHeight / im.naturalWidth; c.drawImage(im, x - width / 2, y - height / 2, width, height);
    };
    const t = this.beatAge;
    if (this.beat === 'portal') {
      const p = Math.min(1, t / 1.1) * (1 - Math.max(0, Math.min(1, (t - 3.0) / .7))), rx = 39 * unit * p, ry = 88 * unit * p, x = w * .19, y = base - ry * .72;
      c.save(); c.shadowColor = '#ffe29a'; c.shadowBlur = 20 * p; c.fillStyle = 'rgba(255, 198, 95, .45)'; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#ffefc0'; c.lineWidth = 4 * unit; c.stroke(); c.restore();
    }
    const travel = this.beat === 'portal' ? Math.max(0, Math.min(1, (t - 1.2) / 2.0)) : 0;
    const rx = pose.rabbitX * w + (w * .19 - pose.rabbitX * w) * travel;
    const px = pose.penguinX * w + (w * .19 - pose.penguinX * w) * travel;
    const alive = 1 - Math.max(0, Math.min(1, (travel - .75) / .25));
    if (this.beat === 'arrival' && t < 1.4) {
      image('rabbit_stretch', 7, rx, 155, .90); image('penguin_stretch', 7, px, 118, .88);
    } else if (this.beat === 'portal') {
      const step = Math.floor(t * 8) % 8;
      image('rabbit_walk', step, rx, 155, .97, alive); image('penguin_walk', step, px, 118, .95, alive);
    } else {
      const frame = t < 2.1 ? 0 : t < 2.8 ? 1 : t < 3.5 ? 2 : t < 4.2 ? 3 : t < 6.0 ? 4 : t < 6.8 ? 4 : t < 7.5 ? 5 : 7;
      image('rabbit_rain', frame, rx, 155, .90);
      if (t < 4.2) image('penguin_rain', frame, px, 118, .88);
      else {
        const pframe = t < 5.0 ? 0 : t < 6.0 ? 2 : t < 6.8 ? 4 : t < 7.5 ? 5 : 7;
        image('penguin_rain_hand', pframe, px, 118, .88);
        prop('umbrella', px + 34 * unit, base - 108 * unit, 88 * unit);
      }
    }
    const pigX = pose.pigX * w;
    prop('food', pigX - 18 * unit, base - 5 * unit, 45 * unit);
    if (this.beat === 'portal') {
      const frame = t < 3.8 ? 0 : t < 4.6 ? 3 : t < 5.4 ? 4 : t < 6.0 ? 5 : 7;
      image('pig_london', frame, pigX, 94, .82);
    } else image('pig_london', Math.floor(t / 1.5) % 2, pigX, 94, .82);
  }
  public destroy(): void { this.destroyed = true; cancelAnimationFrame(this.raf); window.removeEventListener('resize', this.resize); this.host.querySelector('.v54-london')?.remove(); }
}
