import { ASSETS } from './assets';
import { TalismanDrawer } from './talisman';
import { drawSmoothSprite } from './v54Animator';
import {
  BroadcastChronicle,
  BroadcastStats,
  TanState,
  V4StoryProgress,
} from '../types';

export interface V4Act1Callbacks {
  onSound?: (sfx: 'shaker' | 'glint' | 'magic' | 'christmas' | 'stamp' | 'mic' | 'boing' | 'burp') => void;
  onProgressChange: (patch: Partial<V4StoryProgress>) => void;
  onTalismanAdded: (dataUrl: string, label: string) => void;
  onMoment: (moment: string) => void;
  onComplete: () => void;
}

const SELF_DIVINATION_OUTCOMES = [
  {
    id: 'fortune_1',
    rank: '上上签',
    title: '今晚宜出门',
    line: '签上说别等了，今晚风向刚好——就是冬天雪山哪来的花，先去看看再说。',
  },
  {
    id: 'fortune_2',
    rank: '大吉签',
    title: '宜看海看雪',
    line: '卦象写着先吹加州海风，再去雪山走一遭。路线都替本仙排好了。',
  },
  {
    id: 'fortune_3',
    rank: '顺风签',
    title: '说走就走',
    line: '别窝屋里了，今晚出门大吉。反正有镜头，说飞就飞。',
  },
] as const;

/**
 * V4.5 Act 1: 直播间压轴环节
 * 1. 大仙自算（播下「想去花开季节的阿尔卑斯」叙事伏笔）
 * 2. 谭道友连麦 + 轻量行规回顾 + 触发「咱们飞过去吧」
 * 3. 亮出此前亲笔画的符施法 + 直播间空间扭曲漩涡转场
 */
export class V4Act1Overlay {
  private root: HTMLElement;
  private progress: V4StoryProgress;
  private stats: BroadcastStats;
  private tan: TanState;
  private chronicle: BroadcastChronicle;
  private cb: V4Act1Callbacks;
  private activeDrawer: TalismanDrawer | null = null;
  // The director supplies a snapshot of the chronicle. A drawing made in this
  // overlay must also be visible here before the next act fetches a new snapshot.
  private newlyDrawnTalismanUrl: string | null = null;
  private warping = false;
  private rafId = 0;
  private ritualTimers: number[] = [];
  private destroyed = false;

  constructor(
    container: HTMLElement,
    progress: V4StoryProgress,
    stats: BroadcastStats,
    tan: TanState,
    chronicle: BroadcastChronicle,
    cb: V4Act1Callbacks
  ) {
    this.progress = progress;
    this.stats = stats;
    this.tan = tan;
    this.chronicle = chronicle;
    this.cb = cb;

    this.root = document.createElement('div');
    this.root.className = 'v4-overlay v4-act1-overlay';
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    container.appendChild(this.root);

    this.render();
  }

  private getLatestTalismanUrl(): string | null {
    if (this.newlyDrawnTalismanUrl) return this.newlyDrawnTalismanUrl;
    const list = this.chronicle.drawnTalismans;
    if (list.length > 0) return list[list.length - 1].dataUrl;
    return this.stats.latestTalismanUrl || null;
  }

  private buildRuleCallbackLine(): { tanLine: string; daxianReply: string } {
    if (this.tan.customRules.length > 0) {
      const rule = this.tan.customRules[this.tan.customRules.length - 1];
      return {
        tanLine: `出门可以，先确认一下——刚才新立的「${rule}」，出了国门还算不算数？`,
        daxianReply: '当然全球生效，出了国门也归本仙管。',
      };
    }
    if (this.chronicle.tanRuleOutcome === 'muted') {
      return {
        tanLine: '行行行，刚才话多被禁言算我的。这趟出门换我带你去个热闹地儿。',
        daxianReply: '先看你带路靠不靠谱。',
      };
    }
    if (this.chronicle.tanRuleOutcome === 'reminded') {
      return {
        tanLine: '刚才差点喊串了称呼，多亏你提醒。签摇完了？走吧，直接飞。',
        daxianReply: '行规记牢就行，第一站看你安排。',
      };
    }
    if (this.chronicle.tanRuleOutcome === 'forgiven') {
      return {
        tanLine: '刚才没跟我计较，够大气。这趟圣诞出门向导费算我请你的。',
        daxianReply: '算你识相，第一站听你安排。',
      };
    }
    if (this.stats.ruleEnforced) {
      return {
        tanLine: '行规我都背熟了，绝不乱喊称呼。出了门你可别突然改口。',
        daxianReply: '只要带路不翻车，本仙记你一功。',
      };
    }
    return {
      tanLine: '签摇完了？今晚别宅屋里了，第一站我带你去暖和点的地方。',
      daxianReply: '行，正好出去透口气。',
    };
  }

