import { shakeCamera } from '../../systems/mix';
import Phaser from 'phaser';
import type { GameScene } from '../../scenes/GameScene';
import { Walker, profile } from './base';
import { BASE_SCALING, type Scaling } from './scaling';
import { HitPart } from '../RiggedHostile';
import { BULWARK, LONGLEG, TICK } from '../../rig/bodies/foeSpecs';
import { PPCRound } from '../PPCRound';
import { predictLanding } from '../../ai/Predict';
import type { Vec } from '../../ai/Perception';
import { DAMAGE } from '../../balance/armor';
import { pal } from '../../render/palette';

export type TickMode = 'burrowed' | 'emerge' | 'hop' | 'arm' | 'boom';

export function tickNext(
  mode: TickMode,
  distToPlayer: number,
  sees: boolean,
  grounded: boolean,
  armedFor: number,
): TickMode {
  if (mode === 'burrowed') return sees && distToPlayer < 300 ? 'emerge' : 'burrowed';
  if (mode === 'emerge') return 'hop';
  if (mode === 'hop') return grounded ? (distToPlayer < 110 ? 'arm' : 'hop') : 'hop';
  if (mode === 'arm') return armedFor >= 0.6 ? 'boom' : 'arm';
  return 'boom';
}

export class Tick extends Walker {
  readonly damageProfile = profile({
    chunkChance: 0,
    impactAudio: false,
    fromRapid: 1,
    fromTurret: 1,
    fromMissile: 1,
  });
  private mode: TickMode = 'burrowed';
  private armedFor = 0;
  private hopAt = 0;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, TICK, { hp: 1, radar: 'mine', bodyW: 22, bodyH: 14, sight: 420, walkSpeed: 60 });
  }

  protected think(dt: number, time: number): void {
    this.sense(dt);
    const p = this.player;
    const d = Phaser.Math.Distance.Between(this.x, this.y, p.x, p.y);
    const prev = this.mode;
    this.mode = tickNext(this.mode, d, this.perception.sees, this.grounded, this.armedFor);
    const body = this.body as Phaser.Physics.Arcade.Body;
    if (this.mode === 'burrowed') {
      this.rigExtra.crouch = 1;
      this.view.container.setAlpha(0.35);
      body.setVelocityX(0);
    } else {
      this.view.container.setAlpha(1);
      this.rigExtra.crouch = 0;
    }
    if (this.mode === 'emerge' && prev === 'burrowed') {
      this.fx.kickDust(this.x, this.y, 8, 1.2);
    }
    if (this.mode === 'hop') {
      this.faceToward(p.x);
      if (this.grounded && time > this.hopAt) {
        this.hopAt = time + 700;
        const land = predictLanding(
          p,
          p.velocity,
          600,
          (x, y) => this.scene.ai?.terrain.surfaceBelow(x, y) ?? null,
          { maxTime: 0.7 },
        );
        const dx = Phaser.Math.Clamp(land.x - this.x, -260, 260);
        body.setVelocity(dx * 1.5, -300);
        this.scene.audio.playFrom('jump', this.x, this.y, { rate: 2, volume: 0.3 });
      }
    }
    if (this.mode === 'arm') {
      body.setVelocityX(0);
      this.armedFor += dt;
      this.rig.glow = Math.floor(this.armedFor * 10) % 2 ? 0.05 : 0;
      this.rig.glowColor = 'hostile1';
      if (Math.floor(this.armedFor * 10) !== Math.floor((this.armedFor - dt) * 10))
        this.scene.audio.playFrom('ui-nav', this.x, this.y, { rate: 1.6, volume: 0.35 });
    }
    if (this.mode === 'boom') this.detonate();
    this.aiState = this.mode === 'burrowed' ? 'HOVER' : 'ATTACK';
  }

  takeDamage(amount: number): void {
    if (this.dying) return;
    super.takeDamage(amount);
  }

  private detonate(): void {
    if (this.dying) return;
    const p = this.player;
    if (Phaser.Math.Distance.Between(this.x, this.y - 10, p.x, p.y - 40) < 95) p.takeDamage(DAMAGE.mine, this.x);
    this.die();
  }
}

export class Longleg extends Walker {
  readonly damageProfile = profile({ fromRapid: 0.5, chunkTint: 'hull3' });
  private mode: 'relocate' | 'brace' | 'charge' | 'cool' = 'relocate';
  private goal: Vec | null = null;
  private modeT = 0;
  private beam?: Phaser.GameObjects.Graphics;

