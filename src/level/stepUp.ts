export interface SolidQuery {
  solidCell(c: number, r: number): boolean;
}

export interface StepBody {
  x: number;
  y: number;
  halfW: number;
  h: number;
}

const MAX_STEP = 32;

export function stepUpHeight(t: SolidQuery, b: StepBody, dir: -1 | 1, maxStep = MAX_STEP, cell = 32): number {
  const ahead = Math.floor((b.x + dir * (b.halfW + 2)) / cell);
  const feetRow = Math.floor((b.y - 1) / cell);
  if (!t.solidCell(ahead, feetRow)) return 0;
  let top = feetRow;
  while (t.solidCell(ahead, top - 1)) {
    top--;
    if (b.y - top * cell > maxStep) return 0;
  }
  const rise = b.y - top * cell;
  if (rise <= 0 || rise > maxStep) return 0;

  const newFeet = top * cell;
  const x0 = Math.floor((b.x + dir * 4 - b.halfW) / cell),
    x1 = Math.floor((b.x + dir * 4 + b.halfW - 1) / cell);
  const y0 = Math.floor((newFeet - b.h) / cell),
    y1 = Math.floor((newFeet - 1) / cell);
  for (let r = y0; r <= y1; r++) for (let c = x0; c <= x1; c++) if (t.solidCell(c, r)) return 0;
  return rise;
}
