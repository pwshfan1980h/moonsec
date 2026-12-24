import { BUTTON, padInput } from '../systems/Controls';
import { SHOT_SPEED } from '../constants';
import Phaser from 'phaser';
import type { GameScene } from '../scenes/GameScene';
import type { MuzzlePose } from '../entities/Player';

const TIGHT = 0.012;
const BLOOM = 0.05;

export class RapidGun {
  private scene: GameScene;
  private lastFire = 0;
  private lastDryClick = 0;
  private bloom = 0;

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
    this.bloom = Math.min(1, Math.max(0, this.bloom - (time - this.lastFire - 90) / 420) + 0.055);
    this.lastFire = time;

    const spawnX = muzzle.x;
    const spawnY = muzzle.y;
    const spread = TIGHT + BLOOM * this.bloom ** 2;
    const angle = padInput.shotAngle(muzzle, SHOT_SPEED.gatling) + (Math.random() - 0.5) * spread;
    const vx = Math.cos(angle) * SHOT_SPEED.gatling;
    const vy = Math.sin(angle) * SHOT_SPEED.gatling;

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

    this.scene.blasts.muzzle(spawnX, spawnY, angle, 'gatling');

    this.scene.audio.playAt('rapid', { rate: 0.76 + 0.36 * spin, volume: 0.25 + spin * 0.055 });
    this.scene.audio.mechanism?.round(spin);
    return true;
  }
}
