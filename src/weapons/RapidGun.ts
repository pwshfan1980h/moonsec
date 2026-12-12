import { BUTTON, padInput } from '../systems/Controls';
import { pal } from '../render/palette';
import Phaser from 'phaser';
import type { GameScene } from '../scenes/GameScene';
import type { MuzzlePose } from '../entities/Player';

const SPEED = 680;
const SPREAD = 0.06;

export class RapidGun {
  private scene: GameScene;
  private lastFire = 0;
  private lastDryClick = 0;

  constructor(scene: GameScene) {
    this.scene = scene;
  }

  update(time: number, muzzle: MuzzlePose): boolean {
    if (!padInput.down(BUTTON.secondary)) return false;
    const spin = this.scene.player.rig.spin;
    const interval = this.scene.player.rapidMinInterval + (1 - spin) ** 2 * 134;
    if (time - this.lastFire < interval) return false;

    if (!this.scene.player.consumeRapidAmmo()) {
      if (time - this.lastDryClick > 450) {
        this.lastDryClick = time;
        this.scene.audio.play('dry-fire');
      }
      return false;
    }
    this.lastFire = time;

    const pointer = padInput.cursor;
    const worldPt = this.scene.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const spawnX = muzzle.x;
    const spawnY = muzzle.y;
    const baseAngle = Phaser.Math.Angle.Between(spawnX, spawnY, worldPt.x, worldPt.y);
    const angle = baseAngle + (Math.random() - 0.5) * SPREAD;
    const vx = Math.cos(angle) * SPEED;
    const vy = Math.sin(angle) * SPEED;

    const b = this.scene.playerBullets.get(spawnX, spawnY, 'bullet-rapid') as Phaser.Physics.Arcade.Image;
    if (!b) {
      console.warn('[RapidGun] pool exhausted — no bullet returned');
      return false;
    }

    b.setTexture('bullet-rapid').setRotation(angle).setDepth(15);
    b.enableBody(true, spawnX, spawnY, true, true).setSize(8, 8);
    b.setData('damage', 1);
    this.scene.events.emit('pilotAction', 'rapid');
    b.setBlendMode(Phaser.BlendModes.ADD);
    if (b.body) (b.body as Phaser.Physics.Arcade.Body).enable = true;
    b.setVelocity(vx, vy);

    this.spawnTrail(b, pal('cyan2'));

    this.scene.audio.playAt('rapid', { rate: 0.76 + 0.36 * spin, volume: 0.25 + spin * 0.055 });
    this.scene.audio.mechanism?.round(spin);
    return true;
  }

  private spawnTrail(bullet: Phaser.Physics.Arcade.Image, tint: number): void {
    const emitter = this.scene.add.particles(0, 0, 'pixel', {
      follow: bullet,
      speed: { min: 0, max: 20 },
      scale: { start: 1.2, end: 0 },
      alpha: { start: 0.9, end: 0 },
      tint,
      lifespan: 80,
      frequency: 12,
      blendMode: 'ADD',
      quantity: 1,
    });
    emitter.setDepth(14);

    const cleanup = () => {
      if (!bullet.active) {
        emitter.destroy();
        this.scene.events.off('postupdate', cleanup);
      }
    };
    this.scene.events.on('postupdate', cleanup);
  }
}
