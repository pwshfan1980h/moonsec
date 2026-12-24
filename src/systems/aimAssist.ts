import { leadTarget } from '../ai/Predict';
import { clamp, smoothstep, wrapAngle } from '../rig/math';

export interface AimTarget {
  x: number;
  y: number;
  vx: number;
  vy: number;
  halfW: number;
  halfH: number;
}

export interface AimSolution<T extends AimTarget> {
  target?: T;
  weight: number;
}

export const AIM_RANGE = 900;
const CONE = 0.15;
const KEEP_CONE = 0.21;
const FULL_PULL = 0.45;
const BODY_SHARE = 0.55;

const ENGAGE = 0.4;
const RELEASE = 0.28;
const SNAPBACK = 0.1;

export interface StickState {
  angle: number;
  magnitude: number;
  live: boolean;
}

export function steadyStick(prev: StickState, rx: number, ry: number): StickState {
  const magnitude = Math.min(1, Math.hypot(rx, ry));
  const live = magnitude > (prev.live ? RELEASE : ENGAGE);
  const letGo = magnitude < 0.8 && magnitude < prev.magnitude - SNAPBACK;
  if (!live || letGo) return { angle: prev.angle, magnitude, live };
  const turn = wrapAngle(Math.atan2(ry, rx) - prev.angle);
  const follow = prev.live ? clamp(0.4 + Math.abs(turn) * 7, 0, 1) : 1;
  return { angle: wrapAngle(prev.angle + turn * follow), magnitude, live };
}

function edgeError(origin: { x: number; y: number }, angle: number, t: AimTarget) {
  const dx = t.x - origin.x,
    dy = t.y - origin.y;
  const distance = Math.hypot(dx, dy) || 1;
  const size = Math.abs(dy / distance) * t.halfW + Math.abs(dx / distance) * t.halfH;
  const half = Math.atan2(size, distance);
  return { distance, half, error: Math.max(0, Math.abs(wrapAngle(Math.atan2(dy, dx) - angle)) - half) };
}

export function chooseTarget<T extends AimTarget>(
  origin: { x: number; y: number },
  angle: number,
  targets: readonly T[],
  held: T | undefined,
  visible: (t: T) => boolean,
): AimSolution<T> {
  let best: T | undefined,
    bestScore = Infinity,
    weight = 0;
  for (const t of targets) {
    const { distance, error } = edgeError(origin, angle, t);
    if (distance > AIM_RANGE) continue;
    const cone = t === held ? KEEP_CONE : CONE;
    if (error > cone) continue;
    const score = error + distance / 9000 - (t === held ? 0.05 : 0);
    if (score >= bestScore || !visible(t)) continue;
    best = t;
    bestScore = score;
    weight = 1 - smoothstep(clamp((error / cone - FULL_PULL) / (1 - FULL_PULL), 0, 1));
  }
  return { target: best, weight };
}

export function solveShot(
  origin: { x: number; y: number },
  muzzle: { x: number; y: number },
  angle: number,
  reach: number,
  speed: number,
  solution: AimSolution<AimTarget>,
): number {
  const free = Math.atan2(
    origin.y + Math.sin(angle) * reach - muzzle.y,
    origin.x + Math.cos(angle) * reach - muzzle.x,
  );
  const t = solution.target;
  if (!t || solution.weight <= 0) return free;
  const { distance, half } = edgeError(origin, angle, t);
  const centre = Math.atan2(t.y - origin.y, t.x - origin.x);
  const offset = clamp(wrapAngle(angle - centre), -half * BODY_SHARE, half * BODY_SHARE);
  const spot = {
    x: origin.x + Math.cos(centre + offset) * distance,
    y: origin.y + Math.sin(centre + offset) * distance,
  };
  const lead = leadTarget(muzzle, spot, { x: t.vx, y: t.vy }, speed);
  const assisted = Math.atan2(lead.y - muzzle.y, lead.x - muzzle.x);
  return free + wrapAngle(assisted - free) * solution.weight;
}
