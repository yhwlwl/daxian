import { ASSETS } from './assets';
import {
  MiraclePaletteId,
  MiracleParticles3DEngine,
  MiracleStageId,
  OrnamentSpec,
} from '../engine/miracleParticles3D';
import { BroadcastChronicle, BroadcastStats } from '../types';

export interface V4Act5Callbacks {
  score?: (cue: string) => void;
  isMuted?: () => boolean;
  onToggleMute?: () => boolean;
  onSound?: (sfx: 'magic' | 'christmas' | 'glint' | 'stamp' | 'rocket') => void;
  onTreePhotoSaved?: (dataUrl: string) => void;
  onMoment?: (moment: string) => void;
  onComplete: () => void;
}

export interface V4Act5Options {
  /** When true, mounts Act 7 Particle Lab with full form/palette/bloom controls */
  labMode?: boolean;
  /** When true, seamlessly continues from V5.6A balcony stardust dissolve directly into Galaxy */
  fromBalconyStardust?: boolean;
  stars?:MiracleParticles3DEngine;
  /** QA-only entry point for inspecting a later particle form directly. */
  initialStage?: 'galaxy' | 'constellation' | 'tree' | 'gift';
  onExitLab?: () => void;
}

const ALL_ORNAMENTS: OrnamentSpec[] = [
  { id: 'red_piggy', label: '小红猪', url: ASSETS.world.ornaments.red_piggy },
  { id: 'snowglobe', label: '水晶球', url: ASSETS.world.ornaments.snowglobe },
  { id: 'talisman', label: '亲笔符', url: ASSETS.world.ornaments.talisman },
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
 * 2. 大仙星座: 按景深聚合大仙兔星尘肖像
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
  private hungIds = new Set<string>();
  private photoSaved = false;
  private talismanDissolved = false;
  private dissolveTimer = 0;
  private supernovaTimer = 0;
  private buttonTimer = 0;
  private waitForStars = 0;
  private flyFrame = 0;

  constructor(
    container: HTMLElement,
    stats: BroadcastStats,
    chronicle: BroadcastChronicle,
    cb: V4Act5Callbacks,
    opts: V4Act5Options = {},
  ) {
    this.stats = stats;
    this.chronicle = chronicle;
    this.cb = cb;
    this.opts = opts;
    cb.score?.('stars');

    this.root = document.createElement('div');
    this.root.className = `v4-overlay v4-act5-overlay${opts.fromBalconyStardust || opts.initialStage==='galaxy' ? ' is-stardust-handoff' : ''}`;
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    container.appendChild(this.root);

    this.root.innerHTML = `
      <div class="v4-act5-stage" id="act5CanvasHost"></div>
      <div class="v4-act5-hud" id="act5HudSlot"></div>
    `;
    this.canvasHost = this.root.querySelector('#act5CanvasHost')!;
    this.hudSlot = this.root.querySelector('#act5HudSlot')!;
    if(new URLSearchParams(location.search).get('v56aSilent')==='1')this.hudSlot.style.visibility='hidden';

    const talUrl =
      this.chronicle.drawnTalismans[this.chronicle.drawnTalismans.length - 1]?.dataUrl ||
      this.stats.latestTalismanUrl ||
      null;

    const initial3DStage: MiracleStageId = this.opts.labMode
      ? 'tree'
      : this.opts.fromBalconyStardust
        ? 'galaxy'
        : this.opts.initialStage || 'talisman';
    if (this.opts.labMode || this.opts.fromBalconyStardust || this.opts.initialStage) {
      this.stage = this.opts.labMode ? 'tree' : this.opts.initialStage || 'galaxy';
      this.talismanDissolved = true;
    }

    opts.stars?.moveTo(this.canvasHost);
    this.engine = opts.stars ?? new MiracleParticles3DEngine(this.canvasHost, {
      talismanUrl: talUrl,
      initialStage: initial3DStage === 'constellation' ? 'galaxy' : initial3DStage,
      palette: this.palette,
    });

    if (this.opts.labMode) {
      ALL_ORNAMENTS.slice(0, 5).forEach((o, i) => {
        this.hungIds.add(o.id);
        this.engine?.hangOrnament(o, i);
      });
    } else if (this.opts.initialStage === 'constellation') {
      this.enterConstellation();
      return;
    } else if (this.opts.fromBalconyStardust) {
      // Seamless continuation from V5.6A balcony stardust river directly into existing Milky Way Galaxy!
      this.cb.onSound?.('glint');
    } else if (!this.opts.initialStage) {
      // Hold player's glowing 3D talisman over moonlit Alps briefly, then dissolve into Milky Way!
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
      this.stage === 'galaxy' ? 1 : this.stage === 'constellation' ? 2 : this.stage === 'tree' ? 3 : 4;

    const stageTitle =
      this.stage === 'galaxy'
        ? this.talismanDissolved
          ? '1 / 4 · 借来星河'
          : '1 / 4 · 亲笔符起势'
        : this.stage === 'constellation'
          ? '2 / 4 · 大仙星座'
          : this.stage === 'tree'
            ? '3 / 4 · 雪山粒子树'
            : this.stage === 'gift'
              ? '4 / 4 · 发光礼盒'
              : '4 / 4 · 圣诞来信';

    let bottomBody = '';
    if (this.stage === 'galaxy') {
      bottomBody = `
        <div class="a5-whisper">
          ${
            this.talismanDissolved
              ? (this.chronicle.drawnTalismans.length || this.stats.latestTalismanUrl
                ? '谭企鹅：大仙，你画的那一笔……怎么跑到天上去了？'
                : '谭企鹅：大仙，刚才那张符……变成银河了？') + '<br>轻轻划过星河，看看星星往哪儿走。'
              : '阳台门推开的一刻，那张亲笔符在雪山月色下散成了满天星尘…'
          }
        </div>
        <button type="button" class="btn-gold a5-cta" id="a5NextConstellationBtn">
          把星星聚到一起
        </button>
      `;
    } else if (this.stage === 'constellation') {
      bottomBody = `
        <div class="a5-whisper">谭企鹅：你这耳朵都快伸到隔壁山头去了。<br>轻拖转动，松手让星光归位。</div>
        <button type="button" class="btn-gold a5-cta" id="a5NextTreeBtn">升起雪山圣诞树</button>`;
    } else if (this.stage === 'tree') {
      bottomBody = `
        <div class="a5-whisper">
          大仙：你看，树顶那颗星，刚才还挂在我耳朵上呢。<br>左右拖动，绕着树看看。
        </div>
        <div class="a5-btn-row">
          <button type="button" class="btn-ghost a5-sub-btn" id="a5SnapTreeBtn">${this.photoSaved ? '📸 已存留影' : '📸 拍张留影'}</button>
          <button type="button" class="btn-gold a5-cta" id="a5NextGiftBtn">
            把星光装进礼盒
          </button>
        </div>
      `;
    } else if (this.stage === 'gift') {
      bottomBody = `
        <div class="a5-whisper">
          谭企鹅：这回别算了。拆开看看，给你的。
        </div>
        <button type="button" class="btn-gold a5-cta a5-pulse-cta" id="a5OpenGiftBtn">
          🎁 亲手拆开圣诞礼物
        </button>
      `;
    } else {
      bottomBody = '';
    }

    const replayExitBtn = this.opts.onExitLab
      ? `<button type="button" class="btn-ghost a5-lab-exit" id="a5ReplayExitBtn">返回留念</button>`
      : `
        <div class="a5-step-dots">
          ${[1, 2, 3, 4].map((n) => `<i class="${n <= stageIdx ? 'on' : ''}"></i>`).join('')}
        </div>
      `;

    this.hudSlot.innerHTML = `
      <header class="a5-top-bar">
        <div class="a5-stage-pill">
          <span class="a5-dot"></span>
          <span>第五幕 · ${stageTitle}</span>
        </div>
        <button class="btn-ghost a5-sub-btn" id="starMute">${this.cb.isMuted?.() ? '开启声音' : '静音'}</button>
        ${replayExitBtn}
      </header>

      <div class="a5-bottom-panel">
        ${bottomBody}
      </div>
    `;

    const mute = this.hudSlot.querySelector('#starMute')!;
    mute.addEventListener('click', () => {
      mute.textContent = this.cb.onToggleMute?.() ? '开启声音' : '静音';
    });
    const next = this.hudSlot.querySelector<HTMLButtonElement>('.a5-cta');
    if (next && (this.stage === 'gift' || (this.stage === 'tree' && !this.photoSaved))) {
      next.disabled = true;
      clearTimeout(this.buttonTimer);
      this.buttonTimer = window.setTimeout(
        () => {
          next.disabled = false;
        },
        this.stage === 'gift' ? 1700 : 1900,
      );
    }
    this.bindStoryHudEvents();
  }

  private enterConstellation(): void {
    clearTimeout(this.dissolveTimer);
    this.talismanDissolved = true;
    this.stage = 'constellation';
    const watchers = document.createElement('div');
    watchers.className = 'watchers';
    watchers.innerHTML =
      '<img alt="" src="./assets/v54/rabbit_act/04.webp"><img alt="" src="./assets/v54/penguin_point/04.webp"><img alt="" src="./assets/v54/pig_sniff/05.webp">';
    this.canvasHost.appendChild(watchers);
    this.waitForStars = window.setTimeout(() => {
      if (this.stage !== 'constellation' || this.engine?.portraitReady) return;
      this.root.classList.remove('star-flight');
      const text = this.hudSlot.querySelector('.a5-whisper')!;
      text.innerHTML = '<button type="button" class="btn-ghost">重新加载星光</button>';
      text.querySelector('button')!.onclick = async () => {
        await this.engine?.retryPortrait();
        if (this.engine?.portraitReady) {
          text.textContent = '轻拖转动，松手让星光归位。';
          this.root.classList.add('star-flight');
        }
      };
    }, 3000);
    this.cb.onSound?.('magic');
    this.engine?.transitionTo('constellation', 0.56);
    this.cb.score?.('reveal');
    this.cb.onMoment?.('在雪山夜空认出了戴着粗框眼镜的大仙兔');
    this.renderHud();
    this.root.classList.add('star-flight');
    let last = 0;
    const update = () => {
      if (!this.engine || this.stage !== 'constellation') return;
      const age = this.engine.revealClock;
      if (age >= 2.18 && last < 2.18 && age < 3) this.cb.onSound?.('glint');
      if (age >= 5.6 && last < 5.6 && age < 6.5) this.cb.onSound?.('christmas');
      last = age;
      if (this.engine.portraitReady && this.engine.starRevealed) {
        this.root.classList.remove('star-flight');
        return;
      }
      this.flyFrame = requestAnimationFrame(update);
    };
    update();
  }

  private bindStoryHudEvents(): void {
    this.hudSlot.querySelector('#a5ReplayExitBtn')?.addEventListener('click', () => {
      this.opts.onExitLab?.();
    });

    this.hudSlot
      .querySelector('#a5NextConstellationBtn')
      ?.addEventListener('click', () => this.enterConstellation());

    this.hudSlot.querySelector('#a5NextTreeBtn')?.addEventListener('click', () => {
      this.root.classList.remove('star-flight');
      this.cb.score?.('carol');
      this.stage = 'tree';
      this.cb.onSound?.('christmas');
      this.engine?.transitionTo('tree', 0.48);
      this.engine?.triggerBurstSpin();
      // Gently embed 3 real story keepsakes right among the pine boughs
      ['red_piggy', 'talisman', 'cabin'].forEach((id, idx) => {
        const spec = ALL_ORNAMENTS.find((o) => o.id === id);
        if (spec && !this.hungIds.has(id)) {
          this.hungIds.add(id);
          this.engine?.hangOrnament(spec, idx * 2);
        }
      });
      this.cb.onMoment?.('阿尔卑斯雪夜升起 3D 粒子圣诞树');
      this.renderHud();
    });

    this.hudSlot.querySelector('#a5SnapTreeBtn')?.addEventListener('click', () => {
      const dataUrl = this.engine?.captureSnapshotDataUrl() || '';
      if (dataUrl) {
        this.photoSaved = true;
        this.cb.onSound?.('stamp');
        this.cb.onTreePhotoSaved?.(dataUrl);
        this.cb.onMoment?.('拍下雪山 3D 粒子圣诞树留影');
        this.renderHud();
      }
    });

    this.hudSlot.querySelector('#a5NextGiftBtn')?.addEventListener('click', () => {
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
      this.canvasHost.querySelector('.watchers')?.remove();

      this.cb.onSound?.('rocket');
      this.cb.onSound?.('christmas');
      this.engine?.transitionTo('supernova', 0.48);
      this.cb.onMoment?.('亲手拆开圣诞礼盒');
      this.renderHud();
      const finish = () => {
        if (!this.root.isConnected) return;
        if (document.hidden) {
          this.supernovaTimer = window.setTimeout(finish, 400);
          return;
        }
        this.cb.onComplete();
      };
      this.supernovaTimer = window.setTimeout(finish, 1750);
    });
  }

  // ==================== OPTIONAL PARTICLE LAB MODE ====================

  private renderLabHud(): void {
    const forms: Array<{ id: MiracleStageId; label: string }> = [
      { id: 'galaxy', label: '🌌 粒子银河' },
      { id: 'constellation', label: '✨ 大仙星座' },
      { id: 'tree', label: '🎄 圣诞树' },
      { id: 'gift', label: '🎁 发光礼盒' },
      { id: 'supernova', label: '🌠 花谷绽放' },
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
          <span>✨ 圣诞夜 · 3D 粒子实验室</span>
        </div>
        <button type="button" class="btn-ghost a5-lab-exit" id="a5LabExitBtn">返回留念</button>
      </header>

      <div class="a5-bottom-panel a5-lab-panel">
        <div class="a5-lab-row">
          ${forms
            .map(
              (f) =>
                `<button type="button" class="a5-lab-chip${this.stage === f.id ? ' active' : ''}" data-lab-form="${f.id}">${f.label}</button>`,
            )
            .join('')}
        </div>
        <div class="a5-lab-row">
          ${palettes
            .map(
              (p) =>
                `<button type="button" class="a5-lab-chip${this.palette === p.id ? ' active' : ''}" data-lab-pal="${p.id}">${p.label}</button>`,
            )
            .join('')}
        </div>
        <div class="a5-lab-sliders">
          <label><span class="a5-slider-label">辉光</span><input type="range" id="a5BloomRange" min="0.15" max="1.05" step="0.05" value="${this.bloomLevel}" /></label>
          <button type="button" class="btn-ghost a5-sub-btn" id="a5LabHangAll">✨ 挂满 8 件</button>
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
      this.root.classList.remove('star-flight');
      this.canvasHost.querySelector('.watchers')?.remove();
      this.cb.score?.('carol');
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
    cancelAnimationFrame(this.flyFrame);
    clearTimeout(this.dissolveTimer);
    clearTimeout(this.buttonTimer);
    clearTimeout(this.waitForStars);
    clearTimeout(this.supernovaTimer);
    this.cb.score?.('quiet');
    this.engine?.destroy();
    this.engine = null;
    this.root.remove();
  }
}
