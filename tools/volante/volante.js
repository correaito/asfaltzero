import { pilot } from './piloto.js';

const game = window.game;
if (game) setup();

function setup() {
  const dialog = document.createElement('dialog');
  dialog.className = 'card pairing';
  dialog.setAttribute('aria-labelledby', 'pairTitle');
  dialog.innerHTML = `
    <div class="eyebrow">P1 · CELULAR</div>
    <h2 class="card-title" id="pairTitle">VOLANTE NO CELULAR</h2>
    <p role="status"></p>
    <img hidden width="320" height="320" alt="QR para abrir o volante deste computador">
    <button class="btn btn-primary"></button>
    <button class="btn btn-secondary">Cancelar</button>`;
  document.body.append(dialog);
  const status = dialog.querySelector('p');
  const qr = dialog.querySelector('img');
  const [connect, cancel] = dialog.querySelectorAll('button');
  const badge = document.createElement('span');
  badge.className = 'wheel-status';
  badge.textContent = 'P1 · CELULAR';
  badge.hidden = true;
  document.getElementById('hud').append(badge);

  let socket, driver, timer, last;
  const buttons = ['.menu-head', '.pause-grid', '.screen-results .card'].map((selector) => {
    const btn = document.createElement('button');
    btn.className = 'btn btn-secondary wheel';
    btn.onclick = open;
    document.querySelector(selector).append(btn);
    return btn;
  });

  function label(text = 'Volante no celular') {
    for (const btn of buttons) btn.textContent = text;
  }
  label();

  function open() {
    qr.hidden = true;
    connect.hidden = false;
    connect.textContent = socket ? 'Desconectar' : 'Gerar QR';
    cancel.textContent = socket ? 'Voltar' : 'Cancelar';
    status.textContent = !socket
      ? 'Use apenas um Wi-Fi de confiança. O Controller+ abre uma conexão local sem criptografia neste computador. Quem ler o QR poderá pilotar. Sem serviço externo.'
      : driver ? 'Celular conectado. Você também pode jogar com os controles do computador.'
        : 'Sinal perdido. Solte os comandos e reabra a mesma aba no celular em até 5 minutos. Para trocar de aparelho, desconecte primeiro.';
    dialog.showModal();
  }

  function release() {
    badge.hidden = true;
    clearInterval(timer);
    driver?.release();
    driver = null;
    last = null;
  }

  function stop() {
    socket?.close();
    socket = null;
    release();
    qr.hidden = true;
    qr.removeAttribute('src');
    label();
    dialog.close();
  }

  function update() {
    const view = JSON.stringify(driver.view());
    if (view !== last) socket.send(view);
    last = view;
  }

  function pair() {
    if (socket) return stop();
    connect.hidden = true;
    status.textContent = 'Abrindo conexão local…';
    const ws = new WebSocket('ws://' + location.host + '/volante');
    socket = ws;
    ws.onmessage = ({ data }) => {
      if (socket !== ws) return;
      const msg = JSON.parse(data);
      if (msg.type === 'qr') {
        status.textContent = 'Na mesma rede Wi-Fi, leia o QR com a câmera do celular. Abra no navegador e toque em Conectar. Não precisa instalar nada.';
        qr.src = 'data:image/png;base64,' + msg.png;
        qr.hidden = false;
      } else if (msg.type === 'join') {
        dialog.close();
        qr.hidden = true;
        qr.removeAttribute('src');
        badge.hidden = false;
        label('P1 · Celular conectado');
        driver = pilot(game);
        update();
        timer = setInterval(update, 100);
      } else if (msg.type === 'leave') {
        release();
        label('P1 · Celular sem sinal');
      } else if (msg.type === 'input') {
        driver?.drive(msg.input);
      } else if (msg.type === 'action' && !dialog.open) {
        driver?.action(msg.event);
      }
    };
    ws.onclose = ({ code }) => {
      if (socket !== ws) return;
      stop();
      if (code === 1000) return;
      open();
      status.textContent = code === 4000 ? 'O volante já está aberto em outra aba.'
        : 'Conexão encerrada ou indisponível. Confira o Wi-Fi, o endereço e o servidor local.';
      connect.textContent = 'Tentar de novo';
    };
  }

  connect.onclick = pair;
  cancel.onclick = dismiss;
  function dismiss() {
    if (socket && connect.hidden) stop();
    else dialog.close();
  }
  dialog.oncancel = dismiss;
  dialog.onclose = () => {
    if (buttons.includes(document.activeElement)) document.activeElement.blur();
  };
  // Enter e Esc no diálogo não devem iniciar ou retomar a prova por baixo.
  window.addEventListener('keydown', (e) => {
    if (dialog.open || (buttons.includes(e.target) && ['Space', 'Enter'].includes(e.code))) e.stopImmediatePropagation();
  }, true);
  window.addEventListener('pagehide', stop);
}
