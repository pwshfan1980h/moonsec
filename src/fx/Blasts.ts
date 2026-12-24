import { mixLevel, shakeCamera } from '../systems/mix';
import type Phaser from 'phaser';
import { pal, palCss, RAMPS, type PaletteName } from '../render/palette';
import { padInput } from '../systems/Controls';
import type { GameScene } from '../scenes/GameScene';
import { Debris } from './Debris';
import { ensureFireball, ensureScorch, FIREBALL_FRAMES, type BlastTone, type FireballSize } from './fireball';

export type BlastSize = 's' | 'm' | 'l' | 'xl';
export type MuzzleKind = 'cannon' | 'gatling' | 'sidearm' | 'foe';

interface BlastTuning {
  radius: number;
  ball: FireballSize;
  sparks: number;
  chips: number;
  smoke: number;
  light: number;
  shake: readonly [number, number];
  warp: number;
}

export const BLAST: Record<BlastSize, BlastTuning> = {
  s: { radius: 34, ball: 's', sparks: 10, chips: 3, smoke: 2, light: 0.9, shake: [70, 0.0025], warp: 0 },
  m: { radius: 62, ball: 'm', sparks: 18, chips: 6, smoke: 5, light: 1.5, shake: [130, 0.006], warp: 0.5 },
  l: { radius: 112, ball: 'l', sparks: 32, chips: 12, smoke: 9, light: 1.9, shake: [240, 0.012], warp: 1 },
  xl: { radius: 170, ball: 'l', sparks: 48, chips: 20, smoke: 14, light: 2.3, shake: [420, 0.02], warp: 1.5 },
};

const SPARKS: Record<BlastTone, readonly PaletteName[]> = {
  fire: ['cyan3', 'amber1', 'amber1', 'amber0', 'hostile0'],
  ion: ['cyan3', 'cyan2', 'cyan2', 'cyan1', 'cold2'],
};
const MAX_SPARKS = 320;
const MAX_SCORCH = 14;
const SCORCH_MS = 14000;

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  width: number;
  tone: BlastTone;
}
interface Ball {
  img: Phaser.GameObjects.Image;
  age: number;
  life: number;
}
interface Ring {
  x: number;
  y: number;
  age: number;
  life: number;
  radius: number;
  tone: BlastTone;
  turn: number;
}
interface Fire {
  x: number;
  y: number;
  width: number;
  left: number;
  clock: number;
}
export interface Shock {
  x: number;
  y: number;
  radius: number;
  strength: number;
}

const TRACERS: Record<string, readonly [PaletteName, PaletteName, number, number]> = {
  'bullet-turret': ['amber1', 'hostile1', 0.05, 6],
  'bullet-rapid': ['cyan3', 'cyan1', 0.036, 4],
  sidearm: ['cyan3', 'cyan2', 0.03, 4],
  'bullet-drone': ['amber1', 'hostile0', 0.075, 4],
};

export class Blasts {
  readonly debris: Debris;
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly smoke: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly flames: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly sparks: Spark[] = [];
  private readonly balls: Ball[] = [];
  private readonly spareBalls: Phaser.GameObjects.Image[] = [];
  private readonly rings: Ring[] = [];
  private readonly scorches: { img: Phaser.GameObjects.Image; until: number }[] = [];
  private readonly fires: Fire[] = [];
  private variant = 0;
  private shakeUntil = 0;
  private shakePower = 0;

