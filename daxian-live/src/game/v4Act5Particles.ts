import { ASSETS } from './assets';
import {
  MiraclePaletteId,
  MiracleParticles3DEngine,
  MiracleStageId,
  OrnamentSpec,
} from '../engine/miracleParticles3D';
import { BroadcastChronicle, BroadcastStats } from '../types';

export interface V4Act5Callbacks {
  onSound?: (sfx: 'magic' | 'christmas' | 'glint' | 'stamp' | 'rocket') => void;
  onTreePhotoSaved?: (dataUrl: string) => void;
  onMoment?: (moment: string) => void;
  onComplete: () => void;
}

export interface V4Act5Options {
  /** When true, mounts Act 7 Particle Lab with full form/palette/bloom controls */
  labMode?: boolean;
  onExitLab?: () => void;
}

const ALL_ORNAMENTS: OrnamentSpec[] = [
  { id: 'red_piggy', label: '小红猪', url: ASSETS.world.ornaments.red_piggy },
  { id: 'snowglobe', label: '水晶球', url: ASSETS.world.ornaments.snowglobe },
  { id: 'talisman', label: '亲笔符', url: ASSETS.world.ornaments.talisman },
  { id: 'cake', label: '草莓蛋糕', url: ASSETS.world.ornaments.cake },
  { id: 'postcard', label: 'LA明信片', url: ASSETS.world.ornaments.postcard },
  { id: 'rocket', label: '返场火箭', url: ASSETS.world.ornaments.rocket },
  { id: 'lemon_piggy', label: '柠檬猪', url: ASSETS.world.ornaments.lemon_piggy },
  { id: 'orange', label: '宿舍橘子', url: ASSETS.world.ornaments.orange },
  { id: 'cabin', label: '雪山木屋', url: ASSETS.world.ornaments.cabin },
];

/**
 * V4.0 Act 5: 圣诞奇迹 · 粒子视觉盛宴 (Three.js WebGL2 + Custom GLSL + UnrealBloom)
 *
 * Continuous 4-stage cinematic evolution (zero disjointed panel cuts, zero forced timers):
 * 1. 粒子银河: 亲笔符在星空中分解为三维螺旋银河，手指滑动实时牵引星尘漩涡
 * 2. 大仙星座: 点亮并连接 20 颗主星，绘出戴眼镜的大仙兔星座轮廓
 * 3. 粒子圣诞树: 星座升腾聚合成 6 层体积光 3D 圣诞树，360° 自由旋转、拨动粒子、悬挂本局纪念挂件
 * 4. 圣诞礼物: 圣诞树旋聚成发光 3D 缎带礼盒，亲手拆开释放漫天星光超新星
 *
 * Also powers Act 7's 粒子实验室 (`labMode: true`) with live form/palette/bloom sliders.
 */
export class V4Act5ParticlesOverlay {
  private root: HTMLElement;
  private canvasHost!: HTMLElement;
  private hudSlot!: HTMLElement;
  private engine: MiracleParticles3DEngine | null = null;

  private stats: BroadcastStats;
  private chronicle: BroadcastChronicle;
  private cb: V4Act5Callbacks;
  private opts: V4Act5Options;

  private stage: 'galaxy' | 'constellation' | 'tree' | 'gift' | 'supernova' = 'galaxy';
  private palette: MiraclePaletteId = 'classic';
  private bloomLevel = 0.58;
  private constellationLit = 0;
  private constellationTotal = 20;
  private hungIds = new Set<string>();
  private photoSaved = false;
  private talismanDissolved = false;
  private dissolveTimer = 0;
  private supernovaTimer = 0;
  private supernovaReadyForAct6 = false;

