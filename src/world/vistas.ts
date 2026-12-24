import type { PaletteName } from '../render/palette';
import type { DrawApi, PartSpec } from '../rig/parts/types';
import { bayer4 } from '../render/ditherMath';
import { hash, lambert, line, noise3, ramp, ridge1 } from './shade';

export interface Strip {
  key: string;
  spec: PartSpec;
}

export interface Vista {
  sky: Strip;
  layers: { strip: Strip; fx: number; fy: number; bottom: number; depth: number }[];
}

const SKY_W = 960,
  SKY_H = 540;

const strip = (key: string, w: number, h: number, draw: (d: DrawApi) => void): Strip => ({
  key,
  spec: { w, h, px: 0, py: 0, draw },
});

const streaks = (x: number, y: number, stretch: number, seed: number) =>
  0.6 * noise3(x / stretch, y / 9, 0, seed) + 0.4 * noise3(x / (stretch * 0.4), y / 4, 3, seed);

function loopNoise(width: number, scale: number): (x: number, y: number, seed: number) => number {
  const radius = width / scale / (Math.PI * 2);
  const ring = Array.from({ length: width }, (_, i) => {
    const a = (i / width) * Math.PI * 2;
    return [Math.cos(a) * radius + 60, Math.sin(a) * radius + 60] as const;
  });
  return (x, y, seed) => {
    const [u, w] = ring[((Math.floor(x) % width) + width) % width];
    return noise3(u, y, w, seed);
  };
}

function sphere(
  d: DrawApi,
  cx: number,
  cy: number,
  r: number,
  light: readonly [number, number, number],
  paint: (nx: number, ny: number, nz: number, lit: number, x: number, y: number) => PaletteName | undefined,
): void {
  for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(SKY_H, cy + r); y++)
    for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(SKY_W, cx + r); x++) {
      const nx = (x + 0.5 - cx) / r,
        ny = (y + 0.5 - cy) / r,
        q = nx * nx + ny * ny;
      if (q > 1) continue;
      const nz = Math.sqrt(1 - q);
      const colour = paint(nx, ny, nz, Math.max(0, nx * light[0] + ny * light[1] + nz * light[2]), x, y);
      if (colour) d.px(x, y, colour);
    }
}

function stars(d: DrawApi, count: number, depth: number, seed: number): void {
  for (let i = 0; i < count; i++) {
    const y = Math.floor(hash(i, 2, seed) ** 1.6 * depth),
      x = Math.floor(hash(i, 1, seed) * SKY_W);
    d.px(x, y, hash(i, 3, seed) < 0.18 ? 'cyan3' : hash(i, 4, seed) < 0.5 ? 'hull5' : 'hull4');
  }
}

function marsSky(d: DrawApi): void {
  const SUN = { x: 690, y: 262 };
  const AIR: readonly PaletteName[] = ['void', 'hull1', 'hostile0', 'hostile0', 'amber0', 'amber0', 'regolith2'];
  const GLOW: readonly PaletteName[] = ['amber0', 'regolith2', 'hull5', 'hull6', 'cyan3'];
  for (let y = 0; y < SKY_H; y++)
    for (let x = 0; x < SKY_W; x++) {
      const dust = streaks(x, y, 90, 11) - 0.5;
      const halo = Math.max(0, 1 - Math.hypot((x - SUN.x) / 1.35, y - SUN.y) / 150);
      const t = (y / 430) ** 1.15 * 0.95 + dust * 0.24;
      d.px(
        x,
        y,
        halo > 0.24 + 0.3 * bayer4(x, y)
          ? ramp(GLOW, (halo - 0.2) * 1.2 + dust * 0.2, x, y)
          : ramp(AIR, t + halo * 0.5, x, y),
      );
    }
  stars(d, 130, 110, 21);
  sphere(d, SUN.x, SUN.y, 25, [0, 0, 1], () => 'cyan3');
  sphere(d, 236, 118, 27, [0.75, 0.35, 0.5], (nx, ny, nz, lit, x, y) => {
    const pit = noise3(nx * 3.4 + 9, ny * 3.4, nz * 3.4, 5);
    if (Math.hypot(nx * 1.12, ny * 1.28) > 0.86 + 0.14 * pit) return undefined;
    return ramp(['hull1', 'regolith0', 'regolith1', 'regolith2'], lit * 1.05 + (pit - 0.5) * 0.55, x, y);
  });
  sphere(d, 372, 66, 7, [0.75, 0.35, 0.5], (_x, _y, _z, lit, x, y) =>
    ramp(['hull1', 'regolith1', 'hull6'], lit, x, y),
  );
}

