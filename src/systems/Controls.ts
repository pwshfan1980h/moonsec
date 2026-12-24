import type Phaser from 'phaser';
import type { GameScene } from '../scenes/GameScene';
import { SHOT_SPEED } from '../constants';
import { AIM_RANGE, chooseTarget, solveShot, steadyStick, type AimSolution, type AimTarget } from './aimAssist';

export const BUTTON = {
  confirm: 0,
  back: 1,
  transfer: 2,
  utility: 3,
  surge: 4,
  missile: 5,
  secondary: 6,
  primary: 7,
  view: 8,
  menu: 9,
} as const;
const deadzone = (v: number) => Math.sign(v) * Math.max(0, (Math.abs(v) - 0.18) / 0.82);
export function sticks(axes: readonly number[]) {
  const x = deadzone(axes[0] ?? 0),
    y = deadzone(axes[1] ?? 0);
  const rx = axes[2] ?? 0,
    ry = axes[3] ?? 0;
  return { x, y, aim: Math.hypot(rx, ry) > 0.28 ? Math.atan2(ry, rx) : undefined };
}

const RETICLE_REACH = 340;
const MIN_REACH = 120;

interface LockTarget extends AimTarget {
  body: Phaser.Physics.Arcade.Body;
}

class Controls {
  active = false;
  private held = new Set<number>();
  private edge = new Set<number>();
  private stick = { angle: 0, magnitude: 0, live: false };
  private targets = new Map<Phaser.Physics.Arcade.Body, LockTarget>();
  private solution: AimSolution<LockTarget> = { weight: 0 };
  private origin = { x: 0, y: 0 };
  private reach = RETICLE_REACH;
  direction?: import('./Sequence').Step;
  private lastDirection?: number;
  jetPressed = false;
  private device?: Gamepad;
  x = 0;
  y = 0;
  readonly cursor = { x: 0, y: 0 };
  readonly point = { x: 0, y: 0 };
  get lock() {
    return this.solution.weight > 0.5 ? this.solution.target : undefined;
  }
  down(i: number) {
    return this.active && this.held.has(i);
  }
  pressed(i: number) {
    return this.active && this.edge.has(i);
  }

  poll(pad?: Gamepad) {
    this.device = pad;
    const { x, y } = sticks(pad?.axes ?? []);
    this.stick = steadyStick(this.stick, pad?.axes[2] ?? 0, pad?.axes[3] ?? 0);
    this.jetPressed = y < -0.28 && this.y >= -0.28;
    this.x = x;
    this.y = y;
    const next = new Set<number>();
    pad?.buttons.forEach((button, i) => {
      if (button.pressed || button.value > 0.4) next.add(i);
    });
    const direction = ([12, 13, 14, 15] as const).find((id) => next.has(id));
    this.direction = direction === this.lastDirection ? undefined : direction;
    this.lastDirection = direction;
    if (y < -0.28) next.add(12);
    if (y > 0.35) next.add(13);
    if (x < -0.45) next.add(14);
    if (x > 0.45) next.add(15);
    this.edge.clear();
    for (const b of next) if (!this.held.has(b)) this.edge.add(b);
    this.held = next;
    this.active = !!pad;
  }

