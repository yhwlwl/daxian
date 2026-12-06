import { BroadcastChronicle, BroadcastStats, V4StoryProgress } from '../types';
import { V55_ASSETS } from './v55AssetManifest';

export interface TalismanMarkState {
  customUrl: string | null;
  hasKetchup: boolean;
  hasBalloon: boolean;
  hasWindCrease: boolean;
  hasLondonDamp: boolean;
  swissMarkProgress: number; // 0..1 cinnamon water halo + edge snow frost
}

export function hasKetchupMark(
  progress: V4StoryProgress,
  chronicle: BroadcastChronicle
): boolean {
  return (
    chronicle.laTalismanOutcome === 'hotdog_sauce' ||
    progress.laTalismanOutcome === 'hotdog_sauce' ||
    Boolean(progress.laV54FlightAccidents?.ketchup)
  );
}

export function hasBalloonMark(
  progress: V4StoryProgress,
  chronicle: BroadcastChronicle
): boolean {
  return (
    chronicle.laTalismanOutcome === 'balloon_chaos' ||
    progress.laTalismanOutcome === 'balloon_chaos' ||
    Boolean(progress.laV54FlightAccidents?.balloon)
  );
}

export function getCustomTalismanUrl(
  chronicle: BroadcastChronicle,
  stats?: BroadcastStats
): string | null {
  const list = chronicle.drawnTalismans;
  if (list && list.length > 0 && list[list.length - 1]?.dataUrl) {
    return list[list.length - 1].dataUrl;
  }
  if (stats?.latestTalismanUrl) {
    return stats.latestTalismanUrl;
  }
  return null;
}

export class V55TalismanAssets {
  public customImg: HTMLImageElement | null = null;
  public swissOverlayImg: HTMLImageElement;
  public customUrl: string | null;

  constructor(chronicle: BroadcastChronicle, stats?: BroadcastStats) {
    this.customUrl = getCustomTalismanUrl(chronicle, stats);
    if (this.customUrl) {
      this.customImg = new Image();
      this.customImg.src = this.customUrl;
    }
    this.swissOverlayImg = new Image();
    this.swissOverlayImg.src = V55_ASSETS.props.talismanSwissOverlay;
  }

  public isReady(): boolean {
    return this.swissOverlayImg.complete;
  }
}

/**
 * Renders the player's talisman preserving:
 * - Real hand-drawn artwork OR honest blank yellow paper (never auto-draws runes on blank paper!)
 * - LA marks (ketchup stain, balloon confetti specks, or clean golden wind crease)
 * - London subtle rain-damp sheen
 * - Swiss Market cinnamon mulled-wine halo & edge frost crystals (`swissMarkProgress`: 0..1)
 */
