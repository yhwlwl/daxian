import { ASSETS } from './assets';
import { TalismanDrawer } from './talisman';
import { V4Act2LAOverlay } from './v4Act2LA';
import { V4Act3SwissOverlay } from './v4Act3Swiss';
import { V4Act4CabinOverlay } from './v4Act4Cabin';
import { V4Act5ParticlesOverlay } from './v4Act5Particles';
import { V4Act6BloomOverlay } from './v4Act6Bloom';
import {
  BroadcastChronicle,
  BroadcastStats,
  TanState,
  V4PermanentWorldArchive,
  V4StoryProgress,
} from '../types';

export const WORLD_ARCHIVE_STORAGE_KEY = 'daxian_v4_world_archive_v1';

export type PosterThemeId = 'crimson_gold' | 'aurora_snow' | 'spring_bloom';
type HubTab = 'world' | 'arcade' | 'report' | 'archive';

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
 * V4.0 Act 7: 正式下播与永久圣诞世界
 *
 * Dual-Save Independence:
 * - `world_archive` lives independently of `story_save`.
 * - One-time Formal Sign-Off (`正式下播`) plays ONLY on first playthrough completion;
 *   subsequent visits open directly into the Permanent Christmas World Hub!
 * - Features:
 *   1. 永久圣诞世界自由重游（洛杉矶 / 瑞士小镇 / 阿尔卑斯木屋保留摆放 / 星空花海）
 *   2. 3D 粒子实验室（自由切换 4 形态 / 4 色板 / 辉光强度 / 挂件）
 *   3. 自由整活（制符 / 反向猜猪 / DIY 水晶球 / 雪国列车 / 切蛋糕 / 重读圣诞来信）
 *   4. 年度战报 + 3 种风格专属纪念海报生成下载 + 生涯档案
 */
export class V4Act7WorldOverlay {
  private root: HTMLElement;
  private archive: V4PermanentWorldArchive;
  private cb: V4Act7Callbacks;

  private showingSignOff = false;
  private activeTab: HubTab = 'world';
  private posterTheme: PosterThemeId = 'crimson_gold';
  private activeSubApp: { destroy: () => void } | null = null;
  private subAppContainer: HTMLElement | null = null;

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

  private render(): void {
    if (this.showingSignOff) {
      this.renderOneTimeSignOff();
    } else {
      this.renderPermanentWorldHub();
    }
  }

  // ==================== ONE-TIME FORMAL SIGN-OFF (仅此一次正式下播) ====================

  private renderOneTimeSignOff(): void {
    const s = this.archive.stats;
    const c = this.archive.chronicle;
    this.root.innerHTML = `
      <div class="a7-signoff-stage">
        <img src="${ASSETS.world.alpsBloom}" alt="阿尔卑斯花海" class="a7-signoff-bg" />
        <div class="a7-signoff-scrim"></div>

        <div class="a7-signoff-card">
          <div class="a7-offair-pill">● OFF AIR · 正式下播</div>
          <img src="${ASSETS.daxian.avatar}" alt="笑死了大仙" class="a7-signoff-avatar" />
          <h2 class="a7-signoff-title">2026 圣诞特别直播 · 圆满下播</h2>
          <p class="a7-signoff-desc">
            这一场从直播间飞到洛杉矶、瑞士小镇、阿尔卑斯木屋与春日花海的旅途，就正式下播啦。
            之后不再回到旧直播间，但你的<b>永久圣诞世界</b>、所有亲手留下的纪念物与粒子实验室，会一直为你亮着灯。
          </p>

          <div class="a7-mini-stats">
            <div><b>${s.callersHandled}</b><span>接待观众</span></div>
            <div><b>${c.vulgarCoins ?? 0}</b><span>留存俗钱</span></div>
            <div><b>${(c.cabinPlacements || []).length}</b><span>木屋纪念</span></div>
            <div><b>${(c.annualAwards || []).length}</b><span>年度称号</span></div>
          </div>

          <button type="button" class="btn-gold v4-main-cta" id="a7EnterWorldBtn">
            🎄 正式下播 · 推开永久圣诞世界
          </button>
        </div>
      </div>
    `;

    this.root.querySelector('#a7EnterWorldBtn')?.addEventListener('click', () => {
      this.cb.onSound?.('christmas');
      this.archive.signedOffOnce = true;
      this.persistArchive();
      this.showingSignOff = false;
      this.render();
    });
  }

