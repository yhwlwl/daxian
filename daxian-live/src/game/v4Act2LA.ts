import { ASSETS } from './assets';
import { Panorama25DEngine } from '../engine/panorama25d';
import {
  BroadcastChronicle,
  LaPostcardData,
  LaTalismanOutcome,
  SunsetKind,
  TanState,
  V4StoryProgress,
} from '../types';

export interface V4Act2Callbacks {
  onSound?: (sfx: 'magic' | 'boing' | 'pig_win' | 'pig_miss' | 'coin' | 'stamp' | 'glint' | 'christmas') => void;
  onProgressChange: (patch: Partial<V4StoryProgress>) => void;
  onAddCoins: (delta: number, reason: string) => void;
  onPostcardSaved: (card: LaPostcardData) => void;
  onMoment: (moment: string) => void;
  onComplete: () => void;
}

const SUNSET_META: Record<
  SunsetKind,
  { name: string; badge: string; imgUrl: string; excuse: string }
> = {
  peach: {
    name: '粉橙蜜桃霞',
    badge: '🍑 粉橙蜜桃',
    imgUrl: ASSETS.world.laSunsets.peach,
    excuse: '太平洋水汽太重，把原本想看的色号染偏了一点。',
  },
  gold: {
    name: '鎏金落日',
    badge: '✨ 鎏金落日',
    imgUrl: ASSETS.world.laSunsets.gold,
    excuse: '刚才太阳卡云缝里，一下把海面全照成金色了。',
  },
  violet: {
    name: '紫粉星霞',
    badge: '🌌 紫粉星霞',
    imgUrl: ASSETS.world.laSunsets.violet,
    excuse: '太平洋晚风吹太快，十分钟内直接切进夜色。',
  },
};

type Act2Phase = 'wind_rescue' | 'boardwalk' | 'sunset' | 'london_cameo';

interface WindTrailPoint {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

interface ConfettiDot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
}

/**
 * V4.5 Act 2: 洛杉矶海滨 · 乘风救符 & 晚霞迷路彩蛋
 *
 * Replaces static checklist hotspots & reverse-piggy chores with direct physics play:
 * 1. 风咒救符 (wind_rescue): Talisman tumbles in sea breeze chased by Red Piggy.
 *    Swipe anywhere to blow wind ribbons and steer toward Daxian (caught_clean),
 *    Hotdog stand (hotdog_sauce — paints persistent sauce stain!), or Balloons (balloon_chaos).
 * 2. 晚霞闲猜 + 可选拍立得 (sunset): Guess sunset tint, watch reveal, optional quick photo.
 * 3. 伦敦 5 秒迷路彩蛋 (london_cameo): "等一下，是瑞士，不是英国。" -> Act 3.
 */
export class V4Act2LAOverlay {
  private root: HTMLElement;
  private stageHost!: HTMLElement;

  private progress: V4StoryProgress;
  private tan: TanState;
  private chronicle: BroadcastChronicle;
  private cb: V4Act2Callbacks;
  private phase: Act2Phase = 'wind_rescue';
  private panorama: Panorama25DEngine | null = null;

  private rafId = 0;
  private lastTime = 0;
  private destroyed = false;

  // Wind rescue canvas physics state
  private wCanvas: HTMLCanvasElement | null = null;
  private wCtx: CanvasRenderingContext2D | null = null;
  private wWidth = 390;
  private wHeight = 520;
  private dpr = 2;

  private imgBg = new Image();
  private imgPiggy = new Image();
  private imgDaxian = new Image();
  private imgBalloon = new Image();
  private imgTalisman = new Image();
  private hasCustomTalisman = false;

  private talX = 0.52;
  private talY = 0.34;
  private talVx = 0.14;
  private talVy = -0.05;
  private talAngle = 0;
  private talAngVel = 1.6;
  private talSpinAge = 0;
  private piggyX = 0.72;
  private piggyY = 0.56;
  private pigBounce = 0;
  private rescueElapsed = 0;
  private rescueResolved = false;
  private rescueOutcome: LaTalismanOutcome | null = null;
  private windTrails: WindTrailPoint[] = [];
  private confetti: ConfettiDot[] = [];
  private swiping = false;
  private lastSwipeX = 0;
  private lastSwipeY = 0;

  // Sunset state
  private sunsetActual: SunsetKind = 'gold';
  private sunsetGuess: SunsetKind | null = null;
  private sunsetRevealed = false;
  private postcardSaved = false;

  // London cameo
  private londonTimer = 0;
  private londonReady = false;

