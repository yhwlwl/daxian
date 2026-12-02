import { BroadcastChronicle, BroadcastStats, JourneyState, TanState } from '../types';

export type SouvenirPosterStyle = 'comedy' | 'aesthetic';

function computeStreamerArchetype(stats: BroadcastStats, tan?: TanState): string {
  const totalPunish = tan
    ? tan.muteCount + tan.demoteCount + tan.kickCount + tan.talismanSealCount
    : 0;
  const hits = tan?.memory.daxianHits || 0;
  const misses = tan?.memory.daxianMisses || 0;

  if (stats.redPiggyAvoidedFiveTimes) return '反向明灯 · 喜剧封神大仙';
  if (totalPunish >= 3) return '铁血执法 · 行规暴君大仙';
  if (hits >= 3 && hits >= misses * 2) return '法眼如炬 · 神机妙算宗师';
  if (misses > hits && misses >= 2) return '嘴硬气场强 · 节目效果之王';
  return '全能整活 · 2026圣诞顶流大仙';
}

function collectRealMoments(chronicle?: BroadcastChronicle, tan?: TanState): string[] {
  const seen = new Set<string>();
  const merged: string[] = [];
  const pushUnique = (line: string) => {
    const clean = line.trim();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    merged.push(clean);
  };

  if (chronicle) {
    chronicle.classicMoments.forEach(pushUnique);
  }
  if (tan) {
    tan.memory.classicMoments.forEach(pushUnique);
  }

  const filtered = merged.filter((m) => !m.includes('大仙自算'));
  if (filtered.length === 0) {
    return ['2026 圣诞特别场笑死了大仙开播封神，88.8w 人共同见证！'];
  }

  const priorityPatterns = [
    /小红猪/,
    /阿尔卑斯|反杀|审判/,
    /贴脸封印/,
    /拆字/,
    /偷叼.*饺子|饺子/,
    /撞歪.*圣诞树|圣诞树/,
    /0617/,
    /新立行规/,
    /唤雪|停雨/,
    /蛋糕/,
  ];

  return [...filtered].sort((a, b) => {
    const ia = priorityPatterns.findIndex((p) => p.test(a));
    const ib = priorityPatterns.findIndex((p) => p.test(b));
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });
}

function pickTopTitles(titles: string[]): string[] {
  if (titles.length === 0) return ['笑死了大仙本尊', '圣诞夜开播达人'];
  const priority = [
    '精准避开小红猪·反向明灯',
    '免费一对一吃蛋糕',
    '2026圣诞封神大仙',
    '柠檬猪捕手',
    '玄学破防大师',
    '玄学包青天',
    '识破谭道友',
    '亲笔封印榜一',
    '铁面无私撤房管',
    '一发入魂猪神',
    '名不虚传',
    '唤雪宗师',
    '行规制定者',
  ];
  const sorted = [...titles].sort((a, b) => {
    const ia = priority.indexOf(a);
    const ib = priority.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });
  return sorted.slice(0, 6);
}

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => resolve(null);
    im.src = src;
  });
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const chars = Array.from(text);
  const lines: string[] = [];
  let cur = '';
  for (const ch of chars) {
    const test = cur + ch;
    if (ctx.measureText(test).width > maxWidth && cur.length > 0) {
      lines.push(cur);
      cur = ch;
      if (lines.length >= maxLines) break;
    } else {
      cur = test;
    }
  }
  if (lines.length < maxLines && cur) {
    lines.push(cur);
  }
  if (lines.length === maxLines && chars.length > lines.join('').length) {
    lines[maxLines - 1] = lines[maxLines - 1].slice(0, -1) + '…';
  }
  return lines;
}

