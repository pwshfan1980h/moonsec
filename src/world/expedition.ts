import Phaser from 'phaser';
import { pal, palCss, type PaletteName } from '../render/palette';
import { mulberry32 } from '../rig/math';
import { rampPick } from '../render/ditherMath';
import { label } from '../ui/kit/draw';
import { EXIT, LOCK } from '../data/triton';
import type { GameScene } from '../scenes/GameScene';

function texture(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  paint: (c: CanvasRenderingContext2D) => void,
) {
  if (!scene.textures.exists(key)) {
    const t = scene.textures.createCanvas(key, w, h)!;
    paint(t.getContext());
    t.refresh();
  }
  return key;
}
function brush(c: CanvasRenderingContext2D) {
  return (x: number, y: number, w: number, h: number, col: PaletteName) => {
    c.fillStyle = palCss(col);
    c.fillRect(Math.round(x), Math.round(y), Math.ceil(w), Math.ceil(h));
  };
}

export function horizon(scene: Phaser.Scene, field = false) {
  const sky = texture(scene, 'triton-sky', 960, 540, (c) => {
    const r = brush(c),
      rand = mulberry32(331);
    const ramp: PaletteName[] = ['void', 'void', 'cold0', 'cold1', 'cold2', 'cyan1', 'cyan2'];
    for (let y = 0; y < 540; y++)
      for (let x = 0; x < 960; x++) {
        const glow = y / 500 + 0.12 * Math.sin(x / 203 + 0.9) + 0.025 * Math.sin(x / 42 + y / 17);
        r(x, y, 1, 1, rampPick(ramp, glow, x, y));
      }
    for (let i = 0; i < 1100; i++) {
      const x = rand() * 960,
        y = rand() * 360;
      if (i < 12) {
        r(x - 2, y, 5, 1, 'cyan1');
        r(x, y - 2, 1, 5, 'cyan1');
      }
      r(x, y, 1, 1, i < 48 ? 'cyan3' : i < 300 ? 'hull5' : 'hull3');
    }

    const radius = 186;
    for (let y = 0; y < 440; y++)
      for (let x = 300; x < 740; x++) {
        const u = (x - 510) / radius,
          v = (y - 224) / radius;
        const d = Math.hypot(u, v);
        if (d > 1.06) continue;
        const z = Math.sqrt(Math.max(0, 1 - d * d));
        const light = Math.max(0, -u * 0.72 - v * 0.55 + z * 0.36);
        const storm = Math.hypot((u + 0.47) * 4, (v - 0.05 + u * 0.25) * 14);
        const lat =
          v +
          u * 0.25 +
          z * 0.12 +
          0.018 * Math.sin(6 * u + v * 12) +
          (0.028 * Math.sin(storm * 4)) / (1 + storm * storm);
        const clouds =
          0.06 * Math.sin(lat * 26) +
          0.03 * Math.cos(lat * 145) +
          0.03 * Math.sin(lat * 70 + u * 3) +
          (Math.sin(lat * 44) > 0.92 ? 0.09 : 0) -
          0.15 * Math.max(0, 1 - storm);
        const shade =
          d > 1 ? light * (1.06 - d) * 8 : 0.21 + light * (0.57 + clouds) + Math.pow(d, 13) * light * 0.33;
        const ink = d > 0.99 && d < 1.005 && light > 0.45 ? 'cyan3' : rampPick(ramp, shade, x, y);
        if (d <= 1 || (light > 0.25 && d < 1.035)) r(x, y, 1, 1, ink);
      }
    for (let i = 0; i < 160; i++) {
      const x = rand() * 960,
        y = 240 + rand() * 154;
      r(x, y, rand() * 100, 1, i % 3 ? 'cold2' : 'cyan1');
    }
    for (let layer = 0; layer < 3; layer++) {
      let n = 0;
      for (let x = 0; x < 960; x++) {
        n = n * 0.91 + (rand() - 0.5) * 7;
        const t = x + layer * 200;
        const y = 328 + layer * 48 - Math.abs(Math.sin(t / 58) * 48) + 20 * Math.sin(t / 16) + n;
        r(x, y, 1, 540 - y, layer === 0 ? 'cold2' : layer === 1 ? 'cold1' : 'cold0');
        r(
          x,
          y,
          1,
          2 + Math.max(0, 12 * Math.sin(t / 13) + n),
          layer === 0 ? 'cyan2' : layer === 1 ? 'cyan1' : 'cold1',
        );
      }
    }
  });
  const img = scene.add.image(960, 540, sky).setScale(2).setDepth(0).setScrollFactor(0);
  if (field) img.setPosition(960, 510);
  return img;
}