function mesas(): Strip {
  const W = 960,
    H = 210,
    CELLS = 20,
    SIZE = W / CELLS;
  const rise = (i: number) => {
    const k = ((i % CELLS) + CELLS) % CELLS;
    const v = hash(k, 5, 61);
    return v < 0.34 ? 0 : 26 + v * 74;
  };
  const top = (x: number) => {
    const u = (((x % W) + W) % W) / SIZE,
      i = Math.floor(u),
      f = u - i;
    const slope = Math.min(1, Math.max(0, (f - 0.68) / 0.27)) ** 2.2;
    const base = rise(i) + (rise(i + 1) - rise(i)) * slope;
    return H - 84 - base - 7 * ridge1((((x % W) + W) % W) / 24, W / 24, 71, 3);
  };
  const band40 = loopNoise(W, 40);
  return strip('mars-mesas', W, H, (d) => {
    for (let x = 0; x < W; x++) {
      const t0 = Math.round(top(x)),
        face = Math.max(-1, Math.min(1, (top(x - 2) - top(x + 2)) * 0.16));
      for (let y = t0; y < H; y++) {
        const band = Math.sin((y + 4 * band40(x, y / 12, 9)) * 0.62) * 0.09;
        const haze = ((y - t0) / (H - t0)) * 0.3;
        d.px(
          x,
          y,
          y < t0 + 2
            ? 'amber0'
            : ramp(
                ['hull1', 'hostile0', 'regolith0', 'hostile0', 'amber0'],
                0.4 + band - face * 0.3 + haze * 0.6,
                x,
                y,
              ),
        );
      }
    }
  });
}

function tower(d: DrawApi, x: number, base: number, h: number, w: number, lamp: PaletteName, k: number): void {
  const body: readonly PaletteName[] = ['void', 'hull0', 'hull1', 'hull2'];
  for (let y = base - h; y < base; y++)
    for (let i = 0; i < w; i++) d.px(x + i, y, ramp(body, 0.75 - (i / w) * 0.6, x + i, y));
  d.rect(x - 2, base - h, w + 4, 2, 'hull3');
  for (let y = base - h + 7; y < base - 4; y += 7)
    for (let i = 2; i < w - 2; i += 4) if (hash(x + i, y, k) < 0.4) d.rect(x + i, y, 2, 2, lamp);
  d.rect(x + (w >> 1), base - h - 14, 1, 14, 'hull3');
  d.px(x + (w >> 1), base - h - 15, 'hostile1');
}

function freightLine(): Strip {
  const W = 1200,
    H = 190,
    BASE = 150;
  return strip('mars-freight', W, H, (d) => {
    for (let x = 0; x < W; x++) {
      const dune = BASE - 7 * ridge1(x / 60, W / 60, 33, 3);
      for (let y = Math.round(dune); y < H; y++)
        d.px(x, y, ramp(['void', 'hull1', 'regolith0', 'hostile0'], 0.68 - (y - dune) / 70, x, y));
    }
    for (let k = 0; k < 11; k++) {
      const x = 30 + k * 108 + Math.floor(hash(k, 1, 8) * 40);
      if (x > W - 60) break;
      const kind = hash(k, 2, 8);
      if (kind < 0.55)
        tower(d, x, BASE, 44 + Math.floor(hash(k, 3, 8) * 54), 16 + Math.floor(hash(k, 4, 8) * 16), 'amber1', k);
      else
        for (let y = BASE - 24; y < BASE; y++)
          for (let i = -26; i < 26; i++) {
            const u = i / 26,
              v = (y - BASE) / 24,
              q = u * u + v * v;
            if (q < 1)
              d.px(
                x + 26 + i,
                y,
                ramp(
                  ['hull0', 'hull1', 'hull2', 'regolith1'],
                  0.15 + 0.8 * lambert(u, v, Math.sqrt(1 - q)),
                  x + i,
                  y,
                ),
              );
          }
    }
    const RAIL = 88;
    for (let x = 0; x < W; x += 80) {
      line(d, x + 8, RAIL, x + 2, BASE + 4, 'hull0');
      line(d, x + 9, RAIL, x + 15, BASE + 4, 'hull0');
      d.rect(x + 6, RAIL, 6, 4, 'hull1');
    }
    d.rect(0, RAIL - 3, W, 3, 'hull1');
    d.rect(0, RAIL - 4, W, 1, 'regolith1');
    for (const start of [210, 830])
      for (let c = 0; c < 7; c++) {
        d.rect(start + c * 23, RAIL - 14, 21, 10, c === 6 ? 'hull3' : hash(c, start) < 0.5 ? 'hostile0' : 'hull2');
        d.rect(start + c * 23, RAIL - 14, 21, 1, 'regolith2');
        if (c === 6) d.rect(start + c * 23 + 15, RAIL - 12, 5, 3, 'cyan2');
      }
  });
}

