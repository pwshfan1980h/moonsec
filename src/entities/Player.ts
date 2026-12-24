import { shakeCamera } from '../systems/mix';
import { BUTTON, padInput } from '../systems/Controls';
import Phaser from 'phaser';
import type { GameScene } from '../scenes/GameScene';
import { Pilot, SUIT } from './Pilot';
import { RapidGun } from '../weapons/RapidGun';
import { Turret } from '../weapons/Turret';
import { HomingMissile } from '../weapons/HomingMissile';
import { JumpAssist } from '../systems/JumpAssist';
import { PLAYER_STATS } from '../constants';
import { ARMOR_BASE, HEAL } from '../balance/armor';
import { HarrowRig, HARROW, type RigMode } from '../rig/bodies/harrow';
import { RigView } from '../rig/view/RigView';
import { RigFx } from '../rig/view/RigFx';
import { worldAngle, type SocketPose } from '../rig/pose';
import { VPX } from '../render/GraphicsSettings';
import { devParams } from '../dev/devParams';
import { stepUpHeight } from '../level/stepUp';
import { nextFacing, surgeDirection, type FacingState } from './playerFacing';

const FRICTION = 0.78;
const NANITE_HEAL_DURATION = 4000;

const DROP_IN_HEIGHT = 160;
const DROP_IN_MAX_FALL = 260;

export type PlayerUpgradeId =
  | 'overdrive'
  | 'afterburner'
  | 'siphon'
  | 'armor'
  | 'ammo'
  | 'fuel'
  | 'capacitor'
  | 'missile-rack'
  | 'repair-core';

export const HARROW_BODY = { w: 40, h: 92, visualH: 112 } as const;

export interface MuzzlePose {
  x: number;
  y: number;
  angle: number;
}

export class Player extends Phaser.Physics.Arcade.Sprite {
  declare scene: GameScene;

  hp = ARMOR_BASE;
  maxHp = ARMOR_BASE;

  walkSpeed = PLAYER_STATS.walkSpeed;
  runSpeed = PLAYER_STATS.runSpeed;
  jumpVelocity = PLAYER_STATS.jumpVelocity;
  jetpackAccel = PLAYER_STATS.jetpackAccel;
  jetpackMaxFuel = PLAYER_STATS.jetpackMaxFuel;

  rapidMinInterval = 60;
  rapidAmmo = PLAYER_STATS.rapidAmmoMax;
  rapidAmmoMax = PLAYER_STATS.rapidAmmoMax;
  turretCooldownMs = 420;
  turretDamage = 1;
  missileCooldownMs = 5000;
  missileSlots = 6;
  naniteCooldownMs = 20000;
  naniteHealAmount = HEAL.nanite;

  facing: 1 | -1 = 1;
  readonly rig = new HarrowRig();
  readonly rigView: RigView;
  private readonly fx: RigFx;
  private facingState: FacingState = { facing: 1, heldMs: 0 };

  private empUntil = 0;
  private onGround = false;
  private jetpackFuel = 0;
  private hurtLock = 0;
  private dead = false;
  private spawning = true;
  private relayActive = false;
  private thrusting = false;
  private sputtering = false;
  private walkHeld = false;
  private lastX = 0;

  private stepLag = 0;
  private presentationTime = 0;
  private fxClock = { smoke: 0, sparks: 0, fire: 0, debris: 0 };

  private wasAirborne = false;
  private prevVelocityY = 0;

  private readonly surgeDurationMs = 250;
  private readonly surgeSpeed = 1200;
  siphon = false;
  private surgeCooldownMs = 700;
  private readonly surgeDamage = 2;
  private readonly surgeRadius = 95;
  private readonly ghostIntervalMs = 50;
  private surgeUntil = 0;
  private surgeCooldownAt = 0;
  private surgeDir: -1 | 1 = 1;
  private surgeNextGhostAt = 0;

  push = 0;
  private pushed = 0;

  releasePush(): void {
    const v = (this.body as Phaser.Physics.Arcade.Body).velocity;
    if (this.pushed && Math.abs(v.x) > 1) v.x -= this.pushed;
    this.pushed = 0;
  }

  applyPush(): void {
    if (!this.push || this.surging || this.dead) return;
    this.pushed = this.push;
    (this.body as Phaser.Physics.Arcade.Body).velocity.x += this.push;
  }

  readonly pilot: Pilot;
  get onFoot(): boolean {
    return !!this.pilot.dock;
  }
  private suitHitAt = -Infinity;
  private jumpAssist = new JumpAssist();
  private rapidGun: RapidGun;
  private turret: Turret;
  private missile: HomingMissile;

