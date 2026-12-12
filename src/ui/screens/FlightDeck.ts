import Phaser from 'phaser';
import { horizon } from '../../world/expedition';
import { pal } from '../../render/palette';
import { label } from '../kit/draw';
import { HarrowRig } from '../../rig/bodies/harrow';
import { RigView } from '../../rig/view/RigView';
import { mulberry32 } from '../../rig/math';

export const PAD_Y = 850,
  PAD_X = 606,
  PAD_SCALE = 7;

export function flightDeck(scene: Phaser.Scene, depth: number) {
  horizon(scene).setDepth(depth);
  const deck = scene.add.graphics().setDepth(depth + 2);
  const rng = mulberry32(921);
  const rect = (x: number, y: number, w: number, h: number, c: Parameters<typeof pal>[0]) =>
    deck.fillStyle(pal(c)).fillRect(x, y, w, h);
  for (let i = 0; i < 38; i++) {
    const x = Math.floor(rng() * 1880),
      h = 30 + Math.floor(rng() * 110);
    rect(x, 850 - h, 34, h, 'cold0');
    rect(x, 850 - h, 6, h, 'cold1');
    rect(x + 12, 846 - h, 4, 4, 'amber1');
    for (let j = 0; j < 4; j++) rect(x + 10, 860 - h + j * 10, 18, 4, 'cold2');
  }
  for (const x of [70, 268, 1110, 1792]) {
    const y = x === 70 ? 500 : 650;
    rect(x, y, 10, 850 - y, 'void');
    rect(x + 8, y, 4, 850 - y, 'hull4');
    rect(x - 10, y, 30, 16, 'hull1');
    rect(x - 6, y + 2, 22, 4, 'amber1');
    for (let j = 0; j < 3; j++) rect(x - 6, y + 30 + j * 15, 22, 6, 'hull1');
    rect(x - 2, y - 58, 4, 58, 'hull1');
    const lamp = scene.add.rectangle(x, y - 56, 8, 8, pal('hostile1')).setDepth(depth + 3);
    scene.tweens.add({
      targets: lamp,
      alpha: 0,
      duration: 360,
      hold: 420,
      delay: x % 400,
      yoyo: true,
      repeat: -1,
    });
  }
  for (let j = 0; j < 2; j++)
    for (let x = 70; x < 268; x += 2)
      rect(
        x,
        Math.round(540 + j * 22 + ((x - 70) / 198) * 140 + Math.sin(((x - 70) / 198) * Math.PI) * 64),
        3,
        5,
        'void',
      );
  rect(0, 850, 1920, 230, 'void');
  for (let i = 0; i < 16; i++) {
    const x = i * 120;
    rect(x, 850, 118, 12, 'hull4');
    rect(x, 850, 118, 4, 'hull6');
    rect(x, 866, 116, 20, 'hull2');
    rect(x + 12, 872, 48, 6, i % 3 ? 'hull0' : 'cyan2');
    rect(x, 890, 116, 58, 'hull1');
    rect(x + 6, 896, 102, 46, 'hull0');
    for (let j = 0; j < 6; j++) rect(x + 12 + j * 16, 904, 6, 30, 'hull1');
    for (let j = 0; j < 18; j++) rect(x + 2 * j, 956 + j, 60, 1, 'amber0');
  }
  const ui = scene.add.graphics().setDepth(depth + 5);
  ui.fillStyle(pal('void'), 0.88).fillRect(1256, 66, 572, 934);
  ui.fillStyle(pal('cyan1')).fillRect(1256, 66, 572, 4).fillRect(1256, 996, 572, 4);
  for (let i = 0; i < 3; i++) ui.fillStyle(pal('amber1')).fillRect(1306 + i * 16, 117, 10, 22);
  label(scene, 1370, 128, 'FLIGHT DECK   /   07', 'small', 'accent')
    .setOrigin(0, 0.5)
    .setDepth(depth + 6);
  label(scene, 1308, 942, 'HARROW   /   MK IV', 'small', 'inkDim')
    .setOrigin(0, 0.5)
    .setDepth(depth + 6);
  label(scene, 1778, 942, 'FLEET', 'small', 'accent')
    .setOrigin(1, 0.5)
    .setDepth(depth + 6);
  label(scene, 96, 99, 'MOONSEC', 'display', 'accentDeep')
    .setScale(2)
    .setDepth(depth + 4);
  label(scene, 90, 90, 'MOONSEC', 'display', 'ink')
    .setScale(2)
    .setDepth(depth + 5);
  label(scene, 98, 250, 'OUTER PLANETS   /   DEFENSE DIVISION', 'small', 'accent')
    .setScale(1.5)
    .setDepth(depth + 5);
  ui.fillStyle(pal('cyan2')).fillRect(96, 224, 160, 5);
  ui.fillStyle(pal('cyan0')).fillRect(262, 224, 494, 5);
}

export function debriefRig(scene: Phaser.Scene, depth: number, lost: boolean) {
  const rig = new HarrowRig(),
    view = new RigView(scene, 'harrow', depth);
  for (let i = 0; i < 36; i++)
    rig.update({
      dt: 1 / 60,
      dx: 0,
      vx: 0,
      vy: 0,
      grounded: true,
      facing: 1,
      aimDx: 80,
      aimDy: -50,
      moving: false,
      dashing: false,
      dashDir: 1,
      thrust: 0,
      sputter: false,
      mode: lost ? 'dead' : 'normal',
      modeRemaining: 0,
      modeTime: 0,
      hp: lost ? 0 : 100,
      time: i / 60,
    });
  view.sync(PAD_X, PAD_Y, 1, rig, {}, PAD_SCALE);
  return view;
}
