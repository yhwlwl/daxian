import {
  BroadcastChronicle,
  ChronicleSouvenir,
  JourneyPostcard,
  JourneyState,
  JourneyStopId,
  TanState,
} from '../types';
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

const LA_SUNSET_CHOICES = [
  { id: 'peach', label: '🍑 粉橙蜜桃落日', reply: '猜对了大半！圣莫尼卡天际直接烧出一片粉橙蜜桃霞，摩天轮跟着全亮了！' },
  { id: 'gold', label: '💰 财神金光晚霞', reply: '哈哈大仙果然满脑子发大财——太平洋海面真泛起一整片鎏金晚风！' },
  { id: 'violet', label: '🌌 紫粉浪漫星霞', reply: '绝了！天边紫红晚霞混着第一颗晚星亮起来，全网弹幕都在狂截图！' },
];

const LONDON_FORTUNES = [
  '“转角总有暖灯留着给你，2027 淋不到一场烦心雨。”',
  '“牛顿在伦敦书店留了张字条：今晚雪夜归笑死了大仙管。”',
  '“伦敦的细雪落在肩头，把一整年的疲惫轻轻抖落。”',
];

const SWISS_SOUVENIRS = [
  { id: 'mulled_cup', label: '🍷 热红酒木杯', note: '瑞士圣诞市集挑的暖手热红酒木杯，带着肉桂与柑橘香气。' },
  { id: 'snowglobe', label: '🔮 雪山水晶球', note: '轻轻一晃就有阿尔卑斯细雪落下的手工雪山水晶球。' },
  { id: 'chocolate', label: '🍫 手工松露巧克力', note: '大仙也要吃饭！顺手囤的一盒瑞士圣诞限定松露巧克力。' },
  { id: 'wood_piggy', label: '🐷 木雕小红猪', note: '在童话市集一眼挑中的木雕小红猪，这次绝不会精准避开！' },
];

