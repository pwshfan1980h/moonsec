import Phaser from 'phaser';
import type { GameScene } from '../scenes/GameScene';
import type { DamageProfile, Hostile } from '../collisions/HostileCombat';
import { RigView, type RigSource, type RigViewEffects } from '../rig/view/RigView';
import { RigFx } from '../rig/view/RigFx';
import type { SocketPose } from '../rig/pose';
import { VPX } from '../render/GraphicsSettings';
import { pal, type PaletteName } from '../render/palette';
import { DAMAGE } from '../balance/armor';
import { WORLD_HEIGHT } from '../constants';
import { ELITES, type EliteKind } from './elite';

const ELITE_SCORE = 250;
const VOLATILE_FUSE = 420;
const VOLATILE_RADIUS = 135;

export type RadarKind = 'flyer' | 'walker' | 'heavy' | 'swarm' | 'mine' | 'boss';

export interface RiggedHostileOptions {
  rig: string;

  bodyW: number;
  bodyH: number;
  hp: number;
  radar: RadarKind;
  depth?: number;
  gravity?: boolean;

  originY?: number;
}

export interface HostileBody extends RigSource {
  readonly sockets: Record<string, SocketPose>;
}

export function enemyFx(scene: GameScene): RigFx {
  const s = scene as GameScene & { __enemyFx?: RigFx };
  if (!s.__enemyFx || !s.__enemyFx.jet.scene) s.__enemyFx = new RigFx(scene, 9, 12);
  return s.__enemyFx;
}

function hitboxTexture(scene: Phaser.Scene, w: number, h: number): string {
  const key = `hitbox-${w}x${h}`;
  if (!scene.textures.exists(key)) {
    const g = scene.add.graphics();
    g.generateTexture(key, w, h);
    g.destroy();
  }
  return key;
}

export abstract class RiggedHostile extends Phaser.Physics.Arcade.Sprite implements Hostile {
  declare scene: GameScene;
  abstract readonly damageProfile: DamageProfile;
  abstract readonly rig: HostileBody;
  hp: number;
  maxHp: number;
  elite?: EliteKind;
  facing: 1 | -1 = 1;
  readonly radar: { kind: RadarKind; isBoss: boolean };
  readonly view: RigView;
  protected dying = false;

  onKilled?: () => void;
  protected aiState = 'HOVER';
  hurtAt = -Infinity;
  private wear = 0;
  private readonly parts: Phaser.GameObjects.GameObject[] = [];

  constructor(
    scene: GameScene,
    x: number,
    y: number,
    readonly opts: RiggedHostileOptions,
  ) {
    super(scene, x, y, hitboxTexture(scene, opts.bodyW, opts.bodyH));
    this.hp = this.maxHp = opts.hp;
    this.radar = { kind: opts.radar, isBoss: opts.radar === 'boss' };
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setOrigin(0.5, opts.originY ?? 0.5)
      .setVisible(false)
      .setDepth(opts.depth ?? 8);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(opts.gravity ?? false);
    this.view = new RigView(scene, opts.rig, opts.depth ?? 8);
  }

  protected abstract think(dt: number, time: number): void;

  protected abstract animate(dt: number, time: number): void;

  get isBoss(): boolean {
    return this.radar.isBoss;
  }
  getState(): string {
    return this.aiState;
  }

  preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (!this.active) return;
    const dt = Math.min(delta, 50) / 1000;
    if (!this.dying) this.think(dt, time);
    this.animate(dt, time);
    this.view.sync(this.x, this.y + this.rigOffsetY(), this.facing, this.rig, this.look());
    if (!this.dying) this.showWear(dt);
    if (!this.dying && this.y > WORLD_HEIGHT + 130) this.die();
  }

  private look(): RigViewEffects {
    const fx = this.viewFx();
    if (this.elite && !fx.baseTint && Math.sin(this.scene.time.now / 130) > -0.4)
      return { ...fx, baseTint: ELITES[this.elite].tint };
    return fx;
  }

  private showWear(dt: number): void {
    const ratio = this.hp / this.maxHp;
    if (ratio > 0.55 || this.maxHp < 2) return;
    this.wear += dt * (ratio < 0.3 ? 16 : 7);
    if (this.wear < 1) return;
    this.wear = 0;
    const c = this.socket('core'),
      fx = enemyFx(this.scene);
    fx.puff(c.x, c.y, 1);
    if (ratio < 0.3) {
      fx.flame(c.x, c.y, 1);
      if (Math.random() < 0.3) this.scene.blasts.spray(c.x, c.y, 3, 220, -Math.PI / 2, 3);
    }
  }

  promote(kind: EliteKind): void {
    this.elite = kind;
    this.hp = this.maxHp = Math.ceil(this.maxHp * ELITES[kind].hp);
    this.scene.spawnFloatingText(this.x, this.y - this.opts.bodyH - 24, ELITES[kind].text, 'warn', {
      icon: 'star',
      rise: 46,
      duration: 1500,
    });
    this.scene.audio.playFrom('enemy-charge', this.x, this.y, { rate: 0.72, volume: 0.4 });
  }

  protected fallen(): void {
    if (!this.elite) return;
    const s = this.scene,
      x = this.x,
      y = this.y - (this.opts.originY === 1 ? this.opts.bodyH / 2 : 0);
    s.spawnPickup(x - 14, y, 'health');
    s.spawnPickup(x + 14, y, 'ammo');
    s.score += ELITE_SCORE;
    s.events.emit('scoreChange', s.score);
    s.spawnFloatingText(x, y - 30, `ELITE +${ELITE_SCORE}`, 'warn', { icon: 'star', rise: 50, duration: 1100 });
    if (this.elite !== 'volatile') return;
    const ring = s.add.circle(x, y, VOLATILE_RADIUS).setStrokeStyle(3, pal('hostile1')).setDepth(16);
    s.tweens.add({ targets: ring, scale: { from: 0.25, to: 1 }, duration: VOLATILE_FUSE });
    s.time.delayedCall(VOLATILE_FUSE, () => {
      ring.destroy();
      s.spawnExplosion(x, y, 'l');
      s.splash(x, y, VOLATILE_RADIUS, 5);
      s.destructibles.blast(x, y, VOLATILE_RADIUS, 5);
      const p = s.player.getAimPoint();
      if (Math.hypot(p.x - x, p.y - y) < VOLATILE_RADIUS) s.player.takeDamage(DAMAGE.scenery, x);
    });
  }

  protected recoil(_amount: number): void {}

  protected viewFx(): RigViewEffects {
    return {};
  }

  protected rigOffsetY(): number {
    return 0;
  }

  socket(name: string): { x: number; y: number; angle: number } {
    const s = this.rig.sockets[name];
    const oy = this.y + this.rigOffsetY();
    if (!s) return { x: this.x, y: oy, angle: 0 };
    return {
      x: this.x + s.x * this.facing * VPX,
      y: oy + s.y * VPX,
      angle: this.facing > 0 ? s.a : Math.PI - s.a,
    };
  }

  protected addPart<T extends Phaser.GameObjects.GameObject>(part: T): T {
    this.parts.push(part);
    return part;
  }

  takeDamage(amount: number): void {
    if (this.dying || !this.active) return;
    this.hp -= amount;
    this.rig.flash = 0.06;
    this.hurtAt = this.scene.time.now;
    this.recoil(amount);
    this.onHit(amount);
    if (this.hp <= 0) this.die();
  }

  protected onHit(_amount: number): void {}

  die(): void {
    if (this.dying) return;
    this.dying = true;
    this.aiState = 'DEATH';
    (this.body as Phaser.Physics.Arcade.Body).enable = false;
    const fx = enemyFx(this.scene);
    const c = this.socket('core');
    const v = (this.body as Phaser.Physics.Arcade.Body).velocity;
    this.scene.spawnExplosion(c.x, c.y, this.opts.bodyW * this.opts.bodyH < 400 ? 's' : 'm');
    fx.spark(c.x, c.y, 10);
    this.wreck(v.x, v.y, 240);
    this.fallen();
    this.scene.events.emit('droneKilled', this.x, this.y);
    this.onKilled?.();
    this.scene.ai?.tokens.release(this);
    this.scene.time.delayedCall(60, () => this.destroy());
  }

  protected wreck(vx: number, vy: number, power: number): void {
    this.view.shatter(this.scene.blasts.debris, this.deathTint(), vx, vy, power);
  }

  protected deathTint(): PaletteName {
    return 'hull5';
  }

  dieStaged(o: { booms: number; event?: 'droneKilled' | 'bossKilled'; spacingMs?: number }): void {
    if (this.dying) return;
    this.dying = true;
    this.aiState = 'DEATH';
    (this.body as Phaser.Physics.Arcade.Body).enable = false;
    this.scene.ai?.tokens.release(this);
    const fx = enemyFx(this.scene);
    const spacing = o.spacingMs ?? 260;
    const w = this.opts.bodyW,
      h = this.opts.bodyH;
    for (let i = 0; i < o.booms; i++) {
      this.scene.time.delayedCall(i * spacing, () => {
        if (!this.scene) return;
        const x = this.x + (Math.random() - 0.5) * w,
          y = this.y - (this.opts.originY === 1 ? h / 2 : 0) + (Math.random() - 0.5) * h;
        this.scene.spawnExplosion(x, y, i % 3 === 1 ? 'm' : 's');
        fx.flame(x, y, 4);
        this.rig.flash = 0.05;
      });
    }
    this.scene.time.delayedCall(o.booms * spacing, () => {
      if (!this.scene) return;
      this.scene.spawnExplosion(
        this.x,
        this.y - (this.opts.originY === 1 ? h / 2 : 0),
        o.event === 'bossKilled' ? 'xl' : 'l',
      );
      this.wreck(0, -60, 380);
      this.fallen();
      this.scene.events.emit(o.event ?? 'droneKilled', this.x, this.y);
      this.onKilled?.();
      this.destroy();
    });
  }

  destroy(fromScene?: boolean): void {
    this.scene?.ai?.tokens.release(this);
    for (const p of this.parts) p.destroy();
    this.parts.length = 0;
    this.view?.destroy();
    super.destroy(fromScene);
  }
}

export class HitPart extends Phaser.Physics.Arcade.Image implements Hostile {
  hp: number;
  broken = false;

  constructor(
    scene: GameScene,
    w: number,
    h: number,
    hp: number,
    readonly damageProfile: DamageProfile,
    private readonly onHitPart: (amount: number) => void,
    private readonly onBreak: () => void,
  ) {
    super(scene, 0, 0, hitboxTexture(scene, w, h));
    this.hp = hp;
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setVisible(false);
    (this.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
    scene.hostileCombat.register(this as unknown as Phaser.GameObjects.Sprite & Hostile);
  }

  follow(x: number, y: number): void {
    if (!this.broken) this.setPosition(x, y);
  }

  takeDamage(amount: number): void {
    if (this.broken) return;
    this.hp -= amount;
    this.onHitPart(amount);
    if (this.hp <= 0) {
      this.broken = true;
      (this.body as Phaser.Physics.Arcade.Body).enable = false;
      this.onBreak();
    }
  }
}

export function radarColor(kind: RadarKind): number {
  return pal(
    kind === 'boss'
      ? 'hostile1'
      : kind === 'heavy' || kind === 'walker'
        ? 'amber1'
        : kind === 'mine'
          ? 'amber0'
          : 'hostile1',
  );
}
