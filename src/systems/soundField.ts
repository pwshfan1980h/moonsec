import type { MusicTheme } from '../data/levelConfigs';

export interface Placement {
  pan: number;
  gain: number;
}

interface View {
  centerX: number;
  centerY: number;
  width: number;
}

export function placeSound(view: View, x: number, y: number): Placement {
  const half = Math.max(200, view.width / 2);
  const dx = x - view.centerX,
    dy = y - view.centerY;
  const past = Math.max(0, Math.hypot(dx, dy) - half * 0.55) / half;
  return {
    pan: Math.max(-0.85, Math.min(0.85, (dx / half) * 0.75)),
    gain: 1 / (1 + 1.3 * past ** 1.7),
  };
}

export const ROOMS: Record<MusicTheme, { seconds: number; wet: number; tone: number }> = {
  surface: { seconds: 0.9, wet: 0.16, tone: 1900 },
  'trade-lanes': { seconds: 1.4, wet: 0.2, tone: 2600 },
  'deep-facility': { seconds: 2.4, wet: 0.32, tone: 3400 },
  orbital: { seconds: 1.8, wet: 0.24, tone: 3000 },
  'nexus-core': { seconds: 2.1, wet: 0.3, tone: 2200 },
};