  constructor(
    scene: GameScene,
    x: number,
    y: number,
    private readonly tuning: Scaling = BASE_SCALING,
  ) {
    super(scene, x, y, LONGLEG, {
      hp: 10 + tuning.extraHp * 2,
      radar: 'heavy',
      bodyW: 56,
      bodyH: 44,
      sight: 1000,
      walkSpeed: 70,
    });
  }

  protected think(dt: number, time: number): void {
    this.sense(dt);
    const p = this.target;
    const ai = this.scene.ai;
    this.modeT += dt;
    this.aim.gun = this.aimAngle('muzzle_gun', p);
    if (this.mode === 'relocate') {
      if (!this.goal) {
        const perch = ai?.cover.bestPerch(p, this, 560);
        const side = this.x < p.x ? -1 : 1;
        this.goal = perch ?? { x: p.x + side * (480 + Math.random() * 180), y: this.y };
      }
      const arrived = this.walkTo(this.goal.x, this.goal.y, 1, time);
      this.faceToward(p.x);
      if (arrived || this.modeT > 5) {
        this.mode = 'brace';
        this.modeT = 0;
      }
    } else if (this.mode === 'brace') {
      this.halt();
      this.rigExtra.crouch = 0.8;
      this.rigExtra.spread = 1;
      if (this.modeT > 0.5 && this.perception.sees && ai?.tokens.acquire(this, 'artillery', ai.now)) {
        this.mode = 'charge';
        this.modeT = 0;
      }
      if (this.modeT > 3) {
        this.mode = 'relocate';
        this.modeT = 0;
        this.goal = null;
      }
    } else if (this.mode === 'charge') {
      const m = this.socket('muzzle_gun');
      this.beam?.destroy();
      this.beam = this.scene.add.graphics().setDepth(13);
      const blink = Math.floor(this.modeT * 12) % 2 === 0;
      this.beam.lineStyle(2, pal(blink ? 'hostile1' : 'amber1'), 0.8);
      this.beam.lineBetween(m.x, m.y, m.x + Math.cos(m.angle) * 1600, m.y + Math.sin(m.angle) * 1600);
      const coil = this.socket('coil');
      if (Math.random() < dt * 20) this.fx.spark(coil.x, coil.y, 1, -Math.PI / 2, 2);
      if (this.modeT > 1.1) {
        this.beam.destroy();
        this.beam = undefined;
        const round = new PPCRound(this.scene, m.x, m.y, m.angle, 150 * this.tuning.bulletSpeedMult, 6000);
        this.scene.ppcRounds.add(round);
        this.rig.fire('gun', -6);
        this.scene.audio.foeShot('coil', this.x, this.y);
        shakeCamera(this.scene.cameras.main, 110, 0.005);
        ai?.tokens.release(this);
        this.mode = 'cool';
        this.modeT = 0;
      }
    } else {
      this.rigExtra.crouch = 0.3;
      this.rigExtra.spread = 0.5;
      if (this.modeT > 0.8) {
        this.mode = 'relocate';
        this.modeT = 0;
        this.goal = null;
        this.rigExtra.crouch = 0;
        this.rigExtra.spread = 0;
      }
    }
    this.aiState = this.mode === 'charge' ? 'ATTACK' : 'HOVER';
  }

  die(): void {
    this.beam?.destroy();
    this.dieStaged({ booms: 4 });
  }
  destroy(fromScene?: boolean): void {
    this.beam?.destroy();
    super.destroy(fromScene);
  }
}

export class Bulwark extends Walker {
  readonly damageProfile = profile({ chunkTint: 'hull4', chunkCount: 3 });
  private shield: HitPart;
  private mode: 'advance' | 'brace' | 'fire' = 'advance';
  private goal: Vec | null = null;
  private modeT = 0;
  private reticle?: Phaser.GameObjects.Graphics;
  private markX = 0;