  private naniteActive = false;
  private naniteHealElapsed = 0;
  private naniteCooldown = 0;
  private naniteHealStart = 0;
  private naniteTickAt = 0;
  private readonly onRelay: (progress: number, active: boolean) => void;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y - DROP_IN_HEIGHT, 'harrow-hitbox');
    this.scene = scene;
    this.jetpackFuel = this.jetpackMaxFuel;
    this.lastX = this.x;

    this.setOrigin(0.5, 1);
    this.setDepth(10);
    this.setVisible(false);
    this.rigView = new RigView(scene, 'harrow', 10);
    this.fx = new RigFx(scene, 9, 12);

    const armor = devParams().armor;
    if (armor !== undefined) this.hp = Math.max(1, Math.min(this.maxHp, armor));

    this.pilot = new Pilot(scene, this);
    this.rapidGun = new RapidGun(scene);
    this.turret = new Turret(scene);
    this.missile = new HomingMissile(scene);

    this.onRelay = (progress: number, active: boolean) => {
      this.relayActive = active && progress > 0 && progress < 1;
    };
    scene.events.on('relayProgress', this.onRelay);
  }

  private firePrimary(time: number) {
    if (!this.canAct()) return;
    if (this.onFoot) {
      this.pilot.fire(time);
      return;
    }
    const m = this.muzzle('muzzleMain');
    if (this.turret.fire(m.x, m.y, time)) {
      this.rig.fireCannon();
      this.scene.lightBurst(m.x, m.y, 1.1, 120, 180);
      this.scene.ai?.noise(m.x, m.y, 1.4);
      const e = this.socketWorld('eject');
      this.fx.chips(e.x, e.y, 1, -Math.PI / 2 - this.facing * 0.6);
      this.fx.puff(m.x, m.y, 2, m.angle, 0.6);
      padInput.rumble(0.48, 95);
    }
  }

  private utility() {
    if (this.onFoot && this.canAct()) this.pilot.pulse(this.scene.time.now);
    if (!this.onFoot && !this.naniteActive && this.naniteCooldown <= 0 && this.hp < this.maxHp && this.canAct()) {
      this.naniteActive = true;
      this.scene.events.emit('pilotAction', 'repair');
      this.naniteHealElapsed = 0;
      this.naniteHealStart = this.hp;
      this.scene.audio.play('nanite-heal');
    }
  }

  private canAct(): boolean {
    return !this.dead && !this.spawning && this.scene.time.now >= this.empUntil;
  }

  get isDead(): boolean {
    return this.dead;
  }

  get surging(): boolean {
    return this.scene.time.now < (this.onFoot ? this.pilot.dashUntil : this.surgeUntil);
  }

  get jetting(): boolean {
    return this.thrusting;
  }

  get velocity(): { x: number; y: number } {
    const b = this.body as Phaser.Physics.Arcade.Body;
    return { x: b.velocity.x, y: b.velocity.y };
  }

  private transfer(): void {
    const body = this.body as Phaser.Physics.Arcade.Body;
    const dock = this.pilot.dock;
    if (this.surging || this.naniteActive) return;
    if (dock) {
      if (!this.pilot.canBoard) {
        this.scene.spawnFloatingText(this.x, this.y - 54, 'MOVE CLOSER', 'warn');
        return;
      }
      if (this.pilot.rescue) {
        this.scene.fleet.standDown();
        this.hp = this.maxHp;
        this.refillRapidAmmo(this.rapidAmmoMax);
        this.jetpackFuel = this.jetpackMaxFuel;
        this.naniteCooldown = 0;
        this.hurtLock = 900;
      }
      this.pilot.board();
      body.setSize(HARROW_BODY.w, HARROW_BODY.h, false).setOffset(0, 0);
      body.reset(dock.x, dock.y);
      this.lastX = dock.x;
      this.rig.pulse('cyan2');
      shakeCamera(this.scene.cameras.main, 100, 0.003);
    } else {
      if (
        !this.onGround ||
        (Math.abs((this.scene.relief?.height(this.x) ?? Infinity) - body.bottom) > 3 &&
          ![-18, 0, 18].some((dx) => this.scene.terrain.solidAt(this.x + dx, body.bottom + 2)))
      ) {
        this.scene.spawnFloatingText(this.x, this.y - 136, 'LAND TO EXIT', 'warn');
        return;
      }
      this.pilot.deploy({ x: this.x, y: body.bottom, facing: this.facing });
      this.rig.setGatlingSpin(false);
      this.rig.openHatch();
      const y = body.bottom;
      body.setSize(SUIT.w, SUIT.h, false).setOffset((HARROW_BODY.w - SUIT.w) / 2, HARROW_BODY.h - SUIT.h);
      body.reset(this.x, y - 44);
      body.setVelocity(this.facing * 100, -90);
      this.fx.puff(this.x, y - 66, 5);
    }
    body.setAcceleration(0, 0);
    this.stepLag = 0;
    this.thrusting = this.sputtering = this.walkHeld = false;
    this.jumpAssist = new JumpAssist();
    this.scene.audio.stopLoop('jetpack');
    this.scene.events.emit('controlChanged', this.onFoot);
    this.reportArmor();
  }

  private reportArmor(): void {
    this.scene.events.emit(
      'healthChange',
      this.onFoot ? this.pilot.hp : this.hp,
      this.onFoot ? SUIT.armor : this.maxHp,
    );
  }

  update(time: number, delta: number): void {
    if (this.dead) return;
    const body = this.body as Phaser.Physics.Arcade.Body;
    const airborne = !body.blocked.down;

    if (this.wasAirborne && !airborne) {
      if (!this.onFoot) this.onLanded(this.prevVelocityY);
      else if (this.prevVelocityY > 210) {
        this.scene.audio.playAt('landing-soft', { volume: 0.16, rate: 1.5 });
        this.fx.kickDust(this.x, this.y, 3, 0.5);
      }
    }
    this.wasAirborne = airborne;
    this.prevVelocityY = body.velocity.y;
    this.onGround = body.blocked.down;

    const aim = padInput.point;
    this.facingState = nextFacing(this.facingState, aim.x - this.x, delta);
    this.facing = this.facingState.facing;
    this.setFlipX(this.facing < 0);

    if (this.spawning) {
      body.setVelocityX(0);
      body.velocity.y = Math.min(body.velocity.y, DROP_IN_MAX_FALL);
      this.thrusting = true;
      return;
    }
    if (time < this.empUntil) {
      this.thrusting = false;
      body.setAccelerationY(0);
      this.scene.audio.stopLoop('jetpack');
      return;
    }

    const axis = padInput.x;
    const left = axis < 0,
      right = axis > 0;
    const thrustHeld = padInput.y < -0.28;
    const jumpPressed = padInput.jetPressed;
    this.walkHeld = left !== right;
    if (padInput.pressed(BUTTON.utility)) this.utility();
    if (padInput.y > 0.35 && !this.onGround) body.velocity.y = Math.min(650, body.velocity.y + delta * 1.35);

    this.missile.update(time, delta);
    this.scene.events.emit('missileCooldown', this.missile.getCooldownProgress());
    if (padInput.pressed(BUTTON.transfer)) {
      this.transfer();
      return;
    }
    if (this.hurtLock > 0) this.hurtLock -= delta;
    if (this.onFoot) {
      this.thrusting = this.pilot.update(
        time,
        delta,
        axis,
        jumpPressed,
        thrustHeld,
        padInput.pressed(BUTTON.surge),
      );
      if (padInput.down(BUTTON.primary)) this.firePrimary(time);
      if (this.onGround && left !== right) this.tryStepUp(left ? -1 : 1);
      this.naniteCooldown = Math.max(0, this.naniteCooldown - delta);
      if (time - this.suitHitAt > 4500 && this.pilot.hp < SUIT.armor) this.heal(delta * 0.006);
      return;
    }
    this.pilot.hp = Math.min(SUIT.armor, this.pilot.hp + delta * 0.012);
    this.pilot.fuel = Math.min(SUIT.fuel, this.pilot.fuel + delta);

    if (padInput.pressed(BUTTON.surge)) this.tryStartSurge(surgeDirection(left, right, this.facing), time);

    const surging = time < this.surgeUntil;

    if (surging) {
      body.setVelocityX(this.surgeSpeed * this.surgeDir);
      if (time >= this.surgeNextGhostAt) {
        this.surgeNextGhostAt = time + this.ghostIntervalMs;
        this.scene.spawnSurgeGhost(this);
      }
    } else if (left !== right) {
      const target = this.walkSpeed * axis;
      const rate = Math.min(delta, 50) * (body.velocity.x * target < 0 ? 3.2 : 1.95);
      body.setVelocityX(
        Phaser.Math.Clamp(body.velocity.x, -this.walkSpeed, this.walkSpeed) +
          Phaser.Math.Clamp(
            target - Phaser.Math.Clamp(body.velocity.x, -this.walkSpeed, this.walkSpeed),
            -rate,
            rate,
          ),
      );
    } else {
      body.setVelocityX(body.velocity.x * Math.pow(FRICTION, delta / (1000 / 60)));
    }

    if (this.onGround && (surging || left !== right)) this.tryStepUp(surging ? this.surgeDir : left ? -1 : 1);

    const jump = this.jumpAssist.update(time, this.onGround, jumpPressed || (thrustHeld && this.onGround));
    const thrust = thrustHeld && !this.onGround && this.jetpackFuel > 0 && !jump;
    this.sputtering = thrustHeld && !this.onGround && this.jetpackFuel <= 0;
    this.thrusting = thrust;
    body.setAccelerationY(0);
    if (jump) {
      body.setVelocityY(this.jumpVelocity);
      this.rig.launch();
      this.fx.kickDust(this.x, this.y, 10, 1.4);
      this.scene.audio.play('jump');
      this.scene.events.emit('pilotAction', 'jump');
    } else if (thrust) {
      this.jetpackFuel = Math.max(0, this.jetpackFuel - delta);
      body.setAccelerationY(this.jetpackAccel);
      body.velocity.y = Math.max(body.velocity.y, -420);
      this.scene.audio.startLoop('jetpack');
    } else {
      this.scene.audio.stopLoop('jetpack');
      if (this.onGround) this.jetpackFuel = Math.min(this.jetpackMaxFuel, this.jetpackFuel + delta * 0.8);
    }

    if (padInput.down(BUTTON.primary)) this.firePrimary(time);
    const spinHeld = padInput.down(BUTTON.secondary);
    this.rig.setGatlingSpin(spinHeld && this.rapidAmmo > 0);
    if (this.rapidGun.update(time, this.muzzle('muzzleRapid'))) {
      this.rig.fireGatling();
      const muzzle = this.muzzle('muzzleRapid');
      this.scene.lightBurst(muzzle.x, muzzle.y, 0.45, 90, 130);
      this.scene.ai?.noise(this.x, this.y - 60, 1);
    }
    if (padInput.pressed(BUTTON.missile) && this.missile.fire(this)) this.rig.openHatch();

    const surgeActive = time < this.surgeUntil;
    const surgeReady = time >= this.surgeCooldownAt;
    const surgeProgress = surgeReady
      ? 1
      : surgeActive
        ? 0
        : Phaser.Math.Clamp(1 - (this.surgeCooldownAt - time) / this.surgeCooldownMs, 0, 1);
    this.scene.events.emit(
      'surgeChange',
      surgeActive ? 'active' : surgeReady ? 'ready' : 'cooldown',
      surgeProgress,
    );

    this.scene.events.emit('turretCooldown', this.turret.getCooldownProgress(time));
    this.scene.events.emit('jetpackFuel', this.jetpackFuel, this.jetpackMaxFuel);

    if (this.naniteActive) {
      this.naniteHealElapsed += delta;
      const progress = Math.min(this.naniteHealElapsed / NANITE_HEAL_DURATION, 1);
      this.hp = Math.min(this.naniteHealStart + this.naniteHealAmount * progress, this.maxHp);
      this.scene.events.emit('healthChange', this.hp, this.maxHp);
      this.scene.events.emit('naniteChange', 'active', progress);
      if (time >= this.naniteTickAt) {
        this.naniteTickAt = time + 600;
        this.scene.audio.play('nanite-tick');
      }
      if (progress >= 1) {
        this.naniteActive = false;
        this.naniteCooldown = this.naniteCooldownMs;
        this.rig.pulse('green1', 0.5);
      }
    } else if (this.naniteCooldown > 0) {
      this.naniteCooldown = Math.max(0, this.naniteCooldown - delta);
      const cdProgress = 1 - this.naniteCooldown / this.naniteCooldownMs;
      this.scene.events.emit('naniteChange', 'cooldown', cdProgress);
    } else {
      this.scene.events.emit('naniteChange', 'ready', 1);
    }
  }

  private tryStepUp(dir: number): void {
    const body = this.body as Phaser.Physics.Arcade.Body;
    const terrain = this.scene.terrain;
    if (!terrain || !(dir > 0 ? body.blocked.right : body.blocked.left)) return;
    const d = dir > 0 ? 1 : -1;
    const h = stepUpHeight(terrain, { x: this.x, y: body.bottom, halfW: body.width / 2, h: body.height }, d);
    if (h <= 0) return;
    this.y -= h;
    this.x += d * 4;
    if (this.onFoot) return;
    this.stepLag += h;
    this.rig.land(90, false);
  }

  private onLanded(vy: number): void {
    const heavy = vy > 450 || this.spawning;
    if (vy > 600 || this.spawning) {
      this.scene.audio.play('landing-slam');
      shakeCamera(this.scene.cameras.main, 160, 0.006);
    } else if (vy > 300) {
      this.scene.audio.play('landing-heavy');
      shakeCamera(this.scene.cameras.main, 60, 0.003);
    } else {
      this.scene.audio.play('landing-soft');
    }
    this.rig.land(vy / VPX, heavy);
    this.scene.air?.landing(this.x, this.y, vy);
    this.scene.audio.mechanism?.step(heavy ? 1 : 0.45, false);
    if (heavy) {
      this.scene.ai?.noise(this.x, this.y, 0.8);
      this.scene.destructibles.blast(this.x, this.y, 64, 3);
    }
    this.fx.kickDust(this.x - 16, this.y, heavy ? 14 : 5, heavy ? 1.8 : 1);
    this.fx.kickDust(this.x + 16, this.y, heavy ? 14 : 5, heavy ? 1.8 : 1);
    if (this.spawning) {
      this.spawning = false;
      this.thrusting = false;
      this.rig.pulse('cyan2', 0.45);
    }
  }

  tickPresentation(delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    this.presentationTime += dt;
    const body = this.body as Phaser.Physics.Arcade.Body;
    const now = this.scene.time.now;
    const dock = this.pilot.dock;
    if (dock) {
      this.rig.update({
        dt,
        dx: 0,
        vx: 0,
        vy: 0,
        grounded: true,
        facing: dock.facing,
        aimDx: 100 * dock.facing,
        aimDy: 0,
        moving: false,
        dashing: false,
        dashDir: 1,
        thrust: 0,
        sputter: false,
        mode: 'emp',
        modeRemaining: 1,
        modeTime: 0,
        hp: this.pilot.rescue ? 100 : this.hp,
        time: this.presentationTime,
      });
      this.rigView.sync(dock.x, dock.y, dock.facing, this.rig, {
        baseTint: this.pilot.rescue ? 'hull4' : 'hull5',
      });
      this.pilot.draw(delta, now - this.suitHitAt < 120);
      return;
    }
    const mode: RigMode = this.dead
      ? 'dead'
      : now < this.empUntil
        ? 'emp'
        : this.spawning
          ? 'spawn'
          : this.naniteActive
            ? 'repair'
            : this.relayActive
              ? 'relay'
              : 'normal';
    const aim = padInput.point;
    const dx = (this.x - this.lastX) / VPX;
    this.lastX = this.x;
    const surging = now < this.surgeUntil;
    this.stepLag = Math.max(0, this.stepLag - dt * 245);
    const rootY = this.y + this.stepLag;
    this.rig.update({
      floor: (lx) => {
        const x = this.x + lx * this.facing * VPX;
        const contour = this.scene.relief?.height(x);
        if (contour !== undefined && Math.abs(contour - rootY) < 36) return (contour - rootY) / VPX;
        const y = this.scene.terrain.surfaceBelow(x, rootY - 34, 68);
        return y === null || this.scene.terrain.solidAt(x, y - 1) ? null : (y - rootY) / VPX;
      },
      dt,
      dx,
      feel: 'snappy',
      vx: body.velocity.x / VPX,
      vy: body.velocity.y / VPX,
      grounded: body.blocked.down,
      facing: this.facing,
      aimDx: (aim.x - this.x) / VPX,
      aimDy: (aim.y - this.y) / VPX,
      moving: Math.abs(dx) > 0.05 && !surging && !this.dead,
      dashing: surging,
      dashDir: this.surgeDir,
      thrust: this.thrusting ? 1 : 0,
      sputter: this.sputtering,
      mode,
      modeRemaining: Math.max(0, (this.empUntil - now) / 1000),
      modeTime: 0,
      hp: this.hp,
      time: this.presentationTime,
    });
    this.rigView.sync(this.x, this.y + this.stepLag, this.facing, this.rig, {
      dark: this.dead ? Math.min(1, this.rig.deathT) : 0,
      scanY: mode === 'repair' ? this.y - ((this.presentationTime * 90) % HARROW_BODY.visualH) : undefined,
    });
    this.drawEffects(delta, mode);
  }

  private drawEffects(delta: number, mode: RigMode): void {
    const rig = this.rig;
    for (const j of rig.jets) {
      const p = this.toWorld(j.x, j.y);
      this.scene.air?.jetWash(p.x, p.y, j.dx * this.facing, j.dy, j.power);
      this.fx.jetFlame(p.x, p.y, Math.atan2(j.dy, j.dx * this.facing), j.power, delta);
    }

    if (rig.jets.length && !this.onGround && Math.random() < 0.3) this.fx.kickDust(this.x, this.y + 40, 1, 1.5);

    for (const e of rig.events) {
      if (e.type === 'footfall') {
        const p = this.toWorld(e.x, e.y);
        p.y += this.stepLag;
        this.fx.kickDust(p.x, p.y, e.weight > 0.7 ? 5 : 3, e.weight);
        this.scene.air?.footstep(p.x, p.y, e.weight);
        this.scene.audio.footstep(e.weight, Math.abs((this.scene.relief?.height(p.x) ?? Infinity) - p.y) > 12);
        if (e.weight > 0.72) padInput.rumble(0.14, 44);
      } else if (e.type === 'toeDrag') {
        const p = this.toWorld(e.x, e.y);
        if (Math.random() < 0.5) this.fx.spark(p.x, p.y, 2, -Math.PI / 2 - this.facing * 1.2, 0.8);
        if (Math.random() < 0.3) this.fx.kickDust(p.x, p.y, 1, 0.6);
      } else if (e.type === 'boom') {
        const p = this.toWorld(e.x, e.y);
        this.scene.spawnExplosion(p.x, p.y, e.big ? 'l' : 's');
        this.fx.flame(p.x, p.y, e.big ? 10 : 4);
      } else if (e.type === 'vent') {
        const p = this.toWorld(e.x, e.y);
        this.fx.puff(p.x, p.y, 6, -Math.PI / 2 - this.facing * 0.5, 0.7);
      }
    }

    const d = rig.damage;
    const dt = delta / 1000;
    const clock = this.fxClock;
    const vent = this.socketWorld('vent'),
      breach = this.socketWorld('breach');
    if (mode === 'dead' ? rig.deathT > 1 : d.smoke > 0) {
      clock.smoke += dt * (mode === 'dead' ? 10 : d.smoke);
      while (clock.smoke >= 1) {
        clock.smoke -= 1;
        this.fx.puff(vent.x, vent.y, 1);
      }
    }
    if (d.sparks > 0 && mode !== 'dead') {
      clock.sparks += dt * d.sparks;
      while (clock.sparks >= 1) {
        clock.sparks -= 1;
        const c = this.socketWorld('chest');
        this.fx.spark(c.x + (Math.random() - 0.5) * 24, c.y + (Math.random() - 0.5) * 16, 4);
      }
    }
    if (d.fire || (mode === 'dead' && rig.deathT < 3)) {
      clock.fire += dt * 30;
      while (clock.fire >= 1) {
        clock.fire -= 1;
        this.fx.flame(breach.x + (Math.random() - 0.5) * 6, breach.y);
      }
    }
    if (d.debris > 0 && mode !== 'dead' && this.walkHeld) {
      clock.debris += dt * d.debris;
      while (clock.debris >= 1) {
        clock.debris -= 1;
        this.fx.chips(breach.x, breach.y, 1, Math.PI / 2);
      }
    }

    if (mode === 'repair') {
      const c = this.socketWorld('chest');
      this.fx.swarm(this.x, c.y, 34, 14, this.presentationTime, 2);
      if (Math.random() < dt * 5)
        this.fx.spark(c.x + (Math.random() - 0.5) * 30, c.y + (Math.random() - 0.5) * 20, 3);
    }
    if (mode === 'relay') {
      const tip = this.socketWorld('antennaTip');
      if (Math.random() < dt * 20) this.fx.spark(tip.x, tip.y, 1, -Math.PI / 2, 3);
    }
    this.fx.empArcs(mode === 'emp' && rig.lightsOff, this.x, this.y, 60, 90);
  }

  private toWorld(lx: number, ly: number): { x: number; y: number } {
    return { x: this.x + lx * this.facing * VPX, y: this.y + ly * VPX };
  }

  socketWorld(name: string): { x: number; y: number; angle: number } {
    const s: SocketPose | undefined = this.rig.sockets[name];
    if (!s) return { x: this.x, y: this.y - HARROW.aimHeight * VPX, angle: 0 };
    const p = this.toWorld(s.x, s.y);
    return { ...p, angle: worldAngle(s.a, this.facing) };
  }

  muzzle(name: 'muzzleMain' | 'muzzleRapid' | 'podTube'): MuzzlePose {
    return this.socketWorld(name);
  }

  getAimPoint(): { x: number; y: number } {
    if (this.onFoot) return { x: this.x, y: this.y - 22 };
    return { x: this.x, y: this.y - HARROW.aimHeight * VPX };
  }

  private tryStartSurge(dir: -1 | 1, time: number): void {
    if (!this.canAct()) return;
    if (this.hurtLock > 0) return;
    if (time < this.surgeCooldownAt) return;

    this.scene.events.emit('pilotAction', 'dash');
    this.surgeDir = dir;
    this.surgeUntil = time + this.surgeDurationMs;
    this.surgeCooldownAt = time + this.surgeDurationMs + this.surgeCooldownMs;
    this.surgeNextGhostAt = time;
    this.scene.audio.play('surge');
    this.scene.spawnSurgeShockwave(this.x, this.y - 30, dir, this.surgeRadius, this.surgeDamage);
    this.scene.spawnSurgeTrail(this, dir, this.surgeDurationMs);
    this.scene.time.delayedCall(this.surgeDurationMs, () => {
      if (this.dead) return;
      this.rig.endDash(dir, this.facing);
      this.fx.spark(this.x + dir * 20, this.y - 2, 8, dir > 0 ? Math.PI : 0, 0.8);
    });
  }

  heal(amount: number): void {
    if (this.dead) return;
    if (this.onFoot) {
      this.pilot.hp = Math.min(SUIT.armor, this.pilot.hp + amount);
      this.reportArmor();
      return;
    }
    this.hp = Math.min(this.maxHp, this.hp + amount);
    this.scene.events.emit('healthChange', this.hp, this.maxHp);
  }

  restoreJetpackFuel(amount: number): void {
    if (this.onFoot) {
      this.pilot.fuel = Math.min(SUIT.fuel, this.pilot.fuel + amount);
      return;
    }
    this.jetpackFuel = Math.min(this.jetpackMaxFuel, this.jetpackFuel + amount);
    this.scene.events.emit('jetpackFuel', this.jetpackFuel, this.jetpackMaxFuel);
  }

  consumeRapidAmmo(): boolean {
    if (this.rapidAmmo <= 0) return false;
    this.rapidAmmo -= 1;
    this.scene.events.emit('rapidAmmoChange', this.rapidAmmo, this.rapidAmmoMax);
    return true;
  }

  refillRapidAmmo(amount: number): void {
    if (this.dead) return;
    this.rapidAmmo = Math.min(this.rapidAmmoMax, this.rapidAmmo + amount);
    this.scene.events.emit('rapidAmmoChange', this.rapidAmmo, this.rapidAmmoMax);
  }

  applyUpgrade(id: PlayerUpgradeId): void {
    if (this.dead) return;
    this.rig?.pulse('green1', 0.6);
    if (id === 'overdrive') {
      this.rapidMinInterval = 40;
      this.rapidAmmoMax += 75;
      this.refillRapidAmmo(75);
      return;
    }
    if (id === 'afterburner') {
      this.surgeCooldownMs = 350;
      this.jetpackMaxFuel += 1000;
      this.jetpackFuel = this.jetpackMaxFuel;
      return;
    }
    if (id === 'siphon') {
      this.siphon = true;
      this.hp = Math.min(this.maxHp, this.hp + 20);
      if (!this.onFoot) this.reportArmor();
      return;
    }
    if (id === 'capacitor') {
      this.turretDamage = 2;
      this.turretCooldownMs = 650;
      return;
    }
    if (id === 'missile-rack') {
      this.missileCooldownMs = 3000;
      this.rapidAmmoMax = Math.max(50, this.rapidAmmoMax - 50);
      this.rapidAmmo = Math.min(this.rapidAmmo, this.rapidAmmoMax);
      this.scene.events.emit('rapidAmmoChange', this.rapidAmmo, this.rapidAmmoMax);
      return;
    }
    if (id === 'repair-core') {
      this.naniteHealAmount = HEAL.naniteRepairCore;
      this.naniteCooldownMs = 28000;
      this.heal(HEAL.repairCoreUpgrade);
      return;
    }
    if (id === 'armor') {
      this.maxHp += HEAL.armorUpgradeMax;
      this.hp = Math.min(this.maxHp, this.hp + HEAL.armorUpgradeMax);
      if (!this.onFoot) this.scene.events.emit('healthChange', this.hp, this.maxHp);
      return;
    }
    if (id === 'ammo') {
      this.rapidAmmoMax += 35;
      this.rapidAmmo = this.rapidAmmoMax;
      this.scene.events.emit('rapidAmmoChange', this.rapidAmmo, this.rapidAmmoMax);
      return;
    }

    this.jetpackMaxFuel += 500;
    this.jetpackFuel = this.jetpackMaxFuel;
    this.scene.events.emit('jetpackFuel', this.jetpackFuel, this.jetpackMaxFuel);
  }

  takeDamage(amount: number, sourceX?: number): void {
    const surging = this.surging;
    if (this.dead || this.hurtLock > 0 || surging || this.spawning) {
      this.scene.audio.stopLoop('jetpack');
      return;
    }
    this.scene.audio.stopLoop('jetpack');
    if (this.naniteActive) {
      this.naniteActive = false;
      this.naniteCooldown = this.naniteCooldownMs;
      this.scene.events.emit('naniteChange', 'cooldown', 0);
    }
    if (this.onFoot) {
      this.pilot.hp = Math.max(0, this.pilot.hp - amount);
      this.suitHitAt = this.scene.time.now;
    } else this.hp = Math.max(0, this.hp - amount);
    this.reportArmor();
    const incomingDir: -1 | 1 = sourceX === undefined ? (this.facing > 0 ? 1 : -1) : sourceX < this.x ? -1 : 1;
    const chest = this.onFoot ? this.getAimPoint() : this.socketWorld('chest');
    this.scene.events.emit('playerDamaged', { amount, direction: incomingDir, x: chest.x, y: chest.y });
    if (!this.onFoot) this.rig.hurt(incomingDir, this.facing);
    this.fx.spark(chest.x + incomingDir * 12, chest.y, 12, incomingDir > 0 ? Math.PI : 0, 1.4);
    this.fx.chips(chest.x, chest.y, 3, incomingDir > 0 ? Math.PI + 0.6 : -0.6);

    const body = this.body as Phaser.Physics.Arcade.Body;
    if (!this.onFoot && this.hp <= 0) {
      this.eject();
      return;
    }
    if (this.onFoot && this.pilot.hp <= 0) {
      this.dead = true;
      this.thrusting = false;
      this.scene.audio.stopLoop('jetpack');
      this.scene.audio.play('death');
      body.setVelocity(0, 0);
      body.setAcceleration(0, 0);
      this.scene.time.delayedCall(1500, () => {
        this.scene.events.emit('gameOver');
      });
    } else {
      this.hurtLock = this.onFoot ? 800 : 600;
      body.setVelocityX(-incomingDir * 280);
      body.setVelocityY(Math.min(body.velocity.y, -160));
      this.scene.audio.play('hurt');
    }
  }

  eject(): void {
    if (this.dead || this.onFoot) return;
    const b = this.body as Phaser.Physics.Arcade.Body;
    const y = Math.min(this.y, 1050);
    const pad = this.scene.fleet.dispatch(this.x, y);
    this.hp = 0;
    this.pilot.deploy(pad);
    this.pilot.rescue = this.pilot.chute = true;
    this.pilot.fuel = SUIT.fuel;
    this.thrusting = this.sputtering = this.naniteActive = false;
    this.surgeUntil = this.empUntil = 0;
    this.hurtLock = 1800;
    this.jumpAssist = new JumpAssist();
    this.rig.setGatlingSpin(false);
    b.setSize(SUIT.w, SUIT.h, false).setOffset((HARROW_BODY.w - SUIT.w) / 2, HARROW_BODY.h - SUIT.h);
    b.reset(this.x, y - 48);
    b.setAcceleration(0, 0).setVelocity(0, -350);
    this.scene.audio.stopLoop('jetpack');
    this.scene.events.emit('controlChanged', true);
    this.reportArmor();
  }

  empStun(duration: number): void {
    if (this.dead || this.scene.time.now < this.empUntil) return;
    this.empUntil = this.scene.time.now + duration;
    this.naniteActive = false;
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setVelocity(0, 0);
    body.setAcceleration(0, 0);
    this.scene.audio.stopLoop('jetpack');
    this.scene.audio.play('emp');
    this.scene.cameras.main.flash(300, 0, 160, 255, false);
  }

  destroy(fromScene?: boolean): void {
    if (this.scene) {
      this.scene.events.off('relayProgress', this.onRelay);
    }
    this.rigView?.destroy();
    this.fx?.destroy();
    super.destroy(fromScene);
  }
}
