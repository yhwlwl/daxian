import { ASSETS } from './assets';
import {
  BroadcastChronicle,
  BroadcastStats,
  CabinCakeOutcome,
  CabinPlacement,
  TanState,
  V4StoryProgress,
} from '../types';

export interface V4Act4Callbacks {
  onSound?: (sfx: 'christmas' | 'magic' | 'boing' | 'stamp' | 'coin' | 'glint' | 'rocket' | 'wood') => void;
  onProgressChange: (patch: Partial<V4StoryProgress>) => void;
  onPlacementsSaved: (placements: CabinPlacement[]) => void;
  onAwardsGenerated: (awards: Array<{ title: string; reason: string }>) => void;
  onCakeShared: (slices: number) => void;
  onAddCoins: (delta: number, note: string) => void;
  onMoment: (moment: string) => void;
  onComplete: () => void;
}

type Act4Stage = 'hearth_callbacks' | 'cake_comedy' | 'balcony_cast';

/**
 * V4.5 Act 4: 阿尔卑斯木屋 · 炉火重逢与草莓蛋糕喜剧
 *
 * Replaces wall-card placements & 3-button cake chore with atmospheric continuity:
 * 1. Cozy door + hearth glow (`alpsCabinUnlit` -> `alpsCabinLit`) + real past-caller callbacks
 * 2. Direct-Manipulation Strawberry Cake & Piggy Comedy (`cake_comedy`):
 *    - Drag top strawberry to Red Piggy (`fed_piggy_first`)
 *    - Swipe directly across cake to split along swipe angle while Piggy snatches strawberry + gets cream smudges (`piggy_snatched`)
 *    - Slide platter left away from Piggy (`dodged_piggy`)
 * 3. Glowing talisman by frosted window (with sauce stain ONLY if `hotdog_sauce`) beckons out to balcony (Act 5).
 */
export class V4Act4CabinOverlay {
  private root: HTMLElement;
  private host!: HTMLElement;

  private progress: V4StoryProgress;
  private stats: BroadcastStats;
  private tan: TanState;
  private chronicle: BroadcastChronicle;
  private cb: V4Act4Callbacks;

  private stage: Act4Stage = 'hearth_callbacks';

  // Interactive cake canvas state
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private cWidth = 360;
  private cHeight = 320;
  private dpr = 2;

  private imgCabinUnlit = new Image();
  private imgCabinLit = new Image();
  private imgCake = new Image();
  private imgPiggy = new Image();
  private imgAlpsNight = new Image();
  private imgTalisman = new Image();
  private hasCustomTalisman = false;

  private cakeOutcome: CabinCakeOutcome | null = null;
  private cakePlatterShiftX = 0; // -0.22..0
  private strawDragOffset = { x: 0, y: 0 };
  private dragMode: 'none' | 'strawberry' | 'platter' | 'slice' = 'none';
  private swipePoints: Array<{ x: number; y: number }> = [];
  private splitAngle = -0.35;
  private splitGap = 0;
  private piggyDartProgress = 0;
  private rafId = 0;
  private lastTime = 0;
  private destroyed = false;

  constructor(
    container: HTMLElement,
    progress: V4StoryProgress,
    stats: BroadcastStats,
    tan: TanState,
    chronicle: BroadcastChronicle,
    cb: V4Act4Callbacks
  ) {
    this.progress = progress;
    this.stats = stats;
    this.tan = tan;
    this.chronicle = chronicle;
    this.cb = cb;

    this.cakeOutcome = progress.cabinCakeOutcome || chronicle.cabinCakeOutcome || null;
    if (progress.cabinCakeDone) {
      this.stage = 'balcony_cast';
    } else if (progress.cabinCallbacksDone) {
      this.stage = 'cake_comedy';
    } else {
      this.stage = 'hearth_callbacks';
    }

    this.root = document.createElement('div');
    this.root.className = 'v4-overlay v4-cabin-overlay';
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    container.appendChild(this.root);

    this.root.innerHTML = `<div class="v4-act4-shell" id="act4Host"></div>`;
    this.host = this.root.querySelector('#act4Host')!;

    this.preloadAssets();
    this.renderStage();
  }

