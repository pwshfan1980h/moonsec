import { shakeCamera } from '../systems/mix';
import { pal } from '../render/palette';
import type Phaser from 'phaser';
import type { GameScene } from '../scenes/GameScene';
import type { Player } from '../entities/Player';
import type { PPCRound } from '../entities/PPCRound';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../constants';
import { DAMAGE } from '../balance/armor';

export class CollisionRegistry {
  constructor(private readonly scene: GameScene) {}

  hitFloor!: (object: Phaser.GameObjects.GameObject) => void;
  registerCore(): void {
    this.registerGroundContacts();
    this.registerProjectileGeometry();
    this.registerPlayerDamage();
    this.registerProjectileInterceptions();
    this.registerVoidDeathZone();
  }

  registerMovingPlatforms(): void {
    this.scene.physics.add.collider(this.scene.player, this.scene.movingPlatforms);
  }

  private registerGroundContacts(): void {
    const { physics } = this.scene;

    physics.add.collider(this.scene.player, this.scene.ground);
    if (this.scene.groundLayer) physics.add.collider(this.scene.player, this.scene.groundLayer);

    physics.add.collider(this.scene.tanks, this.scene.ground);
    if (this.scene.groundLayer) physics.add.collider(this.scene.tanks, this.scene.groundLayer);

    physics.add.collider(this.scene.pickups, this.scene.ground);
    if (this.scene.groundLayer) physics.add.collider(this.scene.pickups, this.scene.groundLayer);

    physics.add.collider(this.scene.drones, this.scene.ground);
    if (this.scene.groundLayer) physics.add.collider(this.scene.drones, this.scene.groundLayer);
  }

  private registerProjectileGeometry(): void {
    const killBullet = (b: unknown) => {
      const bullet = b as Phaser.Physics.Arcade.Image;
      if (!bullet.active) return;
      const ix = bullet.x,
        iy = bullet.y;
      bullet.setActive(false).setVisible(false);
      if (bullet.body) (bullet.body as Phaser.Physics.Arcade.Body).enable = false;
      this.scene.spawnBulletImpact(ix, iy, 'geometry');
      this.scene.audio.play('eject');
    };

    const killMissile = (m: unknown) => {
      const missile = m as Phaser.Physics.Arcade.Image;
      if (!missile.active) return;
      missile.setData('hitTarget', true);
      missile.setActive(false).setVisible(false);
      if (missile.body) (missile.body as Phaser.Physics.Arcade.Body).enable = false;
      this.scene.spawnMissileBlast(missile.x, missile.y);
      this.scene.audio.play('explosion');
    };

    this.hitFloor = (object) => {
      const s = this.scene;
      if (
        s.playerBullets.contains(object) ||
        s.droneBullets.contains(object) ||
        s.bossProjectiles.contains(object)
      )
        killBullet(object);
      else if (s.missiles.contains(object)) killMissile(object);
      else if (s.ppcRounds.contains(object)) (object as PPCRound).detonate(false);
    };

    const killBulletOnTile = (b: unknown, tile: unknown) => {
      const t = tile as Phaser.Tilemaps.Tile;
      if (!t.collides) return;
      const bullet = b as Phaser.Physics.Arcade.Image;
      if (bullet.active) this.scene.structures?.shot(bullet, t.x, t.y);
      killBullet(b);
    };

    const killMissileOnTile = (m: unknown, tile: unknown) => {
      if (!(tile as Phaser.Tilemaps.Tile).collides) return;
      killMissile(m);
    };

    this.scene.physics.add.overlap(this.scene.playerBullets, this.scene.ground, killBullet);
    if (this.scene.groundLayer)
      this.scene.physics.add.overlap(this.scene.playerBullets, this.scene.groundLayer, killBulletOnTile);

    this.scene.physics.add.overlap(this.scene.droneBullets, this.scene.ground, killBullet);
    if (this.scene.groundLayer)
      this.scene.physics.add.overlap(this.scene.droneBullets, this.scene.groundLayer, killBulletOnTile);

    this.scene.physics.add.overlap(this.scene.bossProjectiles, this.scene.ground, killBullet);
    if (this.scene.groundLayer)
      this.scene.physics.add.overlap(this.scene.bossProjectiles, this.scene.groundLayer, killBulletOnTile);

    this.scene.physics.add.overlap(this.scene.missiles, this.scene.ground, (m) => killMissile(m));
    if (this.scene.groundLayer)
      this.scene.physics.add.overlap(this.scene.missiles, this.scene.groundLayer, killMissileOnTile);

    this.scene.physics.add.overlap(this.scene.ppcRounds, this.scene.ground, (r) => {
      const round = r as PPCRound;
      if (round.active) round.detonate(false);
    });
    if (this.scene.groundLayer)
      this.scene.physics.add.overlap(this.scene.ppcRounds, this.scene.groundLayer, (r, tile) => {
        if (!(tile as Phaser.Tilemaps.Tile).collides) return;
        const round = r as PPCRound;
        if (round.active) round.detonate(false);
      });
  }

