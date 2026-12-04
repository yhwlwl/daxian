import { ASSETS } from './assets';
import {
  BroadcastChronicle,
  SnowglobeDesign,
  TanState,
  V4StoryProgress,
} from '../types';

export interface V4Act3Callbacks {
  onSound?: (sfx: 'christmas' | 'boing' | 'magic' | 'stamp' | 'coin' | 'glint' | 'pig_win' | 'pig_miss' | 'wood') => void;
  onProgressChange: (patch: Partial<V4StoryProgress>) => void;
  onSpendOrGiftCoins: (delta: number, note: string) => void;
  onSnowglobeSaved: (sg: SnowglobeDesign) => void;
  onTrainPhotoSaved: (dataUrl: string) => void;
  onMoment: (moment: string) => void;
  onComplete: () => void;
}

type Act3Stage = 'market' | 'snow_train' | 'tunnel_piggy' | 'starry_callback' | 'push_to_cabin';

/**
 * V4.5 Act 3: 瑞士 · 圣诞市集与雪国列车
 *
 * Replaces mandatory snowglobe DIY & rail-switch puzzle with brisk cinematic continuity:
 * 1. Cozy Swiss Christmas Market arrival (optional 1-tap mulled wine gag, zero checklist)
 * 2. 3-Layer Parallax Snow Train -> short alpine tunnel plunge
 * 3. Tunnel Exit Comedy Beat: giant Red Piggy presses on camera holding Daxian's talisman
 *    (renders ketchup/mustard sauce stain ONLY if `laTalismanOutcome === 'hotdog_sauce'`)
 * 4. Tap Piggy -> starry Alps panorama + real past caller callbacks -> smooth chalet push-in
 */
export class V4Act3SwissOverlay {
  private root: HTMLElement;
  private host!: HTMLElement;

  private progress: V4StoryProgress;
  private tan: TanState;
  private chronicle: BroadcastChronicle;
  private cb: V4Act3Callbacks;
  private stage: Act3Stage = 'market';

  private mulledWineBought = false;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private cWidth = 390;
  private cHeight = 560;
  private dpr = 2;

  private imgMarket = new Image();
  private imgTrainBg = new Image();
  private imgTrainCar = new Image();
  private imgAlpsNight = new Image();
  private imgPiggy = new Image();
  private imgCabinLit = new Image();
  private imgTalisman = new Image();
  private hasCustomTalisman = false;

  private trainElapsed = 0;
  private trainTunnelTriggered = false;
  private piggyScale = 0.2;
  private piggyPushCount = 0;
  private pushProgress = 0;
  private flakes: Array<{ x: number; y: number; r: number; vx: number; vy: number }> = [];

  private rafId = 0;
  private lastTime = 0;
  private destroyed = false;

  constructor(
    container: HTMLElement,
    progress: V4StoryProgress,
    tan: TanState,
    chronicle: BroadcastChronicle,
    cb: V4Act3Callbacks
  ) {
    this.progress = progress;
    this.tan = tan;
    this.chronicle = chronicle;
    this.cb = cb;

    if (progress.swissTrainDone) {
      this.stage = 'starry_callback';
    } else if (progress.swissTrackPhase === 'departed') {
      this.stage = 'snow_train';
    } else {
      this.stage = 'market';
    }

    for (let i = 0; i < 42; i++) {
      this.flakes.push({
        x: Math.random(),
        y: Math.random(),
        r: 1.4 + Math.random() * 2.4,
        vx: -0.05 - Math.random() * 0.08,
        vy: 0.06 + Math.random() * 0.09,
      });
    }

    this.root = document.createElement('div');
    this.root.className = 'v4-overlay v4-scene-overlay';
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    container.appendChild(this.root);

    this.root.innerHTML = `<div class="v4-act3-shell" id="act3Host"></div>`;
    this.host = this.root.querySelector('#act3Host')!;

    this.preloadAssets();
    if (!this.progress.swissLanded) {
      this.progress.swissLanded = true;
      this.cb.onProgressChange({ swissLanded: true });
      this.cb.onSound?.('boing');
    }

    this.renderStage();
  }

