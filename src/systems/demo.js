import { AIDriver } from '../entities/aiDriver.js';
import { resolveCarCollisions } from './collisions.js';
import { CONFIG } from '../config.js';
import { clamp } from '../utils/math.js';

/**
 * Demonstração do menu: o computador corre sozinho, com as seis IA no grid,
 * e encadeia novas partidas assim que a prova termina.
 */
export class DemoDirector {
  constructor(game) {
    this.game = game;
  }

  start() {
    const game = this.game;
    if (game.state !== 'menu') return;

    game.demo = true;
    game.demoRace += 1;
    game.demoResetTimer = 0;
    game._buildCars(game.selectedCar);
    game._setRivalsVisible(true);

    const seed = CONFIG.demo.seed + game.demoRace * 13;
    game.demoAis = game.cars.map((car, i) =>
      car.isPlayer
        ? new AIDriver(car, game.track, { skill: 0.995, seed })
        : game.ais[i - 1]
    );
    game.demoFocus = game.player;

    game.race.laps = CONFIG.demo.laps;
    game.race.start();
    game.race.phase = 'running';
    game.race.countdown = 0;

    game.effects.reset();
    game.track.setStartLights('green');
    clearTimeout(game.lightsTimer);
    game.lightsTimer = setTimeout(() => game.track.setStartLights('off'), 2200);

    game.hud.hide();
    game.hud.el.message.classList.remove('show');
    game.hud.el.countdown.textContent = '';
    document.getElementById('touch').classList.add('is-hidden');
    game.cameraRig.enterChase();
    game.cameraRig.snapChase(game.demoFocus);
    game.screens.setDemo(true, game.demoRace);
    game.input.clear();
  }

  update(dt) {
    const game = this.game;
    const inputs = game.demoAis.map((ai) => ai.computeInput(dt, game.cars, game.player));
    const steps = clamp(Math.ceil(dt / CONFIG.physics.substep), 1, 5);
    const sub = dt / steps;

    for (let step = 0; step < steps; step++) {
      for (let i = 0; i < game.cars.length; i++) {
        game.cars[i].step(sub, inputs[i], game.track);
      }
      resolveCarCollisions(game.cars);
    }

    game.race.update(dt);

    for (let i = 0; i < game.cars.length; i++) {
      const car = game.cars[i];
      car.syncVisual(dt, inputs[i]);
      if (car.impact > 1.1) {
        game.effects.impact(car.pos, clamp(car.impact / 12, 0.2, 1.2));
      }
      car.impact = 0;
      game.effects.updateVehicle(car, inputs[i], dt);
    }

    game.cameraRig.update(dt, game.demoFocus || game.player, false);
    this._tickRestart(dt);
  }

  _tickRestart(dt) {
    const game = this.game;
    if (game.demoResetTimer > 0) {
      game.demoResetTimer -= dt;
      if (game.demoResetTimer <= 0) this.start();
      return;
    }
    if (game.race.finishOrder.length >= game.cars.length || game.race.time > 150) {
      game.demoResetTimer = CONFIG.demo.restartDelay;
    }
  }
}
