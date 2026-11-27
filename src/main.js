import * as THREE from 'three';
import { CONFIG } from './config.js';
import { Track } from './world/track.js';
import { Environment } from './world/environment.js';
import { buildField, disposeField } from './entities/field.js';
import { DemoDirector } from './systems/demo.js';
import { Effects } from './systems/effects.js';
import { Input } from './systems/input.js';
import { AudioSystem } from './audio/audio.js';
import { ChaseCamera } from './systems/camera.js';
import { Race } from './systems/race.js';
import { resolveCarCollisions } from './systems/collisions.js';
import { HUD } from './ui/hud.js';
import { Screens } from './ui/screens.js';
import { clamp, formatTime } from './utils/math.js';

const ZERO_INPUT = { throttle: 0, brake: 0, steer: 0, handbrake: false, boost: false };

class Game {
  constructor() {
    this.canvas = document.getElementById('scene');
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, CONFIG.quality.pixelRatio));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = CONFIG.quality.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.4, 2400);
    this.camera.position.set(0, 4, -14);

    this.track = new Track(this.scene);
    this.environment = new Environment(this.scene, this.renderer, this.track);
    this.effects = new Effects(this.scene);
    this.audio = new AudioSystem();
    this.input = new Input();
    this.hud = new HUD(this.track);
    this.cameraRig = new ChaseCamera(this.camera);

    this.state = 'boot';
    this.selectedCar = 0;
    this.lastTs = performance.now();
    this.time = 0;
    this.finishElapsed = 0;
    this.resultsShown = false;
    this.resetCooldown = 0;
    this.demo = false;
    this.demoAis = [];
    this.demoRace = 0;
    this.demoResetTimer = 0;
    this.demoFocus = null;
    this.demoDirector = new DemoDirector(this);

    this.screens = new Screens({
      onStart: () => this.startRace(),
      onResume: () => this.togglePause(),
      onPause: () => this.togglePause(),
      onRestart: () => this.startRace(),
      onQuit: () => this.toMenu(),
      onSelectCar: (index) => this.previewCar(index),
      onToggle: (key, value) => this.applyToggle(key, value)
    });

    this._buildCars(0);
    this._setRivalsVisible(false);
    this._bind();
    this.cameraRig.snap(this.player);
    this.cameraRig.orbit(0, this.player);

    window.addEventListener('resize', () => this._resize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'racing') this.togglePause();
    });

    this.screens.show('loading');
    this.hud.el.countdown.textContent = '';

    requestAnimationFrame((ts) => {
      this.lastTs = ts;
      this.screens.show('menu');
      this.state = 'menu';
      this.demoDirector.start();
      this._frame(ts);
    });
  }

  /* ---------------- construção ---------------- */
  _buildCars(selected) {
    disposeField(this.scene, this.cars);
    const { cars, ais, player } = buildField({
      scene: this.scene,
      track: this.track,
      selected
    });
    this.cars = cars;
    this.ais = ais;
    this.player = player;

    this.race = new Race({
      track: this.track,
      cars: this.cars,
      player: this.player,
      callbacks: {
        onPrepare: () => this.track.setStartLights('red'),
        onCountdown: (n) => {
          this.hud.countdown(n);
          this.audio.countdown(n);
        },
        onGo: () => this._onGo(),
        onLapStart: () => {},
        onLap: (car, time, isBest) => this._onLap(car, time, isBest),
        onFinalLap: () => this._onFinalLap(),
        onFinish: (car) => this._onFinish(car),
        onWrongWay: (active) => this._onWrongWay(active)
      }
    });
    this.track.setStartLights('off');
  }

  _setRivalsVisible(visible) {
    for (const car of this.cars) {
      if (!car.isPlayer) car.model.group.visible = visible;
    }
  }

  _bind() {
    this.input.on('pause', () => this.togglePause());
    this.input.on('camera', () => this.toggleCamera());
    this.input.on('reset', () => this.resetPlayer());
    this.input.on('music', () => this.screens.setToggle('music', !this.screens.toggles.music));
    this.input.on('enter', () => {
      if (this.state === 'menu') this.startRace();
      else if (this.state === 'results') this.startRace();
    });

    const unlock = () => this.audio.init();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    window.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) this.audio.click();
    });
  }

  _resize() {
    const pr = CONFIG.quality.shadows ? Math.min(window.devicePixelRatio || 1, CONFIG.quality.pixelRatio) : 1;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
  }

  /* ---------------- fluxo do jogo ---------------- */
  previewCar(index) {
    if (this.state !== 'menu') return;
    this.selectedCar = index;
    this.audio.click();
    this.demoDirector.start();
  }

  startRace() {
    this.demo = false;
    this.demoAis = [];
    this.demoResetTimer = 0;
    this.demoFocus = null;
    this.screens.setDemo(false);
    this.audio.init();
    this.audio.resume();
    this.audio.setPaused(false);
    this.audio.startEngine();
    this._buildCars(this.selectedCar);
    this._setRivalsVisible(true);
    this.effects.reset();
    this.track.setStartLights('red');
    this.race.start();
    this.state = 'countdown';
    this.hud.update(0, this.race, this.player);
    this.cameraRig.snapChase(this.player);
    this.finishElapsed = 0;
    this.resultsShown = false;
    this.resetCooldown = 0;
    this.input.clear();
    this.screens.show(null);
    this.hud.show();
    document.getElementById('touch').classList.toggle('is-hidden', !this.input.isTouch);
    this.hud.el.message.classList.remove('show');
    this.hud.el.countdown.textContent = '';
    this.audio.setRacing(true);
  }

  toMenu() {
    this.state = 'menu';
    this.audio.setRacing(false);
    this.audio.setPaused(false);
    this.track.setStartLights('off');
    this.hud.hide();
    document.getElementById('touch').classList.add('is-hidden');
    this.hud.el.message.classList.remove('show');
    this.screens.show('menu');
    this.demoDirector.start();
  }

  togglePause() {
    if (this.state === 'racing') {
      this.state = 'paused';
      this.screens.show('pause');
      this.audio.setPaused(true);
      this.input.clear();
    } else if (this.state === 'paused') {
      this.state = 'racing';
      this.screens.show(null);
      this.audio.setPaused(false);
      this.audio.setRacing(true);
      this.input.clear();
    } else if (this.state === 'countdown') {
      this.audio.setPaused(true);
      this.state = 'paused-countdown';
      this.screens.show('pause');
    } else if (this.state === 'paused-countdown') {
      this.audio.setPaused(false);
      this.audio.setRacing(true);
      this.state = 'countdown';
      this.screens.show(null);
    }
  }

  toggleCamera() {
    if (this.state !== 'racing' && this.state !== 'countdown') return;
    this.cameraRig.toggleMode();
    this.hud.showMessage(this.cameraRig.mode === 0 ? 'CÂMERA · PERSEGUIÇÃO' : 'CÂMERA · CAPÔ', 1.2);
  }

  applyToggle(key, value) {
    if (key === 'music') this.audio.setMusicEnabled(value);
    else if (key === 'sfx') this.audio.setSfxEnabled(value);
    else if (key === 'quality') {
      CONFIG.quality.shadows = value;
      this.renderer.shadowMap.enabled = value;
      this.environment.setShadows(value);
      this.scene.traverse((obj) => {
        if (!obj.material) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) m.needsUpdate = true;
      });
      this._resize();
    }
  }

  resetPlayer() {
    if (this.state !== 'racing' || this.resetCooldown > 0) return;
    const p = this.player;
    const near = this.track.nearest(p.pos.x, p.pos.z);
    const frame = this.track.frameAtS(near.s, clamp(near.lateral, -3, 3));
    p.pos.copy(frame.pos);
    p.heading = frame.heading;
    p.vx = 0;
    p.vz = 0;
    p.speed = 0;
    p.slip = 0;
    p.nitro = Math.max(p.nitro, 0.35);
    p.updateTransform();
    p.s = this.track.nearest(p.pos.x, p.pos.z).s;
    this.race.prevS.set(p, p.s);
    this.resetCooldown = 2;
    this.cameraRig.enterChase();
    this.hud.showMessage('CARRO REPOSICIONADO', 1.2);
  }

  /* ---------------- eventos de corrida ---------------- */
  _onGo() {
    if (this.demo) return;
    this.state = 'racing';
    this.audio.setRacing(true);
    this.track.setStartLights('green');
    this.cameraRig.enterChase();
    clearTimeout(this.lightsTimer);
    this.lightsTimer = setTimeout(() => this.track.setStartLights('off'), 2600);
  }

  _onLap(car, lapTime, isBest) {
    if (this.demo || !car.isPlayer) return;
    const lap = Math.min(car.lap, this.race.laps);
    if (isBest) {
      this.hud.showMessage(`<span class="accent">MELHOR VOLTA</span> · ${formatTime(lapTime)}`, 2.4);
      this.audio.bestLapChime();
    } else {
      this.hud.showMessage(`VOLTA ${lap} · ${formatTime(lapTime)}`, 2);
      this.audio.lapChime();
    }
    this.cameraRig.addShake(0.12);
  }

  _onFinalLap() {
    if (this.demo) return;
    this.hud.showMessage('<span class="accent">ÚLTIMA VOLTA!</span>', 2.4);
    this.audio.bestLapChime();
  }

  _onFinish(car) {
    if (this.demo) return;
    if (!car.isPlayer) {
      this.hud.showMessage(`<span class="accent">${car.name}</span> cruzou a linha`, 1.6);
      return;
    }
    this.state = 'finished';
    this.finishElapsed = 0;
    this.resultsShown = false;
    this.audio.setRacing(false);
    this.audio.setPaused(false);
    this.audio.lapChime();
    this.hud.showMessage('<span class="accent">BANDEIRADA!</span>', 2.2);
    this.cameraRig.beginOrbit(this.player);
    this.cameraRig.addShake(0.25);
  }

  _onWrongWay(active) {
    if (this.demo) return;
    if (active) this.hud.showMessage('SENTIDO ERRADO!', 2);
    else this.hud.el.message.classList.remove('show');
  }

  /* ---------------- loop ---------------- */
  _frame(ts) {
    requestAnimationFrame((t) => this._frame(t));
    const dt = Math.min(0.05, Math.max(0, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    if (dt <= 0) return;
    this.time += dt;
    this.resetCooldown = Math.max(0, this.resetCooldown - dt);

    if (this.state === 'countdown') {
      const input = this.input.update(dt);
      this.race.update(dt);
      if (this.state === 'countdown') {
        this.player.rpm = 0.18 + input.throttle * 0.72;
        this.audio.update(dt, this.player, input);
        this.hud.update(dt, this.race, this.player);
        this.cameraRig.update(dt, this.player, false);
        for (const car of this.cars) car.syncVisual(dt, null);
      }
    } else if (this.state === 'racing') {
      this._updateRace(dt);
    } else if (this.state === 'finished') {
      this.finishElapsed += dt;
      this.cameraRig.orbit(dt, this.player, true);
      if (this.finishElapsed > 1.5 && !this.resultsShown) {
        this.resultsShown = true;
        this.hud.hide();
        document.getElementById('touch').classList.add('is-hidden');
        this.screens.showResults(this.race);
        this.state = 'results';
      }
    } else if (this.state === 'menu') {
      if (this.demo) this.demoDirector.update(dt);
      else this.cameraRig.orbit(dt, this.player, false, 1.15, 2.2);
    } else if (this.state === 'results') {
      this.cameraRig.orbit(dt, this.player, true);
    }

    if (this.state !== 'paused' && this.state !== 'paused-countdown') {
      this.effects.update(dt);
      this.environment.update(dt, this.player.pos);
    }

    this.renderer.render(this.scene, this.camera);
  }

  _updateRace(dt) {
    const playerInput = this.player.finished ? ZERO_INPUT : this.input.update(dt);
    const aiInputs = this.ais.map((ai) => ai.computeInput(dt, this.cars, this.player));
    const steps = clamp(Math.ceil(dt / CONFIG.physics.substep), 1, 5);
    const sub = dt / steps;

    for (let step = 0; step < steps; step++) {
      this.player.step(sub, playerInput, this.track);
      for (let i = 0; i < this.ais.length; i++) {
        this.ais[i].vehicle.step(sub, aiInputs[i], this.track);
      }
      resolveCarCollisions(this.cars);
    }

    this.race.update(dt);

    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      const input = car.isPlayer ? playerInput : aiInputs[i - 1];
      car.syncVisual(dt, input || null);
      if (car.impact > 0.7) {
        const near = car.pos.distanceTo(this.player.pos);
        this.effects.impact(car.pos, clamp(car.impact / 12, 0.2, 1.2));
        if (car.isPlayer || near < 55) {
          this.audio.crash(clamp(car.impact / 14, 0.22, 1) * (car.isPlayer ? 1 : 0.45));
        }
        if (car.isPlayer) {
          this.cameraRig.addShake(clamp(car.impact / 9, 0, 1));
          this.hud.flashDamage();
        }
        car.impact = 0;
      }
      this.effects.updateVehicle(car, input, dt);
    }

    if (this.state === 'racing') {
      this.audio.update(dt, this.player, playerInput);
      this.hud.update(dt, this.race, this.player);
      this.cameraRig.update(dt, this.player, this.player.boosting);
    }
  }
}

function boot() {
  try {
    window.game = new Game();
  } catch (err) {
    console.error(err);
    const loading = document.getElementById('screenLoading');
    if (loading) {
      loading.innerHTML = `<div class="logo-small">ASFALTO<span>ZERO</span></div>
        <p class="loading-text" style="color:#ff8f6b">Não foi possível iniciar o WebGL.<br>${err.message}</p>`;
    }
  }
}

boot();
