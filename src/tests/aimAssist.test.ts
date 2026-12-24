import { describe, expect, it } from 'vitest';
import { chooseTarget, solveShot, steadyStick, type AimTarget } from '../systems/aimAssist';

const at = (x: number, y: number, over: Partial<AimTarget> = {}): AimTarget => ({
  x,
  y,
  vx: 0,
  vy: 0,
  halfW: 15,
  halfH: 15,
  ...over,
});
const origin = { x: 0, y: 0 };
const seen = () => true;

describe('steady stick', () => {
  it('ignores the direction flick while the stick springs back', () => {
    let s = steadyStick({ angle: 0, magnitude: 0, live: false }, 0, -1);
    expect(s.angle).toBeCloseTo(-Math.PI / 2);
    const held = s.angle;
    for (const [x, y] of [
      [0.1, -0.6],
      [0.05, -0.2],
      [-0.1, 0.32],
      [0, 0.05],
    ])
      s = steadyStick(s, x, y);
    expect(s.angle).toBe(held);
  });

  it('smooths tiny wobble but follows a real turn at once', () => {
    const start = { angle: 0, magnitude: 1, live: true };
    const wobble = steadyStick(start, Math.cos(0.02), Math.sin(0.02)).angle;
    expect(wobble).toBeGreaterThan(0);
    expect(wobble).toBeLessThan(0.02);
    expect(steadyStick(start, 0, 1).angle).toBeCloseTo(Math.PI / 2);
  });
});

describe('aim assist', () => {
  it('leaves the shot alone when nothing is near the line', () => {
    const s = chooseTarget(origin, 0, [at(300, 200)], undefined, seen);
    expect(s.target).toBeUndefined();
    expect(solveShot(origin, origin, 0, 900, 1000, s)).toBe(0);
  });

  it('never locks through terrain', () => {
    expect(chooseTarget(origin, 0, [at(300, 0)], undefined, () => false).target).toBeUndefined();
  });

  it('keeps the held target when two are almost tied', () => {
    const a = at(400, 30),
      b = at(400, -28);
    expect(chooseTarget(origin, 0, [a, b], undefined, seen).target).toBe(b);
    expect(chooseTarget(origin, 0, [a, b], a, seen).target).toBe(a);
  });

  it('pulls fully near a target and fades to nothing at the edge of the cone', () => {
    const t = at(500, 0);
    const pull = (angle: number) => chooseTarget(origin, angle, [t], undefined, seen).weight;
    expect(pull(0.02)).toBe(1);
    expect(pull(0.14)).toBeLessThan(1);
    expect(pull(0.17)).toBeLessThan(0.05);
  });

  it('leads a crossing target from the real muzzle so the shot connects', () => {
    const t = at(500, 0, { vy: 200 });
    const muzzle = { x: 50, y: -20 },
      speed = 1240;
    const angle = solveShot(origin, muzzle, 0, 900, speed, { target: t, weight: 1 });
    const time = (t.x - muzzle.x) / (Math.cos(angle) * speed);
    expect(Math.abs(muzzle.y + Math.sin(angle) * speed * time - (t.y + t.vy * time))).toBeLessThan(2);
  });

  it('lets the player pick a spot on a large target', () => {
    const boss = at(400, 0, { halfW: 60, halfH: 70 });
    const high = solveShot(origin, origin, -0.08, 900, 1240, { target: boss, weight: 1 });
    expect(high).toBeCloseTo(-0.08, 2);
  });
});
