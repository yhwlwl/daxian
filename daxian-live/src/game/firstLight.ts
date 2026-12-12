type C = CanvasRenderingContext2D;
const tau = 2 * Math.PI;
export function ease(a: number, b: number, t: number) {
  const k = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return k * k * (3 - 2 * k);
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
function hash(i: number) {
  const v = Math.sin(i * 173.31 + 91.77) * 43758.5453;
  return v - Math.floor(v);
}
const grid = Float32Array.from({ length: 65536 }, (_, i) => hash(i) - 0.5);
function noise(u: number, v: number) {
  const x = Math.floor(u),
    y = Math.floor(v),
    f = ease(0, 1, u - x),
    g = ease(0, 1, v - y);
  const i = x + 257 * y;
  return mix(
    mix(grid[i & 65535], grid[(i + 1) & 65535], f),
    mix(grid[(i + 257) & 65535], grid[(i + 258) & 65535], f),
    g,
  );
}

// Coordinates are in the two painted plates. The daisies underneath the
// first pocket of snow are the very same daisies seen in the last frame.
export const daisies = (tall: boolean) => (tall ? [0.284, 0.851] : [0.212, 0.922]);
const streams = [
  [
    [0.43, 0.424],
    [0.506, 0.454],
    [0.377, 0.502],
    [0.568, 0.543],
    [0.373, 0.598],
    [0.497, 0.632],
  ],
  [
    [0.461, 0.4],
    [0.505, 0.444],
    [0.438, 0.523],
    [0.527, 0.585],
    [0.468, 0.668],
    [0.51, 0.714],
  ],
];
function streamX(y: number, tall: boolean) {
  const pts = streams[tall ? 0 : 1];
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1],
      [x1, y1] = pts[i];
    if (y < y1) return mix(x0, x1, ease(y0, y1, y));
  }
  return pts[pts.length - 1][0];
}

// Bake separate arrival times for the ground, waterways and daylight.
// A lookup table keeps per-frame work to a single alpha write per texel.
export function thaw(tall: boolean, spring: HTMLImageElement) {
  const map = document.createElement('canvas');
  const w = (map.width = tall ? 360 : 640),
    h = (map.height = tall ? 640 : 360);
  const c = map.getContext('2d', { willReadFrequently: true })!;
  c.drawImage(spring, 0, 0, w, h);
  const pixels = c.getImageData(0, 0, w, h);
  const [cx, cy] = daisies(tall);
  const schedule = new Uint16Array(w * h);
  const [sky, foothill] = tall ? [0.25, 0.64] : [0.18, 0.73];
  const ramp = new Uint8Array(4096);
  for (let i = 0; i < 4096; i++) {
    const band = i >> 10;
    const d = ((i & 1023) - 512) / 32;
    const soft = [0.26, 0.59, 1.2, 2.05][band];
    ramp[i] = Math.round(255 * ease(-soft, soft, d));
  }
  for (let j = 0; j < h; j++) {
    const y = (j + 0.5) / h;
    const river = streamX(y, tall);
    for (let i = 0; i < w; i++) {
      const x = (i + 0.5) / w,
        k = i + j * w;
      const u = (x * w) / 360,
        v = (y * h) / 360;
      const n =
        noise(u * 6, v * 9) +
        0.54 * noise(u * 15, v * 24) +
        0.32 * noise(u * 38, v * 69) +
        0.2 * noise(u * 83, v * 143) +
        0.095 * noise(u * 190, v * 300);
      const d = Math.hypot(((x - cx) * w) / 360, ((y - cy) * h) / 305);
      // Expose the white petals first, with a broken, shallow rim of frosted grass.
      const white = ease(
        130,
        230,
        Math.min(pixels.data[k * 4], pixels.data[k * 4 + 1], pixels.data[k * 4 + 2]),
      );
      const seed = d + 0.086 * n + (y - cy) * 0.33 - 0.024 * white;
      const petals = Math.max(0, Math.min(1, (pixels.data[k * 4 + 2] - pixels.data[k * 4 + 1] + 15) / 70));
      const slopes = Math.hypot((x - cx) * (tall ? 1 : 0.85), (y - cy) * 2.2);
      const turf = 1.12 + slopes * 6.25 + 1.84 * n + 0.56 * petals;
      const distance = ease(foothill + 0.065, sky, y);
      const valley = 5.65 + distance * 4.1 + Math.min(1.8, Math.abs(x - river) * 8) + n * 1.78;
      const hills = mix(turf, valley, ease(foothill + 0.065, foothill - 0.073, y));
      const sun = 8.9 + 1.76 * x + 1.25 * y + 0.4 * n;
      const terrain = mix(hills, sun, ease(sky + 0.13, sky - 0.018, y));
      const start = tall ? 0.031 : 0.043;
      const early = mix(-0.4, Math.max(0.38, terrain), ease(start - 0.01, start + 0.075, seed));
      const band = y > foothill + 0.03 ? 0 : y > sky + 0.14 ? 1 : y > sky ? 2 : 3;
      schedule[k] = (band << 10) + 512 - Math.round(32 * Math.min(13, early));
    }
  }
  let last = -1;
  return (t: number) => {
    const time = Math.floor(Math.max(0, t) * 32);
    if (time !== last) {
      for (let p = 0; p < schedule.length; p++) pixels.data[4 * p + 3] = ramp[schedule[p] + time];
      c.putImageData(pixels, 0, 0);
      last = time;
    }
    return map;
  };
}

