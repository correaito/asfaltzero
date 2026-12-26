import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { isIPv4 } from 'node:net';
import { createRequire } from 'node:module';
import { ControllerHost, serveControllerAssets } from '../../../sdk/adapters/node-host.mjs';

// Usa o ws já instalado pelo SDK, sem dependências no pacote do jogo.
const sdk = new URL('../../../sdk/package.json', import.meta.url);
const { WebSocketServer } = createRequire(sdk)('ws');
const ip = process.argv[2];
if (!isIPv4(ip) || !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|127\.0\.0\.1$)/.test(ip)) {
  throw new Error('Informe o IPv4 privado deste computador no Wi-Fi ou 127.0.0.1 para teste.');
}
const pc = '127.0.0.1:5173';
const celular = ip + ':5174';

function site(host, files) {
  return createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', host === celular
      ? "default-src 'self'; connect-src ws://" + celular + "; frame-ancestors 'none'"
      : "frame-ancestors 'none'");
    if (req.method !== 'GET' || req.headers.host !== host) return res.writeHead(403).end();
    try {
      if (host === celular && /^\/sdk\/src\/[\w-]+\.mjs$/.test(req.url)) {
        if (await serveControllerAssets(req, res)) return;
      }
      if (!Object.hasOwn(files, req.url)) return res.writeHead(404).end();
      const file = files[req.url];
      let data = await readFile(new URL(file, import.meta.url), 'utf8');
      if (file === '../../index.html') {
        data = data.replace('</head>', '<link rel="stylesheet" href="/volante.css"></head>')
          .replace('</body>', '<script type="module" src="/volante.js"></script></body>');
      }
      const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', md: 'text/plain' };
      res.writeHead(200, { 'Content-Type': types[file.split('.').pop()] + '; charset=utf-8' });
      res.end(data);
    } catch {
      res.writeHead(404).end();
    }
  });
}

const server = site(pc, {
  '/': '../../index.html', '/dist/game.js': '../../dist/game.js', '/styles/main.css': '../../styles/main.css',
  '/volante.js': 'volante.js', '/volante.css': 'volante.css', '/piloto.js': 'piloto.js'
});

// Só a página do jogo em loopback pode abrir o serviço do celular.
// A conexão desta aba é dona da sala. A credencial do host fica no Node.
const local = new WebSocketServer({
  server, path: '/volante', maxPayload: 4096,
  verifyClient: ({ req, origin }) => req.headers.host === pc && origin === 'http://' + pc
});
local.on('connection', (socket) => {
  socket.on('error', () => socket.terminate());
  if (local.clients.size > 1) return socket.close(4000, 'Outra aba em uso');
  const mobile = site(celular, {
    '/join': 'celular.html', '/celular.js': 'celular.js', '/celular.css': 'celular.css',
    '/LICENSE.md': '../../../sdk/LICENSE.md'
  });
  const host = new ControllerHost({
    server: mobile, origin: 'http://' + celular, maxPlayers: 1,
    game: { id: 'asfalto-zero', name: 'Asfalto Zero', controls: {} }
  });
  let seat;
  const send = (data) => {
    if (socket.bufferedAmount > 65536) socket.terminate();
    if (socket.readyState === 1) socket.send(JSON.stringify(data));
  };
  host.on('join', ({ playerId }) => {
    seat = playerId;
    send({ type: 'join' });
  });
  host.on('input', ({ playerId, input }) => {
    if (playerId === seat) send({ type: 'input', input });
  });
  host.on('event', ({ playerId, event }) => {
    if (playerId !== seat) return;
    if (event === 'controller-leave') host.remove(playerId);
    else send({ type: 'action', event });
  });
  host.on('leave', () => send({ type: 'leave' }));
  host.on('removed', ({ reason }) => socket.close(reason === 'expired' ? 4002 : 1000));
  socket.on('message', (data) => {
    try {
      if (seat) host.setView(seat, { ...JSON.parse(data), kind: 'volante' });
    } catch {
      socket.close(4002);
    }
  });
  const expiry = setTimeout(() => socket.close(4002), host.expires - Date.now());
  socket.on('close', () => {
    clearTimeout(expiry);
    mobile.close();
    mobile.closeAllConnections();
    if (seat) host.remove(seat);
    host.close();
  });
  mobile.on('error', () => socket.close(4002));
  mobile.listen(5174, ip, async () => {
    try {
      send({ type: 'qr', png: (await host.qrPNG()).toString('base64') });
    } catch {
      socket.close(4002);
    }
  });
});

server.listen(5173, '127.0.0.1', () => console.log('Asfalto Zero em http://' + pc));
