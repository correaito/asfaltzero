import * as THREE from 'three';
import { makeRng } from '../utils/math.js';
import { makeCloudTexture } from './textures.js';

/**
 * Serra contínua em anel: o terreno sobe do raio interno até uma crista
 * irregular no raio externo, formando encostas vistas de dentro do circuito.
 */
function mountainRange({ seed, inner, outer, segments, minH, maxH, color }) {
  const rng = makeRng(seed);
  const phase = rng() * Math.PI * 2;
  const rows = 10;
  const heights = new Float32Array(segments);

  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const n = 0.5 + Math.sin(a * 3 + phase) * 0.24 + Math.sin(a * 7 + phase * 2.3) * 0.16 + Math.sin(a * 13 + phase * 3.7) * 0.1;
    heights[i] = minH + (maxH - minH) * Math.min(1, Math.max(0, n));
  }
  for (let pass = 0; pass < 2; pass++) {
    const copy = heights.slice();
    for (let i = 0; i < segments; i++) {
      const prev = copy[(i + segments - 1) % segments];
      const next = copy[(i + 1) % segments];
      heights[i] = (prev + copy[i] * 2 + next) / 4;
    }
  }

  const positions = [];
  for (let i = 0; i <= segments; i++) {
    const idx = i % segments;
    const angle = (idx / segments) * Math.PI * 2;
    const bend = 0.94 + Math.sin(angle * 5 + phase) * 0.06;

    for (let j = 0; j < rows; j++) {
      const u = j / (rows - 1);
      const ease = u * u * (3 - 2 * u);
      const radius = (inner + (outer - inner) * u) * bend;
      const y = heights[idx] * ease + (rng() - 0.5) * 9 * Math.sin(Math.PI * u);
      positions.push(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    }
  }

  const indices = [];
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < rows - 1; j++) {
      const a = i * rows + j;
      const b = (i + 1) * rows + j;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0, side: THREE.DoubleSide });
  return new THREE.Mesh(geo, material);
}

/** Serras em duas camadas: um cordão próximo e outro mais alto e azulado ao fundo. */
export function buildHills(scene) {
  const ranges = [
    { seed: 811, inner: 570, outer: 840, segments: 220, minH: 115, maxH: 235, color: '#6b8780' },
    { seed: 977, inner: 370, outer: 575, segments: 260, minH: 55, maxH: 128, color: '#46613f' }
  ];
  for (const range of ranges) scene.add(mountainRange(range));
}

/** Nuvens em sprites com textura suave, distribuídas na faixa do horizonte. */
export function buildClouds(scene) {
  const rng = makeRng(555);
  const textures = [1, 2, 3].map((seed) => makeCloudTexture(seed));
  const group = new THREE.Group();

  for (let i = 0; i < 16; i++) {
    const map = textures[(rng() * textures.length) | 0];
    const material = new THREE.SpriteMaterial({
      map,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      fog: false
    });
    const cloud = new THREE.Sprite(material);
    const angle = rng() * Math.PI * 2;
    const radius = 760 + rng() * 520;
    cloud.position.set(Math.cos(angle) * radius, 300 + rng() * 200, Math.sin(angle) * radius);
    const width = 200 + rng() * 180;
    cloud.scale.set(width, width * (0.34 + rng() * 0.14), 1);
    group.add(cloud);
  }

  scene.add(group);
  return group;
}
