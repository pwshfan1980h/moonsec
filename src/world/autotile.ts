import type { LevelMap } from '../level/levelMap';
import { hash } from './shade';
import { EDGE, TILE_INDEX, VARIANTS, type DeckShape } from './terrainTiles';

export const EMPTY_TILE = -1;

export function autotile(map: LevelMap): number[][] {
  const ground = (c: number, r: number) => {
    if (c < 0 || c >= map.cols) return true;
    if (r >= map.rows) return true;
    const k = map.cells[r]?.[c];
    return k === 'solid' || k === 'plate';
  };
  const deck = (c: number, r: number) => map.cells[r]?.[c] === 'deck';
  return map.cells.map((line, r) =>
    line.map((cell, c) => {
      const v = Math.floor(hash(c, r, 11) * VARIANTS);
      if (cell === 'empty') return EMPTY_TILE;
      if (cell === 'container') return TILE_INDEX.blank;
      if (cell === 'deck') {
        const shape = ((deck(c - 1, r) ? 0 : 1) | (deck(c + 1, r) ? 0 : 2)) as DeckShape;
        return TILE_INDEX.deck(shape, v & 1);
      }
      const mask =
        (ground(c, r - 1) ? 0 : EDGE.up) |
        (ground(c + 1, r) ? 0 : EDGE.right) |
        (ground(c, r + 1) ? 0 : EDGE.down) |
        (ground(c - 1, r) ? 0 : EDGE.left);
      if (cell === 'plate') return TILE_INDEX.plate(mask, v & 1);
      if (mask === 0 && ground(c, r - 2) && ground(c, r - 3)) return TILE_INDEX.deep(v);
      return TILE_INDEX.regolith(mask, v);
    }),
  );
}
