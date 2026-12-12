import {
  BroadcastChronicle,
  BroadcastStats,
  SnowglobeDesign,
  TanState,
  V4StoryProgress,
} from '../types';
import { V55_ASSETS } from './v55AssetManifest';
import { V55SnowTrain } from './v55SnowTrain';
import { V55SwissMarket } from './v55SwissMarket';

export interface V4Act3Callbacks {
  onSound?: (
    sfx:
      | 'christmas'
      | 'boing'
      | 'magic'
      | 'stamp'
      | 'coin'
      | 'glint'
      | 'pig_win'
      | 'pig_miss'
      | 'wood'
      | 'burp'
      | 'pop'
      | 'paper_slap'
      | 'cup_clink'
      | 'train_whistle'
      | 'window_slap'
      | 'switch_click'
      | 'ticket_slap'
  ) => void;
  onAmbience?: (mode: 'none' | 'market' | 'train' | 'train_tunnel') => void;
  isMuted?: () => boolean;
  onToggleMute?: () => boolean;
  onProgressChange: (patch: Partial<V4StoryProgress>) => void;
  onChroniclePatch?: (patch: Partial<BroadcastChronicle>) => void;
  onSpendOrGiftCoins: (delta: number, note: string) => void;
  onSnowglobeSaved: (sg: SnowglobeDesign) => void;
  onTrainPhotoSaved: (dataUrl: string) => void;
  onMoment: (moment: string) => void;
  onComplete: () => void;
}

/**
 * V5.5 Act 3 Coordinator:
 *   Swiss Christmas Market (S4-01 .. S4-06) -> Snow Country Train (S5-01 .. S5-07) -> Alps Cabin Entry.
 *
 * Preserves reload recovery across:
 *   1. Post-market reward (`swissV55MarketResolved && !swissV55TrainBoarded`)
 *   2. Mid-train free view (`swissV55TrainBoarded && !swissV55PigPresent`)
 *   3. Post-piggy rescue (`swissV55PigPresent && !swissTrainDone`)
 */
export class V4Act3SwissOverlay {
  private root: HTMLElement;
  private stageHost: HTMLElement;
  private muteBtn: HTMLButtonElement;

  private progress: V4StoryProgress;
  private stats: BroadcastStats;
  private chronicle: BroadcastChronicle;
  private cb: V4Act3Callbacks;

  private market: V55SwissMarket | null = null;
  private train: V55SnowTrain | null = null;
  private destroyed = false;

  constructor(
    container: HTMLElement,
    progress: V4StoryProgress,
    stats: BroadcastStats,
    _tan: TanState,
    chronicle: BroadcastChronicle,
    cb: V4Act3Callbacks
  ) {
    this.progress = progress;
    this.stats = stats;
    this.chronicle = chronicle;
    this.cb = cb;

    this.root = document.createElement('div');
    this.root.className = 'v4-overlay v4-scene-overlay v55-act3-root';
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    container.appendChild(this.root);

    this.root.innerHTML = `
      <div class="v4-act3-shell v55-act3-shell" id="act3Host">
        <div class="v55-stage-host" id="v55StageHost"></div>
        <button type="button" class="v55-mute-btn" id="v55MuteBtn" aria-label="切换声音"></button>
      </div>
    `;

    this.stageHost = this.root.querySelector('#v55StageHost')!;
    this.muteBtn = this.root.querySelector('#v55MuteBtn') as HTMLButtonElement;
    this.syncMuteButton(this.cb.isMuted?.() ?? false);
    this.muteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const next = this.cb.onToggleMute?.() ?? false;
      this.syncMuteButton(next);
    });

    if (window.location.search.includes('v55Silent=1')) {
      this.root.classList.add('is-silent-qa');
    }

    this.preloadTrainAndPiggyAssets();

    const startInTrain =
      progress.swissV55Stage === 'train' ||
      Boolean(progress.swissV55TrainBoarded) ||
      progress.swissTrackPhase === 'departed' ||
      Boolean(progress.swissTrainDone);

    if (startInTrain) {
      this.mountTrain();
    } else {
      this.mountMarket();
    }
  }

  private syncMuteButton(muted: boolean): void {
    this.muteBtn.textContent = muted ? '开启声音' : '静音';
    this.muteBtn.setAttribute('aria-label', this.muteBtn.textContent);
    this.muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
  }

  private preloadTrainAndPiggyAssets(): void {
    const urls: string[] = [
      V55_ASSETS.train.platformBoard,
      V55_ASSETS.train.cabinLit,
      V55_ASSETS.train.cabinDark,
      V55_ASSETS.train.tableFg,
      V55_ASSETS.train.windowSash,
      V55_ASSETS.train.bgFarPeaks,
      V55_ASSETS.train.midTown,
      V55_ASSETS.train.midViaduct,
      V55_ASSETS.train.midAlps,
      V55_ASSETS.train.tunnelMouth,
      V55_ASSETS.train.fgTrees,
      V55_ASSETS.train.exteriorNight,
      V55_ASSETS.props.londonTicket,
      ...Array.from({ length: 8 }, (_, i) => `./assets/v55/pig_return_a/${String(i + 1).padStart(2, '0')}.webp`),
      ...Array.from({ length: 8 }, (_, i) => `./assets/v55/pig_return_b/${String(i + 1).padStart(2, '0')}.webp`),
    ];
    for (const url of urls) {
      const im = new Image();
      im.src = url;
    }
  }

  private mountMarket(): void {
    this.train?.destroy();
    this.train = null;
    this.market?.destroy();

    this.market = new V55SwissMarket(
      this.stageHost,
      this.progress,
      this.stats,
      this.chronicle,
      {
        onSound: (sfx) => this.cb.onSound?.(sfx),
        onAmbience: (mode) => this.cb.onAmbience?.(mode),
        onProgressChange: (patch) => {
          Object.assign(this.progress, patch);
          this.cb.onProgressChange(patch);
        },
        onChroniclePatch: (patch) => {
          Object.assign(this.chronicle, patch);
          this.cb.onChroniclePatch?.(patch);
        },
        onMoment: (m) => this.cb.onMoment(m),
        onComplete: () => {
          if (this.destroyed) return;
          this.mountTrain();
        },
      }
    );
  }

  private mountTrain(): void {
    this.market?.destroy();
    this.market = null;
    this.train?.destroy();

    this.train = new V55SnowTrain(
      this.stageHost,
      this.progress,
      this.chronicle,
      {
        onSound: (sfx) => this.cb.onSound?.(sfx),
        onAmbience: (mode) => this.cb.onAmbience?.(mode),
        onProgressChange: (patch) => {
          Object.assign(this.progress, patch);
          this.cb.onProgressChange(patch);
        },
        onChroniclePatch: (patch) => {
          Object.assign(this.chronicle, patch);
          this.cb.onChroniclePatch?.(patch);
        },
        onMoment: (m) => this.cb.onMoment(m),
        onComplete: () => {
          if (this.destroyed) return;
          this.cb.onAmbience?.('none');
          this.cb.onComplete();
        },
      }
    );
  }

  public destroy(): void {
    this.destroyed = true;
    this.cb.onAmbience?.('none');
    this.market?.destroy();
    this.market = null;
    this.train?.destroy();
    this.train = null;
    this.root.remove();
  }
}