  private render(): void {
    const step = this.progress.act1Step === 'done' ? 'talisman_cast' : this.progress.act1Step;

    if (step === 'self_divine') {
      this.renderSelfDivine();
    } else if (step === 'tan_call') {
      this.renderTanCall();
    } else if (this.progress.act1RitualStep === 'cast') {
      this.renderTalismanCast();
    } else {
      this.renderRitual();
    }
  }

  private renderSelfDivine(): void {
    const rolled = this.progress.act1DivinationLine;
    const picked = SELF_DIVINATION_OUTCOMES.find((item) => item.id === this.progress.act1FortuneId)
      || (rolled ? SELF_DIVINATION_OUTCOMES.find((item) => rolled.includes(item.title)) : undefined);
    this.root.innerHTML = `
      <div class="v4-act1-backdrop"></div>
      <div class="v4-act1-card">
        <div class="v4-pill-head">
          <span class="v4-act-badge">第一幕 · 直播间压轴</span>
          <span class="v4-step-tag">1 / 3 大仙自算</span>
        </div>

        <div class="v4-act1-hero">
          <img src="${ASSETS.daxian.avatar}" alt="笑死了大仙" class="v4-act1-avatar" />
          <div class="v4-act1-bubble">
            ${rolled && picked ? this.escapeHtml(picked.line) : '帮别人算了一整晚，临下播我也给自己摇一卦——看看啥时候能出门玩一趟。一直挺想看看花开季节的阿尔卑斯。'}
          </div>
        </div>

        ${
          rolled
            ? `
          <div class="v4-fortune-result-card">
            <div class="v4-fr-rank">卦象已出 · 说走就走</div>
            <div class="v4-fr-text">${picked ? this.escapeHtml(`${picked.rank} · ${picked.title}`) : this.escapeHtml(rolled)}</div>
          </div>
          <div class="v4-live-danmaku-mini">
            <div><b>两点还不睡：</b>大仙这是要原地请假去旅游了？</div>
            <div><b>爱吃香菜的雪人：</b>别下播啊，带上镜头搞户外特别场！</div>
          </div>
          <button type="button" class="btn-gold v4-main-cta" id="act1ToTanBtn">接通谭道友连麦</button>
        `
            : `
          <div class="v4-shaker-stage">
            <button type="button" class="v4-shaker-cup" id="act1ShakerBtn">摇一卦</button>
            <div class="v4-shaker-hint">点一下签筒，看看今晚卦象。</div>
          </div>
          <button type="button" class="btn-gold v4-main-cta" id="act1ShakeCta">摇一卦</button>
        `
        }
      </div>
    `;

    const doShake = () => {
      this.cb.onSound?.('shaker');
      const pick =
        SELF_DIVINATION_OUTCOMES[Math.floor(Math.random() * SELF_DIVINATION_OUTCOMES.length)];
      const line = `${pick.rank} · ${pick.title}｜${pick.line}`;
      this.progress.act1DivinationLine = line;
      this.progress.act1FortuneId = pick.id;
      this.cb.onProgressChange({ act1DivinationLine: line, act1FortuneId: pick.id });
      this.cb.onMoment(`压轴自算抽到「${pick.title}」`);
      this.renderSelfDivine();
    };

    this.root.querySelector('#act1ShakerBtn')?.addEventListener('click', doShake);
    this.root.querySelector('#act1ShakeCta')?.addEventListener('click', doShake);
    this.root.querySelector('#act1ToTanBtn')?.addEventListener('click', () => {
      this.cb.onSound?.('mic');
      this.progress.act1Step = 'tan_call';
      this.cb.onProgressChange({ act1Step: 'tan_call' });
      this.render();
    });
  }