function drawTalismanFrame(
  ctx: CanvasRenderingContext2D,
  talisman: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
  galleryStyle: boolean
): void {
  ctx.save();
  if (galleryStyle) {
    ctx.fillStyle = 'rgba(255, 250, 240, 0.94)';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.roundRect(x - 10, y - 10, w + 20, h + 20, 12);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  if (talisman) {
    ctx.shadowColor = galleryStyle ? 'rgba(0,0,0,0.12)' : 'rgba(245, 196, 81, 0.45)';
    ctx.shadowBlur = galleryStyle ? 8 : 18;
    ctx.drawImage(talisman, x, y, w, h);
  } else {
    ctx.fillStyle = '#f2c14e';
    ctx.strokeStyle = '#c1121f';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#c1121f';
    ctx.textAlign = 'center';
    ctx.font = '700 34px "STKaiti", "KaiTi", serif';
    ctx.fillText('平安', x + w / 2, y + h * 0.42);
    ctx.fillText('发大财', x + w / 2, y + h * 0.64);
    ctx.font = '700 16px "PingFang SC", sans-serif';
    ctx.fillText('大仙亲印', x + w / 2, y + h * 0.85);
  }
  ctx.restore();
}

/**
 * Generates Dual-Style 2026 Christmas Eve Broadcast Souvenir Posters (720x1280 PNG):
 * - 'comedy': Bold crimson-gold Daxian live-broadcast homage with archetype stamp,
 *   Tan's real tribunal dossier, real comedic highlights, and unlocked titles.
 * - 'aesthetic': Alpine twilight-to-bloom keepsake featuring real hand-drawn talisman,
 *   4-stop journey stamps & souvenirs, curated real moments, and a warm restrained Christmas wish.
 */
export async function generateSouvenirPoster(
  stats: BroadcastStats,
  tan?: TanState,
  journey?: JourneyState,
  chronicle?: BroadcastChronicle,
  style: SouvenirPosterStyle = 'comedy'
): Promise<string> {
  const w = 720;
  const h = 1280;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const latestTalismanUrl =
    chronicle && chronicle.drawnTalismans.length > 0
      ? chronicle.drawnTalismans[chronicle.drawnTalismans.length - 1].dataUrl
      : stats.latestTalismanUrl;

  const [avatar, talisman, alpsBloom] = await Promise.all([
    loadImg('./assets/daxian_avatar.jpg'),
    latestTalismanUrl ? loadImg(latestTalismanUrl) : Promise.resolve(null),
    style === 'aesthetic' ? loadImg('./assets/journey_alps_bloom.jpg') : Promise.resolve(null),
  ]);

  if (style === 'aesthetic') {
    drawAestheticPoster(ctx, w, h, stats, tan, journey, chronicle, avatar, talisman, alpsBloom);
  } else {
    drawComedyPoster(ctx, w, h, stats, tan, journey, chronicle, avatar, talisman);
  }

  return canvas.toDataURL('image/png');
}

function drawComedyPoster(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  stats: BroadcastStats,
  tan: TanState | undefined,
  journey: JourneyState | undefined,
  chronicle: BroadcastChronicle | undefined,
  avatar: HTMLImageElement | null,
  talisman: HTMLImageElement | null
): void {
  // Bold crimson-mahogany festive broadcast backdrop (homage to original Daxian poster!)
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#36110c');
  bg.addColorStop(0.38, '#531512');
  bg.addColorStop(0.74, '#2a0e0b');
  bg.addColorStop(1, '#140706');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Warm gold sunburst rays behind Daxian!
  ctx.save();
  ctx.translate(w * 0.5, 310);
  for (let i = 0; i < 16; i++) {
    ctx.rotate((Math.PI * 2) / 16);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 212, 102, 0.06)' : 'rgba(255, 255, 255, 0)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-32, -460);
    ctx.lineTo(32, -460);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Confetti sparkles
  for (let i = 0; i < 64; i++) {
    const sx = (i * 97 + 23) % w;
    const sy = (i * 131 + 19) % h;
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(255, 224, 130, 0.55)'
        : i % 3 === 1
        ? 'rgba(255, 118, 118, 0.35)'
        : 'rgba(255, 255, 255, 0.25)';
    ctx.beginPath();
    ctx.arc(sx, sy, (i % 3) + 1.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ornate Taoist double frame
  ctx.strokeStyle = '#e6b84c';
  ctx.lineWidth = 4;
  ctx.strokeRect(22, 22, w - 44, h - 44);
  ctx.strokeStyle = 'rgba(245, 196, 81, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(33, 33, w - 66, h - 66);

  // Date badge
  ctx.fillStyle = 'rgba(245, 196, 81, 0.18)';
  ctx.beginPath();
  ctx.roundRect(w / 2 - 195, 48, 390, 34, 17);
  ctx.fill();
  ctx.fillStyle = '#ffe399';
  ctx.font = '700 17px "PingFang SC", "Noto Sans CJK SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('2026·06·17  ✦  2026·12·24 圣诞特别场', w / 2, 71);

  // Big bold brush headline
  ctx.fillStyle = '#ffe184';
  ctx.font = '900 52px "STKaiti", "KaiTi", serif';
  ctx.fillText('笑死了大仙 · 抽象封神榜', w / 2, 140);

  // Archetype stamp pill
  const archetype = computeStreamerArchetype(stats, tan);
  ctx.fillStyle = 'rgba(214, 40, 40, 0.42)';
  ctx.strokeStyle = '#f5c451';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(w / 2 - 178, 156, 356, 36, 18);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fff5d6';
  ctx.font = '800 17px "PingFang SC", sans-serif';
  ctx.fillText(`🏆 顶流认证：${archetype}`, w / 2, 180);

  // Left: Daxian portrait
  const avX = 196;
  const avY = 338;
  ctx.save();
  ctx.beginPath();
  ctx.arc(avX, avY, 108, 0, Math.PI * 2);
  ctx.clip();
  if (avatar) {
    ctx.drawImage(avatar, avX - 112, avY - 112, 224, 224);
  }
  ctx.restore();
  ctx.strokeStyle = '#f5c451';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(avX, avY, 108, 0, Math.PI * 2);
  ctx.stroke();

  // Official cheeky red seal overlapping corner of portrait
  ctx.save();
  ctx.translate(avX + 86, avY - 82);
  ctx.rotate(0.18);
  ctx.fillStyle = 'rgba(193, 18, 31, 0.92)';
  ctx.strokeStyle = '#ffe082';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-42, -18, 84, 36, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fff5d6';
  ctx.font = '900 15px "STKaiti", "KaiTi", serif';
  ctx.textAlign = 'center';
  ctx.fillText('不准不要钱', 0, 5);
  ctx.restore();

  // Right: Real hand-drawn talisman
  const talX = 424;
  const talY = 216;
  drawTalismanFrame(ctx, talisman, talX, talY, 172, 254, false);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd88a';
  ctx.font = '700 18px "PingFang SC", sans-serif';
  ctx.fillText('笑死了大仙本尊', avX, 480);
  ctx.fillText('2026 亲笔镇场灵符', talX + 86, 496);

  // Broadcast stats ribbon
  ctx.fillStyle = 'rgba(255, 245, 224, 0.08)';
  ctx.strokeStyle = 'rgba(245, 196, 81, 0.38)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(54, 522, w - 108, 114, 18);
  ctx.fill();
  ctx.stroke();

  const peakLabel =
    stats.peakViewers >= 10000
      ? `${(stats.peakViewers / 10000).toFixed(1)}w`
      : `${stats.peakViewers}`;
  const statCols = [
    { label: '巅峰在线', val: peakLabel },
    {
      label: '收获点赞',
      val: stats.likes >= 10000 ? `${(stats.likes / 10000).toFixed(1)}w` : `${stats.likes}`,
    },
    { label: '连麦解惑', val: `${stats.callersHandled} 场` },
    { label: '超级火箭', val: `${stats.rocketsReceived} 发` },
  ];
  statCols.forEach((item, idx) => {
    const cx = 136 + idx * 149;
    ctx.fillStyle = '#ffe082';
    ctx.font = '900 30px "PingFang SC", sans-serif';
    ctx.fillText(item.val, cx, 576);
    ctx.fillStyle = 'rgba(255, 238, 205, 0.74)';
    ctx.font = '500 16px "PingFang SC", sans-serif';
    ctx.fillText(item.label, cx, 612);
  });

  // Tan Daoyou Tribunal & Real Moments Dossier
  ctx.fillStyle = 'rgba(193, 18, 31, 0.16)';
  ctx.strokeStyle = 'rgba(245, 196, 81, 0.45)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(54, 656, w - 108, 186, 16);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffe184';
  ctx.font = '800 20px "PingFang SC", sans-serif';
  ctx.fillText('⚖️ 谭道友挨整档案 & 今晚真实名场面', w / 2, 690);

  const tanBits: string[] = [];
  if (tan) {
    if (tan.violations > 0) tanBits.push(`拆台违规 ${tan.violations} 次`);
    if (tan.muteCount > 0) tanBits.push(`禁言 ${tan.muteCount} 次`);
    if (tan.demoteCount > 0) tanBits.push(`撤房管 ${tan.demoteCount} 次`);
    if (tan.talismanSealCount > 0) tanBits.push(`贴符封印 ${tan.talismanSealCount} 次`);
    if (tan.kickCount > 0) tanBits.push(`踢麦 ${tan.kickCount} 次`);
    if (tan.confiscatedCoins > 0) tanBits.push(`充公俗钱 ${tan.confiscatedCoins}`);
  }
  const tanLine1 =
    tanBits.length > 0 ? tanBits.join(' · ') : '今晚居然乖巧当场控，没敢在大仙眼皮下造次';

  ctx.fillStyle = '#fff3d6';
  ctx.font = '600 16px "PingFang SC", sans-serif';
  const tanWrapped = wrapText(ctx, tanLine1, w - 144, 1);
  ctx.fillText(tanWrapped[0] || tanLine1, w / 2, 724);

  const moments = collectRealMoments(chronicle, tan).slice(0, 2);
  ctx.fillStyle = '#ffd685';
  ctx.font = '700 16.5px "PingFang SC", sans-serif';
  moments.forEach((m, i) => {
    const line = wrapText(ctx, `✦ ${m}`, w - 144, 1)[0];
    ctx.fillText(line, w / 2, 764 + i * 36);
  });

  // Earned titles
  ctx.fillStyle = '#f5c451';
  ctx.font = '700 20px "PingFang SC", sans-serif';
  ctx.fillText('✦ 今晚解锁江湖名号 ✦', w / 2, 878);

  const titles = pickTopTitles(stats.titles);
  let tx = 66;
  let ty = 898;
  ctx.font = '700 17px "PingFang SC", sans-serif';
  for (const t of titles) {
    const tw = ctx.measureText(t).width + 26;
    if (tx + tw > w - 60) {
      tx = 66;
      ty += 44;
    }
    ctx.fillStyle = 'rgba(230, 57, 70, 0.28)';
    ctx.strokeStyle = '#f5c451';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(tx, ty, tw, 34, 17);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff3d1';
    ctx.fillText(t, tx + tw / 2, ty + 23);
    tx += tw + 10;
  }

  // Bottom Journey & Cake card
  const stopLabel = (id: string, city: string) =>
    id === 'swiss_town' ? '瑞士小镇' : id === 'alps' ? '阿尔卑斯' : city.split(' · ')[0];
  const dest = stats.chosenWishCity || '瑞士 · 阿尔卑斯雪夜';
  const stamps =
    journey?.postcards.map((p) => stopLabel(p.stopId, p.city)).join(' ✦ ') ||
    '洛杉矶 ✦ 伦敦 ✦ 瑞士小镇 ✦ 阿尔卑斯';
  ctx.fillStyle = 'rgba(255, 224, 130, 0.11)';
  ctx.strokeStyle = 'rgba(255, 224, 130, 0.48)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(54, 1020, w - 108, 140, 18);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffe082';
  ctx.font = '700 21px "PingFang SC", sans-serif';
  ctx.fillText(`✈️ 2027 圣诞远行签：${dest}`, w / 2, 1060);
  ctx.fillStyle = '#a8ffe7';
  ctx.font = '700 15.5px "PingFang SC", sans-serif';
  ctx.fillText(`📮 旅程邮戳：${stamps}`.slice(0, 44), w / 2, 1096);
  ctx.fillStyle = 'rgba(255, 245, 226, 0.9)';
  ctx.font = '500 16.5px "PingFang SC", sans-serif';
  ctx.fillText(
    chronicle && chronicle.cakeSlicesShared > 0
      ? '🎂 免费一对一吃蛋糕终极福利已兑现 · 新年平安发大财！'
      : '愿风起花开，雪山明月与星辰皆如愿，新年平安发大财！',
    w / 2,
    1134
  );

  ctx.fillStyle = 'rgba(255, 226, 168, 0.72)';
  ctx.font = '500 15.5px "PingFang SC", sans-serif';
  ctx.fillText('笑死了大仙 · 2026 圣诞特别直播留念（抽象搞笑版）', w / 2, 1218);
}

function drawAestheticPoster(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  stats: BroadcastStats,
  tan: TanState | undefined,
  journey: JourneyState | undefined,
  chronicle: BroadcastChronicle | undefined,
  avatar: HTMLImageElement | null,
  talisman: HTMLImageElement | null,
  alpsBloom: HTMLImageElement | null
): void {
  // Alpine twilight indigo -> warm champagne sunrise keepsake palette
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#10182b');
  bg.addColorStop(0.36, '#1f263e');
  bg.addColorStop(0.68, '#382a34');
  bg.addColorStop(1, '#1a1520');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Soft golden alpine sunrise header artwork vignette
  if (alpsBloom) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(38, 38, w - 76, 360, 26);
    ctx.clip();
    const scale = Math.max((w - 76) / alpsBloom.width, 360 / alpsBloom.height);
    const dw = alpsBloom.width * scale;
    const dh = alpsBloom.height * scale;
    ctx.drawImage(alpsBloom, (w - dw) * 0.5, 38 + (360 - dh) * 0.55, dw, dh);

    // Dreamy twilight-to-gold gradient veil over header image
    const veil = ctx.createLinearGradient(0, 38, 0, 398);
    veil.addColorStop(0, 'rgba(14, 20, 40, 0.58)');
    veil.addColorStop(0.45, 'rgba(20, 22, 36, 0.12)');
    veil.addColorStop(1, 'rgba(26, 22, 34, 0.92)');
    ctx.fillStyle = veil;
    ctx.fillRect(38, 38, w - 76, 360);
    ctx.restore();
  }

  // Delicate champagne gold hairline frame
  ctx.strokeStyle = 'rgba(244, 217, 152, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(24, 24, w - 48, h - 48, 28);
  ctx.stroke();

  // Gentle twinkling starlight & drifting petals
  for (let i = 0; i < 48; i++) {
    const sx = (i * 89 + 41) % w;
    const sy = (i * 157 + 60) % h;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 240, 195, 0.55)' : 'rgba(255, 224, 232, 0.35)';
    ctx.beginPath();
    ctx.arc(sx, sy, (i % 2) + 1.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Top serene title typography
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255, 242, 208, 0.92)';
  ctx.font = '600 17px "PingFang SC", "Noto Sans CJK SC", sans-serif';
  ctx.fillText('2026·06·17   ✦   2026·12·24', w / 2, 92);

  ctx.fillStyle = '#fff5dc';
  ctx.font = '700 44px "STKaiti", "KaiTi", serif';
  ctx.fillText('笑死了大仙 · 雪山来信', w / 2, 326);

  ctx.fillStyle = 'rgba(255, 236, 198, 0.88)';
  ctx.font = '500 17px "PingFang SC", sans-serif';
  ctx.fillText('雪融了，天亮了，阿尔卑斯的花开了', w / 2, 364);

  // Dual Keepsake Medallion Row: Daxian Portrait + Real Hand-Drawn Talisman Gallery Card
  const avX = 205;
  const avY = 532;
  ctx.save();
  ctx.shadowColor = 'rgba(255, 218, 140, 0.35)';
  ctx.shadowBlur = 22;
  ctx.beginPath();
  ctx.arc(avX, avY, 96, 0, Math.PI * 2);
  ctx.fillStyle = '#241e2f';
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.clip();
  if (avatar) {
    ctx.drawImage(avatar, avX - 100, avY - 100, 200, 200);
  }
  ctx.restore();
  ctx.strokeStyle = '#f3d48c';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(avX, avY, 96, 0, Math.PI * 2);
  ctx.stroke();

  const talX = 434;
  const talY = 424;
  drawTalismanFrame(ctx, talisman, talX, talY, 152, 224, true);

  ctx.fillStyle = '#f7dfaa';
  ctx.font = '600 16px "PingFang SC", sans-serif';
  ctx.fillText('笑死了大仙', avX, 662);
  ctx.fillText('今晚亲笔灵符 · 珍藏版', talX + 76, 682);

  // 4-Stop Christmas Journey Stamps & Souvenirs Card
  ctx.fillStyle = 'rgba(255, 248, 236, 0.08)';
  ctx.strokeStyle = 'rgba(244, 217, 152, 0.38)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(54, 712, w - 108, 174, 20);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fae1a5';
  ctx.font = '700 19px "PingFang SC", sans-serif';
  ctx.fillText('✦ 2026 圣诞环游邮戳与纪念 ✦', w / 2, 748);

  const stops = journey?.postcards.length
    ? journey.postcards.map((p) =>
        p.stopId === 'swiss_town'
          ? '瑞士小镇'
          : p.stopId === 'alps'
          ? '阿尔卑斯'
          : p.city.split(' · ')[0]
      )
    : ['洛杉矶', '伦敦', '瑞士小镇', '阿尔卑斯'];
  const stampW = 136;
  const startX = (w - stops.slice(0, 4).length * (stampW + 10) + 10) / 2;
  stops.slice(0, 4).forEach((city, idx) => {
    const sx = startX + idx * (stampW + 10);
    ctx.fillStyle = 'rgba(255, 243, 214, 0.12)';
    ctx.strokeStyle = 'rgba(244, 217, 152, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(sx, 768, stampW, 38, 19);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff5dc';
    ctx.font = '600 15px "PingFang SC", sans-serif';
    ctx.fillText(`📮 ${city}`, sx + stampW / 2, 793);
  });

  const souvItems =
    chronicle && chronicle.journeySouvenirs.length > 0
      ? chronicle.journeySouvenirs.map((s) => s.item).join(' · ')
      : `2027 远行签：${stats.chosenWishCity || '瑞士 · 阿尔卑斯雪夜'}`;
  ctx.fillStyle = 'rgba(255, 241, 214, 0.86)';
  ctx.font = '500 16px "PingFang SC", sans-serif';
  const souvLine = wrapText(ctx, `旅途纪念：${souvItems}`, w - 150, 2);
  souvLine.forEach((l, i) => ctx.fillText(l, w / 2, 840 + i * 26));

  // Curated Real Keepsake Moments (NO cold stats dashboard!)
  ctx.fillStyle = 'rgba(255, 248, 236, 0.06)';
  ctx.strokeStyle = 'rgba(244, 217, 152, 0.28)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(54, 906, w - 108, 124, 18);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f3d48c';
  ctx.font = '700 17px "PingFang SC", sans-serif';
  ctx.fillText('今晚闪闪发光的真实瞬间', w / 2, 938);

  const realHighlights = collectRealMoments(chronicle, tan).slice(0, 2);
  ctx.fillStyle = 'rgba(255, 246, 228, 0.9)';
  ctx.font = '500 15.5px "PingFang SC", sans-serif';
  realHighlights.forEach((m, i) => {
    const l = wrapText(ctx, `· ${m}`, w - 148, 1)[0];
    ctx.fillText(l, w / 2, 974 + i * 32);
  });

  // Warm, restrained closing Christmas wish card
  ctx.fillStyle = 'rgba(255, 232, 186, 0.12)';
  ctx.strokeStyle = 'rgba(244, 217, 152, 0.55)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(54, 1052, w - 108, 140, 20);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffe7ad';
  ctx.font = '700 22px "STKaiti", "KaiTi", serif';
  ctx.fillText('笑死了大仙，2026 圣诞快乐。', w / 2, 1094);

  ctx.fillStyle = 'rgba(255, 246, 230, 0.92)';
  ctx.font = '500 16.5px "PingFang SC", sans-serif';
  ctx.fillText('愿你永远像今晚一样自在、热烈、开心，', w / 2, 1132);
  ctx.fillText('雪山明月、花开晚风、好运与发大财，都在前方的路上。', w / 2, 1164);

  ctx.fillStyle = 'rgba(244, 217, 152, 0.65)';
  ctx.font = '500 14.5px "PingFang SC", sans-serif';
  ctx.fillText('2026·06·17  ✦  2026·12·24  ·  笑死了大仙圣诞纪念（精致唯美版）', w / 2, 1226);
}
