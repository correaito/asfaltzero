import * as THREE from 'three';
import { makeNumberTexture } from '../world/textures.js';

const CARBON = new THREE.MeshStandardMaterial({ color: 0x15181e, roughness: 0.55, metalness: 0.35 });
const RIM = new THREE.MeshStandardMaterial({ color: 0xb9c4d2, roughness: 0.28, metalness: 0.95 });
const TIRE = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.92, metalness: 0.02 });
const GLASS = new THREE.MeshStandardMaterial({ color: 0x0b1118, roughness: 0.08, metalness: 0.75, envMapIntensity: 1.4 });
// materiais reaproveitados entre carros: não devem ser descartados ao reconstruir o grid
for (const mat of [CARBON, RIM, TIRE, GLASS]) mat.userData.shared = true;

function bodyShape() {
  const s = new THREE.Shape();
  s.moveTo(-2.02, 0.32);
  s.lineTo(-2.16, 0.56);
  s.lineTo(-1.78, 0.74);
  s.lineTo(-1.06, 0.8);
  s.lineTo(0.5, 0.8);
  s.lineTo(1.34, 0.66);
  s.lineTo(2.02, 0.5);
  s.lineTo(2.16, 0.34);
  s.lineTo(1.86, 0.22);
  s.lineTo(0.68, 0.2);
  s.lineTo(-1.58, 0.2);
  s.lineTo(-1.98, 0.26);
  s.closePath();
  return s;
}

function cabinShape() {
  const s = new THREE.Shape();
  s.moveTo(-1.02, 0.76);
  s.lineTo(-0.62, 1.2);
  s.lineTo(0.18, 1.26);
  s.lineTo(0.72, 0.78);
  s.closePath();
  return s;
}

function extrude(shape, depth, bevel = 0.07, segments = 3) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.85,
    bevelSegments: segments,
    curveSegments: 2,
    steps: 1
  });
  geo.translate(0, 0, -depth / 2);
  geo.rotateY(-Math.PI / 2);
  return geo;
}

function mesh(geo, mat, cast = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = false;
  return m;
}