  private renderTanCall(): void {
    const ruleBanter = this.buildRuleCallbackLine();
    this.root.innerHTML = `
      <div class="v4-act1-backdrop"></div>
      <div class="v4-act1-card">
        <div class="v4-pill-head">
          <span class="v4-act-badge">第一幕 · 直播间压轴</span>
          <span class="v4-step-tag">2 / 3 谭道友连麦</span>
        </div>

        <div class="v4-act1-duo">
          <div class="v4-duo-item">
            <img src="${ASSETS.daxian.avatar}" alt="大仙" class="v4-duo-pic" />
            <span>笑死了大仙</span>
          </div>
          <div class="v4-duo-wave">连麦中</div>
          <div class="v4-duo-item tan">
            <img src="${ASSETS.tan.studyPortrait}" alt="谭道友" class="v4-duo-pic" />
            <span>谭道友</span>
          </div>
        </div>

        <div class="v4-dialogue-stack">
          <div class="v4-line tan"><b>谭道友：</b>洛杉矶那边我熟，我带路。</div>
          <div class="v4-line host"><b>大仙：</b>真的假的？</div>
          <div class="v4-line tan"><b>谭道友：</b>包的。我会传送之术——先说好，不能保证百发百中，万一传到美国或者南极去了呢？</div>
          <div class="v4-line host"><b>大仙：</b>那更好了。行，咱们飞过去吧。</div>
          <div class="v4-line tan"><b>谭道友：</b>${this.escapeHtml(ruleBanter.tanLine)}</div>
          <div class="v4-line host"><b>大仙：</b>${this.escapeHtml(ruleBanter.daxianReply)}</div>
        </div>

        <button type="button" class="btn-gold v4-main-cta" id="act1FlyBtn">准备传送</button>
      </div>
    `;

    this.root.querySelector('#act1FlyBtn')?.addEventListener('click', () => {
      this.cb.onSound?.('glint');
      this.progress.act1Step = 'talisman_cast';
      this.progress.act1RitualStep = 'eyes';
      this.cb.onProgressChange({ act1Step: 'talisman_cast', act1RitualStep: 'eyes' });
      this.cb.onMoment('在直播间触发「咱们飞过去吧」');
      this.render();
    });
  }

  private setRitualStep(step: NonNullable<V4StoryProgress['act1RitualStep']>): void {
    if (this.destroyed || this.warping) return;
    this.ritualTimers.forEach((id) => window.clearTimeout(id));
    this.ritualTimers = [];
    this.progress.act1RitualStep = step;
    this.cb.onProgressChange({ act1RitualStep: step });
    this.render();
  }

  private later(delay: number, action: () => void): void {
    this.ritualTimers.push(window.setTimeout(() => {
      if (!this.destroyed) action();
    }, delay));
  }

