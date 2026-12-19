const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const smooth = (t: number) => { const k = clamp01(t); return k * k * (3 - 2 * k); };
const grain = (i: number) => { const k = Math.sin(i * 127.1 + 31.17) * 43758.5453; return k - Math.floor(k); };
// One moving tear line shared by the paper mask and its small edge fragments.
function tear(x: number, p: number) {
  return -0.86 + p * 1.89 - x * .39 + Math.sin(x * 39 + p * 7) * .018 + Math.cos(x * 69 - p * 6) * .012;
}

export function clipBalconyPaper(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, t: number) {
  const p = smooth((t - .035) / .38);
  c.beginPath();
  for (let i = 0; i <= 44; i++) {
    const u = -.75 + i * 1.5 / 44;
    const px = x + u * w, py = y + tear(u, p) * h;
    if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.lineTo(x + w, y + h);
  c.lineTo(x - w, y + h);
  c.closePath();
  c.clip();
}

// Extend the existing painted night sky during the camera tilt. These grain-sized
// stationary stars are part of the sky plate, not emitter particles.
const SKY = Array.from({ length: 230 }, (_, i) => ({
  x: grain(i + 1010), y: grain(i + 1910), a: grain(i + 3010), size: .36 + grain(i + 4010) ** 3 * .56,
}));

export function drawExtendedNight(c: CanvasRenderingContext2D, w: number, h: number, revealed: number) {
  if (revealed < 2) return;
  c.save();
  c.fillStyle = '#c3d7ff';
  const blend = h * .17;
  for (const s of SKY) {
    const y = s.y * h * .58;
    const fade = clamp01((revealed + blend - y) / blend);
    if (fade < .02) continue;
    c.globalAlpha = (.10 + s.a * .30) * fade;
    c.fillRect(s.x * w, y, s.size, s.size);
  }
  c.restore();
}