  private preloadAssets(): void {
    this.imgCabinUnlit.src = ASSETS.world.alpsCabinUnlit;
    this.imgCabinLit.src = ASSETS.world.alpsCabinLit;
    this.imgCake.src = ASSETS.world.cakeWhole;
    this.imgPiggy.src = './assets/prop_piggy_red.png';
    this.imgAlpsNight.src = ASSETS.world.alpsNight;
    const talUrl =
      this.chronicle.drawnTalismans[this.chronicle.drawnTalismans.length - 1]?.dataUrl ||
      this.stats.latestTalismanUrl;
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

    if (this.stage === 'hearth_callbacks') {
      this.renderHearthCallbacks();
    } else if (this.stage === 'cake_comedy') {
      this.renderCakeComedy();
    } else {
      this.renderBalconyCast();
    }
  }

  // =========================================================================
  // 1. DOOR + HEARTH GLOW & REAL CALLER CALLBACKS
  // =========================================================================

  private buildGenuineHearthNotes(): string[] {
    const notes: string[] = [];
    const callLines = (this.chronicle.callerHighlightLines || []).filter(Boolean).slice(-2);
    callLines.forEach((line) => notes.push(line));

    const laOut = this.chronicle.laTalismanOutcome || this.progress.laTalismanOutcome;
    if (laOut === 'hotdog_sauce') {
      notes.push('角上沾了洛杉矶热狗酱的亲笔符，被猪一路认到雪山');
    } else if (laOut === 'balloon_chaos') {
      notes.push('加州海边被气球彩纸追着跑的一团笑声');
    } else if (laOut === 'caught_clean') {
      notes.push('稳稳接住没吹飞的亲笔符，干干净净带进了雪山木屋');
    }

    if (notes.length === 0) {
      notes.push('跨过冬夜雨雪和万里风浪，最后在阿尔卑斯落进一屋炉火');
    }
    return notes.slice(0, 3);
  }

  private renderHearthCallbacks(): void {
    const lit = this.progress.cabinFireplaceLit;
    const bgUrl = lit ? ASSETS.world.alpsCabinLit : ASSETS.world.alpsCabinUnlit;
    const notes = this.buildGenuineHearthNotes();
    const ruleLine =
      this.chronicle.tanRuleOutcome === 'forgiven'
        ? '谭道友抱着茶杯笑道：「今晚那句没跟我计较行规，算欠你顿宵夜。」'
        : this.chronicle.tanRuleOutcome === 'muted'
        ? '谭道友假装咳嗽：「这回在木屋里可没人给我禁言了啊，我先说句圣诞快乐。」'
        : '谭道友把炭火拨旺：「外头零下好几度，屋里可算是暖过来了。」';

    const hearthBody = !lit
      ? `
        <div class="v4-cozy-card">
          <div class="v4-cc-line">推开厚重木门，雪风一下子被隔在门外。屋里黑漆漆的，就壁炉还留着一点余烬。</div>
          <button type="button" class="btn-gold v4-main-cta" id="act4LightHearthBtn">🔥 点燃木屋壁炉</button>
        </div>
      `
      : `
        <div class="v4-cozy-card">
          <div class="v4-cc-line">炉火「噼啪」腾起橘黄暖光，整座雪山木屋一下亮堂起来。</div>
          <div class="v4-cc-sub">${ruleLine}</div>
          <div class="v4-cb-list">
            ${notes.map((n) => `<div class="v4-cb-line">✦ ${n}</div>`).join('')}
          </div>
          <button type="button" class="btn-gold v4-main-cta" id="act4ToCakeBtn">🍰 去桌边看看那块草莓蛋糕</button>
        </div>
      `;

    this.host.innerHTML = `
      <div class="v4-scene-photo-stage" style="background-image:url('${bgUrl}')">
        <div class="v4-scene-top-pill">
          <span class="v4-act-badge">第四幕 · 阿尔卑斯木屋</span>
          <span class="v4-step-tag">${lit ? '炉火融融' : '推门入屋'}</span>
        </div>
        <div class="v4-scene-bottom-dock">${hearthBody}</div>
      </div>
    `;

    this.host.querySelector('#act4LightHearthBtn')?.addEventListener('click', () => {
      this.cb.onSound?.('christmas');
      this.progress.cabinDoorOpened = true;
      this.progress.cabinFireplaceLit = true;
      this.cb.onProgressChange({ cabinDoorOpened: true, cabinFireplaceLit: true });
      this.cb.onMoment('点亮阿尔卑斯雪山木屋壁炉');
      this.renderHearthCallbacks();
    });

    this.host.querySelector('#act4ToCakeBtn')?.addEventListener('click', () => {
      this.cb.onSound?.('glint');
      this.progress.cabinCallbacksDone = true;
      this.progress.cabinPlacementsDone = true;
      this.progress.cabinAwardsDone = true;
      this.cb.onProgressChange({
        cabinCallbacksDone: true,
        cabinPlacementsDone: true,
        cabinAwardsDone: true,
      });
      this.stage = 'cake_comedy';
      this.renderStage();
    });
  }

