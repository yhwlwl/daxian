import { ASSETS } from './assets';
import { Panorama25DEngine, PanoHotspot } from '../engine/panorama25d';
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

type Act3SubView = 'market' | 'snowglobe' | 'dispatch' | 'train_ride' | 'push_to_cabin';
type TrainWeather = 'snow' | 'starry' | 'warm_glow';

/**
 * V4.0 Act 3: 瑞士 · 开往雪山的列车 (2～3 分钟 · 童话感、无限时压力)
 * 1. 雪堆落地（「这次国家倒是对了。」）
 * 2. 2.5D 圣诞市集自由探索（使用精绘 swiss_market_pano.jpg：雪人/铜铃/圣诞帽/俗钱砍价彩蛋）
 * 3. 水晶球 4 层 DIY（底座/建筑/主角/飘雪 + DeviceMotion 摇晃与划屏实时飘雪）
 * 4. 列车调度（3 道岔观察谜题 + 小红猪捣乱把谭道友行李送进猪猪车厢 + 拉汽笛发车追车动画）
 * 5. 多层视差雪国列车（小镇→森林→峡谷→雪山 + 呼风唤雨 + 车窗拍照）
 * 6. 连续运镜推近阿尔卑斯亮灯木屋（零黑屏断层）
 */
export class V4Act3SwissOverlay {
  private root: HTMLElement;
  private panoHost!: HTMLElement;
  private modalSlot!: HTMLElement;
  private statusStrip!: HTMLElement;
  private danmakuBox!: HTMLElement;
  private pano: Panorama25DEngine | null = null;

  private progress: V4StoryProgress;
  private tan: TanState;
  private chronicle: BroadcastChronicle;
  private cb: V4Act3Callbacks;
  private view: Act3SubView = 'market';

  // Snowglobe DIY state
  private sg: SnowglobeDesign;
  private sgFlakes: Array<{ x: number; y: number; vx: number; vy: number; r: number; a: number }> = [];
  private sgSwirl = 0;
  private sgRaf = 0;
  private motionHandler: ((e: DeviceMotionEvent) => void) | null = null;

  // Rail dispatch state (NO timers!)
  private sw1: 'A' | 'LOW' = 'LOW'; // S1: 'A' -> Passenger Car A, 'LOW' -> goes to S2
  private sw2: 'B' | 'C' = 'C'; // S2: 'B' -> Luggage Car B, 'C' -> Piggy Car C
  private sw3Ready = true;
  private dispatchAnim = 0; // 0..1 animation progress
  private dispatchAnimKind: 'none' | 'crew' | 'sabotage' | 'rescue' | 'depart' = 'none';
  private dispatchMessage = '';
  private dispatchRaf = 0;
  private trainDepartProgress = 0;
  private luggageInPigCar = false;

  // Train ride state
  private trainProgress = 0; // 0..1 across 4 scenic zones
  private trainWeather: TrainWeather = 'snow';
  private trainTanLine = '靠窗坐挺暖和的，外头刚出圣诞小镇。';
  private trainPhotoTaken = false;
  private trainRaf = 0;
  private trainFlakes: Array<{ x: number; y: number; r: number; sp: number }> = [];
  private pushProgress = 0;
  private pushRaf = 0;

  private danmakuLines: Array<{ sender: string; text: string }> = [
    { sender: '草莓味晚风', text: '哇这次真到瑞士了，雪景好童话' },
    { sender: '两点还不睡', text: '大仙一头扎进雪堆里了快拉一下' },
  ];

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

    this.sg = chronicle.snowglobe
      ? { ...chronicle.snowglobe }
      : { base: 'walnut', building: 'chalet', figure: 'red_piggy', weather: 'snow' };

    this.root = document.createElement('div');
    this.root.className = 'v4-overlay v4-scene-overlay';
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    container.appendChild(this.root);

    this.mountShell();
    this.initPanorama();

