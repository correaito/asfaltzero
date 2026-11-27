const MIN_DISTANCE = 3.45;

/**
 * Resolve colisões carro a carro num plano (XZ), separando os corpos,
 * trocando impulso e acumulando a intensidade para efeitos e áudio.
 */
export function resolveCarCollisions(cars, min = MIN_DISTANCE) {
  const min2 = min * min;
  for (let i = 0; i < cars.length; i++) {
    const a = cars[i];
    for (let j = i + 1; j < cars.length; j++) {
      const b = cars[j];
      const dx = b.pos.x - a.pos.x;
      const dz = b.pos.z - a.pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > min2 || d2 < 0.0001) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const nz = dz / d;
      const push = (min - d) * 0.5;
      a.pos.x -= nx * push;
      a.pos.z -= nz * push;
      b.pos.x += nx * push;
      b.pos.z += nz * push;
      const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
      if (rv < 0) {
        const impulse = -rv * 0.72;
        a.vx -= nx * impulse;
        a.vz -= nz * impulse;
        b.vx += nx * impulse;
        b.vz += nz * impulse;
        a.impact = Math.max(a.impact, -rv * 1.2);
        b.impact = Math.max(b.impact, -rv * 1.2);
      }
    }
  }
}
