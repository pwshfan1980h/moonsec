import type Phaser from 'phaser';
import type { GameScene } from '../scenes/GameScene';
import { pal, palCss, type PaletteName } from '../render/palette';
import { mulberry32 } from '../rig/math';
import { EXIT } from '../data/triton';

const skies: PaletteName[][] = [
  ['cold0', 'cold1', 'cyan0', 'hull0'],
  ['hull1', 'hostile0', 'amber0', 'regolith0'],
  ['cold0', 'cold1', 'cold2', 'cyan1'],
  ['cold0', 'cold2', 'regolith2', 'cold1'],
  ['void', 'hostile0', 'amber0', 'hull1'],
];
const debris: PaletteName[] = ['cyan2', 'amber1', 'cyan3', 'cyan3', 'amber1'];

function sky(scene: GameScene) {
  const world = scene.currentNode;
  const key = 'storm-sky-' + world;
  if (!scene.textures.exists(key)) {
    const rng = mulberry32(572 + world);
    const tex = scene.textures.createCanvas(key, 640, 360)!;
    const ctx = tex.getContext();
    const band = skies[world];
    const ramp = ctx.createLinearGradient(0, 0, 0, 360);
    for (let i = 0; i < 4; i++) ramp.addColorStop([0, 0.3, 0.63, 1][i], palCss(band[i]));
    ctx.fillStyle = ramp;
    ctx.fillRect(0, 0, 640, 360);
    const pixel = (x: number, y: number, w: number, h: number, c: PaletteName, alpha = 1) => {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = palCss(c);
      ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
    };
    if (world === 0) {
      for (let i = 0; i < 480; i++) pixel(rng() * 640, rng() * 320, 1, 1, 'cyan3', rng());
      for (let x = 0; x < 640; x++) {
        const y = 87 + 35 * Math.sin(x * 0.011) + 16 * Math.cos(x * 0.057);
        const h = 45 + rng() * 48;
        for (let j = 0; j < h; j++) pixel(x, y - j, 1, 1, 'cyan2', 0.3 * (1 - j / h) ** 3);
      }
    } else {
      const jupiter = world === 3;
      const sun = world === 1 ? 54 : world === 4 ? 119 : 65;
      for (let y = -sun; y < sun; y++) {
        const half = Math.sqrt(sun * sun - y * y);
        pixel(
          452 - half,
          116 + y,
          2 * half,
          1,
          world === 1 ? 'amber1' : y % 18 < 5 ? 'regolith1' : 'regolith2',
          world === 1 ? 0.85 : 0.38,
        );
      }
      for (let i = 0; i < 1500; i++) {
        const x = rng() * 680 - 50,
          y = rng() * 317;
        const drift = 12 * Math.sin(x * 0.026 + y * 0.042) + Math.sin(x * 0.07) * 3;
        pixel(x, y + drift, 4 + rng() * 55, 1 + rng() * 3, i % 3 ? band[0] : band[2], 0.05 + rng() * 0.19);
      }
      if (jupiter) {
        for (let r = 150; r > 0; r--) {
          for (let i = 0; i < r * 3; i++) {
            const a = (i * 2.095) / r;
            const x = 425 + r * Math.cos(a),
              y = 143 + 0.32 * r * Math.sin(a) + Math.sin(a * 3 + r * 0.1) * 6 + rng() * 4;
            const v = Math.sin(r * 0.32 + a * 2);
            pixel(
              x,
              y,
              2,
              1,
              r < 25 ? 'hostile0' : v > 0.6 ? 'regolith2' : v < -0.55 ? 'cold1' : 'regolith1',
              0.56,
            );
          }
        }
      }
      for (let layer = 0; layer < 3; layer++) {
        let noise = 0;
        for (let x = 0; x < 640; x++) {
          noise = noise * 0.93 + (rng() - 0.5) * 5;
          const top = 194 + layer * 52 + 23 * Math.sin(x * 0.024 + layer * 4) + 14 * Math.sin(x * 0.081) + noise;
          if (jupiter) {
            pixel(x, top, 1, 366 - top, layer === 1 ? 'cold1' : 'cold0', 0.42);
            pixel(x, top, 1, rng() * 10, 'hull6', 0.18);
          } else {
            const vent = world === 4 ? Math.max(0, 94 - Math.abs(x - 145) * 1.1) : 0;
            const y = top - vent;
            pixel(x, y, 1, 366 - y, layer === 2 ? 'void' : layer ? 'hull0' : 'regolith0', 0.61 + layer * 0.17);
            pixel(x, y, 1, 1 + rng() * 6, 'amber0', 0.32);
            if (vent > 12 && (x % 17 < 2 || vent > 85)) pixel(x, y, 1, rng() * 21, 'amber1', 0.63);
            if (x % 37 === 0) pixel(x, y - 24, 1, 26, 'hull1', 0.75);
          }
        }
      }
    }
    tex.refresh();
  }
  return scene.add.image(960, 540, key).setScale(3).setScrollFactor(0).setDepth(0.4);
}