function crags(
  key: string,
  seed: number,
  tones: readonly PaletteName[],
  edge: PaletteName,
  crack?: PaletteName,
): Strip {
  const W = 960,
    H = 300,
    CELL = 60;
  const crest = (x: number) => {
    const m = ((x % W) + W) % W;
    return 14 + 120 * ridge1(m / CELL, W / CELL, seed, 5) ** 1.5 + 26 * Math.abs(Math.sin((m / W) * Math.PI * 7));
  };
  const rough = loopNoise(W, 11),
    fissure = loopNoise(W, 26);
  return strip(key, W, H, (d) => {
    for (let x = 0; x < W; x++) {
      const top = Math.round(crest(x)),
        slope = crest(x - 1) - crest(x + 1);
      for (let y = top; y < H; y++) {
        const depth = y - top;
        const rock = rough(x, y / 26, seed) - 0.5;
        if (crack && depth > 6 && Math.abs(fissure(x, y / 30, seed + 3) - 0.5) < 0.008) d.px(x, y, crack);
        else
          d.px(
            x,
            y,
            ramp(tones, 0.62 + slope * 0.09 * Math.max(0, 1 - depth / 26) + rock * 0.55 - depth / 260, x, y),
          );
      }
      if (slope > -0.6) d.px(x, top, edge);
    }
  });
}

function jupiterSky(d: DrawApi): void {
  const AIR: readonly PaletteName[] = [
    'void',
    'cold0',
    'cold1',
    'cold1',
    'hull3',
    'regolith1',
    'regolith2',
    'hull6',
  ];
  const EYE = { x: 640, y: 236, rx: 214, ry: 78 };
  const STORM: readonly PaletteName[] = [
    'hostile0',
    'amber0',
    'regolith0',
    'regolith1',
    'regolith2',
    'regolith1',
    'hull4',
  ];
  for (let y = 0; y < SKY_H; y++)
    for (let x = 0; x < SKY_W; x++) {
      const wave = Math.sin(x / 120 + y / 60) * 5 + Math.sin(x / 41) * 2;
      const u = (x - EYE.x) / EYE.rx,
        v = (y - EYE.y) / EYE.ry,
        r = Math.hypot(u, v);
      const band = streaks(x, y + wave, 130, 31) - 0.5;
      const t = (y / 420) ** 1.3 * 0.92 + band * 0.34;
      if (r > 1.16) {
        d.px(x, y, ramp(AIR, t, x, y));
        continue;
      }
      const swirl = Math.atan2(v, u) + (1 - r) * 5.4;
      const arms = 0.5 + 0.5 * Math.sin(swirl * 2 + r * 13);
      const grit = noise3(Math.cos(swirl) * 4 + 8, Math.sin(swirl) * 4 + 8, r * 7, 17) - 0.5;
      const tone = r * 0.86 + (arms - 0.5) * 0.24 + grit * 0.3;
      const edge = Math.max(0, (r - 0.94) / 0.22);
      d.px(x, y, edge > bayer4(x, y) + 0.04 ? ramp(AIR, t, x, y) : ramp(STORM, tone, x, y));
    }
  stars(d, 220, 120, 41);
  sphere(d, 196, 92, 34, [-0.6, -0.35, 0.6], (nx, ny, nz, lit, x, y) => {
    const spot = noise3(nx * 2.8 + 4, ny * 2.8, nz * 2.8, 23);
    return ramp(['void', 'hull2', 'amber0', 'amber1', 'cyan3'], lit * 1.1 + (spot - 0.55) * 0.6, x, y);
  });
  sphere(d, 330, 54, 13, [-0.6, -0.35, 0.6], (nx, ny, _z, lit, x, y) =>
    ramp(
      ['cold0', 'hull4', 'hull6', 'cyan3'],
      lit + (Math.abs(Math.sin(nx * 9 + ny * 14)) < 0.16 ? -0.25 : 0.05),
      x,
      y,
    ),
  );
}

