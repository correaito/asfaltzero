import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { withControllerTest } from '../../../sdk/testing/index.mjs';

const sdk = createRequire(new URL('../../../sdk/package.json', import.meta.url));
const jsQR = sdk('jsqr');

// Executar com serve.mjs 127.0.0.1. O convite nunca sai do teste.
test('P1 acelera, vira, perde a conexão e volta em ponto neutro', async () => {
  await withControllerTest({ noSandbox: false, timeoutMs: 120000 }, async (browser) => {
    const pc = await browser.openPage('http://127.0.0.1:5173/', { width: 960, height: 640 });
    await pc.waitFor('window.game?.state === "menu"');
    await pc.evaluate('document.getElementById("btnQuality").click()');
    await pc.evaluate('document.querySelector(".wheel").click()');
    await pc.evaluate('document.querySelector("dialog .btn-primary").click()');
    await pc.waitFor('document.querySelector("dialog img").naturalWidth > 0');
    const pixels = await pc.evaluate(`(() => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 320;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(document.querySelector('dialog img'), 0, 0);
      return Array.from(ctx.getImageData(0, 0, 320, 320).data);
    })()`);
    const link = jsQR(new Uint8ClampedArray(pixels), 320, 320)?.data;
    assert.ok(link?.startsWith('http://127.0.0.1:5174/join#'), 'Use o servidor de teste em loopback.');

    const phone = await browser.openPage(link, { width: 844, height: 390 });
    await phone.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    const center = (selector, id) => phone.evaluate(`(() => {
      const r = document.querySelector('${selector}').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, id: ${id} };
    })()`);
    const touch = (type, ...touchPoints) => phone.send('Input.dispatchTouchEvent', { type, touchPoints });
    const tap = async (selector) => {
      await phone.waitFor(`document.querySelector('${selector}').offsetWidth > 0`);
      await touch('touchStart', await center(selector, 1));
      await touch('touchEnd');
    };
    await tap('#connect');
    await tap('[data-action=start]');
    await phone.waitFor('!document.querySelector("#race").hidden');
    assert.deepEqual(await pc.evaluate('[game.race.laps, game.ais.length, game.demo]'), [3, 5, false]);
    const gas = await center('[data-key="7"]', 1);
    const wheel = await center('#steer', 2);
    await touch('touchStart', gas, wheel);
    await pc.waitFor('game.state === "racing" && game.player.speed > 5');
    await touch('touchMove', await center('[data-key="5"]', 1), { ...wheel, x: wheel.x + 60 });
    await pc.waitFor('game.player.boosting && game.player.steer > 0.2');
    await touch('touchEnd', wheel);
    await pc.waitFor('game.player.boosting && Math.abs(game.player.steer) < 0.02');

    await phone.send('Page.reload');
    await pc.waitFor('game.state === "paused"');
    const time = await pc.evaluate('game.race.time');
    // O recarregamento troca o documento, mas o Chromium ainda mantém
    // o contato físico do pedal. Levante o dedo antes de tocar em Continuar.
    await touch('touchEnd');
    await tap('[data-action=resume]');
    await pc.waitFor('game.race.time > ' + time, { timeoutMs: 15000, message: 'Corrida não retomada' });
    assert.deepEqual(await pc.evaluate('game.input.update(0)'),
      { throttle: 0, steer: 0, brake: 0, boost: false, handbrake: false });
    await tap('#leave');
    await pc.waitFor('game.state === "paused" && document.querySelector(".wheel").textContent === "Volante no celular"');
    assert.deepEqual(await pc.errors(), []);
    assert.deepEqual(await phone.errors(), []);
  });
});
