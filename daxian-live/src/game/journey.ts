import { JourneyPostcard, JourneyState, JourneyStopId, TanState } from '../types';
import { JOURNEY_STOPS } from './content';

interface FxParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: string;
  kind: 'spark' | 'lantern' | 'snow' | 'petal';
}

/**
 * Act 8: Interactive "2026 圣诞特别旅程" Overlay (Los Angeles → London → Swiss Alps Aurora).
 * Each stop features independent 3D artwork, live ambient & interactive canvas FX,
 * contextual dialogue referencing tonight's real broadcast history, a unique tactile
 * scene interaction, and collectible Christmas postcards leading back to the studio sign-off!
 */
export class ChristmasJourneyOverlay {
  private root: HTMLElement;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private rafId = 0;
  private elapsed = 0;
  private lastTime = 0;
  private particles: FxParticle[] = [];
  private state: JourneyState;
  private tan: TanState;
  private armedAt = 0;
  private interactionCharge = 0;

  public onStateChange?: (state: JourneyState) => void;
  public onSound?: (sfx: 'magic' | 'christmas' | 'glint' | 'speak') => void;
  public onChat?: (sender: string, text: string, isTan?: boolean) => void;
  public onComplete?: (state: JourneyState) => void;

  constructor(container: HTMLElement, state: JourneyState, tan: TanState) {
    this.state = structuredClone(state);
    this.tan = structuredClone(tan);
    this.armedAt = performance.now() + 360;

    this.root = document.createElement('div');
    this.root.className = 'journey-overlay';
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    container.appendChild(this.root);

    this.renderStop();
    this.startLoop();
  }

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
    this.root.remove();
  }

  private currentStopId(): JourneyStopId {
    return this.state.route[this.state.stepIndex] || 'alps';
  }

  private hasInteractedCurrent(): boolean {
    return this.state.interactedStops.includes(this.currentStopId());
  }

  private buildPersonalizedCallbackLine(stopId: JourneyStopId): string {
    const m = this.tan.memory;
    if (stopId === 'la') {
      if (this.tan.muteCount > 0) {
        return `（顺便说一句，在加州海风里吹一吹，我差点忘了今晚被您禁言 ${this.tan.muteCount} 次的委屈哈哈！）`;
      }
      if (m.piggyHistory.some((p) => p.avoidedFive)) {
        return '（放心大仙，太平洋这么大，就算六选五避开小红猪也能被海浪冲成好运气！）';
      }
      return '（今晚直播间的热乎劲儿一路吹到太平洋，全屏弹幕都在给您截落日壁纸！）';
    }
    if (stopId === 'london') {
      if (this.tan.talismanSealCount > 0) {
        return '（大本钟底下我都还珍藏着您今晚亲手贴我脑门那张镇压符，镇宅又防雨！）';
      }
      if (this.tan.customRules.length > 0) {
        return `（连伦敦书店老板都听说了您的新行规「${this.tan.customRules[0]}」，吓得连夜抄了三遍！）`;
      }
      return '（伦敦今夜没下烦心雨，只有温柔圣诞雪，连牛顿都在书店里给大仙鼓掌！）';
    }
    // Alps climax
    if (this.state.customWishText) {
      return `（大仙自算的「${this.state.customWishText}」已刻进雪山极光星图，2027 必如愿！）`;
    }
    return '（从开播雨夜一路闹到阿尔卑斯极光之巅，今晚的每一个名场面都闪闪发光！）';
  }

  private renderStop(): void {
    const stopId = this.currentStopId();
    const cfg = JOURNEY_STOPS[stopId];
    const done = this.hasInteractedCurrent();
    const stepNo = this.state.stepIndex + 1;
    const total = this.state.route.length;
    const isLast = this.state.stepIndex >= total - 1;
    const callbackLine = this.buildPersonalizedCallbackLine(stopId);

    this.interactionCharge = done ? 1 : 0;
    this.armedAt = performance.now() + 340;
    this.seedAmbientParticles(stopId);

    this.root.innerHTML = `
      <div class="journey-stage" id="journeyStage">
        <img src="${cfg.image}" alt="${cfg.city}" class="journey-bg-img ${done ? 'glow' : ''}" />
        <canvas class="journey-fx-canvas" id="journeyFxCanvas"></canvas>
        <div class="journey-scrim"></div>

        <div class="journey-top">
          <div class="journey-progress">
            ${this.state.route
              .map((id, idx) => {
                const cls =
                  idx < this.state.stepIndex
                    ? 'done'
                    : idx === this.state.stepIndex
                    ? 'active'
                    : '';
                return `<span class="j-dot ${cls}">${JOURNEY_STOPS[id].city.split(' · ')[0]}</span>`;
              })
              .join('')}
          </div>
          <div class="journey-city-badge">🎄 圣诞特别外景 ${stepNo}/${total}</div>
          <h2 class="journey-city-title">${cfg.city}</h2>
          <div class="journey-city-sub">${cfg.subtitle}</div>
        </div>

        <div class="journey-tap-zone" id="journeyTapZone" role="button" tabindex="0" aria-label="${cfg.actionLabel}">
          ${
            !done
              ? `<div class="journey-hotspot-ring"><span>✨ 点画面互动</span></div>`
              : `<div class="journey-postcard-pop">
                   <div class="jp-head">📮 已盖大仙亲印 · ${cfg.city}</div>
                   <div class="jp-cap">${cfg.postcardCaption}</div>
                   <div class="jp-bless">“${cfg.blessing}”</div>
                 </div>`
          }
        </div>

        <div class="journey-bottom">
          <div class="journey-dialogue">
            <div class="jd-row host">
              <span class="jd-tag">笑死了大仙</span>
              <span>${done ? cfg.interactDaxianLine : cfg.daxianIntro}</span>
            </div>
            <div class="jd-row tan">
              <span class="jd-tag">谭道友</span>
              <span>${done ? cfg.interactTanLine : cfg.tanIntro} ${callbackLine}</span>
            </div>
          </div>

          <div class="journey-actions">
            ${
              !done
                ? `<button type="button" class="btn-gold journey-cta" id="journeyInteractBtn">${cfg.actionLabel}</button>`
                : isLast
                ? `<button type="button" class="btn-gold journey-cta" id="journeyNextBtn">🎂 返回直播间 · 切蛋糕正式下播</button>`
                : `<button type="button" class="btn-gold journey-cta" id="journeyNextBtn">✈️ 飞往下一站：${JOURNEY_STOPS[this.state.route[this.state.stepIndex + 1]].city.split(' · ')[0]}</button>`
            }
          </div>
        </div>
      </div>
    `;

    this.canvas = this.root.querySelector('#journeyFxCanvas') as HTMLCanvasElement | null;
    this.ctx = this.canvas?.getContext('2d') || null;
    this.resizeCanvas();

    const triggerStopInteraction = (clientX?: number, clientY?: number) => {
      if (performance.now() < this.armedAt) return;
      this.spawnBurst(stopId, clientX, clientY);
      if (this.hasInteractedCurrent()) {
        this.onSound?.('glint');
        return;
      }
      this.state.interactedStops.push(stopId);
      const card: JourneyPostcard = {
        stopId,
        city: cfg.city,
        caption: cfg.postcardCaption,
        blessing: cfg.blessing,
      };
      if (!this.state.postcards.some((p) => p.stopId === stopId)) {
        this.state.postcards.push(card);
      }
      this.onSound?.(stopId === 'alps' ? 'christmas' : 'magic');
      cfg.chatBurst.forEach((line) => this.onChat?.('外景弹幕', line, false));
      this.onStateChange?.(structuredClone(this.state));
      this.renderStop();
      this.spawnBurst(stopId);
    };

    this.root.querySelector('#journeyTapZone')?.addEventListener('click', (e) => {
      const me = e as MouseEvent;
      triggerStopInteraction(me.clientX, me.clientY);
    });
    this.root.querySelector('#journeyInteractBtn')?.addEventListener('click', () => {
      triggerStopInteraction();
    });
    this.root.querySelector('#journeyNextBtn')?.addEventListener('click', () => {
      if (performance.now() < this.armedAt) return;
      if (isLast) {
        this.state.completed = true;
        this.state.active = false;
        this.onStateChange?.(structuredClone(this.state));
        this.destroy();
        this.onComplete?.(structuredClone(this.state));
      } else {
        this.state.stepIndex++;
        this.onSound?.('magic');
        this.onStateChange?.(structuredClone(this.state));
        this.renderStop();
      }
    });
  }

  private resizeCanvas(): void {
    if (!this.canvas || !this.ctx) return;
    const rect = this.root.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.round(rect.width * dpr));
    this.canvas.height = Math.max(1, Math.round(rect.height * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private seedAmbientParticles(stopId: JourneyStopId): void {
    this.particles = [];
    const rect = this.root.getBoundingClientRect();
    const w = rect.width || 390;
    const h = rect.height || 844;
    const count = stopId === 'la' ? 24 : 42;
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: stopId === 'la' ? 18 + Math.random() * 26 : (Math.random() - 0.5) * 18,
        vy: stopId === 'la' ? -6 - Math.random() * 14 : 20 + Math.random() * 34,
        size: stopId === 'la' ? 2.5 + Math.random() * 3.5 : 1.6 + Math.random() * 3.2,
        alpha: 0.4 + Math.random() * 0.55,
        life: 0,
        maxLife: 999,
        color:
          stopId === 'la'
            ? '#ffe0a3'
            : stopId === 'alps'
            ? i % 3 === 0
              ? '#9ef7dc'
              : '#fff7d6'
            : '#edf7ff',
        kind: stopId === 'la' ? 'petal' : 'snow',
      });
    }
  }

  private spawnBurst(stopId: JourneyStopId, clientX?: number, clientY?: number): void {
    const rect = this.root.getBoundingClientRect();
    const cx = clientX ? clientX - rect.left : rect.width * 0.5;
    const cy = clientY ? clientY - rect.top : rect.height * 0.42;

    if (stopId === 'alps') {
      // Launch glowing floating Christmas sky lanterns!
      for (let i = 0; i < 14; i++) {
        this.particles.push({
          x: cx + (Math.random() - 0.5) * 200,
          y: cy + 40 + Math.random() * 90,
          vx: (Math.random() - 0.5) * 26,
          vy: -42 - Math.random() * 48,
          size: 8 + Math.random() * 7,
          alpha: 1,
          life: 0,
          maxLife: 4.5 + Math.random() * 2.5,
          color: i % 3 === 0 ? '#9ef7dc' : '#ffd875',
          kind: 'lantern',
        });
      }
    }

    for (let i = 0; i < 24; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 45 + Math.random() * 150;
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 25,
        size: 3 + Math.random() * 5,
        alpha: 1,
        life: 0,
        maxLife: 0.9 + Math.random() * 0.9,
        color: stopId === 'la' ? '#ffcf70' : stopId === 'london' ? '#ffe599' : '#7fffe0',
        kind: 'spark',
      });
    }
  }

  private startLoop(): void {
    this.lastTime = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;
      this.elapsed += dt;
      this.drawFx(dt);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private drawFx(dt: number): void {
    if (!this.canvas || !this.ctx) return;
    const ctx = this.ctx;
    const rect = this.root.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    ctx.clearRect(0, 0, w, h);

    // Extra live aurora shimmer in Alps!
    if (this.currentStopId() === 'alps' && this.hasInteractedCurrent()) {
      ctx.save();
      for (let b = 0; b < 2; b++) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 24) {
          const y =
            h * 0.22 +
            b * 36 +
            Math.sin(x * 0.015 + this.elapsed * (1.2 + b * 0.4)) * 24;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle =
          b === 0 ? 'rgba(110, 250, 215, 0.22)' : 'rgba(255, 218, 120, 0.18)';
        ctx.lineWidth = 42;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      ctx.restore();
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.maxLife < 900 && p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.maxLife >= 900) {
        if (p.y > h + 10) p.y = -10;
        if (p.y < -10) p.y = h + 10;
        if (p.x > w + 10) p.x = -10;
        if (p.x < -10) p.x = w + 10;
      }

      const fade = p.maxLife < 900 ? Math.max(0, 1 - p.life / p.maxLife) : 1;
      ctx.save();
      ctx.globalAlpha = p.alpha * fade;
      if (p.kind === 'lantern') {
        const g = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, p.size * 2.2);
        g.addColorStop(0, '#fffbe6');
        g.addColorStop(0.45, p.color);
        g.addColorStop(1, 'rgba(255,200,80,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff5d0';
        ctx.beginPath();
        ctx.roundRect(p.x - p.size * 0.45, p.y - p.size * 0.6, p.size * 0.9, p.size * 1.2, 4);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
}
