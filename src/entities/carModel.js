import * as THREE from 'three';
import { makeNumberTexture } from '../world/textures.js';

const CARBON = new THREE.MeshStandardMaterial({ color: 0x12151b, roughness: 0.48, metalness: 0.45 });
const RIM = new THREE.MeshStandardMaterial({ color: 0xc3ccd8, roughness: 0.24, metalness: 0.98 });
const TIRE = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.94, metalness: 0.02 });
const GLASS = new THREE.MeshStandardMaterial({ color: 0x18232f, roughness: 0.12, metalness: 0.65, envMapIntensity: 1.7 });
const DISC = new THREE.MeshStandardMaterial({ color: 0x3a414a, roughness: 0.42, metalness: 0.85 });
const CALIPER = new THREE.MeshStandardMaterial({ color: 0xff5a1f, roughness: 0.42, metalness: 0.35 });
// materiais reaproveitados entre carros: não devem ser descartados ao reconstruir o grid
for (const mat of [CARBON, RIM, TIRE, GLASS, DISC, CALIPER]) mat.userData.shared = true;

/** Silhueta lateral: nariz baixo, capô descendente, cintura marcada e cauda alta. */
function bodyShape() {
  const s = new THREE.Shape();
  s.moveTo(-2.12, 0.2);
  s.lineTo(-2.23, 0.4);
  s.bezierCurveTo(-2.27, 0.57, -2.17, 0.67, -1.98, 0.71);
  s.lineTo(-1.3, 0.755);
  s.bezierCurveTo(-0.72, 0.79, -0.18, 0.82, 0.34, 0.83);
  s.bezierCurveTo(0.92, 0.845, 1.42, 0.73, 1.78, 0.61);
  s.bezierCurveTo(2.02, 0.53, 2.14, 0.44, 2.16, 0.34);
  s.bezierCurveTo(2.17, 0.26, 2.06, 0.21, 1.92, 0.2);
  s.lineTo(0.6, 0.17);
  s.lineTo(-1.6, 0.17);
  s.closePath();
  return s;
}

/** Cabine em cunha, com para-brisa inclinado e vidro traseiro rápido. */
function cabinShape() {
  const s = new THREE.Shape();
  s.moveTo(-0.98, 0.76);
  s.bezierCurveTo(-0.92, 0.98, -0.8, 1.2, -0.56, 1.3);
  s.bezierCurveTo(-0.26, 1.36, 0.02, 1.34, 0.26, 1.2);
  s.bezierCurveTo(0.46, 1.1, 0.6, 0.94, 0.74, 0.78);
  s.closePath();
  return s;
}

/** Teto pintado, levemente abaulado, cobrindo o vidro superior. */
function roofShape() {
  const s = new THREE.Shape();
  s.moveTo(-0.44, 0);
  s.quadraticCurveTo(0, 0.052, 0.44, 0);
  s.lineTo(0.41, -0.06);
  s.quadraticCurveTo(0, 0.005, -0.41, -0.06);
  s.closePath();
  return s;
}

function extrude(shape, depth, bevel = 0.08, segments = 3, curve = 8, bevelSize = bevel * 0.85) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize,
    bevelSegments: segments,
    curveSegments: curve,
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

function box(w, h, d, mat, x, y, z, cast = true) {
  const m = mesh(new THREE.BoxGeometry(w, h, d), mat, cast);
  m.position.set(x, y, z);
  return m;
}

