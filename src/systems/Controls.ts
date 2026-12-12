import type Phaser from 'phaser';
import type { GameScene } from '../scenes/GameScene';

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

class Controls {
  active = false;
  private held = new Set<number>();
  private edge = new Set<number>();
  angle = 0;
  direction?: import('./Sequence').Step;
  private lastDirection?: number;
  jetPressed = false;
  private device?: Gamepad;
  x = 0;
  y = 0;
  readonly cursor = { x: 0, y: 0 };
  down(i: number) {
    return this.active && this.held.has(i);
  }
  pressed(i: number) {
    return this.active && this.edge.has(i);
  }

  poll(pad?: Gamepad) {
    this.device = pad;
    const { x, y, aim } = sticks(pad?.axes ?? []);
    this.jetPressed = y < -0.28 && this.y >= -0.28;
    this.x = x;
    this.y = y;
    if (aim !== undefined) this.angle = aim;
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
    const origin = p.getAimPoint();
    let dx = Math.cos(this.angle) * 340,
      dy = Math.sin(this.angle) * 340;

    let best = 0.22;
    for (const obj of [...s.drones.getChildren(), ...s.tanks.getChildren()]) {
      const b = obj.body as Phaser.Physics.Arcade.Body;
      if (!obj.active || !b?.enable) continue;
      const x = b.center.x - origin.x,
        y = b.center.y - origin.y,
        d = Math.hypot(x, y);
      if (d < 1 || d > 870) continue;
      const error = Math.acos(
        Math.max(-1, Math.min(1, (x * Math.cos(this.angle) + y * Math.sin(this.angle)) / d)),
      );
      if (error + d / 12000 < best) {
        best = error + d / 12000;
        const lead = d / (p.onFoot ? 950 : this.down(BUTTON.secondary) ? 680 : 1080);
        dx = x + b.velocity.x * lead;
        dy = y + b.velocity.y * lead;
      }
    }
    this.cursor.x = (origin.x + dx - cam.worldView.x) * cam.zoom;
    this.cursor.y = (origin.y + dy - cam.worldView.y) * cam.zoom;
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
