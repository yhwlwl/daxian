import { macroFrame, macroLens, foreground, falls } from './firstLight';
export interface AlpineAudio {
  score?: (cue: string) => void;
  isMuted?: () => boolean;
  onToggleMute?: () => boolean;
}
const sat = (x: number) => Math.min(1, Math.max(0, x));
function ease(a: number, b: number, t: number) {
  const k = sat((t - a) / (b - a));
  return k * k * (3 - 2 * k);
}
const tau = Math.PI * 2;
const images = new Map<string, HTMLImageElement>();
function image(name: string) {
  let img = images.get(name);
  if (!img) {
    img = new Image();
    images.set(name, img);
    img.src = './assets/' + name + '.webp';
    img.onerror = () => {
      if (images.get(name) === img) images.delete(name);
    };
  }
  return img;
}
const frame = (seq: string, i: number) => image('v54/' + seq + '/0' + i);
let warming: HTMLVideoElement | undefined;
const poses: Record<string, number[]> = {
  rabbit_sit: [1, 2, 6, 7, 8],
  penguin_sit: [1, 2, 3, 5, 6, 7, 8],
  pig_run: [1, 2, 3, 4, 5, 6, 7, 8],
  pig_sniff: [1, 2, 3, 4, 5, 6, 7, 8],
};
export function preloadValley(macro = false) {
  if (macro && !matchMedia('(prefers-reduced-motion:reduce)').matches) warming ??= macroLens();
  const key = innerWidth > innerHeight ? 'wide' : 'tall';
  image('v56b/crocus');
  image('v56b/' + key);
  image('v56b/' + key + 'Snow');
  for (const seq in poses) for (const i of poses[seq]) frame(seq, i);
}

// Bake a time-of-thaw field in landscape coordinates. The first patch opens
// under the bloom, followed by its slope, the river, then distant mist.
function meltField(tall: boolean) {
  const w = tall ? 192 : 352,
    h = tall ? 352 : 192;
  const map = document.createElement('canvas');
  map.width = w;
  map.height = h;
  const c = map.getContext('2d')!,
    pixels = c.createImageData(w, h);
  const times = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const x = (i % w) / w,
      y = Math.floor(i / w) / h;
    const ridge =
      0.035 * Math.sin(15 * x + 8 * y) + 0.016 * Math.sin(51 * x - 19 * y) + 0.011 * Math.sin(i * 37);
    const d = Math.hypot((x - 0.62) * (tall ? 0.73 : 1.22), y - (tall ? 0.861 : 0.86));
    const river = Math.abs(x - 0.48 - 0.087 * Math.sin(49 * y));
    const slope = 1 - y + ridge;
    times[i] = Math.min(
      10.8,
      Math.max(0.45, Math.min(1.6 + d * 12 + ridge * 6, 2.6 + slope * 9.5 + Math.min(river * 7, 1.45))),
    );
  }
  return (t: number) => {
    for (let i = 0; i < times.length; i++) pixels.data[i * 4 + 3] = 255 * ease(-0.55, 0.68, t - times[i]);
    c.putImageData(pixels, 0, 0);
    return map;
  };
}

