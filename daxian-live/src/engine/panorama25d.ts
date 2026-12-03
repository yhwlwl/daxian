import { ASSETS } from '../game/assets';

export interface PanoHotspot {
  id: string;
  /** World horizontal coordinate in 0..1 normalized across the panoramic world width */
  worldX: number;
  /** Vertical anchor in 0..1 of viewport height for the floating marker */
  markerY: number;
  icon: string;
  label: string;
  done?: boolean;
  highlight?: boolean;
  hidden?: boolean;
}

export interface PanoAmbientOptions {
  bgUrl: string;
  fallbackBgUrl?: string;
  /** World width multiplier relative to canvas viewport width (default 2.15) */
  worldWidthRatio?: number;
  /** Walkable floor Y in 0..1 of canvas height (default 0.80) */
  floorY?: number;
  /** Ambient particle theme */
  theme: 'beach' | 'snow' | 'cabin';
  /** Initial normalized X for Daxian (0..1) */
  initialX?: number;
  /** Optional tint overlay rgba */
  tintOverlay?: string;
  /** Show Red Piggy companion walking behind Daxian once rescued */
  piggyFollower?: boolean;
}

interface AmbientParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  kind: 'snow' | 'sparkle' | 'dust' | 'seagull' | 'footprint' | 'ember';
  phase: number;
}

/**
 * Reusable 2.5D Horizontal Panoramic Scroll + Tap-to-Walk Engine (Milestone 2).
 *
 * Powers Act 2 (LA Boardwalk), Act 3 (Swiss Christmas Market), and any horizontal
 * 2.5D panoramic scene on mobile portrait (390x844):
 * - Smooth finger-drag camera panning with inertia + automatic gentle follow when walking
 * - Tap anywhere on the ground OR tap any interactive hotspot pill to hop-walk Daxian there
 * - Renders high-craft Pixar 3D cutout `daxian_traveler.png` with squash-and-stretch hop,
 *   ground shadow, directional flip, and live speech bubble
 * - Renders Tan Daoyou companion following smoothly (swappable sprite or framed 3D portrait token)
 */
export class Panorama25DEngine {
  private container: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private markerLayer: HTMLElement;
  private speechLayer: HTMLElement;
  private panLeftBtn: HTMLButtonElement;
  private panRightBtn: HTMLButtonElement;

  private opts: PanoAmbientOptions;
  private hotspots: PanoHotspot[] = [];
  private bgImg: HTMLImageElement | null = null;
  private daxianImg: HTMLImageElement | null = null;
  private tanImg: HTMLImageElement | null = null;
  private piggyImg: HTMLImageElement | null = null;

  private rafId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private width = 390;
  private height = 600;
  private dpr = 2;

  // World & camera state (all horizontal world coordinates in 0..1 normalized!)
  private worldWidth = 840;
  private cameraX = 0; // pixel offset 0..(worldWidth - width)
  private cameraTargetX = 0;
  private cameraVelX = 0;
  private manualCameraUntil = 0;

  // Daxian character physics
  private daxianX = 0.22; // 0..1
  private daxianTargetX = 0.22;
  private daxianFacing: 1 | -1 = 1;
  private daxianHopPhase = 0;
  private daxianWalking = false;
  private crashTimer = 0;
  private crashKind: 'sand' | 'snow' = 'sand';
  private pendingHotspotId: string | null = null;

  // Companion followers
  private tanX = 0.14;
  private piggyX = 0.08;

  // Speech bubbles (rendered cleanly in stacked HTML layer above characters, zero collisions!)
  private daxianSpeech = '';
  private daxianSpeechUntil = 0;
  private tanSpeech = '';
  private tanSpeechUntil = 0;
  private lastSpeechKey = '';

  // Drag vs tap tracking
  private pointerDown = false;
  private pointerId = -1;
  private startClientX = 0;
  private startClientY = 0;
  private lastClientX = 0;
  private draggedDist = 0;

  // Ambient & FX particles
  private particles: AmbientParticle[] = [];
  private footprints: Array<{ wx: number; y: number; alpha: number }> = [];
  private destroyed = false;

