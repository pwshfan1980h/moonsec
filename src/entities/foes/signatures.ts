import type Phaser from 'phaser';
import type { GameScene } from '../../scenes/GameScene';
import { DAMAGE } from '../../balance/armor';
import { pal } from '../../render/palette';

export type SignatureId = 'rail' | 'vortex' | 'eruption';

export interface Signature {
  readonly cue: string;
  update(dt: number): boolean;
  destroy(): void;
}

const RAIL = { aim: 0.45, warn: 1.25, fire: 0.38, half: 17 };

class RailLance implements Signature {
  readonly cue = 'RAIL LANCE   /   JUMP';
  private readonly g: Phaser.GameObjects.Graphics;
  private t = 0;
  private y: number;
  private struck = false;

  constructor(private readonly scene: GameScene) {
    this.g = scene.add.graphics().setDepth(17);
    this.y = scene.player.y - 34;
  }

  update(dt: number): boolean {
    const s = this.scene,
      g = this.g.clear(),
      view = s.cameras.main.worldView;
    this.t += dt;
    if (this.t < RAIL.aim) this.y = s.player.y - (s.player.onFoot ? 12 : 34);
    const left = view.x - 60,
      width = view.width + 120;
    if (this.t < RAIL.warn) {
      const k = this.t / RAIL.warn;
      const hot = Math.floor(this.t * (8 + k * 18)) % 2 === 0;
      g.fillStyle(pal('hostile0'), 0.12 + k * 0.22).fillRect(left, this.y - RAIL.half, width, RAIL.half * 2);
      g.lineStyle(2, pal(hot ? 'amber1' : 'hostile1'), 0.9);
      const gap = RAIL.half * (2.6 - 1.6 * k);
      for (const d of [-gap, gap]) g.lineBetween(left, this.y + d, left + width, this.y + d);
      return false;
    }
    if (!this.struck) {
      this.struck = true;
      s.blasts.shake(340, 0.014);
      s.audio.bossVoice('rail');
      s.destructibles.sweep(left, left + width, this.y, 6);
      for (let x = left; x < left + width; x += 130)
        s.blasts.spray(x + Math.random() * 80, this.y, 5, 520, -Math.PI / 2, 2.6);
    }
    const age = (this.t - RAIL.warn) / RAIL.fire;
    if (age >= 1) return true;
    const half = RAIL.half * (1 - age ** 3);
    g.fillStyle(pal('hostile1'), 0.85).fillRect(left, this.y - half, width, half * 2);
    g.fillStyle(pal('amber1'), 1).fillRect(left, this.y - half * 0.62, width, half * 1.24);
    g.fillStyle(pal('cyan3'), 1).fillRect(left, this.y - half * 0.3, width, half * 0.6);
    const body = s.player.body as Phaser.Physics.Arcade.Body;
    if (age < 0.6 && body.top < this.y + half && body.bottom > this.y - half)
      s.player.takeDamage(DAMAGE.signature, s.player.x - s.player.facing);
    return false;
  }

  destroy(): void {
    this.g.destroy();
  }
}

const VORTEX = { seconds: 3.4, reach: 760, pull: 165, kill: 135 };

class GravityWell implements Signature {
  readonly cue = 'GRAVITY WELL   /   GET CLEAR';
  private readonly g: Phaser.GameObjects.Graphics;
  private t = 0;
  private readonly x: number;
  private readonly y: number;

  constructor(private readonly scene: GameScene) {
    const p = scene.player,
      view = scene.cameras.main.worldView;
    const footing = (dir: number) =>
      [120, 240, 360].filter((d) => scene.terrain.solidAt(p.x + d * dir, p.y + 8)).length;
    const lean = footing(-1) - footing(1) || (p.x > view.centerX ? -1 : 1);
    this.x = p.x + Math.sign(lean) * 300;
    this.y = p.y - 110;
    this.g = scene.add.graphics().setDepth(8.5);
    scene.audio.bossVoice('vortex');
  }

  update(dt: number): boolean {
    const s = this.scene,
      p = s.player,
      g = this.g.clear();
    this.t += dt;
    const k = Math.min(1, this.t / VORTEX.seconds);
    if (k >= 1) {
      p.push = 0;
      s.spawnExplosion(this.x, this.y, 'xl', 'ion');
      s.destructibles.blast(this.x, this.y, 200, 5);
      const at = p.getAimPoint();
      if (Math.hypot(at.x - this.x, at.y - this.y) < VORTEX.kill + 40) p.takeDamage(DAMAGE.signature, this.x);
      return true;
    }
    const dx = this.x - p.x,
      d = Math.abs(dx);
    const grip = Math.min(1, this.t / 0.7) * Math.max(0, 1 - d / VORTEX.reach);
    p.push = d < 14 ? 0 : Math.sign(dx) * VORTEX.pull * (0.35 + 0.65 * grip) * Number(d < VORTEX.reach);
    for (let arm = 0; arm < 5; arm++) {
      g.lineStyle(arm % 2 ? 2 : 4, pal(arm % 2 ? 'cyan2' : 'cyan1'), 0.85);
      g.beginPath();
      for (let i = 0; i < 22; i++) {
        const r = 20 + i * (9 + 4 * (1 - k));
        const a = arm * 1.257 + i * 0.21 + this.t * 6.5;
        const px = this.x + Math.cos(a) * r,
          py = this.y + Math.sin(a) * r * 0.62;
        if (i) g.lineTo(px, py);
        else g.moveTo(px, py);
      }
      g.strokePath();
    }
    g.lineStyle(2, pal(Math.floor(this.t * (5 + k * 16)) % 2 ? 'hostile1' : 'amber1'), 0.9);
    g.strokeCircle(this.x, this.y, VORTEX.kill);
    g.fillStyle(pal('void'), 1).fillCircle(this.x, this.y, 22 + 14 * k);
    g.lineStyle(4, pal('cyan3'), 1).strokeCircle(this.x, this.y, 22 + 14 * k);
    if (Math.random() < 0.6) {
      const a = Math.random() * 6.28,
        r = 180 + Math.random() * 160;
      s.blasts.spray(this.x + Math.cos(a) * r, this.y + Math.sin(a) * r, 1, 520, a + Math.PI, 0.2, 'ion');
    }
    return false;
  }

