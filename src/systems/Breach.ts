import { shakeCamera } from './mix';
import Phaser from 'phaser';
import type { GameScene } from '../scenes/GameScene';
import { DECK, EXIT, LOCK } from '../data/triton';
import { TideFoe, type TideKind } from '../entities/foes/tide';
import { pal } from '../render/palette';
import { shutter } from '../world/expedition';
import { label } from '../ui/kit/draw';

export interface Route {
  text: string;
  x: number;
  y: number;
  progress?: number;
}

export class Breach {
  private door: Phaser.GameObjects.Graphics;
  private body: Phaser.Physics.Arcade.StaticBody;
  private hud: Phaser.GameObjects.Graphics;
  private phase: 'access' | 'return' | 'outside' | 'done' = 'access';
  private guards = new Set<TideFoe>();
  private deployed = false;

  private wave = 0;
  private sample = false;
  private sampleStarted = false;
  private fighting = false;
  private sampleLabel?: Phaser.GameObjects.BitmapText;
  route?: Route;
  get unlocked(): boolean {
    return this.phase === 'outside' || this.phase === 'done';
  }

  constructor(private scene: GameScene) {
    const wall = scene.add.zone(LOCK.left + LOCK.width / 2, LOCK.bottom / 2, LOCK.width, LOCK.bottom);
    scene.ground.add(wall);
    this.body = wall.body as Phaser.Physics.Arcade.StaticBody;
    this.door = shutter(scene);
    this.hud = scene.add.graphics().setDepth(7);
    scene.audio.play('mech-boot');
    this.sampleLabel = label(scene, 3616, 460, 'ICE CORE', 'small', 'warn').setDepth(6).setOrigin(0.5);
  }

  private spawn(x: number, y: number, kind: TideKind) {
    const foe = new TideFoe(this.scene, x, y, kind, (f) => {
      this.guards.delete(f);

      if (f.kind === 'mass' || f.kind === 'queen') {
        for (const dir of [-1, 1]) {
          const child = this.spawn(f.x + dir * 22, f.y - 15, f.isBoss ? 'mass' : 'shard');
          child.setVelocity(dir * 200, -275);
        }
        shakeCamera(this.scene.cameras.main, 125, 0.004);
      }
      this.scene.events.emit('droneKilled', f.x, f.y);
      this.scene.events.emit('hostileKilled');
      this.scene.events.emit('dronesRemaining', this.guards.size);
    });
    this.guards.add(foe);
    this.scene.events.emit('dronesRemaining', this.guards.size);
    return foe;
  }

  private guide(text: string, x: number, y: number, progress?: number) {
    this.route = { text, x, y, progress };
  }

  private use(x: number, y: number, hint: string) {
    const p = this.scene.player;
    const near = Math.abs(x - p.x) < 64 && Math.abs(y - p.y) < 50 && p.onFoot;
    this.guide(near ? hint : 'LS UP  JET TO THE PLATFORM', x, y - 26);
    if (!this.scene.sequence.tick(near, this.wave)) return false;
    this.scene.audio.play('relay-online');
    p.heal(24);
    return true;
  }

  private board() {
    const p = this.scene.player,
      dock = p.pilot.dock!;
    this.guide(p.pilot.canBoard ? 'X  BOARD HARROW' : 'RETURN TO HARROW', dock.x, dock.y - 60);
  }

  private enemyHint() {
    const p = this.scene.player;
    const first = [...this.guards].sort(
      (a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y),
    )[0];
    const title =
      first.kind === 'eye'
        ? 'LT  FOCUS   RT  HIT FLYER'
        : first.kind === 'guard'
          ? 'RT  DESTROY THE SENTRY'
          : first.isBoss
            ? 'DODGE THE FAN   HIT THE CORE'
            : p.onFoot
              ? 'Y  PULSE     LB  EVADE'
              : 'RT  FIRE    RB  MISSILE';
    this.guide(title, first.x, first.y);
  }

