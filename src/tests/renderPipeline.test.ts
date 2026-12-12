import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => {
  class Controller {
    active = true;
    constructor(
      public camera: unknown,
      public renderNode: string,
    ) {}
  }
  class BaseFilterShader {
    programManager = { setUniform: vi.fn() };
    constructor(..._args: unknown[]) {}
  }
  return {
    default: {
      WEBGL: 2,
      CANVAS: 1,
      Filters: { Controller },
      Renderer: { WebGL: { RenderNodes: { BaseFilterShader } } },
    },
  };
});

const { installPipeline } = await import('../render/RenderPipeline');
const { DEFAULT_GRAPHICS, toggleView, nextPreset } = await import('../render/GraphicsSettings');

function fakeScene(rendererType: number) {
  const added: unknown[] = [];
  const camera = {
    filters: {
      external: {
        add: (c: unknown) => {
          added.push(c);
          return c;
        },
        addDisplacement: (key: string) => {
          const c = { kind: 'displacement', key, active: true };
          added.push(c);
          return c;
        },
      },
    },
  };
  const textures = new Set<string>();
  const scene = {
    sys: { game: { renderer: { type: rendererType } } },
    textures: {
      exists: (k: string) => textures.has(k),
      get: () => ({}),
      addDynamicTexture: (k: string) => {
        textures.add(k);
        return { key: k };
      },
    },
  };
  return { scene, camera, added };
}

describe('installPipeline', () => {
  it('adds heat haze then the retro filter to a world camera on WebGL', () => {
    const { scene, camera, added } = fakeScene(2);
    const p = installPipeline(scene as never, camera as never, 'world');
    expect(added).toHaveLength(2);
    expect(added[0]).toMatchObject({ kind: 'displacement', key: 'haze-map', active: false });
    expect(p.retro).toBe(added[1]);
    expect(p.retro).toMatchObject({
      renderNode: 'FilterRetro',
      block: 2,
      quantize: true,
      spread: 1,
      hardAlpha: false,
    });
  });

  it('adds nothing on the Canvas renderer', () => {
    const { scene, camera, added } = fakeScene(1);
    const p = installPipeline(scene as never, camera as never, 'world');
    expect(added).toHaveLength(0);
    expect(p.retro).toBeUndefined();
    expect(() => p.apply(DEFAULT_GRAPHICS)).not.toThrow();
  });

  it('keeps UI crisp: no dither, 2px grid, hard alpha, no haze', () => {
    const { scene, camera, added } = fakeScene(2);
    const p = installPipeline(scene as never, camera as never, 'ui');
    expect(added).toHaveLength(1);
    expect(p.haze).toBeUndefined();
    expect(p.retro).toMatchObject({ block: 2, spread: 0, hardAlpha: true, quantize: true });
  });

  it('follows settings changes', () => {
    const { scene, camera } = fakeScene(2);
    const p = installPipeline(scene as never, camera as never, 'world');
    p.apply(toggleView(DEFAULT_GRAPHICS));
    expect(p.retro!.block).toBe(3);
    p.apply(nextPreset(DEFAULT_GRAPHICS));
    expect(p.retro!.active).toBe(true);
    expect(p.retro!.quantize).toBe(false);
  });
});
