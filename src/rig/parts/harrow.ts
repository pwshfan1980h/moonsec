import type { PartSet } from './types';

export const HARROW_PARTS: PartSet = {
  torso: {
    w: 36,
    h: 23,
    px: 16,
    py: 21,
    sockets: {
      hipNear: [18, 20],
      hipFar: [13, 19],
      shoulderNear: [14, 16],
      shoulderFar: [12, 10],
      pod: [6, 6],
      plate: [10, 8],
      jetBack: [0, 15],
      vent: [6, 6],
      breach: [8, 11],
      chest: [18, 12],
    },
    draw: (d) => {
      d.rect(3, 6, 11, 13, 'hull2');
      d.rect(3, 6, 11, 1, 'hull3');
      d.rect(4, 8, 1, 9, 'hull1');
      d.rect(6, 9, 6, 1, 'hull1');
      d.rect(6, 11, 6, 1, 'hull1');
      d.rect(6, 13, 6, 1, 'hull1');
      d.rect(0, 13, 3, 5, 'hull1');
      d.rect(1, 14, 2, 3, 'hull0');
      d.rect(3, 12, 2, 7, 'hull3');
      d.polygon(
        [
          [9, 4],
          [25, 4],
          [29, 8],
          [29, 19],
          [24, 21],
          [11, 21],
          [8, 17],
        ],
        'hull3',
      );
      d.rect(10, 4, 15, 2, 'hull4');
      d.rect(11, 4, 13, 1, 'hull5');
      d.rect(9, 17, 16, 1, 'hull2');
      d.rect(12, 19, 12, 2, 'hull2');
      d.rect(18, 6, 1, 11, 'hull2');
      d.rect(19, 6, 1, 11, 'hull4');
      d.rect(21, 14, 4, 1, 'amber1');
      d.rect(21, 16, 4, 1, 'amber0');
      d.polygon(
        [
          [18, 1],
          [28, 1],
          [35, 7],
          [35, 12],
          [30, 17],
          [21, 17],
          [18, 13],
        ],
        'cold1',
      );
      d.polygon(
        [
          [19, 2],
          [28, 2],
          [34, 7],
          [18, 7],
        ],
        'hull5',
      );
      d.rect(20, 2, 9, 1, 'cyan3');
      d.polygon(
        [
          [21, 3],
          [28, 3],
          [32, 6],
          [21, 6],
        ],
        'hull6',
      );
      d.rect(20, 7, 15, 6, 'hull0');
      d.polygon(
        [
          [22, 13],
          [34, 13],
          [30, 17],
          [24, 17],
        ],
        'hull5',
      );
      d.rect(23, 13, 10, 1, 'hull6');
      d.rect(24, 15, 5, 1, 'hull2');
      d.rect(19, 8, 2, 4, 'amber1');
      d.rect(3, 4, 2, 12, 'hull5');
      d.rect(4, 3, 1, 5, 'cyan2');
      d.rect(16, 0, 1, 4, 'hull5');
      d.rect(15, 0, 3, 1, 'amber1');
    },
  },
  thigh: {
    w: 19,
    h: 10,
    px: 4,
    py: 5,
    sockets: { knee: [19, 5] },
    draw: (d) => {
      d.polygon(
        [
          [0, 1],
          [13, 2],
          [18, 3.5],
          [18, 6.5],
          [13, 8],
          [0, 9],
        ],
        'hull3',
      );
      d.rect(2, 2, 11, 2, 'hull4');
      d.rect(3, 2, 9, 1, 'hull5');
      d.rect(2, 7, 11, 1, 'hull2');
      d.rect(14, 4, 3, 2, 'hull2');
      d.polygon(
        [
          [3, 1],
          [12, 1],
          [15, 4],
          [4, 4],
        ],
        'hull6',
      );
      d.rect(10, 5, 3, 2, 'amber1');
      d.disc(4, 5, 3.4, 'hull4');
      d.disc(4, 5, 1.5, 'hull5');
      d.px(4, 5, 'hull2');
    },
  },
  shin: {
    w: 23,
    h: 8,
    px: 2,
    py: 4,
    sockets: { ankle: [19, 4], calfJet: [9, 7] },
    draw: (d) => {
      d.disc(2, 4, 3, 'hull3');
      d.rect(2, 1, 16, 6, 'hull3');
      d.rect(2, 1, 16, 1, 'hull4');
      d.rect(4, 3, 11, 1, 'hull5');
      d.rect(2, 6, 16, 1, 'hull2');
      d.rect(17, 2, 4, 4, 'hull2');
      d.polygon(
        [
          [6, 1],
          [14, 1],
          [16, 4],
          [6, 4],
        ],
        'hull6',
      );
      d.rect(7, 1, 2, 4, 'cold2');
      d.disc(19, 4, 2.2, 'hull4');
      d.rect(7, 6, 5, 2, 'hull1');
      d.rect(8, 7, 3, 1, 'hull0');
    },
  },
  foot: {
    w: 15,
    h: 6,
    px: 6,
    py: 1,
    sockets: { toe: [13, 5], heel: [1, 5] },
    draw: (d) => {
      d.polygon(
        [
          [2, 0],
          [10, 0],
          [14, 3],
          [14, 5],
          [0, 5],
          [0, 2],
        ],
        'hull3',
      );
      d.rect(3, 1, 7, 1, 'hull6');
      d.rect(10, 2, 3, 1, 'amber1');
      for (let x = 1; x < 14; x += 3) d.rect(x, 5, 2, 1, 'hull0');
      d.rect(0, 4, 15, 1, 'hull2');
      d.rect(11, 4, 3, 1, 'hull1');
      d.disc(6, 1, 1.8, 'hull4');
    },
  },
  cannon: {
    w: 25,
    h: 11,
    px: 4,
    py: 5,
    sockets: { barrel: [21, 5], eject: [14, 2], charge: [21, 4] },
    draw: (d) => {
      d.rect(8, 2, 15, 7, 'hull3');
      d.rect(8, 2, 15, 1, 'hull4');
      d.rect(8, 8, 15, 1, 'hull2');
      d.rect(12, 4, 1, 3, 'hull1');
      d.rect(14, 4, 1, 3, 'hull1');
      d.rect(16, 4, 1, 3, 'hull1');
      d.px(21, 4, 'cyan2');
      d.polygon(
        [
          [0, 1],
          [2, 0],
          [9, 0],
          [11, 3],
          [10, 10],
          [1, 10],
          [0, 7],
        ],
        'hull5',
      );
      d.rect(2, 0, 7, 1, 'cyan3');
      d.rect(1, 1, 8, 2, 'hull6');
      d.rect(1, 4, 9, 5, 'cold1');
      for (let x = 2; x < 8; x += 3)
        d.polygon(
          [
            [x + 1, 5],
            [x + 3, 5],
            [x + 2, 8],
            [x, 8],
          ],
          'amber1',
        );
      d.rect(2, 9, 8, 1, 'hull3');
      d.rect(11, 2, 10, 1, 'hull6');
    },
  },
  barrel: {
    w: 24,
    h: 5,
    px: 0,
    py: 2,
    sockets: { muzzle: [23, 2] },
    draw: (d) => {
      d.rect(0, 1, 20, 3, 'hull2');
      d.rect(0, 1, 20, 1, 'hull4');
      d.rect(19, 0, 4, 5, 'hull3');
      d.rect(19, 0, 4, 1, 'hull5');
      d.rect(6, 2, 1, 1, 'hull1');
      d.rect(12, 2, 1, 1, 'hull1');
      d.px(22, 2, 'hull0');
    },
  },
  gatling: {
    w: 20,
    h: 11,
    px: 4,
    py: 5,
    sockets: { barrels: [18, 5] },
    draw: (d) => {
      d.rect(8, 2, 11, 7, 'hull4');
      d.rect(8, 2, 11, 1, 'hull5');
      d.rect(8, 8, 11, 1, 'hull2');
      d.rect(10, 4, 6, 1, 'hull3');
      d.rect(0, 1, 9, 9, 'hull3');
      d.rect(0, 1, 9, 1, 'hull4');
      d.rect(2, 9, 5, 2, 'hull2');
    },
  },
  barrelsA: barrels(15, 'hull4', 'hull3', 'hull2'),
  barrelsB: barrels(15, 'hull3', 'hull4', 'hull3'),
  pod: {
    w: 14,
    h: 9,
    px: 0,
    py: 8,
    sockets: { lid: [0, 1], tube: [7, 0], top: [4, 1], leds: [2, 4] },
    draw: (d) => {
      d.rect(0, 1, 13, 8, 'hull3');
      d.rect(0, 1, 13, 1, 'hull4');
      d.rect(0, 8, 13, 1, 'hull2');
      d.rect(2, 0, 2, 1, 'amber1');
      d.rect(6, 0, 2, 1, 'amber1');
      d.rect(10, 0, 2, 1, 'amber1');
      d.rect(1, 6, 11, 1, 'hull2');
    },
  },
  lid: {
    w: 14,
    h: 3,
    px: 0,
    py: 2,
    draw: (d) => {
      d.rect(0, 0, 14, 3, 'hull4');
      d.rect(0, 0, 14, 1, 'hull5');
      d.rect(0, 2, 14, 1, 'hull3');
      d.rect(11, 1, 2, 1, 'amber1');
    },
  },
  plate: {
    w: 8,
    h: 7,
    px: 0,
    py: 0,
    draw: (d) => {
      d.rect(0, 0, 8, 7, 'hull4');
      d.rect(0, 0, 8, 1, 'hull5');
      d.rect(0, 6, 8, 1, 'hull3');
      d.px(2, 3, 'hull2');
      d.px(5, 3, 'hull2');
    },
  },
  core: {
    w: 7,
    h: 6,
    px: 0,
    py: 0,
    draw: (d) => {
      d.rect(0, 0, 7, 6, 'green0');
      d.rect(1, 1, 5, 4, 'green1');
      d.rect(2, 2, 3, 2, 'cyan3');
    },
  },
  antenna: {
    w: 3,
    h: 17,
    px: 1,
    py: 16,
    sockets: { tip: [1, 0] },
    draw: (d) => {
      d.rect(1, 2, 1, 15, 'hull5');
      d.rect(0, 0, 3, 2, 'cyan2');
      d.px(1, 0, 'cyan3');
    },
  },
  flashBig: {
    w: 9,
    h: 7,
    px: 0,
    py: 3,
    draw: (d) => {
      d.polygon(
        [
          [0, 1],
          [5, 0],
          [9, 3.5],
          [5, 7],
          [0, 6],
        ],
        'amber1',
      );
      d.polygon(
        [
          [0, 2],
          [6, 3.5],
          [0, 5],
        ],
        'cyan3',
      );
      d.px(7, 0, 'amber1');
      d.px(7, 6, 'amber1');
    },
  },
  flashSmall: {
    w: 4,
    h: 3,
    px: 0,
    py: 1,
    draw: (d) => {
      d.rect(0, 0, 3, 3, 'amber1');
      d.rect(0, 1, 4, 1, 'cyan3');
    },
  },
};

function barrels(len: number, a: 'hull4' | 'hull3', b: 'hull4' | 'hull3', c: 'hull2' | 'hull3') {
  return {
    w: len,
    h: 7,
    px: 0,
    py: 3,
    sockets: { muzzle: [len - 1, 3] as const },
    draw: (d: Parameters<PartSet[string]['draw']>[0]) => {
      d.rect(0, 1, len - 1, 1, a);
      d.rect(0, 3, len - 1, 1, b);
      d.rect(0, 5, len - 1, 1, c);
      d.rect(0, 2, len - 1, 1, 'hull1');
      d.rect(0, 4, len - 1, 1, 'hull1');
      d.rect(Math.floor(len * 0.4), 0, 2, 7, 'hull3');
      d.rect(len - 3, 0, 2, 7, 'hull3');
    },
  };
}
