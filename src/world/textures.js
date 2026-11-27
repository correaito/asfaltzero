import * as THREE from 'three';
import { makeRng } from '../utils/math.js';

function canvasTexture(w, h, draw, { repeat = null, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.anisotropy = 8;
  return tex;
}

function noiseFill(ctx, w, h, base, palette, count, alpha) {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  const rng = makeRng(4213);
  for (let i = 0; i < count; i++) {
    ctx.globalAlpha = alpha * (0.35 + rng() * 0.65);
    ctx.fillStyle = palette[(rng() * palette.length) | 0];
    const s = 1 + rng() * (w / 90);
    ctx.fillRect(rng() * w, rng() * h, s, s);
  }
  ctx.globalAlpha = 1;
}

export function makeSkyTexture() {
  return canvasTexture(1024, 512, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#1c4e80');
    grad.addColorStop(0.26, '#3f82ba');
    grad.addColorStop(0.42, '#84bade');
    grad.addColorStop(0.5, '#cfe6ef');
    grad.addColorStop(0.54, '#eef5f4');
    grad.addColorStop(0.6, '#c8d3c6');
    grad.addColorStop(1, '#5f745b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // sol com halo
    const sx = w * 0.3;
    const sy = h * 0.19;
    const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, 190);
    glow.addColorStop(0, 'rgba(255,250,235,1)');
    glow.addColorStop(0.05, 'rgba(255,246,220,0.98)');
    glow.addColorStop(0.16, 'rgba(255,235,190,0.4)');
    glow.addColorStop(0.42, 'rgba(255,230,185,0.12)');
    glow.addColorStop(1, 'rgba(255,230,185,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // nuvens em aglomerados: base larga e topos arredondados
    const rng = makeRng(8123);
    for (let i = 0; i < 9; i++) {
      const cx = w * (0.08 + rng() * 0.84);
      const cy = h * (0.08 + rng() * 0.26);
      const wide = 40 + rng() * 58;
      const puffs = 6 + ((rng() * 4) | 0);
      for (let j = 0; j < puffs; j++) {
        const px = cx + (rng() - 0.5) * wide * 2.4;
        const py = cy + (rng() - 0.5) * wide * 0.42;
        const r = wide * (0.3 + rng() * 0.34);
        const cg = ctx.createRadialGradient(px, py - r * 0.2, 0, px, py, r);
        cg.addColorStop(0, 'rgba(255,255,255,0.3)');
        cg.addColorStop(0.55, 'rgba(255,255,255,0.13)');
        cg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.ellipse(px, py, r * 1.25, r * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

/** Nuvem suave para sprites, com bolhas sobrepostas e base sombreada. */
export function makeCloudTexture(seed = 1) {
  return canvasTexture(512, 256, (ctx, w, h) => {
    const rng = makeRng(seed * 733 + 11);
    ctx.clearRect(0, 0, w, h);

    for (let i = 0; i < 22; i++) {
      const cx = w * 0.5 + (rng() - 0.5) * w * 0.72;
      const cy = h * 0.56 + (rng() - 0.5) * h * 0.34;
      const rx = 44 + rng() * 92;
      const ry = rx * (0.5 + rng() * 0.3);
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx);
      g.addColorStop(0, 'rgba(255,255,255,0.42)');
      g.addColorStop(0.55, 'rgba(246,251,255,0.2)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = 0; i < 10; i++) {
      const cx = w * 0.5 + (rng() - 0.5) * w * 0.5;
      const cy = h * (0.34 + rng() * 0.16);
      const r = 34 + rng() * 56;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, 'rgba(255,255,255,0.5)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // sombra azulada na base, aplicada apenas onde há nuvem
    ctx.globalCompositeOperation = 'source-atop';
    const shade = ctx.createLinearGradient(0, h * 0.45, 0, h);
    shade.addColorStop(0, 'rgba(150,170,195,0)');
    shade.addColorStop(1, 'rgba(120,142,170,0.3)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
  });
}

export function makeAsphaltTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    noiseFill(ctx, w, h, '#2c3037', ['#3a3f47', '#22262c', '#454a52', '#1d2026', '#51565e'], 26000, 0.5);
    const rng = makeRng(99);
    // faixas de borracha deixadas pelos pneus
    for (let i = 0; i < 6; i++) {
      ctx.globalAlpha = 0.06 + rng() * 0.05;
      ctx.fillStyle = '#0b0c0e';
      ctx.fillRect(rng() * w, 0, 18 + rng() * 46, h);
    }
    ctx.globalAlpha = 1;
    // rachaduras finas
    ctx.strokeStyle = 'rgba(12,14,17,0.4)';
    for (let i = 0; i < 14; i++) {
      ctx.beginPath();
      let x = rng() * w, y = rng() * h;
      ctx.moveTo(x, y);
      for (let j = 0; j < 7; j++) {
        x += (rng() - 0.5) * 34;
        y += (rng() - 0.5) * 34;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }, { repeat: [1, 1] });
}

export function makeGrassTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    noiseFill(ctx, w, h, '#417c3c', ['#4c8c44', '#356b34', '#589a4f', '#2e5d2f', '#629f52'], 22000, 0.55);
    const rng = makeRng(12);
    for (let i = 0; i < 2200; i++) {
      ctx.strokeStyle = rng() > 0.5 ? 'rgba(120,190,105,0.45)' : 'rgba(38,80,38,0.4)';
      ctx.lineWidth = 1;
      const x = rng() * w, y = rng() * h;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rng() - 0.5) * 5, y - 3 - rng() * 5);
      ctx.stroke();
    }
    // manchas de terra
    for (let i = 0; i < 10; i++) {
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = '#7d6c44';
      ctx.beginPath();
      ctx.ellipse(rng() * w, rng() * h, 24 + rng() * 60, 16 + rng() * 34, rng() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }, { repeat: [120, 120] });
}

export function makeCheckerTexture(cols = 12, rows = 4) {
  return canvasTexture(256, 128, (ctx, w, h) => {
    const cw = w / cols, ch = h / rows;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        ctx.fillStyle = (x + y) % 2 ? '#101216' : '#f4f7fb';
        ctx.fillRect(x * cw, y * ch, cw + 0.5, ch + 0.5);
      }
    }
  });
}

export function makeCrowdTexture() {
  return canvasTexture(512, 160, (ctx, w, h) => {
    ctx.fillStyle = '#151a22';
    ctx.fillRect(0, 0, w, h);
    const rng = makeRng(777);
    for (let y = 6; y < h; y += 14) {
      ctx.fillStyle = y % 28 === 6 ? '#1d2430' : '#222a37';
      ctx.fillRect(0, y - 4, w, 12);
      for (let x = 4; x < w; x += 9) {
        ctx.fillStyle = ['#e8eef7', '#ff7a3c', '#4fd8ff', '#ffd23f', '#ff5a7a', '#8cff9c'][(rng() * 6) | 0];
        ctx.globalAlpha = 0.55 + rng() * 0.45;
        ctx.beginPath();
        ctx.arc(x + rng() * 3, y + 2, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  });
}

export function makeConcreteTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    noiseFill(ctx, w, h, '#9aa2ab', ['#aeb6bf', '#878f99', '#c0c7ce', '#767e88'], 9000, 0.5);
    ctx.strokeStyle = 'rgba(60,66,74,0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, w - 4, h - 4);
  }, { repeat: [3, 1] });
}

export function makeAdTexture(text, bg = '#0d1420', fg = '#56e1ff', accent = '#ff6b2c') {
  return canvasTexture(1024, 256, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = accent;
    ctx.fillRect(0, h - 26, w, 26);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, 18, h);
    ctx.fillStyle = fg;
    ctx.font = '900 128px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2 + 12, h / 2 - 10);
    ctx.globalAlpha = 0.35;
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(300 + i * 12, 20, 3, 14);
    }
    ctx.globalAlpha = 1;
  });
}

export function makeNumberTexture(number, color) {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(245,250,255,0.94)';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w * 0.44, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `#${color.toString(16).padStart(6, '0')}`;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = '#101318';
    ctx.font = '900 64px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(number), w / 2, h / 2 + 4);
  });
}

export function makeBannerTexture() {
  return canvasTexture(1024, 256, (ctx, w, h) => {
    ctx.fillStyle = '#0a0f18';
    ctx.fillRect(0, 0, w, h);
    const cell = 32;
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < w / cell; x++) {
        ctx.fillStyle = (x + y) % 2 ? '#0a0f18' : '#f2f6fb';
        ctx.fillRect(x * cell, y * cell, cell, cell);
        ctx.fillStyle = (x + y) % 2 ? '#f2f6fb' : '#0a0f18';
        ctx.fillRect(x * cell, h - cell * 2 + y * cell, cell, cell);
      }
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'italic 900 104px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ASFALTO ZERO', w / 2, h / 2 - 4);
    ctx.fillStyle = '#ff6b2c';
    ctx.font = '800 40px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('CIRCUITO TURBO', w / 2, h / 2 + 62);
  });
}
