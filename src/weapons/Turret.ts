import { shakeCamera } from '../systems/mix';
import { padInput } from '../systems/Controls';
import { SHOT_SPEED } from '../constants';
import Phaser from 'phaser';
import type { GameScene } from '../scenes/GameScene';

export class Turret {
  private scene: GameScene;
  private lastFire = 0;

  constructor(scene: GameScene) {
    this.scene = scene;
  }

  getCooldownProgress(time: number): number {
    const elapsed = time - this.lastFire;
    return Math.min(1, elapsed / this.scene.player.turretCooldownMs);
  }

  fire(spawnX: number, spawnY: number, time: number): boolean {
    if (time - this.lastFire < this.scene.player.turretCooldownMs) return false;
    this.lastFire = time;

    const angle = padInput.shotAngle({ x: spawnX, y: spawnY }, SHOT_SPEED.cannon);
    const vx = Math.cos(angle) * SHOT_SPEED.cannon;
    const vy = Math.sin(angle) * SHOT_SPEED.cannon;

    const b = this.scene.playerBullets.get(spawnX, spawnY, 'bullet-turret') as Phaser.Physics.Arcade.Image;
    if (!b) return false;

    b.setTexture('bullet-turret').setRotation(angle).setDepth(15);
    b.enableBody(true, spawnX, spawnY, true, true).setSize(14, 6);
    b.setData('damage', this.scene.player.turretDamage);
    this.scene.events.emit('pilotAction', 'turret');
    b.setBlendMode(Phaser.BlendModes.ADD);
    if (b.body) (b.body as Phaser.Physics.Arcade.Body).enable = true;
    b.setVelocity(vx, vy);

    this.scene.blasts.muzzle(spawnX, spawnY, angle, 'cannon');
    shakeCamera(this.scene.cameras.main, 90, 0.004);
    this.scene.audio.cannon();

    return true;
  }
}