/** Cria um carro de corrida estilizado. */
export function createCarModel({ color, accent = 0x14171c, number = 1 }) {
  const group = new THREE.Group();
  const chassis = new THREE.Group();
  group.add(chassis);

  const paint = new THREE.MeshStandardMaterial({
    color,
    metalness: 0.5,
    roughness: 0.26,
    envMapIntensity: 1.15
  });
  const trim = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.5, metalness: 0.3 });

  const body = mesh(extrude(bodyShape(), 1.72, 0.1, 3), paint);
  body.position.y = 0;
  chassis.add(body);

  const cabin = mesh(extrude(cabinShape(), 1.42, 0.05, 2), GLASS);
  chassis.add(cabin);

  const roof = mesh(new THREE.BoxGeometry(1.26, 0.06, 0.86), paint);
  roof.position.set(0, 1.29, -0.22);
  chassis.add(roof);

  const splitter = mesh(new THREE.BoxGeometry(1.94, 0.07, 0.6), CARBON);
  splitter.position.set(0, 0.18, 1.98);
  chassis.add(splitter);

  const diffuser = mesh(new THREE.BoxGeometry(1.84, 0.12, 0.42), CARBON);
  diffuser.position.set(0, 0.22, -2.03);
  chassis.add(diffuser);

  for (const side of [-1, 1]) {
    const skirt = mesh(new THREE.BoxGeometry(0.07, 0.15, 2.5), CARBON);
    skirt.position.set(side * 0.94, 0.24, -0.1);
    chassis.add(skirt);

    const mirror = mesh(new THREE.BoxGeometry(0.2, 0.1, 0.12), trim);
    mirror.position.set(side * 0.92, 0.95, 0.5);
    chassis.add(mirror);
  }

  // asa traseira
  const wing = mesh(new THREE.BoxGeometry(1.96, 0.07, 0.46), trim);
  wing.position.set(0, 1.12, -1.92);
  wing.rotation.x = -0.08;
  chassis.add(wing);
  for (const side of [-1, 1]) {
    const support = mesh(new THREE.BoxGeometry(0.06, 0.34, 0.3), CARBON);
    support.position.set(side * 0.72, 0.94, -1.9);
    chassis.add(support);
  }

  // luzes
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfff4d9, emissive: 0xfff0c8, emissiveIntensity: 2.6, roughness: 0.2
  });
  const tailMats = [];
  for (const side of [-1, 1]) {
    const head = mesh(new THREE.BoxGeometry(0.42, 0.1, 0.09), headMat, false);
    head.position.set(side * 0.52, 0.55, 1.99);
    head.rotation.x = -0.35;
    chassis.add(head);

    const tailMat = new THREE.MeshStandardMaterial({
      color: 0x6b0d14, emissive: 0xff1b32, emissiveIntensity: 1.1, roughness: 0.35
    });
    tailMats.push(tailMat);
    const tail = mesh(new THREE.BoxGeometry(0.44, 0.12, 0.08), tailMat, false);
    tail.position.set(side * 0.5, 0.64, -2.06);
    chassis.add(tail);
  }

  const plateMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.5
  });
  const plate = mesh(new THREE.PlaneGeometry(0.5, 0.16), plateMat);
  plate.position.set(0, 0.46, -2.13);
  plate.rotation.y = Math.PI;
  chassis.add(plate);

  // escapamentos com chama de nitro
  const flames = [];
  for (const side of [-1, 1]) {
    const pipe = mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.22, 8), CARBON);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(side * 0.34, 0.32, -2.12);
    chassis.add(pipe);

    const flameMat = new THREE.MeshBasicMaterial({
      color: 0x63dcff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false
    });
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.7, 8), flameMat);
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(side * 0.34, 0.32, -2.5);
    flame.visible = false;
    chassis.add(flame);
    flames.push(flame);
  }

  // adesivo numerado
  const decalMat = new THREE.MeshBasicMaterial({
    map: makeNumberTexture(number, color), transparent: true, depthWrite: false
  });
  for (const side of [-1, 1]) {
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.52), decalMat);
    decal.position.set(side * (0.93 + 0.02), 0.55, -0.15);
    decal.rotation.y = (side * Math.PI) / 2;
    chassis.add(decal);
  }
  const roofDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), decalMat);
  roofDecal.rotation.x = -Math.PI / 2;
  roofDecal.position.set(0, 1.325, -0.22);
  chassis.add(roofDecal);

  // rodas
  const wheelRadius = 0.36;
  const tireGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.29, 18, 1, false);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(wheelRadius * 0.62, wheelRadius * 0.62, 0.3, 10);
  rimGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.32, 8);
  hubGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.035, 0.24, 0.055);
  spokeGeo.translate(0, 0.12, 0);

  const wheels = [];
  for (const [x, z, front] of [[-0.95, 1.34, true], [0.95, 1.34, true], [-0.97, -1.36, false], [0.97, -1.36, false]]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, wheelRadius, z);
    const spin = new THREE.Group();
    pivot.add(spin);

    const tire = mesh(tireGeo, TIRE);
    const rim = mesh(rimGeo, RIM);
    const hub = mesh(hubGeo, RIM);
    spin.add(tire, rim, hub);
    for (let i = 0; i < 5; i++) {
      const spoke = mesh(spokeGeo, RIM, false);
      spoke.rotation.x = (i / 5) * Math.PI * 2;
      spoke.position.x = x > 0 ? 0.16 : -0.16;
      spin.add(spoke);
    }
    group.add(pivot);
    wheels.push({ pivot, spin, front, x });
  }

  return {
    group,
    chassis,
    wheels,
    wheelRadius,
    setBoost(amount) {
      for (const flame of flames) {
        flame.visible = amount > 0.05;
        const k = 0.5 + Math.random() * 0.8;
        flame.scale.set(k, (0.5 + amount * 1.4) * k, k);
      }
    },
    setBrake(on) {
      for (const m of tailMats) m.emissiveIntensity = on ? 4.2 : 1.1;
    }
  };
}
