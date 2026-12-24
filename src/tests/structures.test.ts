import { describe, expect, it } from 'vitest';
import { LEVEL_CONFIGS } from '../data/levelConfigs';
import { ELITES, planElites, quicken } from '../entities/elite';
import { BASE_SCALING } from '../entities/foes/scaling';
import { planCover, planFloors } from '../world/structurePlan';

describe('elite enemies', () => {
  it('adds the planned number and never promotes swarm units', () => {
    const units = ['tick', 'wasp', 'hornet', 'jackal', 'manta', 'burrower'];
    for (const [world, wave, n] of [
      [1, 1, 0],
      [1, 2, 1],
      [3, 1, 1],
      [3, 2, 2],
      [4, 2, 2],
      [2, 1, 0],
    ]) {
      const plan = planElites(world, wave, units);
      expect(plan).toHaveLength(units.length);
      expect(plan.filter(Boolean), `${world}/${wave}`).toHaveLength(n);
      for (const i of [0, 3, 5]) expect(plan[i]).toBeUndefined();
    }
    expect(planElites(3, 2, ['tick', 'jackal'])).toEqual([undefined, undefined]);
  });

  it('makes every elite tougher and swift ones faster', () => {
    for (const e of Object.values(ELITES)) expect(e.hp).toBeGreaterThan(1);
    const fast = quicken(BASE_SCALING);
    expect(fast.attackSpeed).toBeGreaterThan(BASE_SCALING.attackSpeed);
    expect(fast.shootInterval).toBeLessThan(BASE_SCALING.shootInterval);
  });
});

describe('breakable structures', () => {
  it('never lets the deck you spawn on, or any main deck, break', () => {
    for (const world of [1, 3]) {
      const t = LEVEL_CONFIGS[world].template;
      const floors = planFloors(world, t, []);
      expect(floors.length, `world ${world}`).toBeGreaterThan(0);
      const lowest = Math.max(...t.fixedPlatforms.map((p) => p.row));
      expect(floors.every((f) => f.row < lowest)).toBe(true);
    }
  });

  it('covers a breakable platform exactly once', () => {
    for (const world of [1, 2, 3, 4]) {
      const t = LEVEL_CONFIGS[world].template;
      const seen = new Set<string>();
      for (const f of planFloors(world, t, []))
        for (let c = f.col; c < f.col + f.w; c++) {
          const key = `${c},${f.row}`;
          expect(seen.has(key), key).toBe(false);
          seen.add(key);
          expect(t.fixedPlatforms.some((p) => p.row === f.row && c >= p.col && c < p.col + p.width)).toBe(true);
        }
    }
  });

  it('keeps the floor under a parked rig and keeps cover off reserved spots', () => {
    const t = LEVEL_CONFIGS[1].template;
    const all = planFloors(1, t, []);
    const spot = { x: (all[0].col + 1) * 32, y: all[0].row * 32 };
    expect(planFloors(1, t, [spot]).length).toBeLessThan(all.length);
    const cover = planCover(1, t, []).filter((b) => b.kind === 'cover');
    expect(cover.length).toBeGreaterThan(0);
    expect(
      planCover(1, t, [{ x: (cover[0].col + 0.5) * 32, r: 100 }]).filter((b) => b.kind === 'cover').length,
    ).toBeLessThan(cover.length);
  });
});