  constructor(scene: GameScene, x: number, y: number, tuning: Scaling = BASE_SCALING) {
    super(scene, x, y, BULWARK, {
      hp: 5 + tuning.extraHp * 2,
      radar: 'heavy',
      bodyW: 50,
      bodyH: 60,
      sight: 900,
      walkSpeed: 60,
    });
    this.shield = this.addPart(
      new HitPart(
        scene,
        18,
        52,
        3,
        profile({ fromRapid: 0.34, chunkTint: 'hull5' }),
        () => {
          this.rig.flash = 0.04;
          this.fx.spark(this.shield.x, this.shield.y, 3);
        },
        () => {
          this.broken.add('shield');
          this.scene.spawnExplosion(this.shield.x, this.shield.y);
          this.fx.chips(this.shield.x, this.shield.y, 8);
          shakeCamera(this.scene.cameras.main, 160, 0.006);
        },
      ),
    );
  }

  get shielded(): boolean {
    return !this.broken.has('shield');
  }

  protected think(dt: number, time: number): void {
    this.sense(dt);
    const p = this.player;
    const ai = this.scene.ai;
    this.modeT += dt;
    if (this.mode === 'advance') {
      if (!this.goal || this.modeT > 4) {
        const c = ai?.cover.bestCover(p, this, 700, 260);
        this.goal = c ?? { x: p.x + (this.x < p.x ? -420 : 420), y: this.y };
        this.modeT = 0;
      }
      const arrived = this.walkTo(this.goal.x, this.goal.y, 1, time);
      this.faceToward(p.x);
      this.rigExtra.open = 0;
      if (arrived && this.perception.sees) {
        this.mode = 'brace';
        this.modeT = 0;
      }
    } else if (this.mode === 'brace') {
      this.halt();
      this.faceToward(p.x);
      this.rigExtra.open = Math.min(1, this.modeT * 4);
      this.rigExtra.crouch = 0.6;
      if (this.modeT > 0.4 && ai?.tokens.acquire(this, 'artillery', ai.now, 0.5)) {
        this.mode = 'fire';
        this.modeT = 0;
        this.markX = p.x;
        this.reticle = this.scene.add.graphics().setDepth(13);
      } else if (this.modeT > 2.5) {
        this.mode = 'advance';
        this.goal = null;
        this.rigExtra.crouch = 0;
      }
    } else {
      if (this.modeT < 1.2) this.markX += (p.x - this.markX) * Math.min(1, dt * 3);
      const gy = this.scene.ai?.terrain.surfaceBelow(this.markX, p.y - 40) ?? p.y;
      this.reticle
        ?.clear()
        .lineStyle(2, pal(this.modeT < 1.2 ? 'hostile1' : 'amber1'), 0.9)
        .strokeCircle(this.markX, gy - 10, 34);
      this.aim.gun = -1.1;
      if (this.modeT > 1.6) {
        this.reticle?.destroy();
        this.reticle = undefined;
        this.lobShell(this.markX, gy);
        ai?.tokens.release(this);
        this.mode = 'advance';
        this.modeT = 0;
        this.goal = null;
        this.rigExtra.crouch = 0;
      }
    }
    this.shield.follow(this.socket('extra_shield').x + this.facing * 4, this.y - 32);
    this.aiState = this.mode === 'fire' ? 'ATTACK' : 'HOVER';
  }

  private lobShell(tx: number, ty: number): void {
    const scene = this.scene;
    const m = this.socket('muzzle_gun');
    const shell = scene.add.image(m.x, m.y, 'bullet-drone').setScale(2).setTint(pal('amber1')).setDepth(14);
    this.rig.fire('gun', -5);
    scene.audio.foeShot('mortar', this.x, this.y);
    const flight = 1100;
    scene.tweens.add({ targets: shell, x: tx, duration: flight, ease: 'Linear' });
    scene.tweens.add({
      targets: shell,
      y: Math.min(m.y, ty) - 240,
      duration: flight / 2,
      ease: 'Quad.Out',
      yoyo: false,
      onComplete: () =>
        scene.tweens.add({
          targets: shell,
          y: ty - 8,
          duration: flight / 2,
          ease: 'Quad.In',
          onComplete: () => {
            shell.destroy();
            scene.spawnExplosion(tx, ty - 10, 'm');
            scene.destructibles.blast(tx, ty - 10, 70, 3);
            const p = scene.player;
            if (Math.abs(p.x - tx) < 80 && Math.abs(p.y - ty) < 70) p.takeDamage(DAMAGE.tankShell, tx);
          },
        }),
    });
  }

  die(): void {
    this.reticle?.destroy();
    this.dieStaged({ booms: 4 });
  }
  destroy(fromScene?: boolean): void {
    this.reticle?.destroy();
    super.destroy(fromScene);
  }
}
