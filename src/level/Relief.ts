import { pal, palCss, type PaletteName } from '../render/palette';
import { iceHeight, EXIT } from '../data/triton';
import type { GameScene } from '../scenes/GameScene';
import type { LevelMap } from './levelMap';

export function lunarHeight(map: LevelMap) {
  const floor = Array.from({ length: map.cols }, (_, col) => {
    let row = map.rows;
    while (row > 28 && ['solid', 'plate'].includes(map.cells[row - 1][col])) row--;
    return row * 32;
  });
  const sample = (col: number) => floor[Math.min(floor.length - 1, Math.max(0, col))];
  const smooth = (col: number) =>
    (sample(col - 2) + 4 * sample(col - 1) + 6 * sample(col) + 4 * sample(col + 1) + sample(col + 2)) / 16;
  return (x: number) => {
    const u = x / 32 - 0.5,
      i = Math.floor(u),
      t = u - i;
    const a = smooth(i - 1),
      b = smooth(i),
      c = smooth(i + 1),
      d = smooth(i + 2);
    return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  };
}

export function volcanicHeight(x: number) {
  const t = Math.max(0, x - 390);
  return 960 - Math.min(1, t / 220) * (26 + 24 * Math.sin(t / 121) + 14 * Math.sin(t / 64) + 3 * Math.sin(t / 19));
}

export class Relief {
  readonly height: (x: number) => number | undefined;
  constructor(private scene: GameScene) {
    const map = scene.levelTemplate.map;
    this.height = map
      ? lunarHeight(map)
      : scene.expedition
        ? (x) => (x < EXIT ? undefined : iceHeight(x))
        : volcanicHeight;
    const layer = scene.groundLayer!;
    layer.forEachTile((tile) => {
      const cell = map?.cells[tile.y][tile.x];
      if (cell && cell !== 'solid' && cell !== 'plate') return;
      if (tile.y < (map ? 28 : scene.expedition ? 23 : 30) || this.height(tile.pixelX) === undefined) return;
      tile.visible = false;
      tile.resetCollision();
    });
    const world = scene.physics.world;
    world.on('worldstep', this.step, this);
    scene.events.once('shutdown', () => world.off('worldstep', this.step, this));
    this.paint();
  }
  private step() {
    const s = this.scene;
    for (const body of s.physics.world.bodies) {
      if (!body.enable || !body.gameObject?.active) continue;
      const y = this.height(body.center.x);
      if (y === undefined) continue;
      if (!body.allowGravity) {
        if (body.center.y >= y) s.collisions.hitFloor(body.gameObject);
        continue;
      }
      if (body.velocity.y < 0 || body.blocked.down) continue;
      const previous = this.height(body.prev.x + body.halfWidth);
      const onSlope = previous !== undefined && Math.abs(body.prev.y + body.height - previous) < 1.5;
      if (body.bottom < y && !(onSlope && y - body.bottom < 14)) continue;
      body.position.y = y - body.height;
      body.velocity.y = 0;
      body.blocked.down = true;
      body.blocked.none = false;
      body.updateCenter();
    }
  }
  private paint() {
    const scene = this.scene;
    const ice = scene.expedition,
      lava = scene.currentNode === 4;
    const colors: PaletteName[] = ice
      ? ['hull0', 'cold0', 'cold1', 'cold2', 'cyan1', 'cyan3']
      : lava
        ? ['void', 'hull0', 'regolith0', 'hostile0', 'amber0', 'amber1']
        : ['hull0', 'hull1', 'hull2', 'hull3', 'hull4', 'hull6'];
    const palette = colors.map(palCss);
    const key = 'strata-' + scene.currentNode;
    if (!scene.textures.exists(key)) {
      const tex = scene.textures.createCanvas(key, 3200, 200)!;
      const ctx = tex.getContext();
      for (let x = 0; x < 3200; x++) {
        const y = this.height(x * 2);
        if (y === undefined) continue;
        const top = Math.round((y - 688) / 2);
        const slope = (this.height(x * 2 + 6) ?? y) - y;
        for (let d = 0; d < 200 - top; d++) {
          const fault =
            Math.sin(x * 0.071 + d * 0.06) + Math.sin(x * 0.18 - d * 0.12) + 0.4 * Math.sin(x * 0.33 + d * 0.22);
          const layer = d + fault * 4 + Math.sin(x / 30) * 3;
          const noise = Math.sin(135 * x + d * 21) * 0.32 + Math.cos(x * 3.44 + d * 1.79) * 0.3;
          let value = layer < 9 ? 3 : layer < 23 ? 2 : layer < 46 ? 1 : 0;
          if (d > 3 && (Math.abs(fault) < 0.12 || noise > 0.39)) value++;
          if (d > 5 && Math.sin(layer * 0.42) > 0.92) value--;
          if (lava && d > 7 && Math.abs(fault) < 0.045) value = 4;
          if (d < 2 + noise * 2) value = slope > 1 ? 4 : 5;
          ctx.fillStyle = palette[Math.max(0, value)];
          ctx.fillRect(x, top + d, 1, 1);
        }
      }
      tex.refresh();
    }
    scene.add.image(0, 688, key).setOrigin(0).setScale(2).setDepth(4.05);
    scene.add.rectangle(-400, 1088, 7200, 700, pal('void')).setOrigin(0).setDepth(4.04);
  }
}