/** Cria um carro de corrida com proporções de supercarro. */
export function createCarModel({ color, accent = 0x14171c, number = 1 }) {
  const group = new THREE.Group();
  const chassis = new THREE.Group();
  group.add(chassis);

  const paint = new THREE.MeshStandardMaterial({
    color,
    metalness: 0.62,
    roughness: 0.22,
    envMapIntensity: 1.3
  });
  const trim = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.46, metalness: 0.35 });

  // carroceria larga e baixa (largura = depth + 2 * bevel)
  const bodyDepth = 1.68;
  const bodyHalf = bodyDepth / 2 + 0.13;
  chassis.add(mesh(extrude(bodyShape(), bodyDepth, 0.13, 4, 12, 0.07), paint));

  const cabin = mesh(extrude(cabinShape(), 1.26, 0.05, 3, 10, 0.03), GLASS);
  chassis.add(cabin);

  const roof = mesh(extrude(roofShape(), 1.18, 0.02, 2, 8, 0.015), paint);
  roof.position.set(0, 1.345, -0.22);
  chassis.add(roof);

  // frente: splitter, canards, grade e faróis finos
  chassis.add(box(1.88, 0.05, 0.42, CARBON, 0, 0.09, 2.05));
  chassis.add(box(1.0, 0.16, 0.06, CARBON, 0, 0.4, 2.23));
  for (const side of [-1, 1]) {
    const canard = box(0.22, 0.022, 0.3, CARBON, side * 0.99, 0.33, 1.9);
    canard.rotation.z = side * 0.35;
    chassis.add(canard);
  }

  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfff6e2, emissive: 0xfff0c4, emissiveIntensity: 2.4, roughness: 0.18
  });
  for (const side of [-1, 1]) {
    const head = box(0.44, 0.07, 0.06, headMat, side * 0.56, 0.46, 2.12, false);
    head.rotation.x = -0.5;
    chassis.add(head);
    const drl = box(0.36, 0.022, 0.035, headMat, side * 0.56, 0.4, 2.16, false);
    drl.rotation.x = -0.5;
    chassis.add(drl);
  }

  // capô com entrada de ar
  const scoop = box(0.56, 0.05, 0.46, CARBON, 0, 0.93, 0.95);
  scoop.rotation.x = 0.1;
  chassis.add(scoop);

  // laterais: saias, entradas de ar e retrovisores
  for (const side of [-1, 1]) {
    chassis.add(box(0.09, 0.13, 1.66, CARBON, side * 0.95, 0.18, -0.02));

    const intake = box(0.04, 0.17, 0.46, CARBON, side * 0.98, 0.56, -0.74);
    chassis.add(intake);

    const stalk = box(0.035, 0.05, 0.1, CARBON, side * 0.98, 0.92, 0.58);
    chassis.add(stalk);
    chassis.add(box(0.17, 0.075, 0.1, paint, side * 1.02, 0.95, 0.54));
  }

  // traseira: aerofólio, lanternas em barra, difusor e escapes
  const wing = box(1.86, 0.06, 0.5, trim, 0, 1.16, -2.0);
  wing.rotation.x = -0.1;
  chassis.add(wing);
  chassis.add(box(1.86, 0.02, 0.12, CARBON, 0, 1.2, -2.16));
  for (const side of [-1, 1]) {
    chassis.add(box(0.045, 0.24, 0.5, trim, side * 0.94, 1.16, -2.0));
    const support = box(0.05, 0.32, 0.12, CARBON, side * 0.56, 0.95, -1.94);
    support.rotation.x = 0.24;
    chassis.add(support);
  }

  const tailMat = new THREE.MeshStandardMaterial({
    color: 0x5c0910, emissive: 0xff1b32, emissiveIntensity: 1.2, roughness: 0.32
  });
  chassis.add(box(1.4, 0.08, 0.05, tailMat, 0, 0.64, -2.28, false));
  for (const side of [-1, 1]) {
    chassis.add(box(0.13, 0.17, 0.05, tailMat, side * 0.64, 0.58, -2.28, false));
    const pipe = mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.16, 10), RIM);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(side * 0.32, 0.24, -2.27);
    chassis.add(pipe);
  }

  const diffuser = box(1.56, 0.12, 0.32, CARBON, 0, 0.08, -2.14);
  chassis.add(diffuser);
  for (const x of [-0.55, -0.18, 0.18, 0.55]) {
    chassis.add(box(0.028, 0.14, 0.34, CARBON, x, 0.1, -2.16));
  }

  const plateMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.5
  });
  const plate = mesh(new THREE.PlaneGeometry(0.42, 0.12), plateMat, false);
  plate.position.set(0, 0.36, -2.32);
  plate.rotation.y = Math.PI;
  chassis.add(plate);

  // antena tipo barbatana
  chassis.add(box(0.03, 0.07, 0.16, CARBON, 0, 1.43, -0.6));

  // chamas de nitro
  const flames = [];
  for (const side of [-1, 1]) {
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0x63dcff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false
    });
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.8, 8), flameMat);
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(side * 0.32, 0.24, -2.62);
    flame.visible = false;
    chassis.add(flame);
    flames.push(flame);
  }

  // adesivos numerados
  const decalMat = new THREE.MeshBasicMaterial({
    map: makeNumberTexture(number, color), transparent: true, depthWrite: false
  });
  for (const side of [-1, 1]) {
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), decalMat);
    decal.position.set(side * (bodyHalf + 0.006), 0.56, -0.12);
    decal.rotation.y = (side * Math.PI) / 2;
    chassis.add(decal);
  }
  const roofDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.52), decalMat);
  roofDecal.rotation.x = -Math.PI / 2;
  roofDecal.position.set(0, 1.415, -0.22);
  chassis.add(roofDecal);

  // rodas: pneu baixo, aro raiado, disco e pinça
  const wheelRadius = 0.38;
  const tireGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.34, 26, 1, false);
  tireGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.34, 10);
  hubGeo.rotateZ(Math.PI / 2);
  const ringGeo = new THREE.TorusGeometry(0.235, 0.028, 6, 22);
  ringGeo.rotateY(Math.PI / 2);
  const discGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.02, 16);
  discGeo.rotateZ(Math.PI / 2);
  const caliperGeo = new THREE.BoxGeometry(0.06, 0.12, 0.07);
  const spokeGeo = new THREE.BoxGeometry(0.045, 0.19, 0.05);
  spokeGeo.translate(0, 0.095, 0);

  // arcos de caixa de roda acompanham a carroceria (não giram com o pneu)
  const archGeo = new THREE.TorusGeometry(0.46, 0.07, 6, 16, Math.PI);

  const wheels = [];
  for (const [x, z, front] of [[-0.92, 1.36, true], [0.92, 1.36, true], [-0.92, -1.4, false], [0.92, -1.4, false]]) {
    const side = Math.sign(x);
    const pivot = new THREE.Group();
    pivot.position.set(x, wheelRadius, z);
    const spin = new THREE.Group();
    pivot.add(spin);

    const arch = mesh(archGeo, paint);
    arch.rotation.y = Math.PI / 2;
    arch.position.set(x * 1.13, wheelRadius, z);
    chassis.add(arch);

    spin.add(mesh(tireGeo, TIRE));
    spin.add(mesh(hubGeo, RIM, false));
    const disc = mesh(discGeo, DISC, false);
    disc.position.x = -side * 0.02;
    spin.add(disc);
    const ring = mesh(ringGeo, RIM, false);
    ring.position.x = side * 0.15;
    spin.add(ring);
    for (let i = 0; i < 6; i++) {
      const spoke = mesh(spokeGeo, RIM, false);
      spoke.rotation.x = (i / 6) * Math.PI * 2;
      spoke.position.x = side * 0.15;
      spin.add(spoke);
    }

    const caliper = mesh(caliperGeo, CALIPER, false);
    caliper.position.set(side * 0.02, 0.05, 0.13);
    pivot.add(caliper);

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
      tailMat.emissiveIntensity = on ? 4.4 : 1.2;
    }
  };
}
