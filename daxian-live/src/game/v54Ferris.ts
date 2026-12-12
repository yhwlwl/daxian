import { ASSETS } from './assets';
import { drawSmoothSprite, loadV54Frames } from './v54Animator';
import { BroadcastChronicle, LaPostcardData, SunsetKind, V4StoryProgress } from '../types';

type RidePhase = 'boarding' | 'ascent' | 'summit' | 'departure';
interface RideCallbacks {
  onProgressChange: (patch: Partial<V4StoryProgress>) => void;
  onPostcardSaved: (photo: LaPostcardData) => void;
  onComplete: () => void;
}

const FERRIS_FRAME_FOLDERS = [
  'rabbit_walk',
  'penguin_walk',
  'pig_run',
  'rabbit_sit',
  'rabbit_unfold',
  'penguin_sit',
  'penguin_point',
  'pig_sit',
  'pig_window',
  'rabbit_stretch',
  'penguin_stretch',
] as const;

/**
 * V5.4 LA Ferris Wheel (`boarding` -> `ascent` -> `summit` -> `departure`).
 * - Calibrated image-space ramp-into-cabin doorway boarding on `wheel_entry.webp`
 * - Smooth live-badge fade-out
 * - 3-layer parallax arc ascent with moving structural wheel struts
 * - Fixed cabin alignment: Piggy on blue backrest (`h * 0.715`), unfolded talisman cleanly on Daxian's lap
 * - Smooth sunset crossfade & synchronized departure stretch into London match cut
 */
export class V54Ferris {
  private host: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private ui: HTMLElement;
  private signalEl: HTMLElement;
  private progress: V4StoryProgress;
  private chronicle: BroadcastChronicle;
  private cb: RideCallbacks;

  private phase: RidePhase;
  private phaseAge = 0;
  private age = 0;
  private pan = 0;
  private sunsetBlend = 0;
  private pointerX: number | null = null;
  private photo: LaPostcardData | null = null;
  private photoOpen = false;
  private photoStored = true;
  private ascentSecondLine = false;
  private last = 0;
  private raf = 0;
  private destroyed = false;

  private width = 390;
  private height = 844;
  private dpr = 1;

  private coast = new Image();
  private entry = new Image();
  private startView = new Image();
  private portraitView = new Image();
  private overlay = new Image();
  private sunset = new Image();
  private talisman = new Image();
  private frames: Record<string, HTMLImageElement[]> = {};

