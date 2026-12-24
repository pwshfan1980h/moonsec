import type { LevelTemplate } from '../data/levelData';

export interface PlannedBlock {
  kind: 'cover' | 'wall' | 'floor';
  col: number;
  row: number;
  w: number;
  h: number;
}

const TILE = 32;
const COVER_WORLDS: ReadonlySet<number> = new Set([1, 3]);
const FRAGILE: Record<number, (row: number) => boolean> = {
  1: (row) => row < 18,
  2: (row) => row === 18 || row === 15,
  3: (row) => row < 15,
  4: () => true,
};

export function planCover(
  world: number,
  t: LevelTemplate,
  keepClear: readonly { x: number; r: number }[],
): PlannedBlock[] {
  const out: PlannedBlock[] = [];
  for (const wall of t.fixedWalls)
    for (let r = wall.height % 2; r + 1 < wall.height; r += 2)
      out.push({ kind: 'wall', col: wall.col, row: wall.rowStart + r, w: 1, h: 2 });
  if (!COVER_WORLDS.has(world)) return out;
  for (const p of t.fixedPlatforms) {
    if (FRAGILE[world](p.row) || p.width < 16) continue;
    for (const share of [0.28, 0.72]) {
      const col = p.col + Math.floor(p.width * share);
      const x = (col + 0.5) * TILE;
      if (keepClear.some((k) => Math.abs(k.x - x) < k.r)) continue;
      out.push({ kind: 'cover', col, row: p.row - 2, w: 1, h: 2 });
    }
  }
  return out;
}

export function planFloors(
  world: number,
  t: LevelTemplate,
  keepClear: readonly { x: number; y: number }[],
): PlannedBlock[] {
  const fragile = FRAGILE[world];
  if (!fragile) return [];
  const out: PlannedBlock[] = [];
  for (const p of t.fixedPlatforms) {
    if (!fragile(p.row)) continue;
    for (let c = 0; c + 1 < p.width; c += 2) {
      const w = p.width - c === 3 ? 3 : 2;
      const col = p.col + c;
      const x = (col + w / 2) * TILE;
      if (!keepClear.some((k) => Math.abs(k.x - x) < 120 && Math.abs(k.y - p.row * TILE) < 60))
        out.push({ kind: 'floor', col, row: p.row, w, h: 1 });
      if (w === 3) break;
    }
  }
  return out;
}
