import Phaser from 'phaser';
import type { GameScene } from '../../scenes/GameScene';
import { pal, type PaletteName } from '../../render/palette';
import { fireBullet, profile, telegraphLine } from './base';

export type TideKind = 'hunter' | 'guard' | 'eye' | 'shard' | 'mass' | 'queen';
const STATS = {
  hunter: [34, 24, 2],
  guard: [34, 26, 3],
  eye: [38, 26, 3],
  shard: [34, 32, 1],
  mass: [78, 68, 5],
  queen: [148, 128, 17],
};

export class TideFoe extends Phaser.Physics.Arcade.Sprite {
  declare scene: GameScene;
  readonly damageProfile = profile({ fromRapid: 0.45, fromTurret: 1.6, fromMissile: 4, chunkTint: pal('cold2') });
  readonly radar;
  readonly isBoss: boolean;
  private art: Phaser.GameObjects.Graphics;
  private next = 0;
  private shot?: { at: number; angle: number };
  private flash = 0;
  private spawnTime: number;
  private home: number;
  private altitude: number;
  private colliders: Phaser.Physics.Arcade.Collider[];
  hp: number;

  constructor(
    scene: GameScene,
    x: number,
    y: number,
    readonly kind: TideKind,
    private killed: (foe: TideFoe) => void,
  ) {
    super(scene, x, y, 'pixel');
    this.home = x;
    this.altitude = y;
    this.spawnTime = scene.time.now;
    this.isBoss = kind === 'queen';
    this.radar = { kind: this.isBoss ? 'boss' : kind === 'eye' ? 'flyer' : 'walker' };
    this.art = scene.add.graphics().setDepth(8);
    const [w, h, hp] = STATS[kind];
    this.hp = hp;
    if (this.isBoss) scene.events.emit('bossHealth', hp, hp);
    this.setVisible(false);
    scene.add.existing(this);
    scene.drones.add(this, true);
    this.setSize(w, h).setCollideWorldBounds(true);
    (this.body as Phaser.Physics.Arcade.Body).setAllowGravity(kind !== 'eye' && kind !== 'hunter');
    this.colliders = scene.hostileCombat.register(this);
    this.next = this.spawnTime + (kind === 'shard' ? 420 : 950);
  }

  takeDamage(amount: number): void {
    if (!this.active || this.scene.time.now < this.spawnTime + 180) return;
    this.hp = Math.max(0, this.hp - amount);
    if (this.isBoss) this.scene.events.emit('bossHealth', this.hp, STATS.queen[2]);
    this.flash = this.scene.time.now + 70;
    if (this.hp > 0) return;
    this.retire();
    this.scene.spawnEnemyChunks(this.x, this.y, pal('cyan1'), this.isBoss ? 28 : 9);
    this.scene.spawnExplosion(this.x, this.y);
    this.scene.audio.playAt('explosion', {
      rate: this.isBoss ? 0.7 : this.kind === 'shard' ? 1.6 : 1.1,
      volume: 0.45,
    });
    this.killed(this);
  }

  retire() {
    this.disableBody(true, true);
    this.art.destroy();
    for (const c of this.colliders) c.destroy();
    this.scene.time.delayedCall(0, () => this.destroy());
  }

  onHitPlayer(): void {
    if (!this.active || this.scene.time.now < this.spawnTime + 420) return;
    const p = this.scene.player;
    if (p.surging) {
      this.takeDamage(2);
      return;
    }
    p.takeDamage(this.isBoss ? 22 : this.kind === 'mass' ? 14 : 8, this.x);
  }

  preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (!this.active) return;
    const p = this.scene.getPlayerPos();
    const dx = p.x - this.x,
      dy = p.y - this.y;
    const b = this.body as Phaser.Physics.Arcade.Body;
    const hunter = this.kind === 'hunter';
    const eye = this.kind === 'eye' || hunter;
    const bot = this.kind === 'guard' || eye;
    if (bot) {
      if (eye) {
        if (hunter) {
          const side = this.home < p.x ? -1 : 1;
          b.setVelocity(Phaser.Math.Clamp(dx + side * 135, -165, 165), Phaser.Math.Clamp(dy - 88, -155, 155));
        } else {
          b.setVelocityX(Math.cos(time / 580) * 80 + (this.home - this.x) * 0.8);
          b.setVelocityY(Math.cos(time / 350) * 75 + (this.altitude - this.y) * 1.2);
        }
      } else {
        b.setVelocityX(Math.sin(time / 540) * 68 + (this.home - this.x));
      }
    } else if (b.blocked.down) {
      b.setVelocityX(b.velocity.x * 0.72);
      if (time >= this.next) {
        const small = this.kind === 'shard';
        const vy = this.isBoss ? 460 : small ? 300 : 375;
        const max = small ? 340 : 270;
        b.setVelocity(Phaser.Math.Clamp((dx * 300) / vy, -max, max), -vy);
        this.next = time + vy / 0.3 + (small ? 320 : 580);
        this.scene.audio.playAt('jump', { rate: small ? 1.7 : 0.7, volume: 0.15 });
      }
    }