  constructor(private readonly scene: GameScene) {
    ensurePuff(scene);
    for (const tone of ['fire', 'ion'] as const)
      for (const size of ['s', 'm', 'l'] as const)
        for (const variant of [0, 1]) ensureFireball(scene, tone, size, variant);
    this.g = scene.add.graphics().setDepth(19);
    this.smoke = scene.add
      .particles(0, 0, 'smoke-puff', {
        emitting: false,
        speed: { min: 8, max: 58 },
        angle: { min: 0, max: 360 },
        gravityY: -46,
        lifespan: { min: 700, max: 1700 },
        scale: { start: 1.3, end: 4 },
        alpha: { start: 0.62, end: 0 },
        rotate: { min: 0, max: 360 },
        tint: RAMPS.smoke.map(pal),
      })
      .setDepth(9.3);
    this.flames = scene.add
      .particles(0, 0, 'smoke-puff', {
        emitting: false,
        speed: { min: 18, max: 60 },
        angle: { min: 250, max: 290 },
        gravityY: -120,
        lifespan: { min: 220, max: 520 },
        scale: { start: 1.3, end: 0.3 },
        tint: ['cyan3', 'amber1', 'amber1', 'amber0', 'hostile0'].map((c) => pal(c as PaletteName)),
      })
      .setDepth(9.4);
    this.debris = new Debris(
      scene,
      (x, y) => scene.floorBelow(x, y),
      (x, y) => this.smoke.emitParticleAt(x, y, 1),
    );
  }

  spawn(x: number, y: number, size: BlastSize = 'm', tone: BlastTone = 'fire'): void {
    const b = BLAST[size],
      scene = this.scene;
    this.ball(x, y, b.ball, tone);
    if (size === 'xl' || size === 'l') {
      const lobes = size === 'xl' ? 6 : 3;
      for (let i = 0; i < lobes; i++) {
        const a = (i / lobes) * Math.PI * 2 + Math.random();
        const r = b.radius * (0.4 + Math.random() * 0.35);
        scene.time.delayedCall(35 + i * 38, () =>
          this.ball(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.7, i % 2 ? 's' : 'm', tone),
        );
      }
    }
    this.rings.push({
      x,
      y,
      age: 0,
      life: 0.2 + b.radius / 620,
      radius: b.radius * 1.25,
      tone,
      turn: Math.random() * 6,
    });
    this.spray(x, y, b.sparks, 420 + b.radius * 7, -Math.PI / 2, Math.PI * 2, tone);
    this.debris.burst(
      x,
      y,
      b.chips,
      tone === 'fire' ? ['hull3', 'hull4', 'hull5', 'amber0'] : ['cold1', 'cold2', 'cyan1', 'hull5'],
      190 + b.radius * 2.6,
    );
    this.puff(x, y, b.smoke, b.radius * 0.45);
    scene.lightBurst(x, y, b.light, 170 + b.radius * 2.4, 150 + b.radius * 1.5);
    scene.air?.explosion(x, y, size !== 's');
    const floor = scene.floorBelow(x, y - 24);
    if (floor !== null && floor - y < b.radius * 0.8 && size !== 's') this.scorch(x, floor, b.radius);
    this.shake(b.shake[0], b.shake[1], x, y);
    scene.audio.blast(x, y, size, tone);
    const near = this.nearness(x, y);
    if (near > 0.35 && size !== 's') padInput.rumble(Math.min(1, b.shake[1] * 55) * near, b.shake[0]);
    if (size === 'l' || size === 'xl') scene.heavyBlast(near, size === 'xl');
  }

