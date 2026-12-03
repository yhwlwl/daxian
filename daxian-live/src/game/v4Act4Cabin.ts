import { ASSETS } from './assets';
import {
  BroadcastChronicle,
  BroadcastStats,
  CabinPlacement,
  TanState,
  V4StoryProgress,
} from '../types';

export interface V4Act4Callbacks {
  onSound?: (sfx: 'christmas' | 'magic' | 'boing' | 'stamp' | 'coin' | 'glint' | 'rocket' | 'wood') => void;
  onProgressChange: (patch: Partial<V4StoryProgress>) => void;
  onPlacementsSaved: (placements: CabinPlacement[]) => void;
  onAwardsGenerated: (awards: Array<{ title: string; reason: string }>) => void;
  onCakeShared: (slices: number) => void;
  onAddCoins: (delta: number, note: string) => void;
  onMoment: (moment: string) => void;
  onComplete: () => void;
}

type Act4SubStep = 'cabin_explore' | 'callbacks_awards' | 'cake' | 'balcony_cast';

interface KeepsakeItem {
  id: CabinPlacement['id'];
  label: string;
  icon: string;
  imgUrl?: string;
}

/**
 * V4.0 Act 4: 阿尔卑斯 · 最后一场直播 (1～2 分钟)
 * 1. 推门进屋 & 亲手点燃壁炉（冷色雪夜渐变为暖黄炉火）
 * 2. 木屋探索（摇水晶球、逗小红猪、推木窗吹雪风、拨铃铛）
 * 3. 纪念物自由拖拽摆放（坐标永久保存至 chronicle.cabinPlacements & 永久世界）
 * 4. 真实观众返场（算准刷火箭报喜，算错讨俗钱触发行规梗）
 * 5. 仙界年度评选（根据真实行为颁发 2～3 个搞笑称号）
 * 6. 免费一对一吃蛋糕（划屏切蛋糕 + 拖拽分给大仙/谭道友/小红猪 + 3 重彩蛋）
 * 7. 窗外奇异星光 + 亲笔符微亮 → 持符走到雪夜露台衔接第五幕粒子盛宴
 */
export class V4Act4CabinOverlay {
  private root: HTMLElement;
  private progress: V4StoryProgress;
  private stats: BroadcastStats;
  private tan: TanState;
  private chronicle: BroadcastChronicle;
  private cb: V4Act4Callbacks;

  private subStep: Act4SubStep = 'cabin_explore';
  private placements: CabinPlacement[] = [];
  private cabinSpeech = '推开门暖和多了。先把壁炉点着，再把一路带回来的纪念品摆上吧。';
  private windowOpen = false;
  private selectedKeepsakeId: CabinPlacement['id'] | null = null;

  // Cake interactive state
  private cakeCuts: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  private cakeSlicesLeft = 0;
  private cakeGiven: Array<'daxian' | 'tan' | 'piggy'> = [];
  private cakeFeeCharged = false;
  private cakeSpeech = '谭道友：之前说好的免费一对一吃蛋糕，算数。在蛋糕上划两刀切开吧。';

  constructor(
    container: HTMLElement,
    progress: V4StoryProgress,
    stats: BroadcastStats,
    tan: TanState,
    chronicle: BroadcastChronicle,
    cb: V4Act4Callbacks
  ) {
    this.progress = progress;
    this.stats = stats;
    this.tan = tan;
    this.chronicle = chronicle;
    this.cb = cb;

    this.placements = chronicle.cabinPlacements ? structuredClone(chronicle.cabinPlacements) : [];

    // Restore exact sub-step on browser reload
    if (progress.cabinCakeDone) {
      this.subStep = 'balcony_cast';
    } else if (progress.cabinAwardsDone) {
      this.subStep = 'cake';
    } else if (progress.cabinPlacementsDone) {
      this.subStep = 'callbacks_awards';
    } else {
      this.subStep = 'cabin_explore';
    }

    this.root = document.createElement('div');
    this.root.className = 'v4-overlay v4-cabin-overlay';
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    container.appendChild(this.root);

    this.render();
  }