  private preloadAssets(): void {
    this.imgMarket.src = ASSETS.world.swissMarketPano;
    this.imgTrainBg.src = ASSETS.world.swissTrainWindowBg;
    this.imgTrainCar.src = ASSETS.world.swissTrainCar;
    this.imgAlpsNight.src = ASSETS.world.alpsNight;
    this.imgCabinLit.src = ASSETS.world.alpsCabinLit;
    this.imgPiggy.src = './assets/prop_piggy_red.png';
    const talUrl = this.chronicle.drawnTalismans[this.chronicle.drawnTalismans.length - 1]?.dataUrl;
    if (talUrl) {
      this.hasCustomTalisman = true;
      this.imgTalisman.src = talUrl;
    }
  }

  private hasHotdogStain(): boolean {
    return (this.chronicle.laTalismanOutcome || this.progress.laTalismanOutcome) === 'hotdog_sauce';
  }

  private renderStage(): void {
    cancelAnimationFrame(this.rafId);

    if (this.stage === 'market') {
      this.renderMarketArrival();
    } else if (this.stage === 'snow_train') {
      this.renderTrainStage();
    } else if (this.stage === 'tunnel_piggy') {
      this.renderTunnelPiggyStage();
    } else if (this.stage === 'starry_callback') {
      this.renderStarryCallbackStage();
    } else {
      this.renderPushToCabin();
    }
  }

  // =========================================================================
  // 1. BRIEF COZY SWISS CHRISTMAS MARKET ARRIVAL
  // =========================================================================

