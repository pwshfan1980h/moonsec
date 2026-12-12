import Phaser from 'phaser';
import { devParams } from '../dev/devParams';
import { blockSize, loadGraphicsSettings, type GraphicsSettings } from './GraphicsSettings';
import { RetroFilter } from './filters/RetroFilter';

let current: GraphicsSettings | undefined;

export function graphics(): GraphicsSettings {
  current ??= loadGraphicsSettings(devParams().gfx);
  return current;
}

export function setGraphics(s: GraphicsSettings): void {
  current = s;
}

export interface CameraPipeline {
  retro?: RetroFilter;

  haze?: { controller: Phaser.Filters.Controller; texture: Phaser.Textures.DynamicTexture };
  apply(s: GraphicsSettings): void;
}

const HAZE_KEY = 'haze-map';
const HAZE_SIZE = [240, 135] as const;

const HAZE_AMOUNT = 0.006;

function supportsFilters(scene: Phaser.Scene): boolean {
  return scene.sys.game.renderer.type === Phaser.WEBGL;
}

export function installPipeline(
  scene: Phaser.Scene,
  camera: Phaser.Cameras.Scene2D.Camera,
  kind: 'world' | 'ui',
): CameraPipeline {
  if (!supportsFilters(scene)) return { apply: () => undefined };
  let haze: CameraPipeline['haze'];
  if (kind === 'world') {
    let texture = scene.textures.get(HAZE_KEY) as Phaser.Textures.DynamicTexture;
    if (!scene.textures.exists(HAZE_KEY))
      texture = scene.textures.addDynamicTexture(HAZE_KEY, HAZE_SIZE[0], HAZE_SIZE[1])!;
    const controller = camera.filters.external.addDisplacement(HAZE_KEY, HAZE_AMOUNT, HAZE_AMOUNT);
    controller.active = false;
    haze = { controller, texture };
  }
  const retro = new RetroFilter(camera);
  camera.filters.external.add(retro);
  const pipeline: CameraPipeline = {
    retro,
    haze,
    apply(s) {
      const on = s.grid || s.quantize;
      retro.active = on || kind === 'world';
      retro.block = !s.grid ? 1 : kind === 'world' ? blockSize(s) : 2;
      retro.quantize = s.quantize;
      retro.spread = kind === 'world' && s.dither ? 1 : 0;
      retro.scanlines = kind === 'world' && s.scanlines ? 1 : 0;
      retro.hardAlpha = kind === 'ui' && s.quantize;
    },
  };
  pipeline.apply(graphics());
  return pipeline;
}
