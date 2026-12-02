import { BroadcastChronicle, JourneyPostcard, JourneyState, TanState } from '../types';
import {
  ChristmasParticleEngine,
  ParticleMorphMode,
  TreeMemoryOrnament,
} from '../engine/christmasParticles';

type AlpsStage =
  | 'fake_signoff'
  | 'tribunal'
  | 'reversal'
  | 'nature_magic'
  | 'talisman_dissolve'
  | 'particle_climax'
  | 'quiet_bloom';

interface WildflowerBloom {
  x: number;
  y: number;
  maxSize: number;
  progress: number;
  kind: 'edelweiss' | 'buttercup' | 'crocus';
  angle: number;
  petals: number;
}

interface FloatingPetal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  size: number;
  color: string;
  alpha: number;
}

interface SnowSwirlPoint {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  hue: string;
}

interface MeltSpot {
  x: number;
  y: number;
  r: number;
  targetR: number;
}

/**
 * Act 10: Complete 11-Step Alps Grand Finale Director Overlay.
 * Emotional arc: Absurd Comedy -> Role-Reversal -> Direct Nature Magic ->
 * Hand-Drawn Talisman Dissolves into 3D Christmas Tree -> Real Ornaments & Constellation ->
 * Historical Callers Return -> Quiet Fade-Out -> Interactive Snow Night to Alpine Spring Bloom!
 */
export class AlpsFinaleDirectorOverlay {
  private root: HTMLElement;
  private state: JourneyState;
  private tan: TanState;
  private chronicle: BroadcastChronicle;
  private stage: AlpsStage = 'fake_signoff';
  private timers: number[] = [];
  private unbindListeners: Array<() => void> = [];
  private rafId = 0;
  private destroyed = false;

  // Stage-specific interactive state
  private tribunalVerdict = '';
  private reversalMode: 'choose' | 'quiz_tan' | 'hide_piggy' = 'choose';
  private reversalDone = false;
  private quizPromptText = '';
  private quizTanGuess = '';
  private quizTanExcuse = '';
  private hidePiggyTarget = -1;
  private hidePiggyOpened: number[] = [];
  private hidePiggyStatus = '';
  private hidePiggyRunning = false;

  // Stage 3: Nature Magic Canvas
  private magicCanvas: HTMLCanvasElement | null = null;
  private magicCtx: CanvasRenderingContext2D | null = null;
  private magicCharge = 0;
  private auroraWavePhase = 0;
  private auroraBend = 0;
  private moonPulse = 0;
  private magicParticles: SnowSwirlPoint[] = [];
  private magicDragActive = false;

  // Stage 4-6: 3D Christmas Particle Engine
  private particleEngine: ChristmasParticleEngine | null = null;
  private selectedOrnament: TreeMemoryOrnament | null = null;
  private callerReturnShown = false;
  private seenModes = new Set<ParticleMorphMode>(['tree']);

  // Stage 7-8: Continuous Snow Night -> Alpine Spring Bloom Canvas
  private bloomCanvas: HTMLCanvasElement | null = null;
  private bloomCtx: CanvasRenderingContext2D | null = null;
  private nightImg: HTMLImageElement | null = null;
  private bloomImg: HTMLImageElement | null = null;
  private dawnProgress = 0;
  private targetDawn = 0;
  private quietFadeDone = false;
  private flowers: WildflowerBloom[] = [];
  private petals: FloatingPetal[] = [];
  private meltSpots: MeltSpot[] = [];
  private bloomPtrDown = false;
  private bloomLastY = 0;
  private bloomCompleteShown = false;

  public onSound?: (
    sfx: 'magic' | 'christmas' | 'glint' | 'speak' | 'wood' | 'pig_win' | 'pig_miss' | 'stamp'
  ) => void;
  public onChat?: (sender: string, text: string, isTan?: boolean) => void;
  public onChronicleMoment?: (moment: string, extraRule?: string) => void;
  public onComplete?: (
    state: JourneyState,
    tribunalVerdict: string,
    reversalMode: 'quiz_tan' | 'hide_piggy'
  ) => void;

  constructor(
    container: HTMLElement,
    state: JourneyState,
    tan: TanState,
    chronicle: BroadcastChronicle
  ) {
    this.state = structuredClone(state);
    this.tan = structuredClone(tan);
    this.chronicle = structuredClone(chronicle);

    this.root = document.createElement('div');
    this.root.className = 'alps-finale-overlay';
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    container.appendChild(this.root);

    this.preloadAlpsImages();
    this.renderStage();
  }

