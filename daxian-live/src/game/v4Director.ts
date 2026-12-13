import { snowball } from './snowball.js';
import { V4Act1Overlay } from './v4Act1Teleport';
import { V4Act2LAOverlay } from './v4Act2LA';
import { V4Act3SwissOverlay } from './v4Act3Swiss';
import { V4Act4CabinOverlay } from './v4Act4Cabin';
import { V4Act5ParticlesOverlay } from './v4Act5Particles';
import { V4Act6BloomOverlay } from './v4Act6Bloom';
import { V4Act7WorldOverlay } from './v4Act7World';
import {
  BroadcastChronicle,
  BroadcastStats,
  CabinPlacement,
  LaPostcardData,
  SnowglobeDesign,
  TanState,
  V4ActId,
  V4PermanentWorldArchive,
  V4StoryProgress,
} from '../types';

export function createInitialV4Progress(): V4StoryProgress {
  return {
    act: 'studio',
    act1Step: 'self_divine',
    laLanded: false,
    laExploredSpots: [],
    laCluesFound: [],
    laPiggyFound: false,
    laReversePiggyDone: false,
    laFerrisDone: false,
    laLondonCameoDone: false,
    laDaxianX: 0.2,
    swissLanded: false,
    swissMarketSpots: [],
    swissBargainDone: false,
    swissSnowglobeDone: false,
    swissTrackPhase: 'dispatch_crew',
    swissTrainDone: false,
    swissDaxianX: 0.42,
    cabinDoorOpened: false,
    cabinFireplaceLit: false,
    cabinExploredSpots: [],
    cabinPlacementsDone: false,
    cabinCallbacksDone: false,
    cabinAwardsDone: false,
    cabinCakeDone: false,
  };
}

export interface V4DirectorHost {
  getStats: () => BroadcastStats;
  getTan: () => TanState;
  getChronicle: () => BroadcastChronicle;
  onSound: (
    sfx:
      | 'shaker'
      | 'glint'
      | 'magic'
      | 'christmas'
      | 'stamp'
      | 'mic'
      | 'boing'
      | 'pig_win'
      | 'pig_miss'
      | 'coin'
      | 'wood'
      | 'rocket'
      | 'burp'
      | 'pop'
      | 'sneeze'
      | 'paper_slap'
      | 'cup_clink'
      | 'train_whistle'
      | 'window_slap'
      | 'switch_click'
      | 'ticket_slap'
      | 'door_creak'
      | 'fire_ignite'
      | 'fire_poke'
      | 'talisman_hum'
      | 'levitate_whoosh'
      | 'float_settle'
      | 'star_chime'
  ) => void;
  onAmbience?: (
    mode:
      | 'none'
      | 'market'
      | 'train'
      | 'train_tunnel'
      | 'cabin_cold'
      | 'cabin_warm'
      | 'balcony_night'
  ) => void;
  score?: (cue:string)=>void;
  isMuted?: () => boolean;
  onToggleMute?: () => boolean;
  onChroniclePatch?: (patch: Partial<BroadcastChronicle>) => void;
  onProgressPersisted: (progress: V4StoryProgress) => void;
  onTalismanAdded: (dataUrl: string, label: string) => void;
  onAddCoins: (delta: number, note: string) => void;
  onPostcardSaved: (card: LaPostcardData) => void;
  onSouvenir: (souvenir: import('../types').ChronicleSouvenir) => void;
  onSnowglobeSaved: (sg: SnowglobeDesign) => void;
  onTrainPhotoSaved: (dataUrl: string) => void;
  onTreePhotoSaved: (dataUrl: string) => void;
  onBloomPhotoSaved: (dataUrl: string) => void;
  onPlacementsSaved: (placements: CabinPlacement[]) => void;
  onAwardsGenerated: (awards: Array<{ title: string; reason: string }>) => void;
  onCakeShared: (slices: number) => void;
  onMoment: (moment: string) => void;
  onArchiveUpdated: (archive: V4PermanentWorldArchive) => void;
  onRestartStory: () => void;
  onReturnToLive: () => void;
}

/**
 * Single Mainline V4.0 Story State Machine (`《咱们飞过去吧》`).
 *
 * Strictly enforces sequential non-skippable act progression across ALL 7 Acts:
 *   studio -> act1_teleport -> act2_la (+ London cameo) -> act3_swiss -> act4_alps_cabin
 *   -> act5_particles (Three.js WebGL2 + UnrealBloom) -> act6_bloom (Feathered Melt & Letter)
 *   -> act7_signoff (One-Time Formal Sign-Off & Dual-Save Permanent Christmas World)
 *
 * Every sub-step, keepsake, coin balance, and cabin placement persists immediately
 * so browser refreshes seamlessly resume at the exact mid-act checkpoint.
 */
