import * as THREE from 'three';
import { clamp } from '../utils/math.js';

/* ------------------------------------------------------------------ */
/* Partículas genéricas (poeira, fumaça, faíscas)                      */
/* ------------------------------------------------------------------ */
class ParticlePool {
  constructor(scene, { max = 320, blending = THREE.NormalBlending, gravity = 1.5, drag = 1.6, growth = 1.1 } = {}) {
    this.max = max;
    this.gravity = gravity;
    this.drag = drag;
    this.growth = growth;
    this.cursor = 0;
    this.particles = Array.from({ length: max }, () => ({
      x: 0, y: -100, z: 0, vx: 0, vy: 0, vz: 0,
      life: 0, ttl: 1, size: 1, alpha: 0, r: 1, g: 1, b: 1
    }));

    this.positions = new Float32Array(max * 3);
    this.sizes = new Float32Array(max);
    this.alphas = new Float32Array(max);
    this.colors = new Float32Array(max * 3);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3).setUsage(THREE.DynamicDrawUsage));

    this.material = new THREE.ShaderMaterial({
      uniforms: { uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) } },
      vertexShader: `
        attribute float aSize;
        attribute float aAlpha;
        attribute vec3 aColor;
        varying float vAlpha;
        varying vec3 vColor;
        uniform float uPixelRatio;
        void main() {
          vAlpha = aAlpha;
          vColor = aColor;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPixelRatio * (320.0 / max(-mv.z, 1.0));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying float vAlpha;
        varying vec3 vColor;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float d = length(c);
          if (d > 0.5) discard;
          float a = smoothstep(0.5, 0.06, d) * vAlpha;
          gl_FragColor = vec4(vColor, a);
        }`,
      transparent: true,
      depthWrite: false,
      blending
    });

    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;
    scene.add(this.points);
    this.geometry = geo;
  }

  spawn(x, y, z, vx, vy, vz, ttl, size, color, alpha = 0.6) {
    const p = this.particles[this.cursor];
    this.cursor = (this.cursor + 1) % this.max;
    p.x = x; p.y = y; p.z = z;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.life = ttl; p.ttl = ttl;
    p.size = size; p.alpha = alpha;
    p.r = color.r; p.g = color.g; p.b = color.b;
  }

  update(dt) {
    const drag = Math.exp(-this.drag * dt);
    for (let i = 0; i < this.max; i++) {
      const p = this.particles[i];
      if (p.life > 0) {
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.vy -= this.gravity * dt;
        p.vx *= drag; p.vz *= drag;
        p.size += this.growth * dt;
      }
      const t = clamp(p.life / p.ttl, 0, 1);
      this.positions[i * 3] = p.x;
      this.positions[i * 3 + 1] = p.y;
      this.positions[i * 3 + 2] = p.z;
      this.sizes[i] = p.size;
      this.alphas[i] = p.life > 0 ? p.alpha * Math.min(1, (1 - t) * 5) * t : 0;
      this.colors[i * 3] = p.r;
      this.colors[i * 3 + 1] = p.g;
      this.colors[i * 3 + 2] = p.b;
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.aSize.needsUpdate = true;
    this.geometry.attributes.aAlpha.needsUpdate = true;
    this.geometry.attributes.aColor.needsUpdate = true;
  }
}

/* ------------------------------------------------------------------ */
/* Marcas de pneu (ribbons em um único mesh)                           */
/* ------------------------------------------------------------------ */
class SkidMarks {
  constructor(scene, maxQuads = 900) {
    this.maxQuads = maxQuads;
    this.cursor = 0;
    this.time = 0;
    const verts = maxQuads * 4;
    this.positions = new Float32Array(verts * 3);
    this.birth = new Float32Array(verts).fill(-999);
    this.strength = new Float32Array(verts);
    const indices = new Uint32Array(maxQuads * 6);
    for (let q = 0; q < maxQuads; q++) {
      const b = q * 4;
      indices.set([b, b + 1, b + 2, b, b + 2, b + 3], q * 6);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aBirth', new THREE.BufferAttribute(this.birth, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aStrength', new THREE.BufferAttribute(this.strength, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: `
        attribute float aBirth;
        attribute float aStrength;
        varying float vAlpha;
        uniform float uTime;
        void main() {
          float age = uTime - aBirth;
          vAlpha = aStrength * clamp(1.0 - age / 12.0, 0.0, 1.0);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        varying float vAlpha;
        void main() {
          gl_FragColor = vec4(0.025, 0.025, 0.03, vAlpha * 0.7);
        }`,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3
    });

    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    scene.add(this.mesh);
    this.geometry = geo;
    this.material = mat;
  }

  addQuad(x1, z1, x2, z2, width, strength) {
    if (Math.abs(x2 - x1) < 0.0001 && Math.abs(z2 - z1) < 0.0001) return;
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz) || 1;
    const px = (-dz / len) * width * 0.5;
    const pz = (dx / len) * width * 0.5;
    const b = this.cursor * 4;
    const y = 0.045;
    this.positions.set([
      x1 + px, y, z1 + pz,
      x2 + px, y, z2 + pz,
      x2 - px, y, z2 - pz,
      x1 - px, y, z1 - pz
    ], b * 3);
    for (let v = 0; v < 4; v++) {
      this.birth[b + v] = this.time;
      this.strength[b + v] = strength;
    }
    this.cursor = (this.cursor + 1) % this.maxQuads;
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.aBirth.needsUpdate = true;
    this.geometry.attributes.aStrength.needsUpdate = true;
  }

  update(dt) {
    this.time += dt;
    this.material.uniforms.uTime.value = this.time;
  }
}

