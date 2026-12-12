import type { Rgb } from './palette';

function bayer2(x: number, y: number): number {
  x = Math.floor(x);
  y = Math.floor(y);
  const v = x * 0.5 + y * y * 0.75;
  return v - Math.floor(v);
}

export function bayer4(x: number, y: number): number {
  return bayer2(x * 0.5, y * 0.5) * 0.25 + bayer2(x, y);
}

const W: Rgb = [0.3, 0.59, 0.11];

function dist(a: Rgb, b: readonly number[]): number {
  const dr = a[0] - b[0],
    dg = a[1] - b[1],
    db = a[2] - b[2];
  return dr * dr * W[0] + dg * dg * W[1] + db * db * W[2];
}

export function pickColor(rgb: Rgb, palette: readonly Rgb[], cellX: number, cellY: number, spread: number): Rgb {
  let d1 = Infinity,
    d2 = Infinity;
  let c1: Rgb = rgb,
    c2: Rgb = rgb;
  for (const p of palette) {
    const d = dist(rgb, p);
    if (d < d1) {
      d2 = d1;
      c2 = c1;
      d1 = d;
      c1 = p;
    } else if (d < d2) {
      d2 = d;
      c2 = p;
    }
  }
  const s1 = Math.sqrt(d1),
    s2 = Math.sqrt(d2);

  const p2 = s1 < 0.006 ? 0 : s1 / Math.max(s1 + s2, 1e-6);
  return p2 * spread > bayer4(cellX, cellY) + 1 / 32 ? c2 : c1;
}

export function rampPick<T>(ramp: readonly T[], v: number, x: number, y: number): T {
  const t = bayer4(x, y) - 0.47;
  const i = Math.round(Math.max(0, Math.min(1, v)) * (ramp.length - 1) + t * 0.9);
  return ramp[Math.max(0, Math.min(ramp.length - 1, i))];
}