  constructor(
    container: HTMLElement,
    progress: V4StoryProgress,
    tan: TanState,
    chronicle: BroadcastChronicle,
    cb: V4Act2Callbacks
  ) {
    this.progress = progress;
    this.tan = tan;
    this.chronicle = chronicle;
    this.cb = cb;

    if (progress.laLondonCameoDone) {
      this.phase = 'london_cameo';
      this.londonReady = true;
    } else if (progress.laTalismanOutcome) {
      this.rescueOutcome = progress.laTalismanOutcome;
      this.phase = progress.laFerrisDone ? 'london_cameo'
        : (progress.laExploredSpots || []).includes('pier_reunion_v45') ? 'sunset' : 'boardwalk';
    } else {
      this.phase = 'wind_rescue';
    }

    const kinds: SunsetKind[] = ['peach', 'gold', 'violet'];
    this.sunsetActual =
      progress.laSunsetActual || kinds[Math.floor(Math.random() * kinds.length)];
    this.sunsetGuess = progress.laSunsetGuess || null;
    this.sunsetRevealed = Boolean(progress.laSunsetGuess && progress.laFerrisDone);
    this.postcardSaved = Boolean(this.chronicle.laPostcard);

    this.root = document.createElement('div');
    this.root.className = 'v4-overlay v4-scene-overlay';
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    container.appendChild(this.root);

    this.root.innerHTML = `<div class="v4-act2-shell" id="act2StageHost"></div>`;
    this.stageHost = this.root.querySelector('#act2StageHost')!;

    this.preloadAssets();
    this.renderCurrentPhase();
  }

  private preloadAssets(): void {
    this.imgBg.src = ASSETS.world.laBoardwalkPano;
    this.imgPiggy.src = './assets/prop_piggy_red.png';
    this.imgDaxian.src = ASSETS.daxian.traveler;
    this.imgBalloon.src = ASSETS.world.laProps.balloon;
    const latestUrl =
      this.chronicle.drawnTalismans[this.chronicle.drawnTalismans.length - 1]?.dataUrl;
    if (latestUrl) {
      this.hasCustomTalisman = true;
      this.imgTalisman.src = latestUrl;
    }
  }

  private renderCurrentPhase(): void {
    cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.londonTimer);
    this.panorama?.destroy();
    this.panorama = null;

