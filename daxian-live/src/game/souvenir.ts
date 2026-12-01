import { BroadcastStats, JourneyState, TanState } from '../types';

function computeStreamerArchetype(stats: BroadcastStats, tan?: TanState): string {
  const totalPunish = tan
    ? tan.muteCount + tan.demoteCount + tan.kickCount + tan.talismanSealCount
    : 0;
  const hits = tan?.memory.daxianHits || 0;
  const misses = tan?.memory.daxianMisses || 0;

  if (stats.redPiggyAvoidedFiveTimes) return '反向明灯·喜剧封神大仙';
  if (totalPunish >= 3) return '铁血执法·行规暴君大仙';
  if (hits >= 3 && hits >= misses * 2) return '法眼如炬·神机妙算宗师';
  if (misses > hits && misses >= 2) return '嘴硬气场强·节目效果之王';
  return '全能整活·2026圣诞顶流大仙';
}

function pickBestClassicMoment(tan?: TanState): string {
  const list = tan?.memory.classicMoments || [];
  const filtered = list.filter((m) => !m.includes('大仙自算'));
  if (filtered.length === 0) {
    return '圣诞夜笑死了大仙开播封神，88.8w 人共同见证！';
  }
  const priorityPatterns = [
    /小红猪/,
    /贴脸封印/,
    /拆字/,
    /撤.*房管/,
    /踢下连麦/,
    /盲猜谭道友/,
    /禁言/,
    /新立行规/,
    /唤雪|停雨/,
  ];
  for (const pat of priorityPatterns) {
    const found = filtered.find((m) => pat.test(m));
    if (found) return found;
  }
  return filtered[filtered.length - 1];
}

