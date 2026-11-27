import { CAR_PRESETS, OPPONENTS } from '../config.js';
import { createCarModel } from './carModel.js';
import { Vehicle } from './vehicle.js';
import { AIDriver } from './aiDriver.js';

const AI_GRID_SLOTS = [0, 1, 3, 4, 5];

/**
 * Cria o jogador e os adversários já posicionados no grid.
 * O jogador larga em terceiro (slot 2), no lado interno da primeira curva.
 */
export function buildField({ scene, track, selected = 0 }) {
  const cars = [];
  const ais = [];

  const playerPreset = CAR_PRESETS[selected];
  const player = new Vehicle({
    model: createCarModel(playerPreset),
    name: 'VOCÊ',
    preset: playerPreset,
    isPlayer: true
  });
  cars.push(player);
  scene.add(player.model.group);

  OPPONENTS.forEach((op, i) => {
    const base = CAR_PRESETS[(i + 1) % CAR_PRESETS.length];
    const preset = { ...base, color: op.color, accent: op.accent, number: op.number };
    const car = new Vehicle({
      model: createCarModel(preset),
      name: op.name,
      preset
    });
    cars.push(car);
    scene.add(car.model.group);
    ais.push(new AIDriver(car, track, { skill: op.skill, seed: i + 2 }));
  });

  let aiSlot = 0;
  for (const car of cars) {
    const slotIndex = car.isPlayer ? 2 : AI_GRID_SLOTS[aiSlot++];
    car.gridSlot = slotIndex;
    car.placeAt(track.spawnSlots[slotIndex], track);
  }

  return { cars, ais, player };
}

/** Remove os grupos de carros da cena e libera geometrias/materiais próprios. */
export function disposeField(scene, cars) {
  if (!cars) return;
  for (const car of cars) {
    scene.remove(car.model.group);
    car.model.group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
      for (const mat of mats) {
        if (mat.userData.shared) continue;
        if (mat.map) mat.map.dispose();
        mat.dispose();
      }
    });
  }
}