function cloudDeck(
  key: string,
  seed: number,
  tones: readonly PaletteName[],
  size: number,
  extra?: (d: DrawApi) => void,
): Strip {
  const W = 960,
    H = 260;
  const puffs = Array.from({ length: 170 }, (_, i) => {
    const heap = Math.floor(hash(i, 6, seed) * 13);
    const r = size * (0.2 + hash(i, 1, seed) ** 2 * 0.72);
    const spread = (hash(i, 2, seed) - 0.5) * 2;
    return {
      x: ((heap + 0.5) / 13) * W + spread * 62,
      y: 122 - (1 - spread * spread) * (18 + hash(heap, 8, seed) * 46) + hash(i, 3, seed) * 40,
      r,
    };
  }).sort((a, b) => a.y - b.y);
  const fluff = loopNoise(W, 7);
  return strip(key, W, H, (d) => {
    extra?.(d);
    for (let y = 112; y < H; y++)
      for (let x = 0; x < W; x++) d.px(x, y, ramp(tones, 0.55 - (y - 112) / 190, x, y));
    for (const p of puffs)
      for (let y = Math.max(0, Math.floor(p.y - p.r * 1.25)); y < Math.min(H, p.y + p.r * 0.75); y++)
        for (let x = Math.floor(p.x - p.r * 1.25); x < p.x + p.r * 1.25; x++) {
          const m = ((x % W) + W) % W;
          const nx = (x - p.x) / p.r,
            ny = (y - p.y) / p.r;
          const lump = 0.75 * (fluff(m, y / 7, seed) - 0.5);
          const q = nx * nx + ny * ny + lump;
          if (q > 1) continue;
          const lit = lambert(nx, ny, Math.sqrt(Math.max(0, 1 - q)));
          const sink = Math.max(0, ny) * 0.4;
          d.px(m, y, ramp(tones, 0.3 + lit * 0.62 - sink - (p.y - 80) / 240 + lump * 0.3, x, y));
        }
  });
}

function skyRefineries(d: DrawApi): void {
  for (const [x, y, s] of [
    [150, 40, 1],
    [620, 40, 1.35],
  ] as const) {
    const r = Math.round(26 * s);
    for (let j = -r; j <= r; j++)
      for (let i = -r * 2; i <= r * 2; i++) {
        const u = i / (r * 2),
          v = j / r,
          q = u * u + v * v;
        if (q < 1)
          d.px(
            x + i,
            y + j,
            Math.abs(i % 13) < 1
              ? 'hull1'
              : ramp(
                  ['cold0', 'hull2', 'hull4', 'hull6'],
                  0.1 + 0.85 * lambert(u, v, Math.sqrt(1 - q)),
                  x + i,
                  y + j,
                ),
          );
      }
    const deck = y + r + 12;
    for (const i of [-r, 0, r]) line(d, x + i, y + r - 4, x + i * 0.6, deck, 'hull3');
    d.rect(x - r, deck, r * 2, 9, 'hull2');
    d.rect(x - r, deck, r * 2, 1, 'hull5');
    for (let i = 4 - r; i < r - 3; i += 6) d.rect(x + i, deck + 3, 3, 2, hash(i, x) < 0.7 ? 'amber1' : 'cyan2');
    line(d, x, deck + 9, x, 128, 'hull1');
  }
}

