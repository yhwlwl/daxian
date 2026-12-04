import { ASSETS } from './assets';
import { CHRISTMAS_LETTER } from './christmasLetter';

export interface V4Act6Callbacks {
  onSound?: (sfx: 'glint' | 'magic' | 'christmas' | 'stamp') => void;
  onBloomPhotoSaved?: (dataUrl: string) => void;
  onMoment?: (moment: string) => void;
  onComplete: () => void;
}

export interface V4Act6Options {
  /** Free-revisit mode from Act 7 Sanctuary */
  freeRevisit?: boolean;
  /** Open directly to the Christmas Letter */
  openLetterDirectly?: boolean;
  /** Continues smoothly from Act 5 Gift Box miniature valley bloom */
  alreadyThawing?: boolean;
  onExitRevisit?: () => void;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  len: number;
}

interface FloatingPetal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  size: number;
  alpha: number;
}

/**
 * V4.5 Act 6: 提前预览的花开季节（无任何 2D 贴纸野花，纯正雪山融雪花海 + 圣诞来信）
 * 1. 承接第五幕礼盒展开的花谷：雪夜褪去，指尖轻划即可羽化柔边融化冬雪
 * 2. 无花朵贴纸遮挡，完整呈现精绘春日阿尔卑斯花谷清晨与飘落花瓣
 * 3. 大仙收尾台词：「既然现在还没到花开的时候，那本仙先给你们预览一下。」
 * 4. 圣诞来信：展示独立可编辑 `src/game/christmasLetter.ts`，不设任何强制回复
 */
export class V4Act6BloomOverlay {
  private root: HTMLElement;
  private canvas!: HTMLCanvasElement;
  private ctx!: CanvasRenderingContext2D;
  private maskCanvas: HTMLCanvasElement;
  private maskCtx: CanvasRenderingContext2D;
  private tempCanvas: HTMLCanvasElement;
  private tempCtx: CanvasRenderingContext2D;
  private uiLayer!: HTMLElement;
  private letterSlot!: HTMLElement;

  private cb: V4Act6Callbacks;
  private opts: V4Act6Options;

  private imgNight = new Image();
  private imgBloom = new Image();
  private petalImg = new Image();

  private width = 390;
  private height = 844;
  private dpr = 2;

  private phase: 'stillness' | 'blooming' | 'spring_full' | 'letter' = 'stillness';
  private pureView = false;
  private letterRead = false;
  private photoSaved = false;

  // Feathered snow melt tracking
  private meltCells = new Set<string>();
  private meltProgress = 0; // 0..1
  private lastRenderedPct = -1;
  private autoDissolveAlpha = 1; // 1 = night intact where unmasked, 0 = full sunlit spring morning
  private sunriseWave = 0; // 0..1 warm dawn glow

  private shootingStars: ShootingStar[] = [];
  private petals: FloatingPetal[] = [];
  private pointerDown = false;
  private lastSpawnX = -999;
  private lastSpawnY = -999;

  private rafId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private destroyed = false;
  private meadowMomentRecorded = false;

  constructor(container: HTMLElement, cb: V4Act6Callbacks, opts: V4Act6Options = {}) {
    this.cb = cb;
    this.opts = opts;

    this.root = document.createElement('div');
    this.root.className = 'v4-overlay v4-act6-overlay';
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    container.appendChild(this.root);

    this.root.innerHTML = `
      <canvas class="a6-canvas" id="a6MainCanvas"></canvas>
      <div class="a6-ui-layer" id="a6UiLayer"></div>
      <div class="a6-letter-modal hidden" id="a6LetterSlot"></div>
    `;

    this.canvas = this.root.querySelector('#a6MainCanvas') as HTMLCanvasElement;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Act 6 2D context unavailable');
    this.ctx = ctx;

    this.maskCanvas = document.createElement('canvas');
    const mctx = this.maskCanvas.getContext('2d');
    if (!mctx) throw new Error('Act 6 mask 2D context unavailable');
    this.maskCtx = mctx;

    this.tempCanvas = document.createElement('canvas');
    const tctx = this.tempCanvas.getContext('2d');
    if (!tctx) throw new Error('Act 6 temp 2D context unavailable');
    this.tempCtx = tctx;

    this.uiLayer = this.root.querySelector('#a6UiLayer')!;
    this.letterSlot = this.root.querySelector('#a6LetterSlot')!;

    this.loadAssets();
    this.resize();
    this.bindEvents();

    if (this.opts.openLetterDirectly) {
      this.phase = 'spring_full';
      this.autoDissolveAlpha = 0;
      this.sunriseWave = 1;
      this.seedGentlePetals(16);
      this.openLetter();
    } else if (this.opts.alreadyThawing) {
      // Seamless handoff from Act 5 Gift Box: punch soft warm thawed valley portal in center
      this.phase = 'blooming';
      this.sunriseWave = 0.28;
      this.punchValleyThaw(this.width * 0.5, this.height * 0.52, Math.min(this.width, this.height) * 0.34);
      this.seedGentlePetals(10);
      window.setTimeout(() => {
        if (!this.destroyed) this.spawnShootingStar(this.width * 0.26, this.height * 0.16);
      }, 850);
    } else {
      window.setTimeout(() => {
        if (!this.destroyed) this.spawnShootingStar(this.width * 0.28, this.height * 0.16);
      }, 1100);
    }

    this.renderUi();
    this.lastTime = performance.now();
    this.startLoop();
  }

