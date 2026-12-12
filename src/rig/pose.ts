import type { PartSpec, PartVariant, Socket } from './parts/types';

export interface Placement {
  part: string;
  spec: PartSpec;
  x: number;
  y: number;
  rot: number;
  variant: PartVariant;

  scaleY?: number;
  alpha?: number;
}

export interface SocketPose {
  x: number;
  y: number;
  a: number;
}

export function sock(p: Placement, s: Socket | string): [number, number] {
  const pt = typeof s === 'string' ? p.spec.sockets?.[s] : s;
  if (!pt) throw new Error(`no socket ${String(s)} on ${p.part}`);
  const dx = pt[0] - p.spec.px,
    dy = (pt[1] - p.spec.py) * (p.scaleY ?? 1);
  const c = Math.cos(p.rot),
    sn = Math.sin(p.rot);
  return [p.x + dx * c - dy * sn, p.y + dx * sn + dy * c];
}

export function worldAngle(a: number, facing: 1 | -1): number {
  return facing > 0 ? a : Math.PI - a;
}