  constructor(
    container: HTMLElement,
    stats: BroadcastStats,
    chronicle: BroadcastChronicle,
    cb: V4Act5Callbacks,
    opts: V4Act5Options = {}
  ) {
    this.stats = stats;
    this.chronicle = chronicle;
    this.cb = cb;
    this.opts = opts;

    this.root = document.createElement('div');
    this.root.className = 'v4-overlay v4-act5-overlay';
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    container.appendChild(this.root);

    this.root.innerHTML = `
      <div class="v4-act5-stage" id="act5CanvasHost"></div>
      <div class="v4-act5-hud" id="act5HudSlot"></div>
    `;
    this.canvasHost = this.root.querySelector('#act5CanvasHost')!;
    this.hudSlot = this.root.querySelector('#act5HudSlot')!;

    const talUrl =
      this.chronicle.drawnTalismans[this.chronicle.drawnTalismans.length - 1]?.dataUrl ||
      this.stats.latestTalismanUrl ||
      null;

    const initial3DStage: MiracleStageId = this.opts.labMode ? 'tree' : 'talisman';
    if (this.opts.labMode) {
      this.stage = 'tree';
      this.talismanDissolved = true;
    }

    this.engine = new MiracleParticles3DEngine(this.canvasHost, {
      talismanUrl: talUrl,
      initialStage: initial3DStage,
      palette: this.palette,
      onConstellationProgress: (lit, total, done) => {
        this.constellationLit = lit;
        this.constellationTotal = total;
        if (done) {
          this.cb.onSound?.('christmas');
          this.cb.onMoment?.('在雪山星空连亮戴眼镜的大仙兔星座');
        } else {
          this.cb.onSound?.('glint');
        }
        this.renderHud();
      },
    });

    if (this.opts.labMode) {
      // Pre-hang 5 iconic keepsakes in Particle Lab so it looks glorious immediately
      ALL_ORNAMENTS.slice(0, 5).forEach((o, i) => {
        this.hungIds.add(o.id);
        this.engine?.hangOrnament(o, i);
      });
    } else {
      // Smooth dramatic opening: hold player's glowing 3D talisman for 1.05s then dissolve into Galaxy!
      this.cb.onSound?.('magic');
      this.dissolveTimer = window.setTimeout(() => {
        this.talismanDissolved = true;
        this.engine?.transitionTo('galaxy', 0.72);
        this.cb.onSound?.('glint');
        this.renderHud();
      }, 1050);
    }

    this.renderHud();
  }

