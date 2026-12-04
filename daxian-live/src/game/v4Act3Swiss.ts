import { ASSETS } from './assets';
import { Panorama25DEngine } from '../engine/panorama25d';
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
  private panorama: Panorama25DEngine | null = null;

  private mulledWineBought = false;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private cWidth = 390;
  private cHeight = 560;
  private dpr = 2;

  private imgMarket = new Image();
  private imgTrainBg = new Image();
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
    this.mulledWineBought = (progress.swissMarketSpots || []).some((spot) => spot === 'mulled_wine' || spot === 'wine_story_v45');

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
    this.panorama?.destroy();
    this.panorama = null;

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
    this.host.innerHTML = `
      <div class="v4-scene-top-pill"><span class="v4-act-badge">第三幕 · 瑞士圣诞市集</span><span class="v4-step-tag">前往雪山列车</span></div>
      <div class="v4-pano-wrap" id="swissMarketPano"></div>
      <div class="v4-bottom-hud">
        <div class="v4-outdoor-danmaku"><div class="v4-dm-row"><b>直播间：</b>这次真到瑞士了！车站往哪边走？</div></div>
        <div class="v4-status-card"><div class="v4-st-text" id="swissWalkStory">大仙抖落帽檐上的雪：总算不是泰晤士河的雾了。点地面走走，再去车站。</div>
          <div id="swissWalkAction"><button type="button" class="btn-gold small" id="act3WalkStation">🚂 走向车站</button></div>
        </div>
      </div>
    `;
    this.panorama = new Panorama25DEngine(this.host.querySelector('#swissMarketPano') as HTMLElement, {
      bgUrl: ASSETS.world.swissMarketPano, worldWidthRatio: 2.15, floorY: 0.85,
      theme: 'snow', initialX: this.progress.swissDaxianX || 0.18, piggyFollower: true,
    });
    this.panorama.setHotspots([
      { id: 'wine_story_v45', worldX: 0.40, markerY: 0.26, icon: '🍷', label: '暖手摊' },
      { id: 'snow_station_v45', worldX: 0.86, markerY: 0.26, icon: '🚂', label: '雪山车站', highlight: true },
    ]);
    this.panorama.speakDaxian('直播间的朋友们，跟本仙一起去雪山！', 4);
    this.panorama.onPositionChange = (x) => {
      if (Math.abs(x - (this.progress.swissDaxianX || 0)) > 0.025) {
        this.progress.swissDaxianX = x;
        this.cb.onProgressChange({ swissDaxianX: x });
      }
    };
    this.panorama.onHotspotArrive = (spot) => {
      const story = this.host.querySelector('#swissWalkStory');
      if (spot.id === 'wine_story_v45') {
        if (!this.mulledWineBought) {
          this.mulledWineBought = true;
          const spots = this.progress.swissMarketSpots || [];
          this.progress.swissMarketSpots = [...spots, 'wine_story_v45'];
          this.cb.onProgressChange({ swissMarketSpots: this.progress.swissMarketSpots });
          this.cb.onSound?.('coin');
          this.cb.onSpendOrGiftCoins(0, '在瑞士市集暖了杯热红酒');
          this.cb.onMoment('瑞士圣诞市集买热红酒暖手');
        }
        this.panorama?.speakTan('本导游请客，俗钱暂时保住了。', 3.5);
        if (story) story.textContent = '热杯子暖着手。大仙：快上车，直播间还等着看雪山呢。';
      } else if (spot.id === 'snow_station_v45') {
        this.panorama?.speakDaxian('花开的时候想来这儿……这次先看看雪。', 4);
        if (story) story.textContent = '最后一班雪山列车进站了。谭道友：先上山，说不定大仙还能给直播间算出点春天。';
        const action = this.host.querySelector('#swissWalkAction');
        if (action) {
          action.innerHTML = '<button type="button" class="btn-gold small" id="act3BoardTrainBtn">🚂 登上雪山列车</button>';
          action.querySelector('#act3BoardTrainBtn')?.addEventListener('click', () => {
            this.cb.onSound?.('christmas');
            this.progress.swissTrackPhase = 'departed';
            this.cb.onProgressChange({ swissTrackPhase: 'departed' });
            this.stage = 'snow_train';
            this.trainElapsed = 0;
            this.trainTunnelTriggered = false;
            this.renderStage();
          });
        }
      }
    };
    this.host.querySelector('#act3WalkStation')?.addEventListener('click', () => this.panorama?.walkTo(0.86, 'snow_station_v45'));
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
          <div class="v4-cc-line" id="act3TrainCaption">列车驶出小镇。大仙望着雪山：等花开的时候，这里一定更好看。</div>
          <div class="v4-cc-sub" id="act3TrainReply">谭道友：今天是冬季限定版，直播间先帮忙验验货。</div>
          <div class="v4-cc-actions">
            <button type="button" class="btn-ghost" id="act3ShareWindowBtn">🪟 带直播间看窗外</button>
            <button type="button" class="btn-ghost" id="act3PiggyTrustBtn" ${this.progress.swissPiggyHasTalisman ? 'disabled' : ''}>📜 ${this.progress.swissPiggyHasTalisman ? '符给小红猪看了' : '把符给小红猪看看'}</button>
            <button type="button" class="btn-gold" id="act3TunnelSkipBtn">🚂 驶向前面的隧道</button>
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
    this.host.querySelector('#act3ShareWindowBtn')?.addEventListener('click', (event) => {
      const caption = this.host.querySelector('#act3TrainCaption');
      const reply = this.host.querySelector('#act3TrainReply');
      if (caption) caption.textContent = '大仙把镜头转向窗外：各位看，雪山这次是真的，不是滤镜。';
      if (reply) reply.textContent = this.hasHotdogStain()
        ? '弹幕：镜头角落那张热狗味的符怎么还在！'
        : '弹幕：等花开了，还要看一次同一座山。';
      (event.currentTarget as HTMLButtonElement).disabled = true;
      this.cb.onMoment('在雪国列车上给直播间看窗外的阿尔卑斯');
    });
    this.host.querySelector('#act3PiggyTrustBtn')?.addEventListener('click', (event) => {
      if (this.progress.swissPiggyHasTalisman) return;
      this.progress.swissPiggyHasTalisman = true;
      this.cb.onProgressChange({ swissPiggyHasTalisman: true });
      this.cb.onMoment('在雪国列车上把亲笔符借给小红猪看');
      const caption = this.host.querySelector('#act3TrainCaption');
      const reply = this.host.querySelector('#act3TrainReply');
      if (caption) caption.textContent = '大仙把符递给小红猪。它小心叼住，摇摇晃晃凑向车窗。';
      if (reply) reply.textContent = this.hasHotdogStain()
        ? '谭道友：它看的是符吗？它闻的是热狗酱吧。'
        : '谭道友：它是不是觉得这也是张车票？';
      const btn = event.currentTarget as HTMLButtonElement;
      btn.disabled = true;
      btn.textContent = '📜 符给小红猪看了';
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

    // A single continuous landscape seen from inside the moving carriage.
    // The previous layer was an exterior train illustration, not a window,
    // and its transparency made a second ghost train float over the valley.
    if (this.imgTrainBg.complete && this.imgTrainBg.naturalWidth > 0) {
      this.drawParallaxCover(ctx, this.imgTrainBg, this.trainElapsed * 18, 1.0);
    } else {
      this.drawParallaxCover(ctx, this.imgAlpsNight, this.trainElapsed * 18, 1.0);
    }

    // Gentle snow particles across window
    ctx.fillStyle = 'rgba(240, 248, 255, 0.82)';
    for (const f of this.flakes) {
      ctx.beginPath();
      ctx.arc(f.x * w, f.y * h, f.r, 0, Math.PI * 2);
      ctx.fill();
    }

    this.drawTrainWindowFrame(ctx, w, h);

    ctx.restore();
  }

  private drawTrainWindowFrame(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    ctx.save();
    const frame = ctx.createLinearGradient(0, 0, 24, 20);
    frame.addColorStop(0, '#24140f');
    frame.addColorStop(0.45, '#754326');
    frame.addColorStop(1, '#2a1710');
    ctx.strokeStyle = frame;
    ctx.lineWidth = 22;
    ctx.strokeRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(235, 188, 115, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(11, 11, w - 22, h - 22);
    const reflection = ctx.createLinearGradient(w * 0.15, 0, w * 0.55, h * 0.4);
    reflection.addColorStop(0, 'rgba(255, 241, 215, 0.11)');
    reflection.addColorStop(0.25, 'rgba(255, 241, 215, 0)');
    reflection.addColorStop(1, 'rgba(255, 241, 215, 0)');
    ctx.fillStyle = reflection;
    ctx.fillRect(12, 12, w - 24, h - 24);
    ctx.restore();
  }

  // =========================================================================
  // 3. TUNNEL EXIT COMEDY: GIANT RED PIGGY + CONDITIONAL TALISMAN STAIN
  // =========================================================================

  private renderTunnelPiggyStage(): void {
    const stained = this.hasHotdogStain();
    const talNote = this.progress.swissPiggyHasTalisman
      ? (stained
        ? '大仙笑哭：「刚把符借给它看，它就叼着热狗酱那一角来抢镜了！」'
        : '谭道友一愣：「刚把符借给它看，它就叼着符跑来抢镜了！」')
      : (stained
        ? '大仙笑哭：「它闻着热狗酱，居然把符从口袋里叼出来抢镜！」'
        : '谭道友一愣：「等等——小红猪什么时候叼走了那张符，还跑来抢镜？！」');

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

    // Continue in the same carriage window as the previous shot.
    this.drawParallaxCover(ctx, this.imgTrainBg, this.trainElapsed * 18, 1.0);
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
    this.drawTrainWindowFrame(ctx, w, h);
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
    this.panorama?.destroy();
    cancelAnimationFrame(this.rafId);
    this.root.remove();
  }
}
