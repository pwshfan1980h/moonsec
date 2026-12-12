import type { PaletteName } from '../render/palette';
export const RETICLE_SIZE = 15;

const C = 7;

export function reticlePixels(): (PaletteName | null)[][] {
  const g: (PaletteName | null)[][] = Array.from({ length: RETICLE_SIZE }, () =>
    Array<PaletteName | null>(RETICLE_SIZE).fill(null),
  );
  for (let i = 1; i <= 3; i++) {
    g[C - 7 + i][C] = 'cyan2';
    g[C + 7 - i][C] = 'cyan2';
    g[C][C - 7 + i] = 'cyan2';
    g[C][C + 7 - i] = 'cyan2';
  }
  for (const [dx, dy] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    const x = C + dx * 5,
      y = C + dy * 5;
    g[y][x] = 'cyan1';
    g[y][x - dx] = 'cyan1';
    g[y - dy][x] = 'cyan1';
  }
  g[C][C] = 'cyan3';

  const lit = (x: number, y: number) => g[y]?.[x] !== null && g[y]?.[x] !== undefined && g[y][x] !== 'hull0';
  for (let y = 0; y < RETICLE_SIZE; y++)
    for (let x = 0; x < RETICLE_SIZE; x++) {
      if (g[y][x] === null && (lit(x - 1, y) || lit(x + 1, y) || lit(x, y - 1) || lit(x, y + 1)))
        g[y][x] = 'hull0';
    }
  return g;
}
