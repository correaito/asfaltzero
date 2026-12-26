import { Session } from '/sdk/src/client.mjs';
import { NEUTRAL, clamp, deadzone } from '/sdk/src/controls.mjs';

const $ = (id) => document.getElementById(id);
const pedals = document.querySelectorAll('[data-key]');
const actions = document.querySelectorAll('[data-action]');
const fingers = new Map();
let session, mode, angle = 0, center, timeout, retryLimit;
const storage = 'asfalto-volante';
let invite = location.href;
let resume;
try {
  if (location.hash) sessionStorage.removeItem(storage);
  else ({ invite, resume } = JSON.parse(sessionStorage.getItem(storage)));
} catch { /* Sem armazenamento, a reconexão vale nesta página. */ }
history.replaceState(null, '', '/join');

function show(title, help, commands = []) {
  $('panel').hidden = false;
  $('race').hidden = true;
  $('title').textContent = title;
  $('help').textContent = help;
  $('connect').hidden = !commands.includes('connect');
  $('cancel').hidden = !commands.includes('cancel');
  $('leave').hidden = !session?.ready;
  for (const btn of actions) btn.hidden = !commands.includes(btn.dataset.action);
}

function render(view) {
  if (view.kind !== 'volante') return;
  if (mode !== view.mode) clear();
  mode = view.mode;
  if (mode === 'menu') {
    show(view.car, 'Conectado! Use o celular deitado. Arraste o volante com a esquerda. Com a direita, deslize de Acelerar até Nitro para usar os dois.', ['car', 'start']);
  } else if (mode === 'paused') {
    show('Pausa', 'Volta ' + view.lap + '/' + view.laps + ' · ' + view.place + 'º lugar. Solte os comandos antes de continuar.', ['resume', 'menu']);
  } else if (mode === 'results' || mode === 'finished') {
    show('Bandeirada!', view.place + 'º lugar · ' + view.laps + ' voltas', mode === 'results' ? ['again', 'menu'] : []);
  } else if (mode === 'racing') {
    $('panel').hidden = true;
    $('race').hidden = $('leave').hidden = false;
    for (const btn of document.querySelectorAll('.tools button')) btn.hidden = false;
    $('speed').textContent = view.speed;
    $('gear').textContent = 'Marcha ' + view.gear;
    $('lap').textContent = 'Volta ' + view.lap + '/' + view.laps;
    $('nitro').value = view.nitro;
  }
}

function stop() {
  clearTimeout(retryLimit);
  retryLimit = null;
  clear();
  mode = null;
  const old = session;
  session = null;
  old?.close();
}

function leave() {
  session?.event('controller-leave');
  stop();
  try { sessionStorage.removeItem(storage); } catch {}
  invite = resume = null;
  show('Desconectado', 'Para jogar, gere outro QR no computador e leia com a câmera.');
}

function connect() {
  stop();
  show('Conectando…', 'Mantenha esta aba aberta na mesma rede Wi-Fi do jogo.', ['cancel']);
  try {
    const client = Session.fromQR(invite, {
      name: 'Celular', pairingMethod: 'qr', peer: false, relayMove: false, features: [], resume
    });
    if (client.endpoint !== 'ws://' + location.host + '/ws') throw new Error();
    session = client;
    client.on('welcome', (data) => {
      if (session !== client) return;
      clearTimeout(retryLimit);
      retryLimit = null;
      resume = data.resume;
      try { sessionStorage.setItem(storage, JSON.stringify({ invite, resume })); } catch {}
      client.neutralize();
    });
    client.on('view', ({ view }) => {
      if (session === client) render(view);
    });
    client.on('disconnected', () => {
      if (session !== client) return;
      clear();
      mode = null;
      if (client.metrics.state === 'reconnecting') {
        retryLimit ??= setTimeout(failed, 300000);
        show('Reconectando…', 'Solte os comandos. A vaga fica reservada por até 5 minutos.', ['cancel']);
      } else failed();
    });
    client.connect().catch(() => {
      if (session === client) failed();
    });
  } catch {
    failed();
  }
}