  aim(s: GameScene) {
    if (!this.active) return;
    const cam = s.cameras.main,
      p = s.player;
    const angle = this.stick.angle;
    this.origin = p.getAimPoint();
    const seen = new Map<Phaser.Physics.Arcade.Body, LockTarget>();
    for (const obj of [...s.drones.getChildren(), ...s.tanks.getChildren()]) {
      const body = obj.body as Phaser.Physics.Arcade.Body;
      if (!obj.active || !body?.enable) continue;
      const t = this.targets.get(body) ?? { body, x: 0, y: 0, vx: 0, vy: 0, halfW: 0, halfH: 0 };
      t.x = body.center.x;
      t.y = body.center.y;
      t.vx = body.velocity.x;
      t.vy = body.velocity.y;
      t.halfW = body.halfWidth;
      t.halfH = body.halfHeight;
      seen.set(body, t);
    }
    this.targets = seen;
    const clear = (t: LockTarget) =>
      s.ai?.lineClear(this.origin, t) !== false || !!s.ai?.lineClear(this.origin, { x: t.x, y: t.y - t.halfH });
    this.solution = chooseTarget(this.origin, angle, [...seen.values()], this.solution.target, clear);
    this.reach = this.clearReach(s, angle);
    const speed = p.onFoot
      ? p.pilot.focusing
        ? SHOT_SPEED.focus
        : SHOT_SPEED.sidearm
      : this.down(BUTTON.secondary) && !this.down(BUTTON.primary)
        ? SHOT_SPEED.gatling
        : SHOT_SPEED.cannon;
    const shot = this.shotAngle(this.origin, speed);
    const lock = this.lock;
    const r = lock
      ? Math.hypot(lock.x - this.origin.x, lock.y - this.origin.y)
      : Math.min(this.reach, RETICLE_REACH);
    this.point.x = this.origin.x + Math.cos(shot) * r;
    this.point.y = this.origin.y + Math.sin(shot) * r;
    this.cursor.x = (this.point.x - cam.worldView.x) * cam.zoom;
    this.cursor.y = (this.point.y - cam.worldView.y) * cam.zoom;
  }

  shotAngle(muzzle: { x: number; y: number }, speed: number): number {
    return solveShot(this.origin, muzzle, this.stick.angle, this.reach, speed, this.solution);
  }

  private clearReach(s: GameScene, angle: number): number {
    const dx = Math.cos(angle),
      dy = Math.sin(angle);
    for (let r = MIN_REACH; r < AIM_RANGE; r += 24)
      if (s.terrain.solidAt(this.origin.x + dx * r, this.origin.y + dy * r)) return r;
    return AIM_RANGE;
  }

  rumble(strength: number, ms: number) {
    if (!this.active) return;
    this.device?.vibrationActuator
      ?.playEffect?.('dual-rumble', {
        duration: ms,
        weakMagnitude: strength * 0.5,
        strongMagnitude: strength,
      })
      .catch(() => {});
  }

  install(game: Phaser.Game) {
    const audio = game.sound as Phaser.Sound.WebAudioSoundManager;
    if (audio?.context?.state === 'suspended') void audio.context.resume().catch(() => {});
    const gate = document.getElementById('link')!;
    let stopped = false;
    const check = () => {
      const pad = connectedPad();
      if (!pad && !stopped) {
        stopped = true;
        gate.classList.remove('linked', 'starting');
        gate.hidden = false;
        game.pause();
        game.sound.pauseAll();
      } else if (pad && stopped) {
        this.poll(pad);
        stopped = false;
        gate.hidden = true;
        game.resume();
        game.sound.resumeAll();
      }
    };
    const timer = window.setInterval(check, 100);
    game.events.once('destroy', () => clearInterval(timer));
    game.events.on('prestep', () => {
      this.poll(connectedPad());
      if (!this.active || stopped) return;
      const scenes = game.scene.getScenes(true);
      const top = scenes[scenes.length - 1];
      if (!top) return;
      const send = (name: string) => top.events.emit('pad-' + name);
      if (top.scene.key === 'UI' && game.scene.isActive('Game')) {
        if (this.pressed(BUTTON.menu)) send('back');
        else if (this.pressed(BUTTON.view)) send('guide');
        return;
      }
      for (const [id, k] of [
        [12, 'up'],
        [13, 'down'],
        [14, 'left'],
        [15, 'right'],
        [1, 'back'],
        [9, 'back'],
        [0, 'accept'],
      ] as const)
        if (this.pressed(id)) send(k);
    });
  }
}

export function connectedPad() {
  try {
    return Array.from(navigator.getGamepads?.() ?? []).find(
      (p): p is Gamepad => !!p?.connected && p.axes.length >= 4 && p.buttons.length >= 16,
    );
  } catch {
    return undefined;
  }
}
export const padInput = new Controls();
