import Phaser from 'phaser';
import { PALETTE_RGB } from '../palette';
import { BURSTS, RETRO_FRAG, SHOCKS } from '../shaders/retro.frag';

export const RETRO_NODE = 'FilterRetro';

export class RetroFilter extends Phaser.Filters.Controller {
  block = 2;

  spread = 1;

  quantize = true;

  scanlines = 0;

  hardAlpha = false;
  lamp = [0, 0, 0, 0];
  flash = 0;
  threat = [0, 0, 0, 0];
  readonly bursts = new Float32Array(BURSTS * 4);
  readonly shocks = new Float32Array(SHOCKS * 4);

  constructor(camera: Phaser.Cameras.Scene2D.Camera) {
    super(camera, RETRO_NODE);
  }
}

const PALETTE_UNIFORM = new Float32Array(PALETTE_RGB.flatMap(([r, g, b]) => [r / 255, g / 255, b / 255]));

export class FilterRetroNode extends Phaser.Renderer.WebGL.RenderNodes.BaseFilterShader {
  constructor(manager: Phaser.Renderer.WebGL.RenderNodes.RenderNodeManager) {
    super(RETRO_NODE, manager, undefined, RETRO_FRAG);
  }

  setupUniforms(
    controller: Phaser.Filters.Controller,
    drawingContext: Phaser.Renderer.WebGL.DrawingContext,
  ): void {
    const c = controller as RetroFilter;
    const pm = this.programManager;
    pm.setUniform('uResolution', [drawingContext.width, drawingContext.height]);
    pm.setUniform('uBlock', Math.max(1, c.block));
    pm.setUniform('uSpread', c.spread);
    pm.setUniform('uQuantize', c.quantize ? 1 : 0);
    pm.setUniform('uScanlines', c.scanlines);
    pm.setUniform('uHardAlpha', c.hardAlpha ? 1 : 0);
    pm.setUniform('uLamp', c.lamp);
    pm.setUniform('uBurst[0]', c.bursts);
    pm.setUniform('uShock[0]', c.shocks);
    pm.setUniform('uThreat', c.threat);
    pm.setUniform('uFlash', c.flash);
    pm.setUniform('uPalette[0]', PALETTE_UNIFORM);
  }
}
