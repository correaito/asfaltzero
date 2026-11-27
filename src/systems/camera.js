import * as THREE from 'three';
import { clamp, damp } from '../utils/math.js';

export class ChaseCamera {
  constructor(camera) {
    this.camera = camera;
    this.position = new THREE.Vector3(0, 5, -12);
    this.look = new THREE.Vector3();
    this.mode = 0;
    this.shake = 0;
    this.orbitAngle = 0;
    this.speedRatio = 0;
    this.initialized = false;
    this._fwd = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._desired = new THREE.Vector3();
    this._lookTarget = new THREE.Vector3();
  }

  toggleMode() {
    this.mode = (this.mode + 1) % 2;
  }

  enterChase() {
    this.position.copy(this.camera.position);
    this.initialized = true;
  }

  beginOrbit(car) {
    this.orbitAngle = Math.atan2(this.camera.position.x - car.pos.x, this.camera.position.z - car.pos.z);
  }

  snap(car) {
    this.orbitAngle = car.heading + Math.PI * 0.35;
    this.position.copy(car.pos).add(new THREE.Vector3(0, 3.4, 0));
    this.look.copy(car.pos);
    this.initialized = true;
  }

  snapChase(car) {
    const fx = Math.sin(car.heading);
    const fz = Math.cos(car.heading);
    this.position.set(car.pos.x - fx * 9, 3.6, car.pos.z - fz * 9);
    this.look.set(car.pos.x + fx * 6, 1.15, car.pos.z + fz * 6);
    this.camera.position.copy(this.position);
    this.camera.lookAt(this.look);
    this.speedRatio = 0;
    this.initialized = true;
  }

  addShake(amount) {
    this.shake = Math.min(1.5, this.shake + amount);
  }

  update(dt, car, boosting) {
    const speedRatio = clamp(Math.abs(car.speed) / car.preset.maxSpeed, 0, 1);
    this.speedRatio = damp(this.speedRatio, speedRatio, 3, dt);
    const fx = Math.sin(car.heading);
    const fz = Math.cos(car.heading);
    const rx = Math.cos(car.heading);
    const rz = -Math.sin(car.heading);
    this._fwd.set(fx, 0, fz);
    this._right.set(rx, 0, rz);

    if (this.mode === 1) {
      this._desired.set(
        car.pos.x + fx * 1.05,
        1.52,
        car.pos.z + fz * 1.05
      );
      this.position.copy(this._desired);
      this._lookTarget.set(
        car.pos.x + fx * 28,
        1.22 + this.speedRatio * 0.25,
        car.pos.z + fz * 28
      );
      this.look.copy(this._lookTarget);
    } else {
      const dist = 8.4 + this.speedRatio * 2.4;
      const height = 3.4 + this.speedRatio * 0.7;
      const lambda = 4.2 + this.speedRatio * 1.8;
      // compensa o atraso do amortecimento para a câmera não ficar para trás em alta velocidade
      const lead = 1 / lambda;
      this._desired.set(
        car.pos.x - fx * dist + rx * car.steer * 0.9 + car.vx * lead,
        height,
        car.pos.z - fz * dist + rz * car.steer * 0.9 + car.vz * lead
      );
      this.position.lerp(this._desired, 1 - Math.exp(-lambda * dt));
      if (this.position.y < 1.1) this.position.y = 1.1;

      this._lookTarget.set(
        car.pos.x + fx * (7 + this.speedRatio * 5) + rx * car.steer * 0.6 + car.vx * (1 / 7),
        1.1 + this.speedRatio * 0.4,
        car.pos.z + fz * (7 + this.speedRatio * 5) + rz * car.steer * 0.6 + car.vz * (1 / 7)
      );
      this.look.lerp(this._lookTarget, 1 - Math.exp(-7 * dt));
    }

    if (!car.onRoad && Math.abs(car.speed) > 8) this.shake = Math.max(this.shake, 0.16);
    const rumble = Math.sin(performance.now() * 0.05) * 0.004 * this.speedRatio;
    this.shake = Math.max(0, this.shake - dt * 2.4);
    const s = this.shake * this.shake;
    const shakeX = (Math.random() - 0.5) * s * 2.2;
    const shakeY = (Math.random() - 0.5) * s * 1.8;

    this.camera.position.set(
      this.position.x + shakeX,
      this.position.y + shakeY + rumble,
      this.position.z
    );
    this.camera.lookAt(this.look);

    const targetFov = 62 + this.speedRatio * 15 + (boosting ? 5 : 0);
    this.camera.fov = damp(this.camera.fov, targetFov, 2.6, dt);
    this.camera.updateProjectionMatrix();
  }

  orbit(dt, car, slow = false, lookHeight = 0.9, lookShift = 0) {
    this.orbitAngle += dt * (slow ? 0.12 : 0.32);
    const radius = 9.6;
    const height = 3.2;
    const x = car.pos.x + Math.sin(this.orbitAngle) * radius;
    const z = car.pos.z + Math.cos(this.orbitAngle) * radius;
    this.position.set(x, height, z);
    this.camera.position.copy(this.position);
    const dx = car.pos.x - x;
    const dz = car.pos.z - z;
    const inv = 1 / (Math.hypot(dx, dz) || 1);
    const target = this._lookTarget.set(
      car.pos.x - dz * inv * lookShift,
      lookHeight,
      car.pos.z + dx * inv * lookShift
    );
    this.look.lerp(target, 1 - Math.exp(-3 * dt));
    this.camera.lookAt(this.look);
    this.camera.fov = damp(this.camera.fov, 48, 2, dt);
    this.camera.updateProjectionMatrix();
  }
}