export function iceField(scene: GameScene) {
  horizon(scene, true);
  const ridge = texture(scene, 'triton-ridge', 2400, 240, (c) => {
    const r = brush(c),
      rand = mulberry32(45);
    for (let i = 0; i < 165; i++) {
      const x = rand() * 2400,
        h = 20 + rand() ** 3 * 143;
      for (let j = 0; j < h; j++) {
        const w = (h - j) * 0.34;
        r(x + j * 0.22 - w, 228 - j, w * 2, 1, 'cold0');
        r(x + j * 0.22 - w, 228 - j, w * 0.65, 1, 'cold1');
        r(x + j * 0.22 - w, 228 - j, 1, 1, 'cyan1');
      }
    }
  });
  scene.add.image(0, 398, ridge).setOrigin(0).setScale(2).setScrollFactor(0.65, 1).setDepth(1);
  scene.add
    .particles(0, 0, 'pixel', {
      x: { min: EXIT + 80, max: 6900 },
      y: { min: 110, max: 800 },
      speedX: { min: -340, max: -125 },
      speedY: { min: 50, max: 110 },
      scaleX: 1.5,
      scaleY: 0.5,
      alpha: { start: 0.7, end: 0 },
      lifespan: 1850,
      frequency: 12,
      tint: pal('cyan3'),
    })
    .setDepth(7);
}

