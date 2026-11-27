import * as THREE from 'three';
import { CONFIG, PALETTE } from '../config.js';
import { makeGrassTexture, makeConcreteTexture, makeCrowdTexture, makeAdTexture, makeSkyTexture } from './textures.js';
import { makeRng } from '../utils/math.js';

const SUN_OFFSET = new THREE.Vector3(-70, 110, 55);

/** Monta céu, iluminação, cenário e arquibancadas. */
export class Environment {
  constructor(scene, renderer, track) {
    this.scene = scene;
    this.renderer = renderer;
    this.track = track;
    this.time = 0;
    this.exclusions = [];

    scene.fog = new THREE.Fog(PALETTE.fog, 180, 1050);
    this._buildSky();
    this._buildLights();
    this._buildEnvMap();
    this._buildGround();
    this._buildHills();
    this._buildGrandstands();
    this._buildPit();
    this._buildTrees();
    this._buildAdBoards();
    this._buildClouds();
    this.sunTarget = new THREE.Vector3();
  }

  _buildSky() {
    const texture = makeSkyTexture();
    texture.mapping = THREE.EquirectangularReflectionMapping;
    this.scene.background = texture;
    this.scene.backgroundIntensity = 1;
    this.skyTexture = texture;
  }

  _buildLights() {
    this.hemi = new THREE.HemisphereLight(0xcfe6ff, 0x55703f, 1.9);
    this.scene.add(this.hemi);

    const sun = new THREE.DirectionalLight(PALETTE.sun, 2.7);
    sun.position.copy(SUN_OFFSET);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 420;
    sun.shadow.camera.left = -95;
    sun.shadow.camera.right = 95;
    sun.shadow.camera.top = 95;
    sun.shadow.camera.bottom = -95;
    sun.shadow.bias = -0.0007;
    sun.shadow.normalBias = 0.035;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sun = sun;

    const rim = new THREE.DirectionalLight(0x9fd4ff, 0.55);
    rim.position.set(80, 40, -90);
    this.scene.add(rim);
  }

