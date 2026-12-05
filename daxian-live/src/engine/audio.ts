/**
 * Procedural Web Audio Foley & Ambient Live Soundscape Engine
 * Zero external audio assets required; gracefully handles autoplay & mute toggle.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private rainGain: GainNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private rainPlaying = false;

  public unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.rainGain && this.ctx) {
      this.rainGain.gain.setTargetAtTime(muted ? 0 : 0.045, this.ctx.currentTime, 0.2);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public startRainAmbience(): void {
    this.unlock();
    if (!this.ctx || this.rainPlaying) return;
    try {
      const bufferSize = this.ctx.sampleRate * 2;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      // Pink-ish soft rain noise
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.015) * 0.5;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1150;
      filter.Q.value = 0.7;

      const gain = this.ctx.createGain();
      gain.gain.value = this.muted ? 0 : 0.045;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start();
      this.rainSource = src;
      this.rainGain = gain;
      this.rainPlaying = true;
    } catch {
      // Ignore Web Audio errors on headless browsers
    }
  }

  public stopRainAmbience(): void {
    if (!this.ctx || !this.rainGain || !this.rainPlaying) return;
    try {
      this.rainGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.5);
      const oldSrc = this.rainSource;
      setTimeout(() => {
        try {
          oldSrc?.stop();
        } catch {}
      }, 1800);
      this.rainPlaying = false;
      this.rainSource = null;
    } catch {}
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.12,
    endFreq?: number,
    delay = 0
  ): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    try {
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.02, duration * 0.2));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {}
  }

  public playLiveStart(): void {
    this.playTone(523.25, 0.14, 'triangle', 0.13, undefined, 0);
    this.playTone(659.25, 0.14, 'triangle', 0.13, undefined, 0.09);
    this.playTone(783.99, 0.22, 'triangle', 0.15, undefined, 0.18);
    this.playTone(1046.5, 0.35, 'sine', 0.14, undefined, 0.27);
  }

  public playRabbitSpeak(syllables = 4): void {
    if (this.muted) return;
    const count = Math.min(8, Math.max(2, syllables));
    for (let i = 0; i < count; i++) {
      const base = 360 + Math.random() * 240;
      const pitchBend = base * (0.85 + Math.random() * 0.45);
      this.playTone(base, 0.065, 'triangle', 0.06, pitchBend, i * 0.075);
    }
  }

  public playBoing(): void {
    this.playTone(260, 0.22, 'sine', 0.13, 620);
    this.playTone(620, 0.18, 'sine', 0.09, 340, 0.1);
  }

  public playGlassesGlint(): void {
    this.playTone(1320, 0.08, 'sine', 0.09, 2100);
    this.playTone(1760, 0.18, 'triangle', 0.08, 2640, 0.05);
  }

  public playShakerRattle(): void {
    for (let i = 0; i < 9; i++) {
      const freq = 750 + Math.random() * 550;
      this.playTone(freq, 0.04, 'square', 0.035, freq * 0.7, i * 0.055);
    }
    // Final stick pop!
    this.playTone(540, 0.14, 'triangle', 0.13, 980, 0.52);
  }

  public playCrystalHum(): void {
    this.playTone(432, 0.45, 'sine', 0.08, 528);
    this.playTone(648, 0.5, 'sine', 0.06, 792, 0.06);
  }

  public playWoodFlip(): void {
    this.playTone(340, 0.06, 'triangle', 0.14, 180);
    this.playTone(520, 0.07, 'triangle', 0.1, 290, 0.06);
  }

  public playStampThud(): void {
    this.playTone(170, 0.14, 'sine', 0.18, 55);
    this.playTone(880, 0.28, 'triangle', 0.1, 1320, 0.07);
  }

  public playMicRing(): void {
    this.playTone(740, 0.12, 'sine', 0.1, undefined, 0);
    this.playTone(987.77, 0.16, 'sine', 0.11, undefined, 0.12);
    this.playTone(1174.66, 0.24, 'sine', 0.1, undefined, 0.24);
  }

  public playGift(type: 'rocket' | 'coin' | 'magic'): void {
    if (type === 'rocket') {
      this.playTone(120, 0.6, 'sawtooth', 0.07, 680);
      this.playTone(523, 0.16, 'triangle', 0.12, undefined, 0.35);
      this.playTone(659, 0.16, 'triangle', 0.12, undefined, 0.46);
      this.playTone(1046, 0.4, 'sine', 0.14, undefined, 0.58);
    } else if (type === 'coin') {
      for (let i = 0; i < 4; i++) {
        this.playTone(1200 + i * 180, 0.11, 'sine', 0.08, 1600 + i * 180, i * 0.07);
      }
    } else {
      const notes = [523.25, 659.25, 783.99, 987.77, 1318.5];
      notes.forEach((n, i) => this.playTone(n, 0.28, 'sine', 0.08, undefined, i * 0.07));
    }
  }

  public playLikePop(): void {
    const f = 600 + Math.random() * 260;
    this.playTone(f, 0.06, 'sine', 0.05, f * 1.45);
  }

  public playPiggyOink(win: boolean): void {
    if (win) {
      this.playTone(523, 0.12, 'triangle', 0.13, undefined, 0);
      this.playTone(659, 0.12, 'triangle', 0.13, undefined, 0.1);
      this.playTone(784, 0.14, 'triangle', 0.13, undefined, 0.2);
      this.playTone(1046, 0.35, 'triangle', 0.15, undefined, 0.31);
    } else {
      this.playTone(280, 0.1, 'sawtooth', 0.06, 210);
      this.playTone(220, 0.14, 'sawtooth', 0.06, 155, 0.09);
    }
  }

  public playChristmasChime(): void {
    // Twinkling festive celesta arpeggio
    const melody = [659.25, 659.25, 659.25, 783.99, 523.25, 587.33, 659.25, 1046.5];
    const times = [0, 0.16, 0.32, 0.52, 0.72, 0.88, 1.04, 1.25];
    melody.forEach((freq, i) => {
      this.playTone(freq, 0.38, 'sine', 0.1, undefined, times[i]);
      this.playTone(freq * 2, 0.25, 'triangle', 0.035, undefined, times[i]);
    });
  }

  public playBurp(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    // Comical rounded penguin belly burp wobble
    this.playTone(135, 0.14, 'sawtooth', 0.08, 195, 0);
    this.playTone(180, 0.16, 'triangle', 0.11, 108, 0.07);
  }

  public playPop(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    this.playTone(460, 0.07, 'sine', 0.15, 920, 0);
    this.playTone(920, 0.045, 'triangle', 0.08, 220, 0.02);
  }

  public playSneeze(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    try {
      const len = Math.floor(this.ctx.sampleRate * 0.18);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.3);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1850;
      filter.Q.value = 1.2;
      const gain = this.ctx.createGain();
      const now = this.ctx.currentTime + 0.04;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(now);
      this.playTone(480, 0.08, 'triangle', 0.07, 740, 0);
    } catch {}
  }
}
