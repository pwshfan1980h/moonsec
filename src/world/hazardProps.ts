import type { PaletteName } from '../render/palette';
import type { DrawApi, PartSet } from '../rig/parts/types';
import { METAL, cylinderV, hash, inside, lambert, line, plate, ramp } from './shade';

const HOT_SHELL: readonly PaletteName[] = ['hull1', 'hostile0', 'hostile0', 'hostile1', 'amber1'];

function drawCell(d: DrawApi, x: number, y: number, w: number, h: number): void {
  cylinderV(d, x, y + 2, w, h - 3, (nx, ny, nz, px, py) =>
    ramp(HOT_SHELL, 0.12 + 0.8 * lambert(nx, ny - 0.1, nz), px, py),
  );
  for (const band of [y + 1, y + h - 3])
    cylinderV(d, x - 1, band, w + 2, 3, (nx, ny, nz, px, py) =>
      ramp(METAL, 0.2 + 0.8 * lambert(nx, ny, nz), px, py),
    );
  const mid = y + Math.floor(h / 2) - 2;
  for (let i = 0; i < w; i++) d.rect(x + i, mid, 1, 4, ((i + mid) >> 1) & 1 ? 'amber1' : 'hull0');
  d.rect(x + Math.floor(w / 2) - 2, y - 1, 4, 2, 'hull4');
  d.px(x + 2, y + 5, 'cyan3');
}

function drawFuelCell(d: DrawApi): void {
  drawCell(d, 1, 1, 12, 20);
}

function drawFuelRack(d: DrawApi): void {
  drawCell(d, 3, 5, 10, 19);
  drawCell(d, 15, 5, 10, 19);
  drawCell(d, 27, 5, 10, 19);
  for (const x of [0, 38]) {
    d.rect(x, 2, 2, 24, 'hull3');
    d.rect(x, 2, 1, 24, 'hull5');
  }
  plate(d, 0, 24, 40, 3, 'hull3', 'hull5', 'hull1');
  d.rect(0, 12, 40, 1, 'hull5');
  d.rect(0, 13, 40, 1, 'hull1');
}

function drawGenerator(d: DrawApi): void {
  plate(d, 0, 6, 34, 18, 'hull3', 'hull5', 'hull1');
  d.rect(3, 9, 12, 10, 'hull1');
  for (let y = 10; y < 18; y += 2) d.rect(4, y, 10, 1, 'hull4');
  cylinderV(d, 19, 1, 11, 20, (nx, ny, nz, px, py) =>
    ramp(py % 4 < 2 ? ['cyan0', 'cyan1', 'cyan2', 'cyan3'] : METAL, 0.15 + 0.8 * lambert(nx, ny, nz), px, py),
  );
  d.rect(19, 0, 11, 2, 'hull5');
  d.rect(2, 21, 30, 1, 'hull5');
  d.rect(2, 24, 6, 2, 'hull2');
  d.rect(26, 24, 6, 2, 'hull2');
  d.rect(5, 7, 3, 1, 'green1');
}

function drawBulkhead(d: DrawApi): void {
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 16; x++)
      d.px(x, y, ramp(METAL, 0.66 - (x / 16) * 0.46 + (hash(x >> 1, y >> 2, 33) - 0.5) * 0.14, x, y));
  for (const y of [0, 16]) {
    d.rect(0, y, 16, 1, 'hull6');
    d.rect(0, y + 15, 16, 1, 'hull0');
    d.rect(3, y + 4, 10, 8, 'hull2');
    d.rect(3, y + 4, 10, 1, 'hull1');
    d.rect(3, y + 11, 10, 1, 'hull5');
    for (const x of [1, 14]) d.px(x, y + 2, 'hull6');
  }
  d.rect(5, 6, 6, 4, 'amber1');
  d.rect(7, 6, 2, 4, 'hull1');
  d.rect(7, 23, 2, 3, 'cyan2');
}