  private renderHud(): void {
    if (this.opts.labMode) {
      this.renderLabHud();
      return;
    }

    const stageIdx =
      this.stage === 'galaxy'
        ? 1
        : this.stage === 'constellation'
        ? 2
        : this.stage === 'tree'
        ? 3
        : 4;

    const stageTitle =
      this.stage === 'galaxy'
        ? this.talismanDissolved
          ? '1 / 4 · 粒子银河'
          : '1 / 4 · 亲笔符分解中'
        : this.stage === 'constellation'
        ? '2 / 4 · 大仙星座'
        : this.stage === 'tree'
        ? '3 / 4 · 粒子圣诞树'
        : this.stage === 'gift'
        ? '4 / 4 · 圣诞礼物'
        : '4 / 4 · 漫天星光';

    let bottomBody = '';
    if (this.stage === 'galaxy') {
      bottomBody = `
        <div class="a5-whisper">
          ${
            this.talismanDissolved
              ? '亲笔符已化作星尘银河。用手指划过屏幕，牵引星流漩涡。'
              : '你的亲笔符正在星空中亮起，即将分解成漫天星尘…'
          }
        </div>
        <button type="button" class="btn-gold a5-cta" id="a5NextConstellationBtn">
          ✨ 汇聚星光 · 连亮大仙星座
        </button>
      `;
    } else if (this.stage === 'constellation') {
      const done = this.constellationLit >= this.constellationTotal;
      bottomBody = `
        <div class="a5-whisper">
          ${
            done
              ? '戴眼镜的大仙兔星座亮满整片夜空了！'
              : `划过或点亮夜空中的星点（已点亮 ${this.constellationLit}/${this.constellationTotal}），连出大仙轮廓。`
          }
        </div>
        <div class="a5-btn-row">
          ${
            !done
              ? `<button type="button" class="btn-ghost a5-sub-btn" id="a5AutoConnectBtn">✨ 一键连亮星点</button>`
              : ''
          }
          <button type="button" class="btn-gold a5-cta" id="a5NextTreeBtn" ${done ? '' : 'disabled'}>
            ${done ? '🎄 星河聚合 · 升起粒子圣诞树' : `✨ 再点亮 ${this.constellationTotal - this.constellationLit} 颗星`}
          </button>
        </div>
      `;
    } else if (this.stage === 'tree') {
      const ornButtons = ALL_ORNAMENTS.map((o) => {
        const hung = this.hungIds.has(o.id);
        return `
          <button type="button" class="a5-orn-chip${hung ? ' hung' : ''}" data-orn-id="${o.id}" ${
            hung ? 'disabled' : ''
          }>
            <img src="${o.url}" alt="${o.label}" />
            <span>${o.label}${hung ? '✓' : ''}</span>
          </button>
        `;
      }).join('');

      bottomBody = `
        <div class="a5-whisper">
          左右拖动 360° 旋转圣诞树，滑动可拨动粒子；点下方把今晚攒下的纪念物亲手挂上树（不限时欣赏）：
        </div>
        <div class="a5-orn-strip">${ornButtons}</div>
        <div class="a5-btn-row">
          <button type="button" class="btn-ghost a5-sub-btn" id="a5HangAllBtn">✨ 挂满纪念(${this.hungIds.size}/${ALL_ORNAMENTS.length})</button>
          <button type="button" class="btn-ghost a5-sub-btn" id="a5SnapTreeBtn">${this.photoSaved ? '📸 已留影' : '📸 拍下圣诞树'}</button>
        </div>
        <button type="button" class="btn-gold a5-cta" id="a5NextGiftBtn">
          🎁 欣赏够了 · 收拢成发光圣诞礼盒
        </button>
      `;
    } else if (this.stage === 'gift') {
      bottomBody = `
        <div class="a5-whisper">
          满树星光与所有纪念物收拢成了这只发光礼盒。亲手拆开它吧。
        </div>
        <button type="button" class="btn-gold a5-cta a5-pulse-cta" id="a5OpenGiftBtn">
          🎁 亲手拆开圣诞礼物
        </button>
      `;
    } else {
      bottomBody = `
        <div class="a5-whisper">
          漫天星光从礼盒里倾泻出来，整片阿尔卑斯雪夜安静了下来…
        </div>
        <button type="button" class="btn-gold a5-cta" id="a5EnterAct6Btn" ${this.supernovaReadyForAct6 ? '' : 'disabled'}>
          ${this.supernovaReadyForAct6 ? '🌙 走进静谧的雪夜与花海' : '✨ 星光正在绽放…'}
        </button>
      `;
    }

    this.hudSlot.innerHTML = `
      <header class="a5-top-bar">
        <div class="a5-stage-pill">
          <span class="a5-dot"></span>
          <span>第五幕 · ${stageTitle}</span>
        </div>
        <div class="a5-step-dots">
          ${[1, 2, 3, 4].map((n) => `<i class="${n <= stageIdx ? 'on' : ''}"></i>`).join('')}
        </div>
      </header>

      <div class="a5-bottom-panel">
        ${bottomBody}
      </div>
    `;

    this.bindStoryHudEvents();
  }

