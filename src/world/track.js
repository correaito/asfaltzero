import * as THREE from 'three';
import { CONFIG, PALETTE } from '../config.js';
import { makeAsphaltTexture, makeCheckerTexture, makeBannerTexture } from './textures.js';
import { clamp } from '../utils/math.js';

// Traçado do circuito (x, z) — curva fechada Catmull-Rom.
const CONTROL_POINTS = [
  [-60, 235], [-155, 190], [-215, 105], [-190, 10],
  [-130, -55], [-175, -135], [-115, -215], [-45, -170], [0, -190],
  [110, -205], [215, -160], [262, -55], [205, 35], [235, 130],
  [165, 220], [60, 250]
];

export class Track {
  constructor(scene) {
    this.scene = scene;
    this.halfWidth = CONFIG.track.halfWidth;
    this.wallOffset = CONFIG.track.wallOffset;
    this.group = new THREE.Group();
    this.group.name = 'track';
    scene.add(this.group);

    this._buildSamples();
    this._buildRoad();
    this._buildCurbsAndLines();
    this._buildWalls();
    this._buildStartLine();
    this._buildSpawnSlots();

    this._nearestCache = { s: 0, lateral: 0, index: 0, dist: 0, onRoad: true, tangent: null };
    this._tmpA = new THREE.Vector3();
    this._tmpB = new THREE.Vector3();
  }

