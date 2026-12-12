import type { LevelTemplate } from './levelData';

export const TRITON = 2;
export const EXIT = 1664;
export const DECK = 832;
export const LOCK = { left: 704, width: 128, bottom: DECK - 64, consoleX: 1320, consoleY: 640 };
export function shapeIce(map: number[][], template: LevelTemplate): void {
  const T = template.tileK;
  for (let c = EXIT / 32; c < template.cols; c++) {
    const floor = Math.round(iceHeight(c * 32 + 16) / 32);
    for (let r = 0; r < template.rows; r++) map[r][c] = r < floor ? T.EMPTY : r === floor ? T.SURFACE : T.FILL_B;
    for (const { col, width, row } of template.fixedPlatforms)
      if (c >= col && c < col + width) map[row][c] = T.SURFACE;
  }
}

export function iceHeight(x: number) {
  const distance = Math.max(0, x - EXIT);
  return (
    DECK +
    Math.min(1, distance / 250) *
      (-30 + 36 * Math.sin(distance / 142) + 10 * Math.sin(distance / 61) + 2 * Math.sin(distance / 23))
  );
}