  spray(
    x: number,
    y: number,
    count: number,
    speed: number,
    angle: number,
    spread: number,
    tone: BlastTone = 'fire',
    width = 2,
  ): void {
    for (let i = 0; i < count; i++) {
      if (this.sparks.length >= MAX_SPARKS) this.sparks.shift();
      const a = angle + (Math.random() - 0.5) * spread,
        v = speed * (0.25 + Math.random() * 0.75);
      this.sparks.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        age: 0,
        life: 0.25 + Math.random() * 0.6,
        width: Math.random() < 0.25 ? width * 2 : width,
        tone,
      });
    }
  }

  muzzle(x: number, y: number, angle: number, kind: MuzzleKind): void {
    if (kind === 'cannon') {
      this.ball(x + Math.cos(angle) * 14, y + Math.sin(angle) * 14, 's', 'fire', 0.2);
      this.spray(x, y, 12, 620, angle, 0.5);
      this.puff(x, y, 3, 8);
    } else if (kind === 'gatling') this.spray(x, y, 2, 420, angle, 0.4, 'ion');
    else if (kind === 'sidearm') this.spray(x, y, 2, 300, angle, 0.5, 'ion');
    else this.spray(x, y, 5, 260, angle, 0.8);
  }

  impact(x: number, y: number, type: 'enemy' | 'geometry'): void {
    const from = this.scene.player.getAimPoint();
    const back = Math.atan2(from.y - y, from.x - x);
    if (type === 'enemy') {
      this.spray(x, y, 8, 380, back, 1.7);
      this.rings.push({ x, y, age: 0, life: 0.12, radius: 13, tone: 'fire', turn: Math.random() * 6 });
    } else {
      this.spray(x, y, 5, 260, back, 2.2);
      this.puff(x, y, 1, 3);
    }
  }

  puff(x: number, y: number, count: number, reach: number): void {
    for (let i = 0; i < count; i++)
      this.smoke.emitParticleAt(x + (Math.random() - 0.5) * reach * 2, y + (Math.random() - 0.5) * reach * 1.4, 1);
  }

  flame(x: number, y: number, count = 1): void {
    this.flames.emitParticleAt(x, y, count);
  }

  ignite(x: number, y: number, width: number, seconds: number): void {
    if (this.fires.length > 11) this.fires.shift();
    this.fires.push({ x, y, width, left: seconds, clock: 0 });
  }

  scorch(x: number, y: number, radius: number): void {
    const now = this.scene.time.now;
    const half = radius * 0.62;
    if (this.scorches.some((s) => Math.abs(s.img.x - x) < half && Math.abs(s.img.y - y) < 40)) return;
    for (const side of [-half, half]) {
      const floor = this.scene.floorBelow(x + side, y - 24);
      if (floor === null || Math.abs(floor - y) > 14) return;
    }
    const key = ensureScorch(this.scene, this.variant++ % 3);
    const img =
      this.scorches.length >= MAX_SCORCH
        ? this.scorches.shift()!.img.setTexture(key)
        : this.scene.add.image(0, 0, key).setOrigin(0.5, 0).setDepth(4.06);
    img
      .setPosition(Math.round(x), Math.round(y / 2) * 2)
      .setScale(half / 28, 1.5)
      .setAlpha(1);
    this.scorches.push({ img, until: now + SCORCH_MS });
  }

  shake(ms: number, power: number, x?: number, y?: number): void {
    const now = this.scene.time.now;
    const p = power * (x === undefined || y === undefined ? 1 : this.nearness(x, y));
    if (p < 0.0008 || (now < this.shakeUntil && p < this.shakePower)) return;
    this.shakeUntil = now + ms;
    this.shakePower = p;
    shakeCamera(this.scene.cameras.main, ms, p, true);
  }

  shocks(): Shock[] {
    return this.rings
      .filter((r) => r.radius > 70)
      .slice(-3)
      .map((r) => {
        const k = r.age / r.life;
        return {
          x: r.x,
          y: r.y,
          radius: r.radius * 1.5 * (1 - (1 - k) ** 2),
          strength: (1 - k) * Math.min(1.5, r.radius / 130) * mixLevel('shake'),
        };
      });
  }

  update(delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    const g = this.g.clear();
    this.drawTracers(g);
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      b.age += dt;
      if (b.age >= b.life) {
        b.img.setActive(false).setVisible(false);
        this.spareBalls.push(b.img);
        this.balls.splice(i, 1);
      } else b.img.setFrame(Math.min(FIREBALL_FRAMES - 1, Math.floor((b.age / b.life) ** 0.8 * FIREBALL_FRAMES)));
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.age += dt;
      if (r.age >= r.life) {
        this.rings.splice(i, 1);
        continue;
      }
      const k = r.age / r.life,
        radius = r.radius * (1 - (1 - k) ** 3);
      const ramp = SPARKS[r.tone];
      g.lineStyle(Math.max(2, (1 - k) * (r.radius / 14)), pal(ramp[Math.floor(k * 3)]), 1 - k * 0.7);
      for (let a = 0; a < 5; a++) {
        const start = r.turn + a * 1.257;
        g.beginPath()
          .arc(r.x, r.y, radius, start, start + 1.257 * (0.86 - k * 0.6))
          .strokePath();
      }
    }
    this.updateSparks(g, dt);
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const f = this.fires[i];
      f.left -= dt;
      f.clock += dt;
      if (f.left <= 0) this.fires.splice(i, 1);
      while (f.clock > 0.045) {
        f.clock -= 0.045;
        const x = f.x + (Math.random() - 0.5) * f.width;
        this.flame(x, f.y);
        if (Math.random() < 0.22) this.smoke.emitParticleAt(x, f.y - 14, 1);
      }
    }
    const now = this.scene.time.now;
    for (const s of this.scorches) s.img.setAlpha(Math.max(0, Math.min(1, (s.until - now) / 3000)));
    while (this.scorches.length && now > this.scorches[0].until) this.scorches.shift()!.img.destroy();
    this.debris.update(dt);
  }

  private updateSparks(g: Phaser.GameObjects.Graphics, dt: number): void {
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.age += dt;
      if (s.age >= s.life) {
        this.sparks[i] = this.sparks[this.sparks.length - 1];
        this.sparks.pop();
        continue;
      }
      const drag = Math.exp(-2.6 * dt);
      s.vx *= drag;
      s.vy = s.vy * drag + 620 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const ramp = SPARKS[s.tone];
      g.lineStyle(s.width, pal(ramp[Math.floor((s.age / s.life) * ramp.length)]), 1);
      g.lineBetween(s.x, s.y, s.x - s.vx * 0.034, s.y - s.vy * 0.034);
    }
  }

  private drawTracers(g: Phaser.GameObjects.Graphics): void {
    for (const group of [this.scene.playerBullets, this.scene.droneBullets])
      for (const obj of group.getChildren()) {
        const b = obj as Phaser.Physics.Arcade.Image;
        const style = b.active && TRACERS[b.texture.key];
        if (!style || !b.body) continue;
        const [core, edge, length, width] = style;
        const { x: vx, y: vy } = b.body.velocity;
        g.lineStyle(width, pal(edge), 0.8).lineBetween(b.x, b.y, b.x - vx * length, b.y - vy * length);
        g.lineStyle(2, pal(core), 1).lineBetween(b.x, b.y, b.x - vx * length * 0.6, b.y - vy * length * 0.6);
      }
  }

  private ball(x: number, y: number, size: FireballSize, tone: BlastTone, life?: number): void {
    const key = ensureFireball(this.scene, tone, size, this.variant++);
    const img = this.spareBalls.pop() ?? this.scene.add.image(0, 0, key);
    img
      .setTexture(key, 0)
      .setActive(true)
      .setVisible(true)
      .setPosition(x, y)
      .setScale(Math.random() < 0.5 ? 2 : -2, 2)
      .setDepth(18);
    this.balls.push({ img, age: 0, life: life ?? { s: 0.34, m: 0.55, l: 0.78 }[size] });
  }

  private nearness(x: number, y: number): number {
    const v = this.scene.cameras.main.worldView;
    return Math.max(0, 1 - Math.hypot(x - v.centerX, y - v.centerY) / 1250);
  }
}

function ensurePuff(scene: Phaser.Scene): void {
  if (scene.textures.exists('smoke-puff')) return;
  const tex = scene.textures.createCanvas('smoke-puff', 10, 10)!;
  const ctx = tex.getContext();
  ctx.fillStyle = palCss('cyan3');
  for (let y = 0; y < 10; y++)
    for (let x = 0; x < 10; x++) {
      const d = Math.min(
        Math.hypot(x - 3.5, y - 5) / 3.6,
        Math.hypot(x - 6, y - 4) / 3.4,
        Math.hypot(x - 5, y - 7) / 2.6,
      );
      if (d < 1) ctx.fillRect(x, y, 1, 1);
    }
  tex.refresh();
}
