import type { EventSeverity } from './types';

/**
 * Procedural Web Audio synthesizer for realistic engine hum,
 * turn signal relay ticks, dual-tone car horn, tire scrub, and rule chimes.
 * Zero external audio files.
 */
export class DrivingAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  private hornOsc1: OscillatorNode | null = null;
  private hornOsc2: OscillatorNode | null = null;
  private hornGain: GainNode | null = null;
  private hornActive = false;

  private sirenOsc: OscillatorNode | null = null;
  private sirenLfo: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private sirenActive = false;

  private rainGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;

  private tireSlipGain: GainNode | null = null;
  private tireSlipFilter: BiquadFilterNode | null = null;
  private tireSlipSource: AudioBufferSourceNode | null = null;

  private muted = false;
  private initialized = false;

  public init(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.42;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Subtle touring sedan engine (warm dual-oscillator low-passed rumble)
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 180;
      engineFilter.Q.value = 1.4;

      const engineGain = ctx.createGain();
      engineGain.gain.value = 0.0;

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 54;

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 108;

      const osc2Gain = ctx.createGain();
      osc2Gain.gain.value = 0.45;

      osc1.connect(engineFilter);
      osc2.connect(osc2Gain);
      osc2Gain.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);

      osc1.start();
      osc2.start();

      this.engineOsc1 = osc1;
      this.engineOsc2 = osc2;
      this.engineFilter = engineFilter;
      this.engineGain = engineGain;

      // Dual-tone car horn (405Hz + 508Hz classic European F/A-flat chord)
      const hornFilter = ctx.createBiquadFilter();
      hornFilter.type = 'bandpass';
      hornFilter.frequency.value = 950;
      hornFilter.Q.value = 0.9;

      const hornGain = ctx.createGain();
      hornGain.gain.value = 0;

      const h1 = ctx.createOscillator();
      h1.type = 'sawtooth';
      h1.frequency.value = 405;

      const h2 = ctx.createOscillator();
      h2.type = 'sawtooth';
      h2.frequency.value = 508;

      h1.connect(hornFilter);
      h2.connect(hornFilter);
      hornFilter.connect(hornGain);
      hornGain.connect(master);

      h1.start();
      h2.start();

      this.hornOsc1 = h1;
      this.hornOsc2 = h2;
      this.hornGain = hornGain;

      // Police siren synthesizer (wailing GTA / patrol interceptor tone modulated by LFO)
      const sirenFilter = ctx.createBiquadFilter();
      sirenFilter.type = 'bandpass';
      sirenFilter.frequency.value = 1150;
      sirenFilter.Q.value = 1.6;

      const sirenGain = ctx.createGain();
      sirenGain.gain.value = 0;

      const sirenOsc = ctx.createOscillator();
      sirenOsc.type = 'sawtooth';
      sirenOsc.frequency.value = 880;

      const sirenLfo = ctx.createOscillator();
      sirenLfo.type = 'sine';
      sirenLfo.frequency.value = 1.45; // Wail sweep rate

      const sirenLfoDepth = ctx.createGain();
      sirenLfoDepth.gain.value = 310; // Sweeps 570Hz <-> 1190Hz

      sirenLfo.connect(sirenLfoDepth);
      sirenLfoDepth.connect(sirenOsc.frequency);
      sirenOsc.connect(sirenFilter);
      sirenFilter.connect(sirenGain);
      sirenGain.connect(master);

      sirenOsc.start();
      sirenLfo.start();

      this.sirenOsc = sirenOsc;
      this.sirenLfo = sirenLfo;
      this.sirenGain = sirenGain;

      // Shared procedural noise buffer for rain ambience & wet tire spray/skid
      const noiseBufLen = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, noiseBufLen, ctx.sampleRate);
      const noiseData = noiseBuf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < noiseBufLen; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        noiseData[i] = (b0 + b1 + b2 + white * 0.14) * 0.55;
      }

      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = noiseBuf;
      rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 1450;
      rainFilter.Q.value = 0.65;
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0;
      rainSrc.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(master);
      rainSrc.start();
      this.rainSource = rainSrc;
      this.rainFilter = rainFilter;
      this.rainGain = rainGain;

      const slipSrc = ctx.createBufferSource();
      slipSrc.buffer = noiseBuf;
      slipSrc.loop = true;
      const slipFilter = ctx.createBiquadFilter();
      slipFilter.type = 'bandpass';
      slipFilter.frequency.value = 920;
      slipFilter.Q.value = 2.6;
      const slipGain = ctx.createGain();
      slipGain.gain.value = 0;
      slipSrc.connect(slipFilter);
      slipFilter.connect(slipGain);
      slipGain.connect(master);
      slipSrc.start();
      this.tireSlipSource = slipSrc;
      this.tireSlipFilter = slipFilter;
      this.tireSlipGain = slipGain;

      this.initialized = true;
    } catch {
      // Audio unavailable in restricted sandbox
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public updateEngine(speedKmh: number, rpmRatio: number, throttle: number, active: boolean): void {
    if (!this.initialized || !this.ctx || !this.engineOsc1 || !this.engineOsc2 || !this.engineFilter || !this.engineGain) {
      return;
    }

    const now = this.ctx.currentTime;
    if (!active) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.12);
      return;
    }

    const baseFreq = 46 + rpmRatio * 96 + Math.min(speedKmh, 100) * 0.25;
    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.06);

    const cutoff = 140 + rpmRatio * 290 + throttle * 160;
    this.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.08);

    const vol = 0.08 + throttle * 0.07 + rpmRatio * 0.05;
    this.engineGain.gain.setTargetAtTime(vol, now, 0.08);
  }

  public setHorn(pressed: boolean): void {
    if (!this.initialized || !this.ctx || !this.hornGain) return;
    if (pressed === this.hornActive) return;
    this.hornActive = pressed;
    const now = this.ctx.currentTime;
    this.hornGain.gain.setTargetAtTime(pressed ? 0.28 : 0, now, pressed ? 0.015 : 0.04);
  }

  public playBlinkerClick(isOnPhase: boolean): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isOnPhase ? 1420 : 1080, now);
    osc.frequency.exponentialRampToValueAtTime(isOnPhase ? 320 : 240, now + 0.028);

    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  public playRuleSound(severity: EventSeverity): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    if (severity === 'compliant') {
      // Pleasant warm two-note confirmation chime
      this.playTone(587.33, now, 0.11, 0.14, 'sine');
      this.playTone(880.0, now + 0.09, 0.18, 0.13, 'sine');
    } else if (severity === 'minor') {
      this.playTone(440, now, 0.14, 0.14, 'triangle');
    } else if (severity === 'medium') {
      this.playTone(330, now, 0.12, 0.18, 'sawtooth');
      this.playTone(261.63, now + 0.13, 0.18, 0.18, 'sawtooth');
    } else {
      // Grave infraction alert
      this.playTone(293.66, now, 0.12, 0.22, 'sawtooth');
      this.playTone(220.0, now + 0.12, 0.12, 0.22, 'sawtooth');
      this.playTone(174.61, now + 0.24, 0.24, 0.24, 'sawtooth');
    }
  }

  public playCollisionSound(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.24);
    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  /**
   * Procedural distance-attenuated horn/bell for nearby AI traffic vehicles
   * (dual-tone European car horn, deep air-horn for bus/truck, crisp moto beep, or metallic bicycle bell).
   */
  public playAiHorn(
    distanceM: number,
    vehicleType: 'car' | 'heavy' | 'motorcycle' | 'bicycle',
    style: 'polite' | 'urgent' = 'urgent'
  ): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    if (distanceM > 46) return;

    const atten = Math.max(0.04, Math.min(1, 1 / (1 + distanceM * 0.055)));
    const now = this.ctx.currentTime;

    if (vehicleType === 'bicycle') {
      // Classic bright metallic double-ring bicycle bell
      const vol = 0.16 * atten;
      for (const offset of [0, 0.13]) {
        this.playTone(1760, now + offset, 0.11, vol, 'sine');
        this.playTone(2637, now + offset, 0.09, vol * 0.65, 'sine');
      }
      return;
    }

    const playChordBlast = (start: number, dur: number, f1: number, f2: number, vol: number, cutoff: number) => {
      if (!this.ctx || !this.masterGain) return;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = cutoff;
      filter.Q.value = 1.05;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(vol, start + 0.018);
      gain.gain.setValueAtTime(vol * 0.92, start + Math.max(0.03, dur - 0.035));
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      const o1 = this.ctx.createOscillator();
      o1.type = 'sawtooth';
      o1.frequency.setValueAtTime(f1, start);

      const o2 = this.ctx.createOscillator();
      o2.type = 'sawtooth';
      o2.frequency.setValueAtTime(f2, start);

      o1.connect(filter);
      o2.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      o1.start(start);
      o2.start(start);
      o1.stop(start + dur + 0.02);
      o2.stop(start + dur + 0.02);
    };

    if (vehicleType === 'heavy') {
      // Deep bus/truck dual-tone air horn
      const vol = 0.25 * atten;
      if (style === 'polite') {
        playChordBlast(now, 0.24, 212, 268, vol * 0.85, 620);
      } else {
        playChordBlast(now, 0.46, 208, 262, vol, 650);
      }
    } else if (vehicleType === 'motorcycle') {
      // Crisp high-pitched motorcycle horn
      const vol = 0.19 * atten;
      if (style === 'polite') {
        playChordBlast(now, 0.12, 620, 628, vol * 0.85, 1350);
        playChordBlast(now + 0.17, 0.12, 620, 628, vol * 0.85, 1350);
      } else {
        playChordBlast(now, 0.3, 640, 652, vol, 1400);
      }
    } else {
      // Passenger car / SUV / van dual-tone horn (slight pitch variance so cars sound distinct)
      const jitter = 0.94 + Math.random() * 0.13;
      const f1 = 415 * jitter;
      const f2 = 523 * jitter;
      const vol = 0.22 * atten;
      if (style === 'polite') {
        playChordBlast(now, 0.11, f1, f2, vol * 0.8, 980);
        playChordBlast(now + 0.16, 0.13, f1, f2, vol * 0.85, 980);
      } else {
        playChordBlast(now, 0.38, f1, f2, vol, 1020);
      }
    }
  }

  private playTone(
    freq: number,
    startTime: number,
    duration: number,
    volume: number,
    type: OscillatorType
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    filter.type = 'lowpass';
    filter.frequency.value = type === 'sawtooth' ? 1100 : 2800;

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  public setPoliceSiren(active: boolean, urgent = true): void {
    if (!this.initialized || !this.ctx || !this.sirenGain || !this.sirenLfo) return;
    const now = this.ctx.currentTime;
    this.sirenActive = active;
    if (active) {
      this.sirenLfo.frequency.setTargetAtTime(urgent ? 1.85 : 0.95, now, 0.08);
      this.sirenGain.gain.setTargetAtTime(urgent ? 0.16 : 0.11, now, 0.06);
    } else {
      this.sirenGain.gain.setTargetAtTime(0, now, 0.08);
    }
  }

  public isPoliceSirenActive(): boolean {
    return this.sirenActive;
  }

  /** Authoritative short patrol siren double-yelp ("WHOOP-WHOOP!") */
  public playPoliceChirp(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    for (const offset of [0, 0.24]) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(540, now + offset);
      osc.frequency.exponentialRampToValueAtTime(1280, now + offset + 0.16);
      filter.type = 'bandpass';
      filter.frequency.value = 1100;
      filter.Q.value = 1.4;
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(0.22, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.19);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.21);
    }
  }

  /** Mechanical latch click + muffled door thud (open or slam) */
  public playCarDoorSound(open: boolean): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (open) {
      // Metallic latch unclick + creak
      this.playTone(980, now, 0.035, 0.16, 'triangle');
      this.playTone(340, now + 0.03, 0.09, 0.12, 'sine');
    } else {
      // Heavy vehicle door slam thud
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(135, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.18);
      this.playTone(720, now + 0.01, 0.03, 0.12, 'square');
    }
  }

  /** Metallic ratchet double-click of handcuffs closing */
  public playHandcuffClick(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    for (const offset of [0, 0.045, 0.14, 0.185]) {
      this.playTone(2350 + (offset > 0.1 ? 180 : 0), now + offset, 0.026, 0.13, 'square');
    }
  }

  /** Updates continuous procedural rain ambience & wet/dry tire slip hiss */
  public updateWeatherAndTires(rainIntensity: number, tireSlip: number, wetness: number, active: boolean): void {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.rainGain && this.rainFilter) {
      const targetRainVol = active ? rainIntensity * 0.24 : 0;
      this.rainGain.gain.setTargetAtTime(targetRainVol, now, 0.2);
      this.rainFilter.frequency.setTargetAtTime(1100 + rainIntensity * 950, now, 0.25);
    }
    if (this.tireSlipGain && this.tireSlipFilter) {
      const targetSlipVol = active ? Math.min(0.24, tireSlip * 0.22) : 0;
      this.tireSlipGain.gain.setTargetAtTime(targetSlipVol, now, 0.06);
      // Wet hydroplane sounds lower/hissier; dry tire scrub sounds higher
      this.tireSlipFilter.frequency.setTargetAtTime(wetness > 0.35 ? 640 : 1280, now, 0.08);
    }
  }

  /** Deep procedural storm thunder rumble */
  public playThunder(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(62, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 1.6);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(160, now);
    filter.frequency.exponentialRampToValueAtTime(55, now + 1.6);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.75);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 1.8);
  }

  /** Mechanical gearbox lever clunk when shifting gears cleanly */
  public playGearShiftClick(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playTone(420, now, 0.032, 0.13, 'triangle');
    this.playTone(680, now + 0.032, 0.038, 0.11, 'triangle');
  }

  /** Short metallic gear grind when trying to shift manual gears without clutch */
  public playGearGrind(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playTone(185, now, 0.12, 0.18, 'sawtooth');
    this.playTone(232, now + 0.02, 0.11, 0.14, 'square');
  }

  /** Low engine sputter when stalling manual transmission */
  public playEngineStall(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playTone(88, now, 0.11, 0.22, 'sawtooth');
    this.playTone(64, now + 0.11, 0.14, 0.18, 'triangle');
    this.playTone(42, now + 0.24, 0.18, 0.14, 'triangle');
  }

  /** Realistic starter motor cranking + catch ignition sound */
  public playStarterCrank(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    for (const off of [0, 0.13, 0.26]) {
      this.playTone(135, now + off, 0.09, 0.14, 'sawtooth');
      this.playTone(270, now + off, 0.08, 0.08, 'triangle');
    }
    this.playTone(110, now + 0.39, 0.18, 0.16, 'triangle');
  }

  public dispose(): void {
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      this.hornOsc1?.stop();
      this.hornOsc2?.stop();
      this.sirenOsc?.stop();
      this.sirenLfo?.stop();
      this.rainSource?.stop();
      this.tireSlipSource?.stop();
      this.ctx?.close();
    } catch {
      // Ignore cleanup errors
    }
    this.initialized = false;
  }
}