function ioSky(d: DrawApi): void {
  const AIR: readonly PaletteName[] = ['void', 'void', 'hull0', 'hostile0', 'hostile0', 'amber0', 'amber1'];
  const PLUME = { x: 742, y: 388 };
  for (let y = 0; y < SKY_H; y++)
    for (let x = 0; x < SKY_W; x++) {
      const smoke = streaks(x, y, 80, 51) - 0.5;
      const fall = Math.max(0, (PLUME.y - y) / 250);
      const reach = 16 + 150 * Math.min(1, fall) ** 1.7;
      const side = Math.abs(x - PLUME.x) / reach;
      const crown = Math.hypot((x - PLUME.x) / 176, (y - 158) / 52);
      const jet = fall > 0 && fall < 0.92 ? Math.max(0, 1 - side) : 0;
      const plume = Math.max(jet * (0.95 - fall * 0.5), Math.max(0, 1 - crown) * 0.8);
      const grain = noise3(x / 16, y / 16, 2, 57) - 0.5;
      if (plume + grain * 0.35 > 0.2)
        d.px(x, y, ramp(['hull1', 'hostile0', 'amber0', 'regolith2', 'amber1'], plume * 0.95 + grain * 0.4, x, y));
      else d.px(x, y, ramp(AIR, (y / 440) ** 1.9 * 0.95 + smoke * 0.18, x, y));
    }
  stars(d, 420, 230, 61);
  const BANDS: readonly PaletteName[] = [
    'regolith0',
    'amber0',
    'regolith0',
    'regolith1',
    'regolith2',
    'regolith1',
  ];
  sphere(d, 300, 206, 166, [0.72, -0.34, 0.5], (nx, ny, nz, lit, x, y) => {
    const flow = 0.035 * Math.sin(nx * 9 + ny * 20) + 0.05 * (noise3(nx * 5 + 7, ny * 16, nz * 5, 63) - 0.5);
    const lat = ny + flow;
    const spot = Math.hypot((nx - 0.3) * 5, (ny - 0.36) * 10.5);
    if (lit < 0.035) return hash(x, y, 9) < lit * 14 ? 'hostile0' : 'void';
    const band = 0.5 + 0.3 * Math.sin(lat * 21) + 0.16 * Math.sin(lat * 47 + 1);
    const tone = ramp(BANDS, band, x, y);
    if (spot < 1) return ramp(['amber1', 'hostile1', 'hostile0'], 1 - spot, x, y);
    return lit < 0.42 ? ramp(['void', 'hull1', 'hostile0', tone], lit / 0.42, x, y) : tone;
  });
}

function volcanoes(): Strip {
  const W = 960,
    H = 220;
  const cones = [
    { x: 160, h: 116, w: 150 },
    { x: 520, h: 78, w: 120 },
    { x: 800, h: 134, w: 164 },
  ];
  const crest = (x: number) => {
    let top = 168 - 16 * ridge1(x / 48, W / 48, 81, 4);
    for (const c of cones) {
      const u = Math.min(Math.abs(x - c.x), W - Math.abs(x - c.x));
      const body = c.h * Math.max(0, 1 - u / c.w) ** 1.5 - (u < 9 ? (9 - u) * 1.1 : 0);
      top = Math.min(top, 170 - body - 6 * ridge1(x / 20, W / 20, 83, 2));
    }
    return top;
  };
  const rough = loopNoise(W, 10);
  return strip('io-volcanoes', W, H, (d) => {
    for (let x = 0; x < W; x++) {
      const top = Math.round(crest(x)),
        slope = crest(x - 1) - crest(x + 1);
      for (let y = top; y < H; y++)
        d.px(
          x,
          y,
          ramp(
            ['void', 'hull1', 'regolith0', 'hostile0', 'amber0'],
            0.36 - slope * 0.1 + (rough(x, y / 14, 87) - 0.5) * 0.4 + ((y - top) / H) * 0.3,
            x,
            y,
          ),
        );
      d.px(x, top, slope < 0.4 ? 'amber0' : 'regolith1');
    }
    for (const c of cones)
      for (let s = 0; s < 4; s++) {
        let x = c.x + (s - 1.5) * 4;
        for (let y = Math.round(crest(c.x)) + 1; y < H - 10; y++) {
          x += (hash(y, s, c.x) - 0.5) * 1.7 + (s - 1.5) * 0.36;
          if (hash(y >> 3, s, c.x + 1) < 0.16) continue;
          d.rect(Math.round(x), y, y % 23 < 16 ? 2 : 1, 1, hash(y >> 2, s, 7) < 0.7 ? 'amber1' : 'hostile1');
        }
      }
  });
}