  private getKeepsakes(): KeepsakeItem[] {
    const talUrl =
      this.chronicle.drawnTalismans[this.chronicle.drawnTalismans.length - 1]?.dataUrl ||
      this.stats.latestTalismanUrl ||
      undefined;
    return [
      {
        id: 'snowglobe',
        label: '雪山水晶球',
        icon: '🔮',
        imgUrl: this.chronicle.snowglobe?.previewDataUrl,
      },
      {
        id: 'la_postcard',
        label: '洛杉矶明信片',
        icon: '📮',
        imgUrl: this.chronicle.laPostcard?.dataUrl || ASSETS.world.laFallback,
      },
      {
        id: 'talisman',
        label: '大仙亲笔符',
        icon: '🟡',
        imgUrl: talUrl,
      },
      {
        id: 'red_piggy',
        label: '小红猪摆件',
        icon: '🐷',
        imgUrl: './assets/prop_piggy_red.png',
      },
    ];
  }

  private render(): void {
    if (this.subStep === 'cabin_explore') {
      this.renderCabinExplore();
    } else if (this.subStep === 'callbacks_awards') {
      this.renderCallbacksAndAwards();
    } else if (this.subStep === 'cake') {
      this.renderCakePhase();
    } else {
      this.renderBalconyCast();
    }
  }

  // ==================== 1 & 2: 木屋推门 + 点燃壁炉 + 探索 + 自由拖拽纪念物 ====================

