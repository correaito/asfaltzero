import { Sequencer } from './sequencer.js';

/** Áudio procedural: motor, pneus, vento, impactos e trilha. */
export class AudioSystem {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.sfxOn = true;
    this.musicOn = true;
    this.racing = false;
    this.suspended = false;
  }

  init() {
    if (this.ready) { this.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;

    this.master = ctx.createGain();
    this.master.gain.value = 0.85;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 18;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    comp.release.value = 0.22;
    this.master.connect(comp);
    comp.connect(ctx.destination);

    this.sfx = ctx.createGain();
    this.sfx.gain.value = this.sfxOn ? 0.9 : 0;
    this.sfx.connect(this.master);

    this.music = ctx.createGain();
    this.music.gain.value = 0;
    this.music.connect(this.master);

    this.noise = this._makeNoise(2);
    this._buildEngine();
    this._buildLoops();

    this.sequencer = new Sequencer(ctx, this.music);
    this.sequencer.start();
    this.music.gain.setTargetAtTime(this.musicOn ? 0.42 : 0, ctx.currentTime + 0.2, 1.2);
    this.ready = true;
  }

  _makeNoise(seconds) {
    const ctx = this.ctx;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    return buffer;
  }

  _loopNoise() {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    src.start();
    return src;
  }

  _buildEngine() {
    const ctx = this.ctx;
    const mix = ctx.createGain();
    mix.gain.value = 0.5;

    this.oscMain = ctx.createOscillator();
    this.oscMain.type = 'sawtooth';
    this.oscMain.frequency.value = 55;
    this.oscAlt = ctx.createOscillator();
    this.oscAlt.type = 'sawtooth';
    this.oscAlt.frequency.value = 82;
    this.oscAlt.detune.value = 11;
    this.oscSub = ctx.createOscillator();
    this.oscSub.type = 'square';
    this.oscSub.frequency.value = 27;

    const gMain = ctx.createGain(); gMain.gain.value = 0.5;
    const gAlt = ctx.createGain(); gAlt.gain.value = 0.26;
    const gSub = ctx.createGain(); gSub.gain.value = 0.3;
    this.oscMain.connect(gMain).connect(mix);
    this.oscAlt.connect(gAlt).connect(mix);
    this.oscSub.connect(gSub).connect(mix);

    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) {
      const x = (i / 1023) * 2 - 1;
      curve[i] = Math.tanh(x * 2.2);
    }
    shaper.curve = curve;

    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 700;
    this.engineFilter.Q.value = 3.4;

    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;

    mix.connect(shaper);
    shaper.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.sfx);

    this.engineLfo = ctx.createOscillator();
    this.engineLfo.type = 'sine';
    this.engineLfo.frequency.value = 45;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 0.032;
    this.engineLfo.connect(lfoDepth);
    lfoDepth.connect(this.engineGain.gain);

    for (const osc of [this.oscMain, this.oscAlt, this.oscSub, this.engineLfo]) osc.start();

    // admissão
    this.intakeFilter = ctx.createBiquadFilter();
    this.intakeFilter.type = 'bandpass';
    this.intakeFilter.frequency.value = 900;
    this.intakeFilter.Q.value = 0.9;
    this.intakeGain = ctx.createGain();
    this.intakeGain.gain.value = 0;
    this._loopNoise().connect(this.intakeFilter);
    this.intakeFilter.connect(this.intakeGain);
    this.intakeGain.connect(this.sfx);
  }

  _buildLoops() {
    const ctx = this.ctx;
    // derrapagem
    this.skidFilter = ctx.createBiquadFilter();
    this.skidFilter.type = 'bandpass';
    this.skidFilter.frequency.value = 1400;
    this.skidFilter.Q.value = 2.6;
    this.skidGain = ctx.createGain();
    this.skidGain.gain.value = 0;
    this._loopNoise().connect(this.skidFilter);
    this.skidFilter.connect(this.skidGain);
    this.skidGain.connect(this.sfx);

    // vento
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'lowpass';
    this.windFilter.frequency.value = 900;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    this._loopNoise().connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.sfx);

    // cascalho / grama
    this.rumbleFilter = ctx.createBiquadFilter();
    this.rumbleFilter.type = 'lowpass';
    this.rumbleFilter.frequency.value = 300;
    this.rumbleGain = ctx.createGain();
    this.rumbleGain.gain.value = 0;
    this._loopNoise().connect(this.rumbleFilter);
    this.rumbleFilter.connect(this.rumbleGain);
    this.rumbleGain.connect(this.sfx);

    // nitro
    this.boostFilter = ctx.createBiquadFilter();
    this.boostFilter.type = 'highpass';
    this.boostFilter.frequency.value = 2200;
    this.boostGain = ctx.createGain();
    this.boostGain.gain.value = 0;
    this._loopNoise().connect(this.boostFilter);
    this.boostFilter.connect(this.boostGain);
    this.boostGain.connect(this.sfx);
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  setRacing(active) {
    this.racing = active;
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    this.music.gain.setTargetAtTime(this.musicOn ? (active ? 0.3 : 0.42) : 0, now, 0.3);
    if (!active) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.1);
      this.skidGain.gain.setTargetAtTime(0, now, 0.1);
      this.windGain.gain.setTargetAtTime(0, now, 0.2);
      this.rumbleGain.gain.setTargetAtTime(0, now, 0.1);
      this.boostGain.gain.setTargetAtTime(0, now, 0.1);
      this.intakeGain.gain.setTargetAtTime(0, now, 0.1);
    }
  }

  setPaused(paused) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this.music.gain.setTargetAtTime(this.musicOn ? (paused ? 0.16 : 0.42) : 0, t, 0.15);
    this.sfx.gain.setTargetAtTime(this.sfxOn ? 0.9 : 0, t, 0.1);
    if (paused) this.setRacing(false);
  }

  setSfxEnabled(on) {
    this.sfxOn = on;
    if (!this.ready) return;
    this.sfx.gain.setTargetAtTime(on ? 0.9 : 0, this.ctx.currentTime, 0.08);
  }

  setMusicEnabled(on) {
    this.musicOn = on;
    if (!this.ready) return;
    this.music.gain.setTargetAtTime(on ? 0.42 : 0, this.ctx.currentTime, 0.15);
  }

  update(dt, car, input) {
    if (!this.ready || !this.racing || !car) return;
    const now = this.ctx.currentTime;
    const rpm = car.rpm;
    const freq = 46 + rpm * 168;
    this.oscMain.frequency.setTargetAtTime(freq, now, 0.025);
    this.oscAlt.frequency.setTargetAtTime(freq * 1.012, now, 0.025);
    this.oscSub.frequency.setTargetAtTime(freq * 0.5, now, 0.04);
    this.engineLfo.frequency.setTargetAtTime(22 + rpm * 76, now, 0.05);

    const throttle = input ? input.throttle : 0;
    const filterFreq = 380 + rpm * 2900 + throttle * 520;
    this.engineFilter.frequency.setTargetAtTime(filterFreq, now, 0.035);
    this.engineGain.gain.setTargetAtTime(0.1 + throttle * 0.13 + rpm * 0.03, now, 0.06);
    this.intakeGain.gain.setTargetAtTime(0.012 + throttle * rpm * 0.055, now, 0.07);

    const slip = Math.min(1, Math.abs(car.slip) / 9);
    const skid = car.onRoad ? Math.min(0.3, slip * 0.22 + (input?.handbrake && Math.abs(car.speed) > 8 ? 0.12 : 0)) : 0;
    this.skidGain.gain.setTargetAtTime(skid, now, 0.06);
    this.skidFilter.frequency.setTargetAtTime(1000 + slip * 900 + Math.abs(car.speed) * 6, now, 0.08);

    const speed = Math.abs(car.speed);
    this.windGain.gain.setTargetAtTime(Math.min(0.09, (speed / 80) ** 2 * 0.09), now, 0.12);
    this.rumbleGain.gain.setTargetAtTime(car.onRoad ? 0 : Math.min(0.22, speed / 90), now, 0.08);
    this.boostGain.gain.setTargetAtTime(car.boosting ? 0.08 : 0, now, 0.08);
  }

  crash(intensity = 1) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const k = Math.min(1.2, intensity);

    const noise = ctx.createBufferSource();
    noise.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3200, t);
    filter.frequency.exponentialRampToValueAtTime(220, t + 0.45);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.5 * k, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    noise.connect(filter); filter.connect(g); g.connect(this.sfx);
    noise.start(t); noise.stop(t + 0.55);

    const thump = ctx.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(130, t);
    thump.frequency.exponentialRampToValueAtTime(34, t + 0.3);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.5 * k, t);
    tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
    thump.connect(tg); tg.connect(this.sfx);
    thump.start(t); thump.stop(t + 0.4);

    const metal = ctx.createOscillator();
    metal.type = 'triangle';
    metal.frequency.setValueAtTime(700 + Math.random() * 900, t);
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(0.09 * k, t);
    mg.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    metal.connect(mg); mg.connect(this.sfx);
    metal.start(t); metal.stop(t + 0.2);
  }

  bump(intensity = 0.5) {
    if (!this.ready) return;
    this.crash(Math.min(0.5, intensity) * 0.8);
  }

  beep(freq = 660, dur = 0.12, type = 'square', vol = 0.16) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(this.sfx);
    osc.start(t); osc.stop(t + dur + 0.03);
  }

  countdown(step) {
    if (step > 0) this.beep(470, 0.18, 'square', 0.2);
    else this.beep(940, 0.7, 'square', 0.24);
  }

  lapChime() {
    this.beep(880, 0.12, 'sine', 0.15);
    setTimeout(() => this.beep(1320, 0.25, 'sine', 0.13), 90);
  }

  bestLapChime() {
    [784, 988, 1319].forEach((f, i) => setTimeout(() => this.beep(f, 0.22, 'triangle', 0.13), i * 90));
  }

  startEngine() {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(24, t);
    osc.frequency.exponentialRampToValueAtTime(120, t + 0.55);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 900;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.1, t + 0.1);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    osc.connect(f); f.connect(g); g.connect(this.sfx);
    osc.start(t); osc.stop(t + 1.0);
    this.beep(180, 0.1, 'square', 0.08);
  }

  click() {
    this.beep(520, 0.05, 'sine', 0.07);
  }
}
