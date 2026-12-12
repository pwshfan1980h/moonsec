import type Phaser from 'phaser';
import type { HarrowRig } from '../bodies/harrow';
import { sock } from '../pose';
import { pal } from '../../render/palette';

export function mechanics(g: Phaser.GameObjects.Graphics, rig: HarrowRig) {
  g.clear();
  const torso = rig.placements.find((p) => p.part === 'torso');
  if (!torso || rig.lightsOff) return;
  const [hip, knee, ankle] = rig.bones[1];
  const steel = pal('hull6'),
    black = pal('hull0');

  const ax = hip[0] + 2,
    ay = hip[1] + 3;
  const bx = ankle[0] - 1,
    by = ankle[1] - 2;
  const span = Math.max(1, Math.hypot(bx - ax, by - ay));
  const f = Math.min(0.8, 9 / span);
  g.lineStyle(3, black).lineBetween(ax, ay, bx, by);
  g.lineStyle(1.3, steel).lineBetween(ax, ay, bx, by);
  g.lineStyle(3, pal('hull3')).lineBetween(ax, ay, ax + (bx - ax) * f, ay + (by - ay) * f);
  g.lineStyle(1, pal('amber1')).lineBetween(ax, ay, ax + (bx - ax) * f, ay + (by - ay) * f);
  g.fillStyle(black).fillCircle(ankle[0], ankle[1], 2.3);
  g.fillStyle(steel).fillCircle(ankle[0], ankle[1], 1.55);
  g.fillStyle(pal('cold1')).fillCircle(ankle[0], ankle[1], 0.8);
  g.fillStyle(black).fillCircle(knee[0], knee[1], 2.8);
  g.fillStyle(pal('hull5')).fillCircle(knee[0], knee[1], 1.6);
  g.fillStyle(pal('cyan2')).fillRect(knee[0] - 0.6, knee[1] - 0.6, 1.2, 1.2);

  const [x, y] = sock(torso, [28, 10]);
  const scan = Math.sin(rig.input.time * 3.4) * 4;
  g.save().translateCanvas(x, y).rotateCanvas(torso.rot);
  g.fillStyle(black).fillRect(-6, -2, 12, 4);
  g.fillStyle(pal('hostile0')).fillRect(-6, -1, 12, 2);
  g.fillStyle(pal('hostile1')).fillRect(scan - 1.5, -1.5, 3, 3);
  g.fillStyle(pal('amber1')).fillRect(scan - 0.6, -1, 1.2, 2);
  g.restore();

  const muzzle = rig.sockets.muzzleRapid;
  const heat = rig.heat;
  g.save().translateCanvas(muzzle.x, muzzle.y).rotateCanvas(muzzle.a);
  if (heat > 0.12) g.fillStyle(pal('hostile1'), heat * 0.32).fillEllipse(-7, 0, 29, 18);
  g.fillStyle(black).fillRect(-15, -4.5, 16, 9);
  for (let i = 0; i < 5; i++) {
    const a = rig.spinPhase + (i * Math.PI * 2) / 5;
    const y = Math.sin(a) * 3.4;
    const c = Math.cos(a) > 0;
    g.fillStyle(pal(heat > 0.38 ? (c ? 'hostile1' : 'hostile0') : c ? 'hull5' : 'hull3')).fillRect(
      -14,
      y - 0.6,
      15,
      1.2,
    );
    if (heat > 0.5) g.fillStyle(pal(c ? 'amber1' : 'hostile1')).fillRect(-4, y - 0.5, 6, 1);
  }
  for (const x of [-12, -5]) {
    g.fillStyle(pal('hull2')).fillRect(x, -5, 2, 10);
    g.fillStyle(steel).fillRect(x, -4, 2, 2);
  }
  if (rig.flashRapid > 0) g.fillStyle(pal('amber1')).fillTriangle(1, -3, 11, 0, 1, 3);
  g.restore();
}
