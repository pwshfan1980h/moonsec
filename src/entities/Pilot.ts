import { BUTTON, padInput } from '../systems/Controls';
import Phaser from 'phaser';
import { pal, type PaletteName } from '../render/palette';
import type { GameScene } from '../scenes/GameScene';
import type { Player } from './Player';
import { JumpAssist } from '../systems/JumpAssist';

export const SUIT = { w: 16, h: 38, armor: 60, fuel: 1150, speed: 238, dashMs: 140, cycle: 780 };
export interface Dock {
  x: number;
  y: number;
  facing: 1 | -1;
}

export class Pilot {
  dock?: Dock;
  rescue = false;
  chute = false;
  hp = SUIT.armor;
  fuel = SUIT.fuel;
  dashUntil = 0;
  dashReady = 0;
  shotReady = 0;
  pulseReady = 0;
  pulse(time: number) {
    if (time < this.pulseReady) return;
    this.pulseReady = time + 5200;
    const { x, y } = this.p.getAimPoint();
    const close = (o: Phaser.GameObjects.GameObject) => {
      const obj = o as Phaser.Physics.Arcade.Sprite;
      return obj.active && Math.hypot(obj.x - x, obj.y - y) < 174;
    };
    for (const b of this.scene.droneBullets.getChildren().filter(close))
      (b as Phaser.Physics.Arcade.Image).disableBody(true, true);
    for (const foe of this.scene.drones.getChildren().filter(close))
      (foe as Phaser.Physics.Arcade.Sprite & { takeDamage?(amount: number): void }).takeDamage?.(2);
    const ring = this.scene.add.circle(x, y, 174).setStrokeStyle(4, pal('cyan2')).setDepth(16).setScale(0.08);
    this.scene.tweens.add({
      targets: ring,
      scale: 1,
      alpha: 0,
      duration: 360,
      ease: 'Quad.Out',
      onComplete: () => ring.destroy(),
    });
    this.scene.audio.playAt('emp', { volume: 0.45, rate: 1.35 });
    this.fuel = SUIT.fuel;
  }
  focusing = false;
  private dir = 1;
  private phase = 0;
  private jump = new JumpAssist();
  private readonly art: Phaser.GameObjects.Graphics;
  private readonly arm: Phaser.GameObjects.Graphics;
  private readonly marker: Phaser.GameObjects.Graphics;

  constructor(
    private scene: GameScene,
    private p: Player,
  ) {
    this.art = scene.add.graphics().setDepth(12);
    this.arm = scene.add.graphics().setDepth(13);
    this.marker = scene.add.graphics().setDepth(11);
  }

  get canBoard(): boolean {
    const d = this.dock;
    return !!d && Math.abs(d.x - this.p.x) < 82 && Math.abs(d.y - 24 - this.p.y) < 78;
  }

  deploy(d: Dock): void {
    this.dock = d;
    this.jump = new JumpAssist();
    this.scene.audio.play('eject');
    this.scene.audio.playAt('servo', { rate: 1.35 });
    this.art.setVisible(true);
    this.arm.setVisible(true);
  }

  board(): void {
    this.dock = undefined;
    this.rescue = this.chute = false;
    this.focusing = false;
    this.dashUntil = 0;
    this.art.setVisible(false);
    this.arm.setVisible(false);
    this.marker.clear();
    this.scene.audio.play('mech-boot');
  }

  update(time: number, delta: number, move: number, jump: boolean, held: boolean, dash: boolean): boolean {
    const p = this.p,
      b = p.body as Phaser.Physics.Arcade.Body;
    const grounded = b.blocked.down;
    if (dash && time >= this.dashReady) {
      this.dir = Math.sign(move) || p.facing;
      this.dashUntil = time + SUIT.dashMs;
      this.dashReady = time + SUIT.cycle;
      this.scene.audio.playAt('surge', { rate: 1.55, volume: 0.3 });
      this.scene.spawnSurgeTrail(p, this.dir as -1 | 1, SUIT.dashMs);
    }
    this.focusing = padInput.down(BUTTON.secondary);
    b.setVelocityX(time < this.dashUntil ? this.dir * 650 : move * SUIT.speed * (this.focusing ? 0.68 : 1));
    if (grounded || held || dash) this.chute = false;
    if (this.chute && b.velocity.y > 100) b.setVelocityY(100);
    const launch = this.jump.update(time, grounded, jump || (grounded && held));
    const thrust = held && !grounded && !launch && this.fuel > 0;
    b.setAccelerationY(thrust ? -1260 : 0);
    if (launch) {
      b.setVelocityY(-320);
      this.scene.audio.playAt('jump', { rate: 1.5, volume: 0.28 });
    }
    if (thrust) {
      b.velocity.y = Math.max(-370, b.velocity.y);
      this.fuel = Math.max(0, this.fuel - delta);
      this.scene.audio.startLoop('jetpack');
    } else {
      this.scene.audio.stopLoop('jetpack');
      if (grounded) this.fuel = Math.min(SUIT.fuel, this.fuel + delta * 1.6);
    }
    this.scene.events.emit('jetpackFuel', this.fuel, SUIT.fuel);
    return thrust;
  }

