// Procedural Web Audio API Sound Engine
// Sports Car harmonics, Bus diesel + air brakes, Tram electric traction motor + rail clack-clack + bell, Rain, Thunder, Tornado, Door chime

export type AudioVehicleKind = 'car' | 'bus' | 'tram' | 'heli';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOscA: OscillatorNode | null = null;
  private engineOscB: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private tramOscA: OscillatorNode | null = null;
  private tramOscB: OscillatorNode | null = null;
  private tramGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private tornadoGain: GainNode | null = null;
  private screechGain: GainNode | null = null;
  private hornOsc: OscillatorNode | null = null;
  private hornGain: GainNode | null = null;
  private rotorGain: GainNode | null = null;
  private rotorFilter: BiquadFilterNode | null = null;
  private rotorLfo: OscillatorNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private railClackAccum = 0;
  private muted = false;
  private initialized = false;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.44;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Engine harmonic pair through lowpass filter (cars & diesel bus)
      const engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 420;
      this.engineFilter = engFilter;
      const engGain = ctx.createGain();
      engGain.gain.value = 0.0;

      const oscA = ctx.createOscillator();
      oscA.type = 'sawtooth';
      oscA.frequency.value = 55;

      const oscB = ctx.createOscillator();
      oscB.type = 'triangle';
      oscB.frequency.value = 110;

      oscA.connect(engFilter);
      oscB.connect(engFilter);
      engFilter.connect(engGain);
      engGain.connect(master);
      oscA.start();
      oscB.start();

      this.engineOscA = oscA;
      this.engineOscB = oscB;
      this.engineGain = engGain;

      // Tram electric traction inverter whine (smooth harmonic pair)
      const tramFilter = ctx.createBiquadFilter();
      tramFilter.type = 'bandpass';
      tramFilter.frequency.value = 620;
      tramFilter.Q.value = 1.4;
      const tramGain = ctx.createGain();
      tramGain.gain.value = 0;
      const tramOscA = ctx.createOscillator();
      tramOscA.type = 'triangle';
      tramOscA.frequency.value = 180;
      const tramOscB = ctx.createOscillator();
      tramOscB.type = 'sine';
      tramOscB.frequency.value = 360;
      tramOscA.connect(tramFilter);
      tramOscB.connect(tramFilter);
      tramFilter.connect(tramGain);
      tramGain.connect(master);
      tramOscA.start();
      tramOscB.start();
      this.tramOscA = tramOscA;
      this.tramOscB = tramOscB;
      this.tramGain = tramGain;

      // Reusable noise buffer for rain, wind/tornado, tire screech, air brakes
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuf = noiseBuf;

      // Rain ambience loop
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = noiseBuf;
      rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 1400;
      rainFilter.Q.value = 0.5;
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0;
      rainSrc.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(master);
      rainSrc.start();
      this.rainGain = rainGain;

      // Tornado howling wind loop
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 220;
      windFilter.Q.value = 1.8;
      const tornadoGain = ctx.createGain();
      tornadoGain.gain.value = 0;
      windSrc.connect(windFilter);
      windFilter.connect(tornadoGain);
      tornadoGain.connect(master);
      windSrc.start();
      this.tornadoGain = tornadoGain;

      // Tire screech loop
      const scrSrc = ctx.createBufferSource();
      scrSrc.buffer = noiseBuf;
      scrSrc.loop = true;
      const scrFilter = ctx.createBiquadFilter();
      scrFilter.type = 'bandpass';
      scrFilter.frequency.value = 1850;
      scrFilter.Q.value = 5.5;
      const scrGain = ctx.createGain();
      scrGain.gain.value = 0;
      scrSrc.connect(scrFilter);
      scrFilter.connect(scrGain);
      scrGain.connect(master);
      scrSrc.start();
      this.screechGain = scrGain;

      // Car / Bus horn
      const hornOsc = ctx.createOscillator();
      hornOsc.type = 'sawtooth';
      hornOsc.frequency.value = 392;
      const hornGain = ctx.createGain();
      hornGain.gain.value = 0;
      hornOsc.connect(hornGain);
      hornGain.connect(master);
      hornOsc.start();
      this.hornOsc = hornOsc;
      this.hornGain = hornGain;

      // Helicopter main rotor rhythmic thump (bandpass noise modulated by LFO)
      const rotorSrc = ctx.createBufferSource();
      rotorSrc.buffer = noiseBuf;
      rotorSrc.loop = true;
      const rotorFilter = ctx.createBiquadFilter();
      rotorFilter.type = 'lowpass';
      rotorFilter.frequency.value = 175;
      rotorFilter.Q.value = 1.4;
      const rotorGain = ctx.createGain();
      rotorGain.gain.value = 0;
      const rotorModGain = ctx.createGain();
      rotorModGain.gain.value = 0.45;
      const rotorLfo = ctx.createOscillator();
      rotorLfo.type = 'triangle';
      rotorLfo.frequency.value = 11;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 0.48;
      rotorLfo.connect(lfoDepth);
      lfoDepth.connect(rotorModGain.gain);
      rotorSrc.connect(rotorFilter);
      rotorFilter.connect(rotorModGain);
      rotorModGain.connect(rotorGain);
      rotorGain.connect(master);
      rotorSrc.start();
      rotorLfo.start();
      this.rotorFilter = rotorFilter;
      this.rotorGain = rotorGain;
      this.rotorLfo = rotorLfo;

      this.initialized = true;
    } catch {
      // Ignore audio errors in restricted headless environments
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.44, this.ctx.currentTime, 0.05);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public update(
    rpm: number,
    maxRpm: number,
    speedMs: number,
    throttle: number,
    driftFactor: number,
    rainIntensity: number,
    tornadoProximity: number, // 0..1
    hornOn: boolean,
    paused: boolean,
    vehicleKind: AudioVehicleKind = 'car',
    dt = 0.016
  ): void {
    if (!this.ctx || !this.initialized) return;
    const now = this.ctx.currentTime;
    const volScale = paused || this.muted ? 0 : 1;
    const absSpeed = Math.abs(speedMs);

    if (vehicleKind === 'heli') {
      // Helicopter turbine whine + rhythmic low-frequency rotor chop
      this.engineGain?.gain.setTargetAtTime(0, now, 0.08);
      const speedFrac = Math.min(1, absSpeed / 58);
      const load = Math.max(speedFrac, Math.abs(throttle) * 0.65);
      if (this.tramOscA && this.tramOscB && this.tramGain) {
        const tf = 420 + load * 260;
        this.tramOscA.frequency.setTargetAtTime(tf, now, 0.08);
        this.tramOscB.frequency.setTargetAtTime(tf * 1.48, now, 0.08);
        this.tramGain.gain.setTargetAtTime((0.025 + load * 0.04) * volScale, now, 0.1);
      }
      if (this.rotorGain && this.rotorLfo && this.rotorFilter) {
        this.rotorLfo.frequency.setTargetAtTime(10.5 + load * 5.2, now, 0.08);
        this.rotorFilter.frequency.setTargetAtTime(150 + load * 120, now, 0.08);
        this.rotorGain.gain.setTargetAtTime((0.28 + load * 0.24) * volScale, now, 0.1);
      }
    } else if (vehicleKind === 'tram') {
      this.rotorGain?.gain.setTargetAtTime(0, now, 0.1);
      // Silence combustion engine, drive smooth electric traction whine
      this.engineGain?.gain.setTargetAtTime(0, now, 0.08);
      if (this.tramOscA && this.tramOscB && this.tramGain) {
        const speedFrac = Math.min(1, absSpeed / 24);
        const f = 140 + speedFrac * 520 + throttle * 65;
        this.tramOscA.frequency.setTargetAtTime(f, now, 0.06);
        this.tramOscB.frequency.setTargetAtTime(f * 2.5, now, 0.06);
        const tVol = (0.015 + speedFrac * 0.095 + throttle * 0.04) * volScale;
        this.tramGain.gain.setTargetAtTime(absSpeed > 0.3 ? tVol : 0.008 * volScale, now, 0.08);
      }

      // Rhythmic steel rail joint clack-clack ("tu-dum ... tu-dum")
      if (!paused && !this.muted && absSpeed > 1.8) {
        this.railClackAccum += absSpeed * dt;
        if (this.railClackAccum >= 11.5) {
          this.railClackAccum = 0;
          this.playRailClack(Math.min(1, absSpeed / 18));
        }
      }
    } else if (vehicleKind === 'bus') {
      this.rotorGain?.gain.setTargetAtTime(0, now, 0.1);
      // Deep diesel bus rumble
      this.tramGain?.gain.setTargetAtTime(0, now, 0.08);
      if (this.engineOscA && this.engineOscB && this.engineGain && this.engineFilter) {
        const frac = Math.max(0, Math.min(1, rpm / Math.max(1000, maxRpm)));
        const baseFreq = 28 + frac * 68;
        this.engineFilter.frequency.setTargetAtTime(220 + frac * 180, now, 0.08);
        this.engineOscA.frequency.setTargetAtTime(baseFreq, now, 0.06);
        this.engineOscB.frequency.setTargetAtTime(baseFreq * 1.5, now, 0.06);
        this.engineGain.gain.setTargetAtTime((0.09 + throttle * 0.11 + frac * 0.06) * volScale, now, 0.06);
      }
    } else {
      this.rotorGain?.gain.setTargetAtTime(0, now, 0.1);
      // Smooth sporty car harmonics
      this.tramGain?.gain.setTargetAtTime(0, now, 0.08);
      if (this.engineOscA && this.engineOscB && this.engineGain && this.engineFilter) {
        const frac = Math.max(0, Math.min(1, rpm / Math.max(1000, maxRpm)));
        const baseFreq = 42 + frac * 168;
        this.engineFilter.frequency.setTargetAtTime(360 + frac * 540, now, 0.05);
        this.engineOscA.frequency.setTargetAtTime(baseFreq, now, 0.04);
        this.engineOscB.frequency.setTargetAtTime(baseFreq * 2.01, now, 0.04);
        this.engineGain.gain.setTargetAtTime((0.055 + throttle * 0.105 + frac * 0.075) * volScale, now, 0.05);
      }
    }

    if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(rainIntensity * 0.16 * volScale, now, 0.12);
    }

    if (this.tornadoGain) {
      this.tornadoGain.gain.setTargetAtTime(tornadoProximity * 0.42 * volScale, now, 0.12);
    }

    if (this.screechGain) {
      const screech = vehicleKind === 'tram' || vehicleKind === 'heli' ? 0 : driftFactor;
      this.screechGain.gain.setTargetAtTime(screech * 0.09 * volScale, now, 0.06);
    }

    if (this.hornGain && this.hornOsc) {
      if (vehicleKind === 'tram') {
        this.hornGain.gain.setTargetAtTime(0, now, 0.02);
      } else {
        this.hornOsc.frequency.setTargetAtTime(vehicleKind === 'bus' ? 196 : 392, now, 0.02);
        this.hornGain.gain.setTargetAtTime(hornOn ? 0.18 * volScale : 0, now, 0.02);
      }
    }
  }

  public playRailClack(intensity = 0.6): void {
    if (!this.ctx || this.muted || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const offsets = [0, 0.11];
    for (const off of offsets) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(115 + Math.random() * 18, now + off);
      osc.frequency.exponentialRampToValueAtTime(42, now + off + 0.075);
      g.gain.setValueAtTime(0.08 * intensity, now + off);
      g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.085);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + off);
      osc.stop(now + off + 0.09);
    }
  }

  public playTramBell(): void {
    if (!this.ctx || this.muted || !this.masterGain) return;
    const now = this.ctx.currentTime;
    for (const off of [0, 0.22]) {
      const osc = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc2.type = 'sine';
      osc.frequency.setValueAtTime(1046, now + off);
      osc2.frequency.setValueAtTime(2093, now + off);
      g.gain.setValueAtTime(0.14, now + off);
      g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.55);
      osc.connect(g);
      osc2.connect(g);
      g.connect(this.masterGain);
      osc.start(now + off);
      osc2.start(now + off);
      osc.stop(now + off + 0.58);
      osc2.stop(now + off + 0.58);
    }
  }

  public playAirBrake(): void {
    if (!this.ctx || this.muted || !this.masterGain || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3400, now);
    bp.Q.value = 1.1;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.44);
  }

  public playDoorChime(opening: boolean): void {
    if (!this.ctx || this.muted || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = opening ? [587.3, 880] : [784, 523.2];
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      const t = now + i * 0.14;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playImpact(strength = 0.6): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110 + strength * 60, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.28);
    g.gain.setValueAtTime(Math.min(0.65, 0.22 + strength * 0.45), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(g);
    g.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playGlassShatter(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 6; i++) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      const delay = i * 0.025;
      osc.frequency.setValueAtTime(2600 + Math.random() * 2800, now + delay);
      osc.frequency.exponentialRampToValueAtTime(900 + Math.random() * 400, now + delay + 0.09);
      g.gain.setValueAtTime(0.06, now + delay);
      g.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.11);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + delay);
      osc.stop(now + delay + 0.12);
    }
  }

  public playThunder(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(64, now);
    osc.frequency.exponentialRampToValueAtTime(26, now + 1.2);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 140;
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.6);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 1.7);
  }

  public playCashChime(): void {
    if (!this.ctx || this.muted || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = [880, 1174.6, 1567.9];
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.065;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.08, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.27);
    });
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
