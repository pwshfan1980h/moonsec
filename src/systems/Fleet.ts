import type { GameScene } from '../scenes/GameScene';
import { parkingSpots, rescueDock } from '../level/docks';
import { HarrowRig } from '../rig/bodies/harrow';
import { RigView } from '../rig/view/RigView';
import { TideFoe } from '../entities/foes/tide';
import { LOCK } from '../data/triton';
import { OPENING_GATE_X } from './OpeningGate';

export class Fleet {
  private pads: ReturnType<typeof parkingSpots>;
  readonly parked: { x: number; y: number }[] = [];
  private pursuit: TideFoe[] = [];
  constructor(private scene: GameScene) {
    this.pads = parkingSpots(scene.terrain).map((p) => {
      const height = scene.relief?.height(p.x);
      return height !== undefined && Math.abs(p.y - height) < 100 ? { x: p.x, y: height } : p;
    });
    const rig = new HarrowRig();
    for (let i = 0; i < 24; i++)
      rig.update({
        dt: 1 / 60,
        dx: 0,
        vx: 0,
        vy: 0,
        grounded: true,
        facing: 1,
        aimDx: 80,
        aimDy: 0,
        moving: false,
        dashing: false,
        dashDir: 1,
        thrust: 0,
        sputter: false,
        mode: 'emp',
        modeRemaining: 1,
        modeTime: 0,
        hp: 100,
        time: i / 60,
      });
    let last = 0;
    for (const p of this.pads) {
      if (p.x - last < 950) continue;
      last = p.x;
      this.parked.push(p, { x: p.x + 58, y: p.y });
      for (let i = 0; i < 2; i++) {
        const view = new RigView(scene, 'harrow', 3.7);
        view.sync(p.x + i * 58, p.y - 12, 1, rig, { dark: 1 }, 1.7);
      }
    }
  }

  dispatch(x: number, y: number) {
    const s = this.scene;
    const limit =
      s.surfaceMission?.phase === 'training'
        ? OPENING_GATE_X - 70
        : s.breach && !s.breach.unlocked
          ? LOCK.left - 48
          : Infinity;
    const pad = rescueDock(
      this.pads.filter((p) => s.terrain.solidAt(p.x, p.y + 6) || s.relief?.height(p.x) !== undefined),
      x,
      y,
      limit,
    );
    s.spawnExplosion(x, y - 56, 'xl');
    s.spawnEnemyChunks(x, y - 36, 'hull5', 18);
    s.time.delayedCall(740, () => {
      if (!s.player.pilot.rescue || s.player.isDead) return;
      for (const t of [0.48, 0.76]) {
        const fx = x + (pad.x - x) * t;
        const fy = Math.max(400, pad.y - 150 - (t > 0.5 ? 100 : 0));
        const hunter = new TideFoe(s, fx, fy, 'hunter', () => s.events.emit('hostileKilled'));
        this.pursuit.push(hunter);
      }
    });
    return { ...pad, facing: (pad.x > x ? -1 : 1) as -1 | 1 };
  }

  standDown() {
    for (const enemy of this.pursuit) if (enemy.active) enemy.retire();
    this.pursuit = [];
  }
}