  fire(ptr: { x: number; y: number }, time: number): void {
    if (time < this.shotReady) return;
    const p = this.p,
      aim = this.scene.cameras.main.getWorldPoint(ptr.x, ptr.y);
    const a = Math.atan2(aim.y - p.y + 23, aim.x - p.x);
    const x = p.x + Math.cos(a) * 17,
      y = p.y - 23 + Math.sin(a) * 17;
    const b = this.scene.playerBullets.get(x, y, 'sidearm') as Phaser.Physics.Arcade.Image;
    if (!b) return;
    b.setTexture('sidearm').setRotation(a).setDepth(15).setVisible(true).setActive(true);
    b.setBlendMode(Phaser.BlendModes.ADD);
    b.enableBody(true, x, y, true, true).setSize(10, 6);
    const speed = this.focusing ? 1300 : 930;
    b.setVelocity(Math.cos(a) * speed, Math.sin(a) * speed);
    this.scene.lightBurst(x, y, 0.65);
    this.shotReady = time + 165;
    this.scene.audio.playAt('rapid', { rate: 1.3, volume: 0.36 });
    this.scene.ai?.noise(x, y, 0.55);
  }

  draw(delta: number, hurt: boolean): void {
    const p = this.p,
      d = this.dock!,
      b = p.body as Phaser.Physics.Arcade.Body;
    const now = this.scene.time.now,
      f = p.facing;
    const aim = this.scene.cameras.main.getWorldPoint(padInput.cursor.x, padInput.cursor.y);
    const angle = Math.atan2(aim.y - p.y + 23, aim.x - p.x);
    const marker = this.marker.clear();
    if (this.chute && b.velocity.y > -45) {
      const x = p.x,
        y = p.y - 68;
      marker
        .lineStyle(1, pal('hull6'))
        .lineBetween(x - 32, y, x - 6, y + 44)
        .lineBetween(x + 32, y, x + 6, y + 44);
      for (let i = -3; i <= 3; i++) {
        const h = 22 - i * i * 1.6;
        marker.fillStyle(pal(i % 2 ? 'amber1' : 'hull6')).fillRect(x + i * 10 - 5, y - h, 10, h);
      }
    }
    const my = d.y - 124 + Math.round(Math.sin(now / 210) * 3);
    marker.fillStyle(pal('cyan2')).fillTriangle(d.x - 7, my, d.x + 7, my, d.x, my + 6);
    marker.fillStyle(pal('cyan2')).fillRect(d.x - 14, d.y - 72, 6, 2);
    if (this.focusing) {
      for (let r = 26; r < 390; r += 9) {
        const x = p.x + Math.cos(angle) * r,
          y = p.y - 23 + Math.sin(angle) * r;
        if (this.scene.terrain.solidAt(x, y)) break;
        marker.fillStyle(pal('cyan2'), 0.6).fillRect(x, y, 2, 2);
      }
    }
    const g = this.art.clear().setPosition(Math.round(p.x), Math.round(p.y)).setScale(f, 1);
    const box = (x: number, y: number, w: number, h: number, c: PaletteName) =>
      g.fillStyle(pal(hurt && c !== 'void' ? 'hostile1' : c)).fillRect(x, y, w, h);
    if (p.isDead) {
      this.arm.clear();
      box(-15, -8, 30, 8, 'hull4');
      return;
    }
    this.phase += (b.velocity.x * f * delta) / 5800;
    const stride = !b.blocked.down ? 4 : Math.abs(b.velocity.x) > 5 ? Math.round(Math.cos(this.phase) * 6) : 0;
    for (const i of [-1, 1]) {
      const x = i * (3 + stride);
      const y = !b.blocked.down ? (i === 1 ? -4 : -1) : stride && i * Math.sin(this.phase) < 0 ? -3 : 0;
      box(x / 2 - 4, -17, 8, 10, 'void');
      box(x - 4, y - 11, 8, 11, 'void');
      box(x / 2 - 2, -15, 4, 7, 'hull4');
      box(x - 2, y - 10, 5, 7, i > 0 ? 'hull6' : 'hull4');
      box(x - 3, y - 4, 8, 3, 'hull3');
    }
    box(-12, -27, 18, 15, 'void');
    box(-11, -25, 5, 11, 'hull4');
    box(-11, -24, 3, 5, 'cyan2');
    box(-5, -26, 10, 10, 'hull6');
    box(-4, -19, 9, 3, 'amber1');
    box(0, -25, 4, 5, 'hull4');
    if (p.jetting || p.surging) {
      box(-10, -14, 5, 13 + (Math.floor(now / 36) % 8), 'cyan1');
      box(-9, -14, 3, 10, 'cyan3');
    }
    box(-7, -37, 15, 12, 'void');
    box(-5, -39, 11, 3, 'void');
    box(-5, -36, 11, 10, 'hull5');
    box(-4, -37, 9, 3, 'cyan3');
    box(-2, -34, 10, 7, 'cold0');
    box(0, -33, 8, 4, 'cyan2');
    box(4, -33, 4, 2, 'cyan3');
    box(-6, -33, 4, 5, 'amber1');
    const kick = this.shotReady - now > 105 ? 3 : 0;
    const gun = this.arm
      .clear()
      .setPosition(p.x, p.y - 23)
      .setRotation(angle);
    gun.fillStyle(pal('void')).fillRect(-4, -4, 24 - kick, 9);
    gun.fillStyle(pal('hull6')).fillRect(-3, -3, 8, 7);
    gun.fillStyle(pal('hull4')).fillRect(5, -2, 13 - kick, 5);
    gun.fillStyle(pal('amber1')).fillRect(11 - kick, -2, 6, 2);
    if (kick) gun.fillStyle(pal('cyan3')).fillTriangle(16, -4, 27, 0, 16, 4);
  }
}
