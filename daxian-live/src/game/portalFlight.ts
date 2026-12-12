import { drawSmoothSprite } from './v54Animator';
type C = CanvasRenderingContext2D;
const { sin, cos, PI } = Math,
  tau = PI * 2;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (a: number, b: number, t: number) => {
  let q = clamp((t - a) / (b - a));
  return q * q * (3 - 2 * q);
};
const rand = (k: number) => {
  let z = sin(k * 217.412 + 7.2) * 18371;
  return z - Math.floor(z);
};
function context(w: number, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d')!;
}
function glow(c: C, x: number, y: number, r: number, amp: number, col = '#ffa03a') {
  if (amp <= 0 || r < 1) return;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha *= clamp(amp);
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, '#fffdda');
  g.addColorStop(0.08, col + 'dc');
  g.addColorStop(0.34, col + '48');
  g.addColorStop(1, col + '00');
  c.fillStyle = g;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
  c.restore();
}
function circle(c: C, r: number, w: number, color: string) {
  c.beginPath();
  c.arc(0, 0, r, 0, tau);
  c.strokeStyle = color;
  c.lineWidth = w;
  c.stroke();
}
function dial() {
  const c = context(1300);
  c.translate(650, 650);
  c.shadowColor = '#ff790a';
  c.shadowBlur = 14;
  for (const r of [470, 474, 488, 542, 552, 569, 573]) circle(c, r, r === 474 ? 5 : 2, '#fff0af');
  c.shadowBlur = 0;
  for (let i = 0; i < 192; i++) {
    c.rotate(tau / 192);
    c.fillStyle = i % 8 ? '#ffd17e' : '#ffffe5';
    c.fillRect(-1.5, 552, 3, i % 8 ? 8 : 27);
  }
  for (let i = 0; i < 8; i++) {
    c.rotate(tau / 8);
    for (let j = 0; j < 3; j++) {
      const y = 498 + j * 13;
      c.fillStyle = '#ffe69a';
      if (i & (1 << j)) c.fillRect(-51, -y, 102, 7);
      else for (const d of [-51, 8]) c.fillRect(d, -y, 43, 7);
    }
    c.save();
    c.rotate(tau / 16);
    c.translate(0, -512);
    c.rotate(tau / 8);
    c.strokeStyle = '#ffe1a2';
    c.lineWidth = 2;
    c.strokeRect(-20, -20, 40, 40);
    c.fillStyle = '#ffda7f';
    c.fillRect(-9, -9, 18, 18);
    c.restore();
  }
  return c.canvas;
}
function coin() {
  const c = context(160);
  c.translate(80, 80);
  const g = c.createLinearGradient(0, -72, 42, 66);
  ['#fffedb', '#ffc662', '#904014', '#ffb833', '#622b14'].forEach((v, i) => g.addColorStop(i / 4, v));
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, 75, 0, tau);
  c.rect(-16, -16, 32, 32);
  c.fill('evenodd');
  circle(c, 66, 5, '#773305');
  circle(c, 69, 3, '#fff2ac');
  c.strokeStyle = '#7f3104';
  c.lineWidth = 5;
  c.strokeRect(-20, -20, 40, 40);
  c.font = 'bold 28px serif';
  c.textAlign = 'center';
  for (const ch of '平安喜乐') {
    c.fillStyle = '#673313';
    c.fillText(ch, 0, -32);
    c.rotate(tau / 4);
  }
  return c.canvas;
}
function cover(c: C, img: HTMLImageElement, w: number, h: number, scale: number, x = 0.5, y = 0.5) {
  const k = Math.max(w / img.naturalWidth, h / img.naturalHeight) * scale;
  c.drawImage(
    img,
    (w - k * img.naturalWidth) * x,
    (h - k * img.naturalHeight) * y,
    k * img.naturalWidth,
    k * img.naturalHeight,
  );
}
export class PortalFlight {
  private wheel = dial();
  private coin = coin();
  private spark = context(80);
  private page = context(320, 480);
  private ink = context(320, 480);
  private marks: number[] = [];
  constructor(
    private studio: HTMLImageElement,
    private sky: HTMLImageElement,
    private aerial: HTMLImageElement[],
    private party: HTMLImageElement[][],
    paper: HTMLImageElement,
  ) {
    const c = this.page;
    c.fillStyle = '#ffcc66';
    c.fillRect(0, 0, 320, 480);
    if (paper.naturalWidth) c.drawImage(paper, 0, 0, 320, 480);
    else {
      c.strokeStyle = '#b44c2377';
      c.lineWidth = 2;
      c.strokeRect(13, 13, 294, 454);
    }
    // Track actual vermilion ink. A blank charm remains blank.
    const im = c.getImageData(0, 0, 320, 480),
      p = im.data;
    for (let i = 0; i < p.length; i += 4) {
      const red = p[i] > 110 && p[i + 1] < 104 && p[i + 2] < 116;
      if (red && rand(i) < 0.056 && this.marks.length < 1700) this.marks.push(i / 4);
      p[i] = 255;
      p[i + 1] = 240;
      p[i + 2] = 153;
      p[i + 3] = red ? 255 : 0;
    }
    this.ink.putImageData(im, 0, 0);
    glow(this.spark, 40, 40, 40, 1);
  }
  private ribbon(c: C, x: number, y: number, width: number, t: number, yaw: number, roll: number, a: number) {
    if (a <= 0) return;
    c.save();
    c.translate(x, y);
    c.rotate(roll);
    c.globalAlpha *= a;
    glow(c, 0, 0, width * 1.55, 0.62);
    c.scale(width / 320, width / 320);
    const point = (v: number) => {
      const scale = 750 / (750 - (v - 240) * sin(yaw) * 0.31);
      return [sin(t * 3.4 + v * 0.012) * 14 * scale, (v - 240) * scale, scale * (0.64 + 0.36 * cos(yaw))];
    };
    for (let i = 0; i < 480; i += 8) {
      const [l, top, k] = point(i),
        [r, bt] = point(i + 8);
      c.save();
      c.translate(l, top);
      c.transform(k, 0, (r - l) / 8, (bt - top) / 8, 0, 0);
      c.drawImage(this.page.canvas, 0, i, 320, 8, -160, 0, 320, 8.75);
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha *= ease(0.22, 1.17, t) * (0.73 + 0.25 * cos(t * 7 - i * 0.012));
      c.drawImage(this.ink.canvas, 0, i, 320, 8, -160, 0, 320, 8.75);
      c.restore();
    }
    c.restore();
  }
  draw(c: C, w: number, h: number, t: number, reduced: boolean) {
    const m = Math.min(w, h),
      b = Math.hypot(w, h),
      entry = ease(1.24, 3.19, t),
      fly = ease(4.39, 5.98, t),
      run = ease(4.59, 8.47, t),
      exit = ease(7.45, 9.28, t);
    const cx = w * 0.5 + sin(run * tau) * m * 0.09,
      cy = h * (0.44 + 0.06 * fly) + m * 0.06 * sin(run * tau * 1.5);
    const portal = m * 0.376 * entry + b * 0.57 * fly;
    const sea = this.aerial[+(w < h)];
    if (reduced) {
      cover(c, this.studio, w, h, 1);
      c.save();
      c.globalAlpha = ease(0.65, 2.9, t);
      cover(c, sea, w, h, 1);
      c.restore();
      this.ribbon(c, w * 0.5, h * 0.45, m * 0.23, 1, 0, 0, 1 - ease(0.55, 2.4, t));
      return;
    }
    if (fly < 1) {
      c.fillStyle = '#0b122a';
      c.fillRect(0, 0, w, h);
      cover(c, this.studio, w, h, 1 + 0.13 * entry + 0.28 * fly);
      c.fillStyle = 'rgba(9,3,22,' + (0.25 + 0.4 * entry) + ')';
      c.fillRect(0, 0, w, h);
      glow(c, cx, cy, m, 0.23 + 0.33 * entry);
    }
    if (portal > 0 && exit < 1) {
      c.save();
      c.beginPath();
      c.arc(cx, cy, portal, 0, tau);
      c.clip();
      c.fillStyle = '#061330';
      c.fillRect(0, 0, w, h);
      c.translate(cx, cy);
      c.rotate(-0.14 * t - run * 0.96);
      const size = portal * (2.05 + 0.42 * run);
      if (this.sky.naturalWidth) c.drawImage(this.sky, -size / 2, -size / 2, size, size);
      c.globalCompositeOperation = 'lighter';
      // Moving helix and sparks projected twice for shutter streaks.
      const distance = run * 26 + t * 0.31;
      const project = (z: number, a: number, r: number) => {
        const radius = (portal * r) / z;
        return [
          radius * cos(a) + m * 0.034 * fly * sin(z + t * 3),
          radius * sin(a) + m * 0.027 * fly * cos(z + t * 4),
        ];
      };
      if (fly)
        for (let band = 0; band < 14; band++) {
          c.beginPath();
          for (let j = 0; j <= 88; j++) {
            const z = 0.84 + j * 0.135,
              a = band * 2.4 + z * 0.39 + 0.32 * sin(z * 1.6 + band) + distance * 0.13;
            const [x, y] = project(z, a, 0.91 + 0.25 * sin(z + band));
            if (!j) c.moveTo(x, y);
            else c.lineTo(x, y);
          }
          c.strokeStyle = band % 3 ? '#ffb546' : '#66d8ff';
          c.globalAlpha = (0.09 + 0.075 * cos(band + t * 3)) * fly;
          c.lineWidth = 1 + (band % 3);
          c.stroke();
        }
      for (let j = 0; j < 1024; j++) {
        const z = ((rand(j) * 12 + 48 - distance) % 12) + 0.33;
        const a = j * 2.39996 + sin(t + j) * 0.061 + 0.62 * run,
          r = 0.69 + rand(j + 172) * 0.56;
        const [x, y] = project(z, a, r);
        if (Math.abs(x) > portal || Math.abs(y) > portal) continue;
        const [xx, yy] = project(z + 0.022 + 0.41 * sin(PI * run), a + 0.019 * fly, r);
        c.globalAlpha = (0.29 + 0.67 * rand(j + 36)) * clamp(12 - z);
        c.strokeStyle = j % 7 < 3 ? '#ffb441' : j % 7 < 5 ? '#8adbff' : '#fffde7';
        c.lineWidth = Math.max(0.5, (portal * 0.009 * rand(j + 46)) / z);
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(xx, yy);
        c.stroke();
      }
      c.globalAlpha = 1;
      for (let k = 0; k < 5; k++) {
        const dep = ((k * 4.8 + 48 - distance) % 24) + 0.52,
          sz = (portal * 3.5) / dep;
        if (dep < 1.2 || !fly) continue;
        c.save();
        c.globalAlpha = fly * 0.5 * ease(15, 4, dep);
        c.rotate(k * 1.8 + distance * 0.22);
        c.drawImage(this.wheel, -sz / 2, -sz / 2, sz, sz);
        c.restore();
      }
      c.restore();
      if (fly < 1) {
        c.save();
        c.translate(cx, cy);
        c.rotate(t * 0.51);
        c.globalCompositeOperation = 'lighter';
        const s = portal * 2.76;
        c.drawImage(this.wheel, -s * 0.5, -s * 0.5, s, s);
        for (let i = 0; i < 310; i++) {
          const a = i * 2.4 - t * 0.62 + 0.31 * rand(i),
            q = (i * 0.131 + t * 0.85) % 1;
          const r = portal * (1 + q * q * 0.43),
            d = (1 - q) * m * 0.043;
          c.globalAlpha = 0.4 + 0.54 * rand(i);
          c.drawImage(this.spark.canvas, cos(a) * r - d, sin(a) * r - d, d * 2, d * 2);
        }
        c.restore();
      }
    }
    if (t < 5.94)
      for (let i = 0; i < 16; i++) {
        const q = ease(0.1 + rand(i) * 1.5, 3.9 + rand(i) * 2, t);
        if (q <= 0 || q >= 1) continue;
        const a = i * 2.4 + q * 3.6,
          r = m * (0.72 - 0.66 * q),
          x = cx + cos(a) * r,
          y = cy + sin(a) * r + h * 0.55 * (1 - q) ** 3;
        c.save();
        c.translate(x, y);
        c.rotate(a + t);
        c.scale(0.16 + 0.84 * Math.abs(sin(t * 3 + i)), 1);
        const size = m * (0.08 + rand(i) * 0.12) * (1 - q);
        c.drawImage(this.coin, -size / 2, -size / 2, size, size);
        c.restore();
      }
    const inkY = h * (0.58 - 0.14 * ease(0, 1.55, t));
    if (t < 3.85) {
      this.ribbon(
        c,
        cx,
        inkY,
        m * (0.34 - 0.17 * entry),
        t,
        sin(t * 3) * 0.83,
        -0.16 * sin(t * 3),
        1 - ease(1.96, 2.92, t),
      );
      c.save();
      c.globalCompositeOperation = 'lighter';
      const join = ease(1.22, 3.79, t);
      this.marks.forEach((p, i) => {
        const q = ease(0, 0.76, join - 0.24 * rand(i));
        if (!q || q >= 1) return;
        const x = cx + ((p % 320) - 160) * 0.001 * m * (1 - q) + cos(q * 6 + i * 0.618) * q * portal;
        const y =
          inkY + (Math.floor(p / 320) - 240) * 0.001 * m * (1 - q) + sin(q * 6 + i * 0.618) * q * portal;
        const r = m * (0.003 + 0.011 * (1 - q));
        c.drawImage(this.spark.canvas, x - r, y - r, r * 2, r * 2);
      });
      c.restore();
    }
    if (t < 5.9)
      for (let i = 0; i < 3; i++) {
        const delay = [0, 0.59, 0.33][i],
          stage = ease(1.79, 2.48, t),
          q = ease(2.69 + delay, 4.66 + delay, t);
        if (!stage || q >= 1) continue;
        const x = cx + [-0.31, 0.3, -0.078][i] * m * (1 - q) + m * 0.055 * sin(8 * q + i) * q;
        const y = cy + (h * 0.43 * (1 - q) - m * 0.115 * sin(q * PI));
        const size = [0.44, 0.37, 0.22][i] * m * (1 - 0.92 * q);
        c.save();
        c.translate(x, y - size * 0.46);
        c.rotate(q * q * [1.7, -4.7, 2.9][i]);
        c.globalAlpha = stage * (1 - ease(0.72, 1, q));
        c.shadowColor = '#f9ab4f';
        c.shadowBlur = 8;
        drawSmoothSprite(c, this.party[i], t * 12 + i, 0, size * 0.46, size, 0.94, {
          stepBounceAmp: 3,
          stridePhase: t * 10,
          drawShadow: q < 0.21,
        });
        c.restore();
      }
    if (t > 5.1 && t < 8.08) {
      const q = ease(5.16, 8.03, t);
      this.ribbon(
        c,
        cx + sin(q * tau) * m * 0.24,
        cy + cos(q * tau) * m * 0.21,
        m * (0.32 - 0.3 * q),
        t,
        t * 4,
        0.65 * sin(t * 4),
        ease(0, 0.12, q) * ease(1, 0.8, q),
      );
    }
    const burst = ease(7.16, 8.29, t) * (1 - ease(8.29, 9.18, t));
    if (exit > 0) {
      c.save();
      c.globalAlpha = exit;
      cover(c, sea, w, h, 1 + 0.74 * ease(8.29, 10.95, t), 0.57, 0.65);
      c.restore();
    }
    glow(c, cx, cy, b * (0.18 + 1.42 * burst), 0.22 * entry * (1 - exit) + burst, '#ffd372');
    c.fillStyle = 'rgba(255,246,220,' + 0.76 * burst + ')';
    c.fillRect(0, 0, w, h);
    if (t > 8.45) {
      c.save();
      c.globalAlpha = ease(8.51, 9.13, t) * ease(10.69, 10.28, t);
      c.fillStyle = '#fff9e7';
      c.textAlign = 'center';
      c.shadowColor = '#321213';
      c.shadowBlur = 12;
      c.font = '600 ' + Math.round(m * 0.055) + 'px serif';
      c.fillText('洛 杉 矶 · 海 滨', w * 0.5, h * 0.785);
      c.font = '500 ' + Math.round(m * 0.023) + 'px sans-serif';
      c.fillText('S A N T A   M O N I C A', w * 0.5, h * 0.835);
      c.restore();
    }
  }
}