export function drawV55Talisman(
  ctx: CanvasRenderingContext2D,
  assets: V55TalismanAssets,
  state: TalismanMarkState,
  cx: number,
  cy: number,
  w: number,
  h: number,
  rot = 0
): void {
  ctx.save();
  ctx.translate(cx, cy);
  if (rot !== 0) ctx.rotate(rot);

  ctx.shadowColor = 'rgba(255, 212, 128, 0.45)';
  ctx.shadowBlur = 8;

  const customLoaded =
    Boolean(state.customUrl) &&
    Boolean(assets.customImg) &&
    Boolean(assets.customImg?.complete) &&
    (assets.customImg?.naturalWidth ?? 0) > 0;

  if (customLoaded && assets.customImg) {
    ctx.drawImage(assets.customImg, -w * 0.5, -h * 0.5, w, h);
  } else {
    // Honest blank yellow talisman parchment (preserves blank-paper choice without fabricating calligraphy!)
    const grad = ctx.createLinearGradient(-w * 0.5, -h * 0.5, w * 0.5, h * 0.5);
    grad.addColorStop(0, '#f7d66b');
    grad.addColorStop(0.55, '#efc148');
    grad.addColorStop(1, '#dd9f2b');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#9c5c19';
    ctx.lineWidth = Math.max(1.2, w * 0.035);
    ctx.beginPath();
    ctx.roundRect(-w * 0.5, -h * 0.5, w, h, Math.max(2, w * 0.08));
    ctx.fill();
    ctx.stroke();

    // Subtle paper fiber lines only
    ctx.strokeStyle = 'rgba(130, 80, 14, 0.14)';
    ctx.lineWidth = 0.8;
    for (let i = -2; i <= 2; i++) {
      const ly = i * (h * 0.16);
      ctx.beginPath();
      ctx.moveTo(-w * 0.42, ly);
      ctx.lineTo(w * 0.42, ly + 1);
      ctx.stroke();
    }
  }
  ctx.shadowBlur = 0;

  // Clip weathered layers cleanly to talisman bounds
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-w * 0.5, -h * 0.5, w, h, Math.max(2, w * 0.08));
  ctx.clip();

  // Subtle LA clean wind crease
  if (state.hasWindCrease && !state.hasKetchup && !state.hasBalloon) {
    ctx.strokeStyle = 'rgba(255, 240, 185, 0.42)';
    ctx.lineWidth = Math.max(1, w * 0.03);
    ctx.beginPath();
    ctx.moveTo(-w * 0.45, -h * 0.18);
    ctx.lineTo(w * 0.38, -h * 0.05);
    ctx.stroke();
  }

  // London rain subtle cool damp corner sheen
  if (state.hasLondonDamp) {
    const damp = ctx.createRadialGradient(-w * 0.34, h * 0.36, 1, -w * 0.34, h * 0.36, w * 0.55);
    damp.addColorStop(0, 'rgba(162, 198, 224, 0.34)');
    damp.addColorStop(1, 'rgba(162, 198, 224, 0)');
    ctx.fillStyle = damp;
    ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
  }

  // LA ketchup mark (never overwritten by Swiss mark!)
  if (state.hasKetchup) {
    ctx.fillStyle = 'rgba(216, 32, 26, 0.90)';
    ctx.beginPath();
    ctx.ellipse(-w * 0.22, -h * 0.24, w * 0.16, h * 0.09, -0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(248, 198, 24, 0.92)';
    ctx.beginPath();
    ctx.ellipse(-w * 0.12, -h * 0.16, w * 0.09, h * 0.05, 0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  // LA balloon confetti specks
  if (state.hasBalloon) {
    ctx.fillStyle = '#ff6f91';
    ctx.fillRect(-w * 0.30, h * 0.14, w * 0.12, h * 0.06);
    ctx.fillStyle = '#5be0b6';
    ctx.fillRect(w * 0.06, -h * 0.32, w * 0.11, h * 0.055);
  }

  // Swiss Market M08 overlay: warm cinnamon mulled-wine water halo + edge snow frost
  const sm = Math.max(0, Math.min(1, state.swissMarkProgress));
  if (sm > 0.01) {
    ctx.save();
    ctx.globalAlpha = sm;
    if (assets.swissOverlayImg.complete && assets.swissOverlayImg.naturalWidth > 0) {
      ctx.drawImage(assets.swissOverlayImg, -w * 0.5, -h * 0.5, w, h);
    } else {
      // Crisp geometric fallback while M08 texture loads
      const rScale = 0.2 + sm * 0.8;
      ctx.fillStyle = 'rgba(166, 62, 32, 0.24)';
      ctx.strokeStyle = 'rgba(148, 50, 24, 0.55)';
      ctx.lineWidth = Math.max(1, w * 0.04);
      ctx.beginPath();
      ctx.ellipse(w * 0.18, h * 0.18, w * 0.18 * rScale, h * 0.12 * rScale, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(232, 245, 255, 0.72)';
      ctx.lineWidth = Math.max(1.2, w * 0.045);
      ctx.strokeRect(-w * 0.49, -h * 0.49, w * 0.98, h * 0.98);
    }
    ctx.restore();
  }

  ctx.restore();
  ctx.restore();
}