  private renderCabinExplore(): void {
    const doorOpen = this.progress.cabinDoorOpened;
    const fireLit = this.progress.cabinFireplaceLit;
    const keepsakes = this.getKeepsakes();
    const placedIds = new Set(this.placements.map((p) => p.id));

    if (!doorOpen) {
      this.root.innerHTML = `
        <div class="v4-door-stage">
          <img src="${ASSETS.world.alpsNight}" alt="阿尔卑斯雪夜木屋" class="v4-london-bg" />
          <div class="v4-london-scrim"></div>
          <div class="v4-door-card">
            <div class="v4-act-badge">🏔️ 第四幕 · 阿尔卑斯雪山木屋</div>
            <div class="v4-door-title">雪夜亮着灯的小木屋到了</div>
            <div class="v4-modal-speech"><b>谭道友：</b>最后一场圣诞直播就在这屋里播吧，外头手都冻僵了。</div>
            <button type="button" class="btn-gold v4-main-cta" id="openCabinDoorBtn">🚪 推开木门进屋</button>
          </div>
        </div>
      `;
      this.root.querySelector('#openCabinDoorBtn')?.addEventListener('click', () => {
        this.cb.onSound?.('wood');
        this.progress.cabinDoorOpened = true;
        this.cb.onProgressChange({ cabinDoorOpened: true });
        this.renderCabinExplore();
      });
      return;
    }

    const bgUrl = fireLit
      ? ASSETS.world.alpsCabinLit || ASSETS.world.alpsNight
      : ASSETS.world.alpsCabinUnlit || ASSETS.world.alpsNight;

    const placedHtml = this.placements
      .map((pl) => {
        const item = keepsakes.find((k) => k.id === pl.id);
        return `
          <div
            class="v4-placed-item"
            data-placed-id="${pl.id}"
            style="left:${pl.xPct.toFixed(1)}%;top:${pl.yPct.toFixed(1)}%"
            title="按住可重新拖动位置"
          >
            ${
              item?.imgUrl
                ? `<img src="${item.imgUrl}" alt="${this.escapeHtml(pl.label)}" />`
                : `<span>${item?.icon || '✨'}</span>`
            }
            <label>${this.escapeHtml(pl.label)}</label>
          </div>
        `;
      })
      .join('');

    const trayHtml = keepsakes
      .map((k) => {
        const isPlaced = placedIds.has(k.id);
        const isSel = this.selectedKeepsakeId === k.id;
        return `
          <button
            type="button"
            class="v4-tray-item${isPlaced ? ' is-placed' : ''}${isSel ? ' is-selected' : ''}"
            data-tray-id="${k.id}"
          >
            ${k.imgUrl ? `<img src="${k.imgUrl}" alt="${k.label}" />` : `<span>${k.icon}</span>`}
            <span>${k.label}${isPlaced ? ' ✓' : ''}</span>
          </button>
        `;
      })
      .join('');

    const canProceed = fireLit && this.placements.length >= 2;

    this.root.innerHTML = `
      <header class="v4-top-bar">
        <div class="v4-loc-pill">
          <span class="live-dot" style="position:static;width:8px;height:8px;border:none"></span>
          <span>🔥 第四幕 · 阿尔卑斯木屋直播</span>
        </div>
        <div class="v4-top-metrics">
          <span class="v4-coin-pill">摆放 ${this.placements.length}/4</span>
        </div>
      </header>

      <div class="v4-cabin-room${fireLit ? ' is-lit' : ' is-unlit'}${this.windowOpen ? ' win-open' : ''}" id="cabinDropZone">
        <img src="${bgUrl}" alt="阿尔卑斯木屋" class="v4-cabin-bg" />
        <div class="v4-cabin-wood-frame"></div>
        <div class="v4-cabin-window-pane" id="cabinWinBtn" title="点一下推开木窗">
          <div class="v4-win-tag">🪟 ${this.windowOpen ? '雪风吹进来了' : '推开木窗'}</div>
        </div>

        <!-- Interactive Stone Hearth + Mantel Shelf -->
        <div class="v4-cabin-mantel-hint">✨ 纪念物陈列区（拖或点把纪念品摆在这面墙/架子上）</div>

        <button type="button" class="v4-cabin-hotspot hearth${fireLit ? ' lit' : ' pulse'}" id="cabinHearthBtn">
          ${fireLit ? '🔥 壁炉正旺' : '🪵 点燃壁炉'}
        </button>
        <button type="button" class="v4-cabin-hotspot bells" id="cabinBellsBtn">🔔 拨铃铛</button>
        <button type="button" class="v4-cabin-hotspot piggy" id="cabinPiggyBtn">
          <img src="./assets/prop_piggy_red.png" alt="小红猪" />
          <span>逗猪猪</span>
        </button>

        ${placedHtml}
      </div>

      <div class="v4-cabin-bottom">
        <div class="v4-modal-speech v4-cabin-line">${this.escapeHtml(this.cabinSpeech)}</div>
        <div class="v4-tray-label">🎁 拖动（或先点选再点木屋空白处）永久摆放纪念物：</div>
        <div class="v4-keepsake-tray" id="keepsakeTray">${trayHtml}</div>
        ${
          canProceed
            ? `<button type="button" class="btn-gold v4-main-cta" id="cabinNextBtn">🎙️ 布置好了 · 看看返场观众与年度评选</button>`
            : `<div class="v4-cabin-tip">先点燃壁炉，再摆上至少 2 件纪念物（摆放坐标会永久存进圣诞小世界）。</div>`
        }
      </div>
    `;

    const dropZone = this.root.querySelector('#cabinDropZone') as HTMLElement;

    // Fireplace ignition
    this.root.querySelector('#cabinHearthBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!this.progress.cabinFireplaceLit) {
        this.cb.onSound?.('magic');
        this.progress.cabinFireplaceLit = true;
        this.cb.onProgressChange({ cabinFireplaceLit: true });
        this.cabinSpeech = '噼啪一声，壁炉点着了！整间木屋一下暖和起来。把纪念品摆上壁炉架吧。';
        this.cb.onMoment('亲手点燃阿尔卑斯木屋壁炉');
        this.renderCabinExplore();
      } else {
        this.cb.onSound?.('glint');
        this.cabinSpeech = '火烧得挺旺，烤得小红猪都犯困了。';
        this.updateCabinSpeech();
      }
    });

    // Window toggle
    this.root.querySelector('#cabinWinBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onSound?.('christmas');
      this.windowOpen = !this.windowOpen;
      this.cabinSpeech = this.windowOpen
        ? '推开木窗，外头雪山空气真清凉，几片雪花飘进来了。'
        : '关上窗，屋里马上又暖烘烘的。';
      this.renderCabinExplore();
    });

    // Bells
    this.root.querySelector('#cabinBellsBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onSound?.('christmas');
      this.cabinSpeech = '叮当两声，圣诞铜铃挺清脆。';
      this.updateCabinSpeech();
    });

    // Piggy
    this.root.querySelector('#cabinPiggyBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onSound?.('boing');
      this.cabinSpeech = '小红猪在壁炉地毯上打了个滚，一副不打算走了的样子。';
      this.updateCabinSpeech();
    });

    // Drag & Drop + Tap-to-place keepsakes!
    this.bindKeepsakeDragAndTap(dropZone, keepsakes);

    this.root.querySelector('#cabinNextBtn')?.addEventListener('click', () => {
      this.progress.cabinPlacementsDone = true;
      this.cb.onProgressChange({ cabinPlacementsDone: true });
      this.subStep = 'callbacks_awards';
      this.render();
    });
  }

  private updateCabinSpeech(): void {
    const el = this.root.querySelector('.v4-cabin-line');
    if (el) el.textContent = this.cabinSpeech;
  }

  private placeKeepsakeAt(id: CabinPlacement['id'], label: string, clientX: number, clientY: number, zone: HTMLElement): void {
    const rect = zone.getBoundingClientRect();
    const xPct = Math.max(10, Math.min(90, ((clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(20, Math.min(76, ((clientY - rect.top) / rect.height) * 100));
    const idx = this.placements.findIndex((p) => p.id === id);
    const entry: CabinPlacement = { id, label, xPct, yPct };
    if (idx >= 0) this.placements[idx] = entry;
    else this.placements.push(entry);

    this.selectedKeepsakeId = null;
    this.cb.onSound?.('stamp');
    this.cb.onPlacementsSaved(structuredClone(this.placements));
    this.cabinSpeech = `「${label}」摆好啦！这个位置会永久存进你的圣诞小世界。`;
    this.renderCabinExplore();
  }

  private bindKeepsakeDragAndTap(zone: HTMLElement, keepsakes: KeepsakeItem[]): void {
    // 1. Tap-to-select from tray, then tap anywhere in room; OR press-and-drag directly from tray into room!
    this.root.querySelectorAll('[data-tray-id]').forEach((btn) => {
      const id = (btn as HTMLElement).dataset.trayId as CabinPlacement['id'];
      const item = keepsakes.find((k) => k.id === id)!;

      let ghost: HTMLElement | null = null;
      let startX = 0;
      let startY = 0;
      let moved = false;

      btn.addEventListener('pointerdown', (e) => {
        const pe = e as PointerEvent;
        startX = pe.clientX;
        startY = pe.clientY;
        moved = false;

        const onMove = (me: PointerEvent) => {
          if (Math.hypot(me.clientX - startX, me.clientY - startY) > 10) {
            moved = true;
            if (!ghost) {
              ghost = document.createElement('div');
              ghost.className = 'v4-drag-ghost';
              ghost.innerHTML = item.imgUrl
                ? `<img src="${item.imgUrl}" alt="" />`
                : `<span>${item.icon}</span>`;
              document.body.appendChild(ghost);
            }
            ghost.style.left = `${me.clientX}px`;
            ghost.style.top = `${me.clientY}px`;
          }
        };

        const onUp = (ue: PointerEvent) => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          if (ghost) {
            ghost.remove();
            ghost = null;
          }
          if (moved) {
            const rect = zone.getBoundingClientRect();
            if (ue.clientY >= rect.top && ue.clientY <= rect.bottom && ue.clientX >= rect.left && ue.clientX <= rect.right) {
              this.placeKeepsakeAt(item.id, item.label, ue.clientX, ue.clientY, zone);
            }
          } else {
            this.selectedKeepsakeId = this.selectedKeepsakeId === item.id ? null : item.id;
            this.cabinSpeech = this.selectedKeepsakeId
              ? `已选中「${item.label}」——点一下上面木屋墙面或架子就能摆上去！`
              : '拖动或点选下方纪念品，摆进木屋里。';
            this.renderCabinExplore();
          }
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      });
    });

    // 2. Tap room while item selected -> place it right there!
    zone.addEventListener('click', (e) => {
      if (!this.selectedKeepsakeId) return;
      const item = keepsakes.find((k) => k.id === this.selectedKeepsakeId);
      if (item) {
        this.placeKeepsakeAt(item.id, item.label, e.clientX, e.clientY, zone);
      }
    });

    // 3. Re-drag already placed items freely!
    zone.querySelectorAll('[data-placed-id]').forEach((el) => {
      const id = (el as HTMLElement).dataset.placedId as CabinPlacement['id'];
      const item = keepsakes.find((k) => k.id === id);
      if (!item) return;

      el.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        const onMove = (me: PointerEvent) => {
          const rect = zone.getBoundingClientRect();
          const xPct = Math.max(10, Math.min(90, ((me.clientX - rect.left) / rect.width) * 100));
          const yPct = Math.max(20, Math.min(76, ((me.clientY - rect.top) / rect.height) * 100));
          (el as HTMLElement).style.left = `${xPct.toFixed(1)}%`;
          (el as HTMLElement).style.top = `${yPct.toFixed(1)}%`;
        };
        const onUp = (ue: PointerEvent) => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          this.placeKeepsakeAt(item.id, item.label, ue.clientX, ue.clientY, zone);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    });
  }

  // ==================== 3 & 4: 真实观众返场 + 仙界年度评选 ====================

  private buildRealCallbacks(): Array<{ sender: string; badge: string; text: string; reaction?: string }> {
    const out: Array<{ sender: string; badge: string; text: string; reaction?: string }> = [];
    const seen = new Set<string>();

    for (const rec of this.chronicle.callerRecords) {
      if (seen.has(rec.callerId) || rec.callerId === 'tandaoyou' || rec.callerId === 'tan_blind_test') continue;
      seen.add(rec.callerId);
      if (rec.outcome === 'hit' || rec.outcome === 'partial') {
        out.push({
          sender: rec.name,
          badge: '🚀 返场刷火箭',
          text:
            rec.callerId === 'fish'
              ? '大仙我回来刷火箭啦！今晚第一卦居然真让你算准了，雪山木屋好暖和。'
              : rec.callerId === 'skeptic'
              ? '我阿哲愿赌服输，再补一发圣诞火箭。明年继续来切磋。'
              : '大仙今晚算得真准！圣诞快乐，雪山直播画面太舒服了。',
        });
      } else if (rec.outcome === 'miss') {
        out.push({
          sender: rec.name,
          badge: '💰 讨退俗钱',
          text: `大仙我回来对账了！刚才那卦没算准，按牌子是不是该退我 100 俗钱哈哈？`,
          reaction: '大仙：牌子写的是不准不要钱，可没写不准倒贴钱。行规如此。',
        });
      } else {
        out.push({
          sender: rec.name,
          badge: '🎄 老客返场',
          text: `刚听说大仙飞去阿尔卑斯播最后一场，过来留个圣诞快乐！`,
        });
      }
    }

    if (out.length === 0) {
      out.push(
        {
          sender: '锦鲤转发专业户',
          badge: '🚀 返场刷火箭',
          text: '从直播间一路追到阿尔卑斯木屋，这趟户外圣诞场挺难忘的，圣诞快乐！',
        },
        {
          sender: '两点还不睡',
          badge: '💬 弹幕互动',
          text: '壁炉架上那些纪念品都是今天一路攒回来的吧，真不错。',
        }
      );
    }

    return out.slice(0, 4);
  }

  private computeAnnualAwards(): Array<{ title: string; reason: string }> {
    const awards: Array<{ title: string; reason: string }> = [];
    const hits = this.tan.memory.daxianHits;
    const misses = this.tan.memory.daxianMisses;
    const punish = this.tan.muteCount + this.tan.demoteCount + this.tan.talismanSealCount;

    if (this.stats.redPiggyAvoidedFiveTimes) {
      awards.push({ title: '🏆 完美避开奖', reason: '六选一精准避开小红猪五连空，手气独一档。' });
    } else if (hits >= 2) {
      awards.push({ title: '🏆 真算准了奖', reason: `今晚隔屏盲猜连中 ${hits} 场，连谭道友都服了一半。` });
    } else {
      awards.push({ title: '🏆 嘴硬气场最稳奖', reason: misses > 0 ? '就算偶尔算偏，圆场速度和牌子一样稳。' : '全程淡定控场，松弛感拉满。' });
    }

    if (punish >= 2 || this.tan.customRules.length > 0) {
      awards.push({
        title: '⚖️ 仙界行规执法官',
        reason: this.tan.customRules.length > 0
          ? `亲立新行规「${this.tan.customRules[0]}」，跨国依然有效。`
          : `今晚收拾谭道友 ${punish} 回，榜一全程老实不少。`,
      });
    } else {
      awards.push({
        title: '✈️ 说走就走旅行家',
        reason: '一张亲笔符从直播间飞过洛杉矶、伦敦彩蛋一路落到阿尔卑斯。',
      });
    }

    awards.push({
      title: '🎄 仙界年度最抽象主播',
      reason: '带小红猪坐雪国列车、拿俗钱在瑞士买热红酒，仅此一家。',
    });

    return awards.slice(0, 3);
  }

  private renderCallbacksAndAwards(): void {
    const callbacks = this.buildRealCallbacks();
    const awards = this.computeAnnualAwards();
    this.cb.onAwardsGenerated(awards);
    this.cb.onSound?.('rocket');

    this.root.innerHTML = `
      <div class="v4-cabin-panel-bg">
        <img src="${ASSETS.world.alpsCabinLit || ASSETS.world.alpsNight}" alt="" class="v4-london-bg" />
        <div class="v4-london-scrim"></div>
      </div>

      <div class="v4-cabin-scroll-card">
        <div class="v4-pill-head">
          <span class="v4-act-badge">🎙️ 观众返场 & 仙界年度评选</span>
          <span class="v4-step-tag">真实记录回顾</span>
        </div>

        <div class="v4-cb-section-lbl">💬 直播间老朋友回来冒泡了</div>
        <div class="v4-cb-list">
          ${callbacks
            .map(
              (c) => `
              <div class="v4-cb-card">
                <div class="v4-cb-head"><b>${this.escapeHtml(c.sender)}</b><span>${this.escapeHtml(c.badge)}</span></div>
                <div class="v4-cb-txt">${this.escapeHtml(c.text)}</div>
                ${c.reaction ? `<div class="v4-cb-react">${this.escapeHtml(c.reaction)}</div>` : ''}
              </div>
            `
            )
            .join('')}
        </div>

        <div class="v4-cb-section-lbl">🏅 2026 仙界年度评选颁奖</div>
        <div class="v4-awards-grid">
          ${awards
            .map(
              (a) => `
              <div class="v4-award-card">
                <div class="v4-aw-title">${this.escapeHtml(a.title)}</div>
                <div class="v4-aw-reason">${this.escapeHtml(a.reason)}</div>
              </div>
            `
            )
            .join('')}
        </div>

        <button type="button" class="btn-gold v4-main-cta" id="toCakeBtn">🎂 领完奖 · 谭道友端出圣诞蛋糕</button>
      </div>
    `;

    this.root.querySelector('#toCakeBtn')?.addEventListener('click', () => {
      this.cb.onSound?.('christmas');
      this.progress.cabinCallbacksDone = true;
      this.progress.cabinAwardsDone = true;
      this.cb.onProgressChange({ cabinCallbacksDone: true, cabinAwardsDone: true });
      this.subStep = 'cake';
      this.render();
    });
  }

  // ==================== 5: 免费一对一吃蛋糕（划切 + 分块 + 3 重彩蛋） ====================

  private renderCakePhase(): void {
    const cutDone = this.cakeCuts.length >= 2;
    const allServed = this.cakeGiven.length >= 3;

    this.root.innerHTML = `
      <div class="v4-cabin-panel-bg">
        <img src="${ASSETS.world.alpsCabinLit || ASSETS.world.alpsNight}" alt="" class="v4-london-bg" />
        <div class="v4-london-scrim"></div>
      </div>

      <div class="v4-cabin-scroll-card">
        <div class="v4-pill-head">
          <span class="v4-act-badge">🎂 免费一对一吃蛋糕</span>
          <span class="v4-step-tag">${cutDone ? `已分 ${this.cakeGiven.length}/3 份` : `已划 ${this.cakeCuts.length}/2 刀`}</span>
        </div>

        <div class="v4-cake-stage">
          <canvas width="280" height="210" class="v4-cake-canvas" id="v4CakeCanvas"></canvas>
          ${!cutDone ? '<div class="v4-cake-hint">用手指在蛋糕上划两刀切开</div>' : ''}
        </div>

        <div class="v4-modal-speech">${this.escapeHtml(this.cakeSpeech)}</div>

        ${
          !cutDone
            ? `<button type="button" class="btn-ghost v4-sub-cta" id="quickSliceCakeBtn">🔪 帮我划一刀</button>`
            : `
          <div class="v4-serve-grid">
            <button type="button" class="v4-serve-btn${this.cakeGiven.includes('daxian') ? ' done' : ''}" data-serve="daxian" ${
              this.cakeGiven.includes('daxian') ? 'disabled' : ''
            }>🐰 给大仙一大块${this.cakeGiven.includes('daxian') ? ' ✓' : ''}</button>
            <button type="button" class="v4-serve-btn${this.cakeGiven.includes('tan') ? ' done' : ''}" data-serve="tan" ${
              this.cakeGiven.includes('tan') ? 'disabled' : ''
            }>🍰 给谭道友切一小片${this.cakeGiven.includes('tan') ? ' ✓' : ''}</button>
            <button type="button" class="v4-serve-btn${this.cakeGiven.includes('piggy') ? ' done' : ''}" data-serve="piggy" ${
              this.cakeGiven.includes('piggy') ? 'disabled' : ''
            }>🐷 分给小红猪${this.cakeGiven.includes('piggy') ? ' ✓' : ''}</button>
          </div>
          ${
            !this.cakeFeeCharged
              ? `<button type="button" class="btn-ghost v4-sub-cta" id="cakeFeeBtn">💰 顺手问谭道友收 50 俗钱刀工费</button>`
              : ''
          }
        `
        }

        ${
          allServed
            ? `<button type="button" class="btn-gold v4-main-cta" id="cakeToBalconyBtn">✨ 吃完蛋糕 · 窗外怎么亮起来了？</button>`
            : ''
        }
      </div>
    `;

    const canvas = this.root.querySelector('#v4CakeCanvas') as HTMLCanvasElement;
    this.drawCakeCanvas(canvas);

    // Swipe-to-slice gesture on cake canvas
    let slicing = false;
    let sx = 0;
    let sy = 0;
    canvas.addEventListener('pointerdown', (e) => {
      if (this.cakeCuts.length >= 2) return;
      const r = canvas.getBoundingClientRect();
      sx = ((e.clientX - r.left) / r.width) * canvas.width;
      sy = ((e.clientY - r.top) / r.height) * canvas.height;
      slicing = true;
    });
    canvas.addEventListener('pointerup', (e) => {
      if (!slicing) return;
      slicing = false;
      const r = canvas.getBoundingClientRect();
      const ex = ((e.clientX - r.left) / r.width) * canvas.width;
      const ey = ((e.clientY - r.top) / r.height) * canvas.height;
      if (Math.hypot(ex - sx, ey - sy) >= 24) {
        this.addCakeCut(sx, sy, ex, ey);
      }
    });

    this.root.querySelector('#quickSliceCakeBtn')?.addEventListener('click', () => {
      if (this.cakeCuts.length === 0) {
        this.addCakeCut(76, 46, 204, 152);
      } else {
        this.addCakeCut(204, 46, 76, 152);
      }
    });

    this.root.querySelectorAll('[data-serve]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const who = (btn as HTMLElement).dataset.serve as 'daxian' | 'tan' | 'piggy';
        if (this.cakeGiven.includes(who)) return;
        this.cakeGiven.push(who);
        this.cakeSlicesLeft = Math.max(0, this.cakeSlicesLeft - 1);
        this.cb.onSound?.('stamp');
        this.cb.onCakeShared(this.cakeGiven.length);
        if (who === 'daxian') {
          this.cakeSpeech = '大仙先尝第一口，草莓奶油配壁炉确实不错。';
        } else if (who === 'tan') {
          this.cakeSpeech = '谭道友：给我切这么薄一片，够塞牙缝吗……算了，也挺甜。';
        } else {
          this.cakeSpeech = '刚放盘子里，小红猪一口拱走半块草莓，嘴角全是奶油！';
        }
        if (this.cakeGiven.length >= 3) {
          this.cb.onMoment('阿尔卑斯木屋亲手切分圣诞蛋糕，兑现免费一对一吃蛋糕');
        }
        this.renderCakePhase();
      });
    });

    this.root.querySelector('#cakeFeeBtn')?.addEventListener('click', () => {
      this.cakeFeeCharged = true;
      this.cb.onSound?.('coin');
      this.cb.onAddCoins(50, '切蛋糕额外收取刀工费');
      this.cakeSpeech = '大仙：蛋糕免费，切蛋糕收 50 俗钱刀工费。谭道友：我就知道没这么简单。';
      this.renderCakePhase();
    });

    this.root.querySelector('#cakeToBalconyBtn')?.addEventListener('click', () => {
      this.cb.onSound?.('magic');
      this.progress.cabinCakeDone = true;
      this.cb.onProgressChange({ cabinCakeDone: true });
      this.subStep = 'balcony_cast';
      this.render();
    });
  }

  private addCakeCut(x1: number, y1: number, x2: number, y2: number): void {
    this.cakeCuts.push({ x1, y1, x2, y2 });
    this.cb.onSound?.('wood');
    if (this.cakeCuts.length >= 2) {
      this.cakeSlicesLeft = 4;
      this.cakeSpeech = '切好了！点下方把蛋糕块分给大家尝尝。';
    } else {
      this.cakeSpeech = '第一刀挺利索，再划一刀分成小块！';
    }
    this.renderCakePhase();
  }

  private drawCakeCanvas(canvas: HTMLCanvasElement): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const cx = w * 0.5;
    const cy = h * 0.54;
    ctx.clearRect(0, 0, w, h);

    // Warm candlelight ambiance behind cake
    const aura = ctx.createRadialGradient(cx, cy - 30, 8, cx, cy, 132);
    aura.addColorStop(0, 'rgba(255, 224, 140, 0.36)');
    aura.addColorStop(0.55, 'rgba(230, 145, 72, 0.14)');
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, w, h);

    // Soft contact shadow on wooden tabletop
    ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 68, 96, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    const drawCuts = () => {
      if (this.cakeCuts.length === 0) return;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy - 12, 74, 34, 0, 0, Math.PI * 2);
      ctx.clip();
      this.cakeCuts.forEach((c) => {
        ctx.strokeStyle = 'rgba(130, 26, 22, 0.78)';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(c.x1, c.y1);
        ctx.lineTo(c.x2, c.y2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 248, 226, 0.92)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(c.x1 + 1.5, c.y1 + 1.5);
        ctx.lineTo(c.x2 + 1.5, c.y2 + 1.5);
        ctx.stroke();
      });
      ctx.restore();
    };

    if (ASSETS.world.cakeWhole) {
      const img = new Image();
      img.onload = () => {
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = aura;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
        ctx.beginPath();
        ctx.ellipse(cx, cy + 68, 96, 22, 0, 0, Math.PI * 2);
        ctx.fill();
        const dh = 192;
        const dw = (img.naturalWidth / Math.max(1, img.naturalHeight)) * dh;
        ctx.drawImage(img, cx - dw * 0.5, cy - dh * 0.52, dw, dh);
        drawCuts();
      };
      img.src = ASSETS.world.cakeWhole;
      if (img.complete && img.naturalWidth > 0) {
        const dh = 192;
        const dw = (img.naturalWidth / Math.max(1, img.naturalHeight)) * dh;
        ctx.drawImage(img, cx - dw * 0.5, cy - dh * 0.52, dw, dh);
        drawCuts();
      }
      return;
    }

    drawCuts();
  }

  // ==================== 6: 最后一次施法 · 持符走向雪夜露台 ====================

  private renderBalconyCast(): void {
    const talUrl =
      this.chronicle.drawnTalismans[this.chronicle.drawnTalismans.length - 1]?.dataUrl ||
      this.stats.latestTalismanUrl ||
      null;

    this.root.innerHTML = `
      <div class="v4-cabin-panel-bg">
        <img src="${ASSETS.world.alpsNight}" alt="阿尔卑斯星夜" class="v4-london-bg" />
        <div class="v4-london-scrim"></div>
      </div>

      <div class="v4-cabin-scroll-card v4-balcony-card">
        <div class="v4-pill-head">
          <span class="v4-act-badge">✨ 第四幕尾声 · 最后一次施法</span>
          <span class="v4-step-tag">前往雪夜露台</span>
        </div>

        <div class="v4-balcony-glow-wrap">
          ${
            talUrl
              ? `<img src="${talUrl}" alt="发光的亲笔符" class="v4-balcony-talisman" />`
              : `<div class="v4-balcony-orb">✨</div>`
          }
        </div>

        <div class="v4-dialogue-stack">
          <div class="v4-line tan"><b>谭道友：</b>等等，你看窗外，满天星光怎么往这边聚过来了？</div>
          <div class="v4-line host"><b>大仙：</b>桌上的符在发亮。拿出去，看看今晚最后一场戏。</div>
        </div>

        <button type="button" class="btn-gold v4-main-cta" id="balconyGoParticlesBtn">🌌 持符走向雪夜露台 · 开启圣诞奇迹</button>
      </div>
    `;

    this.root.querySelector('#balconyGoParticlesBtn')?.addEventListener('click', () => {
      this.cb.onSound?.('magic');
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
    this.root.remove();
  }
}
