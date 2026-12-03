import { ASSETS } from './assets';
import { Panorama25DEngine, PanoHotspot } from '../engine/panorama25d';
import {
  BroadcastChronicle,
  LaPostcardData,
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
  { name: string; badge: string; cloudHint: string; skyTop: string; skyMid: string; skyLow: string; tint: string }
> = {
  peach: {
    name: '粉橙蜜桃霞',
    badge: '🍑 粉橙蜜桃',
    cloudHint: '海平线云朵边缘泛着一点淡淡的橘粉色，看着像暖调晚霞。',
    skyTop: '#3e2247',
    skyMid: '#e87a7a',
    skyLow: '#ffb87c',
    tint: 'rgba(255, 140, 120, 0.28)',
  },
  gold: {
    name: '鎏金晚霞',
    badge: '✨ 鎏金落日',
    cloudHint: '西边云缝里漏出几道挺亮的斜射金光，海面亮得有点晃眼。',
    skyTop: '#2a223b',
    skyMid: '#d98829',
    skyLow: '#ffe07d',
    tint: 'rgba(255, 195, 72, 0.28)',
  },
  violet: {
    name: '紫粉星霞',
    badge: '🌌 紫粉星霞',
    cloudHint: '天顶已经开始透出偏深的蓝紫色，高空云层拉得很薄。',
    skyTop: '#1b163d',
    skyMid: '#7e3f8f',
    skyLow: '#f08db8',
    tint: 'rgba(155, 92, 220, 0.30)',
  },
};

const REVERSE_DECOYS = [
  { icon: '🎧', name: '摸鱼猪' },
  { icon: '🍠', name: '干饭猪' },
  { icon: '🌙', name: '熬夜猪' },
  { icon: '📸', name: '自拍猪' },
  { icon: '🌭', name: '热狗摊纸盒' },
];

type Act2Mode = 'explore' | 'reverse_piggy' | 'ferris' | 'london_cameo';

/**
 * V4.0 Act 2: 洛杉矶 · 不靠谱的 GTA 导游 (3～4 分钟)
 * - 沙滩摔落落地 + 2.5D 海滨栈道自由探索（沙滩海鸥、商铺敲窗、路人搭话、谭道友瞎带路热狗死胡同）
 * - 猪猪失踪侦探（真实蹄印 + 红气球干扰项 + 目击证词 → 找回小红猪）
 * - 反向猜猪（大仙藏猪、自主决定真/假/不提示、谭道友猜错可顺手收俗钱）
 * - 落日预测 + 摩天轮升空运镜 + 自由取景明信片生成
 * - 再次传送 → 伦敦 5 秒偏航彩蛋（「等一下，是瑞士，不是英国。」）
 */
export class V4Act2LAOverlay {
  private root: HTMLElement;
  private panoHost!: HTMLElement;
  private modalSlot!: HTMLElement;
  private statusStrip!: HTMLElement;
  private danmakuBox!: HTMLElement;
  private pano: Panorama25DEngine | null = null;

  private progress: V4StoryProgress;
  private tan: TanState;
  private chronicle: BroadcastChronicle;
  private cb: V4Act2Callbacks;
  private mode: Act2Mode = 'explore';

  // Reverse Piggy state
  private rpHiddenIdx = -1;
  private rpOpened: number[] = [];
  private rpTurn = 0;
  private rpCanCharge = false;
  private rpChargedCount = 0;
  private rpStatus = '';
  private rpDone = false;

  // Ferris & Postcard state
  private ferrisStep: 'predict' | 'riding' | 'photo' = 'predict';
  private ferrisHintShown = false;
  private ferrisElevation = 0; // 0..1
  private ferrisExcusePicked = '';
  private photoPanX = 0; // -1..1
  private photoPanY = 0; // -1..1
  private photoZoom = 1.12;
  private photoStickerMode: 'duo' | 'clean' = 'duo';
  private ferrisRaf = 0;

  // London cameo state
  private londonTimer = 0;
  private londonReady = false;
  private danmakuLines: Array<{ sender: string; text: string }> = [
    { sender: '两点还不睡', text: '户外信号接上了！这真是洛杉矶海边啊' },
    { sender: '爱吃香菜的雪人', text: '大仙刚才是不是脸着地了哈哈' },
  ];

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

    // Pre-lock real sunset once per playthrough
    if (!this.progress.laSunsetActual) {
      const options: SunsetKind[] = ['peach', 'gold', 'violet'];
      this.progress.laSunsetActual = options[Math.floor(Math.random() * options.length)];
      this.cb.onProgressChange({ laSunsetActual: this.progress.laSunsetActual });
    }

    this.root = document.createElement('div');
    this.root.className = 'v4-overlay v4-scene-overlay';
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    container.appendChild(this.root);

    this.mountShell();
    this.initPanorama();

    if (this.progress.laFerrisDone && !this.progress.laLondonCameoDone) {
      this.openLondonCameo();
    } else if (!this.progress.laLanded) {
      this.progress.laLanded = true;
      this.cb.onProgressChange({ laLanded: true });
      this.pano?.triggerCrashLand('sand');
      this.cb.onSound?.('boing');
      this.pano?.speakDaxian('咳……落地稍微偏了一点，沙子挺软。', 3.4);
      window.setTimeout(() => {
        this.pano?.speakTan('落地还行。导游服务正式开始，先到处逛逛吧。', 4.0);
      }, 950);
    }
  }

  private mountShell(): void {
    this.root.innerHTML = `
      <header class="v4-top-bar">
        <div class="v4-loc-pill">
          <span class="live-dot" style="position:static;width:8px;height:8px;border:none"></span>
          <span>🌴 第二幕 · 洛杉矶海滨</span>
        </div>
        <div class="v4-top-metrics">
          <span class="v4-coin-pill" id="act2CoinPill">💰 俗钱 ${this.chronicle.vulgarCoins ?? 0}</span>
        </div>
      </header>

      <div class="v4-pano-wrap" id="act2PanoHost"></div>

      <div class="v4-bottom-hud">
        <div class="v4-outdoor-danmaku" id="act2Danmaku"></div>
        <div class="v4-status-card" id="act2StatusStrip"></div>
      </div>

      <div class="v4-submodal hidden" id="act2ModalSlot"></div>
    `;

    this.panoHost = this.root.querySelector('#act2PanoHost')!;
    this.modalSlot = this.root.querySelector('#act2ModalSlot')!;
    this.statusStrip = this.root.querySelector('#act2StatusStrip')!;
    this.danmakuBox = this.root.querySelector('#act2Danmaku')!;
    this.renderDanmaku();
    this.renderStatusStrip();
  }

  private pushDanmaku(sender: string, text: string): void {
    this.danmakuLines.push({ sender, text });
    if (this.danmakuLines.length > 2) this.danmakuLines.shift();
    this.renderDanmaku();
  }

  private renderDanmaku(): void {
    this.danmakuBox.innerHTML = this.danmakuLines
      .map((d) => `<div class="v4-dm-row"><b>${this.escapeHtml(d.sender)}：</b>${this.escapeHtml(d.text)}</div>`)
      .join('');
  }

  private refreshCoinsUI(): void {
    const el = this.root.querySelector('#act2CoinPill');
    if (el) el.textContent = `💰 俗钱 ${this.chronicle.vulgarCoins ?? 0}`;
  }

  private buildHotspots(): PanoHotspot[] {
    const explored = new Set(this.progress.laExploredSpots);
    const clues = new Set(this.progress.laCluesFound);
    const pigFound = this.progress.laPiggyFound;
    const rpDone = this.progress.laReversePiggyDone;
    const ferrisDone = this.progress.laFerrisDone;

    return [
      {
        id: 'beach_sand',
        worldX: 0.13,
        markerY: 0.24,
        icon: '🕊️',
        label: '沙滩与海鸥',
        done: explored.has('beach_sand'),
      },
      {
        id: 'clue_prints',
        worldX: 0.24,
        markerY: 0.35,
        icon: '🐾',
        label: '沙滩蹄印',
        done: clues.has('prints'),
        highlight: !pigFound && !clues.has('prints'),
      },
      {
        id: 'tan_detour',
        worldX: 0.37,
        markerY: 0.22,
        icon: '🌭',
        label: '谭导“隐藏景点”',
        done: explored.has('tan_detour'),
        highlight: !explored.has('tan_detour'),
      },
      {
        id: 'clue_balloon',
        worldX: 0.49,
        markerY: 0.34,
        icon: '🎈',
        label: '红色气球',
        done: clues.has('balloon'),
      },
      {
        id: 'shop_window',
        worldX: 0.61,
        markerY: 0.23,
        icon: '🏪',
        label: '海滨商铺',
        done: clues.has('shop'),
        highlight: !pigFound && !clues.has('shop'),
      },
      {
        id: 'surfer_npc',
        worldX: 0.72,
        markerY: 0.35,
        icon: '🏄',
        label: '冲浪路人',
        done: explored.has('surfer_npc'),
      },
      {
        id: 'piggy_crate',
        worldX: 0.81,
        markerY: 0.24,
        icon: pigFound ? '🐷' : '📦',
        label: pigFound ? (rpDone ? '小红猪(已归队)' : '反向猜猪') : '码头木箱',
        done: rpDone,
        highlight: (clues.size >= 1 && !pigFound) || (pigFound && !rpDone),
      },
      {
        id: 'ferris_wheel',
        worldX: 0.91,
        markerY: 0.34,
        icon: '🎡',
        label: ferrisDone ? '再看晚霞' : '海滨摩天轮',
        done: ferrisDone,
        highlight: rpDone && !ferrisDone,
      },
    ];
  }

  private initPanorama(): void {
    this.pano = new Panorama25DEngine(this.panoHost, {
      bgUrl: ASSETS.world.laBoardwalkPano || ASSETS.world.laFallback,
      fallbackBgUrl: ASSETS.world.laFallback,
      worldWidthRatio: 2.35,
      floorY: 0.85,
      theme: 'beach',
      initialX: this.progress.laDaxianX || 0.22,
      piggyFollower: this.progress.laPiggyFound,
    });
    this.pano.setHotspots(this.buildHotspots());

    this.pano.onPositionChange = (wx) => {
      this.progress.laDaxianX = wx;
      this.cb.onProgressChange({ laDaxianX: wx });
    };

    this.pano.onGroundTap = (wx) => {
      if (wx < 0.28 && Math.random() < 0.45) {
        this.pano?.spawnSeagullsBurst(wx);
      }
    };

    this.pano.onHotspotArrive = (spot) => {
      this.handleHotspotInteract(spot.id);
    };
  }

  private markExplored(id: string): void {
    if (!this.progress.laExploredSpots.includes(id)) {
      this.progress.laExploredSpots.push(id);
      this.cb.onProgressChange({ laExploredSpots: [...this.progress.laExploredSpots] });
    }
  }

  private markClue(id: string): void {
    if (!this.progress.laCluesFound.includes(id)) {
      this.progress.laCluesFound.push(id);
      this.cb.onProgressChange({ laCluesFound: [...this.progress.laCluesFound] });
    }
  }

  private handleHotspotInteract(id: string): void {
    if (id === 'beach_sand') {
      this.markExplored('beach_sand');
      this.cb.onSound?.('boing');
      this.pano?.spawnSeagullsBurst(0.15);
      this.pano?.speakDaxian('这海鸥飞得比我传送还快。', 2.8);
      window.setTimeout(() => this.pano?.speakTan('别光追海鸥，小红猪刚才落地一溜烟跑没影了。', 3.4), 700);
      this.pushDanmaku('前排吃瓜', '海鸥：这兔子谁啊吓我一跳');
    } else if (id === 'tan_detour') {
      this.markExplored('tan_detour');
      this.cb.onSound?.('boing');
      this.pano?.speakDaxian('谭道友，你带我逛了半天，前面是条死胡同加个热狗摊啊？', 3.4);
      window.setTimeout(() => {
        this.pano?.speakTan('这是当地特色路线。', 3.4);
        this.pushDanmaku('周一不想上班', '导游嘴挺硬啊，死胡同叫特色路线');
      }, 850);
      this.cb.onMoment('洛杉矶被谭导带进热狗摊死胡同');
    } else if (id === 'clue_prints') {
      this.markClue('prints');
      this.cb.onSound?.('glint');
      this.pano?.spawnSparkleBurst(0.24, 0.72);
      this.pano?.speakDaxian('沙滩上有串圆滚滚的小蹄印，往右边商铺去了。', 3.4);
      window.setTimeout(() => this.pano?.speakTan('确实像小红猪的脚印，顺着栈道往右找找。', 3.0), 750);
    } else if (id === 'clue_balloon') {
      this.markClue('balloon');
      this.cb.onSound?.('boing');
      this.pano?.spawnSparkleBurst(0.49, 0.42, 10);
      this.pano?.speakDaxian('远远看着红通通的，走近一看就是个红气球……', 3.0);
      window.setTimeout(() => this.pano?.speakTan('虚惊一场，气球飘走了，猪不在这。', 2.8), 700);
    } else if (id === 'shop_window') {
      this.markClue('shop');
      this.cb.onSound?.('stamp');
      this.pano?.spawnSparkleBurst(0.61, 0.54);
      this.pano?.speakDaxian('敲了下玻璃——老板说有只戴墨镜的粉猪往码头木箱跑了！', 3.6);
      window.setTimeout(() => this.pano?.speakTan('目击证词对上了，往右去码头木箱看看。', 3.2), 800);
      this.pushDanmaku('草莓味晚风', '戴墨镜的粉猪，全海滩辨识度最高');
    } else if (id === 'surfer_npc') {
      this.markExplored('surfer_npc');
      this.cb.onSound?.('glint');
      this.pano?.speakDaxian('冲浪小哥说看见一只粉猪叼着贴纸往东边木箱钻了。', 3.2);
      this.markClue('surfer');
    } else if (id === 'piggy_crate') {
      if (!this.progress.laPiggyFound) {
        const realClues = this.progress.laCluesFound.filter((c) => c !== 'balloon').length;
        if (realClues === 0) {
          this.cb.onSound?.('boing');
          this.pano?.speakDaxian('这木箱晃了一下……先去沙滩蹄印或海滨商铺打听两条线索确认一下。', 3.4);
          this.pano?.setHotspots(this.buildHotspots());
          this.renderStatusStrip();
          return;
        }
        this.progress.laPiggyFound = true;
        this.cb.onProgressChange({ laPiggyFound: true });
        this.pano?.setPiggyFollower(true);
        this.cb.onSound?.('pig_win');
        this.pano?.spawnSparkleBurst(0.81, 0.68, 22);
        this.pano?.speakDaxian('抓到了！小红猪果然缩在纪念品木箱里！', 3.0);
        this.cb.onMoment('在洛杉矶码头木箱里找回失踪小红猪');
        this.pushDanmaku('熬夜冠军小王', '真找着了！这回没避开哈哈');
        window.setTimeout(() => {
          this.openReversePiggyModal();
        }, 900);
      } else if (!this.progress.laReversePiggyDone) {
        this.openReversePiggyModal();
      } else {
        this.pano?.speakDaxian('小红猪老实跟着呢，去右边摩天轮看落日吧。', 2.8);
      }
    } else if (id === 'ferris_wheel') {
      if (!this.progress.laReversePiggyDone) {
        this.cb.onSound?.('boing');
        this.pano?.speakTan('先去把小红猪找回来、跟我玩完反向猜猪，咱们再上摩天轮。', 3.4);
      } else {
        this.openFerrisModal();
      }
    }

    this.pano?.setHotspots(this.buildHotspots());
    this.renderStatusStrip();
  }

  private renderStatusStrip(): void {
    const clues = this.progress.laCluesFound.filter((c) => c !== 'balloon').length;
    let goalText = '';
    let ctaHtml = '';

    if (!this.progress.laPiggyFound) {
      goalText =
        clues === 0
          ? '左右滑动海滨栈道，点地面漫步：先查蹄印或商铺，找失踪的小红猪。'
          : `已查到 ${clues} 条目击线索！往右走去「码头木箱」揪出小红猪。`;
      if (clues >= 1) {
        ctaHtml = `<button type="button" class="btn-gold v4-mini-cta" id="act2QuickGoCrate">去码头木箱</button>`;
      }
    } else if (!this.progress.laReversePiggyDone) {
      goalText = '小红猪归队了！趁热跟谭道友来一局「反向猜猪」。';
      ctaHtml = `<button type="button" class="btn-gold v4-mini-cta" id="act2QuickReverse">🐷 反向猜猪</button>`;
    } else if (!this.progress.laFerrisDone) {
      goalText = '往最右边走，坐海滨摩天轮预测晚霞、拍旅行明信片。';
      ctaHtml = `<button type="button" class="btn-gold v4-mini-cta" id="act2QuickFerris">🎡 坐摩天轮</button>`;
    } else {
      goalText = '明信片已收进档案，准备用符再次传送前往瑞士。';
      ctaHtml = `<button type="button" class="btn-gold v4-mini-cta" id="act2QuickTeleport">✨ 传送去瑞士</button>`;
    }

    this.statusStrip.innerHTML = `
      <div class="v4-st-text">${this.escapeHtml(goalText)}</div>
      ${ctaHtml}
    `;

    this.statusStrip.querySelector('#act2QuickGoCrate')?.addEventListener('click', () => {
      this.pano?.walkTo(0.81, 'piggy_crate');
    });
    this.statusStrip.querySelector('#act2QuickReverse')?.addEventListener('click', () => {
      this.openReversePiggyModal();
    });
    this.statusStrip.querySelector('#act2QuickFerris')?.addEventListener('click', () => {
      this.openFerrisModal();
    });
    this.statusStrip.querySelector('#act2QuickTeleport')?.addEventListener('click', () => {
      this.openLondonCameo();
    });
  }

  // ==================== 反向猜猪（大仙藏猪、自主给真/假/不提示、猜错收俗钱） ====================

  private openReversePiggyModal(): void {
    this.mode = 'reverse_piggy';
    this.rpHiddenIdx = -1;
    this.rpOpened = [];
    this.rpTurn = 0;
    this.rpCanCharge = false;
    this.rpChargedCount = 0;
    this.rpDone = false;
    this.rpStatus = '攻守互换！点选 1 个盲盒，亲手把小红猪藏进去，让谭道友来猜。';
    this.modalSlot.classList.remove('hidden');
    this.renderReversePiggy();
  }

  private renderReversePiggy(): void {
    const boxesHtml = [0, 1, 2, 3, 4, 5]
      .map((idx) => {
        const opened = this.rpOpened.includes(idx);
        const isTarget = idx === this.rpHiddenIdx;
        if (opened && isTarget) {
          return `<div class="v4-rp-box hit"><img src="./assets/prop_piggy_red.png" alt="小红猪" /><span>${idx + 1}号·抓到了</span></div>`;
        }
        if (opened) {
          const dec = REVERSE_DECOYS[this.rpOpened.indexOf(idx) % REVERSE_DECOYS.length];
          return `<div class="v4-rp-box miss"><span class="v4-rp-emo">${dec.icon}</span><span>${dec.name}</span></div>`;
        }
        if (isTarget) {
          return `<div class="v4-rp-box hidden-set"><span>🤫</span><span>${idx + 1}号(已藏猪)</span></div>`;
        }
        return `<button type="button" class="v4-rp-box closed" data-rp-hide="${idx}" ${
          this.rpHiddenIdx >= 0 ? 'disabled' : ''
        }><span>🎁</span><span>${idx + 1}号盒</span></button>`;
      })
      .join('');

    let controlsHtml = '';
    if (this.rpDone) {
      controlsHtml = `<button type="button" class="btn-gold v4-main-cta" id="rpFinishBtn">🎡 收摊 · 去海滨摩天轮</button>`;
    } else if (this.rpCanCharge) {
      controlsHtml = `
        <div class="v4-rp-charge-row">
          <button type="button" class="btn-gold" id="rpChargeBtn">💰 顺手收 100 俗钱</button>
          <button type="button" class="btn-ghost" id="rpSpareBtn">算了，继续看他猜</button>
        </div>
      `;
    } else if (this.rpHiddenIdx >= 0) {
      controlsHtml = `
        <div class="v4-rp-hint-label">第 ${this.rpTurn + 1} 轮 · 要不要给谭道友一点提示？</div>
        <div class="v4-rp-hint-row">
          <button type="button" class="btn-ghost" data-rp-hint="none">🤫 沉默看戏</button>
          <button type="button" class="btn-ghost" data-rp-hint="fake">😏 给假提示</button>
          <button type="button" class="btn-gold" data-rp-hint="real">✨ 给点真提示</button>
        </div>
      `;
    }

    this.modalSlot.innerHTML = `
      <div class="v4-modal-card">
        <div class="v4-pill-head">
          <span class="v4-act-badge">🐷 反向猜猪 · 攻守互换</span>
          <span class="v4-step-tag">俗钱 ${this.chronicle.vulgarCoins ?? 0}</span>
        </div>
        <div class="v4-modal-speech">${this.escapeHtml(this.rpStatus)}</div>
        <div class="v4-rp-grid">${boxesHtml}</div>
        ${controlsHtml}
      </div>
    `;

    this.modalSlot.querySelectorAll('[data-rp-hide]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number((btn as HTMLElement).dataset.rpHide);
        this.rpHiddenIdx = idx;
        this.cb.onSound?.('stamp');
        this.rpStatus = `小红猪藏进 ${idx + 1} 号盒了。谭道友摩拳擦掌走过来了——你要给提示吗？`;
        this.renderReversePiggy();
      });
    });

    this.modalSlot.querySelectorAll('[data-rp-hint]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hintType = (btn as HTMLElement).dataset.rpHint as 'none' | 'fake' | 'real';
        this.runTanReverseGuess(hintType);
      });
    });

    this.modalSlot.querySelector('#rpChargeBtn')?.addEventListener('click', () => {
      this.cb.onSound?.('coin');
      this.rpChargedCount++;
      this.rpCanCharge = false;
      this.cb.onAddCoins(100, '反向猜猪向谭道友收取俗钱');
      this.refreshCoinsUI();
      this.rpStatus =
        this.rpChargedCount === 1
          ? '谭道友：猜错还要收 100 俗钱？行，给你，待会去瑞士别花光了。'
          : '谭道友：又收 100？你这牌子真灵活啊。';
      this.renderReversePiggy();
    });

    this.modalSlot.querySelector('#rpSpareBtn')?.addEventListener('click', () => {
      this.rpCanCharge = false;
      this.rpStatus = '谭道友：谢大仙不收之恩，下一盒我肯定中。';
      this.renderReversePiggy();
    });

    this.modalSlot.querySelector('#rpFinishBtn')?.addEventListener('click', () => {
      this.progress.laReversePiggyDone = true;
      this.cb.onProgressChange({ laReversePiggyDone: true });
      this.modalSlot.classList.add('hidden');
      this.mode = 'explore';
      this.pano?.setHotspots(this.buildHotspots());
      this.renderStatusStrip();
      this.pano?.speakTan('行，这局我认栽。太阳快落海了，去那边摩天轮吧。', 3.4);
      this.pano?.walkTo(0.91, null);
    });
  }

  private runTanReverseGuess(hintType: 'none' | 'fake' | 'real'): void {
    const remaining = [0, 1, 2, 3, 4, 5].filter((i) => !this.rpOpened.includes(i));
    const decoysLeft = remaining.filter((i) => i !== this.rpHiddenIdx);

    let chosenIdx = this.rpHiddenIdx;
    if (hintType === 'real') {
      // Real hint: high chance Tan finds it now (or narrows dramatically)
      chosenIdx = Math.random() < 0.72 || decoysLeft.length === 0
        ? this.rpHiddenIdx
        : decoysLeft[Math.floor(Math.random() * decoysLeft.length)];
    } else if (hintType === 'fake') {
      // Fake hint: Tan confidently falls for a decoy!
      chosenIdx =
        decoysLeft.length > 0
          ? decoysLeft[Math.floor(Math.random() * decoysLeft.length)]
          : this.rpHiddenIdx;
    } else {
      // No hint: Tan misses first 2 tries naturally, may hit on turn 3
      chosenIdx =
        this.rpTurn < 2 && decoysLeft.length > 0
          ? decoysLeft[Math.floor(Math.random() * decoysLeft.length)]
          : Math.random() < 0.55 || decoysLeft.length === 0
          ? this.rpHiddenIdx
          : decoysLeft[0];
    }

    this.rpOpened.push(chosenIdx);
    this.rpTurn++;

    if (chosenIdx === this.rpHiddenIdx) {
      this.cb.onSound?.('pig_win');
      this.rpDone = true;
      this.rpCanCharge = false;
      this.rpStatus =
        hintType === 'real'
          ? `谭道友翻开 ${chosenIdx + 1} 号盒：小红猪！难得大仙给了句真提示。`
          : `谭道友第 ${this.rpTurn} 盒终于翻出小红猪：行吧，今天总算体会到你上次的感觉了。`;
      this.cb.onMoment(`洛杉矶反向猜猪让谭道友猜了 ${this.rpTurn} 轮`);
    } else {
      this.cb.onSound?.('pig_miss');
      if (this.rpTurn >= 3) {
        // Keep pacing crisp: after 3 misses, auto-reveal where piggy hid & wrap up hilariously!
        this.rpOpened.push(this.rpHiddenIdx);
        this.rpDone = true;
        this.cb.onAddCoins(100, '反向猜猪三连空自动入账俗钱');
        this.refreshCoinsUI();
        this.rpStatus =
          hintType === 'fake'
            ? `谭道友连空三盒！“好啊，大仙你刚才是故意指反方向的吧？行，100 俗钱双手奉上。”`
            : `谭道友三连空，小红猪从 ${this.rpHiddenIdx + 1} 号盒探出头来！“我认输，100 俗钱给你。”`;
        this.cb.onMoment('洛杉矶反向猜猪把谭道友坑到三连空');
      } else {
        this.rpCanCharge = true;
        this.rpStatus =
          hintType === 'fake'
            ? `谭道友听信假提示翻开 ${chosenIdx + 1} 号盒——空的！“不是，大仙你坑我啊？”`
            : `谭道友翻开 ${chosenIdx + 1} 号盒——又避开了小红猪！要不要顺手收点俗钱？`;
      }
    }

    this.renderReversePiggy();
  }

  // ==================== 落日预测 + 摩天轮升空 + 自由构图拍照明信片 ====================

  private openFerrisModal(): void {
    this.mode = 'ferris';
    this.ferrisStep = this.progress.laSunsetGuess ? 'photo' : 'predict';
    this.ferrisHintShown = false;
    this.ferrisElevation = this.ferrisStep === 'photo' ? 1 : 0;
    this.ferrisExcusePicked = '';
    this.modalSlot.classList.remove('hidden');
    this.renderFerrisUI();
  }

  private renderFerrisUI(): void {
    const actual = this.progress.laSunsetActual || 'peach';
    const meta = SUNSET_META[actual];

    if (this.ferrisStep === 'predict') {
      this.modalSlot.innerHTML = `
        <div class="v4-modal-card">
          <div class="v4-pill-head">
            <span class="v4-act-badge">🎡 海滨摩天轮 · 落日预测</span>
            <span class="v4-step-tag">登轮前锁定</span>
          </div>
          <div class="v4-modal-speech">
            <b>谭道友：</b>趁摩天轮还没升上去，大仙先猜一下今晚洛杉矶会是什么颜色的晚霞？猜错不许赖账。
          </div>
          ${
            this.ferrisHintShown
              ? `<div class="v4-cloud-hint">☁️ 观察海面云层：${this.escapeHtml(meta.cloudHint)}</div>`
              : `<button type="button" class="btn-ghost v4-sub-cta" id="ferrisCloudBtn">🔭 抬头观察一下云层</button>`
          }
          <div class="v4-sunset-grid">
            <button type="button" class="v4-sunset-btn peach" data-sun="peach">🍑 粉橙蜜桃霞</button>
            <button type="button" class="v4-sunset-btn gold" data-sun="gold">✨ 鎏金晚霞</button>
            <button type="button" class="v4-sunset-btn violet" data-sun="violet">🌌 紫粉星霞</button>
          </div>
        </div>
      `;

      this.modalSlot.querySelector('#ferrisCloudBtn')?.addEventListener('click', () => {
        this.ferrisHintShown = true;
        this.cb.onSound?.('glint');
        this.renderFerrisUI();
      });

      this.modalSlot.querySelectorAll('[data-sun]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const guess = (btn as HTMLElement).dataset.sun as SunsetKind;
          this.progress.laSunsetGuess = guess;
          this.cb.onProgressChange({ laSunsetGuess: guess });
          this.ferrisStep = 'riding';
          this.startFerrisAscent();
        });
      });
      return;
    }

    if (this.ferrisStep === 'riding') {
      const guess = this.progress.laSunsetGuess || 'peach';
      const hit = guess === actual;
      this.modalSlot.innerHTML = `
        <div class="v4-modal-card v4-ferris-card">
          <div class="v4-pill-head">
            <span class="v4-act-badge">🎡 摩天轮升空中</span>
            <span class="v4-step-tag" id="ferrisAltTag">高度 4m</span>
          </div>
          <div class="v4-ferris-view-wrap">
            <canvas width="340" height="250" class="v4-ferris-canvas" id="ferrisCanvas"></canvas>
          </div>
          <div class="v4-modal-speech" id="ferrisRideText">座舱慢慢升起来了，海面开始亮了……</div>
          <div class="v4-ferris-after hidden" id="ferrisAfterBox">
            ${
              !hit && !this.ferrisExcusePicked
                ? `
              <div class="v4-rp-hint-label">居然是【${meta.name}】！选一句现场圆场：</div>
              <div class="v4-rp-hint-row">
                <button type="button" class="btn-ghost" data-excuse="刚才云层临时飘偏了。">云飘偏了</button>
                <button type="button" class="btn-ghost" data-excuse="我算的是三分钟后的颜色。">延迟三分钟</button>
              </div>
            `
                : ''
            }
            <button type="button" class="btn-gold v4-main-cta" id="toPostcardCamBtn">📸 高点自由构图 · 拍旅行明信片</button>
          </div>
        </div>
      `;

      this.modalSlot.querySelectorAll('[data-excuse]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.ferrisExcusePicked = (btn as HTMLElement).dataset.excuse || '';
          const txt = this.modalSlot.querySelector('#ferrisRideText');
          if (txt) {
            txt.innerHTML = `<b>大仙：</b>${this.escapeHtml(this.ferrisExcusePicked)}<br/><b>谭道友：</b>行，你这解释挺熟练。`;
          }
          (btn.parentElement as HTMLElement)?.remove();
        });
      });

      this.modalSlot.querySelector('#toPostcardCamBtn')?.addEventListener('click', () => {
        cancelAnimationFrame(this.ferrisRaf);
        this.ferrisStep = 'photo';
        this.renderFerrisUI();
      });
      return;
    }

    // Step 3: Free-Framing Postcard Camera
    this.modalSlot.innerHTML = `
      <div class="v4-modal-card v4-ferris-card">
        <div class="v4-pill-head">
          <span class="v4-act-badge">📸 自由构图 · 洛杉矶明信片</span>
          <span class="v4-step-tag">拖动画面调构图</span>
        </div>
        <div class="v4-postcard-frame" id="laPhotoFrame">
          <canvas width="360" height="240" class="v4-ferris-canvas" id="laPhotoCanvas"></canvas>
          <div class="v4-viewfinder-corners"></div>
        </div>
        <div class="v4-cam-controls">
          <label class="v4-zoom-label">
            <span>焦距</span>
            <input type="range" min="100" max="155" value="${Math.round(this.photoZoom * 100)}" id="laZoomRange" />
          </label>
          <button type="button" class="btn-ghost v4-mini-cta" id="laToggleStickerBtn">
            ${this.photoStickerMode === 'duo' ? '🐰 合影前景：开' : '🌅 纯风景：开'}
          </button>
        </div>
        <button type="button" class="btn-gold v4-main-cta" id="laSnapPostcardBtn">📸 咔嚓 · 生成旅行明信片</button>
      </div>
    `;

    this.initPostcardCamera();
  }

  private startFerrisAscent(): void {
    this.renderFerrisUI();
    const canvas = this.modalSlot.querySelector('#ferrisCanvas') as HTMLCanvasElement | null;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const actual = this.progress.laSunsetActual || 'peach';
    const guess = this.progress.laSunsetGuess || 'peach';
    const hit = guess === actual;
    const meta = SUNSET_META[actual];

    const bgImg = new Image();
    bgImg.src = ASSETS.world.laSunsets[actual] || ASSETS.world.laFallback;

    const start = performance.now();
    const duration = 2600;
    let revealed = false;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const ease = 1 - Math.pow(1 - t, 2.6);
      this.ferrisElevation = ease;

      const altTag = this.modalSlot.querySelector('#ferrisAltTag');
      if (altTag) altTag.textContent = `高度 ${Math.round(4 + ease * 44)}m`;

      this.drawSunsetScene(ctx, canvas.width, canvas.height, bgImg, meta, ease, 0, 0, 1 + ease * 0.14, false);

      if (t >= 1 && !revealed) {
        revealed = true;
        this.cb.onSound?.(hit ? 'christmas' : 'boing');
        const txt = this.modalSlot.querySelector('#ferrisRideText');
        if (txt) {
          txt.innerHTML = hit
            ? `<b>✨ 猜中了！【${meta.name}】</b><br/><b>谭道友：</b>牛啊大仙，这都能猜中？`
            : `<b>🌅 实际是【${meta.name}】</b>（你猜了 ${SUNSET_META[guess].name}）<br/><b>谭道友：</b>哈哈，好像跟刚才预测的色号不太一样啊。`;
        }
        this.modalSlot.querySelector('#ferrisAfterBox')?.classList.remove('hidden');
        this.cb.onMoment(hit ? `摩天轮精准猜中洛杉矶${meta.name}` : `摩天轮猜错落日但强行圆场`);
      }

      this.ferrisRaf = requestAnimationFrame(tick);
    };
    this.ferrisRaf = requestAnimationFrame(tick);
  }

  private drawSunsetScene(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    bgImg: HTMLImageElement,
    meta: (typeof SUNSET_META)[SunsetKind],
    elevation: number,
    panX: number,
    panY: number,
    zoom: number,
    withStamps: boolean,
    daxImg?: HTMLImageElement,
    pigImg?: HTMLImageElement
  ): void {
    ctx.clearRect(0, 0, w, h);

    // Rich sunset sky backdrop (fallback while image decodes)
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, meta.skyTop);
    grad.addColorStop(0.55, meta.skyMid);
    grad.addColorStop(1, meta.skyLow);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Pixel-aligned LA sunset artwork rising smoothly with Ferris wheel altitude!
    if (bgImg.complete && bgImg.naturalWidth > 0) {
      const baseScale = Math.max(w / bgImg.naturalWidth, h / bgImg.naturalHeight) * zoom;
      const dw = bgImg.naturalWidth * baseScale;
      const dh = bgImg.naturalHeight * baseScale;
      const maxPanX = Math.max(0, (dw - w) * 0.48);
      const maxPanY = Math.max(0, (dh - h) * 0.48);
      const dx = (w - dw) * 0.5 + panX * maxPanX;
      // Show ocean/pier on ascent, lifting toward the radiant sunset horizon at apex
      const elevShift = (elevation - 0.5) * Math.min(72, maxPanY);
      const dy = (h - dh) * 0.44 + elevShift + panY * maxPanY;
      ctx.drawImage(bgImg, dx, dy, dw, dh);
    }

    // Subtle cabin rim
    ctx.strokeStyle = 'rgba(28, 16, 12, 0.42)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);

    if (withStamps) {
      if (this.photoStickerMode === 'duo') {
        if (daxImg && daxImg.complete && daxImg.naturalWidth > 0) {
          const dh = h * 0.44;
          const dw = (daxImg.naturalWidth / daxImg.naturalHeight) * dh;
          ctx.drawImage(daxImg, 14, h - dh + 6, dw, dh);
        }
        if (pigImg && pigImg.complete && pigImg.naturalWidth > 0) {
          ctx.drawImage(pigImg, w - 68, h - 64, 54, 54);
        }
      }
      // Subtle postcard stamp corner (measured dynamically so it never clips)
      ctx.save();
      const stampText = `LOS ANGELES · ${meta.name}`;
      ctx.font = '700 10.5px "PingFang SC", sans-serif';
      const stampW = Math.ceil(ctx.measureText(stampText).width) + 20;
      const stampX = Math.max(14, w - stampW - 14);
      ctx.fillStyle = 'rgba(22, 12, 9, 0.72)';
      ctx.beginPath();
      ctx.roundRect(stampX, 14, stampW, 24, 12);
      ctx.fill();
      ctx.fillStyle = '#ffe599';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(stampText, stampX + stampW * 0.5, 26);
      ctx.restore();
    }
  }

  private initPostcardCamera(): void {
    const canvas = this.modalSlot.querySelector('#laPhotoCanvas') as HTMLCanvasElement | null;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const actual = this.progress.laSunsetActual || 'peach';
    const meta = SUNSET_META[actual];

    const bgImg = new Image();
    bgImg.src = ASSETS.world.laSunsets[actual] || ASSETS.world.laFallback;
    const daxImg = new Image();
    daxImg.src = ASSETS.daxian.traveler;
    const pigImg = new Image();
    pigImg.src = './assets/prop_piggy_red.png';

    const redraw = () => {
      this.drawSunsetScene(
        ctx,
        canvas.width,
        canvas.height,
        bgImg,
        meta,
        1,
        this.photoPanX,
        this.photoPanY,
        this.photoZoom,
        true,
        daxImg,
        pigImg
      );
    };

    bgImg.onload = redraw;
    daxImg.onload = redraw;
    pigImg.onload = redraw;
    redraw();

    // Pointer drag framing inside viewfinder
    let dragging = false;
    let lx = 0;
    let ly = 0;
    canvas.addEventListener('pointerdown', (e) => {
      dragging = true;
      lx = e.clientX;
      ly = e.clientY;
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      this.photoPanX = Math.max(-1, Math.min(1, this.photoPanX + (e.clientX - lx) / 110));
      this.photoPanY = Math.max(-1, Math.min(1, this.photoPanY + (e.clientY - ly) / 90));
      lx = e.clientX;
      ly = e.clientY;
      redraw();
    });
    const endDrag = () => (dragging = false);
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);

    const zoomRange = this.modalSlot.querySelector('#laZoomRange') as HTMLInputElement | null;
    zoomRange?.addEventListener('input', () => {
      this.photoZoom = Number(zoomRange.value) / 100;
      redraw();
    });

    const toggleBtn = this.modalSlot.querySelector('#laToggleStickerBtn');
    toggleBtn?.addEventListener('click', () => {
      this.photoStickerMode = this.photoStickerMode === 'duo' ? 'clean' : 'duo';
      if (toggleBtn) {
        toggleBtn.textContent = this.photoStickerMode === 'duo' ? '🐰 合影前景：开' : '🌅 纯风景：开';
      }
      redraw();
    });

    this.modalSlot.querySelector('#laSnapPostcardBtn')?.addEventListener('click', () => {
      redraw();
      this.cb.onSound?.('stamp');
      let dataUrl = '';
      try {
        dataUrl = canvas.toDataURL('image/jpeg', 0.86);
      } catch {
        dataUrl = ASSETS.world.laFallback;
      }

      const guess = this.progress.laSunsetGuess || actual;
      const postcard: LaPostcardData = {
        dataUrl,
        sunsetActual: actual,
        sunsetGuessed: guess,
        hit: guess === actual,
        caption: `圣莫尼卡摩天轮 · ${meta.name}`,
        createdAt: Date.now(),
      };
      this.cb.onPostcardSaved(postcard);
      this.progress.laFerrisDone = true;
      this.cb.onProgressChange({ laFerrisDone: true });
      this.cb.onMoment(`在洛杉矶摩天轮亲手拍下「${meta.name}」旅行明信片`);

      // Brief postcard preview & launch teleport to Switzerland (triggering London cameo!)
      this.modalSlot.innerHTML = `
        <div class="v4-modal-card">
          <div class="v4-pill-head">
            <span class="v4-act-badge">📮 洛杉矶明信片已入档</span>
            <span class="v4-step-tag">将带去阿尔卑斯木屋</span>
          </div>
          <img src="${dataUrl}" alt="洛杉矶明信片" class="v4-postcard-result-img" />
          <div class="v4-modal-speech">
            <b>谭道友：</b>构图还挺像那么回事。下一站瑞士看雪，准备再念一遍符？
          </div>
          <button type="button" class="btn-gold v4-main-cta" id="laWarpNextBtn">✨ 再次施法 · 前往瑞士</button>
        </div>
      `;
      this.modalSlot.querySelector('#laWarpNextBtn')?.addEventListener('click', () => {
        this.openLondonCameo();
      });
    });
  }

  // ==================== 再次传送乌龙：伦敦 5 秒偏航彩蛋 ====================

  private openLondonCameo(): void {
    this.mode = 'london_cameo';
    this.londonReady = false;
    this.cb.onSound?.('magic');
    this.modalSlot.classList.remove('hidden');

    this.modalSlot.innerHTML = `
      <div class="v4-london-stage">
        <img src="${ASSETS.world.londonFallback}" alt="雪夜伦敦街头" class="v4-london-bg" />
        <div class="v4-london-scrim"></div>
        <div class="v4-london-content">
          <div class="v4-loc-pill">🇬🇧 传送坐标偏航彩蛋 · 伦敦街头</div>
          <div class="v4-london-dialogue">
            <div class="v4-line host"><b>大仙：</b>诶，这钟楼看着怎么不像雪山……</div>
            <div class="v4-line tan"><b>谭道友：</b>等一下，是瑞士，不是英国。</div>
          </div>
          <div class="v4-live-danmaku-mini">
            <div><b>两点还不睡：</b>导航又偏了哈哈</div>
            <div><b>爱吃香菜的雪人：</b>顺路来伦敦打个卡？</div>
          </div>
          <button type="button" class="btn-gold v4-main-cta" id="londonFixWarpBtn" disabled>
            ⏳ 正在重新校准瑞士坐标…
          </button>
        </div>
      </div>
    `;

    clearTimeout(this.londonTimer);
    this.londonTimer = window.setTimeout(() => {
      this.londonReady = true;
      const btn = this.modalSlot.querySelector('#londonFixWarpBtn') as HTMLButtonElement | null;
      if (btn) {
        btn.disabled = false;
        btn.textContent = '✨ 纠正坐标 · 飞去瑞士小镇';
      }
    }, 2200);

    this.modalSlot.querySelector('#londonFixWarpBtn')?.addEventListener('click', () => {
      if (!this.londonReady) return;
      this.cb.onSound?.('magic');
      this.progress.laLondonCameoDone = true;
      this.cb.onProgressChange({ laLondonCameoDone: true });
      this.cb.onMoment('传送偏航误入雪夜伦敦 5 秒后当场纠正');
      this.cb.onComplete();
    });
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  public destroy(): void {
    cancelAnimationFrame(this.ferrisRaf);
    clearTimeout(this.londonTimer);
    this.pano?.destroy();
    this.root.remove();
  }
}