  _buildEnvMap() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromEquirectangular(this.skyTexture).texture;
    this.scene.environmentIntensity = 0.6;
    pmrem.dispose();
  }

  _buildGround() {
    const geo = new THREE.PlaneGeometry(1700, 1700, 1, 1);
    const mat = new THREE.MeshStandardMaterial({
      map: makeGrassTexture(),
      color: 0xdfe8d8,
      roughness: 1,
      metalness: 0
    });
    const ground = new THREE.Mesh(geo, mat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.06;
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.ground = ground;
  }

  _buildHills() {
    const rng = makeRng(9182);
    const geo = new THREE.ConeGeometry(1, 1, 7, 1);
    const mat = new THREE.MeshStandardMaterial({ color: 0x5f7f5e, roughness: 1, flatShading: true });
    const hills = new THREE.InstancedMesh(geo, mat, 22);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + rng() * 0.2;
      const r = 620 + rng() * 260;
      const h = 70 + rng() * 150;
      const w = 120 + rng() * 160;
      dummy.position.set(Math.cos(a) * r, h * 0.34, Math.sin(a) * r);
      dummy.scale.set(w, h, w * (0.7 + rng() * 0.6));
      dummy.rotation.y = rng() * Math.PI;
      dummy.updateMatrix();
      hills.setMatrixAt(i, dummy.matrix);
    }
    hills.instanceMatrix.needsUpdate = true;
    hills.frustumCulled = false;
    this.scene.add(hills);
  }

  _buildTrees() {
    const rng = makeRng(2024);
    const count = 250;
    const positions = [];
    let attempts = 0;
    while (positions.length < count && attempts < 4000) {
      attempts++;
      const x = (rng() - 0.5) * 980;
      const z = (rng() - 0.5) * 980;
      const near = this.track.nearest(x, z);
      if (Math.abs(near.lateral) < 17) continue;
      const blocked = this.exclusions.some((e) => (x - e.x) ** 2 + (z - e.z) ** 2 < e.r * e.r);
      if (blocked) continue;
      positions.push({ x, z, h: 3.4 + rng() * 4.6, w: 1.9 + rng() * 1.9, rot: rng() * Math.PI });
    }

    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.32, 1, 5);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x59402f, roughness: 1 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, positions.length);
    trunks.castShadow = true;

    const crownGeo = new THREE.ConeGeometry(1, 1, 7);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, positions.length * 3);
    crowns.castShadow = true;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let cIdx = 0;
    positions.forEach((tree, i) => {
      dummy.position.set(tree.x, tree.h * 0.5, tree.z);
      dummy.scale.set(1, tree.h, 1);
      dummy.rotation.set(0, tree.rot, 0);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      const layers = [
        { y: tree.h * 0.78, s: tree.w, h: tree.h * 0.9 },
        { y: tree.h * 0.98, s: tree.w * 0.72, h: tree.h * 0.62 },
        { y: tree.h * 1.1, s: tree.w * 0.44, h: tree.h * 0.42 }
      ];
      for (const layer of layers) {
        dummy.position.set(tree.x, layer.y, tree.z);
        dummy.scale.set(layer.s, layer.h, layer.s);
        dummy.rotation.set(0, tree.rot + cIdx * 0.7, 0);
        dummy.updateMatrix();
        crowns.setMatrixAt(cIdx, dummy.matrix);
        color.setHSL(0.27 + rng() * 0.06, 0.35 + rng() * 0.2, 0.19 + rng() * 0.12);
        crowns.setColorAt(cIdx, color);
        cIdx++;
      }
    });
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    crowns.instanceColor.needsUpdate = true;
    this.scene.add(trunks, crowns);
  }

  _buildGrandstands() {
    const concrete = new THREE.MeshStandardMaterial({ map: makeConcreteTexture(), color: 0xd7d9d5, roughness: 0.95 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x27303c, roughness: 0.55, metalness: 0.35 });
    const crowd = new THREE.MeshBasicMaterial({ map: makeCrowdTexture(), toneMapped: false });

    const spots = [
      { s: 26, side: 1, size: 1.0 },
      { s: 340, side: -1, size: 0.85 },
      { s: 880, side: 1, size: 0.8 }
    ];

    for (const spot of spots) {
      const frame = this.track.frameAtS(spot.s, this.track.wallOffset + 15);
      const group = new THREE.Group();
      group.position.copy(frame.pos);
      group.rotation.y = frame.heading;
      const L = 30 * spot.size;

      const base = new THREE.Mesh(new THREE.BoxGeometry(13, 1.2, L), concrete);
      base.position.set(0, 0.6, 0);
      base.castShadow = true;
      base.receiveShadow = true;
      group.add(base);

      for (let r = 0; r < 5; r++) {
        const tier = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.8, L), concrete);
        tier.position.set(-5 + r * 2.3, 1.1 + r * 0.85, 0);
        tier.castShadow = true;
        tier.receiveShadow = true;
        group.add(tier);

        const fans = new THREE.Mesh(new THREE.PlaneGeometry(L - 2, 1.5), crowd);
        fans.position.set(-6.2 + r * 2.3, 1.75 + r * 0.85, 0);
        fans.rotation.y = -Math.PI / 2;
        group.add(fans);
      }

      const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.8, 7.2, L), concrete);
      backWall.position.set(6.4, 4.4, 0);
      backWall.castShadow = true;
      group.add(backWall);

      const roof = new THREE.Mesh(new THREE.BoxGeometry(15.5, 0.35, L + 2), roofMat);
      roof.position.set(-0.6, 9.2, 0);
      roof.castShadow = true;
      group.add(roof);

      for (const z of [-L / 2 + 1, 0, L / 2 - 1]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.35, 8.2, 0.35), roofMat);
        strut.position.set(6.2, 5.2, z);
        strut.castShadow = true;
        group.add(strut);
      }

      const ad = new THREE.Mesh(
        new THREE.PlaneGeometry(L, 1.7),
        new THREE.MeshStandardMaterial({ map: makeAdTexture('ARQUIBANCADA TURBO', '#0a0f18', '#e9f3ff'), roughness: 0.8 })
      );
      ad.position.set(-6.6, 3.4, 0);
      ad.rotation.y = -Math.PI / 2;
      group.add(ad);

      this.scene.add(group);
      this.exclusions.push({ x: frame.pos.x, z: frame.pos.z, r: 34 });
    }
    this.darkMat = new THREE.MeshStandardMaterial({ color: 0x141a24, roughness: 0.8 });
  }

  _buildPit() {
    const frame = this.track.frameAtS(this.track.length - 55, -this.track.wallOffset - 44);
    const group = new THREE.Group();
    group.position.copy(frame.pos);
    group.rotation.y = frame.heading;
    this.scene.add(group);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0xdfe4e9, roughness: 0.8 });
    const building = new THREE.Mesh(new THREE.BoxGeometry(12, 7, 62), wallMat);
    building.position.set(0, 3.5, 0);
    building.castShadow = true;
    building.receiveShadow = true;
    group.add(building);

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(15, 0.5, 64),
      new THREE.MeshStandardMaterial({ color: 0x2a3442, roughness: 0.6, metalness: 0.3 })
    );
    roof.position.set(-1.5, 7.2, 0);
    roof.castShadow = true;
    group.add(roof);

    const doorMat = new THREE.MeshStandardMaterial({ color: 0x141a23, roughness: 0.45, metalness: 0.4 });
    for (let i = 0; i < 6; i++) {
      const door = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 4.4), doorMat);
      door.position.set(6.02, 2.4, -24 + i * 9.6);
      door.rotation.y = Math.PI / 2;
      group.add(door);
      const stripe = new THREE.Mesh(
        new THREE.PlaneGeometry(6.5, 0.3),
        new THREE.MeshBasicMaterial({ color: i % 2 ? 0xff6b2c : 0x56e1ff, toneMapped: false })
      );
      stripe.position.set(6.03, 4.72, -24 + i * 9.6);
      stripe.rotation.y = Math.PI / 2;
      group.add(stripe);
    }

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 2.6),
      new THREE.MeshStandardMaterial({ map: makeAdTexture('PIT LANE', '#0b1220', '#ffffff', '#56e1ff'), roughness: 0.7 })
    );
    sign.position.set(6.05, 6.2, 0);
    sign.rotation.y = Math.PI / 2;
    group.add(sign);
    this.exclusions.push({ x: frame.pos.x, z: frame.pos.z, r: 44 });
  }

  _buildAdBoards() {
    const texts = ['TURBO', 'NITRO', 'ASFALTO ZERO', 'VELOCIDADE', 'GP TURBO', 'MOTOR V8'];
    const colors = ['#ff6b2c', '#56e1ff', '#ffd23f', '#b8ff5c'];
    const placements = [40, 130, 250, 430, 560, 700, 820, 980, 1120];
    const geo = new THREE.PlaneGeometry(9, 2.1);
    placements.forEach((s, i) => {
      const side = i % 2 === 0 ? 1 : -1;
      const frame = this.track.frameAtS(s, side * (this.track.wallOffset + 3.2));
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({
          map: makeAdTexture(texts[i % texts.length], '#0a1018', colors[i % colors.length]),
          roughness: 0.75,
          side: THREE.DoubleSide
        })
      );
      mesh.position.copy(frame.pos);
      mesh.position.y = 1.9;
      mesh.rotation.y = frame.heading - Math.PI / 2 * side;
      this.scene.add(mesh);

      const postGeo = new THREE.BoxGeometry(0.14, 1.1, 0.14);
      for (const off of [-3.4, 3.4]) {
        const post = new THREE.Mesh(postGeo, this.darkMat);
        post.position.copy(frame.pos);
        post.position.addScaledVector(frame.tangent, off);
        post.position.y = 0.55;
        this.scene.add(post);
      }
    });
  }

  _buildClouds() {
    const rng = makeRng(555);
    const geo = new THREE.SphereGeometry(1, 10, 7);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.82 });
    const group = new THREE.Group();
    for (let i = 0; i < 16; i++) {
      const cloud = new THREE.Mesh(geo, mat);
      const a = rng() * Math.PI * 2;
      const r = 300 + rng() * 700;
      cloud.position.set(Math.cos(a) * r, 110 + rng() * 90, Math.sin(a) * r);
      cloud.scale.set(38 + rng() * 46, 9 + rng() * 7, 26 + rng() * 30);
      group.add(cloud);
    }
    this.scene.add(group);
    this.clouds = group;
  }

  setShadows(enabled) {
    this.sun.castShadow = enabled;
    this.renderer.shadowMap.enabled = enabled;
    this.renderer.shadowMap.needsUpdate = true;
  }

  update(dt, focusPos) {
    this.time += dt;
    if (focusPos) {
      this.sunTarget.copy(focusPos);
      this.sun.position.copy(focusPos).add(SUN_OFFSET);
      this.sun.target.position.copy(focusPos);
      this.sun.target.updateMatrixWorld();
    }
    this.clouds.rotation.y += dt * 0.0035;
  }
}
