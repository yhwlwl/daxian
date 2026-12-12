// The decoder is optional. The live crocus and melt remain operable without it.
export function macroLens() {
  const v = document.createElement('video');
  v.muted = v.defaultMuted = v.playsInline = true;
  v.preload = 'auto';
  v.src = './assets/v57/crocus.mp4';
  return v;
}
const fade = (a: number, b: number, x: number) => {
  const v = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return v * v * (3 - 2 * v);
};
const rand = (i: number) => {
  const x = Math.sin(18.32 * i + 3.1) * 90036.41;
  return x - Math.floor(x);
};
type C = CanvasRenderingContext2D;
const softPlate = document.createElement('canvas');
softPlate.width = 16;
softPlate.height = 18;
const iris = document.createElement('canvas');
export function macroFrame(c: C, v: HTMLVideoElement, t: number) {
  if (
    v.readyState < 2 ||
    !v.videoWidth ||
    v.currentTime < 0.01 ||
    Math.abs(t - v.currentTime) > 0.8 ||
    t > 5.1
  )
    return;
  const { width: w, height: h } = c.canvas;
  const x = h * 0.75,
    opacity = fade(0, 0.4, t) * fade(5.1, 4.23, t);
  c.save();
  c.globalAlpha = opacity;
  if (x >= w) {
    c.drawImage(v, (w - x) / 2, 0, x, h);
  } else {
    // Render the defocused back plate from the same exposure as the in-focus flower.
    softPlate.getContext('2d')!.drawImage(v, 0, 0, 16, 18);
    c.drawImage(softPlate, 0, 0, w, h);
    const width = Math.round(x * 1.09);
    if (iris.width !== width || iris.height !== h) {
      iris.width = width;
      iris.height = h;
    }
    const a = iris.getContext('2d')!;
    a.clearRect(0, 0, width, h);
    a.drawImage(v, 0, -0.04 * h, width, (width * 4) / 3);
    const mask = a.createLinearGradient(0, 0, width, 0);
    mask.addColorStop(0, 'transparent');
    mask.addColorStop(0.15, 'black');
    mask.addColorStop(0.85, 'black');
    mask.addColorStop(1, 'transparent');
    a.globalCompositeOperation = 'destination-in';
    a.fillStyle = mask;
    a.fillRect(0, 0, width, h);
    a.globalCompositeOperation = 'source-over';
    c.drawImage(iris, (w - width) / 2, 0);
    for (let i = 1; i <= 68; i++) {
      const px = w * rand(i),
        py = h * (rand(i + 74) + 0.03 * Math.sin(i + t));
      const r = h * (0.007 + 0.05 * rand(i + 18));
      c.globalAlpha = opacity * fade(0.26, 0.52, Math.abs(px - w / 2) / width) * (0.04 + 0.12 * rand(i + 12));
      c.fillStyle = i % 3 ? '#fff5d4' : '#e7f4ff';
      c.beginPath();
      c.arc(px, py, r, 0, Math.PI * 2);
      c.fill();
    }
  }
  c.restore();
}
function tuft(index: number) {
  const map = document.createElement('canvas');
  map.width = 156;
  map.height = 200;
  const c = map.getContext('2d')!;
  c.translate(78, 200);
  for (let j = 0; j < 26; j++) {
    const f = index * 83 + j,
      x = (rand(f) - 0.5) * 104,
      y = 24 + rand(f + 8) * 77,
      d = 36 * (rand(f + 3) - 0.5);
    const g = c.createLinearGradient(x, 0, x + d, -y);
    g.addColorStop(0, '#22431700');
    g.addColorStop(0.45, '#537018');
    g.addColorStop(1, rand(f + 6) > 0.35 ? '#acc539' : '#f0e764');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(x - 3, 1);
    c.quadraticCurveTo(x, -y * 0.78, x + d, -y);
    c.quadraticCurveTo(x + 3, -y * 0.75, x + 3, 1);
    c.fill();
  }
  for (let j = 0; j < 4; j++) {
    const f = index + 37 * j,
      x = (rand(f) - 0.5) * 101,
      y = 78 + rand(f + 11) * 77;
    c.save();
    c.strokeStyle = '#748022';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(x * 0.64, -11);
    c.quadraticCurveTo(x * 0.74, -y * 0.63, x, -y);
    c.stroke();
    c.translate(x, -y);
    c.rotate((rand(f + 7) - 0.5) * 0.9);
    c.scale(0.54 + rand(f + 3) * 0.7, 0.38 + rand(f + 9) * 0.65);
    const n = [14, 6, 8, 11, 5][index % 5];
    const g = c.createLinearGradient(0, 0, 0, -20);
    g.addColorStop(0, ['#efa03d', '#47128c', '#e56804', '#a13264', '#471677'][index % 5]);
    g.addColorStop(0.62, ['#fff9ef', '#ad74fa', '#ffd421', '#ff8ebf', '#9054ec'][index % 5]);
    g.addColorStop(1, '#fff8dd');
    c.fillStyle = g;
    for (let k = 0; k < n; k++) {
      c.rotate((Math.PI * 2) / n);
      c.beginPath();
      c.ellipse(0, -11, Math.min(7, 32 / n), 10 + rand(k) * 2, 0.06, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = '#df640b';
    c.beginPath();
    c.arc(0, 0, 5, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#fff17a';
    c.beginPath();
    c.arc(-1, -1, 3.8, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
  return map;
}
let atlas: HTMLCanvasElement[] = [];
const field = Array.from({ length: 480 }, (_, i) => ({
  x: (rand(i + 19) - 0.5) * 8,
  z: rand(i + 713) * 6,
  size: 0.16 + rand(i + 13) * 0.33,
  type: Math.floor(rand(i + 95) * 10),
  p: rand(12 * i) * 6.28,
})).sort((a, b) => b.z - a.z);
export function foreground(c: C, t: number, now: number, pan: number, still: boolean) {
  const { width: w, height: h } = c.canvas;
  if (t < 2.7) return;
  if (!atlas.length) atlas = Array.from({ length: 10 }, (_, i) => tuft(i));
  const pull = fade(3.4, 11, t),
    f = Math.max(0.78 * h, w * 0.68);
  const travel = 1.88 * fade(3.2, 9, t),
    horizon = h * (0.61 + 0.19 * pull);
  const offset = 0.18 * Math.sin(pull * Math.PI) - pan * 1.4;
  for (const p of field) {
    const scale = f / (p.z + 2.12 - travel);
    const x = w * 0.5 + (p.x - offset) * scale,
      y = horizon + scale * (0.39 + 0.055 * Math.sin(p.x * 5 + p.z * 3));
    const b = fade(3 + p.z * 0.41, 4.38 + p.z * 0.45, t),
      size = p.size * scale * b * (1 - 0.58 * pull);
    if (!size || x < -size || x > w + size || y > h + size || y < h * 0.76) continue;
    const a = fade(0.76, 0.93, y / h) * (1 - pull * (1 - fade(0.22, 0.46, Math.abs(x / w - 0.5)) * 0.87));
    if (a < 0.02) continue;
    const wind = still
      ? 0
      : 0.064 * Math.sin(p.p + now * 2.5) + 0.125 * Math.sin(p.x * 2.1 + now * 1.27 + p.z * 0.93);
    c.save();
    c.globalAlpha = a;
    c.translate(x, y);
    c.transform(1, 0, wind, 1, 0, 0);
    c.drawImage(atlas[p.type], -size * 0.39, -size, 0.78 * size, size);
    c.restore();
  }
  if (still) return;
  c.save();
  c.globalCompositeOperation = 'screen';
  for (let i = 0; i < 56; i++) {
    const z = rand(i + 315);
    const x = ((rand(i) + now * (0.008 + 0.018 * z)) % 1) * w,
      y = h * (0.68 + rand(i + 620) * 0.34 + 0.023 * Math.sin(now * 1.2 + i));
    c.globalAlpha = (0.11 + 0.52 * Math.sin(i + now * 1.4) ** 2) * fade(4, 7, t);
    c.fillStyle = '#ffdf8a';
    c.beginPath();
    c.arc(x, y, (0.001 + z ** 4 * 0.004) * h, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}
export function falls(c: C, w: number, h: number, tall: boolean, clock: number, light: number) {
  c.save();
  c.globalCompositeOperation = 'screen';
  for (let i = 0; i < 120; i++) {
    const p = (rand(i * 37) + clock * (0.55 + 0.3 * rand(i + 64))) % 1;
    const x = tall ? 0.871 - 0.033 * p : 0.862 - 0.024 * p;
    const y = tall ? 0.331 + 0.097 * p : 0.269 + 0.165 * p;
    c.globalAlpha = 0.43 * light * Math.sin(p * Math.PI);
    c.fillStyle = '#c6e7ff';
    c.fillRect(
      (x + (rand(i + 95) - 0.5) * (0.011 + p * 0.015)) * w,
      y * h,
      w * 0.0014,
      h * (0.002 + 0.011 * rand(i + 30)),
    );
  }
  c.restore();
}
