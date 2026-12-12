import { pal, type PaletteName } from '../render/palette';

export const ROLE = {
  ink: 'cyan3',

  inkDim: 'hull5',

  inkFaint: 'hull4',
  accent: 'cyan2',
  accentDim: 'cyan1',
  accentDeep: 'cyan0',
  panel: 'hull0',
  panelHi: 'hull1',
  edge: 'hull3',
  edgeDim: 'hull2',
  well: 'void',
  warn: 'amber1',
  warnDim: 'amber0',
  repair: 'green1',
  repairDim: 'green0',
  danger: 'hostile1',
  dangerDim: 'hostile0',
} as const satisfies Record<string, PaletteName>;

export type Role = keyof typeof ROLE;

export function tc(role: Role): number {
  return pal(ROLE[role]);
}

export const UPX = 2;

export const TEXT = {
  small: { font: 'moon8', scale: 2 },

  body: { font: 'moon8', scale: 4 },

  title: { font: 'moon16', scale: 2 },

  display: { font: 'moon16', scale: 4 },
} as const;

export type TextStyle = keyof typeof TEXT;

export const DEPTH = {
  hud: 10,
  beacon: 20,
  radio: 25,
  announce: 30,
  pause: 50,
  telegraph: 55,
  damage: 58,
  modal: 60,
} as const;
