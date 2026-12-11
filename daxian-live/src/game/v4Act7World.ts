import { ASSETS } from './assets';
import { V4Act5ParticlesOverlay } from './v4Act5Particles';
import { V4Act6BloomOverlay } from './v4Act6Bloom';
import {
  BroadcastChronicle,
  BroadcastStats,
  TanState,
  V4PermanentWorldArchive,
} from '../types';

export const WORLD_ARCHIVE_STORAGE_KEY = 'daxian_v4_world_archive_v1';

export type PosterThemeId = 'crimson_gold' | 'aurora_snow' | 'spring_bloom';

export interface V4Act7Callbacks {
  onSound?: (
    sfx: 'shaker' | 'glint' | 'magic' | 'christmas' | 'stamp' | 'mic' | 'boing' | 'pig_win' | 'pig_miss' | 'coin' | 'wood' | 'rocket'
  ) => void;
  onArchiveUpdated: (archive: V4PermanentWorldArchive) => void;
  onRestartStory: () => void;
}

export function loadWorldArchive(): V4PermanentWorldArchive | null {
  try {
    const raw = localStorage.getItem(WORLD_ARCHIVE_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as V4PermanentWorldArchive;
  } catch {
    return null;
  }
}

export function saveWorldArchive(archive: V4PermanentWorldArchive): void {
  try {
    localStorage.setItem(WORLD_ARCHIVE_STORAGE_KEY, JSON.stringify(archive));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * V4.5 Act 7: 安静下播 & 单屏阿尔卑斯圣诞圣地
 *
 * Replaces 4-tab clutter & stat counters with atmospheric serenity:
 * 1. Quiet Live Sign-Off Beat:
 *    - "观众：大仙，明天还播吗？" -> "大仙：这个得先让我给自己算一卦。"
 *    - Shows strictly 1–3 genuinely experienced highlights (ZERO fabricated stats or punishment counts)
 * 2. Minimalist 1-Screen Alpine Sanctuary over `journey_alps_bloom.jpg`:
 *    - ✨ 重温今晚的圣诞奇迹 (replays continuous Act 5 -> Act 6 spring bloom sequence)
 *    - ✉️ 重读圣诞来信 (opens `CHRISTMAS_LETTER` directly)
 *    - 🖼️ 保存一张纪念图 (renders clean Alpine souvenir poster using real highlights only)
 *    - 🔄 重新开播
 *    - Honest persistence notice:「纪念与来信已保存在当前浏览器，随时回来翻看。」
 */
export class V4Act7WorldOverlay {
  private root: HTMLElement;
  private archive: V4PermanentWorldArchive;
  private cb: V4Act7Callbacks;

  private showingSignOff = false;
  private activeSubApp: { destroy: () => void } | null = null;
  private subAppContainer: HTMLElement | null = null;
  private posterModal: HTMLElement | null = null;

  constructor(
    container: HTMLElement,
    stats: BroadcastStats,
    tan: TanState,
    chronicle: BroadcastChronicle,
    cb: V4Act7Callbacks,
    forceHub = false
  ) {
    this.cb = cb;

    const existing = loadWorldArchive();
    if (existing && forceHub) {
      this.archive = existing;
      this.showingSignOff = false;
    } else {
      const firstSignOff = !(existing?.signedOffOnce);
      this.archive = {
        version: 1,
        signedOffOnce: existing?.signedOffOnce ?? false,
        completedAt: existing?.completedAt || new Date().toISOString(),
        stats: structuredClone(stats),
        tan: structuredClone(tan),
        chronicle: structuredClone(chronicle),
      };
      this.showingSignOff = firstSignOff;
      saveWorldArchive(this.archive);
    }

    this.root = document.createElement('div');
    this.root.className = 'v4-overlay v4-act7-overlay';
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    container.appendChild(this.root);

    this.render();
  }

  private persistArchive(): void {
    saveWorldArchive(this.archive);
    this.cb.onArchiveUpdated(this.archive);
  }

  /** Pulls ONLY 1–3 genuinely experienced highlights (zero fabricated stats or punishment counts). */
  private collectRealHighlights(): string[] {
    const c = this.archive.chronicle;
    const out: string[] = [];

    if (c.callerHighlightLines && c.callerHighlightLines.length > 0) {
      out.push(c.callerHighlightLines[0]);
    }
    if (c.laTalismanOutcome === 'hotdog_sauce') {
      out.push('海风把亲笔符吹进热狗酱碟，小红猪一路认到雪山');
    } else if (c.laTalismanOutcome === 'balloon_chaos') {
      out.push('洛杉矶海边气球大乱斗后带回来的笑声');
    } else if (c.laTalismanOutcome === 'caught_clean') {
      out.push('乘风稳稳接住亲笔符，完好带到雪山木屋');
    }

    if (c.cabinCakeOutcome === 'fed_piggy_first') {
      out.push('雪山木屋里先把蛋糕顶上最红的大草莓喂给了小红猪');
    } else if (c.cabinCakeOutcome === 'piggy_snatched') {
      out.push('刚切开木屋草莓蛋糕就被小红猪叼走草莓蹭一鼻奶油');
    } else if (c.cabinCakeOutcome === 'dodged_piggy') {
      out.push('端起草莓蛋糕盘潇洒一闪躲开小红猪偷袭');
    } else if (c.classicMoments?.some((m) => m.includes('飘在半空的谭企鹅'))) {
      out.push('雪山木屋里亲笔符一通失控，差点把谭企鹅送去飞升');
    }

    if (out.length < 3 && c.classicMoments && c.classicMoments.length > 0) {
      for (let i = c.classicMoments.length - 1; i >= 0 && out.length < 3; i--) {
        const m = c.classicMoments[i];
        if (!out.some((x) => x.includes(m.slice(0, 8)))) {
          out.push(m);
        }
      }
    }

    if (out.length === 0) {
      out.push('从冬夜直播间出发，最后在阿尔卑斯提前看见了春天');
    }
    return out.slice(0, 3);
  }

  private render(): void {
    if (this.showingSignOff) {
      this.renderOneTimeSignOff();
    } else {
      this.renderSanctuary();
    }
  }

  // =========================================================================
  // 1. QUIET SIGN-OFF BEAT
  // =========================================================================

  private renderOneTimeSignOff(): void {
    const highlights = this.collectRealHighlights();
    this.root.innerHTML = `
      <div class="a7-signoff-quiet" style="background-image:url('${ASSETS.world.alpsBloom}')">
        <div class="a7-signoff-scrim"></div>
        <div class="a7-signoff-card">
          <div class="a7-signoff-badge">圣诞特别场 · 即将下播</div>
          <h2 class="a7-signoff-title">花谷清晨的风停了</h2>

          <div class="a7-closing-dialog">
            <div class="a7-cd-line viewer"><b>两点还不睡（弹幕）：</b>大仙，明天还播吗？</div>
            <div class="a7-cd-line host"><b>笑死了大仙：</b>这个得先让我给自己算一卦。</div>
          </div>

          <div class="a7-highlights-box">
            <div class="a7-hl-label">今晚真实留下的几个画面</div>
            ${highlights.map((h) => `<div class="a7-hl-item">✦ ${this.escapeHtml(h)}</div>`).join('')}
          </div>

          <button type="button" class="btn-gold a7-signoff-btn" id="a7FormalSignOffBtn">
            🌙 正式下播
          </button>
        </div>
      </div>
    `;

    this.root.querySelector('#a7FormalSignOffBtn')?.addEventListener('click', () => {
      this.cb.onSound?.('christmas');
      this.archive.signedOffOnce = true;
      this.archive.completedAt = new Date().toISOString();
      this.persistArchive();
      this.showingSignOff = false;
      this.render();
    });
  }

  // =========================================================================
  // 2. MINIMALIST 1-SCREEN ALPINE SANCTUARY
  // =========================================================================

  private renderSanctuary(): void {
    this.root.innerHTML = `
      <div class="a7-sanctuary" style="background-image:url('${ASSETS.world.alpsBloom}')">
        <div class="a7-sanctuary-scrim"></div>

        <div class="a7-sanctuary-body">
          <header class="a7-sanctuary-head">
            <div class="a7-sanctuary-kicker">2026 圣诞特别场</div>
            <h1 class="a7-sanctuary-title">阿尔卑斯 · 冬雪与花开</h1>
            <p class="a7-sanctuary-sub">雪会化，花会开，圣诞快乐。</p>
          </header>

          <div class="a7-sanctuary-actions">
            <button type="button" class="btn-gold a7-primary-btn" id="a7ReplayMiracleBtn">
              ✨ 重温今晚的圣诞奇迹
            </button>
            <button type="button" class="a7-glass-btn" id="a7ReadLetterBtn">
              ✉️ 重读圣诞来信
            </button>

            <div class="a7-secondary-row">
              <button type="button" class="a7-subtle-btn" id="a7SavePosterBtn">
                🖼️ 保存一张纪念图
              </button>
              <button type="button" class="a7-subtle-btn" id="a7RestartBtn">
                🔄 重新开播
              </button>
            </div>
          </div>

          <footer class="a7-sanctuary-foot">
            纪念与来信已保存在当前浏览器，随时回来翻看。
          </footer>
        </div>

        <div class="a7-subapp-layer hidden" id="a7SubAppHost"></div>
        <div class="a7-poster-modal hidden" id="a7PosterModal"></div>
      </div>
    `;

    this.subAppContainer = this.root.querySelector('#a7SubAppHost');
    this.posterModal = this.root.querySelector('#a7PosterModal');

    this.root.querySelector('#a7ReplayMiracleBtn')?.addEventListener('click', () => {
      this.cb.onSound?.('magic');
      this.launchMiracleReplay();
    });
    this.root.querySelector('#a7ReadLetterBtn')?.addEventListener('click', () => {
      this.cb.onSound?.('glint');
      this.launchLetter();
    });
    this.root.querySelector('#a7SavePosterBtn')?.addEventListener('click', () => {
      this.cb.onSound?.('stamp');
      void this.openPosterPreview();
    });
    this.root.querySelector('#a7RestartBtn')?.addEventListener('click', () => {
      this.cb.onRestartStory();
    });
  }

  private closeSubApp(): void {
    this.activeSubApp?.destroy();
    this.activeSubApp = null;
    if (this.subAppContainer) {
      this.subAppContainer.innerHTML = '';
      this.subAppContainer.classList.add('hidden');
    }
  }

  private launchMiracleReplay(): void {
    this.closeSubApp();
    if (!this.subAppContainer) return;
    this.subAppContainer.classList.remove('hidden');
    this.subAppContainer.innerHTML = '';

    const mountBloom = () => {
      this.activeSubApp?.destroy();
      if (!this.subAppContainer) return;
      this.subAppContainer.innerHTML = '';
      this.activeSubApp = new V4Act6BloomOverlay(
        this.subAppContainer,
        {
          onSound: (s) => this.cb.onSound?.(s),
          onBloomPhotoSaved: (url) => {
            this.archive.chronicle.bloomPhotoUrl = url;
            this.persistArchive();
          },
          onComplete: () => this.closeSubApp(),
        },
        {
          freeRevisit: true,
          alreadyThawing: true,
          onExitRevisit: () => this.closeSubApp(),
        }
      );
    };

    this.activeSubApp = new V4Act5ParticlesOverlay(
      this.subAppContainer,
      this.archive.stats,
      this.archive.chronicle,
      {
        onSound: (s) => this.cb.onSound?.(s),
        onTreePhotoSaved: (url) => {
          this.archive.chronicle.treePhotoUrl = url;
          this.persistArchive();
        },
        onComplete: mountBloom,
      },
      {
        labMode: false,
        onExitLab: () => this.closeSubApp(),
      }
    );
  }

  private launchLetter(): void {
    this.closeSubApp();
    if (!this.subAppContainer) return;
    this.subAppContainer.classList.remove('hidden');
    this.subAppContainer.innerHTML = '';
    this.activeSubApp = new V4Act6BloomOverlay(
      this.subAppContainer,
      {
        onSound: (s) => this.cb.onSound?.(s),
        onComplete: () => this.closeSubApp(),
      },
      {
        freeRevisit: true,
        openLetterDirectly: true,
        onExitRevisit: () => this.closeSubApp(),
      }
    );
  }

  private async openPosterPreview(): Promise<void> {
    if (!this.posterModal) return;
    const dataUrl = await this.generateCleanAlpinePoster();
    this.posterModal.classList.remove('hidden');
    this.posterModal.innerHTML = `
      <div class="a7-poster-card">
        <div class="a7-pm-head">
          <span>🖼️ 2026 圣诞夜纪念图</span>
          <button type="button" class="icon-close-btn" id="a7ClosePosterBtn">✕</button>
        </div>
        <img src="${dataUrl}" alt="2026圣诞夜纪念图" class="a7-poster-preview" />
        <div class="a7-pm-actions">
          <a href="${dataUrl}" download="笑死了大仙-2026圣诞留念.png" class="btn-gold a7-dl-btn">⬇️ 保存到相册</a>
        </div>
      </div>
    `;
    this.posterModal.querySelector('#a7ClosePosterBtn')?.addEventListener('click', () => {
      this.posterModal?.classList.add('hidden');
      if (this.posterModal) this.posterModal.innerHTML = '';
    });
  }

  private async generateCleanAlpinePoster(): Promise<string> {
    const W = 720;
    const H = 1040;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;

    const loadImg = (url: string): Promise<HTMLImageElement | null> =>
      new Promise((res) => {
        const im = new Image();
        im.crossOrigin = 'anonymous';
        im.onload = () => res(im);
        im.onerror = () => res(null);
        im.src = url;
      });

    const bg = await loadImg(ASSETS.world.alpsBloom);
    const heroAvatar = await loadImg(ASSETS.daxian.avatar);
    const highlights = this.collectRealHighlights();

    if (bg) {
      const s = Math.max(W / bg.naturalWidth, H / bg.naturalHeight);
      const dw = bg.naturalWidth * s;
      const dh = bg.naturalHeight * s;
      ctx.drawImage(bg, (W - dw) * 0.5, (H - dh) * 0.5, dw, dh);
    } else {
      ctx.fillStyle = '#182438';
      ctx.fillRect(0, 0, W, H);
    }

    // Gentle frosted dusk gradient over bottom half for crisp typography
    const scrim = ctx.createLinearGradient(0, 0, 0, H);
    scrim.addColorStop(0, 'rgba(12, 18, 32, 0.22)');
    scrim.addColorStop(0.45, 'rgba(12, 18, 32, 0.35)');
    scrim.addColorStop(1, 'rgba(10, 14, 24, 0.90)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, W, H);

    // Subtle hairline gold border
    ctx.strokeStyle = 'rgba(255, 224, 150, 0.48)';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, W - 48, H - 48);

    // Header
    ctx.fillStyle = '#fde6b0';
    ctx.font = '700 18px "Noto Sans SC", sans-serif';
    ctx.fillText('2026·12·25  ✦  阿尔卑斯花谷', 48, 72);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 42px "Noto Sans SC", sans-serif';
    ctx.fillText('圣诞夜留念', 48, 128);

    // Avatar badge at bottom card
    if (heroAvatar) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(88, 730, 36, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(heroAvatar, 52, 694, 72, 72);
      ctx.restore();
      ctx.strokeStyle = 'rgba(255, 224, 150, 0.72)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(88, 730, 36, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = '#ffebc0';
    ctx.font = '700 22px "Noto Sans SC", sans-serif';
    ctx.fillText('「既然还没到花开的时候，那本仙先给你们预览一下。」', 142, 724);
    ctx.fillStyle = 'rgba(255, 244, 224, 0.72)';
    ctx.font = '500 17px "Noto Sans SC", sans-serif';
    ctx.fillText('—— 笑死了大仙 & 谭道友', 142, 754);

    // Genuine highlights ONLY
    ctx.fillStyle = '#fde6b0';
    ctx.font = '700 18px "Noto Sans SC", sans-serif';
    ctx.fillText('今晚留下的几件事', 48, 818);

    ctx.font = '500 19px "Noto Sans SC", sans-serif';
    ctx.fillStyle = '#fffaf2';
    highlights.forEach((line, idx) => {
      const y = 856 + idx * 34;
      const truncated = line.length > 31 ? line.slice(0, 31) + '…' : line;
      ctx.fillText(`✦  ${truncated}`, 48, y);
    });

    ctx.fillStyle = 'rgba(255, 232, 188, 0.56)';
    ctx.font = '500 15px "Noto Sans SC", sans-serif';
    ctx.fillText('雪会化，花会开 · 笑死了大仙 2026 圣诞特别场', 48, H - 52);

    return canvas.toDataURL('image/png');
  }

  private escapeHtml(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  public destroy(): void {
    this.activeSubApp?.destroy();
    this.activeSubApp = null;
    this.root.remove();
  }
}