/* ------------------------------------------------------------------ */
/* Fachada de efeitos                                                  */
/* ------------------------------------------------------------------ */
export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.dust = new ParticlePool(scene, { max: 380, blending: THREE.NormalBlending, gravity: 1.1, drag: 1.9, growth: 1.35 });
    this.sparks = new ParticlePool(scene, { max: 300, blending: THREE.AdditiveBlending, gravity: 12, drag: 0.9, growth: 0.1 });
    this.skids = new SkidMarks(scene, 900);
    this.trackState = new Map();
    this.time = 0;
    this.gravel = new THREE.Color(0xb9a276);
    this.smoke = new THREE.Color(0xdfe4ea);
    this.sparkColor = new THREE.Color(0xffb15c);
  }

  _rearWheels(vehicle) {
    const fx = Math.sin(vehicle.heading);
    const fz = Math.cos(vehicle.heading);
    const rx = Math.cos(vehicle.heading);
    const rz = -Math.sin(vehicle.heading);
    return [-1, 1].map((side) => ({
      x: vehicle.pos.x + rx * side * 0.78 - fx * 1.32,
      z: vehicle.pos.z + rz * side * 0.78 - fz * 1.32,
      side
    }));
  }

  /** Emite fumaça/poeira e marcas de pneu conforme o carro. */
  updateVehicle(vehicle, input, dt) {
    const speed = Math.abs(vehicle.speed);
    const slip = Math.abs(vehicle.slip);
    const handbrake = !!input?.handbrake && speed > 8;
    const sliding = vehicle.onRoad && (slip > 3 || handbrake) && speed > 5;
    const skidStrength = clamp(slip / 8 + (handbrake ? 0.22 : 0), 0, 1);
    const wheels = this._rearWheels(vehicle);
    const key = vehicle.name;
    let state = this.trackState.get(key);
    if (!state) {
      state = { wheels: [null, null], lastDust: 0 };
      this.trackState.set(key, state);
    }

    wheels.forEach((wheel, i) => {
      if (sliding) {
        const prev = state.wheels[i];
        if (!prev) state.wheels[i] = { x: wheel.x, z: wheel.z };
        else {
          const d = Math.hypot(wheel.x - prev.x, wheel.z - prev.z);
          if (d > 0.35) {
            this.skids.addQuad(prev.x, prev.z, wheel.x, wheel.z, 0.3, skidStrength);
            state.wheels[i] = { x: wheel.x, z: wheel.z };
          }
        }
        if (Math.random() < 0.55) {
          this.dust.spawn(
            wheel.x, 0.25, wheel.z,
            (Math.random() - 0.5) * 2.2, 0.6 + Math.random() * 1.1, (Math.random() - 0.5) * 2.2,
            0.6 + Math.random() * 0.5, 0.55 + Math.random() * 0.5, this.smoke, 0.28
          );
        }
      } else {
        state.wheels[i] = null;
      }

      if (!vehicle.onRoad && speed > 4 && Math.random() < 0.7) {
        this.dust.spawn(
          wheel.x, 0.2, wheel.z,
          (Math.random() - 0.5) * 3, 1.2 + Math.random() * 1.6, (Math.random() - 0.5) * 3,
          0.5 + Math.random() * 0.6, 0.7 + Math.random() * 0.5, this.gravel, 0.5
        );
      }
    });

    if (vehicle.boosting) {
      const fx = Math.sin(vehicle.heading);
      const fz = Math.cos(vehicle.heading);
      for (const side of [-0.34, 0.34]) {
        this.sparks.spawn(
          vehicle.pos.x + fx * -2.2 + Math.cos(vehicle.heading) * side, 0.32,
          vehicle.pos.z + fz * -2.2 - Math.sin(vehicle.heading) * side,
          -fx * (4 + Math.random() * 4), Math.random() * 0.6,
          -fz * (4 + Math.random() * 4),
          0.22, 0.32, new THREE.Color(0x63dcff), 0.85
        );
      }
    }
  }

  impact(position, intensity) {
    const count = Math.round(6 + intensity * 10);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const up = 1 + Math.random() * 4;
      this.sparks.spawn(
        position.x + (Math.random() - 0.5) * 1.6, 0.6,
        position.z + (Math.random() - 0.5) * 1.6,
        Math.cos(a) * (2 + Math.random() * 6), up,
        Math.sin(a) * (2 + Math.random() * 6),
        0.28 + Math.random() * 0.32, 0.18 + Math.random() * 0.16,
        this.sparkColor, 0.95
      );
    }
    for (let i = 0; i < 4; i++) {
      this.dust.spawn(position.x, 0.5, position.z,
        (Math.random() - 0.5) * 2, 1 + Math.random(), (Math.random() - 0.5) * 2,
        0.8, 1.2, new THREE.Color(0x6b6f77), 0.4);
    }
  }

  update(dt) {
    this.time += dt;
    this.dust.update(dt);
    this.sparks.update(dt);
    this.skids.update(dt);
  }

  reset() {
    this.trackState.clear();
    for (const p of this.dust.particles) p.life = 0;
    for (const p of this.sparks.particles) p.life = 0;
  }
}