  public onHotspotArrive?: (spot: PanoHotspot) => void;
  public onGroundTap?: (worldX: number) => void;
  public onPositionChange?: (worldX: number) => void;

  constructor(container: HTMLElement, opts: PanoAmbientOptions) {
    this.container = container;
    this.opts = opts;
    this.daxianX = opts.initialX ?? 0.22;
    this.daxianTargetX = this.daxianX;
    this.tanX = Math.max(0.06, this.daxianX - 0.09);
    this.piggyX = Math.max(0.04, this.daxianX - 0.15);

    this.container.classList.add('pano25-host');
    this.container.innerHTML = `
      <canvas class="pano25-canvas"></canvas>
      <div class="pano25-markers"></div>
      <div class="pano25-speech-layer"></div>
      <button type="button" class="pano25-pan-btn left hidden" aria-label="向左看">‹</button>
      <button type="button" class="pano25-pan-btn right hidden" aria-label="向右看">›</button>
    `;
    this.canvas = this.container.querySelector('.pano25-canvas') as HTMLCanvasElement;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Panorama25D 2D context unavailable');
    this.ctx = ctx;
    this.markerLayer = this.container.querySelector('.pano25-markers') as HTMLElement;
    this.speechLayer = this.container.querySelector('.pano25-speech-layer') as HTMLElement;
    this.panLeftBtn = this.container.querySelector('.pano25-pan-btn.left') as HTMLButtonElement;
    this.panRightBtn = this.container.querySelector('.pano25-pan-btn.right') as HTMLButtonElement;

    this.loadImages();
    this.resize();
    this.centerCameraOn(this.daxianX, true);
    this.seedAmbientParticles();
    this.bindEvents();
    this.start();
  }

  private loadImages(): void {
    const load = (url: string | null | undefined, onDone: (im: HTMLImageElement) => void, fallback?: string) => {
      if (!url) {
        if (fallback) load(fallback, onDone);
        return;
      }
      const im = new Image();
      im.onload = () => onDone(im);
      im.onerror = () => {
        if (fallback && fallback !== url) load(fallback, onDone);
      };
      im.src = url;
    };

    load(this.opts.bgUrl, (im) => (this.bgImg = im), this.opts.fallbackBgUrl);
    load(ASSETS.daxian.traveler, (im) => (this.daxianImg = im), ASSETS.daxian.avatar);
    load(ASSETS.tan.travelerSprite || ASSETS.tan.studyPortrait, (im) => (this.tanImg = im));
    load('./assets/prop_piggy_red.png', (im) => (this.piggyImg = im));
  }

  public setBackground(url: string, tintOverlay?: string): void {
    this.opts.bgUrl = url;
    if (tintOverlay !== undefined) this.opts.tintOverlay = tintOverlay;
    const im = new Image();
    im.onload = () => {
      this.bgImg = im;
    };
    im.src = url;
  }

  public setPiggyFollower(enabled: boolean): void {
    this.opts.piggyFollower = enabled;
  }

  public setHotspots(spots: PanoHotspot[]): void {
    this.hotspots = spots.map((s) => ({ ...s }));
    this.rebuildMarkerDOM();
  }

  public getDaxianX(): number {
    return this.daxianX;
  }

  public speakDaxian(text: string, durationSec = 3.2): void {
    this.daxianSpeech = text;
    this.daxianSpeechUntil = performance.now() + durationSec * 1000;
  }

  public speakTan(text: string, durationSec = 3.6): void {
    this.tanSpeech = text;
    this.tanSpeechUntil = performance.now() + durationSec * 1000;
  }