export class V4StoryDirector {
  private container: HTMLElement;
  private progress: V4StoryProgress;
  private host: V4DirectorHost;
  private activeOverlay: { destroy: () => void } | null = null;
  private act5FromBalcony = false;
  private debugParticleStage?: 'galaxy' | 'constellation' | 'tree' | 'gift';

  constructor(
    container: HTMLElement,
    initialProgress: V4StoryProgress,
    host: V4DirectorHost,
    debugParticleStage?: 'galaxy' | 'constellation' | 'tree' | 'gift',
  ) {
    this.container = container;
    this.progress = structuredClone(initialProgress);
    this.host = host;
    this.debugParticleStage = debugParticleStage;

    if (this.progress.act === 'studio') {
      this.progress.act = 'act1_teleport';
      this.persist();
    }
    this.mountCurrentAct();
  }

  public getProgress(): V4StoryProgress {
    return structuredClone(this.progress);
  }

  private patchProgress(patch: Partial<V4StoryProgress>): void {
    Object.assign(this.progress, patch);
    this.persist();
  }

  private persist(): void {
    this.host.onProgressPersisted(structuredClone(this.progress));
  }

  private advanceTo(nextAct: V4ActId): void {
    this.host.onAmbience?.('none');
    this.activeOverlay?.destroy();
    this.activeOverlay = null;
    this.progress.act = nextAct;
    this.persist();
    this.mountCurrentAct();
  }

