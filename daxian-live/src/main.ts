import { Oracle } from './game/oracle';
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
import { AlpsFinaleDirectorOverlay } from './game/finaleAlps';
import { createInitialV4Progress, V4StoryDirector } from './game/v4Director';
import { DebugChapterId, DebugChapterPanel } from './game/debugPanel';
import { loadWorldArchive, V4Act7WorldOverlay } from './game/v4Act7World';
import {
  ChristmasWorldOverlay,
  loadPermanentWorld,
  PermanentWorldArchive,
  savePermanentWorld,
} from './game/christmasWorld';
import { generateSouvenirPoster, SouvenirPosterStyle } from './game/souvenir';
import { PRESET_CUSTOM_RULES, WISH_DESTINATIONS } from './game/content';
import { resolveCallerArtUrl } from './game/assets';
import {
  ActiveCallerState,
  ActivePiggyState,
  BroadcastStats,
  CallerRequest,
  CallerRevealResult,
  ChatMessage,
  CueCard,
  EmptyRevealPromptData,
  GiftBanner,
  JourneyState,
  JourneyStopId,
  PersistedLiveSave,
  TanPunishmentType,
  TanState,
  V4StoryProgress,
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
  act1_opening: '第一幕 · 圣诞开播热场',
  act2_first_call: '算命馆 · 观众连麦',
  act3_challenge: '第三幕 · 暗盒盲猜',
  act4_tan_expose: '第四幕 · 谭道友连麦',
  act5_piggy_chaos: '第五幕 · 每日猜猪',
  act6_case_and_rules: '第六幕 · 断案与行规',
  act7_talisman_snow: '第七幕 · 画符与停雨',
  act8_self_divine: '第八幕 · 自算与出发',
  act9_journey: '第九幕 · 咱们飞过去吧',
  act10_finale: '第十幕 · 阿尔卑斯收官',
  endless: '圣诞小世界 · 自由玩',
};

class DaxianLiveApp {
  private root: HTMLElement;
  private shell!: HTMLElement;
  private sound = new SoundEngine();
  private oracle?:Oracle;
  private studio!: LiveStudioRenderer;
  private sim!: BroadcastSimulation;
  private callerCam: CallerCamRenderer | null = null;
  private activePiggy: PiggyGameOverlay | null = null;
  private activeTalisman: TalismanDrawer | null = null;
  private activeJourney: ChristmasJourneyOverlay | null = null;
  private returningView?:V4Act7WorldOverlay;
  private activeV4: V4StoryDirector | null = null;
  private activeAlpsFinale: AlpsFinaleDirectorOverlay | null = null;
  private activeWorld: ChristmasWorldOverlay | null = null;
  private debugPanel: DebugChapterPanel | null = null;

  // DOM refs
  private viewerCountEl!: HTMLElement;
  private likeCountEl!: HTMLElement;
  private queueBadgeBtn!: HTMLButtonElement;
  private guideBtn!: HTMLButtonElement;
  private muteBtn!: HTMLButtonElement;
  private chatListEl!: HTMLElement;
  private joinTickerEl!: HTMLElement;
  private giftStackEl!: HTMLElement;
  private topBannerSlot!: HTMLElement;
  private pipSlot!: HTMLElement;
  private callerDialogueCard!: HTMLElement;
  private callerContextBar!: HTMLElement;
  private cluePopover!: HTMLElement;
  private revealModal!: HTMLElement;
  private introGuideModal!: HTMLElement;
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
  private souvenirTab: 'comedy' | 'aesthetic' | 'recap' = 'comedy';
  private posterUrls: Partial<Record<SouvenirPosterStyle, string>> = {};
  private latestTribunalVerdict = '';
  private savedSession: PersistedLiveSave | null = null;
  private permanentWorld: PermanentWorldArchive | null = null;
  private clueOpen = false;
  private lastSpokenKey = '';

  constructor(root: HTMLElement) {
    this.root = root;
    this.applySubpathCssVars();
    this.savedSession = loadSavedBroadcast();
    this.permanentWorld = loadPermanentWorld();
    this.mountDOM();
    this.initEngines();
    this.bindUIEvents();
    this.bindViewportObservers();
    this.mountDebugPanel();
  }

  private applySubpathCssVars(): void {
    const base = document.baseURI;
    const vars: Record<string, string> = {
      '--bg-studio-cutout': './assets/studio_bg_cutout.png',
      '--bg-alpine-snow-tall': './assets/v56b/tallSnow.webp',
      '--bg-alpine-snow-wide': './assets/v56b/wideSnow.webp',
      '--bg-alpine-tall': './assets/v56b/tall.webp',
      '--bg-alpine-wide': './assets/v56b/wide.webp',
    };
    const rootStyle = document.documentElement.style;
    for (const [k, rel] of Object.entries(vars)) {
      try {
        rootStyle.setProperty(k, `url("${new URL(rel, base).href}")`);
      } catch {
        rootStyle.setProperty(k, `url("${rel}")`);
      }
    }
  }

  private showAssetFallbackBanner(failedKeys: string[]): void {
    if (document.getElementById('assetFallbackBanner')) return;
    const banner = document.createElement('div');
    banner.id = 'assetFallbackBanner';
    banner.className = 'asset-fallback-banner';
    banner.setAttribute('role', 'alert');
    banner.innerHTML = `
      <span>部分直播间素材未加载（${failedKeys.length} 项），已自动切到保底画面，可继续正常互动。</span>
      <button type="button" id="retryAssetsBtn">刷新重试</button>
    `;
    this.shell.appendChild(banner);
    banner.querySelector('#retryAssetsBtn')?.addEventListener('click', () => {
      window.location.reload();
    });
  }

  private syncStageReservedBottom(): void {
    const shellRect = this.shell.getBoundingClientRect();
    const chatZone = this.shell.querySelector('.chat-zone') as HTMLElement | null;
    if (!chatZone || shellRect.height <= 0) return;
    const czRect = chatZone.getBoundingClientRect();
    const occupiedFromBottom = Math.max(150, shellRect.bottom - czRect.top + 8);
    this.studio?.setReservedBottom(occupiedFromBottom);
  }

  private bindViewportObservers(): void {
    const chatZone = this.shell.querySelector('.chat-zone') as HTMLElement | null;
    if (chatZone && typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => this.syncStageReservedBottom());
      ro.observe(chatZone);
    }

