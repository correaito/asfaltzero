import { clamp, damp } from '../utils/math.js';

const KEY_MAP = {
  KeyW: 'throttle', ArrowUp: 'throttle',
  KeyS: 'brake', ArrowDown: 'brake',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  Space: 'handbrake',
  ShiftLeft: 'boost', ShiftRight: 'boost'
};

export class Input {
  constructor() {
    this.keys = new Set();
    this.steer = 0;
    this.throttle = 0;
    this.brake = 0;
    this.handbrake = false;
    this.boost = false;
    this.touch = { left: false, right: false, gas: false, brake: false, nitro: false };
    this.listeners = new Map();
    this.gamepadIndex = null;
    this.isTouch = window.matchMedia('(pointer: coarse)').matches;

    window.addEventListener('keydown', (e) => this._onKey(e, true));
    window.addEventListener('keyup', (e) => this._onKey(e, false));
    window.addEventListener('blur', () => this.keys.clear());
    this._bindTouch();
  }

  on(action, fn) {
    if (!this.listeners.has(action)) this.listeners.set(action, []);
    this.listeners.get(action).push(fn);
  }

  _emit(action) {
    for (const fn of this.listeners.get(action) || []) fn();
  }

  _onKey(e, down) {
    const code = e.code;
    if (KEY_MAP[code]) {
      e.preventDefault();
      if (down) this.keys.add(code);
      else this.keys.delete(code);
      return;
    }
    if (!down) return;
    if (code === 'KeyR') this._emit('reset');
    else if (code === 'KeyC') this._emit('camera');
    else if (code === 'Escape' || code === 'KeyP') this._emit('pause');
    else if (code === 'KeyM') this._emit('music');
    else if (code === 'Enter') this._emit('enter');
  }

  _bindTouch() {
    document.querySelectorAll('[data-touch]').forEach((el) => {
      const key = el.dataset.touch;
      const set = (value) => {
        this.touch[key] = value;
        el.classList.toggle('press', value);
      };
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); set(true); el.setPointerCapture(e.pointerId); });
      el.addEventListener('pointerup', () => set(false));
      el.addEventListener('pointercancel', () => set(false));
      el.addEventListener('pointerleave', () => set(false));
    });
    window.addEventListener('gamepadconnected', (e) => { this.gamepadIndex = e.gamepad.index; });
    window.addEventListener('gamepaddisconnected', () => { this.gamepadIndex = null; });
  }

  update(dt) {
    let steerTarget = 0;
    let throttle = 0;
    let brake = 0;
    let handbrake = false;
    let boost = false;

    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steerTarget -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steerTarget += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle = 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) brake = 1;
    if (this.keys.has('Space')) handbrake = true;
    if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) boost = true;

    if (this.touch.left) steerTarget -= 1;
    if (this.touch.right) steerTarget += 1;
    if (this.touch.gas) throttle = 1;
    if (this.touch.brake) brake = 1;
    if (this.touch.nitro) boost = true;

    const pad = this.gamepadIndex !== null ? navigator.getGamepads?.()[this.gamepadIndex] : null;
    if (pad) {
      const axis = pad.axes[0] || 0;
      if (Math.abs(axis) > 0.14) steerTarget = axis;
      const rt = pad.buttons[7]?.value || 0;
      const lt = pad.buttons[6]?.value || 0;
      if (rt > 0.04) throttle = Math.max(throttle, rt);
      if (lt > 0.04) brake = Math.max(brake, lt);
      if (pad.buttons[0]?.pressed) throttle = Math.max(throttle, 1);
      if (pad.buttons[1]?.pressed || pad.buttons[2]?.pressed) handbrake = true;
      if (pad.buttons[5]?.pressed) boost = true;
    }

    const steerSpeed = Math.abs(steerTarget) > 0.01 ? 12 : 18;
    this.steer = damp(this.steer, clamp(steerTarget, -1, 1), steerSpeed, dt);
    this.throttle = damp(this.throttle, throttle, 14, dt);
    this.brake = damp(this.brake, brake, 18, dt);
    this.handbrake = handbrake;
    this.boost = boost;
    return this.state;
  }

  get state() {
    return {
      throttle: this.throttle,
      brake: this.brake,
      steer: this.steer,
      handbrake: this.handbrake,
      boost: this.boost
    };
  }

  clear() {
    this.keys.clear();
    this.throttle = 0;
    this.brake = 0;
    this.steer = 0;
    this.handbrake = false;
    this.boost = false;
    for (const key of Object.keys(this.touch)) this.touch[key] = false;
  }
}
