import type { PaletteName } from '../../render/palette';

export interface DrawApi {
  rect(x: number, y: number, w: number, h: number, c: PaletteName): void;

  polygon(points: readonly (readonly [number, number])[], c: PaletteName): void;

  disc(cx: number, cy: number, r: number, c: PaletteName): void;

  px(x: number, y: number, c: PaletteName): void;
}

export type Socket = readonly [number, number];

export interface PartSpec {
  w: number;
  h: number;
  px: number;
  py: number;
  sockets?: Record<string, Socket>;
  draw(d: DrawApi): void;
}

export type PartSet = Record<string, PartSpec>;

export type PartVariant = 'n' | 'f' | 'e' | 'fe';
export const PART_VARIANTS: readonly PartVariant[] = ['n', 'f', 'e', 'fe'];

export const frameName = (rig: string, part: string, variant: PartVariant): string => `${rig}/${part}@${variant}`;

export const OUTLINE_PAD = 1;