  /* ---------------- amostragem ---------------- */
  _buildSamples() {
    const pts = CONTROL_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z));
    this.curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.5);
    this.curve.arcLengthDivisions = 4000;
    const N = CONFIG.track.samples;
    const raw = this.curve.getSpacedPoints(N);
    this.samples = [];
    let s = 0;
    for (let i = 0; i < N; i++) {
      const p = raw[i].clone();
      const prev = raw[(i - 1 + N) % N];
      const next = raw[(i + 1) % N];
      const t = new THREE.Vector3().subVectors(next, prev).normalize();
      const n = new THREE.Vector3(t.z, 0, -t.x);
      const sNext = s + p.distanceTo(raw[(i + 1) % N]);
      this.samples.push({ p, t, n, s, heading: Math.atan2(t.x, t.z) });
      s = sNext;
    }
    this.length = s;
    this.spacing = this.length / N;
    this.bounds = this.samples.reduce((b, smp) => ({
      minX: Math.min(b.minX, smp.p.x), maxX: Math.max(b.maxX, smp.p.x),
      minZ: Math.min(b.minZ, smp.p.z), maxZ: Math.max(b.maxZ, smp.p.z)
    }), { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity });
  }

  sampleAt(s) {
    const L = this.length;
    const wrapped = ((s % L) + L) % L;
    const f = (wrapped / L) * this.samples.length;
    const i = Math.floor(f) % this.samples.length;
    return { a: this.samples[i], b: this.samples[(i + 1) % this.samples.length], f: f - Math.floor(f) };
  }

  pointAtS(s, out = new THREE.Vector3()) {
    const { a, b, f } = this.sampleAt(s);
    return out.lerpVectors(a.p, b.p, f);
  }

  tangentAtS(s, out = new THREE.Vector3()) {
    const { a, b, f } = this.sampleAt(s);
    return out.lerpVectors(a.t, b.t, f).normalize();
  }

  headingAtS(s) {
    const { a, b, f } = this.sampleAt(s);
    let d = b.heading - a.heading;
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return a.heading + d * f;
  }

  /** Curvatura assinada em rad/m (positivo = curva à esquerda). */
  curvatureAtS(s, span = 24) {
    const h1 = this.headingAtS(s - span);
    const h2 = this.headingAtS(s + span);
    let d = h2 - h1;
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d / (span * 2);
  }

  /** Ponto mais próximo da pista com deslocamento lateral e distância percorrida. */
  nearest(x, z) {
    const samples = this.samples;
    const N = samples.length;
    let best = Infinity;
    let bi = 0;
    for (let i = 0; i < N; i += 4) {
      const dx = x - samples[i].p.x;
      const dz = z - samples[i].p.z;
      const d = dx * dx + dz * dz;
      if (d < best) { best = d; bi = i; }
    }
    for (let k = -5; k <= 5; k++) {
      const i = (bi + k + N) % N;
      const dx = x - samples[i].p.x;
      const dz = z - samples[i].p.z;
      const d = dx * dx + dz * dz;
      if (d < best) { best = d; bi = i; }
    }
    const smp = samples[bi];
    const dx = x - smp.p.x;
    const dz = z - smp.p.z;
    const along = dx * smp.t.x + dz * smp.t.z;
    const nearest = this._nearestCache;
    nearest.s = (((smp.s + along) % this.length) + this.length) % this.length;
    nearest.lateral = dx * smp.n.x + dz * smp.n.z;
    nearest.index = bi;
    nearest.dist = Math.sqrt(best);
    nearest.onRoad = Math.abs(nearest.lateral) <= this.halfWidth + 0.35;
    nearest.tangent = smp.t;
    nearest.normal = smp.n;
    return nearest;
  }

  /** Frame de posicionamento (posição, direção e normal). */
  frameAtS(s, lateral = 0) {
    const p = this.pointAtS(s);
    const t = this.tangentAtS(s);
    const n = new THREE.Vector3(t.z, 0, -t.x);
    p.addScaledVector(n, lateral);
    return { pos: p, tangent: t, normal: n, heading: Math.atan2(t.x, t.z) };
  }

  /* ---------------- geometria ---------------- */
  _ribbon(offsetA, offsetB, y, material, { vScale = 10, colors = null } = {}) {
    const N = this.samples.length;
    const positions = new Float32Array((N + 1) * 2 * 3);
    const uvs = new Float32Array((N + 1) * 2 * 2);
    const colorArr = colors ? new Float32Array((N + 1) * 2 * 3) : null;
    const indices = [];
    for (let i = 0; i <= N; i++) {
      const smp = this.samples[i % N];
      const s = i === N ? this.length : smp.s;
      const vi = i * 2;
      positions[vi * 3] = smp.p.x + smp.n.x * offsetA;
      positions[vi * 3 + 1] = y;
      positions[vi * 3 + 2] = smp.p.z + smp.n.z * offsetA;
      positions[vi * 3 + 3] = smp.p.x + smp.n.x * offsetB;
      positions[vi * 3 + 4] = y;
      positions[vi * 3 + 5] = smp.p.z + smp.n.z * offsetB;
      uvs[vi * 2] = 0; uvs[vi * 2 + 1] = s / vScale;
      uvs[vi * 2 + 2] = 1; uvs[vi * 2 + 3] = s / vScale;
      if (colorArr) {
        const c = colors(i % N);
        for (let v = 0; v < 2; v++) {
          colorArr[(vi + v) * 3] = c.r;
          colorArr[(vi + v) * 3 + 1] = c.g;
          colorArr[(vi + v) * 3 + 2] = c.b;
        }
      }
      if (i < N) {
        const a = vi, b = vi + 1, c = vi + 2, d = vi + 3;
        indices.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    if (colorArr) geo.setAttribute('color', new THREE.BufferAttribute(colorArr, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    return mesh;
  }

  _buildRoad() {
    const asphalt = makeAsphaltTexture();
    this.asphalt = asphalt;
    const mat = new THREE.MeshStandardMaterial({
      map: asphalt,
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0.02
    });
    const road = this._ribbon(-this.halfWidth - 0.25, this.halfWidth + 0.25, 0, mat, { vScale: 11 });
    road.name = 'road';
    this.group.add(road);

    // acostamento de concreto claro
    const vergeMat = new THREE.MeshStandardMaterial({ color: 0x8b8778, roughness: 1 });
    this.group.add(this._ribbon(-11.6, -this.halfWidth, 0.012, vergeMat));
    this.group.add(this._ribbon(this.halfWidth, 11.6, 0.012, vergeMat));
  }

  _buildCurbsAndLines() {
    const colorA = new THREE.Color(PALETTE.curbA);
    const colorB = new THREE.Color(PALETTE.curbB);
    const curbMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.05 });
    const groupSize = 6;
    const colors = (i) => (Math.floor(i / groupSize) % 2 ? colorA : colorB);
    const inner = this._ribbon(this.halfWidth + 0.1, this.halfWidth + 1.3, 0.03, curbMat, { colors });
    const outer = this._ribbon(-this.halfWidth - 1.3, -this.halfWidth - 0.1, 0.03, curbMat, { colors });
    this.group.add(inner, outer);

    const lineMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.7 });
    this.group.add(this._ribbon(this.halfWidth - 0.65, this.halfWidth - 0.4, 0.018, lineMat));
    this.group.add(this._ribbon(-this.halfWidth + 0.4, -this.halfWidth + 0.65, 0.018, lineMat));
  }

  _buildWalls() {
    const stepMeters = 4.2;
    const step = Math.max(1, Math.round(stepMeters / this.spacing));
    const perSide = Math.floor(this.samples.length / step);
    const total = perSide * 2;
    const geo = new THREE.BoxGeometry(stepMeters + 0.08, 1.05, 0.4);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.1 });
    const walls = new THREE.InstancedMesh(geo, mat, total);
    walls.castShadow = true;
    walls.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const red = new THREE.Color(PALETTE.curbA);
    const white = new THREE.Color(0xf1f3f6);
    let idx = 0;
    for (let side = -1; side <= 1; side += 2) {
      for (let k = 0; k < perSide; k++) {
        const i = (k * step) % this.samples.length;
        const smp = this.samples[i];
        dummy.position.set(
          smp.p.x + smp.n.x * this.wallOffset * side,
          0.52,
          smp.p.z + smp.n.z * this.wallOffset * side
        );
        dummy.rotation.set(0, smp.heading, 0);
        dummy.updateMatrix();
        walls.setMatrixAt(idx, dummy.matrix);
        walls.setColorAt(idx, Math.floor(k / 2) % 2 ? red : white);
        idx++;
      }
    }
    walls.instanceMatrix.needsUpdate = true;
    walls.instanceColor.needsUpdate = true;
    this.group.add(walls);
    this.walls = walls;

    // pilares de sustentação da barreira
    const postGeo = new THREE.BoxGeometry(0.16, 1.1, 0.16);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x3f4652, roughness: 0.8 });
    const posts = new THREE.InstancedMesh(postGeo, postMat, perSide * 2);
    let pIdx = 0;
    for (let side = -1; side <= 1; side += 2) {
      for (let k = 0; k < perSide; k++) {
        const i = (k * step) % this.samples.length;
        const smp = this.samples[i];
        dummy.position.set(
          smp.p.x + smp.n.x * (this.wallOffset + 0.26) * side,
          0.55,
          smp.p.z + smp.n.z * (this.wallOffset + 0.26) * side
        );
        dummy.rotation.set(0, smp.heading, 0);
        dummy.updateMatrix();
        posts.setMatrixAt(pIdx++, dummy.matrix);
      }
    }
    posts.instanceMatrix.needsUpdate = true;
    this.group.add(posts);
  }

  _buildStartLine() {
    const frame = this.frameAtS(0);
    const group = new THREE.Group();
    group.position.copy(frame.pos);
    group.rotation.y = frame.heading;
    this.group.add(group);

    const line = new THREE.Mesh(
      new THREE.PlaneGeometry(this.halfWidth * 2, 2.6),
      new THREE.MeshStandardMaterial({ map: makeCheckerTexture(16, 4), roughness: 0.8 })
    );
    line.rotation.x = -Math.PI / 2;
    line.position.y = 0.025;
    line.receiveShadow = true;
    group.add(line);

    // pórtico
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x1d2634, roughness: 0.6, metalness: 0.3 });
    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 7.4, 0.7), pillarMat);
      pillar.position.set(side * (this.halfWidth + 2.4), 3.7, 0);
      pillar.castShadow = true;
      group.add(pillar);
    }
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(this.halfWidth * 2 + 6, 2.1, 0.6),
      new THREE.MeshStandardMaterial({ color: 0x111823, roughness: 0.7 })
    );
    beam.position.set(0, 7.2, 0);
    beam.castShadow = true;
    group.add(beam);

    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(this.halfWidth * 2 + 5.4, 2.0),
      new THREE.MeshStandardMaterial({ map: makeBannerTexture(), roughness: 0.8, side: THREE.DoubleSide })
    );
    banner.position.set(0, 7.2, 0.33);
    group.add(banner);

    // semáforo de largada
    this.startLights = [];
    const lightPanel = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 1.0, 0.3),
      new THREE.MeshStandardMaterial({ color: 0x0a0d12, roughness: 0.5 })
    );
    lightPanel.position.set(0, 5.6, 0.4);
    group.add(lightPanel);
    const bulbGeo = new THREE.SphereGeometry(0.26, 12, 10);
    for (let i = 0; i < 5; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0x2a0b0b, emissive: 0x000000, emissiveIntensity: 2.4, roughness: 0.35
      });
      const bulb = new THREE.Mesh(bulbGeo, mat);
      bulb.position.set(-2.2 + i * 1.1, 5.6, 0.62);
      group.add(bulb);
      this.startLights.push(mat);
    }

    // marcas de grid
    const markMat = new THREE.MeshStandardMaterial({ color: 0xf0f4f9, roughness: 0.7 });
    for (let i = 0; i < 6; i++) {
      const s = this.length - (20 + Math.floor(i / 2) * 12);
      const lat = i % 2 === 0 ? -3.1 : 3.1;
      const slot = this.frameAtS(s, lat);
      const mark = new THREE.Group();
      mark.position.copy(slot.pos);
      mark.rotation.y = slot.heading;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.02, 0.22), markMat);
      bar.position.set(0, 0.02, 1.7);
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, 1.7), markMat);
      side.position.set(-1.6, 0.02, 0.85);
      mark.add(bar, side);
      this.group.add(mark);
    }
  }

  _buildSpawnSlots() {
    this.spawnSlots = [];
    for (let i = 0; i < 6; i++) {
      const s = this.length - (20 + Math.floor(i / 2) * 12);
      const lateral = i % 2 === 0 ? -3.1 : 3.1;
      this.spawnSlots.push(this.frameAtS(s, lateral));
    }
  }

  /** Atualiza as luzes de largada: 'off' | 'red' | 'green'. */
  setStartLights(state) {
    const colors = { red: [0xff1e2d, 0x0], green: [0x101a10, 0x39ff6a], off: [0x2a0b0b, 0x0] };
    const [base, emissive] = colors[state] || colors.off;
    for (const mat of this.startLights) {
      mat.color.setHex(base);
      mat.emissive.setHex(emissive);
      mat.emissiveIntensity = state === 'off' ? 0 : 2.6;
    }
  }

  /** Projeção de posição nas paredes (limite físico). */
  clampLateral(pos, maxOffset = this.wallOffset - 1.1) {
    const near = this.nearest(pos.x, pos.z);
    if (Math.abs(near.lateral) > maxOffset) {
      const excess = Math.abs(near.lateral) - maxOffset;
      const push = Math.sign(near.lateral) * excess;
      pos.x -= near.normal.x * push;
      pos.z -= near.normal.z * push;
      return true;
    }
    return false;
  }
}
