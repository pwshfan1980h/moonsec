import type { PaletteName } from '../render/palette';
import type { BlastSize } from '../fx/Blasts';

export type Material = 'metal' | 'rock' | 'ice';

export interface Breakable {
  hp: number;
  material: Material;
  chips: readonly PaletteName[];
  blast?: BlastSize;
  splash?: number;
  stops?: boolean;
  crush?: boolean;
  loot?: number;
  burns?: number;
}

const STEEL: readonly PaletteName[] = ['hull3', 'hull4', 'hull5'];
const STONE: readonly PaletteName[] = ['regolith0', 'regolith1', 'regolith2', 'hull4'];
const ICE: readonly PaletteName[] = ['cold2', 'cyan1', 'cyan2', 'cyan3'];
const CINDER: readonly PaletteName[] = ['regolith0', 'regolith1', 'hull1', 'amber0'];

export const BREAKABLES: Record<string, Breakable> = {
  crate: { hp: 2, material: 'metal', chips: ['regolith1', 'hull4', 'amber0'], crush: true, loot: 0.4 },
  lamp: { hp: 1, material: 'metal', chips: ['hull4', 'cyan2', 'hull5'], crush: true },
  antenna: { hp: 4, material: 'metal', chips: STEEL, blast: 's' },
  solar: { hp: 3, material: 'metal', chips: ['cold1', 'cold2', 'hull5'], blast: 's' },
  silo: { hp: 9, material: 'metal', chips: STEEL, blast: 'xl', splash: 5, burns: 7 },
  crawler: { hp: 12, material: 'metal', chips: STEEL, blast: 'l', splash: 3, burns: 8, loot: 1 },
  landerWreck: {
    hp: 12,
    material: 'metal',
    chips: ['amber0', 'hull4', 'regolith0'],
    blast: 'l',
    burns: 6,
    loot: 1,
  },
  boulderS: { hp: 1, material: 'rock', chips: STONE, crush: true },
  boulderM: { hp: 3, material: 'rock', chips: STONE },
  boulderL: { hp: 6, material: 'rock', chips: STONE },
  fuelCell: {
    hp: 2,
    material: 'metal',
    chips: ['hostile0', 'hostile1', 'hull4'],
    blast: 'l',
    splash: 4,
    stops: true,
    burns: 3,
  },
  fuelRack: {
    hp: 4,
    material: 'metal',
    chips: ['hostile0', 'hostile1', 'hull4'],
    blast: 'xl',
    splash: 6,
    stops: true,
    burns: 5,
  },
  generator: { hp: 5, material: 'metal', chips: ['hull4', 'cyan1', 'cyan2'], blast: 'm', splash: 2, loot: 0.5 },
  iceSpire: { hp: 4, material: 'ice', chips: ICE },
  iceShard: { hp: 1, material: 'ice', chips: ICE, crush: true },
  basaltSpire: { hp: 4, material: 'rock', chips: CINDER },
  basaltShard: { hp: 1, material: 'rock', chips: CINDER, crush: true },
};

export function sweptHit(
  box: { left: number; right: number; top: number; bottom: number },
  x: number,
  y: number,
  dx: number,
  dy: number,
): boolean {
  let enter = 0,
    leave = 1;
  for (const [p, d, lo, hi] of [
    [x - dx, dx, box.left, box.right],
    [y - dy, dy, box.top, box.bottom],
  ]) {
    if (Math.abs(d) < 1e-6) {
      if (p < lo || p > hi) return false;
      continue;
    }
    const a = (lo - p) / d,
      b = (hi - p) / d;
    enter = Math.max(enter, Math.min(a, b));
    leave = Math.min(leave, Math.max(a, b));
  }
  return enter <= leave;
}