    const vv = window.visualViewport;
    const onViewportChange = () => {
      const fullH = window.innerHeight || 844;
      const visH = vv ? vv.height : fullH;
      const kbOpen = fullH - visH > 120 || visH < 520;
      this.shell.classList.toggle('keyboard-open', kbOpen);
      if (vv && kbOpen) {
        this.shell.style.height = `${Math.round(visH)}px`;
      } else {
        this.shell.style.height = '';
      }
      this.studio?.resize();
      this.syncStageReservedBottom();
    };
    if (vv) {
      vv.addEventListener('resize', onViewportChange);
      vv.addEventListener('scroll', onViewportChange);
    }
    window.addEventListener('resize', () => this.syncStageReservedBottom());
  }

  private mountDebugPanel(): void {
    if (new URLSearchParams(window.location.search).get('debug') !== '1') return;
    this.debugPanel = new DebugChapterPanel(this.root, {
      onSelect: (chapter) => this.debugJumpTo(chapter),
    });
  }

  private debugJumpTo(chapter: DebugChapterId): void {
    this.sound.unlock();
    if (!this.shell.classList.contains('is-live')) this.startLive(false);
    this.hideIntroGuide();
    this.closeDebugOverlays();

    const progress = this.createDebugProgress(chapter);
    this.sim.setV4Progress(progress);
    if(progress.act==='act4_alps_cabin'){
      const sample=this.root.querySelector<HTMLInputElement>('#v58Sample')?.checked;
      this.sim.chronicle.drawnTalismans=[];
      this.sim.stats.latestTalismanUrl=null;
      if(sample){
        const paper=document.createElement('canvas');paper.width=180;paper.height=288;
        const b=paper.getContext('2d')!;
        b.strokeStyle='#932819';b.lineWidth=6;b.lineCap='round';
        b.stroke(new Path2D('M45 76 Q90 68 133 60 M79 44 Q105 110 57 180 L120 140 Q149 176 78 229 M44 124 L141 110'));
        this.sim.chronicle.drawnTalismans.push({dataUrl:paper.toDataURL(),createdAt:Date.now(),label:'测试笔迹',slappedOnTan:false});
      }
    }
    this.shell.dataset.preview=chapter;
    this.openV4Story(progress, chapter === 'act5_tree'?'tree':chapter === 'act5_galaxy'?'galaxy':chapter === 'act5_constellation' ? 'constellation' : undefined);
    if(chapter.startsWith('end')) this.shell.querySelector<HTMLButtonElement>('#a7FormalSignOffBtn')?.dispatchEvent(new MouseEvent('click'));
    this.debugPanel?.setActive(chapter);
  }

  private closeDebugOverlays(): void {
    this.returningView?.destroy();this.returningView=undefined;
    this.activeV4?.destroy();
    this.activeV4 = null;
    this.activeAlpsFinale?.destroy();
    this.activeAlpsFinale = null;
    this.activeWorld?.destroy();
    this.activeWorld = null;
    this.activeJourney?.destroy();
    this.activeJourney = null;
    this.activePiggy?.destroy();
    this.activePiggy = null;
    this.activeTalisman?.destroy();
    this.activeTalisman = null;
    this.drawerBackdrop?.classList.add('hidden');
    this.revealModal?.classList.add('hidden');
    if (this.topBannerSlot) this.topBannerSlot.innerHTML = '';
  }

  private createDebugProgress(chapter: DebugChapterId): V4StoryProgress {
    const progress = createInitialV4Progress();
    const actByChapter: Record<DebugChapterId, V4StoryProgress['act']> = {
      act1_teleport: 'act1_teleport',
      act2_la: 'act2_la',
      act3_market: 'act3_swiss',
      act3_train: 'act3_swiss',
      pig_window:'act3_swiss',
      act3_train_arrival: 'act3_swiss',
      act4_snowball: 'act4_alps_cabin',
      act4_cabin: 'act4_alps_cabin',
      act5_tree:'act5_particles',act5_galaxy:'act5_particles',act5_constellation: 'act5_particles',
      act6_bloom: 'act6_bloom',
      act7_world: 'act7_signoff',
      cabin_fire: 'act4_alps_cabin',
      cabin_explore: 'act4_alps_cabin',
      talisman_anomaly: 'act4_alps_cabin',
      draw_spell: 'act4_alps_cabin',
      stabilize_talisman: 'act4_alps_cabin',
      rescue_penguin: 'act4_alps_cabin',
      guide_starlight: 'act4_alps_cabin',
      balcony_door: 'act4_alps_cabin',
      balcony_talisman: 'act4_alps_cabin',
      talisman_dissolve: 'act4_alps_cabin',
      end0: 'act7_signoff',
      end1: 'act7_signoff',
      end2: 'act7_signoff',
    };
    progress.act = actByChapter[chapter];
    if(progress.act==='act4_alps_cabin'&&!chapter.startsWith('act')){
      progress.snowDuel='finished';progress.swissTrainDone=true;
      progress.cabinV56aStage=chapter as V4StoryProgress['cabinV56aStage'];
      progress.cabinV56aTalismanDried=!['cabin_fire','cabin_explore'].includes(chapter);
    }
    if(progress.act==='act7_signoff')localStorage.removeItem('daxian_test_archive');

    if (chapter === 'pig_window' || chapter === 'act3_train' || chapter === 'act3_train_arrival') {
      progress.swissLanded = true;
      progress.swissMarketSpots = ['sausage', 'scarf', 'nutcracker'];
      progress.swissV55MarketResolved = true;
      progress.swissV55Stage = 'train';
      progress.swissV55TrainBoarded = true;
      progress.swissV55TrainPhase = 'free_view';
      progress.swissTrackPhase = 'departed';
      if(chapter==='pig_window')progress.swissV55TrainPhase='pig_reveal';
      if (chapter === 'act3_train_arrival') {
        progress.swissV55TrainPhase = 'cabin_handoff';
        progress.swissV55PigPresent = true;
        progress.swissV55LondonTicketAcquired = true;
      }
    }
    if (chapter === 'act4_snowball') {
      progress.swissTrainDone = true;
      progress.snowDuel = 'pending';
      progress.snowLevel = 'normal';
    }
    if (chapter === 'act4_cabin') {
      progress.swissTrainDone = true;
      progress.snowDuel = 'finished';
      progress.snowScore = [1, 1];
      progress.cabinV56aStage = 'cabin_arrival';
    }
    if (chapter === 'act5_constellation') {
      progress.cabinV56aStage = 'balcony_talisman';
      progress.cabinV56aTalismanDried = true;
    }
    if (chapter === 'act6_bloom') progress.springStage = 'dawn';
    return progress;
  }

  private mountDOM(): void {
    const saved = this.savedSession;
    const v4Archive = loadWorldArchive();
    const hasWorld = Boolean(v4Archive?.signedOffOnce || v4Archive?.codaSegment!==undefined || this.permanentWorld);
    const worldBtnHtml = hasWorld
      ? `<button type="button" class="prelive-world-btn" id="openWorldFromPreliveBtn">${v4Archive?.codaSegment!==undefined?'回到花谷 · 继续尾声':'✨ 回到圣诞夜 · 重温奇迹与来信'}</button>`
      : '';
    const preliveActionsHtml = saved
      ? `
        <div class="prelive-resume-row">
          <button type="button" class="go-live-btn" id="resumeLiveBtn">🔴 继续刚才的直播</button>
          <button type="button" class="prelive-secondary-btn" id="goLiveBtn">重新开播（清空本局）</button>
          ${worldBtnHtml}
        </div>
      `
      : `
        <div class="prelive-resume-row">
          <button type="button" class="go-live-btn" id="goLiveBtn">🔴 马上开播</button>
          ${worldBtnHtml}
        </div>
      `;

    const savedSummary = saved
      ? saved.activeCaller
        ? `“大仙回来啦，刚才连麦【${saved.activeCaller.name}】还留着呢，直接接着播。”`
        : `“大仙回来啦，刚才最多 ${formatCount(saved.stats.peakViewers)} 人在线，桌上摆件都给你留得好好的。”`
      : `“大仙，眼镜扶正了吗？上次六选五避开小红猪的录像我先收着了，随时开播。”`;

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
            <button type="button" class="hud-pill" id="queueBadgeBtn" title="直播档案">
              <span>直播档案</span>
              <span id="queueCount" hidden>0</span>
            </button>
            <button type="button" class="hud-pill hud-icon-btn guide-q-btn" id="guideBtn" title="直播间玩法说明" aria-label="玩法说明">?</button>
            <button type="button" class="hud-pill hud-icon-btn" id="muteBtn" aria-label="静音切换">🔊</button>
          </div>
        </header>

        <!-- Unified Single-Priority Top Banner Lane (NEVER collides with Daxian's face or desk props!) -->
        <div id="topBannerSlot"></div>
        <div id="pipSlot"></div>
        <div class="gift-banner-stack" id="giftStack"></div>

        <!-- Collapsible Caller Clue Notebook Popover -->
        <div class="clue-popover hidden" id="cluePopover"></div>

        <!-- Separated Caller Dialogue Card + Context Bar + Live Audience Danmaku Stream -->
        <section class="chat-zone" aria-label="连麦对话与直播间评论区">
          <div class="join-ticker" id="joinTicker"></div>
          <div class="caller-dialogue-card hidden" id="callerDialogueCard"></div>
          <div class="caller-context-bar hidden" id="callerContextBar"></div>
          <div class="chat-list" id="chatList"></div>
        </section>

        <!-- Quick Live-Riff Popover -->
        <div class="quick-popover hidden" id="quickPopover">
          <button type="button" class="quick-chip" data-say="算卦讲究个感觉，窗外这雨现在停了吧，该下雪了。">🌧️ 喊停雨转雪</button>
          <button type="button" class="quick-chip" data-say="行规我定的，只能我叫你道友。">📜 提醒行规</button>
          <button type="button" class="quick-chip" data-say="谢谢大哥的超级火箭，祝明年发大财。">🚀 感谢火箭</button>
          <button type="button" class="quick-chip" data-action="draw">🖌️ 亲手画符</button>
          <button type="button" class="quick-chip" data-action="seal_piggy">🟡 给小红猪贴符</button>
          <button type="button" class="quick-chip" data-action="piggy">🐷 每日猜猪</button>
        </div>

        <!-- Bottom Live Input & Action Bar -->
        <footer class="bottom-bar">
          <form class="chat-form" id="chatForm">
            <input
              type="text"
              class="chat-input"
              id="chatInput"
              placeholder="和直播间聊两句…"
              autocomplete="off"
              maxlength="96"
            />
            <button type="submit" class="send-btn" id="sendBtn">发话</button>
          </form>
          <button type="button" class="dock-circle-btn" id="quickBtn" title="快捷整活" aria-label="快捷整活">✨</button>
          <button type="button" class="dock-circle-btn like-btn" id="likeBtn" title="点赞" aria-label="点赞">❤️</button>
        </footer>

        <!-- Lightweight Shared Slide-Up Sheet (Sticky Header!) -->
        <div class="drawer-backdrop hidden" id="drawerBackdrop">
          <div class="drawer-sheet" id="drawerSheet">
            <div class="drawer-head">
              <div class="drawer-title" id="drawerTitle">🎙️ 直播间档案</div>
              <button type="button" class="icon-close-btn" id="closeDrawerBtn" aria-label="关闭抽屉">✕</button>
            </div>
            <div class="drawer-body" id="drawerContent"></div>
          </div>
        </div>

        <!-- Dramatic Reveal Showcase Modal -->
        <div class="reveal-modal hidden" id="revealModal"></div>

        <!-- Opening Direct Guide Overlay (1-tap dismissible, reopenable via top ❓ button) -->
        <div class="intro-guide-modal hidden" id="introGuideModal" role="dialog" aria-label="直播间玩法说明">
          <div class="intro-guide-card">
            <div class="ig-head">
              <div>
                <div class="ig-title">🎙️ 今晚直播间怎么玩</div>
                <div class="ig-sub">桌上的东西都能点，随时可点右上角 ? 重看</div>
              </div>
              <button type="button" class="icon-close-btn" id="closeIntroGuideBtn" aria-label="关闭说明">✕</button>
            </div>

            <div class="ig-section">
              <div class="ig-label">桌上 5 件小法器（直接点）</div>
              <div class="ig-props-grid">
                <div class="ig-prop-pill"><span>🎋</span><b>签筒</b> 摇签运势</div>
                <div class="ig-prop-pill"><span>🖌️</span><b>毛笔</b> 亲手画符</div>
                <div class="ig-prop-pill"><span>🪵</span><b>木牌</b> 翻面换规矩</div>
                <div class="ig-prop-pill"><span>🔮</span><b>水晶球</b> 长按施法</div>
                <div class="ig-prop-pill"><span>🐷</span><b>墨镜猪</b> 正反猜猪</div>
              </div>
            </div>

            <div class="ig-section">
              <div class="ig-list">
                <div class="ig-row"><b>算命馆：</b>点接麦，等指针转到金色区再锁定。金丹开始，内外两针要同时进入各自的亮区。完成九卦可去圣诞旅行。</div>
                <div class="ig-row"><b>📜 谭道友接梗：</b>他是榜一兼场控，陪你斗嘴、考盲猜、玩正反猜猪；破行规时顶部会出现轻提醒条让你处置他。</div>
              </div>
            </div>

            <button type="button" class="btn-gold ig-start-btn" id="dismissIntroGuideBtn">知道了，开始直播</button>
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
            <p class="prelive-sub">你就是大仙本人 · 算卦、画符、猜猪、治榜一，再去圣诞旅途逛一圈</p>
          </div>

          <div class="prelive-bottom">
            <div class="prelive-cue">
              <strong>📝 谭道友（场外）：</strong>
              ${savedSummary}
            </div>
            ${preliveActionsHtml}
            <div class="prelive-disclaimer">纯虚构互动娱乐模拟 · 不连接真实平台 · 不涉及真实金钱或现实预测</div>
          </div>
        </section>

        <!-- Finale Dual-Style Souvenir Poster, Warm Credits & Permanent World Hub Modal -->
        <div class="souvenir-modal hidden" id="souvenirModal">
          <div class="souvenir-card">
            <div class="drawer-head souvenir-head">
              <div class="drawer-title">🎄 2026 圣诞特别直播留念</div>
              <button type="button" class="icon-close-btn" id="closeSouvenirBtn" aria-label="关闭战报">✕</button>
            </div>
            <div class="souvenir-tabs">
              <button type="button" class="s-tab active" data-stab="comedy">🤣 抽象搞笑版</button>
              <button type="button" class="s-tab" data-stab="aesthetic">✨ 精致唯美版</button>
              <button type="button" class="s-tab" data-stab="recap">💌 致谢与名场面</button>
            </div>
            <div class="souvenir-body" id="souvenirPosterPane">
              <img id="souvenirImg" class="souvenir-img" alt="2026圣诞直播纪念海报" />
            </div>
            <div class="souvenir-body hidden" id="souvenirRecapPane"></div>
            <div class="souvenir-actions">
              <a id="downloadSouvenirBtn" class="btn-gold" style="text-align:center;text-decoration:none" download="笑死了大仙-2026圣诞纪念海报-抽象搞笑版.png">💾 保存海报</a>
              <button type="button" class="btn-gold world-launch-btn" id="openWorldFromSouvenirBtn">🎄 圣诞小世界</button>
            </div>
            <div class="souvenir-sub-actions">
              <button type="button" class="btn-ghost" id="continueLiveBtn">留在直播间自由玩</button>
              <button type="button" class="btn-ghost" id="restartLiveBtn">重开新局</button>
            </div>
          </div>
        </div>
      </main>
    `;

    this.shell = document.getElementById('liveShell')!;
    this.viewerCountEl = document.getElementById('viewerCount')!;
    this.likeCountEl = document.getElementById('likeCount')!;
    this.queueBadgeBtn = document.getElementById('queueBadgeBtn') as HTMLButtonElement;
    this.guideBtn = document.getElementById('guideBtn') as HTMLButtonElement;
    this.muteBtn = document.getElementById('muteBtn') as HTMLButtonElement;
    if (this.sound.isMuted()) this.muteBtn.textContent = '🔇';
    this.muteBtn.ariaLabel = this.muteBtn.title = this.sound.isMuted() ? '开启声音' : '静音';
    this.chatListEl = document.getElementById('chatList')!;
    this.joinTickerEl = document.getElementById('joinTicker')!;
    this.giftStackEl = document.getElementById('giftStack')!;
    this.topBannerSlot = document.getElementById('topBannerSlot')!;
    this.pipSlot = document.getElementById('pipSlot')!;
    this.callerDialogueCard = document.getElementById('callerDialogueCard')!;
    this.callerContextBar = document.getElementById('callerContextBar')!;
    this.cluePopover = document.getElementById('cluePopover')!;
    this.revealModal = document.getElementById('revealModal')!;
    this.introGuideModal = document.getElementById('introGuideModal')!;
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
        if (scene === 'clearing') {
          this.sound.softenRainAmbience();
        } else if (scene === 'snow' || scene === 'alps_finale' || scene === 'la_sunset') {
          this.sound.stopRainAmbience();
        }
      },
      onFinaleCakeChange: (active, cut) => {
        this.studio.setFinaleCake(active);
        if (cut !== undefined) this.studio.setCakeCut(cut);
      },
      onTreeTiltedChange: (tilted) => {
        this.studio.setTreeTilted(tilted);
      },
      onPiggyDumplingHeist: () => {
        this.studio.triggerPiggyStealDumpling();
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
        this.chatListEl.classList.toggle('is-calling', !!caller);
        if (caller) {
          this.currentToast = null;
          this.studio.lookAt(0.55, -0.35, 3.0);
        } else {
          this.clueOpen = false;
          this.lastSpokenKey = '';
          this.cluePopover.classList.add('hidden');
        }
        this.renderTopBanner();
        this.renderCallerPiP(caller);
        this.renderCallerDialogueCard(caller);
        this.renderCallerContextBar(caller);
        if (this.clueOpen && caller) this.renderCluePopover(caller);
        requestAnimationFrame(() => this.syncStageReservedBottom());
      },
      onCallerReveal: (caller, result) => {
        this.currentCaller = caller;
        if (result.hitCount > 0) {
          this.studio.spawnConfetti(14);
        }
        this.renderCallerPiP(caller);
        this.renderCallerDialogueCard(caller);
        this.renderCallerContextBar(caller);
        requestAnimationFrame(() => this.syncStageReservedBottom());
      },
      onEmptyRevealPrompt: () => {
        // Free-flow caller mode never blocks reveal with an empty-prompt modal
      },
      onCueCard: (card) => {
        this.currentCue = card;
        this.renderTopBanner();
      },
      onRequestPiggyGame: (restored) => this.openPiggyGame(restored ?? this.sim.getPausedPiggy()),
      onRequestTalismanDraw: (purpose) => this.openTalismanDrawer(purpose || 'normal'),
      onStartJourney: (journey, tan) => this.openChristmasJourney(journey, tan),
      onStartV4Journey: (progress) => this.openV4Story(progress),
      onFinaleReady: () => {
        this.studio.spawnConfetti(28);
      },
      onShowSouvenir: () => this.openSouvenirModal(),
      onSignModeChange: (mode) => this.studio.setSignMode(mode),
      onTalismanFly: (target, dataUrl) => this.studio.triggerTalismanFly(target, dataUrl),
      onSealDeskPiggy: (dataUrl) => this.studio.sealDeskPiggy(dataUrl),
      onSound: (sfx) => this.playSfx(sfx),
    });

    this.studio.setOnAssetFailure((failedKeys) => {
      this.showAssetFallbackBanner(failedKeys);
    });

    this.studio.onInteraction = (hit) => {
      this.sound.unlock();
      if (hit.type === 'cake') {
        this.sim.handleCakeClick();
        return;
      }
      if (hit.type === 'christmas_tree') {
        this.sim.handleStraightenTree();
        return;
      }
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
          this.openPiggyGame(this.sim.getPausedPiggy());
        }
      } else if (
        hit.type === 'daxian_ear' ||
        hit.type === 'daxian_glasses' ||
        hit.type === 'daxian_hat' ||
        hit.type === 'daxian_face'
      ) {
        this.sim.handleDaxianPoke(hit.type);
      }
    };

    this.studio.onCrystalCharged = () => {
      this.sim.handleCrystalCharged();
    };
    this.studio.onRocketHitTree = () => {
      this.sim.handleRocketHitTree();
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
      case 'burp': this.sound.playBurp(); break;
      case 'pop': this.sound.playPop(); break;
      case 'sneeze': this.sound.playSneeze(); break;
      case 'paper_slap': this.sound.playPaperSlap(); break;
      case 'cup_clink': this.sound.playCupClink(); break;
      case 'train_whistle': this.sound.playTrainWhistle(); break;
      case 'window_slap': this.sound.playWindowSlap(); break;
      case 'switch_click': this.sound.playSwitchClick(); break;
      case 'ticket_slap': this.sound.playTicketSlap(); break;
      case 'door_creak': this.sound.playDoorCreak(); break;
      case 'fire_ignite': this.sound.playFireIgnite(); break;
      case 'fire_poke': this.sound.playFirePoke(); break;
      case 'talisman_hum': this.sound.playTalismanHum(); break;
      case 'levitate_whoosh': this.sound.playLevitateWhoosh(); break;
      case 'float_settle': this.sound.playFloatSettle(); break;
      case 'star_chime': this.sound.playStarChime(); break;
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
    this.oracle ??= new Oracle(this.shell,this.sim,()=>this.studio.captionPlaying,i=>{
      const a=this.sound;
      [()=>a.playWoodFlip(),()=>a.playCupClink(),()=>a.playStarChime(),()=>a.playMicRing(),()=>a.playPop(),()=>a.playShakerRattle(),()=>a.playChristmasChime()][i]()
    },(hit,rare)=>{
      this.studio.triggerMood(hit?'celebrate':'shock',1.4)
      if(hit)this.studio.spawnLikeHeart(rare?18:4)
    });
    if (useSaved?.stats.latestTalismanUrl) {
      this.studio.showHeldTalisman(useSaved.stats.latestTalismanUrl, 4.5);
    }
    requestAnimationFrame(() => this.syncStageReservedBottom());
  }

  private showIntroGuide(): void {
    this.quickPopover.classList.add('hidden');
    this.clueOpen = false;
    this.cluePopover.classList.add('hidden');
    this.introGuideModal.classList.remove('hidden');
  }

  private hideIntroGuide(): void {
    this.introGuideModal.classList.add('hidden');
  }

  private restartStory(): void {
    // Stop autosave before reload triggers beforeunload and visibilitychange.
    // The permanent Christmas world has a separate key and survives a restart.
    this.sim.destroy();
    clearSavedBroadcast();
    window.location.reload();
  }

  private bindUIEvents(): void {
    document.getElementById('goLiveBtn')!.addEventListener('click', () => {
      clearSavedBroadcast();
      this.startLive(false);
    });

    document.getElementById('resumeLiveBtn')?.addEventListener('click', () => {
      this.startLive(true);
    });

    document.getElementById('openWorldFromPreliveBtn')?.addEventListener('click', () => {
      this.sound.unlock();
      const v4Archive = loadWorldArchive();
      if (v4Archive && (v4Archive.signedOffOnce||v4Archive.codaSegment!==undefined)) {
        document.getElementById('preliveOverlay')?.classList.add('hidden');
        this.activeV4?.destroy();
        this.activeV4 = null;
        this.returningView=new V4Act7WorldOverlay(
          this.shell,
          v4Archive.stats,
          v4Archive.tan,
          v4Archive.chronicle,
          {
            onSound: (sfx) => this.playSfx(sfx),
            score: cue=>this.sound.alpine(cue),
            isMuted:()=>this.sound.isMuted(),
            onToggleMute:()=>{ this.sound.setMuted(!this.sound.isMuted());return this.sound.isMuted() },
            onArchiveUpdated: () => {},
            onReturnToLive: () => {
              this.returningView?.destroy();
              this.returningView = undefined;
              this.savedSession = loadSavedBroadcast();
              if (!this.shell.classList.contains('is-live')) this.startLive(Boolean(this.savedSession));
              this.activeV4?.destroy();
              this.activeV4 = null;
              this.sim.returnToStudioAfterV4();
              this.oracle?.home();
              this.renderTopBanner();
            },
            onRestartStory: () => {
              this.restartStory();
            },
          },
          true
        );
        return;
      }
      if (this.permanentWorld) {
        this.openChristmasWorld(this.permanentWorld);
      }
    });

    this.guideBtn.addEventListener('click', () => {
      this.sound.unlock();
      this.showIntroGuide();
    });

    document.getElementById('closeIntroGuideBtn')!.addEventListener('click', () => this.hideIntroGuide());
    document.getElementById('dismissIntroGuideBtn')!.addEventListener('click', () => {
      this.sound.unlock();
      this.hideIntroGuide();
    });
    this.introGuideModal.addEventListener('click', (e) => {
      if (e.target === this.introGuideModal) this.hideIntroGuide();
    });

    this.chatInput.addEventListener('focus', () => this.sim?.notifyUserTyping());
    this.chatInput.addEventListener('input', () => this.sim?.notifyUserTyping());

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
      } else if (btn.dataset.action === 'seal_piggy') {
        this.sim.sealDeskPiggyWithTalisman();
      } else if (btn.dataset.action === 'piggy') {
        this.openPiggyGame(this.sim.getPausedPiggy());
      } else if (btn.dataset.say) {
        this.sim.handlePlayerMessage(btn.dataset.say);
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
      this.muteBtn.ariaLabel = this.muteBtn.title = next ? '开启声音' : '静音';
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
    document.getElementById('openWorldFromSouvenirBtn')!.addEventListener('click', () => {
      closeSouvenir();
      const archive = this.buildCurrentWorldArchive();
      savePermanentWorld(archive);
      this.permanentWorld = archive;
      this.openChristmasWorld(archive);
    });
    document.getElementById('continueLiveBtn')!.addEventListener('click', () => {
      closeSouvenir();
      if (this.currentCaller?.id === 'tandaoyou') {
        this.sim.hangUpCaller();
      }
      this.studio.speak('自由玩模式开了，想摇签、画符、猜猪还是进圣诞小世界都行。', 3.4);
    });
    document.getElementById('restartLiveBtn')!.addEventListener('click', () => {
      this.restartStory();
    });

    this.souvenirModal.querySelectorAll('.s-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = (btn as HTMLElement).dataset.stab as 'comedy' | 'aesthetic' | 'recap';
        void this.selectSouvenirTab(tab);
      });
    });

    // Always flush snapshot on page hide / reload (P1-2!)
    window.addEventListener('beforeunload', () => this.sim.saveSnapshot());
    document.addEventListener('visibilitychange', () => {
      this.sound.visibility();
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
   * Unified Single-Priority Top Banner Lane (top: 54px).
   * Guarantees zero overlaps between Sign-Off CTA, Violation Strip, Persistent Tan Stage Guide,
   * Caller PiP, Daxian's face, and desk props!
   */
  private renderTopBanner(): void {
    clearTimeout(this.bannerHideTimer);

    if (this.activeJourney || this.activeV4 || this.activeAlpsFinale || this.activeWorld) {
      this.topBannerSlot.innerHTML = '';
      return;
    }

    // Priority 0: Act 10 Sign-Off CTA takes absolute highest priority and NEVER auto-vanishes!
    if (this.currentCue?.id === 'cue-act10-signoff') {
      this.renderCueBanner(this.currentCue, true, false);
      return;
    }

    // Priority 1: Active Tan Rule-Break Strip (lightweight single rule-break response)
    const v = this.currentTan?.activeViolation;
    if (v && !this.currentCaller) {
      this.topBannerSlot.innerHTML = `
        <div class="top-banner violation-banner" id="violationStrip">
          <div class="tb-text">📜 <b>谭道友</b>：${this.escapeHtml(v.summary)}</div>
          <div class="tb-btns">
            <button type="button" class="v-btn gold" data-v="reminded">提醒一句</button>
            <button type="button" class="v-btn danger" data-v="muted">禁言一会儿</button>
            <button type="button" class="v-btn ghost" data-v="forgiven">算了饶了</button>
          </div>
        </div>
      `;
      this.topBannerSlot.querySelector('[data-v="reminded"]')?.addEventListener('click', () => {
        this.sound.unlock();
        this.sim.handleTanRuleResponse('reminded');
      });
      this.topBannerSlot.querySelector('[data-v="muted"]')?.addEventListener('click', () => {
        this.sound.unlock();
        this.sim.handleTanRuleResponse('muted');
      });
      this.topBannerSlot.querySelector('[data-v="forgiven"]')?.addEventListener('click', () => {
        this.sound.unlock();
        this.sim.handleTanRuleResponse('forgiven');
      });
      return;
    }

    // Priority 2: Light Natural Guide Banner (non-intrusive, dismissible anytime!)
    if (this.currentCue) {
      const isCallGuide = !!this.currentCaller && this.currentCue.id.startsWith('guide-fish-');
      if (!this.currentCaller || isCallGuide) {
        this.renderCueBanner(this.currentCue, !!this.currentCue.persistent, isCallGuide);
        return;
      }
    }

    // Priority 3: Mic Request Toast (when idle & no guide already owns the lane)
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

    this.topBannerSlot.innerHTML = '';
  }

  private renderCueBanner(card: CueCard, persistent: boolean, narrowForPiP: boolean): void {
    const elapsedMs = card.createdAt ? Date.now() - card.createdAt : 0;
    const escalationMs = 45000;
    const showEscalated = Boolean(card.escalatedText && elapsedMs >= escalationMs);
    const displayText = showEscalated && card.escalatedText ? card.escalatedText : card.text;

    this.topBannerSlot.innerHTML = `
      <div class="top-banner cue-banner ${card.id === 'cue-act10-signoff' ? 'vip' : ''} ${
      narrowForPiP ? 'has-pip' : ''
    }" id="cueBannerCard" data-cue-id="${this.escapeHtml(card.id)}">
        <div class="tb-info">
          <div class="tb-head">${card.id === 'guide-act8-finale' ? '' : '🎙️ '}${this.escapeHtml(card.from)}</div>
          <div class="tb-text">${this.escapeHtml(displayText)}</div>
        </div>
        <div class="tb-btns">
          ${
            card.actionLabel
              ? `<button type="button" class="btn-accept" data-cue-cta="1">${this.escapeHtml(
                  card.actionLabel
                )}</button>`
              : ''
          }
          ${
            !persistent
              ? `<button type="button" class="v-btn ghost" data-cue-close="1" aria-label="收起">✕</button>`
              : ''
          }
        </div>
      </div>
    `;
    this.topBannerSlot.querySelector('[data-cue-close]')?.addEventListener('click', () => {
      this.currentCue = null;
      if (card.id.startsWith('guide-')) {
        this.sim.deferCurrentGuide();
      }
      this.renderTopBanner();
    });
    this.topBannerSlot.querySelector('[data-cue-cta]')?.addEventListener('click', () => {
      this.sound.unlock();
      if (card.id === 'guide-act1-shake') {
        const stick = this.sim.handleShakeCup(true);
        this.studio.triggerShaker(stick.rank, stick.title);
        return;
      }
      card.onAction?.();
    });

    if (persistent && card.escalatedText && !showEscalated) {
      // Gently escalate hint clarity if player lingers 18s without dismissing the guide!
      this.bannerHideTimer = window.setTimeout(() => {
        if (this.currentCue?.id === card.id) {
          this.renderTopBanner();
        }
      }, Math.max(1000, escalationMs - elapsedMs));
    } else if (!persistent) {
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
    const badgeHtml = msg.badge
      ? `<span class="chat-badge ${msg.badgeType || 'vip'}">${this.escapeHtml(msg.badge)}</span>`
      : '';
    item.innerHTML = `${badgeHtml}<span class="chat-sender">${this.escapeHtml(
      msg.sender
    )}:</span><span class="chat-text">${this.escapeHtml(msg.text)}</span>${
      msg.isTan ? '<span class="tan-tap-hint">⚖️</span>' : ''
    }`;
    if (msg.isTan) {
      item.title = '点击处置或互动谭道友';
      item.addEventListener('click', () => {
        this.sound.unlock();
        this.openTanActionMenu();
      });
    }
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
    while (this.giftStackEl.children.length >= (this.sim.casting?1:2)) {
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
        this.pipSlot.querySelector('#pipVideoClick')?.addEventListener('click', () => {
          this.sound.unlock();
          this.openTanActionMenu();
        });
      }
    }

    this.callerCam?.setCaller(caller, this.currentTan);

    const lockEl = document.getElementById('pipLockLabel');
    if (lockEl) {
      if (caller.resolved && caller.revealResult) {
        lockEl.textContent = caller.revealResult.title;
        lockEl.style.display = 'block';
      } else if (caller.sealedSecretLabel && !caller.secretRevealed) {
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
      if (this.sim.stats.latestTalismanUrl && !caller.talismanSlappedUrl) {
        btns.push('<button type="button" class="pip-btn ghost" data-pip="slap">贴符</button>');
      }
      if (
        !caller.resolved &&
        (caller.id === 'fish' ||
          caller.id === 'tan_blind_test' ||
          caller.id === 'skeptic' ||
          caller.id === 'bicker' ||
          caller.id === 'gift_box')
      ) {
        const revealBtnLabel =
          caller.id === 'gift_box'
            ? '拆箱揭晓'
            : caller.id === 'skeptic'
            ? '开盖揭晓'
            : '揭晓答案';
        btns.push(`<button type="button" class="pip-btn gold" data-pip="reveal">${revealBtnLabel}</button>`);
      } else if (caller.id === 'tan_piggy_duel' && !this.activePiggy) {
        btns.push('<button type="button" class="pip-btn gold" data-pip="piggy">开盒</button>');
      }
      btns.push('<button type="button" class="pip-btn hangup" data-pip="hangup">挂麦</button>');
      actionsEl.innerHTML = btns.join('');

      actionsEl.querySelector('[data-pip="slap"]')?.addEventListener('click', () => {
        this.sim.slapTalismanOnCaller();
      });
      actionsEl.querySelector('[data-pip="reveal"]')?.addEventListener('click', () => {
        this.sim.triggerCallerReveal();
      });
      actionsEl.querySelector('[data-pip="piggy"]')?.addEventListener('click', () => {
        this.openPiggyGame(this.sim.getPausedPiggy());
      });
      actionsEl.querySelector('[data-pip="hangup"]')?.addEventListener('click', () => {
        this.sim.hangUpCaller(false, true);
      });
    }
  }

  /**
   * Dedicated Separated Caller Dialogue & Clues Card (Milestone 1).
   * Strictly decouples the active caller's speech + discovered clues from live audience danmaku (#chatList)
   * so caller responses are NEVER buried by scrolling broadcast comments.
   */
  private renderCallerDialogueCard(caller: ActiveCallerState | null): void {
    if (!caller) {
      this.callerDialogueCard.classList.add('hidden');
      this.callerDialogueCard.innerHTML = '';
      return;
    }

    const isTan = this.sim.isTanCallerId(caller.id);
    const badgeLabel = isTan ? '榜一连麦' : caller.resolved ? '已揭晓' : '连麦中';
    const spokenKey = `${caller.id}::${caller.lastLine}`;
    const shouldPulse = spokenKey !== this.lastSpokenKey;
    this.lastSpokenKey = spokenKey;

    const clueBtn =
      caller.discoveredClues.length > 0
        ? `<button type="button" class="cdc-mini-btn" data-cdc-clues="1">📋 线索 (${caller.discoveredClues.length})</button>`
        : '';

    const revealPill =
      caller.resolved && caller.revealResult
        ? `<button type="button" class="cdc-mini-btn gold" data-cdc-reopen-reveal="1">${this.escapeHtml(
            caller.revealResult.title
          )} · 明细</button>`
        : '';

    const roommateLive = Boolean(caller.roommateSpeakingUntil && caller.roommateSpeakingUntil > Date.now());
    const dualSpeakersHtml =
      caller.id === 'bicker'
        ? `<div class="cdc-dual-speakers">
             <span class="cdc-speaker-pill${!roommateLive ? ' is-live' : ''}">🍊 熬夜冠军小王</span>
             <span class="cdc-speaker-pill${roommateLive ? ' is-live' : ''}">🕶️ 物理课代表·室友</span>
           </div>`
        : '';

    this.callerDialogueCard.className = `caller-dialogue-card${isTan ? ' is-tan' : ''}`;
    this.callerDialogueCard.innerHTML = `
      <div class="cdc-head">
        <div class="cdc-identity">
          <span class="cdc-badge">${badgeLabel}</span>
          <span class="cdc-name">${this.escapeHtml(caller.name)}</span>
        </div>
        <div class="cdc-head-actions">
          ${clueBtn}
          ${revealPill}
        </div>
      </div>
      ${dualSpeakersHtml}
      <div class="cdc-speech${shouldPulse ? ' pulse' : ''}">${this.escapeHtml(caller.lastLine)}</div>
    `;

    this.callerDialogueCard.querySelector('[data-cdc-clues]')?.addEventListener('click', () => {
      this.clueOpen = !this.clueOpen;
      if (this.clueOpen) {
        this.quickPopover.classList.add('hidden');
        this.renderCluePopover(caller);
        this.cluePopover.classList.remove('hidden');
      } else {
        this.cluePopover.classList.add('hidden');
      }
    });

    this.callerDialogueCard.querySelector('[data-cdc-reopen-reveal]')?.addEventListener('click', () => {
      if (caller.revealResult) this.showRevealSpotlight(caller, caller.revealResult);
    });
  }

  /**
   * Compact single-row Active Caller Context Strip:
   * Natural probe & investigation chips (NEVER exhaustive mechanical answer lists!) + Reveal CTA.
   */
  private renderCallerContextBar(caller: ActiveCallerState | null): void {
    if (!caller) {
      this.callerContextBar.classList.add('hidden');
      this.callerContextBar.innerHTML = '';
      return;
    }

    const parts: string[] = [];

    if (!caller.resolved) {
      const g = caller.workingGuess;
      if (caller.id === 'fish') {
        const picked = [g.colorLabel || g.freeColorText, g.postureLabel, g.facingLabel, g.freeGuessText].filter(Boolean);
        if (picked.length > 0) {
          parts.push(`<span class="ctx-pill status">已猜：${this.escapeHtml(picked.join(' · '))}</span>`);
        }
      } else if (caller.id === 'tan_blind_test') {
        const picked = [g.postureLabel, g.facingLabel, g.activityLabel].filter(Boolean);
        if (picked.length > 0) {
          parts.push(`<span class="ctx-pill status">已猜(${picked.length}/3)：${this.escapeHtml(picked.join(' · '))}</span>`);
        }
      } else if (caller.id === 'skeptic') {
        const guessTxt = g.itemLabel || g.freeItemText || g.freeGuessText;
        if (guessTxt) {
          parts.push(`<span class="ctx-pill status">已猜：${this.escapeHtml(guessTxt)}</span>`);
        }
      } else if (caller.id === 'bicker') {
        const guessTxt = g.culpritLabel || g.freeGuessText;
        if (guessTxt) {
          parts.push(`<span class="ctx-pill status">先怀疑：${this.escapeHtml(guessTxt)}</span>`);
        }
      } else if (caller.id === 'gift_box') {
        const guessTxt = g.giftItemLabel || g.freeItemText || g.freeGuessText;
        if (guessTxt) {
          parts.push(`<span class="ctx-pill status">已猜：${this.escapeHtml(guessTxt)}</span>`);
        }
      }
    }

    if (caller.id === 'tandaoyou' && !caller.resolved) {
      for (const d of WISH_DESTINATIONS) {
        parts.push(
          `<button type="button" class="ctx-pill gold" data-wish-dest="${this.escapeHtml(d.name)}" data-wish-id="${d.id}">✈️ ${this.escapeHtml(d.name.split(' · ')[0])}</button>`
        );
      }
    } else if (!caller.resolved) {
      let quickPrompts: Array<{ label: string; say: string }> = [];
      if (caller.id === 'fish') {
        quickPrompts = [
          { label: '问衣服材质', say: '你身上穿的是啥材质和款式呀？' },
          { label: '问姿势/家具', say: '你现在怎么坐着，窝在哪儿呢？' },
          { label: '问光线背景', say: '屋里光线咋样，背后是啥？' },
        ];
      } else if (caller.id === 'tan_blind_test') {
        quickPrompts = [
          { label: '问姿势', say: '你现在怎么坐着的呀？' },
          { label: '问朝向光线', say: '镜头朝哪边，旁边啥光？' },
          { label: '问手里动静', say: '手里在偷偷干嘛呢，有啥声音？' },
        ];
      } else if (caller.id === 'skeptic') {
        quickPrompts = [
          { label: '摇一摇听声', say: '你摇一摇保温杯，听听啥声音？' },
          { label: '闻闻气味', say: '凑近杯口闻闻有啥味儿？' },
          { label: '摸冷热分量', say: '摸摸杯身冷的热的，重不重？' },
        ];
      } else if (caller.id === 'bicker') {
        quickPrompts = [
          { label: '查垃圾桶', say: '垃圾桶里有没有橘子皮？' },
          { label: '看窗台', say: '窗台和纱窗开着没？' },
          { label: '听室友辩解', say: '让室友说两句，他昨晚干嘛去了？' },
        ];
      } else if (caller.id === 'gift_box') {
        quickPrompts = [
          { label: '晃盒听声', say: '晃一晃礼盒听听啥动静？' },
          { label: '问分量形状', say: '盒子里多重，摸着啥形状？' },
          { label: '闻闻气味', say: '凑近闻闻有啥味道？' },
        ];
      } else if (caller.id === 'choice_divine' && caller.choiceDivineSecret) {
        const s = caller.choiceDivineSecret;
        quickPrompts = [
          { label: `选：${s.optionA.label}`, say: `选${s.optionA.label}` },
          { label: `选：${s.optionB.label}`, say: `选${s.optionB.label}` },
        ];
      } else if (caller.id === 'reverse_quiz' && caller.reverseQuizSecret) {
        if (!caller.reverseHiddenItem) {
          quickPrompts = caller.reverseQuizSecret.options.map((opt) => ({
            label: `藏：${opt.emoji}${opt.label}`,
            say: `我藏的是${opt.label}`,
          }));
        } else {
          quickPrompts = [
            { label: '提示：热乎能吃', say: '给个提示：是热乎能吃的！' },
            { label: '提示：桌面法器', say: '给个提示：是桌面摆件法器，不能吃！' },
            { label: '让他直接猜', say: '不剧透了，你直接猜！' },
          ];
        }
      } else if (caller.id === 'worker') {
        quickPrompts = [
          { label: '断：中特等奖', say: '今晚稳了，特等奖有戏。' },
          { label: '断：喜提大饼', say: '八成是老板画大饼😂' },
        ];
      } else if (caller.id === 'traveler') {
        quickPrompts = [
          { label: '推：洛杉矶', say: '去洛杉矶晒太阳看海！' },
          { label: '推：伦敦', say: '去伦敦看圣诞彩灯！' },
          { label: '推：瑞士', say: '去瑞士阿尔卑斯看雪！' },
        ];
      }

      for (const qp of quickPrompts) {
        parts.push(
          `<button type="button" class="ctx-pill ask" data-ctx-say="${this.escapeHtml(qp.say)}">${this.escapeHtml(qp.label)}</button>`
        );
      }

      if (
        caller.id === 'fish' ||
        caller.id === 'tan_blind_test' ||
        caller.id === 'skeptic' ||
        caller.id === 'bicker' ||
        caller.id === 'gift_box'
      ) {
        const revLabel =
          caller.id === 'gift_box'
            ? '拆箱揭晓'
            : caller.id === 'skeptic'
            ? '开盖揭晓'
            : caller.id === 'tan_blind_test'
            ? '关磨砂揭晓'
            : '揭晓答案';
        parts.push(`<button type="button" class="ctx-pill gold" data-ctx-reveal="1">${revLabel}</button>`);
      }
    } else {
      parts.push('<button type="button" class="ctx-pill ask" data-ctx-say="刚才灯光有点晃眼">刚才灯光晃眼</button>');
      parts.push('<button type="button" class="ctx-pill ask" data-ctx-say="我第一眼说的就是这个">我第一眼说的就是这个</button>');
      if (
        caller.id === 'fish' ||
        caller.id === 'tan_blind_test' ||
        caller.id === 'skeptic' ||
        caller.id === 'gift_box' ||
        caller.id === 'reverse_quiz'
      ) {
        parts.push('<button type="button" class="ctx-pill btn" data-ctx-say="再来一局！">🔁 再来一局</button>');
      }
      parts.push('<button type="button" class="ctx-pill gold" data-ctx-hangup="1">挂麦下一位</button>');
    }

    if (parts.length === 0) {
      this.callerContextBar.classList.add('hidden');
      this.callerContextBar.innerHTML = '';
      return;
    }

    this.callerContextBar.innerHTML = parts.join('');
    this.callerContextBar.classList.remove('hidden');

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
          el.dataset.wishDest || '瑞士 · 阿尔卑斯雪夜',
          (el.dataset.wishId as JourneyStopId) || 'swiss_town'
        );
      });
    });

    this.callerContextBar.querySelector('[data-ctx-reveal]')?.addEventListener('click', () => {
      this.sound.unlock();
      this.sim.triggerCallerReveal();
    });

    this.callerContextBar.querySelector('[data-ctx-hangup]')?.addEventListener('click', () => {
      this.sound.unlock();
      this.sim.hangUpCaller(false, true);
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
        : '<div class="clue-empty">还没问出线索，直接在下面打字问，或者点快捷提问。</div>';

    const elimHtml =
      caller.eliminated.length > 0
        ? `<div class="clue-elim">已排除：${caller.eliminated.map((x) => this.escapeHtml(x)).join(' · ')}</div>`
        : '';

    this.cluePopover.innerHTML = `
      <div class="clue-pop-head">
        <span>📋 ${this.escapeHtml(caller.name)} · 线索记录</span>
        <button type="button" class="icon-close-btn small" id="closeClueBtn">✕</button>
      </div>
      <div class="clue-latest"><b>最新回复：</b>${this.escapeHtml(caller.lastLine)}</div>
      <div class="clue-list">${cluesHtml}</div>
      ${elimHtml}
    `;
    this.cluePopover.querySelector('#closeClueBtn')?.addEventListener('click', () => {
      this.clueOpen = false;
      this.cluePopover.classList.add('hidden');
    });
  }

  /**
   * Playful in-character Tan prompt when player clicks「揭晓」with ZERO guesses!
   * Never fabricates a miss: lets player think more, make a bold blind guess, or explicitly skip.
   */
  private showEmptyRevealModal(prompt: EmptyRevealPromptData): void {
    const armedAt = performance.now() + 260;
    const blindHtml = prompt.blindOptions
      .map(
        (opt) =>
          `<button type="button" class="empty-blind-chip" data-blind-say="${this.escapeHtml(opt.say)}">🎲 ${this.escapeHtml(opt.label)}</button>`
      )
      .join('');

    this.revealModal.innerHTML = `
      <div class="reveal-card empty-reveal-card">
        <div class="reveal-head">
          <div>
            <div class="reveal-title">🎙️ 谭道友拦了一下</div>
            <div class="reveal-sub">${this.escapeHtml(prompt.tanQuip)}</div>
          </div>
          <button type="button" class="icon-close-btn" data-er-close="1" aria-label="关闭">✕</button>
        </div>
        <div class="empty-reveal-hint">${this.escapeHtml(prompt.hint)}</div>
        <div class="empty-blind-box hidden" id="emptyBlindBox">
          <div class="empty-blind-label">随便挑一句蒙一下，或者自己打字猜：</div>
          <div class="empty-blind-list">${blindHtml}</div>
        </div>
        <div class="reveal-actions">
          <button type="button" class="btn-ghost" data-er-think="1">再想想</button>
          <button type="button" class="btn-gold" data-er-blind="1">蒙一个</button>
          <button type="button" class="btn-ghost" data-er-skip="1">这题跳过</button>
        </div>
      </div>
    `;
    this.revealModal.classList.remove('hidden');

    const close = () => {
      if (performance.now() < armedAt) return;
      this.revealModal.classList.add('hidden');
    };
    this.revealModal.querySelector('[data-er-close]')?.addEventListener('click', close);
    this.revealModal.querySelector('[data-er-think]')?.addEventListener('click', () => {
      if (performance.now() < armedAt) return;
      this.revealModal.classList.add('hidden');
      this.chatInput.focus();
    });
    this.revealModal.querySelector('[data-er-blind]')?.addEventListener('click', () => {
      if (performance.now() < armedAt) return;
      const box = this.revealModal.querySelector('#emptyBlindBox');
      if (box) box.classList.remove('hidden');
    });
    this.revealModal.querySelectorAll('[data-blind-say]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const say = (btn as HTMLElement).dataset.blindSay || '';
        this.revealModal.classList.add('hidden');
        if (say) {
          this.sound.unlock();
          this.sim.handlePlayerMessage(say);
        }
      });
    });
    this.revealModal.querySelector('[data-er-skip]')?.addEventListener('click', () => {
      if (performance.now() < armedAt) return;
      this.revealModal.classList.add('hidden');
      this.sim.skipCurrentCaller();
    });
  }

  /** Dramatic Reveal Comparison Spotlight Modal */
  private showRevealSpotlight(caller: ActiveCallerState, result: CallerRevealResult): void {
    const revealedCaller: ActiveCallerState = { ...caller, blurred: false, secretRevealed: true };
    const illustratedUrl = resolveCallerArtUrl(revealedCaller);

    let snapUrl = illustratedUrl || '';
    if (!snapUrl) {
      const snapCanvas = document.createElement('canvas');
      snapCanvas.width = 272;
      snapCanvas.height = 292;
      const snapCam = new CallerCamRenderer(snapCanvas);
      snapCam.setCaller(revealedCaller, this.currentTan);
      snapCam.renderFrameNow();
      snapUrl = snapCam.captureSnapshotDataUrl() || '';
    }

    const armedAt = performance.now() + 300;
    const canRematch =
      caller.id === 'fish' ||
      caller.id === 'tan_blind_test' ||
      caller.id === 'skeptic' ||
      caller.id === 'gift_box' ||
      caller.id === 'reverse_quiz';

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
          ${snapUrl ? `<img src="${snapUrl}" alt="揭晓画面" class="reveal-snap-img" />` : ''}
          <div class="reveal-rows">${rowsHtml}</div>
        </div>
        ${result.rewardNote ? `<div class="reveal-reward">${this.escapeHtml(result.rewardNote)}</div>` : ''}
        <div class="reveal-actions">
          ${canRematch ? '<button type="button" class="btn-ghost" data-rev-rematch="1">🔁 再来一局</button>' : ''}
          <button type="button" class="btn-ghost" data-rev-close="1">留麦聊聊</button>
          <button type="button" class="btn-gold" data-rev-next="1">挂麦继续</button>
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
      this.sim.hangUpCaller(false, true);
    });
  }

  private openTalismanDrawer(purpose: 'normal' | 'seal_tan'): void {
    if (this.activeTalisman) return;
    this.sim.setOverlayBusy(true);
    this.activeTalisman = new TalismanDrawer(
      this.shell,
      (res) => {
        this.activeTalisman = null;
        this.sim.setOverlayBusy(false);
        this.studio.showHeldTalisman(res.dataUrl, 9.0);
        this.sim.handleTalismanCreated(res.dataUrl, res.label, purpose);
        if (this.currentCaller) {
          this.renderCallerPiP(this.currentCaller);
        }
      },
      () => {
        this.activeTalisman = null;
        this.sim.setOverlayBusy(false);
      }
    );
  }

  private openPiggyGame(restored: ActivePiggyState | null): void {
    if (this.activePiggy) return;
    this.sim.setOverlayBusy(true);
    this.activePiggy = new PiggyGameOverlay(this.shell, restored);
    if (this.currentCaller) this.renderCallerPiP(this.currentCaller);
    this.sim.setActivePiggyState(this.activePiggy.exportState());

    this.activePiggy.onStateChange = (state) => {
      this.sim.setActivePiggyState(state);
    };
    this.activePiggy.onBoxOpened = (info) => {
      this.sim.handlePiggyBoxEvent(info);
    };
    this.activePiggy.onReverseStep = (info) => {
      this.sim.handleReversePiggyStep(info);
    };
    this.activePiggy.onReverseComplete = (outcome) => {
      this.sim.handleReversePiggyComplete(outcome);
    };
    this.activePiggy.onClose = () => {
      this.activePiggy = null;
      this.sim.setOverlayBusy(false);
      this.sim.handlePiggyOverlayClosed();
      if (this.currentCaller) this.renderCallerPiP(this.currentCaller);
    };
  }

  private openChristmasJourney(journey: JourneyState, tan: TanState): void {
    if (this.activeJourney || this.activeAlpsFinale) return;
    this.revealModal.classList.add('hidden');
    this.drawerBackdrop.classList.add('hidden');
    this.topBannerSlot.innerHTML = '';

    // If resuming right at the Alps summit stop, launch Act 10 Alps Grand Finale directly!
    if (journey.route[journey.stepIndex] === 'alps' || journey.stepIndex >= journey.route.length - 1) {
      this.openAlpsFinale(journey, tan);
      return;
    }

    this.activeJourney = new ChristmasJourneyOverlay(
      this.shell,
      journey,
      tan,
      structuredClone(this.sim.chronicle)
    );
    this.activeJourney.onSound = (sfx) => this.playSfx(sfx);
    this.activeJourney.onChat = (sender, text, isTan) => this.sim.pushExternalChat(sender, text, isTan);
    this.activeJourney.onStateChange = (nextState) => this.sim.setJourneyState(nextState);
    this.activeJourney.onSouvenirPicked = (souvenir) => this.sim.recordJourneySouvenir(souvenir);
    this.activeJourney.onEnterAlpsFinale = (alpsState) => {
      this.activeJourney = null;
      this.openAlpsFinale(alpsState, this.sim.getTanState());
    };
  }

  private openV4Story(
    progress: V4StoryProgress,
    debugParticleStage?: 'galaxy' | 'constellation' | 'tree' | 'gift',
  ): void {
    if (this.activeV4 || this.activeAlpsFinale) return;
    this.revealModal.classList.add('hidden');
    this.drawerBackdrop.classList.add('hidden');
    this.introGuideModal.classList.add('hidden');
    this.quickPopover.classList.add('hidden');
    this.clueOpen = false;
    this.cluePopover.classList.add('hidden');
    this.topBannerSlot.innerHTML = '';

    this.oracle?.close();
    this.activeV4 = new V4StoryDirector(this.shell, progress, {
      getStats: () => structuredClone(this.sim.stats),
      getTan: () => this.sim.getTanState(),
      getChronicle: () => structuredClone(this.sim.chronicle),
      onSound: (sfx) => this.playSfx(sfx),
      score: cue=>this.sound.alpine(cue),
      onAmbience: (mode) => this.sound.setSceneAmbience(mode),
      isMuted: () => this.sound.isMuted(),
      onToggleMute: () => {
        const next = !this.sound.isMuted();
        this.sound.setMuted(next);
        this.muteBtn.textContent = next ? '🔇' : '🔊';
        this.muteBtn.ariaLabel = this.muteBtn.title = next ? '开启声音' : '静音';
        return next;
      },
      onChroniclePatch: (patch) => this.sim.patchChronicle(patch),
      onProgressPersisted: (next) => this.sim.setV4Progress(next),
      onTalismanAdded: (url, lbl) => this.sim.recordTalismanDirect(url, lbl),
      onAddCoins: (delta, note) => this.sim.addVulgarCoins(delta, note),
      onPostcardSaved: (card) => this.sim.recordLaPostcard(card),
      onSouvenir: (souvenir) => this.sim.recordJourneySouvenir(souvenir),
      onSnowglobeSaved: (sg) => this.sim.recordSnowglobe(sg),
      onTrainPhotoSaved: (url) => this.sim.recordTrainPhoto(url),
      onTreePhotoSaved: (url) => this.sim.recordTreePhoto(url),
      onBloomPhotoSaved: (url) => this.sim.recordBloomPhoto(url),
      onPlacementsSaved: (placements) => this.sim.recordCabinPlacements(placements),
      onAwardsGenerated: (awards) => this.sim.recordAnnualAwards(awards),
      onCakeShared: (slices) => this.sim.recordCabinCakeShared(slices),
      onMoment: (moment) => this.sim.recordExternalMoment(moment),
      onArchiveUpdated: () => {},
      onReturnToLive: () => {
        this.activeV4?.destroy();
        this.activeV4 = null;
        this.sim.returnToStudioAfterV4();
              this.oracle?.home();
        this.renderTopBanner();
      },
      onRestartStory: () => {
        // Clears ONLY mainline story_save — Permanent World Archive stays preserved forever!
        this.restartStory();
      },
    }, debugParticleStage);
  }

  public startV4FromLiveForTest(): void {
    this.sim.startV4Adventure();
  }

  private openAlpsFinale(
    journey: JourneyState,
    tan: TanState,
    initialStage?: 'talisman_dissolve' | 'particle_climax'
  ): void {
    if (this.activeAlpsFinale) return;
    this.topBannerSlot.innerHTML = '';
    this.activeAlpsFinale = new AlpsFinaleDirectorOverlay(
      this.shell,
      journey,
      tan,
      structuredClone(this.sim.chronicle),
      initialStage
    );
    this.activeAlpsFinale.onSound = (sfx) => this.playSfx(sfx);
    this.activeAlpsFinale.onChat = (sender, text, isTan) =>
      this.sim.pushExternalChat(sender, text, isTan);
    this.activeAlpsFinale.onChronicleMoment = (moment) => this.sim.recordExternalMoment(moment);
    this.activeAlpsFinale.onComplete = (finalState, tribunalVerdict) => {
      this.activeAlpsFinale = null;
      this.latestTribunalVerdict = tribunalVerdict;
      this.sim.completeChristmasJourney(finalState);
    };
  }

  private buildCurrentWorldArchive(): PermanentWorldArchive {
    return {
      unlockedAt: Date.now(),
      chronicle: structuredClone(this.sim.chronicle),
      stats: structuredClone(this.sim.stats),
      tan: this.sim.getTanState(),
      journey: structuredClone(this.sim.journey),
      tribunalVerdict: this.latestTribunalVerdict || undefined,
    };
  }

  private openChristmasWorld(archive: PermanentWorldArchive): void {
    if (this.activeWorld) return;
    this.topBannerSlot.innerHTML = '';
    this.activeWorld = new ChristmasWorldOverlay(this.shell, archive, 'tree');
    this.activeWorld.onSound = (sfx) => this.playSfx(sfx);
    this.activeWorld.onClose = () => {
      this.activeWorld = null;
      this.renderTopBanner();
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
            : '<button type="button" class="tan-act-btn gold" data-tan-invite="tan_blind_test">进算命馆</button>'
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
      this.oracle?.open();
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
    this.drawerTitleEl.textContent = '🎙️ 直播间档案';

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
              !this.sim.canAcceptCaller(c.id) ? 'disabled style="opacity:0.45"' : ''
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
        : '<span style="font-size:12px;color:rgba(255,235,205,0.55)">多算命、写符、连麦图一乐就能解锁限定名号！</span>';

    const canSummonFinale = this.sim.stats.finaleChapter.unlocked;
    const showPiggyQuickBtn = !this.currentCaller;
    const isAwaitingSignoff =
      this.sim.stats.phase === 'act10_finale' && !this.sim.stats.finaleChapter.signedOff;

    const tanChallengesHtml = !this.currentCaller
      ? `
        <div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap">
          ${
            showPiggyQuickBtn && !isAwaitingSignoff
              ? `<button type="button" class="btn-ghost" style="flex:1;font-size:12px;padding:8px" data-open-piggy="1">🐷 ${
                  this.sim.getPausedPiggy() ? '继续每日猜猪' : '每日猜猪'
                }</button>`
              : ''
          }
        </div>
        ${
          isAwaitingSignoff
            ? `<button type="button" class="btn-gold" style="width:100%;margin-top:8px" data-perform-signoff="1">🎄 正式下播 · 领取今晚纪念</button>`
            : canSummonFinale && !this.sim.stats.finaleChapter.journeyCompleted
            ? `<button type="button" class="btn-gold" style="width:100%;margin-top:8px" data-invite-id="tandaoyou">🎄 开启圣诞旅程</button>`
            : !this.sim.stats.finaleChapter.journeyCompleted
            ? `<div style="margin-top:8px;font-size:11.5px;color:rgba(255,226,170,0.62);text-align:center">当前：${
                PHASE_LABELS[this.sim.stats.phase]
              } · 完成九卦就能出发</div>`
            : ''
        }
      `
      : '';

    const souvenirBtn =
      Object.keys(this.posterUrls).length > 0 || this.sim.stats.finaleChapter.signedOff
        ? `<button type="button" class="btn-ghost" style="width:100%;margin-top:8px" data-reopen-souvenir="1">🖼️ 查看圣诞纪念与来信</button>`
        : '';

    const v4Archive = loadWorldArchive();
    const worldBtn =
      this.sim.stats.finaleChapter.permanentWorldUnlocked ||
      this.permanentWorld ||
      Boolean(v4Archive && (v4Archive.signedOffOnce || v4Archive.codaSegment !== undefined))
        ? `<button type="button" class="btn-gold" style="width:100%;margin-top:8px" data-open-world="1">✨ 回到圣诞夜 · 重温奇迹与来信</button>`
        : '';

    const momentsList =
      this.sim.chronicle.classicMoments.length > 0
        ? this.sim.chronicle.classicMoments
        : tan.memory.classicMoments;

    this.drawerContent.innerHTML = `
      <div class="drawer-section-label" style="margin-top:0">算命馆 · 已算 ${this.sim.stats.oracle?.rounds??0} 卦</div>
      <div class="drawer-section-label">今晚直播进度 · ${PHASE_LABELS[this.sim.stats.phase]}</div>
      <div style="font-size:12px;color:#ffebc4;line-height:1.75">
        巅峰在线：<b>${formatCount(this.sim.stats.peakViewers)}</b> ·
        热度：<b>${Math.round(this.sim.stats.heat)}</b> ·
        连麦：<b>${this.sim.stats.callersHandled}</b> ·
        写符：<b>${this.sim.stats.talismansDrawn}</b> ·
        火箭：<b>${this.sim.stats.rocketsReceived}</b>
      </div>
      ${
        momentsList.length > 0
          ? `<div style="margin-top:5px;font-size:11.5px;color:rgba(255,232,190,0.78)">真实名场面：${momentsList
              .slice(-4)
              .map((m) => `「${this.escapeHtml(m)}」`)
              .join(' · ')}</div>`
          : ''
      }
      <div class="drawer-section-label">已解锁名号 (${this.sim.stats.titles.length})</div>
      <div class="title-badges">${titlesHtml}</div>
      ${tanChallengesHtml}
      ${souvenirBtn}
      ${worldBtn}
    `;

    this.drawerContent.querySelectorAll('[data-accept-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.acceptId as CallerRequest['id'];
        this.drawerBackdrop.classList.add('hidden');
        if(id==='tandaoyou')this.sim.startV4Adventure();else this.oracle?.open();
      });
    });
    this.drawerContent.querySelectorAll('[data-invite-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.inviteId as CallerRequest['id'];
        this.drawerBackdrop.classList.add('hidden');
        if(id==='tandaoyou')this.sim.startV4Adventure();else this.oracle?.open();
      });
    });
    this.drawerContent.querySelector('[data-open-piggy]')?.addEventListener('click', () => {
      this.drawerBackdrop.classList.add('hidden');
      this.openPiggyGame(this.sim.getPausedPiggy());
    });
    this.drawerContent.querySelector('[data-perform-signoff]')?.addEventListener('click', () => {
      this.drawerBackdrop.classList.add('hidden');
      this.sim.performFormalSignOff();
    });
    this.drawerContent.querySelector('[data-reopen-souvenir]')?.addEventListener('click', () => {
      this.drawerBackdrop.classList.add('hidden');
      void this.openSouvenirModal();
    });
    this.drawerContent.querySelector('[data-open-world]')?.addEventListener('click', () => {
      this.drawerBackdrop.classList.add('hidden');
      const liveV4Archive = loadWorldArchive();
      if (liveV4Archive && (liveV4Archive.signedOffOnce || liveV4Archive.codaSegment !== undefined)) {
        this.activeV4?.destroy();
        this.activeV4 = null;
        this.returningView?.destroy();
        this.returningView = new V4Act7WorldOverlay(
          this.shell,
          liveV4Archive.stats,
          liveV4Archive.tan,
          liveV4Archive.chronicle,
          {
            onSound: (sfx) => this.playSfx(sfx),
            score: (cue) => this.sound.alpine(cue),
            isMuted: () => this.sound.isMuted(),
            onToggleMute: () => {
              this.sound.setMuted(!this.sound.isMuted());
              return this.sound.isMuted();
            },
            onArchiveUpdated: () => {},
            onReturnToLive: () => {
              this.returningView?.destroy();
              this.returningView = undefined;
              this.sim.returnToStudioAfterV4();
              this.oracle?.home();
              this.renderTopBanner();
            },
            onRestartStory: () => {
              this.restartStory();
            },
          },
          true
        );
        return;
      }
      const archive = this.sim.stats.finaleChapter.permanentWorldUnlocked
        ? this.buildCurrentWorldArchive()
        : this.permanentWorld;
      if (archive) {
        savePermanentWorld(archive);
        this.permanentWorld = archive;
        this.openChristmasWorld(archive);
      }
    });
  }

  private async selectSouvenirTab(tab: 'comedy' | 'aesthetic' | 'recap'): Promise<void> {
    this.souvenirTab = tab;
    this.souvenirModal.querySelectorAll('.s-tab').forEach((el) => {
      el.classList.toggle('active', (el as HTMLElement).dataset.stab === tab);
    });
    const posterPane = document.getElementById('souvenirPosterPane')!;
    const recapPane = document.getElementById('souvenirRecapPane')!;

    if (tab === 'recap') {
      posterPane.classList.add('hidden');
      recapPane.classList.remove('hidden');
      return;
    }

    posterPane.classList.remove('hidden');
    recapPane.classList.add('hidden');

    const style: SouvenirPosterStyle = tab;
    if (!this.posterUrls[style]) {
      this.posterUrls[style] = await generateSouvenirPoster(
        this.sim.stats,
        this.sim.getTanState(),
        this.sim.journey,
        this.sim.chronicle,
        style
      );
    }
    const url = this.posterUrls[style]!;
    const img = document.getElementById('souvenirImg') as HTMLImageElement;
    const dl = document.getElementById('downloadSouvenirBtn') as HTMLAnchorElement;
    img.src = url;
    dl.href = url;
    dl.download =
      style === 'aesthetic'
        ? '笑死了大仙-2026圣诞纪念海报-精致唯美版.png'
        : '笑死了大仙-2026圣诞纪念海报-抽象搞笑版.png';
  }

  private async openSouvenirModal(): Promise<void> {
    // Persist the unlocked Permanent Interactive Christmas Mini-World automatically!
    const archive = this.buildCurrentWorldArchive();
    savePermanentWorld(archive);
    this.permanentWorld = archive;

    // Reset cache so latest chronicle moments / cake slices always render fresh
    this.posterUrls = {};
    const tan = this.sim.getTanState();
    const chronicle = this.sim.chronicle;

    // Populate "💌 致谢与名场面" tab with warm Credits, restrained Author Blessing, real cast & moments!
    const recapPane = document.getElementById('souvenirRecapPane')!;

    const realCastNames = ['领衔主演：笑死了大仙', '榜一兼场控：谭道友'];
    const metCallers = new Set<string>();
    chronicle.callerRecords.forEach((c) => {
      if (!metCallers.has(c.name) && c.callerId !== 'tandaoyou' && c.callerId !== 'tan_blind_test') {
        metCallers.add(c.name);
        realCastNames.push(`连麦嘉宾：${c.name}`);
      }
    });

    const mergedMoments =
      chronicle.classicMoments.length > 0 ? chronicle.classicMoments : tan.memory.classicMoments;
    const momentsHtml = mergedMoments.length
      ? mergedMoments
          .map((m) => `<div class="recap-item">✦ ${this.escapeHtml(m)}</div>`)
          .join('')
      : '<div class="recap-item">✦ 2026 圣诞夜直播间留念</div>';

    const souvenirsHtml = chronicle.journeySouvenirs.length
      ? chronicle.journeySouvenirs
          .map(
            (s) =>
              `<div class="recap-card"><b>🎁 ${this.escapeHtml(s.item)}</b><div class="rc-sub">${this.escapeHtml(
                s.note
              )}</div></div>`
          )
          .join('')
      : '';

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
      : '<span class="title-pill">✦ 2026圣诞特别场</span>';

    recapPane.innerHTML = `
      <div class="author-blessing-card">
        <div class="abc-date">2026·06·17  ✦  2026·12·24</div>
        <div class="abc-salute">致 笑死了大仙：</div>
        <div class="abc-body">
          这一年里的那些好笑瞬间、奇奇怪怪的赌约、猜猪、画符、停雨和想去看的世界，
          都被偷偷装进了今晚这间只开给你一个人的圣诞直播间里。<br/><br/>
          圣诞快乐，大仙。愿新的一年平安顺遂、自在尽兴，
          雪山明月、花开晚风，还有发大财，都在前方的路上。
        </div>
        <div class="abc-easter">
          💬 谭道友临走补的最后一条行规：「明年圣诞还得继续开播——圣诞快乐，道友。」
        </div>
      </div>

      <div class="drawer-section-label">🎬 今晚演职员表（仅记录你真实遇见的伙伴）</div>
      <div class="credits-list">
        ${realCastNames.map((n) => `<span class="credit-pill">${this.escapeHtml(n)}</span>`).join('')}
      </div>

      <div class="drawer-section-label">📜 今晚真实名场面</div>
      <div class="recap-list">${momentsHtml}</div>
      ${souvenirsHtml ? `<div class="drawer-section-label">🎁 圣诞旅途纪念品</div>${souvenirsHtml}` : ''}
      ${postcards ? `<div class="drawer-section-label">✈️ 圣诞特别旅程邮戳</div>${postcards}` : ''}
      <div class="drawer-section-label">🏅 已解锁全部江湖名号 (${this.sim.stats.titles.length})</div>
      <div class="title-badges">${titles}</div>
    `;

    await this.selectSouvenirTab('comedy');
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
  const app = new DaxianLiveApp(appRoot);
  (window as unknown as Record<string, unknown>).__DAXIAN_APP__ = app;
}
