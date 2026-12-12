import { air, daisies, ease, swifts, thaw } from './firstLight';
import { sceneReady } from './sceneReady';
export interface AlpineAudio {
  score?: (cue: string) => void;
  isMuted?: () => boolean;
  onToggleMute?: () => boolean;
}

const images = new Map<string, HTMLImageElement>();
function image(name: string) {
  let img = images.get(name);
  if (!img) {
    img = new Image();
    img.src = './assets/' + name + '.webp';
    images.set(name, img);
  }
  return img;
}
const frame = (seq: string, i: number) => image('v54/' + seq + '/0' + i);
const poses: Record<string, number[]> = {
  rabbit_sit: [1, 2, 3, 5, 6, 7, 8],
  penguin_sit: [1, 2, 3, 4, 5, 6, 7, 8],
  pig_run: [1, 2, 3, 4, 5, 6, 7, 8],
  pig_sniff: [1, 2, 3, 4, 5, 6, 7, 8],
};
function cast() {
  return Object.entries(poses).flatMap(([name, ids]) => ids.map((i) => frame(name, i)));
}
export function preloadValley() {
  const key = innerWidth > innerHeight ? 'wide' : 'tall';
  image('v56b/' + key + 'Snow');
  image('v56b/' + key);
  cast();
}
const end = 16;
export class AlpineView {
  readonly canvas = document.createElement('canvas');
  private ctx = this.canvas.getContext('2d')!;
  private mask = document.createElement('canvas');
  private field?: ReturnType<typeof thaw>;
  private abort = new AbortController();
  private loader = new AbortController();
  private tall = false;
  private pan = 0;
  private ending=0;
  get loaded(){return this.ready}
  setCoda(seconds:number){
    this.ending=seconds;
    if(seconds>0)this.pan*=.92;
  }
  private from = 0;
  private drag?: number;
  private id = 0;
  private last = 0;
  private age = 0;
  private t: number;
  private reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;
  private ready = false;
  private paused = false;
  private bud = document.createElement('button');
  private caption = document.createElement('div');
  private key = '';
  constructor(
    private root: HTMLElement,
    private audio: AlpineAudio,
    stage: 'dawn' | 'opening' | 'world',
    private onBloom?: () => void,
    private onFinish?: () => void,
  ) {
    this.t = stage === 'world' ? end : stage === 'opening' ? 0 : -1;
    this.canvas.className = 'valleyCanvas';
    this.canvas.setAttribute('aria-label', '大仙、谭企鹅和猪猪在阿尔卑斯山谷');
    this.bud.className = 'bud';
    if (stage === 'dawn') this.bud.id = 'firstFlower';
    this.bud.ariaLabel = '轻触雪里的小花';
    this.bud.innerHTML = '<span>轻触雪里的小花</span>';
    this.caption.className = 'valleyCaption';
    this.caption.setAttribute('aria-live', 'polite');
    this.bud.hidden = this.caption.hidden = true;
    root.prepend(this.canvas, this.bud, this.caption);
    this.bud.onclick = () => this.open();
    const signal = this.abort.signal;
    this.canvas.onpointerdown = (e) => {
      if (this.ending>0 || this.t < end || this.drag !== undefined) return;
      this.from = e.clientX - this.pan;
      this.drag = e.pointerId;
      this.canvas.setPointerCapture(e.pointerId);
    };
    this.canvas.onpointermove = (e) => {
      if (this.drag !== e.pointerId) return;
      const limit = this.canvas.clientWidth * 0.06;
      this.pan = Math.max(-limit, Math.min(limit, e.clientX - this.from));
    };
    this.canvas.onlostpointercapture = () => {
      this.drag = undefined;
    };
    window.addEventListener('resize', this.resize, { signal });
    document.addEventListener(
      'visibilitychange',
      () => {
        this.last = 0;
      },
      { signal },
    );
    this.resize();
    this.id = requestAnimationFrame(this.tick);
  }
  private resize = () => {
    const w = this.canvas.clientWidth || innerWidth,
      h = this.canvas.clientHeight || innerHeight;
    const dpr = Math.min(2, devicePixelRatio, 1920 / Math.max(w, h));
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.pan = 0;
    this.tall = w <= h;
    const key = this.tall ? 'tall' : 'wide';
    if (this.key === key) {
      if (this.ready) this.draw();
      return;
    }
    this.key = key;
    this.ready = false;
    this.bud.hidden = true;
    this.loader.abort();
    this.loader = new AbortController();
    const bg = 'v56b/' + key;
    const needs = [image(bg)];
    if (this.t < end) needs.push(image(bg + 'Snow'));
    needs.push(...cast());
    const start = () => {
      if (this.t < 14) this.field = thaw(this.tall, image(bg));
      this.ready = true;
      this.draw();
      if (!this.age) this.audio.score?.(this.t >= end ? 'meadow' : 'dawn');
    };
    if (needs.every((i) => i.complete && i.naturalWidth > 0)) start();
    else void sceneReady(this.root, needs, '山谷里，天快亮了……', this.loader.signal, start);
  };
  private open() {
    if (!this.ready || this.t >= 0 || this.bud.hidden) return;
    this.bud.hidden = true;
    this.t = 0;
    this.onBloom?.();
    this.audio.score?.('drop');
  }
  private tick = (now: number) => {
    if (this.abort.signal.aborted) return;
    if (this.paused || document.hidden || !this.ready) this.last = 0;
    else if (!this.last || now - this.last >= 1000 / 30 - 1) {
      const dt = this.last ? Math.min(0.12, (now - this.last) / 1000) : 0;
      this.last = now;
      this.age += dt;
      if (this.t < 0) {
        this.bud.hidden = this.age < 1.65;
        this.bud.classList.toggle('hint', this.age >= 2.45);
      } else if (this.t < end) {
        const prev = this.t;
        this.t = Math.min(end, prev + dt);
        if (prev < 1.1 && this.t >= 1.1) this.audio.score?.('rise');
        if (prev < 10.3 && this.t >= 10.3) this.audio.score?.('chirp');
      }
      const t = this.t;
      const line =
        t < 0
          ? ''
          : t < 4.2
            ? '谭企鹅：你说过，想在花开的时候来。'
            : t < 8.4
              ? '大仙：那本仙就让春天早到一会儿。'
              : '';
      if (this.caption.textContent !== line) {
        this.caption.textContent = line;
        this.caption.hidden = !line;
      }
      this.caption.style.opacity = String(
        ease(0, 0.5, t) * (1 - ease(3.7, 4.2, t) + ease(4.2, 4.7, t)) * (1 - ease(7.7, 8.4, t)),
      );
      this.draw();
      if (this.t === end && this.onFinish) {
        this.onFinish();
        return;
      }
    }
    this.id = requestAnimationFrame(this.tick);
  };
  private draw(people = true, photo = false) {
    const c = this.ctx,
      W = this.canvas.width,
      H = this.canvas.height,
      t = this.t,
      tall = this.tall;
    const still = this.reduced || photo;
    const clock = still ? 0 : this.age;
    const close = still ? 0 : 1 - ease(1, 14, t);
    const zoom = (still ? 1 : 1.018+.16*ease(0,8,this.ending)*(1-ease(9,24,this.ending))) + close * (tall ? 0.235 : 0.35);
    // Bias the opening frame towards the little clearing, then release the
    // horizon. Constrain extreme phone ratios so no one slips out of frame.
    const ratio = tall ? 9 / 16 : 16 / 9;
    const w = Math.max(W, Math.min(H * ratio, W * (tall ? 1.29 : 1.38))) * zoom;
    const h = Math.max(H, Math.min(W / ratio, H * (tall ? 1.21 : 1.09))) * zoom;
    const drag = photo ? 0 : (this.pan * W) / this.canvas.clientWidth;
    const left = Math.min(0, Math.max(W - w, (W - w) * (0.5 - close * (tall ? 0.092 : 0.23)) + drag));
    const top = (H - h) * (0.68 + (tall ? 0.24 : 0.29) * close);
    const bg = 'v56b/' + this.key;
    if (t < 14) {
      c.drawImage(image(bg + 'Snow'), left, top, w, h);
      const m = this.mask.getContext('2d')!;
      if (this.mask.width !== W || this.mask.height !== H) {
        this.mask.width = W;
        this.mask.height = H;
      }
      m.globalCompositeOperation = 'copy';
      m.drawImage(image(bg), left, top, w, h);
      m.globalCompositeOperation = 'destination-in';
      m.drawImage(this.field!(t), left, top, w, h);
      c.drawImage(this.mask, 0, 0);
    } else c.drawImage(image(bg), left, top, w, h);
    c.save();
    c.translate(left, top);
    air(c, w, h, tall, t, clock, still);
    if (!still) swifts(c, w, h, t);
    if (people) this.actors(w, h, clock, still);
    c.restore();
    if (t < 0) {
      const [x, y] = daisies(tall);
      this.bud.style.left = (100 * (x * w + left)) / W + '%';
      this.bud.style.top = (100 * (y * h + top)) / H + '%';
    }
  }
  private actors(w: number, h: number, clock: number, still: boolean) {
    const c = this.ctx,
      t = this.t,
      tall = this.tall;
    const unit = Math.min(w * 0.304, h * (tall ? 0.208 : 0.232));
    const ground = h * (tall ? 0.768 : 0.833);
    const light = ease(1.2, 7, t);
    const actor = (
      name: string,
      index: number,
      x: number,
      y: number,
      size: number,
      dir: number,
      tilt: number,
      anchor = 0.94,
    ) => {
      const tex = frame(name, index);
      c.save();
      c.translate(x, y);
      c.save();
      c.scale(1, 0.235);
      const shadow = c.createRadialGradient(0, 0, 0, 0, 0, 0.48 * size);
      shadow.addColorStop(0, '#151326b3');
      shadow.addColorStop(0.56, '#17132753');
      shadow.addColorStop(1, '#15132600');
      c.fillStyle = shadow;
      c.fillRect(-size, -size, 2 * size, 2 * size);
      c.restore();
      c.scale(dir, 1);
      c.rotate(tilt);
      const height = size * (1 + 0.006 * Math.sin(clock * 2 + x));
      c.drawImage(tex, -size * 0.5, -height * anchor, size, height);
      c.restore();
    };
    const watch = (period: number, steps: number[]) => {
      const phase = clock % period;
      return phase < steps.length * 0.22 ? steps[Math.floor(phase / 0.22)] : 1;
    };
    const rabbit =
      t >= 1.2 && t < 4 ? 8 : t >= 6 && t < 8.3 ? 3 : t >= 9 && t < 12 ? 7 : watch(8, [1, 2, 5, 6]);
    const penguin =
      t >= 0.2 && t < 2.2
        ? 3
        : t >= 2.2 && t < 4.2
          ? 8
          : t > 5 && t < 8
            ? 6
            : t >= 10 && t < 13
              ? 7
              : watch(7, [1, 4, 6, 1]);
    const center = tall ? 0.467 : 0.48;
    actor('rabbit_sit', rabbit, w * center, ground, unit, 1, 0.018 * Math.sin(clock * 1.25));
    actor(
      'penguin_sit',
      penguin,
      w * center + unit * 0.64,
      ground + 0.02 * unit,
      unit * 0.836,
      -1,
      0.023 * Math.sin(clock),
    );
    const arrive = still || t >= 0 ? 1 : ease(0.05, 1.6, this.age);
    const home = tall ? ease(0.6, 1.65, t) : ease(1.9, 3.4, t);
    const sniff =
      t < 0
        ? watch(3.6, [3, 3, 4, 4, 3, 3, 2, 3, 4, 4, 3, 3, 2, 1, 2, 3])
        : t < 0.7
          ? 4
          : t < 1.15
            ? 6
            : t < 2
              ? 7
              : watch(6, [1, 2, 3, 3, 5, 6, 7, 8]);
    const walking = !still && (arrive < 1 || (home > 0 && home < 1));
    const px = w * ((tall ? 0.344 : 0.277) + 0.097 * (1 - arrive) + home * (tall ? -0.047 : 0.122));
    const py = h * ((tall ? 0.815 : 0.89) - 0.044 * (1 - arrive) - home * (tall ? 0.033 : 0.043));
    actor(
      walking ? 'pig_run' : 'pig_sniff',
      walking ? 1 + (Math.floor(clock * 11) % 8) : sniff,
      px,
      py,
      unit * 0.489,
      t < 1.7 ? -1 : 1,
      0,
      0.87,
    );
    if (light < 1) {
      c.fillStyle = 'rgba(15,45,104,' + 0.14 * (1 - light) + ')';
      c.fillRect(0, 0, w, h);
    }
  }
  photo(people: boolean) {
    if (!this.ready) return '';
    this.draw(people, true);
    const result = this.canvas.toDataURL('image/jpeg', 0.96);
    this.draw();
    return result;
  }
  pause(flag: boolean) {
    this.paused = flag;
    this.last = 0;
  }
  destroy() {
    cancelAnimationFrame(this.id);
    this.abort.abort();
    this.loader.abort();
    this.canvas.remove();
    this.caption.remove();
    this.bud.remove();
    this.mask.width = this.canvas.width = 0;
  }
}
