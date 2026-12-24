import type Phaser from 'phaser';
import type { PaletteName } from '../../render/palette';
import { rasterizePart } from '../../rig/raster';
import { OUTLINE_PAD, type DrawApi, type PartSet } from '../../rig/parts/types';
import { hash, inside, lambert, noise3, plate, ramp } from '../../world/shade';

const GLASS: readonly PaletteName[] = ['void', 'void', 'hull0', 'cold0', 'cold1', 'cold2', 'cyan1', 'cyan2'];
const BONE: readonly PaletteName[] = ['void', 'cold0', 'cold1', 'cyan1', 'cyan2'];

function creature(w: number, h: number, spikes: number, seed: number): (d: DrawApi) => void {
  const cx = w / 2,
    cy = h * 0.6,
    rx = w * 0.4,
    ry = h * 0.38;
  return (d) => {
    for (let k = 0; k < spikes; k++) {
      const u = spikes === 1 ? 0 : (k / (spikes - 1)) * 2 - 1;
      const a = -Math.PI / 2 + u * 1.25;
      const reach = 1.34 + 0.34 * hash(k, seed) + 0.16 * (1 - Math.abs(u));
      const bx = cx + Math.cos(a) * rx * 0.72,
        by = cy + Math.sin(a) * ry * 0.72;
      const tx = cx + Math.cos(a - 0.12) * rx * reach,
        ty = cy + Math.sin(a) * ry * reach;
      const half = Math.max(1.6, w * 0.055);
      const pts = [
        [bx - half * Math.sin(-a), by - half * Math.cos(a)],
        [tx, ty],
        [bx + half * Math.sin(-a), by + half * Math.cos(a)],
      ] as const;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++)
          if (inside(pts, x + 0.5, y + 0.5)) {
            const along = Math.hypot(x - bx, y - by) / Math.max(1, Math.hypot(tx - bx, ty - by));
            const side = (x - bx) * (ty - by) - (y - by) * (tx - bx) > 0;
            d.px(x, y, ramp(BONE, along * 0.75 + (side ? 0.22 : -0.05), x, y));
          }
    }
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const u = (x + 0.5 - cx) / rx,
          v = (y + 0.5 - cy) / ry;
        const a = Math.atan2(v, u);
        const wobble = 1 + 0.045 * Math.sin(a * 5 + seed) + 0.03 * Math.sin(a * 9 + seed * 2);
        const q = (u * u + v * v) / (wobble * wobble);
        if (q > 1) continue;
        const nz = Math.sqrt(1 - q);
        const fx = Math.floor(noise3(u * 2.6 + 9, v * 2.6 + 3, nz * 2, seed) * 5) / 5 - 0.45,
          fy = Math.floor(noise3(u * 2.6 + 2, v * 2.6 + 8, nz * 2, seed + 4) * 5) / 5 - 0.45;
        const lit = lambert(u * 0.75 + fx * 0.7, v * 0.75 + fy * 0.7, nz * 0.8);
        const vein = Math.abs(noise3(u * 3.1 + 5, v * 3.1 + 5, 4, seed + 7) - 0.5);
        const back = q > 0.84 && u > 0.1 && v > -0.2;
        if (vein < 0.02 && q < 0.78 && v > -0.35) d.px(x, y, vein < 0.009 ? 'hostile1' : 'hostile0');
        else if (lit > 0.985) d.px(x, y, 'cyan3');
        else d.px(x, y, ramp(GLASS, back ? 0.74 : lit ** 1.4 * 0.86 + (q > 0.9 && u < 0 ? 0.16 : 0), x, y));
      }
  };
}

function drawGuard(d: DrawApi): void {
  for (let x = 1; x < 23; x++) d.rect(x, 17, 1, 5, 'hull1');
  d.rect(2, 16, 20, 1, 'hull4');
  for (const x of [3, 9, 15]) {
    d.rect(x, 17, 5, 4, 'hull3');
    d.rect(x + 1, 18, 2, 2, 'hull5');
  }
  d.rect(1, 21, 22, 1, 'hull0');
  plate(d, 4, 7, 15, 9, 'hull3', 'hull5', 'hull1');
  d.rect(6, 9, 6, 4, 'hostile0');
  d.rect(6, 9, 6, 1, 'hostile1');
  plate(d, 8, 2, 10, 6, 'hull4', 'hull6', 'hull2');
  d.rect(13, 4, 5, 2, 'hostile1');
  d.px(16, 4, 'cyan3');
  d.rect(17, 8, 9, 3, 'hull4');
  d.rect(17, 8, 9, 1, 'hull6');
  d.rect(24, 7, 2, 5, 'hull2');
  d.rect(5, 0, 1, 7, 'hull4');
  d.px(5, 0, 'amber1');
}

function drawEye(d: DrawApi): void {
  for (const x of [0, 20]) {
    plate(d, x + 1, 5, 6, 9, 'hull3', 'hull5', 'hull1');
    d.rect(x, 3, 8, 2, 'hull4');
    d.rect(x, 3, 8, 1, 'hull6');
    d.rect(x + 2, 14, 4, 1, 'cyan1');
  }
  d.rect(7, 8, 14, 3, 'hull2');
  for (let y = 2; y < 17; y++)
    for (let x = 7; x < 21; x++) {
      const u = (x + 0.5 - 14) / 7,
        v = (y + 0.5 - 9) / 7.2,
        q = u * u + v * v;
      if (q <= 1)
        d.px(x, y, ramp(['hull0', 'hull2', 'hull4', 'hull6'], 0.1 + 0.88 * lambert(u, v, Math.sqrt(1 - q)), x, y));
    }
  d.disc(16, 10, 3.4, 'hull0');
  d.disc(16, 10, 2.5, 'hostile0');
  d.disc(16, 10, 1.5, 'hostile1');
  d.px(16, 9, 'cyan3');
}

export const TIDE_PARTS: PartSet = {
  shard: { w: 26, h: 26, px: 13, py: 16, draw: creature(26, 26, 3, 3) },
  mass: { w: 52, h: 48, px: 26, py: 29, draw: creature(52, 48, 6, 11) },
  queen: { w: 96, h: 88, px: 48, py: 53, draw: creature(96, 88, 9, 19) },
  guard: { w: 26, h: 22, px: 12, py: 15, draw: drawGuard },
  eye: { w: 28, h: 18, px: 14, py: 9, draw: drawEye },
};

export function tideTexture(scene: Phaser.Scene, part: keyof typeof TIDE_PARTS): string {
  const key = `tide-${part}`;
  if (scene.textures.exists(key)) return key;
  const machine = part === 'guard' || part === 'eye';
  const r = rasterizePart(TIDE_PARTS[part], 'n', { rim: machine ? 'hostile1' : 'cyan2' });
  const tex = scene.textures.createCanvas(key, r.width, r.height)!;
  const img = tex.getContext().createImageData(r.width, r.height);
  img.data.set(r.data);
  tex.getContext().putImageData(img, 0, 0);
  tex.refresh();
  return key;
}

export function tideOrigin(part: keyof typeof TIDE_PARTS): [number, number] {
  const s = TIDE_PARTS[part];
  return [(s.px + OUTLINE_PAD) / (s.w + OUTLINE_PAD * 2), (s.py + OUTLINE_PAD) / (s.h + OUTLINE_PAD * 2)];
}