function failed() {
  stop();
  $('connect').textContent = 'Tentar de novo';
  show('Sem conexão', 'Confira o Wi-Fi. Se o convite expirou ou já está em uso, desconecte no computador e leia um novo QR.', ['connect', 'cancel']);
}

$('connect').onclick = connect;
$('cancel').onclick = $('leave').onclick = leave;
for (const btn of actions) btn.onclick = () => session?.event(btn.dataset.action);

// Um estado completo por gesto. Soltar um dedo não solta os demais.
function send() {
  if (!session?.ready || mode !== 'racing') return;
  const input = NEUTRAL();
  input.axes[0] = angle;
  for (const finger of fingers.values()) {
    if (finger.key) input.buttons[finger.key] = 1;
    if (finger.nitro) input.buttons[5] = 1;
  }
  for (const btn of pedals) btn.classList.toggle('press', !!input.buttons[btn.dataset.key]);
  $('steer').querySelector('svg').style.transform = 'rotate(' + angle * 85 + 'deg)';
  session.input(input);
}

function move(e) {
  const finger = fingers.get(e.pointerId);
  if (!finger) return;
  if (!finger.key) angle = deadzone(clamp((e.clientX - finger.x) / finger.range), 0.04);
  if (finger.key === '7') finger.nitro = e.clientY < finger.top;
  send();
}

function up(e) {
  const finger = fingers.get(e.pointerId);
  if (!finger) return;
  if (!finger.key) angle = 0;
  fingers.delete(e.pointerId);
  send();
}

for (const el of [$('steer'), ...pedals]) {
  el.onpointerdown = (e) => {
    e.preventDefault();
    if (el === $('steer')) {
      if ([...fingers.values()].some((f) => !f.key)) return;
      touch();
    }
    el.setPointerCapture(e.pointerId);
    const rect = el.getBoundingClientRect();
    fingers.set(e.pointerId, { key: el.dataset.key, x: e.clientX, range: rect.width * 0.36, top: rect.top });
    move(e);
  };
  el.onpointermove = move;
  el.onpointerup = el.onpointercancel = el.onlostpointercapture = up;
}

function touch(message = 'Arraste para virar') {
  clearTimeout(timeout);
  window.removeEventListener('deviceorientation', tilt);
  center = undefined;
  $('tilt').setAttribute('aria-pressed', 'false');
  $('hint').textContent = message;
  angle = 0;
}

function tilt({ beta, gamma }) {
  if (![beta, gamma].every(Number.isFinite)) return;
  clearTimeout(timeout);
  const rad = Math.PI / 180;
  const rotation = (screen.orientation?.angle ?? window.orientation ?? 0) * rad;
  const side = Math.cos(beta * rad) * Math.sin(gamma * rad) * Math.cos(rotation)
    + Math.sin(beta * rad) * Math.sin(rotation);
  center ??= side;
  angle = deadzone(clamp((side - center) * 2), 0.06);
  $('hint').textContent = 'Incline para virar';
  send();
}

$('tilt').onclick = async () => {
  if ($('tilt').getAttribute('aria-pressed') === 'true') {
    touch();
    return send();
  }
  try {
    if (!window.isSecureContext || !window.DeviceOrientationEvent) throw new Error();
    if (DeviceOrientationEvent.requestPermission && await DeviceOrientationEvent.requestPermission() !== 'granted') throw new Error();
    if (mode !== 'racing') return;
    $('tilt').setAttribute('aria-pressed', 'true');
    $('hint').textContent = 'Segure reto';
    window.addEventListener('deviceorientation', tilt);
    timeout = setTimeout(() => touch('Sem sensor · arraste'), 2000);
  } catch {
    touch('Use o toque · arraste');
  }
};

function clear() {
  fingers.clear();
  touch();
  for (const btn of pedals) btn.classList.remove('press');
  $('steer').querySelector('svg').style.transform = '';
  if (session?.ready) session.neutralize();
}

screen.orientation?.addEventListener('change', clear);
window.addEventListener('blur', clear);
window.addEventListener('pagehide', stop);
window.addEventListener('pageshow', () => { if (resume && !session) connect(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) clear(); });
