import type { PaletteName } from '../render/palette';

export type EliteKind = 'armored' | 'volatile' | 'swift';

export const ELITES: Record<EliteKind, { tint: PaletteName; hp: number; text: string }> = {
  armored: { tint: 'amber1', hp: 2.4, text: 'ARMORED' },
  volatile: { tint: 'hostile1', hp: 1.3, text: 'VOLATILE' },
  swift: { tint: 'cyan2', hp: 1.2, text: 'SWIFT' },
};
const ORDER: readonly EliteKind[] = ['swift', 'armored', 'volatile'];
const NEVER: ReadonlySet<string> = new Set(['tick', 'scuttler', 'jackal', 'burrower', 'brood', 'target']);

const COUNTS: Record<number, readonly number[]> = { 0: [0, 1, 1], 1: [0, 1], 3: [1, 2], 4: [1, 2] };

export function planElites(world: number, wave: number, units: readonly string[]): (EliteKind | undefined)[] {
  const out: (EliteKind | undefined)[] = units.map(() => undefined);
  let left = COUNTS[world]?.[wave - 1] ?? 0;
  for (let i = units.length - 1, n = 0; i >= 0 && left > 0; i--) {
    if (NEVER.has(units[i])) continue;
    out[i] = ORDER[(world + wave + n++) % ORDER.length];
    left--;
  }
  return out;
}

export function quicken<T extends { attackSpeed: number; shootInterval: number; bulletSpeedMult: number }>(
  s: T,
): T {
  return {
    ...s,
    attackSpeed: s.attackSpeed * 1.35,
    shootInterval: s.shootInterval * 0.62,
    bulletSpeedMult: s.bulletSpeedMult * 1.2,
  };
}
