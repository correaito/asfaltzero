import { buildSong } from './musicData.js';

const noteFreq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

/** Sintetizador da trilha (sequenciador estilo MIDI em tempo real). */
export class Sequencer {
  constructor(ctx, destination) {
    this.ctx = ctx;
    this.destination = destination;
    this.song = buildSong();
    this.stepDur = 60 / this.song.bpm / 4;
    this.step = 0;
    this.nextTime = 0;
    this.timer = null;
    this.enabled = true;
    this._buildBuses();
    this._index();
  }

  _buildBuses() {
    const ctx = this.ctx;
    this.out = ctx.createGain();
    this.out.gain.value = 0.62;
    this.out.connect(this.destination);

    this.dry = ctx.createGain();
    this.dry.connect(this.out);

    // delay estilo dotted-eighth
    this.delay = ctx.createDelay(1.0);
    this.delay.delayTime.value = this.stepDur * 3;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.3;
    const damp = ctx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = 2400;
    this.delaySend = ctx.createGain();
    this.delaySend.gain.value = 0.3;
    this.delaySend.connect(this.delay);
    this.delay.connect(damp);
    damp.connect(feedback);
    feedback.connect(this.delay);
    this.delay.connect(this.dry);

    // reverb sintética
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this._impulse(1.9, 2.6);
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.22;
    this.reverbSend.connect(this.reverb);
    const reverbOut = ctx.createGain();
    reverbOut.gain.value = 0.5;
    this.reverb.connect(reverbOut);
    reverbOut.connect(this.out);

    // saturação suave para o baixo
    this.drive = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) {
      const x = (i / 1023) * 2 - 1;
      curve[i] = Math.tanh(x * 1.6);
    }
    this.drive.curve = curve;
    this.drive.connect(this.dry);
  }

  _impulse(seconds, decay) {
    const rate = this.ctx.sampleRate;
    const length = Math.floor(rate * seconds);
    const buffer = this.ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
      }
    }
    return buffer;
  }

  _index() {
    const total = this.song.totalSteps;
    this.steps = {
      lead: Array.from({ length: total }, () => []),
      bass: Array.from({ length: total }, () => []),
      arp: Array.from({ length: total }, () => []),
      pad: Array.from({ length: total }, () => []),
      drums: Array.from({ length: total }, () => [])
    };
    for (const key of ['lead', 'bass', 'arp', 'pad']) {
      for (const note of this.song[key]) {
        const step = Math.round(note.t) % total;
        this.steps[key][step].push(note);
      }
    }
    for (const hit of this.song.drums) {
      this.steps.drums[Math.round(hit.t) % total].push(hit);
    }
  }

  start() {
    if (this.timer) return;
    this.nextTime = this.ctx.currentTime + 0.15;
    this.step = 0;
    this.timer = setInterval(() => this._tick(), 25);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  setEnabled(on) {
    this.enabled = on;
    const now = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setTargetAtTime(on ? 0.62 : 0, now, 0.1);
  }

  _tick() {
    if (!this.enabled) return;
    const now = this.ctx.currentTime;
    const horizon = now + 0.22;
    if (this.nextTime < now - 0.2) this.nextTime = now + 0.05;
    let guard = 0;
    while (this.nextTime < horizon && guard++ < 32) {
      this._scheduleStep(this.step, this.nextTime);
      this.nextTime += this.stepDur;
      this.step = (this.step + 1) % this.song.totalSteps;
    }
  }

  _scheduleStep(step, time) {
    for (const note of this.steps.lead[step]) this._lead(note.n, note.d * this.stepDur, note.v, time);
    for (const note of this.steps.bass[step]) this._bass(note.n, note.d * this.stepDur, note.v, time);
    for (const note of this.steps.arp[step]) this._arp(note.n, note.d * this.stepDur, note.v, time);
    for (const note of this.steps.pad[step]) this._pad(note.n, note.d * this.stepDur, note.v, time);
    for (const hit of this.steps.drums[step]) this._drum(hit.type, hit.v, time);
  }

  _envelope(gain, time, peak, attack, hold, release) {
    const g = gain.gain;
    g.setValueAtTime(0.0001, time);
    g.exponentialRampToValueAtTime(Math.max(0.0002, peak), time + attack);
    g.setValueAtTime(Math.max(0.0002, peak), time + attack + hold);
    g.exponentialRampToValueAtTime(0.0001, time + attack + hold + release);
  }

  _lead(note, dur, vel, time) {
    const ctx = this.ctx;
    const peak = 0.14 * vel;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3200, time);
    filter.frequency.exponentialRampToValueAtTime(1500, time + dur + 0.1);
    filter.Q.value = 2.5;
    const g = ctx.createGain();
    this._envelope(g, time, peak, 0.008, dur * 0.6, 0.09);

    const oscA = ctx.createOscillator();
    oscA.type = 'square';
    oscA.frequency.value = noteFreq(note);
    const oscB = ctx.createOscillator();
    oscB.type = 'sawtooth';
    oscB.frequency.value = noteFreq(note);
    oscB.detune.value = 8;

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(g);
    g.connect(this.dry);
    g.connect(this.delaySend);
    g.connect(this.reverbSend);
    const end = time + dur + 0.3;
    oscA.start(time); oscB.start(time);
    oscA.stop(end); oscB.stop(end);
  }

  _bass(note, dur, vel, time) {
    const ctx = this.ctx;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, time);
    filter.frequency.exponentialRampToValueAtTime(260, time + dur);
    filter.Q.value = 5;
    const g = ctx.createGain();
    this._envelope(g, time, 0.2 * vel, 0.006, dur * 0.5, 0.05);

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = noteFreq(note);
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = noteFreq(note - 12);

    osc.connect(filter);
    sub.connect(g);
    filter.connect(g);
    g.connect(this.drive);
    const end = time + dur + 0.16;
    osc.start(time); sub.start(time);
    osc.stop(end); sub.stop(end);
  }

  _arp(note, dur, vel, time) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    this._envelope(g, time, 0.055 * vel, 0.004, dur * 0.35, 0.06);
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = noteFreq(note);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 2600;
    osc.connect(filter);
    filter.connect(g);
    if (pan) {
      pan.pan.value = ((note % 3) - 1) * 0.35;
      g.connect(pan);
      pan.connect(this.dry);
      pan.connect(this.reverbSend);
      pan.connect(this.delaySend);
    } else {
      g.connect(this.dry);
      g.connect(this.reverbSend);
    }
    const end = time + dur + 0.15;
    osc.start(time);
    osc.stop(end);
  }

  _pad(note, dur, vel, time) {
    const ctx = this.ctx;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1300;
    const g = ctx.createGain();
    const peak = 0.028 * vel;
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(peak, time + 0.45);
    g.gain.setValueAtTime(peak, time + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.4);
    const oscs = [-6, 0, 6].map((detune) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = noteFreq(note);
      osc.detune.value = detune;
      osc.connect(filter);
      osc.start(time);
      osc.stop(time + dur + 0.5);
      return osc;
    });
    filter.connect(g);
    g.connect(this.dry);
    g.connect(this.reverbSend);
    return oscs;
  }

  _drum(type, vel, time) {
    const ctx = this.ctx;
    const noise = () => {
      const src = ctx.createBufferSource();
      src.buffer = this._noiseBuffer();
      src.loop = true;
      return src;
    };
    if (type === 'kick') {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(150, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.14);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.55 * vel, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.32);
      osc.connect(g);
      g.connect(this.dry);
      osc.start(time);
      osc.stop(time + 0.36);
    } else if (type === 'snare') {
      const src = noise();
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 1900;
      hp.Q.value = 0.7;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.32 * vel, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.17);
      src.connect(hp); hp.connect(g); g.connect(this.dry); g.connect(this.reverbSend);
      src.start(time); src.stop(time + 0.2);
    } else if (type === 'hat') {
      const src = noise();
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 7200;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.13 * vel, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.055);
      src.connect(hp); hp.connect(g); g.connect(this.dry);
      src.start(time); src.stop(time + 0.08);
    } else if (type === 'crash') {
      const src = noise();
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 4200;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.18 * vel, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.9);
      src.connect(hp); hp.connect(g); g.connect(this.reverbSend); g.connect(this.dry);
      src.start(time); src.stop(time + 1.0);
    }
  }

  _noiseBuffer() {
    if (!this._noiseSrc) {
      const ctx = this.ctx;
      const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1.5), ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this._noiseSrc = buffer;
    }
    return this._noiseSrc;
  }
}