export function hangar(scene: Phaser.Scene, width: number) {
  const bay = texture(scene, 'pressure-bay', 416, 544, (c) => {
    const r = brush(c),
      rand = mulberry32(13);
    r(0, 0, 416, 544, 'hull0');
    for (let x = 0; x < 416; x += 104) {
      r(x + 1, 160, 102, 248, 'hull2');
      r(x + 3, 161, 98, 244, 'hull1');
      r(x + 7, 178, 90, 146, 'void');
      r(x + 9, 180, 86, 139, 'cold0');
      for (let j = 0; j < 6; j++) {
        r(x + 10, 234 + j * 14, 84, 13, j < 3 ? 'cold1' : 'cyan0');
        r(x + 12, 235 + j * 14, 80, 1, 'cold2');
      }
      for (let j = 0; j < 16; j++) {
        const h = rand() * 60,
          a = rand() * 77;
        r(x + 9 + a, 315 - h, 8, h + 3, 'hull0');
        if (j % 2 === 0) r(x + 10 + a, 316 - h, 3, 1, 'amber0');
      }
      for (let a = 0; a < 4; a++) r(x + 12 + a * 23, 182, 2, 138, 'hull1');
      for (let j = 0; j < 4; j++) {
        r(x + 10, 335 + j * 7, 84, 6, 'void');
        r(x + 10, 335 + j * 7, 84, 2, 'hull3');
      }
      for (let j = 0; j < 5; j++) {
        r(x + 9 + j * 18, 371, 16, 30, 'hull2');
        r(x + 10 + j * 18, 372, 14, 28, 'hull1');
        r(x + 12 + j * 18, 375, 4, 1, j % 2 ? 'cyan1' : 'hull4');
      }
      r(x + 12, 165, 78, 5, 'void');
      r(x + 18, 166, 66, 2, 'cyan2');
      r(x + 1, 294, 102, 5, 'hull1');
      r(x + 1, 293, 102, 1, 'hull4');
      for (let j = 0; j < 10; j++) r(x + 3 + j * 10, 281, 1, 13, 'hull1');
      r(x, 280, 104, 1, 'hull3');
      for (let j = 0; j < 88; j++) r(x + j, 171 + j * 0.77, 4, 5, 'hull1');
      r(x, 154, 9, 262, 'void');
      r(x + 1, 156, 2, 257, 'hull3');
      for (let j = 0; j < 7; j++) r(x, 173 + j * 36, 10, 4, 'hull2');
      for (let j = 0; j < 3; j++)
        for (let a = 0; a < 104; a++) r(x + a, 156 + Math.sin((a / 104) * Math.PI) * (22 + j * 8), 1, 2, 'void');
    }
    for (let i = 0; i < 8; i++) {
      r(i * 52, 407, 51, 8, 'hull2');
      r(i * 52, 407, 51, 1, 'hull5');
      r(i * 52 + 6, 410, 11, 2, 'cyan1');
      r(i * 52, 416, 51, 8, 'hull3');
      r(i * 52, 416, 51, 1, 'hull6');
      r(i * 52 + 2, 419, 47, 3, 'hull1');
      for (let j = 0; j < 5; j++) r(i * 52 + j * 10, 426, 9, 6, 'hull2');
      r(i * 52, 435, 50, 102, 'hull1');
      r(i * 52 + 2, 438, 46, 95, 'hull0');
      for (let j = 0; j < 15; j++) r(i * 52 + 3, 440 + j * 6, 44, 2, 'hull1');
    }
  });
  for (let x = 0; x < width; x += 832) {
    scene.add.image(x, 0, bay).setOrigin(0).setScale(2).setDepth(3);
    for (let j = 0; j < 4; j++) {
      const lx = x + 104 + j * 208;
      scene.add
        .image(lx, 338, 'flare')
        .setTint(pal('cyan1'))
        .setBlendMode('ADD')
        .setDisplaySize(300, 184)
        .setAlpha(0.45)
        .setDepth(3.1);
      const g = scene.add.graphics().setDepth(3.2);
      g.fillStyle(pal('cyan2'), 0.045).fillTriangle(lx, 336, lx - 176, 822, lx + 80, 822);
    }
  }
  label(scene, 214, 516, 'A-01', 'display', 'edge').setScale(1.75).setDepth(3.5);
  label(scene, 222, 628, 'PRESSURE LOCK', 'small', 'inkDim').setScale(1.5).setDepth(3.5);
  label(scene, 880, 704, 'SERVICE ACCESS  >', 'small', 'accent').setDepth(5);
  label(scene, LOCK.consoleX, LOCK.consoleY - 96, 'OVERRIDE', 'small', 'warn')
    .setOrigin(0.5)
    .setDepth(5);
}

export function shutter(scene: Phaser.Scene) {
  const door = scene.add.graphics().setDepth(6).setPosition(LOCK.left, LOCK.bottom);
  const bar = (x: number, y: number, w: number, h: number, col: PaletteName) =>
    door.fillStyle(pal(col)).fillRect(x, y, w, h);
  bar(0, -480, 128, 480, 'void');
  for (let i = 0; i < 10; i++) {
    const y = -480 + i * 48;
    bar(6, y, 116, 46, 'hull2');
    bar(6, y, 116, 3, 'hull5');
    bar(12, y + 7, 104, 31, 'hull1');
    bar(20, y + 11, 88, 3, 'hull3');
    bar(52, y + 18, 24, 4, 'amber0');
    for (const x of [10, 108]) bar(x, y, 10, 42, 'hull3');
  }
  for (let i = 0; i < 5; i++) for (let j = 0; j < 12; j++) bar(2 + i * 24 + j, -16 + j, 12, 1, 'amber1');
  for (const x of [0, 122]) bar(x, -440, 6, 416, 'amber0');
  return door;
}
