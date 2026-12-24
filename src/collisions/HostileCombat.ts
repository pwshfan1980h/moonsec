import type Phaser from 'phaser';
import type { GameScene } from '../scenes/GameScene';
import type { PaletteName } from '../render/palette';

export interface DamageProfile {
  fromRapid: number;

  fromTurret: number;

  fromMissile: number;

  chunkTint: PaletteName;

  chunkChance: number;

  chunkCount: number;

  showDamageText: boolean;

  impactAudio: boolean;
}

export interface Hostile {
  readonly damageProfile: DamageProfile;
  takeDamage(amount: number): void;
}

export type HostileSprite = Phaser.GameObjects.Sprite & Hostile;

export class HostileCombat {
  constructor(private readonly scene: GameScene) {}

  register(hostile: HostileSprite): Phaser.Physics.Arcade.Collider[] {
    const bulletCol = this.scene.physics.add.overlap(this.scene.playerBullets, hostile, (a, b) =>
      this.resolveBullet(hostile, (a === hostile ? b : a) as Phaser.Physics.Arcade.Image),
    );
    const missileCol = this.scene.physics.add.overlap(this.scene.missiles, hostile, (a, b) =>
      this.resolveMissile(hostile, (a === hostile ? b : a) as Phaser.Physics.Arcade.Image),
    );
    return [bulletCol, missileCol];
  }

  resolveBullet(hostile: HostileSprite, bullet: Phaser.Physics.Arcade.Image): void {
    if (!bullet.active) return;
    const ix = bullet.x,
      iy = bullet.y;
    this.disable(bullet);

    const p = hostile.damageProfile;
    const dmg =
      bullet.texture.key === 'bullet-rapid'
        ? p.fromRapid
        : bullet.texture.key === 'sidearm'
          ? Math.max(p.fromRapid, p.fromTurret * 0.55)
          : p.fromTurret * (bullet.getData?.('damage') ?? 1);
    hostile.takeDamage(dmg);

    this.scene.spawnBulletImpact(ix, iy, 'enemy');
    if (p.impactAudio) this.scene.audio.play('hit');
    if (p.chunkChance > 0 && Math.random() < p.chunkChance) {
      this.scene.spawnEnemyChunks(ix, iy, p.chunkTint, p.chunkCount);
    }
    if (p.showDamageText && dmg >= 1) {
      this.scene.spawnFloatingText(hostile.x, hostile.y - 24, `-${dmg}`, 'ink');
    }
  }

  resolveMissile(hostile: HostileSprite, missile: Phaser.Physics.Arcade.Image): void {
    if (!missile.active) return;
    missile.setData('hitTarget', true);
    this.disable(missile);

    const p = hostile.damageProfile;
    hostile.takeDamage(p.fromMissile);

    this.scene.spawnMissileBlast(missile.x, missile.y, { primary: hostile });
    if (p.impactAudio) this.scene.audio.play('explosion');
    if (p.showDamageText) {
      this.scene.spawnFloatingText(hostile.x, hostile.y - 24, `-${p.fromMissile}`, 'warn');
    }
  }

  private disable(proj: Phaser.Physics.Arcade.Image): void {
    proj.setActive(false).setVisible(false);
    if (proj.body) (proj.body as Phaser.Physics.Arcade.Body).enable = false;
  }
}