function light(c: C, x: number, y: number, r: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(255,225,160,0)');
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

export function air(c: C, w: number, h: number, tall: boolean, t: number, clock: number, still: boolean) {
  const s = Math.min(w, h);
  c.save();
  c.globalCompositeOperation = 'screen';
  const [u, v] = daisies(tall);
  if (t < 4) {
    c.globalAlpha = (1 - ease(0, 4, t)) * (0.42 + 0.16 * Math.cos(clock * 3.2));
    light(c, u * w, v * h, s * 0.125, '#fff7ae');
  }
  const first = ease(2.4, 9, t) * (1 - ease(9.2, 13.6, t));
  if (first > 0) {
    c.globalAlpha = 0.85 * first;
    light(c, 0.03 * w, 0.085 * h, h * 0.87, '#ffd292');
    const belt = c.createLinearGradient(0, 0, 0, h * 0.75);
    belt.addColorStop(0, '#ffa67d00');
    belt.addColorStop(0.38, '#ffae7177');
    belt.addColorStop(1, '#fff7e000');
    c.fillStyle = belt;
    c.fillRect(0, 0, w, h * 0.75);
  }
  if (t > 6) {
    c.save();
    c.translate(0.025 * w, 0.07 * h);
    const rays = c.createRadialGradient(0, 0, 0, 0, 0, h * 1.2);
    rays.addColorStop(0, '#ffdf8a');
    rays.addColorStop(0.5, '#ffecb084');
    rays.addColorStop(1, '#ffffec00');
    c.fillStyle = rays;
    for (let i = 0; i < 15; i++) {
      const angle = 0.18 + i * 0.085 + 0.019 * Math.sin(clock * 0.47 + i);
      c.globalAlpha = (0.025 + 0.08 * hash(i)) * (0.55 + first) * ease(6, 10, t);
      c.beginPath();
      c.moveTo(0, 0);
      c.arc(0, 0, h * 1.22, angle, angle + 0.012 + 0.086 * hash(37 + i));
      c.fill();
    }
    c.restore();
  }
  if (still) {
    c.restore();
    return;
  }
  // Wind travelling over the meadow changes which grass blades catch the sun.
  // Leave the painted stems, shadows and rocks intact.
  if (t > 5) {
    c.save();
    c.globalAlpha = ease(5, 9, t);
    c.translate(0, h * (tall ? 0.723 : 0.82));
    c.scale(w, h);
    for (let i = 0; i < 5; i++) {
      const phase = (clock * 0.084 + i * 0.237) % 1;
      const cx = phase * 1.7 - 0.35,
        cy = i * 0.044 + 0.012 * Math.sin(clock * 0.85 + i);
      c.save();
      c.translate(cx, cy);
      c.rotate(-0.045 + 0.06 * Math.sin(i * 3.36));
      c.scale(0.29, 0.022 + i * 0.003);
      const beam = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      beam.addColorStop(0, '#ffe77b32');
      beam.addColorStop(1, '#fff5aa00');
      c.fillStyle = beam;
      c.fillRect(-1, -1, 2, 2);
      c.restore();
    }
    c.restore();
  }
  // A few independent snow planes gradually give way to sunlit pollen.
  for (let i = 0; i < 126; i++) {
    const snow = i < 85;
    const weight = snow ? 1 - ease(0, 5, t) : ease(4, 11, t);
    if (!weight) continue;
    const z = hash(i * 31),
      phase = hash(i + 77) * tau;
    const x =
      (((hash(i) + clock * (snow ? 0.014 : 0.021) * (0.5 + z)) % 1) + 0.016 * Math.sin(phase + clock)) * w;
    const y =
      (snow
        ? (hash(341 + i) + clock * (0.02 + 0.043 * z)) % 1
        : 0.68 + 0.34 * hash(410 + i) + 0.02 * Math.sin(phase + clock * 0.9)) * h;
    c.globalAlpha = weight * (0.14 + 0.51 * z) * (0.62 + 0.38 * Math.cos(phase + clock * 1.7));
    c.fillStyle = snow ? '#e0efff' : '#fff3aa';
    c.beginPath();
    c.arc(x, y, s * (0.0008 + 0.0022 * z * z), 0, tau);
    c.fill();
  }
  if (t > 7) {
    for (let i = 0; i < 85; i++) {
      const p = (hash(i + 98) + clock * (0.43 + 0.3 * hash(i + 4))) % 1;
      const x = (tall ? 0.877 - 0.033 * p : 0.87 - 0.045 * p) + (hash(i) - 0.5) * (0.01 + 0.014 * p);
      const y = tall ? 0.335 + 0.093 * p : 0.268 + 0.16 * p;
      c.globalAlpha = 0.33 * ease(7, 11, t) * Math.sin(p * Math.PI);
      c.fillStyle = '#d7f4ff';
      c.beginPath();
      c.ellipse(x * w, y * h, s * 0.0009, h * 0.006, 0.23, 0, tau);
      c.fill();
    }
    for (let i = 0; i < 68; i++) {
      const p = (hash(i) + clock * 0.037) % 1;
      const y = tall ? 0.434 + 0.19 * p : 0.436 + 0.27 * p;
      const x = streamX(y, tall) + 0.014 * (hash(i + 100) - 0.5);
      c.globalAlpha = 0.76 * ease(7, 10, t) * Math.max(0, Math.cos(clock * 4 + i * 67)) ** 5;
      c.fillStyle = '#fffbd4';
      c.beginPath();
      c.ellipse(w * x, h * y, s * (0.0015 + 0.005 * p), s * 0.0012, 0, 0, tau);
      c.fill();
    }
  }
  c.restore();
}

// A passing flock gives the distant peaks a scale reference.
export function swifts(c: C, w: number, h: number, t: number) {
  const flight = (t - 8.5) / 7.25;
  if (flight <= 0 || flight >= 1) return;
  c.save();
  c.fillStyle = '#192948';
  c.globalAlpha = 0.69 * Math.sin(flight * Math.PI);
  for (let i = 0; i < 6; i++) {
    const x = w * (1.05 - 1.24 * flight + 0.14 * hash(i));
    const y = h * (0.24 - 0.15 * Math.sin(flight * 2.21) + 0.052 * hash(20 + i));
    const beat = Math.sin(17 * t + 7 * i) * 0.32 - 0.18;
    const r = Math.min(w, h) * (0.007 + 0.007 * hash(i + 12));
    c.save();
    c.translate(x, y);
    c.scale(r, r);
    c.rotate(0.24 - 0.49 * flight);
    c.beginPath();
    c.moveTo(-1, beat);
    c.quadraticCurveTo(-0.34, -0.39, 0, 0);
    c.quadraticCurveTo(0.52, -0.25, 1, beat - 0.09);
    c.quadraticCurveTo(0.41, beat * 0.2, 0, 0.2);
    c.quadraticCurveTo(-0.5, beat * 0.18, -1, beat);
    c.fill();
    c.restore();
  }
  c.restore();
}