/**
 * Act 9: Deeply Interactive 3-Stop Christmas Travel Broadcast (Los Angeles, London, Swiss Town)
 * ordered so the player's self-divined destination is ALWAYS Stop #1!
 *
 * - Keeps Daxian's live expressive avatar, Tan Daoyou, live outdoor danmaku, and optional
 *   player live speech right inside every stop.
 * - Distinct tactile gameplay per stop (LA sunset forecast + Ferris wheel lighting; London snowy
 *   bookshop fortune + REAL hand-drawn talisman callback; Swiss Town souvenir picker + teleport
 *   compass calibration).
 * - Finishing Stop #3 hands off smoothly into Act 10's 11-step Alps Grand Finale!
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
  private chronicle: BroadcastChronicle;
  private armedAt = 0;

  // Stop-specific state
  private laChosenSunset: string | null = null;
  private londonQuote: string | null = null;
  private swissSelectedSouvenir: (typeof SWISS_SOUVENIRS)[number] | null = null;
  private outdoorDanmaku: Array<{ sender: string; text: string; isHost?: boolean }> = [];

  public onStateChange?: (state: JourneyState) => void;
  public onSouvenirPicked?: (souvenir: ChronicleSouvenir) => void;
  public onSound?: (sfx: 'magic' | 'christmas' | 'glint' | 'speak' | 'stamp') => void;
  public onChat?: (sender: string, text: string, isTan?: boolean) => void;
  public onEnterAlpsFinale?: (state: JourneyState) => void;

  constructor(
    container: HTMLElement,
    state: JourneyState,
    tan: TanState,
    chronicle: BroadcastChronicle
  ) {
    this.state = structuredClone(state);
    this.tan = structuredClone(tan);
    this.chronicle = structuredClone(chronicle);
    this.armedAt = performance.now() + 340;

    this.root = document.createElement('div');
    this.root.className = 'journey-overlay';
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    container.appendChild(this.root);

    // Pre-hydrate Swiss souvenir if resumed
    const prevSwiss = this.chronicle.journeySouvenirs.find((s) => s.stopId === 'swiss_town');
    if (prevSwiss) {
      this.swissSelectedSouvenir =
        SWISS_SOUVENIRS.find((x) => x.label === prevSwiss.item) || SWISS_SOUVENIRS[0];
    }

    this.renderStop();
    this.startLoop();
  }

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
    this.root.remove();
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  private currentStopId(): JourneyStopId {
    return this.state.route[this.state.stepIndex] || 'swiss_town';
  }

  private hasInteractedCurrent(): boolean {
    return this.state.interactedStops.includes(this.currentStopId());
  }

  private buildPersonalizedCallbackLine(stopId: JourneyStopId): string {
    const m = this.tan.memory;
    if (stopId === 'la') {
      if (this.tan.muteCount > 0) {
        return `（吹着加州海风，我差点忘了今晚被您禁言 ${this.tan.muteCount} 回的委屈哈哈！）`;
      }
      if (m.piggyHistory.some((p) => p.avoidedFive)) {
        return '（放心大仙，太平洋这么大，六选五避开小红猪也能被海风吹成好运气！）';
      }
      return '（全直播间 88 万老铁都在跟着大仙一起吹太平洋落日晚风！）';
    }
    if (stopId === 'london') {
      if (this.chronicle.drawnTalismans.length > 0) {
        return '（大仙你看！我把您今晚亲笔画的那张灵符一路揣到伦敦，古董书店老板都看呆了！）';
      }
      if (this.tan.customRules.length > 0) {
        return `（连伦敦书店老板都听说了您的新行规「${this.tan.customRules[0]}」，吓得连夜背诵！）`;
      }
      return '（伦敦今夜没下烦心雨，只有温柔圣诞细雪，连牛顿都给大仙鼓掌！）';
    }
    if (stopId === 'swiss_town') {
      if (m.piggyHistory.length > 0) {
        return '（传送法力偏了五公里落进雪夜童话市集——跟猜猪一样自带浪漫偏差！）';
      }
      return '（先在童话木屋市集挑件纪念品，再校准坐标飞上阿尔卑斯山巅！）';
    }
    return '（准备冲向阿尔卑斯山巅终章！）';
  }

  private pushOutdoorDanmaku(sender: string, text: string, isHost = false): void {
    this.outdoorDanmaku.push({ sender, text, isHost });
    if (this.outdoorDanmaku.length > 3) this.outdoorDanmaku.shift();
    const box = this.root.querySelector('#journeyDanmakuStream');
    if (box) {
      box.innerHTML = this.outdoorDanmaku
        .map(
          (d) =>
            `<div class="jd-bullet ${d.isHost ? 'host' : ''}"><b>${this.escapeHtml(
              d.sender
            )}：</b>${this.escapeHtml(d.text)}</div>`
        )
        .join('');
    }
  }

  private renderStop(): void {
    const stopId = this.currentStopId();
    // If route reached 'alps', hand straight off to Act 10 Alps Grand Finale!
    if (stopId === 'alps') {
      const copy = structuredClone(this.state);
      this.destroy();
      this.onEnterAlpsFinale?.(copy);
      return;
    }

    const cfg = JOURNEY_STOPS[stopId];
    const done = this.hasInteractedCurrent();
    const stepNo = this.state.stepIndex + 1;
    const total = this.state.route.length;
    const nextStopId = this.state.route[this.state.stepIndex + 1] || 'alps';
    const nextIsAlps = nextStopId === 'alps';
    const callbackLine = this.buildPersonalizedCallbackLine(stopId);
    const latestTalisman =
      this.chronicle.drawnTalismans.length > 0
        ? this.chronicle.drawnTalismans[this.chronicle.drawnTalismans.length - 1]
        : null;

    this.armedAt = performance.now() + 300;
    this.outdoorDanmaku = [
      {
        sender: '外景弹幕',
        text: cfg.chatBurst[0] || `哇塞真的飞来${cfg.city}开外景直播啦！`,
      },
    ];
    this.seedAmbientParticles(stopId);

    // Build stop-specific interactive mid-stage centerpiece!
    let centerWidgetHtml = '';
    if (!done) {
      if (stopId === 'la') {
        centerWidgetHtml = `
          <div class="journey-interactive-card">
            <div class="jic-title">🌅 圣莫尼卡落日盲测 · 点亮海滨摩天轮</div>
            <div class="jic-sub">先凭直觉预测今夜洛杉矶落日颜色，再点亮摩天轮吹晚风：</div>
            <div class="jic-chips">
              ${LA_SUNSET_CHOICES.map(
                (c) => `
                <button type="button" class="jic-chip ${
                  this.laChosenSunset === c.id ? 'active' : ''
                }" data-la-sunset="${c.id}">${c.label}</button>
              `
              ).join('')}
            </div>
            <button type="button" class="btn-gold journey-cta" id="journeyInteractBtn">
              ${this.laChosenSunset ? '🎡 点亮落日摩天轮 & 盖邮戳' : '🎡 直接凭仙气点亮摩天轮'}
            </button>
          </div>
        `;
      } else if (stopId === 'london') {
        centerWidgetHtml = `
          <div class="journey-interactive-card">
            <div class="jic-title">📚 伦敦雪夜古董书店 & 红电话亭奇遇</div>
            ${
              latestTalisman
                ? `
              <div class="london-talisman-callback">
                <img src="${latestTalisman.dataUrl}" alt="大仙亲笔灵符" class="ltc-img" />
                <div class="ltc-copy">
                  <b>✨ 亲笔灵符重现彩蛋！</b>
                  <div>谭道友一路珍藏着你亲手画的【${this.escapeHtml(
                    latestTalisman.label
                  )}】，伦敦雪夜里还亮着朱砂暖光！</div>
                </div>
              </div>
            `
                : `<div class="jic-sub">大本钟亮着暖光，推开雪夜古董书店找一张专属圣诞奇遇签文吧！</div>`
            }
            <button type="button" class="btn-gold journey-cta" id="journeyInteractBtn">
              🔔 推开圣诞书店 & 抽奇遇签文
            </button>
          </div>
        `;
      } else {
        // swiss_town
        centerWidgetHtml = `
          <div class="journey-interactive-card">
            <div class="jic-title">🛷 传送偏了五公里 · 瑞士雪夜市集寻宝</div>
            <div class="jic-sub">先挑一件带去阿尔卑斯山的圣诞纪念品（后面会挂上你的圣诞树哦！）：</div>
            <div class="jic-souvenir-grid">
              ${SWISS_SOUVENIRS.map(
                (s) => `
                <button type="button" class="jic-souv-btn ${
                  this.swissSelectedSouvenir?.id === s.id ? 'active' : ''
                }" data-swiss-souv="${s.id}">${s.label}</button>
              `
              ).join('')}
            </div>
            <button type="button" class="btn-gold journey-cta" id="journeyInteractBtn">
              ${
                this.swissSelectedSouvenir
                  ? `🧭 收好【${this.swissSelectedSouvenir.label}】并校准雪山坐标`
                  : '🧭 挑好纪念品 · 校准阿尔卑斯坐标'
              }
            </button>
          </div>
        `;
      }
    } else {
      const extraNote =
        stopId === 'london' && this.londonQuote
          ? this.londonQuote
          : stopId === 'swiss_town' && this.swissSelectedSouvenir
          ? `已将【${this.swissSelectedSouvenir.label}】收入圣诞行囊！`
          : cfg.blessing;

      centerWidgetHtml = `
        <div class="journey-postcard-pop">
          <div class="jp-head">📮 已盖大仙亲印 · ${this.escapeHtml(cfg.city)}</div>
          <div class="jp-cap">${this.escapeHtml(cfg.postcardCaption)}</div>
          <div class="jp-bless">“${this.escapeHtml(extraNote)}”</div>
          ${
            stopId === 'london' && latestTalisman
              ? `<div class="jp-talisman-badge">📜 亲笔灵符「${this.escapeHtml(
                  latestTalisman.label
                )}」已获伦敦书店认证！</div>`
              : ''
          }
        </div>
      `;
    }

    this.root.innerHTML = `
      <div class="journey-stage" id="journeyStage" data-stop-id="${stopId}">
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
                const shortName =
                  id === 'swiss_town'
                    ? '瑞士小镇'
                    : id === 'alps'
                    ? '阿尔卑斯'
                    : JOURNEY_STOPS[id].city.split(' · ')[0];
                return `<span class="j-dot ${cls}">${shortName}</span>`;
              })
              .join('')}
          </div>
          <div class="journey-live-bar">
            <div class="j-host-badge">
              <img src="./assets/daxian_avatar.jpg" alt="笑死了大仙" class="j-host-avatar" />
              <span>笑死了大仙 · 移动外景 LIVE ${stepNo}/${total}</span>
            </div>
            <span class="j-viewer-pill">👥 68.8w</span>
          </div>
          <h2 class="journey-city-title">${this.escapeHtml(cfg.city)}</h2>
          <div class="journey-city-sub">${this.escapeHtml(cfg.subtitle)}</div>
        </div>

        <div class="journey-mid-area" id="journeyTapZone">
          ${centerWidgetHtml}
        </div>

        <div class="journey-bottom">
          <div class="journey-danmaku-stream" id="journeyDanmakuStream">
            ${this.outdoorDanmaku
              .map(
                (d) =>
                  `<div class="jd-bullet"><b>${this.escapeHtml(d.sender)}：</b>${this.escapeHtml(
                    d.text
                  )}</div>`
              )
              .join('')}
          </div>

          <div class="journey-dialogue">
            <div class="jd-row host">
              <span class="jd-tag">笑死了大仙</span>
              <span>${this.escapeHtml(
                done
                  ? stopId === 'la' && this.laChosenSunset
                    ? LA_SUNSET_CHOICES.find((c) => c.id === this.laChosenSunset)?.reply ||
                      cfg.interactDaxianLine
                    : cfg.interactDaxianLine
                  : cfg.daxianIntro
              )}</span>
            </div>
            <div class="jd-row tan">
              <span class="jd-tag">谭道友</span>
              <span>${this.escapeHtml(
                (done ? cfg.interactTanLine : cfg.tanIntro) + ' ' + callbackLine
              )}</span>
            </div>
          </div>

          <form class="journey-chat-form" id="journeyChatForm">
            <input type="text" id="journeyChatInput" maxlength="48" placeholder="大仙外景随口说一句（可选）…" autocomplete="off" />
            <button type="submit" class="journey-say-btn">发弹幕</button>
          </form>

          ${
            done
              ? `
            <div class="journey-actions">
              <button type="button" class="btn-gold journey-cta" id="journeyNextBtn">
                ${
                  nextIsAlps
                    ? '🏔️ 飞向终站：阿尔卑斯雪山之巅（终章大戏）'
                    : `✈️ 飞往下一站：${
                        nextStopId === 'swiss_town'
                          ? '瑞士小镇'
                          : JOURNEY_STOPS[nextStopId].city.split(' · ')[0]
                      }`
                }
              </button>
            </div>
          `
              : ''
          }
        </div>
      </div>
    `;

    this.canvas = this.root.querySelector('#journeyFxCanvas') as HTMLCanvasElement | null;
    this.ctx = this.canvas?.getContext('2d') || null;
    this.resizeCanvas();

    // Stop-specific option bindings
    this.root.querySelectorAll('[data-la-sunset]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.laChosenSunset = (btn as HTMLElement).dataset.laSunset || null;
        this.onSound?.('glint');
        this.renderStop();
      });
    });

    this.root.querySelectorAll('[data-swiss-souv]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = (btn as HTMLElement).dataset.swissSouv;
        this.swissSelectedSouvenir = SWISS_SOUVENIRS.find((s) => s.id === id) || SWISS_SOUVENIRS[0];
        this.onSound?.('glint');
        this.renderStop();
      });
    });

    // Optional live player speech right inside outdoor broadcast!
    this.root.querySelector('#journeyChatForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = this.root.querySelector('#journeyChatInput') as HTMLInputElement | null;
      const val = inp?.value.trim() || '';
      if (!val) return;
      if (inp) inp.value = '';
      this.onSound?.('speak');
      this.pushOutdoorDanmaku('笑死了大仙', val, true);
      this.onChat?.('笑死了大仙（外景）', val, false);
      this.spawnBurst(stopId);
      window.setTimeout(() => {
        this.pushOutdoorDanmaku('谭道友', `收到大仙指示！「${val.slice(0, 14)}」已记进今晚外景名场面！`);
      }, 600);
    });

    const triggerStopInteraction = (clientX?: number, clientY?: number) => {
      if (performance.now() < this.armedAt) return;
      this.spawnBurst(stopId, clientX, clientY);
      if (this.hasInteractedCurrent()) {
        this.onSound?.('glint');
        return;
      }

      // Auto-select sensible default if player tapped main CTA directly
      if (stopId === 'la' && !this.laChosenSunset) {
        this.laChosenSunset = 'peach';
      }
      if (stopId === 'london' && !this.londonQuote) {
        this.londonQuote =
          LONDON_FORTUNES[Math.floor(Math.random() * LONDON_FORTUNES.length)];
      }
      if (stopId === 'swiss_town' && !this.swissSelectedSouvenir) {
        this.swissSelectedSouvenir = SWISS_SOUVENIRS[0];
      }

      // Record real journey souvenir into chronicle!
      let souvenir: ChronicleSouvenir;
      if (stopId === 'la') {
        const picked = LA_SUNSET_CHOICES.find((c) => c.id === this.laChosenSunset);
        souvenir = {
          stopId: 'la',
          item: '🎡 圣莫尼卡落日胶片',
          note: `在洛杉矶猜中${picked?.label || '晚霞'}，亲手点亮圣莫尼卡海滨摩天轮！`,
        };
      } else if (stopId === 'london') {
        souvenir = {
          stopId: 'london',
          item: '📚 伦敦圣诞奇遇书签',
          note: this.londonQuote || '在伦敦雪夜书店抽中了温暖的圣诞签文。',
        };
      } else {
        const sv = this.swissSelectedSouvenir || SWISS_SOUVENIRS[0];
        this.state.chosenSouvenir = sv.label;
        souvenir = {
          stopId: 'swiss_town',
          item: sv.label,
          note: sv.note,
        };
      }

      this.onSouvenirPicked?.(souvenir);
      this.state.interactedStops.push(stopId);
      const card: JourneyPostcard = {
        stopId,
        city: cfg.city,
        caption: cfg.postcardCaption,
        blessing: this.londonQuote && stopId === 'london' ? this.londonQuote : cfg.blessing,
        souvenir: souvenir.item,
      };
      if (!this.state.postcards.some((p) => p.stopId === stopId)) {
        this.state.postcards.push(card);
      }

      this.onSound?.('magic');
      cfg.chatBurst.forEach((line) => {
        this.onChat?.('外景弹幕', line, false);
        this.pushOutdoorDanmaku('外景弹幕', line);
      });
      this.onStateChange?.(structuredClone(this.state));
      this.renderStop();
      this.spawnBurst(stopId);
    };

    this.root.querySelector('#journeyInteractBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      triggerStopInteraction();
    });

    this.root.querySelector('#journeyNextBtn')?.addEventListener('click', () => {
      if (performance.now() < this.armedAt) return;
      this.state.stepIndex++;
      this.onSound?.('magic');
      this.onStateChange?.(structuredClone(this.state));
      if (nextIsAlps || this.currentStopId() === 'alps') {
        const copy = structuredClone(this.state);
        this.destroy();
        this.onEnterAlpsFinale?.(copy);
      } else {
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
    const count = stopId === 'la' ? 24 : 44;
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: stopId === 'la' ? 20 + Math.random() * 24 : (Math.random() - 0.5) * 16,
        vy: stopId === 'la' ? -8 - Math.random() * 14 : 18 + Math.random() * 34,
        size: stopId === 'la' ? 2.5 + Math.random() * 3.5 : 1.6 + Math.random() * 3.2,
        alpha: 0.4 + Math.random() * 0.55,
        life: 0,
        maxLife: 999,
        color: stopId === 'la' ? '#ffe0a3' : '#edf7ff',
        kind: stopId === 'la' ? 'petal' : 'snow',
      });
    }
  }

  private spawnBurst(stopId: JourneyStopId, clientX?: number, clientY?: number): void {
    const rect = this.root.getBoundingClientRect();
    const cx = clientX ? clientX - rect.left : rect.width * 0.5;
    const cy = clientY ? clientY - rect.top : rect.height * 0.42;

    for (let i = 0; i < 24; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 45 + Math.random() * 150;
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 24,
        size: 3 + Math.random() * 4.5,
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
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}