  // ==================== PERMANENT CHRISTMAS WORLD HUB ====================

  private renderPermanentWorldHub(): void {
    this.root.innerHTML = `
      <div class="a7-hub">
        <header class="a7-hub-head">
          <div class="a7-hub-brand">
            <img src="${ASSETS.daxian.avatar}" alt="大仙" />
            <div>
              <div class="a7-hub-title">笑死了大仙 · 永久圣诞世界</div>
              <div class="a7-hub-sub">2026 圣诞旅途已圆满归档 · 随时重游与整活</div>
            </div>
          </div>
          <span class="v4-coin-pill">💰 ${this.archive.chronicle.vulgarCoins ?? 0}</span>
        </header>

        <nav class="a7-hub-tabs">
          <button type="button" class="a7-tab${this.activeTab === 'world' ? ' active' : ''}" data-tab="world">🏔️ 永久世界</button>
          <button type="button" class="a7-tab${this.activeTab === 'arcade' ? ' active' : ''}" data-tab="arcade">🎮 自由整活</button>
          <button type="button" class="a7-tab${this.activeTab === 'report' ? ' active' : ''}" data-tab="report">🖼️ 战报海报</button>
          <button type="button" class="a7-tab${this.activeTab === 'archive' ? ' active' : ''}" data-tab="archive">📜 生涯档案</button>
        </nav>

        <div class="a7-hub-body" id="a7HubBody"></div>
      </div>
      <div class="a7-subapp-layer hidden" id="a7SubAppLayer"></div>
    `;

    this.subAppContainer = this.root.querySelector('#a7SubAppLayer');

    this.root.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeTab = (btn as HTMLElement).dataset.tab as HubTab;
        this.cb.onSound?.('wood');
        this.renderPermanentWorldHub();
      });
    });

    const body = this.root.querySelector('#a7HubBody')!;
    if (this.activeTab === 'world') this.renderWorldTab(body);
    else if (this.activeTab === 'arcade') this.renderArcadeTab(body);
    else if (this.activeTab === 'report') this.renderReportPosterTab(body);
    else this.renderArchiveTab(body);
  }

  private renderWorldTab(body: Element): void {
    body.innerHTML = `
      <div class="a7-hero-card" id="openParticleLabBtn">
        <div class="a7-hero-badge">WebGL 3D · 自由调参</div>
        <div class="a7-hero-title">✨ 粒子实验室 · 圣诞奇迹</div>
        <div class="a7-hero-desc">自由切换粒子银河 / 大仙星座 / 3D 圣诞树 / 发光礼盒，换色板、调辉光、挂满 9 件挂件。</div>
      </div>

      <div class="a7-dest-grid">
        <button type="button" class="a7-dest-card" data-visit="la">
          <img src="${ASSETS.world.laBoardwalkPano}" alt="洛杉矶海滨" />
          <div class="a7-dest-info"><b>🌴 洛杉矶海滨</b><span>2.5D 栈道 · 摩天轮明信片</span></div>
        </button>
        <button type="button" class="a7-dest-card" data-visit="swiss">
          <img src="${ASSETS.world.swissMarketPano}" alt="瑞士圣诞小镇" />
          <div class="a7-dest-info"><b>❄️ 瑞士圣诞小镇</b><span>雪夜市集 · 雪国列车</span></div>
        </button>
        <button type="button" class="a7-dest-card" data-visit="cabin">
          <img src="${ASSETS.world.alpsCabinLit}" alt="阿尔卑斯木屋" />
          <div class="a7-dest-info"><b>🔥 阿尔卑斯木屋</b><span>壁炉常亮 · 保留纪念摆放</span></div>
        </button>
        <button type="button" class="a7-dest-card" data-visit="bloom">
          <img src="${ASSETS.world.alpsBloom}" alt="阿尔卑斯花海" />
          <div class="a7-dest-info"><b>🌸 星空与春日花海</b><span>看流星 · 融雪开花 · 读来信</span></div>
        </button>
      </div>

      <button type="button" class="btn-ghost a7-restart-btn" id="a7NewRunBtn">
        🔄 新开一周目主线剧情（不影响当前永久世界档案）
      </button>
    `;

    body.querySelector('#openParticleLabBtn')?.addEventListener('click', () => this.launchParticleLab());
    body.querySelectorAll('[data-visit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dest = (btn as HTMLElement).dataset.visit as 'la' | 'swiss' | 'cabin' | 'bloom';
        this.launchRevisit(dest);
      });
    });
    body.querySelector('#a7NewRunBtn')?.addEventListener('click', () => {
      this.cb.onRestartStory();
    });
  }

  private renderArcadeTab(body: Element): void {
    const items = [
      { id: 'talisman', ico: '🖌️', title: '亲手画符', desc: '重画一张新朱砂符纸存进档案' },
      { id: 'particle_lab', ico: '🎄', title: '粒子圣诞树调色', desc: '切换 4 种 HDR 光效与挂件' },
      { id: 'la_free', ico: '🐷', title: '洛杉矶反向猜猪', desc: '重游海滨栈道，继续收谭道友俗钱' },
      { id: 'swiss_free', ico: '🔮', title: 'DIY 雪山水晶球', desc: '重新搭配底座、微缩雪屋与猪猪' },
      { id: 'cabin_free', ico: '🎂', title: '木屋布置与切蛋糕', desc: '调整纪念物摆放或再切一块草莓蛋糕' },
      { id: 'letter', ico: '✉️', title: '重读圣诞来信', desc: '回到阿尔卑斯花海重读专属来信' },
    ];
    body.innerHTML = `
      <div class="a7-arcade-grid">
        ${items
          .map(
            (it) => `
          <button type="button" class="a7-arcade-card" data-arcade="${it.id}">
            <div class="a7-ar-ico">${it.ico}</div>
            <b>${it.title}</b>
            <span>${it.desc}</span>
          </button>
        `
          )
          .join('')}
      </div>
    `;

    body.querySelectorAll('[data-arcade]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.arcade || '';
        this.cb.onSound?.('glint');
        if (id === 'talisman') this.launchFreeTalisman();
        else if (id === 'particle_lab') this.launchParticleLab();
        else if (id === 'la_free') this.launchRevisit('la');
        else if (id === 'swiss_free') this.launchRevisit('swiss');
        else if (id === 'cabin_free') this.launchRevisit('cabin');
        else if (id === 'letter') this.launchRevisit('letter');
      });
    });
  }

  private renderReportPosterTab(body: Element): void {
    const s = this.archive.stats;
    const c = this.archive.chronicle;
    const t = this.archive.tan;
    const graded = c.callerRecords.filter((r) => r.outcome === 'hit' || r.outcome === 'partial' || r.outcome === 'miss');
    const hits = graded.filter((r) => r.outcome === 'hit' || r.outcome === 'partial').length;
    const hitRate = graded.length > 0 ? Math.round((hits / graded.length) * 100) : 100;

    body.innerHTML = `
      <div class="a7-report-grid">
        <div class="a7-stat-box"><span>摇签 / 接待观众</span><b>${s.sticksShaken} 签 · ${s.callersHandled} 位 (${hitRate}%)</b></div>
        <div class="a7-stat-box"><span>直播与旅途俗钱</span><b>${c.vulgarCoins ?? 0} 枚</b></div>
        <div class="a7-stat-box"><span>管教谭道友次数</span><b>${t.muteCount + t.demoteCount + t.kickCount + t.talismanSealCount} 次</b></div>
        <div class="a7-stat-box"><span>亲手制符 / 切蛋糕</span><b>${c.drawnTalismans.length} 张 / ${c.cakeSlicesShared} 份</b></div>
      </div>

      <div class="a7-poster-block">
        <div class="a7-section-lbl">🖼️ 专属纪念海报（3 种风格即时切换）</div>
        <div class="a7-theme-row">
          <button type="button" class="v4-opt-pill${this.posterTheme === 'crimson_gold' ? ' active' : ''}" data-pt="crimson_gold">🏮 金红贺岁</button>
          <button type="button" class="v4-opt-pill${this.posterTheme === 'aurora_snow' ? ' active' : ''}" data-pt="aurora_snow">🌌 雪夜极光</button>
          <button type="button" class="v4-opt-pill${this.posterTheme === 'spring_bloom' ? ' active' : ''}" data-pt="spring_bloom">🌸 春日花海</button>
        </div>
        <canvas width="360" height="540" class="a7-poster-canvas" id="a7PosterCanvas"></canvas>
        <button type="button" class="btn-gold v4-main-cta" id="a7DownloadPosterBtn">⬇️ 保存专属纪念海报 (PNG)</button>
      </div>
    `;

    const canvas = body.querySelector('#a7PosterCanvas') as HTMLCanvasElement;
    this.drawPoster(canvas);

    body.querySelectorAll('[data-pt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.posterTheme = (btn as HTMLElement).dataset.pt as PosterThemeId;
        this.cb.onSound?.('wood');
        this.renderReportPosterTab(body);
      });
    });

    body.querySelector('#a7DownloadPosterBtn')?.addEventListener('click', () => {
      this.cb.onSound?.('stamp');
      try {
        const a = document.createElement('a');
        a.href = canvas.toDataURL('image/png');
        a.download = `daxian-2026-christmas-${this.posterTheme}.png`;
        a.click();
      } catch {
        // ignore download block in sandbox
      }
    });
  }

  private drawPoster(canvas: HTMLCanvasElement): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const c = this.archive.chronicle;
    const s = this.archive.stats;
    const awards = c.annualAwards || [];

    const bgUrl =
      this.posterTheme === 'crimson_gold'
        ? ASSETS.world.alpsCabinLit
        : this.posterTheme === 'aurora_snow'
        ? ASSETS.world.swissMarketPano
        : ASSETS.world.alpsBloom;

    const paint = (bgImg: HTMLImageElement | null, avImg: HTMLImageElement | null, postImg: HTMLImageElement | null, sgImg: HTMLImageElement | null) => {
      ctx.clearRect(0, 0, w, h);

      // Background art cover
      if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
        const sc = Math.max(w / bgImg.naturalWidth, h / bgImg.naturalHeight);
        const dw = bgImg.naturalWidth * sc;
        const dh = bgImg.naturalHeight * sc;
        ctx.drawImage(bgImg, (w - dw) * 0.5, (h - dh) * 0.5, dw, dh);
      }

      // Theme atmospheric overlay
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      if (this.posterTheme === 'crimson_gold') {
        grad.addColorStop(0, 'rgba(62, 12, 14, 0.72)');
        grad.addColorStop(0.5, 'rgba(30, 12, 10, 0.52)');
        grad.addColorStop(1, 'rgba(22, 8, 8, 0.92)');
      } else if (this.posterTheme === 'aurora_snow') {
        grad.addColorStop(0, 'rgba(8, 22, 46, 0.74)');
        grad.addColorStop(0.5, 'rgba(10, 26, 48, 0.48)');
        grad.addColorStop(1, 'rgba(6, 12, 26, 0.92)');
      } else {
        grad.addColorStop(0, 'rgba(36, 52, 42, 0.52)');
        grad.addColorStop(0.5, 'rgba(24, 38, 30, 0.42)');
        grad.addColorStop(1, 'rgba(18, 24, 20, 0.90)');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Ornate gold double frame
      ctx.strokeStyle = 'rgba(245, 196, 81, 0.85)';
      ctx.lineWidth = 2;
      ctx.strokeRect(12, 12, w - 24, h - 24);
      ctx.strokeStyle = 'rgba(245, 196, 81, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(18, 18, w - 36, h - 36);

      // Header title
      ctx.fillStyle = '#ffe599';
      ctx.font = '800 11px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('2026 CHRISTMAS SPECIAL · 笑死了大仙', w * 0.5, 44);

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 22px "PingFang SC", sans-serif';
      ctx.fillText('《咱们飞过去吧》纪念海报', w * 0.5, 76);

      // Hero avatar badge
      if (avImg && avImg.complete && avImg.naturalWidth > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(w * 0.5, 148, 46, 0, Math.PI * 2);
        ctx.fillStyle = '#f5c451';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(w * 0.5, 148, 43, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(avImg, w * 0.5 - 43, 148 - 43, 86, 86);
        ctx.restore();
      }

      // Two keepsake thumbnails (LA postcard + Snowglobe)
      if (postImg && postImg.complete && postImg.naturalWidth > 0) {
        ctx.save();
        ctx.strokeStyle = '#f5c451';
        ctx.lineWidth = 2;
        ctx.strokeRect(32, 212, 140, 102);
        ctx.drawImage(postImg, 32, 212, 140, 102);
        ctx.restore();
      }
      if (sgImg && sgImg.complete && sgImg.naturalWidth > 0) {
        ctx.save();
        ctx.fillStyle = 'rgba(18, 14, 24, 0.72)';
        ctx.strokeStyle = '#f5c451';
        ctx.lineWidth = 2;
        ctx.fillRect(188, 212, 140, 102);
        ctx.strokeRect(188, 212, 140, 102);
        const sh = 96;
        const sw = (sgImg.naturalWidth / Math.max(1, sgImg.naturalHeight)) * sh;
        ctx.drawImage(sgImg, 258 - sw * 0.5, 215, sw, sh);
        ctx.restore();
      }

      // Annual Awards Ribbon
      ctx.fillStyle = 'rgba(20, 11, 8, 0.76)';
      ctx.beginPath();
      ctx.roundRect(28, 330, w - 56, 124, 14);
      ctx.fill();
      ctx.strokeStyle = 'rgba(245, 196, 81, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = '#ffd97d';
      ctx.font = '800 12px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🏅 2026 仙界年度荣誉称号', w * 0.5, 354);

      const showAwards = awards.length > 0 ? awards.slice(0, 3) : [{ title: '✈️ 说走就走旅行家', reason: '' }];
      ctx.fillStyle = '#fff5e0';
      ctx.font = '800 13.5px "PingFang SC", sans-serif';
      showAwards.forEach((aw, i) => {
        ctx.fillText(aw.title, w * 0.5, 382 + i * 24);
      });

      // Stats footer strip
      ctx.fillStyle = '#ffe599';
      ctx.font = '700 11px "PingFang SC", sans-serif';
      ctx.fillText(
        `接待观众 ${s.callersHandled} 位 · 留存俗钱 ${c.vulgarCoins ?? 0} · 亲笔符 ${c.drawnTalismans.length} 张`,
        w * 0.5,
        482
      );
      ctx.fillStyle = 'rgba(255, 244, 220, 0.72)';
      ctx.font = '600 10px "PingFang SC", sans-serif';
      ctx.fillText('洛杉矶海滨 → 瑞士雪国列车 → 阿尔卑斯花海 · 2026.12.25', w * 0.5, 506);
    };

    const bgImg = new Image();
    const avImg = new Image();
    const postImg = new Image();
    const sgImg = new Image();
    const redraw = () => paint(bgImg, avImg, postImg, sgImg);
    bgImg.onload = redraw;
    avImg.onload = redraw;
    postImg.onload = redraw;
    sgImg.onload = redraw;
    bgImg.src = bgUrl;
    avImg.src = ASSETS.daxian.avatar;
    postImg.src = c.laPostcard?.dataUrl || ASSETS.world.laSunsets.peach;
    sgImg.src = c.snowglobe?.previewDataUrl || ASSETS.world.ornaments.snowglobe;
    redraw();
  }

  private renderArchiveTab(body: Element): void {
    const c = this.archive.chronicle;
    const rules = this.archive.tan.customRules;
    const awards = c.annualAwards || [];

    body.innerHTML = `
      <div class="a7-arch-sec">
        <div class="a7-section-lbl">📸 旅途珍藏影像</div>
        <div class="a7-gallery-grid">
          ${c.laPostcard?.dataUrl ? `<div class="a7-gal-item"><img src="${c.laPostcard.dataUrl}" alt="洛杉矶明信片"/><span>洛杉矶明信片</span></div>` : ''}
          ${c.snowglobe?.previewDataUrl ? `<div class="a7-gal-item"><img src="${c.snowglobe.previewDataUrl}" alt="雪山水晶球"/><span>DIY 水晶球</span></div>` : ''}
          ${c.treePhotoUrl ? `<div class="a7-gal-item"><img src="${c.treePhotoUrl}" alt="粒子圣诞树"/><span>3D 粒子圣诞树</span></div>` : ''}
          ${c.bloomPhotoUrl ? `<div class="a7-gal-item"><img src="${c.bloomPhotoUrl}" alt="阿尔卑斯花海"/><span>阿尔卑斯花海</span></div>` : ''}
          ${c.drawnTalismans.slice(-2).map((t) => `<div class="a7-gal-item"><img src="${t.dataUrl}" alt="${this.escapeHtml(t.label)}"/><span>${this.escapeHtml(t.label)}</span></div>`).join('')}
        </div>
      </div>

      <div class="a7-arch-sec">
        <div class="a7-section-lbl">🏅 年度称号</div>
        <div class="a7-pill-list">
          ${(awards.length ? awards : [{ title: '✈️ 说走就走旅行家', reason: '完整走过 2026 圣诞旅途' }])
            .map((a) => `<div class="a7-arch-row"><b>${this.escapeHtml(a.title)}</b><span>${this.escapeHtml(a.reason)}</span></div>`)
            .join('')}
        </div>
      </div>

      <div class="a7-arch-sec">
        <div class="a7-section-lbl">📜 直播间行规与高光时刻</div>
        <div class="a7-pill-list">
          ${rules.map((r) => `<div class="a7-arch-row"><b>行规：</b><span>${this.escapeHtml(r)}</span></div>`).join('')}
          ${c.classicMoments.slice(-5).map((m) => `<div class="a7-arch-row"><span>✨ ${this.escapeHtml(m)}</span></div>`).join('')}
        </div>
      </div>
    `;
  }

  // ==================== FREE-REVISIT & LAB SUB-APPS ====================

  private openSubAppHost(): HTMLElement {
    this.closeSubApp();
    if (!this.subAppContainer) throw new Error('SubApp host missing');
    this.subAppContainer.classList.remove('hidden');
    this.subAppContainer.innerHTML = `<button type="button" class="a7-floating-back" id="a7SubBackBtn">← 返回永久世界</button><div class="a7-subapp-mount" id="a7SubMount"></div>`;
    this.subAppContainer.querySelector('#a7SubBackBtn')?.addEventListener('click', () => this.closeSubApp());
    return this.subAppContainer.querySelector('#a7SubMount')!;
  }

  private closeSubApp(): void {
    this.activeSubApp?.destroy();
    this.activeSubApp = null;
    if (this.subAppContainer) {
      this.subAppContainer.innerHTML = '';
      this.subAppContainer.classList.add('hidden');
    }
    this.renderPermanentWorldHub();
  }

  private launchParticleLab(): void {
    this.closeSubApp();
    if (!this.subAppContainer) return;
    this.subAppContainer.classList.remove('hidden');
    this.subAppContainer.innerHTML = '';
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
        onComplete: () => this.closeSubApp(),
      },
      {
        labMode: true,
        onExitLab: () => this.closeSubApp(),
      }
    );
  }

  private launchFreeTalisman(): void {
    const mount = this.openSubAppHost();
    this.activeSubApp = new TalismanDrawer(
      mount,
      (res) => {
        this.archive.chronicle.drawnTalismans.push({
          label: res.label,
          dataUrl: res.dataUrl,
          createdAt: Date.now(),
          slappedOnTan: false,
        });
        this.persistArchive();
        this.closeSubApp();
      },
      () => this.closeSubApp()
    );
  }

  private launchRevisit(dest: 'la' | 'swiss' | 'cabin' | 'bloom' | 'letter'): void {
    const freeProg: V4StoryProgress = {
      act: 'act7_signoff',
      act1Step: 'done',
      laLanded: true,
      laExploredSpots: [],
      laCluesFound: ['prints', 'shop'],
      laPiggyFound: true,
      laReversePiggyDone: false,
      laFerrisDone: false,
      laLondonCameoDone: true,
      laDaxianX: 0.45,
      swissLanded: true,
      swissMarketSpots: [],
      swissBargainDone: false,
      swissSnowglobeDone: false,
      swissTrackPhase: 'dispatch_crew',
      swissTrainDone: false,
      swissDaxianX: 0.42,
      cabinDoorOpened: true,
      cabinFireplaceLit: true,
      cabinExploredSpots: [],
      cabinPlacementsDone: false,
      cabinCallbacksDone: false,
      cabinAwardsDone: false,
      cabinCakeDone: false,
    };

    if (dest === 'bloom' || dest === 'letter') {
      this.closeSubApp();
      if (!this.subAppContainer) return;
      this.subAppContainer.classList.remove('hidden');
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
          openLetterDirectly: dest === 'letter',
          onExitRevisit: () => this.closeSubApp(),
        }
      );
      return;
    }

    const mount = this.openSubAppHost();
    if (dest === 'la') {
      this.activeSubApp = new V4Act2LAOverlay(mount, freeProg, this.archive.tan, this.archive.chronicle, {
        onSound: (s) => this.cb.onSound?.(s),
        onProgressChange: () => {},
        onAddCoins: (d) => {
          this.archive.chronicle.vulgarCoins = Math.max(0, (this.archive.chronicle.vulgarCoins || 0) + d);
          this.persistArchive();
        },
        onPostcardSaved: (card) => {
          this.archive.chronicle.laPostcard = card;
          this.persistArchive();
        },
        onMoment: () => {},
        onComplete: () => this.closeSubApp(),
      });
    } else if (dest === 'swiss') {
      this.activeSubApp = new V4Act3SwissOverlay(mount, freeProg, this.archive.tan, this.archive.chronicle, {
        onSound: (s) => this.cb.onSound?.(s),
        onProgressChange: () => {},
        onSpendOrGiftCoins: (d) => {
          this.archive.chronicle.vulgarCoins = Math.max(0, (this.archive.chronicle.vulgarCoins || 0) + d);
          this.persistArchive();
        },
        onSnowglobeSaved: (sg) => {
          this.archive.chronicle.snowglobe = sg;
          this.persistArchive();
        },
        onTrainPhotoSaved: (url) => {
          this.archive.chronicle.trainPhotoUrl = url;
          this.persistArchive();
        },
        onMoment: () => {},
        onComplete: () => this.closeSubApp(),
      });
    } else {
      this.activeSubApp = new V4Act4CabinOverlay(
        mount,
        freeProg,
        this.archive.stats,
        this.archive.tan,
        this.archive.chronicle,
        {
          onSound: (s) => this.cb.onSound?.(s),
          onProgressChange: () => {},
          onPlacementsSaved: (pl) => {
            this.archive.chronicle.cabinPlacements = pl;
            this.persistArchive();
          },
          onAwardsGenerated: () => {},
          onCakeShared: (n) => {
            this.archive.chronicle.cakeSlicesShared += n;
            this.persistArchive();
          },
          onAddCoins: (d) => {
            this.archive.chronicle.vulgarCoins = Math.max(0, (this.archive.chronicle.vulgarCoins || 0) + d);
            this.persistArchive();
          },
          onMoment: () => {},
          onComplete: () => this.closeSubApp(),
        }
      );
    }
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
