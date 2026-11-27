import { CONFIG } from '../config.js';
import { clamp, formatTime, formatGap } from '../utils/math.js';

const GAUGE_MAX = 320;
const CX = 110;
const CY = 96;
const R = 76;
const START_ANGLE = -120;
const SWEEP = 240;

export class HUD {
  constructor(track) {
    this.track = track;
    const $ = (id) => document.getElementById(id);
    this.el = {
      hud: $('hud'),
      lapNow: $('lapNow'),
      lapTotal: $('lapTotal'),
      raceTime: $('raceTime'),
      bestLap: $('bestLap'),
      posNow: $('posNow'),
      posTotal: $('posTotal'),
      standings: $('standings'),
      message: $('message'),
      countdown: $('countdown'),
      speed: $('speedValue'),
      needle: $('needleGroup'),
      gear: $('gearValue'),
      nitroFill: $('nitroFill'),
      nitroPct: $('nitroPct'),
      speedlines: $('speedlines'),
      damage: $('damage'),
      minimap: $('minimap')
    };
    this.messageTime = 0;
    this.standingsKey = '';
    this.mapCtx = this.el.minimap.getContext('2d');
    this.time = 0;
    this._buildGauge();
    this._buildMinimap();
    this.el.lapTotal.textContent = String(CONFIG.race.laps);
  }

  show() { this.el.hud.classList.remove('is-hidden'); }
  hide() { this.el.hud.classList.add('is-hidden'); }

