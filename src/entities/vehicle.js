import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { clamp, damp, lerp } from '../utils/math.js';

const GEARS = 6;
const WALL_LIMIT = CONFIG.track.wallOffset - 1.15;

export class Vehicle {
  constructor({ model, name, preset, isPlayer = false }) {
    this.model = model;
    this.name = name;
    this.isPlayer = isPlayer;
    this.color = preset.color;
    this.number = preset.number;
    this.preset = preset;

    this.pos = new THREE.Vector3();
    this.vx = 0;
    this.vz = 0;
    this.heading = 0;
    this.steer = 0;
    this.speed = 0;
    this.slip = 0;
    this.lateral = 0;
    this.s = 0;
    this.onRoad = true;
    this.grip = 1;
    this.nitro = 1;
    this.boosting = false;
    this.yawRate = 0;
    this.longAccel = 0;
    this.impact = 0;
    this.braking = false;
    this.wheelAngle = 0;
    this.roll = 0;
    this.pitch = 0;
    this.gear = 0;
    this.rpm = 0.18;

    this.lap = 0;
    this.sinceLap = 0;
    this.progress = 0;
    this.lapStart = 0;
    this.lapTimes = [];
    this.bestLap = Infinity;
    this.finished = false;
    this.finishTime = 0;
    this.place = 1;
    this.gridSlot = 0;
  }

  get speedKmh() {
    return Math.abs(this.speed) * 3.6;
  }

  placeAt(slot, track) {
    this.pos.copy(slot.pos);
    this.heading = slot.heading;
    this.vx = 0;
    this.vz = 0;
    this.speed = 0;
    this.slip = 0;
    this.steer = 0;
    this.nitro = 1;
    this.lap = 0;
    this.sinceLap = track.length;
    this.progress = -1;
    this.lapTimes = [];
    this.bestLap = Infinity;
    this.finished = false;
    this.finishTime = 0;
    this.gear = 0;
    this.rpm = 0.18;
    this.roll = 0;
    this.pitch = 0;
    this.boosting = false;
    this.updateTransform();
    const near = track.nearest(this.pos.x, this.pos.z);
    this.s = near.s;
    this.lateral = near.lateral;
    this.onRoad = true;
    for (const w of this.model.wheels) w.spin.rotation.x = 0;
  }

  /** Física: chamada em passos fixos. */
  step(dt, input, track) {
    const P = this.preset;
    const near = track.nearest(this.pos.x, this.pos.z);
    this.s = near.s;
    this.lateral = near.lateral;
    this.onRoad = Math.abs(near.lateral) < track.halfWidth + 0.3;
    const gripBase = this.onRoad ? P.grip : P.grip * 0.48;

    this.boosting = !!input.boost && this.nitro > 0.01;
    if (this.boosting) {
      this.nitro = Math.max(0, this.nitro - dt * 0.26);
    } else {
      this.nitro = Math.min(1, this.nitro + dt * 0.052);
    }

    const maxSpeed = P.maxSpeed * (this.onRoad ? 1 : 0.52) * (this.boosting ? 1.16 : 1);
    const speedAbs = Math.abs(this.speed);
    this.braking = input.brake > 0.05 || input.handbrake;

    // ângulo de guinada (modelo arcade: limite de aceleração lateral)
    const yawLimit = Math.min(2.25, P.yawLimit / Math.max(7, speedAbs));
    const steerFactor = clamp(Math.abs(this.speed) / 5, 0, 1);
    this.yawRate = -input.steer * yawLimit * steerFactor * (this.onRoad ? 1 : 0.72) * Math.sign(this.speed || 1);
    this.heading += this.yawRate * dt;

    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);
    const rx = Math.cos(this.heading);
    const rz = -Math.sin(this.heading);

    let long = this.vx * fx + this.vz * fz;
    let lat = this.vx * rx + this.vz * rz;

