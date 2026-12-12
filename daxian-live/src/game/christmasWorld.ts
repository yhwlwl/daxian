import {
  BroadcastChronicle,
  BroadcastStats,
  JourneyState,
  TanState,
} from '../types';
import {
  ChristmasParticleEngine,
  ParticleMorphMode,
  TreeMemoryOrnament,
} from '../engine/christmasParticles';
import { generateSouvenirPoster, SouvenirPosterStyle } from './souvenir';

const PERMANENT_WORLD_KEY = new URLSearchParams(location.search).get('debug')==='1'?'daxian_test_world':'daxian_2026_permanent_world_v1';

export interface PermanentWorldArchive {
  unlockedAt: number;
  chronicle: BroadcastChronicle;
  stats: BroadcastStats;
  tan: TanState;
  journey: JourneyState;
  tribunalVerdict?: string;
}

export function loadPermanentWorld(): PermanentWorldArchive | null {
  try {
    const raw = localStorage.getItem(PERMANENT_WORLD_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PermanentWorldArchive;
    if (!parsed || !parsed.chronicle || !parsed.stats) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function savePermanentWorld(archive: PermanentWorldArchive): void {
  try {
    localStorage.setItem(PERMANENT_WORLD_KEY, JSON.stringify(archive));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

type WorldTab = 'tree' | 'bloom' | 'gallery';

interface MiniFlower {
  x: number;
  y: number;
  size: number;
  progress: number;
  color: string;
  angle: number;
}

/**
 * Step 11: Permanent Interactive Christmas Mini-World.
 * Unlocked upon completing the 2026 Christmas Eve broadcast and persisted forever in localStorage:
 *  1) 3D Particle Christmas Tree / Talisman / Galaxy / Daxian Constellation with real memory ornaments
 *  2) Interactive Alps Snow Night <-> Alpine Spring Bloom meadow playground
 *  3) Personal Keepsake Gallery (real talisman, dual-style posters, journey souvenirs, earned titles)
 */
export class ChristmasWorldOverlay {
  private root: HTMLElement;
  private archive: PermanentWorldArchive;
  private tab: WorldTab = 'tree';
  private particleEngine: ChristmasParticleEngine | null = null;
  private rafId = 0;
  private destroyed = false;

  // Bloom playground state
  private nightImg: HTMLImageElement | null = null;
  private bloomImg: HTMLImageElement | null = null;
  private dawnTarget = 0.65;
  private dawnVal = 0.65;
  private flowers: MiniFlower[] = [];

  // Gallery poster cache
  private posterStyle: SouvenirPosterStyle = 'aesthetic';
  private posterCache: Partial<Record<SouvenirPosterStyle, string>> = {};

  public onClose?: () => void;
  public onSound?: (sfx: 'magic' | 'christmas' | 'glint') => void;

  constructor(container: HTMLElement, archive: PermanentWorldArchive, initialTab: WorldTab = 'tree') {
    this.archive = structuredClone(archive);
    this.tab = initialTab;

    this.root = document.createElement('div');
    this.root.className = 'world-overlay';
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    container.appendChild(this.root);

    const load = (src: string, cb: (im: HTMLImageElement) => void) => {
      const im = new Image();
      im.onload = () => cb(im);
      im.src = src;
    };
    load('./assets/journey_alps.jpg', (im) => {
      this.nightImg = im;
    });
    load('./assets/journey_alps_bloom.jpg', (im) => {
      this.bloomImg = im;
    });

    this.renderShell();
    this.mountTab();
  }

  public destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    this.particleEngine?.destroy();
    this.particleEngine = null;
    this.root.remove();
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  private renderShell(): void {
    this.root.innerHTML = `
      <div class="world-shell">
        <header class="world-top-bar">
          <div class="world-brand">
            <img src="./assets/daxian_avatar.jpg" alt="笑死了大仙" class="world-avatar" />
            <div>
              <div class="world-title">🎄 笑死了大仙的圣诞小世界</div>
              <div class="world-sub">2026·06·17  ✦  2026·12·24 · 永久珍藏</div>
            </div>
          </div>
          <button type="button" class="icon-close-btn" id="closeWorldBtn" aria-label="退出圣诞小世界">✕</button>
        </header>

        <div class="world-viewport" id="worldViewport"></div>

        <nav class="world-tab-bar" role="tablist">
          <button type="button" class="w-tab ${this.tab === 'tree' ? 'active' : ''}" data-wtab="tree">
            🎄 3D 圣诞树
          </button>
          <button type="button" class="w-tab ${this.tab === 'bloom' ? 'active' : ''}" data-wtab="bloom">
            🌸 雪夜与花开
          </button>
          <button type="button" class="w-tab ${this.tab === 'gallery' ? 'active' : ''}" data-wtab="gallery">
            🖼️ 专属收藏馆
          </button>
        </nav>
      </div>
    `;

    this.root.querySelector('#closeWorldBtn')?.addEventListener('click', () => {
      this.destroy();
      this.onClose?.();
    });

    this.root.querySelectorAll('[data-wtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = (btn as HTMLElement).dataset.wtab as WorldTab;
        if (next === this.tab) return;
        this.tab = next;
        this.root.querySelectorAll('.w-tab').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.onSound?.('glint');
        this.mountTab();
      });
    });
  }

  private cleanupViewport(): void {
    cancelAnimationFrame(this.rafId);
    this.rafId = 0;
    this.particleEngine?.destroy();
    this.particleEngine = null;
  }

  private mountTab(): void {
    this.cleanupViewport();
    const vp = this.root.querySelector('#worldViewport') as HTMLElement | null;
    if (!vp) return;

    if (this.tab === 'tree') {
      this.mountTreeTab(vp);
    } else if (this.tab === 'bloom') {
      this.mountBloomTab(vp);
    } else {
      void this.mountGalleryTab(vp);
    }
  }

  private mountTreeTab(vp: HTMLElement): void {
    vp.innerHTML = `
      <div class="world-tree-pane">
        <img src="./assets/journey_alps.jpg" alt="星空背景" class="alps-bg-img cosmic-dim" />
        <canvas class="alps-particle-canvas" id="worldParticleCanvas"></canvas>
        <div class="alps-ornament-popup hidden" id="worldOrnPopup"></div>

        <div class="world-floating-dock">
          <div class="alps-ornament-chips" id="worldOrnChips"></div>
          <div class="alps-morph-tabs compact">
            <button type="button" class="morph-tab" data-wmorph="talisman">📜 亲笔符</button>
            <button type="button" class="morph-tab active" data-wmorph="tree">🎄 圣诞树</button>
            <button type="button" class="morph-tab" data-wmorph="galaxy">🌌 星系</button>
            <button type="button" class="morph-tab" data-wmorph="daxian_constellation">🐰 星座</button>
            <button type="button" class="morph-tab" data-wmorph="gift">🎁 礼盒</button>
          </div>
        </div>
      </div>
    `;

    const canvas = vp.querySelector('#worldParticleCanvas') as HTMLCanvasElement;
    this.particleEngine = new ChristmasParticleEngine(canvas, this.archive.chronicle, 'tree');
    this.particleEngine.setAuroraBoost(0.75);
    this.particleEngine.start();

    const ornaments = this.particleEngine.getOrnaments();
    const chipsEl = vp.querySelector('#worldOrnChips') as HTMLElement;
    chipsEl.innerHTML = ornaments
      .map(
        (o) =>
          `<button type="button" class="orn-chip" data-worn="${this.escapeHtml(o.id)}">${o.emoji} ${this.escapeHtml(
            o.title
          )}</button>`
      )
      .join('');

    const showPopup = (orn: TreeMemoryOrnament) => {
      this.onSound?.('glint');
      const pop = vp.querySelector('#worldOrnPopup') as HTMLElement;
      pop.classList.remove('hidden');
      pop.innerHTML = `
        <div class="op-head">
          <span>${orn.emoji} ${this.escapeHtml(orn.title)}</span>
          <button type="button" class="op-close" aria-label="关闭">✕</button>
        </div>
        <div class="op-body">${this.escapeHtml(orn.detail)}</div>
      `;
      pop.querySelector('.op-close')?.addEventListener('click', () => pop.classList.add('hidden'));
    };

    this.particleEngine.onOrnamentClick = showPopup;
    chipsEl.querySelectorAll('[data-worn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.worn;
        const found = ornaments.find((o) => o.id === id);
        if (found) showPopup(found);
      });
    });

    vp.querySelectorAll('[data-wmorph]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const m = (btn as HTMLElement).dataset.wmorph as ParticleMorphMode;
        vp.querySelectorAll('.morph-tab').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.onSound?.(m === 'daxian_constellation' ? 'christmas' : 'magic');
        this.particleEngine?.setMode(m, 1.7);
      });
    });
  }

  private mountBloomTab(vp: HTMLElement): void {
    this.flowers = [];
    vp.innerHTML = `
      <div class="world-bloom-pane">
        <canvas class="alps-bloom-canvas" id="worldBloomCanvas"></canvas>
        <div class="world-bloom-bar">
          <div class="world-bloom-caption">轻点画面种下高山野花，滑动切换阿尔卑斯雪夜与春晨花开 🌸</div>
          <div class="bloom-slider-row">
            <span>🌙 雪夜</span>
            <input type="range" id="worldDawnSlider" min="0" max="100" value="${Math.round(
              this.dawnTarget * 100
            )}" aria-label="雪夜到花开" />
            <span>🌸 花开</span>
          </div>
        </div>
      </div>
    `;

    const canvas = vp.querySelector('#worldBloomCanvas') as HTMLCanvasElement;
    const ctx = canvas.getContext('2d')!;
    const slider = vp.querySelector('#worldDawnSlider') as HTMLInputElement;

    const resize = () => {
      const r = vp.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(r.width * dpr));
      canvas.height = Math.max(1, Math.round(r.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    slider.addEventListener('input', () => {
      this.dawnTarget = Number(slider.value) / 100;
    });

    canvas.addEventListener('pointerdown', (e) => {
      const b = canvas.getBoundingClientRect();
      const x = e.clientX - b.left;
      const y = e.clientY - b.top;
      const cols = ['#fffdf5', '#ffd859', '#d8b4fe', '#ffb5c2'];
      this.flowers.push({
        x,
        y,
        size: 11 + Math.random() * 13,
        progress: 0,
        color: cols[Math.floor(Math.random() * cols.length)],
        angle: Math.random() * Math.PI * 2,
      });
      if (this.flowers.length > 80) this.flowers.shift();
      this.onSound?.('glint');
    });

    const drawCover = (im: HTMLImageElement, w: number, h: number) => {
      const scale = Math.max(w / im.width, h / im.height);
      const dw = im.width * scale;
      const dh = im.height * scale;
      ctx.drawImage(im, (w - dw) * 0.5, (h - dh) * 0.5, dw, dh);
    };

    let lastT = performance.now();
    const tick = (now: number) => {
      if (this.destroyed || this.tab !== 'bloom') return;
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;
      this.dawnVal += (this.dawnTarget - this.dawnVal) * Math.min(1, dt * 4);

      const r = vp.getBoundingClientRect();
      const w = r.width;
      const h = r.height;
      ctx.clearRect(0, 0, w, h);

      if (this.nightImg) drawCover(this.nightImg, w, h);
      if (this.bloomImg && this.dawnVal > 0.01) {
        ctx.save();
        ctx.globalAlpha = this.dawnVal;
        drawCover(this.bloomImg, w, h);
        ctx.restore();
      }

      for (const f of this.flowers) {
        f.progress = Math.min(1, f.progress + dt * 2.5);
        const s = f.size * (1 - Math.pow(1 - f.progress, 3));
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.angle);
        ctx.fillStyle = f.color;
        for (let p = 0; p < 6; p++) {
          ctx.save();
          ctx.rotate((p / 6) * Math.PI * 2);
          ctx.beginPath();
          ctx.ellipse(s * 0.52, 0, s * 0.5, s * 0.25, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(0, 0, s * 0.24, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private async mountGalleryTab(vp: HTMLElement): Promise<void> {
    const c = this.archive.chronicle;
    const latestTalisman =
      c.drawnTalismans.length > 0
        ? c.drawnTalismans[c.drawnTalismans.length - 1]
        : null;

    const souvenirsHtml =
      c.journeySouvenirs.length > 0
        ? c.journeySouvenirs
            .map(
              (s) =>
                `<div class="wg-souv-pill"><b>${this.escapeHtml(s.item)}</b><span>${this.escapeHtml(
                  s.note
                )}</span></div>`
            )
            .join('')
        : '<div class="wg-souv-pill"><b>雪山星辰邮戳</b><span>2026 圣诞环游四站全通留念</span></div>';

    const titlesHtml = (this.archive.stats.titles.length
      ? this.archive.stats.titles
      : ['笑死了大仙本尊', '2026圣诞封神大仙']
    )
      .map((t) => `<span class="title-pill">✦ ${this.escapeHtml(t)}</span>`)
      .join('');

    vp.innerHTML = `
      <div class="world-gallery-pane">
        <div class="wg-section">
          <div class="wg-head">
            <span>🖼️ 双风格专属圣诞海报</span>
            <div class="wg-style-switch">
              <button type="button" class="wg-sbtn ${
                this.posterStyle === 'aesthetic' ? 'active' : ''
              }" data-pstyle="aesthetic">✨ 精致唯美版</button>
              <button type="button" class="wg-sbtn ${
                this.posterStyle === 'comedy' ? 'active' : ''
              }" data-pstyle="comedy">🤣 抽象搞笑版</button>
            </div>
          </div>
          <div class="wg-poster-wrap">
            <img id="worldPosterImg" class="wg-poster-img" alt="2026圣诞纪念海报" />
            <a id="worldPosterDl" class="btn-gold wg-dl-btn" download="daxian-2026-christmas-poster.png">💾 保存当前海报</a>
          </div>
        </div>

        ${
          latestTalisman
            ? `
          <div class="wg-section">
            <div class="wg-head"><span>📜 你的亲笔镇场灵符 · ${this.escapeHtml(
              latestTalisman.label
            )}</span></div>
            <div class="wg-talisman-row">
              <img src="${latestTalisman.dataUrl}" alt="亲笔灵符" class="wg-talisman-thumb" />
              <div class="wg-talisman-meta">
                <div>这张符今晚帮你镇住了直播间，还在雪山夜空化作了整棵圣诞树。</div>
                <a class="btn-ghost wg-dl-sm" href="${latestTalisman.dataUrl}" download="daxian-2026-talisman.png">💾 单独保存灵符</a>
              </div>
            </div>
          </div>
        `
            : ''
        }

        <div class="wg-section">
          <div class="wg-head"><span>📮 圣诞旅途纪念品</span></div>
          <div class="wg-souv-list">${souvenirsHtml}</div>
        </div>

        <div class="wg-section">
          <div class="wg-head"><span>🏅 已解锁江湖名号</span></div>
          <div class="title-badges">${titlesHtml}</div>
        </div>

        <div class="wg-blessing-card">
          <div class="wgb-date">2026·06·17  ✦  2026·12·24</div>
          <div class="wgb-line">笑死了大仙，2026 圣诞快乐。</div>
          <div class="wgb-sub">这片雪山、这棵树和这些乱七八糟的好笑回忆，会一直留在这里等你回来逛。</div>
        </div>
      </div>
    `;

    const loadPoster = async (style: SouvenirPosterStyle) => {
      if (!this.posterCache[style]) {
        this.posterCache[style] = await generateSouvenirPoster(
          this.archive.stats,
          this.archive.tan,
          this.archive.journey,
          this.archive.chronicle,
          style
        );
      }
      const img = vp.querySelector('#worldPosterImg') as HTMLImageElement | null;
      const dl = vp.querySelector('#worldPosterDl') as HTMLAnchorElement | null;
      if (img && this.posterCache[style]) img.src = this.posterCache[style]!;
      if (dl && this.posterCache[style]) {
        dl.href = this.posterCache[style]!;
        dl.download =
          style === 'aesthetic'
            ? '笑死了大仙-2026圣诞纪念海报-精致唯美版.png'
            : '笑死了大仙-2026圣诞纪念海报-抽象搞笑版.png';
      }
    };

    vp.querySelectorAll('[data-pstyle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = (btn as HTMLElement).dataset.pstyle as SouvenirPosterStyle;
        this.posterStyle = s;
        vp.querySelectorAll('.wg-sbtn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.onSound?.('glint');
        void loadPoster(s);
      });
    });

    await loadPoster(this.posterStyle);
  }
}