  private loadAssets(): void {
    this.imgNight.src = ASSETS.world.alpsNight;
    this.imgBloom.src = ASSETS.world.alpsBloom;
    this.petalImg.src = ASSETS.world.alpinePetals;
  }

  private resize = (): void => {
    if (this.destroyed) return;
    const rect = this.root.getBoundingClientRect();
    this.width = Math.max(300, Math.round(rect.width || 390));
    this.height = Math.max(400, Math.round(rect.height || 844));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);

    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.tempCanvas.width = this.width;
    this.tempCanvas.height = this.height;

    const prev = document.createElement('canvas');
    prev.width = this.maskCanvas.width || 1;
    prev.height = this.maskCanvas.height || 1;
    if (this.maskCanvas.width > 0 && this.maskCanvas.height > 0) {
      prev.getContext('2d')?.drawImage(this.maskCanvas, 0, 0);
    }

    this.maskCanvas.width = this.width;
    this.maskCanvas.height = this.height;
    this.maskCtx.fillStyle = '#ffffff';
    this.maskCtx.fillRect(0, 0, this.width, this.height);
    if (prev.width > 1) {
      this.maskCtx.drawImage(prev, 0, 0, this.width, this.height);
    }
  };

  private punchValleyThaw(cx: number, cy: number, radius: number): void {
    this.maskCtx.save();
    this.maskCtx.globalCompositeOperation = 'destination-out';
    const g = this.maskCtx.createRadialGradient(cx, cy, radius * 0.18, cx, cy, radius);
    g.addColorStop(0, 'rgba(0, 0, 0, 0.96)');
    g.addColorStop(0.55, 'rgba(0, 0, 0, 0.56)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    this.maskCtx.fillStyle = g;
    this.maskCtx.beginPath();
    this.maskCtx.arc(cx, cy, radius, 0, Math.PI * 2);
    this.maskCtx.fill();
    this.maskCtx.restore();
    this.meltProgress = Math.max(this.meltProgress, 0.18);
  }

  private spawnShootingStar(startX: number, startY: number): void {
    this.shootingStars.push({
      x: startX,
      y: startY,
      vx: 240 + Math.random() * 140,
      vy: 110 + Math.random() * 75,
      life: 0,
      maxLife: 0.72 + Math.random() * 0.42,
      len: 76 + Math.random() * 44,
    });
    this.cb.onSound?.('glint');
  }

  private meltSnowAt(x: number, y: number): void {
    if (this.phase === 'stillness') {
      this.phase = 'blooming';
      this.renderUi();
    }

    // Soft radial feathered melt brush onto offscreen mask revealing sunlit spring meadow seamlessly!
    const brushR = 64;
    this.maskCtx.save();
    this.maskCtx.globalCompositeOperation = 'destination-out';
    const g = this.maskCtx.createRadialGradient(x, y, 6, x, y, brushR);
    g.addColorStop(0, 'rgba(0, 0, 0, 0.76)');
    g.addColorStop(0.55, 'rgba(0, 0, 0, 0.36)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    this.maskCtx.fillStyle = g;
    this.maskCtx.beginPath();
    this.maskCtx.arc(x, y, brushR, 0, Math.PI * 2);
    this.maskCtx.fill();
    this.maskCtx.restore();

    const gx = Math.floor(x / 36);
    const gy = Math.floor(y / 36);
    if (y > this.height * 0.34) {
      this.meltCells.add(`${gx},${gy}`);
      const targetCells = Math.max(16, Math.round((this.width / 36) * ((this.height * 0.54) / 36) * 0.30));
      this.meltProgress = Math.min(1, Math.max(this.meltProgress, this.meltCells.size / targetCells));
      const pct = Math.round(this.meltProgress * 100);
      if (pct !== this.lastRenderedPct) {
        this.lastRenderedPct = pct;
        const pctEl = this.uiLayer.querySelector('#a6MeltPct');
        if (pctEl) pctEl.textContent = String(pct);
      }
    }

    // Subtle drifting petals along warm swipe path (zero 2D sticker flowers!)
    if (y > this.height * 0.38 && Math.hypot(x - this.lastSpawnX, y - this.lastSpawnY) >= 42 && this.petals.length < 28) {
      this.lastSpawnX = x;
      this.lastSpawnY = y;
      for (let k = 0; k < 2; k++) {
        this.petals.push({
          x: x + (Math.random() - 0.5) * 26,
          y: y - 8,
          vx: 15 + Math.random() * 26,
          vy: -16 - Math.random() * 22,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 2.0,
          size: 14 + Math.random() * 12,
          alpha: 0.85,
        });
      }
      if (this.petals.length % 6 === 2) this.cb.onSound?.('glint');
    }

    if (this.meltProgress >= 0.85 && this.phase === 'blooming') {
      this.awakenFullSpring();
    }
  }

  private seedGentlePetals(count: number): void {
    for (let i = 0; i < count; i++) {
      this.petals.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        vx: 14 + Math.random() * 20,
        vy: 10 + Math.random() * 16,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 1.6,
        size: 14 + Math.random() * 12,
        alpha: 0.78,
      });
    }
  }

  private awakenFullSpring(): void {
    if (this.phase === 'spring_full') return;
    this.phase = 'spring_full';
    this.meltProgress = 1;
    this.cb.onSound?.('christmas');
    this.cb.onMoment?.('用指尖融化阿尔卑斯冬雪，提前预览满山春日花开');
    if (this.petals.length < 14) {
      this.seedGentlePetals(14);
    }
    this.renderUi();
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.resize);

    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.pureView) {
        this.pureView = false;
        this.renderUi();
        return;
      }
      this.pointerDown = true;
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (y < this.height * 0.36 && this.phase !== 'spring_full') {
        this.spawnShootingStar(x, y);
      } else {
        this.meltSnowAt(x, y);
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.pointerDown) return;
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (y < this.height * 0.32 && this.phase !== 'spring_full' && Math.random() < 0.08) {
        this.spawnShootingStar(x, y);
      } else {
        this.meltSnowAt(x, y);
      }
    });

    const end = () => {
      this.pointerDown = false;
    };
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
  }

  private renderUi(): void {
    if (this.pureView) {
      this.uiLayer.innerHTML = `<div class="a6-pure-hint">轻点屏幕恢复界面</div>`;
      return;
    }

    const exitBtn = this.opts.freeRevisit
      ? `<button type="button" class="a6-soft-btn top-exit" id="a6ExitFreeBtn">返回雪山留念</button>`
      : '';

    if (this.phase === 'stillness' || this.phase === 'blooming') {
      const pct = Math.round(this.meltProgress * 100);
      this.lastRenderedPct = pct;
      this.uiLayer.innerHTML = `
        ${exitBtn}
        <div class="a6-quiet-footer">
          <div class="a6-poetic-tip">
            ${
              this.phase === 'stillness'
                ? '夜空安静了下来。用手指轻轻划过下面积雪，把冬雪融进春日山谷…'
                : `雪正在指尖下慢慢化开，露出晨光里的阿尔卑斯山谷（<span id="a6MeltPct">${pct}</span>%）`
            }
          </div>
          <button type="button" class="a6-soft-btn" id="a6AwakenBtn">🌸 融化全谷 · 迎接春暖花开</button>
        </div>
      `;
      this.uiLayer.querySelector('#a6AwakenBtn')?.addEventListener('click', () => this.awakenFullSpring());
    } else if (this.phase === 'spring_full') {
      const finishingMainStory = this.opts.openLetterDirectly && !this.opts.freeRevisit;
      this.uiLayer.innerHTML = `
        ${exitBtn}
        <div class="a6-quiet-footer spring">
          <div class="a6-poetic-tip spring">
            <b>笑死了大仙：</b>「既然现在还没到花开的时候，那本仙先给你们预览一下。」
          </div>
          <div class="a6-spring-actions">
            <button type="button" class="a6-soft-btn" id="a6PureBtn">👁️ 纯净赏景</button>
            <button type="button" class="a6-soft-btn" id="a6SavePhotoBtn">${this.photoSaved ? '📸 已存留影' : '📸 保存花谷'}</button>
            <button type="button" class="${finishingMainStory ? 'a6-soft-btn' : 'btn-gold a6-letter-cta'}" id="a6OpenLetterBtn">✉️ ${finishingMainStory ? '重读来信' : '拆开圣诞来信'}</button>
            ${finishingMainStory ? '<button type="button" class="btn-gold a6-letter-cta" id="a6GoSignoffBtn">✨ 收好来信 · 准备下播</button>' : ''}
          </div>
        </div>
      `;

      this.uiLayer.querySelector('#a6PureBtn')?.addEventListener('click', () => {
        this.pureView = true;
        this.renderUi();
      });
      this.uiLayer.querySelector('#a6SavePhotoBtn')?.addEventListener('click', () => {
        try {
          const url = this.canvas.toDataURL('image/jpeg', 0.9);
          this.photoSaved = true;
          this.cb.onSound?.('stamp');
          this.cb.onBloomPhotoSaved?.(url);
          this.renderUi();
        } catch {
          // ignore
        }
      });
      this.uiLayer.querySelector('#a6OpenLetterBtn')?.addEventListener('click', () => {
        if (!this.photoSaved) {
          try {
            this.cb.onBloomPhotoSaved?.(this.canvas.toDataURL('image/jpeg', 0.88));
          } catch {
            // ignore
          }
        }
        this.openLetter();
      });
      this.uiLayer.querySelector('#a6GoSignoffBtn')?.addEventListener('click', () => {
        this.cb.onSound?.('christmas');
        this.cb.onComplete();
      });
    }

    this.uiLayer.querySelector('#a6ExitFreeBtn')?.addEventListener('click', () => {
      this.opts.onExitRevisit?.();
    });
  }

  private openLetter(): void {
    this.phase = 'letter';
    this.letterRead = true;
    this.cb.onSound?.('glint');
    this.letterSlot.classList.remove('hidden');

    const L = CHRISTMAS_LETTER;
    const directGiftLetter = this.opts.openLetterDirectly && !this.opts.freeRevisit;
    this.letterSlot.innerHTML = `
      <div class="a6-letter-card">
        <div class="a6-wax-seal">🎄</div>
        <div class="a6-letter-kicker">${this.escapeHtml(L.envelopeLabel)}</div>
        <h3 class="a6-letter-title">${this.escapeHtml(L.title)}</h3>
        <div class="a6-letter-body">
          <p class="salutation">${this.escapeHtml(L.salutation)}</p>
          ${L.paragraphs.map((p) => `<p>${this.escapeHtml(p)}</p>`).join('')}
          <p class="closing">${this.escapeHtml(L.closing)}</p>
        </div>
        <div class="a6-letter-sign">
          <div>${this.escapeHtml(L.signature)}</div>
          <span>${this.escapeHtml(L.date)}</span>
        </div>
        <div class="a6-letter-footer">
          <button type="button" class="${directGiftLetter ? 'btn-gold a6-finish-btn' : 'btn-ghost a6-back-meadow'}" id="a6BackMeadowBtn">${directGiftLetter ? '🌸 收好来信 · 去看看花开' : '🌸 再看一会儿花谷'}</button>
          ${directGiftLetter ? '' : `<button type="button" class="btn-gold a6-finish-btn" id="a6FinishBtn">
            ${this.opts.freeRevisit ? '✨ 收好来信 · 返回留念' : '✨ 收好这封信 · 准备下播'}
          </button>`}
        </div>
      </div>
    `;

    this.letterSlot.querySelector('#a6BackMeadowBtn')?.addEventListener('click', () => {
      this.letterSlot.classList.add('hidden');
      this.phase = 'spring_full';
      if (directGiftLetter && !this.meadowMomentRecorded) {
        this.meadowMomentRecorded = true;
        this.cb.onMoment?.('读完圣诞来信，一起看提前到来的阿尔卑斯花海');
      }
      this.renderUi();
    });

    this.letterSlot.querySelector('#a6FinishBtn')?.addEventListener('click', () => {
      this.cb.onSound?.('christmas');
      if (this.opts.freeRevisit) {
        this.opts.onExitRevisit?.();
      } else {
        this.cb.onComplete();
      }
    });
  }

  private startLoop(): void {
    const tick = (now: number) => {
      if (this.destroyed) return;
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;
      this.elapsed += dt;

      if (this.phase === 'spring_full' || this.phase === 'letter') {
        this.autoDissolveAlpha = Math.max(0, this.autoDissolveAlpha - dt * 0.62);
        this.sunriseWave = Math.min(1, this.sunriseWave + dt * 0.55);
      }

      this.renderFrame(dt);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private drawCoverImage(ctx: CanvasRenderingContext2D, img: HTMLImageElement): void {
    if (!img.complete || img.naturalWidth === 0) return;
    const scale = Math.max(this.width / img.naturalWidth, this.height / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.drawImage(img, (this.width - dw) * 0.5, (this.height - dh) * 0.5, dw, dh);
  }

  private renderFrame(dt: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.clearRect(0, 0, this.width, this.height);

    // 1. Base Layer: Pure Sunlit Spring Alpine Valley (revealed smoothly beneath melted snow!)
    if (this.imgBloom.complete && this.imgBloom.naturalWidth > 0) {
      this.drawCoverImage(ctx, this.imgBloom);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, this.height);
      g.addColorStop(0, '#7ab8e8');
      g.addColorStop(1, '#4f8f54');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    // 2. Masked Winter Snow Night Layer (composited via feathered offscreen alpha mask!)
    if (this.autoDissolveAlpha > 0.01 && this.imgNight.complete && this.imgNight.naturalWidth > 0) {
      const tctx = this.tempCtx;
      tctx.globalCompositeOperation = 'source-over';
      tctx.clearRect(0, 0, this.width, this.height);
      this.drawCoverImage(tctx, this.imgNight);
      tctx.globalCompositeOperation = 'destination-in';
      tctx.drawImage(this.maskCanvas, 0, 0);
      tctx.globalCompositeOperation = 'source-over';
      ctx.save();
      ctx.globalAlpha = this.autoDissolveAlpha;
      ctx.drawImage(this.tempCanvas, 0, 0);
      ctx.restore();
    }

    // 3. Soft warm morning sunrise sunlight bloom as winter yields to spring
    if (this.sunriseWave > 0.01) {
      const sunG = ctx.createRadialGradient(
        this.width * 0.55,
        this.height * 0.22,
        12,
        this.width * 0.55,
        this.height * 0.25,
        this.width * 0.88
      );
      sunG.addColorStop(0, `rgba(255, 240, 195, ${0.32 * this.sunriseWave})`);
      sunG.addColorStop(0.55, `rgba(255, 208, 145, ${0.12 * this.sunriseWave})`);
      sunG.addColorStop(1, 'rgba(255, 200, 140, 0)');
      ctx.fillStyle = sunG;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    // 4. Drifting spring petals (pure atmospheric motion, zero sticker flowers)
    for (let i = this.petals.length - 1; i >= 0; i--) {
      const pt = this.petals[i];
      pt.x += (pt.vx + Math.sin(this.elapsed * 2 + i) * 12) * dt;
      pt.y += pt.vy * dt;
      pt.rot += pt.vrot * dt;
      if (this.phase === 'spring_full') {
        if (pt.x > this.width + 30) pt.x = -24;
        if (pt.y > this.height + 30) pt.y = -24;
        if (pt.y < -30) pt.y = this.height + 24;
      } else {
        pt.alpha -= dt * 0.35;
        if (pt.alpha <= 0) {
          this.petals.splice(i, 1);
          continue;
        }
      }
      if (this.petalImg.complete && this.petalImg.naturalWidth > 0) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(0.85, pt.alpha));
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot);
        ctx.drawImage(this.petalImg, -pt.size * 0.5, -pt.size * 0.5, pt.size, pt.size);
        ctx.restore();
      }
    }

    // 5. Silver-gold shooting stars across winter night sky
    for (let i = this.shootingStars.length - 1; i >= 0; i--) {
      const s = this.shootingStars[i];
      s.life += dt;
      if (s.life > s.maxLife) {
        this.shootingStars.splice(i, 1);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const alpha = Math.sin((s.life / s.maxLife) * Math.PI);
      const speed = Math.hypot(s.vx, s.vy);
      const tx = s.x - (s.vx / speed) * s.len;
      const ty = s.y - (s.vy / speed) * s.len;
      const lg = ctx.createLinearGradient(s.x, s.y, tx, ty);
      lg.addColorStop(0, `rgba(255, 252, 232, ${alpha})`);
      lg.addColorStop(0.35, `rgba(255, 224, 148, ${alpha * 0.65})`);
      lg.addColorStop(1, 'rgba(180, 220, 255, 0)');
      ctx.save();
      ctx.strokeStyle = lg;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.fillStyle = `rgba(255, 255, 245, ${alpha})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  private escapeHtml(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  public isLetterRead(): boolean {
    return this.letterRead;
  }

  public destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.resize);
    this.root.remove();
  }
}