function drawBarrier(d: DrawApi): void {
  for (let y = 2; y < 32; y++) {
    const inset = y < 6 ? 6 - y : 0;
    for (let x = inset; x < 16 - inset; x++)
      d.px(
        x,
        y,
        ramp(METAL, 0.72 - (x / 16) * 0.5 - (y / 32) * 0.18 + (hash(x >> 1, y >> 1, 21) - 0.5) * 0.12, x, y),
      );
  }
  d.rect(2, 9, 12, 7, 'hull1');
  for (let x = 2; x < 14; x++) for (let y = 9; y < 15; y++) if (((x + y) >> 2) & 1) d.px(x, y, 'amber1');
  d.rect(2, 16, 12, 1, 'hull6');
  d.rect(3, 20, 4, 8, 'hull2');
  d.rect(9, 20, 4, 8, 'hull2');
  d.rect(3, 20, 4, 1, 'hull5');
  d.rect(9, 20, 4, 1, 'hull5');
  d.rect(0, 29, 16, 3, 'hull1');
  d.rect(0, 29, 16, 1, 'hull4');
  d.rect(6, 1, 4, 2, 'hostile1');
  d.px(7, 1, 'cyan3');
}

function crystals(
  w: number,
  h: number,
  shape: readonly (readonly [number, number, number])[],
  tones: readonly PaletteName[],
  vein: PaletteName,
  seed: number,
): (d: DrawApi) => void {
  return (d) => {
    for (const [base, tip, height] of shape) {
      const half = 2.5 + height * 0.13;
      const pts = [
        [base - half, h],
        [tip - 1, h - height],
        [tip + 1, h - height],
        [base + half, h],
      ] as const;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          if (!inside(pts, x + 0.5, y + 0.5)) continue;
          const spine = tip + ((y - (h - height)) / height) * (base - tip);
          const t =
            (x < spine ? 0.82 : 0.34) -
            ((y - h + height) / height) * 0.3 +
            (hash(x >> 1, y >> 2, seed) - 0.5) * 0.3;
          d.px(x, y, ramp(tones, t, x, y));
        }
      line(d, tip, h - height + 1, base - 1, h - 2, vein);
    }
  };
}

const ICE: readonly PaletteName[] = ['cold0', 'cold1', 'cold2', 'cyan1', 'cyan2', 'cyan3'];
const BASALT: readonly PaletteName[] = ['void', 'hull1', 'regolith0', 'regolith1', 'amber0'];

export const HAZARD_PROPS: PartSet = {
  fuelCell: { w: 14, h: 21, px: 7, py: 21, draw: drawFuelCell },
  bulkhead: { w: 16, h: 32, px: 8, py: 32, draw: drawBulkhead },
  barrier: { w: 16, h: 32, px: 8, py: 32, draw: drawBarrier },
  fuelRack: { w: 40, h: 27, px: 20, py: 27, draw: drawFuelRack },
  generator: { w: 34, h: 26, px: 17, py: 26, draw: drawGenerator },
  iceSpire: {
    w: 34,
    h: 46,
    px: 17,
    py: 46,
    draw: crystals(
      34,
      46,
      [
        [8, 4, 24],
        [27, 31, 28],
        [17, 19, 44],
      ],
      ICE,
      'cyan3',
      5,
    ),
  },
  iceShard: {
    w: 18,
    h: 20,
    px: 9,
    py: 20,
    draw: crystals(
      18,
      20,
      [
        [5, 3, 12],
        [11, 13, 19],
      ],
      ICE,
      'cyan3',
      8,
    ),
  },
  basaltSpire: {
    w: 36,
    h: 42,
    px: 18,
    py: 42,
    draw: crystals(
      36,
      42,
      [
        [9, 6, 26],
        [28, 31, 22],
        [18, 17, 41],
      ],
      BASALT,
      'amber1',
      11,
    ),
  },
  basaltShard: {
    w: 20,
    h: 18,
    px: 10,
    py: 18,
    draw: crystals(
      20,
      18,
      [
        [6, 4, 11],
        [13, 15, 17],
      ],
      BASALT,
      'amber1',
      14,
    ),
  },
};