  public triggerCrashLand(kind: 'sand' | 'snow'): void {
    this.crashKind = kind;
    this.crashTimer = 1.25;
    const floorY = this.height * (this.opts.floorY ?? 0.8);
    const px = this.daxianX * this.worldWidth;
    for (let i = 0; i < 24; i++) {
      const ang = -Math.PI * Math.random();
      const spd = 45 + Math.random() * 140;
      this.particles.push({
        x: px + (Math.random() - 0.5) * 28,
        y: floorY - 6,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        size: 3 + Math.random() * 5,
        alpha: 0.92,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.55,
        kind: kind === 'sand' ? 'dust' : 'snow',
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  public spawnSeagullsBurst(worldX: number): void {
    const px = worldX * this.worldWidth;
    const baseY = this.height * 0.52;
    for (let i = 0; i < 6; i++) {
      this.particles.push({
        x: px + (Math.random() - 0.5) * 60,
        y: baseY + (Math.random() - 0.5) * 35,
        vx: (i % 2 === 0 ? 1 : -1) * (65 + Math.random() * 60),
        vy: -(55 + Math.random() * 45),
        size: 9 + Math.random() * 5,
        alpha: 1,
        life: 0,
        maxLife: 2.2 + Math.random() * 0.8,
        kind: 'seagull',
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  public spawnSparkleBurst(worldX: number, yRatio = 0.62, count = 16): void {
    const px = worldX * this.worldWidth;
    const py = this.height * yRatio;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 25 + Math.random() * 85;
      this.particles.push({
        x: px,
        y: py,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 20,
        size: 2.5 + Math.random() * 3.5,
        alpha: 1,
        life: 0,
        maxLife: 0.7 + Math.random() * 0.6,
        kind: 'sparkle',
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  public walkTo(worldX: number, hotspotId: string | null = null): void {
    const clamped = Math.max(0.07, Math.min(0.93, worldX));
    this.daxianTargetX = clamped;
    this.pendingHotspotId = hotspotId;
    this.manualCameraUntil = 0;
    if (Math.abs(clamped - this.daxianX) > 0.008) {
      this.daxianFacing = clamped >= this.daxianX ? 1 : -1;
      this.daxianWalking = true;
    } else if (hotspotId) {
      const spot = this.hotspots.find((h) => h.id === hotspotId);
      this.pendingHotspotId = null;
      if (spot) this.onHotspotArrive?.(spot);
    }
  }

  public panBy(deltaPx: number): void {
    const maxCam = Math.max(0, this.worldWidth - this.width);
    this.cameraX = Math.max(0, Math.min(maxCam, this.cameraX + deltaPx));
    this.cameraTargetX = this.cameraX;
    this.cameraVelX = 0;
    this.manualCameraUntil = performance.now() + 3400;
  }

  public centerCameraOn(worldX: number, instant = false): void {
    const maxCam = Math.max(0, this.worldWidth - this.width);
    const target = Math.max(0, Math.min(maxCam, worldX * this.worldWidth - this.width * 0.5));
    this.cameraTargetX = target;
    if (instant) {
      this.cameraX = target;
      this.cameraVelX = 0;
    }
  }

  private resize = (): void => {
    if (this.destroyed) return;
    const rect = this.container.getBoundingClientRect();
    this.width = Math.max(300, Math.round(rect.width || 390));
    this.height = Math.max(300, Math.round(rect.height || 620));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);

    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    const ratio = this.opts.worldWidthRatio ?? 2.15;
    this.worldWidth = Math.round(this.width * ratio);
    const maxCam = Math.max(0, this.worldWidth - this.width);
    this.cameraX = Math.max(0, Math.min(maxCam, this.cameraX));
    this.cameraTargetX = Math.max(0, Math.min(maxCam, this.cameraTargetX));

    // Anchor HTML speech dock safely ABOVE Daxian's ears and BELOW the top hotspot band
    const floorRatio = this.opts.floorY ?? 0.84;
    const bottomPx = Math.round(this.height * (1 - floorRatio) + 136);
    this.speechLayer.style.bottom = `${bottomPx}px`;
  };

  private seedAmbientParticles(): void {
    const count = this.opts.theme === 'snow' ? 46 : this.opts.theme === 'beach' ? 22 : 16;
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: Math.random() * this.worldWidth,
        y: Math.random() * this.height,
        vx: this.opts.theme === 'snow' ? -8 + Math.random() * 16 : 6 + Math.random() * 10,
        vy: this.opts.theme === 'snow' ? 18 + Math.random() * 28 : -5 - Math.random() * 8,
        size: this.opts.theme === 'snow' ? 1.8 + Math.random() * 3.2 : 1.5 + Math.random() * 2.4,
        alpha: 0.35 + Math.random() * 0.55,
        life: 0,
        maxLife: 999999,
        kind: this.opts.theme === 'snow' ? 'snow' : this.opts.theme === 'cabin' ? 'ember' : 'sparkle',
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private rebuildMarkerDOM(): void {
    this.markerLayer.innerHTML = this.hotspots
      .filter((s) => !s.hidden)
      .map(
        (s) => `
          <button
            type="button"
            class="pano25-pin${s.done ? ' is-done' : ''}${s.highlight ? ' is-highlight' : ''}"
            data-spot-id="${s.id}"
          >
            <span class="p25-ico">${s.icon}</span>
            <span class="p25-lbl">${s.label}</span>
            ${s.done ? '<span class="p25-check">✓</span>' : ''}
          </button>
        `
      )
      .join('');

    this.markerLayer.querySelectorAll('.pano25-pin').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => e.stopPropagation());
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = (btn as HTMLElement).dataset.spotId || '';
        const spot = this.hotspots.find((h) => h.id === id);
        if (spot) {
          this.walkTo(spot.worldX, spot.id);
        }
      });
    });
    this.syncMarkerPositions();
  }

  private syncMarkerPositions(): void {
    const pins = this.markerLayer.querySelectorAll('.pano25-pin');
    pins.forEach((el) => {
      const htmlEl = el as HTMLElement;
      const id = htmlEl.dataset.spotId;
      const spot = this.hotspots.find((h) => h.id === id);
      if (!spot) return;
      const screenX = spot.worldX * this.worldWidth - this.cameraX;
      const screenY = spot.markerY * this.height;
      const visible = screenX >= -70 && screenX <= this.width + 70;
      htmlEl.style.display = visible ? 'inline-flex' : 'none';
      if (visible) {
        htmlEl.style.transform = `translate3d(${screenX.toFixed(1)}px, ${screenY.toFixed(1)}px, 0) translate(-50%, -50%)`;
      }
    });

    const maxCam = Math.max(0, this.worldWidth - this.width);
    this.panLeftBtn.classList.toggle('hidden', this.cameraX <= 16);
    this.panRightBtn.classList.toggle('hidden', this.cameraX >= maxCam - 16);
  }

  private syncSpeechDOM(now: number): void {
    const dax = this.daxianSpeech && now < this.daxianSpeechUntil ? this.daxianSpeech : '';
    const tan = this.tanSpeech && now < this.tanSpeechUntil ? this.tanSpeech : '';
    const key = `${dax}|||${tan}`;
    if (key === this.lastSpeechKey) return;
    this.lastSpeechKey = key;

    const escape = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    let html = '';
    if (dax) {
      html += `<div class="pano25-speech-pill daxian"><b>大仙：</b>${escape(dax)}</div>`;
    }
    if (tan) {
      html += `<div class="pano25-speech-pill tan"><b>谭道友：</b>${escape(tan)}</div>`;
    }
    this.speechLayer.innerHTML = html;
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.resize);

    this.panLeftBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.panRightBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.panLeftBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.panBy(-Math.round(this.width * 0.58));
    });
    this.panRightBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.panBy(Math.round(this.width * 0.58));
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      this.pointerDown = true;
      this.pointerId = e.pointerId;
      this.startClientX = e.clientX;
      this.startClientY = e.clientY;
      this.lastClientX = e.clientX;
      this.draggedDist = 0;
      this.cameraVelX = 0;
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        // ignore synthetic capture failure
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.pointerDown || e.pointerId !== this.pointerId) return;
      const dx = e.clientX - this.lastClientX;
      this.lastClientX = e.clientX;
      this.draggedDist += Math.abs(dx) + Math.abs(e.clientY - this.startClientY) * 0.1;

      if (this.draggedDist > 7) {
        const maxCam = Math.max(0, this.worldWidth - this.width);
        this.cameraX = Math.max(0, Math.min(maxCam, this.cameraX - dx * 1.12));
        this.cameraTargetX = this.cameraX;
        this.cameraVelX = -dx * 14;
        this.manualCameraUntil = performance.now() + 2600;
      }
    });

    const onUp = (e: PointerEvent) => {
      if (!this.pointerDown || e.pointerId !== this.pointerId) return;
      this.pointerDown = false;
      if (this.draggedDist < 12) {
        const rect = this.canvas.getBoundingClientRect();
        const localX = e.clientX - rect.left;
        const worldX = (localX + this.cameraX) / this.worldWidth;
        this.walkTo(worldX, null);
        this.onGroundTap?.(worldX);
      }
    };

    this.canvas.addEventListener('pointerup', onUp);
    this.canvas.addEventListener('pointercancel', onUp);
  }

