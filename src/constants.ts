import { ARMOR_BASE } from './balance/armor';

export const GAME_W = 1920;
export const GAME_H = 1080;

export const WORLD_WIDTH = 6400;
export const WORLD_HEIGHT = 1080;
export const GROUND_Y = 960;

export const RADAR_WORLD_RADIUS = 460;
export const RADAR_SCREEN_RADIUS = 72;
export const RADAR_X = 1812;
export const RADAR_Y = 270;

export const SHOT_SPEED = { cannon: 1240, gatling: 860, sidearm: 930, focus: 1300 } as const;
export const MISSILE_SEEK_RANGE = 650;
export const PICKUP_LIFETIME_MS = 10000;

export const WAVE_BRACKETS: {
  minWave: number;
  attackSpeed: number;
  shootInterval: number;
  extraHp: number;
  bulletSpeedMult: number;
}[] = [
  { minWave: 0, attackSpeed: 162, shootInterval: 2430, extraHp: 0, bulletSpeedMult: 0.72 },
  { minWave: 1, attackSpeed: 216, shootInterval: 1890, extraHp: 0, bulletSpeedMult: 0.78 },
  { minWave: 2, attackSpeed: 276, shootInterval: 1418, extraHp: 1, bulletSpeedMult: 0.87 },
  { minWave: 3, attackSpeed: 348, shootInterval: 1080, extraHp: 2, bulletSpeedMult: 0.99 },
];

export const PLAYER_STATS: Readonly<
  Record<
    'maxHp' | 'walkSpeed' | 'runSpeed' | 'jumpVelocity' | 'jetpackAccel' | 'jetpackMaxFuel' | 'rapidAmmoMax',
    number
  >
> = {
  maxHp: ARMOR_BASE,
  walkSpeed: 184,
  runSpeed: 210,
  jumpVelocity: -510,
  jetpackAccel: -920,
  jetpackMaxFuel: 2200,
  rapidAmmoMax: 150,
};

export const RAPID_AMMO_PER_PICKUP = 25;