  private bindStoryHudEvents(): void {
    this.hudSlot.querySelector('#a5NextConstellationBtn')?.addEventListener('click', () => {
      clearTimeout(this.dissolveTimer);
      this.talismanDissolved = true;
      this.stage = 'constellation';
      this.cb.onSound?.('magic');
      this.engine?.transitionTo('constellation', 0.56);
      this.renderHud();
    });

    this.hudSlot.querySelector('#a5AutoConnectBtn')?.addEventListener('click', () => {
      this.engine?.completeConstellationAll();
    });

    this.hudSlot.querySelector('#a5NextTreeBtn')?.addEventListener('click', () => {
      this.stage = 'tree';
      this.cb.onSound?.('christmas');
      this.engine?.transitionTo('tree', 0.48);
      this.engine?.triggerBurstSpin();
      // Auto-hang 3 core story keepsakes right away so tree sparkles with memories immediately!
      ['red_piggy', 'snowglobe', 'talisman'].forEach((id, idx) => {
        const spec = ALL_ORNAMENTS.find((o) => o.id === id);
        if (spec && !this.hungIds.has(id)) {
          this.hungIds.add(id);
          this.engine?.hangOrnament(spec, idx);
        }
      });
      this.cb.onMoment?.('阿尔卑斯雪夜升起 3D 粒子圣诞树并亲手悬挂本局纪念挂件');
      this.renderHud();
    });

    this.hudSlot.querySelectorAll('[data-orn-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.ornId || '';
        const spec = ALL_ORNAMENTS.find((o) => o.id === id);
        if (!spec || this.hungIds.has(id)) return;
        this.hungIds.add(id);
        this.cb.onSound?.('glint');
        this.engine?.hangOrnament(spec, this.hungIds.size - 1);
        this.renderHud();
      });
    });

    this.hudSlot.querySelector('#a5HangAllBtn')?.addEventListener('click', () => {
      this.cb.onSound?.('christmas');
      ALL_ORNAMENTS.forEach((spec) => {
        if (!this.hungIds.has(spec.id)) {
          this.hungIds.add(spec.id);
          this.engine?.hangOrnament(spec, this.hungIds.size - 1);
        }
      });
      this.engine?.triggerBurstSpin();
      this.renderHud();
    });

    this.hudSlot.querySelector('#a5SnapTreeBtn')?.addEventListener('click', () => {
      const dataUrl = this.engine?.captureSnapshotDataUrl() || '';
      if (dataUrl) {
        this.photoSaved = true;
        this.cb.onSound?.('stamp');
        this.cb.onTreePhotoSaved?.(dataUrl);
        this.cb.onMoment?.('拍下专属 3D 粒子圣诞树纪念照');
        this.renderHud();
      }
    });

    this.hudSlot.querySelector('#a5NextGiftBtn')?.addEventListener('click', () => {
      // Save a snapshot automatically if user forgot, so Act 7 Archive always has their tree!
      if (!this.photoSaved) {
        const snap = this.engine?.captureSnapshotDataUrl() || '';
        if (snap) this.cb.onTreePhotoSaved?.(snap);
      }
      this.stage = 'gift';
      this.cb.onSound?.('magic');
      this.engine?.transitionTo('gift', 0.56);
      this.renderHud();
    });

    this.hudSlot.querySelector('#a5OpenGiftBtn')?.addEventListener('click', () => {
      this.stage = 'supernova';
      this.supernovaReadyForAct6 = false;
      this.cb.onSound?.('rocket');
      this.cb.onSound?.('christmas');
      this.engine?.transitionTo('supernova', 0.48);
      this.cb.onMoment?.('亲手拆开粒子圣诞礼盒，释放漫天星光');
      this.renderHud();
      this.supernovaTimer = window.setTimeout(() => {
        this.supernovaReadyForAct6 = true;
        this.renderHud();
      }, 1700);
    });

    this.hudSlot.querySelector('#a5EnterAct6Btn')?.addEventListener('click', () => {
      this.cb.onSound?.('glint');
      this.cb.onComplete();
    });
  }

  // ==================== ACT 7 FREE PARTICLE LAB MODE ====================

  private renderLabHud(): void {
    const forms: Array<{ id: MiracleStageId; label: string }> = [
      { id: 'galaxy', label: '🌌 粒子银河' },
      { id: 'constellation', label: '✨ 大仙星座' },
      { id: 'tree', label: '🎄 圣诞树' },
      { id: 'gift', label: '🎁 发光礼盒' },
      { id: 'supernova', label: '🌠 星光爆发' },
    ];
    const palettes: Array<{ id: MiraclePaletteId; label: string }> = [
      { id: 'classic', label: '金绿经典' },
      { id: 'aurora', label: '极光冰蓝' },
      { id: 'champagne', label: '暖金香槟' },
      { id: 'rose', label: '浪漫粉金' },
    ];

    this.hudSlot.innerHTML = `
      <header class="a5-top-bar">
        <div class="a5-stage-pill">
          <span class="a5-dot"></span>
          <span>✨ 永久世界 · 3D 粒子实验室</span>
        </div>
        <button type="button" class="btn-ghost a5-lab-exit" id="a5LabExitBtn">返回世界</button>
      </header>

      <div class="a5-bottom-panel a5-lab-panel">
        <div class="a5-lab-row">
          ${forms
            .map(
              (f) => `<button type="button" class="a5-lab-chip${this.stage === f.id ? ' active' : ''}" data-lab-form="${f.id}">${f.label}</button>`
            )
            .join('')}
        </div>
        <div class="a5-lab-row">
          ${palettes
            .map(
              (p) => `<button type="button" class="a5-lab-chip${this.palette === p.id ? ' active' : ''}" data-lab-pal="${p.id}">${p.label}</button>`
            )
            .join('')}
        </div>
        <div class="a5-lab-sliders">
          <label><span class="a5-slider-label">辉光</span><input type="range" id="a5BloomRange" min="0.15" max="1.05" step="0.05" value="${this.bloomLevel}" /></label>
          <button type="button" class="btn-ghost a5-sub-btn" id="a5LabHangAll">✨ 挂满 9 件</button>
          <button type="button" class="btn-gold a5-sub-btn" id="a5LabSnap">📸 留影</button>
        </div>
      </div>
    `;

    this.hudSlot.querySelector('#a5LabExitBtn')?.addEventListener('click', () => {
      this.opts.onExitLab?.();
    });

    this.hudSlot.querySelectorAll('[data-lab-form]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const f = (btn as HTMLElement).dataset.labForm as MiracleStageId;
        this.stage = (f === 'talisman' ? 'galaxy' : f) as typeof this.stage;
        this.cb.onSound?.('magic');
        this.engine?.transitionTo(f, 0.68);
        if (f === 'constellation') this.engine?.completeConstellationAll();
        this.renderLabHud();
      });
    });

    this.hudSlot.querySelectorAll('[data-lab-pal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = (btn as HTMLElement).dataset.labPal as MiraclePaletteId;
        this.palette = p;
        this.cb.onSound?.('glint');
        this.engine?.setPalette(p);
        this.renderLabHud();
      });
    });

    this.hudSlot.querySelector('#a5BloomRange')?.addEventListener('input', (e) => {
      this.bloomLevel = Number((e.target as HTMLInputElement).value);
      this.engine?.setBloomStrength(this.bloomLevel);
    });

    this.hudSlot.querySelector('#a5LabHangAll')?.addEventListener('click', () => {
      this.stage = 'tree';
      this.engine?.transitionTo('tree', 0.72);
      ALL_ORNAMENTS.forEach((spec) => {
        if (!this.hungIds.has(spec.id)) {
          this.hungIds.add(spec.id);
          this.engine?.hangOrnament(spec, this.hungIds.size - 1);
        }
      });
      this.engine?.triggerBurstSpin();
      this.cb.onSound?.('christmas');
      this.renderLabHud();
    });

    this.hudSlot.querySelector('#a5LabSnap')?.addEventListener('click', () => {
      const snap = this.engine?.captureSnapshotDataUrl() || '';
      if (snap) {
        this.cb.onSound?.('stamp');
        this.cb.onTreePhotoSaved?.(snap);
        const btn = this.hudSlot.querySelector('#a5LabSnap');
        if (btn) btn.textContent = '📸 已存档案';
      }
    });
  }

  public destroy(): void {
    clearTimeout(this.dissolveTimer);
    clearTimeout(this.supernovaTimer);
    this.engine?.destroy();
    this.engine = null;
    this.root.remove();
  }
}