  // =========================================================================
  // 2. DIRECT-MANIPULATION STRAWBERRY CAKE & PIGGY COMEDY
  // =========================================================================

  private renderCakeComedy(): void {
    const out = this.cakeOutcome;
    const outcomeText: Record<CabinCakeOutcome, { tag: string; line: string; sub: string }> = {
      fed_piggy_first: {
        tag: '🍓 先喂猪猪',
        line: '你把顶上那颗最大最亮的草莓摘下来递到小红猪嘴边——它一口叼走，满足地拱来一根小红丝带！',
        sub: '大仙乐了：「这小家伙比我还先过上圣诞夜。」',
      },
      piggy_snatched: {
        tag: '🎂 切开被抢',
        line: '刀光「刷」地把奶油蛋糕干净劈成两半——结果小红猪一个箭步蹿上来叼走了顶上大草莓，鼻头上蹭得全是白奶油！',
        sub: '谭道友笑得直拍桌：「说好的免费一口，全被它抢先吃成白胡子了。」',
      },
      dodged_piggy: {
        tag: '🍽️ 端盘躲猪',
        line: '你眼疾手快把蛋糕托盘稳稳往左边一移！小红猪扑了个空，眨巴眨巴眼，只好乖乖蹲坐在一旁眼巴巴瞅着。',
        sub: '大仙护住草莓：「先说好，等下只分你半块奶油边。」',
      },
    };

    const dockHtml = out
      ? `
        <div class="v4-outcome-card">
          <div class="v4-outcome-badge">${outcomeText[out].tag}</div>
          <div class="v4-outcome-title">${outcomeText[out].line}</div>
          <div class="v4-outcome-sub">${outcomeText[out].sub}</div>
          <button type="button" class="btn-gold v4-main-cta" id="act4AfterCakeBtn">🪟 去看窗边发亮的亲笔符</button>
        </div>
      `
      : `
        <div class="v4-cozy-card">
          <div class="v4-cc-line">谭道友：「说好的圣诞草莓蛋糕，趁小红猪还没扑上来——你打算怎么下刀？」</div>
          <div class="v4-cc-sub">✨ <b>直接上手操作画面</b>：划过蛋糕切两半 / 把顶上草莓拖给小红猪 / 或把蛋糕盘往左端开！</div>
          <div class="v4-wind-quick-row">
            <button type="button" class="btn-ghost v4-mini-pill" id="act4QuickSliceBtn">🔪 划刀切开</button>
            <button type="button" class="btn-ghost v4-mini-pill" id="act4QuickFeedBtn">🍓 喂草莓给猪</button>
            <button type="button" class="btn-ghost v4-mini-pill" id="act4QuickDodgeBtn">🍽️ 端盘躲开</button>
          </div>
        </div>
      `;

    this.host.innerHTML = `
      <div class="v4-scene-photo-stage" style="background-image:url('${ASSETS.world.alpsCabinLit}')">
        <div class="v4-scene-top-pill">
          <span class="v4-act-badge">第四幕 · 免费一块蛋糕</span>
          <span class="v4-step-tag">${out ? outcomeText[out].tag : '自由整活'}</span>
        </div>
        <div class="v4-cake-canvas-wrap">
          <canvas class="v4-cake-canvas" id="act4CakeCanvas"></canvas>
        </div>
        <div class="v4-scene-bottom-dock">${dockHtml}</div>
      </div>
    `;

    this.canvas = this.host.querySelector('#act4CakeCanvas');
    if (this.canvas) {
      this.ctx = this.canvas.getContext('2d');
      this.resizeCakeCanvas();
      if (!out) {
        this.bindCakeEvents(this.canvas);
      }
      this.lastTime = performance.now();
      this.loopCakeFrame();
    }

    this.host.querySelector('#act4QuickSliceBtn')?.addEventListener('click', () => {
      if (this.cakeOutcome) return;
      this.splitAngle = -0.32;
      this.resolveCakeComedy('piggy_snatched');
    });
    this.host.querySelector('#act4QuickFeedBtn')?.addEventListener('click', () => {
      if (this.cakeOutcome) return;
      this.resolveCakeComedy('fed_piggy_first');
    });
    this.host.querySelector('#act4QuickDodgeBtn')?.addEventListener('click', () => {
      if (this.cakeOutcome) return;
      this.cakePlatterShiftX = -0.18;
      this.resolveCakeComedy('dodged_piggy');
    });
    this.host.querySelector('#act4AfterCakeBtn')?.addEventListener('click', () => {
      this.cb.onSound?.('glint');
      this.stage = 'balcony_cast';
      this.renderStage();
    });
  }

