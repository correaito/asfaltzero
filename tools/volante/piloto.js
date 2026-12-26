function phase(game) {
  if (game.state === 'paused-countdown') return 'paused';
  if (game.state === 'countdown') return 'racing';
  return game.state;
}

// Só o P1 recebe o volante. O teclado, o toque e o gamepad continuam
// passando por Input.update, inclusive a zona morta e a suavização.
export function pilot(game) {
  const { input, screens } = game;
  const update = input.update;
  let held;
  input.update = function (dt) {
    const local = update.call(this, dt);
    if (held && phase(game) === 'racing') {
      const { axes, buttons } = held;
      if (Math.abs(local.steer) < 0.02) local.steer = axes[0];
      local.throttle = Math.max(local.throttle, buttons[7]);
      local.brake = Math.max(local.brake, buttons[6]);
      local.handbrake ||= buttons[1] > 0.5;
      local.boost ||= buttons[5] > 0.5;
    }
    return local;
  };

  return {
    drive(value) {
      if (phase(game) === 'racing') held = value;
    },
    action(key) {
      const mode = phase(game);
      if (mode === 'menu' && key === 'car') screens.selectCar((screens.selected + 1) % screens.cards.length);
      if (mode === 'menu' && key === 'start') game.startRace();
      if (mode === 'results' && key === 'again') game.startRace();
      if (mode === 'racing' && key === 'camera') game.toggleCamera();
      if (mode === 'racing' && key === 'reset') game.resetPlayer();
      if (mode === 'racing' && key === 'pause') game.togglePause();
      if (mode === 'paused' && key === 'resume') game.togglePause();
      if ((mode === 'paused' || mode === 'results') && key === 'menu') game.toMenu();
      if (mode !== phase(game)) held = null;
    },
    view() {
      const mode = phase(game);
      if (mode !== 'racing') held = null;
      const p = game.player;
      if (mode === 'menu') return { mode, car: p.preset.name };
      return {
        mode, speed: Math.round(Math.abs(p.speed) * 3.6), gear: p.speed < -0.5 ? 'R' : p.gear || 'N',
        lap: Math.max(1, p.lap), laps: game.race.laps, place: p.place, nitro: Math.round(100 * p.nitro)
      };
    },
    release() {
      held = null;
      input.update = update;
      if (phase(game) === 'racing') game.togglePause();
    }
  };
}