  private renderRitual(): void {
    const step = this.progress.act1RitualStep || 'eyes';
    const showPenguin = step !== 'eyes';
    const rabbitFrame = step === 'eyes' ? '02' : step === 'summon' ? '05' : step === 'burp' ? '06' : '03';
    const penguinFrame = step === 'summon' ? '01' : step === 'burp' ? '02' : '01';
    const line = step === 'eyes'
      ? '谭道友：规矩很简单，先闭上眼睛，心里默念——“谭企鹅吃得多”。越真诚越灵。'
      : step === 'summon'
        ? '大仙：哇靠，我已经看到谭企鹅了……他咋这么肥。'
        : step === 'mantra'
          ? '谭道友：别分心，再默念一句“我要做神”。等你听见他吃饱打嗝，就吉时已到。'
          : '';
    this.root.innerHTML = `
      <div class="v4-act1-backdrop"></div>
      <div class="v54-ritual-scene" id="v54RitualScene" style="background-image:linear-gradient(180deg,rgba(30,15,10,.27),rgba(25,13,10,.62)),url('./assets/studio_bg_cutout.png')">
        <div class="v54-ritual-head">直播间 · 传送准备</div>
        <div class="v54-ritual-actors ${step === 'eyes' ? 'is-chanting' : ''}" id="v54RitualActors" aria-label="大仙与谭企鹅准备传送">
          <div class="v54-ritual-aura" id="v54RitualAura"></div>
          <img id="v54RitualRabbit" class="v54-ritual-rabbit" src="./assets/v54/rabbit_act/${rabbitFrame}.webp" alt="大仙" />
          ${showPenguin ? `<img id="v54RitualPenguin" class="v54-ritual-penguin ${step === 'summon' ? 'v54-ritual-emerge' : ''}" src="./assets/v54/penguin_act/${penguinFrame}.webp" alt="谭企鹅" />` : ''}
          ${step === 'burp' ? '<div id="v54BurpBubble" class="v54-burp-bubble" hidden>嗝——！</div>' : ''}
        </div>
        ${line ? `<div class="v54-ritual-dialog" aria-live="polite">${line}</div>` : ''}
        ${step === 'eyes' ? '<button type="button" class="btn-gold v54-ritual-action" id="v54CloseEyes">闭眼默念</button>' : ''}
        ${step === 'mantra' ? '<button type="button" class="btn-gold v54-ritual-action" id="v54BecomeGod">默念：我要做神</button>' : ''}
      </div>
    `;

    const closeBtn = this.root.querySelector('#v54CloseEyes') as HTMLButtonElement | null;
    if (closeBtn) {
      let holdTimer = 0;
      let triggered = false;
      const fireEyes = () => {
        if (triggered) return;
        triggered = true;
        window.clearTimeout(holdTimer);
        this.cb.onSound?.('magic');
        this.setRitualStep('summon');
      };
      closeBtn.addEventListener('pointerdown', () => {
        this.root.querySelector('#v54RitualAura')?.classList.add('is-charging');
        holdTimer = window.setTimeout(fireEyes, 850);
      });
      closeBtn.addEventListener('pointercancel', () => {
        window.clearTimeout(holdTimer);
        this.root.querySelector('#v54RitualAura')?.classList.remove('is-charging');
      });
      closeBtn.addEventListener('click', fireEyes);
    }

    this.root.querySelector('#v54BecomeGod')?.addEventListener('click', () => {
      this.cb.onSound?.('glint');
      this.setRitualStep('burp');
    });

    if (step === 'summon') {
      const penguinEl = this.root.querySelector('#v54RitualPenguin') as HTMLImageElement | null;
      let bellyTapped = false;
      penguinEl?.addEventListener('click', () => {
        if (bellyTapped || !penguinEl) return;
        bellyTapped = true;
        this.cb.onSound?.('boing');
        penguinEl.classList.remove('v54-belly-bounce');
        void penguinEl.offsetWidth;
        penguinEl.classList.add('v54-belly-bounce');
      });
      this.later(2200, () => {
        const rabbit = this.root.querySelector('#v54RitualRabbit') as HTMLImageElement | null;
        if (rabbit) rabbit.src = './assets/v54/rabbit_act/06.webp';
      });
      this.later(4200, () => this.setRitualStep('mantra'));
    } else if (step === 'burp') {
      const penguinEl = this.root.querySelector('#v54RitualPenguin') as HTMLImageElement | null;
      const sceneEl = this.root.querySelector('#v54RitualScene') as HTMLElement | null;
      // 1. Belly swell inhale (0..0.55s)
      this.later(150, () => {
        penguinEl?.classList.add('v54-belly-swell');
        if (penguinEl) penguinEl.src = './assets/v54/penguin_act/02.webp';
      });
      // 2. Comedic silence hold -> crisp burp! (0.95s)
      this.later(950, () => {
        if (penguinEl) penguinEl.src = './assets/v54/penguin_act/04.webp';
        penguinEl?.classList.remove('v54-belly-swell');
        penguinEl?.classList.add('v54-belly-bounce');
        sceneEl?.classList.add('v54-ritual-shake');
        const bubble = this.root.querySelector('#v54BurpBubble') as HTMLElement | null;
        if (bubble) bubble.hidden = false;
        this.cb.onSound?.('burp');
      });
      // 3. Smug return pose -> Daxian deadpan half-beat -> delighted smile
      this.later(1550, () => {
        if (penguinEl) penguinEl.src = './assets/v54/penguin_act/05.webp';
      });
      this.later(1850, () => {
        const rabbit = this.root.querySelector('#v54RitualRabbit') as HTMLImageElement | null;
        if (rabbit) rabbit.src = './assets/v54/rabbit_act/07.webp';
        if (penguinEl) penguinEl.src = './assets/v54/penguin_act/01.webp';
      });
      this.later(3150, () => this.setRitualStep('cast'));
    }
  }