  private resizeCakeCanvas(): void {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    this.cWidth = Math.max(280, Math.round(rect.width || 350));
    this.cHeight = Math.max(220, Math.round(rect.height || 300));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.cWidth * this.dpr);
    this.canvas.height = Math.round(this.cHeight * this.dpr);
  }

  private bindCakeEvents(canvas: HTMLCanvasElement): void {
    const getRel = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - r.left) / Math.max(1, r.width),
        y: (e.clientY - r.top) / Math.max(1, r.height),
      };
    };

    let startP = { x: 0, y: 0 };

    canvas.addEventListener('pointerdown', (e) => {
      if (this.cakeOutcome) return;
      const p = getRel(e);
      startP = p;
      this.swipePoints = [p];
      canvas.setPointerCapture(e.pointerId);

      // Top hero strawberry sits roughly at (0.37 + shiftX, 0.34)
      const strawX = 0.37 + this.cakePlatterShiftX;
      const strawY = 0.34;
      if (Math.hypot(p.x - strawX, p.y - strawY) < 0.11) {
        this.dragMode = 'strawberry';
      } else if (p.y > 0.65 && p.x < 0.62) {
        this.dragMode = 'platter';
      } else {
        this.dragMode = 'slice';
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      if (this.cakeOutcome || this.dragMode === 'none') return;
      const p = getRel(e);

      if (this.dragMode === 'strawberry') {
        this.strawDragOffset.x = p.x - startP.x;
        this.strawDragOffset.y = p.y - startP.y;
        // Check drop zone over Piggy (~0.79, 0.56)
        if (0.37 + this.strawDragOffset.x > 0.64) {
          this.resolveCakeComedy('fed_piggy_first');
          this.dragMode = 'none';
        }
      } else if (this.dragMode === 'platter') {
        const dx = p.x - startP.x;
        this.cakePlatterShiftX = Math.max(-0.22, Math.min(0.05, dx));
        if (dx < -0.11) {
          this.cakePlatterShiftX = -0.18;
          this.resolveCakeComedy('dodged_piggy');
          this.dragMode = 'none';
        }
      } else {
        this.swipePoints.push(p);
        if (this.swipePoints.length > 20) this.swipePoints.shift();
      }
    });

    const onUp = (e: PointerEvent) => {
      if (this.cakeOutcome) {
        this.dragMode = 'none';
        return;
      }
      const p = getRel(e);
      const dx = p.x - startP.x;
      const dy = p.y - startP.y;
      const dist = Math.hypot(dx, dy);

      if (this.dragMode === 'strawberry') {
        if (0.37 + this.strawDragOffset.x > 0.60) {
          this.resolveCakeComedy('fed_piggy_first');
        } else {
          this.strawDragOffset = { x: 0, y: 0 };
        }
      } else if (this.dragMode === 'platter') {
        if (dx < -0.10) {
          this.cakePlatterShiftX = -0.18;
          this.resolveCakeComedy('dodged_piggy');
        } else {
          this.cakePlatterShiftX = 0;
        }
      } else if (this.dragMode === 'slice' && dist > 0.14) {
        if (dx < -0.18 && Math.abs(dy) < 0.08 && startP.x < 0.58) {
          // Horizontal leftward drag on cake body also counts cleanly as dodging platter!
          this.cakePlatterShiftX = -0.18;
          this.resolveCakeComedy('dodged_piggy');
        } else {
          // Genuine slice gesture splits cake along real swipe angle -> Piggy snatches strawberry!
          this.splitAngle = Math.atan2(dy, dx);
          this.resolveCakeComedy('piggy_snatched');
        }
      }
      this.swipePoints = [];
      this.dragMode = 'none';
    };

    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
  }

  private resolveCakeComedy(outcome: CabinCakeOutcome): void {
    if (this.cakeOutcome) return;
    this.cakeOutcome = outcome;
    this.progress.cabinCakeDone = true;
    this.progress.cabinCakeOutcome = outcome;
    this.chronicle.cabinCakeOutcome = outcome;
    this.cb.onProgressChange({ cabinCakeDone: true, cabinCakeOutcome: outcome });
    this.cb.onCakeShared(2);

    if (outcome === 'fed_piggy_first') {
      this.cb.onSound?.('christmas');
      this.cb.onMoment('木屋分蛋糕先喂了小红猪顶上大草莓');
    } else if (outcome === 'piggy_snatched') {
      this.cb.onSound?.('boing');
      this.cb.onMoment('刚切开木屋草莓蛋糕就被小红猪叼走草莓蹭一鼻奶油');
    } else {
      this.cb.onSound?.('glint');
      this.cb.onMoment('端着草莓蛋糕盘潇洒左移躲开小红猪扑击');
    }

    this.renderCakeComedy();
  }

  private loopCakeFrame = (now = performance.now()): void => {
    if (this.destroyed || this.stage !== 'cake_comedy') return;
    const dt = Math.min(0.05, Math.max(0.01, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (this.cakeOutcome === 'piggy_snatched') {
      this.splitGap = Math.min(18, this.splitGap + dt * 52);
      this.piggyDartProgress = Math.min(1, this.piggyDartProgress + dt * 4.2);
    }

    this.drawCakeScene(now * 0.001);
    this.rafId = requestAnimationFrame(this.loopCakeFrame);
  };

  private drawCakeScene(t: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const w = this.cWidth;
    const h = this.cHeight;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.clearRect(0, 0, w, h);

    // Warm tabletop platter backdrop
    const tableY = h * 0.68;
    const tg = ctx.createLinearGradient(0, tableY - 25, 0, h);
    tg.addColorStop(0, 'rgba(68, 36, 20, 0.72)');
    tg.addColorStop(1, 'rgba(32, 16, 10, 0.94)');
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.roundRect(8, tableY - 12, w - 16, h - tableY + 4, 18);
    ctx.fill();

    const cx = w * (0.37 + this.cakePlatterShiftX);
    const cy = h * 0.56;
    const cw = 156;
    const ch = 128;

    // Rustic Ceramic Platter beneath Cake
    ctx.fillStyle = '#f8f0e5';
    ctx.strokeStyle = '#d4bca4';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 44, 92, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Render Cake (whole or SPLIT along actual player swipe angle!)
    if (this.imgCake.complete && this.imgCake.naturalWidth > 0) {
      if (this.cakeOutcome === 'piggy_snatched') {
        const nx = Math.cos(this.splitAngle + Math.PI * 0.5);
        const ny = Math.sin(this.splitAngle + Math.PI * 0.5);
        const dxAxis = Math.cos(this.splitAngle);
        const dyAxis = Math.sin(this.splitAngle);

        // Left / Upper Half
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cx - dxAxis * 160, cy - dyAxis * 160);
        ctx.lineTo(cx + dxAxis * 160, cy + dyAxis * 160);
        ctx.lineTo(cx + dxAxis * 160 - nx * 160, cy + dyAxis * 160 - ny * 160);
        ctx.lineTo(cx - dxAxis * 160 - nx * 160, cy - dyAxis * 160 - ny * 160);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(
          this.imgCake,
          cx - cw * 0.5 - nx * this.splitGap,
          cy - ch * 0.55 - ny * this.splitGap,
          cw,
          ch
        );
        ctx.restore();

        // Right / Lower Half
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cx - dxAxis * 160, cy - dyAxis * 160);
        ctx.lineTo(cx + dxAxis * 160, cy + dyAxis * 160);
        ctx.lineTo(cx + dxAxis * 160 + nx * 160, cy + dyAxis * 160 + ny * 160);
        ctx.lineTo(cx - dxAxis * 160 + nx * 160, cy - dyAxis * 160 + ny * 160);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(
          this.imgCake,
          cx - cw * 0.5 + nx * this.splitGap,
          cy - ch * 0.55 + ny * this.splitGap,
          cw,
          ch
        );
        ctx.restore();
      } else {
        ctx.drawImage(this.imgCake, cx - cw * 0.5, cy - ch * 0.55, cw, ch);
      }
    }

    // Highlighted Draggable Hero Strawberry at top (unless eaten/snatched!)
    if (this.cakeOutcome !== 'fed_piggy_first' && this.cakeOutcome !== 'piggy_snatched') {
      const sx = cx + this.strawDragOffset.x * w;
      const sy = h * 0.34 + this.strawDragOffset.y * h + Math.sin(t * 3) * 2.5;
      this.drawHeroStrawberry(ctx, sx, sy, 14);
    } else if (this.cakeOutcome === 'fed_piggy_first') {
      // Cute red satin ribbon gift dropped on platter!
      ctx.strokeStyle = '#e63946';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(cx + 38, cy + 36, 12, 7, -0.3, 0, Math.PI * 2);
      ctx.ellipse(cx + 50, cy + 38, 12, 7, 0.3, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Active Swipe Gleam Trail
    if (this.swipePoints.length > 1) {
      ctx.strokeStyle = 'rgba(255, 248, 210, 0.92)';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      this.swipePoints.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x * w, p.y * h);
        else ctx.lineTo(p.x * w, p.y * h);
      });
      ctx.stroke();
    }

    // Red Piggy on the right side
    const pigBaseX =
      this.cakeOutcome === 'piggy_snatched'
        ? w * 0.78 - Math.sin(this.piggyDartProgress * Math.PI * 0.5) * 42
        : w * 0.80;
    const pigBaseY = h * 0.58 + (this.cakeOutcome === 'dodged_piggy' ? 12 : Math.sin(t * 4) * 4);
    ctx.save();
    ctx.translate(pigBaseX, pigBaseY);
    // Soft table shadow beneath Piggy
    ctx.fillStyle = 'rgba(18, 8, 4, 0.42)';
    ctx.beginPath();
    ctx.ellipse(0, 44, 38, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    if (this.imgPiggy.complete && this.imgPiggy.naturalWidth > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, -2, 46, 48, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(this.imgPiggy, -54, -56, 108, 108);
      ctx.restore();
    }

    if (this.cakeOutcome === 'piggy_snatched') {
      // Fluffy cream smudges across Piggy's snout + snatched strawberry in mouth!
      const creamGrad = ctx.createRadialGradient(-10, 0, 2, -8, 1, 22);
      creamGrad.addColorStop(0, '#fffefb');
      creamGrad.addColorStop(1, 'rgba(255, 240, 218, 0.90)');
      ctx.fillStyle = creamGrad;
      ctx.strokeStyle = 'rgba(232, 206, 178, 0.65)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(-18, -4, 14, 9, -0.2, 0, Math.PI * 2);
      ctx.ellipse(-5, 6, 10, 7, 0.3, 0, Math.PI * 2);
      ctx.ellipse(12, -2, 8, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      this.drawHeroStrawberry(ctx, -26, 8, 10);
    } else if (this.cakeOutcome === 'fed_piggy_first') {
      // Blush cheeks
      ctx.fillStyle = 'rgba(255, 115, 135, 0.55)';
      ctx.beginPath();
      ctx.ellipse(-28, 6, 10, 6, 0, 0, Math.PI * 2);
      ctx.ellipse(24, 6, 10, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (this.cakeOutcome === 'dodged_piggy') {
      // Surprised "..." bubble above Piggy
      ctx.fillStyle = 'rgba(255, 250, 235, 0.92)';
      ctx.beginPath();
      ctx.roundRect(-24, -78, 48, 22, 11);
      ctx.fill();
      ctx.fillStyle = '#33221c';
      ctx.font = '700 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('？？？', 0, -63);
    }
    ctx.restore();

    ctx.restore();
  }

  private drawHeroStrawberry(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.9);
    ctx.quadraticCurveTo(r * 1.1, -r * 0.6, r * 0.72, r * 0.65);
    ctx.quadraticCurveTo(0, r * 1.35, -r * 0.72, r * 0.65);
    ctx.quadraticCurveTo(-r * 1.1, -r * 0.6, 0, -r * 0.9);
    ctx.fill();
    // Green calyx leaves
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.ellipse(-4, -r * 0.85, 6, 3, -0.4, 0, Math.PI * 2);
    ctx.ellipse(4, -r * 0.85, 6, 3, 0.4, 0, Math.PI * 2);
    ctx.fill();
    // Gloss highlight
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.25, -r * 0.1, r * 0.18, r * 0.34, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // =========================================================================
  // 3. GLOWING TALISMAN BY FROSTED WINDOW -> BALCONY CLIMAX
  // =========================================================================

  private renderBalconyCast(): void {
    const stainTag = this.hasHotdogStain()
      ? '那张带着热狗酱印子的亲笔符突然金光大作'
      : '桌边那张亲笔符突然泛起很温柔的金光';

    this.host.innerHTML = `
      <div class="v4-scene-photo-stage" style="background-image:url('${ASSETS.world.alpsNight}')">
        <div class="v4-scene-top-pill">
          <span class="v4-act-badge">第四幕 · 窗前微光</span>
          <span class="v4-step-tag">准备推门</span>
        </div>

        <div class="v4-balcony-talisman-wrap">
          <canvas class="v4-balcony-tal-canvas" id="act4BalconyTalCanvas" width="220" height="280"></canvas>
        </div>

        <div class="v4-scene-bottom-dock">
          <div class="v4-cozy-card">
            <div class="v4-cc-line">雪停之后月光落满木窗——${stainTag}，一点点往阳台上飘去。</div>
            <div class="v4-cc-sub">大仙眨了眨眼：「难道它听见我开播前顺口说想看雪山春暖花开那句话了？」</div>
            <button type="button" class="btn-gold v4-main-cta" id="act4OpenBalconyBtn">🚪 推开阳台门 · 看雪山星空去</button>
          </div>
        </div>
      </div>
    `;

    const c = this.host.querySelector('#act4BalconyTalCanvas') as HTMLCanvasElement | null;
    if (c) {
      const ctx = c.getContext('2d');
      if (ctx) {
        const drawTal = (now: number) => {
          if (this.destroyed || this.stage !== 'balcony_cast') return;
          const t = now * 0.002;
          ctx.clearRect(0, 0, 220, 280);
          ctx.save();
          ctx.translate(110, 140 + Math.sin(t) * 7);
          const g = ctx.createRadialGradient(0, 0, 10, 0, 0, 96);
          g.addColorStop(0, 'rgba(255, 224, 130, 0.62)');
          g.addColorStop(1, 'rgba(255, 224, 130, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(0, 0, 96, 0, Math.PI * 2);
          ctx.fill();

          const tw = 96;
          const th = 148;
          if (this.hasCustomTalisman && this.imgTalisman.complete && this.imgTalisman.naturalWidth > 0) {
            ctx.drawImage(this.imgTalisman, -tw * 0.5, -th * 0.5, tw, th);
          } else {
            ctx.fillStyle = '#f8d264';
            ctx.strokeStyle = '#9c5414';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.roundRect(-tw * 0.5, -th * 0.5, tw, th, 8);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#b91c1c';
            ctx.fillRect(-16, -36, 32, 7);
            ctx.fillRect(-4, -46, 8, 72);
          }

          if (this.hasHotdogStain()) {
            ctx.fillStyle = 'rgba(220, 38, 38, 0.92)';
            ctx.beginPath();
            ctx.ellipse(tw * 0.24, th * 0.26, 17, 12, -0.3, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(250, 204, 21, 0.94)';
            ctx.beginPath();
            ctx.ellipse(tw * 0.14, th * 0.35, 11, 8, 0.4, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
          this.rafId = requestAnimationFrame(drawTal);
        };
        this.rafId = requestAnimationFrame(drawTal);
      }
    }

    this.host.querySelector('#act4OpenBalconyBtn')?.addEventListener('click', () => {
      this.cb.onSound?.('magic');
      this.cb.onComplete();
    });
  }

  public destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    this.root.remove();
  }
}
