import type Phaser from 'phaser';
import { PALETTE_RGB, palIndex, type PaletteName } from '../render/palette';
import { mulberry32 } from '../rig/math';
import { tileableNoise } from './noise';

export type BlastTone = 'fire' | 'ion';
export type FireballSize = 's' | 'm' | 'l';

export const FIREBALL_FRAMES = 12;
const FIREBALL_RADIUS: Record<FireballSize, number> = { s: 15, m: 28, l: 50 };
const VARIANTS = 2;

const HOT: Record<BlastTone, readonly PaletteName[]> = {
  fire: ['cyan3', 'amber1', 'amber0', 'hostile0'],
  ion: ['cyan3', 'cyan2', 'cyan1', 'cold2'],
};
const SMOKE: Record<BlastTone, readonly PaletteName[]> = {
  fire: ['hull4', 'hull3', 'hull2', 'hull1'],
  ion: ['cold2', 'cold1', 'hull1', 'cold0'],
};

const cell = (size: FireballSize) => Math.ceil(FIREBALL_RADIUS[size] * 1.45) * 2;

export function fireballPixel(
  tone: BlastTone,
  density: number,
  grain: number,
  shade: number,
  life: number,
): PaletteName | undefined {
  const body = density + (grain - 0.5) * 0.85;
  if (body < 0.1 + Math.max(0, life - 0.4) * 1.35) return undefined;
  const heat = body * 1.2 - life * 1.15;
  const hot = HOT[tone];
  if (heat > 0.62) return hot[0];
  if (heat > 0.36) return hot[1];
  if (heat > 0.16) return hot[2];
  if (heat > 0.02) return hot[3];
  const smoke = SMOKE[tone];
  return smoke[Math.max(0, Math.min(3, Math.floor(shade * 2.2 + grain * 2.4)))];
}

export function ensureFireball(scene: Phaser.Scene, tone: BlastTone, size: FireballSize, variant: number): string {
  const v = variant % VARIANTS;
  const key = `fireball-${tone}-${size}-${v}`;
  if (scene.textures.exists(key)) return key;
  const dim = cell(size),
    radius = FIREBALL_RADIUS[size];
  const rand = mulberry32(911 + v * 37 + radius);
  const lobes = Array.from({ length: 7 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2 + rand();
    const reach = i === 6 ? 0 : 0.42 + rand() * 0.22;
    return { x: Math.cos(a) * reach, y: Math.sin(a) * reach * 0.85, r: 0.52 + rand() * 0.2 };
  });
  const noise = tileableNoise(64, 64, 70 + v, 3, 5);
  const tex = scene.textures.createCanvas(key, dim * FIREBALL_FRAMES, dim)!;
  const ctx = tex.getContext();
  const img = ctx.createImageData(dim * FIREBALL_FRAMES, dim);
  for (let f = 0; f < FIREBALL_FRAMES; f++) {
    const life = f / (FIREBALL_FRAMES - 1);
    const grow = 0.5 + 0.5 * (1 - (1 - life) ** 3);
    for (let y = 0; y < dim; y++)
      for (let x = 0; x < dim; x++) {
        const u = (x + 0.5 - dim / 2) / radius / grow,
          w = ((y + 0.5 - dim / 2) / radius + life * 0.22) / grow;
        let density = 0;
        for (const l of lobes) density = Math.max(density, 1 - Math.hypot(u - l.x, w - l.y) / l.r);
        if (density <= 0) continue;
        const grain = noise[((y + f * 3) & 63) * 64 + ((x + f) & 63)];
        const colour = fireballPixel(tone, density, grain, (u + w + 1.4) / 2.8, life);
        if (!colour) continue;
        const [r, g, b] = PALETTE_RGB[palIndex(colour)];
        const o = (y * dim * FIREBALL_FRAMES + f * dim + x) * 4;
        img.data[o] = r;
        img.data[o + 1] = g;
        img.data[o + 2] = b;
        img.data[o + 3] = 255;
      }
  }
  ctx.putImageData(img, 0, 0);
  for (let f = 0; f < FIREBALL_FRAMES; f++) tex.add(f, 0, f * dim, 0, dim, dim);
  tex.refresh();
  return key;
}

export function ensureScorch(scene: Phaser.Scene, variant: number): string {
  const key = `scorch-${variant}`;
  if (scene.textures.exists(key)) return key;
  const w = 56,
    h = 12;
  const tex = scene.textures.createCanvas(key, w, h)!;
  const ctx = tex.getContext();
  const img = ctx.createImageData(w, h);
  const noise = tileableNoise(64, 64, 200 + variant, 3, 8);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5 - w / 2) / (w / 2),
        d = 1 - u * u - (y / h) * 0.9 + (noise[y * 64 + x] - 0.5) * 0.9;
      if (d < 0.32) continue;
      const colour: PaletteName =
        d > 0.8 && noise[y * 64 + ((x + 9) & 63)] > 0.66 ? 'amber0' : d > 0.6 ? 'void' : 'hull0';
      const [r, g, b] = PALETTE_RGB[palIndex(colour)];
      const o = (y * w + x) * 4;
      img.data[o] = r;
      img.data[o + 1] = g;
      img.data[o + 2] = b;
      img.data[o + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  tex.refresh();
  return key;
}
