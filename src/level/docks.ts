import type { TerrainProbe } from '../fx/terrain';

export function parkingSpots(terrain: TerrainProbe) {
  const points: { x: number; y: number }[] = [];
  for (let c = 2; c < terrain.cols - 2; c++) {
    for (let r = terrain.rows - 1; r >= 13; r--) {
      if (!terrain.solidCell(c, r) || terrain.solidCell(c, r - 1)) continue;
      let ok = true;
      for (let k = c - 1; k <= c + 1; k++) {
        if (!terrain.solidCell(k, r)) ok = false;
        for (let i = 1; i <= 4; i++) if (terrain.solidCell(k, r - i)) ok = false;
      }
      if (ok) points.push({ x: c * 32 + 16, y: r * 32 });
    }
  }
  return points;
}

export function rescueDock(points: ReturnType<typeof parkingSpots>, x: number, y: number, limit = Infinity) {
  const candidates = points.filter((p) => p.x < limit);
  const cost = (p: { x: number; y: number }) =>
    Math.abs(Math.abs(p.x - x) - 495) +
    Math.abs(y - p.y) * 0.65 +
    (p.x < x ? 60 : 0) +
    (Math.abs(p.x - x) < 240 ? 800 : 0);
  return candidates.reduce((best, p) => (cost(p) < cost(best) ? p : best));
}
