/**
 * Procedural Web Audio Foley & Ambient Live Soundscape Engine
 * Zero external audio assets required; gracefully handles autoplay & mute toggle.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = (()=>{try{return localStorage.getItem('daxian_muted')==='1'}catch{return false}})();
  private rainGain: GainNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private rainPlaying = false;
  private sceneAmbMode:
    | 'none'
    | 'market'
    | 'train'
    | 'train_tunnel'
    | 'cabin_cold'
    | 'cabin_warm'
    | 'balcony_night' = 'none';
  private sceneAmbGain: GainNode | null = null;
  private sceneAmbFilter: BiquadFilterNode | null = null;
  private sceneAmbSource: AudioBufferSourceNode | null = null;
  private trainRailTimer = 0;
  private motif = 0;
  private bed?: GainNode;
  private air?: AudioBufferSourceNode;
  private cue = 'quiet';

  public visibility() {
    if (!this.ctx) return;
    if (document.hidden || this.muted) void this.ctx.suspend().catch(()=>{});
    else void this.ctx.resume().catch(()=>{});
  }

  // All voices use the existing unlocked context. Only one motif owns a clock.
  public alpine(cue:string) {
    const effects:Record<string,number[]> = {
      dash:[360,.12,110],ready:[880,.23,1320],throw:[480,.12,150],heavy:[245,.24,60],
      wall:[172,.12,76],hit:[116,.23,32],parry:[1100,.32,1960],score:[440,.42,880],
      drop:[760,.24,1580],chirp:[2160,.15,3280]
    };
    const fx=effects[cue];
    if(fx) {
      if (!this.muted && !document.hidden) this.playTone(fx[0],fx[1],'sine',.095,fx[2]);
      return;
    }
    if(cue===this.cue) return;
    this.cue=cue;
    clearInterval(this.motif);
    const ctx=this.ctx;
    if(!ctx) return;
    const now=ctx.currentTime;
    if(this.bed){this.bed.gain.cancelScheduledValues(now);this.bed.gain.setTargetAtTime(0,now,.09)}
    this.air?.stop(now+.48); this.air=undefined;
    if(cue==='quiet')return;
    const bus=this.bed=ctx.createGain();
    bus.connect(ctx.destination);
    bus.gain.value=0;
    bus.gain.setTargetAtTime(1,now,.48);
    const fast=cue==='duel', spring=cue==='meadow'||cue==='coda'||cue==='breeze', rise=cue==='rise';
    if (spring || rise || cue==='dawn') {
      const src=this.air=ctx.createBufferSource();
      const buffer=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate);
      const samples=buffer.getChannelData(0);
      for(let i=0;i<samples.length;i++) samples[i]=(Math.random()-.5)*.091;
      src.buffer=buffer; src.loop=true;
      for(const hz of (cue==='dawn'?[290]:[280,1650,2730])){
        const filter=ctx.createBiquadFilter();filter.type='bandpass';filter.Q.value=hz>500?5:1;
        filter.frequency.value=hz;src.connect(filter).connect(bus);
      }
      src.start();
    }
    if (cue==='dawn'||cue==='breeze')return;
    const chords=[[50,57,62,66,69,76],[47,54,62,66,71,74],[43,55,59,62,69,74],[45,52,57,61,64,71]];
    let beat=0;
    const note=(pitch:number,vol:number,len:number)=>{
      const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime;
      o.frequency.value=440*2**((pitch-69)/12);
      o.type=fast?'triangle':'sine';
      g.gain.value=0;g.gain.linearRampToValueAtTime(vol,t+(fast?.012:.12));g.gain.exponentialRampToValueAtTime(.00001,t+len);
      o.connect(g).connect(bus);o.start();o.stop(t+len+.02)
    };
    this.motif=window.setInterval(()=>{
      if(document.hidden||this.muted||ctx.state!=='running')return;
      if(cue==='coda'&&beat>=24)return;
      const chord=chords[Math.floor(beat/8)%4],i=beat%8;
      if(!i)note(chord[0],fast?.045:.032,fast?.55:4);
      if(!spring||beat%64<26)note(chord[[2,3,4,1,5,3,4,2][i]]+(fast||cue==='stars'?12:0),rise?.052:fast?.035:.019,fast?.34:2.6);
      if(rise && beat>=6 && i%2===0)note(chord[2]+12,.032,2.4);
      if(spring&&beat%17===8)this.alpine('chirp');
      beat++;
    },fast?224:rise?340:spring?942:650);
  }


  public unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
        if(this.muted || document.hidden) this.visibility();
      }
    }
    if (!this.muted && !document.hidden && this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    try{localStorage.setItem('daxian_muted',muted?'1':'0')}catch{}
    this.visibility();
    if (this.rainGain && this.ctx) {
      this.rainGain.gain.setTargetAtTime(muted ? 0 : 0.045, this.ctx.currentTime, 0.2);
    }
    if (this.sceneAmbGain && this.ctx) {
      const target = muted
        ? 0
        : this.sceneAmbMode === 'market'
          ? 0.028
          : this.sceneAmbMode === 'train_tunnel'
            ? 0.04
            : this.sceneAmbMode === 'cabin_cold'
              ? 0.036
              : this.sceneAmbMode === 'cabin_warm'
                ? 0.024
                : this.sceneAmbMode === 'balcony_night'
                  ? 0.018
                  : 0.032;
      this.sceneAmbGain.gain.setTargetAtTime(this.sceneAmbMode === 'none' ? 0 : target, this.ctx.currentTime, 0.18);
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

  public softenRainAmbience(): void {
    if (!this.ctx || !this.rainGain || !this.rainPlaying || this.muted) return;
    try {
      this.rainGain.gain.setTargetAtTime(0.014, this.ctx.currentTime, 0.45);
    } catch {}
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

  public playPaperSlap(): void {
    this.playTone(230, 0.065, 'triangle', 0.14, 95, 0);
    this.playTone(960, 0.035, 'sine', 0.06, 420, 0.01);
  }

  public playCupClink(): void {
    this.playTone(1760, 0.11, 'sine', 0.09, 1680, 0);
    this.playTone(2640, 0.16, 'triangle', 0.055, 2520, 0.02);
  }

  public playTrainWhistle(): void {
    // Deep warm two-tone Alpine steam horn ("呜——")
    this.playTone(277.18, 1.15, 'triangle', 0.11, 268, 0);
    this.playTone(349.23, 1.15, 'triangle', 0.095, 338, 0.04);
    this.playTone(554.37, 0.95, 'sine', 0.035, 540, 0.06);
  }

  public playWindowSlap(): void {
    // Comical dull-glass thud ("啪!") when Piggy slams into the exterior pane
    this.playTone(155, 0.11, 'sine', 0.18, 68, 0);
    this.playTone(410, 0.05, 'triangle', 0.09, 190, 0);
  }

  public playSwitchClick(): void {
    this.playTone(1240, 0.032, 'square', 0.055, 620, 0);
    this.playTone(1860, 0.025, 'triangle', 0.04, 980, 0.018);
  }

  public playTicketSlap(): void {
    this.playTone(280, 0.055, 'sine', 0.13, 120, 0);
    this.playTone(720, 0.04, 'triangle', 0.05, 340, 0.008);
  }

  public playDoorCreak(): void {
    // Warm wooden cabin door hinge + brief rush of cold snow air
    this.playTone(145, 0.34, 'triangle', 0.09, 218, 0);
    this.playTone(192, 0.22, 'sine', 0.06, 152, 0.16);
    this.playTone(92, 0.16, 'sine', 0.11, 58, 0.36);
  }

  public playFireIgnite(): void {
    // Soft warm whoosh + lively kindling crackles
    this.playTone(120, 0.38, 'triangle', 0.12, 310, 0);
    this.playTone(260, 0.44, 'sine', 0.09, 520, 0.08);
    for (let i = 0; i < 6; i++) {
      const f = 920 + Math.random() * 1100;
      this.playTone(f, 0.032, 'square', 0.028, f * 0.65, 0.16 + i * 0.075);
    }
  }

  public playFirePoke(): void {
    this.playTone(210, 0.09, 'triangle', 0.09, 130, 0);
    for (let i = 0; i < 4; i++) {
      const f = 1100 + Math.random() * 950;
      this.playTone(f, 0.028, 'square', 0.025, f * 0.6, 0.04 + i * 0.06);
    }
  }

  public playTalismanHum(): void {
    this.playTone(528, 0.36, 'sine', 0.075, 660, 0);
    this.playTone(792, 0.42, 'triangle', 0.045, 990, 0.05);
  }

  public playLevitateWhoosh(): void {
    // Playful buoyant upward shimmer when penguin or props lift off
    this.playTone(240, 0.36, 'sine', 0.11, 680, 0);
    this.playTone(480, 0.32, 'triangle', 0.07, 960, 0.06);
  }

  public playFloatSettle(): void {
    // Soft descending harmonic settle when props return safely to rest
    this.playTone(640, 0.24, 'sine', 0.085, 310, 0);
    this.playTone(320, 0.16, 'triangle', 0.075, 195, 0.12);
  }

  public playStarChime(): void {
    // Pure ethereal starlight celesta twinkle
    const notes = [1046.5, 1318.5, 1567.98, 2093.0];
    notes.forEach((f, idx) => {
      this.playTone(f, 0.48, 'sine', 0.065, undefined, idx * 0.09);
      this.playTone(f * 1.5, 0.26, 'triangle', 0.022, undefined, idx * 0.09 + 0.02);
    });
  }

  public setSceneAmbience(
    mode:
      | 'none'
      | 'market'
      | 'train'
      | 'train_tunnel'
      | 'cabin_cold'
      | 'cabin_warm'
      | 'balcony_night'
  ): void {
    if (mode === this.sceneAmbMode) return;
    this.sceneAmbMode = mode;

    if (mode === 'none') {
      if (this.trainRailTimer) {
        window.clearInterval(this.trainRailTimer);
        this.trainRailTimer = 0;
      }
      if (this.sceneAmbGain && this.ctx) {
        try {
          this.sceneAmbGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.35);
          const oldSrc = this.sceneAmbSource;
          setTimeout(() => {
            try {
              oldSrc?.stop();
            } catch {}
          }, 900);
        } catch {}
      }
      this.sceneAmbSource = null;
      this.sceneAmbGain = null;
      this.sceneAmbFilter = null;
      return;
    }

    this.unlock();
    if (!this.ctx) return;

    try {
      if (!this.sceneAmbSource) {
        const bufferSize = this.ctx.sampleRate * 2;
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        let b0 = 0;
        let b1 = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.994 * b0 + white * 0.035;
          b1 = 0.96 * b1 + white * 0.045;
          data[i] = (b0 + b1) * 0.45;
        }
        const src = this.ctx.createBufferSource();
        src.buffer = buffer;
        src.loop = true;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value =
          mode === 'market'
            ? 920
            : mode === 'train_tunnel'
              ? 280
              : mode === 'cabin_cold'
                ? 540
                : mode === 'cabin_warm'
                  ? 380
                  : mode === 'balcony_night'
                    ? 460
                    : 620;
        filter.Q.value = 0.8;

        const gain = this.ctx.createGain();
        gain.gain.value = 0.0001;

        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);
        src.start();
        this.sceneAmbSource = src;
        this.sceneAmbFilter = filter;
        this.sceneAmbGain = gain;
      }

      if (this.sceneAmbFilter) {
        const targetFreq =
          mode === 'market'
            ? 920
            : mode === 'train_tunnel'
              ? 250
              : mode === 'cabin_cold'
                ? 540
                : mode === 'cabin_warm'
                  ? 380
                  : mode === 'balcony_night'
                    ? 460
                    : 620;
        this.sceneAmbFilter.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.25);
      }
      if (this.sceneAmbGain) {
        const targetGain = this.muted
          ? 0
          : mode === 'market'
            ? 0.028
            : mode === 'train_tunnel'
              ? 0.042
              : mode === 'cabin_cold'
                ? 0.036
                : mode === 'cabin_warm'
                  ? 0.024
                  : mode === 'balcony_night'
                    ? 0.018
                    : 0.032;
        this.sceneAmbGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.25);
      }

      if (this.trainRailTimer) {
        window.clearInterval(this.trainRailTimer);
        this.trainRailTimer = 0;
      }

      if (mode === 'train' || mode === 'train_tunnel') {
        this.trainRailTimer = window.setInterval(() => {
          if (this.muted || (this.sceneAmbMode !== 'train' && this.sceneAmbMode !== 'train_tunnel')) return;
          const inTunnel = this.sceneAmbMode === 'train_tunnel';
          const f1 = inTunnel ? 86 : 118;
          const f2 = inTunnel ? 74 : 98;
          const vol = inTunnel ? 0.042 : 0.028;
          this.playTone(f1, 0.06, 'sine', vol, 55, 0);
          this.playTone(f2, 0.055, 'sine', vol * 0.85, 50, 0.14);
        }, 860);
      } else if (mode === 'cabin_warm') {
        // Gentle cozy hearth crackles at irregular organic intervals
        this.trainRailTimer = window.setInterval(() => {
          if (this.muted || this.sceneAmbMode !== 'cabin_warm') return;
          if (Math.random() < 0.62) {
            const f = 980 + Math.random() * 1400;
            this.playTone(f, 0.024, 'square', 0.016, f * 0.58, Math.random() * 0.18);
          }
        }, 680);
      }
    } catch {
      // Ignore WebAudio restrictions in headless environments
    }
  }
}
