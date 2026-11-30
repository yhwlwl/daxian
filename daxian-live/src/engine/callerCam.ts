import { ActiveCallerState, TanState } from '../types';

/**
 * Animated Picture-in-Picture Live Video Feed for On-Mic Callers (including Tan Daoyou's 3 live modes!).
 * Renders real-time breathing, blinking, lip-sync, frosted privacy blur reveal,
 * Tan's mute/demoted/talisman-sealed visual badges, live audio waveform, and slapped hand-drawn talisman!
 */
export class CallerCamRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private rafId = 0;
  private elapsed = 0;
  private lastTime = 0;
  private caller: ActiveCallerState | null = null;
  private tanState: TanState | null = null;
  private blurAmount = 0;
  private talismanImg: HTMLImageElement | null = null;
  private lastTalismanUrl = '';

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('CallerCam 2D context unavailable');
    this.ctx = ctx;
  }

  public setCaller(caller: ActiveCallerState | null, tanState?: TanState | null): void {
    this.caller = caller;
    if (tanState !== undefined) this.tanState = tanState;

    const effectiveSealUrl =
      caller?.talismanSlappedUrl ||
      (this.isTanCaller(caller) &&
      this.tanState?.sealedTalismanUrl &&
      Date.now() < this.tanState.sealedUntil
        ? this.tanState.sealedTalismanUrl
        : undefined);

    if (effectiveSealUrl && effectiveSealUrl !== this.lastTalismanUrl) {
      this.lastTalismanUrl = effectiveSealUrl;
      const img = new Image();
      img.onload = () => {
        this.talismanImg = img;
      };
      img.src = effectiveSealUrl;
    } else if (!effectiveSealUrl) {
      this.talismanImg = null;
      this.lastTalismanUrl = '';
    }
  }

  private isTanCaller(c: ActiveCallerState | null): boolean {
    return !!c && (c.id === 'tandaoyou' || c.id === 'tan_blind_test' || c.id === 'tan_piggy_duel');
  }

  public start(): void {
    this.lastTime = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;
      this.elapsed += dt;
      this.render(dt);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
  }

  private render(dt: number): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);
    if (!this.caller) return;

    const c = this.caller;
    const isTan = this.isTanCaller(c);
    const tanMuted = isTan && !!this.tanState && Date.now() < this.tanState.mutedUntil;

    const targetBlur = c.blurred ? 1 : 0;
    this.blurAmount += (targetBlur - this.blurAmount) * Math.min(1, dt * 6);

    const isSpeaking = !tanMuted && Date.now() < c.speakingUntil;
    const breath = Math.sin(this.elapsed * 2.8);
    const bob = isSpeaking ? Math.abs(Math.sin(this.elapsed * 16)) * -3.5 : breath * 1.8;
    const blink = Math.sin(this.elapsed * 1.3) > 0.965 ? 1 : 0;

    ctx.save();
    if (this.blurAmount > 0.03) {
      ctx.filter = `blur(${(this.blurAmount * 14).toFixed(1)}px)`;
    }

    this.renderBackdrop(ctx, w, h, c, isTan);

    ctx.save();
    ctx.translate(w * 0.5, h * 0.62 + bob);
    this.renderPortrait(ctx, c, isTan, isSpeaking, blink, tanMuted);
    ctx.restore();

    ctx.restore(); // end blur filter

    // Frosted glass privacy shimmer when blurred
    if (this.blurAmount > 0.15) {
      ctx.save();
      ctx.fillStyle = `rgba(255, 248, 238, ${this.blurAmount * 0.18})`;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = `rgba(18, 12, 10, ${this.blurAmount * 0.65})`;
      ctx.beginPath();
      ctx.roundRect(w * 0.11, h * 0.42, w * 0.78, 36, 18);
      ctx.fill();
      ctx.fillStyle = '#ffe599';
      ctx.font = '700 15px "PingFang SC", "Noto Sans CJK SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('防偷看磨砂镜头', w * 0.5, h * 0.42 + 18);
      ctx.restore();
    }

    // Slapped player-drawn talisman sticker!
    if (this.talismanImg) {
      ctx.save();
      ctx.translate(w * 0.54, h * 0.43);
      ctx.rotate(-0.16);
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 10;
      ctx.drawImage(this.talismanImg, -36, -54, 72, 108);
      ctx.restore();
    }

    // Tan muted visual overlay badge!
    if (tanMuted) {
      ctx.save();
      ctx.fillStyle = 'rgba(181, 23, 30, 0.88)';
      ctx.beginPath();
      ctx.roundRect(w * 0.18, h * 0.62, w * 0.64, 30, 15);
      ctx.fill();
      ctx.fillStyle = '#fff5d6';
      ctx.font = '800 14px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🔇 已被大仙禁言', w * 0.5, h * 0.62 + 15);
      ctx.restore();
    }

    // Live audio waveform indicator (bottom-right corner)
    this.renderWaveform(ctx, w, h, isSpeaking, isTan);
  }

  private renderBackdrop(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    c: ActiveCallerState,
    isTan: boolean
  ): void {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    if (isTan) {
      g.addColorStop(0, '#231610');
      g.addColorStop(1, '#3d2415');
    } else if (c.id === 'traveler') {
      g.addColorStop(0, '#10203a');
      g.addColorStop(1, '#26446b');
    } else if (c.id === 'skeptic') {
      g.addColorStop(0, '#1a242b');
      g.addColorStop(1, '#2e3e47');
    } else if (c.id === 'bicker') {
      g.addColorStop(0, '#1e1930');
      g.addColorStop(1, '#3b2b4a');
    } else if (c.id === 'veteran') {
      g.addColorStop(0, '#3a1a12');
      g.addColorStop(1, '#632b1c');
    } else if (c.id === 'worker') {
      g.addColorStop(0, '#36151c');
      g.addColorStop(1, '#5e2328');
    } else if (c.id === 'pigfarmer') {
      g.addColorStop(0, '#421d28');
      g.addColorStop(1, '#6b2e35');
    } else {
      g.addColorStop(0, '#2a1d24');
      g.addColorStop(1, '#4c3230');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    if (c.id === 'fish' && c.fishSecret) {
      if (c.fishSecret.facingCanon === 'window' || c.fishSecret.facingCanon === 'north') {
        ctx.fillStyle = '#183259';
        ctx.fillRect(14, 18, 66, 90);
        ctx.strokeStyle = '#6b4933';
        ctx.lineWidth = 4;
        ctx.strokeRect(14, 18, 66, 90);
        ctx.beginPath();
        ctx.moveTo(47, 18);
        ctx.lineTo(47, 108);
        ctx.moveTo(14, 63);
        ctx.lineTo(80, 63);
        ctx.stroke();
      } else {
        const lg = ctx.createRadialGradient(w - 30, 56, 4, w - 30, 56, 80);
        lg.addColorStop(0, 'rgba(255, 224, 130, 0.78)');
        lg.addColorStop(1, 'rgba(255, 200, 90, 0)');
        ctx.fillStyle = lg;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.moveTo(w - 44, 46);
        ctx.lineTo(w - 16, 46);
        ctx.lineTo(w - 8, 66);
        ctx.lineTo(w - 52, 66);
        ctx.closePath();
        ctx.fill();
      }
    } else if (isTan) {
      for (let i = 0; i < 7; i++) {
        const lx = 18 + i * 32;
        const ly = 24 + Math.sin(i * 1.1) * 8;
        const a = 0.55 + 0.45 * Math.sin(this.elapsed * 3 + i);
        ctx.fillStyle = `rgba(255, 224, 130, ${a})`;
        ctx.beginPath();
        ctx.arc(lx, ly, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      // Studio monitor
      ctx.fillStyle = '#141c24';
      ctx.strokeStyle = this.tanState?.isMod === false ? '#777' : '#d49a3a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(12, 54, 52, 36, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = this.tanState?.isMod === false ? '#888' : '#e63946';
      ctx.beginPath();
      ctx.arc(22, 64, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Compass direction cue once Tan blind test unblurs!
      if (c.id === 'tan_blind_test' && c.tanBlindSecret) {
        const dirMap = { north: '北', south: '南', east: '东', west: '西' };
        ctx.fillStyle = 'rgba(245, 196, 81, 0.25)';
        ctx.beginPath();
        ctx.arc(w - 32, 64, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffe58f';
        ctx.font = '800 16px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(dirMap[c.tanBlindSecret.facingCanon], w - 32, 65);
      }
    } else if (c.id === 'traveler') {
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      for (let i = 0; i < 14; i++) {
        const sx = (i * 29 + this.elapsed * 14) % w;
        const sy = (i * 37 + this.elapsed * 22) % h;
        ctx.beginPath();
        ctx.arc(sx, sy, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (c.id === 'worker' || c.id === 'veteran') {
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 214, 102, 0.35)' : 'rgba(255, 92, 114, 0.35)';
        ctx.beginPath();
        ctx.arc(20 + i * 28, 28 + (i % 3) * 26, 10, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private renderPortrait(
    ctx: CanvasRenderingContext2D,
    c: ActiveCallerState,
    isTan: boolean,
    isSpeaking: boolean,
    blink: number,
    tanMuted: boolean
  ): void {
    let shirtColor = '#e63946';
    let hairColor = '#2b1d1a';
    const skinColor = '#ffe0c8';
    let accessory: 'headphones' | 'pig_ears' | 'scarf' | 'glasses' | 'party_hat' | 'fish_bow' | 'cap' | 'koi_pin' = 'fish_bow';

    if (c.id === 'fish') {
      shirtColor = c.fishSecret?.colorHex || '#d62828';
      hairColor = '#3a221b';
      accessory = 'fish_bow';
    } else if (c.id === 'pigfarmer') {
      shirtColor = '#ff758f';
      hairColor = '#4a2c1d';
      accessory = 'pig_ears';
    } else if (c.id === 'traveler') {
      shirtColor = '#3a6ea5';
      hairColor = '#2a2229';
      accessory = 'scarf';
    } else if (c.id === 'worker') {
      shirtColor = '#2a9d8f';
      hairColor = '#1e1b24';
      accessory = 'party_hat';
    } else if (c.id === 'skeptic') {
      shirtColor = '#455a64';
      hairColor = '#1c1e24';
      accessory = 'glasses';
    } else if (c.id === 'bicker') {
      shirtColor = '#e76f51';
      hairColor = '#221c29';
      accessory = 'cap';
    } else if (c.id === 'veteran') {
      shirtColor = '#d62828';
      hairColor = '#2c1810';
      accessory = 'koi_pin';
    } else if (isTan) {
      shirtColor = '#2c221e';
      hairColor = '#1f1815';
      accessory = 'headphones';
    }

    // Shoulders & torso
    ctx.fillStyle = shirtColor;
    ctx.beginPath();
    ctx.ellipse(0, 72, 62, 52, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-62, 70, 124, 55);

    if (accessory === 'scarf') {
      ctx.fillStyle = '#e63946';
      ctx.beginPath();
      ctx.roundRect(-34, 24, 68, 22, 10);
      ctx.fill();
      ctx.fillStyle = '#f4a261';
      ctx.fillRect(10, 38, 16, 38);
    }

    if (isTan) {
      ctx.strokeStyle = this.tanState?.isMod === false ? '#8d8078' : '#f5c451';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-22, 34);
      ctx.lineTo(0, 62);
      ctx.lineTo(22, 34);
      ctx.stroke();

      if (c.id === 'tandaoyou') {
        // Holding mini Christmas cake in Finale!
        ctx.fillStyle = '#fff3e0';
        ctx.beginPath();
        ctx.roundRect(34, 42, 34, 24, 5);
        ctx.fill();
        ctx.fillStyle = '#e63946';
        ctx.fillRect(34, 42, 34, 7);
        ctx.fillStyle = '#ffbe0b';
        ctx.beginPath();
        ctx.arc(51, 31, 4.5 + Math.sin(this.elapsed * 16), 0, Math.PI * 2);
        ctx.fill();
      } else if (c.id === 'tan_blind_test' && c.tanBlindSecret) {
        // Activity prop icon visible once unblurred!
        ctx.font = '32px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(c.tanBlindSecret.activityEmoji, 52, 52);
      } else if (c.id === 'tan_piggy_duel') {
        ctx.font = '30px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('🎁', 52, 52);
      }
    }

    if (c.id === 'skeptic') {
      ctx.fillStyle = '#b0bec5';
      ctx.strokeStyle = '#546e7a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(40, 22, 26, 56, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#37474f';
      ctx.fillRect(42, 16, 22, 10);
      if (c.secretRevealed && c.skepticSecret) {
        ctx.font = '24px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(c.skepticSecret.emoji, 53, 8);
      } else {
        ctx.fillStyle = '#ffe082';
        ctx.font = '900 18px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('?', 53, 55);
      }
    }

    if (c.id === 'bicker') {
      // Empty plate where the missing Christmas tangerine used to be!
      ctx.fillStyle = '#eceff1';
      ctx.beginPath();
      ctx.ellipse(52, 58, 20, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(c.secretRevealed ? '🍊' : '❓', 52, 48);
    }

    // Back hair
    ctx.fillStyle = hairColor;
    ctx.beginPath();
    ctx.arc(0, -14, 46, 0, Math.PI * 2);
    ctx.fill();

    // Neck & Head
    ctx.fillStyle = skinColor;
    ctx.fillRect(-10, 16, 20, 22);
    ctx.beginPath();
    ctx.ellipse(0, -10, 38, 41, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rosy cheeks
    ctx.fillStyle = 'rgba(255, 118, 130, 0.28)';
    ctx.beginPath();
    ctx.ellipse(-22, 2, 9, 5.5, 0, 0, Math.PI * 2);
    ctx.ellipse(22, 2, 9, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Front hair bangs
    ctx.fillStyle = hairColor;
    ctx.beginPath();
    ctx.arc(0, -18, 39, Math.PI * 1.05, Math.PI * 1.95);
    ctx.quadraticCurveTo(14, -22, 0, -28);
    ctx.quadraticCurveTo(-18, -16, -38, -18);
    ctx.fill();

    if (accessory === 'headphones') {
      const bandColor = this.tanState?.isMod === false ? '#9e9e9e' : '#f5c451';
      ctx.strokeStyle = bandColor;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, -14, 44, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
      ctx.fillStyle = '#241b16';
      ctx.strokeStyle = bandColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-48, -22, 14, 30, 6);
      ctx.roundRect(34, -22, 14, 30, 6);
      ctx.fill();
      ctx.stroke();
    } else if (accessory === 'pig_ears') {
      ctx.fillStyle = '#ff8fab';
      ctx.beginPath();
      ctx.ellipse(-26, -50, 12, 16, -0.4, 0, Math.PI * 2);
      ctx.ellipse(26, -50, 12, 16, 0.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (accessory === 'party_hat') {
      ctx.fillStyle = '#e63946';
      ctx.beginPath();
      ctx.moveTo(-24, -44);
      ctx.lineTo(24, -44);
      ctx.lineTo(4, -84);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(4, -84, 7, 0, Math.PI * 2);
      ctx.fill();
    } else if (accessory === 'fish_bow') {
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.ellipse(-24, -46, 10, 6, -0.3, 0, Math.PI * 2);
      ctx.ellipse(-10, -48, 10, 6, 0.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (accessory === 'cap') {
      ctx.fillStyle = '#264653';
      ctx.beginPath();
      ctx.arc(0, -24, 40, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2a9d8f';
      ctx.fillRect(-38, -28, 76, 8);
    } else if (accessory === 'koi_pin') {
      ctx.fillStyle = '#ffbe0b';
      ctx.beginPath();
      ctx.arc(26, -42, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e63946';
      ctx.beginPath();
      ctx.arc(26, -42, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Eyes
    const drawEye = (ex: number) => {
      if (blink > 0.5 || c.mood === 'laughing') {
        ctx.strokeStyle = '#241612';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(ex, -8, 6.5, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      } else if (c.mood === 'shocked') {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex, -9, 9.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1a1110';
        ctx.beginPath();
        ctx.arc(ex, -9, 3.8, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#1f1512';
        ctx.beginPath();
        ctx.arc(ex, -9, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - 1.8, -11, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    drawEye(-15);
    drawEye(15);

    if (accessory === 'glasses') {
      ctx.strokeStyle = '#263238';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(-15, -9, 11, 0, Math.PI * 2);
      ctx.arc(15, -9, 11, 0, Math.PI * 2);
      ctx.moveTo(-4, -9);
      ctx.lineTo(4, -9);
      ctx.stroke();
    }

    // Mouth (or comical white X-tape over Tan's mouth when muted!)
    if (tanMuted) {
      ctx.strokeStyle = '#fff5e1';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-12, 4);
      ctx.lineTo(12, 18);
      ctx.moveTo(12, 4);
      ctx.lineTo(-12, 18);
      ctx.stroke();
      return;
    }

    ctx.strokeStyle = '#5c2828';
    ctx.fillStyle = '#a83842';
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    if (isSpeaking) {
      const openH = 4 + Math.abs(Math.sin(this.elapsed * 20)) * 9;
      ctx.beginPath();
      ctx.ellipse(0, 11, 8.5, openH, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (c.mood === 'shocked') {
      ctx.beginPath();
      ctx.ellipse(0, 12, 7.5, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (c.mood === 'laughing' || c.mood === 'happy') {
      ctx.beginPath();
      ctx.arc(0, 7, 10, 0.15, Math.PI - 0.15);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(0, 7, 8, 0.25, Math.PI - 0.25);
      ctx.stroke();
    }
  }

  private renderWaveform(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    speaking: boolean,
    isVip: boolean
  ): void {
    const bars = 5;
    const baseX = w - 42;
    const baseY = h - 14;
    ctx.fillStyle = isVip ? '#ffd166' : '#5ce1e6';
    for (let i = 0; i < bars; i++) {
      const amp = speaking
        ? 6 + Math.abs(Math.sin(this.elapsed * 18 + i * 1.4)) * 16
        : 3 + Math.sin(this.elapsed * 3 + i) * 1.2;
      ctx.beginPath();
      ctx.roundRect(baseX + i * 6.5, baseY - amp, 4, amp, 2);
      ctx.fill();
    }
  }
}