  private mountCurrentAct(): void {
    this.activeOverlay?.destroy();
    this.activeOverlay = null;

    const act = this.progress.act;
    if (act === 'act1_teleport') {
      this.activeOverlay = new V4Act1Overlay(
        this.container,
        this.progress,
        this.host.getStats(),
        this.host.getTan(),
        this.host.getChronicle(),
        {
          onSound: (sfx) => this.host.onSound(sfx),
          onProgressChange: (p) => this.patchProgress(p),
          score:this.host.score,
          onTalismanAdded: (url, lbl) => this.host.onTalismanAdded(url, lbl),
          onMoment: (m) => this.host.onMoment(m),
          onComplete: () => this.advanceTo('act2_la'),
        }
      );
      return;
    }

    if (act === 'act2_la') {
      this.activeOverlay = new V4Act2LAOverlay(
        this.container,
        this.progress,
        this.host.getTan(),
        this.host.getChronicle(),
        {
          onSound: (sfx) => this.host.onSound(sfx),
          onProgressChange: (p) => this.patchProgress(p),
          onAddCoins: (d, note) => this.host.onAddCoins(d, note),
          onPostcardSaved: (card) => this.host.onPostcardSaved(card),
          onSouvenir: (souvenir) => this.host.onSouvenir(souvenir),
          onMoment: (m) => this.host.onMoment(m),
          onComplete: () => this.advanceTo('act3_swiss'),
        }
      );
      return;
    }

    if (act === 'act3_swiss') {
      this.activeOverlay = new V4Act3SwissOverlay(
        this.container,
        this.progress,
        this.host.getStats(),
        this.host.getTan(),
        this.host.getChronicle(),
        {
          onSound: (sfx) => this.host.onSound(sfx),
          onAmbience: (mode) => this.host.onAmbience?.(mode),
          isMuted: () => this.host.isMuted?.() ?? false,
          onToggleMute: () => this.host.onToggleMute?.() ?? false,
          onProgressChange: (p) => this.patchProgress(p),
          onChroniclePatch: (patch) => this.host.onChroniclePatch?.(patch),
          onSpendOrGiftCoins: (d, note) => this.host.onAddCoins(d, note),
          onSnowglobeSaved: (sg) => this.host.onSnowglobeSaved(sg),
          onTrainPhotoSaved: (url) => this.host.onTrainPhotoSaved(url),
          onMoment: (m) => this.host.onMoment(m),
          onComplete: () => {
            this.progress.snowDuel='pending';
            this.advanceTo('act4_alps_cabin');
          },
        }
      );
      return;
    }

    if (act === 'act4_alps_cabin') {
      // Explicit pending marker keeps earlier cabin saves inside the cabin.
      if (this.progress.snowDuel==='pending') {
        this.activeOverlay=snowball(this.container,this.progress.snowLevel,this.host,
          snowLevel=>this.patchProgress({snowLevel}), (snowLevel,snowScore)=>{
            if(this.progress.snowDuel!=='pending') return;
            this.patchProgress({snowLevel,snowScore,snowDuel:'finished'});
            this.mountCurrentAct();
          });
        return;
      }
      this.activeOverlay = new V4Act4CabinOverlay(
        this.container,
        this.progress,
        this.host.getStats(),
        this.host.getTan(),
        this.host.getChronicle(),
        {
          onSound: (sfx) => this.host.onSound(sfx),
          onAmbience: (mode) => this.host.onAmbience?.(mode),
          isMuted: () => this.host.isMuted?.() ?? false,
          onToggleMute: () => this.host.onToggleMute?.() ?? false,
          onProgressChange: (p) => this.patchProgress(p),
          onChroniclePatch: (patch) => this.host.onChroniclePatch?.(patch),
          onPlacementsSaved: (pl) => this.host.onPlacementsSaved(pl),
          onAwardsGenerated: (aw) => this.host.onAwardsGenerated(aw),
          onCakeShared: (slices) => this.host.onCakeShared(slices),
          onAddCoins: (d, note) => this.host.onAddCoins(d, note),
          onMoment: (m) => this.host.onMoment(m),
          onComplete: () => {
            this.act5FromBalcony = true;
            const canvas=this.container.querySelector<HTMLCanvasElement>('.v56a-canvas');
            this.advanceTo('act5_particles');
            const layer=this.container.querySelector('.is-stardust-handoff');
            if(canvas&&layer){
              // Keep the last rendered frame above WebGL through initial shader compilation.
              canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;z-index:12;pointer-events:none';
              layer.append(canvas);
              let frames=0;
              const reveal=()=>{
                if(!canvas.isConnected)return;
                if(++frames<4){requestAnimationFrame(reveal);return}
                const fade=canvas.animate([{opacity:1},{opacity:0}],{duration:950,delay:150,fill:'both'});
                fade.onfinish=()=>canvas.remove();
              };
              requestAnimationFrame(reveal);
            }
          },
        }, {entrySource:this.progress.snowScore?'snowball':'train'}
      );
      return;
    }

    if (act === 'act5_particles') {
      const fromBalcony = this.act5FromBalcony;
      this.act5FromBalcony = false;
      this.activeOverlay = new V4Act5ParticlesOverlay(
        this.container,
        this.host.getStats(),
        this.host.getChronicle(),
        {
          onSound: (sfx) => this.host.onSound(sfx),
          ...this.audio(),
          onTreePhotoSaved: (url) => this.host.onTreePhotoSaved(url),
          onMoment: (m) => this.host.onMoment(m),
          onComplete: () => this.advanceTo('act6_bloom'),
        },
        {
          fromBalconyStardust: fromBalcony,
          initialStage: this.debugParticleStage,
        }
      );
      return;
    }

    if (act === 'act6_bloom') {
      this.activeOverlay = new V4Act6BloomOverlay(
        this.container,
        {
          onSound: (sfx) => this.host.onSound(sfx),
          ...this.audio(),
          onBloomPhotoSaved: (url) => this.host.onBloomPhotoSaved(url),
          onMoment: (m) => this.host.onMoment(m),
          onComplete: () => this.advanceTo('act7_signoff'),
        },
        {
          stage:this.progress.springStage,
          checkpoint:springStage=>this.patchProgress({springStage}),
        }
      );
      return;
    }

    if (act === 'act7_signoff') {
      this.activeOverlay = new V4Act7WorldOverlay(
        this.container,
        this.host.getStats(),
        this.host.getTan(),
        this.host.getChronicle(),
        {
          onSound: (sfx) => this.host.onSound(sfx),
          ...this.audio(),
          onArchiveUpdated: (arch) => this.host.onArchiveUpdated(arch),
          onRestartStory: () => this.host.onRestartStory(),
          onReturnToLive: () => this.host.onReturnToLive(),
        }
      );
    }
  }

  private audio() {
    return {score:this.host.score,isMuted:this.host.isMuted,onToggleMute:this.host.onToggleMute};
  }

  public destroy(): void {
    this.host.score?.('quiet');
    this.host.onAmbience?.('none');
    this.activeOverlay?.destroy();
    this.activeOverlay = null;
  }
}