  private renderTalismanCast(): void {
    const talismanUrl = this.getLatestTalismanUrl();
    this.root.innerHTML = `
      <div class="v4-act1-backdrop"></div>
      <canvas class="v4-warp-canvas hidden" id="act1WarpCanvas"></canvas>
      <div class="v4-act1-card" id="act1CastCard">
        <div class="v4-pill-head">
          <span class="v4-act-badge">第一幕 · 直播间压轴</span>
          <span class="v4-step-tag">3 / 3 亲笔符传送</span>
        </div>

        <div class="v4-cast-preview">
          ${
            talismanUrl
              ? `<img src="${talismanUrl}" alt="大仙亲笔符" class="v4-cast-talisman-img" />`
              : `<div class="v4-cast-empty-talisman">还没准备亲笔符，可以现在随手画一张，或者直接用空白黄符。</div>`
          }
          <div class="v4-cast-lines">
            <div class="v4-line host"><b>大仙：</b>镜头拿稳了，今天改户外特别直播。</div>
            <div class="v4-line tan"><b>谭道友：</b>等等，你真打算直接拿手写这张符开传送啊？</div>
          </div>
        </div>

        <div class="v4-cast-actions">
          ${
            !talismanUrl
              ? `<button type="button" class="btn-ghost v4-sub-cta" id="act1DrawNowBtn">现场画一张传送符</button>`
              : ''
          }
          <button type="button" class="btn-gold v4-main-cta" id="act1CastWarpBtn">${talismanUrl ? '亮符施法 · 咱们飞过去吧' : '用空白黄符直接出发'}</button>
        </div>
      </div>
    `;

    this.root.querySelector('#act1DrawNowBtn')?.addEventListener('click', () => {
      if (this.activeDrawer) return;
      this.activeDrawer = new TalismanDrawer(
        this.root,
        (res) => {
          this.activeDrawer = null;
          this.newlyDrawnTalismanUrl = res.dataUrl;
          this.cb.onTalismanAdded(res.dataUrl, res.label);
          this.renderTalismanCast();
        },
        () => {
          this.activeDrawer = null;
        },
        { onUseBlank: () => { this.activeDrawer = null; if (!this.warping) void this.runSpatialWarpTransition(); } }
      );
    });

    const cast = () => { if (!this.warping) void this.runSpatialWarpTransition(); };
    this.root.querySelector('#act1CastWarpBtn')?.addEventListener('click', cast);
    this.root.querySelector('.v4-cast-talisman-img')?.addEventListener('click', cast);
  }

