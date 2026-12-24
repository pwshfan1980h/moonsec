import type Phaser from 'phaser';
import { pal, palCss, type PaletteName } from '../render/palette';

const GRAVITY = 760;
const MAX_PIECES = 170;
const SHARDS = 'debris-shards';
const SHAPES = [
  [0, 1, 4, 0, 6, 3, 2, 4],
  [0, 0, 5, 1, 3, 4],
  [1, 0, 6, 0, 7, 2, 0, 3],
  [0, 2, 2, 0, 4, 2, 2, 4],
] as const;

export interface DebrisSpec {
  key: string;
  frame?: string | number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin?: number;
  rotation?: number;
  scaleX?: number;
  scaleY?: number;
  originX?: number;
  originY?: number;
  life?: number;
  hot?: boolean;
  tint?: number;
  depth?: number;
  size?: number;
}

interface Piece {
  img: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  spin: number;
  age: number;
  life: number;
  hot: boolean;
  trail: number;
  size: number;
  resting: boolean;
}

export class Debris {
  private readonly pieces: Piece[] = [];
  private readonly spare: Phaser.GameObjects.Image[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly floorBelow: (x: number, y: number) => number | null,
    private readonly smoke: (x: number, y: number) => void,
  ) {
    if (scene.textures.exists(SHARDS)) return;
    const tex = scene.textures.createCanvas(SHARDS, SHAPES.length * 8, 8)!;
    const ctx = tex.getContext();
    ctx.fillStyle = palCss('cyan3');
    SHAPES.forEach((shape, i) => {
      for (let y = 0; y < 5; y++)
        for (let x = 0; x < 8; x++) {
          let inside = false;
          for (let a = 0, b = shape.length - 2; a < shape.length; b = a, a += 2) {
            const [ax, ay, bx, by] = [shape[a], shape[a + 1], shape[b], shape[b + 1]];
            if (ay > y + 0.5 !== by > y + 0.5 && x + 0.5 < ((bx - ax) * (y + 0.5 - ay)) / (by - ay) + ax)
              inside = !inside;
          }
          if (inside) ctx.fillRect(i * 8 + x, y, 1, 1);
        }
      tex.add(i, 0, i * 8, 0, 8, 5);
    });
    tex.refresh();
  }

  throw(s: DebrisSpec): void {
    if (this.pieces.length >= MAX_PIECES) this.retire(0);
    const img = this.spare.pop() ?? this.scene.add.image(0, 0, s.key);
    img
      .setTexture(s.key, s.frame)
      .setActive(true)
      .setVisible(true)
      .setPosition(s.x, s.y)
      .setOrigin(s.originX ?? 0.5, s.originY ?? 0.5)
      .setRotation(s.rotation ?? 0)
      .setScale(s.scaleX ?? 2, s.scaleY ?? 2)
      .setAlpha(1)
      .setDepth(s.depth ?? 11);
    if (s.tint === undefined) img.clearTint();
    else img.setTint(s.tint);
    this.pieces.push({
      img,
      vx: s.vx,
      vy: s.vy,
      spin: s.spin ?? (Math.random() - 0.5) * 14,
      age: 0,
      life: s.life ?? 2.2 + Math.random() * 1.6,
      hot: s.hot ?? false,
      trail: Math.random() * 0.06,
      size: s.size ?? 4,
      resting: false,
    });
  }

  burst(
    x: number,
    y: number,
    count: number,
    colours: readonly PaletteName[],
    power: number,
    angle = -Math.PI / 2,
    spread = Math.PI * 1.3,
  ): void {
    for (let i = 0; i < count; i++) {
      const a = angle + (Math.random() - 0.5) * spread,
        v = power * (0.35 + Math.random() * 0.75);
      this.throw({
        key: SHARDS,
        frame: Math.floor(Math.random() * SHAPES.length),
        x: x + (Math.random() - 0.5) * 12,
        y: y + (Math.random() - 0.5) * 12,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        rotation: Math.random() * 6,
        scaleX: 1.5 + Math.random(),
        scaleY: 1.5 + Math.random(),
        tint: pal(colours[Math.floor(Math.random() * colours.length)]),
        hot: Math.random() < 0.2,
        life: 1.3 + Math.random() * 1.6,
      });
    }
  }

  get count(): number {
    return this.pieces.length;
  }

  update(dt: number): void {
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const p = this.pieces[i],
        img = p.img;
      p.age += dt;
      if (p.age >= p.life) {
        this.retire(i);
        continue;
      }
      if (p.life - p.age < 0.5) img.setAlpha((p.life - p.age) * 2);
      if (p.hot && p.age < 1.1 && (p.trail -= dt) <= 0) {
        p.trail = 0.055;
        this.smoke(img.x, img.y);
      }
      if (p.resting) continue;
      p.vy = Math.min(900, p.vy + GRAVITY * dt);
      const floor = p.vy > 0 ? this.floorBelow(img.x, img.y - 20) : null;
      img.x += p.vx * dt;
      img.y += p.vy * dt;
      img.rotation += p.spin * dt;
      if (floor === null || img.y < floor - p.size) continue;
      img.y = floor - p.size;
      if (p.vy < 90) {
        p.resting = true;
        continue;
      }
      p.vy *= -0.34;
      p.vx *= 0.55;
      p.spin *= -0.45;
    }
  }

  private retire(index: number): void {
    const [p] = this.pieces.splice(index, 1);
    p.img.setActive(false).setVisible(false);
    this.spare.push(p.img);
  }
}