  update() {
    const s = this.scene,
      p = s.player;
    if (p.pilot.rescue) {
      s.sequence.state = undefined;
      this.board();
      return;
    }
    const g = this.hud.clear();
    const open = this.phase !== 'access';
    const color = pal(open ? 'green1' : 'amber1');
    g.fillStyle(pal('void')).fillRect(LOCK.consoleX - 22, 584, 44, 56);
    g.fillStyle(pal('hull4')).fillRect(LOCK.consoleX - 18, 588, 36, 26);
    g.fillStyle(color)
      .fillRect(LOCK.consoleX - 14, 592, 28, 16)
      .fillRect(LOCK.consoleX - 9, 620, 18, 4);
    if (this.phase === 'done' || p.isDead) {
      this.route = undefined;
      return;
    }
    if (!open) {
      for (let i = 0; i < 5; i++) {
        const x = LOCK.left + 8 + i * 26;
        g.lineStyle(3, pal('cyan2'), 0.55 + 0.45 * Math.sin(s.time.now / 150 - i))
          .beginPath()
          .moveTo(x, 792)
          .lineTo(x + 8, 800)
          .lineTo(x, 808)
          .strokePath();
      }
      if (!p.onFoot) {
        s.sequence.state = undefined;
        this.guide(p.x < 500 ? 'LS  APPROACH THE AIRLOCK' : 'X  EXIT HARROW', 650, DECK - 34);
      } else if (p.x < LOCK.left + 100) {
        this.guide('LS  THROUGH THE SERVICE DUCT', 848, 800);
      } else {
        if (!this.deployed) {
          this.deployed = true;
          this.spawn(1090, 802, 'guard');
          this.spawn(1270, 506, 'eye');
        }
        if (this.guards.size) this.enemyHint();
        else if (this.use(LOCK.consoleX, LOCK.consoleY, 'A  OPEN AIRLOCK')) {
          this.phase = 'return';
          this.body.enable = false;
          s.tweens.add({ targets: this.door, y: 300, duration: 950, ease: 'Cubic.InOut' });
          shakeCamera(s.cameras.main, 320, 0.003);
          s.audio.playAt('servo', { volume: 0.5, rate: 0.65 });
        }
      }
      return;
    }
    if (this.phase === 'return') {
      if (p.onFoot) {
        this.board();
        return;
      }
      if (p.x < LOCK.left + LOCK.width) {
        this.guide('LS  MOVE HARROW THROUGH', EXIT, DECK - 72);
        return;
      }
      this.phase = 'outside';

      s.events.emit('fieldUpgrade', 0);
    }

    if (this.fighting) {
      if (this.guards.size) {
        this.enemyHint();
        return;
      }
      this.fighting = false;
      s.events.emit('encounterCleared');
      p.heal(15);
      p.refillRapidAmmo(45);
      if (this.wave === 3) {
        this.phase = 'done';
        this.route = undefined;
        s.events.emit('bossKilled');
        s.events.emit('levelComplete');
        return;
      }
    }
    if (this.wave === 1 && !this.sample) {
      g.fillStyle(pal('cyan1')).fillRect(3606, 492, 20, 52);
      g.fillStyle(pal('cyan3')).fillRect(3612, 500, 8, 36);
      if (!p.onFoot) {
        this.guide(p.x < 3090 ? 'ADVANCE TO THE ICE CORE' : 'X  DEPLOY FOR CORE RECOVERY', 3310, 694);
      } else if (p.x < 3070) this.guide('LS  REACH THE ICE RIDGE', 3320, 704);
      else {
        if (!this.sampleStarted) {
          this.sampleStarted = true;
          this.spawn(3450, 500, 'eye');
          this.spawn(3790, 512, 'eye');
        }
        if (this.guards.size) this.enemyHint();
        else if (this.use(3616, 544, 'A  RECOVER CORE')) {
          this.sample = true;
          this.sampleLabel?.destroy();
          s.events.emit('fieldUpgrade', 1);
        }
      }
      return;
    }
    if (p.onFoot) {
      this.board();
      return;
    }
    const x = [1800, 3940, 5110][this.wave];
    if (p.x < x) {
      this.guide(this.wave === 2 ? 'HUNT THE MATRIARCH' : 'ADVANCE ACROSS THE ICE', x + 90, 720);
      return;
    }
    this.fighting = true;
    this.wave++;
    const boss = this.wave === 3;
    s.events.emit('waveStart', this.wave, 2, boss ? 7 : this.wave === 1 ? 3 : 6);
    this.spawn(Math.min(6050, p.x + 474), 586, boss ? 'queen' : 'mass');
    if (this.wave === 2) this.spawn(p.x - 390, 590, 'mass');
  }
}
