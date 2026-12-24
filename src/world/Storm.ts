import type Phaser from 'phaser';
import type { GameScene } from '../scenes/GameScene';
import { pal, palCss, type PaletteName } from '../render/palette';
import { mulberry32 } from '../rig/math';
import { EXIT } from '../data/triton';
import { rampPick } from '../render/ditherMath';
import { hash, noise3 } from './shade';

const debris: PaletteName[] = ['cyan2', 'amber1', 'cyan3', 'cyan3', 'amber1'];

function aurora(scene: GameScene) {
  const key = 'storm-sky-0';
  if (!scene.textures.exists(key)) {
    const rng = mulberry32(572);
    const tex = scene.textures.createCanvas(key, 960, 540)!;
    const ctx = tex.getContext();
    const air: PaletteName[] = ['void', 'cold0', 'cold0', 'cold1', 'cold1', 'cyan0', 'cyan1'];
    const curtain: PaletteName[] = ['cold0', 'cold1', 'cyan1', 'green1', 'cyan2', 'cyan3'];
    const river = (x: number) => 250 - x * 0.16 + 26 * Math.sin(x / 130);
    for (let x = 0; x < 960; x++) {
      const folds = [0, 1, 2].map((k) => ({
        foot: 96 + k * 46 + (34 - k * 7) * Math.sin(x / (118 - k * 21) + k * 2.1) + 13 * Math.sin(x / 33 + k),
        height: 74 + 44 * Math.sin(x / 71 + k * 1.7) ** 2,
        glow: (0.42 + 0.58 * Math.sin(x / 9 + 3 * Math.sin(x / 47) + k) ** 2) * (0.95 - k * 0.22),
      }));
      for (let y = 0; y < 540; y++) {
        let light = 0;
        for (const f of folds) {
          const up = (f.foot - y) / f.height;
          if (up < -0.12 || up > 1) continue;
          light = Math.max(light, f.glow * (up < 0 ? 1 + up / 0.12 : (1 - up) ** 1.7));
        }
        const milk = Math.max(0, 1 - Math.abs(y - river(x)) / 74) * noise3(x / 38, y / 22, 0, 77);
        ctx.fillStyle = palCss(
          light > 0.13
            ? rampPick(curtain, light * 0.92, x, y)
            : rampPick(air, (y / 540) * 0.74 + milk * 0.3, x, y),
        );
        ctx.fillRect(x, y, 1, 1);
        if (light < 0.3 && hash(x, y, 31) < 0.0016 + milk * 0.011) {
          ctx.fillStyle = palCss(rng() < 0.2 ? 'cyan3' : rng() < 0.5 ? 'hull6' : 'hull4');
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    tex.refresh();
  }
  scene.add.image(960, 540, key).setScale(2).setScrollFactor(0).setDepth(0.4);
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
    if (world === 0) aurora(scene);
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
        const y = random() * 72 + 96 + 40 * Math.sin((x * Math.PI) / 256);
        const w = random() * 70,
          h = random() * 7;
        for (const wrap of [0, 512]) ctx.fillRect(x - wrap, y, w, h);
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