  _buildGauge() {
    const pt = (angleDeg, radius) => {
      const a = (angleDeg * Math.PI) / 180;
      return [CX + Math.sin(a) * radius, CY - Math.cos(a) * radius];
    };
    const [x1, y1] = pt(START_ANGLE, R);
    const [x2, y2] = pt(START_ANGLE + SWEEP, R);
    const d = `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${R} ${R} 0 1 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
    const bg = document.getElementById('gaugeArcBg');
    const fill = document.getElementById('gaugeArcFill');
    bg.setAttribute('d', d);
    fill.setAttribute('d', d);
    this.arcLength = 2 * Math.PI * R * (SWEEP / 360);
    fill.style.strokeDasharray = String(this.arcLength);
    fill.style.strokeDashoffset = String(this.arcLength);
    this.gaugeFill = fill;

    const ticks = document.getElementById('gaugeTicks');
    const ns = 'http://www.w3.org/2000/svg';
    for (let v = 0; v <= GAUGE_MAX; v += 20) {
      const angle = START_ANGLE + (v / GAUGE_MAX) * SWEEP;
      const major = v % 40 === 0;
      const [tx1, ty1] = pt(angle, major ? 64 : 68);
      const [tx2, ty2] = pt(angle, 74);
      const line = document.createElementNS(ns, 'line');
      line.setAttribute('x1', tx1.toFixed(1));
      line.setAttribute('y1', ty1.toFixed(1));
      line.setAttribute('x2', tx2.toFixed(1));
      line.setAttribute('y2', ty2.toFixed(1));
      line.setAttribute('class', major ? 'gauge-tick major' : 'gauge-tick');
      ticks.appendChild(line);
      if (major) {
        const [lx, ly] = pt(angle, 52);
        const text = document.createElementNS(ns, 'text');
        text.setAttribute('x', lx.toFixed(1));
        text.setAttribute('y', (ly + 3).toFixed(1));
        text.setAttribute('class', 'gauge-label');
        text.textContent = String(v);
        ticks.appendChild(text);
      }
    }
  }

  _buildMinimap() {
    const size = 220;
    this.mapCanvas = document.createElement('canvas');
    this.mapCanvas.width = size;
    this.mapCanvas.height = size;
    const ctx = this.mapCanvas.getContext('2d');
    const b = this.track.bounds;
    const pad = 18;
    const w = b.maxX - b.minX;
    const h = b.maxZ - b.minZ;
    const scale = Math.min((size - pad * 2) / w, (size - pad * 2) / h);
    const ox = (size - w * scale) / 2 - b.minX * scale;
    const oy = (size - h * scale) / 2 - b.minZ * scale;
    this.mapScale = scale;
    this.mapX = (x) => x * scale + ox;
    this.mapY = (z) => z * scale + oy;

    const pts = this.track.samples.filter((_, i) => i % 4 === 0).map((s) => [this.mapX(s.p.x), this.mapY(s.p.z)]);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
    ctx.strokeStyle = 'rgba(210, 232, 255, 0.16)';
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(86, 225, 255, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    const start = this.track.samples[0].p;
    ctx.fillStyle = '#ff6b2c';
    ctx.beginPath();
    ctx.arc(this.mapX(start.x), this.mapY(start.z), 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  showMessage(html, seconds = 2.2) {
    this.el.message.innerHTML = html;
    this.el.message.classList.remove('show');
    void this.el.message.offsetWidth;
    this.el.message.classList.add('show');
    this.messageTime = seconds;
  }

  countdown(value) {
    const el = this.el.countdown;
    el.textContent = value > 0 ? String(value) : 'GO!';
    el.classList.remove('tick', 'go');
    void el.offsetWidth;
    el.classList.add(value > 0 ? 'tick' : 'go');
  }

  flashDamage() {
    this.el.damage.classList.add('hit');
    clearTimeout(this.damageTimer);
    this.damageTimer = setTimeout(() => this.el.damage.classList.remove('hit'), 150);
  }

  update(dt, race, player) {
    this.time += dt;
    const kmh = Math.abs(player.speed) * 3.6;
    const ratio = clamp(kmh / GAUGE_MAX, 0, 1);
    this.el.speed.textContent = String(Math.round(kmh));
    const angle = START_ANGLE + ratio * SWEEP;
    this.el.needle.setAttribute('transform', `rotate(${angle.toFixed(2)} ${CX} ${CY})`);
    this.gaugeFill.style.strokeDashoffset = String(this.arcLength * (1 - ratio));

    this.el.gear.textContent = player.gear === 0 ? 'N' : String(player.gear);

    const nitro = clamp(player.nitro, 0, 1);
    this.el.nitroFill.style.width = `${(nitro * 100).toFixed(1)}%`;
    this.el.nitroFill.classList.toggle('empty', nitro < 0.22);
    this.el.nitroPct.textContent = `${Math.round(nitro * 100)}%`;

    this.el.lapNow.textContent = String(clamp(player.lap || 1, 1, race.laps));
    if (this._totalLaps !== race.laps) {
      this._totalLaps = race.laps;
      this.el.lapTotal.textContent = String(race.laps);
    }
    this.el.raceTime.textContent = formatTime(race.time);
    this.el.bestLap.textContent = Number.isFinite(player.bestLap) ? formatTime(player.bestLap) : '--:--.---';
    this.el.posNow.textContent = String(player.place);
    this.el.posTotal.textContent = `/ ${race.cars.length}`;

    const speedOpacity = Math.max(0, (ratio - 0.52) * 1.5) + (player.boosting ? 0.15 : 0);
    this.el.speedlines.style.opacity = speedOpacity.toFixed(3);
    this.el.speedlines.style.transform = `rotate(${(this.time * 4) % 8}deg)`;

    if (this.messageTime > 0) {
      this.messageTime -= dt;
      if (this.messageTime <= 0) this.el.message.classList.remove('show');
    }

    this._updateStandings(race, player);
    this._drawMap(race.cars, player);
  }

  _updateStandings(race, player) {
    const order = race.standings;
    const leader = order[0];
    const gapOf = (car, i) => (i === 0 ? 0 : (leader.progress - car.progress) / 38);
    const key = order.map((c, i) => `${c.name}:${c.place}:${Math.round(gapOf(c, i) * 10)}`).join('|');
    if (key === this.standingsKey) return;
    this.standingsKey = key;
    this.el.standings.innerHTML = order.map((car, i) => {
      const gap = i === 0 ? '' : formatGap(gapOf(car, i));
      const color = `#${car.color.toString(16).padStart(6, '0')}`;
      return `<div class="st-row${car === player ? ' me' : ''}">
        <span class="st-pos">${i + 1}</span>
        <span class="swatch" style="background:${color}"></span>
        <span class="st-name">${car.name}</span>
        <span class="st-gap">${gap}</span>
      </div>`;
    }).join('');
  }

  _drawMap(cars, player) {
    const ctx = this.mapCtx;
    ctx.clearRect(0, 0, 220, 220);
    ctx.drawImage(this.mapCanvas, 0, 0);
    for (const car of cars) {
      const x = this.mapX(car.pos.x);
      const y = this.mapY(car.pos.z);
      ctx.beginPath();
      ctx.arc(x, y, car === player ? 4.4 : 3.2, 0, Math.PI * 2);
      ctx.fillStyle = `#${car.color.toString(16).padStart(6, '0')}`;
      ctx.fill();
      if (car === player) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y, 8, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 107, 44, 0.65)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }
  }
}
