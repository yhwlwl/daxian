import type { MiracleParticles3DEngine } from '../engine/miracleParticles3D';
import {
  BroadcastChronicle,
  BroadcastStats,
  CabinPlacement,
  TanState,
  V4StoryProgress,
} from '../types';
import { V56A_ASSETS } from './v56aCabinAssetManifest';
import { CabinAmbience, CabinSfx, V56ACabinWorld } from './v56aCabinWorld';

export interface V4Act4Callbacks {
  onSound?: (sfx: CabinSfx) => void;
  onAmbience?: (mode: CabinAmbience) => void;
  isMuted?: () => boolean;
  onToggleMute?: () => boolean;
  onProgressChange: (patch: Partial<V4StoryProgress>) => void;
  onChroniclePatch?: (patch: Partial<BroadcastChronicle>) => void;
  onPlacementsSaved?: (placements: CabinPlacement[]) => void;
  onAwardsGenerated?: (awards: Array<{ title: string; reason: string }>) => void;
  onCakeShared?: (slices: number) => void;
  onAddCoins?: (delta: number, note: string) => void;
  onMoment: (moment: string) => void;
  onComplete: (stars?:MiracleParticles3DEngine) => void;
}

export interface V4Act4Options {
  /** Adapter tag for future snowball fight arrival handoff; defaults to Snow Train arrival */
  entrySource?: 'train' | 'snowball';
}

/**
 * V5.6A Act 4 Coordinator: Snow-Night Alpine Cabin & Runaway Spell -> Balcony Stardust -> Act 5 Galaxy.
 *
 * Completely removes the legacy strawberry cake mini-game and replaces it with:
 * - Natural arrival & door push-in -> Fireplace ignition (cold blue-grey -> warm gold)
 * - Free cozy exploration (fireplace poke, frosted window wipe, penguin, piggy, chair, talisman drying)
 * - 4 distinct causal runaway-spell operations (Draw -> Stabilize -> Rescue Penguin -> Guide Starlight)
 * - Balcony door opening -> Walk out -> Touch preserved talisman -> Edge-first stardust handoff into Act 5 Galaxy.
 */
export class V4Act4CabinOverlay {
  private root: HTMLElement;
  private stageHost: HTMLElement;
  private muteBtn: HTMLButtonElement;
  private world: V56ACabinWorld | null = null;
  private cb: V4Act4Callbacks;
  private destroyed = false;

  constructor(
    container: HTMLElement,
    progress: V4StoryProgress,
    stats: BroadcastStats,
    _tan: TanState,
    chronicle: BroadcastChronicle,
    cb: V4Act4Callbacks,
    _opts: V4Act4Options = {}
  ) {
    this.cb = cb;

    this.root = document.createElement('div');
    this.root.className = 'v4-overlay v4-cabin-overlay v56a-act4-root';
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    container.appendChild(this.root);

    this.root.innerHTML = `
      <div class="v56a-act4-shell" id="act4Host">
        <div class="v56a-stage-host" id="v56aStageHost"></div>
        <button type="button" class="v55-mute-btn" id="v56aMuteBtn" aria-label="切换声音"></button>
      </div>
    `;

    this.stageHost = this.root.querySelector('#v56aStageHost')!;
    this.muteBtn = this.root.querySelector('#v56aMuteBtn') as HTMLButtonElement;
    this.syncMuteButton(this.cb.isMuted?.() ?? false);
    this.muteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const next = this.cb.onToggleMute?.() ?? false;
      this.syncMuteButton(next);
    });

    if (window.location.search.includes('v56aSilent=1')) {
      this.root.classList.add('is-silent-qa');
    }

    // Preload balcony & Act 5 shared backdrop early so handoff has zero load hitch
    this.preloadBalconyAndCabinAssets();

    this.world = new V56ACabinWorld(this.stageHost, progress, stats, chronicle, {
      onSound: (sfx) => this.cb.onSound?.(sfx),
      onAmbience: (mode) => this.cb.onAmbience?.(mode),
      onProgressChange: (patch) => this.cb.onProgressChange(patch),
      onChroniclePatch: (patch) => this.cb.onChroniclePatch?.(patch),
      onMoment: (moment) => this.cb.onMoment(moment),
      onComplete: (stars) => {
        if (this.destroyed) return;
        this.cb.onAmbience?.('none');
        this.cb.onComplete(stars);
      },
    });

    // Expose read-only state inspector for E2E verification scripts
    (window as unknown as { __v56aCabin?: V56ACabinWorld }).__v56aCabin = this.world;
  }

  private syncMuteButton(muted: boolean): void {
    this.muteBtn.textContent = muted ? '开启声音' : '静音';
    this.muteBtn.setAttribute('aria-label', this.muteBtn.textContent);
    this.muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
  }

  private preloadBalconyAndCabinAssets(): void {
    const urls: string[] = [
      V56A_ASSETS.cabin.bgCold,
      V56A_ASSETS.cabin.bgWarm,
      V56A_ASSETS.cabin.balconyNight,
      V56A_ASSETS.props.cushion,
      V56A_ASSETS.props.teacup,
      V56A_ASSETS.props.kettle,
      V56A_ASSETS.props.coaster,
      V56A_ASSETS.props.snowglobe,
      V56A_ASSETS.props.ticket,
    ];
    for (const url of urls) {
      const im = new Image();
      im.src = url;
    }
  }

  public destroy(): void {
    this.destroyed = true;
    this.cb.onAmbience?.('none');
    this.world?.destroy();
    this.world = null;
    if ((window as unknown as { __v56aCabin?: V56ACabinWorld }).__v56aCabin) {
      delete (window as unknown as { __v56aCabin?: V56ACabinWorld }).__v56aCabin;
    }
    this.root.remove();
  }
}