  public destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    this.timers.forEach((t) => clearTimeout(t));
    this.timers = [];
    this.unbindListeners.forEach((fn) => fn());
    this.unbindListeners = [];
    this.particleEngine?.destroy();
    this.particleEngine = null;
    this.root.remove();
  }

  private schedule(ms: number, fn: () => void): void {
    const id = window.setTimeout(() => {
      if (!this.destroyed) fn();
    }, ms);
    this.timers.push(id);
  }

  private preloadAlpsImages(): void {
    const load = (src: string, assign: (im: HTMLImageElement) => void) => {
      const im = new Image();
      im.onload = () => assign(im);
      im.src = src;
    };
    load('./assets/journey_alps.jpg', (im) => {
      this.nightImg = im;
    });
    load('./assets/journey_alps_bloom.jpg', (im) => {
      this.bloomImg = im;
    });
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  private cleanupStageLoops(): void {
    cancelAnimationFrame(this.rafId);
    this.rafId = 0;
    if (this.stage !== 'talisman_dissolve' && this.stage !== 'particle_climax') {
      this.particleEngine?.destroy();
      this.particleEngine = null;
    }
  }

  private renderStage(): void {
    this.cleanupStageLoops();

    if (this.stage === 'fake_signoff') {
      this.renderFakeSignOff();
    } else if (this.stage === 'tribunal') {
      this.renderTribunal();
    } else if (this.stage === 'reversal') {
      this.renderReversal();
    } else if (this.stage === 'nature_magic') {
      this.renderNatureMagic();
    } else if (this.stage === 'talisman_dissolve') {
      this.renderTalismanDissolve();
    } else if (this.stage === 'particle_climax') {
      this.renderParticleClimax();
    } else if (this.stage === 'quiet_bloom') {
      this.renderQuietBloom();
    }
  }

  // ==================== STEP 1: FAKE SIGN-OFF & TAN VIOLATION TRIBUNAL ====================

  private renderFakeSignOff(): void {
    this.onSound?.('speak');
    this.root.innerHTML = `
      <div class="alps-stage" data-alps-stage="fake_signoff">
        <img src="./assets/journey_alps.jpg" alt="阿尔卑斯雪山" class="alps-bg-img dimmed" />
        <div class="alps-scrim"></div>
        <div class="alps-center-card fake-signoff-card">
          <div class="alps-pill">🏔️ 瑞士 · 阿尔卑斯雪山露台</div>
          <h2 class="alps-title">🎬 好了各位，本场圣诞特别直播到此结束！</h2>
          <p class="alps-sub">
            感谢收看《笑死了大仙 · 2026 圣诞特别场》，现在由榜一场控谭道友为您切断信号，明年见——
          </p>
          <div class="alps-fake-stamp" id="fakeInterruptStamp">
            🚨 等等！！下播前还有一笔总账没算！！
          </div>
          <button type="button" class="btn-gold alps-main-btn" id="openTribunalBtn">
            ⚖️ 拍案叫停！展开谭道友今晚违规总账
          </button>
        </div>
      </div>
    `;

    this.schedule(850, () => {
      this.onSound?.('stamp');
      this.root.querySelector('#fakeInterruptStamp')?.classList.add('show');
    });

    this.root.querySelector('#openTribunalBtn')?.addEventListener('click', () => {
      this.onSound?.('wood');
      this.stage = 'tribunal';
      this.renderStage();
    });
  }

  private renderTribunal(): void {
    const t = this.tan;
    const c = this.chronicle;
    const rows: Array<{ icon: string; label: string; value: string }> = [];

    if (t.violations > 0) {
      rows.push({ icon: '🚨', label: '今晚拆台/违规次数', value: `${t.violations} 次` });
    }
    if (t.muteCount > 0) {
      rows.push({ icon: '🔇', label: '喜提大仙禁言套餐', value: `${t.muteCount} 回` });
    }
    if (t.demoteCount > 0) {
      rows.push({ icon: '⬇️', label: '被撤房管记录', value: `${t.demoteCount} 次` });
    }
    if (t.talismanSealCount > 0) {
      rows.push({ icon: '📜', label: '被亲笔灵符贴脑门', value: `${t.talismanSealCount} 张` });
    }
    if (t.kickCount > 0) {
      rows.push({ icon: '👢', label: '被请下连麦席', value: `${t.kickCount} 次` });
    }
    if (c.rulesCreated.length > 0) {
      rows.push({
        icon: '📜',
        label: '大仙今晚亲立行规',
        value: `「${c.rulesCreated[0]}」`,
      });
    }
    if (c.piggyRecords.some((p) => p.avoidedFive)) {
      rows.push({
        icon: '🐷',
        label: '翻旧账黑历史记录',
        value: '当众狂笑“六选五避开小红猪”',
      });
    }
    if (rows.length === 0) {
      rows.push({
        icon: '😇',
        label: '今晚乖巧表现',
        value: '居然全程老实当场控，没敢在大仙眼皮下造次！',
      });
    }

    const decided = Boolean(this.tribunalVerdict);

    this.root.innerHTML = `
      <div class="alps-stage" data-alps-stage="tribunal">
        <img src="./assets/journey_alps.jpg" alt="阿尔卑斯雪山" class="alps-bg-img dimmed" />
        <div class="alps-scrim"></div>
        <div class="alps-top-hud">
          <span class="alps-step-badge">🏔️ 阿尔卑斯终章 1/5 · 假下播大审判</span>
          <span class="alps-live-pill">🔴 88.8w 围观审判</span>
        </div>

        <div class="alps-center-card tribunal-card">
          <div class="alps-host-row">
            <img src="./assets/daxian_avatar.jpg" alt="笑死了大仙" class="alps-mini-avatar" />
            <div>
              <div class="alps-card-kicker">⚖️ 2026 圣诞夜 · 谭道友真实总账</div>
              <div class="alps-card-quote">“想趁着切镜头偷偷下播？先看看今晚你的真实案底！”</div>
            </div>
          </div>

          <div class="tribunal-ledger">
            ${rows
              .map(
                (r) => `
              <div class="tribunal-row">
                <span>${r.icon} ${this.escapeHtml(r.label)}</span>
                <b>${this.escapeHtml(r.value)}</b>
              </div>
            `
              )
              .join('')}
          </div>

          ${
            !decided
              ? `
            <div class="tribunal-prompt">请笑死了大仙当众拍板终审判决：</div>
            <div class="tribunal-btn-grid">
              <button type="button" class="alps-choice-btn" data-verdict="strict">
                ⚖️ 从严记入 2027 账本
              </button>
              <button type="button" class="alps-choice-btn" data-verdict="amnesty">
                🎁 圣诞特赦放他一马
              </button>
              <button type="button" class="alps-choice-btn" data-verdict="next_year_mod">
                🎙️ 罚他明年继续当免费场控
              </button>
            </div>
          `
              : `
            <div class="tribunal-verdict-box">
              <div class="tv-stamp">✅ 大仙裁决：${this.escapeHtml(this.tribunalVerdict)}</div>
              <div class="tv-tan-reply">
                <b>谭道友：</b>${
                  this.tribunalVerdict.includes('特赦')
                    ? '哇大仙圣诞夜格局太大了！！不过既然我都认罚了，敢不敢反过来让我当一回大仙、给你出招或者接受你的反杀考题？😏'
                    : '行行行我认领终审裁决！但今晚一直是我考大仙，下播前总得让大仙反杀考我一回，才算公平吧？！😂'
                }
              </div>
              <button type="button" class="btn-gold alps-main-btn" id="toReversalBtn">
                🎭 反客为主！亲自考考谭道友
              </button>
            </div>
          `
          }
        </div>
      </div>
    `;

    this.root.querySelectorAll('[data-verdict]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const v = (btn as HTMLElement).dataset.verdict;
        if (v === 'strict') {
          this.tribunalVerdict = '从严加记 2027 一笔，明年双倍补齐';
        } else if (v === 'amnesty') {
          this.tribunalVerdict = '看在圣诞雪夜份上特赦放过一回';
        } else {
          this.tribunalVerdict = '罚他明年圣诞继续免费当全职场控';
        }
        this.onSound?.('stamp');
        this.onChronicleMoment?.(`阿尔卑斯雪山审判谭道友：${this.tribunalVerdict}`);
        this.onChat?.('雪山弹幕', `哈哈哈哈大仙终审判决：「${this.tribunalVerdict}」！大快人心！`, false);
        this.renderTribunal();
      });
    });

    this.root.querySelector('#toReversalBtn')?.addEventListener('click', () => {
      this.onSound?.('magic');
      this.stage = 'reversal';
      this.renderStage();
    });
  }

  // ==================== STEP 2: ROLE-REVERSAL CHALLENGE (TWO-WAY CHOICE) ====================

  private renderReversal(): void {
    this.root.innerHTML = `
      <div class="alps-stage" data-alps-stage="reversal">
        <img src="./assets/journey_alps.jpg" alt="阿尔卑斯雪山" class="alps-bg-img dimmed" />
        <div class="alps-scrim"></div>
        <div class="alps-top-hud">
          <span class="alps-step-badge">🏔️ 阿尔卑斯终章 2/5 · 反杀谭道友</span>
          <span class="alps-live-pill">🎭 攻守易形</span>
        </div>

        <div class="alps-center-card reversal-card">
          <div class="alps-card-kicker">🎭 攻守易形 · 今晚轮到大仙出题整谭道友！</div>
          ${
            this.reversalMode === 'choose'
              ? `
            <p class="alps-sub">
              前面都是别人考大仙，现在雪山露台攻守易形！选一个反杀整蛊模式，看看谭道友有多能嘴硬：
            </p>
            <div class="reversal-mode-grid">
              <button type="button" class="reversal-mode-btn" data-rmode="quiz_tan">
                <div class="rm-icon">🔮</div>
                <div class="rm-title">大仙出盲猜题考谭道友</div>
                <div class="rm-desc">你随便出题让他猜，看他一本正经全猜歪还疯狂找借口！</div>
              </button>
              <button type="button" class="reversal-mode-btn" data-rmode="hide_piggy">
                <div class="rm-icon">🐷</div>
                <div class="rm-title">大仙亲手藏小红猪</div>
                <div class="rm-desc">你把小红猪藏进 6 个盲盒之一，围观谭道友反向欧皇精准避开！</div>
              </button>
            </div>
          `
              : this.reversalMode === 'quiz_tan'
              ? this.buildQuizTanHtml()
              : this.buildHidePiggyHtml()
          }
        </div>
      </div>
    `;

    this.root.querySelectorAll('[data-rmode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const m = (btn as HTMLElement).dataset.rmode as 'quiz_tan' | 'hide_piggy';
        this.reversalMode = m;
        this.onSound?.('speak');
        this.renderReversal();
      });
    });

    if (this.reversalMode === 'quiz_tan') {
      this.bindQuizTanEvents();
    } else if (this.reversalMode === 'hide_piggy') {
      this.bindHidePiggyEvents();
    }

    this.root.querySelector('#switchReversalBtn')?.addEventListener('click', () => {
      this.reversalMode = this.reversalMode === 'quiz_tan' ? 'hide_piggy' : 'quiz_tan';
      this.renderReversal();
    });

    this.root.querySelector('#toNatureMagicBtn')?.addEventListener('click', () => {
      this.onSound?.('magic');
      this.stage = 'nature_magic';
      this.renderStage();
    });
  }

  private buildQuizTanHtml(): string {
    const presets = [
      '猜猜本大仙现在最想吃什么宵夜？',
      '猜猜我左手还是右手藏着圣诞元宝？',
      '猜猜我心里默念了哪只动物？',
    ];
    return `
      <p class="alps-sub">大仙随便给谭道友出一道盲猜题（点快捷题或自己打字）：</p>
      <div class="quiz-preset-row">
        ${presets
          .map(
            (q) =>
              `<button type="button" class="quiz-chip" data-qpreset="${this.escapeHtml(q)}">${this.escapeHtml(
                q
              )}</button>`
          )
          .join('')}
      </div>
      <div class="quiz-input-row">
        <input id="tanQuizInput" type="text" maxlength="40" placeholder="输入你想考谭道友的题目..." value="${this.escapeHtml(
          this.quizPromptText
        )}" />
        <button type="button" class="btn-gold quiz-submit-btn" id="submitTanQuizBtn">考他！</button>
      </div>
      ${
        this.quizTanGuess
          ? `
        <div class="quiz-result-box">
          <div class="qr-line"><b>🎙️ 谭道友装神弄鬼掐指一算：</b>${this.escapeHtml(this.quizTanGuess)}</div>
          <div class="qr-line miss"><b>❌ 惨烈翻车后疯狂嘴硬：</b>${this.escapeHtml(this.quizTanExcuse)}</div>
          <div class="qr-danmaku">💬 雪山公屏：哈哈哈哈天道好轮回！！榜一嘴硬台词全跟大仙学的！！</div>
        </div>
      `
          : ''
      }
      <div class="reversal-footer-btns">
        <button type="button" class="alps-ghost-btn" id="switchReversalBtn">🐷 顺便试试藏小红猪</button>
        ${
          this.reversalDone
            ? `<button type="button" class="btn-gold alps-main-btn" id="toNatureMagicBtn">🌌 玩够了 · 抬头看阿尔卑斯雪夜</button>`
            : ''
        }
      </div>
    `;
  }

  private bindQuizTanEvents(): void {
    const runQuiz = (prompt: string) => {
      const q = prompt.trim() || '猜猜本大仙现在最想吃什么？';
      this.quizPromptText = q;
      if (/吃|宵夜|喝|点|奶茶|饺子/.test(q)) {
        this.quizTanGuess = '哼小菜一碟！按雪山风向推算，大仙此刻肯定最想吃……一碗凉拌折耳根配冰美式！绝对错不了！';
        this.quizTanExcuse =
          '啊？？完全不对？！那肯定是雪山海拔太高把馋虫信号折射偏了！这把属于大气干扰不算我输！';
      } else if (/左手|右手|哪只手/.test(q)) {
        this.quizTanGuess = '我用量子力学精密计算过了——肯定在你的第三只手……不是，绝对在左手！百分百锁定左手！';
        this.quizTanExcuse =
          '诶你手速太快偷换了吧！！这叫“薛定谔的圣诞元宝”，掀开前其实在左手，看一眼就量子坍缩到右手了！';
      } else if (/动物|猫|狗|兔|猪/.test(q)) {
        this.quizTanGuess = '不用想，大仙心里默念的一定是一只正在滑雪的霸王龙！极具仙气！';
        this.quizTanExcuse =
          '离谱？哪离谱了！霸王龙四舍五入也算史前大兔子嘛！这叫玄学通感，不准笑我！！';
      } else {
        this.quizTanGuess = `针对「${q}」——本首席测试员夜观星象三秒钟，断定答案一定和“穿棉裤吃火锅顺便中五块钱彩票”有关！`;
        this.quizTanExcuse =
          '完全没沾边？？咳咳，大仙你刚才心里肯定偷偷改剧本了！原来当大仙嘴硬的感觉这么爽哈哈哈哈！';
      }
      this.reversalDone = true;
      this.onSound?.('pig_miss');
      this.onChronicleMoment?.(`雪山反杀出题考倒谭道友：「${q}」`);
      this.onChat?.('谭道友', this.quizTanExcuse, true);
      this.renderReversal();
    };

    this.root.querySelectorAll('[data-qpreset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        runQuiz((btn as HTMLElement).dataset.qpreset || '');
      });
    });

    this.root.querySelector('#submitTanQuizBtn')?.addEventListener('click', () => {
      const inp = this.root.querySelector('#tanQuizInput') as HTMLInputElement | null;
      runQuiz(inp?.value || '');
    });
  }

  private buildHidePiggyHtml(): string {
    const boxes = [0, 1, 2, 3, 4, 5];
    const decoys = ['🎧 摸鱼猪', '🍠 干饭猪', '🌙 熬夜猪', '📸 自拍猪', '🫓 画饼猪'];
    return `
      <p class="alps-sub">
        ${
          this.hidePiggyTarget < 0
            ? '大仙点选 1 个红金盲盒，亲自把【小红猪】藏进去，然后围观谭道友挨个开盒！'
            : this.hidePiggyStatus || '小红猪藏好啦！围观谭道友表演反向欧皇！'
        }
      </p>
      <div class="hide-piggy-grid">
        ${boxes
          .map((idx) => {
            const isTarget = idx === this.hidePiggyTarget;
            const opened = this.hidePiggyOpened.includes(idx);
            const openPos = this.hidePiggyOpened.indexOf(idx);
            let label = `🎁 ${idx + 1} 号盒`;
            let cls = 'hp-box closed';
            if (opened) {
              if (isTarget) {
                label = '🐷 小红猪！';
                cls = 'hp-box opened target';
              } else {
                label = decoys[openPos % decoys.length];
                cls = 'hp-box opened decoy';
              }
            } else if (isTarget) {
              label = `🤫 已藏小红猪`;
              cls = 'hp-box closed secret-set';
            }
            return `<button type="button" class="${cls}" data-hp-idx="${idx}" ${
              this.hidePiggyTarget >= 0 ? 'disabled' : ''
            }>${label}</button>`;
          })
          .join('')}
      </div>
      <div class="reversal-footer-btns">
        <button type="button" class="alps-ghost-btn" id="switchReversalBtn">🔮 顺便试试出题考他</button>
        ${
          this.reversalDone
            ? `<button type="button" class="btn-gold alps-main-btn" id="toNatureMagicBtn">🌌 玩够了 · 抬头看阿尔卑斯雪夜</button>`
            : ''
        }
      </div>
    `;
  }

  private bindHidePiggyEvents(): void {
    if (this.hidePiggyTarget >= 0) return;
    this.root.querySelectorAll('[data-hp-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.hidePiggyRunning) return;
        const idx = Number((btn as HTMLElement).dataset.hpIdx);
        this.hidePiggyTarget = idx;
        this.hidePiggyOpened = [];
        this.hidePiggyRunning = true;
        this.hidePiggyStatus = `你偷偷把小红猪藏进了 ${idx + 1} 号盒！谭道友摩拳擦掌走过来了……`;
        this.onSound?.('stamp');
        this.renderReversal();

        // Build opening sequence where Tan hilariously dodges the Red Piggy 5 times in a row!
        const decoys = [0, 1, 2, 3, 4, 5].filter((n) => n !== idx);
        for (let i = decoys.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [decoys[i], decoys[j]] = [decoys[j], decoys[i]];
        }
        const openOrder = [...decoys, idx];
        const lines = [
          '谭道友：看我一发入魂——诶？？怎么是摸鱼猪？！',
          '谭道友：热身而已！第二盒必中——卧槽干饭猪？！大仙你是不是施法了！',
          '谭道友：三连空？？不可能绝对不可能！！',
          '谭道友：四连精准避开……我手开始抖了救命啊！！😂',
          '谭道友：五连绝世全空！！我终于懂了当年大仙六选五避开小红猪是什么痛！！',
          '谭道友：哈哈哈哈最后这盒终于是小红猪了！行，今晚我心服口服认栽！🐷✨',
        ];

        openOrder.forEach((boxIdx, step) => {
          this.schedule(650 + step * 720, () => {
            this.hidePiggyOpened.push(boxIdx);
            this.hidePiggyStatus = lines[step] || '';
            if (step === openOrder.length - 1) {
              this.hidePiggyRunning = false;
              this.reversalDone = true;
              this.onSound?.('pig_win');
              this.onChronicleMoment?.('雪山亲手藏小红猪，围观谭道友五连精准避开破防');
              this.onChat?.('谭道友', '我服了大仙！六选五精准避开小红猪的玄学诅咒居然传到我身上了😂', true);
            } else {
              this.onSound?.('pig_miss');
            }
            this.renderReversal();
          });
        });
      });
    });
  }

  // ==================== STEP 3: TRUE NATURE MAGIC (DIRECT TOUCH AURORA & SNOW) ====================

  private renderNatureMagic(): void {
    this.magicCharge = 0;
    this.magicParticles = [];
    this.root.innerHTML = `
      <div class="alps-stage" data-alps-stage="nature_magic">
        <img src="./assets/journey_alps.jpg" alt="阿尔卑斯雪夜" class="alps-bg-img" />
        <canvas class="alps-fx-canvas" id="alpsMagicCanvas"></canvas>
        <div class="alps-top-hud">
          <span class="alps-step-badge">🏔️ 阿尔卑斯终章 3/5 · 雪夜仙术</span>
          <span class="alps-live-pill">✨ 极光充能 <b id="magicPct">0%</b></span>
        </div>

        <div class="alps-floating-hint" id="magicPromptHint">
          👆 用手指在夜空中轻轻滑动或点击，亲自拨动阿尔卑斯极光与初雪
        </div>

        <div class="alps-bottom-sheet">
          <div class="alps-dialogue-mini">
            <img src="./assets/daxian_avatar.jpg" alt="笑死了大仙" class="alps-mini-avatar sm" />
            <div>
              <b>笑死了大仙：</b>
              <span id="magicLineText">闹完一圈，抬头看看雪山弯月吧——伸手划一下夜空，把今晚的风和极光都叫醒！</span>
            </div>
          </div>
          <div class="alps-progress-track">
            <div class="alps-progress-fill" id="magicFillBar" style="width:0%"></div>
          </div>
          <button type="button" class="btn-gold alps-main-btn hidden" id="summonTalismanBtn">
            📜 极光已醒！唤出你的亲笔灵符
          </button>
        </div>
      </div>
    `;

    this.magicCanvas = this.root.querySelector('#alpsMagicCanvas') as HTMLCanvasElement | null;
    this.magicCtx = this.magicCanvas?.getContext('2d') || null;
    if (this.magicCanvas && this.magicCtx) {
      const resize = () => {
        if (!this.magicCanvas || !this.magicCtx) return;
        const r = this.root.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.magicCanvas.width = Math.round(r.width * dpr);
        this.magicCanvas.height = Math.round(r.height * dpr);
        this.magicCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      };
      resize();

      // Seed ambient alpine snow
      const rect = this.root.getBoundingClientRect();
      for (let i = 0; i < 65; i++) {
        this.magicParticles.push({
          x: Math.random() * rect.width,
          y: Math.random() * rect.height,
          vx: (Math.random() - 0.5) * 18,
          vy: 16 + Math.random() * 28,
          r: 1.5 + Math.random() * 2.8,
          alpha: 0.4 + Math.random() * 0.55,
          hue: i % 4 === 0 ? '#9ef7dc' : '#ffffff',
        });
      }

      const injectTouch = (clientX: number, clientY: number, amount: number) => {
        const b = this.magicCanvas!.getBoundingClientRect();
        const x = clientX - b.left;
        const y = clientY - b.top;
        this.auroraBend = ((x / Math.max(1, b.width)) - 0.5) * 95;
        this.moonPulse = 1;
        this.magicCharge = Math.min(100, this.magicCharge + amount);

        for (let i = 0; i < 12; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 28 + Math.random() * 88;
          this.magicParticles.push({
            x,
            y,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp - 24,
            r: 2.2 + Math.random() * 3.6,
            alpha: 0.95,
            hue: i % 2 === 0 ? '#7fffe0' : '#ffe082',
          });
        }

        const pctEl = this.root.querySelector('#magicPct');
        const fillEl = this.root.querySelector('#magicFillBar') as HTMLElement | null;
        if (pctEl) pctEl.textContent = `${Math.round(this.magicCharge)}%`;
        if (fillEl) fillEl.style.width = `${Math.round(this.magicCharge)}%`;

        if (this.magicCharge >= 100) {
          const btn = this.root.querySelector('#summonTalismanBtn');
          if (btn && btn.classList.contains('hidden')) {
            btn.classList.remove('hidden');
            this.onSound?.('christmas');
            const hint = this.root.querySelector('#magicPromptHint');
            if (hint) hint.textContent = '✨ 整片阿尔卑斯极光都在回应你的指尖！';
            const line = this.root.querySelector('#magicLineText');
            if (line) {
              line.textContent =
                '哇！！极光和弯月全亮透了！把今晚亲手写下的那张灵符唤出来吧！';
            }
          }
        }
      };

      this.magicCanvas.addEventListener('pointerdown', (e) => {
        this.magicDragActive = true;
        this.onSound?.('glint');
        injectTouch(e.clientX, e.clientY, 34);
      });
      this.magicCanvas.addEventListener('pointermove', (e) => {
        if (!this.magicDragActive) return;
        injectTouch(e.clientX, e.clientY, 6);
      });
      const onMagicUp = () => {
        this.magicDragActive = false;
      };
      window.addEventListener('pointerup', onMagicUp);
      this.unbindListeners.push(() => window.removeEventListener('pointerup', onMagicUp));

      let lastT = performance.now();
      const loop = (now: number) => {
        if (this.destroyed || this.stage !== 'nature_magic' || !this.magicCtx || !this.magicCanvas) {
          return;
        }
        const dt = Math.min(0.05, (now - lastT) / 1000);
        lastT = now;
        this.auroraWavePhase += dt;
        this.auroraBend *= 1 - Math.min(1, dt * 1.4);
        this.moonPulse = Math.max(0, this.moonPulse - dt * 1.6);

        const r = this.root.getBoundingClientRect();
        const w = r.width;
        const h = r.height;
        const ctx = this.magicCtx;
        ctx.clearRect(0, 0, w, h);

        // Luminous emerald & gold aurora curtains responding directly to player's touch!
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const power = 0.25 + (this.magicCharge / 100) * 0.75;
        for (let band = 0; band < 3; band++) {
          ctx.beginPath();
          for (let x = 0; x <= w; x += 18) {
            const norm = x / Math.max(1, w);
            const bendInfluence = Math.sin(norm * Math.PI) * this.auroraBend;
            const y =
              h * (0.16 + band * 0.065) +
              Math.sin(x * 0.012 + this.auroraWavePhase * (1.1 + band * 0.35) + band) *
                (26 + power * 24) +
              bendInfluence * (0.65 + band * 0.2);
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          const grad = ctx.createLinearGradient(0, h * 0.1, w, h * 0.35);
          if (band === 0) {
            grad.addColorStop(0, `rgba(92, 245, 210, ${0.14 * power})`);
            grad.addColorStop(0.5, `rgba(110, 255, 224, ${0.34 * power})`);
            grad.addColorStop(1, `rgba(130, 210, 255, ${0.14 * power})`);
          } else if (band === 1) {
            grad.addColorStop(0, `rgba(255, 220, 120, ${0.1 * power})`);
            grad.addColorStop(0.5, `rgba(128, 255, 215, ${0.26 * power})`);
            grad.addColorStop(1, `rgba(255, 200, 110, ${0.14 * power})`);
          } else {
            grad.addColorStop(0, `rgba(165, 130, 255, ${0.1 * power})`);
            grad.addColorStop(0.5, `rgba(255, 232, 160, ${0.22 * power})`);
            grad.addColorStop(1, `rgba(90, 240, 215, ${0.12 * power})`);
          }
          ctx.strokeStyle = grad;
          ctx.lineWidth = 44 - band * 8;
          ctx.lineCap = 'round';
          ctx.stroke();
        }

        // Crescent moon halo shimmer (top-right sky of journey_alps.jpg)
        const mx = w * 0.72;
        const my = h * 0.14;
        const mRad = 65 + this.moonPulse * 48 + (this.magicCharge / 100) * 30;
        const mg = ctx.createRadialGradient(mx, my, 4, mx, my, mRad);
        mg.addColorStop(0, `rgba(255, 250, 220, ${0.35 + this.moonPulse * 0.35})`);
        mg.addColorStop(0.5, `rgba(255, 226, 150, ${0.14 + this.moonPulse * 0.18})`);
        mg.addColorStop(1, 'rgba(255, 226, 150, 0)');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(mx, my, mRad, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Update & render swirling snow + magic sparks
        for (let i = this.magicParticles.length - 1; i >= 0; i--) {
          const p = this.magicParticles[i];
          p.x += (p.vx + this.auroraBend * 0.45) * dt;
          p.y += p.vy * dt;
          if (i >= 65) {
            p.alpha -= dt * 0.9;
            if (p.alpha <= 0) {
              this.magicParticles.splice(i, 1);
              continue;
            }
          } else {
            if (p.y > h + 10) p.y = -10;
            if (p.x > w + 10) p.x = -10;
            if (p.x < -10) p.x = w + 10;
          }
          ctx.save();
          ctx.globalAlpha = Math.max(0, p.alpha);
          ctx.fillStyle = p.hue;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        this.rafId = requestAnimationFrame(loop);
      };
      this.rafId = requestAnimationFrame(loop);
    }

    this.root.querySelector('#summonTalismanBtn')?.addEventListener('click', () => {
      this.onSound?.('magic');
      this.stage = 'talisman_dissolve';
      this.renderStage();
    });
  }

  // ==================== STEP 4: HAND-DRAWN TALISMAN DISSOLVES -> 3D CHRISTMAS TREE ====================

  private renderTalismanDissolve(): void {
    const hasRealTalisman = this.chronicle.drawnTalismans.length > 0;
    const talismanLabel = hasRealTalisman
      ? this.chronicle.drawnTalismans[this.chronicle.drawnTalismans.length - 1].label
      : '平安发大财符';

    this.root.innerHTML = `
      <div class="alps-stage dark-cosmos" data-alps-stage="talisman_dissolve">
        <img src="./assets/journey_alps.jpg" alt="阿尔卑斯星空" class="alps-bg-img cosmic-dim" />
        <canvas class="alps-particle-canvas" id="alpsParticleCanvas"></canvas>

        <div class="alps-top-hud">
          <span class="alps-step-badge">🏔️ 阿尔卑斯终章 4/5 · 亲笔灵符化星光</span>
          <span class="alps-live-pill">📜 ${this.escapeHtml(talismanLabel)}</span>
        </div>

        <div class="alps-bottom-sheet glass-minimal">
          <div class="alps-poetic-cue">
            ${
              hasRealTalisman
                ? '你今晚亲手写下的那张灵符，正悬浮在雪山夜空中——点亮它，让每一笔朱砂化作漫天圣诞树星光！'
                : '雪山夜空映出了大仙的「平安发大财符」——点亮它，让金色笔墨化作漫天圣诞树星光！'
            }
          </div>
          <button type="button" class="btn-gold alps-main-btn pulse-gold" id="dissolveToTreeBtn">
            ✨ 化作 2026 圣诞粒子树
          </button>
        </div>
      </div>
    `;

    const canvas = this.root.querySelector('#alpsParticleCanvas') as HTMLCanvasElement;
    this.particleEngine?.destroy();
    this.particleEngine = new ChristmasParticleEngine(canvas, this.chronicle, 'talisman');
    this.particleEngine.setAuroraBoost(0.7);
    this.particleEngine.start();

    // Allow swipe upward directly on canvas OR clicking the main CTA!
    let swipeStartY = 0;
    const triggerMorph = () => {
      if (this.stage !== 'talisman_dissolve') return;
      this.onSound?.('christmas');
      this.stage = 'particle_climax';
      this.particleEngine?.setMode('tree', 2.1);
      this.mountParticleClimaxHud();
    };

    canvas.addEventListener('pointerdown', (e) => {
      swipeStartY = e.clientY;
    });
    canvas.addEventListener('pointerup', (e) => {
      if (swipeStartY - e.clientY > 45) {
        triggerMorph();
      }
    });

    this.root.querySelector('#dissolveToTreeBtn')?.addEventListener('click', triggerMorph);
  }

  // ==================== STEP 5 & 6: REAL MEMORY ORNAMENTS + 3D MORPHING + CALLERS RETURN ====================

  private renderParticleClimax(): void {
    // Fallback direct mount if navigated straight into particle_climax
    this.root.innerHTML = `
      <div class="alps-stage dark-cosmos" data-alps-stage="particle_climax">
        <img src="./assets/journey_alps.jpg" alt="阿尔卑斯星空" class="alps-bg-img cosmic-dim" />
        <canvas class="alps-particle-canvas" id="alpsParticleCanvas"></canvas>
      </div>
    `;
    const canvas = this.root.querySelector('#alpsParticleCanvas') as HTMLCanvasElement;
    this.particleEngine?.destroy();
    this.particleEngine = new ChristmasParticleEngine(canvas, this.chronicle, 'tree');
    this.particleEngine.setAuroraBoost(0.85);
    this.particleEngine.start();
    this.mountParticleClimaxHud();
  }

  private buildRealCallerReturnLines(): Array<{ sender: string; text: string }> {
    const out: Array<{ sender: string; text: string }> = [];
    const seen = new Set<string>();
    for (const rec of this.chronicle.callerRecords) {
      if (seen.has(rec.callerId)) continue;
      seen.add(rec.callerId);
      if (rec.callerId === 'fish') {
        out.push({
          sender: '小鱼干',
          text: '大仙圣诞快乐！！今晚磨砂镜头第一卦太好笑了，愿 2027 一直顺顺利利！🎄',
        });
      } else if (rec.callerId === 'skeptic') {
        out.push({
          sender: '量子算命学',
          text: '作为理科生我郑重承认：这棵雪山圣诞树和今晚的快乐 100% 科学成立！✨',
        });
      } else if (rec.callerId === 'bicker') {
        out.push({
          sender: '熬夜冠军小王',
          text: '我和室友刚把圣诞橘子一人一半吃完了！祝笑死了大仙圣诞快乐发大财🍊',
        });
      } else if (rec.callerId === 'worker') {
        out.push({
          sender: '打工人小陈',
          text: '沾大仙仙气！！祝大仙 2027 欧气拉满、远离加班天天开心！',
        });
      } else if (rec.callerId === 'traveler') {
        out.push({
          sender: '远行旅人',
          text: '雪山上的星空真美呀，祝大仙新的一年旅途处处见花开！',
        });
      } else if (rec.callerId === 'veteran') {
        out.push({
          sender: '资深老粉',
          text: '从夏天一路看到圣诞夜，笑死了大仙永远是全网最可爱的顶流！❤️',
        });
      }
    }
    out.push({
      sender: '谭道友',
      text: '全网都在阿尔卑斯星空下给你打 Call！快切到【🐰 大仙星座】看看夜空里那只戴眼镜的兔子！',
    });
    return out;
  }

  private mountParticleClimaxHud(): void {
    const stageEl = this.root.querySelector('.alps-stage');
    if (!stageEl) return;
    stageEl.setAttribute('data-alps-stage', 'particle_climax');

    // Remove previous overlay HUD children while keeping the live 3D particle canvas running seamlessly!
    stageEl.querySelectorAll('.alps-top-hud, .alps-bottom-sheet, .alps-ornament-bar, .alps-caller-ribbon, .alps-ornament-popup').forEach((n) => n.remove());

    const ornaments = this.particleEngine?.getOrnaments() || [];

    const hudHtml = document.createElement('div');
    hudHtml.className = 'alps-climax-layer';
    hudHtml.innerHTML = `
      <div class="alps-top-hud">
        <span class="alps-step-badge">🏔️ 终章 5/5 · 今晚真实记忆圣诞树</span>
        <span class="alps-live-pill">🔴 88.8w 共同仰望</span>
      </div>

      <div class="alps-caller-ribbon" id="alpsCallerRibbon"></div>

      <div class="alps-ornament-popup hidden" id="alpsOrnamentPopup"></div>

      <div class="alps-bottom-sheet glass-minimal">
        ${
          ornaments.length > 0
            ? `
          <div class="alps-ornament-hint">✨ 树上挂着你今晚亲历的 ${ornaments.length} 件真实纪念（可拖动旋转 3D / 点击挂件查看）：</div>
          <div class="alps-ornament-chips">
            ${ornaments
              .map(
                (o) =>
                  `<button type="button" class="orn-chip" data-orn-id="${this.escapeHtml(o.id)}">${o.emoji} ${this.escapeHtml(
                    o.title
                  )}</button>`
              )
              .join('')}
          </div>
        `
            : `<div class="alps-ornament-hint">✨ 拖动画面旋转 3D 粒子，切换下方星图形态：</div>`
        }

        <div class="alps-morph-tabs" role="tablist">
          <button type="button" class="morph-tab active" data-morph="tree">🎄 圣诞树</button>
          <button type="button" class="morph-tab" data-morph="galaxy">🌌 旋转星系</button>
          <button type="button" class="morph-tab" data-morph="daxian_constellation">🐰 大仙星座</button>
          <button type="button" class="morph-tab" data-morph="gift">🎁 圣诞礼盒</button>
        </div>

        <button type="button" class="btn-gold alps-main-btn" id="toQuietBloomBtn">
          🌙 静下来，迎接阿尔卑斯雪夜清晨
        </button>
      </div>
    `;
    stageEl.appendChild(hudHtml);

    const showOrnamentDetail = (orn: TreeMemoryOrnament) => {
      this.selectedOrnament = orn;
      this.onSound?.('glint');
      const pop = hudHtml.querySelector('#alpsOrnamentPopup') as HTMLElement | null;
      if (!pop) return;
      pop.classList.remove('hidden');
      pop.innerHTML = `
        <div class="op-head">
          <span>${orn.emoji} ${this.escapeHtml(orn.title)}</span>
          <button type="button" class="op-close" aria-label="关闭">✕</button>
        </div>
        <div class="op-body">${this.escapeHtml(orn.detail)}</div>
      `;
      pop.querySelector('.op-close')?.addEventListener('click', () => {
        pop.classList.add('hidden');
      });
    };

    if (this.particleEngine) {
      this.particleEngine.onOrnamentClick = (orn) => showOrnamentDetail(orn);
    }

    hudHtml.querySelectorAll('[data-orn-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.ornId;
        const found = ornaments.find((o) => o.id === id);
        if (found) showOrnamentDetail(found);
      });
    });

    const triggerCallerReturn = () => {
      if (this.callerReturnShown) return;
      this.callerReturnShown = true;
      const ribbon = hudHtml.querySelector('#alpsCallerRibbon');
      if (!ribbon) return;
      const lines = this.buildRealCallerReturnLines();
      lines.forEach((item, idx) => {
        this.schedule(idx * 900, () => {
          const el = document.createElement('div');
          el.className = 'caller-return-pill';
          el.innerHTML = `<b>${this.escapeHtml(item.sender)}：</b>${this.escapeHtml(item.text)}`;
          ribbon.appendChild(el);
          while (ribbon.children.length > 2) {
            ribbon.firstElementChild?.remove();
          }
          this.onChat?.(item.sender, item.text, item.sender === '谭道友');
        });
      });
    };

    // Start warm real-caller return blessings gently 1.8s after tree blooms
    this.schedule(1800, triggerCallerReturn);

    hudHtml.querySelectorAll('[data-morph]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = (btn as HTMLElement).dataset.morph as ParticleMorphMode;
        this.seenModes.add(mode);
        hudHtml.querySelectorAll('.morph-tab').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.onSound?.(mode === 'daxian_constellation' ? 'christmas' : 'magic');
        this.particleEngine?.setMode(mode, 1.8);
        if (mode === 'galaxy' || mode === 'daxian_constellation') {
          triggerCallerReturn();
        }
      });
    });

    hudHtml.querySelector('#toQuietBloomBtn')?.addEventListener('click', () => {
      // Step 7: Quiet fade-out of HUD before transitioning to Snow Night -> Spring Bloom!
      this.onSound?.('magic');
      hudHtml.classList.add('fading-quiet');
      this.particleEngine?.setOpacity(0.25);
      this.schedule(900, () => {
        this.stage = 'quiet_bloom';
        this.renderStage();
      });
    });
  }

  // ==================== STEP 7 & 8: QUIET FADE-OUT -> CONTINUOUS SNOW NIGHT TO ALPINE BLOOM ====================

  private renderQuietBloom(): void {
    this.dawnProgress = 0;
    this.targetDawn = 0;
    this.quietFadeDone = false;
    this.bloomCompleteShown = false;
    this.flowers = [];
    this.petals = [];
    this.meltSpots = [];

    this.root.innerHTML = `
      <div class="alps-stage quiet-bloom-stage" data-alps-stage="quiet_bloom">
        <canvas class="alps-bloom-canvas" id="alpsBloomCanvas"></canvas>

        <div class="quiet-veil" id="quietVeil">
          <div class="quiet-caption">喧闹慢慢静下来了……<br/>只剩阿尔卑斯的雪、月光，和即将升起的清晨。</div>
        </div>

        <div class="bloom-poetic-overlay hidden" id="bloomPoeticOverlay">
          <div class="bpo-date">2026·06·17  ✦  2026·12·24</div>
          <div class="bpo-main">雪融了，天亮了，阿尔卑斯的花开了。</div>
          <div class="bpo-sub">愿新的一年，雪山明月、花开晚风，都自在如愿。</div>
        </div>

        <div class="bloom-controls hidden" id="bloomControls">
          <div class="bloom-hint-pill" id="bloomHintPill">
            👆 滑动下方日出条或直接轻抚雪地，融雪迎朝阳、点亮高山野花 🌸
          </div>
          <div class="bloom-slider-row">
            <span>🌙 雪夜</span>
            <input type="range" id="dawnSlider" min="0" max="100" value="0" aria-label="日出与花开进度" />
            <span>🌸 花开</span>
          </div>
          <div class="bloom-action-row">
            <button type="button" class="alps-ghost-btn" id="autoDawnBtn">🌅 迎来日出与花开</button>
            <button type="button" class="btn-gold alps-main-btn hidden" id="finishAlpsBtn">
              🎂 回到直播间 · 免费一对一吃蛋糕
            </button>
          </div>
        </div>
      </div>
    `;

    this.bloomCanvas = this.root.querySelector('#alpsBloomCanvas') as HTMLCanvasElement | null;
    this.bloomCtx = this.bloomCanvas?.getContext('2d') || null;

    this.schedule(1150, () => {
      this.quietFadeDone = true;
      this.root.querySelector('#quietVeil')?.classList.add('gone');
      this.root.querySelector('#bloomControls')?.classList.remove('hidden');
    });

    const slider = this.root.querySelector('#dawnSlider') as HTMLInputElement | null;
    const autoBtn = this.root.querySelector('#autoDawnBtn') as HTMLButtonElement | null;
    const finishBtn = this.root.querySelector('#finishAlpsBtn') as HTMLButtonElement | null;

    const spawnFlowerAt = (x: number, y: number) => {
      const kinds: WildflowerBloom['kind'][] = ['edelweiss', 'buttercup', 'crocus'];
      this.flowers.push({
        x,
        y,
        maxSize: 10 + Math.random() * 14,
        progress: 0,
        kind: kinds[Math.floor(Math.random() * kinds.length)],
        angle: Math.random() * Math.PI * 2,
        petals: 5 + Math.floor(Math.random() * 3),
      });
      if (this.flowers.length > 75) this.flowers.shift();

      const cols = ['#fff7d6', '#ffd166', '#ffb5c2', '#d8b4fe', '#ffffff'];
      for (let i = 0; i < 4; i++) {
        this.petals.push({
          x,
          y,
          vx: 16 + Math.random() * 34,
          vy: -14 - Math.random() * 24,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 3.5,
          size: 3.5 + Math.random() * 4.5,
          color: cols[Math.floor(Math.random() * cols.length)],
          alpha: 0.9,
        });
      }
    };

    const revealBloomCompletion = () => {
      if (this.bloomCompleteShown) return;
      this.bloomCompleteShown = true;
      this.onSound?.('christmas');
      this.root.querySelector('#bloomPoeticOverlay')?.classList.remove('hidden');
      finishBtn?.classList.remove('hidden');
      autoBtn?.classList.add('hidden');
      const hint = this.root.querySelector('#bloomHintPill');
      if (hint) hint.textContent = '🌸 轻点花海任意处，还能继续种下更多高山野花～';

      // Auto-sprout a graceful meadow cluster along the lower alpine balcony/hillside
      const r = this.root.getBoundingClientRect();
      for (let i = 0; i < 16; i++) {
        this.schedule(i * 65, () => {
          spawnFlowerAt(
            r.width * (0.08 + Math.random() * 0.84),
            r.height * (0.56 + Math.random() * 0.24)
          );
        });
      }
    };

    slider?.addEventListener('input', () => {
      const v = Number(slider.value) / 100;
      this.targetDawn = v;
      if (v >= 0.84) revealBloomCompletion();
    });

    autoBtn?.addEventListener('click', () => {
      this.onSound?.('magic');
      this.targetDawn = 1;
      if (slider) slider.value = '100';
      this.schedule(1100, revealBloomCompletion);
    });

    finishBtn?.addEventListener('click', () => {
      this.onSound?.('christmas');
      // Record Alps postcard cleanly
      if (!this.state.interactedStops.includes('alps')) {
        this.state.interactedStops.push('alps');
      }
      const alpsCard: JourneyPostcard = {
        stopId: 'alps',
        city: '瑞士 · 阿尔卑斯山巅',
        caption: '在雪山极光下见证灵符化树、雪融花开',
        blessing: '愿雪山明月、花开晚风，在新的一年里一路相伴。',
      };
      if (!this.state.postcards.some((p) => p.stopId === 'alps')) {
        this.state.postcards.push(alpsCard);
      }
      this.state.completed = true;
      this.state.active = false;
      const mode: 'quiz_tan' | 'hide_piggy' =
        this.reversalMode === 'hide_piggy' ? 'hide_piggy' : 'quiz_tan';
      const verdict = this.tribunalVerdict || '圣诞特赦放过一回';
      const finalState = structuredClone(this.state);
      this.destroy();
      this.onComplete?.(finalState, verdict, mode);
    });

    if (this.bloomCanvas && this.bloomCtx) {
      const resize = () => {
        if (!this.bloomCanvas || !this.bloomCtx) return;
        const r = this.root.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.bloomCanvas.width = Math.round(r.width * dpr);
        this.bloomCanvas.height = Math.round(r.height * dpr);
        this.bloomCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      };
      resize();

      this.bloomCanvas.addEventListener('pointerdown', (e) => {
        if (!this.quietFadeDone) return;
        this.bloomPtrDown = true;
        this.bloomLastY = e.clientY;
        const b = this.bloomCanvas!.getBoundingClientRect();
        const x = e.clientX - b.left;
        const y = e.clientY - b.top;
        this.meltSpots.push({ x, y, r: 16, targetR: 135 });
        if (this.meltSpots.length > 18) this.meltSpots.shift();
        this.targetDawn = Math.min(1, Math.max(this.targetDawn, this.targetDawn + 0.14));
        if (slider) slider.value = String(Math.round(this.targetDawn * 100));
        spawnFlowerAt(x, y);
        this.onSound?.('glint');
        if (this.targetDawn >= 0.84) revealBloomCompletion();
      });

      this.bloomCanvas.addEventListener('pointermove', (e) => {
        if (!this.bloomPtrDown || !this.quietFadeDone) return;
        const dy = this.bloomLastY - e.clientY;
        this.bloomLastY = e.clientY;
        if (dy > 0) {
          this.targetDawn = Math.min(1, this.targetDawn + dy * 0.0024);
          if (slider) slider.value = String(Math.round(this.targetDawn * 100));
          if (this.targetDawn >= 0.84) revealBloomCompletion();
        }
        const b = this.bloomCanvas!.getBoundingClientRect();
        const x = e.clientX - b.left;
        const y = e.clientY - b.top;
        if (Math.random() < 0.35) {
          this.meltSpots.push({ x, y, r: 12, targetR: 95 });
          if (this.meltSpots.length > 22) this.meltSpots.shift();
          if (this.dawnProgress > 0.2) spawnFlowerAt(x, y);
        }
      });

      const onBloomUp = () => {
        this.bloomPtrDown = false;
      };
      window.addEventListener('pointerup', onBloomUp);
      this.unbindListeners.push(() => window.removeEventListener('pointerup', onBloomUp));

      let lastT = performance.now();
      const drawCover = (ctx: CanvasRenderingContext2D, im: HTMLImageElement, w: number, h: number) => {
        const scale = Math.max(w / im.width, h / im.height);
        const dw = im.width * scale;
        const dh = im.height * scale;
        const dx = (w - dw) * 0.5;
        const dy = (h - dh) * 0.5;
        ctx.drawImage(im, dx, dy, dw, dh);
      };

      const renderBloomLoop = (now: number) => {
        if (this.destroyed || this.stage !== 'quiet_bloom' || !this.bloomCtx || !this.bloomCanvas) {
          return;
        }
        const dt = Math.min(0.05, (now - lastT) / 1000);
        lastT = now;

        this.dawnProgress += (this.targetDawn - this.dawnProgress) * Math.min(1, dt * 3.2);

        const r = this.root.getBoundingClientRect();
        const w = r.width;
        const h = r.height;
        const ctx = this.bloomCtx;
        ctx.clearRect(0, 0, w, h);

        // 1. Base pixel-aligned starry Alps snow night
        if (this.nightImg) {
          drawCover(ctx, this.nightImg, w, h);
        } else {
          ctx.fillStyle = '#0c162b';
          ctx.fillRect(0, 0, w, h);
        }

        // 2. Continuous sunrise + melt-mask reveal of pixel-aligned Alpine Spring Bloom!
        if (this.bloomImg && (this.dawnProgress > 0.005 || this.meltSpots.length > 0)) {
          // Global warm dawn cross-bloom
          if (this.dawnProgress > 0.01) {
            ctx.save();
            ctx.globalAlpha = Math.min(1, Math.pow(this.dawnProgress, 0.92));
            drawCover(ctx, this.bloomImg, w, h);
            ctx.restore();
          }

          // Local interactive touch-melt spots revealing spring meadow ahead of the global sunrise!
          if (this.dawnProgress < 0.95 && this.meltSpots.length > 0) {
            for (const m of this.meltSpots) {
              m.r += (m.targetR - m.r) * Math.min(1, dt * 4);
              ctx.save();
              ctx.beginPath();
              ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
              ctx.clip();
              ctx.globalAlpha = 0.85;
              drawCover(ctx, this.bloomImg, w, h);
              ctx.restore();
            }
          }
        }

        // 3. Golden sunrise sunbeams cresting the alpine horizon during mid-dawn!
        if (this.dawnProgress > 0.08) {
          const sunY = h * (0.48 - this.dawnProgress * 0.16);
          const sunAlpha = Math.sin(Math.min(1, this.dawnProgress) * Math.PI) * 0.42 + this.dawnProgress * 0.16;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const sg = ctx.createRadialGradient(w * 0.5, sunY, 10, w * 0.5, sunY, w * 0.82);
          sg.addColorStop(0, `rgba(255, 240, 185, ${sunAlpha})`);
          sg.addColorStop(0.45, `rgba(255, 196, 120, ${sunAlpha * 0.55})`);
          sg.addColorStop(1, 'rgba(255, 180, 100, 0)');
          ctx.fillStyle = sg;
          ctx.fillRect(0, 0, w, h);
          ctx.restore();
        }

        // 4. Interactive blooming alpine wildflowers!
        for (const f of this.flowers) {
          f.progress = Math.min(1, f.progress + dt * 2.2);
          const s = f.maxSize * (1 - Math.pow(1 - f.progress, 3));
          ctx.save();
          ctx.translate(f.x, f.y);
          ctx.rotate(f.angle);
          const petalColor =
            f.kind === 'edelweiss'
              ? '#fffdf5'
              : f.kind === 'buttercup'
              ? '#ffd859'
              : '#d8b4fe';
          ctx.fillStyle = petalColor;
          for (let p = 0; p < f.petals; p++) {
            const a = (p / f.petals) * Math.PI * 2;
            ctx.save();
            ctx.rotate(a);
            ctx.beginPath();
            ctx.ellipse(s * 0.55, 0, s * 0.52, s * 0.26, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
          ctx.fillStyle = f.kind === 'buttercup' ? '#f59e0b' : '#ffe066';
          ctx.beginPath();
          ctx.arc(0, 0, s * 0.25, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // 5. Drifting spring breeze petals
        if (this.dawnProgress > 0.55 && this.petals.length < 28 && Math.random() < dt * 5) {
          const cols = ['#fff7d6', '#ffd166', '#ffb5c2', '#e9d5ff'];
          this.petals.push({
            x: -10,
            y: Math.random() * h * 0.85,
            vx: 22 + Math.random() * 28,
            vy: -6 + Math.random() * 18,
            rot: Math.random() * Math.PI * 2,
            vrot: (Math.random() - 0.5) * 3,
            size: 3.5 + Math.random() * 4,
            color: cols[Math.floor(Math.random() * cols.length)],
            alpha: 0.78,
          });
        }
        for (let i = this.petals.length - 1; i >= 0; i--) {
          const pt = this.petals[i];
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          pt.rot += pt.vrot * dt;
          if (pt.x > w + 20 || pt.y < -20 || pt.y > h + 20) {
            this.petals.splice(i, 1);
            continue;
          }
          ctx.save();
          ctx.globalAlpha = pt.alpha;
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.rot);
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, pt.size, pt.size * 0.52, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        this.rafId = requestAnimationFrame(renderBloomLoop);
      };
      this.rafId = requestAnimationFrame(renderBloomLoop);
    }
  }
}
