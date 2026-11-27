import * as THREE from 'three';
import { clamp, damp, angleDiff } from '../utils/math.js';

/** Piloto automático: segue a linha de corrida e dosa a velocidade pelas curvas. */
export class AIDriver {
  constructor(vehicle, track, { skill = 1, seed = 1 } = {}) {
    this.vehicle = vehicle;
    this.track = track;
    this.skill = skill;
    this.seed = seed;
    this.lineBias = 0.6 + ((seed * 37) % 100) / 100 * 0.75;
    this.steer = 0;
    this.throttle = 0;
    this.brake = 0;
    this.boost = false;
    this.stuck = 0;
    this.time = seed * 17.3;
    this._target = new THREE.Vector3();
    this._out = { throttle: 0, brake: 0, steer: 0, handbrake: false, boost: false };
  }

  computeInput(dt, cars, player) {
    const v = this.vehicle;
    if (v.finished) {
      return { throttle: 0, brake: 0.5, steer: 0, handbrake: true, boost: false };
    }
    this.time += dt;
    const near = this.track.nearest(v.pos.x, v.pos.z);
    const speed = Math.abs(v.speed);
    const look = 9 + speed * 0.62;

    // curvatura à frente para definir a velocidade de passagem
    let sharpest = 0;
    for (let d = 10; d <= 100; d += 18) {
      const c = Math.abs(this.track.curvatureAtS(v.s + d, 16));
      sharpest = Math.max(sharpest, c);
    }
    const rubber = clamp(((player.progress || 0) - v.progress) * 0.00009, -0.035, 0.045);
    const pace = v.preset.yawLimit * 1.12;
    let targetSpeed = Math.sqrt(pace / Math.max(sharpest, 0.00035));
    targetSpeed = Math.min(targetSpeed, v.preset.maxSpeed * (this.skill + rubber));

    // linha de corrida: abre para a parte interna da curva
    const curvAhead = this.track.curvatureAtS(v.s + look * 0.75, 26);
    let offset = clamp(curvAhead * 320, -1, 1) * this.track.halfWidth * 0.5 * this.lineBias;

    // desvio de outros carros
    const fx = Math.sin(v.heading);
    const fz = Math.cos(v.heading);
    let avoidBrake = 0;
    for (const other of cars) {
      if (other === v) continue;
      const dx = other.pos.x - v.pos.x;
      const dz = other.pos.z - v.pos.z;
      const ahead = dx * fx + dz * fz;
      const side = dx * Math.cos(v.heading) - dz * Math.sin(v.heading);
      if (ahead > 1.5 && ahead < 16 && Math.abs(side) < 3.2) {
        offset += clamp((side >= 0 ? -2.8 : 2.8) * (1 - ahead / 18), -3, 3);
        if (ahead < 7) avoidBrake = Math.max(avoidBrake, 0.3);
      }
    }

    // correção se estiver saindo da pista
    if (Math.abs(v.lateral) > this.track.halfWidth * 0.88) {
      offset -= clamp((v.lateral - Math.sign(v.lateral) * this.track.halfWidth * 0.6) * 0.8, -6, 6);
    }

    this.track.pointAtS(v.s + look, this._target);
    const t = this.track.tangentAtS(v.s + look);
    this._target.x += t.z * offset;
    this._target.z += -t.x * offset;

    const desired = Math.atan2(this._target.x - v.pos.x, this._target.z - v.pos.z);
    const diff = angleDiff(v.heading, desired);
    const wobble = Math.sin(this.time * 1.7) * 0.012 * (1 - this.skill);
    const targetSteer = clamp(-diff * 2.2 + wobble, -1, 1);
    this.steer = damp(this.steer, targetSteer, 11, dt);

    const toTarget = targetSpeed;
    if (speed < toTarget - 1.5) this.throttle = 1;
    else if (speed > toTarget + 2.5) this.throttle = 0;
    else this.throttle = 0.45;

    const overshoot = speed - toTarget;
    this.brake = Math.max(clamp(overshoot / 9, 0, 1) * 0.9, avoidBrake);
    if (this.brake > 0.15) this.throttle = 0;

    this.boost = sharpest < 0.004 && v.nitro > 0.5 && speed > v.preset.maxSpeed * 0.65;

    // destravamento automático (se bater e parar)
    if (speed < 2 && this.time > 3) this.stuck += dt;
    else this.stuck = 0;
    if (this.stuck > 1.2) {
      this.throttle = 0.7;
      this.brake = 0;
      this.stuck = 0;
    }

    this._out.throttle = this.throttle;
    this._out.brake = this.brake;
    this._out.steer = this.steer;
    this._out.handbrake = false;
    this._out.boost = this.boost;
    return this._out;
  }
}
