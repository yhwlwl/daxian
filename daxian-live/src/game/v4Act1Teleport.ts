import { ASSETS } from './assets';
import { TalismanDrawer } from './talisman';
import {
  BroadcastChronicle,
  BroadcastStats,
  TanState,
  V4StoryProgress,
} from '../types';

export interface V4Act1Callbacks {
  onSound?: (sfx: 'shaker' | 'glint' | 'magic' | 'christmas' | 'stamp' | 'mic') => void;
  onProgressChange: (patch: Partial<V4StoryProgress>) => void;
  onTalismanAdded: (dataUrl: string, label: string) => void;
  onMoment: (moment: string) => void;
  onComplete: () => void;
}

const SELF_DIVINATION_OUTCOMES = [
  {
    rank: '上上签',
    title: '今晚宜出门',
    line: '签上说别等了，今晚风向刚好。顺便也挺想看看花开季节的阿尔卑斯——虽然冬天哪来的花？',
  },
  {
    rank: '大吉签',
    title: '宜看海看雪',
    line: '卦象写着先吹洛杉矶海风，再去雪山走一遭。顺便也挺想看看花开季节的阿尔卑斯。',
  },
  {
    rank: '顺风签',
    title: '说走就走',
    line: '别窝屋里了，今晚正好出门！顺便也挺想看看花开季节的阿尔卑斯。',
  },
];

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
  private warping = false;
  private rafId = 0;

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
    const list = this.chronicle.drawnTalismans;
    if (list.length > 0) return list[list.length - 1].dataUrl;
    return this.stats.latestTalismanUrl || null;
  }

  private buildRuleCallbackLine(): { tanLine: string; daxianReply: string } {
    if (this.tan.customRules.length > 0) {
      const rule = this.tan.customRules[this.tan.customRules.length - 1];
      return {
        tanLine: `出门可以，不过先确认一下——刚才新立的「${rule}」，出境之后还算不算数？`,
        daxianReply: '当然全球生效，出了国门也归本仙管。',
      };
    }
    if (this.chronicle.tanRuleOutcome === 'muted') {
      return {
        tanLine: '行行行，刚才话多被你禁言那下算我的。这趟出门换我带你去个热闹地儿？',
        daxianReply: '看你带路靠不靠谱。',
      };
    }
    if (this.chronicle.tanRuleOutcome === 'reminded') {
      return {
        tanLine: '刚才差点喊串了称呼，多亏你提醒一句。签名摇完了？走吧，直接飞！',
        daxianReply: '行规记牢就行，第一站看你安排。',
      };
    }
    if (this.chronicle.tanRuleOutcome === 'forgiven') {
      return {
        tanLine: '刚才没跟我计较多大气，那这趟圣诞出门向导费算我请你的。',
        daxianReply: '算你识相，那第一站听你安排。',
      };
    }
    if (this.stats.ruleEnforced) {
      return {
        tanLine: '行规我都背熟了，绝不乱喊称呼。出门之后你可别突然改口。',
        daxianReply: '只要你带路靠谱，本仙记你一功。',
      };
    }
    return {
      tanLine: '签摇完了？说好了——今晚别宅屋里了，第一站我带你去暖和点的地方。',
      daxianReply: '行，正好出去透口气。',
    };
  }

  private render(): void {
    const step = this.progress.act1Step === 'done' ? 'talisman_cast' : this.progress.act1Step;

    if (step === 'self_divine') {
      this.renderSelfDivine();
    } else if (step === 'tan_call') {
      this.renderTanCall();
    } else {
      this.renderTalismanCast();
    }
  }

  private renderSelfDivine(): void {
    const rolled = this.progress.act1DivinationLine;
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
            ${
              rolled
                ? this.escapeHtml(rolled)
                : '帮别人算了一整晚，临下播我也给自己摇一卦——看看啥时候能出去旅游，顺便也挺想看看花开季节的阿尔卑斯。'
            }
          </div>
        </div>

        ${
          rolled
            ? `
          <div class="v4-fortune-result-card">
            <div class="v4-fr-rank">🎋 卦象已出 · 说走就走</div>
            <div class="v4-fr-text">${this.escapeHtml(rolled)}</div>
          </div>
          <div class="v4-live-danmaku-mini">
            <div><b>两点还不睡：</b>大仙这是要原地请假去旅游了？</div>
            <div><b>爱吃香菜的雪人：</b>带上镜头啊，户外特别场！</div>
          </div>
          <button type="button" class="btn-gold v4-main-cta" id="act1ToTanBtn">🎙️ 接通谭道友连麦</button>
        `
            : `
          <div class="v4-shaker-stage">
            <div class="v4-shaker-cup" id="act1ShakerBtn">🎋</div>
            <div class="v4-shaker-hint">点一下签筒，给自己算一卦</div>
          </div>
          <button type="button" class="btn-gold v4-main-cta" id="act1ShakeCta">🎋 摇一卦看看何时出发</button>
        `
        }
      </div>
    `;

    const doShake = () => {
      this.cb.onSound?.('shaker');
      const pick =
        SELF_DIVINATION_OUTCOMES[Math.floor(Math.random() * SELF_DIVINATION_OUTCOMES.length)];
      const line = `${pick.rank}「${pick.title}」——${pick.line}`;
      this.progress.act1DivinationLine = line;
      this.cb.onProgressChange({ act1DivinationLine: line });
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
          <span class="v4-step-tag">2 / 3 谭道友连麦 · 行规回顾</span>
        </div>

        <div class="v4-act1-duo">
          <div class="v4-duo-item">
            <img src="${ASSETS.daxian.avatar}" alt="大仙" class="v4-duo-pic" />
            <span>笑死了大仙</span>
          </div>
          <div class="v4-duo-wave">🎙️ 连麦中</div>
          <div class="v4-duo-item tan">
            <img src="${ASSETS.tan.studyPortrait}" alt="谭道友" class="v4-duo-pic" />
            <span>谭道友</span>
          </div>
        </div>

        <div class="v4-dialogue-stack">
          <div class="v4-line tan"><b>谭道友：</b>听见你算着要出门了？想去哪，洛杉矶晒太阳，还是瑞士看雪？</div>
          <div class="v4-line host"><b>大仙：</b>小孩子才做选择，先去洛杉矶吹海风，再去瑞士看雪山。</div>
          <div class="v4-line tan"><b>谭道友：</b>${this.escapeHtml(ruleBanter.tanLine)}</div>
          <div class="v4-line host"><b>大仙：</b>${this.escapeHtml(ruleBanter.daxianReply)}</div>
          <div class="v4-line tan"><b>谭道友：</b>行吧，洛杉矶那一片我熟，我给你当导游。不过你打算怎么过去？</div>
        </div>

        <button type="button" class="btn-gold v4-main-cta" id="act1FlyBtn">✨ 「咱们飞过去吧」</button>
      </div>
    `;

    this.root.querySelector('#act1FlyBtn')?.addEventListener('click', () => {
      this.cb.onSound?.('glint');
      this.progress.act1Step = 'talisman_cast';
      this.cb.onProgressChange({ act1Step: 'talisman_cast' });
      this.cb.onMoment('在直播间触发「咱们飞过去吧」');
      this.render();
    });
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
              : `<div class="v4-cast-empty-talisman">🟡 还没画过符<br/><span>现场画一张或直接起符</span></div>`
          }
          <div class="v4-cast-lines">
            <div class="v4-line host"><b>大仙：</b>镜头拿稳了，今天改户外特别直播。</div>
            <div class="v4-line tan"><b>谭道友：</b>等等，你真打算拿刚才画的这张符传送啊？</div>
          </div>
        </div>

        <div class="v4-cast-actions">
          ${
            !talismanUrl
              ? `<button type="button" class="btn-ghost v4-sub-cta" id="act1DrawNowBtn">🖌️ 现场画一张传送符</button>`
              : ''
          }
          <button type="button" class="btn-gold v4-main-cta" id="act1CastWarpBtn">✨ 亮符施法 · 咱们飞过去吧</button>
        </div>
      </div>
    `;

    this.root.querySelector('#act1DrawNowBtn')?.addEventListener('click', () => {
      if (this.activeDrawer) return;
      this.activeDrawer = new TalismanDrawer(
        this.root,
        (res) => {
          this.activeDrawer = null;
          this.cb.onTalismanAdded(res.dataUrl, res.label);
          this.renderTalismanCast();
        },
        () => {
          this.activeDrawer = null;
        }
      );
    });

    this.root.querySelector('#act1CastWarpBtn')?.addEventListener('click', () => {
      if (this.warping) return;
      this.runSpatialWarpTransition();
    });
  }

  /** Real Canvas spiral spatial distortion & light-refraction warp out of the live studio */
  private runSpatialWarpTransition(): void {
    this.warping = true;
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
    const w = Math.max(320, Math.round(rect.width || 390));
    const h = Math.max(500, Math.round(rect.height || 844));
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

    const start = performance.now();
    const duration = 1550;

    const frame = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const ease = t * t * (3 - 2 * t);

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      // Deep indigo-amber vortex wash
      const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.48, 10, w * 0.5, h * 0.48, h * 0.72);
      bgGrad.addColorStop(0, `rgba(255, 232, 165, ${0.25 + ease * 0.75})`);
      bgGrad.addColorStop(0.45, `rgba(220, 125, 45, ${0.42 + ease * 0.45})`);
      bgGrad.addColorStop(1, `rgba(18, 11, 24, ${0.75 + ease * 0.25})`);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Spiraling spatial distortion rings
      ctx.translate(w * 0.5, h * 0.48);
      for (let i = 0; i < 16; i++) {
        const ringPhase = (i / 16 + t * 1.8) % 1;
        const radius = (1 - ringPhase) * Math.max(w, h) * 0.72 + 12;
        ctx.save();
        ctx.rotate(t * 5.2 + i * 0.42);
        ctx.strokeStyle = i % 2 === 0
          ? `rgba(255, 224, 130, ${ringPhase * 0.7})`
          : `rgba(120, 225, 255, ${ringPhase * 0.48})`;
        ctx.lineWidth = 2 + ringPhase * 4;
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 1.45);
        ctx.stroke();
        ctx.restore();
      }

      // Spinning glowing talisman zooming into warp core
      if (talUrl && talImg.complete && talImg.naturalWidth > 0) {
        const scale = Math.max(0.08, (1 - ease * 0.85) * 0.55);
        ctx.save();
        ctx.rotate(ease * Math.PI * 3.4);
        ctx.globalAlpha = Math.max(0, 1 - ease * 1.15);
        const tw = 160 * scale;
        const th = 240 * scale;
        ctx.drawImage(talImg, -tw * 0.5, -th * 0.5, tw, th);
        ctx.restore();
      }

      // Caption near bottom
      ctx.restore();
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.font = '800 15px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = `rgba(255, 250, 232, ${Math.min(1, t * 2.4)})`;
      ctx.fillText(t < 0.65 ? '✨ 空间扭曲中 · 切入户外特别直播…' : '✈️ 即将抵达 · 洛杉矶海滨', w * 0.5, h * 0.82);

      // Final warm flash whiteout into beach sun
      if (t > 0.76) {
        const flash = (t - 0.76) / 0.24;
        ctx.fillStyle = `rgba(255, 246, 222, ${flash * 0.96})`;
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
    cancelAnimationFrame(this.rafId);
    this.activeDrawer?.destroy();
    this.root.remove();
  }
}