  private registerPlayerDamage(): void {
    this.scene.physics.add.overlap(this.scene.droneBullets, this.scene.player, (playerObj, b) => {
      const bullet = b as Phaser.Physics.Arcade.Image;
      bullet.setActive(false).setVisible(false);
      if (bullet.body) (bullet.body as Phaser.Physics.Arcade.Body).enable = false;
      const dmg = (bullet.getData('damage') as number | undefined) ?? DAMAGE.droneBullet;
      (playerObj as Player).takeDamage(dmg, bullet.x);
      shakeCamera(this.scene.cameras.main, 80, 0.006);
    });

    this.scene.physics.add.overlap(this.scene.drones, this.scene.player, (dartObj, playerObj) => {
      const dart = dartObj as { onHitPlayer?: (player: Player) => void };
      if (typeof dart.onHitPlayer !== 'function') return;
      dart.onHitPlayer(playerObj as Player);
    });

    this.scene.physics.add.overlap(this.scene.bossProjectiles, this.scene.player, (playerObj, projObj) => {
      const p = projObj as Phaser.Physics.Arcade.Image;
      if (!p.active) return;
      p.setActive(false).setVisible(false);
      if (p.body) (p.body as Phaser.Physics.Arcade.Body).enable = false;
      (playerObj as Player).takeDamage(DAMAGE.bossProjectile, p.x);
      shakeCamera(this.scene.cameras.main, 100, 0.008);
    });

    this.scene.physics.add.overlap(this.scene.ppcRounds, this.scene.player, (playerObj, roundObj) => {
      const r = roundObj as PPCRound;
      if (!r.active) return;
      (playerObj as Player).takeDamage(DAMAGE.ppcRound, r.x);
      r.detonate(true);
    });
  }

  private registerProjectileInterceptions(): void {
    this.scene.physics.add.overlap(this.scene.playerBullets, this.scene.bossProjectiles, (bullet, proj) => {
      const b = bullet as Phaser.Physics.Arcade.Image;
      const ix = b.x,
        iy = b.y;
      b.setActive(false).setVisible(false);
      if (b.body) (b.body as Phaser.Physics.Arcade.Body).enable = false;
      const p = proj as Phaser.Physics.Arcade.Image;
      p.setActive(false).setVisible(false);
      if (p.body) (p.body as Phaser.Physics.Arcade.Body).enable = false;
      this.scene.spawnBulletImpact(ix, iy, 'enemy');
      this.scene.audio.play('hit');
    });

    this.scene.physics.add.overlap(this.scene.missiles, this.scene.bossProjectiles, (missile, projObj) => {
      const m = missile as Phaser.Physics.Arcade.Image;
      m.setData('hitTarget', true);
      m.setActive(false).setVisible(false);
      if (m.body) (m.body as Phaser.Physics.Arcade.Body).enable = false;
      const p = projObj as Phaser.Physics.Arcade.Image;
      p.setActive(false).setVisible(false);
      if (p.body) (p.body as Phaser.Physics.Arcade.Body).enable = false;
      this.scene.spawnMissileBlast(m.x, m.y);
      this.scene.audio.play('explosion');
    });
  }

  private registerVoidDeathZone(): void {
    const deathY = WORLD_HEIGHT + 80;
    const voidSensor = this.scene.add.rectangle(WORLD_WIDTH / 2, deathY, WORLD_WIDTH, 40, pal('hostile1'), 0);
    this.scene.physics.add.existing(voidSensor, true);
    this.scene.physics.add.overlap(this.scene.player, voidSensor, () => {
      if (this.scene.isGameOverActive()) return;
      const p = this.scene.player;
      if (!p.onFoot && p.eject) p.eject();
      else this.scene.triggerGameOver();
    });
  }
}