    if (this.progress.swissTrackPhase === 'departed' && !this.progress.swissTrainDone) {
      this.openTrainRide();
    } else if (!this.progress.swissLanded) {
      this.progress.swissLanded = true;
      this.cb.onProgressChange({ swissLanded: true });
      this.pano?.triggerCrashLand('snow');
      this.cb.onSound?.('boing');
      this.pano?.speakDaxian('噗——满嘴都是雪，但挺软和。', 3.0);
      window.setTimeout(() => {
        this.pano?.speakTan('这次国家倒是对了。前面是圣诞市集，先逛一圈再坐雪山火车。', 4.2);
      }, 900);
    }
  }

  private mountShell(): void {
    this.root.innerHTML = `
      <header class="v4-top-bar">
        <div class="v4-loc-pill">
          <span class="live-dot" style="position:static;width:8px;height:8px;border:none"></span>
          <span>❄️ 第三幕 · 瑞士圣诞小镇</span>
        </div>
        <div class="v4-top-metrics">
          <span class="v4-coin-pill" id="act3CoinPill">💰 俗钱 ${this.chronicle.vulgarCoins ?? 0}</span>
        </div>
      </header>

      <div class="v4-pano-wrap" id="act3PanoHost"></div>

      <div class="v4-bottom-hud">
        <div class="v4-outdoor-danmaku" id="act3Danmaku"></div>
        <div class="v4-status-card" id="act3StatusStrip"></div>
      </div>

      <div class="v4-submodal hidden" id="act3ModalSlot"></div>
    `;

    this.panoHost = this.root.querySelector('#act3PanoHost')!;
    this.modalSlot = this.root.querySelector('#act3ModalSlot')!;
    this.statusStrip = this.root.querySelector('#act3StatusStrip')!;
    this.danmakuBox = this.root.querySelector('#act3Danmaku')!;
    this.renderDanmaku();
    this.renderStatusStrip();
  }

  private pushDanmaku(sender: string, text: string): void {
    this.danmakuLines.push({ sender, text });
    if (this.danmakuLines.length > 2) this.danmakuLines.shift();
    this.renderDanmaku();
  }

  private renderDanmaku(): void {
    this.danmakuBox.innerHTML = this.danmakuLines
      .map((d) => `<div class="v4-dm-row"><b>${this.escapeHtml(d.sender)}：</b>${this.escapeHtml(d.text)}</div>`)
      .join('');
  }

  private refreshCoinsUI(): void {
    const el = this.root.querySelector('#act3CoinPill');
    if (el) el.textContent = `💰 俗钱 ${this.chronicle.vulgarCoins ?? 0}`;
  }

  private buildHotspots(): PanoHotspot[] {
    const spots = new Set(this.progress.swissMarketSpots);
    const sgDone = this.progress.swissSnowglobeDone;
    return [
      {
        id: 'mulled_stall',
        worldX: 0.14,
        markerY: 0.23,
        icon: '🔔',
        label: '铜铃热红酒摊',
        done: this.progress.swissBargainDone,
        highlight: !this.progress.swissBargainDone,
      },
      {
        id: 'snowglobe_stall',
        worldX: 0.28,
        markerY: 0.34,
        icon: '🔮',
        label: sgDone ? '再看看水晶球' : '制作水晶球',
        done: sgDone,
        highlight: !sgDone,
      },
      {
        id: 'christmas_tree_hat',
        worldX: 0.49,
        markerY: 0.23,
        icon: '🎅',
        label: '试戴圣诞帽',
        done: spots.has('christmas_tree_hat'),
      },
      {
        id: 'snowman_plaza',
        worldX: 0.64,
        markerY: 0.34,
        icon: '⛄',
        label: '广场雪人',
        done: spots.has('snowman_plaza'),
      },
      {
        id: 'train_station',
        worldX: 0.85,
        markerY: 0.24,
        icon: '🚂',
        label: '雪山车站调度',
        done: this.progress.swissTrackPhase === 'departed',
        highlight: sgDone && this.progress.swissTrackPhase !== 'departed',
      },
    ];
  }

  private initPanorama(): void {
    this.pano = new Panorama25DEngine(this.panoHost, {
      bgUrl: ASSETS.world.swissMarketPano || ASSETS.world.swissFallback,
      fallbackBgUrl: ASSETS.world.swissFallback,
      worldWidthRatio: 2.35,
      floorY: 0.85,
      theme: 'snow',
      initialX: this.progress.swissDaxianX || 0.42,
      piggyFollower: true,
    });
    this.pano.setHotspots(this.buildHotspots());

    this.pano.onPositionChange = (wx) => {
      this.progress.swissDaxianX = wx;
      this.cb.onProgressChange({ swissDaxianX: wx });
    };

    this.pano.onHotspotArrive = (spot) => {
      this.handleMarketInteract(spot.id);
    };
  }

  private markSpot(id: string): void {
    if (!this.progress.swissMarketSpots.includes(id)) {
      this.progress.swissMarketSpots.push(id);
      this.cb.onProgressChange({ swissMarketSpots: [...this.progress.swissMarketSpots] });
    }
  }

  private handleMarketInteract(id: string): void {
    if (id === 'mulled_stall') {
      this.markSpot('mulled_stall');
      this.cb.onSound?.('christmas');
      this.pano?.spawnSparkleBurst(0.14, 0.55, 18);
      const coins = this.chronicle.vulgarCoins ?? 0;
      if (!this.progress.swissBargainDone) {
        this.progress.swissBargainDone = true;
        this.cb.onProgressChange({ swissBargainDone: true });
        if (coins >= 50) {
          this.cb.onSpendOrGiftCoins(-50, '在瑞士市集用俗钱买了两杯热红酒');
          this.refreshCoinsUI();
          this.pano?.speakDaxian('老板，这两杯热红酒用我刚攒的 50 俗钱结账，找零就算了！', 3.6);
          window.setTimeout(() => {
            this.pano?.speakTan('……他居然真收了。行，你这直播间俗钱汇率挺硬。', 3.6);
          }, 850);
        } else {
          this.pano?.speakDaxian('老板，俗钱没带够，给你免费看一卦抵两杯热红酒行不行？', 3.6);
          window.setTimeout(() => {
            this.pano?.speakTan('老板笑得直接白送两杯，连铜铃都让你白摇了。', 3.4);
          }, 850);
        }
        this.cb.onMoment('在瑞士圣诞市集用俗钱触发热红酒收费梗');
        this.pushDanmaku('前排吃瓜', '俗钱都能跨国消费了，不愧是大仙');
      } else {
        this.pano?.speakDaxian('叮叮当——铜铃声还挺清脆。', 2.4);
      }
    } else if (id === 'christmas_tree_hat') {
      this.markSpot('christmas_tree_hat');
      this.cb.onSound?.('glint');
      this.pano?.spawnSparkleBurst(0.49, 0.52);
      this.pano?.speakDaxian('顺手试戴一下圣诞帽，搭我的圆眼镜还挺顺眼。', 3.0);
      window.setTimeout(() => this.pano?.speakTan('道士帽上面套圣诞帽，风格挺混搭。', 3.0), 750);
    } else if (id === 'snowman_plaza') {
      this.markSpot('snowman_plaza');
      this.cb.onSound?.('boing');
      this.pano?.spawnSparkleBurst(0.62, 0.62);
      this.pano?.speakDaxian('帮雪人把红围巾系正了，小红猪还在旁边拱雪球呢。', 3.2);
      window.setTimeout(() => this.pano?.speakTan('小心它把雪人胡萝卜鼻子啃了。', 3.0), 750);
    } else if (id === 'snowglobe_stall') {
      this.openSnowglobeWorkshop();
    } else if (id === 'train_station') {
      if (!this.progress.swissSnowglobeDone) {
        this.cb.onSound?.('boing');
        this.pano?.speakTan('先去左边水晶球工坊亲手做一个雪山水晶球带去木屋吧，火车不赶时间。', 3.6);
      } else {
        this.openRailDispatch();
      }
    }

    this.pano?.setHotspots(this.buildHotspots());
    this.renderStatusStrip();
  }

  private renderStatusStrip(): void {
    let text = '';
    let cta = '';
    if (!this.progress.swissSnowglobeDone) {
      text = '逛逛瑞士雪夜圣诞市集：去左边的「制作水晶球」DIY 你的专属雪山水晶球。';
      cta = `<button type="button" class="btn-gold v4-mini-cta" id="act3GoGlobe">🔮 去制作水晶球</button>`;
    } else if (this.progress.swissTrackPhase !== 'departed') {
      text = '水晶球装好啦！去最右边的「雪山车站」调度铁轨，坐上雪国列车。';
      cta = `<button type="button" class="btn-gold v4-mini-cta" id="act3GoStation">🚂 去车站调度</button>`;
    } else {
      text = '列车已经驶出车站，进入车厢欣赏雪国旅途。';
      cta = `<button type="button" class="btn-gold v4-mini-cta" id="act3GoTrain">🏔️ 进车厢看雪景</button>`;
    }

    this.statusStrip.innerHTML = `
      <div class="v4-st-text">${this.escapeHtml(text)}</div>
      ${cta}
    `;

    this.statusStrip.querySelector('#act3GoGlobe')?.addEventListener('click', () => {
      this.pano?.walkTo(0.28, 'snowglobe_stall');
    });
    this.statusStrip.querySelector('#act3GoStation')?.addEventListener('click', () => {
      this.pano?.walkTo(0.85, 'train_station');
    });
    this.statusStrip.querySelector('#act3GoTrain')?.addEventListener('click', () => {
      this.openTrainRide();
    });
  }

  // ==================== 水晶球 4 层 DIY（摇晃手机 / 划屏飘雪 + 永久保存） ====================

  private openSnowglobeWorkshop(): void {
    this.view = 'snowglobe';
    this.modalSlot.classList.remove('hidden');
    this.seedSnowglobeFlakes();
    this.renderSnowglobeModal();
  }

  private seedSnowglobeFlakes(): void {
    this.sgFlakes = Array.from({ length: 42 }, () => ({
      x: (Math.random() - 0.5) * 150,
      y: (Math.random() - 0.5) * 150,
      vx: (Math.random() - 0.5) * 18,
      vy: 12 + Math.random() * 24,
      r: 1.5 + Math.random() * 2.5,
      a: 0.45 + Math.random() * 0.55,
    }));
  }

  private renderSnowglobeModal(): void {
    cancelAnimationFrame(this.sgRaf);
    this.detachMotionListener();

    this.modalSlot.innerHTML = `
      <div class="v4-modal-card v4-sg-card">
        <div class="v4-pill-head">
          <span class="v4-act-badge">🔮 定制雪山水晶球</span>
          <button type="button" class="icon-close-btn small" id="sgCloseBtn">✕</button>
        </div>

        <div class="v4-sg-preview-wrap">
          <canvas width="240" height="240" class="v4-sg-canvas" id="sgCanvas"></canvas>
          <div class="v4-sg-hint">滑动水晶球或轻晃手机看飘雪</div>
        </div>

        <div class="v4-sg-options">
          <div class="v4-sg-row">
            <span class="v4-sg-lbl">底座</span>
            <div class="v4-sg-pills">
              <button type="button" class="v4-opt-pill${this.sg.base === 'walnut' ? ' active' : ''}" data-sg-k="base" data-sg-v="walnut">胡桃木</button>
              <button type="button" class="v4-opt-pill${this.sg.base === 'brass' ? ' active' : ''}" data-sg-k="base" data-sg-v="brass">复古铜</button>
              <button type="button" class="v4-opt-pill${this.sg.base === 'ice' ? ' active' : ''}" data-sg-k="base" data-sg-v="ice">冰晶蓝</button>
            </div>
          </div>
          <div class="v4-sg-row">
            <span class="v4-sg-lbl">风景</span>
            <div class="v4-sg-pills">
              <button type="button" class="v4-opt-pill${this.sg.building === 'chalet' ? ' active' : ''}" data-sg-k="building" data-sg-v="chalet">雪夜木屋</button>
              <button type="button" class="v4-opt-pill${this.sg.building === 'tree' ? ' active' : ''}" data-sg-k="building" data-sg-v="tree">圣诞松树</button>
              <button type="button" class="v4-opt-pill${this.sg.building === 'peak' ? ' active' : ''}" data-sg-k="building" data-sg-v="peak">阿尔卑斯峰</button>
            </div>
          </div>
          <div class="v4-sg-row">
            <span class="v4-sg-lbl">主角</span>
            <div class="v4-sg-pills">
              <button type="button" class="v4-opt-pill${this.sg.figure === 'red_piggy' ? ' active' : ''}" data-sg-k="figure" data-sg-v="red_piggy">🐷 小红猪</button>
              <button type="button" class="v4-opt-pill${this.sg.figure === 'lemon_piggy' ? ' active' : ''}" data-sg-k="figure" data-sg-v="lemon_piggy">🍋 柠檬猪</button>
              <button type="button" class="v4-opt-pill${this.sg.figure === 'snowman' ? ' active' : ''}" data-sg-k="figure" data-sg-v="snowman">⛄ 小雪人</button>
            </div>
          </div>
          <div class="v4-sg-row">
            <span class="v4-sg-lbl">飘雪</span>
            <div class="v4-sg-pills">
              <button type="button" class="v4-opt-pill${this.sg.weather === 'snow' ? ' active' : ''}" data-sg-k="weather" data-sg-v="snow">细雪</button>
              <button type="button" class="v4-opt-pill${this.sg.weather === 'gold_dust' ? ' active' : ''}" data-sg-k="weather" data-sg-v="gold_dust">金星尘</button>
              <button type="button" class="v4-opt-pill${this.sg.weather === 'aurora' ? ' active' : ''}" data-sg-k="weather" data-sg-v="aurora">星河雪</button>
            </div>
          </div>
        </div>

        <div class="v4-sg-actions">
          <button type="button" class="btn-ghost" id="sgShakeBtn">❄️ 摇一摇</button>
          <button type="button" class="btn-gold" id="sgSaveBtn">✨ 打包带去雪山木屋</button>
        </div>
      </div>
    `;

    const canvas = this.modalSlot.querySelector('#sgCanvas') as HTMLCanvasElement;
    const loadImg = (url: string) => {
      const im = new Image();
      im.src = url;
      return im;
    };
    const parts = {
      bases: {
        walnut: loadImg(ASSETS.world.snowglobeParts.bases.walnut),
        brass: loadImg(ASSETS.world.snowglobeParts.bases.brass),
        ice: loadImg(ASSETS.world.snowglobeParts.bases.ice),
      },
      scenes: {
        chalet: loadImg(ASSETS.world.snowglobeParts.scenes.chalet),
        tree: loadImg(ASSETS.world.snowglobeParts.scenes.tree),
        peak: loadImg(ASSETS.world.snowglobeParts.scenes.peak),
      },
      figures: {
        red_piggy: loadImg(ASSETS.world.snowglobeParts.figures.red_piggy),
        lemon_piggy: loadImg(ASSETS.world.snowglobeParts.figures.lemon_piggy),
        snowman: loadImg(ASSETS.world.snowglobeParts.figures.snowman),
      },
    };

    const shakeGlobe = (power = 1.0) => {
      this.sgSwirl = Math.min(2.2, this.sgSwirl + power);
      this.sgFlakes.forEach((f) => {
        f.vx += (Math.random() - 0.5) * 95 * power;
        f.vy = -(35 + Math.random() * 80) * power;
      });
    };

    // Swipe / touch swirl
    canvas.addEventListener('pointermove', (e) => {
      if (e.buttons > 0 || e.pointerType === 'touch') {
        shakeGlobe(0.32);
      }
    });
    canvas.addEventListener('pointerdown', () => shakeGlobe(0.85));

    // DeviceMotion physical phone shake
    if (typeof window !== 'undefined' && 'DeviceMotionEvent' in window) {
      this.motionHandler = (ev: DeviceMotionEvent) => {
        const a = ev.accelerationIncludingGravity;
        if (!a) return;
        const mag = Math.hypot(a.x || 0, a.y || 0, a.z || 0);
        if (mag > 16) shakeGlobe(0.95);
      };
      window.addEventListener('devicemotion', this.motionHandler);
    }

    this.modalSlot.querySelectorAll('[data-sg-k]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = (btn as HTMLElement).dataset.sgK as keyof SnowglobeDesign;
        const v = (btn as HTMLElement).dataset.sgV as never;
        this.sg[k] = v;
        this.cb.onSound?.('wood');
        shakeGlobe(0.6);
        this.modalSlot.querySelectorAll(`[data-sg-k="${k}"]`).forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    this.modalSlot.querySelector('#sgShakeBtn')?.addEventListener('click', () => {
      this.cb.onSound?.('christmas');
      shakeGlobe(1.25);
    });

    this.modalSlot.querySelector('#sgCloseBtn')?.addEventListener('click', () => {
      this.closeSnowglobeModal();
    });

    this.modalSlot.querySelector('#sgSaveBtn')?.addEventListener('click', () => {
      this.cb.onSound?.('christmas');
      let previewDataUrl = '';
      try {
        previewDataUrl = canvas.toDataURL('image/png');
      } catch {
        previewDataUrl = '';
      }
      const saved: SnowglobeDesign = { ...this.sg, previewDataUrl };
      this.cb.onSnowglobeSaved(saved);
      this.progress.swissSnowglobeDone = true;
      this.cb.onProgressChange({ swissSnowglobeDone: true });
      this.cb.onMoment('在瑞士圣诞市集亲手做好专属雪山水晶球');
      this.closeSnowglobeModal();
      this.pano?.setHotspots(this.buildHotspots());
      this.renderStatusStrip();
      this.pano?.speakDaxian('水晶球装好啦！去右边车站准备坐火车上雪山。', 3.4);
      this.pano?.walkTo(0.85, null);
    });

    let last = performance.now();
    const renderLoop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      this.sgSwirl = Math.max(0, this.sgSwirl - dt * 0.9);
      this.drawSnowglobeCanvas(canvas, dt, parts);
      this.sgRaf = requestAnimationFrame(renderLoop);
    };
    this.sgRaf = requestAnimationFrame(renderLoop);
  }

  private drawSnowglobeCanvas(
    canvas: HTMLCanvasElement,
    dt: number,
    parts: {
      bases: Record<'walnut' | 'brass' | 'ice', HTMLImageElement>;
      scenes: Record<'chalet' | 'tree' | 'peak', HTMLImageElement>;
      figures: Record<'red_piggy' | 'lemon_piggy' | 'snowman', HTMLImageElement>;
    }
  ): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const cx = w * 0.5;
    const cy = h * 0.42;
    const r = 84;

    ctx.clearRect(0, 0, w, h);

    // Soft glow behind glass globe
    const aura = ctx.createRadialGradient(cx, cy, 14, cx, cy, r + 26);
    aura.addColorStop(
      0,
      this.sg.weather === 'gold_dust'
        ? 'rgba(255, 214, 102, 0.36)'
        : this.sg.weather === 'aurora'
        ? 'rgba(92, 232, 208, 0.32)'
        : 'rgba(138, 210, 255, 0.30)'
    );
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, w, h);

    // Clipped glass sphere interior
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    // Rich starry dome sky
    const sky = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
    if (this.sg.weather === 'aurora') {
      sky.addColorStop(0, '#0a1836');
      sky.addColorStop(0.45, '#134e63');
      sky.addColorStop(1, '#25395b');
    } else if (this.sg.weather === 'gold_dust') {
      sky.addColorStop(0, '#1a1026');
      sky.addColorStop(0.55, '#462638');
      sky.addColorStop(1, '#683c2a');
    } else {
      sky.addColorStop(0, '#0d1a38');
      sky.addColorStop(0.55, '#1f3968');
      sky.addColorStop(1, '#365585');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

    // Subtle twinkling stars inside dome
    ctx.fillStyle = 'rgba(255, 248, 220, 0.72)';
    for (let i = 0; i < 16; i++) {
      const sx = cx - 68 + ((i * 37) % 136);
      const sy = cy - 66 + ((i * 23) % 58);
      ctx.beginPath();
      ctx.arc(sx, sy, i % 3 === 0 ? 1.6 : 1.0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sculpted snowy cushion bed inside dome
    const snowGrad = ctx.createLinearGradient(cx, cy + 30, cx, cy + r);
    snowGrad.addColorStop(0, '#f7fbff');
    snowGrad.addColorStop(0.55, '#dce9fa');
    snowGrad.addColorStop(1, '#b5cae6');
    ctx.fillStyle = snowGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 62, 86, 30, 0, 0, Math.PI * 2);
    ctx.fill();

    // Real 3D Sliced Centerpiece (chalet / Christmas tree / Alpine peak)
    const sceneSprite = parts.scenes[this.sg.building];
    if (sceneSprite && sceneSprite.complete && sceneSprite.naturalWidth > 0) {
      const targetH = 104;
      const drawW = (sceneSprite.naturalWidth / sceneSprite.naturalHeight) * targetH;
      ctx.drawImage(sceneSprite, cx - drawW * 0.58 - 4, cy + 48 - targetH, drawW, targetH);
    }

    // Real 3D Sliced Hero Figure (red piggy / lemon piggy / knitted snowman)
    const figSprite = parts.figures[this.sg.figure];
    if (figSprite && figSprite.complete && figSprite.naturalWidth > 0) {
      const fh = 58;
      const fw = (figSprite.naturalWidth / figSprite.naturalHeight) * fh;
      ctx.drawImage(figSprite, cx + 12, cy + 52 - fh, fw, fh);
    }

    // Swirling snow / gold dust / aurora flakes
    for (const f of this.sgFlakes) {
      f.vy = Math.min(28, f.vy + 42 * dt);
      f.vx *= Math.pow(0.25, dt);
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      if (f.y > r - 8) {
        f.y = -r + 8;
        f.x = (Math.random() - 0.5) * 140;
      }
      if (f.x < -r) f.x = r;
      if (f.x > r) f.x = -r;

      ctx.fillStyle =
        this.sg.weather === 'gold_dust'
          ? `rgba(255, 224, 128, ${f.a})`
          : this.sg.weather === 'aurora'
          ? `rgba(170, 245, 232, ${f.a})`
          : `rgba(255, 255, 255, ${f.a})`;
      ctx.beginPath();
      ctx.arc(cx + f.x, cy + f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Glossy curved glass specular reflection + inner rim shading
    const spec = ctx.createRadialGradient(cx - 32, cy - 34, 4, cx - 26, cy - 26, 62);
    spec.addColorStop(0, 'rgba(255, 255, 255, 0.52)');
    spec.addColorStop(0.45, 'rgba(255, 255, 255, 0.12)');
    spec.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = spec;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.restore();

    // Crisp glass sphere outer highlight ring
    ctx.strokeStyle = 'rgba(255, 245, 225, 0.58)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    // Real 3D Sliced Carved Pedestal Base (walnut / brass / crystal ice)
    const baseSprite = parts.bases[this.sg.base];
    if (baseSprite && baseSprite.complete && baseSprite.naturalWidth > 0) {
      const bw = 136;
      const bh = (baseSprite.naturalHeight / baseSprite.naturalWidth) * bw;
      ctx.drawImage(baseSprite, cx - bw * 0.5, cy + 56, bw, bh);
    }
  }

  private detachMotionListener(): void {
    if (this.motionHandler) {
      window.removeEventListener('devicemotion', this.motionHandler);
      this.motionHandler = null;
    }
  }

  private closeSnowglobeModal(): void {
    cancelAnimationFrame(this.sgRaf);
    this.detachMotionListener();
    this.modalSlot.classList.add('hidden');
    this.view = 'market';
  }

  // ==================== 列车调度（观察道岔 + 小红猪搞破坏突发事故 + 拉汽笛发车） ====================

  private openRailDispatch(): void {
    this.view = 'dispatch';
    this.modalSlot.classList.remove('hidden');
    this.dispatchAnimKind = 'none';
    this.dispatchAnim = 0;

    if (this.progress.swissTrackPhase === 'dispatch_crew') {
      this.sw1 = 'LOW';
      this.sw2 = 'C';
      this.luggageInPigCar = false;
      this.dispatchMessage = '观察铁轨方向：先把道岔 S1 扳向「A 乘客车厢」，安排大仙和谭道友上车。';
    } else if (this.progress.swissTrackPhase === 'piggy_sabotage') {
      this.sw1 = 'LOW';
      this.sw2 = 'C';
      this.luggageInPigCar = true;
      this.dispatchMessage = '小红猪把道岔 S2 扳歪了，谭道友的箱子进了猪猪车厢！把 S2 扳回「B 行李车厢」救出来。';
    } else {
      this.sw1 = 'A';
      this.sw2 = 'B';
      this.luggageInPigCar = false;
      this.dispatchMessage = '人和行李都上对车厢啦！拉响汽笛发车！';
    }

    this.renderDispatchModal();
  }

  private renderDispatchModal(): void {
    cancelAnimationFrame(this.dispatchRaf);
    const phase = this.progress.swissTrackPhase;

    let actionBtnHtml = '';
    if (phase === 'dispatch_crew') {
      actionBtnHtml = `<button type="button" class="btn-gold v4-main-cta" id="dispatchRunBtn">🚆 安排大仙和谭道友登车</button>`;
    } else if (phase === 'piggy_sabotage') {
      actionBtnHtml = this.luggageInPigCar
        ? `<button type="button" class="btn-gold v4-main-cta" id="dispatchRunBtn">🧳 调车救回谭道友的行李</button>`
        : `<button type="button" class="btn-gold v4-main-cta" id="dispatchRunBtn">🧳 运送行李上车</button>`;
    } else if (phase === 'depart_ready') {
      actionBtnHtml = `<button type="button" class="btn-gold v4-main-cta" id="dispatchWhistleBtn">🔔 拉响汽笛 · 正式发车！</button>`;
    } else {
      actionBtnHtml = `<button type="button" class="btn-gold v4-main-cta" id="dispatchToRideBtn">🏔️ 进入雪国列车车厢</button>`;
    }

    this.modalSlot.innerHTML = `
      <div class="v4-modal-card v4-rail-card">
        <div class="v4-pill-head">
          <span class="v4-act-badge">🚂 雪山车站 · 铁轨调度</span>
          <span class="v4-step-tag">观察线路 · 无限时</span>
        </div>

        <canvas width="350" height="218" class="v4-rail-canvas" id="railCanvas"></canvas>

        <div class="v4-switch-row">
          <button type="button" class="v4-sw-btn${this.sw1 === 'A' ? ' active' : ''}" id="toggleSw1Btn">
            🔀 道岔 S1：${this.sw1 === 'A' ? '通往 A 乘客车厢' : '通往下层道岔 S2'}
          </button>
          <button type="button" class="v4-sw-btn${this.sw2 === 'B' ? ' active' : ''}" id="toggleSw2Btn">
            🔀 道岔 S2：${this.sw2 === 'B' ? '通往 B 行李车厢' : '通往 C 猪猪车厢'}
          </button>
        </div>

        <div class="v4-modal-speech">${this.escapeHtml(this.dispatchMessage)}</div>
        ${actionBtnHtml}
      </div>
    `;

    const canvas = this.modalSlot.querySelector('#railCanvas') as HTMLCanvasElement;
    const pigImg = new Image();
    pigImg.src = './assets/prop_piggy_red.png';

    const drawRail = () => this.drawRailCanvas(canvas, pigImg);
    pigImg.onload = drawRail;
    drawRail();

    this.modalSlot.querySelector('#toggleSw1Btn')?.addEventListener('click', () => {
      if (this.dispatchAnimKind !== 'none') return;
      this.cb.onSound?.('wood');
      this.sw1 = this.sw1 === 'A' ? 'LOW' : 'A';
      this.renderDispatchModal();
    });

    this.modalSlot.querySelector('#toggleSw2Btn')?.addEventListener('click', () => {
      if (this.dispatchAnimKind !== 'none') return;
      this.cb.onSound?.('wood');
      this.sw2 = this.sw2 === 'B' ? 'C' : 'B';
      this.renderDispatchModal();
    });

    this.modalSlot.querySelector('#dispatchRunBtn')?.addEventListener('click', () => {
      if (this.dispatchAnimKind !== 'none') return;
      if (phase === 'dispatch_crew') {
        if (this.sw1 !== 'A') {
          this.cb.onSound?.('boing');
          this.dispatchMessage = '不对哦，现在发光铁轨通向下层道岔，先点「道岔 S1」切到 A 乘客车厢。';
          this.renderDispatchModal();
          return;
        }
        this.runDispatchAnimation(canvas, pigImg, 'crew', () => {
          this.progress.swissTrackPhase = 'piggy_sabotage';
          this.cb.onProgressChange({ swissTrackPhase: 'piggy_sabotage' });
          this.sw1 = 'LOW';
          this.sw2 = 'B';
          this.luggageInPigCar = false;
          this.dispatchMessage = '人已上车！现在铁轨已对齐 B 行李车厢，点下面把谭道友的行李推上去。';
          this.renderDispatchModal();
        });
      } else if (phase === 'piggy_sabotage') {
        if (!this.luggageInPigCar) {
          if (this.sw1 !== 'LOW' || this.sw2 !== 'B') {
            this.cb.onSound?.('boing');
            this.dispatchMessage = '先确认 S1 通向下层、S2 通往 B 行李车厢，再推行李上去。';
            this.renderDispatchModal();
            return;
          }
          // Trigger Red Piggy sabotage mid-transit!
          this.runDispatchAnimation(canvas, pigImg, 'sabotage', () => {
            this.sw2 = 'C';
            this.luggageInPigCar = true;
            this.cb.onSound?.('pig_miss');
            this.dispatchMessage = '突发事故！小红猪半路跳上去扳了 S2，把谭道友的箱子送进猪猪车厢了！把 S2 扳回 B 救出来。';
            this.cb.onMoment('瑞士车站小红猪捣乱扳道岔把谭道友行李送进猪车厢');
            this.renderDispatchModal();
          });
        } else {
          if (this.sw2 !== 'B') {
            this.cb.onSound?.('boing');
            this.dispatchMessage = '道岔 S2 还指着 C 猪猪车厢呢，先点一下「道岔 S2」切回 B 行李车厢！';
            this.renderDispatchModal();
            return;
          }
          this.runDispatchAnimation(canvas, pigImg, 'rescue', () => {
            this.luggageInPigCar = false;
            this.progress.swissTrackPhase = 'depart_ready';
            this.cb.onProgressChange({ swissTrackPhase: 'depart_ready' });
            this.cb.onSound?.('pig_win');
            this.dispatchMessage = '谭道友：箱子总算救回来了，小红猪还在月台边转悠呢。拉响汽笛发车吧！';
            this.renderDispatchModal();
          });
        }
      }
    });

    this.modalSlot.querySelector('#dispatchWhistleBtn')?.addEventListener('click', () => {
      if (this.dispatchAnimKind !== 'none') return;
      this.cb.onSound?.('christmas');
      this.dispatchMessage = '呜——汽笛拉响！列车开动，小红猪在月台边狂奔追上来纵身跳上了尾车厢！';
      this.runDispatchAnimation(canvas, pigImg, 'depart', () => {
        this.progress.swissTrackPhase = 'departed';
        this.cb.onProgressChange({ swissTrackPhase: 'departed' });
        this.cb.onMoment('拉响雪国列车汽笛，小红猪追车跳上车厢');
        this.openTrainRide();
      });
    });

    this.modalSlot.querySelector('#dispatchToRideBtn')?.addEventListener('click', () => {
      this.openTrainRide();
    });
  }

  private runDispatchAnimation(
    canvas: HTMLCanvasElement,
    pigImg: HTMLImageElement,
    kind: 'crew' | 'sabotage' | 'rescue' | 'depart',
    onDone: () => void
  ): void {
    this.dispatchAnimKind = kind;
    this.dispatchAnim = 0;
    const duration = kind === 'depart' ? 1900 : 1250;
    const start = performance.now();

    const step = (now: number) => {
      this.dispatchAnim = Math.min(1, (now - start) / duration);
      if (kind === 'sabotage' && this.dispatchAnim > 0.48) {
        this.sw2 = 'C';
      }
      if (kind === 'depart') {
        this.trainDepartProgress = this.dispatchAnim;
      }
      this.drawRailCanvas(canvas, pigImg);
      if (this.dispatchAnim < 1) {
        this.dispatchRaf = requestAnimationFrame(step);
      } else {
        this.dispatchAnimKind = 'none';
        onDone();
      }
    };
    this.dispatchRaf = requestAnimationFrame(step);
  }

  private drawRailCanvas(canvas: HTMLCanvasElement, pigImg: HTMLImageElement): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Snowy night station ground
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#13203b');
    bg.addColorStop(1, '#203354');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Base tracks (inactive dim steel)
    const drawTrack = (pts: Array<[number, number]>, active: boolean) => {
      ctx.save();
      ctx.strokeStyle = active ? '#ffd86b' : 'rgba(180, 200, 230, 0.32)';
      ctx.lineWidth = active ? 5.5 : 3.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (active) {
        ctx.shadowColor = 'rgba(255, 210, 90, 0.75)';
        ctx.shadowBlur = 10;
      }
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.stroke();
      ctx.restore();
    };

    // Main entry -> S1 (x=108, y=108)
    drawTrack([[18, 108], [108, 108]], true);
    // S1 -> Track A (Passenger Car y=48)
    drawTrack([[108, 108], [154, 48], [312, 48]], this.sw1 === 'A');
    // S1 -> S2 (x=176, y=144)
    drawTrack([[108, 108], [148, 144], [184, 144]], this.sw1 === 'LOW');
    // S2 -> Track B (Luggage Car y=112)
    drawTrack([[184, 144], [218, 112], [312, 112]], this.sw1 === 'LOW' && this.sw2 === 'B');
    // S2 -> Track C (Piggy Car y=176)
    drawTrack([[184, 144], [218, 176], [312, 176]], this.sw1 === 'LOW' && this.sw2 === 'C');

    // Switch nodes S1 & S2
    const drawSwitchNode = (x: number, y: number, label: string, highlighted: boolean) => {
      ctx.save();
      ctx.fillStyle = highlighted ? '#f5c451' : '#2a3d66';
      ctx.strokeStyle = '#fff3c4';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = highlighted ? '#251106' : '#ffe8a8';
      ctx.font = '900 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x, y);
      ctx.restore();
    };
    drawSwitchNode(108, 108, 'S1', true);
    drawSwitchNode(184, 144, 'S2', this.sw1 === 'LOW');

    // Three train cars on right side (shift right when departing!)
    const departShift = this.dispatchAnimKind === 'depart' ? this.trainDepartProgress * 145 : 0;
    const drawCar = (y: number, color: string, label: string, sub: string) => {
      const cx = 248 + departShift;
      ctx.save();
      ctx.fillStyle = color;
      ctx.strokeStyle = '#ffd98a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(cx, y - 20, 88, 38, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff9eb';
      ctx.font = '800 10.5px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, cx + 44, y - 3);
      ctx.font = '600 9px "PingFang SC", sans-serif';
      ctx.fillStyle = '#ffe5aa';
      ctx.fillText(sub, cx + 44, y + 11);
      ctx.restore();
    };

    const crewAboard = this.progress.swissTrackPhase !== 'dispatch_crew';
    const luggB = this.progress.swissTrackPhase === 'depart_ready' || this.progress.swissTrackPhase === 'departed';
    drawCar(48, '#a61c28', 'A 乘客车厢', crewAboard ? '🐰大仙 & 谭道友 ✓' : '待登车');
    drawCar(112, '#2d5a7b', 'B 行李车厢', luggB ? '🧳 行李已到位 ✓' : '待装行李');
    drawCar(176, '#6e3450', 'C 猪猪车厢', this.luggageInPigCar ? '⚠️ 错运了箱子!' : '🐷 零食专座');

    // Animated moving token along track
    if (this.dispatchAnimKind === 'crew') {
      const t = this.dispatchAnim;
      const x = 32 + t * 235;
      const y = t < 0.35 ? 108 : t < 0.55 ? 108 - ((t - 0.35) / 0.2) * 60 : 48;
      ctx.font = '22px sans-serif';
      ctx.fillText('🐰', x - 11, y + 7);
    } else if (this.dispatchAnimKind === 'sabotage') {
      const t = this.dispatchAnim;
      const x = 32 + t * 230;
      const y = t < 0.45 ? 108 + (t / 0.45) * 36 : 144 + ((t - 0.45) / 0.55) * 32;
      ctx.font = '20px sans-serif';
      ctx.fillText('🧳', x - 10, y + 6);
      if (t > 0.32 && pigImg.complete) {
        ctx.drawImage(pigImg, 168, 114 - Math.sin(t * Math.PI) * 14, 34, 34);
      }
    } else if (this.dispatchAnimKind === 'rescue') {
      const t = this.dispatchAnim;
      const x = 250 - Math.sin(t * Math.PI) * 70;
      const y = 176 - t * 64;
      ctx.font = '20px sans-serif';
      ctx.fillText('🧳', x - 10, y + 6);
    } else if (this.dispatchAnimKind === 'depart') {
      // Piggy chasing train & leaping onto car!
      const t = this.dispatchAnim;
      const px = 42 + t * 245;
      const leap = t > 0.68 ? Math.sin(((t - 0.68) / 0.32) * Math.PI) * 46 : Math.abs(Math.sin(t * 22)) * 10;
      if (pigImg.complete) {
        ctx.drawImage(pigImg, px, 152 - leap, 36, 36);
      }
      // Steam puffs
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(265 + departShift - i * 18, 22 - i * 4, 7 + i * 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // ==================== 多层视差雪国列车（呼风唤雨 + 拍照 + 连续运镜进木屋） ====================

  private openTrainRide(): void {
    this.view = 'train_ride';
    cancelAnimationFrame(this.dispatchRaf);
    this.modalSlot.classList.remove('hidden');
    this.trainProgress = 0;
    this.trainPhotoTaken = false;
    this.trainFlakes = Array.from({ length: 48 }, () => ({
      x: Math.random() * 380,
      y: Math.random() * 290,
      r: 1.5 + Math.random() * 2.8,
      sp: 45 + Math.random() * 80,
    }));

    this.modalSlot.innerHTML = `
      <div class="v4-train-stage">
        <div class="v4-pill-head">
          <span class="v4-act-badge">🚂 雪国列车 · 开往阿尔卑斯</span>
          <span class="v4-step-tag" id="trainZoneTag">圣诞小镇</span>
        </div>

        <div class="v4-train-window-wrap">
          <canvas width="360" height="270" class="v4-train-canvas" id="trainWindowCanvas"></canvas>
          <div class="v4-train-progress-bar"><div class="v4-train-progress-fill" id="trainProgFill"></div></div>
        </div>

        <div class="v4-modal-speech" id="trainTanSpeech"><b>谭道友：</b>${this.escapeHtml(this.trainTanLine)}</div>

        <div class="v4-weather-row">
          <button type="button" class="v4-opt-pill active" data-tw="snow">❄️ 唤大雪</button>
          <button type="button" class="v4-opt-pill" data-tw="starry">✨ 驱云见星</button>
          <button type="button" class="v4-opt-pill" data-tw="warm_glow">🌤️ 破云暖光</button>
          <button type="button" class="v4-opt-pill gold" id="trainSnapBtn">📸 车窗留念</button>
        </div>

        <button type="button" class="btn-gold v4-main-cta" id="trainArriveBtn" disabled>
          ⏳ 列车正驶向阿尔卑斯雪山…
        </button>
      </div>
    `;

    const canvas = this.modalSlot.querySelector('#trainWindowCanvas') as HTMLCanvasElement;
    const imgTown = new Image();
    imgTown.src = ASSETS.world.swissMarketPano || ASSETS.world.swissFallback;
    const imgForest = new Image();
    imgForest.src = ASSETS.world.swissTrainWindowBg || ASSETS.world.swissFallback;
    const imgAlps = new Image();
    imgAlps.src = ASSETS.world.alpsNight;

    this.modalSlot.querySelectorAll('[data-tw]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const w = (btn as HTMLElement).dataset.tw as TrainWeather;
        this.trainWeather = w;
        this.cb.onSound?.('magic');
        this.modalSlot.querySelectorAll('[data-tw]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.trainTanLine =
          w === 'snow'
            ? '雪突然下大了，你顺手把窗外调成暴雪模式了？'
            : w === 'starry'
            ? '云散得真干脆，整片雪山星空都亮出来了。'
            : '雪夜里居然能透出一点暖光，大仙这法术挺顺手。';
        const sp = this.modalSlot.querySelector('#trainTanSpeech');
        if (sp) sp.innerHTML = `<b>谭道友：</b>${this.escapeHtml(this.trainTanLine)}`;
      });
    });

    this.modalSlot.querySelector('#trainSnapBtn')?.addEventListener('click', () => {
      this.cb.onSound?.('stamp');
      this.trainPhotoTaken = true;
      try {
        this.cb.onTrainPhotoSaved(canvas.toDataURL('image/jpeg', 0.85));
      } catch {
        // ignore
      }
      const btn = this.modalSlot.querySelector('#trainSnapBtn');
      if (btn) btn.textContent = '📸 已保存车窗照';
      this.cb.onMoment('在雪国列车车窗前拍下阿尔卑斯雪景照');
    });

    const arriveBtn = this.modalSlot.querySelector('#trainArriveBtn') as HTMLButtonElement;
    arriveBtn.addEventListener('click', () => {
      cancelAnimationFrame(this.trainRaf);
      this.runContinuousPushToCabin();
    });

    const start = performance.now();
    const rideDuration = 7800; // Leisurely 7.8s scenic transition across all 4 zones, no stress!
    let last = start;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      this.trainProgress = Math.min(1, (now - start) / rideDuration);

      const zoneTag = this.modalSlot.querySelector('#trainZoneTag');
      const zoneName =
        this.trainProgress < 0.25
          ? '1/4 圣诞小镇'
          : this.trainProgress < 0.52
          ? '2/4 雪松森林'
          : this.trainProgress < 0.78
          ? '3/4 峡谷大桥'
          : '4/4 阿尔卑斯雪山';
      if (zoneTag) zoneTag.textContent = zoneName;

      const fill = this.modalSlot.querySelector('#trainProgFill') as HTMLElement | null;
      if (fill) fill.style.width = `${Math.round(this.trainProgress * 100)}%`;

      if (this.trainProgress >= 0.45 && arriveBtn.disabled) {
        arriveBtn.disabled = false;
        arriveBtn.textContent = '🏔️ 列车靠站 · 顺着雪路走去木屋';
      }

      this.drawTrainWindow(canvas, dt, now, imgTown, imgForest, imgAlps);
      this.trainRaf = requestAnimationFrame(tick);
    };
    this.trainRaf = requestAnimationFrame(tick);
  }

  private drawTrainWindow(
    canvas: HTMLCanvasElement,
    dt: number,
    now: number,
    imgTown: HTMLImageElement,
    imgForest: HTMLImageElement,
    imgAlps: HTMLImageElement
  ): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const swayY = Math.sin(now * 0.008) * 1.8;

    ctx.clearRect(0, 0, w, h);

    // Draw smoothly cross-fading multi-zone panoramic landscape with horizontal parallax drift
    const drawLayer = (img: HTMLImageElement, alpha: number, speedOffset: number) => {
      if (alpha <= 0.01 || !img.complete || img.naturalWidth === 0) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      const scale = Math.max((w * 1.55) / img.naturalWidth, (h * 1.1) / img.naturalHeight);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      const scroll = -((now * 0.032 * speedOffset) % Math.max(40, dw - w));
      ctx.drawImage(img, scroll, (h - dh) * 0.5 + swayY, dw, dh);
      ctx.restore();
    };

    const p = this.trainProgress;
    const aTown = Math.max(0, 1 - p * 2.2);
    const aForest = p < 0.5 ? Math.min(1, p * 2.2) : Math.max(0, 1 - (p - 0.5) * 2.4);
    const aAlps = Math.max(0, Math.min(1, (p - 0.46) * 2.2));

    ctx.fillStyle = '#0f1c35';
    ctx.fillRect(0, 0, w, h);
    drawLayer(imgTown, aTown, 1.0);
    drawLayer(imgForest, aForest, 1.25);
    drawLayer(imgAlps, aAlps, 0.85);

    // Weather spell visual response
    if (this.trainWeather === 'warm_glow') {
      const g = ctx.createRadialGradient(w * 0.72, h * 0.28, 12, w * 0.72, h * 0.28, w * 0.7);
      g.addColorStop(0, 'rgba(255, 206, 120, 0.42)');
      g.addColorStop(1, 'rgba(255, 160, 80, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    } else if (this.trainWeather === 'starry') {
      ctx.fillStyle = 'rgba(255, 250, 220, 0.88)';
      for (let i = 0; i < 26; i++) {
        const sx = (i * 53 + Math.sin(now * 0.001 + i) * 4) % w;
        const sy = 12 + ((i * 29) % 105);
        const tw = 0.5 + 0.5 * Math.sin(now * 0.004 + i * 1.7);
        ctx.globalAlpha = tw;
        ctx.beginPath();
        ctx.arc(sx, sy, i % 4 === 0 ? 2 : 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // Soft foreground snowy ridge mist & warm passing lantern bokeh (seamless parallax depth!)
    const bottomMist = ctx.createLinearGradient(0, h - 54, 0, h);
    bottomMist.addColorStop(0, 'rgba(14, 24, 42, 0)');
    bottomMist.addColorStop(1, 'rgba(12, 18, 34, 0.58)');
    ctx.fillStyle = bottomMist;
    ctx.fillRect(0, h - 54, w, 54);

    for (let i = 0; i < 4; i++) {
      const bx = w - (((now * 0.14 + i * 118) % (w + 130)) - 65);
      const by = h - 22 - (i % 2) * 18;
      const bokeh = ctx.createRadialGradient(bx, by, 2, bx, by, 18);
      bokeh.addColorStop(0, 'rgba(255, 224, 152, 0.42)');
      bokeh.addColorStop(1, 'rgba(255, 200, 120, 0)');
      ctx.fillStyle = bokeh;
      ctx.beginPath();
      ctx.arc(bx, by, 18, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fast oblique snow streaks outside window
    const snowScale = this.trainWeather === 'snow' ? 1.0 : 0.25;
    for (const f of this.trainFlakes) {
      f.x -= f.sp * 1.45 * dt;
      f.y += f.sp * 0.45 * dt;
      if (f.x < -8) f.x = w + 8;
      if (f.y > h + 8) f.y = -8;
      ctx.fillStyle = `rgba(255,255,255,${0.75 * snowScale})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle diagonal glass reflection inside train carriage
    const sheen = ctx.createLinearGradient(0, 0, w * 0.65, h * 0.75);
    sheen.addColorStop(0, 'rgba(255, 248, 228, 0.11)');
    sheen.addColorStop(0.35, 'rgba(255, 248, 228, 0.02)');
    sheen.addColorStop(1, 'rgba(255, 248, 228, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(7, 7, w - 14, h - 14);

    // Warm mahogany arched mountain train window frame
    ctx.strokeStyle = '#3b1e10';
    ctx.lineWidth = 14;
    ctx.strokeRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(245, 196, 81, 0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(7, 7, w - 14, h - 14);
  }

  /** Continuous camera glide along snowy path straight into the lit Alps chalet (no black reload cut!) */
  private runContinuousPushToCabin(): void {
    this.view = 'push_to_cabin';
    this.cb.onSound?.('christmas');
    this.modalSlot.innerHTML = `
      <div class="v4-push-stage">
        <canvas width="390" height="620" class="v4-push-canvas" id="pushCabinCanvas"></canvas>
        <div class="v4-push-caption">🏔️ 列车靠站 · 顺着雪路走向阿尔卑斯木屋…</div>
      </div>
    `;

    const canvas = this.modalSlot.querySelector('#pushCabinCanvas') as HTMLCanvasElement;
    const ctx = canvas.getContext('2d');
    const alpsImg = new Image();
    alpsImg.src = ASSETS.world.alpsNight;
    const start = performance.now();
    const duration = 1750;

    const frame = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const ease = t * t * (3 - 2 * t);
      this.pushProgress = ease;

      if (ctx) {
        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);
        const zoom = 1.0 + ease * 0.52;
        if (alpsImg.complete && alpsImg.naturalWidth > 0) {
          const s = Math.max(w / alpsImg.naturalWidth, h / alpsImg.naturalHeight) * zoom;
          const dw = alpsImg.naturalWidth * s;
          const dh = alpsImg.naturalHeight * s;
          ctx.drawImage(alpsImg, (w - dw) * 0.5, (h - dh) * (0.48 + ease * 0.08), dw, dh);
        }
        // Warm cabin lantern glow intensifying as camera pushes right up to the door
        const glow = ctx.createRadialGradient(w * 0.5, h * 0.56, 8, w * 0.5, h * 0.56, w * (0.3 + ease * 0.55));
        glow.addColorStop(0, `rgba(255, 206, 120, ${0.18 + ease * 0.52})`);
        glow.addColorStop(1, 'rgba(20, 12, 8, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, w, h);
      }

      if (t < 1) {
        this.pushRaf = requestAnimationFrame(frame);
      } else {
        this.progress.swissTrainDone = true;
        this.cb.onProgressChange({ swissTrainDone: true });
        this.cb.onComplete();
      }
    };
    this.pushRaf = requestAnimationFrame(frame);
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  public destroy(): void {
    cancelAnimationFrame(this.sgRaf);
    cancelAnimationFrame(this.dispatchRaf);
    cancelAnimationFrame(this.trainRaf);
    cancelAnimationFrame(this.pushRaf);
    this.detachMotionListener();
    this.pano?.destroy();
    this.root.remove();
  }
}
