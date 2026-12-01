import './styles/main.css';
import { SoundEngine } from './engine/audio';
import { LiveStudioRenderer } from './engine/puppet';
import { CallerCamRenderer } from './engine/callerCam';
import {
  BroadcastSimulation,
  clearSavedBroadcast,
  loadSavedBroadcast,
} from './game/simulation';
import { TalismanDrawer } from './game/talisman';
import { PiggyGameOverlay } from './game/piggyGame';
import { ChristmasJourneyOverlay } from './game/journey';
import { generateSouvenirPoster } from './game/souvenir';
import { PRESET_CUSTOM_RULES, WISH_DESTINATIONS } from './game/content';
import {
  ActiveCallerState,
  ActivePiggyState,
  BroadcastStats,
  CallerRequest,
  CallerRevealResult,
  ChatMessage,
  CueCard,
  GiftBanner,
  JourneyState,
  JourneyStopId,
  PersistedLiveSave,
  TanPunishmentType,
  TanState,
} from './types';

function formatCount(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1)}w`;
  return n.toLocaleString('zh-CN');
}

function giftEmoji(type: GiftBanner['giftType']): string {
  switch (type) {
    case 'rocket':
      return '🚀';
    case 'koi':
      return '🎏';
    case 'ingot':
      return '💰';
    case 'piggy_balloon':
      return '🐷';
    case 'snowglobe':
      return '❄️';
    case 'cake':
      return '🎂';
  }
}

const PHASE_LABELS: Record<BroadcastStats['phase'], string> = {
  prelive: '准备开播',
  act1_opening: '第一幕 · 圣诞开播',
  act2_first_call: '第二幕 · 首次连麦算命',
  act3_challenge: '第三幕 · 高难度踢馆',
  act4_piggy_chaos: '第四幕 · 猜猪与拆台高潮',
  act5_rule_storm: '第五幕 · 行规风波与写符',
  act6_snow_miracle: '第六幕 · 呼风唤雨初雪',
  act7_finale_ready: '第七幕 · 压轴自算就绪',
  act8_journey: '第八幕 · 圣诞特别旅程',
  act9_signoff: '第九幕 · 返回直播间收官',
  endless: '圣诞封神 · 自由直播',
};

class DaxianLiveApp {
  private root: HTMLElement;
  private shell!: HTMLElement;
  private sound = new SoundEngine();
  private studio!: LiveStudioRenderer;
  private sim!: BroadcastSimulation;
  private callerCam: CallerCamRenderer | null = null;
  private activePiggy: PiggyGameOverlay | null = null;
  private activeTalisman: TalismanDrawer | null = null;
  private activeJourney: ChristmasJourneyOverlay | null = null;

  // DOM refs
  private viewerCountEl!: HTMLElement;
  private likeCountEl!: HTMLElement;
  private queueBadgeBtn!: HTMLButtonElement;
  private muteBtn!: HTMLButtonElement;
  private chatListEl!: HTMLElement;
  private joinTickerEl!: HTMLElement;
  private giftStackEl!: HTMLElement;
  private topBannerSlot!: HTMLElement;
  private pipSlot!: HTMLElement;
  private callerContextBar!: HTMLElement;
  private cluePopover!: HTMLElement;
  private revealModal!: HTMLElement;
  private quickPopover!: HTMLElement;
  private drawerBackdrop!: HTMLElement;
  private drawerTitleEl!: HTMLElement;
  private drawerContent!: HTMLElement;
  private souvenirModal!: HTMLElement;
  private chatInput!: HTMLInputElement;

  private joinHideTimer = 0;
  private bannerHideTimer = 0;
  private currentToast: CallerRequest | null = null;
  private currentCue: CueCard | null = null;
  private currentQueue: CallerRequest[] = [];
  private currentCaller: ActiveCallerState | null = null;
  private currentTan: TanState | null = null;
  private drawerMode: 'queue' | 'tan' = 'queue';
  private souvenirTab: 'poster' | 'recap' = 'poster';
  private latestSouvenirUrl: string | null = null;
  private savedSession: PersistedLiveSave | null = null;
  private clueOpen = false;

  constructor(root: HTMLElement) {
    this.root = root;
    this.savedSession = loadSavedBroadcast();
    this.mountDOM();
    this.initEngines();
    this.bindUIEvents();
  }

  private mountDOM(): void {
    const saved = this.savedSession;
    const preliveActionsHtml = saved
      ? `
        <div class="prelive-resume-row">
          <button type="button" class="go-live-btn" id="resumeLiveBtn">🔴 继续刚才的直播</button>
          <button type="button" class="prelive-secondary-btn" id="goLiveBtn">重新开播（清空记录）</button>
        </div>
      `
      : `<button type="button" class="go-live-btn" id="goLiveBtn">🔴 马上开播</button>`;

    const savedSummary = saved
      ? saved.activeCaller
        ? `“大仙回来啦！刚才连麦【${saved.activeCaller.name}】和所有线索都原样保住了，随时接着播！”`
        : `“大仙回来啦！刚才巅峰在线 ${formatCount(saved.stats.peakViewers)}，我挨罚 ${
            saved.tan.muteCount + saved.tan.demoteCount + saved.tan.talismanSealCount
          } 次的黑历史都留着呢！”`
      : `“大仙！眼镜扶正了吗？顺便我把您上次六选五精准避开小红猪的录像藏柜子里了，随时开播！”`;

    this.root.innerHTML = `
      <main class="live-shell" id="liveShell">
        <canvas class="studio-canvas" id="studioCanvas" aria-label="笑死了大仙圣诞直播画面"></canvas>
        <div class="bottom-scrim" aria-hidden="true"></div>

        <!-- Top Authentic Live HUD -->
        <header class="top-hud">
          <div class="host-pill">
            <div class="host-avatar-wrap">
              <img src="./assets/daxian_avatar.jpg" alt="笑死了大仙" class="host-avatar" />
              <span class="live-dot" title="直播中"></span>
            </div>
            <div class="host-meta">
              <div class="host-name">笑死了大仙</div>
              <div class="host-sub">
                <span>♥ <span id="likeCount">1,224</span></span>
                <span>· LIVE</span>
              </div>
            </div>
          </div>

          <div class="top-right-pills">
            <button type="button" class="hud-pill" id="viewerPill" title="当前在线观众与直播档案">
              <span>👥</span>
              <span id="viewerCount">617</span>
            </button>
            <button type="button" class="hud-pill" id="queueBadgeBtn" title="候麦席与直播战报">
              <span>🎙️ 候麦</span>
              <span id="queueCount">0</span>
            </button>
            <button type="button" class="hud-pill hud-icon-btn" id="muteBtn" aria-label="静音切换">🔊</button>
          </div>
        </header>

        <!-- Unified Single-Priority Top Banner Lane (NEVER collides with Daxian's face or desk props!) -->
        <div id="topBannerSlot"></div>
        <div id="pipSlot"></div>
        <div class="gift-banner-stack" id="giftStack"></div>

        <!-- Collapsible Caller Clue Notebook Popover -->
        <div class="clue-popover hidden" id="cluePopover"></div>

        <!-- Always-Visible Live Comment Stream + Compact Caller Context Bar -->
        <section class="chat-zone" aria-label="直播间实时评论区">
          <div class="join-ticker" id="joinTicker"></div>
          <div class="caller-context-bar hidden" id="callerContextBar"></div>
          <div class="chat-list" id="chatList"></div>
        </section>

        <!-- Quick Live-Riff Popover -->
        <div class="quick-popover hidden" id="quickPopover">
          <button type="button" class="quick-chip" data-say="等感觉来，算卦讲究风水，窗外这雨现在就停下雪！">🌧️ 喊停雨转雪</button>
          <button type="button" class="quick-chip" data-say="听好了！行规是本仙定的，只能我叫你道友！">📜 宣读行规</button>
          <button type="button" class="quick-chip" data-action="tan_menu">⚖️ 处置谭道友</button>
          <button type="button" class="quick-chip" data-say="感谢老铁的超级火箭！祝老铁明年发大财！">🚀 感谢火箭</button>
          <button type="button" class="quick-chip" data-action="draw">🖌️ 亲自写符</button>
          <button type="button" class="quick-chip" data-action="piggy">🐷 每日猜猪</button>
        </div>

        <!-- Bottom Live Input & Action Bar -->
        <footer class="bottom-bar">
          <form class="chat-form" id="chatForm">
            <input
              type="text"
              class="chat-input"
              id="chatInput"
              placeholder="自由说话 / 追问线索 / 盲猜改口 / 治谭道友…"
              autocomplete="off"
              maxlength="96"
            />
            <button type="submit" class="send-btn" id="sendBtn">发话</button>
          </form>
          <button type="button" class="dock-circle-btn" id="quickBtn" title="整活快捷口头禅" aria-label="快捷整活">✨</button>
          <button type="button" class="dock-circle-btn like-btn" id="likeBtn" title="给直播间点赞" aria-label="点赞">❤️</button>
        </footer>

        <!-- Lightweight Shared Slide-Up Sheet (Sticky Header!) -->
        <div class="drawer-backdrop hidden" id="drawerBackdrop">
          <div class="drawer-sheet" id="drawerSheet">
            <div class="drawer-head">
              <div class="drawer-title" id="drawerTitle">🎙️ 候麦席与直播间档案</div>
              <button type="button" class="icon-close-btn" id="closeDrawerBtn" aria-label="关闭抽屉">✕</button>
            </div>
            <div class="drawer-body" id="drawerContent"></div>
          </div>
        </div>

        <!-- Dramatic Reveal Showcase Modal -->
        <div class="reveal-modal hidden" id="revealModal"></div>

        <!-- Pre-Live Cold Open Screen -->
        <section class="prelive-overlay" id="preliveOverlay">
          <div class="prelive-top">
            <div class="prelive-signal">
              <span class="live-dot" style="position:static"></span>
              <span>2026·12·24 圣诞特别场 · 镜头已就绪</span>
            </div>
            <h1 class="prelive-title">笑死了大仙</h1>
            <p class="prelive-sub">你就是疯狂兔子主播 · 自由聊天盲猜、写符猜猪、治榜一、赴圣诞旅程</p>
          </div>

          <div class="prelive-bottom">
            <div class="prelive-cue">
              <strong>📝 谭道友（场外举牌）：</strong>
              ${savedSummary}
            </div>
            ${preliveActionsHtml}
            <div class="prelive-disclaimer">纯虚构互动娱乐模拟 · 不连接真实平台 · 不涉及真实金钱或现实预测</div>
          </div>
        </section>

        <!-- Finale Souvenir Poster & Post-Game Hub Modal -->
        <div class="souvenir-modal hidden" id="souvenirModal">
          <div class="souvenir-card">
            <div class="drawer-head souvenir-head">
              <div class="drawer-title">🎄 2026 圣诞特别直播留念</div>
              <button type="button" class="icon-close-btn" id="closeSouvenirBtn" aria-label="关闭战报">✕</button>
            </div>
            <div class="souvenir-tabs">
              <button type="button" class="s-tab active" data-stab="poster">🖼️ 纪念海报</button>
              <button type="button" class="s-tab" data-stab="recap">🏆 名场面与成就</button>
            </div>
            <div class="souvenir-body" id="souvenirPosterPane">
              <img id="souvenirImg" class="souvenir-img" alt="2026圣诞直播战报" />
            </div>
            <div class="souvenir-body hidden" id="souvenirRecapPane"></div>
            <div class="souvenir-actions">
              <a id="downloadSouvenirBtn" class="btn-gold" style="text-align:center;text-decoration:none" download="daxian-2026-christmas-live.png">💾 保存海报</a>
              <button type="button" class="btn-ghost" id="continueLiveBtn">自由直播</button>
              <button type="button" class="btn-ghost" id="restartLiveBtn">重开一局</button>
            </div>
          </div>
        </div>
      </main>
    `;

    this.shell = document.getElementById('liveShell')!;
    this.viewerCountEl = document.getElementById('viewerCount')!;
    this.likeCountEl = document.getElementById('likeCount')!;
    this.queueBadgeBtn = document.getElementById('queueBadgeBtn') as HTMLButtonElement;
    this.muteBtn = document.getElementById('muteBtn') as HTMLButtonElement;
    this.chatListEl = document.getElementById('chatList')!;
    this.joinTickerEl = document.getElementById('joinTicker')!;
    this.giftStackEl = document.getElementById('giftStack')!;
    this.topBannerSlot = document.getElementById('topBannerSlot')!;
    this.pipSlot = document.getElementById('pipSlot')!;
    this.callerContextBar = document.getElementById('callerContextBar')!;
    this.cluePopover = document.getElementById('cluePopover')!;
    this.revealModal = document.getElementById('revealModal')!;
    this.quickPopover = document.getElementById('quickPopover')!;
    this.drawerBackdrop = document.getElementById('drawerBackdrop')!;
    this.drawerTitleEl = document.getElementById('drawerTitle')!;
    this.drawerContent = document.getElementById('drawerContent')!;
    this.souvenirModal = document.getElementById('souvenirModal')!;
    this.chatInput = document.getElementById('chatInput') as HTMLInputElement;
  }

  private initEngines(): void {
    const canvas = document.getElementById('studioCanvas') as HTMLCanvasElement;
    this.studio = new LiveStudioRenderer(canvas);
    this.studio.start();

    this.sim = new BroadcastSimulation({
      onChat: (msg) => this.appendChat(msg),
      onJoinNotice: (text) => this.showJoinNotice(text),
      onGift: (banner) => this.handleGiftBanner(banner),
      onStatsChange: (stats) => this.renderStats(stats),
      onTanStateChange: (tan) => {
        this.currentTan = tan;
        this.renderTopBanner();
        if (this.callerCam && this.currentCaller) {
          this.callerCam.setCaller(this.currentCaller, tan);
        }
        if (!this.drawerBackdrop.classList.contains('hidden')) {
          if (this.drawerMode === 'tan') this.renderTanActionMenu();
          else this.renderQueueDrawer();
        }
      },
      onWindowChange: (scene, instant) => {
        this.studio.setWindowScene(scene, instant);
        if (scene === 'snow' || scene === 'alps_finale' || scene === 'la_sunset') {
          this.sound.stopRainAmbience();
        }
      },
      onFinaleCakeChange: (active) => {
        this.studio.setFinaleCake(active);
      },
      onHighlightProp: (prop) => {
        this.studio.setHighlightedProp(prop);
      },
      onDaxianReact: (mood, caption, duration) => {
        this.studio.triggerMood(mood, duration || 2.8);
        if (caption) this.studio.speak(caption, duration || 3.4);
      },
      onLikesBurst: (count) => this.studio.spawnLikeHeart(count),
      onCallerQueueChange: (queue, latestToast) => {
        this.currentQueue = queue;
        this.updateQueueBadge();
        if (latestToast && !this.currentCaller) {
          if (!this.currentToast || latestToast.isVip) {
            this.currentToast = latestToast;
          }
        } else if (!latestToast) {
          this.currentToast = null;
        }
        this.renderTopBanner();
        if (!this.drawerBackdrop.classList.contains('hidden') && this.drawerMode === 'queue') {
          this.renderQueueDrawer();
        }
      },
      onActiveCallerChange: (caller) => {
        this.currentCaller = caller;
        this.studio.setCallerPiPActive(!!caller);
        if (caller) {
          this.currentToast = null;
          this.studio.lookAt(0.55, -0.35, 3.0);
        } else {
          this.clueOpen = false;
          this.cluePopover.classList.add('hidden');
        }
        this.renderTopBanner();
        this.renderCallerPiP(caller);
        this.renderCallerContextBar(caller);
        if (this.clueOpen && caller) this.renderCluePopover(caller);
      },
      onCallerReveal: (caller, result) => {
        this.showRevealSpotlight(caller, result);
      },
      onCueCard: (card) => {
        this.currentCue = card;
        this.renderTopBanner();
      },
      onRequestPiggyGame: (restored) => this.openPiggyGame(restored ?? null),
      onRequestTalismanDraw: (purpose) => this.openTalismanDrawer(purpose || 'normal'),
      onStartJourney: (journey, tan) => this.openChristmasJourney(journey, tan),
      onFinaleReady: () => {
        this.studio.spawnConfetti(28);
      },
      onShowSouvenir: () => this.openSouvenirModal(),
      onSignModeChange: (mode) => this.studio.setSignMode(mode),
      onSound: (sfx) => this.playSfx(sfx),
    });

    this.studio.onInteraction = (hit) => {
      this.sound.unlock();
      if (hit.type === 'prop' && hit.propId) {
        if (hit.propId === 'shaker') {
          const stick = this.sim.handleShakeCup();
          this.studio.triggerShaker(stick.rank, stick.title);
        } else if (hit.propId === 'brush') {
          this.openTalismanDrawer('normal');
        } else if (hit.propId === 'sign') {
          this.sim.handleFlipSign();
        } else if (hit.propId === 'crystal') {
          this.sound.playCrystalHum();
          this.studio.speak('揉一揉水晶球……等感觉来……', 1.8);
        } else if (hit.propId === 'piggy') {
          this.studio.triggerPiggyBounce();
          this.openPiggyGame(null);
        }
      } else if (hit.type !== 'prop') {
        this.sim.handleDaxianPoke(hit.type);
      }
    };

    this.studio.onCrystalCharged = () => {
      this.sim.handleCrystalCharged();
    };
  }

  private playSfx(sfx: Parameters<BroadcastSimulation['cb']['onSound']>[0]): void {
    switch (sfx) {
      case 'live': this.sound.playLiveStart(); break;
      case 'speak': this.sound.playRabbitSpeak(4); break;
      case 'boing': this.sound.playBoing(); break;
      case 'glint': this.sound.playGlassesGlint(); break;
      case 'shaker': this.sound.playShakerRattle(); break;
      case 'crystal': this.sound.playCrystalHum(); break;
      case 'wood': this.sound.playWoodFlip(); break;
      case 'stamp': this.sound.playStampThud(); break;
      case 'mic': this.sound.playMicRing(); break;
      case 'rocket': this.sound.playGift('rocket'); break;
      case 'coin': this.sound.playGift('coin'); break;
      case 'magic': this.sound.playGift('magic'); break;
      case 'like': this.sound.playLikePop(); break;
      case 'pig_win': this.sound.playPiggyOink(true); break;
      case 'pig_miss': this.sound.playPiggyOink(false); break;
      case 'christmas': this.sound.playChristmasChime(); break;
    }
  }

  private startLive(resume: boolean): void {
    this.sound.unlock();
    const useSaved = resume ? this.savedSession : null;
    if (!useSaved || useSaved.windowScene === 'rain') {
      this.sound.startRainAmbience();
    }
    this.shell.classList.add('is-live');
    document.getElementById('preliveOverlay')!.classList.add('hidden');
    this.studio.setLive(true);
    this.sim.startBroadcast(useSaved);
    if (useSaved?.stats.latestTalismanUrl) {
      this.studio.showHeldTalisman(useSaved.stats.latestTalismanUrl, 4.5);
    }
  }

  private bindUIEvents(): void {
    document.getElementById('goLiveBtn')!.addEventListener('click', () => {
      clearSavedBroadcast();
      this.startLive(false);
    });

    document.getElementById('resumeLiveBtn')?.addEventListener('click', () => {
      this.startLive(true);
    });

    document.getElementById('chatForm')!.addEventListener('submit', (e) => {
      e.preventDefault();
      this.sound.unlock();
      const val = this.chatInput.value.trim();
      if (!val) return;
      this.chatInput.value = '';
      this.quickPopover.classList.add('hidden');
      this.sim.handlePlayerMessage(val);
    });

    document.getElementById('quickBtn')!.addEventListener('click', () => {
      this.sound.unlock();
      this.clueOpen = false;
      this.cluePopover.classList.add('hidden');
      this.quickPopover.classList.toggle('hidden');
    });

    this.quickPopover.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('button');
      if (!btn) return;
      this.quickPopover.classList.add('hidden');
      if (btn.dataset.action === 'draw') {
        this.openTalismanDrawer('normal');
      } else if (btn.dataset.action === 'piggy') {
        this.openPiggyGame(null);
      } else if (btn.dataset.action === 'tan_menu') {
        this.openTanActionMenu();
      } else if (btn.dataset.say) {
        this.sim.handlePlayerMessage(btn.dataset.say);
      }
    });

    this.chatListEl.addEventListener('click', (e) => {
      const tanMsg = (e.target as HTMLElement).closest('.chat-item.is-tan');
      if (tanMsg) {
        this.sound.unlock();
        this.openTanActionMenu();
      }
    });

    document.getElementById('likeBtn')!.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playLikePop();
      this.sim.stats.likes += 9;
      this.renderStats(this.sim.stats);
      this.studio.spawnLikeHeart(4);
    });

    this.muteBtn.addEventListener('click', () => {
      const next = !this.sound.isMuted();
      this.sound.setMuted(next);
      this.muteBtn.textContent = next ? '🔇' : '🔊';
    });

    const openQueueDrawer = () => {
      this.quickPopover.classList.add('hidden');
      this.clueOpen = false;
      this.cluePopover.classList.add('hidden');
      this.drawerMode = 'queue';
      this.renderQueueDrawer();
      this.drawerBackdrop.classList.remove('hidden');
    };
    this.queueBadgeBtn.addEventListener('click', openQueueDrawer);
    document.getElementById('viewerPill')!.addEventListener('click', openQueueDrawer);

    document.getElementById('closeDrawerBtn')!.addEventListener('click', () => {
      this.drawerBackdrop.classList.add('hidden');
    });
    this.drawerBackdrop.addEventListener('click', (e) => {
      if (e.target === this.drawerBackdrop) this.drawerBackdrop.classList.add('hidden');
    });

    // Souvenir modal tabs & post-finale choices
    const closeSouvenir = () => this.souvenirModal.classList.add('hidden');
    document.getElementById('closeSouvenirBtn')!.addEventListener('click', closeSouvenir);
    document.getElementById('continueLiveBtn')!.addEventListener('click', () => {
      closeSouvenir();
      if (this.currentCaller?.id === 'tandaoyou') {
        this.sim.hangUpCaller();
      }
      this.studio.speak('自由加场模式开启！继续摇签、写符、盲猜、治谭道友嗨起来！', 3.2);
    });
    document.getElementById('restartLiveBtn')!.addEventListener('click', () => {
      clearSavedBroadcast();
      window.location.reload();
    });

    this.souvenirModal.querySelectorAll('.s-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = (btn as HTMLElement).dataset.stab as 'poster' | 'recap';
        this.souvenirTab = tab;
        this.souvenirModal.querySelectorAll('.s-tab').forEach((el) => el.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById('souvenirPosterPane')!.classList.toggle('hidden', tab !== 'poster');
        document.getElementById('souvenirRecapPane')!.classList.toggle('hidden', tab !== 'recap');
      });
    });

    // Always flush snapshot on page hide / reload (P1-2!)
    window.addEventListener('beforeunload', () => this.sim.saveSnapshot());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.sim.saveSnapshot();
    });
  }

  private renderStats(stats: BroadcastStats): void {
    this.viewerCountEl.textContent = formatCount(stats.viewers);
    this.likeCountEl.textContent = formatCount(stats.likes);
  }

  private updateQueueBadge(): void {
    const countEl = document.getElementById('queueCount')!;
    countEl.textContent = String(this.currentQueue.length);
    this.queueBadgeBtn.classList.toggle(
      'queue-has-wait',
      this.currentQueue.length > 0 && !this.currentCaller
    );
  }

  /**
   * Unified Single-Priority Top Banner Lane (top: 56px).
   * Guarantees zero overlaps between Violation Strip, Mic Toast, Cue Note, Daxian's face, and desk props!
   */
  private renderTopBanner(): void {
    clearTimeout(this.bannerHideTimer);

    // Never show top banners while full-screen Journey is active
    if (this.activeJourney) {
      this.topBannerSlot.innerHTML = '';
      return;
    }

    // Priority 0: Act 9 Sign-Off CTA takes highest priority when ready!
    if (this.currentCue?.id === 'cue-act9-signoff') {
      this.renderCueBanner(this.currentCue, true);
      return;
    }

    // Priority 1: Active Tan Violation Strip (if not on mic, or narrow top-left if on mic!)
    const v = this.currentTan?.activeViolation;
    if (v && !this.currentCaller) {
      this.topBannerSlot.innerHTML = `
        <div class="top-banner violation-banner" id="violationStrip">
          <div class="tb-text">⚠️ <b>谭道友</b>：${this.escapeHtml(v.summary)}</div>
          <div class="tb-btns">
            <button type="button" class="v-btn danger" data-v="mute">禁言</button>
            <button type="button" class="v-btn gold" data-v="menu">处置</button>
            <button type="button" class="v-btn ghost" data-v="forgive">饶了</button>
          </div>
        </div>
      `;
      this.topBannerSlot.querySelector('[data-v="mute"]')?.addEventListener('click', () => {
        this.sound.unlock();
        this.sim.punishTan('mute');
      });
      this.topBannerSlot.querySelector('[data-v="menu"]')?.addEventListener('click', () => {
        this.sound.unlock();
        this.openTanActionMenu();
      });
      this.topBannerSlot.querySelector('[data-v="forgive"]')?.addEventListener('click', () => {
        this.sound.unlock();
        this.sim.punishTan('forgive');
      });
      this.bannerHideTimer = window.setTimeout(() => {
        if (this.topBannerSlot.querySelector('#violationStrip')) {
          this.topBannerSlot.innerHTML = '';
        }
      }, 14000);
      return;
    }

    // Priority 2: Mic Request Toast (only when idle without active caller)
    if (this.currentToast && !this.currentCaller) {
      const req = this.currentToast;
      this.topBannerSlot.innerHTML = `
        <div class="top-banner mic-toast ${req.isVip ? 'vip' : ''}" id="micToastCard">
          <div class="mic-toast-info">
            <div class="mic-toast-title">
              <span class="mt-name">🎙️ ${this.escapeHtml(req.name)}</span>
              <span class="mic-toast-tag">${this.escapeHtml(req.tag)}</span>
            </div>
            <div class="mic-toast-teaser">${this.escapeHtml(req.teaser)}</div>
          </div>
          <div class="mic-toast-btns">
            <button type="button" class="btn-accept" data-action="accept">接麦</button>
            <button type="button" class="btn-dismiss" data-action="dismiss">先晾着</button>
          </div>
        </div>
      `;
      this.topBannerSlot.querySelector('[data-action="accept"]')?.addEventListener('click', () => {
        this.sound.unlock();
        this.sim.acceptCaller(req.id);
      });
      this.topBannerSlot.querySelector('[data-action="dismiss"]')?.addEventListener('click', () => {
        this.sim.dismissCaller(req.id);
      });
      return;
    }

    // Priority 3: Producer Cue Note (sleek top strip — NEVER covers Daxian's face!)
    if (this.currentCue && !this.currentCaller) {
      this.renderCueBanner(this.currentCue, false);
      return;
    }

    this.topBannerSlot.innerHTML = '';
  }

  private renderCueBanner(card: CueCard, persistent: boolean): void {
    this.topBannerSlot.innerHTML = `
      <div class="top-banner cue-banner ${persistent ? 'vip' : ''}" id="cueBannerCard">
        <div class="tb-info">
          <div class="tb-head">📝 ${this.escapeHtml(card.from)}</div>
          <div class="tb-text">${this.escapeHtml(card.text)}</div>
        </div>
        <div class="tb-btns">
          ${card.actionLabel ? `<button type="button" class="btn-accept" data-cue-cta="1">${this.escapeHtml(card.actionLabel)}</button>` : ''}
          ${!persistent ? `<button type="button" class="v-btn ghost" data-cue-close="1" aria-label="收起">✕</button>` : ''}
        </div>
      </div>
    `;
    this.topBannerSlot.querySelector('[data-cue-close]')?.addEventListener('click', () => {
      this.currentCue = null;
      this.renderTopBanner();
    });
    this.topBannerSlot.querySelector('[data-cue-cta]')?.addEventListener('click', () => {
      this.sound.unlock();
      this.currentCue = null;
      this.renderTopBanner();
      card.onAction?.();
    });
    if (!persistent) {
      this.bannerHideTimer = window.setTimeout(() => {
        if (this.currentCue?.id === card.id) {
          this.currentCue = null;
          this.renderTopBanner();
        }
      }, 11500);
    }
  }

  private appendChat(msg: ChatMessage): void {
    const item = document.createElement('div');
    item.className = `chat-item${msg.isTan ? ' is-tan' : ''}${msg.isViolation ? ' is-violation' : ''}${
      msg.isHost ? ' is-host' : ''
    }${msg.isGift ? ' is-gift' : ''}`;
    if (msg.isTan) {
      item.title = '点击处置或互动谭道友';
    }
    const badgeHtml = msg.badge
      ? `<span class="chat-badge ${msg.badgeType || 'vip'}">${this.escapeHtml(msg.badge)}</span>`
      : '';
    const tanHint = msg.isTan ? `<span class="tan-tap-hint">⚖️</span>` : '';
    item.innerHTML = `${badgeHtml}<span class="chat-sender">${this.escapeHtml(
      msg.sender
    )}:</span><span class="chat-text">${this.escapeHtml(msg.text)}</span>${tanHint}`;
    this.chatListEl.appendChild(item);

    while (this.chatListEl.children.length > 46) {
      this.chatListEl.firstElementChild?.remove();
    }
    this.chatListEl.scrollTop = this.chatListEl.scrollHeight;
  }

  private showJoinNotice(text: string): void {
    if (this.currentCaller) return; // Keep caller chat area super clean during calls
    this.joinTickerEl.textContent = `✨ ${text}`;
    this.joinTickerEl.classList.add('show');
    clearTimeout(this.joinHideTimer);
    this.joinHideTimer = window.setTimeout(() => {
      this.joinTickerEl.classList.remove('show');
    }, 2600);
  }

  private handleGiftBanner(banner: GiftBanner): void {
    this.studio.triggerGiftEffect(banner.giftType, banner.sender);
    const el = document.createElement('div');
    el.className = 'gift-toast';
    el.innerHTML = `
      <span class="gift-toast-icon">${giftEmoji(banner.giftType)}</span>
      <div class="gift-toast-text">
        <span class="gift-toast-sender">${this.escapeHtml(banner.sender)}</span>
        <span class="gift-toast-name">送出 ${this.escapeHtml(banner.giftName)} ×${banner.count}</span>
      </div>
    `;
    // Keep at most 2 simultaneous gift banners so left sky stays clean
    while (this.giftStackEl.children.length >= 2) {
      this.giftStackEl.firstElementChild?.remove();
    }
    this.giftStackEl.appendChild(el);
    setTimeout(() => el.remove(), 2900);
  }

  private renderCallerPiP(caller: ActiveCallerState | null): void {
    if (!caller) {
      this.callerCam?.destroy();
      this.callerCam = null;
      this.pipSlot.innerHTML = '';
      delete this.pipSlot.dataset.callerId;
      return;
    }

    const isTan = this.sim.isTanCallerId(caller.id);
    const existingCanvas = this.pipSlot.querySelector('.caller-pip-canvas') as HTMLCanvasElement | null;
    const isSameCaller = existingCanvas && this.pipSlot.dataset.callerId === caller.id;

    if (!isSameCaller) {
      this.callerCam?.destroy();
      this.pipSlot.dataset.callerId = caller.id;
      this.pipSlot.innerHTML = `
        <div class="caller-pip ${isTan ? 'vip' : ''}">
          <div class="caller-pip-video" id="pipVideoClick" ${
            isTan ? 'style="cursor:pointer" title="点击处置谭道友"' : ''
          }>
            <canvas width="272" height="292" class="caller-pip-canvas"></canvas>
            <div class="caller-pip-badge">
              <span class="live-dot" style="position:static;width:7px;height:7px;border:none"></span>
              <span>${isTan ? '谭道友连麦' : '连麦中'}</span>
            </div>
            <div class="caller-pip-lock" id="pipLockLabel"></div>
          </div>
          <div class="caller-pip-footer">
            <div class="caller-pip-name">
              <span>${this.escapeHtml(caller.name)}</span>
              ${isTan ? '<span style="font-size:10px;color:#ffd88a">⚖️ 点画面</span>' : ''}
            </div>
            <div class="caller-pip-actions" id="pipActions"></div>
          </div>
        </div>
      `;
      const camCanvas = this.pipSlot.querySelector('.caller-pip-canvas') as HTMLCanvasElement;
      this.callerCam = new CallerCamRenderer(camCanvas);
      this.callerCam.start();

      if (isTan) {
        document.getElementById('pipVideoClick')?.addEventListener('click', () => {
          this.openTanActionMenu();
        });
      }
    }

    this.callerCam?.setCaller(caller, this.currentTan);

    const lockEl = document.getElementById('pipLockLabel');
    if (lockEl) {
      if (caller.sealedSecretLabel && !caller.secretRevealed) {
        lockEl.textContent = caller.sealedSecretLabel;
        lockEl.style.display = 'block';
      } else if (caller.secretRevealed) {
        lockEl.textContent = '🔓 真相已揭晓';
        lockEl.style.display = 'block';
      } else {
        lockEl.style.display = 'none';
      }
    }

    const actionsEl = document.getElementById('pipActions');
    if (actionsEl) {
      const btns: string[] = [];
      if (isTan) {
        btns.push('<button type="button" class="pip-btn ghost" data-pip="tan_menu">处置</button>');
      }
      if (this.sim.stats.latestTalismanUrl && !caller.talismanSlappedUrl) {
        btns.push('<button type="button" class="pip-btn ghost" data-pip="slap">贴符</button>');
      }
      if (
        !caller.resolved &&
        (caller.id === 'fish' ||
          caller.id === 'tan_blind_test' ||
          caller.id === 'skeptic' ||
          caller.id === 'bicker')
      ) {
        btns.push('<button type="button" class="pip-btn gold" data-pip="reveal">揭晓</button>');
      } else if (caller.id === 'tan_piggy_duel' && !this.activePiggy) {
        btns.push('<button type="button" class="pip-btn gold" data-pip="piggy">开盒</button>');
      }
      btns.push('<button type="button" class="pip-btn hangup" data-pip="hangup">挂麦</button>');
      actionsEl.innerHTML = btns.join('');

      actionsEl.querySelector('[data-pip="tan_menu"]')?.addEventListener('click', () => {
        this.openTanActionMenu();
      });
      actionsEl.querySelector('[data-pip="slap"]')?.addEventListener('click', () => {
        this.sim.slapTalismanOnCaller();
      });
      actionsEl.querySelector('[data-pip="reveal"]')?.addEventListener('click', () => {
        this.sim.triggerCallerReveal();
      });
      actionsEl.querySelector('[data-pip="piggy"]')?.addEventListener('click', () => {
        this.openPiggyGame(null);
      });
      actionsEl.querySelector('[data-pip="hangup"]')?.addEventListener('click', () => {
        this.sim.hangUpCaller();
      });
    }
  }

  /**
   * Compact single-row Active Caller Context Strip:
   * Shows live workingGuess confirmation ("当前猜测：..."), remaining probe count,
   * Clue Notebook button (so clues are NEVER lost in scrolling chat!), and subtle quick-probe chips.
   */
  private renderCallerContextBar(caller: ActiveCallerState | null): void {
    if (!caller) {
      this.callerContextBar.classList.add('hidden');
      this.callerContextBar.innerHTML = '';
      return;
    }

    const parts: string[] = [];

    // 1. Guess status badge / Probe counter
    if (caller.id === 'fish' && !caller.resolved) {
      const g = caller.workingGuess;
      const p = g.postureLabel || '姿势?';
      const f = g.facingLabel || '朝向?';
      const col = g.colorLabel || '衣服?';
      parts.push(`<span class="ctx-pill status">📝 ${this.escapeHtml(`${p} · ${f} · ${col}`)}</span>`);
    } else if (caller.id === 'tan_blind_test' && !caller.resolved) {
      const g = caller.workingGuess;
      const p = g.postureLabel || '姿势?';
      const f = g.facingLabel || '方向?';
      const a = g.activityLabel || '动作?';
      parts.push(`<span class="ctx-pill status">📝 ${this.escapeHtml(`${p} · ${f} · ${a}`)}</span>`);
    } else if (caller.id === 'skeptic' && !caller.resolved) {
      const left = Math.max(0, (caller.maxProbeTurns || 3) - caller.probesUsed);
      parts.push(`<span class="ctx-pill ${left === 0 ? 'warn' : 'status'}">🔍 追问 ${left}/${caller.maxProbeTurns || 3}</span>`);
      if (caller.workingGuess.itemLabel) {
        parts.push(`<span class="ctx-pill status">暂猜:${this.escapeHtml(caller.workingGuess.itemLabel)}</span>`);
      }
    } else if (caller.id === 'bicker' && !caller.resolved) {
      if (caller.workingGuess.culpritLabel) {
        parts.push(`<span class="ctx-pill status">⚖️ 暂疑:${this.escapeHtml(caller.workingGuess.culpritLabel)}</span>`);
      }
    }

    // 2. Clue Notebook pill (for clue/interrogation callers — hidden on Finale self-divination!)
    if (caller.id !== 'tandaoyou' && caller.id !== 'tan_piggy_duel') {
      const clueCount = caller.discoveredClues.length;
      parts.push(
        `<button type="button" class="ctx-pill btn" data-ctx-clues="1">📋 线索(${clueCount})</button>`
      );
    }

    // 3. Contextual optional quick-action chips (never replaces free typing!)
    if (caller.id === 'tandaoyou' && !caller.resolved) {
      for (const d of WISH_DESTINATIONS) {
        parts.push(
          `<button type="button" class="ctx-pill gold" data-wish-dest="${this.escapeHtml(d.name)}" data-wish-id="${d.id}">✈️ ${this.escapeHtml(d.name.split(' · ')[0])}</button>`
        );
      }
    } else if (!caller.resolved) {
      const quickPrompts: Array<{ label: string; say: string }> =
        caller.id === 'fish'
          ? [
              { label: '问姿势家具', say: '你现在靠着什么家具，脚在动吗？' },
              { label: '问光线方向', say: '你屋里光线从哪边来？靠窗吗？' },
              { label: '问衣服色调', say: '你衣服厚不厚，穿的深色还是浅色？' },
            ]
          : caller.id === 'tan_blind_test'
          ? [
              { label: '问手里声音', say: '你手里有什么声音或味道吗？' },
              { label: '问方位姿势', say: '你现在坐着还是站着，面朝哪个方向？' },
            ]
          : caller.id === 'skeptic' && caller.probesUsed < (caller.maxProbeTurns || 3)
          ? [
              { label: '问声音', say: '摇起来什么声音？' },
              { label: '问气味', say: '闻起来什么味？' },
              { label: '问温度', say: '摸起来冷还是热？' },
              { label: '问重量', say: '拿在手里重不重？' },
            ]
          : caller.id === 'bicker'
          ? [
              { label: '查窗户阳台', say: '窗户开了吗？阳台有什么异常？' },
              { label: '查垃圾桶', say: '垃圾桶里有没有橘子皮？' },
              { label: '问时间线气味', say: '室友几点回来的？谁手上有橘子味？' },
            ]
          : [];

      for (const qp of quickPrompts) {
        parts.push(
          `<button type="button" class="ctx-pill ask" data-ctx-say="${this.escapeHtml(qp.say)}">${this.escapeHtml(qp.label)}</button>`
        );
      }
    } else if (caller.revealResult) {
      parts.push('<button type="button" class="ctx-pill gold" data-ctx-reopen-reveal="1">🔍 看揭晓对比</button>');
    }

    this.callerContextBar.innerHTML = parts.join('');
    this.callerContextBar.classList.remove('hidden');

    this.callerContextBar.querySelector('[data-ctx-clues]')?.addEventListener('click', () => {
      this.clueOpen = !this.clueOpen;
      if (this.clueOpen) {
        this.quickPopover.classList.add('hidden');
        this.renderCluePopover(caller);
        this.cluePopover.classList.remove('hidden');
      } else {
        this.cluePopover.classList.add('hidden');
      }
    });

    this.callerContextBar.querySelectorAll('[data-ctx-say]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const say = (btn as HTMLElement).dataset.ctxSay || '';
        if (say) {
          this.sound.unlock();
          this.sim.handlePlayerMessage(say);
        }
      });
    });

    this.callerContextBar.querySelectorAll('[data-wish-dest]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = btn as HTMLElement;
        this.sound.unlock();
        this.sim.launchChristmasJourney(
          el.dataset.wishDest || '瑞士 · 阿尔卑斯山',
          (el.dataset.wishId as JourneyStopId) || 'alps'
        );
      });
    });

    this.callerContextBar.querySelector('[data-ctx-reopen-reveal]')?.addEventListener('click', () => {
      if (caller.revealResult) this.showRevealSpotlight(caller, caller.revealResult);
    });
  }

  private renderCluePopover(caller: ActiveCallerState): void {
    const cluesHtml =
      caller.discoveredClues.length > 0
        ? caller.discoveredClues
            .map(
              (c) => `<div class="clue-row"><span class="clue-tag">${this.escapeHtml(c.tag)}</span><span>${this.escapeHtml(c.text)}</span></div>`
            )
            .join('')
        : '<div class="clue-empty">还没套出新线索哦，直接在底部提问或点快捷问句试试！</div>';

    const elimHtml =
      caller.eliminated.length > 0
        ? `<div class="clue-elim">已排除：${caller.eliminated.map((x) => this.escapeHtml(x)).join(' · ')}</div>`
        : '';

    this.cluePopover.innerHTML = `
      <div class="clue-pop-head">
        <span>📋 ${this.escapeHtml(caller.name)} · 线索小本本</span>
        <button type="button" class="icon-close-btn small" id="closeClueBtn">✕</button>
      </div>
      <div class="clue-latest"><b>最新发言：</b>${this.escapeHtml(caller.lastLine)}</div>
      <div class="clue-list">${cluesHtml}</div>
      ${elimHtml}
    `;
    this.cluePopover.querySelector('#closeClueBtn')?.addEventListener('click', () => {
      this.clueOpen = false;
      this.cluePopover.classList.add('hidden');
    });
  }

  /** Dramatic Reveal Comparison Spotlight Modal (Section VII!) */
  private showRevealSpotlight(caller: ActiveCallerState, result: CallerRevealResult): void {
    // Capture unblurred visual snapshot from an offscreen CallerCamRenderer so player sees full posture/outfit/item!
    const snapCanvas = document.createElement('canvas');
    snapCanvas.width = 272;
    snapCanvas.height = 292;
    const snapCam = new CallerCamRenderer(snapCanvas);
    snapCam.setCaller({ ...caller, blurred: false, secretRevealed: true }, this.currentTan);
    snapCam.renderFrameNow();
    const snapUrl = snapCam.captureSnapshotDataUrl() || '';

    const armedAt = performance.now() + 300;
    const canRematch =
      caller.id === 'fish' || caller.id === 'tan_blind_test' || caller.id === 'skeptic';

    const rowsHtml = result.rows
      .map(
        (r) => `
        <div class="rev-row ${r.hit ? 'hit' : 'miss'}">
          <span class="rev-dim">${this.escapeHtml(r.label)}</span>
          <span class="rev-guess">你猜：${this.escapeHtml(r.guessed)}</span>
          <span class="rev-truth">${r.hit ? '✅' : '❌'} ${this.escapeHtml(r.actual)}</span>
        </div>
      `
      )
      .join('');

    this.revealModal.innerHTML = `
      <div class="reveal-card">
        <div class="reveal-head">
          <div>
            <div class="reveal-title">${this.escapeHtml(result.title)}</div>
            <div class="reveal-sub">${this.escapeHtml(result.subtitle)}</div>
          </div>
          <button type="button" class="icon-close-btn" data-rev-close="1" aria-label="关闭">✕</button>
        </div>
        <div class="reveal-visual-row">
          ${snapUrl ? `<img src="${snapUrl}" alt="揭晓实景" class="reveal-snap-img" />` : ''}
          <div class="reveal-rows">${rowsHtml}</div>
        </div>
        ${result.rewardNote ? `<div class="reveal-reward">${this.escapeHtml(result.rewardNote)}</div>` : ''}
        <div class="reveal-actions">
          ${canRematch ? '<button type="button" class="btn-ghost" data-rev-rematch="1">🔁 再来一局</button>' : ''}
          <button type="button" class="btn-ghost" data-rev-close="1">留麦聊聊</button>
          <button type="button" class="btn-gold" data-rev-next="1">挂麦接下一位</button>
        </div>
      </div>
    `;
    this.revealModal.classList.remove('hidden');

    const close = () => {
      if (performance.now() < armedAt) return;
      this.revealModal.classList.add('hidden');
    };
    this.revealModal.querySelectorAll('[data-rev-close]').forEach((b) => b.addEventListener('click', close));
    this.revealModal.querySelector('[data-rev-rematch]')?.addEventListener('click', () => {
      if (performance.now() < armedAt) return;
      this.revealModal.classList.add('hidden');
      this.sim.handlePlayerMessage('再来一局！');
    });
    this.revealModal.querySelector('[data-rev-next]')?.addEventListener('click', () => {
      if (performance.now() < armedAt) return;
      this.revealModal.classList.add('hidden');
      this.sim.hangUpCaller();
    });
  }

  private openTalismanDrawer(purpose: 'normal' | 'seal_tan'): void {
    if (this.activeTalisman) return;
    this.activeTalisman = new TalismanDrawer(
      this.shell,
      (res) => {
        this.activeTalisman = null;
        this.studio.showHeldTalisman(res.dataUrl, 9.0);
        this.sim.handleTalismanCreated(res.dataUrl, res.label, purpose);
        if (this.currentCaller) {
          this.renderCallerPiP(this.currentCaller);
        }
      },
      () => {
        this.activeTalisman = null;
      }
    );
  }

  private openPiggyGame(restored: ActivePiggyState | null): void {
    if (this.activePiggy) return;
    this.activePiggy = new PiggyGameOverlay(this.shell, restored);
    // Immediately refresh PiP so duplicate "开盒" button hides while piggy overlay is active!
    if (this.currentCaller) this.renderCallerPiP(this.currentCaller);
    this.sim.setActivePiggyState(this.activePiggy.exportState());

    this.activePiggy.onStateChange = (state) => {
      this.sim.setActivePiggyState(state);
    };
    this.activePiggy.onBoxOpened = (info) => {
      this.sim.handlePiggyBoxEvent(info);
    };
    this.activePiggy.onClose = () => {
      this.activePiggy = null;
      this.sim.setActivePiggyState(null);
      if (this.currentCaller) this.renderCallerPiP(this.currentCaller);
    };
  }

  private openChristmasJourney(journey: JourneyState, tan: TanState): void {
    if (this.activeJourney) return;
    this.revealModal.classList.add('hidden');
    this.drawerBackdrop.classList.add('hidden');
    this.topBannerSlot.innerHTML = '';

    this.activeJourney = new ChristmasJourneyOverlay(this.shell, journey, tan);
    this.activeJourney.onSound = (sfx) => this.playSfx(sfx);
    this.activeJourney.onChat = (sender, text, isTan) => this.sim.pushExternalChat(sender, text, isTan);
    this.activeJourney.onStateChange = (nextState) => this.sim.setJourneyState(nextState);
    this.activeJourney.onComplete = (finalState) => {
      this.activeJourney = null;
      this.sim.completeChristmasJourney(finalState);
    };
  }

  private openTanActionMenu(): void {
    this.quickPopover.classList.add('hidden');
    this.clueOpen = false;
    this.cluePopover.classList.add('hidden');
    this.drawerMode = 'tan';
    this.renderTanActionMenu();
    this.drawerBackdrop.classList.remove('hidden');
  }

  private renderTanActionMenu(): void {
    const tan = this.sim.getTanState();
    const muted = this.sim.tan.isMuted();
    const muteSec = this.sim.tan.muteRemainingSec();
    const sealed = this.sim.tan.isSealed();
    const tanOnMic = !!this.currentCaller && this.sim.isTanCallerId(this.currentCaller.id);

    this.drawerTitleEl.textContent = '⚖️ 处置谭道友 · 直播间权限';

    const statusPills = [
      `<span class="tan-stat-pill ${tan.isMod ? '' : 'warn'}">${
        tan.isMod ? '👑 榜一·场控房管' : '⬇️ 已被撤房管（平民）'
      }</span>`,
      muted
        ? `<span class="tan-stat-pill warn">🔇 禁言中 (${muteSec}s)</span>`
        : '<span class="tan-stat-pill">💬 可发言</span>',
      sealed ? '<span class="tan-stat-pill warn">🟡 亲笔符封印中</span>' : '',
      `<span class="tan-stat-pill">累计违规 ${tan.violations} 次</span>`,
    ].join('');

    const activeVHtml = tan.activeViolation
      ? `<div style="margin-bottom:9px;padding:8px 10px;border-radius:10px;background:rgba(193,18,31,0.22);border:1px solid rgba(245,196,81,0.4);font-size:12px;color:#ffecc9">
           <b>现行违规：</b>${this.escapeHtml(tan.activeViolation.summary)}<br/>
           <span style="color:rgba(255,230,190,0.75)">谭道友狡辩：“${this.escapeHtml(
             tan.activeViolation.excuse
           )}”</span>
         </div>`
      : '';

    this.drawerContent.innerHTML = `
      <div class="tan-status-pills">${statusPills}</div>
      ${activeVHtml}
      <div class="tan-action-grid">
        <button type="button" class="tan-act-btn ${muted ? 'gold' : 'danger'}" data-tan-act="${
          muted ? 'unmute' : 'mute'
        }">
          ${muted ? '🔊 提前解除禁言' : '🔇 临时禁言 (30秒)'}
        </button>
        <button type="button" class="tan-act-btn ${tan.isMod ? 'danger' : 'gold'}" data-tan-act="${
          tan.isMod ? 'demote' : 'restore_mod'
        }">
          ${tan.isMod ? '⬇️ 撤销房管身份' : '👑 恢复房管身份'}
        </button>
        ${
          tanOnMic
            ? '<button type="button" class="tan-act-btn danger" data-tan-act="kick_mic">👢 一脚踢下连麦席</button>'
            : '<button type="button" class="tan-act-btn gold" data-tan-invite="tan_blind_test">🎙️ 拉他上麦盲猜考</button>'
        }
        <button type="button" class="tan-act-btn gold" data-tan-act="talisman_seal">
          🟡 ${this.sim.stats.latestTalismanUrl ? '亲笔灵符贴脸封印' : '画张符贴他脑门'}
        </button>
        <button type="button" class="tan-act-btn" data-tan-act="confiscate">💸 没收虚拟俗钱 (888)</button>
        <button type="button" class="tan-act-btn" data-tan-act="apology">📝 罚写公开检讨书</button>
        <button type="button" class="tan-act-btn" data-tan-act="fine_milktea">🧋 罚送三分糖热奶茶</button>
        <button type="button" class="tan-act-btn" data-tan-act="fine_dumpling">🥟 罚送圣诞热饺子</button>
        <button type="button" class="tan-act-btn" data-tan-act="fine_rocket">🚀 罚刷赔罪超级火箭</button>
        <button type="button" class="tan-act-btn" data-tan-act="forgive">🕊️ 姑且饶他这一回</button>
      </div>

      <div class="rule-box">
        <div class="drawer-section-label" style="margin-top:0">📜 亲立新行规（谭道友会立刻试探漏洞！）</div>
        <div class="rule-presets">
          ${PRESET_CUSTOM_RULES.map(
            (r) =>
              `<button type="button" class="quick-chip" data-preset-rule="${this.escapeHtml(r)}">${this.escapeHtml(
                r
              )}</button>`
          ).join('')}
        </div>
        <div class="rule-input-row">
          <input type="text" class="rule-input" id="customRuleInput" placeholder="自定义一条搞笑新行规…" maxlength="26" />
          <button type="button" class="btn-gold small" id="applyRuleBtn">颁布</button>
        </div>
      </div>
    `;

    this.drawerContent.querySelectorAll('[data-tan-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = (btn as HTMLElement).dataset.tanAct as TanPunishmentType;
        this.drawerBackdrop.classList.add('hidden');
        this.sim.punishTan(act);
      });
    });

    this.drawerContent.querySelector('[data-tan-invite]')?.addEventListener('click', () => {
      this.drawerBackdrop.classList.add('hidden');
      this.sim.acceptCaller('tan_blind_test');
    });

    this.drawerContent.querySelectorAll('[data-preset-rule]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rule = (btn as HTMLElement).dataset.presetRule || '';
        this.drawerBackdrop.classList.add('hidden');
        this.sim.punishTan('new_rule', rule);
      });
    });

    document.getElementById('applyRuleBtn')?.addEventListener('click', () => {
      const inp = document.getElementById('customRuleInput') as HTMLInputElement;
      const rule = inp?.value.trim();
      if (!rule) return;
      this.drawerBackdrop.classList.add('hidden');
      this.sim.punishTan('new_rule', rule);
    });
  }

  private renderQueueDrawer(): void {
    const tan = this.sim.getTanState();
    this.drawerTitleEl.textContent = '🎙️ 候麦席与直播间档案';

    const queueHtml =
      this.currentQueue.length > 0
        ? this.currentQueue
            .map(
              (c) => `
          <div class="queue-card ${c.isVip ? 'vip' : ''}">
            <div style="min-width:0;flex:1">
              <div style="font-size:13px;font-weight:800;color:#ffe28a">${this.escapeHtml(
                c.name
              )} · <span style="font-size:11px;color:#ffd2d6">${this.escapeHtml(c.tag)}</span></div>
              <div style="font-size:11.5px;color:rgba(255,235,205,0.75);margin-top:2px">${this.escapeHtml(
                c.teaser
              )}</div>
            </div>
            <button type="button" class="btn-accept" data-accept-id="${c.id}" ${
              this.currentCaller ? 'disabled style="opacity:0.45"' : ''
            }>接麦</button>
          </div>
        `
            )
            .join('')
        : `<div style="font-size:12.5px;color:rgba(255,235,205,0.62);padding:6px 0">观众正在陆续举手申请连麦…</div>`;

    const titlesHtml =
      this.sim.stats.titles.length > 0
        ? this.sim.stats.titles
            .map((t) => `<span class="title-pill">✦ ${this.escapeHtml(t)}</span>`)
            .join('')
        : '<span style="font-size:12px;color:rgba(255,235,205,0.55)">多算命、写符、猜猪、治谭道友即可解锁限定名号！</span>';

    const canSummonFinale =
      this.sim.stats.finaleChapter.unlocked || this.sim.stats.callersHandled >= 3;

    const tanChallengesHtml = !this.currentCaller
      ? `
        <div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap">
          <button type="button" class="btn-ghost" style="flex:1;font-size:12px;padding:8px" data-open-tan-menu="1">⚖️ 处置谭道友</button>
          <button type="button" class="btn-ghost" style="flex:1;font-size:12px;padding:8px" data-invite-id="tan_piggy_duel">🐷 喊谭道友猜猪</button>
        </div>
        ${
          canSummonFinale && !this.sim.stats.finaleChapter.journeyCompleted
            ? `<button type="button" class="btn-gold" style="width:100%;margin-top:8px" data-invite-id="tandaoyou">🎄 召唤谭道友压轴上麦（开启圣诞旅程）</button>`
            : !this.sim.stats.finaleChapter.journeyCompleted
            ? `<div style="margin-top:8px;font-size:11.5px;color:rgba(255,226,170,0.62);text-align:center">当前：${
                PHASE_LABELS[this.sim.stats.phase]
              } · 继续接麦整活，马上迎来圣诞压轴旅程！</div>`
            : ''
        }
      `
      : '';

    const souvenirBtn =
      this.latestSouvenirUrl || this.sim.stats.finaleChapter.signedOff
        ? `<button type="button" class="btn-ghost" style="width:100%;margin-top:8px" data-reopen-souvenir="1">🖼️ 查看 2026 圣诞纪念海报与成就</button>`
        : '';

    this.drawerContent.innerHTML = `
      <div class="drawer-section-label" style="margin-top:0">正在候麦 (${this.currentQueue.length})</div>
      ${queueHtml}
      <div class="drawer-section-label">今晚直播进度 · ${PHASE_LABELS[this.sim.stats.phase]}</div>
      <div style="font-size:12px;color:#ffebc4;line-height:1.75">
        巅峰在线：<b>${formatCount(this.sim.stats.peakViewers)}</b> ·
        热度：<b>${Math.round(this.sim.stats.heat)}</b> ·
        连麦：<b>${this.sim.stats.callersHandled}</b> ·
        写符：<b>${this.sim.stats.talismansDrawn}</b> ·
        火箭：<b>${this.sim.stats.rocketsReceived}</b>
      </div>
      <div class="drawer-section-label">⚖️ 谭道友今晚挨整档案</div>
      <div style="font-size:12px;color:#ffe2b3;line-height:1.7">
        违规挑衅：<b>${tan.violations}</b> 次 ·
        被禁言：<b>${tan.muteCount}</b> 次 ·
        被撤房管：<b>${tan.demoteCount}</b> 次 ·
        被踢麦：<b>${tan.kickCount}</b> 次 ·
        被贴符：<b>${tan.talismanSealCount}</b> 次 ·
        充公俗钱：<b>${tan.confiscatedCoins}</b>
      </div>
      ${
        tan.memory.classicMoments.length > 0
          ? `<div style="margin-top:5px;font-size:11.5px;color:rgba(255,232,190,0.78)">名场面记录：${tan.memory.classicMoments
              .slice(-4)
              .map((m) => `「${this.escapeHtml(m)}」`)
              .join(' · ')}</div>`
          : ''
      }
      <div class="drawer-section-label">已解锁名号 (${this.sim.stats.titles.length})</div>
      <div class="title-badges">${titlesHtml}</div>
      ${tanChallengesHtml}
      ${souvenirBtn}
    `;

    this.drawerContent.querySelectorAll('[data-accept-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.acceptId as CallerRequest['id'];
        this.drawerBackdrop.classList.add('hidden');
        this.sim.acceptCaller(id);
      });
    });
    this.drawerContent.querySelectorAll('[data-invite-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.inviteId as CallerRequest['id'];
        this.drawerBackdrop.classList.add('hidden');
        this.sim.acceptCaller(id);
      });
    });
    this.drawerContent.querySelector('[data-open-tan-menu]')?.addEventListener('click', () => {
      this.openTanActionMenu();
    });
    this.drawerContent.querySelector('[data-reopen-souvenir]')?.addEventListener('click', () => {
      this.drawerBackdrop.classList.add('hidden');
      this.openSouvenirModal();
    });
  }

  private async openSouvenirModal(): Promise<void> {
    const tan = this.sim.getTanState();
    const url = await generateSouvenirPoster(this.sim.stats, tan, this.sim.journey);
    this.latestSouvenirUrl = url;
    const img = document.getElementById('souvenirImg') as HTMLImageElement;
    const dl = document.getElementById('downloadSouvenirBtn') as HTMLAnchorElement;
    img.src = url;
    dl.href = url;

    // Populate "名场面与成就" tab!
    const recapPane = document.getElementById('souvenirRecapPane')!;
    const moments = tan.memory.classicMoments.length
      ? tan.memory.classicMoments
          .map((m) => `<div class="recap-item">✦ ${this.escapeHtml(m)}</div>`)
          .join('')
      : '<div class="recap-item">✦ 2026 圣诞夜开播封神！</div>';
    const postcards = this.sim.journey.postcards.length
      ? this.sim.journey.postcards
          .map(
            (p) =>
              `<div class="recap-card"><b>📮 ${this.escapeHtml(p.city)}</b><div>${this.escapeHtml(
                p.caption
              )}</div><div class="rc-sub">“${this.escapeHtml(p.blessing)}”</div></div>`
          )
          .join('')
      : '';
    const titles = this.sim.stats.titles.length
      ? this.sim.stats.titles
          .map((t) => `<span class="title-pill">✦ ${this.escapeHtml(t)}</span>`)
          .join('')
      : '<span class="title-pill">✦ 2026圣诞封神大仙</span>';

    recapPane.innerHTML = `
      <div class="drawer-section-label" style="margin-top:0">📜 今晚经典名场面</div>
      <div class="recap-list">${moments}</div>
      ${postcards ? `<div class="drawer-section-label">✈️ 圣诞特别旅程邮戳</div>${postcards}` : ''}
      <div class="drawer-section-label">🏅 已解锁全部江湖名号 (${this.sim.stats.titles.length})</div>
      <div class="title-badges">${titles}</div>
    `;

    this.souvenirTab = 'poster';
    this.souvenirModal.querySelectorAll('.s-tab').forEach((el) => {
      el.classList.toggle('active', (el as HTMLElement).dataset.stab === 'poster');
    });
    document.getElementById('souvenirPosterPane')!.classList.remove('hidden');
    recapPane.classList.add('hidden');
    this.souvenirModal.classList.remove('hidden');
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}

const appRoot = document.getElementById('app');
if (appRoot) {
  new DaxianLiveApp(appRoot);
}
