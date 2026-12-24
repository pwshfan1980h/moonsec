import type { WORLD_PROPS } from './props';
import { mulberry32 } from '../rig/math';

export type PropName = keyof typeof WORLD_PROPS;

export interface ScatterSpan {
  x0: number;
  x1: number;
  y: number;
}

export interface ScatteredProp {
  prop: PropName;
  x: number;
  y: number;
  flip: boolean;
}

const SETS: Record<number, readonly (readonly PropName[])[]> = {
  1: [
    ['crate', 'crate', 'fuelCell'],
    ['fuelRack', 'lamp'],
    ['generator', 'crate'],
    ['lamp', 'antenna'],
    ['fuelCell', 'fuelCell'],
  ],
  2: [
    ['iceSpire', 'iceShard'],
    ['iceShard', 'iceShard', 'iceSpire'],
    ['fuelCell', 'crate'],
    ['iceSpire'],
    ['generator', 'fuelCell'],
  ],
  3: [
    ['generator', 'lamp'],
    ['fuelCell', 'crate'],
    ['antenna', 'fuelCell'],
    ['crate', 'crate', 'generator'],
    ['fuelRack'],
  ],
  4: [
    ['basaltSpire', 'basaltShard'],
    ['fuelCell', 'basaltShard'],
    ['basaltShard', 'basaltSpire', 'basaltShard'],
    ['fuelRack', 'generator'],
    ['basaltSpire'],
  ],
};

export function scatterProps(
  world: number,
  spans: readonly ScatterSpan[],
  heightAt: (x: number, y: number) => number,
  avoid: readonly { x: number; r: number }[],
  seed = 71,
): ScatteredProp[] {
  const sets = SETS[world];
  if (!sets) return [];
  const rand = mulberry32(seed + world * 101);
  const out: ScatteredProp[] = [];
  let last = -1;
  for (const span of spans) {
    let x = span.x0 + 70 + rand() * 90;
    while (x < span.x1 - 60) {
      let pick = Math.floor(rand() * sets.length);
      if (pick === last) pick = (pick + 1) % sets.length;
      last = pick;
      let at = x;
      for (const prop of sets[pick]) {
        if (at > span.x1 - 40) break;
        if (avoid.every((a) => Math.abs(a.x - at) > a.r))
          out.push({ prop, x: Math.round(at), y: heightAt(at, span.y), flip: rand() < 0.5 });
        at += 38 + rand() * 34;
      }
      x = at + 190 + rand() * 260;
    }
  }
  return out;
}