  constructor(host: HTMLElement, progress: V4StoryProgress, chronicle: BroadcastChronicle, cb: RideCallbacks) {
    this.host = host;
    this.progress = progress;
    this.chronicle = chronicle;
    this.cb = cb;
    this.phase = progress.laV54WheelReached ? 'summit' : 'boarding';
    this.photo = chronicle.laPostcard || null;
    this.sunsetBlend = progress.laV54GuessRevealed ? 1 : 0;

    host.innerHTML = `
      <div class="v54-ride">
        <canvas class="v54-ride-canvas" tabindex="0" aria-label="摩天轮观景"></canvas>
        <div class="v54-coast-signal v54-ride-signal" aria-hidden="true">● 户外直播 · 信号满格</div>
        <div class="v54-ride-ui"></div>
      </div>
    `;
    this.canvas = host.querySelector('.v54-ride-canvas')!;
    const ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Ferris canvas unavailable');
    this.ctx = ctx;
    this.ui = host.querySelector('.v54-ride-ui')!;
    this.signalEl = host.querySelector('.v54-ride-signal')!;

    this.coast.src = './assets/v54/coast.webp';
    this.entry.src = './assets/v54/wheel_entry.webp';
    this.startView.src = './assets/v54/coast_aerial.webp';
    this.portraitView.src = './assets/v54/coast_aerial_portrait.webp';
    this.overlay.src = './assets/v54/wheel_overlay.webp';
    this.sunset.src =
      progress.laSunsetActual === 'peach'
        ? './assets/v54/sunset_red.webp'
        : ASSETS.world.laSunsets[progress.laSunsetActual || 'gold'];

    const last = chronicle.drawnTalismans[chronicle.drawnTalismans.length - 1]?.dataUrl;
    if (last) this.talisman.src = last;
    this.frames = loadV54Frames(FERRIS_FRAME_FOLDERS);

    this.bind();
    this.resize();
    this.renderUi();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  private bind(): void {
    window.addEventListener('resize', this.resize);
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.phase !== 'summit') return;
      this.pointerX = e.clientX;
      this.canvas.setPointerCapture(e.pointerId);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (this.pointerX === null || this.phase !== 'summit') return;
      this.pan = Math.max(-0.15, Math.min(0.15, this.pan + ((e.clientX - this.pointerX) / Math.max(1, this.width)) * 0.14));
      this.pointerX = e.clientX;
    });
    this.canvas.addEventListener('pointerup', () => {
      this.pointerX = null;
    });
    this.canvas.addEventListener('pointercancel', () => {
      this.pointerX = null;
    });
    this.canvas.addEventListener('keydown', (e) => {
      if (this.phase !== 'summit' || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
      e.preventDefault();
      this.pan = Math.max(-0.15, Math.min(0.15, this.pan + (e.key === 'ArrowRight' ? 0.03 : -0.03)));
    });
  }

  private resize = (): void => {
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(1, Math.round(rect.width));
    this.height = Math.max(1, Math.round(rect.height));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
  };

  private setPhase(phase: RidePhase): void {
    this.phase = phase;
    this.phaseAge = 0;
    this.renderUi();
  }

  private loop = (now: number): void => {
    if (this.destroyed) return;
    const elapsedDt = document.hidden ? 0 : Math.min(0.25, Math.max(0, (now - this.last) / 1000));
    const dt = Math.min(0.045, elapsedDt);
    this.last = now;
    this.age += elapsedDt;
    this.phaseAge += elapsedDt;

    if (this.progress.laV54GuessRevealed && this.sunsetBlend < 1) {
      this.sunsetBlend = Math.min(1, this.sunsetBlend + elapsedDt / 1.8);
    }
    void dt;

    // Fade outdoor broadcast badge cleanly during second half of boarding -> hidden aloft
    if (this.phase === 'boarding') {
      const fade = this.phaseAge < 2.0 ? 1 : Math.max(0, 1 - (this.phaseAge - 2.0) / 1.5);
      this.signalEl.style.opacity = fade.toFixed(3);
      this.signalEl.style.display = fade <= 0.01 ? 'none' : '';
    } else {
      this.signalEl.style.display = 'none';
    }

    if (this.phase === 'boarding' && this.phaseAge >= 3.6) {
      this.setPhase('ascent');
    } else if (this.phase === 'ascent' && this.phaseAge >= 4.5 && this.phaseAge < 9 && !this.ascentSecondLine) {
      this.ascentSecondLine = true;
      this.renderUi();
    } else if (this.phase === 'ascent' && this.phaseAge >= 9) {
      this.progress.laV54WheelReached = true;
      this.cb.onProgressChange({ laV54WheelReached: true });
      this.setPhase('summit');
    } else if (this.phase === 'departure' && this.phaseAge >= 3.6) {
      this.progress.laFerrisDone = true;
      this.progress.laV54DepartureReady = true;
      const unit = Math.min(this.width / 390, this.height / 650, 1.7);
      const center = this.width > this.height * 1.2 ? this.width * 0.30 : this.width * 0.52;
      const pose = {
        rabbitX: (center - 100 * unit) / this.width,
        penguinX: (center + 18 * unit) / this.width,
        pigX: (center + 100 * unit) / this.width,
        baselineY: 0.82,
        cameraOffset: this.pan,
        sunset: this.progress.laSunsetActual || 'gold',
      };
      this.progress.laV54PoseSnapshot = pose;
      this.cb.onProgressChange({
        laFerrisDone: true,
        laV54DepartureReady: true,
        laV54PoseSnapshot: pose,
      });
      this.cb.onComplete();
      return;
    }

    this.draw();
    this.raf = requestAnimationFrame(this.loop);
  };

  private cover(img: HTMLImageElement, x: number, y: number, w: number, h: number, zoom = 1, pan = 0): void {
    if (!img.complete || !img.naturalWidth) return;
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight) * zoom;
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    this.ctx.drawImage(img, x + (w - dw) / 2 + pan * w, y + (h - dh) / 2, dw, dh);
  }

  private draw(): void {
    const c = this.ctx;
    const w = this.width;
    const h = this.height;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#a85f4c';
    c.fillRect(0, 0, w, h);

    const unit = Math.min(w / 390, h / 650, 1.7);

    // =========================================================================
    // PHASE 1: BOARDING (Calibrated UV ramp-into-cabin doorway on wheel_entry)
    // =========================================================================
    if (this.phase === 'boarding') {
      const p = Math.min(1, this.phaseAge / 3.6);
      const ease = p * p * (3 - 2 * p);

      if (this.entry.complete && this.entry.naturalWidth) {
        const s = Math.max(w / this.entry.naturalWidth, h / this.entry.naturalHeight);
        const dw = this.entry.naturalWidth * s;
        const dh = this.entry.naturalHeight * s;
        // Smoothly pan toward open blue cabin doorway on the right (u ~ 0.745)
        const panFrac = 0.56 + ease * 0.28;
        const drawX = -Math.max(0, dw - w) * panFrac;
        const drawY = (h - dh) * 0.5;
        c.drawImage(this.entry, drawX, drawY, dw, dh);

        const uv = (u: number, v: number) => ({
          x: drawX + u * dw,
          y: drawY + v * dh,
        });

        // Open doorway clip region (`u: 0.670..0.836, v: 0.20..0.75`) once stepping onto ramp
        const doorTL = uv(0.672, 0.21);
        const doorBR = uv(0.834, 0.745);
        const stride = (this.age * 8.4) % 8;

        const drawBoarder = (
          frames: HTMLImageElement[],
          baseSize: number,
          foot: number,
          delay: number,
          offsetU: number,
          offsetV: number
        ) => {
          const ap = Math.max(0, Math.min(1, (p - delay) / Math.max(0.25, 1 - delay)));
          // First walk along wooden pier deck -> (0.74, 0.79), then climb up metal ramp into doorway -> (0.748, 0.705)
          let u: number;
          let v: number;
          let depthScale = 1;
          let insideClip = false;
          if (ap < 0.58) {
            const q = ap / 0.58;
            u = 0.44 + offsetU + (0.735 + offsetU * 0.35 - (0.44 + offsetU)) * q;
            v = 0.86 + offsetV + (0.785 + offsetV * 0.4 - (0.86 + offsetV)) * q;
          } else {
            const q = (ap - 0.58) / 0.42;
            u = 0.735 + offsetU * 0.35 + (0.752 + offsetU * 0.15 - (0.735 + offsetU * 0.35)) * q;
            v = 0.785 + offsetV * 0.4 - q * (0.08 + offsetV * 0.4);
            depthScale = 1 - q * 0.30;
            insideClip = q > 0.35;
          }
          const pt = uv(u, v);
          const alpha = ap > 0.84 ? Math.max(0.15, 1 - (ap - 0.84) / 0.16) : 1;

          c.save();
          if (insideClip) {
            c.beginPath();
            c.rect(doorTL.x, doorTL.y, doorBR.x - doorTL.x, doorBR.y - doorTL.y);
            c.clip();
          }
          drawSmoothSprite(
            c,
            frames,
            stride,
            pt.x,
            pt.y,
            baseSize * unit * depthScale,
            foot,
            {
              alpha,
              stepBounceAmp: 4.2 * unit * depthScale,
              stridePhase: stride,
              breathPhase: this.age * 2.5,
            }
          );
          c.restore();
        };

        drawBoarder(this.frames.rabbit_walk, 144, 0.97, 0.0, 0.04, -0.01);
        drawBoarder(this.frames.penguin_walk, 108, 0.95, 0.14, -0.04, 0.01);
        drawBoarder(this.frames.pig_run, 92, 0.84, 0.24, -0.10, 0.025);
      } else if (this.coast.complete && this.coast.naturalWidth) {
        this.cover(this.coast, 0, 0, w, h, 1, -0.35);
      }

      if (p > 0.86) {
        const dissolve = (p - 0.86) / 0.14;
        c.save();
        c.fillStyle = `rgba(28, 18, 16, ${dissolve * 0.55})`;
        c.fillRect(0, 0, w, h);
        c.restore();
      }
      return;
    }

    // =========================================================================
    // PHASES 2–4: 3-LAYER ASCENT -> SUMMIT -> DEPARTURE STRETCH
    // =========================================================================
    const t = this.phase === 'ascent' ? Math.min(1, this.phaseAge / 9) : 1;
    const altitude = (1 - Math.cos(Math.PI * t)) / 2;

    // Layer 1 & 2: Receding coast view moving on subtle Ferris wheel circular arc
    const view =
      w < h && this.portraitView.complete && this.portraitView.naturalWidth
        ? this.portraitView
        : this.startView;
    if (view.complete && view.naturalWidth) {
      const zoom = 1.70 - 0.70 * altitude;
      const s = Math.max(w / view.naturalWidth, h / view.naturalHeight) * zoom;
      const dw = view.naturalWidth * s;
      const dh = view.naturalHeight * s;
      const arcPanX = Math.sin(altitude * Math.PI) * 0.045;
      c.drawImage(
        view,
        (w - dw) / 2 + (this.pan + arcPanX) * w,
        (h - dh) * (1 - altitude * 0.54),
        dw,
        dh
      );
    }

    // Smooth sunset crossfade once guessed/revealed (never a harsh 1-frame snap!)
    if (this.sunsetBlend > 0.01 && this.sunset.complete && this.sunset.naturalWidth) {
      c.save();
      c.globalAlpha = this.sunsetBlend;
      this.cover(this.sunset, 0, 0, w, h, 1.03, this.pan);
      c.restore();
    }

    // Layer 3: Subtle exterior wheel structural steel spokes/rim drifting behind cabin glass
    if (this.phase === 'ascent' || this.phase === 'summit') {
      const strutDrift = (this.phase === 'ascent' ? altitude * 95 : Math.sin(this.age * 0.4) * 6) * unit;
      c.save();
      c.strokeStyle = 'rgba(255, 224, 178, 0.22)';
      c.lineWidth = 4 * unit;
      c.beginPath();
      c.moveTo(w * 0.14, -20 + strutDrift);
      c.lineTo(w * 0.36, h * 0.65 + strutDrift);
      c.moveTo(w * 0.86, -20 + strutDrift);
      c.lineTo(w * 0.64, h * 0.65 + strutDrift);
      c.stroke();
      c.restore();
    }

    // Interior Cabin Frame (`wheel_overlay.webp`)
    this.cover(this.overlay, 0, 0, w, h);

    // Subtle cabin sway while riding
    const cabinSwayX = this.phase === 'summit' || this.phase === 'ascent' ? Math.sin(this.age * 0.95) * 1.4 * unit : 0;

    const guessed = this.progress.laSunsetGuess;
    const hit = guessed !== undefined && guessed === this.progress.laSunsetActual;

    const rabbitFrame =
      this.phase === 'departure'
        ? Math.min(7, this.phaseAge * 2.75)
        : this.phase === 'ascent'
          ? Math.min(7, this.phaseAge * 0.85)
          : guessed
            ? hit
              ? 6
              : 7
            : 7;

    const penguinFrame =
      this.phase === 'departure'
        ? Math.min(7, this.phaseAge * 2.75)
        : this.phase === 'ascent'
          ? Math.min(7, this.phaseAge * 0.85)
          : guessed && !hit
            ? 5
            : (this.age * 0.9) % 3;

    const pigFrame =
      this.phase === 'ascent' ? Math.min(7, this.phaseAge * 0.85) : 4 + ((this.age * 1.2) % 4);

    const baseline = w <= h ? h * 0.805 : h * 0.88;
    const piggyY = w <= h ? h * 0.69 : h * 0.715;
    const groupCenter = (w > h * 1.2 ? w * 0.30 : w * 0.52) + cabinSwayX;
    const rabbitX = groupCenter - 98 * unit;
    const penguinX = groupCenter + 18 * unit;
    const pigX = groupCenter + 96 * unit;

    const stretchEase =
      this.phase === 'departure'
        ? Math.sin(Math.min(1, this.phaseAge / 2.2) * Math.PI * 0.5) * 0.04
        : 0;

    // 1) Piggy first (behind backrest gripping brass rail — NEVER floating over outside balloons!)
    drawSmoothSprite(
      c,
      this.frames[this.phase === 'departure' ? 'pig_sit' : 'pig_window'],
      this.phase === 'departure' ? 0 : pigFrame,
      pigX,
      this.phase === 'departure' ? baseline : piggyY,
      92 * unit,
      0.82,
      {
        breathPhase: this.age * 2.4 + 2.1,
        drawShadow: this.phase === 'departure',
        loop: this.phase === 'summit',
      },
      this.frames.pig_run
    );

    // 2) Daxian sitting with lap talisman
    drawSmoothSprite(
      c,
      this.frames[
        this.phase === 'departure'
          ? 'rabbit_stretch'
          : this.phase === 'ascent' || !guessed
            ? 'rabbit_unfold'
            : 'rabbit_sit'
      ],
      rabbitFrame,
      rabbitX,
      baseline,
      154 * unit,
      0.90,
      {
        breathPhase: this.age * 2.4,
        scaleY: 1 + stretchEase,
        scaleX: 1 - stretchEase * 0.45,
        drawShadow: false,
        loop: false,
      },
      this.frames.rabbit_walk
    );

    // 3) Tan Penguin sitting beside her
    drawSmoothSprite(
      c,
      this.frames[
        this.phase === 'departure'
          ? 'penguin_stretch'
          : this.phase === 'ascent'
            ? 'penguin_point'
            : 'penguin_sit'
      ],
      penguinFrame,
      penguinX,
      baseline,
      118 * unit,
      0.88,
      {
        breathPhase: this.age * 2.4 + 1.1,
        scaleY: 1 + stretchEase,
        scaleX: 1 - stretchEase * 0.45,
        drawShadow: false,
        loop: this.phase === 'summit' && !(guessed && !hit),
      },
      this.frames.penguin_walk
    );

    // 4) Real drawn talisman unfolded neatly on Daxian's LAP (`baseline - 43 -> -28 * unit`, NEVER over mouth/face!)
    if (this.phase !== 'departure') {
      const unfold = this.phase === 'ascent' ? Math.max(0, Math.min(1, (this.phaseAge - 1.5) / 2.5)) : 1;
      const tx = rabbitX + (8 + 10 * unfold) * unit;
      const ty = baseline - (43 - 15 * unfold) * unit;
      const tw = (18 + 6 * unfold) * unit;
      const th = (28 + 8 * unfold) * unit;
      c.save();
      c.translate(tx, ty);
      c.rotate(0.16);
      if (this.talisman.complete && this.talisman.naturalWidth) {
        c.drawImage(this.talisman, -tw / 2, -th / 2, tw, th);
      } else {
        c.fillStyle = '#f3d481';
        c.fillRect(-tw / 2, -th / 2, tw, th);
      }
      if (this.progress.laTalismanOutcome === 'hotdog_sauce' || this.progress.laV54FlightAccidents?.ketchup) {
        c.fillStyle = '#c93121';
        c.beginPath();
        c.ellipse(tw * 0.25, th * 0.27, 4 * unit, 3 * unit, 0.3, 0, Math.PI * 2);
        c.fill();
      }
      if (this.progress.laTalismanOutcome === 'balloon_chaos' || this.progress.laV54FlightAccidents?.balloon) {
        for (let i = 0; i < 4; i++) {
          c.fillStyle = ['#ffce4a', '#e95e77', '#75caca', '#f2f2ed'][i];
          c.fillRect(-tw * 0.35 + i * 4 * unit, th * 0.25, 2 * unit, 3 * unit);
        }
      }
      if (this.progress.laTalismanOutcome === 'caught_clean') {
        c.strokeStyle = '#c99f48';
        c.lineWidth = unit;
        c.beginPath();
        c.moveTo(tw * 0.12, -th * 0.5);
        c.lineTo(tw * 0.48, -th * 0.3);
        c.stroke();
      }
      c.restore();
    } else if (this.phaseAge > 3.15) {
      // Brief pre-teleport golden glint before match-cut to London
      const glowA = Math.min(0.45, ((this.phaseAge - 3.15) / 0.45) * 0.45);
      c.save();
      c.fillStyle = `rgba(255, 224, 155, ${glowA})`;
      c.fillRect(0, 0, w, h);
      c.restore();
    }
  }

  private renderUi(): void {
    if (this.phase === 'boarding' || this.phase === 'ascent') {
      const line =
        this.phase === 'boarding'
          ? '<p class="v55-line"><strong>大仙：</strong>呼，追完符正好歇会儿。</p>'
          : this.ascentSecondLine
            ? '<p class="v55-line"><strong>大仙：</strong>刚那阵风刮得还挺值，视野真好。</p>'
            : '<p class="v55-line"><strong>谭企鹅：</strong>你看，刚卖热狗那个摊就剩这么一丁点了。</p>';
      this.ui.innerHTML = `<div class="v54-ride-note">${line}</div>`;
      return;
    }
    if (this.phase === 'departure') {
      this.ui.innerHTML = '<div class="v54-ride-note"><p class="v55-line"><strong>大仙：</strong>太阳都下班了。谭大师，这回能把我们送到瑞士了吧？</p></div>';
      return;
    }
    if (this.photoOpen && this.photo) {
      this.ui.innerHTML = `
        <div class="v54-photo-preview">
          <img src="${this.photo.dataUrl}" alt="刚刚拍下的洛杉矶合照"/>
          <div>
            ${this.photoStored ? '' : '<span class="v54-photo-warning">本机存储空间不足，建议先点「保存照片」下载到本地。</span>'}
            <button type="button" id="v54PhotoAgain">重拍</button>
            <a href="${this.photo.dataUrl}" download="daxian-los-angeles.jpg">保存照片</a>
            <button type="button" id="v54PhotoClose">继续赏景</button>
          </div>
        </div>
      `;
      this.ui.querySelector('#v54PhotoClose')?.addEventListener('click', () => {
        this.photoOpen = false;
        this.renderUi();
      });
      this.ui.querySelector('#v54PhotoAgain')?.addEventListener('click', () => {
        this.photoOpen = false;
        this.capturePhoto();
      });
      return;
    }

    const actions = `<div class="v54-ride-actions"><button type="button" class="v54-ride-secondary" id="v54Photo">${this.photo ? '再拍一张' : '拍张合照'}</button><button type="button" class="v54-ride-cta" id="v54Depart">准备出发去瑞士</button></div>`;
    if (!this.progress.laV54GuessRevealed) {
      this.ui.innerHTML = `
        <div class="v54-ride-panel">
          <p class="v55-line"><strong>大仙：</strong>太阳再落一点，你猜今晚这晚霞最后会烧成什么颜色？</p>
          <div class="v54-ride-choices">
            <button type="button" class="v54-ride-choice" data-guess="gold">暖橘金</button>
            <button type="button" class="v54-ride-choice" data-guess="violet">粉紫霞</button>
            <button type="button" class="v54-ride-choice" data-guess="peach">火烧红</button>
          </div>
          <button type="button" class="v54-ride-text" id="v54NoGuess">不猜了，先看会儿晚霞</button>
          ${actions}
        </div>
      `;
      this.ui.querySelectorAll<HTMLElement>('[data-guess]').forEach((button) =>
        button.addEventListener('click', () => this.reveal(button.dataset.guess as SunsetKind))
      );
      this.ui.querySelector('#v54NoGuess')?.addEventListener('click', () => this.reveal());
    } else {
      const guess = this.progress.laSunsetGuess;
      const hit = guess !== undefined && guess === this.progress.laSunsetActual;
      const line =
        guess === undefined
          ? '<p class="v55-line">想坐多久都可以。</p>'
          : hit
            ? '<p class="v55-line"><strong>大仙：</strong>这还用算？本仙看天吃饭的。</p><p class="v55-line"><strong>谭企鹅：</strong>行行行，算你蒙得准。</p>'
            : '<p class="v55-line"><strong>大仙：</strong>太平洋有时差，卦象延迟了。</p><p class="v55-line"><strong>谭企鹅：</strong>行，你说延迟就延迟。</p>';
      this.ui.innerHTML = `<div class="v54-ride-panel">${line}${actions}</div>`;
    }

    this.ui.querySelector('#v54Photo')?.addEventListener('click', () => this.capturePhoto());
    this.ui.querySelector('#v54Depart')?.addEventListener('click', () => {
      if (!this.progress.laV54GuessRevealed) this.reveal();
      this.setPhase('departure');
    });
  }

  private reveal(guess?: SunsetKind): void {
    this.progress.laV54GuessRevealed = true;
    this.progress.laSunsetGuess = guess;
    this.cb.onProgressChange({ laV54GuessRevealed: true, laSunsetGuess: guess });
    this.renderUi();
  }

  private capturePhoto(): void {
    if (!this.progress.laV54GuessRevealed) this.reveal();
    this.sunsetBlend = 1;
    this.draw();
    const scale = Math.min(664 / this.canvas.width, 1000 / this.canvas.height);
    const photoW = Math.round(this.canvas.width * scale);
    const photoH = Math.round(this.canvas.height * scale);
    const paper = document.createElement('canvas');
    paper.width = photoW + 56;
    paper.height = photoH + 100;
    const c = paper.getContext('2d', { willReadFrequently: true });
    if (!c) return;
    c.fillStyle = '#fffaf0';
    c.fillRect(0, 0, paper.width, paper.height);
    c.drawImage(this.canvas, 0, 0, this.canvas.width, this.canvas.height, 28, 28, photoW, photoH);
    c.fillStyle = '#60483c';
    c.font = '600 18px sans-serif';
    c.fillText('LOS ANGELES · 2026', 30, photoH + 68);
    const actual = this.progress.laSunsetActual || 'gold';
    const guessed = this.progress.laSunsetGuess;
    const dataUrl = paper.toDataURL('image/jpeg', 0.86);
    const photo: LaPostcardData = {
      dataUrl,
      sunsetActual: actual,
      sunsetGuessed: guessed,
      hit: guessed === undefined ? undefined : guessed === actual,
      caption: '洛杉矶 · 摩天轮',
      createdAt: Date.now(),
      talismanOutcome: this.progress.laTalismanOutcome,
      expression: guessed === undefined ? 'relaxed' : guessed === actual ? 'pleased' : 'excuse',
      pigPose: 4 + Math.floor(this.age / 1.7) % 4,
      cameraOffset: this.pan,
    };
    this.photo = photo;
    this.chronicle.laPostcard = photo;
    this.cb.onPostcardSaved(photo);
    try {
      const saved = JSON.parse(localStorage.getItem(new URLSearchParams(location.search).get('debug')==='1'?'daxian_test_v58':'daxian_2026_live_save_v4') || 'null');
      this.photoStored = saved?.chronicle?.laPostcard?.createdAt === photo.createdAt;
    } catch {
      this.photoStored = false;
    }
    this.photoOpen = true;
    this.renderUi();
  }

  public destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resize);
    this.host.querySelector('.v54-ride')?.remove();
  }
}