export class Storm {
  private wind: Phaser.GameObjects.Graphics;
  private bolt: Phaser.GameObjects.Graphics;
  private cloud: Phaser.GameObjects.TileSprite;
  private time = 0;
  private readonly random;
  private motes;
  flash = 0;
  constructor(private scene: GameScene) {
    const world = scene.currentNode;
    if (!scene.expedition) sky(scene);
    const random = (this.random = mulberry32(871 + world));
    this.wind = scene.add.graphics().setDepth(12).setScrollFactor(0);
    this.bolt = scene.add.graphics().setDepth(1.16).setScrollFactor(0);
    this.motes = Array.from({ length: world === 2 ? 250 : 155 }, () => ({
      x: random() * 1920,
      y: random() * 1080,
      s: random() + 0.3,
    }));
    const key = 'squall-' + world;
    if (!scene.textures.exists(key)) {
      const tex = scene.textures.createCanvas(key, 512, 256)!;
      const ctx = tex.getContext();
      ctx.fillStyle = palCss(debris[world]);
      for (let i = 0; i < 850; i++) {
        ctx.globalAlpha = random() * 0.1;
        const x = random() * 512;
        ctx.fillRect(x, random() * 72 + 96 + 40 * Math.sin((x * Math.PI) / 256), random() * 70, random() * 7);
      }
      tex.refresh();
    }
    this.cloud = scene.add
      .tileSprite(960, 540, 1920, 1080, key)
      .setTileScale(4, 4)
      .setDepth(2.7)
      .setScrollFactor(0);
  }
  update(delta: number) {
    const s = this.scene,
      world = s.currentNode;
    const exposure = s.expedition ? Math.max(0, Math.min(1, (s.player.x - EXIT) / 300)) : 1;
    this.time += delta / 1000;
    const speed = [180, 535, 470, 285, 125][world],
      fall = [70, 90, 215, 680, -206][world];
    const g = this.wind.clear();
    this.cloud
      .setTilePosition(this.time * speed * 0.24 + s.cameras.main.scrollX * 0.16, 0)
      .setAlpha(exposure * 0.45);
    if (exposure === 0) return;
    const color = pal(debris[world]);
    const gust = speed * (this.time + 0.16 * Math.sin(this.time * 2.4));
    for (const m of this.motes) {
      const x = Math.floor((m.x + 1920 - ((m.s * gust) % 1920)) % 1920);
      const y = Math.floor((m.y + 1080 + ((m.s * fall * this.time) % 1080)) % 1080);
      const length = m.s * (world === 4 ? 0.014 : 0.035);
      g.lineStyle(m.s > 1 ? 3 : 2, color, exposure * m.s * 0.52).lineBetween(
        x,
        y,
        x - speed * length,
        y + fall * length,
      );
    }
    this.flash = Math.max(0, this.flash - delta / 330);
    if (!this.flash && this.random() < delta / (world === 3 ? 2800 : 5700)) {
      this.flash = 1;
      let x = 190 + this.random() * 1540;
      const b = this.bolt.clear();
      for (let y = 0; y < 704; y += 32) {
        const next = x + (this.random() - 0.5) * 90;
        b.lineStyle(16, color, 0.18).lineBetween(x, y, next, y + 32);
        b.lineStyle(4, color).lineBetween(x, y, next, y + 32);
        if (this.random() < 0.2) b.lineStyle(2, color, 0.7).lineBetween(x, y, x + 84, y + 63);
        x = next;
      }
    }
    this.bolt.setAlpha(this.flash * exposure);
    if (this.flash > 0) g.fillStyle(color, this.flash * 0.08 * exposure).fillRect(0, 0, 1920, 1080);
  }
}
