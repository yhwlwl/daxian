import { ActiveCallerState, TanState } from '../types';
import { resolveCallerArtUrl } from '../game/assets';

/**
 * High-Craft Animated Live-Cam & Reveal Renderer for On-Mic Callers.
 *
 * Supports bespoke 3D-illustrated caller portraits & reveal scenes via assets.ts
 * (with subtle camera breathing, frosted privacy blur, reveal flash, talisman slap,
 * and mute overlays), while cleanly falling back to procedural room scenes for
 * callers whose illustrated assets are pending.
 */
export class CallerCamRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private logicalW = 272;
  private logicalH = 292;
  private rafId = 0;
  private elapsed = 0;
  private lastTime = 0;
  private caller: ActiveCallerState | null = null;
  private tanState: TanState | null = null;
  private blurAmount = 0;
  private revealFlash = 0;
  private wasRevealed = false;
  private talismanImg: HTMLImageElement | null = null;
  private lastTalismanUrl = '';
  private portraitImg: HTMLImageElement | null = null;
  private lastPortraitUrl = '';
  private roommateImg: HTMLImageElement | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('CallerCam 2D context unavailable');
    this.ctx = ctx;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.logicalW = 272;
    this.logicalH = 292;
    this.canvas.width = Math.round(this.logicalW * dpr);
    this.canvas.height = Math.round(this.logicalH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Preload spoiler-free roommate live-cam frame for Bicker dual-speaker argument
    const rm = new Image();
    rm.onload = () => {
      if (rm.naturalWidth > 0) this.roommateImg = rm;
    };
    rm.src = './assets/callers/bicker_roommate_cam.jpg';
  }

  public setCaller(caller: ActiveCallerState | null, tanState?: TanState | null): void {
    const newlyRevealed =
      !!caller &&
      (caller.secretRevealed || (!caller.blurred && this.caller?.blurred === true)) &&
      !this.wasRevealed;
    if (newlyRevealed) {
      this.revealFlash = 1.0;
    }
    this.wasRevealed = !!caller && (caller.secretRevealed || !caller.blurred);

    const prevId = this.caller?.id;
    this.caller = caller;
    if (tanState !== undefined) this.tanState = tanState;

    const artUrl = resolveCallerArtUrl(caller);
    if (artUrl && artUrl !== this.lastPortraitUrl) {
      this.lastPortraitUrl = artUrl;
      // Clear stale portrait when switching between different callers so old caller never flashes
      if (prevId !== caller?.id) {
        this.portraitImg = null;
      }
      const img = new Image();
      img.onload = () => {
        if (this.lastPortraitUrl === artUrl && img.naturalWidth > 0) {
          this.portraitImg = img;
        }
      };
      img.onerror = () => {
        if (this.lastPortraitUrl === artUrl) {
          this.portraitImg = null;
        }
      };
      img.src = artUrl;
    } else if (!artUrl) {
      this.portraitImg = null;
      this.lastPortraitUrl = '';
    }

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
        if (img.naturalWidth > 0) this.talismanImg = img;
      };
      img.src = effectiveSealUrl;
    } else if (!effectiveSealUrl) {
      this.talismanImg = null;
      this.lastTalismanUrl = '';
    }
  }

  public captureSnapshotDataUrl(): string | null {
    if (!this.caller) return null;
    try {
      return this.canvas.toDataURL('image/png');
    } catch {
      return null;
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

  public renderFrameNow(): void {
    this.blurAmount = this.caller?.blurred ? 1 : 0;
    this.revealFlash = 0;
    this.render(0.016);
  }

  private renderIllustratedPortrait(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    img: HTMLImageElement,
    c: ActiveCallerState,
    isSpeaking: boolean,
    bob: number
  ): void {
    const zoom = 1.03 + (isSpeaking ? Math.abs(Math.sin(this.elapsed * 9)) * 0.015 : Math.sin(this.elapsed * 1.8) * 0.01);
    const scale = Math.max(w / img.width, h / img.height) * zoom;
    const dw = img.width * scale;
    const dh = img.height * scale;
    const dx = (w - dw) * 0.5;
    const dy = (h - dh) * 0.28 + bob * 0.7;
    ctx.drawImage(img, dx, dy, dw, dh);

    if (c.id === 'tan_blind_test' && c.tanBlindSecret && c.secretRevealed) {
      const dirMap: Record<string, string> = {
        north: '朝北',
        south: '朝南',
        east: '朝东',
        west: '朝西',
        window: '靠雪窗',
        lamp: '对台灯',
        bookshelf: '对书架',
        monitor: '对屏幕',
      };
      const tag = dirMap[c.tanBlindSecret.facingCanon] || c.tanBlindSecret.facing;
      this.drawCornerTag(ctx, w - 74, 34, `${tag} ${c.tanBlindSecret.activityEmoji}`);
    }
  }

  /**
   * Spoiler-proof frosted privacy lens: NEVER leaks outfit color (red/green/blue/white)
   * or Tan's hidden posture/prop through a thin blur! Renders warm atmospheric silhouette
   * + moving light bokeh behind frosted glass until officially unblurred.
   */
  private renderPrivacyFrostScene(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    isTan: boolean,
    isSpeaking: boolean
  ): void {
    const g = ctx.createLinearGradient(0, 0, w, h);
    if (isTan) {
      g.addColorStop(0, '#201815');
      g.addColorStop(0.55, '#3b2b20');
      g.addColorStop(1, '#1a1210');
    } else {
      g.addColorStop(0, '#241b26');
      g.addColorStop(0.55, '#3e2d34');
      g.addColorStop(1, '#1c141c');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Warm neutral fairy-light bokeh behind frosted glass (zero secret color leakage!)
    for (let i = 0; i < 9; i++) {
      const bx = ((i * 53 + 22) % (w - 20)) + 10 + Math.sin(this.elapsed * 0.8 + i) * 6;
      const by = ((i * 41 + 28) % (h * 0.7)) + 16;
      const rad = 18 + (i % 3) * 10;
      const bg = ctx.createRadialGradient(bx, by, 2, bx, by, rad);
      bg.addColorStop(0, i % 2 === 0 ? 'rgba(255, 224, 165, 0.28)' : 'rgba(180, 210, 255, 0.20)');
      bg.addColorStop(1, 'rgba(255, 224, 165, 0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(bx, by, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft neutral mystery silhouette breathing/bobbing when speaking
    const pulse = isSpeaking ? Math.sin(this.elapsed * 14) * 3 : Math.sin(this.elapsed * 2) * 1.5;
    ctx.save();
    ctx.fillStyle = 'rgba(24, 15, 14, 0.56)';
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.41 + pulse, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.82 + pulse * 0.5, 76, 68, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private render(dt: number): void {
    const ctx = this.ctx;
    const w = this.logicalW;
    const h = this.logicalH;
    ctx.clearRect(0, 0, w, h);
    if (!this.caller) return;

    const c = this.caller;
    const isTan = this.isTanCaller(c);
    const tanMuted = isTan && !!this.tanState && Date.now() < this.tanState.mutedUntil;

    const targetBlur = c.blurred ? 1 : 0;
    this.blurAmount += (targetBlur - this.blurAmount) * Math.min(1, dt * 4.8);
    this.revealFlash = Math.max(0, this.revealFlash - dt * 1.9);

    const isSpeaking = !tanMuted && Date.now() < c.speakingUntil;
    const breath = Math.sin(this.elapsed * 2.6);
    const bob = isSpeaking ? Math.abs(Math.sin(this.elapsed * 15)) * -3.0 : breath * 1.4;
    const blink = Math.sin(this.elapsed * 1.35) > 0.965 ? 1 : 0;

    // When privacy-blurred, render neutral frosted silhouette so outfit colors/postures NEVER leak!
    if (this.blurAmount > 0.45 && c.blurred) {
      this.renderPrivacyFrostScene(ctx, w, h, isTan, isSpeaking);
    } else {
      ctx.save();
      if (this.blurAmount > 0.02) {
        ctx.filter = `blur(${(this.blurAmount * 14).toFixed(1)}px)`;
      }

      if (this.portraitImg && this.portraitImg.complete && this.portraitImg.naturalWidth > 0) {
        this.renderIllustratedPortrait(ctx, w, h, this.portraitImg, c, isSpeaking, bob);
      } else {
        this.renderRoomBackdrop(ctx, w, h, c, isTan);
        this.renderFullSceneCharacter(ctx, w, h, c, isTan, isSpeaking, blink, tanMuted, bob);
      }

      ctx.restore(); // end blur filter
    }

    // Warm cinematic vignette for cohesive 3D studio feel
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.45, w * 0.25, w * 0.5, h * 0.5, w * 0.78);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(12,6,4,0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // Lightweight dual-cam roommate inset during Orange Case (bicker) when roommate chimes in!
    const roommateActive =
      c.id === 'bicker' &&
      !c.secretRevealed &&
      this.roommateImg &&
      this.roommateImg.naturalWidth > 0 &&
      (c.turns > 0 || (c.discoveredClues && c.discoveredClues.length > 0) || c.roommateSpeakingUntil);
    if (roommateActive && this.roommateImg) {
      const speakingNow = Boolean(c.roommateSpeakingUntil && Date.now() < c.roommateSpeakingUntil);
      const rw = speakingNow ? 96 : 74;
      const rh = speakingNow ? 114 : 88;
      const rx = w - rw - 8;
      const ry = h - rh - 34;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.55)';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.roundRect(rx, ry, rw, rh, 12);
      ctx.save();
      ctx.clip();
      ctx.drawImage(this.roommateImg, rx, ry, rw, rh);
      ctx.restore();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = speakingNow ? '#ffd166' : 'rgba(255, 224, 150, 0.55)';
      ctx.lineWidth = speakingNow ? 2.6 : 1.5;
      ctx.stroke();

      // Tiny roommate label pill
      ctx.fillStyle = speakingNow ? 'rgba(181, 23, 30, 0.92)' : 'rgba(18, 10, 8, 0.78)';
      ctx.beginPath();
      ctx.roundRect(rx + 4, ry + rh - 20, rw - 8, 16, 8);
      ctx.fill();
      ctx.fillStyle = '#fff3d6';
      ctx.font = '800 10px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(speakingNow ? '🗣️ 室友插嘴' : '室友在旁', rx + rw * 0.5, ry + rh - 12);
      ctx.restore();
    }

    // Dramatic Frosted Privacy Curtain when blurred
    if (this.blurAmount > 0.12) {
      ctx.save();
      ctx.fillStyle = `rgba(255, 246, 232, ${this.blurAmount * 0.12})`;
      ctx.fillRect(0, 0, w, h);
      // Soft diagonal frost sheen
      const sheenX = ((this.elapsed * 55) % (w + 120)) - 60;
      const sg = ctx.createLinearGradient(sheenX - 35, 0, sheenX + 35, h);
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.5, `rgba(255,244,218,${this.blurAmount * 0.18})`);
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = `rgba(18, 10, 8, ${this.blurAmount * 0.78})`;
      ctx.strokeStyle = `rgba(245, 196, 81, ${this.blurAmount * 0.68})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(w * 0.1, h * 0.41, w * 0.8, 36, 18);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffe599';
      ctx.font = '800 15px "PingFang SC", "Noto Sans CJK SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🌫️ 防偷看磨砂镜头', w * 0.5, h * 0.41 + 18);
      ctx.restore();
    }

    // Golden reveal flash & burst ring!
    if (this.revealFlash > 0.01) {
      ctx.save();
      ctx.fillStyle = `rgba(255, 238, 178, ${this.revealFlash * 0.55})`;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = `rgba(255, 215, 100, ${this.revealFlash * 0.9})`;
      ctx.lineWidth = 6 * this.revealFlash;
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.5, (1 - this.revealFlash) * w * 0.75 + 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Slapped hand-drawn talisman sticker!
    if (this.talismanImg) {
      ctx.save();
      ctx.translate(w * 0.54, h * 0.36);
      ctx.rotate(-0.14);
      ctx.shadowColor = 'rgba(0,0,0,0.48)';
      ctx.shadowBlur = 12;
      ctx.drawImage(this.talismanImg, -34, -50, 68, 100);
      ctx.restore();
    }

    // Tan muted visual overlay badge
    if (tanMuted) {
      ctx.save();
      ctx.fillStyle = 'rgba(181, 23, 30, 0.9)';
      ctx.beginPath();
      ctx.roundRect(w * 0.14, h * 0.58, w * 0.72, 30, 15);
      ctx.fill();
      ctx.fillStyle = '#fff5d6';
      ctx.font = '800 14px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🔇 已被大仙禁言', w * 0.5, h * 0.58 + 15);
      ctx.restore();
    }

    this.renderWaveform(ctx, w, h, isSpeaking, isTan);
  }

  private renderRoomBackdrop(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    c: ActiveCallerState,
    isTan: boolean
  ): void {
    // Rich warm room wall + floor depth
    const g = ctx.createLinearGradient(0, 0, 0, h);
    if (isTan) {
      g.addColorStop(0, '#1e130d');
      g.addColorStop(0.65, '#3b2416');
      g.addColorStop(1, '#22140c');
    } else if (c.id === 'fish') {
      g.addColorStop(0, '#271b24');
      g.addColorStop(0.62, '#473035');
      g.addColorStop(1, '#2b1b1d');
    } else if (c.id === 'skeptic') {
      g.addColorStop(0, '#162129');
      g.addColorStop(0.65, '#293a46');
      g.addColorStop(1, '#192228');
    } else if (c.id === 'bicker') {
      g.addColorStop(0, '#1e1930');
      g.addColorStop(0.65, '#3b2c4e');
      g.addColorStop(1, '#23182e');
    } else if (c.id === 'traveler') {
      g.addColorStop(0, '#0f203d');
      g.addColorStop(0.65, '#23456e');
      g.addColorStop(1, '#152742');
    } else if (c.id === 'worker') {
      g.addColorStop(0, '#36161d');
      g.addColorStop(0.65, '#59232c');
      g.addColorStop(1, '#2a1116');
    } else {
      g.addColorStop(0, '#361a12');
      g.addColorStop(0.65, '#5c2b1c');
      g.addColorStop(1, '#2b140d');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Subtle wooden baseboard / floor plane for 3D depth
    ctx.fillStyle = 'rgba(15, 8, 5, 0.34)';
    ctx.fillRect(0, h * 0.72, w, h * 0.28);
    ctx.strokeStyle = 'rgba(255, 224, 165, 0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.72);
    ctx.lineTo(w, h * 0.72);
    ctx.stroke();

    // Warm bokeh fairy lights across upper wall (harmonizes with studio!)
    for (let i = 0; i < 8; i++) {
      const lx = 18 + i * 34;
      const ly = 22 + Math.sin(i * 1.15) * 9;
      const a = 0.45 + 0.45 * Math.sin(this.elapsed * 2.8 + i);
      const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, 12);
      glow.addColorStop(0, `rgba(255, 232, 152, ${a})`);
      glow.addColorStop(1, 'rgba(255, 200, 90, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx, ly, 12, 0, Math.PI * 2);
      ctx.fill();
    }

    // Scenario-accurate room clues!
    if (c.id === 'fish' && c.fishSecret) {
      const f = c.fishSecret.facingCanon;
      if (f === 'window' || f === 'north') {
        // Snowy arched window clearly visible behind character!
        ctx.fillStyle = '#132a4f';
        ctx.beginPath();
        ctx.roundRect(14, 34, 78, 108, [34, 34, 4, 4]);
        ctx.fill();
        ctx.strokeStyle = '#6c4932';
        ctx.lineWidth = 4;
        ctx.stroke();
        // Snowflakes outside window
        ctx.fillStyle = 'rgba(235, 248, 255, 0.85)';
        for (let i = 0; i < 10; i++) {
          const sx = 24 + ((i * 17) % 58);
          const sy = 48 + ((i * 23 + this.elapsed * 18) % 86);
          ctx.beginPath();
          ctx.arc(sx, sy, 2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.beginPath();
        ctx.moveTo(53, 36);
        ctx.lineTo(53, 142);
        ctx.moveTo(14, 92);
        ctx.lineTo(92, 92);
        ctx.stroke();
      } else if (f === 'lamp' || f === 'south') {
        // Warm golden table lamp casting visible amber light cone!
        const lg = ctx.createRadialGradient(w - 36, 78, 6, w - 36, 110, 125);
        lg.addColorStop(0, 'rgba(255, 224, 130, 0.85)');
        lg.addColorStop(0.45, 'rgba(255, 190, 82, 0.3)');
        lg.addColorStop(1, 'rgba(255, 190, 82, 0)');
        ctx.fillStyle = lg;
        ctx.fillRect(0, 0, w, h);
        // Lamp stand & glowing shade
        ctx.strokeStyle = '#c89b52';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(w - 36, 92);
        ctx.lineTo(w - 36, 152);
        ctx.stroke();
        ctx.fillStyle = '#ffe082';
        ctx.beginPath();
        ctx.moveTo(w - 54, 62);
        ctx.lineTo(w - 18, 62);
        ctx.lineTo(w - 10, 92);
        ctx.lineTo(w - 62, 92);
        ctx.closePath();
        ctx.fill();
      } else {
        // Facing front / glowing monitor light from front
        const fg = ctx.createRadialGradient(w * 0.5, h * 0.9, 12, w * 0.5, h * 0.65, 150);
        fg.addColorStop(0, 'rgba(148, 220, 255, 0.34)');
        fg.addColorStop(1, 'rgba(148, 220, 255, 0)');
        ctx.fillStyle = fg;
        ctx.fillRect(0, 0, w, h);
      }

      // Crisp facing indicator pill (visible once unblurred!)
      const dirBadge: Record<typeof f, string> = {
        window: '🪟 背窗',
        lamp: '💡 对台灯',
        front: '🖥️ 正前方',
        north: '🧭 朝正北',
        south: '☀️ 朝正南',
      };
      this.drawCornerTag(ctx, w - 72, 34, dirBadge[f]);
    } else if (isTan) {
      // Producer studio monitor + LED strip
      ctx.fillStyle = '#111820';
      ctx.strokeStyle = this.tanState?.isMod === false ? '#777' : '#d49a3a';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(14, 48, 62, 42, 6);
      ctx.fill();
      ctx.stroke();
      // Tiny live screen graph
      ctx.strokeStyle = '#5ce1e6';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(20, 78);
      ctx.lineTo(32, 70);
      ctx.lineTo(44, 74);
      ctx.lineTo(58, 58);
      ctx.lineTo(70, 62);
      ctx.stroke();
      ctx.fillStyle = this.tanState?.isMod === false ? '#888' : '#e63946';
      ctx.beginPath();
      ctx.arc(24, 58, 3.5, 0, Math.PI * 2);
      ctx.fill();

      if (c.id === 'tan_blind_test' && c.tanBlindSecret) {
        const dirMap: Record<string, string> = {
          north: '朝北',
          south: '朝南',
          east: '朝东',
          west: '朝西',
          window: '靠雪窗',
          lamp: '对台灯',
          bookshelf: '对书架',
          monitor: '对屏幕',
        };
        this.drawCornerTag(ctx, w - 70, 34, dirMap[c.tanBlindSecret.facingCanon] || c.tanBlindSecret.facing);
      }
    } else if (c.id === 'bicker' && c.bickerSecret) {
      // Dormitory window behind desk (cracked open if cat!)
      ctx.fillStyle = '#152542';
      ctx.fillRect(16, 38, 68, 86);
      ctx.strokeStyle = '#6f5c7a';
      ctx.lineWidth = 3;
      ctx.strokeRect(16, 38, 68, 86);
      if (c.bickerSecret.culprit === 'cat') {
        // Cracked open mesh gap visible on reveal!
        ctx.fillStyle = '#071124';
        ctx.fillRect(54, 76, 28, 46);
        if (c.secretRevealed) {
          ctx.font = '26px sans-serif';
          ctx.fillText('🐱🍊', 24, 110);
        }
      }
    } else if (c.id === 'traveler') {
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      for (let i = 0; i < 16; i++) {
        const sx = (i * 29 + this.elapsed * 14) % w;
        const sy = (i * 37 + this.elapsed * 22) % h;
        ctx.beginPath();
        ctx.arc(sx, sy, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawCornerTag(ctx: CanvasRenderingContext2D, x: number, y: number, text: string): void {
    ctx.save();
    ctx.font = '800 12px "PingFang SC", sans-serif';
    const tw = ctx.measureText(text).width + 14;
    ctx.fillStyle = 'rgba(18, 10, 8, 0.72)';
    ctx.strokeStyle = 'rgba(245, 196, 81, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(x - (tw - 60) * 0.5, y, tw, 24, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffe599';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x - (tw - 60) * 0.5 + tw * 0.5, y + 12.5);
    ctx.restore();
  }

  private renderFullSceneCharacter(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    c: ActiveCallerState,
    isTan: boolean,
    isSpeaking: boolean,
    blink: number,
    tanMuted: boolean,
    bob: number
  ): void {
    const posture =
      c.id === 'fish' && c.fishSecret
        ? c.fishSecret.postureCanon
        : c.id === 'tan_blind_test' && c.tanBlindSecret
        ? c.tanBlindSecret.postureCanon
        : 'neutral';

    // 1. Furniture matching exact posture!
    if (posture === 'crossleg') {
      // Cozy plush sofa or gaming chair
      ctx.fillStyle = isTan ? '#2d252b' : '#8c5338';
      ctx.beginPath();
      ctx.roundRect(w * 0.14, h * 0.52, w * 0.72, h * 0.42, 22);
      ctx.fill();
      ctx.strokeStyle = isTan ? '#f5c451' : '#b87654';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      // Sofa seat cushion
      ctx.fillStyle = isTan ? '#3c3038' : '#a46444';
      ctx.beginPath();
      ctx.roundRect(w * 0.12, h * 0.74, w * 0.76, h * 0.22, 16);
      ctx.fill();
    } else if (posture === 'crossed_knee') {
      // Cozy armchair
      ctx.fillStyle = isTan ? '#28222a' : '#5e4038';
      ctx.beginPath();
      ctx.roundRect(w * 0.18, h * 0.5, w * 0.64, h * 0.44, 18);
      ctx.fill();
    } else if (posture === 'lounging') {
      // Cozy Bed headboard + fluffy cream pillow + quilt!
      ctx.fillStyle = '#5c3c2e';
      ctx.beginPath();
      ctx.roundRect(w * 0.08, h * 0.46, w * 0.84, h * 0.48, 16);
      ctx.fill();
      // Fluffy pillow
      ctx.fillStyle = '#fff5e6';
      ctx.beginPath();
      ctx.ellipse(w * 0.52, h * 0.58, 72, 28, -0.08, 0, Math.PI * 2);
      ctx.fill();
      // Warm quilt blanket over lower body
      ctx.fillStyle = '#d98a6c';
      ctx.beginPath();
      ctx.roundRect(w * 0.06, h * 0.73, w * 0.88, h * 0.28, 22);
      ctx.fill();
    } else if (posture === 'leaning') {
      // Wooden study desk in foreground (drawn after torso below!)
    }

    // 2. Character origin & tilt according to posture
    const cx = w * 0.5 + (posture === 'lounging' ? -6 : 0);
    const cy =
      posture === 'standing'
        ? h * 0.46 + bob
        : posture === 'lounging'
        ? h * 0.52 + bob
        : posture === 'leaning'
        ? h * 0.5 + bob
        : h * 0.48 + bob;

    ctx.save();
    ctx.translate(cx, cy);
    if (posture === 'lounging') {
      ctx.rotate(-0.18);
    }

    // Determine palette & garment
    let shirtColor = '#e63946';
    let hairColor = '#2b1d1a';
    const skinColor = '#ffe2ca';
    let accessory: 'headphones' | 'scarf' | 'glasses' | 'party_hat' | 'fish_bow' | 'cap' | 'koi_pin' = 'fish_bow';

    if (c.id === 'fish') {
      shirtColor = c.fishSecret?.colorHex || '#c92a2a';
      hairColor = '#3a221b';
      accessory = 'fish_bow';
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
      hairColor = '#1d1613';
      accessory = 'headphones';
    }

    // 3. Lower body / Legs (distinct silhouette for EVERY posture!)
    if (posture === 'crossleg') {
      // Clearly crossed lotus legs in cozy dark pants
      ctx.fillStyle = '#2d3548';
      ctx.beginPath();
      ctx.ellipse(-28, 92, 34, 15, 0.25, 0, Math.PI * 2);
      ctx.ellipse(28, 92, 34, 15, -0.25, 0, Math.PI * 2);
      ctx.fill();
      // Cozy socks peeking out
      ctx.fillStyle = '#ffe599';
      ctx.beginPath();
      ctx.ellipse(38, 97, 11, 7, 0.1, 0, Math.PI * 2);
      ctx.ellipse(-38, 97, 11, 7, -0.1, 0, Math.PI * 2);
      ctx.fill();
    } else if (posture === 'crossed_knee') {
      // Crossed knee with animated bouncing foot!
      const bounce = Math.sin(this.elapsed * 9.5) * 6;
      ctx.fillStyle = '#263244';
      ctx.beginPath();
      ctx.roundRect(-24, 72, 22, 54, 10);
      ctx.fill();
      ctx.save();
      ctx.translate(4, 80);
      ctx.rotate(-0.42 + bounce * 0.025);
      ctx.fillStyle = '#334257';
      ctx.beginPath();
      ctx.roundRect(-10, -8, 48, 18, 9);
      ctx.fill();
      // Bouncing slipper/foot!
      ctx.fillStyle = '#ff9f1c';
      ctx.beginPath();
      ctx.ellipse(42, 2 + bounce * 0.35, 13, 8, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (posture === 'standing') {
      // Standing tall legs + arm in pocket
      ctx.fillStyle = '#252f40';
      ctx.fillRect(-24, 72, 20, 62);
      ctx.fillRect(4, 72, 20, 62);
    }

    // 4. Shaded Torso / Outfit with 3D cylindrical gradient
    const tg = ctx.createLinearGradient(-46, 30, 46, 85);
    tg.addColorStop(0, shirtColor);
    tg.addColorStop(1, this.shadeHex(shirtColor, -28));
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.roundRect(-44, 24, 88, 60, [34, 34, 14, 14]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Outfit-specific visual details for Fish (verifiable on reveal!)
    if (c.id === 'fish' && c.fishSecret) {
      if (c.fishSecret.outfitCanon === 'sweater') {
        // Snowflake knit collar band
        ctx.strokeStyle = 'rgba(255, 240, 210, 0.85)';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(-34, 44);
        ctx.lineTo(34, 44);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (c.fishSecret.outfitCanon === 'pajamas') {
        // Button placket + star dots
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, 28);
        ctx.lineTo(0, 80);
        ctx.stroke();
        ctx.fillStyle = '#fff59d';
        [-22, 22, -16, 18].forEach((px, i) => {
          ctx.beginPath();
          ctx.arc(px, 44 + (i % 2) * 18, 3, 0, Math.PI * 2);
          ctx.fill();
        });
      } else if (c.fishSecret.outfitCanon === 'hoodie') {
        // Drawstrings for white hoodie
        ctx.strokeStyle = '#c5bfb4';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-10, 28);
        ctx.lineTo(-12, 56);
        ctx.moveTo(10, 28);
        ctx.lineTo(12, 56);
        ctx.stroke();
      } else if (c.fishSecret.outfitCanon === 'coat') {
        // Puffer jacket ribs
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-40, 44);
        ctx.lineTo(40, 44);
        ctx.moveTo(-40, 62);
        ctx.lineTo(40, 62);
        ctx.stroke();
      }
    }

    if (accessory === 'scarf') {
      ctx.fillStyle = '#e63946';
      ctx.beginPath();
      ctx.roundRect(-28, 20, 56, 18, 9);
      ctx.fill();
      ctx.fillStyle = '#f4a261';
      ctx.fillRect(8, 32, 13, 30);
    }

    if (isTan) {
      ctx.strokeStyle = this.tanState?.isMod === false ? '#8d8078' : '#f5c451';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-18, 28);
      ctx.lineTo(0, 52);
      ctx.lineTo(18, 28);
      ctx.stroke();
    }

    // 5. Head, Hair & Expressive 3D-shaded Face
    ctx.fillStyle = hairColor;
    ctx.beginPath();
    ctx.arc(0, -14, 38, 0, Math.PI * 2);
    ctx.fill();

    // Neck + Head with soft radial shading
    ctx.fillStyle = '#ebc8ad';
    ctx.fillRect(-8, 12, 16, 18);
    const hg = ctx.createRadialGradient(-10, -20, 4, 0, -10, 38);
    hg.addColorStop(0, '#fff0e2');
    hg.addColorStop(0.75, skinColor);
    hg.addColorStop(1, '#e8be9e');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.ellipse(0, -10, 32, 34, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rosy cheeks
    ctx.fillStyle = 'rgba(255, 118, 130, 0.32)';
    ctx.beginPath();
    ctx.ellipse(-18, 0, 8, 4.5, 0, 0, Math.PI * 2);
    ctx.ellipse(18, 0, 8, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Front bangs
    ctx.fillStyle = hairColor;
    ctx.beginPath();
    ctx.arc(0, -17, 33, Math.PI * 1.04, Math.PI * 1.96);
    ctx.quadraticCurveTo(10, -21, 0, -25);
    ctx.quadraticCurveTo(-15, -14, -32, -16);
    ctx.fill();

    // Accessories
    if (accessory === 'headphones') {
      const bandColor = this.tanState?.isMod === false ? '#9e9e9e' : '#f5c451';
      ctx.strokeStyle = bandColor;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, -13, 37, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
      ctx.fillStyle = '#241b16';
      ctx.strokeStyle = bandColor;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-40, -20, 12, 26, 5);
      ctx.roundRect(28, -20, 12, 26, 5);
      ctx.fill();
      ctx.stroke();
    } else if (accessory === 'party_hat') {
      ctx.fillStyle = '#e63946';
      ctx.beginPath();
      ctx.moveTo(-20, -39);
      ctx.lineTo(20, -39);
      ctx.lineTo(3, -72);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(3, -72, 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (accessory === 'fish_bow') {
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.ellipse(-20, -40, 9, 5.5, -0.3, 0, Math.PI * 2);
      ctx.ellipse(-8, -42, 9, 5.5, 0.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (accessory === 'cap') {
      ctx.fillStyle = '#264653';
      ctx.beginPath();
      ctx.arc(0, -21, 34, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2a9d8f';
      ctx.fillRect(-33, -25, 66, 7);
    } else if (accessory === 'koi_pin') {
      ctx.fillStyle = '#ffbe0b';
      ctx.beginPath();
      ctx.arc(22, -37, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e63946';
      ctx.beginPath();
      ctx.arc(22, -37, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Eyes
    const drawEye = (ex: number) => {
      if (blink > 0.5 || c.mood === 'laughing') {
        ctx.strokeStyle = '#241612';
        ctx.lineWidth = 2.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(ex, -8, 5.5, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      } else if (c.mood === 'shocked') {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex, -8, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1a1110';
        ctx.beginPath();
        ctx.arc(ex, -8, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#1f1512';
        ctx.beginPath();
        ctx.arc(ex, -8, 4.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - 1.5, -10, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    drawEye(-13);
    drawEye(13);

    if (accessory === 'glasses') {
      ctx.strokeStyle = '#263238';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(-13, -8, 9.5, 0, Math.PI * 2);
      ctx.arc(13, -8, 9.5, 0, Math.PI * 2);
      ctx.moveTo(-3.5, -8);
      ctx.lineTo(3.5, -8);
      ctx.stroke();
    }

    // Mouth / Muted X-Tape
    if (tanMuted) {
      ctx.strokeStyle = '#fff5e1';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-10, 3);
      ctx.lineTo(10, 15);
      ctx.moveTo(10, 3);
      ctx.lineTo(-10, 15);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#5c2828';
      ctx.fillStyle = '#a83842';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      if (isSpeaking) {
        const openH = 3.5 + Math.abs(Math.sin(this.elapsed * 20)) * 7.5;
        ctx.beginPath();
        ctx.ellipse(0, 9, 7.2, openH, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (c.mood === 'shocked') {
        ctx.beginPath();
        ctx.ellipse(0, 10, 6.2, 8.2, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (c.mood === 'laughing' || c.mood === 'happy') {
        ctx.beginPath();
        ctx.arc(0, 6, 8.5, 0.15, Math.PI - 0.15);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 6, 7, 0.25, Math.PI - 0.25);
        ctx.stroke();
      }
    }

    // Leaning chin-propping hands!
    if (posture === 'leaning') {
      ctx.fillStyle = skinColor;
      ctx.beginPath();
      ctx.arc(-16, 16, 8, 0, Math.PI * 2);
      ctx.arc(16, 16, 8, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6. Scenario Handheld Props (animated!)
    if (c.id === 'tan_blind_test' && c.tanBlindSecret) {
      const act = c.tanBlindSecret.activityCanon;
      ctx.save();
      ctx.translate(46, 36);
      if (act === 'spin_pen') {
        ctx.rotate(this.elapsed * 9);
      } else if (act === 'screenshot') {
        if (Math.sin(this.elapsed * 5) > 0.75) {
          ctx.fillStyle = 'rgba(255,255,255,0.6)';
          ctx.beginPath();
          ctx.arc(0, -6, 22, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.font = '32px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(c.tanBlindSecret.activityEmoji, 0, 0);
      ctx.restore();
    } else if (c.id === 'tandaoyou') {
      ctx.fillStyle = '#fff3e0';
      ctx.beginPath();
      ctx.roundRect(30, 32, 34, 24, 5);
      ctx.fill();
      ctx.fillStyle = '#e63946';
      ctx.fillRect(30, 32, 34, 7);
      ctx.fillStyle = '#ffbe0b';
      ctx.beginPath();
      ctx.arc(47, 22, 4.5 + Math.sin(this.elapsed * 16), 0, Math.PI * 2);
      ctx.fill();
    } else if (c.id === 'tan_piggy_duel') {
      ctx.font = '30px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🎁', 46, 42);
    } else if (c.id === 'skeptic') {
      // Stainless steel thermos + animated lid pop on reveal!
      ctx.fillStyle = '#cfd8dc';
      ctx.strokeStyle = '#455a64';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(34, 14, 30, 56, 7);
      ctx.fill();
      ctx.stroke();
      const lidLift = c.secretRevealed ? -22 : 0;
      ctx.fillStyle = '#37474f';
      ctx.save();
      ctx.translate(49, 11 + lidLift);
      if (c.secretRevealed) ctx.rotate(-0.45);
      ctx.fillRect(-13, -5, 26, 10);
      ctx.restore();
      if (c.secretRevealed && c.skepticSecret) {
        ctx.fillStyle = 'rgba(255, 232, 130, 0.35)';
        ctx.beginPath();
        ctx.arc(49, -6, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = '28px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(c.skepticSecret.emoji, 49, 4);
      } else {
        ctx.fillStyle = '#ffe082';
        ctx.font = '900 18px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('?', 49, 48);
      }
    } else if (c.id === 'bicker') {
      ctx.fillStyle = '#eceff1';
      ctx.beginPath();
      ctx.ellipse(46, 52, 22, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '20px sans-serif';
      ctx.textAlign = 'center';
      const icon =
        c.secretRevealed && c.bickerSecret
          ? c.bickerSecret.culprit === 'cat'
            ? '🐾🍊'
            : c.bickerSecret.culprit === 'self'
            ? '🗑️🍊'
            : '😏🍊'
          : '❓';
      ctx.fillText(icon, 46, 42);
    }

    ctx.restore();

    // Foreground wooden desk for leaning posture
    if (posture === 'leaning') {
      const dg = ctx.createLinearGradient(0, h * 0.67, 0, h);
      dg.addColorStop(0, '#8d5731');
      dg.addColorStop(1, '#4c2a14');
      ctx.fillStyle = dg;
      ctx.fillRect(0, h * 0.69, w, h * 0.31);
      ctx.strokeStyle = '#c98e54';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.69);
      ctx.lineTo(w, h * 0.69);
      ctx.stroke();
    }
  }

  private shadeHex(hex: string, amt: number): string {
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return hex;
    const num = parseInt(clean, 16);
    const r = Math.max(0, Math.min(255, ((num >> 16) & 255) + amt));
    const g = Math.max(0, Math.min(255, ((num >> 8) & 255) + amt));
    const b = Math.max(0, Math.min(255, (num & 255) + amt));
    return `rgb(${r},${g},${b})`;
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