    if (input.throttle > 0.02) {
      long += P.power * input.throttle * (1 - clamp(Math.max(0, long) / maxSpeed, 0, 1)) * dt;
    }
    if (this.boosting) long += 13.5 * dt;
    if (input.brake > 0.02) {
      if (long > 0.6) long -= 31 * input.brake * dt;
      else long = Math.max(-13, long - 9 * input.brake * dt);
    }
    if (this.onRoad) {
      long -= long * 0.055 * dt;
    } else {
      long -= (long * 0.75 + Math.sign(long) * 1.9) * dt;
    }
    long = clamp(long, -13.5, maxSpeed);

    const grip = gripBase * (input.handbrake ? 0.22 : 1);
    lat *= Math.exp(-grip * dt);
    this.slip = lat;

    this.vx = fx * long + rx * lat;
    this.vz = fz * long + rz * lat;

    const prevSpeed = this.speed;
    this.speed = long;
    this.longAccel = damp(this.longAccel, (long - prevSpeed) / Math.max(dt, 0.0001), 6, dt);

    this.pos.x += this.vx * dt;
    this.pos.z += this.vz * dt;

    // parede / barreira
    const after = track.nearest(this.pos.x, this.pos.z);
    if (Math.abs(after.lateral) > WALL_LIMIT) {
      const sign = Math.sign(after.lateral);
      const excess = Math.abs(after.lateral) - WALL_LIMIT;
      this.pos.x -= after.normal.x * sign * excess;
      this.pos.z -= after.normal.z * sign * excess;

      const vn = this.vx * after.normal.x + this.vz * after.normal.z;
      if (vn * sign > 0) {
        const bounce = vn * (1 + CONFIG.physics.wallRestitution);
        this.vx -= after.normal.x * bounce;
        this.vz -= after.normal.z * bounce;
        this.vx *= 0.82;
        this.vz *= 0.82;
        this.impact = Math.max(this.impact, Math.abs(vn));
      }
      this.s = track.nearest(this.pos.x, this.pos.z).s;
    }

    this._updateGear();
  }

  _updateGear() {
    const ratio = clamp(Math.abs(this.speed) / this.preset.maxSpeed, 0, 1);
    if (Math.abs(this.speed) < 0.6) {
      this.gear = 0;
      this.rpm = 0.18;
      return;
    }
    const g = clamp(Math.floor(ratio * GEARS) + 1, 1, GEARS);
    this.gear = g;
    const lo = (g - 1) / GEARS;
    const hi = g / GEARS;
    this.rpm = 0.2 + 0.8 * clamp((ratio - lo) / (hi - lo), 0, 1);
  }

  updateTransform() {
    this.model.group.position.set(this.pos.x, 0, this.pos.z);
    this.model.group.rotation.y = this.heading;
  }

  /** Visual: suspensão, rodas e luzes. */
  syncVisual(dt, input) {
    const steerTarget = input ? input.steer : 0;
    this.steer = damp(this.steer, steerTarget, 16, dt);
    this.wheelAngle -= (this.speed / this.model.wheelRadius) * dt;

    const lateralG = clamp(this.yawRate * this.speed, -44, 44);
    const rollTarget = clamp(lateralG * 0.0042, -0.13, 0.13);
    const pitchTarget = clamp(-this.longAccel * 0.0032, -0.07, 0.09);
    this.roll = damp(this.roll, rollTarget, 7, dt);
    this.pitch = damp(this.pitch, pitchTarget, 7, dt);

    const rumble = this.onRoad ? Math.sin(performance.now() * 0.045) * 0.004 * clamp(this.speed / 40, 0, 1) : 0.012;
    this.model.chassis.rotation.z = this.roll;
    this.model.chassis.rotation.x = this.pitch;
    this.model.chassis.position.y = rumble;

    for (const wheel of this.model.wheels) {
      wheel.spin.rotation.x = this.wheelAngle;
      if (wheel.front) wheel.pivot.rotation.y = -this.steer * 0.42;
    }
    this.model.setBrake(this.braking);
    this.model.setBoost(this.boosting ? 0.6 + this.nitro * 0.4 : 0);
    this.updateTransform();
  }

  addLapTime(t) {
    this.lapTimes.push(t);
    if (t < this.bestLap) this.bestLap = t;
  }
}
