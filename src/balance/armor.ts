export const ARMOR_SCALE = 20;
export const ARMOR_BASE = 5 * ARMOR_SCALE;

export const DAMAGE = {
  droneBullet: 1 * ARMOR_SCALE,

  burstRound: ARMOR_SCALE / 4,

  strafeRound: ARMOR_SCALE / 4,
  sniperBullet: 1 * ARMOR_SCALE,
  bossProjectile: 1 * ARMOR_SCALE,
  swarmling: 1 * ARMOR_SCALE,
  charger: 1 * ARMOR_SCALE,
  wardenSweep: 1 * ARMOR_SCALE,
  bomber: 2 * ARMOR_SCALE,

  stickBomb: 1 * ARMOR_SCALE,
  mine: 2 * ARMOR_SCALE,
  tankShell: 2 * ARMOR_SCALE,
  ppcRound: 3 * ARMOR_SCALE,
  nexusBlast: 3 * ARMOR_SCALE,
  scenery: 1 * ARMOR_SCALE,
  signature: 2 * ARMOR_SCALE,
  vent: 1 * ARMOR_SCALE,
} as const;

export const HEAL = {
  pickup: 1 * ARMOR_SCALE,
  relay: 1 * ARMOR_SCALE,
  nanite: 1 * ARMOR_SCALE,
  naniteRepairCore: 2 * ARMOR_SCALE,
  repairCoreUpgrade: 1 * ARMOR_SCALE,
  armorUpgradeMax: 1 * ARMOR_SCALE,
} as const;

export type DamageStage = 'healthy' | 'light' | 'sparks' | 'critical';

const DAMAGE_STAGES: readonly { at: number; stage: Exclude<DamageStage, 'healthy'> }[] = [
  { at: 10, stage: 'critical' },
  { at: 25, stage: 'sparks' },
  { at: 50, stage: 'light' },
];

export function damageStage(hp: number): DamageStage {
  if (hp <= 0) return 'critical';
  for (const s of DAMAGE_STAGES) if (hp <= s.at) return s.stage;
  return 'healthy';
}

export function displayArmor(hp: number): number {
  return hp <= 0 ? 0 : Math.max(1, Math.ceil(hp - 1e-6));
}