  destroy(): void {
    this.scene.player.push = 0;
    this.g.destroy();
  }
}

const VENTS = { count: 7, gap: 196, warn: 0.95, step: 0.17, burn: 0.55, half: 32, height: 430 };

class LavaVents implements Signature {
  readonly cue = 'ERUPTION   /   STAND BETWEEN THE VENTS';
  private readonly g: Phaser.GameObjects.Graphics;
  private t = 0;
  private readonly vents: { x: number; y: number; at: number; lit: boolean }[];

  constructor(private readonly scene: GameScene) {
    const p = scene.player;
    const from = p.velocity.x < 0 ? 1 : -1;
    this.g = scene.add.graphics().setDepth(8.5);
    this.vents = Array.from({ length: VENTS.count }, (_, i) => {
      const x = p.x + from * (i - (VENTS.count - 1) / 2) * VENTS.gap;
      return { x, y: scene.relief?.height(x) ?? p.y, at: VENTS.warn + i * VENTS.step, lit: false };
    });
  }

  update(dt: number): boolean {
    const s = this.scene,
      p = s.player,
      g = this.g.clear();
    this.t += dt;
    for (const v of this.vents) {
      const age = this.t - v.at;
      if (age < 0) {
        const heat = 1 + Math.max(-1, age);
        g.fillStyle(pal('hostile0'), 0.25 + heat * 0.35).fillRect(
          v.x - VENTS.half,
          v.y - 90 * heat,
          VENTS.half * 2,
          90 * heat,
        );
        g.fillStyle(pal(Math.floor(this.t * 12) % 2 ? 'amber1' : 'hostile1')).fillRect(
          v.x - VENTS.half,
          v.y - 5,
          VENTS.half * 2,
          6,
        );
        if (Math.random() < 0.25) s.blasts.flame(v.x + (Math.random() - 0.5) * 50, v.y - 6);
        continue;
      }
      if (age > VENTS.burn) continue;
      if (!v.lit) {
        v.lit = true;
        s.blasts.shake(150, 0.008, v.x, v.y);
        s.blasts.spray(v.x, v.y - 20, 22, 980, -Math.PI / 2, 0.5, 'fire', 3);
        s.lightBurst(v.x, v.y - 120, 1.6, 380, 300);
        s.audio.bossVoice('eruption', v.x, v.y);
        s.destructibles.blast(v.x, v.y - 60, 80, 4);
        s.blasts.ignite(v.x, v.y - 4, 46, 2);
      }
      const k = age / VENTS.burn;
      const top = VENTS.height * Math.min(1, k * 5) * (1 - Math.max(0, k - 0.6) * 1.6);
      for (const [colour, w] of [
        ['hostile1', 1],
        ['amber1', 0.68],
        ['cyan3', 0.28],
      ] as const)
        for (let y = 0; y < top; y += 10) {
          const half = VENTS.half * w * (1 - (y / VENTS.height) * 0.35) + Math.sin(y * 0.09 + this.t * 40) * 5 * w;
          g.fillStyle(pal(colour), 1).fillRect(v.x - half, v.y - y - 10, half * 2, 10);
        }
      if (Math.abs(p.x - v.x) < VENTS.half + (p.onFoot ? 7 : 13) && p.y > v.y - top)
        p.takeDamage(DAMAGE.vent, v.x);
    }
    return this.t > this.vents[this.vents.length - 1].at + VENTS.burn;
  }

  destroy(): void {
    this.g.destroy();
  }
}

export function startSignature(id: SignatureId, scene: GameScene): Signature {
  if (id === 'rail') return new RailLance(scene);
  if (id === 'vortex') return new GravityWell(scene);
  return new LavaVents(scene);
}

export class IceWave {
  private readonly g: Phaser.GameObjects.Graphics;
  private t = 0;

  constructor(
    private readonly scene: GameScene,
    private x: number,
    private readonly dir: 1 | -1,
  ) {
    this.g = scene.add.graphics().setDepth(8.6);
  }

  update(dt: number): boolean {
    const s = this.scene,
      p = s.player,
      g = this.g.clear();
    this.t += dt;
    this.x += this.dir * 345 * dt;
    if (this.t > 1.7) return true;
    const floor = (x: number) => s.relief?.height(x) ?? p.y;
    for (let i = 0; i < 6; i++) {
      const x = this.x - this.dir * i * 15,
        y = floor(x),
        h = (46 - i * 7) * Math.min(1, this.t * 9);
      g.fillStyle(pal(i % 2 ? 'cyan1' : 'cold2')).fillTriangle(
        x - 9,
        y + 3,
        x + 9,
        y + 3,
        x + this.dir * 9,
        y - h,
      );
      g.fillStyle(pal('cyan3')).fillTriangle(x - 2, y + 2, x + 3, y + 2, x + this.dir * 9, y - h);
    }
    if (Math.random() < 0.5) s.blasts.spray(this.x, floor(this.x) - 6, 2, 260, -Math.PI / 2, 1.4, 'ion');
    if (Math.abs(p.x - this.x) < 24 && p.y > floor(p.x) - 30) p.takeDamage(DAMAGE.vent, this.x);
    return false;
  }

  destroy(): void {
    this.g.destroy();
  }
}
