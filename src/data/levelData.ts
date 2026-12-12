import { parseLevelMap, type LevelMap } from '../level/levelMap';
import { autotile } from '../world/autotile';
import type { Dressing } from '../world/dressing';
import { SURFACE_OPS_DRESSING } from './maps/surface-ops.dressing';
import surfaceOpsMap from './maps/surface-ops.txt?raw';

const TILE = {
  EMPTY: -1,
  SURFACE: 0,
  SURFACE_VAR: 1,
  FILL_A: 7,
  FILL_B: 13,
} as const;

const TILE_VIOLET = {
  EMPTY: -1,
  SURFACE: 0,
  SURFACE_VAR: 1,
  FILL_A: 3,
  FILL_B: 6,
} as const;

type TileConstants = { EMPTY: number; SURFACE: number; SURFACE_VAR: number; FILL_A: number; FILL_B: number };

export type LevelTemplate = {
  cols: number;
  rows: number;
  hasGround: boolean;
  groundRow: number;
  fillBelow: boolean;
  hasCeiling: boolean;
  ceilingRow: number;
  fixedArenaWalls: boolean;
  tileK: TileConstants;
  fixedPlatforms: { col: number; row: number; width: number }[];
  fixedWalls: { col: number; rowStart: number; height: number }[];
  fixedGaps: { col: number; width: number; depth: number }[];

  map?: LevelMap;

  dressing?: readonly Dressing[];
};

export function buildMap(tmpl: LevelTemplate, _seed: number): number[][] {
  const T = tmpl.tileK;
  if (tmpl.map) return autotile(tmpl.map);

  const map = Array.from({ length: tmpl.rows }, () => Array<number>(tmpl.cols).fill(T.EMPTY));

  if (tmpl.hasGround) {
    for (let c = 0; c < tmpl.cols; c++) {
      map[tmpl.groundRow][c] = T.SURFACE;
      if (tmpl.fillBelow) {
        for (let r = tmpl.groundRow + 1; r < tmpl.rows; r++) {
          map[r][c] = r === tmpl.groundRow + 1 ? T.FILL_A : T.FILL_B;
        }
      }
    }
  }

  if (tmpl.hasCeiling) {
    for (let c = 0; c < tmpl.cols; c++) {
      map[tmpl.ceilingRow][c] = T.FILL_B;
      if (tmpl.ceilingRow + 1 < tmpl.rows) map[tmpl.ceilingRow + 1][c] = T.FILL_A;
    }
  }

  if (tmpl.fixedArenaWalls) {
    for (let r = 0; r < tmpl.rows; r++) {
      map[r][0] = T.FILL_B;
      map[r][1] = T.FILL_B;
      map[r][tmpl.cols - 1] = T.FILL_B;
      map[r][tmpl.cols - 2] = T.FILL_B;
    }
  }

  for (const gap of tmpl.fixedGaps) {
    for (let c = gap.col; c < gap.col + gap.width && c < tmpl.cols; c++) {
      const floorRow = Math.min(tmpl.rows - 1, tmpl.groundRow + gap.depth);
      for (let r = tmpl.groundRow; r < floorRow; r++) map[r][c] = T.EMPTY;
      map[floorRow][c] = T.SURFACE;
    }
  }

  for (const fp of tmpl.fixedPlatforms) {
    for (let w = 0; w < fp.width; w++) {
      const c = fp.col + w;
      if (c >= 0 && c < tmpl.cols) map[fp.row][c] = T.SURFACE;
    }
  }

  for (const fw of tmpl.fixedWalls) {
    for (let h = 0; h < fw.height; h++) {
      const r = fw.rowStart + h;
      if (r >= 0 && r < tmpl.rows && fw.col >= 0 && fw.col < tmpl.cols) map[r][fw.col] = T.FILL_B;
    }
  }

  return map;
}

const SURFACE_OPS_MAP = parseLevelMap(surfaceOpsMap, 'surface-ops.txt');

export const TMPL_SURFACE_OPS: LevelTemplate = {
  cols: SURFACE_OPS_MAP.cols,
  rows: SURFACE_OPS_MAP.rows,
  hasGround: true,
  groundRow: 30,
  fillBelow: true,
  hasCeiling: false,
  ceilingRow: 0,
  fixedArenaWalls: false,
  tileK: TILE,
  fixedPlatforms: [],
  fixedWalls: [],
  fixedGaps: [],
  map: SURFACE_OPS_MAP,
  dressing: SURFACE_OPS_DRESSING,
};

export const TMPL_TRADE_LANES: LevelTemplate = {
  cols: 200,
  rows: 34,
  hasGround: false,
  groundRow: 30,
  fillBelow: false,
  hasCeiling: true,
  ceilingRow: 3,
  fixedArenaWalls: false,
  tileK: TILE,
  fixedPlatforms: [
    { col: 4, row: 22, width: 26 },
    { col: 35, row: 22, width: 28 },
    { col: 68, row: 22, width: 28 },
    { col: 101, row: 22, width: 29 },
    { col: 135, row: 22, width: 29 },
    { col: 169, row: 22, width: 27 },

    { col: 30, row: 16, width: 14 },
    { col: 75, row: 14, width: 14 },
    { col: 120, row: 16, width: 14 },
    { col: 163, row: 14, width: 14 },
  ],
  fixedWalls: [
    { col: 66, rowStart: 10, height: 12 },
    { col: 134, rowStart: 10, height: 12 },
  ],
  fixedGaps: [],
};

export const TMPL_DEEP_FACILITY: LevelTemplate = {
  cols: 200,
  rows: 34,
  hasGround: true,
  groundRow: 26,
  fillBelow: true,
  hasCeiling: true,
  ceilingRow: 8,
  fixedArenaWalls: false,
  tileK: TILE_VIOLET,
  fixedPlatforms: [
    { col: 37, row: 20, width: 11 },
    { col: 109, row: 17, width: 8 },
    { col: 138, row: 18, width: 7 },
    { col: 181, row: 15, width: 9 },
  ],
  fixedWalls: [],
  fixedGaps: [],
};

export const TMPL_ORBITAL: LevelTemplate = {
  cols: 200,
  rows: 34,
  hasGround: false,
  groundRow: 30,
  fillBelow: false,
  hasCeiling: false,
  ceilingRow: 0,
  fixedArenaWalls: false,
  tileK: TILE,
  fixedPlatforms: [
    { col: 3, row: 23, width: 22 },
    { col: 29, row: 21, width: 20 },
    { col: 54, row: 24, width: 20 },
    { col: 79, row: 20, width: 21 },
    { col: 105, row: 23, width: 20 },
    { col: 130, row: 19, width: 21 },
    { col: 156, row: 22, width: 20 },
    { col: 181, row: 20, width: 16 },

    { col: 34, row: 13, width: 12 },
    { col: 84, row: 12, width: 12 },
    { col: 134, row: 11, width: 12 },
    { col: 172, row: 13, width: 12 },
  ],
  fixedWalls: [],
  fixedGaps: [],
};

export const TMPL_NEXUS_CORE: LevelTemplate = {
  cols: 200,
  rows: 34,
  hasGround: true,
  groundRow: 30,
  fillBelow: true,
  hasCeiling: true,
  ceilingRow: 4,
  fixedArenaWalls: true,
  tileK: TILE,
  fixedPlatforms: [
    { col: 28, row: 20, width: 18 },
    { col: 88, row: 18, width: 20 },
    { col: 151, row: 20, width: 18 },
  ],
  fixedWalls: [
    { col: 62, rowStart: 5, height: 13 },
    { col: 138, rowStart: 5, height: 13 },
  ],
  fixedGaps: [],
};