  private start(): void {
    this.lastTime = performance.now();
    const loop = (now: number) => {
      if (this.destroyed) return;
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;
      this.elapsed += dt;
      this.update(dt, now);
      this.render();
      this.syncMarkerPositions();
      this.syncSpeechDOM(now);
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  private update(dt: number, now: number): void {
    if (this.crashTimer > 0) {
      this.crashTimer = Math.max(0, this.crashTimer - dt);
    }

    // Daxian hop-walk movement
    const dx = this.daxianTargetX - this.daxianX;
    if (Math.abs(dx) > 0.004) {
      const speed = 0.28; // world units / sec
      const step = Math.sign(dx) * Math.min(Math.abs(dx), speed * dt);
      this.daxianX += step;
      this.daxianFacing = dx >= 0 ? 1 : -1;
      this.daxianWalking = true;
      this.daxianHopPhase += dt * 11.5;

      // Drop gentle footprints on beach or snow
      if (Math.random() < dt * 7.5 && (this.opts.theme === 'beach' || this.opts.theme === 'snow')) {
        this.footprints.push({
          wx: this.daxianX * this.worldWidth,
          y: this.height * (this.opts.floorY ?? 0.8) + 4,
          alpha: 0.5,
        });
        if (this.footprints.length > 22) this.footprints.shift();
      }
    } else if (this.daxianWalking) {
      this.daxianX = this.daxianTargetX;
      this.daxianWalking = false;
      this.daxianHopPhase = 0;
      this.onPositionChange?.(this.daxianX);
      if (this.pendingHotspotId) {
        const spot = this.hotspots.find((h) => h.id === this.pendingHotspotId);
        this.pendingHotspotId = null;
        if (spot) this.onHotspotArrive?.(spot);
      }
    }

    // Tan companion follows smoothly behind Daxian
    const tanDesiredX = Math.max(0.05, Math.min(0.95, this.daxianX - this.daxianFacing * 0.088));
    this.tanX += (tanDesiredX - this.tanX) * Math.min(1, dt * 3.8);

    if (this.opts.piggyFollower) {
      const pigDesiredX = Math.max(0.04, Math.min(0.96, this.tanX - this.daxianFacing * 0.068));
      this.piggyX += (pigDesiredX - this.piggyX) * Math.min(1, dt * 3.1);
    }

    // Camera inertia & auto-follow
    const maxCam = Math.max(0, this.worldWidth - this.width);
    if (!this.pointerDown) {
      if (now < this.manualCameraUntil) {
        this.cameraX = Math.max(0, Math.min(maxCam, this.cameraX + this.cameraVelX * dt));
        this.cameraVelX *= Math.pow(0.08, dt);
      } else {
        const target = Math.max(0, Math.min(maxCam, this.daxianX * this.worldWidth - this.width * 0.5));
        this.cameraX += (target - this.cameraX) * Math.min(1, dt * 4.2);
      }
    }

    // Update footprints fade
    for (let i = this.footprints.length - 1; i >= 0; i--) {
      this.footprints[i].alpha -= dt * 0.14;
      if (this.footprints[i].alpha <= 0) this.footprints.splice(i, 1);
    }

    // Update ambient & burst particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life > p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.kind === 'dust') {
        p.vy += 260 * dt;
      }
      p.x += p.vx * dt + (p.kind === 'snow' ? Math.sin(this.elapsed * 1.6 + p.phase) * 14 * dt : 0);
      p.y += p.vy * dt;

      if (p.maxLife > 1000) {
        if (p.y > this.height + 12) p.y = -10;
        if (p.y < -12) p.y = this.height + 10;
        if (p.x > this.worldWidth + 12) p.x = -10;
        if (p.x < -12) p.x = this.worldWidth + 10;
      }
    }
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.clearRect(0, 0, this.width, this.height);

    // 1. Background panoramic artwork (clean cover-fit across scrollable worldWidth!)
    if (this.bgImg && this.bgImg.complete && this.bgImg.naturalWidth > 0) {
      const scale = Math.max(this.worldWidth / this.bgImg.naturalWidth, this.height / this.bgImg.naturalHeight);
      const dw = this.bgImg.naturalWidth * scale;
      const dh = this.bgImg.naturalHeight * scale;
      const dx = -this.cameraX + (this.worldWidth - dw) * 0.5;
      const dy = (this.height - dh) * 0.45;
      ctx.drawImage(this.bgImg, dx, dy, dw, dh);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, this.height);
      grad.addColorStop(0, this.opts.theme === 'beach' ? '#2c1e38' : '#121c30');
      grad.addColorStop(1, this.opts.theme === 'beach' ? '#c87344' : '#263854');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    if (this.opts.tintOverlay) {
      ctx.fillStyle = this.opts.tintOverlay;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    // Subtle bottom ground vignette so characters & UI stand out cleanly
    const floorGrad = ctx.createLinearGradient(0, this.height * 0.62, 0, this.height);
    floorGrad.addColorStop(0, 'rgba(12, 8, 8, 0)');
    floorGrad.addColorStop(1, 'rgba(12, 8, 8, 0.52)');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, this.height * 0.62, this.width, this.height * 0.38);

    const floorY = this.height * (this.opts.floorY ?? 0.84);

    // 2. Footprints on sand/snow
    for (const fp of this.footprints) {
      const sx = fp.wx - this.cameraX;
      if (sx < -20 || sx > this.width + 20) continue;
      ctx.fillStyle =
        this.opts.theme === 'snow'
          ? `rgba(180, 210, 240, ${fp.alpha * 0.45})`
          : `rgba(88, 52, 24, ${fp.alpha * 0.48})`;
      ctx.beginPath();
      ctx.ellipse(sx, fp.y, 7, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Red Piggy companion (if rescued!)
    if (this.opts.piggyFollower && this.piggyImg && this.piggyImg.complete) {
      const px = this.piggyX * this.worldWidth - this.cameraX;
      const bounce = Math.abs(Math.sin(this.elapsed * 5.2)) * (this.daxianWalking ? 8 : 2.5);
      const pw = 44;
      const ph = 44;
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(px, floorY + 2, 16, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.drawImage(this.piggyImg, px - pw * 0.5, floorY - ph + 4 - bounce, pw, ph);
    }

    // 4. Tan Daoyou companion (swappable sprite or high-craft warm-gold 3D cameo badge!)
    this.renderTanCompanion(ctx, floorY);

    // 5. Daxian Traveler 3D Cutout Sprite (with hop-walk & crash-land tilt!)
    this.renderDaxian(ctx, floorY);

    // 6. Ambient snow / sparkles / seagulls / landing dust
    for (const p of this.particles) {
      const sx = p.x - this.cameraX;
      if (sx < -40 || sx > this.width + 40) continue;
      const fade = p.maxLife > 1000 ? 1 : Math.max(0, 1 - p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = p.alpha * fade;
      if (p.kind === 'seagull') {
        const wing = Math.sin(this.elapsed * 14 + p.phase) * 6;
        ctx.strokeStyle = '#fff9f0';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx - p.size, p.y - wing);
        ctx.quadraticCurveTo(sx - p.size * 0.35, p.y - 5, sx, p.y);
        ctx.quadraticCurveTo(sx + p.size * 0.35, p.y - 5, sx + p.size, p.y - wing);
        ctx.stroke();
      } else if (p.kind === 'snow') {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(sx, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'dust') {
        ctx.fillStyle = this.crashKind === 'sand' ? '#f3cf96' : '#eef6ff';
        ctx.beginPath();
        ctx.arc(sx, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = p.kind === 'ember' ? '#ffb347' : '#ffe699';
        ctx.beginPath();
        ctx.arc(sx, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  private renderDaxian(ctx: CanvasRenderingContext2D, floorY: number): void {
    const sx = this.daxianX * this.worldWidth - this.cameraX;
    const hop = this.daxianWalking ? Math.abs(Math.sin(this.daxianHopPhase)) * 13 : Math.sin(this.elapsed * 2.4) * 2;
    const squash = this.daxianWalking ? 1 + Math.sin(this.daxianHopPhase * 2) * 0.035 : 1;

    // Ground contact shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.ellipse(sx, floorY + 3, Math.max(16, 26 - hop * 0.45), 7, 0, 0, Math.PI * 2);
    ctx.fill();

    const drawH = 122;
    const drawW = this.daxianImg && this.daxianImg.naturalHeight > 0
      ? (this.daxianImg.naturalWidth / this.daxianImg.naturalHeight) * drawH
      : 72;

    ctx.save();
    ctx.translate(sx, floorY - hop);
    if (this.crashTimer > 0) {
      const k = this.crashTimer / 1.25;
      const tilt = Math.sin(k * Math.PI) * 0.48;
      ctx.rotate(tilt);
      ctx.translate(0, Math.sin(k * Math.PI) * 14);
    }
    ctx.scale(this.daxianFacing * (2 - squash), squash);
    if (this.daxianImg && this.daxianImg.complete && this.daxianImg.naturalWidth > 0) {
      ctx.drawImage(this.daxianImg, -drawW * 0.5, -drawH + 6, drawW, drawH);
    }
    ctx.restore();
  }

  private renderTanCompanion(ctx: CanvasRenderingContext2D, floorY: number): void {
    const sx = this.tanX * this.worldWidth - this.cameraX;
    const bob = Math.sin(this.elapsed * 2.9 + 1.1) * 3.5;
    const cy = floorY - 56 + bob;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.beginPath();
    ctx.ellipse(sx, floorY + 2, 18, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (ASSETS.tan.travelerSprite && this.tanImg && this.tanImg.complete) {
      const h = 114;
      const w = (this.tanImg.naturalWidth / Math.max(1, this.tanImg.naturalHeight)) * h;
      ctx.drawImage(this.tanImg, sx - w * 0.5, floorY - h + 4 + bob * 0.5, w, h);
    } else {
      // Swappable framed 3D cameo badge (zero crude stick-figure doodle!)
      const r = 23;
      ctx.save();
      ctx.beginPath();
      ctx.arc(sx, cy, r + 2.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(245, 196, 81, 0.9)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(sx, cy, r, 0, Math.PI * 2);
      ctx.clip();
      if (this.tanImg && this.tanImg.complete && this.tanImg.naturalWidth > 0) {
        const s = Math.max((r * 2) / this.tanImg.naturalWidth, (r * 2) / this.tanImg.naturalHeight);
        const dw = this.tanImg.naturalWidth * s;
        const dh = this.tanImg.naturalHeight * s;
        ctx.drawImage(this.tanImg, sx - dw * 0.5, cy - dh * 0.38, dw, dh);
      } else {
        ctx.fillStyle = '#2d211b';
        ctx.fillRect(sx - r, cy - r, r * 2, r * 2);
      }
      ctx.restore();

      // Tiny crisp name tag under cameo
      ctx.save();
      ctx.font = '700 10px "PingFang SC", sans-serif';
      const label = '谭道友';
      const tw = ctx.measureText(label).width + 12;
      ctx.fillStyle = 'rgba(22, 12, 9, 0.84)';
      ctx.strokeStyle = 'rgba(245, 196, 81, 0.65)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(sx - tw * 0.5, cy + r + 3, tw, 16, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffe599';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, sx, cy + r + 11);
      ctx.restore();
    }
  }

  public destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.resize);
    this.container.innerHTML = '';
  }
}
