import { it, expect } from 'vitest';
import { sequenceFor, enterStep } from '../systems/Sequence';
import { sticks, padInput } from '../systems/Controls';
import { lunarHeight, volcanicHeight } from '../level/Relief';
import { LEVEL_CONFIGS } from '../data/levelConfigs';
import { rescueDock, parkingSpots } from '../level/docks';
import { TerrainProbe } from '../fx/terrain';
import { buildMap } from '../data/levelData';
import { iceHeight, shapeIce, TRITON, EXIT, DECK } from '../data/triton';

it('supports full speed retreat with independent aim and a neutral dead zone', () => {
  const { x, y, aim } = sticks([-1, 0.08, 1, -1]);
  expect(x).toBeCloseTo(-1);
  expect(y).toBe(0);
  expect(aim).toBeCloseTo(-Math.PI / 4);
  expect(sticks([0, 0, 0.05, 0.1]).aim).toBeUndefined();
});
it('keeps jet thrust separate from D-pad edges and ignores held directions', () => {
  const pad = { axes: [0, -1, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  const poll = () => padInput.poll(pad as unknown as Gamepad);
  poll();
  expect(padInput.direction).toBeUndefined();
  expect(padInput.jetPressed).toBe(true);
  pad.axes[1] = 0;
  pad.buttons[12].pressed = true;
  poll();
  expect(padInput.direction).toBe(12);
  expect(padInput.jetPressed).toBe(false);
  poll();
  expect(padInput.direction).toBeUndefined();
  padInput.poll();
});
it('preserves completed rows on a missed step', () => {
  expect(sequenceFor(0, 0)[0]).toHaveLength(3);
  const rows = sequenceFor(4, 1);
  expect(rows).toHaveLength(2);
  let state = { row: 0, index: 0, error: false };
  for (const step of rows[0]) state = enterStep(rows, state.row, state.index, step);
  expect(state).toEqual({ row: 1, index: 0, error: false });
  expect(enterStep(rows, 1, 1, rows[1][0])).toEqual({ row: 1, index: 0, error: true });
  for (const step of rows[1]) state = enterStep(rows, state.row, state.index, step);
  expect(state.row).toBe(2);
});
it('keeps natural terrain continuous, inside world bounds and walkable', () => {
  expect(iceHeight(EXIT)).toBe(DECK);
  for (const sample of [iceHeight, lunarHeight(LEVEL_CONFIGS[0].template.map!), volcanicHeight]) {
    const heights = Array.from({ length: 6401 }, (_, x) => sample(x));
    expect(Math.max(...heights)).toBeLessThan(1080);
    expect(Math.max(...heights.slice(1).map((v, i) => Math.abs(v - heights[i])))).toBeLessThan(0.85);
  }
});
it('offers unlimited replacement pads in each setting and respects sealed gates', () => {
  expect(LEVEL_CONFIGS).toHaveLength(5);
  for (const { nodeIndex, template } of LEVEL_CONFIGS) {
    const tiles = buildMap(template, 1234);
    if (nodeIndex === TRITON) shapeIce(tiles, template);
    const pads = parkingSpots(new TerrainProbe(tiles, template.tileK.EMPTY));
    const count = pads.length;
    for (let x = 220; x < 6340; x += 219) {
      const point = rescueDock(pads, x, 830);
      expect(Math.abs(point.x - x)).toBeLessThan(850);
      expect(Math.abs(point.x - x)).toBeGreaterThan(180);
    }
    expect(pads).toHaveLength(count);
    if (nodeIndex === TRITON) expect(rescueDock(pads, 500, 832, 656).x).toBeLessThan(656);
  }
});
