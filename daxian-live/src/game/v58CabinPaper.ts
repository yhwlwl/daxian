import { drawV55Talisman, type TalismanMarkState, type V55TalismanAssets } from './v55TalismanRenderer';

export interface CabinPaperPose {
  roll: number;
  tilt: number;
  curl: number;
  warmth: number;
  grounded?: boolean;
}

const W = 192;
const H = 296;
const ROWS = 37;
const noise = (i: number) => {
  const t = Math.sin(i * 127.1 + 35.7) * 43758.5453;
  return t - Math.floor(t);
};

/** One opaque paper face per set of journey marks. All mesh strips sample that same face. */
export class V58CabinPaper {
  sample(){
    try{return this.face.getContext('2d')!.getImageData(0,0,W,H)}
    catch{return null}
  }
  private face = document.createElement('canvas');
  private key = -1;
  private lit = Array.from({ length: 5 }, () => document.createElement('canvas'));
  private lastLight = -1;

  constructor() {
    this.face.width = W;
    this.face.height = H;
  }

  private updateFace(assets: V55TalismanAssets, marks: TalismanMarkState): void {
    const ink = Boolean(marks.customUrl && assets.customImg?.naturalWidth);
    const swiss = Boolean(assets.swissOverlayImg.naturalWidth);
    const key = Number(ink) | Number(swiss) << 1 | Number(marks.hasKetchup) << 2 |
      Number(marks.hasBalloon) << 3 | Number(marks.hasWindCrease) << 4 |
      Number(marks.hasLondonDamp) << 5 | Math.round(marks.swissMarkProgress * 8) << 6;
    if (key === this.key) return;
    this.key = key;
    const c = this.face.getContext('2d')!;
    c.clearRect(0, 0, W, H);
    c.save();
    // Asymmetric deckle edge and a single turned corner, rather than a UI-style rounded card.
    const edge = new Path2D();
    edge.moveTo(6, 6); edge.lineTo(52, 3); edge.lineTo(115, 5); edge.lineTo(170, 3);
    edge.quadraticCurveTo(184, 3, 188, 19);
    edge.lineTo(186, 59); edge.lineTo(190, 104); edge.lineTo(186, 171); edge.lineTo(190, 217);
    edge.lineTo(182, 276); edge.quadraticCurveTo(177, 291, 161, 291); edge.lineTo(135, 294);
    edge.lineTo(87, 290); edge.lineTo(32, 294); edge.quadraticCurveTo(7, 294, 5, 284);
    edge.lineTo(3, 230); edge.lineTo(6, 159); edge.lineTo(2, 94); edge.lineTo(4, 42); edge.closePath();
    c.clip(edge);
    const paper = c.createLinearGradient(20, 0, 154, H);
    paper.addColorStop(0, '#e1b966');
    paper.addColorStop(0.48, '#d7a756');
    paper.addColorStop(1, '#a8793d');
    c.fillStyle = paper;
    c.fillRect(0, 0, W, H);

    // The saved image may be opaque paper or transparent ink. In both cases keep the
    // original pixels and all earned journey marks, with a real paper face behind them.
    drawV55Talisman(c, assets, marks, W / 2, H / 2, W, H);
    c.fillStyle = 'rgba(106, 57, 27, .13)';
    c.fillRect(0, 0, W, H);
    const aged = c.createRadialGradient(80, 110, 35, 92, 145, 171);
    aged.addColorStop(0, 'rgba(112,65,31,0)');
    aged.addColorStop(1, 'rgba(95,48,21,.29)');
    c.fillStyle = aged;
    c.fillRect(0, 0, W, H);

    for (let i = 0; i < 2300; i++) {
      const x = noise(i * 3 + 1) * W;
      const y = noise(i * 3 + 2) * H;
      const p = noise(i * 3 + 3);
      c.fillStyle = p > 0.44 ? 'rgba(91,49,26,.11)' : 'rgba(255,235,180,.18)';
      c.fillRect(x, y, p > .93 ? 4 : 1.2, p > .93 ? .65 : 1.2);
    }
    c.lineWidth = 2;
    c.strokeStyle = 'rgba(88,45,23,.37)';
    c.stroke(edge);
    // One small folded corner, deliberately matte instead of a gold glowing edge.
    const corner = c.createLinearGradient(179, 265, 165, 291);
    corner.addColorStop(0, 'rgba(98,52,27,.31)');
    corner.addColorStop(1, 'rgba(253,223,143,.63)');
    c.fillStyle = corner;
    c.beginPath(); c.moveTo(185, 267); c.quadraticCurveTo(173, 282, 161, 291);
    c.lineTo(175, 289); c.lineTo(183, 276); c.closePath(); c.fill();
    c.restore();
    this.lastLight = -1;
  }

  private updateLight(warmth: number): void {
    const level = Math.round(warmth * 6);
    if (this.lastLight === level) return;
    this.lastLight = level;
    this.lit.forEach((canvas, i) => {
      canvas.width = W;
      canvas.height = H;
      const c = canvas.getContext('2d')!;
      c.filter = `brightness(${.76 + i * .075 + level * .026}) saturate(${.84 + level * .02})`;
      c.drawImage(this.face, 0, 0);
    });
  }

  public draw(c: CanvasRenderingContext2D, assets: V55TalismanAssets, marks: TalismanMarkState,
    x: number, y: number, w: number, h: number, pose: CabinPaperPose): void {
    this.updateFace(assets, marks);
    this.updateLight(pose.warmth);
    c.save();
    c.translate(x, y);
    c.rotate(pose.roll);
    if (pose.grounded) {
      const shadow = c.createRadialGradient(0, h * .34, 2, 0, h * .34, w * .57);
      shadow.addColorStop(0, 'rgba(44,22,13,.27)');
      shadow.addColorStop(1, 'rgba(44,22,13,0)');
      c.save(); c.scale(1, .62); c.fillStyle = shadow;
      c.fillRect(-w, -h, w * 2, h * 2); c.restore();
    }
    const narrow = Math.cos(pose.tilt);
    const stripH = H / ROWS;
    for (let i = 0; i < ROWS; i++) {
      const t = (i + .5) / ROWS - .5;
      const corner = Math.pow(Math.abs(t) * 2, 3);
      const bent = pose.curl * corner * (t > 0 ? 1 : -.38);
      const perspective = 1 + t * Math.sin(pose.tilt) * .19;
      const width = w * (narrow * perspective - Math.abs(bent) * .14);
      const shift = w * (t * Math.sin(pose.tilt) * .12 + bent * .16);
      const top = (i / ROWS - .5) * h;
      const sh = h / ROWS + .45;
      // Sample pre-lit faces: no filter allocation or ink recompositing per strip.
      const shade = Math.max(0, Math.min(4, Math.round(2 + bent * 3.5 + t * Math.sin(pose.tilt))));
      c.drawImage(this.lit[shade], 0, i * stripH, W, stripH, shift - width / 2, top, width, sh);
    }
    c.restore();
  }
}