export class AlpineView {
  readonly canvas = document.createElement('canvas');
  private ctx = this.canvas.getContext('2d')!;
  private mask = document.createElement('canvas');
  private field = meltField(false);
  private abort = new AbortController();
  private tall = false;
  private pan = 0;
  private from = 0;
  private drag?: number;
  private id = 0;
  private last = 0;
  private age = 0;
  private lens?: HTMLVideoElement;
  private runTime = 0;
  private noLens = false;
  private playLens() {
    if (!this.lens || this.noLens) return;
    this.lens.play().catch(() => {
      if (!document.hidden && !this.paused) this.noLens = true;
    });
  }
  private t: number;
  private reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;
  private ready = false;
  private paused = false;
  private bud = document.createElement('button');
  private caption = document.createElement('div');
  private retry = document.createElement('button');
  private retries = 0;
  private key = '';
  constructor(
    private root: HTMLElement,
    private audio: AlpineAudio,
    stage: 'dawn' | 'opening' | 'world',
    private onBloom?: () => void,
    private onFinish?: () => void,
  ) {
    this.t = stage === 'world' ? 16 : stage === 'opening' ? 0 : -1;
    preloadValley();
    if (!this.reduced && stage !== 'world') {
      this.lens = warming ?? macroLens();
      warming = undefined;
    }
    this.canvas.className = 'valleyCanvas';
    this.bud.className = 'bud';
    if (stage === 'dawn') this.bud.id = 'firstFlower';
    this.bud.ariaLabel = '轻触第一朵花';
    this.caption.className = 'valleyCaption';
    this.retry.className = 'valleyRetry';
    this.retry.textContent = '重新加载山谷';
    this.retry.hidden = this.bud.hidden = this.caption.hidden = true;
    root.prepend(this.canvas, this.bud, this.caption, this.retry);
    this.retry.onclick = () => {
      this.retries = 0;
      this.retry.hidden = true;
      this.key = '';
      this.resize();
    };
    this.bud.onclick = () => this.open();
    const signal = this.abort.signal;
    this.canvas.onpointerdown = (e) => {
      if (this.drag !== undefined) return;
      this.from = e.clientX - this.pan;
      this.drag = e.pointerId;
      this.canvas.setPointerCapture(e.pointerId);
    };
    this.canvas.onpointermove = (e) => {
      if (this.t < 16 || this.drag !== e.pointerId) return;
      const limit = this.canvas.clientWidth * 0.053;
      this.pan = Math.max(-limit, Math.min(limit, e.clientX - this.from));
    };
    this.canvas.onlostpointercapture = () => {
      this.drag = undefined;
    };
    window.addEventListener('resize', this.resize, { signal });
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) this.lens?.pause();
        else if (this.t >= 0 && this.runTime < 5) this.playLens();
        this.last = 0;
      },
      { signal },
    );
    this.resize();
    this.audio.score?.(this.t >= 16 ? 'meadow' : 'dawn');
    this.id = requestAnimationFrame(this.tick);
  }
  private resize = () => {
    const w = this.canvas.clientWidth || innerWidth,
      h = this.canvas.clientHeight || innerHeight;
    const dpr = Math.min(2, devicePixelRatio, 1920 / Math.max(w, h));
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.mask.width = this.canvas.width;
    this.mask.height = this.canvas.height;
    this.pan = 0;
    this.tall = w < h;
    const key = this.tall ? 'tall' : 'wide';
    if (this.key === key) return;
    this.key = key;
    this.ready = false;
    this.field = meltField(this.tall);
    const bg = 'v56b/' + key;
    const required = [image(bg), frame('rabbit_sit', 1), frame('penguin_sit', 1), frame('pig_run', 1)];
    if (this.t < 16) required.push(image(bg + 'Snow'));
    Promise.all(required.map((i) => i.decode()))
      .then(() => {
        if (this.key === key && !this.abort.signal.aborted) {
          this.ready = true;
          this.retry.hidden = true;
          this.draw();
        }
      })
      .catch(() => {
        if (this.abort.signal.aborted || this.key !== key) return;
        if (this.retries++ < 1) {
          this.key = '';
          this.resize();
        } else this.retry.hidden = false;
      });
  };
  private open() {
    if (!this.ready || this.t >= 0 || this.age < 1.5) return;
    this.bud.hidden = true;
    this.t = 0;
    this.onBloom?.();
    this.playLens();
  }
  private tick = (now: number) => {
    if (this.abort.signal.aborted) return;
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
    if (this.paused || document.hidden || !this.ready) {
      this.last = 0;
    } else if (!this.last || now - this.last >= 1000 / (this.t < 16 ? 45 : 30)) {
      this.last = now;
      this.age += dt;
      if (this.t === -1) {
        this.bud.hidden = this.age < 1.5;
        this.bud.classList.toggle('hint', this.age >= 5);
        this.bud.textContent = this.age >= 5 ? '看看那朵花' : '';
      } else if (this.t < 16) {
        const prev = this.t;
        if (!this.runTime && this.lens?.paused) this.playLens();
        this.runTime += dt;
        if (this.lens && this.runTime > 0.86 && this.lens.currentTime < 0.04) this.noLens = true;
        const macro = this.lens && !this.noLens;
        this.t = Math.min(
          16,
          macro
            ? this.runTime < 5.5
              ? this.runTime * 0.69
              : this.runTime - 1.705
            : this.t + dt * (this.reduced ? 1.45 : 1),
        );
        if (prev < 1.52 && this.t >= 1.52) this.audio.score?.('drop');
        if (prev < 4.25 && this.t >= 4.25) this.audio.score?.('rise');
        if (prev < 10 && this.t >= 10) this.audio.score?.('chirp');
        if (this.t === 16) {
          this.onFinish?.();
          return;
        }
      }
      this.caption.hidden = this.t < 4 || this.t > 8.6;
      if (!this.caption.hidden && !this.caption.textContent)
        this.caption.textContent = '大仙：既然现在还没到花开的时候，那本仙先给你们预览一下。';
      this.draw();
    }
    this.id = requestAnimationFrame(this.tick);
  };
  private draw(people = true, photo = false) {
    const c = this.ctx,
      W = this.canvas.width,
      H = this.canvas.height,
      t = this.t,
      now = this.age;
    const tall = this.tall,
      ratio = tall ? 9 / 16 : 16 / 9;
    // Keep the peaks and foreground in frame, including on ultrawide devices.
    const zoom =
      1.015 +
      (this.reduced || photo || t >= 16
        ? 0
        : 0.23 * (1 - ease(3, 12, t)) + 0.54 * ease(0, 1.7, t) * (1 - ease(1.9, 4.55, t)));
    const w = Math.max(W, H * ratio) * zoom,
      h = Math.max(H, Math.min(W / ratio, H * 1.12)) * zoom;
    const fy = tall ? 0.861 : 0.86;
    const x =
      (W - w) / 2 + (photo ? 0 : (this.pan * W) / this.canvas.clientWidth) - 0.12 * w * (1 - 1 / zoom);
    const y = (H - h) * (0.5 + 0.45 * ease(1, 1.25, zoom));
    const left = Math.max(W - w, Math.min(0, x));
    const bg = 'v56b/' + this.key;
    c.save();
    c.translate(left, y);
    if (t < 12) c.drawImage(image(bg + 'Snow'), 0, 0, w, h);
    if (t > 0 && t < 12) {
      const m = this.mask.getContext('2d')!;
      m.globalCompositeOperation = 'source-over';
      m.clearRect(0, 0, W, H);
      m.drawImage(image(bg), left, y, w, h);
      m.globalCompositeOperation = 'destination-in';
      m.drawImage(this.field(t), left, y, w, h);
      c.drawImage(this.mask, -left, -y);
    } else if (t >= 12) c.drawImage(image(bg), 0, 0, w, h);
    const light = ease(3, 11, t);
    if (t > 7) falls(c, w, h, tall, now, ease(7, 10, t));
    if (t < 13) {
      const mist = c.createLinearGradient(0, h * 0.23, 0, h * 0.77);
      mist.addColorStop(0, '#eff5ff00');
      mist.addColorStop(0.55, '#eff5ff42');
      mist.addColorStop(1, '#eff5ff00');
      c.globalAlpha = 1 - ease(6, 12, t);
      c.fillStyle = mist;
      c.fillRect(0, 0, w, h);
      const sun = c.createRadialGradient(0.04 * w, 0.08 * h, 0, 0.04 * w, 0.08 * h, h * 1.22);
      sun.addColorStop(0, '#ffe4ae');
      sun.addColorStop(1, '#ffdc8900');
      c.globalAlpha = 0.45 * ease(5, 9, t) * (1 - ease(9, 13, t));
      c.fillStyle = sun;
      c.fillRect(0, 0, w, h);
      c.globalAlpha = 1;
    }
    if (t > 5) {
      const water = tall
        ? [
            [0.48, 0.62],
            [0.42, 0.596],
            [0.55, 0.547],
            [0.38, 0.498],
            [0.48, 0.462],
            [0.37, 0.435],
          ]
        : [
            [0.48, 0.7],
            [0.5, 0.654],
            [0.435, 0.59],
            [0.47, 0.52],
            [0.48, 0.455],
          ];
      c.globalAlpha = light;
      for (const [a, b] of water)
        for (let i = 0; i < 6; i++) {
          const phase = now * 2.1 + i * 7 + a * 53;
          c.fillStyle = 'rgba(255,250,214,' + 0.74 * Math.max(0, Math.sin(phase)) + ')';
          c.fillRect(
            (a + 0.012 * Math.sin(i * 4 + now * 0.7)) * w,
            (b + 0.006 * Math.sin(phase * 0.6)) * h,
            w * 0.004,
            h * 0.0011,
          );
        }
      c.globalAlpha = 1;
    }
    const unit = Math.min(w * 0.292, h * 0.198);
    const ground = h * 0.765;
    const chase = now * (this.reduced ? 0.24 : 0.75);
    const bx = 0.645 + 0.105 * Math.sin(chase),
      by = ground - unit * (0.49 + 0.08 * Math.cos(chase * 3));
    if (people) {
      const actor = (seq: string, index: number, X: number, Y: number, size: number, dir = 1, tilt = 0) => {
        const img = frame(seq, index),
          tex = img.naturalWidth ? img : frame(seq, 1);
        if (!tex.naturalWidth) return;
        c.save();
        c.translate(X, Y);
        const shade = c.createRadialGradient(0, 0, 0, 0, 0, 0.48 * size);
        shade.addColorStop(0, 'rgba(30,24,34,.58)');
        shade.addColorStop(1, 'rgba(23,22,38,0)');
        c.save();
        c.scale(1, 0.25);
        c.fillStyle = shade;
        c.fillRect(-size, -size, size * 2, size * 2);
        c.restore();
        c.scale(dir, 1);
        c.rotate(tilt);
        c.globalAlpha = 0.88 + 0.12 * light;
        c.drawImage(tex, -size * 0.5, -size * 0.91, size, size * (1 + 0.009 * Math.sin(now * 2 + X)));
        c.restore();
      };
      const beat = (period: number, seq: number[]) =>
        seq[Math.max(0, Math.floor(((now % period) - (period - seq.length * 0.29)) / 0.29))] || 1;
      actor(
        'rabbit_sit',
        beat(13, [1, 2, 6, 7, 8, 7, 6, 1]),
        w * (tall ? 0.325 : 0.365),
        ground,
        unit * 0.94,
        1,
        Math.sin(now * 1.25) * 0.019,
      );
      actor(
        'penguin_sit',
        beat(17, [1, 2, 3, 5, 6, 7, 8, 7, 5, 1]),
        w * (tall ? 0.495 : 0.475),
        ground + unit * 0.018,
        unit * 0.79,
        -1,
        Math.cos(now) * 0.025,
      );
      const moving = t < 0 ? ease(0.3, 2.7, now) : 1;
      const px =
        t < 0
          ? 0.81 - 0.137 * moving
          : t < 4
            ? 0.727 + 0.047 * ease(1, 4, t)
            : 0.727 + 0.047 * (1 - ease(4, 7, t)) + 0.09 * Math.sin(chase - 0.44) * ease(5, 8, t);
      const sniff = t < 0 ? moving >= 0.99 : t < 2 || Math.abs(Math.cos(chase - 0.44)) < 0.26;
      actor(
        sniff ? 'pig_sniff' : 'pig_run',
        1 + (Math.floor(now * (sniff ? 5 : 11)) % 8),
        w * px,
        ground + unit * (0.15 + 0.027 * Math.sin(now * 4)),
        unit * 0.435,
        t < 4 || Math.cos(chase - 0.44) < 0 ? -1 : 1,
      );
    }
    if (people && t > 7) {
      c.save();
      c.translate(w * bx, by);
      c.rotate(0.4 * Math.sin(chase));
      for (const d of [-1, 1]) {
        c.save();
        c.scale(d * (0.55 + 0.38 * Math.sin(now * 16)), 1);
        c.fillStyle = '#472536';
        c.beginPath();
        c.ellipse(unit * 0.045, 0, unit * 0.05, unit * 0.028, -0.45, 0, tau);
        c.fill();
        c.fillStyle = '#ffba46';
        c.beginPath();
        c.ellipse(unit * 0.038, 0, unit * 0.032, unit * 0.021, -0.45, 0, tau);
        c.fill();
        c.restore();
      }
      c.restore();
    }
    const flowerX = w * 0.62,
      flowerY = h * fy;
    const size = unit * (0.29 + 0.13 * ease(0, 1.8, t) - 0.184 * ease(3, 10, t));
    this.flower(flowerX, flowerY, size, ease(0, 2, t), now, 0, true);
    if (t < 0) {
      this.bud.style.left = (100 * (flowerX + left)) / W + '%';
      this.bud.style.top = (100 * (flowerY + y - size)) / H + '%';
    }
    c.restore();
    if (t > 0) foreground(c, t, now, photo ? 0 : this.pan / this.canvas.clientWidth, photo || this.reduced);
    if (t >= 0 && this.lens && !this.noLens && this.runTime < 5.8) macroFrame(c, this.lens, this.runTime);
  }
  private flower(x: number, y: number, s: number, bloom: number, time: number, index: number, first = false) {
    if (s < 1) return;
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    c.rotate(0.055 * Math.sin(time * 1.65) + (first ? 0 : 0.3 * Math.cos(time * 0.1 + x)));
    const bud = image('v56b/crocus');
    if (first && bud.naturalWidth) {
      if (this.t < 3) {
        const halo = c.createRadialGradient(0, -0.78, 0, 0, -0.78, 1.1);
        halo.addColorStop(0, '#fffce7fa');
        halo.addColorStop(1, '#fff3b400');
        c.fillStyle = halo;
        c.fillRect(-1.1, -1.89, 2.2, 2.25);
      }
      const sw = bud.naturalWidth / 4,
        sh = bud.naturalHeight;
      const phase = 3 * bloom,
        ix = Math.floor(phase);
      const draw = (i: number, a: number) => {
        c.globalAlpha = a;
        c.drawImage(bud, sw * i, 0, sw, sh, -0.56, -1.37, 1.12, 1.46);
      };
      draw(ix, 1 - (phase - ix));
      if (ix < 3) draw(ix + 1, phase - ix);
      c.globalAlpha = 1;
      if (this.t >= 0 && this.t < 1.55) {
        const d = ease(0.6, 1.55, this.t);
        c.fillStyle = '#c9eeffec';
        c.beginPath();
        c.ellipse(0.2 + d * 0.19, -0.74 + 0.78 * d, 0.051, 0.072, 0, 0, tau);
        c.fill();
        c.fillStyle = 'white';
        c.beginPath();
        c.arc(0.18 + d * 0.19, -0.76 + 0.78 * d, 0.022, 0, tau);
        c.fill();
      }
      c.restore();
      return;
    }
    c.strokeStyle = '#527337';
    c.lineWidth = 0.034;
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(-0.09, -0.44, 0, -1);
    c.stroke();
    for (const d of [-1, 1]) {
      c.fillStyle = d < 0 ? '#769438' : '#a3b744';
      c.beginPath();
      c.ellipse(0.14 * d, -0.31, 0.25, 0.073, -0.66 * d, 0, tau);
      c.fill();
    }
    c.translate(0, -1);
    if (first && this.t < 3) {
      const halo = c.createRadialGradient(0, 0, 0, 0, 0, 1.04);
      halo.addColorStop(0, '#fff5c7df');
      halo.addColorStop(1, '#fff5c700');
      c.fillStyle = halo;
      c.fillRect(-1.1, -1.1, 2.2, 2.2);
    }
    const colors = ['#9468db', '#f8b322', '#fffcf0'];
    for (let i = 0; i < 7; i++) {
      c.save();
      c.rotate((i - 3) * (0.105 + bloom * 0.79));
      const g = c.createLinearGradient(0, 0, 0, -0.46);
      g.addColorStop(0, '#ffcf64');
      g.addColorStop(0.37, index === 0 ? '#573196' : colors[index]);
      g.addColorStop(0.78, colors[index]);
      g.addColorStop(1, '#fff6f7');
      c.fillStyle = g;
      c.beginPath();
      c.ellipse(0, -0.22, 0.142, 0.236, 0, 0, tau);
      c.fill();
      c.restore();
    }
    c.fillStyle = '#ffd766';
    c.beginPath();
    c.arc(0, 0, 0.104 * bloom, 0, tau);
    c.fill();
    if (first && this.t < 1.55) {
      const d = ease(0.6, 1.55, this.t);
      c.fillStyle = '#cbecffde';
      c.beginPath();
      c.ellipse(0.14 + d * 0.14, -0.12 + 1.1 * d, 0.058, 0.082, 0, 0, tau);
      c.fill();
      c.fillStyle = 'white';
      c.beginPath();
      c.arc(0.12 + d * 0.14, -0.15 + 1.1 * d, 0.024, 0, tau);
      c.fill();
    }
    c.restore();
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
    if (flag) this.lens?.pause();
    else if (this.t >= 0 && this.runTime < 5) this.playLens();
    this.last = 0;
  }
  destroy() {
    cancelAnimationFrame(this.id);
    this.abort.abort();
    this.lens?.pause();
    if (this.lens) {
      this.lens.removeAttribute('src');
      this.lens.load();
    }
    this.canvas.remove();
    this.caption.remove();
    this.bud.remove();
    this.retry.remove();
  }
}
