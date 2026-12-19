import { ASSETS } from './assets';
import { TalismanDrawer } from './talisman';
import { PortalFlight } from './portalFlight';
import { BroadcastChronicle, BroadcastStats, TanState, V4StoryProgress } from '../types';

export interface V4Act1Callbacks {
  score?: (s: string) => void;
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
    line: '宜出行，忌改天。好家伙，连签都在催我收拾行李。',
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
  private skies?: HTMLImageElement[];
  private loadSkies() {
    return (this.skies ??= ['v57/sky', 'v54/coast_aerial', 'v54/coast_aerial_portrait'].map((path) => {
      const img = new Image();
      img.src = './assets/' + path + '.webp';
      return img;
    }));
  }
  private rafId = 0;
  private ritualTimers: number[] = [];
  private destroyed = false;

  constructor(
    container: HTMLElement,
    progress: V4StoryProgress,
    stats: BroadcastStats,
    tan: TanState,
    chronicle: BroadcastChronicle,
    cb: V4Act1Callbacks,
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
        tanLine: `对了，刚才新立的「${rule}」，出了国门还算不算数？`,
        daxianReply: '当然全球生效，出了国门也归本仙管。',
      };
    }
    if (this.chronicle.tanRuleOutcome === 'muted') {
      return {
        tanLine: '保证不偏！能不能先给我解个禁？我得念咒啊。',
        daxianReply: '准了。只许念咒，别贫。',
      };
    }
    if (this.chronicle.tanRuleOutcome === 'reminded') {
      return {
        tanLine: '道……大仙，这回我没喊错吧？',
        daxianReply: '嗯。地名也给我记这么牢。',
      };
    }
    if (this.chronicle.tanRuleOutcome === 'forgiven') {
      return {
        tanLine: '刚才你放我一马，这趟我免费给你当导游。',
        daxianReply: '好家伙，你本来还想收钱？',
      };
    }
    if (this.stats.ruleEnforced) {
      return {
        tanLine: '行规我都背熟了，绝不乱喊称呼。出了门你可别突然改口。',
        daxianReply: '只要带路不翻车，本仙记你一功。',
      };
    }
    return {
      tanLine: '放心，我刚查了，洛杉矶今天不用穿羽绒服。',
      daxianReply: '那我就穿这身了。到了要是下雪，你等着。',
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
    const picked =
      SELF_DIVINATION_OUTCOMES.find((item) => item.id === this.progress.act1FortuneId) ||
      (rolled ? SELF_DIVINATION_OUTCOMES.find((item) => rolled.includes(item.title)) : undefined);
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
      const pick = SELF_DIVINATION_OUTCOMES[Math.floor(Math.random() * SELF_DIVINATION_OUTCOMES.length)];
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
    const lines = [
      ['谭道友','大仙，去雪山前，先拐去洛杉矶吹吹海风？'],
      ['大仙','你还会跨国传送？'],
      ['谭道友','会啊。上回我一睁眼，就到南极了。'],
      ['大仙','你上回想去哪儿？'],
      ['谭道友','……楼下取个外卖。'],
      ['大仙','这回你看好了，洛杉矶。别把你家企鹅送回老家。'],
      ['谭道友',ruleBanter.tanLine],
      ['大仙',ruleBanter.daxianReply],
    ]
    let index = 0
    this.root.innerHTML = `
      <div class="v4-act1-backdrop"></div>
      <div class="v4-act1-card voice-call">
        <div class="v4-pill-head">
          <span class="v4-act-badge">语音连麦中</span>
          <span class="v4-step-tag">直播间压轴　2 / 3</span>
        </div>
        <div class="voice-stage">
          <img src="${ASSETS.daxian.avatar}" alt="大仙" />
          <div class="voice-wave" aria-hidden="true">${[8,18,12,28,20,9,18,23,12,6].map((h,i)=>`<i style="height:${h}px;animation-delay:-${i*.18}s"></i>`).join('')}</div>
        </div>
        <div class="voice-line" aria-live="polite"></div>
        <button type="button" class="btn-gold v4-main-cta" id="act1FlyBtn"></button>
      </div>`
    const next = this.root.querySelector<HTMLButtonElement>('#act1FlyBtn')!
    const show = () => {
      const [speaker, line] = lines[index]
      this.root.querySelector('.voice-call')!.classList.toggle('speaking', speaker==='大仙')
      this.root.querySelector('.voice-line')!.innerHTML =
        `<b>${speaker}</b><p>${this.escapeHtml(line)}</p>`
      next.textContent = index===lines.length-1?'准备传送':'下一句　›'
    }
    show()
    next.addEventListener('click', () => {
      if (++index < lines.length) { show(); return }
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
    this.ritualTimers.push(
      window.setTimeout(() => {
        if (!this.destroyed) action();
      }, delay),
    );
  }

  private renderRitual(): void {
    const step = this.progress.act1RitualStep || 'eyes';
    const showPenguin = step !== 'eyes';
    const rabbitFrame = step === 'eyes' ? '02' : step === 'summon' ? '05' : step === 'burp' ? '06' : '03';
    const penguinFrame = step === 'summon' ? '01' : step === 'burp' ? '02' : '01';
    const line =
      step === 'eyes'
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
    this.loadSkies();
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
            <div class="v4-line tan"><b>谭道友：</b>${talismanUrl ? '就靠这张符，带我们仨飞？' : '这符还是空的，也能带我们仨飞？'}</div>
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
        {
          onUseBlank: () => {
            this.activeDrawer = null;
            if (!this.warping) void this.runSpatialWarpTransition();
          },
        },
      );
    });

    const cast = () => {
      if (!this.warping) void this.runSpatialWarpTransition();
    };
    this.root.querySelector('#act1CastWarpBtn')?.addEventListener('click', cast);
    this.root.querySelector('.v4-cast-talisman-img')?.addEventListener('click', cast);
  }

  /** Flight from the studio into the Los Angeles arrival */
  private async runSpatialWarpTransition(): Promise<void> {
    this.warping = true;
    const button = this.root.querySelector('#act1CastWarpBtn') as HTMLButtonElement | null;
    if (button) {
      button.disabled = true;
      button.textContent = '正在赶往加州海边…';
    }
    const urls = [
      './assets/v54/coast.webp',
      './assets/studio_bg_cutout.png',
      ...['rabbit_walk', 'penguin_walk', 'pig_run'].flatMap((folder) =>
        Array.from({ length: 8 }, (_, i) => `./assets/v54/${folder}/${String(i + 1).padStart(2, '0')}.webp`),
      ),
    ];
    let loaded: HTMLImageElement[];
    try {
      loaded = await Promise.all(
        urls.map(
          (url) =>
            new Promise<HTMLImageElement>((resolve, reject) => {
              const img = new Image();
              img.onload = () => resolve(img);
              img.onerror = () => reject(new Error('asset load failed'));
              img.src = url;
            }),
        ),
      );
    } catch {
      if (this.destroyed) return;
      this.warping = false;
      if (button) {
        button.disabled = false;
        button.textContent = '海边信号还没连上，点此重试';
      }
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

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      this.finishAct1();
      return;
    }
    const reduced = window.matchMedia('(prefers-reduced-motion:reduce)').matches;
    const tal = new Image(),
      src = this.getLatestTalismanUrl();
    if (src) tal.src = src;
    const [sky, ...aerial] = this.loadSkies();
    await Promise.race([
      Promise.allSettled([sky, ...aerial, ...(src ? [tal] : [])].map((img) => img.decode())),
      new Promise((resolve) => window.setTimeout(resolve, 1500)),
    ]);
    if (this.destroyed) return;
    const shot = new PortalFlight(
      studio,
      sky,
      aerial.map((i) => (i.naturalWidth ? i : coast)),
      travelers,
      tal,
    );
    this.cb.score?.('flight');
    let t = 0,
      prev = 0;
    const frame = (now: number) => {
      if (this.destroyed) return;
      if (document.hidden) {
        prev = 0;
        this.rafId = requestAnimationFrame(frame);
        return;
      }
      const w = canvas.clientWidth || innerWidth,
        h = canvas.clientHeight || innerHeight;
      const dpr = Math.min(2, devicePixelRatio, 1800 / Math.max(w, h));
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const dt = prev ? Math.min(0.1, (now - prev) / 1000) : 0;
      prev = now;
      if (!reduced) {
        for (const [cue, sound] of [
          [1.4, 'glint'],
          [3.33, 'boing'],
          [4.92, 'magic'],
          [7.97, 'glint'],
        ] as const)
          if (t < cue && t + dt >= cue) this.cb.onSound?.(sound);
      }
      t += dt;
      shot.draw(ctx, w, h, t, reduced);
      if (t < (reduced ? 3.2 : 10.9)) this.rafId = requestAnimationFrame(frame);
      else this.finishAct1();
    };
    this.rafId = requestAnimationFrame(frame);
  }

  private finishAct1(): void {
    this.progress.act1Step = 'done';
    this.cb.onProgressChange({ act1Step: 'done' });
    this.cb.onComplete();
  }

  private escapeHtml(str: string): string {
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  public destroy(): void {
    if (this.warping) this.cb.score?.('quiet');
    this.destroyed = true;
    this.ritualTimers.forEach((id) => window.clearTimeout(id));
    cancelAnimationFrame(this.rafId);
    this.activeDrawer?.destroy();
    this.root.remove();
  }
}
