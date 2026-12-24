import { describe, expect, it } from 'vitest';
import { BREAKABLES, sweptHit } from '../world/breakables';
import { WORLD_PROPS } from '../world/props';
import { scatterProps } from '../world/scatter';
import { VISTAS } from '../world/vistas';
import { TIDE_PARTS } from '../entities/foes/tideArt';
import { fireballPixel } from '../fx/fireball';
import { placeSound } from '../systems/soundField';
import { rasterizePart } from '../rig/raster';
import { isPaletteColor } from '../render/palette';

const box = { left: 100, right: 110, top: 0, bottom: 40 };

describe('breakable scenery', () => {
  it('catches a fast shot that jumps right over a thin prop in one frame', () => {
    expect(sweptHit(box, 130, 20, 60, 0)).toBe(true);
    expect(sweptHit(box, 130, 60, 60, 0)).toBe(false);
    expect(sweptHit(box, 90, 20, 60, 0)).toBe(false);
  });

  it('only names props that exist, and only volatile ones stop shots', () => {
    for (const [name, b] of Object.entries(BREAKABLES)) {
      expect(WORLD_PROPS[name], name).toBeDefined();
      if (b.stops) expect(b.splash, name).toBeGreaterThan(0);
    }
  });

  it('scatters the same breakable layout every time and keeps clear of reserved spots', () => {
    const spans = [{ x0: 0, x1: 4000, y: 700 }];
    const avoid = [{ x: 1200, r: 150 }];
    for (const world of [1, 2, 3, 4]) {
      const props = scatterProps(world, spans, (_x, y) => y, avoid);
      expect(props.length).toBeGreaterThan(8);
      expect(scatterProps(world, spans, (_x, y) => y, avoid)).toEqual(props);
      for (const p of props) {
        expect(BREAKABLES[p.prop], String(p.prop)).toBeDefined();
        expect(Math.abs(p.x - 1200)).toBeGreaterThan(149);
      }
    }
    expect(scatterProps(0, spans, (_x, y) => y, [])).toEqual([]);
  });
});

describe('blast and backdrop art', () => {
  it('burns from white heat to smoke and then clears', () => {
    expect(fireballPixel('fire', 1, 0.5, 0.5, 0)).toBe('cyan3');
    expect(fireballPixel('fire', 0.6, 0.5, 0.5, 0.65)).toMatch(/^hull|hostile/);
    expect(fireballPixel('fire', 0.6, 0.5, 0.5, 1)).toBeUndefined();
  });

  it('draws each new backdrop and creature in palette colours, with strips that wrap cleanly', () => {
    const colours = (r: { data: Uint8Array }) => {
      for (let i = 0; i < r.data.length; i += 4)
        if (r.data[i + 3] && !isPaletteColor([r.data[i], r.data[i + 1], r.data[i + 2]])) return false;
      return true;
    };
    for (const make of Object.values(VISTAS)) {
      const vista = make();
      expect(colours(rasterizePart(vista.sky.spec, 'n', { outline: false }))).toBe(true);
      for (const { strip } of vista.layers) {
        const r = rasterizePart(strip.spec, 'n', { outline: false });
        expect(colours(r), strip.key).toBe(true);
        const top = (x: number) => {
          let y = 0;
          while (y < r.height && !r.data[(y * r.width + x) * 4 + 3]) y++;
          return y;
        };
        const steps = Array.from({ length: r.width - 1 }, (_, x) => Math.abs(top(x + 1) - top(x))).sort(
          (a, b) => a - b,
        );
        const usual = steps[Math.floor(steps.length * 0.995)];
        expect(Math.abs(top(0) - top(r.width - 1)), strip.key).toBeLessThanOrEqual(Math.max(3, usual));
      }
    }
    for (const spec of Object.values(TIDE_PARTS))
      expect(colours(rasterizePart(spec, 'n', { rim: 'cyan2' }))).toBe(true);
  });
});

describe('sound placement', () => {
  const view = { centerX: 1000, centerY: 500, width: 1600 };
  it('pans toward the source and fades with distance without cutting out nearby threats', () => {
    expect(placeSound(view, 1000, 500)).toEqual({ pan: 0, gain: 1 });
    expect(placeSound(view, 300, 500).pan).toBeLessThan(-0.5);
    expect(placeSound(view, 1900, 500).gain).toBeGreaterThan(0.5);
    expect(placeSound(view, 5000, 500).gain).toBeLessThan(0.1);
  });
});