  private renderMarketArrival(): void {
    const tanBanter = this.mulledWineBought
      ? '谭道友递来热杯子：「两杯肉桂热红酒，这回不用记账了，喝完上车。」'
      : '谭道友搓搓手：「这次国家倒是对了，瑞士圣诞市集！先喝杯热的还是直接上列车？」';

    this.host.innerHTML = `
      <div class="v4-scene-photo-stage" style="background-image:url('${ASSETS.world.swissMarketPano}')">
        <div class="v4-scene-top-pill">
          <span class="v4-act-badge">第三幕 · 瑞士圣诞市集</span>
          <span class="v4-step-tag">落地深雪</span>
        </div>

        <div class="v4-scene-bottom-dock">
          <div class="v4-mini-danmaku">
            <div><b>草莓味晚风：</b>哇这次真到瑞士了，空气看着好冷好甜</div>
            <div><b>两点还不睡：</b>热红酒摊灯好暖，大仙先暖个手？</div>
          </div>

          <div class="v4-cozy-card">
            <div class="v4-cc-line">大仙抖落帽檐上的雪：「噗——总算不是泰晤士河的雾了。」</div>
            <div class="v4-cc-sub">${tanBanter}</div>
            <div class="v4-cc-actions">
              <button type="button" class="btn-ghost" id="act3WineBtn" ${this.mulledWineBought ? 'disabled' : ''}>
                ${this.mulledWineBought ? '🍷 热红酒暖手中' : '🍷 买杯热红酒暖手'}
              </button>
              <button type="button" class="btn-gold" id="act3BoardTrainBtn">🚂 登上雪山列车</button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.host.querySelector('#act3WineBtn')?.addEventListener('click', () => {
      if (this.mulledWineBought) return;
      this.mulledWineBought = true;
      this.cb.onSound?.('coin');
      this.cb.onSpendOrGiftCoins(0, '在瑞士市集暖了杯热红酒');
      this.cb.onMoment('瑞士圣诞市集买热红酒暖手');
      this.renderMarketArrival();
    });

    this.host.querySelector('#act3BoardTrainBtn')?.addEventListener('click', () => {
      this.cb.onSound?.('christmas');
      this.progress.swissMarketSpots = this.mulledWineBought ? ['mulled_wine'] : [];
      this.progress.swissSnowglobeDone = true;
      this.progress.swissTrackPhase = 'departed';
      this.cb.onProgressChange({
        swissMarketSpots: this.progress.swissMarketSpots,
        swissSnowglobeDone: true,
        swissTrackPhase: 'departed',
      });
      this.stage = 'snow_train';
      this.trainElapsed = 0;
      this.trainTunnelTriggered = false;
      this.renderStage();
    });
  }

  // =========================================================================
  // 2. 3-LAYER PARALLAX SNOW TRAIN + TUNNEL TRANSITION
  // =========================================================================

  private renderTrainStage(): void {
    this.host.innerHTML = `
      <div class="v4-scene-top-pill">
        <span class="v4-act-badge">第三幕 · 雪国列车</span>
        <span class="v4-step-tag" id="act3TrainZone">穿行阿尔卑斯</span>
      </div>
      <div class="v4-canvas-stage-wrap">
        <canvas class="v4-stage-canvas" id="act3TrainCanvas"></canvas>
      </div>
      <div class="v4-scene-bottom-dock">
        <div class="v4-cozy-card compact">
          <div class="v4-cc-line" id="act3TrainCaption">列车哐当哐当驶出小镇高架桥，雪山慢慢近了…</div>
          <div class="v4-cc-actions">
            <button type="button" class="btn-gold" id="act3TunnelSkipBtn">🔦 穿过前面山洞</button>
          </div>
        </div>
      </div>
    `;

    this.canvas = this.host.querySelector('#act3TrainCanvas');
    if (this.canvas) {
      this.ctx = this.canvas.getContext('2d');
      this.resizeCanvas();
      this.lastTime = performance.now();
      this.loopTrain();
    }

    this.host.querySelector('#act3TunnelSkipBtn')?.addEventListener('click', () => {
      if (this.trainTunnelTriggered) return;
      this.enterTunnelPiggy();
    });
  }

  private resizeCanvas(): void {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    this.cWidth = Math.max(300, Math.round(rect.width || 390));
    this.cHeight = Math.max(300, Math.round(rect.height || 520));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.cWidth * this.dpr);
    this.canvas.height = Math.round(this.cHeight * this.dpr);
  }

  private loopTrain = (now = performance.now()): void => {
    if (this.destroyed || this.stage !== 'snow_train') return;
    const dt = Math.min(0.05, Math.max(0.01, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.trainElapsed += dt;

    this.stepFlakes(dt);
    this.drawTrainFrame();

    const cap = this.host.querySelector('#act3TrainCaption');
    const zone = this.host.querySelector('#act3TrainZone');
    if (this.trainElapsed > 2.2 && !this.trainTunnelTriggered) {
      if (zone) zone.textContent = '进入山洞';
      if (cap) cap.textContent = '呜——前面钻进阿尔卑斯长隧道，窗外突然全黑了！';
    }

    if (this.trainElapsed >= 3.8 && !this.trainTunnelTriggered) {
      this.enterTunnelPiggy();
      return;
    }

    this.rafId = requestAnimationFrame(this.loopTrain);
  };

  private enterTunnelPiggy(): void {
    this.trainTunnelTriggered = true;
    this.stage = 'tunnel_piggy';
    this.piggyScale = 0.28;
    this.piggyPushCount = 0;
    this.cb.onSound?.('boing');
    this.renderStage();
  }

  private stepFlakes(dt: number): void {
    for (const f of this.flakes) {
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      if (f.x < -0.05) f.x = 1.05;
      if (f.y > 1.05) f.y = -0.05;
    }
  }

  private drawParallaxCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, offsetPx: number, yScale = 1): void {
    if (!img.complete || img.naturalWidth === 0) return;
    const w = this.cWidth;
    const h = this.cHeight;
    const s = Math.max((w * 1.35) / img.naturalWidth, (h * yScale) / img.naturalHeight);
    const dw = img.naturalWidth * s;
    const dh = img.naturalHeight * s;
    const ox = -((offsetPx % (dw * 0.25)) + dw * 0.08);
    ctx.drawImage(img, ox, (h - dh) * 0.5, dw, dh);
  }

  private drawTrainFrame(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const w = this.cWidth;
    const h = this.cHeight;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.clearRect(0, 0, w, h);

    // Layer 1: Slow far moonlit Alps
    this.drawParallaxCover(ctx, this.imgAlpsNight, this.trainElapsed * 14, 1.05);

    // Layer 2: Mid-speed Swiss viaduct snow scenery
    ctx.globalAlpha = 0.88;
    this.drawParallaxCover(ctx, this.imgTrainBg, this.trainElapsed * 42, 1.0);
    ctx.globalAlpha = 1;

    // Gentle snow particles across window
    ctx.fillStyle = 'rgba(240, 248, 255, 0.82)';
    for (const f of this.flakes) {
      ctx.beginPath();
      ctx.arc(f.x * w, f.y * h, f.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Layer 3: Foreground train window cabin sway
    const swayY = Math.sin(this.trainElapsed * 7.5) * 2.2;
    if (this.imgTrainCar.complete && this.imgTrainCar.naturalWidth > 0) {
      const s = Math.max(w / this.imgTrainCar.naturalWidth, h / this.imgTrainCar.naturalHeight);
      const dw = this.imgTrainCar.naturalWidth * s;
      const dh = this.imgTrainCar.naturalHeight * s;
      ctx.globalAlpha = 0.55;
      ctx.drawImage(this.imgTrainCar, (w - dw) * 0.5, (h - dh) * 0.5 + swayY, dw, dh);
      ctx.globalAlpha = 1;
    }

    // Wooden window frame border for crisp 3D depth
    ctx.strokeStyle = 'rgba(54, 30, 18, 0.85)';
    ctx.lineWidth = 18;
    ctx.strokeRect(0, 0, w, h);

    // Tunnel darkness plunge near end of ride
    if (this.trainElapsed > 2.2) {
      const darkT = Math.min(1, (this.trainElapsed - 2.2) / 1.3);
      ctx.fillStyle = `rgba(6, 9, 18, ${darkT * 0.88})`;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.restore();
  }

  // =========================================================================
  // 3. TUNNEL EXIT COMEDY: GIANT RED PIGGY + CONDITIONAL TALISMAN STAIN
  // =========================================================================

  private renderTunnelPiggyStage(): void {
    const stained = this.hasHotdogStain();
    const talNote = stained
      ? '大仙笑哭：「猪还认出那块热狗酱角，一路扒车窗从洛杉矶追过来了！」'
      : '谭道友一愣：「等等——那只小红猪怎么叼着咱们的符扒在镜头前面？！」';

    this.host.innerHTML = `
      <div class="v4-scene-top-pill">
        <span class="v4-act-badge">第三幕 · 出洞惊喜</span>
        <span class="v4-step-tag">小红猪扒窗</span>
      </div>
      <div class="v4-canvas-stage-wrap">
        <canvas class="v4-stage-canvas" id="act3PiggyCanvas"></canvas>
      </div>
      <div class="v4-scene-bottom-dock">
        <div class="v4-cozy-card">
          <div class="v4-cc-line">${talNote}</div>
          <div class="v4-cc-sub">轻点画面里的小红猪把它按回座位，顺便看看窗外刚露出来的雪山星空。</div>
          <div class="v4-cc-actions">
            <button type="button" class="btn-gold" id="act3ShooPiggyBtn">👋 轻轻推开小红猪</button>
          </div>
        </div>
      </div>
    `;

    this.canvas = this.host.querySelector('#act3PiggyCanvas');
    if (this.canvas) {
      this.ctx = this.canvas.getContext('2d');
      this.resizeCanvas();
      this.canvas.addEventListener('click', () => this.dismissTunnelPiggy());
      this.lastTime = performance.now();
      this.loopTunnelPiggy();
    }

    this.host.querySelector('#act3ShooPiggyBtn')?.addEventListener('click', () => {
      this.dismissTunnelPiggy();
    });
  }

  private dismissTunnelPiggy(): void {
    this.piggyPushCount++;
    this.cb.onSound?.('pig_win');
    this.progress.swissTrainDone = true;
    this.cb.onProgressChange({ swissTrainDone: true });
    if (this.hasHotdogStain()) {
      this.cb.onMoment('出隧道撞见小红猪扒窗举着沾酱亲笔符');
    } else {
      this.cb.onMoment('阿尔卑斯列车出隧道撞见小红猪蹭镜头');
    }
    this.stage = 'starry_callback';
    this.renderStage();
  }

  private loopTunnelPiggy = (now = performance.now()): void => {
    if (this.destroyed || this.stage !== 'tunnel_piggy') return;
    const dt = Math.min(0.05, Math.max(0.01, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.piggyScale += (1.0 - this.piggyScale) * Math.min(1, dt * 7);
    this.stepFlakes(dt);
    this.drawTunnelPiggyFrame(now * 0.001);
    this.rafId = requestAnimationFrame(this.loopTunnelPiggy);
  };

  private drawTunnelPiggyFrame(t: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const w = this.cWidth;
    const h = this.cHeight;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.clearRect(0, 0, w, h);

    // Moonlit starry Alps opening outside
    this.drawParallaxCover(ctx, this.imgAlpsNight, t * 4, 1.0);
    ctx.fillStyle = 'rgba(8, 12, 24, 0.25)';
    ctx.fillRect(0, 0, w, h);

    // Giant close-up Red Piggy pressing nose onto camera lens!
    const bobY = Math.sin(t * 4.5) * 6;
    const ps = 210 * this.piggyScale;
    ctx.save();
    ctx.translate(w * 0.5, h * 0.54 + bobY);
    if (this.imgPiggy.complete && this.imgPiggy.naturalWidth > 0) {
      ctx.drawImage(this.imgPiggy, -ps * 0.5, -ps * 0.55, ps, ps);
    }

    // Holding up player's talisman near Piggy's front hooves!
    ctx.translate(42, 34);
    ctx.rotate(-0.18 + Math.sin(t * 5) * 0.04);
    const tw = 64;
    const th = 96;
    ctx.shadowColor = 'rgba(255, 224, 132, 0.55)';
    ctx.shadowBlur = 12;
    if (this.hasCustomTalisman && this.imgTalisman.complete && this.imgTalisman.naturalWidth > 0) {
      ctx.drawImage(this.imgTalisman, -tw * 0.5, -th * 0.5, tw, th);
    } else {
      ctx.fillStyle = '#f8d264';
      ctx.strokeStyle = '#9c5414';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-tw * 0.5, -th * 0.5, tw, th, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(-12, -24, 24, 5);
      ctx.fillRect(-3, -32, 6, 48);
    }
    ctx.shadowBlur = 0;

    // Paint hotdog sauce dab ONLY when laTalismanOutcome === 'hotdog_sauce'
    if (this.hasHotdogStain()) {
      ctx.fillStyle = 'rgba(220, 38, 38, 0.92)';
      ctx.beginPath();
      ctx.ellipse(tw * 0.24, th * 0.25, 14, 10, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(250, 204, 21, 0.94)';
      ctx.beginPath();
      ctx.ellipse(tw * 0.14, th * 0.34, 9, 6.5, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  }

  // =========================================================================
  // 4. STARRY ALPS + GENUINE PAST CALLER CALLBACKS -> CHALET PUSH-IN
  // =========================================================================

  private renderStarryCallbackStage(): void {
    const realLines = (this.chronicle.callerHighlightLines || []).filter(Boolean).slice(0, 2);
    const callbackHtml =
      realLines.length > 0
        ? realLines.map((l) => `<div class="v4-cb-line">✦ ${l}</div>`).join('')
        : `<div class="v4-cb-line">✦ 今晚从直播间匆匆飞出来，一抬头竟撞见这么干净的雪山月色。</div>`;

    const pigComment =
      this.piggyPushCount > 0
        ? '小红猪老实缩回座椅角了，窗外正好看见半山腰亮灯的小木屋。'
        : '推开车厢门，半山腰亮灯的小木屋就在前面。';

    this.host.innerHTML = `
      <div class="v4-scene-photo-stage" style="background-image:url('${ASSETS.world.alpsNight}')">
        <div class="v4-scene-top-pill">
          <span class="v4-act-badge">第三幕 · 雪山星空</span>
          <span class="v4-step-tag">抵达阿尔卑斯</span>
        </div>

        <div class="v4-scene-bottom-dock">
          <div class="v4-cozy-card">
            <div class="v4-cc-line">谭道友望着山腰：「今晚这路兜这么大圈……想想直播间刚才那一屋子热闹，还挺神奇。」</div>
            <div class="v4-cb-list">${callbackHtml}</div>
            <div class="v4-cc-sub">${pigComment}</div>
            <button type="button" class="btn-gold v4-main-cta" id="act3EnterCabinBtn">🏡 推开前方亮灯的小木屋</button>
          </div>
        </div>
      </div>
    `;

    this.host.querySelector('#act3EnterCabinBtn')?.addEventListener('click', () => {
      this.cb.onSound?.('magic');
      this.stage = 'push_to_cabin';
      this.pushProgress = 0;
      this.renderStage();
    });
  }

  private renderPushToCabin(): void {
    this.host.innerHTML = `
      <div class="v4-canvas-stage-wrap full">
        <canvas class="v4-stage-canvas" id="act3PushCanvas"></canvas>
      </div>
    `;
    this.canvas = this.host.querySelector('#act3PushCanvas');
    if (!this.canvas) {
      this.cb.onComplete();
      return;
    }
    this.ctx = this.canvas.getContext('2d');
    this.resizeCanvas();
    this.lastTime = performance.now();
    this.loopPushToCabin();
  }

  private loopPushToCabin = (now = performance.now()): void => {
    if (this.destroyed || this.stage !== 'push_to_cabin') return;
    const dt = Math.min(0.05, Math.max(0.01, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.pushProgress = Math.min(1, this.pushProgress + dt / 1.15);

    const ctx = this.ctx;
    if (ctx) {
      const w = this.cWidth;
      const h = this.cHeight;
      const ease = this.pushProgress * this.pushProgress * (3 - 2 * this.pushProgress);
      ctx.save();
      ctx.scale(this.dpr, this.dpr);
      ctx.clearRect(0, 0, w, h);

      const zoom = 1 + ease * 0.42;
      ctx.translate(w * 0.5, h * 0.5);
      ctx.scale(zoom, zoom);
      ctx.translate(-w * 0.5, -h * 0.5);

      if (this.imgAlpsNight.complete && this.imgAlpsNight.naturalWidth > 0) {
        const s = Math.max(w / this.imgAlpsNight.naturalWidth, h / this.imgAlpsNight.naturalHeight);
        const dw = this.imgAlpsNight.naturalWidth * s;
        const dh = this.imgAlpsNight.naturalHeight * s;
        ctx.drawImage(this.imgAlpsNight, (w - dw) * 0.5, (h - dh) * 0.5, dw, dh);
      }

      if (this.imgCabinLit.complete && this.imgCabinLit.naturalWidth > 0) {
        ctx.globalAlpha = ease;
        const s = Math.max(w / this.imgCabinLit.naturalWidth, h / this.imgCabinLit.naturalHeight);
        const dw = this.imgCabinLit.naturalWidth * s;
        const dh = this.imgCabinLit.naturalHeight * s;
        ctx.drawImage(this.imgCabinLit, (w - dw) * 0.5, (h - dh) * 0.5, dw, dh);
      }
      ctx.restore();
    }

    if (this.pushProgress >= 1) {
      this.cb.onComplete();
      return;
    }
    this.rafId = requestAnimationFrame(this.loopPushToCabin);
  };

  public destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    this.root.remove();
  }
}
