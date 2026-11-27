/** Configuração central do jogo. */
export const CONFIG = {
  race: {
    laps: 3,
    opponents: 5,
    countdown: 3.6
  },
  demo: {
    laps: 1,
    restartDelay: 2.6,
    seed: 91
  },
  track: {
    halfWidth: 9,
    wallOffset: 10.9,
    samples: 1500,
    sectors: 24
  },
  physics: {
    substep: 1 / 120,
    wallRestitution: 0.32,
    carRadius: 1.85
  },
  camera: {
    distance: 8.6,
    height: 3.5,
    lookAhead: 7,
    fovBase: 62,
    fovMax: 82
  },
  quality: {
    shadows: true,
    pixelRatio: 1.75
  }
};

export const PALETTE = {
  skyTop: 0x2a5f9e,
  skyHorizon: 0xd9e9f2,
  fog: 0xc3d7e3,
  sun: 0xfff1d6,
  grass: 0x3f7a3a,
  asphalt: 0x2b2f36,
  curbA: 0xe23b2e,
  curbB: 0xf2f4f7
};

/** Carros disponíveis. stats: velocidade, aceleração, aderência (0..1 na UI). */
export const CAR_PRESETS = [
  {
    id: 'falcao',
    name: 'Falcão GT',
    tag: 'Equilibrado',
    color: 0xff5a1f,
    accent: 0x1b1f27,
    number: 7,
    maxSpeed: 76,
    power: 24,
    grip: 7.4,
    yawLimit: 36,
    stats: [0.82, 0.84, 0.8]
  },
  {
    id: 'vibora',
    name: 'Víbora S',
    tag: 'Velocidade máxima',
    color: 0x3fe0c3,
    accent: 0x10202a,
    number: 3,
    maxSpeed: 81,
    power: 22,
    grip: 6.8,
    yawLimit: 32,
    stats: [0.97, 0.72, 0.68]
  },
  {
    id: 'trovao',
    name: 'Trovão RS',
    tag: 'Curvas e freada',
    color: 0xffd23f,
    accent: 0x221a0b,
    number: 11,
    maxSpeed: 72,
    power: 26,
    grip: 8.2,
    yawLimit: 40,
    stats: [0.7, 0.95, 0.95]
  }
];

export const OPPONENTS = [
  { name: 'R. Vasquez', color: 0x4b7bff, accent: 0x0b1220, number: 21, skill: 0.985 },
  { name: 'K. Sato', color: 0xe8f1ff, accent: 0x1a2330, number: 44, skill: 1.0 },
  { name: 'M. Duarte', color: 0xb44bff, accent: 0x140a20, number: 9, skill: 0.975 },
  { name: 'L. Ferrer', color: 0x37c45a, accent: 0x0a1a0f, number: 18, skill: 0.99 },
  { name: 'T. Okafor', color: 0xff4d7d, accent: 0x200a14, number: 66, skill: 0.97 }
];