    if (this.phase === 'wind_rescue') {
      this.renderWindRescue();
    } else if (this.phase === 'boardwalk') {
      this.renderBoardwalk();
    } else if (this.phase === 'sunset') {
      this.renderSunsetView();
    } else {
      this.renderLondonCameo();
    }
  }

  // =========================================================================
  // 1. WIND-SPELL RESCUE CANVAS
  // =========================================================================

  private renderWindRescue(): void {
    const outcome = this.rescueOutcome;
    const outcomeCopy: Record<LaTalismanOutcome, { badge: string; title: string; line: string }> = {
      caught_clean: {
        badge: '✨ 稳稳接住',
        title: '灵符完好落回大仙手里',
        line: '谭道友：「还真被你扇回来了，这风咒操控得有点丝滑啊。」',
      },
      hotdog_sauce: {
        badge: '🌭 热狗限定款',
        title: '灵符一头扎进热狗酱碟，角上沾了番茄酱和黄芥末！',
        line: '谭道友一本正经：「行，这叫洛杉矶热狗联名限定符，也算隐藏景点了。」',
      },
      balloon_chaos: {
        badge: '🎈 气球大乱斗',
        title: '灵符钻进气球串里炸出漫天彩纸，小红猪追着气球跑偏了！',
        line: '大仙擦汗：「好歹把符抢回来了，还白捡一截红绳。」',
      },
    };

    const noteHtml = outcome
      ? `
        <div class="v4-outcome-card">
          <div class="v4-outcome-badge">${outcomeCopy[outcome].badge}</div>
          <div class="v4-outcome-title">${outcomeCopy[outcome].title}</div>
          <div class="v4-outcome-sub">${outcomeCopy[outcome].line}</div>
          <button type="button" class="btn-gold v4-main-cta" id="act2ToSunsetBtn">🌴 带着灵符逛海滨</button>
        </div>
      `
      : `
        <div class="v4-wind-hud-bottom">
          <div class="v4-wind-tip">✨ <b>划屏吹风</b>把半空乱飞的亲笔符吹到大仙身边——当心右侧热狗摊和气球堆！</div>
          <div class="v4-wind-quick-row">
            <button type="button" class="btn-ghost v4-mini-pill" id="act2BlowDaxianBtn">🌬️ 吹向大仙</button>
            <button type="button" class="btn-ghost v4-mini-pill" id="act2BlowHotdogBtn">🌭 掠过热狗摊</button>
            <button type="button" class="btn-ghost v4-mini-pill" id="act2BlowBalloonBtn">🎈 撞进气球</button>
          </div>
        </div>
      `;

    this.stageHost.innerHTML = `
      <div class="v4-scene-top-pill">
        <span class="v4-act-badge">第二幕 · 洛杉矶海滨</span>
        <span class="v4-step-tag">海风救符</span>
      </div>
      <div class="v4-wind-stage-wrap">
        <canvas class="v4-wind-canvas" id="act2WindCanvas"></canvas>
      </div>
      <div class="v4-scene-bottom-dock">
        <div class="v4-mini-danmaku" id="act2Danmaku">
          <div><b>两点还不睡：</b>大仙刚落地，符被加州海风吹走了哈哈</div>
          <div><b>爱吃香菜的雪人：</b>小红猪怎么也跟着追上去了！</div>
        </div>
        ${noteHtml}
      </div>
    `;

    this.wCanvas = this.stageHost.querySelector('#act2WindCanvas');
    if (this.wCanvas) {
      const ctx = this.wCanvas.getContext('2d');
      if (ctx) {
        this.wCtx = ctx;
        this.sizeWindCanvas();
        if (!outcome) {
          this.bindWindCanvasEvents(this.wCanvas);
          this.lastTime = performance.now();
          this.loopWindPhysics();
        } else {
          this.drawWindFrame(0.016);
        }
      }
    }

    this.stageHost.querySelector('#act2BlowDaxianBtn')?.addEventListener('click', () => {
      if (this.rescueResolved) return;
      this.cb.onSound?.('glint');
      this.pushImpulseTo(0.20, 0.56, 0.9);
    });
    this.stageHost.querySelector('#act2BlowHotdogBtn')?.addEventListener('click', () => {
      if (this.rescueResolved) return;
      this.cb.onSound?.('boing');
      this.pushImpulseTo(0.76, 0.72, 0.9);
    });
    this.stageHost.querySelector('#act2BlowBalloonBtn')?.addEventListener('click', () => {
      if (this.rescueResolved) return;
      this.cb.onSound?.('glint');
      this.pushImpulseTo(0.80, 0.24, 0.9);
    });
    this.stageHost.querySelector('#act2ToSunsetBtn')?.addEventListener('click', () => {
      this.phase = 'boardwalk';
      this.renderCurrentPhase();
    });
  }

  private renderBoardwalk(): void {
    this.stageHost.innerHTML = `
      <div class="v4-scene-top-pill"><span class="v4-act-badge">第二幕 · 洛杉矶海滨</span><span class="v4-step-tag">户外特别直播</span></div>
      <div class="v4-pano-wrap" id="laBoardwalkPano"></div>
      <div class="v4-bottom-hud">
        <div class="v4-outdoor-danmaku"><div class="v4-dm-row"><b>直播间：</b>大仙带我们去栈桥尽头看看！</div></div>
        <div class="v4-status-card"><div class="v4-st-text" id="laWalkStory">符找回来了。点地面让大仙走动，也可以沿海滨去摩天轮看落日。</div>
        <div id="laBoardwalkAction"><button class="btn-gold small" id="laWalkToPier">🎡 走向栈桥</button></div></div>
      </div>`;
    const host = this.stageHost.querySelector('#laBoardwalkPano') as HTMLElement;
    this.panorama = new Panorama25DEngine(host, {
      bgUrl: ASSETS.world.laBoardwalkPano, fallbackBgUrl: ASSETS.world.laFallback,
      worldWidthRatio: 2.35, floorY: 0.85, theme: 'beach',
      initialX: this.progress.laDaxianX || 0.18, piggyFollower: true,
    });
    const spots = [
      { id: 'sea_breeze', worldX: 0.38, markerY: 0.25, icon: '🌊', label: '海风' },
      { id: 'hotdog_story', worldX: 0.60, markerY: 0.27, icon: '🌭', label: '热狗摊' },
      { id: 'pier_reunion_v45', worldX: 0.88, markerY: 0.27, icon: '🎡', label: '栈桥落日', highlight: true },
    ];
    this.panorama.setHotspots(spots);
    this.panorama.speakDaxian('符终于回来了。直播间的朋友们，跟本仙去吹海风！', 4);
    this.panorama.onPositionChange = (x) => {
      if (Math.abs(x - (this.progress.laDaxianX || 0)) > 0.025) {
        this.progress.laDaxianX = x;
        this.cb.onProgressChange({ laDaxianX: x });
      }
    };
    this.panorama.onHotspotArrive = (spot) => {
      const story = this.stageHost.querySelector('#laWalkStory');
      if (spot.id === 'sea_breeze') {
        this.panorama?.spawnSeagullsBurst(spot.worldX);
        this.panorama?.speakDaxian('这海风差点把本仙的符送去夏威夷。', 3.5);
        if (story) story.textContent = '弹幕：把这阵海风也收进今晚的圣诞礼物里！大仙把符收好，继续往栈桥走。';
      } else if (spot.id === 'hotdog_story') {
        const stained = this.progress.laTalismanOutcome === 'hotdog_sauce';
        this.panorama?.speakTan(stained ? '本景点赠送的酱料印章，免费。' : '导游推荐的隐藏景点：热狗摊。', 3.5);
        if (story) story.textContent = stained ? '符角的番茄酱和芥末还在，这是这趟旅途留下的第一枚印记。' : '大仙：你说的隐藏景点就这？走，去看真的太平洋落日。';
      } else if (spot.id === 'pier_reunion_v45') {
        this.panorama?.speakTan('猪怎么还盯着那张符？走，带它一起上摩天轮。', 4.5);
        if (story) story.textContent = '大仙：直播间，咱们先算一卦——待会儿太平洋的晚霞会是什么颜色？';
        const action = this.stageHost.querySelector('#laBoardwalkAction');
        if (action) {
          action.innerHTML = '<button type="button" class="btn-gold small" id="laBoardwalkContinueBtn">🎡 登上摩天轮</button>';
          action.querySelector('#laBoardwalkContinueBtn')?.addEventListener('click', () => {
            const spotsVisited = this.progress.laExploredSpots || [];
            if (!spotsVisited.includes(spot.id)) spotsVisited.push(spot.id);
            this.progress.laExploredSpots = spotsVisited;
            this.cb.onProgressChange({ laExploredSpots: [...spotsVisited], laDaxianX: spot.worldX });
            this.cb.onMoment('大仙带直播间沿洛杉矶海滨走到栈桥');
            this.phase = 'sunset';
            this.renderCurrentPhase();
          });
        }
      }
    };
    this.stageHost.querySelector('#laWalkToPier')?.addEventListener('click', () => this.panorama?.walkTo(0.88, 'pier_reunion_v45'));
  }

  private sizeWindCanvas(): void {
    if (!this.wCanvas) return;
    const rect = this.wCanvas.getBoundingClientRect();
    this.wWidth = Math.max(300, Math.round(rect.width || 390));
    this.wHeight = Math.max(260, Math.round(rect.height || 440));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.wCanvas.width = Math.round(this.wWidth * this.dpr);
    this.wCanvas.height = Math.round(this.wHeight * this.dpr);
  }

  private bindWindCanvasEvents(canvas: HTMLCanvasElement): void {
    const getRel = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - r.left) / Math.max(1, r.width),
        y: (e.clientY - r.top) / Math.max(1, r.height),
      };
    };

    canvas.addEventListener('pointerdown', (e) => {
      if (this.rescueResolved) return;
      this.swiping = true;
      const p = getRel(e);
      this.lastSwipeX = p.x;
      this.lastSwipeY = p.y;
      canvas.setPointerCapture(e.pointerId);
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!this.swiping || this.rescueResolved) return;
      const p = getRel(e);
      const dx = p.x - this.lastSwipeX;
      const dy = p.y - this.lastSwipeY;
      this.lastSwipeX = p.x;
      this.lastSwipeY = p.y;

      const dist = Math.hypot(dx, dy);
      if (dist > 0.002) {
        this.windTrails.push({
          x: p.x,
          y: p.y,
          vx: dx * 2.2,
          vy: dy * 2.2,
          life: 1,
        });
        if (this.windTrails.length > 48) this.windTrails.shift();

        // Direct wind force pushes talisman along swipe direction (weighted by proximity or global breeze)
        const dToTal = Math.hypot(p.x - this.talX, p.y - this.talY);
        const coupling = dToTal < 0.34 ? 1.55 : 0.72;
        this.talVx = Math.max(-0.95, Math.min(0.95, this.talVx + dx * 4.4 * coupling));
        this.talVy = Math.max(-0.95, Math.min(0.95, this.talVy + dy * 4.4 * coupling));
        this.talAngVel += (dx - dy) * 3.5;
      }
    });

    const endSwipe = () => {
      this.swiping = false;
    };
    canvas.addEventListener('pointerup', endSwipe);
    canvas.addEventListener('pointercancel', endSwipe);
  }

  private pushImpulseTo(nx: number, ny: number, speed: number): void {
    const dx = nx - this.talX;
    const dy = ny - this.talY;
    const len = Math.max(0.01, Math.hypot(dx, dy));
    this.talVx = (dx / len) * speed;
    this.talVy = (dy / len) * speed;
    for (let i = 0; i < 8; i++) {
      this.windTrails.push({
        x: this.talX + (dx * i) / 9,
        y: this.talY + (dy * i) / 9,
        vx: (dx / len) * 0.4,
        vy: (dy / len) * 0.4,
        life: 1,
      });
    }
  }

  private loopWindPhysics = (now = performance.now()): void => {
    if (this.destroyed || this.phase !== 'wind_rescue') return;
    const dt = Math.min(0.045, Math.max(0.008, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (!this.rescueResolved) {
      this.stepWindPhysics(dt);
    } else {
      this.stepConfetti(dt);
    }

    this.drawWindFrame(dt);
    if (!this.rescueResolved || this.confetti.length > 0) {
      this.rafId = requestAnimationFrame(this.loopWindPhysics);
    }
  };

  private stepWindPhysics(dt: number): void {
    this.rescueElapsed += dt;
    this.talSpinAge += dt;

    // Gentle ocean breeze rightward + playful turbulence
    this.talVx += (Math.sin(this.talSpinAge * 1.9) * 0.08 + 0.025) * dt;
    this.talVy += Math.cos(this.talSpinAge * 2.4) * 0.09 * dt;
    this.talVx *= Math.pow(0.84, dt * 6);
    this.talVy *= Math.pow(0.84, dt * 6);

    this.talX += this.talVx * dt;
    this.talY += this.talVy * dt;
    this.talAngle += this.talAngVel * dt;
    this.talAngVel *= Math.pow(0.86, dt * 6);

    // Keep inside playable pier bounds
    if (this.talX < 0.09) {
      this.talX = 0.09;
      this.talVx = Math.abs(this.talVx) * 0.7;
    } else if (this.talX > 0.91) {
      this.talX = 0.91;
      this.talVx = -Math.abs(this.talVx) * 0.7;
    }
    if (this.talY < 0.14) {
      this.talY = 0.14;
      this.talVy = Math.abs(this.talVy) * 0.7;
    } else if (this.talY > 0.84) {
      this.talY = 0.84;
      this.talVy = -Math.abs(this.talVy) * 0.7;
    }

    // Red Piggy playfully chases the fluttering talisman across the boardwalk
    const pDx = this.talX - this.piggyX;
    const pDy = this.talY - this.piggyY;
    this.piggyX += pDx * dt * 0.65;
    this.piggyY += pDy * dt * 0.65;
    this.pigBounce = Math.abs(Math.sin(this.talSpinAge * 7.2)) * 9;

    // Fade wind trails
    for (let i = this.windTrails.length - 1; i >= 0; i--) {
      this.windTrails[i].life -= dt * 1.7;
      if (this.windTrails[i].life <= 0) this.windTrails.splice(i, 1);
    }

    // Zone collision checks!
    // Left Daxian Catch Zone: (0.20, 0.58)
    if (Math.hypot(this.talX - 0.20, this.talY - 0.58) < 0.13) {
      this.resolveWindRescue('caught_clean');
      return;
    }
    // Lower-right Hotdog Stand Sauce Zone: (0.76, 0.72)
    if (Math.hypot(this.talX - 0.76, this.talY - 0.72) < 0.125) {
      this.resolveWindRescue('hotdog_sauce');
      return;
    }
    // Upper-right Balloon Cluster Zone: (0.80, 0.24)
    if (Math.hypot(this.talX - 0.80, this.talY - 0.24) < 0.125) {
      this.resolveWindRescue('balloon_chaos');
      return;
    }

    // Leave time to read the scene and try a gesture before the fallback settles.
    if (this.rescueElapsed >= 20) {
      const distD = Math.hypot(this.talX - 0.20, this.talY - 0.58);
      const distH = Math.hypot(this.talX - 0.76, this.talY - 0.72);
      const distB = Math.hypot(this.talX - 0.80, this.talY - 0.24);
      if (distH < distD && distH < distB) this.resolveWindRescue('hotdog_sauce');
      else if (distB < distD && distB < distH) this.resolveWindRescue('balloon_chaos');
      else this.resolveWindRescue('caught_clean');
    }
  }

  private resolveWindRescue(outcome: LaTalismanOutcome): void {
    if (this.rescueResolved) return;
    this.rescueResolved = true;
    this.rescueOutcome = outcome;

    this.progress.laLanded = true;
    this.progress.laTalismanOutcome = outcome;
    this.chronicle.laTalismanOutcome = outcome;
    this.cb.onProgressChange({ laLanded: true, laTalismanOutcome: outcome });

    if (outcome === 'caught_clean') {
      this.cb.onSound?.('glint');
      this.cb.onMoment('洛杉矶海滨乘风稳稳接回亲笔符');
    } else if (outcome === 'hotdog_sauce') {
      this.cb.onSound?.('boing');
      this.cb.onMoment('洛杉矶热狗摊：亲笔符角上沾了番茄酱与黄芥末');
      this.chronicle.journeySouvenirs.push({
        stopId: 'la',
        item: '热狗酱角亲笔符',
        note: '海滨热狗摊隐藏联名纪念，谭道友称其为「洛杉矶隐藏景点」。',
      });
    } else {
      this.cb.onSound?.('christmas');
      this.cb.onMoment('洛杉矶气球大乱斗：小红猪追着气球跑偏');
      for (let i = 0; i < 28; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 80 + Math.random() * 140;
        this.confetti.push({
          x: this.wWidth * this.talX,
          y: this.wHeight * this.talY,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 40,
          color: ['#ff5c6c', '#ffd166', '#6ce5e8', '#ffffff'][i % 4],
          size: 4 + Math.random() * 4,
          life: 1.4,
        });
      }
    }

    this.renderWindRescue();
  }

  private stepConfetti(dt: number): void {
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i];
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy += 190 * dt;
      c.life -= dt;
      if (c.life <= 0) this.confetti.splice(i, 1);
    }
  }

  private drawWindFrame(_dt: number): void {
    const ctx = this.wCtx;
    if (!ctx) return;
    const w = this.wWidth;
    const h = this.wHeight;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.clearRect(0, 0, w, h);

    // 1. Cover boardwalk background
    if (this.imgBg.complete && this.imgBg.naturalWidth > 0) {
      const scale = Math.max(w / this.imgBg.naturalWidth, h / this.imgBg.naturalHeight);
      const dw = this.imgBg.naturalWidth * scale;
      const dh = this.imgBg.naturalHeight * scale;
      ctx.drawImage(this.imgBg, (w - dw) * 0.5, (h - dh) * 0.5, dw, dh);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#3a6898');
      g.addColorStop(1, '#d79e6b');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    // Soft coastal vignette for legibility
    ctx.fillStyle = 'rgba(10, 14, 24, 0.18)';
    ctx.fillRect(0, 0, w, h);

    // 2. Landmark Zone 1: Daxian Traveler (Left)
    const dx = w * 0.20;
    const dy = h * 0.58;
    ctx.save();
    const dGlow = ctx.createRadialGradient(dx, dy, 8, dx, dy, 54);
    dGlow.addColorStop(0, 'rgba(120, 235, 255, 0.34)');
    dGlow.addColorStop(1, 'rgba(120, 235, 255, 0)');
    ctx.fillStyle = dGlow;
    ctx.beginPath();
    ctx.arc(dx, dy, 54, 0, Math.PI * 2);
    ctx.fill();
    if (this.imgDaxian.complete && this.imgDaxian.naturalWidth > 0) {
      ctx.drawImage(this.imgDaxian, dx - 44, dy - 56, 88, 108);
    }
    this.drawZoneTag(ctx, dx, dy + 54, '🐰 吹到大仙这', 'rgba(30, 88, 108, 0.86)');
    ctx.restore();

    // 3. Landmark Zone 2: Balloon Bundle (Upper Right)
    const bx = w * 0.80;
    const by = h * 0.24;
    ctx.save();
    const bFloat = Math.sin(this.talSpinAge * 2.5) * 5;
    if (this.imgBalloon.complete && this.imgBalloon.naturalWidth > 0) {
      ctx.drawImage(this.imgBalloon, bx - 38, by - 46 + bFloat, 76, 88);
    } else {
      ctx.fillStyle = '#e63946';
      ctx.beginPath();
      ctx.arc(bx, by + bFloat, 24, 0, Math.PI * 2);
      ctx.fill();
    }
    this.drawZoneTag(ctx, bx - 8, by + 48, '🎈 气球堆', 'rgba(130, 34, 48, 0.85)');
    ctx.restore();

    // 4. Landmark Zone 3: Hotdog & Sauce Stand (Lower Right)
    const hx = w * 0.76;
    const hy = h * 0.72;
    ctx.save();
    const hGlow = ctx.createRadialGradient(hx, hy, 6, hx, hy, 48);
    hGlow.addColorStop(0, 'rgba(255, 165, 65, 0.32)');
    hGlow.addColorStop(1, 'rgba(255, 165, 65, 0)');
    ctx.fillStyle = hGlow;
    ctx.beginPath();
    ctx.arc(hx, hy, 48, 0, Math.PI * 2);
    ctx.fill();
    // Stylized coastal hotdog cart icon + sauce bottles
    ctx.fillStyle = '#fff3d8';
    ctx.strokeStyle = '#733519';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(hx - 34, hy - 26, 68, 44, 10);
    ctx.fill();
    ctx.stroke();
    // Red & white striped awning
    ctx.fillStyle = '#d93c3c';
    ctx.beginPath();
    ctx.roundRect(hx - 38, hy - 36, 76, 15, 6);
    ctx.fill();
    // Ketchup & mustard bottles
    ctx.fillStyle = '#e62e2e';
    ctx.fillRect(hx - 14, hy - 14, 10, 20);
    ctx.fillStyle = '#f2be22';
    ctx.fillRect(hx + 4, hy - 14, 10, 20);
    this.drawZoneTag(ctx, hx, hy + 34, '🌭 热狗酱摊', 'rgba(136, 52, 18, 0.88)');
    ctx.restore();

    // 5. Red Piggy chasing
    const px = w * this.piggyX;
    const py = h * this.piggyY - this.pigBounce;
    ctx.save();
    if (this.imgPiggy.complete && this.imgPiggy.naturalWidth > 0) {
      ctx.drawImage(this.imgPiggy, px - 30, py - 30, 60, 60);
    }
    ctx.restore();

    // 6. Glowing Wind Trails drawn by player
    if (this.windTrails.length > 1) {
      for (let i = 1; i < this.windTrails.length; i++) {
        const a = this.windTrails[i - 1];
        const b = this.windTrails[i];
        ctx.strokeStyle = `rgba(148, 240, 255, ${Math.max(0, b.life * 0.78)})`;
        ctx.lineWidth = 5 * b.life + 1.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x * w, a.y * h);
        ctx.lineTo(b.x * w, b.y * h);
        ctx.stroke();
      }
    }

    // 7. Airborne Drawn Talisman (with hotdog ketchup+mustard corner stain if resolved 'hotdog_sauce'!)
    const tx = w * this.talX;
    const settleLiftY = this.rescueResolved && this.rescueOutcome === 'hotdog_sauce' ? -24 : 0;
    const ty = h * this.talY + settleLiftY;
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(this.talAngle);
    ctx.shadowColor = 'rgba(255, 214, 110, 0.75)';
    ctx.shadowBlur = 14;
    const tw = 46;
    const th = 72;
    if (this.hasCustomTalisman && this.imgTalisman.complete && this.imgTalisman.naturalWidth > 0) {
      ctx.drawImage(this.imgTalisman, -tw * 0.5, -th * 0.5, tw, th);
    } else {
      ctx.fillStyle = '#f8d264';
      ctx.strokeStyle = '#9c5414';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-tw * 0.5, -th * 0.5, tw, th, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(-10, -18, 20, 4);
      ctx.fillRect(-3, -24, 6, 36);
    }
    ctx.shadowBlur = 0;

    if (this.rescueOutcome === 'hotdog_sauce') {
      // Comic ketchup + yellow mustard sauce splash at corner
      ctx.fillStyle = 'rgba(220, 38, 38, 0.9)';
      ctx.beginPath();
      ctx.ellipse(tw * 0.24, th * 0.26, 11, 8, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(250, 204, 21, 0.92)';
      ctx.beginPath();
      ctx.ellipse(tw * 0.14, th * 0.34, 7, 5, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 8. Balloon Confetti
    for (const c of this.confetti) {
      ctx.fillStyle = c.color;
      ctx.globalAlpha = Math.max(0, Math.min(1, c.life));
      ctx.fillRect(c.x, c.y, c.size, c.size * 0.7);
    }
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  private drawZoneTag(ctx: CanvasRenderingContext2D, x: number, y: number, label: string, bg: string): void {
    ctx.font = '700 11px "Noto Sans SC", sans-serif';
    const pw = ctx.measureText(label).width + 16;
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(x - pw * 0.5, y - 11, pw, 22, 11);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 240, 205, 0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#fffaf0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y);
  }

  // =========================================================================
  // 2. CASUAL SUNSET GUESS & OPTIONAL POLAROID
  // =========================================================================

  private renderSunsetView(): void {
    const meta = SUNSET_META[this.sunsetActual];
    const hit = this.sunsetGuess === this.sunsetActual;

    let bodyHtml = '';
    if (!this.sunsetRevealed) {
      bodyHtml = `
        <div class="v4-sunset-guess-card">
          <div class="v4-sg-title">🌇 顺便看一眼太平洋落日</div>
          <div class="v4-sg-sub">大仙临走前顺嘴算一卦：今晚洛杉矶的海边晚霞会是哪种颜色？</div>
          <div class="v4-sunset-chips">
            <button type="button" class="v4-sunset-btn peach" data-sunset-pick="peach">🍑 粉橙蜜桃霞</button>
            <button type="button" class="v4-sunset-btn gold" data-sunset-pick="gold">✨ 鎏金落日</button>
            <button type="button" class="v4-sunset-btn violet" data-sunset-pick="violet">🌌 紫粉星霞</button>
          </div>
        </div>
      `;
    } else {
      bodyHtml = `
        <div class="v4-sunset-reveal-card">
          <div class="v4-sr-badge">${hit ? '🎯 这都蒙对了' : '😂 天公偏要换色'} · ${meta.name}</div>
          <div class="v4-sr-line">
            ${
              hit
                ? `谭道友：「真让你随口说中是${meta.name}，太平洋给你留面子啊。」`
                : `大仙理直气壮：「${meta.excuse}」`
            }
          </div>
          <div class="v4-sr-actions">
            <button type="button" class="btn-ghost" id="act2PhotoBtn">${
              this.postcardSaved ? '✅ 已存入纪念相册' : '📸 拍一张海边留念'
            }</button>
            <button type="button" class="btn-gold" id="act2ToSwissWarpBtn">🌀 下一站 · 飞向瑞士雪山</button>
          </div>
        </div>
      `;
    }

    const bgUrl = this.sunsetRevealed ? meta.imgUrl : ASSETS.world.laBoardwalkPano;
    this.stageHost.innerHTML = `
      <div class="v4-scene-photo-stage" style="background-image:url('${bgUrl}')">
        <div class="v4-scene-top-pill">
          <span class="v4-act-badge">第二幕 · 加州落日</span>
          <span class="v4-step-tag">${this.sunsetRevealed ? meta.badge : '直觉一猜'}</span>
        </div>
        <div class="v4-scene-bottom-dock">${bodyHtml}</div>
      </div>
    `;

    this.stageHost.querySelectorAll('[data-sunset-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pick = (btn as HTMLElement).dataset.sunsetPick as SunsetKind;
        this.sunsetGuess = pick;
        this.sunsetRevealed = true;
        this.progress.laSunsetActual = this.sunsetActual;
        this.progress.laSunsetGuess = pick;
        this.progress.laFerrisDone = true;
        this.cb.onProgressChange({
          laSunsetActual: this.sunsetActual,
          laSunsetGuess: pick,
          laFerrisDone: true,
        });
        this.cb.onSound?.(pick === this.sunsetActual ? 'christmas' : 'magic');
        this.cb.onMoment(`在洛杉矶海边猜了${SUNSET_META[pick].name}`);
        this.renderSunsetView();
      });
    });

    this.stageHost.querySelector('#act2PhotoBtn')?.addEventListener('click', () => {
      if (this.postcardSaved) return;
      this.saveQuickPostcard();
    });

    this.stageHost.querySelector('#act2ToSwissWarpBtn')?.addEventListener('click', () => {
      this.cb.onSound?.('magic');
      this.phase = 'london_cameo';
      this.londonReady = false;
      this.renderCurrentPhase();
    });
  }

  private saveQuickPostcard(): void {
    const c = document.createElement('canvas');
    c.width = 720;
    c.height = 540;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const bg = new Image();
    bg.crossOrigin = 'anonymous';
    bg.onload = () => {
      ctx.fillStyle = '#fffaf0';
      ctx.fillRect(0, 0, 720, 540);
      ctx.drawImage(bg, 26, 26, 668, 414);
      ctx.fillStyle = '#33221c';
      ctx.font = '700 22px "Noto Sans SC", sans-serif';
      ctx.fillText(`LOS ANGELES · ${SUNSET_META[this.sunsetActual].name}`, 36, 488);
      ctx.font = '500 16px "Noto Sans SC", sans-serif';
      ctx.fillStyle = '#6c5348';
      ctx.fillText(
        this.rescueOutcome === 'hotdog_sauce'
          ? '顺手在热狗摊给符盖了酱料印章 · 笑死了大仙 2026'
          : '加州海风吹不走的亲笔符 · 笑死了大仙 2026',
        36,
        518
      );
      const dataUrl = c.toDataURL('image/jpeg', 0.9);
      this.postcardSaved = true;
      const guessed = this.sunsetGuess || this.sunsetActual;
      this.cb.onPostcardSaved({
        dataUrl,
        sunsetActual: this.sunsetActual,
        sunsetGuessed: guessed,
        hit: guessed === this.sunsetActual,
        caption: `洛杉矶 · ${SUNSET_META[this.sunsetActual].name}`,
        createdAt: Date.now(),
      });
      this.cb.onSound?.('stamp');
      this.renderSunsetView();
    };
    bg.src = SUNSET_META[this.sunsetActual].imgUrl;
  }

  // =========================================================================
  // 3. 5-SECOND LONDON WRONG-TURN CAMEO
  // =========================================================================

  private renderLondonCameo(): void {
    this.stageHost.innerHTML = `
      <div class="v4-london-cameo">
        <img src="${ASSETS.world.londonFallback}" alt="伦敦泰晤士河迷路" class="v4-london-bg" />
        <div class="v4-london-vignette"></div>
        <div class="v4-london-dialog">
          <div class="v4-london-tag">⚠️ 航线轻微偏移</div>
          <div class="v4-london-line">大仙眯眼看了看表盘：「等等……这钟楼怎么看着像大本钟，雾还这么大？」</div>
          <div class="v4-london-tan" id="londonTanJoke">
            ${
              this.londonReady
                ? '谭道友摸了摸鼻梁：「咳，手滑输错一个经度。是瑞士，不是英国！重切！」'
                : '正在校准目的地经纬度…'
            }
          </div>
          <button type="button" class="btn-gold v4-main-cta" id="act2RewarpSwissBtn" ${
            this.londonReady ? '' : 'disabled'
          }>
            ${this.londonReady ? '🏔️ 改道直飞瑞士雪山' : '🧭 导航纠正中…'}
          </button>
        </div>
      </div>
    `;

    if (!this.londonReady) {
      this.londonTimer = window.setTimeout(() => {
        if (this.destroyed || this.phase !== 'london_cameo') return;
        this.londonReady = true;
        this.progress.laLondonCameoDone = true;
        this.cb.onProgressChange({ laLondonCameoDone: true });
        this.cb.onSound?.('boing');
        this.cb.onMoment('传送迷路降落伦敦 5 秒彩蛋');
        this.renderLondonCameo();
      }, 1500);
    }

    this.stageHost.querySelector('#act2RewarpSwissBtn')?.addEventListener('click', () => {
      this.cb.onSound?.('magic');
      this.cb.onComplete();
    });
  }

  public destroy(): void {
    this.destroyed = true;
    this.panorama?.destroy();
    cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.londonTimer);
    this.root.remove();
  }
}
