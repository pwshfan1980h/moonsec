import Phaser from 'phaser';
import type { GameScene } from '../../scenes/GameScene';
import { pal, type PaletteName } from '../../render/palette';
import { tideOrigin, tideTexture } from './tideArt';
import { IceWave } from './signatures';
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
  readonly damageProfile = profile({ fromRapid: 0.45, fromTurret: 1.6, fromMissile: 4, chunkTint: 'cold2' });
  readonly radar;
  readonly isBoss: boolean;
  private art: Phaser.GameObjects.Graphics;
  private sprite: Phaser.GameObjects.Image;
  hurtAt = -Infinity;
  readonly maxHp: number;
  private next = 0;
  private waves: IceWave[] = [];
  private airborne = false;
  private cued = false;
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
    const look = kind === 'hunter' ? 'eye' : kind;
    this.sprite = scene.add
      .image(x, y, tideTexture(scene, look))
      .setOrigin(...tideOrigin(look))
      .setScale(2)
      .setDepth(8);
    this.art = scene.add.graphics().setDepth(8.1);
    const [w, h, hp] = STATS[kind];
    this.hp = this.maxHp = hp;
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
    this.hurtAt = this.scene.time.now;
    if (this.hp > 0) return;
    this.retire();
    this.scene.spawnEnemyChunks(this.x, this.y, 'cyan1', this.isBoss ? 28 : 9);
    this.scene.spawnExplosion(this.x, this.y, this.isBoss ? 'xl' : this.kind === 'mass' ? 'l' : 'm', 'ion');
    this.scene.audio.playFrom('explosion', this.x, this.y, {
      rate: this.isBoss ? 0.7 : this.kind === 'shard' ? 1.6 : 1.1,
      volume: 0.45,
    });
    this.killed(this);
  }

  retire() {
    this.disableBody(true, true);
    this.art.destroy();
    this.sprite.destroy();
    for (const w of this.waves.splice(0)) w.destroy();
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
    const step = Math.min(delta, 50) / 1000;
    this.waves = this.waves.filter((w) => {
      if (!w.update(step)) return true;
      w.destroy();
      return false;
    });
    if (this.isBoss) this.slam();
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
        this.scene.audio.playFrom('jump', this.x, this.y, { rate: small ? 1.7 : 0.7, volume: 0.15 });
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
        this.scene.audio.playFrom('enemy-charge', this.x, this.y, { volume: 0.16, rate: 1.3 });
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
      this.scene.audio.foeShot(this.isBoss ? 'tide' : 'sentry', this.x, this.y);
      this.shot = undefined;
      this.nextShot = time + (this.isBoss ? 1360 : 1050);
    }
    this.draw(time, dx, dy, b);
  }

  private slam(): void {
    const grounded = (this.body as Phaser.Physics.Arcade.Body).blocked.down;
    if (!grounded) this.airborne = true;
    else if (this.airborne) {
      this.airborne = false;
      const s = this.scene;
      s.blasts.shake(260, 0.013, this.x, this.y);
      s.audio.bossVoice('slam', this.x, this.y);
      s.destructibles.blast(this.x, this.y + 50, 130, 4);
      for (const dir of [-1, 1] as const) this.waves.push(new IceWave(s, this.x + dir * 70, dir));
      if (!this.cued) s.events.emit('bossCue', 'ICE WAVES   /   JUMP');
      this.cued = true;
    }
  }

  private draw(time: number, dx: number, dy: number, b: Phaser.Physics.Arcade.Body): void {
    const g = this.art.clear().setPosition(Math.round(this.x), Math.round(this.y));
    const flash = time < this.flash;
    this.sprite.setTintMode(flash ? Phaser.TintModes.FILL : Phaser.TintModes.MULTIPLY);
    if (flash) this.sprite.setTint(pal('cyan3'));
    else this.sprite.clearTint();
    const side = dx < 0 ? -1 : 1;
    const rect = (x: number, y: number, w: number, h: number, c: PaletteName) =>
      g.fillStyle(pal(c)).fillRect(Math.round(x / 2) * 2, Math.round(y / 2) * 2, w, h);
    if (this.kind === 'guard' || this.kind === 'eye' || this.kind === 'hunter') {
      const flying = this.kind !== 'guard';
      this.sprite
        .setPosition(this.x, this.y)
        .setScale(side * 2, 2)
        .setRotation(flying ? Phaser.Math.Clamp(b.velocity.x / 700, -0.3, 0.3) : 0);
      if (flying) for (const x of [-20, 20]) rect(x - 3, 12, 6, 4 + ((time / 34 + x) % 8), 'cyan1');
      if (this.shot && Math.floor(time / 50) % 2)
        rect(side * (flying ? 12 : 30) - 5, flying ? -3 : -12, 10, 10, 'amber1');
      return;
    }
    const r = STATS[this.kind][0] / 2;
    const grounded = b.blocked.down;
    const squash = grounded
      ? this.next - time < 280
        ? 0.74
        : 1 + Math.sin(time / 220) * 0.045
      : Phaser.Math.Clamp(1 + Math.abs(b.velocity.y) / 1500, 1, 1.24);
    const foot = this.y + b.halfHeight;
    const lift = (1 - squash) * r * 0.8;
    this.sprite.setPosition(this.x, this.y + lift).setScale(2 / Math.sqrt(squash), 2 * squash);
    const strands = this.isBoss ? 9 : this.kind === 'mass' ? 6 : 3;
    for (let i = 0; i < strands; i++) {
      const u = (i / (strands - 1)) * 2 - 1;
      const sway = Math.sin(time / 130 + i * 1.9);
      const length = grounded ? 4 : r * (0.38 + 0.22 * Math.abs(sway));
      const x = u * r * 0.72;
      const top = foot - this.y + lift * 0.4 - 6 - Math.abs(u) * r * 0.28;
      for (let k = 0; k < length; k += 4)
        rect(
          x + sway * k * 0.16 - b.velocity.x * k * 0.0012,
          top + k,
          k < length * 0.6 ? 4 : 2,
          4,
          k % 8 ? 'cold1' : 'cyan1',
        );
    }
    const look = Math.atan2(dy, dx);
    const ex = Math.cos(look) * r * 0.24,
      ey = lift + Math.sin(look) * r * 0.16 - r * 0.02;
    const blink = (time / 1000 + this.home) % 3.4 < 0.12;
    const open = blink ? 2 : r * (this.shot ? 0.34 : 0.25);
    const wide = r * 0.5;
    for (let y = -open; y <= open; y += 2) {
      const half = wide * Math.sqrt(Math.max(0, 1 - (y / open) ** 2));
      rect(ex - half - 2, ey + y, half * 2 + 4, 2, 'void');
      rect(ex - half, ey + y, half * 2, 2, 'hostile0');
      rect(ex - half * 0.58, ey + y, half * 1.16, 2, 'hostile1');
    }
    if (blink) return;
    const slit = Math.max(2, r * 0.07);
    const px = ex + Math.cos(look) * r * 0.14;
    rect(px - slit, ey - open * 0.8, slit * 2, open * 1.6, this.shot ? 'cyan3' : 'void');
    rect(px - slit * 0.5, ey - open * 0.55, slit, open * 1.1, 'amber1');
    if (this.shot) {
      g.lineStyle(2, pal('hostile1'), 0.9);
      g.strokeCircle(ex, ey, r * (0.55 + 0.5 * Math.max(0, (this.shot.at - time) / 640)));
    }
  }

  private nextShot = 0;
}
