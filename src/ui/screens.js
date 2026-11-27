import { CAR_PRESETS, CONFIG } from '../config.js';
import { formatTime } from '../utils/math.js';
import { downloadMidi } from '../audio/musicData.js';

const hex = (c) => `#${c.toString(16).padStart(6, '0')}`;

export class Screens {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.selected = 0;
    this.toggles = { music: true, sfx: true, quality: true };
    this.el = {
      loading: document.getElementById('screenLoading'),
      menu: document.getElementById('screenMenu'),
      pause: document.getElementById('screenPause'),
      results: document.getElementById('screenResults'),
      carSelect: document.getElementById('carSelect'),
      resultsBody: document.getElementById('resultsBody'),
      resultTitle: document.getElementById('resultTitle'),
      resultSub: document.getElementById('resultSub'),
      resultPos: document.getElementById('resultPos'),
      demoBadge: document.getElementById('demoBadge'),
      demoBadgeText: document.getElementById('demoBadgeText')
    };
    this._buildCars();
    this._bind();
  }

  _buildCars() {
    this.el.carSelect.innerHTML = '';
    this.cards = CAR_PRESETS.map((car, i) => {
      const card = document.createElement('button');
      card.className = 'car-card' + (i === this.selected ? ' selected' : '');
      card.type = 'button';
      card.innerHTML = `
        <div class="cc-top">
          <div>
            <div class="cc-name">${car.name}</div>
            <div class="cc-tag">${car.tag}</div>
          </div>
          <div class="cc-paint" style="background:linear-gradient(160deg, ${hex(car.color)}, #11151d)"></div>
        </div>
        <div class="cc-stats">
          <div class="stat"><span>VEL</span><div class="bar"><i style="width:${car.stats[0] * 100}%"></i></div></div>
          <div class="stat"><span>ACE</span><div class="bar"><i style="width:${car.stats[1] * 100}%"></i></div></div>
          <div class="stat"><span>CUR</span><div class="bar"><i style="width:${car.stats[2] * 100}%"></i></div></div>
        </div>
        <span class="check"></span>`;
      card.addEventListener('click', () => this.selectCar(i));
      this.el.carSelect.appendChild(card);
      return card;
    });
  }

  selectCar(index) {
    if (index === this.selected) return;
    this.selected = index;
    this.cards.forEach((card, i) => card.classList.toggle('selected', i === index));
    this.handlers.onSelectCar?.(index);
  }

  _bind() {
    const on = (id, fn) => document.getElementById(id)?.addEventListener('click', fn);
    on('btnStart', () => this.handlers.onStart?.());
    on('btnRaceAgain', () => this.handlers.onRestart?.());
    on('btnResultsMenu', () => this.handlers.onQuit?.());
    on('btnResume', () => this.handlers.onResume?.());
    on('btnHudPause', () => this.handlers.onPause?.());
    on('btnRestart', () => this.handlers.onRestart?.());
    on('btnQuit', () => this.handlers.onQuit?.());
    on('btnDownloadMidi', () => downloadMidi());
    on('btnPauseMidi', () => downloadMidi());

    document.querySelectorAll('[data-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.toggle;
        this.setToggle(key, !this.toggles[key]);
      });
    });

    const checkboxes = { music: 'optMusic', sfx: 'optSfx', quality: 'optShadows' };
    for (const [key, id] of Object.entries(checkboxes)) {
      const box = document.getElementById(id);
      box?.addEventListener('change', () => this.setToggle(key, box.checked));
    }
  }

  setToggle(key, value) {
    this.toggles[key] = value;
    const btn = document.querySelector(`[data-toggle="${key}"]`);
    if (btn) {
      btn.classList.toggle('is-on', value);
      btn.setAttribute('aria-pressed', String(value));
    }
    const checkboxIds = { music: 'optMusic', sfx: 'optSfx', quality: 'optShadows' };
    const box = document.getElementById(checkboxIds[key]);
    if (box) box.checked = value;
    this.handlers.onToggle?.(key, value);
  }

  setDemo(active, race = 0) {
    const badge = this.el.demoBadge;
    if (!badge) return;
    badge.classList.toggle('is-live', active);
    if (active && this.el.demoBadgeText) {
      this.el.demoBadgeText.textContent = `DEMO AO VIVO · PARTIDA ${race}`;
    }
  }

  show(name) {
    const map = { loading: this.el.loading, menu: this.el.menu, pause: this.el.pause, results: this.el.results };
    for (const el of Object.values(map)) el.classList.remove('is-active');
    if (name && map[name]) map[name].classList.add('is-active');
  }

  renderResults(race) {
    const player = race.player;
    const place = player.place || 1;
    this.el.resultPos.textContent = String(place);
    this.el.resultTitle.textContent = place === 1 ? 'VITÓRIA!' : place <= 3 ? 'PÓDIO!' : 'CORRIDA ENCERRADA';
    const best = Number.isFinite(player.bestLap) ? formatTime(player.bestLap) : '—';
    const totalLaps = race.laps || CONFIG.race.laps;
    const lapWord = totalLaps === 1 ? 'volta' : 'voltas';
    this.el.resultSub.textContent = `Melhor volta ${best} · ${totalLaps} ${lapWord} · Circuito Turbo`;

    this.el.resultsBody.innerHTML = race.standings.map((car, i) => {
      const color = hex(car.color);
      const bestLap = Number.isFinite(car.bestLap) ? formatTime(car.bestLap) : '—';
      const total = car.finished ? formatTime(car.finishTime) : '—';
      const laps = Math.min(car.lap || 1, totalLaps);
      return `<tr class="${car === player ? 'me' : ''}">
        <td>${i + 1}</td>
        <td><div class="driver"><span class="dot" style="background:${color}"></span>${car.name}</div></td>
        <td>${laps}/${totalLaps}</td>
        <td>${bestLap}</td>
        <td>${total}</td>
      </tr>`;
    }).join('');
  }

  showResults(race) {
    this.renderResults(race);
    this.show('results');
  }
}
