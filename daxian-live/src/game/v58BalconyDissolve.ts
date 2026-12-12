const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const smooth = (t: number) => { const k = clamp01(t); return k * k * (3 - 2 * k); };
const grain = (i: number) => { const k = Math.sin(i * 127.1 + 31.17) * 43758.5453; return k - Math.floor(k); };
const SHARDS = Array.from({ length: 42 }, (_, i) => ({
  start: .06 + grain(i + 2) * .70, edge: grain(i + 160), gust: grain(i + 310) - .5,
  size: .45 + grain(i + 450) ** 2 * 2.1, spin: (grain(i + 590) - .5) * 3.1,
  tint: grain(i + 800) < .32 ? '#ffd19b' : '#d0ebff',
}));

// One moving tear line shared by the paper mask and its small edge fragments.
function tear(x: number, p: number) {
  return -0.86 + p * 1.89 - x * .39 + Math.sin(x * 39 + p * 7) * .018 + Math.cos(x * 69 - p * 6) * .012;
}

export function clipBalconyPaper(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, t: number) {
  const p = smooth((t - .06) / .75);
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

export function drawBalconyDissolve(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number,
  paperW: number, paperH: number, t: number, still: boolean) {
  const attack = smooth((t - .055) / .19);
  const fade = 1 - smooth((t - .78) / .22);
  const a = attack * fade;
  if (a < .008) return;
  const span = Math.min(w * .42, h * .27);
  const endX = x + span * .87;
  const endY = Math.max(h * .095, y - h * .39);
  c.save();
  c.globalCompositeOperation = 'screen';

  // Feathered threads that share one wind path. No independent sprite glows.
  const filament = c.createLinearGradient(x, y, endX, endY);
  filament.addColorStop(0, 'rgba(255,211,142,.04)');
  filament.addColorStop(.19, 'rgba(255,214,151,.76)');
  filament.addColorStop(.48, 'rgba(198,223,253,.46)');
  filament.addColorStop(.77, 'rgba(164,216,243,.25)');
  filament.addColorStop(1, 'rgba(155,210,249,0)');
  c.strokeStyle = filament;
  c.lineCap = 'round';
  const fringe = still ? 7 : 19;
  for (let i = 0; i < fringe; i++) {
    const f = (i / (fringe - 1) - .5) * 2;
    const flutter = still ? 0 : Math.sin(t * 16 + f * 2) * span * .035;
    const edgeX = x + paperW * (.19 + f * .25);
    const edgeY = y + paperH * tear(.19 + f * .25, smooth((t - .06) / .75));
    const beginY = Math.min(y + paperH * .44, Math.max(y - paperH * .47, edgeY));
    c.globalAlpha = a * (.23 + .57 * (1 - Math.abs(f)));
    c.lineWidth = (i % 5 === 0 ? 1.42 : .63) * Math.min(1.35, w / 390);
    c.beginPath();
    c.moveTo(edgeX, beginY);
    c.bezierCurveTo(x + span * (.56 + f * .14) + flutter, y - h * .12,
      x - span * (.14 - f * .30), y - h * .25, endX + span * f * .27, endY - f * h * .018);
    c.stroke();
  }

  if (!still) {
    for (const s of SHARDS) {
      const travel = (t - s.start) / (.23 + s.edge * .25);
      if (travel <= 0 || travel >= 1) continue;
      const u = s.edge - .5;
      const sy = y + clamp01(tear(u, smooth((s.start - .06) / .75)) + .5) * paperH - paperH / 2;
      const xx = x + u * paperW + span * (travel * (.27 + s.gust * .53) + .18 * Math.sin(travel * 5));
      const yy = sy - h * travel ** 1.25 * (.12 + s.edge * .12);
      const f = s.size * (.75 + .25 * w / 390) * (1 - travel * .62);
      c.save();
      c.globalAlpha = Math.sin(travel * Math.PI) * (.70 + s.edge * .25);
      c.translate(xx, yy);
      c.rotate(s.spin + travel * 4);
      c.fillStyle = s.tint;
      c.beginPath();
      c.moveTo(-f * 1.2, f * .42);
      c.lineTo(-f * .43, -f * 1.3);
      c.lineTo(f, -f * .23);
      c.lineTo(f * .26, f * .73);
      c.closePath();
      c.fill();
      c.restore();
    }
  }
  c.restore();
}