    if (
      (bot || this.isBoss) &&
      Math.abs(dx) < (bot ? 425 : 780) &&
      (hunter || !eye || !this.scene.expedition || p.y < 680)
    ) {
      if (!this.shot && time >= this.nextShot) {
        const angle = Math.atan2(dy, dx);
        this.shot = { at: time + 640, angle };
        telegraphLine(this.scene, this, p, 640, 'hostile1', 2);
        this.scene.audio.playAt('enemy-charge', { volume: 0.16, rate: 1.3 });
      }
    }
    if (this.shot && time >= this.shot.at) {
      for (const offset of this.isBoss ? [-0.36, -0.18, 0, 0.18, 0.36] : eye ? [-0.09, 0.09] : [0]) {
        fireBullet(
          this.scene,
          this.x,
          this.y,
          this.shot.angle + offset,
          this.isBoss ? 320 : 270,
          this.isBoss ? 12 : 10,
        );
      }
      this.scene.audio.play('drone-shoot');
      this.shot = undefined;
      this.nextShot = time + (this.isBoss ? 1360 : 1050);
    }
    const g = this.art.clear().setPosition(Math.round(this.x), Math.round(this.y));
    const rect = (x: number, y: number, w: number, h: number, c: PaletteName) =>
      g.fillStyle(pal(time < this.flash ? 'cyan3' : c)).fillRect(x, y, w, h);
    if (bot) {
      g.setScale(dx < 0 ? -1 : 1, 1);
      if (eye) {
        for (const x of [-22, 14]) {
          rect(x, -6, 8, 14, 'hull5');
          rect(x, 8, 6, 4 + Math.round(Math.sin(time / 38) * 3), 'hostile1');
          rect(x - 4, -10, 16, 2, 'hull6');
        }
      } else {
        rect(-17, 4, 34, 9, 'void');
        for (let i = 0; i < 4; i++) rect(-15 + 8 * i, 7, 5, 4, 'hull4');
      }
      rect(-14, -12, 28, 18, 'void');
      rect(-11, -14, 19, 5, 'hull5');
      rect(-12, -9, 16, 13, 'hostile0');
      rect(-10, -8, 9, 8, 'hostile1');
      rect(2, -7, 12, 5, 'hostile1');
      rect(6, -6, 6, 2, 'cyan3');
      rect(6, 1, 14, 4, 'hull5');
      if (this.shot) rect(18, -1, 5, 7, 'amber1');
      return;
    }
    const r = STATS[this.kind][0] / 2;
    const compress = b.blocked.down && this.next - time < 280 ? 0.7 : 1 + Math.sin(time / 220) * 0.055;
    g.setScale(r / 40 / Math.sqrt(compress), (r / 40) * compress).setY(this.y + (1 - compress) * r * 0.85);
    for (let y = -34; y < 34; y += 2) {
      const w = Math.round(39 * Math.sqrt(1 - (y / 36) ** 2) + 2 * Math.sin(y / 5 + time / 145));
      rect(-w, y, w * 2, 2, y < -26 ? 'cold2' : 'cyan1');
      rect(-w + 2, y, w * 2 - 4, 2, 'void');
      if (y < 12) rect(-w + 4, y, 4 + Math.floor((12 - y) / 4), 2, 'cold0');
    }
    for (let i = 0; i < 7; i++) {
      const x = i * 9 - 27;
      const y = -26 + Math.abs(x) / 3;
      g.fillStyle(pal(i % 2 ? 'cold0' : 'hull1')).fillTriangle(
        x - 8,
        y + 14,
        x + 4,
        y - 11 - Math.sin(time / 175 + i) * 6,
        x + 8,
        y + 11,
      );
      rect(x, y - 3, 4, 2, i < 3 ? 'cyan2' : 'cold2');
    }
    const cx = Math.sign(dx) * 9;
    rect(cx - 14, -6, 28, 12, 'hostile0');
    rect(cx - 10, -3, 20, 6, 'hostile1');
    rect(cx - 3, -5, 6, 10, this.shot ? 'amber1' : 'cyan3');
    for (let i = 0; i < 5; i++) rect(-28 + i * 12, 20, 10, 9 + Math.floor(Math.sin(time / 80 + i) * 5), 'void');
  }
  private nextShot = 0;
}