function hive(): Strip {
  const W = 1200,
    H = 210,
    BASE = 158;
  return strip('io-hive', W, H, (d) => {
    for (let x = 0; x < W; x++) {
      const top = BASE - 10 * ridge1(x / 60, W / 60, 93, 3);
      for (let y = Math.round(top); y < H; y++)
        d.px(x, y, ramp(['void', 'hull0', 'hull1', 'hostile0'], 0.62 - (y - top) / 80, x, y));
    }
    for (let k = 0; k < 16; k++) {
      const x = 36 + k * 73 + Math.floor(hash(k, 1, 97) * 26),
        h = 40 + Math.floor(hash(k, 2, 97) ** 1.5 * 96),
        w = 7 + Math.floor(hash(k, 3, 97) * 9);
      if (x > W - 40) break;
      for (let j = 0; j < h; j++) {
        const half = Math.max(1, Math.round(w * (1 - j / h) ** 0.6 + (j % 14 < 3 ? 2 : 0)));
        for (let i = -half; i <= half; i++)
          d.px(
            x + i,
            BASE - j,
            ramp(['void', 'hull0', 'hull1', 'hull3'], 0.72 - ((i + half) / (half * 2)) * 0.6, x + i, j),
          );
      }
      for (let j = 8; j < h - 6; j += 14)
        d.rect(x - 1, BASE - j, 3, 2, hash(j, k) < 0.6 ? 'hostile1' : 'hostile0');
      d.rect(x, BASE - h - 3, 1, 4, 'hostile1');
      if (k % 3 === 0 && x + 78 < W) line(d, x, BASE - Math.round(h * 0.6), x + 70, BASE - 26, 'hull1');
    }
  });
}

export const VISTAS: Record<number, () => Vista> = {
  1: () => ({
    sky: strip('mars-sky', SKY_W, SKY_H, marsSky),
    layers: [
      { strip: mesas(), fx: 0.05, fy: 0.05, bottom: 940, depth: 1.2 },
      { strip: freightLine(), fx: 0.15, fy: 0.12, bottom: 1010, depth: 1.3 },
      {
        strip: crags('mars-crags', 101, ['void', 'hull0', 'hull1', 'regolith0', 'hostile0'], 'regolith1'),
        fx: 0.36,
        fy: 0.3,
        bottom: 1300,
        depth: 1.4,
      },
    ],
  }),
  3: () => ({
    sky: strip('jupiter-sky', SKY_W, SKY_H, jupiterSky),
    layers: [
      {
        strip: cloudDeck('jupiter-far', 111, ['hull3', 'regolith1', 'regolith2', 'hull6', 'cyan3'], 38),
        fx: 0.05,
        fy: 0.05,
        bottom: 1060,
        depth: 1.2,
      },
      {
        strip: cloudDeck('jupiter-mid', 113, ['cold0', 'cold1', 'hull3', 'hull4', 'hull5'], 46, skyRefineries),
        fx: 0.15,
        fy: 0.13,
        bottom: 1150,
        depth: 1.3,
      },
      {
        strip: cloudDeck('jupiter-near', 117, ['void', 'cold0', 'cold0', 'cold1', 'cold2'], 62),
        fx: 0.4,
        fy: 0.32,
        bottom: 1330,
        depth: 1.4,
      },
    ],
  }),
  4: () => ({
    sky: strip('io-sky', SKY_W, SKY_H, ioSky),
    layers: [
      { strip: volcanoes(), fx: 0.06, fy: 0.05, bottom: 868, depth: 1.2 },
      { strip: hive(), fx: 0.17, fy: 0.12, bottom: 905, depth: 1.3 },
      {
        strip: crags('io-crags', 121, ['void', 'void', 'hull0', 'hull1', 'regolith0'], 'amber0', 'amber1'),
        fx: 0.4,
        fy: 0.3,
        bottom: 1235,
        depth: 1.4,
      },
    ],
  }),
};
