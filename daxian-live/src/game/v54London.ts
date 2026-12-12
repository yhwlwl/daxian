import {
  ActorAnimState,
  createActorState,
  drawSmoothSprite,
  impulseSquash,
  loadV54Frames,
  stepActorSpring,
} from './v54Animator';
import { V4StoryProgress } from '../types';

type LondonBeat = 'arrival' | 'portal';
interface LondonCallbacks {
  onProgressChange: (patch: Partial<V4StoryProgress>) => void;
  onSound?: (sfx: 'sneeze' | 'magic') => void;
  onComplete: () => void;
}

interface RainSplash {
  x: number;
  y: number;
  age: number;
}

const LONDON_FOLDERS = [
  'rabbit_rain',
  'penguin_rain',
  'penguin_rain_hand',
  'pig_london',
  'rabbit_walk_left',
  'penguin_walk',
  'rabbit_stretch',
  'penguin_stretch',
  'pig_sit',
] as const;

/**
 * V5.4 Act 3 Entry: London Rain 20s Hard-Cut Comedy Cameo.
 * - Zero-transition match cut holding sunset stretch pose
 * - 60 FPS rain streaks + puddle splash rings
 * - Pop-open mini umbrella, synchronized "阿嚏！" sneeze, deadpan exchange
 * - Smooth clipped portal walk-in (`rabbit_walk_left` un-mirrored hat text!)
 * - 3.0s pure silent dialogue-free Piggy hold before entering Swiss market
 */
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
  private sneezeFired = false;
  private portalSoundFired = false;

  private images: Record<string, HTMLImageElement> = {};
  private frames: Record<string, HTMLImageElement[]> = {};
  private splashes: RainSplash[] = [];
  private raindrops: Array<{ x: number; y: number; len: number; spd: number }> = [];

  private animRabbit: ActorAnimState = createActorState(0, 0, -1, 0);
  private animPenguin: ActorAnimState = createActorState(0, 0, -1, 1.4);
  private animPig: ActorAnimState = createActorState(0, 0, 1, 2.3);

  private w = 390;
  private h = 844;
  private dpr = 1;

  constructor(host: HTMLElement, progress: V4StoryProgress, cb: LondonCallbacks) {
    this.host = host;
    this.progress = progress;
    this.cb = cb;
    this.beat = progress.laV54LondonBeat || 'arrival';
    this.beatAge = progress.laV54LondonAge ?? (progress.laLondonCameoDone ? 8 : 0);
    if (this.beat === 'arrival' && this.beatAge >= 3.3) this.sneezeFired = true;

    host.innerHTML = `
      <div class="v54-london">
        <canvas class="v54-london-canvas" aria-label="伦敦雨街"></canvas>
        <div class="v54-london-ui"></div>
      </div>
    `;
    this.canvas = host.querySelector('.v54-london-canvas')!;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('London canvas unavailable');
    this.ctx = ctx;
    this.ui = host.querySelector('.v54-london-ui')!;

    for (const [key, path] of Object.entries({
      bg: 'london_rain.webp',
      umbrella: 'prop_umbrella.webp',
      food: 'prop_fish_chips.webp',
    })) {
      const image = new Image();
      image.src = `./assets/v54/${path}`;
      this.images[key] = image;
    }
    this.frames = loadV54Frames(LONDON_FOLDERS);

    for (let i = 0; i < 42; i++) {
      this.raindrops.push({
        x: Math.random(),
        y: Math.random(),
        len: 14 + Math.random() * 14,
        spd: 1.45 + Math.random() * 0.7,
      });
    }

    this.resize();
    window.addEventListener('resize', this.resize);
    this.last = performance.now();
    this.renderUi();
    this.raf = requestAnimationFrame(this.loop);
  }

  private resize = (): void => {
    const rect = this.canvas.getBoundingClientRect();
    this.w = Math.max(1, Math.round(rect.width));
    this.h = Math.max(1, Math.round(rect.height));
    this.dpr = Math.min(2, devicePixelRatio || 1);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
  };

  private loop = (now: number): void => {
    if (this.destroyed) return;
    const elapsedDt = document.hidden ? 0 : Math.min(0.25, Math.max(0, (now - this.last) / 1000));
    const dt = Math.min(0.05, elapsedDt);
    this.last = now;
    this.beatAge += elapsedDt;

    // Step 60 FPS rain streaks & puddle ripples
    for (const d of this.raindrops) {
      d.x -= dt * 0.22 * d.spd;
      d.y += dt * 1.15 * d.spd;
      if (d.y > 0.96) {
        if (this.splashes.length < 18 && Math.random() < 0.35) {
          this.splashes.push({ x: d.x, y: 0.78 + Math.random() * 0.14, age: 0 });
        }
        d.x = Math.random() * 1.25;
        d.y = -0.08;
      }
    }
    for (let i = this.splashes.length - 1; i >= 0; i--) {
      this.splashes[i].age += dt;
      if (this.splashes[i].age >= 0.45) this.splashes.splice(i, 1);
    }

    if (this.beat === 'arrival' && this.beatAge >= 3.25 && !this.sneezeFired) {
      this.sneezeFired = true;
      this.cb.onSound?.('sneeze');
      impulseSquash(this.animRabbit, -0.18);
      impulseSquash(this.animPenguin, -0.18);
    }
    if (this.beat === 'portal' && !this.portalSoundFired) {
      this.portalSoundFired = true;
      this.cb.onSound?.('magic');
    }

    stepActorSpring(this.animRabbit, dt, -1, 0);
    stepActorSpring(this.animPenguin, dt, -1, 0);
    stepActorSpring(this.animPig, dt, 1, 0);

    const second = Math.floor(this.beatAge);
    if (second !== this.savedSecond) {
      this.savedSecond = second;
      this.cb.onProgressChange({ laV54LondonBeat: this.beat, laV54LondonAge: this.beatAge });
    }

    this.renderUi();
    this.draw();

    if (this.beat === 'portal' && this.beatAge >= 6.4) {
      this.cb.onProgressChange({
        laLondonCameoDone: true,
        laV54LondonBeat: undefined,
        laV54LondonAge: undefined,
      });
      this.cb.onComplete();
      return;
    }

    this.raf = requestAnimationFrame(this.loop);
  };

  private renderUi(): void {
    // Strictly empty UI during portal transition & 3-second silent Piggy hold!
    let content = '';
    if (this.beat === 'arrival' && this.beatAge >= 4.5 && this.beatAge < 7.3) {
      content = '<p class="v55-line"><strong>大仙：</strong>谭大师，你看那口钟。咱是不是到伦敦了？</p>';
    } else if (this.beat === 'arrival' && this.beatAge >= 7.3) {
      content = '<p class="v55-line"><strong>谭企鹅：</strong>坏了，偏了点。都跟紧我，这回直奔瑞士！</p>';
    }
    const button =
      this.beat === 'arrival' && this.beatAge >= 8.5
        ? '<button id="v54LondonPortal" type="button">重开传送门，去瑞士</button>'
        : '';
    const html = content || button ? `<div class="v54-london-note">${content}${button}</div>` : '';
    if (html === this.lastUi) return;
    this.lastUi = html;
    this.ui.innerHTML = html;
    this.ui.querySelector('#v54LondonPortal')?.addEventListener('click', () => {
      this.beat = 'portal';
      this.beatAge = 0;
      this.savedSecond = -1;
      this.renderUi();
      this.cb.onProgressChange({ laV54LondonBeat: 'portal', laV54LondonAge: 0 });
    });
  }

  private draw(): void {
    const c = this.ctx;
    const w = this.w;
    const h = this.h;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, w, h);

    // 1. London Rainy Street Backdrop (slightly zooms in on Piggy during final silent hold!)
    const t = this.beatAge;
    const pigFocus = this.beat === 'portal' && t > 3.4 ? Math.min(1, (t - 3.4) / 2.6) : 0;
    const bgZoom = 1 + pigFocus * 0.08;
    const bg = this.images.bg;
    if (bg.complete && bg.naturalWidth) {
      const s = Math.max(w / bg.naturalWidth, h / bg.naturalHeight) * bgZoom;
      const dw = bg.naturalWidth * s;
      const dh = bg.naturalHeight * s;
      c.drawImage(bg, (w - dw) * (0.50 + pigFocus * 0.14), (h - dh) * 0.5, dw, dh);
    } else {
      c.fillStyle = '#273749';
      c.fillRect(0, 0, w, h);
    }

    // Cool rainy overcast grade
    c.fillStyle = 'rgba(20, 32, 48, 0.16)';
    c.fillRect(0, 0, w, h);

    const unit = Math.min(w / 390, h / 650, 1.7);
    const fallback = { rabbitX: 0.28, penguinX: 0.55, pigX: 0.77, baselineY: 0.82 };
    const pose = this.progress.laV54PoseSnapshot || fallback;
    const base = h * pose.baselineY;

    const prop = (name: string, x: number, y: number, width: number, scaleXY = 1, rot = 0): void => {
      const im = this.images[name];
      if (!im?.complete || !im.naturalWidth) return;
      const height = (width * im.naturalHeight) / im.naturalWidth;
      c.save();
      c.translate(x, y);
      if (rot !== 0) c.rotate(rot);
      c.scale(scaleXY, scaleXY);
      c.drawImage(im, -width / 2, -height / 2, width, height);
      c.restore();
    };

    // 2. Ground rain puddle ripples
    for (const sp of this.splashes) {
      const p = sp.age / 0.45;
      c.save();
      c.strokeStyle = `rgba(195, 224, 244, ${(1 - p) * 0.55})`;
      c.lineWidth = 1.3 * unit;
      c.beginPath();
      c.ellipse(sp.x * w, sp.y * h, (3 + p * 11) * unit, (1 + p * 3.5) * unit, 0, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }

    // 3. Reopened Glowing Portal Iris
    const portalX = w * 0.19;
    if (this.beat === 'portal') {
      const p = Math.min(1, t / 0.9) * (1 - Math.max(0, Math.min(1, (t - 3.1) / 0.45)));
      const rx = 42 * unit * p;
      const ry = 92 * unit * p;
      const py = base - ry * 0.72;
      if (p > 0.01) {
        c.save();
        c.shadowColor = '#ffe29a';
        c.shadowBlur = 22 * p;
        c.fillStyle = 'rgba(255, 198, 95, 0.48)';
        c.beginPath();
        c.ellipse(portalX, py, rx, ry, 0, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = '#ffefc0';
        c.lineWidth = 4 * unit;
        c.stroke();
        c.restore();
      }
    }

    // 4. Characters
    const travel = this.beat === 'portal' ? Math.max(0, Math.min(1, (t - 0.95) / 2.2)) : 0;
    const rx = pose.rabbitX * w + (portalX - pose.rabbitX * w) * travel;
    const px = pose.penguinX * w + (portalX - pose.penguinX * w) * travel;
    const aliveAlpha = 1 - Math.max(0, Math.min(1, (travel - 0.72) / 0.28));

    if (this.beat === 'arrival' && t < 0.85) {
      // Hold exact sunset stretch match-cut pose!
      drawSmoothSprite(c, this.frames.rabbit_stretch, 7, rx, base, 155 * unit, 0.90, {
        breathPhase: this.animRabbit.breathPhase,
      });
      drawSmoothSprite(c, this.frames.penguin_stretch, 7, px, base, 118 * unit, 0.88, {
        breathPhase: this.animPenguin.breathPhase,
      });
    } else if (this.beat === 'portal') {
      const stride = (t * 8.4) % 8;
      const shrink = 1 - travel * 0.45;
      c.save();
      if (travel > 0.45) {
        c.beginPath();
        c.rect(portalX - 38 * unit, 0, w, h);
        c.clip();
      }
      drawSmoothSprite(c, this.frames.rabbit_walk_left, stride, rx, base, 155 * unit * shrink, 0.97, {
        alpha: aliveAlpha,
        stepBounceAmp: 4.5 * unit * shrink,
        stridePhase: stride,
      });
      drawSmoothSprite(c, this.frames.penguin_walk, stride, px, base, 118 * unit * shrink, 0.95, {
        scaleX: -1,
        alpha: aliveAlpha,
        stepBounceAmp: 4.5 * unit * shrink,
        stridePhase: stride,
      });
      c.restore();
    } else {
      // Smooth 60 FPS rain acting -> umbrella reveal -> synchronized "阿嚏！" sneeze -> cat cold stare
      let rFrame: number;
      if (t < 2.2) rFrame = ((t - 0.85) / 1.35) * 3;
      else if (t < 3.2) rFrame = 3 + ((t - 2.2) / 1.0); // inhale wind-up
      else if (t < 4.2) rFrame = 4 + ((t - 3.2) / 1.0) * 2; // big sneeze!
      else rFrame = 7; // cold deadpan cat stare

      const pRainIdx =
        t < 2.1
          ? ((t - 0.85) / 1.25) * 3
          : t < 3.2
            ? 3
            : t < 4.2
              ? 4 + ((t - 3.2) / 1.0) * 2
              : 7;

      const sneezeBounce =
        t >= 3.25 && t < 3.7 ? Math.sin(((t - 3.25) / 0.45) * Math.PI) * 7 * unit : 0;

      drawSmoothSprite(c, this.frames.rabbit_rain, Math.max(0, rFrame), rx, base, 155 * unit, 0.90, {
        squash: this.animRabbit.squash,
        breathPhase: this.animRabbit.breathPhase,
        jumpY: sneezeBounce,
        loop: false,
      });

      if (t < 2.15) {
        drawSmoothSprite(c, this.frames.penguin_rain, Math.max(0, pRainIdx), px, base, 118 * unit, 0.88, {
          squash: this.animPenguin.squash,
          breathPhase: this.animPenguin.breathPhase,
          loop: false,
        });
      } else {
        const handFrame =
          t < 2.65
            ? ((t - 2.15) / 0.5) * 2
            : t < 3.2
              ? 2
              : t < 4.2
                ? 4 + ((t - 3.2) / 1.0) * 2
                : 7;
        drawSmoothSprite(c, this.frames.penguin_rain_hand, Math.max(0, handFrame), px, base, 118 * unit, 0.88, {
          squash: this.animPenguin.squash,
          breathPhase: this.animPenguin.breathPhase,
          jumpY: sneezeBounce,
          loop: false,
        });

        // Elastic umbrella pop-open from behind wing up to raised flipper
        const up = Math.min(1, (t - 2.15) / 0.45);
        const popScale = up < 0.7 ? (up / 0.7) * 1.12 : 1.12 - ((up - 0.7) / 0.3) * 0.12;
        const ux = px + (38 + (1 - up) * -22) * unit;
        const uy = base - (98 - (1 - up) * 30) * unit + sneezeBounce * 0.5;
        prop('umbrella', ux, uy, 88 * unit, Math.max(0.1, popScale), (1 - up) * 0.35);
      }

      // Crisp synchronized sneeze mist & tiny comic "阿嚏！" popup
      if (t >= 3.25 && t < 4.35) {
        const sp = Math.min(1, (t - 3.25) / 0.35);
        c.save();
        c.globalAlpha = t > 4.0 ? Math.max(0, 1 - (t - 4.0) / 0.35) : 1;
        c.fillStyle = 'rgba(255, 250, 236, 0.94)';
        const bx = (rx + px) * 0.5;
        const by = base - 146 * unit;
        c.beginPath();
        c.roundRect(bx - 34 * unit, by - 14 * unit, 68 * unit, 26 * unit, 13 * unit);
        c.fill();
        c.fillStyle = '#2d1c16';
        c.font = `700 ${Math.round(13 * unit)}px "PingFang SC", sans-serif`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('阿嚏！', bx, by);

        // Micro vapor droplets puffing outward
        for (let m = 0; m < 5; m++) {
          const ang = -0.5 + m * 0.25;
          const dist = sp * 28 * unit;
          c.fillStyle = 'rgba(225, 240, 255, 0.65)';
          c.beginPath();
          c.arc(rx - 22 * unit - Math.cos(ang) * dist, base - 72 * unit + Math.sin(ang) * dist, 2.2 * unit, 0, Math.PI * 2);
          c.fill();
        }
        c.restore();
      }
    }

    // 5. Red Piggy distracted by fish & chips (+ 3.0s silent dialogue-free hold after portal closes!)
    const pigX = pose.pigX * w + pigFocus * (-w * 0.04);
    prop('food', pigX - 18 * unit, base - 5 * unit, 46 * unit);
    if (this.beat === 'portal') {
      // Smooth sniff -> notice empty street -> glance back at food -> bewildered stare at empty street
      let pigF = 0;
      if (t < 3.4) pigF = (t * 1.4) % 2;
      else if (t < 4.2) pigF = 2 + ((t - 3.4) / 0.8) * 1.5;
      else if (t < 5.0) pigF = 4 + ((t - 4.2) / 0.8) * 1.5;
      else pigF = 6 + ((t - 5.0) / 1.4);
      drawSmoothSprite(c, this.frames.pig_london, Math.min(7, pigF), pigX, base, 96 * unit, 0.82, {
        breathPhase: this.animPig.breathPhase,
        loop: false,
      });
    } else {
      drawSmoothSprite(c, this.frames.pig_london, (t * 1.5) % 2, pigX, base, 94 * unit, 0.82, {
        breathPhase: this.animPig.breathPhase,
      });
    }

    // 6. 60 FPS Crisp Diagonal Rain Streaks
    c.save();
    c.strokeStyle = 'rgba(198, 222, 242, 0.44)';
    c.lineWidth = 1.4;
    c.lineCap = 'round';
    for (const d of this.raindrops) {
      const dx = d.x * w;
      const dy = d.y * h;
      c.beginPath();
      c.moveTo(dx, dy);
      c.lineTo(dx - d.len * 0.24, dy + d.len);
      c.stroke();
    }
    c.restore();
  }

  public destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resize);
    this.host.querySelector('.v54-london')?.remove();
  }
}