function pickTopTitles(titles: string[]): string[] {
  if (titles.length === 0) return ['笑死了大仙本尊', '圣诞夜开播达人'];
  const priority = [
    '精准避开小红猪·反向明灯',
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

/**
 * Generates a downloadable 2026 Christmas Eve Broadcast Souvenir Poster PNG
 * featuring Daxian, the player's actual hand-drawn talisman, stats, archetype rating,
 * Tan Daoyou's mischief/punishment dossier, true best classic moment, and Journey stamps!
 */
export async function generateSouvenirPoster(
  stats: BroadcastStats,
  tan?: TanState,
  journey?: JourneyState
): Promise<string> {
  const w = 720;
  const h = 1280;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#1f0e0a');
  bg.addColorStop(0.5, '#2b130c');
  bg.addColorStop(1, '#120806');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 58; i++) {
    const sx = (i * 97) % w;
    const sy = (i * 131) % h;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 224, 130, 0.55)' : 'rgba(255, 255, 255, 0.28)';
    ctx.beginPath();
    ctx.arc(sx, sy, (i % 3) + 1, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = '#e6b84c';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, w - 48, h - 48);
  ctx.strokeStyle = 'rgba(230, 184, 76, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(34, 34, w - 68, h - 68);

  ctx.fillStyle = 'rgba(230, 184, 76, 0.16)';
  ctx.beginPath();
  ctx.roundRect(w / 2 - 175, 48, 350, 34, 17);
  ctx.fill();
  ctx.fillStyle = '#f5d27a';
  ctx.font = '700 17px "PingFang SC", "Noto Sans CJK SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('2026·06·17  ✦  2026·12·24 圣诞特别场', w / 2, 71);

  ctx.fillStyle = '#ffe184';
  ctx.font = '900 50px "STKaiti", "KaiTi", serif';
  ctx.fillText('笑死了大仙 · 封神战报', w / 2, 138);

  // Archetype badge right under title!
  const archetype = computeStreamerArchetype(stats, tan);
  ctx.fillStyle = 'rgba(230, 57, 70, 0.28)';
  ctx.strokeStyle = 'rgba(245, 196, 81, 0.65)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(w / 2 - 155, 152, 310, 32, 16);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fff1c1';
  ctx.font = '800 16px "PingFang SC", sans-serif';
  ctx.fillText(`🏆 主播认证：${archetype}`, w / 2, 173);

  const loadImg = (src: string) =>
    new Promise<HTMLImageElement | null>((resolve) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null);
      im.src = src;
    });

  const avatar = await loadImg('./assets/daxian_avatar.jpg');
  const talisman = stats.latestTalismanUrl ? await loadImg(stats.latestTalismanUrl) : null;

  const avX = 195;
  const avY = 330;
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

  const talX = 420;
  const talY = 208;
  if (talisman) {
    ctx.save();
    ctx.shadowColor = 'rgba(245, 196, 81, 0.45)';
    ctx.shadowBlur = 18;
    ctx.drawImage(talisman, talX, talY, 176, 260);
    ctx.restore();
  } else {
    ctx.fillStyle = '#f2c14e';
    ctx.strokeStyle = '#c1121f';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(talX, talY, 176, 260, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#c1121f';
    ctx.font = '700 38px "STKaiti", "KaiTi", serif';
    ctx.fillText('平安', talX + 88, talY + 108);
    ctx.fillText('发大财', talX + 88, talY + 166);
    ctx.font = '700 18px "PingFang SC", sans-serif';
    ctx.fillText('大仙亲印', talX + 88, talY + 222);
  }

  ctx.fillStyle = '#ffd88a';
  ctx.font = '700 18px "PingFang SC", sans-serif';
  ctx.fillText('大仙本尊', avX, 472);
  ctx.fillText('2026亲笔镇场符（已留好）', talX + 88, 496);

  // Core Broadcast Stats Box
  ctx.fillStyle = 'rgba(255, 245, 224, 0.08)';
  ctx.strokeStyle = 'rgba(245, 196, 81, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(56, 524, w - 112, 124, 18);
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
    ctx.font = '900 31px "PingFang SC", sans-serif';
    ctx.fillText(item.val, cx, 582);
    ctx.fillStyle = 'rgba(255, 238, 205, 0.72)';
    ctx.font = '500 17px "PingFang SC", sans-serif';
    ctx.fillText(item.label, cx, 620);
  });

  // Tan Daoyou Mischief & Punishment Dossier Box!
  ctx.fillStyle = 'rgba(230, 57, 70, 0.12)';
  ctx.strokeStyle = 'rgba(245, 196, 81, 0.42)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(56, 668, w - 112, 136, 16);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffe184';
  ctx.font = '800 20px "PingFang SC", sans-serif';
  ctx.fillText('⚖️ 谭道友今晚挨整档案', w / 2, 702);

  const tanBits: string[] = [];
  if (tan) {
    if (tan.violations > 0) tanBits.push(`拆台违规 ${tan.violations} 次`);
    if (tan.muteCount > 0) tanBits.push(`禁言 ${tan.muteCount} 次`);
    if (tan.demoteCount > 0) tanBits.push(`撤房管 ${tan.demoteCount} 次`);
    if (tan.talismanSealCount > 0) tanBits.push(`贴符封印 ${tan.talismanSealCount} 次`);
    if (tan.kickCount > 0) tanBits.push(`踢下麦 ${tan.kickCount} 次`);
    if (tan.confiscatedCoins > 0) tanBits.push(`充公俗钱 ${tan.confiscatedCoins}`);
  }
  const tanLine1 =
    tanBits.length > 0 ? tanBits.join(' · ') : '今晚乖巧当场控，没敢在大仙眼皮底下造次';
  const topMoment = `经典名场面：${pickBestClassicMoment(tan)}`;

  ctx.fillStyle = '#fff3d6';
  ctx.font = '600 16px "PingFang SC", sans-serif';
  ctx.fillText(tanLine1.slice(0, 42), w / 2, 740);
  ctx.fillStyle = '#ffd685';
  ctx.font = '700 16.5px "PingFang SC", sans-serif';
  ctx.fillText(topMoment.slice(0, 36), w / 2, 778);

  // Earned Funny Titles (up to 6 prioritized!)
  ctx.fillStyle = '#f5c451';
  ctx.font = '700 20px "PingFang SC", sans-serif';
  ctx.fillText('✦ 今晚解锁江湖名号 ✦', w / 2, 842);

  const titles = pickTopTitles(stats.titles);
  let tx = 70;
  let ty = 862;
  ctx.font = '700 17.5px "PingFang SC", sans-serif';
  for (const t of titles) {
    const tw = ctx.measureText(t).width + 26;
    if (tx + tw > w - 64) {
      tx = 70;
      ty += 44;
    }
    ctx.fillStyle = 'rgba(230, 57, 70, 0.25)';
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

  // 2027 Wish Destination & Journey Stamps Card
  const dest = stats.chosenWishCity || '瑞士 · 阿尔卑斯山';
  const stampCount = journey?.postcards.length || 0;
  ctx.fillStyle = 'rgba(255, 224, 130, 0.12)';
  ctx.strokeStyle = 'rgba(255, 224, 130, 0.48)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(56, 1020, w - 112, 132, 18);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffe082';
  ctx.font = '700 22px "PingFang SC", sans-serif';
  ctx.fillText(`✈️ 2027 圣诞远行签：${dest}`, w / 2, 1062);
  ctx.fillStyle = '#a8ffe7';
  ctx.font = '700 16px "PingFang SC", sans-serif';
  ctx.fillText(
    stampCount >= 3
      ? '📮 已集齐圣诞外景邮戳：洛杉矶落日 ✦ 伦敦星夜 ✦ 阿尔卑斯极光'
      : '📮 圣诞特别外景已留念：雪山明月与星辰皆在路上',
    w / 2,
    1098
  );
  ctx.fillStyle = 'rgba(255, 245, 226, 0.88)';
  ctx.font = '500 17px "PingFang SC", sans-serif';
  ctx.fillText('愿风起花开，雪山明月与星辰皆如愿，新年平安发大财！', w / 2, 1134);

  ctx.fillStyle = 'rgba(255, 226, 168, 0.72)';
  ctx.font = '500 16px "PingFang SC", sans-serif';
  ctx.fillText('榜一场控兼首席测试员 · 谭道友 2026圣诞夜正式下播留念', w / 2, 1218);

  return canvas.toDataURL('image/png');
}