  /** Smooth Canvas spatial portal opening & 60 FPS three-traveler entry into LA coast */
  private async runSpatialWarpTransition(): Promise<void> {
    this.warping = true;
    const button = this.root.querySelector('#act1CastWarpBtn') as HTMLButtonElement | null;
    if (button) { button.disabled = true; button.textContent = '正在赶往加州海边…'; }
    const urls = ['./assets/v54/coast.webp', './assets/studio_bg_cutout.png',
      ...['rabbit_walk', 'penguin_walk', 'pig_run'].flatMap((folder) =>
        Array.from({ length: 8 }, (_, i) => `./assets/v54/${folder}/${String(i + 1).padStart(2, '0')}.webp`))];
    let loaded: HTMLImageElement[];
    try {
      loaded = await Promise.all(urls.map((url) => new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image(); img.onload = () => resolve(img); img.onerror = () => reject(new Error('asset load failed')); img.src = url;
      })));
    } catch {
      if (this.destroyed) return;
      this.warping = false;
      if (button) { button.disabled = false; button.textContent = '海边信号还没连上，点此重试'; }
      return;
    }
    if (this.destroyed) return;
    const coast = loaded[0];
    const studio = loaded[1];
    const travelers = [loaded.slice(2, 10), loaded.slice(10, 18), loaded.slice(18, 26)];
    this.cb.onSound?.('magic');

    const card = this.root.querySelector('#act1CastCard') as HTMLElement | null;
    const canvas = this.root.querySelector('#act1WarpCanvas') as HTMLCanvasElement | null;
    if (!canvas) {
      this.finishAct1();
      return;
    }

    if (card) {
      card.classList.add('is-warping-out');
    }
    canvas.classList.remove('hidden');

    const rect = this.root.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width || 390));
    const h = Math.max(1, Math.round(rect.height || 844));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      this.finishAct1();
      return;
    }

    const talImg = new Image();
    const talUrl = this.getLatestTalismanUrl();
    if (talUrl) talImg.src = talUrl;

    let elapsed = 0;
    let last = performance.now();
    const duration = 3900;

    const frame = (now: number) => {
      if (document.hidden) { last = now; this.rafId = requestAnimationFrame(frame); return; }
      elapsed += Math.min(200, Math.max(0, now - last));
      last = now;
      const t = Math.min(1, elapsed / duration);
      const portalT = Math.max(0, Math.min(1, (t - 0.14) / 0.86));
      const ease = portalT * portalT * (3 - 2 * portalT);

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      // Retain studio interior beneath the opening portal
      if (studio.complete && studio.naturalWidth > 0) {
        const studioScale = Math.max(w / studio.naturalWidth, h / studio.naturalHeight);
        const sw = studio.naturalWidth * studioScale, sh = studio.naturalHeight * studioScale;
        ctx.drawImage(studio, (w - sw) / 2, (h - sh) / 2, sw, sh);
      }

      const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.48, 10, w * 0.5, h * 0.48, h * 0.72);
      bgGrad.addColorStop(0, `rgba(255, 232, 165, ${0.20 + ease * 0.65})`);
      bgGrad.addColorStop(0.45, `rgba(220, 125, 45, ${0.32 + ease * 0.48})`);
      bgGrad.addColorStop(1, `rgba(18, 11, 24, ${0.55 + ease * 0.35})`);
      ctx.globalAlpha = Math.min(0.88, 0.14 + ease * 0.74);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;

      const cx = w * 0.5;
      const cy = h * 0.48;
      const opening = Math.max(8, Math.max(w, h) * (0.02 + ease * 0.78));

      // Coast preview visible inside portal circle (aligned to landing left side)
      ctx.save();
      ctx.translate(cx, cy);
      ctx.beginPath();
      ctx.arc(0, 0, opening, 0, Math.PI * 2);
      ctx.clip();
      if (coast.complete && coast.naturalWidth > 0) {
        const coastScale = Math.max(h / coast.naturalHeight, (opening * 2) / coast.naturalHeight);
        const cw = coast.naturalWidth * coastScale, ch = coast.naturalHeight * coastScale;
        ctx.drawImage(coast, -w * 0.5, -h * 0.48, cw, ch);
      }
      ctx.restore();

      // Spiraling light rings framing the portal edge
      ctx.save();
      ctx.translate(cx, cy);
      for (let i = 0; i < 14; i++) {
        const ringPhase = (i / 14 + t * 1.9) % 1;
        const radius = opening * (0.88 + ringPhase * 0.35);
        ctx.save();
        ctx.rotate(t * 4.8 + i * 0.45);
        ctx.strokeStyle = i % 2 === 0
          ? `rgba(255, 224, 130, ${(1 - ringPhase) * 0.75})`
          : `rgba(120, 225, 255, ${(1 - ringPhase) * 0.52})`;
        ctx.lineWidth = 2 + (1 - ringPhase) * 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 1.35);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      // Three travelers walk smoothly WITH velocity-driven 60fps strides right INTO the portal
      if (t >= 0.22 && t < 0.94) {
        const enter = Math.max(0, Math.min(1, (t - 0.22) / 0.64));
        const unit = Math.min(w / 390, h / 650, 1.5);
        const stride = (elapsed * 0.009) * 8;
        const specs = [
          { x0: w * 0.22, y0: h * 0.80, size: 148, foot: 0.97, delay: 0.0 },
          { x0: w * 0.74, y0: h * 0.81, size: 112, foot: 0.95, delay: 0.08 },
          { x0: w * 0.14, y0: h * 0.84, size: 92, foot: 0.84, delay: 0.15 },
        ];
        // Clip characters into expanding portal after crossing portal plane
        specs.forEach((sp, i) => {
          const p = Math.max(0, Math.min(1, (enter - sp.delay) / (1 - sp.delay)));
          const pe = p * p * (3 - 2 * p);
          const ax = sp.x0 + (cx + (i - 1) * 16 * (1 - pe) - sp.x0) * pe;
          const ay = sp.y0 + (cy + 36 * (1 - pe) - sp.y0) * pe;
          const sz = sp.size * unit * (1 - 0.62 * pe);
          const alpha = p > 0.72 ? Math.max(0, 1 - (p - 0.72) / 0.28) : 1;
          drawSmoothSprite(ctx, travelers[i], stride + i * 1.7, ax, ay, sz, sp.foot, {
            alpha,
            stepBounceAmp: 5 * unit * (1 - pe * 0.5),
            stridePhase: stride + i * 1.7,
            breathPhase: elapsed * 0.003 + i,
            drawShadow: pe < 0.55,
          });
        });
      }

      // Floating glowing talisman rising to ignite portal then dissolving into sparkles
      const talT = Math.min(1, t / 0.34);
      const talEase = talT * talT * (3 - 2 * talT);
      const talFade = t < 0.30 ? 1 : Math.max(0, 1 - (t - 0.30) / 0.22);
      if (talFade > 0.01) {
        const ty = h * 0.72 + (cy - h * 0.72) * talEase;
        const scale = 0.56 - talEase * 0.24;
        ctx.save();
        ctx.translate(cx, ty);
        ctx.rotate(t * Math.PI * 1.6);
        ctx.globalAlpha = talFade;
        ctx.shadowColor = 'rgba(255, 214, 110, 0.85)';
        ctx.shadowBlur = 18;
        const tw = 150 * scale;
        const th = 225 * scale;
        if (talUrl && talImg.complete && talImg.naturalWidth > 0) {
          ctx.drawImage(talImg, -tw * 0.5, -th * 0.5, tw, th);
        } else {
          ctx.fillStyle = '#f2ce70';
          ctx.fillRect(-tw * 0.5, -th * 0.5, tw, th);
        }
        ctx.restore();
      }

      // Caption near bottom
      ctx.font = '800 15px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = `rgba(255, 250, 232, ${Math.min(1, t * 2.4)})`;
      ctx.fillText(t < 0.58 ? '空间扭曲中 · 切入户外特别直播' : '即将抵达 · 洛杉矶海滨', w * 0.5, h * 0.84);

      if (t > 0.78) {
        const flash = (t - 0.78) / 0.22;
        ctx.fillStyle = `rgba(255, 210, 145, ${flash * 0.24})`;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();

      if (t < 1) {
        this.rafId = requestAnimationFrame(frame);
      } else {
        this.finishAct1();
      }
    };
    this.rafId = requestAnimationFrame(frame);
  }

  private finishAct1(): void {
    this.progress.act1Step = 'done';
    this.cb.onProgressChange({ act1Step: 'done' });
    this.cb.onComplete();
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  public destroy(): void {
    this.destroyed = true;
    this.ritualTimers.forEach((id) => window.clearTimeout(id));
    cancelAnimationFrame(this.rafId);
    this.activeDrawer?.destroy();
    this.root.remove();
  }
}
