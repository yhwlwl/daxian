import { BroadcastStats, TanState } from '../types';

/**
 * Generates a downloadable 2026 Christmas Eve Broadcast Souvenir Poster PNG
 * featuring Daxian, the player's actual hand-drawn talisman, stats, Tan Daoyou's
 * mischief/punishment dossier, classic moments, and chosen 2027 wish wind!
 */
export async function generateSouvenirPoster(stats: BroadcastStats, tan?: TanState): Promise<string> {
  const w = 720;
  const h = 1220;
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

  for (let i = 0; i < 52; i++) {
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
  ctx.roundRect(w / 2 - 170, 50, 340, 34, 17);
  ctx.fill();
  ctx.fillStyle = '#f5d27a';
  ctx.font = '700 17px "PingFang SC", "Noto Sans CJK SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('2026·06·17  ✦  2026·12·24 圣诞特别场', w / 2, 73);

  ctx.fillStyle = '#ffe184';
  ctx.font = '900 52px "STKaiti", "KaiTi", serif';
  ctx.fillText('笑死了大仙 · 封神战报', w / 2, 144);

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
  const avY = 320;
  ctx.save();
  ctx.beginPath();
  ctx.arc(avX, avY, 114, 0, Math.PI * 2);
  ctx.clip();
  if (avatar) {
    ctx.drawImage(avatar, avX - 118, avY - 118, 236, 236);
  }
  ctx.restore();
  ctx.strokeStyle = '#f5c451';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(avX, avY, 114, 0, Math.PI * 2);
  ctx.stroke();

  const talX = 420;
  const talY = 194;
  if (talisman) {
    ctx.save();
    ctx.shadowColor = 'rgba(245, 196, 81, 0.45)';
    ctx.shadowBlur = 18;
    ctx.drawImage(talisman, talX, talY, 180, 268);
    ctx.restore();
  } else {
    ctx.fillStyle = '#f2c14e';
    ctx.strokeStyle = '#c1121f';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(talX, talY, 180, 268, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#c1121f';
    ctx.font = '700 40px "STKaiti", "KaiTi", serif';
    ctx.fillText('平安', talX + 90, talY + 110);
    ctx.fillText('发大财', talX + 90, talY + 170);
    ctx.font = '700 19px "PingFang SC", sans-serif';
    ctx.fillText('大仙亲印', talX + 90, talY + 228);
  }

  ctx.fillStyle = '#ffd88a';
  ctx.font = '700 18px "PingFang SC", sans-serif';
  ctx.fillText('大仙本尊', avX, 466);
  ctx.fillText('2026亲笔镇场符（已留好）', talX + 90, 492);

  // Core Broadcast Stats Box
  ctx.fillStyle = 'rgba(255, 245, 224, 0.08)';
  ctx.strokeStyle = 'rgba(245, 196, 81, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(56, 520, w - 112, 134, 18);
  ctx.fill();
  ctx.stroke();

  const peakLabel =
    stats.peakViewers >= 10000
      ? `${(stats.peakViewers / 10000).toFixed(1)}w`
      : `${stats.peakViewers}`;

  const statCols = [
    { label: '巅峰在线', val: peakLabel },
    { label: '收获点赞', val: stats.likes >= 10000 ? `${(stats.likes / 10000).toFixed(1)}w` : `${stats.likes}` },
    { label: '连麦解惑', val: `${stats.callersHandled} 场` },
    { label: '超级火箭', val: `${stats.rocketsReceived} 发` },
  ];
  statCols.forEach((item, idx) => {
    const cx = 136 + idx * 149;
    ctx.fillStyle = '#ffe082';
    ctx.font = '900 32px "PingFang SC", sans-serif';
    ctx.fillText(item.val, cx, 584);
    ctx.fillStyle = 'rgba(255, 238, 205, 0.72)';
    ctx.font = '500 17px "PingFang SC", sans-serif';
    ctx.fillText(item.label, cx, 624);
  });

  // Tan Daoyou Mischief & Punishment Dossier Box!
  ctx.fillStyle = 'rgba(230, 57, 70, 0.12)';
  ctx.strokeStyle = 'rgba(245, 196, 81, 0.42)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(56, 672, w - 112, 138, 16);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffe184';
  ctx.font = '800 20px "PingFang SC", sans-serif';
  ctx.fillText('⚖️ 谭道友今晚挨整档案', w / 2, 706);

  const tanLine1 = tan
    ? `违规挑衅 ${tan.violations} 次 · 被禁言 ${tan.muteCount} 次 · 被撤房管 ${tan.demoteCount} 次 · 被贴符 ${tan.talismanSealCount} 次`
    : '今晚乖巧围观，严格遵守行规';
  const topMoment =
    tan && tan.memory.classicMoments.length > 0
      ? `经典名场面：${tan.memory.classicMoments[tan.memory.classicMoments.length - 1]}`
      : '经典名场面：圣诞夜笑死了大仙开播封神！';

  ctx.fillStyle = '#fff3d6';
  ctx.font = '600 16px "PingFang SC", sans-serif';
  ctx.fillText(tanLine1, w / 2, 746);
  ctx.fillStyle = '#ffd685';
  ctx.font = '700 16.5px "PingFang SC", sans-serif';
  ctx.fillText(topMoment.slice(0, 36), w / 2, 784);

  // Earned Funny Titles
  ctx.fillStyle = '#f5c451';
  ctx.font = '700 21px "PingFang SC", sans-serif';
  ctx.fillText('✦ 今晚解锁江湖名号 ✦', w / 2, 852);

  const titles = stats.titles.length > 0 ? stats.titles.slice(0, 4) : ['笑死了大仙本尊', '圣诞夜开播达人'];
  let tx = 82;
  let ty = 876;
  ctx.font = '700 19px "PingFang SC", sans-serif';
  for (const t of titles) {
    const tw = ctx.measureText(t).width + 30;
    if (tx + tw > w - 68) {
      tx = 82;
      ty += 48;
    }
    ctx.fillStyle = 'rgba(230, 57, 70, 0.25)';
    ctx.strokeStyle = '#f5c451';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(tx, ty, tw, 38, 19);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff3d1';
    ctx.fillText(t, tx + tw / 2, ty + 25);
    tx += tw + 12;
  }

  // 2027 Wish Destination Card
  const dest = stats.chosenWishCity || '瑞士 · 阿尔卑斯山';
  ctx.fillStyle = 'rgba(255, 224, 130, 0.12)';
  ctx.strokeStyle = 'rgba(255, 224, 130, 0.48)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(56, 998, w - 112, 112, 18);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffe082';
  ctx.font = '700 23px "PingFang SC", sans-serif';
  ctx.fillText(`✈️ 2027 大仙自算远行签：${dest}`, w / 2, 1042);
  ctx.fillStyle = 'rgba(255, 245, 226, 0.88)';
  ctx.font = '500 17.5px "PingFang SC", sans-serif';
  ctx.fillText('愿风起花开，雪山明月与星辰皆如愿，新年平安发大财！', w / 2, 1082);

  ctx.fillStyle = 'rgba(255, 226, 168, 0.72)';
  ctx.font = '500 16.5px "PingFang SC", sans-serif';
  ctx.fillText('榜一场控兼专业拆台 · 谭道友 2026圣诞夜留念', w / 2, 1164);

  return canvas.toDataURL('image/png');
}
