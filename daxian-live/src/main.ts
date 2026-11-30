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
import { generateSouvenirPoster } from './game/souvenir';
import { PRESET_CUSTOM_RULES, WISH_DESTINATIONS } from './game/content';
import {
  ActiveCallerState,
  BroadcastStats,
  CallerRequest,
  ChatMessage,
  CueCard,
  GiftBanner,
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

class DaxianLiveApp {
  private root: HTMLElement;
  private shell!: HTMLElement;
  private sound = new SoundEngine();
  private studio!: LiveStudioRenderer;
  private sim!: BroadcastSimulation;
  private callerCam: CallerCamRenderer | null = null;
  private activePiggy: PiggyGameOverlay | null = null;
  private activeTalisman: TalismanDrawer | null = null;

  // DOM refs
  private viewerCountEl!: HTMLElement;
  private likeCountEl!: HTMLElement;
  private queueBadgeBtn!: HTMLButtonElement;
  private muteBtn!: HTMLButtonElement;
  private chatListEl!: HTMLElement;
  private joinTickerEl!: HTMLElement;
  private giftStackEl!: HTMLElement;
  private micToastSlot!: HTMLElement;
  private cueSlot!: HTMLElement;
  private violationSlot!: HTMLElement;
  private pipSlot!: HTMLElement;
  private quickPopover!: HTMLElement;
  private drawerBackdrop!: HTMLElement;
  private drawerTitleEl!: HTMLElement;
  private drawerContent!: HTMLElement;
  private souvenirModal!: HTMLElement;
  private chatInput!: HTMLInputElement;

  private joinHideTimer = 0;
  private cueHideTimer = 0;
  private violationHideTimer = 0;
  private currentToast: CallerRequest | null = null;
  private currentQueue: CallerRequest[] = [];
  private currentCaller: ActiveCallerState | null = null;
  private currentTan: TanState | null = null;
  private drawerMode: 'queue' | 'tan' = 'queue';
  private latestSouvenirUrl: string | null = null;
  private savedSession: PersistedLiveSave | null = null;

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

    const preliveCueText = saved
      ? `“大仙回来啦！刚才巅峰在线 ${formatCount(saved.stats.peakViewers)}，我挨罚 ${saved.tan.muteCount + saved.tan.demoteCount + saved.tan.talismanSealCount} 次的黑历史都留着呢！”`
      : `“大仙！眼镜扶正了吗？顺便我把您上次六选五精准避开小红猪的战报先藏抽屉里了，随时开播！”`;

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
            <button type="button" class="hud-pill" id="viewerPill" title="当前在线观众（游戏模拟）">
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

        <!-- Contextual Live Overlays (never clutter idle view!) -->
        <div id="micToastSlot"></div>
        <div id="cueSlot"></div>
        <div id="violationSlot"></div>
        <div id="pipSlot"></div>
        <div class="gift-banner-stack" id="giftStack"></div>

        <!-- Always-Visible Live Comment Stream -->
        <section class="chat-zone" aria-label="直播间实时评论区">
          <div class="join-ticker" id="joinTicker"></div>
          <div class="chat-list" id="chatList"></div>
        </section>

        <!-- Quick Live-Riff Popover -->
        <div class="quick-popover hidden" id="quickPopover">
          <button type="button" class="quick-chip" data-say="等感觉来，算卦讲究风水，窗外这雨现在就停！">🌧️ 喊停雨转雪</button>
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
              placeholder="自由提问 / 盲猜改口 / 罚谭道友…"
              autocomplete="off"
              maxlength="90"
            />
            <button type="submit" class="send-btn" id="sendBtn">发话</button>
          </form>
          <button type="button" class="dock-circle-btn" id="quickBtn" title="整活快捷口头禅" aria-label="快捷整活">✨</button>
          <button type="button" class="dock-circle-btn like-btn" id="likeBtn" title="给直播间点赞" aria-label="点赞">❤️</button>
        </footer>

        <!-- Lightweight Shared Slide-Up Sheet (Queue/Stats OR Tan Action Menu!) -->
        <div class="drawer-backdrop hidden" id="drawerBackdrop">
          <div class="drawer-sheet" id="drawerSheet">
            <div class="drawer-head">
              <div class="drawer-title" id="drawerTitle">🎙️ 候麦席与直播间场控</div>
              <button type="button" class="icon-close-btn" id="closeDrawerBtn" aria-label="关闭抽屉">✕</button>
            </div>
            <div id="drawerContent"></div>
          </div>
        </div>

        <!-- Pre-Live Cold Open Screen -->
        <section class="prelive-overlay" id="preliveOverlay">
          <div class="prelive-top">
            <div class="prelive-signal">
              <span class="live-dot" style="position:static"></span>
              <span>2026·12·24 圣诞特别场 · 镜头已就绪</span>
            </div>
            <h1 class="prelive-title">笑死了大仙</h1>
            <p class="prelive-sub">你就是疯狂兔子主播 · 盲猜算命、写符猜猪、立行规治榜一全由你整活</p>
          </div>

          <div class="prelive-bottom">
            <div class="prelive-cue">
              <strong>📝 谭道友（场外举牌）：</strong>
              ${preliveCueText}
            </div>
            ${preliveActionsHtml}
            <div class="prelive-disclaimer">纯虚构互动娱乐模拟 · 不连接真实平台 · 不涉及真实金钱或现实预测</div>
          </div>
        </section>

        <!-- Finale Souvenir Poster Modal -->
        <div class="souvenir-modal hidden" id="souvenirModal">
          <div class="souvenir-card">
            <div class="drawer-head" style="width:100%;margin-bottom:0">
              <div class="drawer-title">🎄 2026 圣诞特别直播留念</div>
              <button type="button" class="icon-close-btn" id="closeSouvenirBtn" aria-label="关闭战报">✕</button>
            </div>
            <img id="souvenirImg" class="souvenir-img" alt="2026圣诞直播战报" />
            <div class="souvenir-actions">
              <a id="downloadSouvenirBtn" class="btn-gold" style="text-align:center;text-decoration:none" download="daxian-2026-christmas-live.png">💾 保存纪念海报</a>
              <button type="button" class="btn-ghost" id="continueLiveBtn">继续嗨播</button>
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
    this.micToastSlot = document.getElementById('micToastSlot')!;
    this.cueSlot = document.getElementById('cueSlot')!;
    this.violationSlot = document.getElementById('violationSlot')!;
    this.pipSlot = document.getElementById('pipSlot')!;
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
        this.renderViolationStrip(tan);
        if (this.callerCam && this.currentCaller) {
          this.callerCam.setCaller(this.currentCaller, tan);
        }
        if (!this.drawerBackdrop.classList.contains('hidden')) {
          if (this.drawerMode === 'tan') this.renderTanActionMenu();
          else this.renderQueueDrawer();
        }
      },
      onWindowChange: (scene) => {
        this.studio.setWindowScene(scene);
        if (scene === 'snow' || scene === 'alps_finale' || scene === 'la_sunset') {
          this.sound.stopRainAmbience();
        }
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
            this.showMicToast(latestToast);
          }
        } else if (!latestToast) {
          this.clearMicToast();
        }
        if (!this.drawerBackdrop.classList.contains('hidden') && this.drawerMode === 'queue') {
          this.renderQueueDrawer();
        }
      },
      onActiveCallerChange: (caller) => {
        this.currentCaller = caller;
        this.studio.setCallerPiPActive(!!caller);
        this.renderCallerPiP(caller);
        if (caller) {
          this.clearMicToast();
          this.studio.lookAt(0.55, -0.35, 3.0);
        }
      },
      onCueCard: (card) => this.renderCueCard(card),
      onRequestPiggyGame: () => this.openPiggyGame(),
      onRequestTalismanDraw: (purpose) => this.openTalismanDrawer(purpose || 'normal'),
      onFinaleReady: () => {
        this.studio.spawnConfetti(26);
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
          this.openPiggyGame();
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
      this.quickPopover.classList.toggle('hidden');
    });

    this.quickPopover.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('button');
      if (!btn) return;
      this.quickPopover.classList.add('hidden');
      if (btn.dataset.action === 'draw') {
        this.openTalismanDrawer('normal');
      } else if (btn.dataset.action === 'piggy') {
        this.openPiggyGame();
      } else if (btn.dataset.action === 'tan_menu') {
        this.openTanActionMenu();
      } else if (btn.dataset.say) {
        this.sim.handlePlayerMessage(btn.dataset.say);
      }
    });

    // Clicking ANY Tan Daoyou chat message opens his sleek Role Action Menu!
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

    const closeSouvenir = () => this.souvenirModal.classList.add('hidden');
    document.getElementById('closeSouvenirBtn')!.addEventListener('click', closeSouvenir);
    document.getElementById('continueLiveBtn')!.addEventListener('click', () => {
      closeSouvenir();
      if (this.currentCaller?.id === 'tandaoyou') {
        this.sim.hangUpCaller();
      }
      this.studio.speak('无尽整活模式开启！继续摇签、写符、治谭道友嗨起来！', 3.2);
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

  private appendChat(msg: ChatMessage): void {
    const item = document.createElement('div');
    item.className = `chat-item${msg.isTan ? ' is-tan' : ''}${msg.isViolation ? ' is-violation' : ''}${msg.isHost ? ' is-host' : ''}${msg.isGift ? ' is-gift' : ''}`;
    if (msg.isTan) {
      item.title = '点击处置或互动谭道友';
    }
    const badgeHtml = msg.badge
      ? `<span class="chat-badge ${msg.badgeType || 'vip'}">${this.escapeHtml(msg.badge)}</span>`
      : '';
    const tanHint = msg.isTan ? `<span class="tan-tap-hint">⚖️</span>` : '';
    item.innerHTML = `${badgeHtml}<span class="chat-sender">${this.escapeHtml(msg.sender)}:</span><span class="chat-text">${this.escapeHtml(msg.text)}</span>${tanHint}`;
    this.chatListEl.appendChild(item);

    while (this.chatListEl.children.length > 46) {
      this.chatListEl.firstElementChild?.remove();
    }
    this.chatListEl.scrollTop = this.chatListEl.scrollHeight;
  }

  private showJoinNotice(text: string): void {
    this.joinTickerEl.textContent = `✨ ${text}`;
    this.joinTickerEl.classList.add('show');
    clearTimeout(this.joinHideTimer);
    this.joinHideTimer = window.setTimeout(() => {
      this.joinTickerEl.classList.remove('show');
    }, 2800);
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
    this.giftStackEl.appendChild(el);
    setTimeout(() => el.remove(), 3400);
  }

  private showMicToast(req: CallerRequest): void {
    this.currentToast = req;
    this.micToastSlot.innerHTML = `
      <div class="mic-toast ${req.isVip ? 'vip' : ''}" id="micToastCard">
        <div class="mic-toast-info">
          <div class="mic-toast-title">
            <span>🎙️ ${this.escapeHtml(req.name)} 申请连麦</span>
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
    this.micToastSlot.querySelector('[data-action="accept"]')?.addEventListener('click', () => {
      this.sound.unlock();
      this.sim.acceptCaller(req.id);
    });
    this.micToastSlot.querySelector('[data-action="dismiss"]')?.addEventListener('click', () => {
      this.sim.dismissCaller(req.id);
    });
  }

  private clearMicToast(): void {
    this.currentToast = null;
    this.micToastSlot.innerHTML = '';
  }

  private renderCueCard(card: CueCard | null): void {
    clearTimeout(this.cueHideTimer);
    if (!card) {
      this.cueSlot.innerHTML = '';
      return;
    }
    this.cueSlot.innerHTML = `
      <div class="cue-note">
        <div class="cue-note-head">
          <span>📝 ${this.escapeHtml(card.from)}</span>
          <button type="button" class="cue-note-close" aria-label="收起">✕</button>
        </div>
        <div class="cue-note-body">${this.escapeHtml(card.text)}</div>
        ${card.actionLabel ? `<button type="button" class="cue-note-cta">${this.escapeHtml(card.actionLabel)}</button>` : ''}
      </div>
    `;
    this.cueSlot.querySelector('.cue-note-close')?.addEventListener('click', () => {
      this.cueSlot.innerHTML = '';
    });
    this.cueSlot.querySelector('.cue-note-cta')?.addEventListener('click', () => {
      this.sound.unlock();
      this.cueSlot.innerHTML = '';
      card.onAction?.();
    });
    this.cueHideTimer = window.setTimeout(() => {
      this.cueSlot.innerHTML = '';
    }, 10500);
  }

  /** Contextual 1-line violation strip (ONLY visible briefly when Tan just broke a rule!) */
  private renderViolationStrip(tan: TanState): void {
    clearTimeout(this.violationHideTimer);
    const v = tan.activeViolation;
    if (!v) {
      this.violationSlot.innerHTML = '';
      return;
    }
    this.violationSlot.innerHTML = `
      <div class="violation-strip" id="violationStrip">
        <div class="violation-strip-text">⚠️ 谭道友：${this.escapeHtml(v.summary)}</div>
        <div class="violation-strip-btns">
          <button type="button" class="v-btn danger" data-v="mute">禁言</button>
          <button type="button" class="v-btn gold" data-v="menu">处置</button>
          <button type="button" class="v-btn ghost" data-v="forgive">饶了</button>
        </div>
      </div>
    `;
    this.violationSlot.querySelector('[data-v="mute"]')?.addEventListener('click', () => {
      this.sound.unlock();
      this.sim.punishTan('mute');
    });
    this.violationSlot.querySelector('[data-v="menu"]')?.addEventListener('click', () => {
      this.sound.unlock();
      this.openTanActionMenu();
    });
    this.violationSlot.querySelector('[data-v="forgive"]')?.addEventListener('click', () => {
      this.sound.unlock();
      this.sim.punishTan('forgive');
    });
    this.violationHideTimer = window.setTimeout(() => {
      this.violationSlot.innerHTML = '';
    }, 14000);
  }

  private renderCallerPiP(caller: ActiveCallerState | null): void {
    if (!caller) {
      this.callerCam?.destroy();
      this.callerCam = null;
      this.pipSlot.innerHTML = '';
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
          <div class="caller-pip-video" id="pipVideoClick" ${isTan ? 'style="cursor:pointer" title="点击处置谭道友"' : ''}>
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
              ${isTan ? '<span style="font-size:10px;color:#ffd88a">⚖️ 点画面处置</span>' : ''}
            </div>
            <div class="caller-pip-actions" id="pipActions"></div>
            <div class="caller-wish-chips" id="pipWishChips"></div>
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
        this.openPiggyGame();
      });
      actionsEl.querySelector('[data-pip="hangup"]')?.addEventListener('click', () => {
        this.sim.hangUpCaller();
      });
    }

    const wishEl = document.getElementById('pipWishChips');
    if (wishEl) {
      if (caller.id === 'tandaoyou' && !caller.resolved) {
        wishEl.innerHTML = WISH_DESTINATIONS.map(
          (d) =>
            `<button type="button" class="wish-chip" data-dest="${d.name}" data-scene="${d.scene}">✈️ ${d.name}</button>`
        ).join('');
        wishEl.querySelectorAll('.wish-chip').forEach((btn) => {
          btn.addEventListener('click', () => {
            const el = btn as HTMLElement;
            this.sim.triggerGrandFinale(
              el.dataset.dest || '瑞士 · 阿尔卑斯山',
              (el.dataset.scene as 'alps_finale' | 'la_sunset' | 'london_lights') || 'alps_finale'
            );
          });
        });
      } else {
        wishEl.innerHTML = '';
      }
    }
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

  private openPiggyGame(): void {
    if (this.activePiggy) return;
    this.activePiggy = new PiggyGameOverlay(this.shell);
    this.activePiggy.onBoxOpened = (info) => {
      this.sim.handlePiggyBoxEvent(info);
    };
    this.activePiggy.onClose = () => {
      this.activePiggy = null;
      if (this.currentCaller) this.renderCallerPiP(this.currentCaller);
    };
  }

  /** Sleek contextual Role Action Menu for 谭道友 (opened by tapping his name/badge/PiP!) */
  private openTanActionMenu(): void {
    this.quickPopover.classList.add('hidden');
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
      `<span class="tan-stat-pill ${tan.isMod ? '' : 'warn'}">${tan.isMod ? '👑 榜一·场控房管' : '⬇️ 已被撤房管（平民）'}</span>`,
      muted
        ? `<span class="tan-stat-pill warn">🔇 禁言中 (${muteSec}s)</span>`
        : '<span class="tan-stat-pill">💬 可发言</span>',
      sealed ? '<span class="tan-stat-pill warn">🟡 亲笔符封印中</span>' : '',
      `<span class="tan-stat-pill">累计违规 ${tan.violations} 次</span>`,
    ].join('');

    const activeVHtml = tan.activeViolation
      ? `<div style="margin-bottom:9px;padding:8px 10px;border-radius:10px;background:rgba(193,18,31,0.22);border:1px solid rgba(245,196,81,0.4);font-size:12px;color:#ffecc9">
           <b>现行违规：</b>${this.escapeHtml(tan.activeViolation.summary)}<br/>
           <span style="color:rgba(255,230,190,0.75)">谭道友狡辩：“${this.escapeHtml(tan.activeViolation.excuse)}”</span>
         </div>`
      : '';

    this.drawerContent.innerHTML = `
      <div class="tan-status-pills">${statusPills}</div>
      ${activeVHtml}
      <div class="tan-action-grid">
        <button type="button" class="tan-act-btn ${muted ? 'gold' : 'danger'}" data-tan-act="${muted ? 'unmute' : 'mute'}">
          ${muted ? '🔊 提前解除禁言' : '🔇 临时禁言 (30秒)'}
        </button>
        <button type="button" class="tan-act-btn ${tan.isMod ? 'danger' : 'gold'}" data-tan-act="${tan.isMod ? 'demote' : 'restore_mod'}">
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
            (r) => `<button type="button" class="quick-chip" data-preset-rule="${this.escapeHtml(r)}">${this.escapeHtml(r)}</button>`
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
              <div style="font-size:13px;font-weight:800;color:#ffe28a">${this.escapeHtml(c.name)} · <span style="font-size:11px;color:#ffd2d6">${this.escapeHtml(c.tag)}</span></div>
              <div style="font-size:11.5px;color:rgba(255,235,205,0.75);margin-top:2px">${this.escapeHtml(c.teaser)}</div>
            </div>
            <button type="button" class="btn-accept" data-accept-id="${c.id}" ${this.currentCaller ? 'disabled style="opacity:0.45"' : ''}>接麦</button>
          </div>
        `
            )
            .join('')
        : `<div style="font-size:12.5px;color:rgba(255,235,205,0.62);padding:6px 0">观众正在陆续举手申请连麦…</div>`;

    const titlesHtml =
      this.sim.stats.titles.length > 0
        ? this.sim.stats.titles.map((t) => `<span class="title-pill">✦ ${this.escapeHtml(t)}</span>`).join('')
        : '<span style="font-size:12px;color:rgba(255,235,205,0.55)">多算命、写符、治谭道友即可解锁限定名号！</span>';

    const phaseLabels: Record<BroadcastStats['phase'], string> = {
      prelive: '开播准备',
      warmup: '直播热身',
      tan_test: '谭道友法力测试',
      heating_up: '直播间升温',
      rule_storm: '行规风波与整活高潮',
      finale_ready: '圣诞压轴已就绪',
      endless: '圣诞封神 · 无尽整活',
    };

    const tanChallengesHtml = !this.currentCaller
      ? `
        <div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap">
          <button type="button" class="btn-ghost" style="flex:1;font-size:12px;padding:8px" data-open-tan-menu="1">⚖️ 处置谭道友</button>
          <button type="button" class="btn-ghost" style="flex:1;font-size:12px;padding:8px" data-invite-id="tan_piggy_duel">🐷 喊谭道友猜猪</button>
        </div>
        ${
          this.sim.stats.finaleChapter.unlocked || this.sim.stats.callersHandled >= 2
            ? `<button type="button" class="btn-gold" style="width:100%;margin-top:8px" data-invite-id="tandaoyou">🎄 召唤谭道友上麦（复盘与圣诞自算）</button>`
            : `<div style="margin-top:8px;font-size:11.5px;color:rgba(255,226,170,0.62);text-align:center">当前阶段：${phaseLabels[this.sim.stats.phase]} · 再多接几位麦、整整谭道友就会自然迎来圣诞压轴！</div>`
        }
      `
      : '';

    const souvenirBtn = this.latestSouvenirUrl
      ? `<button type="button" class="btn-ghost" style="width:100%;margin-top:8px" data-reopen-souvenir="1">🖼️ 查看 2026 圣诞纪念海报</button>`
      : '';

    this.drawerContent.innerHTML = `
      <div class="drawer-section-label" style="margin-top:0">正在候麦 (${this.currentQueue.length})</div>
      ${queueHtml}
      <div class="drawer-section-label">今晚直播间实时战绩 · ${phaseLabels[this.sim.stats.phase]}</div>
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
              .slice(-3)
              .map((m) => `「${this.escapeHtml(m)}」`)
              .join(' · ')}</div>`
          : ''
      }
      <div class="drawer-section-label">已解锁名号</div>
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
    const url = await generateSouvenirPoster(this.sim.stats, this.sim.getTanState());
    this.latestSouvenirUrl = url;
    const img = document.getElementById('souvenirImg') as HTMLImageElement;
    const dl = document.getElementById('downloadSouvenirBtn') as HTMLAnchorElement;
    img.src = url;
    dl.href = url;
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
