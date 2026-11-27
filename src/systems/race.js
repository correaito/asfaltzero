import { CONFIG } from '../config.js';
import { clamp } from '../utils/math.js';

/** Controle da corrida: largada, voltas, posições e tempos. */
export class Race {
  constructor({ track, cars, player, callbacks = {} }) {
    this.track = track;
    this.cars = cars;
    this.player = player;
    this.laps = CONFIG.race.laps;
    this.callbacks = callbacks;
    this.phase = 'idle';
    this.time = 0;
    this.countdown = 0;
    this.tLeft = 0;
    this.lastStep = 0;
    this.standings = cars.slice();
    this.finishOrder = [];
    this.prevS = new Map();
    this.wrongWay = false;
    this.wrongWayTimer = 0;
    this.playerFinished = false;
  }

  get running() {
    return this.phase === 'running';
  }

  reset() {
    this.phase = 'idle';
    this.time = 0;
    this.countdown = 0;
    this.tLeft = 0;
    this.lastStep = 0;
    this.finishOrder = [];
    this.wrongWay = false;
    this.wrongWayTimer = 0;
    this.playerFinished = false;
    this.prevS.clear();
    this.standings = this.cars.slice();
    for (const car of this.cars) {
      car.lap = 0;
      car.sinceLap = 0;
      car.progress = car.s - this.track.length;
      car.lapStart = 0;
      car.lapTimes = [];
      car.bestLap = Infinity;
      car.finished = false;
      car.finishTime = 0;
      car.impact = 0;
    }
  }

  start() {
    this.reset();
    for (const car of this.cars) this.prevS.set(car, car.s);
    this.phase = 'countdown';
    this.tLeft = 3.55;
    this.lastStep = 4;
    this.countdown = 4;
    this._updatePositions();
    this.callbacks.onPrepare?.();
  }

  update(dt) {
    if (this.phase === 'countdown') {
      this.tLeft -= dt;
      const step = Math.ceil(this.tLeft);
      if (step !== this.lastStep) {
        this.lastStep = step;
        this.countdown = step;
        if (step >= 1 && step <= 3) this.callbacks.onCountdown?.(step);
      }
      if (this.tLeft <= 0) {
        this.phase = 'running';
        this.countdown = 0;
        this.time = 0;
        for (const car of this.cars) car.lapStart = 0;
        this.callbacks.onGo?.();
      }
      return;
    }

    if (this.phase !== 'running' && this.phase !== 'finished') return;
    if (this.phase === 'running') this.time += dt;

    for (const car of this.cars) {
      if (!car.finished) this._updateProgress(car);
    }
    this._updatePositions();
    this._checkWrongWay(dt);
  }

  _updateProgress(car) {
    const L = this.track.length;
    const prev = this.prevS.get(car) ?? car.s;
    let delta = car.s - prev;
    if (delta < -L / 2) {
      this._crossLine(car);
      delta = car.s + L - prev;
    } else if (delta > L / 2) {
      delta = 0;
      car.sinceLap = 0;
    }
    if (delta > 0 && delta < 120) car.sinceLap += delta;
    this.prevS.set(car, car.s);
    car.progress = (car.lap - 1) * L + car.s;
  }

  _crossLine(car) {
    if (car.finished) return;
    if (car.lap === 0) {
      car.lap = 1;
      car.lapStart = this.time;
      car.sinceLap = 0;
      this.callbacks.onLapStart?.(car);
      return;
    }
    if (car.sinceLap < this.track.length * 0.65) return;

    const lapTime = this.time - car.lapStart;
    const previousBest = car.bestLap;
    car.addLapTime(lapTime);
    car.lap += 1;
    car.lapStart = this.time;
    car.sinceLap = 0;

    if (car.lap > this.laps) {
      car.finished = true;
      car.finishTime = this.time;
      car.lap = this.laps;
      this.finishOrder.push(car);
      this.callbacks.onFinish?.(car, lapTime);
      if (car === this.player) this.playerFinished = true;
    } else {
      this.callbacks.onLap?.(car, lapTime, lapTime < previousBest);
      if (car === this.player && car.lap === this.laps) this.callbacks.onFinalLap?.(car);
    }
  }

  _updatePositions() {
    this.standings = this.cars.slice().sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    this.standings.forEach((car, i) => { car.place = i + 1; });
  }

  _checkWrongWay(dt) {
    const car = this.player;
    if (!car || this.phase !== 'running') return;
    const near = this.track.nearest(car.pos.x, car.pos.z);
    const forward = car.vx * near.tangent.x + car.vz * near.tangent.z;
    if (forward < -2.5 && Math.abs(car.speed) > 3) this.wrongWayTimer += dt;
    else this.wrongWayTimer = Math.max(0, this.wrongWayTimer - dt * 2);
    const isWrong = this.wrongWayTimer > 1.1;
    if (isWrong !== this.wrongWay) {
      this.wrongWay = isWrong;
      this.callbacks.onWrongWay?.(isWrong);
    }
  }

  /** Distância (m) para o líder, usada para mensagens. */
  gapToLeader(car) {
    const leader = this.standings[0];
    if (!leader || leader === car) return 0;
    return clamp(leader.progress - car.progress, 0, 9999);
  }
}
